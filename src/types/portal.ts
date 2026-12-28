import type { CompetitionId } from '../../config/competitions';

export type Language = 'pl' | 'en';

export type TabId = 'home' | 'report' | 'stats' | 'games';

export type DailyReportSubView = 'digest' | 'transfers';

export type ProfileSheetTab = 'clubs' | 'blacklist' | 'bookmarks' | 'video';

export type ClubDirectoryGroupId =
  | 'ekstraklasa'
  | 'premier-league'
  | 'la-liga'
  | 'bundesliga'
  | 'serie-a'
  | 'ligue1-europe'
  | 'national-teams';

export type LeagueId = 'all' | CompetitionId;

export interface LocalizedText {
  pl: string;
  en: string;
}

export interface LocalizedStringArray {
  pl: string[];
  en: string[];
}

export interface Club {
  id: string;
  name: string;
  displayNamePl?: string;
  shortName: string;
  leagueId: Exclude<LeagueId, 'all' | 'ucl'> | 'national-teams';
  directoryGroup?: ClubDirectoryGroupId;
  country: LocalizedText;
  primaryColor: string;
  secondaryColor: string;
  stadium: string;
}

export interface LeagueMeta {
  id: Exclude<LeagueId, 'all'>;
  name: LocalizedText;
  country: LocalizedText;
  accentColor: string;
  shortCode: string;
  espnSlug?: string;
}

export type SourceType = 'X_INSIDER' | 'OFFICIAL' | 'PORTAL';

export type SourceTier = 1 | 2 | 3;

export interface NewsArticle {
  id: string;
  category?: 'news' | 'transfer';
  leagueId: Exclude<LeagueId, 'all'>;
  clubIds: string[];
  keywords: string[];
  isHero?: boolean;
  isBreaking?: boolean;
  imageUrl?: string;
  useTacticalVisual?: boolean;
  imageAlt: LocalizedText;
  publishedAgo: LocalizedText;
  minutesAgo: number;
  title: LocalizedText;
  graphicHeadline?: LocalizedText;
  highlightWord: LocalizedText;
  teaser: LocalizedText;
  summary: LocalizedText;
  takeaways: LocalizedStringArray;
  sourceName: string;
  sourceUrl: string;
  sourceType?: SourceType;
  sourceTier?: SourceTier;
  sourceHandle?: string;
  sourceBadge?: 'OPTA';
  originalLang?: Language;
  translatedLangs?: Partial<Record<Language, boolean>>;
  titlePl?: string;
  summaryPl?: string;
  bodyPl?: string;
  readingMinutes?: number;
  topScore?: number;
  aiEnhanced?: boolean;
}

export type TransferStatus = 'confirmed' | 'rumor';

export type TransferReliabilityTier = 'confirmed' | 'reliable' | 'rumor';

export type TransferFilter =
  | 'all'
  | 'confirmed'
  | 'reliable'
  | 'journalists'
  | 'rumor';

export interface TransferClubTag {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
}

export interface TransferRumor {
  id: string;
  playerName: string;
  position: string;
  age?: number;
  status: TransferStatus;
  reliabilityTier?: TransferReliabilityTier;
  fromClubId: string;
  toClubId: string;
  fromClub?: string;
  toClub?: string;
  mentionedClubs?: TransferClubTag[];
  matchedJournalists?: string[];
  isJournalistRadar?: boolean;
  reliabilityReason?: LocalizedText;
  fee: LocalizedText;
  reliability: number; // 1-10
  sourceNote: LocalizedText;
  aiJustification?: LocalizedText;
  sourceName: string;
  sourceUrl?: string;
  sourceHandle?: string;
  sourceTier?: SourceTier;
  imageUrl?: string;
  detectedPlayerName?: string;
  updatedAgo: LocalizedText;
  updatedAt?: string;
  isSpotlight?: boolean;
  keywords: string[];
  originalLang?: Language;
  translatedLangs?: Partial<Record<Language, boolean>>;
  titlePl?: string;
  summaryPl?: string;
  headline?: LocalizedText;
  socialCopy?: {
    igCaption: LocalizedText;
    tiktokScript: LocalizedText;
  };
}

export type FormResult = 'W' | 'D' | 'L';

export interface BookmakerConsensusOdds {
  odd1: number;
  oddX: number;
  odd2: number;
  source: 'bookmaker';
  bookmakerCount: number;
}

export interface MatchPick {
  id: string;
  matchExternalId?: string;
  leagueId: Exclude<LeagueId, 'all'>;
  leagueLogoUrl?: string;
  espnLeagueSlug?: string;
  homeClubId: string;
  awayClubId: string;
  homeTeamEspnId?: string;
  awayTeamEspnId?: string;
  homeTeamName?: string;
  awayTeamName?: string;
  homeLogoUrl?: string;
  awayLogoUrl?: string;
  homeScore?: string;
  awayScore?: string;
  homeShootoutScore?: string;
  awayShootoutScore?: string;
  isExtraTime?: boolean;
  isPenalties?: boolean;
  matchState?: 'pre' | 'in' | 'post';
  liveClock?: string;
  statusDetail?: string;
  homeRecord?: string;
  awayRecord?: string;
  kickoff: LocalizedText;
  kickoffIso?: string;
  dateKey?: string; // YYYY-MM-DD in Europe/Warsaw (CET/CEST)
  venue?: string;
  isMarquee?: boolean;
  homeForm: FormResult[];
  awayForm: FormResult[];
  probabilities: {
    home: number;
    draw: number;
    away: number;
  };
  odds: {
    home: string;
    draw: string;
    away: string;
    over25: string;
    under25?: string;
  };
  bookmakerOdds?: BookmakerConsensusOdds;
  oddsAvailable?: boolean;
  keyStatBadge?: LocalizedText;
  keyStats: LocalizedStringArray;
  recommendedPick: LocalizedText;
  confidence: 1 | 2 | 3 | 4 | 5;
  rationale: LocalizedText;
  valueScore?: number;
  isTopPick: boolean;
  isPickOfDay?: boolean;
  aiAnalyzed?: boolean;
  socialCopy?: {
    igCaption: LocalizedText;
    tiktokScript: LocalizedText;
  };
  espnVideos?: VideoHighlightItem[];
}

export type MatchSortMode = 'top-value' | 'wildest' | 'kickoff';

export type StreakTone = 'mint' | 'gold' | 'coral' | 'neutral';

export interface TeamStreakItem {
  id: string;
  teamSide: 'home' | 'away';
  teamName: string;
  teamLogoUrl?: string;
  category:
    | 'form'
    | 'clean-sheet'
    | 'goals-over25'
    | 'btts'
    | 'cards'
    | 'corners';
  label: LocalizedText;
  hits: number;
  total: number;
  ratioText: string; // e.g. "8/10"
  hitRatePct: number;
  tone: StreakTone;
}

export interface H2HStreakItem {
  id: string;
  teamSide?: 'home' | 'away' | 'both';
  teamName?: string;
  teamLogoUrl?: string;
  category:
    | 'wins'
    | 'clean-sheet'
    | 'goals-over25'
    | 'btts'
    | 'first-to-score'
    | 'cards';
  label: LocalizedText;
  hits: number;
  total: number;
  ratioText: string; // e.g. "8/9"
  hitRatePct: number;
  tone: StreakTone;
}

export interface H2HRecentMatch {
  id: string;
  date: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
}

export interface MarketValuePick {
  id: string;
  marketType:
    | 'over25'
    | 'under25'
    | 'btts'
    | '1x2'
    | 'double-chance'
    | 'corners'
    | 'cards'
    | 'player-prop';
  label: LocalizedText;
  hitRatePct: number;
  odds: number;
  oddsSource: 'bookmaker' | 'espn' | 'baseline';
  valueIndex: number; // (hitRatePct / 100) * odds
  edgePct: number; // Math.round((valueIndex - 1) * 100)
  sampleText?: string; // e.g. "8/10"
}

export interface PlayerPropPick {
  id: string;
  playerName: string;
  position: string;
  teamSide: 'home' | 'away';
  teamName: string;
  teamLogoUrl?: string;
  headshotUrl?: string;
  marketLabel: LocalizedText;
  statBasis: LocalizedText;
  hitRatePct: number;
  odds: number;
  valueIndex: number;
  edgePct: number;
}

export interface PlayerMatchStats {
  goals?: number;
  assists?: number;
  shots?: number;
  shotsOnTarget?: number;
  tackles?: number;
  interceptions?: number;
  foulsCommitted?: number;
  passes?: number;
  passAccuracyPct?: number;
  saves?: number;
  offsides?: number;
  minutesPlayed?: number;
  yellowCards?: number;
  redCards?: number;
}

export interface MatchLineupPlayer {
  id: string;
  athleteId?: string;
  headshotUrl?: string;
  name: string;
  shortName: string;
  jersey: string;
  position: string;
  formationPlace?: number;
  starter: boolean;
  isCaptain?: boolean;
  subbedIn?: boolean;
  subbedOut?: boolean;
  goals?: number;
  assists?: number;
  yellowCard?: boolean;
  redCard?: boolean;
  matchStats?: PlayerMatchStats;
}

export interface MatchInjuryItem {
  id: string;
  playerName: string;
  teamSide: 'home' | 'away';
  teamName: string;
  status: string;
  detail: string;
}

export interface MatchTeamLineup {
  teamSide: 'home' | 'away';
  teamName: string;
  teamLogoUrl?: string;
  formation: string;
  coach?: string;
  isOfficial: boolean;
  starters: MatchLineupPlayer[];
  bench: MatchLineupPlayer[];
}

export interface MatchLineupsData {
  isOfficial: boolean;
  home: MatchTeamLineup;
  away: MatchTeamLineup;
  injuries: MatchInjuryItem[];
}

export interface MatchComparisonMetrics {
  homeAvgGoalsFor: number;
  awayAvgGoalsFor: number;
  homeAvgGoalsAgainst: number;
  awayAvgGoalsAgainst: number;
  combinedAvgTotalGoals: number;
  homeOver25Pct: number;
  awayOver25Pct: number;
  homeBttsPct: number;
  awayBttsPct: number;
  avgCardsPerMatch: number;
  avgCornersPerMatch: number;
  homeWinPct: number;
  awayWinPct: number;
  homeSampleSize: number;
  awaySampleSize: number;
}

export interface MatchMathAnalytics {
  matchId: string;
  eventId?: string;
  slug?: string;
  source: 'espn-deep' | 'baseline';
  fetchedAt: string;
  homeForm: FormResult[];
  awayForm: FormResult[];
  teamStreaks: TeamStreakItem[];
  h2hStreaks: H2HStreakItem[];
  h2hRecentMatches: H2HRecentMatch[];
  playerProps: PlayerPropPick[];
  markets: MarketValuePick[];
  bestValue: MarketValuePick;
  over25Odds: number;
  under25Odds: number;
  oddsSource: 'bookmaker' | 'espn' | 'baseline';
  isHotMatch: boolean;
  hotMatchReason?: LocalizedText;
  wildnessScore: number;
  comparison: MatchComparisonMetrics;
  lineups?: MatchLineupsData;
  videos?: VideoHighlightItem[];
  goalEvents?: MatchGoalEvent[];
  liveStats?: MatchLiveStatRow[];
  liveStatsFetched?: boolean;
  keyEvents?: MatchKeyEvent[];
}

export type MatchesSubView =
  | 'matches'
  | 'top-bets'
  | 'tables-leaders'
  | 'standings';

export type TopBetCategory =
  | 'all'
  | 'playerbets'
  | 'goals-btts'
  | 'result-dc'
  | 'corners-cards';

export type OddsPresetId = 'custom' | 'safe' | 'sweet-spot' | 'high';

export interface AggregatedTopBet {
  id: string;
  slipLegId: string;
  matchId: string;
  pick: MatchPick;
  category: Exclude<TopBetCategory, 'all'>;
  marketType: MarketValuePick['marketType'];
  label: LocalizedText;
  statProof: LocalizedText;
  hitRatePct: number;
  odds: number;
  oddsType: 'bookmaker' | 'market' | 'estimated';
  edgePct: number;
  confidenceScore: number;
  playerName?: string;
  playerPosition?: string;
  playerTeamLogoUrl?: string;
}

export type StandingZone =
  | 'ucl'
  | 'uel'
  | 'uecl'
  | 'playoff'
  | 'relegation'
  | 'none';

export interface StandingRow {
  rank: number;
  teamId: string;
  teamName: string;
  shortName: string;
  logoUrl?: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  zone: StandingZone;
  noteDescription?: string;
  noteColor?: string;
  form?: FormResult[];
  /** Live provisional match overlay (pure math applied from currently IN matches) */
  isLive?: boolean;
  liveScoreLabel?: string;
  liveClock?: string;
  liveRankDelta?: number;
  preLiveRank?: number;
  liveOutcome?: 'W' | 'D' | 'L';
  liveOpponentName?: string;
}

export interface StandingConferenceGroup {
  name: string;
  entries: StandingRow[];
}

export interface LeagueStandings {
  leagueId: Exclude<LeagueId, 'all'>;
  leagueLogoUrl?: string;
  slug: string;
  title: string;
  fetchedAt: string;
  entries: StandingRow[];
  groups?: StandingConferenceGroup[];
}

export type LeagueLeaderCategory = 'goals' | 'assists' | 'ga' | 'cards';

export interface LeagueLeaderPlayer {
  athleteId: string;
  name: string;
  shortName: string;
  headshotUrl: string;
  position?: string;
  jersey?: string;
  age?: number;
  nationality?: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamLogoUrl?: string;
  matches: number;
  goals: number;
  assists: number;
  goalContributions: number;
  yellowCards: number;
  redCards: number;
  shotsOnTarget?: number;
  totalShots?: number;
  accuratePasses?: number;
  saves?: number;
}

export interface LeagueLeadersData {
  leagueId: Exclude<LeagueId, 'all'>;
  slug: string;
  seasonYear: number;
  seasonLabel?: string;
  fetchedAt: string;
  players: LeagueLeaderPlayer[];
  scorers?: LeagueLeaderPlayer[];
  assists?: LeagueLeaderPlayer[];
  canadian?: LeagueLeaderPlayer[];
  cards?: LeagueLeaderPlayer[];
}

export type StudioFormat = '4:5' | '9:16';

export type StudioItem =
  | { type: 'news'; data: NewsArticle }
  | { type: 'transfer'; data: TransferRumor }
  | { type: 'pick'; data: MatchPick };

export interface TikTokScriptParts {
  hook: string;
  core: string;
  cta: string;
}

export type ThemeMode = 'dark' | 'light';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'sapphire' | 'gold';
}

export type VideoHighlightSource = 'youtube' | 'espn';

export interface YouTubeChannelConfig {
  id: string;
  name: string;
  leagueId?: Exclude<LeagueId, 'all'>;
  builtIn?: boolean;
}

export interface VideoHighlightItem {
  id: string;
  source: VideoHighlightSource;
  videoId?: string;
  espnClipId?: string;
  title: string;
  channelName: string;
  channelId?: string;
  leagueId?: Exclude<LeagueId, 'all'>;
  thumbnailUrl: string;
  watchUrl: string;
  embedUrl?: string;
  mp4Url?: string;
  durationSec?: number;
  publishedAt: string;
  matchedMatchId?: string;
  matchedEventId?: string;
}

export interface MatchGoalEvent {
  id: string;
  minute: string;
  scorerName: string;
  teamSide: 'home' | 'away';
  teamName: string;
  isPenalty?: boolean;
  isOwnGoal?: boolean;
  detail?: string;
}

export interface MatchLiveStatRow {
  key: string;
  label: LocalizedText;
  homeValue: number;
  awayValue: number;
  homeDisplay: string;
  awayDisplay: string;
  suffix?: string;
  maxScale?: number;
  lowerIsBetter?: boolean;
}

export type MatchKeyEventType = 'goal' | 'yellow-card' | 'red-card' | 'substitution';

export interface MatchKeyEvent {
  id: string;
  type: MatchKeyEventType;
  minute: string;
  playerName: string;
  playerId?: string;
  secondaryPlayerName?: string;
  secondaryPlayerId?: string;
  assistPlayerName?: string;
  assistPlayerId?: string;
  runningHomeScore?: number;
  runningAwayScore?: number;
  teamSide: 'home' | 'away';
  teamName: string;
  isPenalty?: boolean;
  isOwnGoal?: boolean;
  detail?: string;
}

export interface SocialPackInput {
  id?: string;
  title: string;
  description?: string;
  summary?: string;
  image?: string;
  url?: string;
  club?: string;
  clubId?: string;
  accentHex?: string;
  source?: string;
  category: 'news' | 'transfer' | 'match';
  badge?: string;
  publishedAt?: string;
  question?: string;
}
