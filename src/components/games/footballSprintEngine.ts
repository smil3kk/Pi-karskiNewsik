/**
 * 100% Factual 60-Second Football Sprint Question Generator & Scoring Engine.
 * Every single question and distractor is derived directly from `GAMES_PLAYERS`.
 */

import {
  GAME_CLUBS,
  GAMES_PLAYERS,
  type GamePlayer,
  type GamePlayerNationality,
  type GameTrophyId,
} from '../../data/gamesPlayers';

export type SprintQuestionType =
  | 'club_played'
  | 'trophy_winner'
  | 'nationality'
  | 'both_clubs';

export interface SprintOption {
  id: string;
  labelPl: string;
  labelEn: string;
  badge?: string;
}

export interface SprintQuestion {
  id: string;
  type: SprintQuestionType;
  promptPl: string;
  promptEn: string;
  options: [SprintOption, SprintOption, SprintOption, SprintOption];
  correctOptionId: string;
}

export const SPRINT_DURATION_SEC = 60;
export const SPRINT_STREAK_BONUS_INTERVAL = 5;
export const SPRINT_TIME_BONUS_SEC = 2;

const MAJOR_CLUB_IDS: readonly string[] = [
  'real_madrid',
  'barcelona',
  'atletico',
  'man_city',
  'liverpool',
  'arsenal',
  'chelsea',
  'man_utd',
  'tottenham',
  'bayern',
  'dortmund',
  'leverkusen',
  'juventus',
  'ac_milan',
  'inter',
  'napoli',
  'roma',
  'psg',
  'monaco',
  'ajax',
  'benfica',
  'porto',
  'sporting',
  'sevilla',
  'lech',
  'legia',
  'inter_miami',
  'al_nassr',
] as const;

const MAJOR_CLUB_SET = new Set<string>(MAJOR_CLUB_IDS);

// Unique nationalities represented in GAMES_PLAYERS
const ALL_NATIONALITIES: readonly GamePlayerNationality[] = Array.from(
  new Map(GAMES_PLAYERS.map((p) => [p.nationality.code, p.nationality])).values()
);

// Precompute valid dual-club pairs that have >= 1 matching player in GAMES_PLAYERS
interface DualClubPair {
  clubA: string;
  clubB: string;
  matches: GamePlayer[];
}

const DUAL_CLUB_PAIRS: readonly DualClubPair[] = (() => {
  const pairs: DualClubPair[] = [];
  for (let i = 0; i < MAJOR_CLUB_IDS.length; i += 1) {
    for (let j = i + 1; j < MAJOR_CLUB_IDS.length; j += 1) {
      const clubA = MAJOR_CLUB_IDS[i];
      const clubB = MAJOR_CLUB_IDS[j];
      const matches = GAMES_PLAYERS.filter(
        (p) => p.clubs.includes(clubA) && p.clubs.includes(clubB)
      );
      if (matches.length >= 1) {
        pairs.push({ clubA, clubB, matches });
      }
    }
  }
  return pairs;
})();

function shuffleArray<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

function buildClubPlayedQuestion(
  rng: () => number,
  seq: number
): SprintQuestion | null {
  const eligible = GAMES_PLAYERS.filter((p) =>
    p.clubs.some((c) => MAJOR_CLUB_SET.has(c))
  );
  if (eligible.length === 0) return null;

  const player = pickRandom(eligible, rng);
  const playerMajorClubs = Array.from(
    new Set(player.clubs.filter((c) => MAJOR_CLUB_SET.has(c)))
  );
  const correctClubId = pickRandom(playerMajorClubs, rng);
  const distractorClubIds = shuffleArray(
    MAJOR_CLUB_IDS.filter((c) => !player.clubs.includes(c)),
    rng
  ).slice(0, 3);

  if (distractorClubIds.length < 3) return null;

  const toClubOption = (clubId: string): SprintOption => {
    const meta = GAME_CLUBS[clubId];
    return {
      id: clubId,
      labelPl: meta?.name ?? clubId,
      labelEn: meta?.name ?? clubId,
      badge: meta?.flag ?? '⚽',
    };
  };

  const options = shuffleArray(
    [correctClubId, ...distractorClubIds].map(toClubOption),
    rng
  ) as [SprintOption, SprintOption, SprintOption, SprintOption];

  return {
    id: `sprint-club-${seq}-${player.id}-${correctClubId}`,
    type: 'club_played',
    promptPl: `W którym z tych klubów grał ${player.name}?`,
    promptEn: `Which of these clubs did ${player.name} play for?`,
    options,
    correctOptionId: correctClubId,
  };
}

function buildTrophyWinnerQuestion(
  rng: () => number,
  seq: number
): SprintQuestion | null {
  const trophySpecs: readonly {
    id: GameTrophyId;
    pl: string;
    en: string;
  }[] = [
    { id: 'ucl', pl: 'Ligę Mistrzów', en: 'the UEFA Champions League' },
    { id: 'ucl', pl: 'Ligę Mistrzów', en: 'the UEFA Champions League' },
    { id: 'world_cup', pl: 'Mistrzostwo Świata', en: 'the FIFA World Cup' },
    { id: 'ballon_dor', pl: 'Złotą Piłkę', en: "the Ballon d'Or" },
    { id: 'euro', pl: 'Mistrzostwo Europy', en: 'UEFA Euro' },
  ];
  const spec = pickRandom(trophySpecs, rng);

  const winners = GAMES_PLAYERS.filter((p) => p.trophies.includes(spec.id));
  const nonWinners = GAMES_PLAYERS.filter((p) => !p.trophies.includes(spec.id));
  if (winners.length === 0 || nonWinners.length < 3) return null;

  const correctPlayer = pickRandom(winners, rng);
  const distractors = shuffleArray(nonWinners, rng).slice(0, 3);

  const toPlayerOption = (p: GamePlayer): SprintOption => ({
    id: p.id,
    labelPl: p.name,
    labelEn: p.name,
    badge: p.nationality.flag,
  });

  const options = shuffleArray(
    [correctPlayer, ...distractors].map(toPlayerOption),
    rng
  ) as [SprintOption, SprintOption, SprintOption, SprintOption];

  return {
    id: `sprint-trophy-${seq}-${spec.id}-${correctPlayer.id}`,
    type: 'trophy_winner',
    promptPl: `Który z tych piłkarzy zdobył ${spec.pl}?`,
    promptEn: `Which of these footballers won ${spec.en}?`,
    options,
    correctOptionId: correctPlayer.id,
  };
}

function buildNationalityQuestion(
  rng: () => number,
  seq: number
): SprintQuestion | null {
  const player = pickRandom(GAMES_PLAYERS, rng);
  const distractors = shuffleArray(
    ALL_NATIONALITIES.filter((n) => n.code !== player.nationality.code),
    rng
  ).slice(0, 3);
  if (distractors.length < 3) return null;

  const toNatOption = (n: GamePlayerNationality): SprintOption => ({
    id: n.code,
    labelPl: n.namePl,
    labelEn: n.nameEn,
    badge: n.flag,
  });

  const options = shuffleArray(
    [player.nationality, ...distractors].map(toNatOption),
    rng
  ) as [SprintOption, SprintOption, SprintOption, SprintOption];

  return {
    id: `sprint-nat-${seq}-${player.id}`,
    type: 'nationality',
    promptPl: `Jakiej narodowości jest ${player.name}?`,
    promptEn: `What is ${player.name}'s nationality?`,
    options,
    correctOptionId: player.nationality.code,
  };
}

function buildBothClubsQuestion(
  rng: () => number,
  seq: number
): SprintQuestion | null {
  if (DUAL_CLUB_PAIRS.length === 0) return null;
  const pair = pickRandom(DUAL_CLUB_PAIRS, rng);
  const correctPlayer = pickRandom(pair.matches, rng);

  // Prefer smart distractors who played for exactly ONE of the two clubs
  const oneClubOnly = GAMES_PLAYERS.filter((p) => {
    const hasA = p.clubs.includes(pair.clubA);
    const hasB = p.clubs.includes(pair.clubB);
    return (hasA && !hasB) || (!hasA && hasB);
  });
  const neitherClub = GAMES_PLAYERS.filter(
    (p) => !p.clubs.includes(pair.clubA) && !p.clubs.includes(pair.clubB)
  );

  const distractorPool = [
    ...shuffleArray(oneClubOnly, rng),
    ...shuffleArray(neitherClub, rng),
  ];
  const distractors: GamePlayer[] = [];
  const seen = new Set<string>([correctPlayer.id]);
  for (const cand of distractorPool) {
    if (!seen.has(cand.id)) {
      seen.add(cand.id);
      distractors.push(cand);
      if (distractors.length === 3) break;
    }
  }
  if (distractors.length < 3) return null;

  const clubAName = GAME_CLUBS[pair.clubA]?.name ?? pair.clubA;
  const clubBName = GAME_CLUBS[pair.clubB]?.name ?? pair.clubB;

  const toPlayerOption = (p: GamePlayer): SprintOption => ({
    id: p.id,
    labelPl: p.name,
    labelEn: p.name,
    badge: p.nationality.flag,
  });

  const options = shuffleArray(
    [correctPlayer, ...distractors].map(toPlayerOption),
    rng
  ) as [SprintOption, SprintOption, SprintOption, SprintOption];

  return {
    id: `sprint-both-${seq}-${pair.clubA}-${pair.clubB}-${correctPlayer.id}`,
    type: 'both_clubs',
    promptPl: `Który piłkarz grał zarówno w ${clubAName}, jak i w ${clubBName}?`,
    promptEn: `Which footballer played for both ${clubAName} and ${clubBName}?`,
    options,
    correctOptionId: correctPlayer.id,
  };
}

/**
 * Generates the next 100% factual Sprint question, rotating dynamically across all 4 types.
 */
export function generateSprintQuestion(
  seq: number,
  rng: () => number = Math.random,
  forcedType?: SprintQuestionType
): SprintQuestion {
  const types: readonly SprintQuestionType[] = [
    'club_played',
    'trophy_winner',
    'nationality',
    'both_clubs',
  ];
  const type = forcedType ?? types[Math.floor(rng() * types.length)];

  const builders: Record<SprintQuestionType, () => SprintQuestion | null> = {
    club_played: () => buildClubPlayedQuestion(rng, seq),
    trophy_winner: () => buildTrophyWinnerQuestion(rng, seq),
    nationality: () => buildNationalityQuestion(rng, seq),
    both_clubs: () => buildBothClubsQuestion(rng, seq),
  };

  return (
    builders[type]() ??
    buildNationalityQuestion(rng, seq) ??
    buildClubPlayedQuestion(rng, seq)!
  );
}

/**
 * Combo multiplier: x1 normally, x2 after 3 correct in a row, x3 after 6 in a row.
 */
export function getSprintComboMultiplier(currentStreakBeforeAnswer: number): 1 | 2 | 3 {
  if (currentStreakBeforeAnswer >= 6) return 3;
  if (currentStreakBeforeAnswer >= 3) return 2;
  return 1;
}

/**
 * Computes points earned and optional +2s bonus for a correct Sprint answer.
 */
export function applySprintAnswer(params: {
  isCorrect: boolean;
  currentStreak: number;
}): {
  nextStreak: number;
  pointsAwarded: number;
  multiplierUsed: 1 | 2 | 3;
  timeBonusSec: number;
} {
  if (!params.isCorrect) {
    return {
      nextStreak: 0,
      pointsAwarded: 0,
      multiplierUsed: 1,
      timeBonusSec: 0,
    };
  }

  const nextStreak = params.currentStreak + 1;
  const multiplierUsed = getSprintComboMultiplier(params.currentStreak);
  const timeBonusSec =
    nextStreak % SPRINT_STREAK_BONUS_INTERVAL === 0 ? SPRINT_TIME_BONUS_SEC : 0;

  return {
    nextStreak,
    pointsAwarded: multiplierUsed,
    multiplierUsed,
    timeBonusSec,
  };
}

export function buildSprintShareText(params: {
  score: number;
  correctCount: number;
  totalAnswered: number;
  maxStreak: number;
  bestScore: number;
  lang?: 'pl' | 'en';
}): string {
  const { score, correctCount, totalAnswered, maxStreak, bestScore, lang = 'pl' } = params;
  const accuracy =
    totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;

  if (lang === 'en') {
    return [
      `⚡ VeloGoal 60-Second Sprint — ${score} pts`,
      `🎯 Accuracy: ${correctCount}/${totalAnswered} (${accuracy}%) · 🔥 Max combo: ${maxStreak}`,
      `🏆 Personal Best: ${Math.max(score, bestScore)} pts`,
      'Play: velogoal.vercel.app',
    ].join('\n');
  }

  return [
    `⚡ VeloGoal Sprint 60s — ${score} pkt`,
    `🎯 Trafienia: ${correctCount}/${totalAnswered} (${accuracy}%) · 🔥 Seria: ${maxStreak}`,
    `🏆 Rekord: ${Math.max(score, bestScore)} pkt`,
    'Zagraj: velogoal.vercel.app',
  ].join('\n');
}
