export type Language = 'pl' | 'en';

export type TabId = 'home' | 'transfers' | 'clubs' | 'stats';

export type LeagueId =
  | 'all'
  | 'premier-league'
  | 'la-liga'
  | 'bundesliga'
  | 'serie-a'
  | 'ligue-1'
  | 'ekstraklasa'
  | 'ucl';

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
  shortName: string;
  leagueId: Exclude<LeagueId, 'all' | 'ucl'>;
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
}

export interface NewsArticle {
  id: string;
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
  highlightWord: LocalizedText;
  teaser: LocalizedText;
  summary: LocalizedText;
  takeaways: LocalizedStringArray;
  sourceName: string;
  sourceUrl: string;
}

export type TransferStatus = 'confirmed' | 'rumor';

export type TransferFilter = 'all' | 'confirmed' | 'rumor';

export interface TransferRumor {
  id: string;
  playerName: string;
  position: string;
  age?: number;
  status: TransferStatus;
  fromClubId: string;
  toClubId: string;
  fromClub?: string;
  toClub?: string;
  fee: LocalizedText;
  reliability: number; // 1-10
  sourceNote: LocalizedText;
  aiJustification?: LocalizedText;
  sourceName: string;
  sourceUrl?: string;
  updatedAgo: LocalizedText;
  updatedAt?: string;
  isSpotlight?: boolean;
  keywords: string[];
  socialCopy?: {
    igCaption: LocalizedText;
    tiktokScript: LocalizedText;
  };
}

export type FormResult = 'W' | 'D' | 'L';

export interface MatchPick {
  id: string;
  matchExternalId?: string;
  leagueId: Exclude<LeagueId, 'all'>;
  homeClubId: string;
  awayClubId: string;
  homeTeamName?: string;
  awayTeamName?: string;
  kickoff: LocalizedText;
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
  };
  oddsAvailable?: boolean;
  keyStatBadge?: LocalizedText;
  keyStats: LocalizedStringArray;
  recommendedPick: LocalizedText;
  confidence: 1 | 2 | 3 | 4 | 5;
  rationale: LocalizedText;
  valueScore?: number;
  isTopPick: boolean;
  isPickOfDay?: boolean;
  socialCopy?: {
    igCaption: LocalizedText;
    tiktokScript: LocalizedText;
  };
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

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'lime' | 'cyan';
}
