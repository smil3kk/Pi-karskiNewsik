import type {
  Language,
  LeagueId,
  MatchPick,
  NewsArticle,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID } from '../data/catalog';
import { findClubMatchesOrdered } from './clubMatcher';
import { isMarqueeMatch, toPolandDateKey } from './matchSchedule';

export interface TrendingTopic {
  id: string;
  kind: 'club' | 'player';
  label: string;
  count: number;
  clubId?: string;
  matchTerms: string[];
}

export interface HitCountdownDisplay {
  mode: 'live' | 'countdown' | 'soon';
  prefix: string;
  clockText: string;
}

interface StarPlayerEntry {
  id: string;
  label: string;
  aliases: string[];
}

const SHORT_CLUB_LABELS_PL: Record<string, string> = {
  'real-madrid': 'Real Madryt',
  barcelona: 'Barcelona',
  atletico: 'Atlético',
  bayern: 'Bayern',
  dortmund: 'Dortmund',
  leverkusen: 'Leverkusen',
  'rb-leipzig': 'RB Lipsk',
  'man-city': 'Man City',
  'man-utd': 'Man United',
  arsenal: 'Arsenal',
  liverpool: 'Liverpool',
  chelsea: 'Chelsea',
  tottenham: 'Tottenham',
  newcastle: 'Newcastle',
  'aston-villa': 'Aston Villa',
  inter: 'Inter',
  'ac-milan': 'AC Milan',
  juventus: 'Juventus',
  napoli: 'Napoli',
  roma: 'Roma',
  atalanta: 'Atalanta',
  psg: 'PSG',
  marseille: 'Marsylia',
  lech: 'Lech Poznań',
  legia: 'Legia',
  rakow: 'Raków',
  jagiellonia: 'Jagiellonia',
  pogon: 'Pogoń',
  widzew: 'Widzew',
  gornik: 'Górnik',
};

const SHORT_CLUB_LABELS_EN: Record<string, string> = {
  'real-madrid': 'Real Madrid',
  barcelona: 'Barcelona',
  atletico: 'Atlético',
  bayern: 'Bayern',
  dortmund: 'Dortmund',
  leverkusen: 'Leverkusen',
  'rb-leipzig': 'RB Leipzig',
  'man-city': 'Man City',
  'man-utd': 'Man United',
  arsenal: 'Arsenal',
  liverpool: 'Liverpool',
  chelsea: 'Chelsea',
  tottenham: 'Tottenham',
  newcastle: 'Newcastle',
  'aston-villa': 'Aston Villa',
  inter: 'Inter',
  'ac-milan': 'AC Milan',
  juventus: 'Juventus',
  napoli: 'Napoli',
  roma: 'Roma',
  atalanta: 'Atalanta',
  psg: 'PSG',
  marseille: 'Marseille',
  lech: 'Lech Poznań',
  legia: 'Legia',
  rakow: 'Raków',
  jagiellonia: 'Jagiellonia',
  pogon: 'Pogoń',
  widzew: 'Widzew',
  gornik: 'Górnik',
};

const STAR_PLAYERS: StarPlayerEntry[] = [
  { id: 'mbappe', label: 'Mbappé', aliases: ['mbappe', 'mbappé', 'mbappego'] },
  { id: 'haaland', label: 'Haaland', aliases: ['haaland', 'haalanda', 'haalandem', 'haalandowi'] },
  { id: 'lewandowski', label: 'Lewandowski', aliases: ['lewandowski', 'lewandowskiego', 'lewandowskim', 'lewandowskiemu'] },
  { id: 'yamal', label: 'Lamine Yamal', aliases: ['lamine yamal', 'yamal', 'yamala', 'yamalem'] },
  { id: 'vinicius', label: 'Vinícius Jr', aliases: ['vinicius', 'vinícius', 'viniciusa', 'vini jr'] },
  { id: 'bellingham', label: 'Bellingham', aliases: ['bellingham', 'bellinghama'] },
  { id: 'salah', label: 'Salah', aliases: ['mohamed salah', 'mo salah', 'salah', 'salaha'] },
  { id: 'kane', label: 'Harry Kane', aliases: ['harry kane', 'kane', 'kanea'] },
  { id: 'wirtz', label: 'Wirtz', aliases: ['florian wirtz', 'wirtz', 'wirtza'] },
  { id: 'musiala', label: 'Musiala', aliases: ['jamal musiala', 'musiala', 'musiali'] },
  { id: 'szczesny', label: 'Szczęsny', aliases: ['szczęsny', 'szczesny', 'szczęsnego', 'szczesnego'] },
  { id: 'zielinski', label: 'Zieliński', aliases: ['zieliński', 'zielinski', 'zielińskiego', 'zielinskiego'] },
  { id: 'zalewski', label: 'Zalewski', aliases: ['zalewski', 'zalewskiego'] },
  { id: 'kiwior', label: 'Kiwior', aliases: ['kiwior', 'kiwiora'] },
  { id: 'palmer', label: 'Cole Palmer', aliases: ['cole palmer', 'palmer', 'palmera'] },
  { id: 'saka', label: 'Bukayo Saka', aliases: ['bukayo saka', 'saka', 'saki'] },
  { id: 'pedri', label: 'Pedri', aliases: ['pedri', 'pedriego'] },
  { id: 'raphinha', label: 'Raphinha', aliases: ['raphinha', 'raphinhi'] },
  { id: 'isak', label: 'Isak', aliases: ['alexander isak', 'isak', 'isaka'] },
  { id: 'gyokeres', label: 'Gyökeres', aliases: ['gyokeres', 'gyökeres', 'gyokeresa'] },
  { id: 'osimhen', label: 'Osimhen', aliases: ['osimhen', 'osimhena'] },
  { id: 'rodrygo', label: 'Rodrygo', aliases: ['rodrygo'] },
  { id: 'leao', label: 'Rafael Leão', aliases: ['rafael leao', 'rafael leão', 'leao', 'leão'] },
  { id: 'lautaro', label: 'Lautaro', aliases: ['lautaro martinez', 'lautaro'] },
  { id: 'vlahovic', label: 'Vlahović', aliases: ['vlahovic', 'vlahović', 'vlahovicia'] },
  { id: 'kvaratskhelia', label: 'Kvaratskhelia', aliases: ['kvaratskhelia', 'kwaracchelia'] },
  { id: 'dembele', label: 'Dembélé', aliases: ['dembele', 'dembélé'] },
  { id: 'nico-williams', label: 'Nico Williams', aliases: ['nico williams'] },
  { id: 'griezmann', label: 'Griezmann', aliases: ['griezmann', 'griezmanna'] },
  { id: 'de-bruyne', label: 'De Bruyne', aliases: ['de bruyne'] },
  { id: 'foden', label: 'Foden', aliases: ['phil foden', 'foden', 'fodena'] },
  { id: 'bruno-fernandes', label: 'Bruno Fernandes', aliases: ['bruno fernandes'] },
  { id: 'rashford', label: 'Rashford', aliases: ['rashford', 'rashforda'] },
  { id: 'trent', label: 'Alexander-Arnold', aliases: ['alexander-arnold'] },
  { id: 'van-dijk', label: 'Van Dijk', aliases: ['van dijk'] },
  { id: 'rodri', label: 'Rodri', aliases: ['rodri', 'rodriego'] },
  { id: 'saliba', label: 'Saliba', aliases: ['saliba', 'saliby'] },
  { id: 'declan-rice', label: 'Declan Rice', aliases: ['declan rice'] },
  { id: 'dani-olmo', label: 'Dani Olmo', aliases: ['dani olmo'] },
  { id: 'kimmich', label: 'Kimmich', aliases: ['kimmich', 'kimmicha'] },
  { id: 'olise', label: 'Olise', aliases: ['michael olise', 'olise'] },
  { id: 'marmoush', label: 'Marmoush', aliases: ['marmoush', 'marmousha'] },
  { id: 'sesko', label: 'Šeško', aliases: ['sesko', 'šeško'] },
  { id: 'xavi-simons', label: 'Xavi Simons', aliases: ['xavi simons'] },
  { id: 'lookman', label: 'Lookman', aliases: ['ademola lookman', 'lookman'] },
  { id: 'dybala', label: 'Dybala', aliases: ['dybala', 'dybali'] },
  { id: 'lukaku', label: 'Lukaku', aliases: ['lukaku'] },
  { id: 'donnarumma', label: 'Donnarumma', aliases: ['donnarumma', 'donnarummy'] },
  { id: 'messi', label: 'Messi', aliases: ['lionel messi', 'messi', 'messiego'] },
  { id: 'ronaldo', label: 'Cristiano Ronaldo', aliases: ['cristiano ronaldo', 'ronaldo'] },
  { id: 'moder', label: 'Moder', aliases: ['jakub moder', 'moder', 'modera'] },
  { id: 'cash', label: 'Matty Cash', aliases: ['matty cash'] },
  { id: 'skorupski', label: 'Skorupski', aliases: ['skorupski', 'skorupskiego'] },
  { id: 'szymanski', label: 'Szymański', aliases: ['sebastian szymański', 'szymański', 'szymanski', 'szymańskiego'] },
  { id: 'piatek', label: 'Piątek', aliases: ['krzysztof piątek', 'piątek', 'piątka'] },
  { id: 'grosicki', label: 'Grosicki', aliases: ['grosicki', 'grosickiego'] },
  { id: 'podolski', label: 'Podolski', aliases: ['podolski', 'podolskiego'] },
  { id: 'modric', label: 'Modrić', aliases: ['modric', 'modrić', 'modricia'] },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildWordRegex(term: string): RegExp {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`,
    'iu'
  );
}

const COMPILED_STAR_PLAYERS = STAR_PLAYERS.map((player) => ({
  ...player,
  patterns: player.aliases.map(buildWordRegex),
}));

/**
 * Checks whether an article comes from Opta Analyst (`theanalyst.com`),
 * triggering the gold `"OPTA"` badge on news cards.
 */
export function isOptaArticle(article: Pick<NewsArticle, 'sourceBadge' | 'sourceName' | 'sourceUrl'>): boolean {
  if (article.sourceBadge === 'OPTA') return true;
  if (/opta\s*analyst/i.test(article.sourceName || '')) return true;
  if (/theanalyst\.com/i.test(article.sourceUrl || '')) return true;
  return false;
}

function getClubTrendLabel(clubId: string, lang: Language): string {
  const custom =
    lang === 'pl' ? SHORT_CLUB_LABELS_PL[clubId] : SHORT_CLUB_LABELS_EN[clubId];
  if (custom) return custom;
  const club = CLUBS_BY_ID[clubId];
  if (!club) return clubId;
  return (lang === 'pl' && club.displayNamePl) || club.name;
}

function getClubMatchTerms(clubId: string): string[] {
  const club = CLUBS_BY_ID[clubId];
  if (!club) return [clubId];
  const terms = new Set<string>([
    club.name.toLowerCase(),
    (club.displayNamePl ?? '').toLowerCase(),
    (SHORT_CLUB_LABELS_PL[clubId] ?? '').toLowerCase(),
    (SHORT_CLUB_LABELS_EN[clubId] ?? '').toLowerCase(),
  ]);
  terms.delete('');
  return Array.from(terms);
}

/**
 * Pure client-side JS: counts the top 6–8 most frequently mentioned clubs
 * and star players across today's fetched news & transfer headlines.
 * Zero AI, zero network calls.
 */
export function extractTrendingTopics(
  articles: NewsArticle[],
  transfers: TransferRumor[],
  lang: Language,
  maxCount = 8
): TrendingTopic[] {
  if (articles.length === 0 && transfers.length === 0) return [];

  interface TopicBucket {
    id: string;
    kind: 'club' | 'player';
    label: string;
    count: number;
    articleCount: number;
    clubId?: string;
    matchTerms: Set<string>;
  }

  const buckets = new Map<string, TopicBucket>();

  const increment = (
    id: string,
    kind: 'club' | 'player',
    label: string,
    isArticle: boolean,
    matchTerms: string[],
    clubId?: string
  ) => {
    let bucket = buckets.get(id);
    if (!bucket) {
      bucket = {
        id,
        kind,
        label,
        count: 0,
        articleCount: 0,
        clubId,
        matchTerms: new Set<string>(),
      };
      buckets.set(id, bucket);
    }
    bucket.count += 1;
    if (isArticle) bucket.articleCount += 1;
    for (const term of matchTerms) {
      if (term) bucket.matchTerms.add(term.toLowerCase());
    }
  };

  // 1. Scan news headlines
  for (const article of articles) {
    const headline = `${article.titlePl ?? ''} ${article.title.pl} ${article.title.en}`.trim();
    const seenInItem = new Set<string>();

    // Clubs from headline + primary clubId
    const matchedClubs = new Set<string>();
    for (const m of findClubMatchesOrdered(headline)) {
      matchedClubs.add(m.clubId);
    }
    if (article.clubIds[0] && CLUBS_BY_ID[article.clubIds[0]]) {
      matchedClubs.add(article.clubIds[0]);
    }

    for (const clubId of matchedClubs) {
      const club = CLUBS_BY_ID[clubId];
      if (!club || club.leagueId === 'national-teams') continue;
      const key = `club:${clubId}`;
      if (seenInItem.has(key)) continue;
      seenInItem.add(key);
      increment(
        key,
        'club',
        getClubTrendLabel(clubId, lang),
        true,
        getClubMatchTerms(clubId),
        clubId
      );
    }

    // Star players mentioned in headline
    for (const player of COMPILED_STAR_PLAYERS) {
      const key = `player:${player.id}`;
      if (seenInItem.has(key)) continue;
      if (player.patterns.some((re) => re.test(headline))) {
        seenInItem.add(key);
        increment(key, 'player', player.label, true, player.aliases);
      }
    }
  }

  // 2. Scan transfer headlines & extracted players/clubs
  for (const tr of transfers) {
    const headline = `${tr.titlePl ?? ''} ${tr.headline?.pl ?? ''} ${tr.headline?.en ?? ''} ${tr.playerName} ${tr.sourceNote.pl} ${tr.sourceNote.en}`.trim();
    const seenInItem = new Set<string>();

    const matchedClubs = new Set<string>();
    if (tr.fromClubId && CLUBS_BY_ID[tr.fromClubId]) matchedClubs.add(tr.fromClubId);
    if (tr.toClubId && CLUBS_BY_ID[tr.toClubId]) matchedClubs.add(tr.toClubId);
    for (const c of tr.mentionedClubs ?? []) {
      if (CLUBS_BY_ID[c.id]) matchedClubs.add(c.id);
    }
    for (const m of findClubMatchesOrdered(headline)) {
      matchedClubs.add(m.clubId);
    }

    for (const clubId of matchedClubs) {
      const club = CLUBS_BY_ID[clubId];
      if (!club || club.leagueId === 'national-teams') continue;
      const key = `club:${clubId}`;
      if (seenInItem.has(key)) continue;
      seenInItem.add(key);
      increment(
        key,
        'club',
        getClubTrendLabel(clubId, lang),
        false,
        getClubMatchTerms(clubId),
        clubId
      );
    }

    for (const player of COMPILED_STAR_PLAYERS) {
      const key = `player:${player.id}`;
      if (seenInItem.has(key)) continue;
      if (player.patterns.some((re) => re.test(headline))) {
        seenInItem.add(key);
        increment(key, 'player', player.label, false, player.aliases);
      }
    }
  }

  // Keep only topics that match >= 1 Home news article so clicking any chip ALWAYS shows results!
  const allValid = Array.from(buckets.values()).filter((b) => b.articleCount >= 1);

  const sortTopics = (list: TopicBucket[]) =>
    list.sort(
      (a, b) =>
        b.count - a.count ||
        b.articleCount - a.articleCount ||
        (a.kind === 'club' ? -1 : 1) - (b.kind === 'club' ? -1 : 1) ||
        a.label.localeCompare(b.label)
    );

  // Prefer multi-mention topics (count >= 2); gracefully fill up to 6 items if feed is small
  const strong = sortTopics(allValid.filter((b) => b.count >= 2));
  const pool =
    strong.length >= Math.min(4, maxCount)
      ? strong
      : sortTopics([...allValid]);

  return pool.slice(0, maxCount).map((b) => ({
    id: b.id,
    kind: b.kind,
    label: b.label,
    count: b.count,
    clubId: b.clubId,
    matchTerms: Array.from(b.matchTerms),
  }));
}

/**
 * Checks if a Home news article matches a clicked TrendingTopic chip.
 */
export function articleMatchesTrendingTopic(
  article: NewsArticle,
  topic: TrendingTopic
): boolean {
  if (topic.kind === 'club' && topic.clubId) {
    if (article.clubIds.includes(topic.clubId)) return true;
    const text = `${article.titlePl ?? ''} ${article.title.pl} ${article.title.en} ${article.teaser.pl} ${article.teaser.en}`;
    const detected = findClubMatchesOrdered(text);
    if (detected.some((m) => m.clubId === topic.clubId)) return true;
  }

  const haystack = `${article.titlePl ?? ''} ${article.title.pl} ${article.title.en} ${article.summaryPl ?? ''} ${article.teaser.pl} ${article.teaser.en} ${article.keywords.join(' ')}`;
  return topic.matchTerms.some((term) => buildWordRegex(term).test(haystack));
}

const HIT_LEAGUE_SCORE: Partial<Record<Exclude<LeagueId, 'all'>, number>> = {
  ucl: 75,
  'fifa-world': 72,
  'uefa-euro': 68,
  'uefa-super-cup': 62,
  'fifa-cwc': 54,
  'premier-league': 48,
  'la-liga': 48,
  'uefa-nations': 44,
  bundesliga: 42,
  'serie-a': 42,
  'eng-fa': 38,
  'esp-copa-del-rey': 38,
  'esp-super-cup': 38,
  'ger-dfb-pokal': 34,
  'ita-coppa-italia': 34,
  'ligue-1': 34,
  'europa-league': 32,
  'eng-league-cup': 30,
  ekstraklasa: 30,
  'conference-league': 24,
  eredivisie: 20,
  'liga-portugal': 20,
};

const GIANT_CLUB_IDS = new Set([
  'real-madrid',
  'barcelona',
  'atletico',
  'man-city',
  'arsenal',
  'liverpool',
  'chelsea',
  'man-utd',
  'tottenham',
  'bayern',
  'dortmund',
  'leverkusen',
  'inter',
  'ac-milan',
  'juventus',
  'napoli',
  'psg',
  'lech',
  'legia',
  'rakow',
]);

/**
 * Picks the single biggest LIVE or UPCOMING match scheduled TODAY (Poland timezone)
 * for the "Zegar do Hitu Dnia" live countdown pill.
 * Prioritizes: user's followed clubs -> live matches -> Champions League -> top-5 league big matchups.
 * Returns `null` if no matches are live or scheduled today so the pill hides gracefully.
 */
export function selectTodayHitMatch(
  picks: MatchPick[],
  followedClubIds: string[],
  nowMs: number = Date.now()
): MatchPick | null {
  if (picks.length === 0) return null;

  const todayKey = toPolandDateKey(new Date(nowMs));
  const followedSet = new Set(followedClubIds);

  const candidates = picks.filter((pick) => {
    if (pick.matchState === 'post') return false;
    if (pick.matchState === 'in') return true;

    const matchDateKey =
      pick.dateKey || (pick.kickoffIso ? toPolandDateKey(pick.kickoffIso) : '');
    if (matchDateKey !== todayKey) return false;

    if (pick.kickoffIso) {
      const kickoffMs = Date.parse(pick.kickoffIso);
      // Exclude stale scheduled matches whose kickoff already passed > 3h ago without turning live
      if (Number.isFinite(kickoffMs) && kickoffMs < nowMs - 3 * 60 * 60 * 1000) {
        return false;
      }
    }
    return true;
  });

  if (candidates.length === 0) return null;

  const scoreMatch = (pick: MatchPick): number => {
    let score = 0;

    // 1. User's followed clubs (highest priority)
    const homeFollowed = followedSet.has(pick.homeClubId);
    const awayFollowed = followedSet.has(pick.awayClubId);
    if (homeFollowed && awayFollowed) score += 200;
    else if (homeFollowed || awayFollowed) score += 140;

    // 2. Currently LIVE match boost
    if (pick.matchState === 'in') score += 85;

    // 3. Competition prestige (UCL > Top-5 > others)
    score += HIT_LEAGUE_SCORE[pick.leagueId] ?? 15;

    // 4. Club clash quality (giant vs giant, marquee badge)
    const homeGiant = GIANT_CLUB_IDS.has(pick.homeClubId);
    const awayGiant = GIANT_CLUB_IDS.has(pick.awayClubId);
    if (homeGiant && awayGiant) score += 60;
    else if (homeGiant || awayGiant) score += 28;

    const marquee =
      pick.isMarquee ??
      isMarqueeMatch(
        pick.homeTeamName ?? pick.homeClubId,
        pick.awayTeamName ?? pick.awayClubId,
        pick.leagueId
      );
    if (marquee) score += 16;

    return score;
  };

  candidates.sort((a, b) => {
    const diff = scoreMatch(b) - scoreMatch(a);
    if (diff !== 0) return diff;
    const aMs = a.kickoffIso ? Date.parse(a.kickoffIso) : Number.MAX_SAFE_INTEGER;
    const bMs = b.kickoffIso ? Date.parse(b.kickoffIso) : Number.MAX_SAFE_INTEGER;
    return aMs - bMs;
  });

  return candidates[0] ?? null;
}

/**
 * Formats the live ticking HH:MM:SS clock (or live match minute) for "Zegar do Hitu Dnia".
 */
export function formatHitCountdownClock(
  pick: MatchPick,
  nowMs: number,
  lang: Language
): HitCountdownDisplay {
  if (pick.matchState === 'in') {
    const cleanClock =
      pick.liveClock && pick.liveClock !== "0'" ? pick.liveClock.trim() : '';
    return {
      mode: 'live',
      prefix: lang === 'pl' ? 'NA ŻYWO' : 'LIVE',
      clockText: cleanClock,
    };
  }

  const targetMs = pick.kickoffIso ? Date.parse(pick.kickoffIso) : Number.NaN;
  if (!Number.isFinite(targetMs)) {
    return {
      mode: 'soon',
      prefix: lang === 'pl' ? 'Hit dziś' : 'Big match today',
      clockText: pick.kickoff[lang],
    };
  }

  const remainingSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (remainingSec === 0) {
    return {
      mode: 'soon',
      prefix: lang === 'pl' ? 'Start za chwilę' : 'Starting soon',
      clockText: '00:00:00',
    };
  }

  const hours = Math.floor(remainingSec / 3600);
  const minutes = Math.floor((remainingSec % 3600) / 60);
  const seconds = remainingSec % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  return {
    mode: 'countdown',
    prefix: lang === 'pl' ? 'Hit za' : 'Kickoff in',
    clockText: `${hh}:${mm}:${ss}`,
  };
}
