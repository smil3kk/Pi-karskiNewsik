import {
  formatClubLabel,
  isFreeAgentClub,
  resolveClubId,
} from '../../lib/club-matcher';
import type { TransferRumorRecord } from '../../lib/transfer-store';
import type {
  Club,
  Language,
  LocalizedText,
  TikTokScriptParts,
  TransferRumor,
} from '../types/portal';

export function formatRelativeTime(isoTimestamp: string, now: Date = new Date()): LocalizedText {
  const ts = Date.parse(isoTimestamp);
  if (!Number.isFinite(ts)) {
    return { pl: 'Przed chwilą', en: 'Just now' };
  }
  const diffMs = Math.max(0, now.getTime() - ts);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) {
    return { pl: 'Przed chwilą', en: 'Just now' };
  }
  if (diffMin < 60) {
    return { pl: `${diffMin} min temu`, en: `${diffMin}m ago` };
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return { pl: `${diffHours} godz. temu`, en: `${diffHours}h ago` };
  }
  const diffDays = Math.floor(diffHours / 24);
  return {
    pl: diffDays === 1 ? '1 dzień temu' : `${diffDays} dni temu`,
    en: `${diffDays}d ago`,
  };
}

/**
 * Parses a structured TikTok voiceover script containing [HOOK], [CORE], and [CTA]
 * headings into editable 3-part studio fields.
 */
export function parseTikTokScriptParts(rawScript: string): TikTokScriptParts {
  const normalized = rawScript.trim();
  const hookMatch = normalized.match(
    /\[HOOK[^\]]*\]\s*([\s\S]*?)(?=\[CORE|\[ENGAGEMENT|\[CTA|$)/i
  );
  const coreMatch = normalized.match(
    /\[CORE[^\]]*\]\s*([\s\S]*?)(?=\[ENGAGEMENT|\[CTA|$)/i
  );
  const ctaMatch = normalized.match(/\[(?:ENGAGEMENT\s*CTA|CTA)[^\]]*\]\s*([\s\S]*)$/i);

  if (hookMatch || coreMatch || ctaMatch) {
    return {
      hook: (hookMatch?.[1] ?? '').trim(),
      core: (coreMatch?.[1] ?? '').trim(),
      cta: (ctaMatch?.[1] ?? '').trim(),
    };
  }

  const lines = normalized
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length >= 3) {
    return {
      hook: lines[0],
      core: lines.slice(1, -1).join(' '),
      cta: lines[lines.length - 1],
    };
  }

  return {
    hook: lines[0] ?? normalized,
    core: lines[1] ?? '',
    cta: lines[2] ?? '',
  };
}

/**
 * Converts a backend TransferRumorRecord into the frontend TransferRumor shape.
 */
export function mapApiTransferToPortal(
  record: TransferRumorRecord,
  now: Date = new Date()
): TransferRumor {
  const fromClubId = record.fromClubId ?? resolveClubId(record.fromClub) ?? record.fromClub;
  const toClubId = record.toClubId ?? resolveClubId(record.toClub) ?? record.toClub;

  return {
    id: record.id,
    playerName: record.playerName,
    position: record.position,
    age: record.age,
    status: record.status === 'CONFIRMED' ? 'confirmed' : 'rumor',
    fromClubId,
    toClubId,
    fromClub: record.fromClub,
    toClub: record.toClub,
    fee: {
      pl: record.feeOrStatusPl,
      en: record.feeOrStatusEn,
    },
    reliability: record.reliabilityScore,
    sourceNote: {
      pl: record.aiJustificationPl,
      en: record.aiJustificationEn,
    },
    aiJustification: {
      pl: record.aiJustificationPl,
      en: record.aiJustificationEn,
    },
    sourceName: record.sourceName,
    sourceUrl: record.sourceUrl,
    updatedAgo: formatRelativeTime(record.updatedAt, now),
    updatedAt: record.updatedAt,
    isSpotlight: record.isSpotlight,
    keywords: record.keywords ?? [record.playerName, record.fromClub, record.toClub],
    socialCopy: {
      igCaption: {
        pl: record.igCaptionPl,
        en: record.igCaptionEn,
      },
      tiktokScript: {
        pl: record.tiktokScriptPl,
        en: record.tiktokScriptEn,
      },
    },
  };
}

function buildMonogram(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'FA';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

/**
 * Resolves a Club object for display in crests and labels, generating a clean
 * fallback crest when an AI-extracted transfer involves a club outside the
 * 16 seeded catalog clubs or a Free Agent.
 */
export function resolveTransferClubDisplay(
  clubId: string,
  clubName: string | undefined,
  clubsById: Record<string, Club>,
  lang: Language
): Club {
  const matched =
    clubsById[clubId] ??
    (clubName ? clubsById[resolveClubId(clubName) ?? ''] : undefined);
  if (matched) return matched;

  const rawLabel = clubName || clubId;
  const freeAgent = isFreeAgentClub(rawLabel);
  const displayName = formatClubLabel(rawLabel, lang);

  return {
    id: `ext-${clubId.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'club'}`,
    name: displayName,
    shortName: freeAgent ? (lang === 'pl' ? 'WZ' : 'FA') : buildMonogram(displayName),
    leagueId: 'premier-league',
    country: { pl: 'Europa', en: 'Europe' },
    primaryColor: freeAgent ? '#334155' : '#1E293B',
    secondaryColor: freeAgent ? '#0F172A' : '#00E5FF',
    stadium: '',
  };
}
