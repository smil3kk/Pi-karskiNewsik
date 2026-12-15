import type {
  Club,
  Language,
  LeagueId,
  NewsArticle,
  StudioItem,
  TikTokScriptParts,
  TransferFilter,
  TransferRumor,
} from '../types/portal';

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
      const clubMatch = article.clubIds.some((id) => followedClubIds.includes(id));
      const keywordMatch = matchesKeywords(
        [
          article.title.pl,
          article.title.en,
          article.teaser.pl,
          article.teaser.en,
          ...article.keywords,
        ],
        trackedKeywords
      );
      if (!clubMatch && !keywordMatch) {
        return false;
      }
    }
    return true;
  });
}

export function filterTransfers(
  transfers: TransferRumor[],
  statusFilter: TransferFilter,
  onlyHighReliability: boolean
): TransferRumor[] {
  return transfers.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) {
      return false;
    }
    if (onlyHighReliability && item.reliability < 7) {
      return false;
    }
    return true;
  });
}

export function filterClubs(
  clubs: Club[],
  searchQuery: string,
  leagueFilter: LeagueId
): Club[] {
  const q = searchQuery.trim().toLowerCase();
  return clubs.filter((club) => {
    if (leagueFilter !== 'all' && leagueFilter !== 'ucl' && club.leagueId !== leagueFilter) {
      return false;
    }
    if (!q) return true;
    return (
      club.name.toLowerCase().includes(q) ||
      club.shortName.toLowerCase().includes(q) ||
      club.stadium.toLowerCase().includes(q) ||
      club.country.pl.toLowerCase().includes(q) ||
      club.country.en.toLowerCase().includes(q)
    );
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
    const matchedClubId = article.clubIds.find((id) => followedClubIds.includes(id));
    const matchedKw = trackedKeywords.find((kw) =>
      [article.title.pl, article.title.en, article.teaser.pl, article.teaser.en, ...article.keywords]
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
    const matchedClubId = [tr.fromClubId, tr.toClubId].find((id) =>
      followedClubIds.includes(id)
    );
    const matchedKw = trackedKeywords.find((kw) =>
      [tr.playerName, tr.sourceNote.pl, tr.sourceNote.en, ...tr.keywords]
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
  if (item.type === 'news') {
    const art = item.data;
    if (lang === 'pl') {
      return {
        igCaption: `🚨 ${art.title.pl}\n\n${art.teaser.pl}\n\n${art.takeaways.pl[0] ?? ''}\n\n👇 Co o tym myślicie? Czy to zmieni układ sił w tym sezonie? Dajcie znać w komentarzu!\n\n#PitchPulse #PiłkaNożna #NewsPiłkarski #FootballNews #Futbol`,
        tiktokScript: {
          hook: `Zatrzymaj scroll! ${art.title.pl} — to najważniejszy temat ostatnich godzin!`,
          core: `${art.teaser.pl} Według ${art.sourceName}, kluczowy czynnik to: ${art.takeaways.pl[0] ?? art.summary.pl}`,
          cta: `Napisz w komentarzu swój typ i zaobserwuj PitchPulse po codzienne piłkarskie konkrety!`,
        },
      };
    }
    return {
      igCaption: `🚨 ${art.title.en}\n\n${art.teaser.en}\n\n${art.takeaways.en[0] ?? ''}\n\n👇 Drop your take below — does this shift the title race this season?\n\n#PitchPulse #FootballNews #Soccer #Matchday #EuropeanFootball`,
      tiktokScript: {
        hook: `Stop scrolling! ${art.title.en} — here is what just broke across Europe!`,
        core: `${art.teaser.en} According to ${art.sourceName}, the decisive detail is: ${art.takeaways.en[0] ?? art.summary.en}`,
        cta: `Sound off in the comments and follow PitchPulse for daily football breakdowns!`,
      },
    };
  }

  if (item.type === 'transfer') {
    const tr = item.data;
    const fromName = clubsById[tr.fromClubId]?.name ?? tr.fromClubId;
    const toName = clubsById[tr.toClubId]?.name ?? tr.toClubId;
    const statusLabelPl = tr.status === 'confirmed' ? 'HERE WE GO! OFICJALNIE' : 'GORĄCA PLOTKA TRANSFEROWA';
    const statusLabelEn = tr.status === 'confirmed' ? 'HERE WE GO! DEAL AGREED' : 'HOT TRANSFER RUMOR';

    if (lang === 'pl') {
      return {
        igCaption: `⚡ ${statusLabelPl}: ${tr.playerName}\n${fromName} ➡️ ${toName}\n\n💰 Kwota / Formuła: ${tr.fee.pl}\n📊 Wiarygodność PitchPulse: ${tr.reliability}/10\n📝 ${tr.sourceNote.pl}\n\n👇 Hit czy przepłacony ruch? Oceń ten transfer w skali 1–10!\n\n#PitchPulse #Transfery #OknoTransferowe #HereWeGo #PiłkaNożna`,
        tiktokScript: {
          hook: `${tr.status === 'confirmed' ? 'HERE WE GO!' : 'Szykuje się bomba transferowa!'} ${tr.playerName} na drodze z ${fromName} do ${toName}!`,
          core: `Wartość transakcji to ${tr.fee.pl}, a nasz wskaźnik wiarygodności pokazuje mocne ${tr.reliability} na 10. ${tr.sourceNote.pl}`,
          cta: `Pasuje do stylu ${toName}? Zostaw ocenę 1–10 w komentarzu i zapisz ten film!`,
        },
      };
    }
    return {
      igCaption: `⚡ ${statusLabelEn}: ${tr.playerName}\n${fromName} ➡️ ${toName}\n\n💰 Fee / Deal: ${tr.fee.en}\n📊 PitchPulse Reliability: ${tr.reliability}/10\n📝 ${tr.sourceNote.en}\n\n👇 Masterstroke or overpriced gamble? Rate this move from 1 to 10!\n\n#PitchPulse #Transfers #HereWeGo #TransferNews #Football`,
      tiktokScript: {
        hook: `${tr.status === 'confirmed' ? 'HERE WE GO!' : 'Massive transfer alert!'} ${tr.playerName} from ${fromName} to ${toName} is heating up!`,
        core: `The deal stands at ${tr.fee.en} with a ${tr.reliability} out of 10 reliability rating. ${tr.sourceNote.en}`,
        cta: `Smart signing for ${toName}? Drop your 1-to-10 rating below and follow for live transfer intel!`,
      },
    };
  }

  // Match Pick
  const pick = item.data;
  const home = clubsById[pick.homeClubId]?.name ?? pick.homeClubId;
  const away = clubsById[pick.awayClubId]?.name ?? pick.awayClubId;

  if (lang === 'pl') {
    return {
      igCaption: `📊 ANALIZA AI: ${home} vs ${away}\n⏰ ${pick.kickoff.pl}\n\n🎯 Rekomendowany Typ Statystyczny: ${pick.recommendedPick.pl}\n📈 Szanse modelu: ${pick.probabilities.home}% / ${pick.probabilities.draw}% / ${pick.probabilities.away}%\n⚡ Kluczowe dane: ${pick.keyStats.pl.join(' · ')}\n\n${pick.rationale.pl}\n\n👇 Jaki wynik typujecie w tym hicie?\n\n18+ | Charakter wyłącznie informacyjno-statystyczny.\n#PitchPulse #StatystykiPiłkarskie #AnalizaMeczowa #xG #PiłkaNożna`,
      tiktokScript: {
        hook: `Liczby nie kłamią przed hitem ${home} kontra ${away}! Sprawdź co wyliczył model AI!`,
        core: `Prawdopodobieństwo wygranej gospodarzy to ${pick.probabilities.home}%, a kluczowy trend to ${pick.keyStats.pl[0]}. Statystyczny faworyt modelu: ${pick.recommendedPick.pl}. ${pick.rationale.pl}`,
        cta: `Zgadzasz się z danymi czy czujesz niespodziankę? Wpisz dokładny wynik w komentarzu!`,
      },
    };
  }

  return {
    igCaption: `📊 AI MATCH DATA: ${home} vs ${away}\n⏰ ${pick.kickoff.en}\n\n🎯 Recommended Statistical Pick: ${pick.recommendedPick.en}\n📈 Model Win Split: ${pick.probabilities.home}% / ${pick.probabilities.draw}% / ${pick.probabilities.away}%\n⚡ Key Metrics: ${pick.keyStats.en.join(' · ')}\n\n${pick.rationale.en}\n\n👇 What is your exact score prediction?\n\n18+ | For informational and statistical purposes only.\n#PitchPulse #FootballAnalytics #xG #MatchPreview #AIStats`,
    tiktokScript: {
      hook: `The numbers ahead of ${home} versus ${away} are wild — look what our AI model flagged!`,
      core: `Home win probability sits at ${pick.probabilities.home}% backed by ${pick.keyStats.en[0]}. Top statistical angle: ${pick.recommendedPick.en}. ${pick.rationale.en}`,
      cta: `Back the data or smell an upset? Drop your exact scoreline below!`,
    },
  };
}

export function formatTikTokScriptForCopy(parts: TikTokScriptParts): string {
  return `[HOOK 0–3s]\n${parts.hook}\n\n[CORE STORY 3–12s]\n${parts.core}\n\n[ENGAGEMENT CTA 12–15s]\n${parts.cta}`;
}
