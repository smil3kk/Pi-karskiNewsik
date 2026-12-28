export interface PlayerSeasonStatsSummary {
  athleteId: string;
  appearances: number | null;
  headshotUrl?: string;
  position?: string;
  jersey?: string;
  nationality?: string;
  totals: {
    goals: number | null;
    assists: number | null;
    shots: number | null;
    shotsOnTarget: number | null;
    tackles: number | null;
    interceptions: number | null;
    foulsCommitted: number | null;
    passes: number | null;
    passAccuracyPct: number | null;
    saves: number | null;
    offsides: number | null;
    yellowCards: number | null;
    redCards: number | null;
  };
  perMatch: {
    goals: number | null;
    assists: number | null;
    shots: number | null;
    shotsOnTarget: number | null;
    tackles: number | null;
    foulsCommitted: number | null;
    passes: number | null;
    passAccuracyPct: number | null;
    saves: number | null;
    offsides: number | null;
  };
}

const SEASON_STATS_CACHE = new Map<string, PlayerSeasonStatsSummary | null>();
const IN_FLIGHT_REQUESTS = new Map<string, Promise<PlayerSeasonStatsSummary | null>>();

function parseFiniteNum(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/,/g, '').replace(/%$/, '');
    if (!cleaned || cleaned === '-' || cleaned === '—' || cleaned === '--') {
      return null;
    }
    const parsed = Number.parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeStatKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

/**
 * Recursively collects stat key -> numeric value pairs from ESPN's athlete
 * `/overview` and `/stats` payloads (handles both parallel `names[]`/`stats[]`
 * splits and object-based `stats[]` entries). Always prefers the first (current)
 * season split so career totals never overwrite current-season stats.
 */
function collectSeasonStatMap(payload: unknown): Map<string, number> {
  const statMap = new Map<string, number>();
  if (!payload || typeof payload !== 'object') return statMap;

  const setIfMissing = (keyRaw: string | undefined, valueRaw: unknown) => {
    if (!keyRaw) return;
    const key = normalizeStatKey(keyRaw);
    if (!key || statMap.has(key)) return;
    const num = parseFiniteNum(valueRaw);
    if (num !== null) {
      statMap.set(key, num);
    }
  };

  const inspectBlock = (block: Record<string, unknown>) => {
    const names = Array.isArray(block.names)
      ? (block.names as string[])
      : Array.isArray(block.labels)
        ? (block.labels as string[])
        : null;

    // 1. `splits`: ESPN overview uses `{ names: [...], splits: [{ displayName: "2025-26", stats: [...] }] }`
    if (Array.isArray(block.splits) && block.splits.length > 0) {
      // Pick the most recent season split (avoid "Career" / "Total" unless it's the only one)
      const splits = block.splits as Array<Record<string, unknown>>;
      const seasonSplit =
        splits.find((s) => {
          const dn = String(s.displayName ?? s.name ?? '').toLowerCase();
          return (
            Boolean(dn) &&
            !dn.includes('career') &&
            !dn.includes('all-time') &&
            (Array.isArray(s.stats) && s.stats.length > 0)
          );
        }) ??
        splits.find((s) => Array.isArray(s.stats) && s.stats.length > 0);

      if (seasonSplit && Array.isArray(seasonSplit.stats) && names) {
        const vals = seasonSplit.stats as unknown[];
        for (let i = 0; i < Math.min(names.length, vals.length); i += 1) {
          setIfMissing(names[i], vals[i]);
        }
      }
    }

    // 2. `statistics`: ESPN `/stats` uses `{ categories: [{ names, statistics: [{ season, stats }] }] }`
    if (Array.isArray(block.statistics) && block.statistics.length > 0) {
      const statRows = block.statistics as Array<Record<string, unknown>>;
      // Sort descending by season year when available so current season comes first
      const sorted = [...statRows].sort((a, b) => {
        const ya = Number((a.season as { year?: number })?.year ?? 0);
        const yb = Number((b.season as { year?: number })?.year ?? 0);
        return yb - ya;
      });
      const current = sorted.find((r) => Array.isArray(r.stats) && r.stats.length > 0);
      if (current && Array.isArray(current.stats) && names) {
        const vals = current.stats as unknown[];
        for (let i = 0; i < Math.min(names.length, vals.length); i += 1) {
          setIfMissing(names[i], vals[i]);
        }
      }
    }

    // 3. Direct object array `stats: [{ name, value, displayValue }]`
    if (Array.isArray(block.stats)) {
      for (const item of block.stats as Array<Record<string, unknown>>) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          const val = item.value ?? item.displayValue;
          setIfMissing(String(item.name ?? ''), val);
          setIfMissing(String(item.abbreviation ?? ''), val);
          setIfMissing(String(item.shortDisplayName ?? ''), val);
        }
      }
    }

    // Recurse into `categories` if present
    if (Array.isArray(block.categories)) {
      for (const cat of block.categories as Array<Record<string, unknown>>) {
        if (cat && typeof cat === 'object') {
          inspectBlock(cat);
        }
      }
    }
  };

  const root = payload as Record<string, unknown>;
  if (root.statistics && typeof root.statistics === 'object') {
    inspectBlock(root.statistics as Record<string, unknown>);
  }
  if (Array.isArray(root.categories)) {
    for (const cat of root.categories as Array<Record<string, unknown>>) {
      if (cat && typeof cat === 'object') inspectBlock(cat);
    }
  }
  if (root.splits && typeof root.splits === 'object') {
    inspectBlock(root.splits as Record<string, unknown>);
  }
  inspectBlock(root);

  return statMap;
}

function lookupStat(map: Map<string, number>, aliases: string[]): number | null {
  for (const alias of aliases) {
    const k = normalizeStatKey(alias);
    if (map.has(k)) {
      const val = map.get(k)!;
      if (Number.isFinite(val)) return val;
    }
  }
  return null;
}

function perMatchAvg(total: number | null, appearances: number | null): number | null {
  if (total === null || appearances === null || appearances <= 0) return null;
  return Number((total / appearances).toFixed(2));
}

function buildSummaryFromPayload(
  athleteId: string,
  payload: Record<string, unknown>
): PlayerSeasonStatsSummary | null {
  const statMap = collectSeasonStatMap(payload);
  if (statMap.size === 0) return null;

  const appearances = lookupStat(statMap, [
    'appearances',
    'gamesplayed',
    'gp',
    'app',
    'matchesplayed',
    'starts',
  ]);

  const goals = lookupStat(statMap, ['totalgoals', 'goals', 'g']);
  const assists = lookupStat(statMap, ['goalassists', 'assists', 'a']);
  const shots = lookupStat(statMap, ['totalshots', 'shots', 'sh']);
  const shotsOnTarget = lookupStat(statMap, [
    'shotsontarget',
    'shotsongoal',
    'sog',
    'sot',
    'st',
  ]);
  const tacklesRaw = lookupStat(statMap, ['totaltackles', 'tackles', 'tkl', 'tk']);
  const interceptionsRaw = lookupStat(statMap, ['interceptions', 'int']);
  const tackles =
    tacklesRaw !== null || interceptionsRaw !== null
      ? (tacklesRaw ?? 0) + (interceptionsRaw ?? 0)
      : null;
  const foulsCommitted = lookupStat(statMap, ['foulscommitted', 'fc', 'fouls']);
  const passes = lookupStat(statMap, ['totalpasses', 'passes', 'ps']);
  const passAccuracyPct = lookupStat(statMap, [
    'passcompletionpct',
    'passpct',
    'passaccuracy',
    'accuratepasspct',
  ]);
  const saves = lookupStat(statMap, ['saves', 'sv']);
  const offsides = lookupStat(statMap, ['offsides', 'of', 'off']);
  const yellowCards = lookupStat(statMap, ['yellowcards', 'yc']);
  const redCards = lookupStat(statMap, ['redcards', 'rc']);

  const hasAnyStat = [
    appearances,
    goals,
    assists,
    shots,
    shotsOnTarget,
    tackles,
    foulsCommitted,
    passes,
    saves,
    offsides,
  ].some((v) => v !== null);

  if (!hasAnyStat) return null;

  const athleteObj = (payload.athlete ?? {}) as {
    headshot?: { href?: string };
    position?: { abbreviation?: string; displayName?: string };
    jersey?: string | number;
    citizenship?: string;
    nationality?: string;
    flag?: { alt?: string };
    birthPlace?: { country?: string };
  };

  const rawNationality =
    athleteObj.citizenship ||
    athleteObj.nationality ||
    athleteObj.flag?.alt ||
    athleteObj.birthPlace?.country ||
    '';
  const nationality = rawNationality.trim() || undefined;

  return {
    athleteId,
    appearances: appearances !== null && appearances > 0 ? Math.round(appearances) : null,
    headshotUrl: athleteObj.headshot?.href || undefined,
    position: athleteObj.position?.abbreviation || athleteObj.position?.displayName || undefined,
    jersey: athleteObj.jersey !== undefined ? String(athleteObj.jersey) : undefined,
    nationality,
    totals: {
      goals,
      assists,
      shots,
      shotsOnTarget,
      tackles: tacklesRaw,
      interceptions: interceptionsRaw,
      foulsCommitted,
      passes,
      passAccuracyPct,
      saves,
      offsides,
      yellowCards,
      redCards,
    },
    perMatch: {
      goals: perMatchAvg(goals, appearances),
      assists: perMatchAvg(assists, appearances),
      shots: perMatchAvg(shots, appearances),
      shotsOnTarget: perMatchAvg(shotsOnTarget, appearances),
      tackles: perMatchAvg(tackles, appearances),
      foulsCommitted: perMatchAvg(foulsCommitted, appearances),
      passes: perMatchAvg(passes, appearances),
      passAccuracyPct:
        passAccuracyPct !== null ? Number(passAccuracyPct.toFixed(1)) : null,
      saves: perMatchAvg(saves, appearances),
      offsides: perMatchAvg(offsides, appearances),
    },
  };
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 3500
): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown> | null;
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches real ESPN season statistics for an athlete on-demand (in-memory cached, 3500ms timeout).
 * Primary:  https://site.web.api.espn.com/apis/common/v3/sports/soccer/athletes/{id}/overview
 * Fallback: https://site.web.api.espn.com/apis/common/v3/sports/soccer/athletes/{id}/stats
 * Returns null cleanly if ESPN has no season stats — NEVER invents numbers.
 */
export async function fetchEspnPlayerSeasonStats(
  athleteId?: string | null
): Promise<PlayerSeasonStatsSummary | null> {
  const cleanId = String(athleteId ?? '').trim();
  if (!cleanId || !/^\d+$/.test(cleanId)) return null;

  if (SEASON_STATS_CACHE.has(cleanId)) {
    return SEASON_STATS_CACHE.get(cleanId) ?? null;
  }
  if (IN_FLIGHT_REQUESTS.has(cleanId)) {
    return IN_FLIGHT_REQUESTS.get(cleanId)!;
  }

  const promise = (async (): Promise<PlayerSeasonStatsSummary | null> => {
    const overviewUrl = `https://site.web.api.espn.com/apis/common/v3/sports/soccer/athletes/${encodeURIComponent(
      cleanId
    )}/overview`;
    const overviewJson = await fetchJsonWithTimeout(overviewUrl, 3500);
    if (overviewJson) {
      const parsed = buildSummaryFromPayload(cleanId, overviewJson);
      if (parsed) {
        SEASON_STATS_CACHE.set(cleanId, parsed);
        return parsed;
      }
    }

    const statsUrl = `https://site.web.api.espn.com/apis/common/v3/sports/soccer/athletes/${encodeURIComponent(
      cleanId
    )}/stats`;
    const statsJson = await fetchJsonWithTimeout(statsUrl, 3500);
    if (statsJson) {
      const parsed = buildSummaryFromPayload(cleanId, statsJson);
      if (parsed) {
        SEASON_STATS_CACHE.set(cleanId, parsed);
        return parsed;
      }
    }

    SEASON_STATS_CACHE.set(cleanId, null);
    return null;
  })().finally(() => {
    IN_FLIGHT_REQUESTS.delete(cleanId);
  });

  IN_FLIGHT_REQUESTS.set(cleanId, promise);
  return promise;
}

export function getCachedEspnPlayerSeasonStats(
  athleteId?: string | null
): PlayerSeasonStatsSummary | null | undefined {
  const cleanId = String(athleteId ?? '').trim();
  if (!cleanId || !/^\d+$/.test(cleanId)) return null;
  return SEASON_STATS_CACHE.has(cleanId) ? SEASON_STATS_CACHE.get(cleanId) : undefined;
}

export function getEspnPlayerHeadshotUrl(athleteId?: string | null): string | undefined {
  const cleanId = String(athleteId ?? '').trim();
  if (!cleanId || !/^\d+$/.test(cleanId)) return undefined;
  return `https://a.espncdn.com/i/headshots/soccer/players/full/${cleanId}.png`;
}
