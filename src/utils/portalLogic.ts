import type {
  Club,
  ClubDirectoryGroupId,
  Language,
  LeagueId,
  NewsArticle,
  StudioItem,
  TikTokScriptParts,
  TransferFilter,
  TransferRumor,
} from '../types/portal.ts';
import {
  formatClubLabel,
  normalizeTextKey,
  parseTikTokScriptParts,
  resolveClubId,
} from './clubResolver.ts';
import {
  findClubMatchesOrdered,
  isRoundupHeadline,
} from './clubMatcher.ts';
import { getBrandHashtag, getBrandName } from '../../config/brand.ts';

export type ReliabilityTone = 'low' | 'medium' | 'high';

export function getReliabilityTone(score: number): ReliabilityTone {
  if (score >= 8) return 'high';
  if (score >= 5) return 'medium';
  return 'low';
}

export function normalizeKeyword(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > 32) return null;
  return cleaned;
}

export function addUniqueKeyword(existing: string[], raw: string): string[] {
  const normalized = normalizeKeyword(raw);
  if (!normalized) return existing;
  const lower = normalized.toLowerCase();
  if (existing.some((k) => k.toLowerCase() === lower)) {
    return existing;
  }
  return [...existing, normalized];
}

export function matchesKeywords(
  textPool: string[],
  trackedKeywords: string[]
): boolean {
  if (trackedKeywords.length === 0) return false;
  const haystack = textPool.join(' ').toLowerCase();
  return trackedKeywords.some((kw) => haystack.includes(kw.toLowerCase()));
}

function findMatchedFollowedClubForArticle(
  article: NewsArticle,
  followedClubIds: string[]
): string | undefined {
  if (followedClubIds.length === 0) return undefined;
  const titlePl = article.titlePl ?? article.title.pl;
  const titleEn = article.title.en;

  // Never let a multi-match European roundup hijack "Tylko moje kluby"
  if (isRoundupHeadline(titlePl) || isRoundupHeadline(titleEn)) {
    return undefined;
  }

  const followedSet = new Set(followedClubIds);

  // 1. Any tagged club on the non-roundup article matches a followed club
  const taggedClubId = article.clubIds.find((id) => followedSet.has(id));
  if (taggedClubId) {
    return taggedClubId;
  }

  // 2. Any followed club (or its star player/alias) explicitly mentioned in the TITLE (PL or EN)
  const titleMatches = findClubMatchesOrdered(`${titlePl} ${titleEn}`);
  const titleHit = titleMatches.find((m) => followedSet.has(m.clubId));
  return titleHit?.clubId;
}

export function filterNewsArticles(
  articles: NewsArticle[],
  selectedLeague: LeagueId,
  myClubsOnly: boolean,
  followedClubIds: string[],
  trackedKeywords: string[]
): NewsArticle[] {
  return articles.filter((article) => {
    if (selectedLeague !== 'all' && article.leagueId !== selectedLeague) {
      return false;
    }
    if (myClubsOnly) {
      const clubMatch = Boolean(
        findMatchedFollowedClubForArticle(article, followedClubIds)
      );
      const titlePl = article.titlePl ?? article.title.pl;
      const isRoundup =
        isRoundupHeadline(titlePl) || isRoundupHeadline(article.title.en);
      // Match tracked keywords strictly on Title + explicit keywords (never buried roundup footnotes)
      const keywordMatch =
        !isRoundup &&
        matchesKeywords(
          [titlePl, article.title.pl, article.title.en, ...article.keywords],
          trackedKeywords
        );
      if (!clubMatch && !keywordMatch) {
        return false;
      }
    }
    return true;
  });
}

export function transferMatchesFavoriteClubs(
  item: TransferRumor,
  followedClubIds: string[],
  clubsById: Record<string, Club> = {}
): boolean {
  if (followedClubIds.length === 0) return false;
  const followedSet = new Set(followedClubIds.map((id) => id.toLowerCase()));

  const candidateIds = [
    item.fromClubId,
    item.toClubId,
    resolveClubId(item.fromClub),
    resolveClubId(item.toClub),
    ...(item.mentionedClubs?.map((c) => c.id) ?? []),
  ].filter((id): id is string => Boolean(id));

  if (candidateIds.some((id) => followedSet.has(id.toLowerCase()))) {
    return true;
  }

  const followedNames = new Set(
    followedClubIds
      .map((id) => clubsById[id]?.name)
      .filter((name): name is string => Boolean(name))
      .map((name) => normalizeTextKey(name))
  );

  const candidateNames = [
    item.fromClub,
    item.toClub,
    ...(item.mentionedClubs?.map((c) => c.name) ?? []),
  ]
    .filter((name): name is string => Boolean(name))
    .map((name) => normalizeTextKey(name));

  return candidateNames.some((name) => followedNames.has(name));
}

export function isJournalistRadarTransfer(item: TransferRumor): boolean {
  return Boolean(
    item.isJournalistRadar ||
      (item.matchedJournalists && item.matchedJournalists.length > 0) ||
      item.sourceHandle
  );
}

export function filterTransfers(
  transfers: TransferRumor[],
  statusFilter: TransferFilter,
  onlyHighReliability = false,
  onlyFavoriteClubs = false,
  followedClubIds: string[] = [],
  clubsById: Record<string, Club> = {}
): TransferRumor[] {
  return transfers.filter((item) => {
    if (statusFilter === 'confirmed') {
      const isConfirmed =
        item.reliability >= 9 ||
        item.reliabilityTier === 'confirmed' ||
        item.status === 'confirmed';
      if (!isConfirmed) return false;
    } else if (statusFilter === 'reliable') {
      if (item.reliability < 7) return false;
    } else if (statusFilter === 'journalists') {
      if (!isJournalistRadarTransfer(item)) return false;
    } else if (statusFilter === 'rumor') {
      if (item.status !== 'rumor') return false;
    }
    if (onlyHighReliability && item.reliability < 7) {
      return false;
    }
    if (
      onlyFavoriteClubs &&
      !transferMatchesFavoriteClubs(item, followedClubIds, clubsById)
    ) {
      return false;
    }
    return true;
  });
}

export function filterClubs(
  clubs: Club[],
  searchQuery: string,
  leagueOrGroupFilter: LeagueId | ClubDirectoryGroupId
): Club[] {
  const q = normalizeTextKey(searchQuery);
  return clubs.filter((club) => {
    if (leagueOrGroupFilter !== 'all' && leagueOrGroupFilter !== 'ucl') {
      const groupMatch =
        club.directoryGroup === leagueOrGroupFilter ||
        club.leagueId === leagueOrGroupFilter;
      if (!groupMatch) return false;
    }
    if (!q) return true;
    const haystack = normalizeTextKey(
      `${club.name} ${club.displayNamePl ?? ''} ${club.shortName} ${club.stadium} ${club.country.pl} ${club.country.en}`
    );
    return haystack.includes(q);
  });
}

export interface PersonalizedFeedItem {
  kind: 'news' | 'transfer';
  id: string;
  matchedReason: { pl: string; en: string };
  news?: NewsArticle;
  transfer?: TransferRumor;
}

export function buildPersonalizedFeed(
  articles: NewsArticle[],
  transfers: TransferRumor[],
  clubsById: Record<string, Club>,
  followedClubIds: string[],
  trackedKeywords: string[]
): PersonalizedFeedItem[] {
  const feed: PersonalizedFeedItem[] = [];

  for (const article of articles) {
    const matchedClubId = findMatchedFollowedClubForArticle(
      article,
      followedClubIds
    );
    const titlePl = article.titlePl ?? article.title.pl;
    const isRoundup =
      isRoundupHeadline(titlePl) || isRoundupHeadline(article.title.en);
    const matchedKw = isRoundup
      ? undefined
      : trackedKeywords.find((kw) =>
          [titlePl, article.title.pl, article.title.en, ...article.keywords]
            .join(' ')
            .toLowerCase()
            .includes(kw.toLowerCase())
        );
    if (matchedClubId || matchedKw) {
      const clubName = matchedClubId ? clubsById[matchedClubId]?.name : undefined;
      feed.push({
        kind: 'news',
        id: `news-${article.id}`,
        matchedReason: clubName
          ? { pl: `Obserwowany klub: ${clubName}`, en: `Followed club: ${clubName}` }
          : { pl: `Słowo kluczowe: ${matchedKw}`, en: `Tracked keyword: ${matchedKw}` },
        news: article,
      });
    }
  }

  for (const tr of transfers) {
    const resolvedCandidates = [
      tr.fromClubId,
      tr.toClubId,
      resolveClubId(tr.fromClub),
      resolveClubId(tr.toClub),
      ...(tr.mentionedClubs?.map((c) => c.id) ?? []),
    ].filter((id): id is string => Boolean(id));
    const matchedClubId = resolvedCandidates.find((id) =>
      followedClubIds.includes(id)
    );
    const matchedKw = trackedKeywords.find((kw) =>
      [
        tr.playerName,
        tr.fromClub ?? '',
        tr.toClub ?? '',
        tr.sourceNote.pl,
        tr.sourceNote.en,
        ...tr.keywords,
      ]
        .join(' ')
        .toLowerCase()
        .includes(kw.toLowerCase())
    );
    if (matchedClubId || matchedKw) {
      const clubName = matchedClubId ? clubsById[matchedClubId]?.name : undefined;
      feed.push({
        kind: 'transfer',
        id: `transfer-${tr.id}`,
        matchedReason: clubName
          ? { pl: `Transfer: ${clubName}`, en: `Transfer watch: ${clubName}` }
          : { pl: `Śledzony gracz: ${matchedKw}`, en: `Tracked tag: ${matchedKw}` },
        transfer: tr,
      });
    }
  }

  return feed;
}

export function buildStudioCopy(
  item: StudioItem,
  lang: Language,
  clubsById: Record<string, Club>
): { igCaption: string; tiktokScript: TikTokScriptParts } {
  const brandName = getBrandName(lang);
  const brandTag = getBrandHashtag(lang);

  if (item.type === 'news') {
    const art = item.data;
    if (lang === 'pl') {
      return {
        igCaption: `🚨 ${art.title.pl}\n\n${art.teaser.pl}\n\n${art.takeaways.pl[0] ?? ''}\n\n👇 Co o tym myślicie? Czy to zmieni układ sił w tym sezonie? Dajcie znać w komentarzu!\n\n${brandTag} #PiłkaNożna #NewsPiłkarski #FootballNews #Futbol`,
        tiktokScript: {
          hook: `Zatrzymaj scroll! ${art.title.pl} — to najważniejszy temat ostatnich godzin!`,
          core: `${art.teaser.pl} Według ${art.sourceName}, kluczowy czynnik to: ${art.takeaways.pl[0] ?? art.summary.pl}`,
          cta: `Napisz w komentarzu swój typ i zaobserwuj ${brandName} po codzienne piłkarskie konkrety!`,
        },
      };
    }
    return {
      igCaption: `🚨 ${art.title.en}\n\n${art.teaser.en}\n\n${art.takeaways.en[0] ?? ''}\n\n👇 Drop your take below — does this shift the title race this season?\n\n${brandTag} #FootballNews #Soccer #Matchday #EuropeanFootball`,
      tiktokScript: {
        hook: `Stop scrolling! ${art.title.en} — here is what just broke across Europe!`,
        core: `${art.teaser.en} According to ${art.sourceName}, the decisive detail is: ${art.takeaways.en[0] ?? art.summary.en}`,
        cta: `Sound off in the comments and follow ${brandName} for daily football breakdowns!`,
      },
    };
  }

  if (item.type === 'transfer') {
    const tr = item.data;
    const rawFromName = clubsById[tr.fromClubId]?.name ?? tr.fromClub ?? tr.fromClubId;
    const rawToName = clubsById[tr.toClubId]?.name ?? tr.toClub ?? tr.toClubId;
    const fromName = formatClubLabel(rawFromName, lang);
    const toName = formatClubLabel(rawToName, lang);
    const statusLabelPl = tr.status === 'confirmed' ? 'HERE WE GO! OFICJALNIE' : 'GORĄCA PLOTKA TRANSFEROWA';
    const statusLabelEn = tr.status === 'confirmed' ? 'HERE WE GO! DEAL AGREED' : 'HOT TRANSFER RUMOR';
    const displayTitle = tr.headline?.[lang] ?? tr.playerName;

    const customIgCaption = tr.socialCopy?.igCaption?.[lang]?.trim();
    const customTikTokRaw = tr.socialCopy?.tiktokScript?.[lang]?.trim();

    if (lang === 'pl') {
      const note = tr.aiJustification?.pl ?? tr.sourceNote.pl;
      return {
        igCaption:
          customIgCaption ||
          `⚡ ${statusLabelPl}: ${displayTitle}\n${fromName} ➡️ ${toName}\n\n💰 Kwota / Formuła: ${tr.fee.pl}\n📊 Wiarygodność ${brandName}: ${tr.reliability}/10\n📝 ${note}\n\n👇 Hit czy kit? Oceń ten transfer w skali 1–10!\n\n${brandTag} #Transfery #OknoTransferowe #HereWeGo #PiłkaNożna`,
        tiktokScript: customTikTokRaw
          ? parseTikTokScriptParts(customTikTokRaw)
          : {
              hook: `${tr.status === 'confirmed' ? 'HERE WE GO!' : 'Szykuje się bomba transferowa!'} ${displayTitle} na drodze z ${fromName} do ${toName}!`,
              core: `Wartość transakcji to ${tr.fee.pl}, a nasz wskaźnik wiarygodności pokazuje mocne ${tr.reliability} na 10. ${note}`,
              cta: `Hit czy kit? Pasuje do stylu ${toName}? Zostaw ocenę 1–10 w komentarzu i zapisz ten film!`,
            },
      };
    }

    const note = tr.aiJustification?.en ?? tr.sourceNote.en;
    return {
      igCaption:
        customIgCaption ||
        `⚡ ${statusLabelEn}: ${displayTitle}\n${fromName} ➡️ ${toName}\n\n💰 Fee / Deal: ${tr.fee.en}\n📊 ${brandName} Reliability: ${tr.reliability}/10\n📝 ${note}\n\n👇 Smart move or overpriced? Rate this move from 1 to 10!\n\n${brandTag} #Transfers #HereWeGo #TransferNews #Football`,
      tiktokScript: customTikTokRaw
        ? parseTikTokScriptParts(customTikTokRaw)
        : {
            hook: `${tr.status === 'confirmed' ? 'HERE WE GO!' : 'Massive transfer alert!'} ${displayTitle} from ${fromName} to ${toName} is heating up!`,
            core: `The deal stands at ${tr.fee.en} with a ${tr.reliability} out of 10 reliability rating. ${note}`,
            cta: `Smart move or overpriced for ${toName}? Drop your 1-to-10 rating below and follow for live transfer intel!`,
          },
    };
  }

  // Match Pick
  const pick = item.data;
  const home = clubsById[pick.homeClubId]?.name ?? pick.homeTeamName ?? pick.homeClubId;
  const away = clubsById[pick.awayClubId]?.name ?? pick.awayTeamName ?? pick.awayClubId;
  const customIgCaption = pick.socialCopy?.igCaption?.[lang]?.trim();
  const customTikTokRaw = pick.socialCopy?.tiktokScript?.[lang]?.trim();

  if (lang === 'pl') {
    return {
      igCaption:
        customIgCaption ||
        `📊 ANALIZA STATYSTYCZNA: ${home} vs ${away}\n⏰ ${pick.kickoff.pl}\n\n🎯 Wskazanie statystyczne: ${pick.recommendedPick.pl}\n📈 Rozkład modelu: ${pick.probabilities.home}% / ${pick.probabilities.draw}% / ${pick.probabilities.away}%\n⚡ Kluczowe dane: ${pick.keyStats.pl.join(' · ')}\n\n${pick.rationale.pl}\n\n👇 Jaki wynik typujecie w tym meczu?\n\n18+ | Analiza ma charakter wyłącznie informacyjno-statystyczny i nie stanowi porady bukmacherskiej.\n${brandTag} #StatystykiPiłkarskie #AnalizaMeczowa #xG #PiłkaNożna`,
      tiktokScript: customTikTokRaw
        ? parseTikTokScriptParts(customTikTokRaw)
        : {
            hook: `Liczby przed meczem ${home} kontra ${away} — sprawdź co wyliczył model statystyczny!`,
            core: `Prawdopodobieństwo gospodarzy to ${pick.probabilities.home}%, a kluczowy wskaźnik to ${pick.keyStatBadge?.pl ?? pick.keyStats.pl[0]}. Wskazanie statystyczne: ${pick.recommendedPick.pl}. ${pick.rationale.pl}`,
            cta: `Zgadzasz się z danymi czy czujesz niespodziankę? Wpisz wynik w komentarzu! (18+ | Charakter wyłącznie informacyjno-statystyczny)`,
          },
    };
  }

  return {
    igCaption:
      customIgCaption ||
      `📊 PRE-MATCH STATISTICAL ANALYSIS: ${home} vs ${away}\n⏰ ${pick.kickoff.en}\n\n🎯 Data-Backed Selection: ${pick.recommendedPick.en}\n📈 Model Probability Split: ${pick.probabilities.home}% / ${pick.probabilities.draw}% / ${pick.probabilities.away}%\n⚡ Key Metrics: ${pick.keyStats.en.join(' · ')}\n\n${pick.rationale.en}\n\n👇 What is your exact score prediction?\n\n18+ | Pre-match statistical analysis for informational purposes only — not betting advice.\n${brandTag} #FootballAnalytics #xG #MatchPreview #AIStats`,
    tiktokScript: customTikTokRaw
      ? parseTikTokScriptParts(customTikTokRaw)
      : {
          hook: `The pre-match numbers ahead of ${home} versus ${away} stand out — here is what our model flagged!`,
          core: `Home win probability sits at ${pick.probabilities.home}% backed by ${pick.keyStatBadge?.en ?? pick.keyStats.en[0]}. Top statistical angle: ${pick.recommendedPick.en}. ${pick.rationale.en}`,
          cta: `Back the numbers or expect an upset? Drop your scoreline below! (18+ | Informational & statistical purposes only)`,
        },
  };
}

export function formatTikTokScriptForCopy(parts: TikTokScriptParts): string {
  return `[HOOK 0–3s]\n${parts.hook}\n\n[CORE STORY 3–12s]\n${parts.core}\n\n[ENGAGEMENT CTA 12–15s]\n${parts.cta}`;
}
