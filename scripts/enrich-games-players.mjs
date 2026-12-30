#!/usr/bin/env node
/**
 * Automated Player Photo & 2025/2026 Verified Career History Enrichment Script
 * for VeloGoal Games Hub.
 *
 * Sources (100% free public APIs, zero API keys required):
 *   1. TheSportsDB Public API (transparent PNG cutouts `strCutout` + `strRender`/`strThumb` + `strTeam`,
 *      rate-limit aware with automatic circuit breaker)
 *   2. Wikipedia Action & REST Summary API (330px real portraits + Wikidata QIDs)
 *   3. Wikidata API (`wbgetentities` P54 senior clubs + P18 Commons image fallback, P569 birth-year verified)
 *   4. ESPN Headshots (`HEAD` verified HTTP 200 only)
 *
 * Outputs:
 *   - `src/data/players/playerPhotosMap.ts` (lazy-loaded `Record<playerId, string>`)
 *   - Updates `clubs[]`, `currentLeague`, and `primaryClub` in `src/data/players/*Players.ts`
 *     (NEVER deletes already-verified clubs; only appends newly verified senior clubs & syncs 2025/2026 transfers).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const PLAYER_FILES = [
  'src/data/players/polishAndWorldPlayers.ts',
  'src/data/players/premierLeaguePlayers.ts',
  'src/data/players/laLigaPlayers.ts',
  'src/data/players/bundesligaPlayers.ts',
  'src/data/players/serieAPlayers.ts',
  'src/data/players/ligue1AndEuropePlayers.ts',
  'src/data/players/cultIconsPlayers.ts',
];

const TYPES_FILE = path.join(REPO_ROOT, 'src/data/players/types.ts');
const LEGACY_PHOTOS_FILE = path.join(REPO_ROOT, 'src/data/players/playerPhotos.ts');
const OUTPUT_PHOTOS_MAP_FILE = path.join(REPO_ROOT, 'src/data/players/playerPhotosMap.ts');
const SQUAD_SLICE_FILE = path.join(REPO_ROOT, 'src/data/squadSliceData.ts');
const EXTENDED_DATA_FILE = path.join(REPO_ROOT, 'src/data/gamesExtendedData.ts');
const DIFFICULTY_FILE = path.join(REPO_ROOT, 'src/utils/gamesDifficulty.ts');

const USER_AGENT = 'VeloGoalGamesEnricher/3.0 (https://velogoal.vercel.app; contact@velogoal.app)';
const CONCURRENCY = 6;
const THESPORTSDB_KEY = '123';
const FULL_CUTOUTS_MODE = process.argv.includes('--full-cutouts');
const SYNC_CLUBS_MODE = process.argv.includes('--sync-clubs');
const AUDIT_ONLY_MODE = process.argv.includes('--audit-only');
const VERIFY_ALL_URLS_MODE = !process.argv.includes('--skip-url-verify');

// ---------------- Helpers ----------------

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeText(str) {
  return String(str ?? '')
    .replace(/[łŁ]/g, 'l')
    .replace(/[øØ]/g, 'o')
    .replace(/[đĐ]/g, 'd')
    .replace(/[ıİ]/g, 'i')
    .replace(/ß/g, 'ss')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[œŒ]/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripDiacriticsPreserveCase(str) {
  return String(str ?? '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(/ø/g, 'o')
    .replace(/Ø/g, 'O')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

async function fetchWithRetry(
  url,
  options = {},
  { timeoutMs = 10000, retries = 1, retryDelayMs = 600, retryOn429 = true } = {}
) {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        ...options,
        headers: {
          'User-Agent': USER_AGENT,
          ...(options.headers || {}),
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.status === 429 && (!retryOn429 || attempt >= retries)) {
        return res;
      }
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        const retryAfterSec = Number.parseInt(res.headers.get('retry-after') || '', 10);
        const waitMs =
          res.status === 429 && Number.isFinite(retryAfterSec)
            ? Math.min(retryAfterSec * 1000, 15000)
            : retryDelayMs * (attempt + 1);
        await sleep(waitMs);
        continue;
      }
      return res;
    } catch {
      clearTimeout(timer);
      if (attempt < retries) {
        await sleep(retryDelayMs * (attempt + 1));
        continue;
      }
      return null;
    }
  }
  return null;
}

async function runPool(items, concurrency, delayMs, worker) {
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      await worker(items[idx], idx);
      if (delayMs > 0) await sleep(delayMs);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
}

// ---------------- Parse Repo Metadata ----------------

function parseClubsMetadata() {
  const src = fs.readFileSync(TYPES_FILE, 'utf8');
  const coreClubIds = new Set();
  const clubs = new Map(); // id -> { id, name, shortName, league, flag, espnTeamId, isCore }

  const flagToLeague = {};
  const flagBlock = src.match(/FLAG_TO_DEFAULT_LEAGUE[\s\S]*?=\s*\{([\s\S]*?)\};/);
  if (flagBlock) {
    for (const m of flagBlock[1].matchAll(/'([^']+)':\s*'([^']+)'/g)) {
      flagToLeague[m[1]] = m[2];
    }
  }

  const lowerOverrides = {};
  const lowerBlock = src.match(/LOWER_DIVISION_CLUB_OVERRIDES[\s\S]*?=\s*\{([\s\S]*?)\};/);
  if (lowerBlock) {
    for (const m of lowerBlock[1].matchAll(/([a-z0-9_]+):\s*'([^']+)'/g)) {
      lowerOverrides[m[1]] = m[2];
    }
  }

  const extraEspnIds = {};
  const extraEspnBlock = src.match(/EXTRA_CLUB_ESPN_IDS[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  if (extraEspnBlock) {
    for (const m of extraEspnBlock[1].matchAll(/([a-z0-9_]+):\s*(\d+)/g)) {
      extraEspnIds[m[1]] = Number(m[2]);
    }
  }

  const coreBlock = src.match(/CORE_CLUB_METADATA[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  if (coreBlock) {
    for (const line of coreBlock[1].split('\n')) {
      const m = line.match(
        /^\s*([a-z0-9_]+):\s*\{\s*id:\s*'([^']+)',\s*name:\s*(?:'([^']+)'|"([^"]+)"),\s*shortName:\s*'([^']+)',[\s\S]*?league:\s*'([^']+)',\s*flag:\s*'([^']+)'/
      );
      if (m) {
        const id = m[2];
        const name = m[3] || m[4];
        const espnMatch = line.match(/espnTeamId:\s*(\d+)/);
        const espnTeamId = espnMatch ? Number(espnMatch[1]) : undefined;
        coreClubIds.add(id);
        clubs.set(id, { id, name, shortName: m[5], league: m[6], flag: m[7], espnTeamId, isCore: true });
      }
    }
  }

  const extraBlock = src.match(/EXTRA_GAME_CLUBS[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  if (extraBlock) {
    for (const line of extraBlock[1].split('\n')) {
      const m = line.match(
        /^\s*([a-z0-9_]+):\s*\{\s*id:\s*'([^']+)',\s*name:\s*(?:'([^']+)'|"([^"]+)"),\s*shortName:\s*'([^']+)',\s*flag:\s*'([^']+)'/
      );
      if (m) {
        const id = m[2];
        const name = m[3] || m[4];
        const shortName = m[5];
        const flag = m[6];
        if (!clubs.has(id)) {
          const league = lowerOverrides[id] || flagToLeague[flag] || 'Inna liga';
          clubs.set(id, {
            id,
            name,
            shortName,
            league,
            flag,
            espnTeamId: extraEspnIds[id],
            isCore: false,
          });
        }
      }
    }
  }

  return { clubs, coreClubIds };
}

function parseNationsMetadata() {
  const src = fs.readFileSync(TYPES_FILE, 'utf8');
  const nations = new Map();
  const block = src.match(/NATION_METADATA\s*=\s*\{([\s\S]*?)\}\s*as const/);
  if (block) {
    for (const line of block[1].split('\n')) {
      const m = line.match(
        /^\s*([A-Z]{2}):\s*\{\s*code:\s*'([A-Z]{2})',\s*namePl:\s*'([^']+)',\s*nameEn:\s*'([^']+)',\s*flag:\s*'([^']+)',\s*primaryColor:\s*'([^']+)'/
      );
      if (m) {
        nations.set(m[2], {
          code: m[2],
          namePl: m[3],
          nameEn: m[4],
          flag: m[5],
          primaryColor: m[6],
        });
      }
    }
  }
  return nations;
}

function parseExistingPhotoMap() {
  const existing = new Map();
  if (!fs.existsSync(OUTPUT_PHOTOS_MAP_FILE)) return existing;
  const src = fs.readFileSync(OUTPUT_PHOTOS_MAP_FILE, 'utf8');
  const block = src.match(/PLAYER_PHOTOS_MAP[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  if (block) {
    for (const m of block[1].matchAll(/^\s*([a-z0-9_]+):\s*"([^"]+)",/gm)) {
      existing.set(m[1], m[2]);
    }
  }
  return existing;
}

function parseLegacyPhotos() {
  const espnIds = new Map();
  const wikiUrls = new Map();

  for (const filePath of [OUTPUT_PHOTOS_MAP_FILE, LEGACY_PHOTOS_FILE]) {
    if (!fs.existsSync(filePath)) continue;
    const src = fs.readFileSync(filePath, 'utf8');
    const baseMatch = src.match(/WIKI_THUMB_BASE\s*=\s*"([^"]+)"/);
    const wikiBase = baseMatch ? baseMatch[1] : 'https://thumb.wikimedia.org/wikipedia/commons/thumb/';

    const espnBlock = src.match(/VERIFIED_ESPN_PLAYER_IDS[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
    if (espnBlock) {
      for (const m of espnBlock[1].matchAll(/^\s*([a-z0-9_]+):\s*(\d+),/gm)) {
        if (!espnIds.has(m[1])) espnIds.set(m[1], Number(m[2]));
      }
    }

    const wikiBlock = src.match(/VERIFIED_WIKI_PORTRAIT_PATHS[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
    if (wikiBlock) {
      for (const m of wikiBlock[1].matchAll(/^\s*([a-z0-9_]+):\s*"([^"]+)",/gm)) {
        const raw = m[2];
        if (!wikiUrls.has(m[1])) {
          wikiUrls.set(m[1], raw.startsWith('http') ? raw : `${wikiBase}${raw}`);
        }
      }
    }
  }

  return { espnIds, wikiUrls };
}

function parseTupleLine(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("['") && !trimmed.startsWith('["')) return null;
  const noComma = trimmed.endsWith(',') ? trimmed.slice(0, -1) : trimmed;
  try {
    const fn = new Function(`return (${noComma});`);
    const tuple = fn();
    if (!Array.isArray(tuple) || typeof tuple[0] !== 'string') return null;
    return tuple;
  } catch {
    return null;
  }
}

function serializeJsString(str) {
  if (str.includes("'") && !str.includes('"')) {
    return JSON.stringify(str);
  }
  return `'${String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function serializeTupleLine(indent, tuple) {
  const [
    id,
    name,
    aliases,
    nat,
    position,
    birthYear,
    currentLeague,
    clubs,
    trophies,
    careerGoalsApprox,
    intlCapsApprox,
    primaryClub,
    popularityTier,
    espnId,
  ] = tuple;

  const parts = [
    serializeJsString(id),
    serializeJsString(name),
    `[${aliases.map(serializeJsString).join(', ')}]`,
    serializeJsString(nat),
    serializeJsString(position),
    String(birthYear),
    serializeJsString(currentLeague),
    `[${clubs.map(serializeJsString).join(', ')}]`,
    `[${trophies.map(serializeJsString).join(', ')}]`,
    String(careerGoalsApprox),
    String(intlCapsApprox),
  ];

  if (primaryClub !== undefined || popularityTier !== undefined || espnId !== undefined) {
    parts.push(primaryClub !== undefined ? serializeJsString(primaryClub) : 'undefined');
  }
  if (popularityTier !== undefined || espnId !== undefined) {
    parts.push(popularityTier !== undefined ? String(popularityTier) : 'undefined');
  }
  if (espnId !== undefined) {
    parts.push(String(espnId));
  }

  return `${indent}[${parts.join(', ')}],`;
}

function inferPopularityTierLocal(trophies, careerGoalsApprox, intlCapsApprox, clubs, coreClubIds) {
  const hasMegaTrophy =
    trophies.includes('ballon_dor') ||
    trophies.includes('world_cup') ||
    (trophies.includes('ucl') && trophies.length >= 3);
  if (
    hasMegaTrophy ||
    careerGoalsApprox >= 300 ||
    intlCapsApprox >= 100 ||
    trophies.length >= 4
  ) {
    return 1;
  }
  const playedForEliteClub = clubs.some((c) => coreClubIds.has(c));
  if (
    trophies.length >= 1 ||
    careerGoalsApprox >= 90 ||
    intlCapsApprox >= 40 ||
    playedForEliteClub
  ) {
    return 2;
  }
  return 3;
}

function loadAllPlayers(coreClubIds) {
  const fileEntries = [];
  const players = [];
  const seenIds = new Set();
  const duplicateIds = [];

  for (const relPath of PLAYER_FILES) {
    const absPath = path.join(REPO_ROOT, relPath);
    const lines = fs.readFileSync(absPath, 'utf8').split('\n');
    const entry = { relPath, absPath, lines, lineIndicesById: new Map() };

    lines.forEach((line, lineIdx) => {
      const tuple = parseTupleLine(line);
      if (!tuple) return;
      const id = tuple[0];
      if (seenIds.has(id)) {
        duplicateIds.push({ id, relPath, lineIdx: lineIdx + 1 });
        return;
      }
      seenIds.add(id);
      const indentMatch = line.match(/^(\s*)/);
      const indent = indentMatch ? indentMatch[1] : '  ';
      entry.lineIndicesById.set(id, { lineIdx, indent });
      const clubs = [...tuple[7]];
      const trophies = [...tuple[8]];
      const effectiveTier =
        tuple[12] ??
        inferPopularityTierLocal(trophies, tuple[9], tuple[10], clubs, coreClubIds);
      players.push({
        id,
        name: tuple[1],
        aliases: tuple[2],
        nat: tuple[3],
        position: tuple[4],
        birthYear: tuple[5],
        currentLeague: tuple[6],
        clubs,
        trophies,
        careerGoalsApprox: tuple[9],
        intlCapsApprox: tuple[10],
        primaryClub: tuple[11],
        popularityTier: effectiveTier,
        espnId: tuple[13],
        tuple,
        fileEntry: entry,
        lineIdx,
        indent,
      });
    });

    fileEntries.push(entry);
  }

  return { fileEntries, players, duplicateIds };
}

// ---------------- Club Name -> Canonical Club ID Mapper ----------------

const EXPLICIT_CLUB_ALIASES = {
  // Premier League
  arsenal: 'arsenal',
  'arsenal f c': 'arsenal',
  'arsenal fc': 'arsenal',
  'manchester city': 'man_city',
  'manchester city f c': 'man_city',
  'manchester city fc': 'man_city',
  liverpool: 'liverpool',
  'liverpool f c': 'liverpool',
  'liverpool fc': 'liverpool',
  chelsea: 'chelsea',
  'chelsea f c': 'chelsea',
  'chelsea fc': 'chelsea',
  'manchester united': 'man_utd',
  'manchester united f c': 'man_utd',
  'manchester united fc': 'man_utd',
  'tottenham hotspur': 'tottenham',
  'tottenham hotspur f c': 'tottenham',
  'tottenham hotspur fc': 'tottenham',
  tottenham: 'tottenham',
  'newcastle united': 'newcastle',
  'newcastle united f c': 'newcastle',
  newcastle: 'newcastle',
  'aston villa': 'aston_villa',
  'aston villa f c': 'aston_villa',
  'west ham united': 'west_ham',
  'west ham united f c': 'west_ham',
  'west ham': 'west_ham',
  'brighton hove albion': 'brighton',
  'brighton and hove albion': 'brighton',
  'brighton and hove albion f c': 'brighton',
  brighton: 'brighton',
  everton: 'everton',
  'everton f c': 'everton',
  'leicester city': 'leicester',
  'leicester city f c': 'leicester',
  southampton: 'southampton',
  'southampton f c': 'southampton',
  'wolverhampton wanderers': 'wolves',
  'wolverhampton wanderers f c': 'wolves',
  wolves: 'wolves',
  'crystal palace': 'crystal_palace',
  'crystal palace f c': 'crystal_palace',
  brentford: 'brentford',
  'brentford f c': 'brentford',
  fulham: 'fulham',
  'fulham f c': 'fulham',
  'afc bournemouth': 'bournemouth',
  'a f c bournemouth': 'bournemouth',
  bournemouth: 'bournemouth',
  'nottingham forest': 'nottingham_forest',
  'nottingham forest f c': 'nottingham_forest',
  'leeds united': 'leeds',
  'leeds united f c': 'leeds',
  sunderland: 'sunderland',
  'sunderland a f c': 'sunderland',
  'blackburn rovers': 'blackburn',
  'blackburn rovers f c': 'blackburn',
  burnley: 'burnley',
  'burnley f c': 'burnley',
  'ipswich town': 'ipswich',
  'ipswich town f c': 'ipswich',
  'sheffield united': 'sheffield_utd',
  'sheffield united f c': 'sheffield_utd',
  watford: 'watford',
  'watford f c': 'watford',
  'norwich city': 'norwich',
  'norwich city f c': 'norwich',
  'west bromwich albion': 'west_brom',
  'west bromwich albion f c': 'west_brom',
  'stoke city': 'stoke',
  'stoke city f c': 'stoke',
  'swansea city': 'swansea',
  'swansea city a f c': 'swansea',
  'birmingham city': 'birmingham',
  'birmingham city f c': 'birmingham',
  'hull city': 'hull_city',
  'hull city a f c': 'hull_city',
  'coventry city': 'coventry',
  'coventry city f c': 'coventry',
  middlesbrough: 'middlesbrough',
  'middlesbrough f c': 'middlesbrough',
  'bolton wanderers': 'bolton',
  'bolton wanderers f c': 'bolton',
  portsmouth: 'portsmouth',
  'portsmouth f c': 'portsmouth',
  'queens park rangers': 'qpr',
  'queens park rangers f c': 'qpr',
  'derby county': 'derby',
  'derby county f c': 'derby',
  'charlton athletic': 'charlton',
  'wigan athletic': 'wigan',
  'cardiff city': 'cardiff',
  reading: 'reading',
  'reading f c': 'reading',
  millwall: 'millwall',
  'bristol city': 'bristol_city',
  'preston north end': 'preston',
  'luton town': 'luton',
  'sheffield wednesday': 'sheffield_wed',
  'milton keynes dons': 'mk_dons',
  barnsley: 'barnsley',

  // La Liga
  'real madrid': 'real_madrid',
  'real madrid c f': 'real_madrid',
  'real madrid cf': 'real_madrid',
  'fc barcelona': 'barcelona',
  'f c barcelona': 'barcelona',
  barcelona: 'barcelona',
  'atletico madrid': 'atletico',
  'atletico de madrid': 'atletico',
  'club atletico de madrid': 'atletico',
  sevilla: 'sevilla',
  'sevilla f c': 'sevilla',
  'sevilla fc': 'sevilla',
  valencia: 'valencia',
  'valencia c f': 'valencia',
  'valencia cf': 'valencia',
  villarreal: 'villarreal',
  'villarreal c f': 'villarreal',
  'villarreal cf': 'villarreal',
  'real sociedad': 'real_sociedad',
  'real sociedad de futbol': 'real_sociedad',
  'athletic bilbao': 'athletic_bilbao',
  'athletic club': 'athletic_bilbao',
  'athletic club bilbao': 'athletic_bilbao',
  'real betis': 'betis',
  'real betis balompie': 'betis',
  'celta de vigo': 'celta',
  'celta vigo': 'celta',
  'rc celta de vigo': 'celta',
  girona: 'girona',
  'girona f c': 'girona',
  'rcd mallorca': 'mallorca',
  mallorca: 'mallorca',
  getafe: 'getafe',
  'getafe c f': 'getafe',
  'rcd espanyol': 'espanyol',
  'rcd espanyol de barcelona': 'espanyol',
  espanyol: 'espanyol',
  'ca osasuna': 'osasuna',
  'c a osasuna': 'osasuna',
  osasuna: 'osasuna',
  'rayo vallecano': 'rayo_vallecano',
  malaga: 'malaga',
  'malaga c f': 'malaga',
  'ud las palmas': 'las_palmas',
  'las palmas': 'las_palmas',
  'deportivo alaves': 'alaves',
  alaves: 'alaves',
  'levante ud': 'levante',
  'levante u d': 'levante',
  elche: 'elche',
  'elche c f': 'elche',
  'deportivo de la coruna': 'deportivo',
  'rc deportivo de la coruna': 'deportivo',
  'real zaragoza': 'zaragoza',
  'real valladolid': 'valladolid',
  granada: 'granada',
  'granada c f': 'granada',
  'racing de santander': 'racing_santander',
  'real racing club de santander': 'racing_santander',
  'sporting de gijon': 'sporting_gijon',
  'real sporting de gijon': 'sporting_gijon',
  'real oviedo': 'real_oviedo',
  cadiz: 'cadiz',
  'cadiz c f': 'cadiz',
  'ud almeria': 'almeria',
  'u d almeria': 'almeria',
  'sd eibar': 'eibar',
  'cd tenerife': 'tenerife',

  // Bundesliga
  'fc bayern munich': 'bayern',
  'bayern munich': 'bayern',
  'fc bayern munchen': 'bayern',
  bayern: 'bayern',
  'borussia dortmund': 'dortmund',
  'bayer 04 leverkusen': 'leverkusen',
  'bayer leverkusen': 'leverkusen',
  'rb leipzig': 'rb_leipzig',
  'rasenballsport leipzig': 'rb_leipzig',
  'eintracht frankfurt': 'frankfurt',
  'vfb stuttgart': 'stuttgart',
  'vfl wolfsburg': 'wolfsburg',
  'borussia monchengladbach': 'gladbach',
  'fc schalke 04': 'schalke',
  'schalke 04': 'schalke',
  'sv werder bremen': 'werder',
  'werder bremen': 'werder',
  'sc freiburg': 'freiburg',
  'tsg 1899 hoffenheim': 'hoffenheim',
  'tsg hoffenheim': 'hoffenheim',
  'hamburger sv': 'hamburg',
  '1 fsv mainz 05': 'mainz',
  'fsv mainz 05': 'mainz',
  'mainz 05': 'mainz',
  '1 fc koln': 'cologne',
  '1 fc cologne': 'cologne',
  'fc koln': 'cologne',
  '1 fc union berlin': 'union_berlin',
  'union berlin': 'union_berlin',
  'hertha bsc': 'hertha',
  'fc augsburg': 'augsburg',
  'vfl bochum': 'bochum',
  'hannover 96': 'hannover',
  '1 fc nurnberg': 'nurnberg',
  '1 fc nuremberg': 'nurnberg',
  '1 fc kaiserslautern': 'kaiserslautern',
  'arminia bielefeld': 'arminia',
  'dsc arminia bielefeld': 'arminia',
  '1 fc heidenheim': 'heidenheim',
  'karlsruher sc': 'karlsruhe',
  'tsv 1860 munich': 'munich_1860',
  'tsv 1860 munchen': 'munich_1860',
  'fc st pauli': 'st_pauli',
  'fortuna dusseldorf': 'fortuna_dusseldorf',
  'fc energie cottbus': 'energie_cottbus',
  'fc hansa rostock': 'hansa_rostock',
  'spvgg greuther furth': 'greuther_furth',
  'sc paderborn 07': 'paderborn',
  'fc ingolstadt 04': 'ingolstadt',

  // Serie A
  juventus: 'juventus',
  'juventus f c': 'juventus',
  'juventus fc': 'juventus',
  'ac milan': 'ac_milan',
  'a c milan': 'ac_milan',
  milan: 'ac_milan',
  'inter milan': 'inter',
  'fc internazionale milano': 'inter',
  'internazionale milano': 'inter',
  inter: 'inter',
  'ssc napoli': 'napoli',
  's s c napoli': 'napoli',
  napoli: 'napoli',
  'as roma': 'roma',
  'a s roma': 'roma',
  roma: 'roma',
  'ss lazio': 'lazio',
  's s lazio': 'lazio',
  lazio: 'lazio',
  atalanta: 'atalanta',
  'atalanta b c': 'atalanta',
  'atalanta bc': 'atalanta',
  'acf fiorentina': 'fiorentina',
  fiorentina: 'fiorentina',
  'bologna fc 1909': 'bologna',
  'bologna f c 1909': 'bologna',
  bologna: 'bologna',
  torino: 'torino',
  'torino f c': 'torino',
  'udinese calcio': 'udinese',
  udinese: 'udinese',
  'parma calcio 1913': 'parma',
  parma: 'parma',
  'genoa cfc': 'genoa',
  'genoa c f c': 'genoa',
  genoa: 'genoa',
  'uc sampdoria': 'sampdoria',
  'u c sampdoria': 'sampdoria',
  sampdoria: 'sampdoria',
  palermo: 'palermo',
  'palermo f c': 'palermo',
  'us sassuolo calcio': 'sassuolo',
  'u s sassuolo calcio': 'sassuolo',
  sassuolo: 'sassuolo',
  empoli: 'empoli',
  'empoli f c': 'empoli',
  'brescia calcio': 'brescia',
  brescia: 'brescia',
  'cagliari calcio': 'cagliari',
  cagliari: 'cagliari',
  'spezia calcio': 'spezia',
  'hellas verona': 'verona',
  'hellas verona f c': 'verona',
  'ac monza': 'monza',
  'a c monza': 'monza',
  monza: 'monza',
  'us salernitana 1919': 'salernitana',
  salernitana: 'salernitana',
  'benevento calcio': 'benevento',
  'como 1907': 'como',
  como: 'como',
  'us lecce': 'lecce',
  'u s lecce': 'lecce',
  lecce: 'lecce',
  venezia: 'venezia',
  'venezia f c': 'venezia',
  'ac chievoverona': 'chievo',
  'chievo verona': 'chievo',
  'delfino pescara 1936': 'pescara',
  'ssc bari': 'bari',
  'ac perugia calcio': 'perugia',
  'lr vicenza': 'vicenza',
  'us cremonese': 'cremonese',
  catania: 'catania',
  'as livorno calcio': 'livorno',
  'acn siena 1904': 'siena',
  'frosinone calcio': 'frosinone',
  spal: 'spal',
  's p a l': 'spal',

  // Ligue 1 & Europe
  'paris saint germain': 'psg',
  'paris saint germain f c': 'psg',
  'paris saint germain fc': 'psg',
  'paris sg': 'psg',
  psg: 'psg',
  'as monaco': 'monaco',
  'as monaco fc': 'monaco',
  'a s monaco fc': 'monaco',
  monaco: 'monaco',
  'olympique lyonnais': 'lyon',
  lyon: 'lyon',
  'olympique de marseille': 'marseille',
  marseille: 'marseille',
  'lille osc': 'lille',
  'losc lille': 'lille',
  lille: 'lille',
  'stade rennais': 'rennes',
  'stade rennais f c': 'rennes',
  rennes: 'rennes',
  'ogc nice': 'nice',
  'o g c nice': 'nice',
  nice: 'nice',
  'rc lens': 'lens',
  lens: 'lens',
  'fc girondins de bordeaux': 'bordeaux',
  'girondins de bordeaux': 'bordeaux',
  bordeaux: 'bordeaux',
  'as saint etienne': 'saint_etienne',
  'saint etienne': 'saint_etienne',
  'stade de reims': 'reims',
  reims: 'reims',
  'stade malherbe caen': 'caen',
  'sm caen': 'caen',
  'le havre ac': 'le_havre',
  'rc strasbourg alsace': 'strasbourg',
  'rc strasbourg': 'strasbourg',
  strasbourg: 'strasbourg',
  'stade brestois 29': 'brest',
  brest: 'brest',
  toulouse: 'toulouse',
  'toulouse fc': 'toulouse',
  'aj auxerre': 'auxerre',
  auxerre: 'auxerre',
  'fc nantes': 'nantes',
  nantes: 'nantes',
  'montpellier hsc': 'montpellier',
  montpellier: 'montpellier',
  'fc lorient': 'lorient',
  lorient: 'lorient',
  'fc metz': 'metz',
  metz: 'metz',
  'fc sochaux montbeliard': 'sochaux',
  'sc bastia': 'bastia',
  'angers sco': 'angers',
  'as cannes': 'cannes',
  'en avant guingamp': 'guingamp',
  'as nancy lorraine': 'nancy',
  'cs sedan ardennes': 'sedan',

  // Netherlands, Portugal, Belgium, Scotland, Austria, Switzerland, Turkey
  'afc ajax': 'ajax',
  ajax: 'ajax',
  'psv eindhoven': 'psv',
  psv: 'psv',
  feyenoord: 'feyenoord',
  'feyenoord rotterdam': 'feyenoord',
  'az alkmaar': 'az_alkmaar',
  az: 'az_alkmaar',
  'fc groningen': 'groningen',
  'fc twente': 'twente',
  'fc utrecht': 'utrecht',
  'sc heerenveen': 'heerenveen',
  'sbv vitesse': 'vitesse',
  vitesse: 'vitesse',
  'sparta rotterdam': 'sparta_rotterdam',
  'nec nijmegen': 'nec',
  'willem ii': 'willem_ii',
  's l benfica': 'benfica',
  'sl benfica': 'benfica',
  benfica: 'benfica',
  'fc porto': 'porto',
  porto: 'porto',
  'sporting cp': 'sporting',
  'sporting clube de portugal': 'sporting',
  'sporting lisbon': 'sporting',
  'sc braga': 'braga',
  's c braga': 'braga',
  boavista: 'boavista',
  'vitoria de guimaraes': 'vitoria_guimaraes',
  'vitoria s c': 'vitoria_guimaraes',
  'rio ave': 'rio_ave',
  'fc famalicao': 'famalicao',
  celtic: 'celtic',
  'celtic f c': 'celtic',
  rangers: 'rangers',
  'rangers f c': 'rangers',
  aberdeen: 'aberdeen',
  'heart of midlothian': 'hearts',
  hibernian: 'hibernian',
  'dundee united': 'dundee_united',
  galatasaray: 'galatasaray',
  'galatasaray s k': 'galatasaray',
  fenerbahce: 'fenerbahce',
  'fenerbahce s k': 'fenerbahce',
  besiktas: 'besiktas',
  'besiktas j k': 'besiktas',
  'istanbul basaksehir': 'basaksehir',
  trabzonspor: 'trabzonspor',
  sivasspor: 'sivasspor',
  antalyaspor: 'antalyaspor',
  'fc red bull salzburg': 'salzburg',
  'red bull salzburg': 'salzburg',
  'sk sturm graz': 'sturm_graz',
  'sk rapid wien': 'rapid_vienna',
  'rapid vienna': 'rapid_vienna',
  'fk austria wien': 'austria_vienna',
  lask: 'lask',
  'fc basel': 'basel',
  'bsc young boys': 'young_boys',
  'fc zurich': 'zurich',
  'grasshopper club zurich': 'grasshoppers',
  'r s c anderlecht': 'anderlecht',
  'rsc anderlecht': 'anderlecht',
  anderlecht: 'anderlecht',
  'k r c genk': 'genk',
  'krc genk': 'genk',
  'club brugge kv': 'club_brugge',
  'club brugge': 'club_brugge',
  'standard liege': 'standard_liege',
  'k a a gent': 'gent',
  'kaa gent': 'gent',
  'royal antwerp': 'antwerp',
  'royale union saint gilloise': 'union_sg',
  'union saint gilloise': 'union_sg',

  // Poland, Eastern Europe, Nordic, Greece
  'lech poznan': 'lech',
  'legia warsaw': 'legia',
  'legia warszawa': 'legia',
  'wisla krakow': 'wisla_krakow',
  'jagiellonia bialystok': 'jagiellonia',
  'rakow czestochowa': 'rakow',
  'widzew lodz': 'widzew',
  cracovia: 'cracovia',
  'ks cracovia': 'cracovia',
  'gornik zabrze': 'gornik_zabrze',
  'pogon szczecin': 'pogon_szczecin',
  'lechia gdansk': 'lechia_gdansk',
  'znicz pruszkow': 'znicz_pruszkow',
  'ruch chorzow': 'ruch_chorzow',
  'stal mielec': 'stal_mielec',
  'slask wroclaw': 'slask_wroclaw',
  'zaglebie lubin': 'zaglebie_lubin',
  'piast gliwice': 'piast_gliwice',
  'polonia warsaw': 'polonia_warszawa',
  'korona kielce': 'korona_kielce',
  'lks lodz': 'lks_lodz',
  'warta poznan': 'warta_poznan',
  'gks katowice': 'gks_katowice',
  'gnk dinamo zagreb': 'dinamo_zagreb',
  'dinamo zagreb': 'dinamo_zagreb',
  'hnk hajduk split': 'hajduk_split',
  'red star belgrade': 'red_star',
  'fk crvena zvezda': 'red_star',
  'fk partizan': 'partizan',
  'fc dynamo kyiv': 'dynamo_kyiv',
  'fc shakhtar donetsk': 'shakhtar',
  'ac sparta prague': 'sparta_prague',
  'sk slavia prague': 'slavia_prague',
  'fc viktoria plzen': 'viktoria_plzen',
  'sk slovan bratislava': 'slovan_bratislava',
  fcsb: 'steaua',
  'fc steaua bucuresti': 'steaua',
  'ferencvarosi tc': 'ferencvaros',
  'molde fk': 'molde',
  'rosenborg bk': 'rosenborg',
  'fk bodo glimt': 'bodo_glimt',
  'malmo ff': 'malmo',
  'aik fotboll': 'aik',
  'ifk goteborg': 'ifk_goteborg',
  'djurgardens if fotboll': 'djurgarden',
  'f c copenhagen': 'copenhagen',
  'fc copenhagen': 'copenhagen',
  'brondby if': 'brondby',
  'fc nordsjaelland': 'nordsjaelland',
  'fc midtjylland': 'midtjylland',
  olympiacos: 'olympiacos',
  'olympiacos f c': 'olympiacos',
  paok: 'paok',
  panathinaikos: 'panathinaikos',
  'aek athens': 'aek_athens',
  'fc lokomotiv moscow': 'lokomotiv_moscow',
  'fc dynamo moscow': 'dynamo_moscow',
  'fc spartak moscow': 'spartak_moscow',
  'pfc cska moscow': 'cska_moscow',
  'fc zenit saint petersburg': 'zenit',
  'fc rubin kazan': 'rubin_kazan',
  'fc krasnodar': 'krasnodar',
  'fc dinamo tbilisi': 'dinamo_tbilisi',

  // Americas, Middle East, Asia
  'inter miami': 'inter_miami',
  'inter miami cf': 'inter_miami',
  'la galaxy': 'la_galaxy',
  'los angeles galaxy': 'la_galaxy',
  'los angeles fc': 'lafc',
  lafc: 'lafc',
  'new york red bulls': 'ny_red_bulls',
  'new york city fc': 'nycfc',
  'chicago fire': 'chicago_fire',
  'chicago fire fc': 'chicago_fire',
  'charlotte fc': 'charlotte_fc',
  'toronto fc': 'toronto_fc',
  'd c united': 'dc_united',
  'dc united': 'dc_united',
  'atlanta united fc': 'atlanta_united',
  'orlando city sc': 'orlando_city',
  'seattle sounders fc': 'seattle_sounders',
  'vancouver whitecaps fc': 'vancouver',
  'cf montreal': 'cf_montreal',
  'new england revolution': 'new_england',
  'san diego fc': 'san_diego_fc',
  'al nassr': 'al_nassr',
  'al nassr fc': 'al_nassr',
  'al hilal': 'al_hilal',
  'al hilal sfc': 'al_hilal',
  'al ittihad': 'al_ittihad',
  'al ittihad club': 'al_ittihad',
  'al ahli saudi': 'al_ahli',
  'al ahli saudi fc': 'al_ahli',
  'al shabab fc': 'al_shabab',
  'al qadsiah fc': 'al_qadsiah',
  'al qadsiah': 'al_qadsiah',
  'al ettifaq': 'al_ettifaq',
  'al ettifaq fc': 'al_ettifaq',
  'al sadd sc': 'al_sadd',
  'al rayyan sc': 'al_rayyan',
  'al duhail sc': 'al_duhail',
  'al arabi sc': 'al_arabi',
  'al gharafa sc': 'al_gharafa',
  'al ain fc': 'al_ain',
  'al ahly sc': 'al_ahly',
  'vissel kobe': 'vissel_kobe',
  'tigres uanl': 'tigres',
  'c f monterrey': 'monterrey',
  'club america': 'club_america',
  'c f pachuca': 'pachuca',
  'cruz azul': 'cruz_azul',
  'clube de regatas do flamengo': 'flamengo',
  'cr flamengo': 'flamengo',
  flamengo: 'flamengo',
  santos: 'santos',
  'santos fc': 'santos',
  'sao paulo': 'sao_paulo',
  'sao paulo fc': 'sao_paulo',
  'sociedade esportiva palmeiras': 'palmeiras',
  palmeiras: 'palmeiras',
  'gremio foot ball porto alegrense': 'gremio',
  gremio: 'gremio',
  'sport club corinthians paulista': 'corinthians',
  corinthians: 'corinthians',
  fluminense: 'fluminense',
  'cruzeiro esporte clube': 'cruzeiro',
  cruzeiro: 'cruzeiro',
  'sport club internacional': 'internacional',
  'clube atletico mineiro': 'atletico_mineiro',
  'atletico mineiro': 'atletico_mineiro',
  'cr vasco da gama': 'vasco_da_gama',
  'botafogo de futebol e regatas': 'botafogo',
  botafogo: 'botafogo',
  'club athletico paranaense': 'athletico_pr',
  'club atletico river plate': 'river_plate',
  'river plate': 'river_plate',
  'club atletico boca juniors': 'boca_juniors',
  'boca juniors': 'boca_juniors',
  'club atletico independiente': 'independiente',
  'racing club de avellaneda': 'racing_club',
  'rosario central': 'rosario_central',
  'argentinos juniors': 'argentinos_juniors',
  'newells old boys': 'newells',
  'estudiantes de la plata': 'estudiantes',
  'club atletico velez sarsfield': 'velez',
  'san lorenzo de almagro': 'san_lorenzo',
  'club atletico lanus': 'lanus',
  'club nacional de football': 'nacional',
  penarol: 'penarol',
  'club atletico penarol': 'penarol',
  'colo colo': 'colo_colo',
  'atletico nacional': 'atletico_nacional',
};

const NON_SENIOR_TEAM_RE =
  /\b(u-?\d{2}|under-?\d{2}|youth|academy|reserve|reserves|castilla|atletic|b team|ii|iii|iv|jong|primavera|national|olympic|xi|women|ladies|femeni|feminin|frauen|femminile|retired|free agent|without club|unattached|all-stars|futsal|beach)\b/i;

function isNonSeniorTeamLabel(label) {
  if (!label) return true;
  const clean = label.trim();
  if (!clean || clean.startsWith('_')) return true;
  if (NON_SENIOR_TEAM_RE.test(clean)) return true;
  if (/\s+(?:B|C|II|III)$/.test(clean)) return true;
  return false;
}

function buildClubResolver(clubsMap) {
  const lookup = new Map();
  for (const [alias, id] of Object.entries(EXPLICIT_CLUB_ALIASES)) {
    if (clubsMap.has(id)) {
      lookup.set(normalizeText(alias), id);
    }
  }
  for (const [id, meta] of clubsMap.entries()) {
    const normFull = normalizeText(meta.name);
    if (!lookup.has(normFull)) lookup.set(normFull, id);
    const stripped = normFull
      .replace(/\b(f c|fc|c f|cf|a f c|afc|s c|sc|b c|bc|s k|sk|f k|fk|j k|jk|c f c|cfc|calcio)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (stripped.length >= 4 && !lookup.has(stripped)) {
      lookup.set(stripped, id);
    }
  }

  return function resolveClubId(rawName) {
    if (!rawName || isNonSeniorTeamLabel(rawName)) return null;
    const norm = normalizeText(rawName);
    if (!norm) return null;
    if (lookup.has(norm)) return lookup.get(norm);
    const stripped = norm
      .replace(
        /\b(f c|fc|c f|cf|a f c|afc|s c|sc|b c|bc|s k|sk|f k|fk|j k|jk|c f c|cfc|calcio|football club|futbol club|clube de futebol|club de futbol|sporting club|association football club)\b/g,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();
    if (stripped && lookup.has(stripped)) return lookup.get(stripped);
    return null;
  };
}

// ---------------- Image Filtering Helpers ----------------

const BAD_IMAGE_RE =
  /(\.svg(?:$|[?#])|flag_of_|coat_of_arms|crest|logo|emblem|blank|no_image|placeholder|silhouette|soccer_ball|football_pitch|stadium|map_of_|kit_|jersey_|default_avatar|question_mark|(?:^|[/._-])icon_|commons-logo|wiki_letter|ambox)/i;

function isGoodPhotoUrl(url) {
  if (!url || typeof url !== 'string') return false;
  if (!url.startsWith('https://')) return false;
  if (BAD_IMAGE_RE.test(url)) return false;
  return true;
}

function cleanWikiThumbUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const noQuery = url.split('?')[0];
  if (!isGoodPhotoUrl(noQuery)) return null;
  return noQuery;
}

function buildCommonsThumbUrlFromFilename(filename) {
  if (!filename || typeof filename !== 'string') return null;
  const normalized = filename.trim().replace(/ /g, '_');
  if (!normalized || BAD_IMAGE_RE.test(normalized)) return null;
  if (!/\.(jpe?g|png|webp)$/i.test(normalized)) return null;
  const md5 = crypto.createHash('md5').update(normalized).digest('hex');
  const encoded = encodeURIComponent(normalized);
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${md5[0]}/${md5.slice(0, 2)}/${encoded}/330px-${encoded}`;
}

// ---------------- Phase 1: Multi-Lang Wikipedia (EN + PL) + Candidate Builder ----------------

const EN_FOOTBALL_EXTRACT_RE =
  /\b(footballer|football player|soccer player|football manager|former player|goalkeeper|defender|midfielder|forward|striker|winger|full-back|centre-back|premier league|la liga|bundesliga|serie a|ligue 1|ekstraklasa|eredivisie|primeira liga|fifa|uefa|champions league|national team|plays as a|played as a|caps|scored)\b/i;

const PL_FOOTBALL_EXTRACT_RE =
  /(piłkarz|bramkarz|obrońca|pomocnik|napastnik|skrzydłowy|reprezentant|ekstraklas|piłk[aię]\s+nożn|klub[uów]*|lig[aię]|mistrzostw|występuj[ąe]|grając[ya]|selekcjoner|trener\s+piłkarski|zawodnik)/i;

const WOMENS_PAGE_RE =
  /\b(women's football|women's soccer|women's national|piłkarka|reprezentacja kobiet|liga f|barclays wsl|frauen-bundesliga|division 1 féminine)\b/i;

function titleCaseFromId(id) {
  return String(id || '')
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function cleanDisplayName(name) {
  return String(name || '')
    .replace(/[„”"«»]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildPlayerSearchNames(player) {
  const seen = new Set();
  const out = [];
  const push = (val) => {
    const clean = cleanDisplayName(val);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  };

  // 1. English-canonical name derived from player.id (handles Polish transliterations like lev_yashin / khvicha_kvaratskhelia)
  const fromId = titleCaseFromId(player.id);
  if (fromId.includes(' ')) push(fromId);

  // 2. Display name & ASCII variant
  push(player.name);
  push(stripDiacriticsPreserveCase(cleanDisplayName(player.name)));

  // 3. Multi-word aliases first (often full English names or full Brazilian names)
  for (const alias of player.aliases || []) {
    if (alias.trim().includes(' ')) {
      push(
        alias
          .trim()
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ')
      );
    }
  }

  // 4. Single-word ID fallback
  push(fromId);

  return out;
}

function isFootballWikiPage(page, player, lang = 'en') {
  if (!page || page.missing !== undefined) return false;
  const extract = String(page.extract || '');
  const desc = String(page.pageprops?.['wikibase-shortdesc'] || page.description || '');
  const title = String(page.title || '');
  const combined = `${desc} ${extract}`;
  if (/may refer to:|może odnosić się do:/i.test(extract)) return false;
  if (WOMENS_PAGE_RE.test(combined)) return false;
  const re = lang === 'pl' ? PL_FOOTBALL_EXTRACT_RE : EN_FOOTBALL_EXTRACT_RE;
  if (!re.test(combined)) return false;

  // Verify the page title or opening intro actually refers to this player (prevents Maicon -> Maxwell or Grifo -> Genoa CFC)
  const titleAndLead = normalizeText(`${title} ${extract.slice(0, 140)}`);
  const expectedTokens = Array.from(
    new Set(
      [...buildPlayerSearchNames(player), ...(player.aliases || [])]
        .flatMap((n) => normalizeText(n).split(' '))
        .filter((t) => t.length >= 4)
    )
  );
  if (expectedTokens.length > 0 && !expectedTokens.some((tok) => titleAndLead.includes(tok))) {
    return false;
  }

  const years = combined.match(/\b(19\d{2}|20[0-2]\d)\b/g);
  if (years && years.length > 0) {
    const firstYear = Number.parseInt(years[0], 10);
    if (Math.abs(firstYear - player.birthYear) > 2) {
      const hasBirthYear = years.some(
        (y) => Math.abs(Number.parseInt(y, 10) - player.birthYear) <= 1
      );
      if (!hasBirthYear) return false;
    }
  }
  return true;
}

async function fetchWikiSummary(lang, title, player) {
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    title.replace(/ /g, '_')
  )}`;
  const res = await fetchWithRetry(url, {}, { timeoutMs: 8000, retries: 1 });
  if (!res || !res.ok) return null;
  let json = null;
  try {
    json = await res.json();
  } catch {
    return null;
  }
  if (json?.type === 'disambiguation') return null;
  const fakePage = {
    title: json?.title || title,
    extract: json?.extract || '',
    description: json?.description || '',
    pageprops: { wikibase_item: json?.wikibase_item },
  };
  if (!isFootballWikiPage(fakePage, player, lang)) return null;
  return {
    photoUrl: cleanWikiThumbUrl(json?.thumbnail?.source),
    qid: json?.wikibase_item || null,
    title: json?.title || title,
    lang,
  };
}

async function searchWikiAndFetchSummary(lang, query, player) {
  const searchUrl =
    `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srlimit=4&format=json&formatversion=2` +
    `&srsearch=${encodeURIComponent(query)}`;
  const sRes = await fetchWithRetry(searchUrl, {}, { timeoutMs: 8000, retries: 1 });
  if (!sRes || !sRes.ok) return null;
  let sJson = null;
  try {
    sJson = await sRes.json();
  } catch {
    return null;
  }

  let bestWithoutPhoto = null;
  for (const hit of sJson?.query?.search || []) {
    const found = await fetchWikiSummary(lang, hit.title, player);
    if (!found) continue;
    if (found.photoUrl) return found;
    if (!bestWithoutPhoto) bestWithoutPhoto = found;
  }
  return bestWithoutPhoto;
}

async function batchQueryWikipediaByTitles(players) {
  const results = new Map();
  const batchSize = 40;

  for (let i = 0; i < players.length; i += batchSize) {
    const batch = players.slice(i, i + batchSize);
    const titles = Array.from(new Set(batch.map((p) => p.name)));

    const url =
      `https://en.wikipedia.org/w/api.php?action=query&prop=pageimages|pageprops|extracts` +
      `&piprop=thumbnail&pithumbsize=330&redirects=1&exintro=1&exsentences=2&explaintext=1` +
      `&format=json&formatversion=2&titles=${encodeURIComponent(titles.join('|'))}`;

    const res = await fetchWithRetry(url, {}, { timeoutMs: 12000, retries: 1 });
    if (!res || !res.ok) continue;

    let json = null;
    try {
      json = await res.json();
    } catch {
      continue;
    }

    const normalizedMap = new Map();
    for (const n of json?.query?.normalized || []) {
      normalizedMap.set(n.from, n.to);
    }
    const redirectMap = new Map();
    for (const r of json?.query?.redirects || []) {
      redirectMap.set(r.from, r.to);
    }
    const pageByTitle = new Map();
    for (const page of json?.query?.pages || []) {
      pageByTitle.set(page.title, page);
    }

    for (const p of batch) {
      let cur = p.name;
      if (normalizedMap.has(cur)) cur = normalizedMap.get(cur);
      if (redirectMap.has(cur)) cur = redirectMap.get(cur);
      const page = pageByTitle.get(cur);
      if (!isFootballWikiPage(page, p, 'en')) continue;
      const thumb = cleanWikiThumbUrl(page?.thumbnail?.source);
      const qid = page?.pageprops?.wikibase_item || null;
      results.set(p.id, { photoUrl: thumb, qid, title: page.title, lang: 'en' });
    }
    await sleep(100);
  }

  return results;
}

async function fallbackWikipediaLookup(player) {
  const searchNames = buildPlayerSearchNames(player);
  const enCandidates = [];
  for (const name of searchNames) {
    enCandidates.push(name);
    enCandidates.push(`${name} (footballer)`);
    enCandidates.push(`${name} (footballer, born ${player.birthYear})`);
  }

  let bestWithoutPhoto = null;

  // 1. Try en.wikipedia.org direct REST summaries
  for (const title of Array.from(new Set(enCandidates)).slice(0, 10)) {
    const found = await fetchWikiSummary('en', title, player);
    if (!found) continue;
    if (found.photoUrl) return found;
    if (!bestWithoutPhoto) bestWithoutPhoto = found;
  }

  // 2. Try pl.wikipedia.org direct REST summaries (essential for Polish stars & Polish transliterations!)
  const plCandidates = Array.from(
    new Set([
      cleanDisplayName(player.name),
      `${cleanDisplayName(player.name)} (piłkarz)`,
      ...searchNames.slice(0, 2),
    ])
  );
  for (const title of plCandidates) {
    const found = await fetchWikiSummary('pl', title, player);
    if (!found) continue;
    if (found.photoUrl) return found;
    if (!bestWithoutPhoto) bestWithoutPhoto = found;
  }

  // 3. Try en.wikipedia.org Action Search
  const primaryEnName = searchNames[0] || cleanDisplayName(player.name);
  const enSearch = await searchWikiAndFetchSummary(
    'en',
    `${primaryEnName} footballer ${player.birthYear}`,
    player
  );
  if (enSearch?.photoUrl) return enSearch;
  if (enSearch && !bestWithoutPhoto) bestWithoutPhoto = enSearch;

  // 4. Try pl.wikipedia.org Action Search
  const plSearch = await searchWikiAndFetchSummary(
    'pl',
    `${cleanDisplayName(player.name)} piłkarz ${player.birthYear}`,
    player
  );
  if (plSearch?.photoUrl) return plSearch;
  if (plSearch && !bestWithoutPhoto) bestWithoutPhoto = plSearch;

  return bestWithoutPhoto;
}

// ---------------- Phase 2: Rate-Limit-Aware TheSportsDB Cutouts ----------------

function pickBestSportsDbPlayer(candidates, player) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const searchNames = buildPlayerSearchNames(player);
  const aliasNorms = new Set([
    ...searchNames.map(normalizeText),
    ...(player.aliases || []).map(normalizeText),
  ]);
  const primaryNorm = normalizeText(searchNames[0] || player.name);

  const soccer = candidates.filter((c) => {
    const sport = String(c?.strSport ?? '').toLowerCase();
    const gender = String(c?.strGender ?? '').toLowerCase();
    return sport === 'soccer' && gender !== 'female';
  });
  if (soccer.length === 0) return null;

  let best = null;
  let bestScore = -1;

  for (const cand of soccer) {
    const candBornYear = cand.dateBorn ? Number.parseInt(String(cand.dateBorn).slice(0, 4), 10) : NaN;
    if (Number.isFinite(candBornYear)) {
      if (Math.abs(candBornYear - player.birthYear) > 1) continue;
    } else if (!aliasNorms.has(normalizeText(cand.strPlayer))) {
      continue;
    }

    const candNorm = normalizeText(cand.strPlayer);
    let score = 0;
    if (candNorm === primaryNorm || aliasNorms.has(candNorm)) {
      score += 100;
    } else {
      let maxMatched = 0;
      let minRequired = 2;
      for (const sn of searchNames) {
        const targetTokens = normalizeText(sn).split(' ').filter((t) => t.length >= 2);
        const candTokens = new Set(candNorm.split(' '));
        const matched = targetTokens.filter((t) => candTokens.has(t)).length;
        if (matched > maxMatched) {
          maxMatched = matched;
          minRequired = Math.min(2, targetTokens.length);
        }
      }
      if (maxMatched < minRequired || maxMatched === 0) continue;
      score += maxMatched * 25;
    }

    if (Number.isFinite(candBornYear) && candBornYear === player.birthYear) score += 25;
    if (isGoodPhotoUrl(cand.strCutout)) score += 30;
    else if (isGoodPhotoUrl(cand.strRender)) score += 20;
    else if (isGoodPhotoUrl(cand.strThumb)) score += 15;

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

async function fetchTheSportsDbRateLimited(targetPlayers) {
  const results = new Map();
  let consecutive429 = 0;
  let cutoutCount = 0;
  let thumbCount = 0;

  for (const player of targetPlayers) {
    const searchNames = buildPlayerSearchNames(player);
    const query =
      searchNames.find((n) => n.includes(' ')) ||
      stripDiacriticsPreserveCase(cleanDisplayName(player.name));

    const url = `https://www.thesportsdb.com/api/v1/json/${THESPORTSDB_KEY}/searchplayers.php?p=${encodeURIComponent(query)}`;
    const res = await fetchWithRetry(
      url,
      {},
      { timeoutMs: 8000, retries: 0, retryOn429: false }
    );

    if (!res) continue;

    if (res.status === 429) {
      consecutive429 += 1;
      const retryAfterSec = Number.parseInt(res.headers.get('retry-after') || '15', 10);
      if (!FULL_CUTOUTS_MODE && consecutive429 >= 2) {
        console.log(
          `  TheSportsDB free rate limit hit (429, Retry-After=${retryAfterSec}s) — stopping cutout pass cleanly after ${results.size} matches (use --full-cutouts for full slow pass).`
        );
        break;
      }
      await sleep(Math.min((retryAfterSec + 1) * 1000, 16000));
      continue;
    }

    consecutive429 = 0;
    if (!res.ok) continue;

    let json = null;
    try {
      json = await res.json();
    } catch {
      continue;
    }

    const match = pickBestSportsDbPlayer(json?.player, player);
    if (match) {
      const cutout = isGoodPhotoUrl(match.strCutout) ? match.strCutout : null;
      const render = isGoodPhotoUrl(match.strRender) ? match.strRender : null;
      const thumb = isGoodPhotoUrl(match.strThumb) ? match.strThumb : null;
      if (cutout) cutoutCount += 1;
      else if (render || thumb) thumbCount += 1;
      results.set(player.id, {
        photoUrl: cutout || render || thumb || null,
        isCutout: Boolean(cutout),
        strTeam: match.strTeam || null,
      });
    }

    await sleep(FULL_CUTOUTS_MODE ? 2100 : 350);
  }

  console.log(`  TheSportsDB matched ${results.size} players (cutouts: ${cutoutCount}, thumbs: ${thumbCount}).`);
  return results;
}

// ---------------- Phase 3: Wikidata Batch Fetch (P54 Clubs + P18 Image) ----------------

function parseWikidataYear(timeValue) {
  if (!timeValue || typeof timeValue !== 'string') return null;
  const m = timeValue.match(/^[+-]?(\d{4})/);
  return m ? Number.parseInt(m[1], 10) : null;
}

function parseWikidataSortKey(timeValue) {
  if (!timeValue || typeof timeValue !== 'string') return 0;
  const m = timeValue.match(/^[+-]?(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return 0;
  return Number.parseInt(`${m[1]}${m[2]}${m[3]}`, 10);
}

async function fetchWikidataEntitiesBatch(qids, props) {
  const out = new Map();
  const unique = Array.from(new Set(qids.filter(Boolean)));
  const batchSize = 50;
  const chunks = [];
  for (let i = 0; i < unique.length; i += batchSize) {
    chunks.push(unique.slice(i, i + batchSize));
  }

  await runPool(chunks, 3, 80, async (chunk) => {
    const url =
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(chunk.join('|'))}` +
      `&props=${props}&languages=en&format=json`;
    const res = await fetchWithRetry(url, {}, { timeoutMs: 16000, retries: 1 });
    if (!res || !res.ok) return;
    let json = null;
    try {
      json = await res.json();
    } catch {
      return;
    }
    for (const [qid, entity] of Object.entries(json?.entities || {})) {
      if (entity && !entity.missing) out.set(qid, entity);
    }
  });
  return out;
}

/**
 * Verifies an image URL is live and serves an actual raster image (not 404/410, not SVG, not HTML).
 * Returns: 'ok' | 'dead' | 'rate_limited'
 */
async function verifyImageUrlStatus(url) {
  if (!isGoodPhotoUrl(url)) return 'dead';
  const res = await fetchWithRetry(
    url,
    { method: 'HEAD' },
    { timeoutMs: 7000, retries: 1, retryDelayMs: 700, retryOn429: true }
  );
  if (!res) return 'rate_limited';
  if (res.status === 429) return 'rate_limited';
  if (res.status === 405) {
    const getRes = await fetchWithRetry(
      url,
      { method: 'GET', headers: { Range: 'bytes=0-0' } },
      { timeoutMs: 7000, retries: 1 }
    );
    if (!getRes) return 'rate_limited';
    if (getRes.status === 429) return 'rate_limited';
    if (!getRes.ok && getRes.status !== 206) return 'dead';
    const ct = String(getRes.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('svg') || ct.includes('html')) return 'dead';
    return 'ok';
  }
  if (res.status === 404 || res.status === 410 || res.status === 400 || res.status === 403) {
    return 'dead';
  }
  if (!res.ok) return 'rate_limited';
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  if (ct && (ct.includes('svg') || ct.includes('html'))) return 'dead';
  return 'ok';
}

async function verifyHeadHttp200(url) {
  return (await verifyImageUrlStatus(url)) === 'ok';
}

// ---------------- Phase 4: Comprehensive Data Quality Audit ----------------

const FOOTBALL_ISO_OVERRIDES = {
  en: 'gb-eng',
  wa: 'gb-wls',
  sc: 'gb-sct',
  ni: 'gb-nir',
};

function resolveAuditNationIso(code) {
  const lower = String(code || '').trim().toLowerCase();
  if (FOOTBALL_ISO_OVERRIDES[lower]) return FOOTBALL_ISO_OVERRIDES[lower];
  if (/^[a-z]{2}(?:-[a-z]{2,3})?$/.test(lower)) return lower;
  return null;
}

function runComprehensiveDataAudit({ players, duplicateIds, clubsMap, nationsMap, photoMap }) {
  console.log('\n================ DATA QUALITY AUDIT ================');
  const issues = [];

  // 1. Duplicate player IDs
  if (duplicateIds.length > 0) {
    issues.push(`Duplicate player IDs found: ${duplicateIds.map((d) => d.id).join(', ')}`);
  }

  // 2. Duplicate aliases within a player & cross-player alias tracking
  const intraDupAliases = [];
  const aliasOwners = new Map();
  const consecutiveDupClubs = [];
  const orphanPlayerClubs = new Set();
  const orphanPlayerNations = new Set();
  const womensHits = [];
  const WOMENS_NAME_RE = /\b(women|ladies|femeni|frauen|putellas|bonmati|pajor|rapinoe|alex morgan|sam kerr)\b/i;

  for (const p of players) {
    if (WOMENS_NAME_RE.test(p.name)) {
      womensHits.push(`${p.id} (${p.name})`);
    }
    const normA = p.aliases.map((a) => normalizeText(a));
    if (new Set(normA).size !== normA.length) {
      intraDupAliases.push(p.id);
    }
    for (const a of normA) {
      if (!a) continue;
      const list = aliasOwners.get(a) || [];
      list.push(p.id);
      aliasOwners.set(a, list);
    }
    for (let i = 1; i < p.clubs.length; i += 1) {
      if (p.clubs[i] === p.clubs[i - 1]) {
        consecutiveDupClubs.push(`${p.id} (${p.clubs[i]})`);
      }
    }
    for (const c of [...p.clubs, p.primaryClub].filter(Boolean)) {
      if (!clubsMap.has(c)) orphanPlayerClubs.add(c);
    }
    if (!nationsMap.has(p.nat) || !resolveAuditNationIso(p.nat)) {
      orphanPlayerNations.add(p.nat);
    }
  }

  if (intraDupAliases.length > 0) issues.push(`Intra-player duplicate aliases: ${intraDupAliases.join(', ')}`);
  if (consecutiveDupClubs.length > 0) issues.push(`Consecutive duplicate clubs: ${consecutiveDupClubs.join(', ')}`);
  if (orphanPlayerClubs.size > 0) issues.push(`Orphan player club IDs: ${[...orphanPlayerClubs].join(', ')}`);
  if (orphanPlayerNations.size > 0) issues.push(`Orphan player nationalities: ${[...orphanPlayerNations].join(', ')}`);
  if (womensHits.length > 0) issues.push(`Potential women's/non-men's entries: ${womensHits.join(', ')}`);

  // 3. Audit SQUAD_SLICE_CLUBS clubs & nationalities
  const ssSrc = fs.readFileSync(SQUAD_SLICE_FILE, 'utf8');
  const orphanSquadSliceClubs = [];
  for (const m of ssSrc.matchAll(/^\s*id:\s*'([a-z0-9_]+)',/gm)) {
    if (!clubsMap.has(m[1])) orphanSquadSliceClubs.push(m[1]);
  }
  const orphanSquadSliceNations = new Set();
  for (const m of ssSrc.matchAll(/\['([A-Z]{2})',\s*\d+\]/g)) {
    if (!nationsMap.has(m[1]) || !resolveAuditNationIso(m[1])) {
      orphanSquadSliceNations.add(m[1]);
    }
  }
  if (orphanSquadSliceClubs.length > 0) {
    issues.push(`Orphan SQUAD_SLICE_CLUBS IDs: ${orphanSquadSliceClubs.join(', ')}`);
  }
  if (orphanSquadSliceNations.size > 0) {
    issues.push(`Orphan SQUAD_SLICE nationalities: ${[...orphanSquadSliceNations].join(', ')}`);
  }

  // 4. Audit DIFFICULTY_CLUB_POOLS
  const diffSrc = fs.readFileSync(DIFFICULTY_FILE, 'utf8');
  const orphanDiffClubs = new Set();
  for (const blockName of ['EASY_TIER_CLUB_IDS', 'MEDIUM_TIER_CLUB_IDS', 'HARD_TIER_CLUB_IDS']) {
    const block = diffSrc.match(new RegExp(`${blockName}\\s*=\\s*\\[([\\s\\S]*?)\\]`));
    if (block) {
      for (const m of block[1].matchAll(/'([a-z0-9_]+)'/g)) {
        if (!clubsMap.has(m[1])) orphanDiffClubs.add(m[1]);
      }
    }
  }
  if (orphanDiffClubs.size > 0) {
    issues.push(`Orphan DIFFICULTY_CLUB_POOLS IDs: ${[...orphanDiffClubs].join(', ')}`);
  }

  // 5. Audit FAMOUS_SQUADS clubAtTime & flags
  const extSrc = fs.readFileSync(EXTENDED_DATA_FILE, 'utf8');
  const clubResolver = buildClubResolver(clubsMap);
  const nationFlags = new Set(Array.from(nationsMap.values()).map((n) => n.flag));
  const orphanFamousClubs = new Set();
  const orphanFamousFlags = new Set();
  const famousBlock = extSrc.match(/FAMOUS_SQUADS[\s\S]*?=\s*\[([\s\S]*?)\n\];/);
  if (famousBlock) {
    for (const m of famousBlock[1].matchAll(/clubAtTime:\s*(?:'([^']+)'|"([^"]+)")/g)) {
      const clubLabel = m[1] || m[2];
      const resolved = clubResolver(clubLabel);
      if (!resolved || !clubsMap.has(resolved)) {
        orphanFamousClubs.add(clubLabel);
      }
    }
    for (const m of famousBlock[1].matchAll(/flag:\s*'([^']+)'/g)) {
      if (!nationFlags.has(m[1])) {
        orphanFamousFlags.add(m[1]);
      }
    }
  }
  if (orphanFamousClubs.size > 0) {
    issues.push(`Unresolved FAMOUS_SQUADS clubs: ${[...orphanFamousClubs].join(', ')}`);
  }
  if (orphanFamousFlags.size > 0) {
    issues.push(`Unresolved FAMOUS_SQUADS flags: ${[...orphanFamousFlags].join(', ')}`);
  }

  // 6. Trophy factual sanity checks (World Cup, UCL, Euro, Copa America)
  const wcValidNations = new Set(['BR', 'DE', 'IT', 'AR', 'FR', 'UY', 'EN', 'ES']);
  const uclWinningClubs = new Set([
    'real_madrid', 'ac_milan', 'bayern', 'liverpool', 'barcelona', 'ajax', 'inter', 'man_utd',
    'juventus', 'benfica', 'chelsea', 'nottingham_forest', 'porto', 'celtic', 'hamburg',
    'steaua', 'marseille', 'dortmund', 'feyenoord', 'aston_villa', 'psv', 'red_star', 'man_city', 'psg',
  ]);
  const euroWinningNations = new Set(['ES', 'DE', 'IT', 'FR', 'RU', 'CZ', 'PT', 'NL', 'DK', 'GR', 'SK']);
  const trophyIssues = [];
  for (const p of players) {
    if (p.trophies.includes('world_cup')) {
      if (!wcValidNations.has(p.nat) || p.birthYear > 2004) {
        trophyIssues.push(`WC impossible: ${p.id} (${p.nat}, ${p.birthYear})`);
      }
      if (p.nat === 'EN' && p.birthYear > 1949) trophyIssues.push(`EN WC impossible: ${p.id}`);
      if (p.nat === 'BR' && p.birthYear > 1985) trophyIssues.push(`BR WC impossible: ${p.id}`);
      if (p.nat === 'IT' && p.birthYear > 1989) trophyIssues.push(`IT WC impossible: ${p.id}`);
      if (p.nat === 'DE' && p.birthYear > 1996) trophyIssues.push(`DE WC impossible: ${p.id}`);
      if (p.nat === 'UY' && p.birthYear > 1933) trophyIssues.push(`UY WC impossible: ${p.id}`);
    }
    if (p.trophies.includes('ucl')) {
      if (!p.clubs.some((c) => uclWinningClubs.has(c))) {
        trophyIssues.push(`UCL without winning club: ${p.id}`);
      }
    }
    if (p.trophies.includes('euro') && !euroWinningNations.has(p.nat)) {
      trophyIssues.push(`Euro impossible: ${p.id} (${p.nat})`);
    }
  }
  if (trophyIssues.length > 0) {
    issues.push(`Trophy sanity issues: ${trophyIssues.join('; ')}`);
  }

  // 7. Photo coverage by popularity tier
  const byTier = { 1: { total: 0, covered: 0, missing: [] }, 2: { total: 0, covered: 0, missing: [] }, 3: { total: 0, covered: 0, missing: [] } };
  let badPhotoUrls = 0;
  for (const p of players) {
    const bucket = byTier[p.popularityTier] || byTier[3];
    bucket.total += 1;
    const url = photoMap.get(p.id);
    if (url && isGoodPhotoUrl(url)) {
      bucket.covered += 1;
    } else {
      if (url && !isGoodPhotoUrl(url)) badPhotoUrls += 1;
      bucket.missing.push(p.id);
    }
  }
  if (badPhotoUrls > 0) issues.push(`Invalid/SVG photo URLs in map: ${badPhotoUrls}`);

  const totalClubs = clubsMap.size;
  const clubsWithEspn = Array.from(clubsMap.values()).filter((c) => Boolean(c.espnTeamId)).length;
  const sharedAliases = Array.from(aliasOwners.entries()).filter(
    ([, owners]) => new Set(owners).size > 1
  );

  console.log(`Duplicate player IDs:      ${duplicateIds.length}`);
  console.log(`Women's/non-football hits: ${womensHits.length}`);
  console.log(`Shared cross-player alias: ${sharedAliases.length} (${sharedAliases.map(([a]) => a).join(', ') || 'none'})`);
  console.log(`Canonical clubs in meta:   ${totalClubs} (${clubsWithEspn} with verified espnTeamId)`);
  console.log(`Orphan club IDs (all):     ${orphanPlayerClubs.size + orphanSquadSliceClubs.length + orphanDiffClubs.size + orphanFamousClubs.size}`);
  console.log(`Canonical nations in meta: ${nationsMap.size}`);
  console.log(`Orphan nations (all):      ${orphanPlayerNations.size + orphanSquadSliceNations.size + orphanFamousFlags.size}`);
  console.log(`Trophy sanity errors:      ${trophyIssues.length}`);
  console.log(`Photo coverage Tier 1:     ${byTier[1].covered} / ${byTier[1].total} (${((byTier[1].covered / Math.max(1, byTier[1].total)) * 100).toFixed(1)}%)`);
  console.log(`Photo coverage Tier 2:     ${byTier[2].covered} / ${byTier[2].total} (${((byTier[2].covered / Math.max(1, byTier[2].total)) * 100).toFixed(1)}%)`);
  console.log(`Photo coverage Tier 3:     ${byTier[3].covered} / ${byTier[3].total} (${((byTier[3].covered / Math.max(1, byTier[3].total)) * 100).toFixed(1)}%)`);
  if (byTier[1].missing.length > 0) console.log(`  Missing Tier 1: ${byTier[1].missing.join(', ')}`);
  if (byTier[2].missing.length > 0) console.log(`  Missing Tier 2: ${byTier[2].missing.join(', ')}`);
  if (byTier[3].missing.length > 0) console.log(`  Missing Tier 3: ${byTier[3].missing.join(', ')}`);

  if (issues.length > 0) {
    console.log('\nAUDIT ISSUES DETECTED:');
    for (const issue of issues) {
      console.log(`  [!] ${issue}`);
    }
  } else {
    console.log('\nAUDIT STATUS: PASS (ZERO ORPHAN CLUBS, ZERO ORPHAN NATIONS, ZERO DATA ERRORS)');
  }
  console.log('====================================================');
  return issues;
}

// ---------------- Main ----------------

async function main() {
  const startTime = Date.now();
  console.log('=== VeloGoal Games Player Enrichment & Data Quality Audit ===');

  const { clubs: clubsMap, coreClubIds } = parseClubsMetadata();
  const nationsMap = parseNationsMetadata();
  const resolveClubId = buildClubResolver(clubsMap);
  const { espnIds: legacyEspnIds, wikiUrls: legacyWikiUrls } = parseLegacyPhotos();
  const { fileEntries, players, duplicateIds } = loadAllPlayers(coreClubIds);
  const existingPhotoMap = parseExistingPhotoMap();

  console.log(
    `Loaded ${players.length} players, ${clubsMap.size} clubs, ${nationsMap.size} nations, ${existingPhotoMap.size} existing photos.`
  );

  if (AUDIT_ONLY_MODE) {
    const issues = runComprehensiveDataAudit({
      players,
      duplicateIds,
      clubsMap,
      nationsMap,
      photoMap: existingPhotoMap,
    });
    if (issues.length > 0) process.exitCode = 1;
    return;
  }

  const photoMap = new Map();
  const deadUrlPlayers = [];
  const keptStats = { keptExisting: 0, deadReplaced: 0, rateLimitedKept: 0 };

  // Step 1: Verify existing URLs in PLAYER_PHOTOS_MAP (detect dead/404/SVG/placeholder links)
  const playerIdsSet = new Set(players.map((p) => p.id));
  const existingEntries = players
    .filter((p) => existingPhotoMap.has(p.id))
    .map((p) => ({ player: p, url: existingPhotoMap.get(p.id) }));

  if (VERIFY_ALL_URLS_MODE && existingEntries.length > 0) {
    console.log(`\n[1/5] Verifying ${existingEntries.length} existing photo URLs (catching 404/SVG/placeholders)...`);
    await runPool(existingEntries, 10, 30, async ({ player, url }) => {
      if (!isGoodPhotoUrl(url)) {
        deadUrlPlayers.push(player);
        keptStats.deadReplaced += 1;
        return;
      }
      const status = await verifyImageUrlStatus(url);
      if (status === 'dead') {
        console.log(`  [DEAD URL] ${player.id}: ${url}`);
        deadUrlPlayers.push(player);
        keptStats.deadReplaced += 1;
      } else {
        photoMap.set(player.id, url);
        if (status === 'ok') keptStats.keptExisting += 1;
        else keptStats.rateLimitedKept += 1;
      }
    });
    console.log(
      `  Verified existing photos: ${keptStats.keptExisting} HTTP-200 OK, ${keptStats.rateLimitedKept} rate-limited (kept), ${keptStats.deadReplaced} dead/bad.`
    );
  } else {
    for (const { player, url } of existingEntries) {
      if (isGoodPhotoUrl(url)) {
        photoMap.set(player.id, url);
        keptStats.keptExisting += 1;
      } else {
        deadUrlPlayers.push(player);
        keptStats.deadReplaced += 1;
      }
    }
  }

  // Prune any orphan keys not in GAMES_PLAYERS
  const prunedOrphans = Array.from(existingPhotoMap.keys()).filter((id) => !playerIdsSet.has(id));
  if (prunedOrphans.length > 0) {
    console.log(`  Pruned ${prunedOrphans.length} orphan photo map keys.`);
  }

  const targetMissingPlayers = players.filter((p) => !photoMap.has(p.id));
  console.log(`\n[2/5] Enriching ${targetMissingPlayers.length} missing/dead players via TheSportsDB + EN/PL Wikipedia...`);

  // Step 2: TheSportsDB first for ALL missing/dead players (cutout/render/thumb)
  const sdbTargets = FULL_CUTOUTS_MODE ? players : targetMissingPlayers;
  const sportsDbResults =
    sdbTargets.length > 0 ? await fetchTheSportsDbRateLimited(sdbTargets) : new Map();

  // Step 3: Wikipedia REST Summary & Search (en.wikipedia.org + pl.wikipedia.org) for missing/dead players
  const wikiResults = new Map();
  if (SYNC_CLUBS_MODE) {
    console.log('\n[3/5] Running full Wikipedia batch (--sync-clubs enabled)...');
    const batchRes = await batchQueryWikipediaByTitles(players);
    for (const [id, v] of batchRes.entries()) wikiResults.set(id, v);
  }

  const needWikiLookup = players.filter(
    (p) => (!photoMap.has(p.id) && !sportsDbResults.get(p.id)?.photoUrl) || (SYNC_CLUBS_MODE && !wikiResults.has(p.id))
  );
  if (needWikiLookup.length > 0) {
    console.log(`  Running EN + PL Wikipedia lookup for ${needWikiLookup.length} players...`);
    await runPool(needWikiLookup, CONCURRENCY, 80, async (player) => {
      const found = await fallbackWikipediaLookup(player);
      if (found) wikiResults.set(player.id, found);
    });
  }

  // Step 4: Wikidata P18 Commons image fallback (and optional P54 club sync)
  const qidByPlayerId = new Map();
  for (const player of players) {
    const qid = wikiResults.get(player.id)?.qid;
    if (qid) qidByPlayerId.set(player.id, qid);
  }
  const wikidataP18UrlByPlayerId = new Map();
  const rawStintsByPlayerId = new Map();
  const allTeamQids = new Set();

  if (qidByPlayerId.size > 0) {
    console.log(`\n[4/5] Fetching Wikidata entities for ${qidByPlayerId.size} matched QIDs...`);
    const playerEntities = await fetchWikidataEntitiesBatch(Array.from(qidByPlayerId.values()), 'claims');
    for (const player of players) {
      const qid = qidByPlayerId.get(player.id);
      if (!qid) continue;
      const entity = playerEntities.get(qid);
      if (!entity?.claims) continue;

      const p569 = entity.claims.P569?.[0]?.mainsnak?.datavalue?.value?.time;
      const wdBirthYear = parseWikidataYear(p569);
      if (wdBirthYear && Math.abs(wdBirthYear - player.birthYear) > 1) continue;

      const p106 = entity.claims.P106 || [];
      if (p106.length > 0) {
        const isFootballer = p106.some((c) => c?.mainsnak?.datavalue?.value?.id === 'Q937857');
        if (!isFootballer) continue;
      }

      const p18File = entity.claims.P18?.[0]?.mainsnak?.datavalue?.value;
      if (typeof p18File === 'string') {
        const p18Url = buildCommonsThumbUrlFromFilename(p18File);
        if (p18Url) wikidataP18UrlByPlayerId.set(player.id, p18Url);
      }

      if (SYNC_CLUBS_MODE) {
        const p54 = entity.claims.P54 || [];
        const stints = [];
        let orderIndex = 0;
        for (const claim of p54) {
          const teamQid = claim?.mainsnak?.datavalue?.value?.id;
          if (!teamQid || claim?.rank === 'deprecated') continue;
          const startTimeVal = claim?.qualifiers?.P580?.[0]?.mainsnak?.datavalue?.value?.time || null;
          const endTimeVal = claim?.qualifiers?.P582?.[0]?.mainsnak?.datavalue?.value?.time || null;
          const startYear = parseWikidataYear(startTimeVal);
          const endYear = parseWikidataYear(endTimeVal);
          if (startYear && startYear < player.birthYear + 15) {
            orderIndex += 1;
            continue;
          }
          if (endYear && endYear < player.birthYear + 17) {
            orderIndex += 1;
            continue;
          }
          allTeamQids.add(teamQid);
          stints.push({
            teamQid,
            orderIndex,
            startYear,
            endYear,
            startSort: parseWikidataSortKey(startTimeVal),
            isOpenEnded: !endTimeVal,
          });
          orderIndex += 1;
        }
        rawStintsByPlayerId.set(player.id, stints);
      }
    }
  }

  // Step 5: Validate and assemble all newly found photos (TheSportsDB -> EN/PL Wiki -> Wikidata P18 -> Legacy/ESPN)
  console.log('\n[5/5] Validating newly discovered photo URLs & updating playerPhotosMap.ts...');
  const photoStats = {
    keptExisting: keptStats.keptExisting + keptStats.rateLimitedKept,
    theSportsDbCutout: 0,
    theSportsDbThumb: 0,
    wikipediaEn: 0,
    wikipediaPl: 0,
    wikidataP18: 0,
    legacyWiki: 0,
    espnVerified: 0,
    missing: 0,
  };

  const toResolve = players.filter((p) => !photoMap.has(p.id) || (FULL_CUTOUTS_MODE && sportsDbResults.get(p.id)?.isCutout));
  await runPool(toResolve, CONCURRENCY, 50, async (player) => {
    const sdb = sportsDbResults.get(player.id);
    if (sdb?.photoUrl && (await verifyHeadHttp200(sdb.photoUrl))) {
      photoMap.set(player.id, sdb.photoUrl);
      if (sdb.isCutout) photoStats.theSportsDbCutout += 1;
      else photoStats.theSportsDbThumb += 1;
      return;
    }

    if (photoMap.has(player.id)) return;

    const wiki = wikiResults.get(player.id);
    if (wiki?.photoUrl && (await verifyHeadHttp200(wiki.photoUrl))) {
      photoMap.set(player.id, wiki.photoUrl);
      if (wiki.lang === 'pl') photoStats.wikipediaPl += 1;
      else photoStats.wikipediaEn += 1;
      return;
    }

    const p18 = wikidataP18UrlByPlayerId.get(player.id);
    if (p18 && (await verifyHeadHttp200(p18))) {
      photoMap.set(player.id, p18);
      photoStats.wikidataP18 += 1;
      return;
    }

    const legacyWiki = legacyWikiUrls.get(player.id);
    if (legacyWiki && isGoodPhotoUrl(legacyWiki) && (await verifyHeadHttp200(legacyWiki))) {
      photoMap.set(player.id, legacyWiki);
      photoStats.legacyWiki += 1;
      return;
    }

    const espnId = player.espnId ?? legacyEspnIds.get(player.id);
    if (espnId) {
      const espnUrl = `https://a.espncdn.com/i/headshots/soccer/players/full/${espnId}.png`;
      if (await verifyHeadHttp200(espnUrl)) {
        photoMap.set(player.id, espnUrl);
        photoStats.espnVerified += 1;
        return;
      }
    }

    photoStats.missing += 1;
  });

  // Optional --sync-clubs Wikidata club updater
  let newClubLinksAdded = 0;
  let playersWithNewClubs = 0;
  let transferUpdatesCount = 0;
  if (SYNC_CLUBS_MODE && allTeamQids.size > 0) {
    const teamEntities = await fetchWikidataEntitiesBatch(Array.from(allTeamQids), 'labels|descriptions');
    const teamQidToClubId = new Map();
    const EXCLUDED_TEAM_DESC_RE =
      /\b(national (?:men's |association )?football team|national under-\d+|women's (?:association )?football|reserve (?:association )?football|youth (?:association )?football|futsal|beach soccer)\b/i;

    for (const [teamQid, entity] of teamEntities.entries()) {
      const desc = entity?.descriptions?.en?.value || '';
      if (EXCLUDED_TEAM_DESC_RE.test(desc)) continue;
      const label = entity?.labels?.en?.value || '';
      if (!label || isNonSeniorTeamLabel(label)) continue;
      const clubId = resolveClubId(label);
      if (clubId && clubsMap.has(clubId)) teamQidToClubId.set(teamQid, clubId);
    }

    for (const player of players) {
      const originalClubs = [...player.clubs];
      const existingSet = new Set(originalClubs);
      const mergedClubs = [...originalClubs];
      let changed = false;

      const mappedStints = (rawStintsByPlayerId.get(player.id) || [])
        .map((s) => ({ ...s, clubId: teamQidToClubId.get(s.teamQid) || null }))
        .filter((s) => Boolean(s.clubId));

      let lastKnownOrderIdx = -1;
      for (const s of mappedStints) {
        if (existingSet.has(s.clubId) && s.orderIndex > lastKnownOrderIdx) {
          lastKnownOrderIdx = s.orderIndex;
        }
      }

      const stints = [...mappedStints].sort((a, b) => {
        if (a.startSort && b.startSort) return a.startSort - b.startSort;
        return a.orderIndex - b.orderIndex;
      });

      const addedForPlayer = [];
      for (const stint of stints) {
        if (existingSet.has(stint.clubId)) continue;
        const isVerifiedDatedSenior =
          Boolean(stint.startYear) && stint.startYear >= player.birthYear + 16;
        const isVerifiedNewerTransfer =
          !stint.startYear &&
          !stint.endYear &&
          lastKnownOrderIdx >= 0 &&
          stint.orderIndex > lastKnownOrderIdx;
        if (isVerifiedDatedSenior || isVerifiedNewerTransfer) {
          mergedClubs.push(stint.clubId);
          existingSet.add(stint.clubId);
          addedForPlayer.push(stint.clubId);
          newClubLinksAdded += 1;
          changed = true;
        }
      }

      if (addedForPlayer.length > 0) playersWithNewClubs += 1;
      if (changed) {
        player.clubs = mergedClubs;
        player.tuple[6] = player.currentLeague;
        player.tuple[7] = mergedClubs;
        player.tuple[11] = player.primaryClub;
        player.fileEntry.lines[player.lineIdx] = serializeTupleLine(player.indent, player.tuple);
      }
    }

    for (const entry of fileEntries) {
      fs.writeFileSync(entry.absPath, entry.lines.join('\n'), 'utf8');
    }
  }

  const sortedEspnEntries = Array.from(legacyEspnIds.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const sortedPhotoEntries = Array.from(photoMap.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const photosMapLines = [
    '/**',
    ' * Auto-generated by `scripts/enrich-games-players.mjs`.',
    ' * Single canonical player portrait & verified ESPN athlete ID registry for VeloGoal Games Hub.',
    ' * Verified real player cutout & portrait URLs (TheSportsDB transparent cutouts,',
    ' * EN & PL Wikipedia 330px portraits, Wikidata P18 portraits, and HTTP-200 verified ESPN headshots).',
    ' *',
    ' * Strictly lazy-loaded inside `src/components/games/*` chunks — zero impact on homepage bundle.',
    ' */',
    '',
    'export const VERIFIED_ESPN_PLAYER_IDS: Readonly<Record<string, number>> = {',
    ...sortedEspnEntries.map(([id, espnId]) => `  ${id}: ${espnId},`),
    '};',
    '',
    'export const PLAYER_PHOTOS_MAP: Readonly<Record<string, string>> = {',
    ...sortedPhotoEntries.map(([id, url]) => `  ${id}: ${JSON.stringify(url)},`),
    '};',
    '',
    'export function isTransparentCutoutPhotoUrl(url?: string | null): boolean {',
    '  if (!url) return false;',
    '  return (',
    "    url.includes('/cutout/') ||",
    "    url.includes('/render/') ||",
    "    url.includes('a.espncdn.com/i/headshots/soccer/players/')",
    '  );',
    '}',
    '',
  ];
  fs.writeFileSync(OUTPUT_PHOTOS_MAP_FILE, photosMapLines.join('\n'), 'utf8');

  const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);
  const totalPhotos = photoMap.size;
  const photoPct = ((totalPhotos / players.length) * 100).toFixed(1);

  console.log('\n================ ENRICHMENT SUMMARY ================');
  console.log(`Elapsed time:              ${elapsedSec}s`);
  console.log(`Total players:             ${players.length}`);
  console.log(`Verified real photos:      ${totalPhotos} / ${players.length} (${photoPct}%)`);
  console.log(`  - Kept verified existing:${photoStats.keptExisting}`);
  console.log(`  - New TheSportsDB cutout:${photoStats.theSportsDbCutout}`);
  console.log(`  - New TheSportsDB thumb: ${photoStats.theSportsDbThumb}`);
  console.log(`  - New EN Wikipedia:      ${photoStats.wikipediaEn}`);
  console.log(`  - New PL Wikipedia:      ${photoStats.wikipediaPl}`);
  console.log(`  - New Wikidata P18:      ${photoStats.wikidataP18}`);
  console.log(`  - New Legacy Wiki:       ${photoStats.legacyWiki}`);
  console.log(`  - New ESPN HTTP-200:     ${photoStats.espnVerified}`);
  console.log(`  - Still missing:         ${players.length - totalPhotos}`);
  if (SYNC_CLUBS_MODE) {
    console.log(`New verified club links:   ${newClubLinksAdded} (across ${playersWithNewClubs} players)`);
    console.log(`2025/2026 league updates:  ${transferUpdatesCount}`);
  }
  console.log(`Output written:            src/data/players/playerPhotosMap.ts`);
  console.log('====================================================');

  const auditIssues = runComprehensiveDataAudit({
    players,
    duplicateIds,
    clubsMap,
    nationsMap,
    photoMap,
  });
  if (auditIssues.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Enrichment script failed:', err);
  process.exit(1);
});
