import type { Language } from '../types/portal';
import { getBrandCopyright, getBrandName } from '../../config/brand';

export interface Translations {
  breakingLabel: string;
  prevHeadline: string;
  nextHeadline: string;
  live: {
    badgeLabel: string;
    fetchBtn: string;
    fetchingBtn: string;
    refreshBtn: string;
    retryBtn: string;
    liveFeedTag: string;
    updatedLabel: string;
    sourcesLabel: string;
    errorTitle: string;
    zeroMockNote: string;
    studioNeedsDataToast: string;
    fetchedToast: string;
    emptyHomeTitle: string;
    emptyHomeDesc: string;
    emptyTransfersTitle: string;
    emptyTransfersDesc: string;
    emptyStatsTitle: string;
    emptyStatsDesc: string;
    emptyFeedTitle: string;
    emptyFeedDesc: string;
  };
  nav: {
    home: string;
    report: string;
    reportMobile: string;
    transfers: string;
    stats: string;
    games: string;
    clubs: string;
    myClubs: string;
    studio: string;
    refresh: string;
    refreshing: string;
    switchToLight: string;
    switchToDark: string;
    languageLabel: string;
    searchPlaceholder: string;
    searchAria: string;
    profileLabel: string;
    profileAria: string;
  };
  home: {
    storyOfDay: string;
    hottestTransfer: string;
    aiPickOfDay: string;
    readBtn: string;
    fullStoryBtn: string;
    studioBtn: string;
    studioShortBtn: string;
    tldrToggle: string;
    leadToggle: string;
    viewAllTransfers: string;
    viewAllPicks: string;
    allLeagues: string;
    myClubsOnly: string;
    latestFeedTitle: string;
    latestFeedSubtitle: string;
    topStoriesTab: string;
    allNewsTab: string;
    readingTimeSuffix: string;
    originalSourceLink: string;
    emptyFeedTitle: string;
    emptyFeedDesc: string;
    resetFilters: string;
    reliabilityLabel: string;
    recommendedPickShort: string;
    hitOfDayLabel: string;
    hitOfDayCta: string;
    viewModeLabel: string;
    viewModeGrid: string;
    viewModeList: string;
    viewModeReport: string;
    trendingTitle: string;
    trendingAria: string;
    trendingActiveLabel: string;
    trendingClearBtn: string;
    hitCountdownAria: string;
  };
  dailyReport: {
    hubTitle: string;
    hubSubtitle: string;
    subTabDigest: string;
    subTabDigestShort: string;
    subTabTransfers: string;
    shortcutPrefix: string;
    shortcutItemsSuffix: string;
    shortcutCta: string;
    heading: string;
    subtitle: string;
    copyBtn: string;
    copiedBtn: string;
    copiedToast: string;
    copyFailedToast: string;
    filterAll: string;
    filterTransfers: string;
    filterPitch: string;
    filterMyClubs: string;
    showMoreBtn: string;
    showingCountPrefix: string;
    showingCountOf: string;
    emptyTitle: string;
    emptyDesc: string;
    emptyMyClubsDesc: string;
    resetFilterBtn: string;
    openRowAria: string;
  };
  insiderRadar: {
    kicker: string;
    title: string;
    subtitle: string;
    updatedAt: string;
    cacheWindow: string;
    refreshBtn: string;
    refreshingBtn: string;
    retryBtn: string;
    readTldrBtn: string;
    verifySourceBtn: string;
    typeInsider: string;
    typeOfficial: string;
    typePortal: string;
    scrollLeft: string;
    scrollRight: string;
    errorTitle: string;
    emptyTitle: string;
    emptyDesc: string;
    toastRefreshed: string;
  };
  transfers: {
    title: string;
    subtitle: string;
    filterAll: string;
    filterConfirmed: string;
    filterReliable: string;
    filterJournalists: string;
    filterRumor: string;
    reliability7Plus: string;
    favoriteClubsOnly: string;
    favoriteClubsEmptyHint: string;
    manageFavorites: string;
    resultsCount: string;
    ofTotal: string;
    statusConfirmed: string;
    statusOfficial: string;
    statusTalks: string;
    statusReliable: string;
    statusRumor: string;
    reliabilityMeter: string;
    aiJustificationLabel: string;
    sourceLabel: string;
    studioBtn: string;
    studioShortBtn: string;
    readFullSource: string;
    saveBtn: string;
    savedBtn: string;
    modalClose: string;
    modalDetailsHeading: string;
    marketFallbackTag: string;
    emptyTitle: string;
    emptyDesc: string;
    resetFilters: string;
    ageYears: string;
  };
  clubs: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    searchLabel: string;
    keywordTitle: string;
    keywordPlaceholder: string;
    addKeywordBtn: string;
    keywordError: string;
    trackedEmpty: string;
    leaguesTitle: string;
    allLeaguesCard: string;
    clubsCount: string;
    followBtn: string;
    followingBtn: string;
    noClubsMatch: string;
    myFeedTitle: string;
    myFeedSubtitle: string;
    myFeedEmptyTitle: string;
    myFeedEmptyDesc: string;
    openArticle: string;
    openStudio: string;
  };
  stats: {
    spotlightTitle: string;
    spotlightSubtitle: string;
    allMatchesTitle: string;
    allMatchesSubtitle: string;
    last5Form: string;
    winProbabilities: string;
    homeShort: string;
    drawShort: string;
    awayShort: string;
    oddsLabel: string;
    over25Label: string;
    recommendedPick: string;
    confidenceLabel: string;
    studioBtn: string;
    aiAnalyzeBtn: string;
    aiAnalyzingBtn: string;
    aiAnalyzedBadge: string;
    liveScoreBadge: string;
    finalScoreBadge: string;
    disclaimer: string;
    formLetters: { W: string; D: string; L: string };
    standingsBtn: string;
    allDaysFilter: string;
    marqueeFilter: string;
    allLeaguesFilter: string;
    todayLabel: string;
    yesterdayLabel: string;
    noMatchesForFilterTitle: string;
    noMatchesForFilterDesc: string;
    resetScheduleFilters: string;
    matchesLoadedBadge: string;
    timezoneNote: string;
    hotMatchBadge: string;
    bestValueLabel: string;
    chanceShort: string;
    oddsShort: string;
    valueShort: string;
    sortLabel: string;
    sortTopValue: string;
    sortWildest: string;
    sortKickoff: string;
    openSheetCta: string;
    deepDataBadge: string;
    myClubsOnly: string;
    noMatchesForMyClubsTitle: string;
    noMatchesForMyClubsDesc: string;
    subViewMatches: string;
    subViewTopBets: string;
    subViewTablesLeaders: string;
    subViewTablesLeadersShort: string;
    subViewStandings: string;
    tablesLeadersTitle: string;
    tablesLeadersSubtitle: string;
    cleanMatchesTitle: string;
    cleanMatchesSubtitle: string;
    openMatchDetailsAria: string;
  };
  topBets: {
    title: string;
    subtitle: string;
    catAll: string;
    catPlayerbets: string;
    catGoalsBtts: string;
    catResultDc: string;
    catCornersCards: string;
    oddsRangeLabel: string;
    oddsMinAria: string;
    oddsMaxAria: string;
    presetSafe: string;
    presetSweetSpot: string;
    presetHigh: string;
    bookmakerOddsTag: string;
    marketOddsTag: string;
    estimatedOddsTag: string;
    addSlipShort: string;
    onSlipShort: string;
    betsCountSuffix: string;
    emptyTitle: string;
    emptyDesc: string;
    resetOddsBtn: string;
    playerbetsLoadingHint: string;
    openMatchPicksAria: string;
  };
  matchSheet: {
    close: string;
    refresh: string;
    loadingDeep: string;
    tabTimeline: string;
    tabLineups: string;
    tabStats: string;
    tabPicks: string;
    tabStreaksH2H: string;
    tabPlayerProps: string;
    tabComparison: string;
    officialLineupBadge: string;
    predictedLineupBadge: string;
    pitchSideBoth: string;
    injuriesTitle: string;
    injuriesEmpty: string;
    benchTitle: string;
    benchEmpty: string;
    formAccordionTitle: string;
    teamPicksTitle: string;
    teamPicksSubtitle: string;
    groupResultDc: string;
    groupGoalsBtts: string;
    groupCornersCards: string;
    teamStreaksTitle: string;
    teamStreaksEmpty: string;
    h2hStreaksTitle: string;
    h2hEmpty: string;
    h2hRecentTitle: string;
    oddsStripTitle: string;
    over25Short: string;
    under25Short: string;
    espnOddsTag: string;
    baselineOddsTag: string;
    allMarketsTitle: string;
    playerPropsTitle: string;
    playerPropsSubtitle: string;
    playerPropsEmpty: string;
    comparisonTitle: string;
    comparisonSubtitle: string;
    metricGoalsFor: string;
    metricGoalsAgainst: string;
    metricOver25: string;
    metricBtts: string;
    metricWinRate: string;
    metricAvgTotalGoals: string;
    metricAvgCards: string;
    metricAvgCorners: string;
    metricFormPoints: string;
    formTrendTitle: string;
    formTrendSubtitle: string;
    formPtsUnit: string;
    addToSlip: string;
    addedToSlip: string;
    comparisonReadyHint: string;
    complianceLine: string;
  };
  standingsModal: {
    title: string;
    subtitle: string;
    close: string;
    loading: string;
    errorTitle: string;
    retry: string;
    empty: string;
    cachedBadge: string;
    colPos: string;
    colClub: string;
    colPlayed: string;
    colWdl: string;
    colGd: string;
    colPts: string;
    legendUcl: string;
    legendEurope: string;
    legendRelegation: string;
  };
  articleModal: {
    close: string;
    keyTakeaways: string;
    sourceAttribution: string;
    openSource: string;
    openInStudio: string;
    aiTranslateBtn: string;
    aiTranslatingBtn: string;
    aiTranslatedBadge: string;
    readerModeLabel: string;
    tabQuickSummary: string;
    tabFullDeepDive: string;
    verdictLabel: string;
    jumpToDeepBtn: string;
    deepLoadingTitle: string;
    retryDeepBtn: string;
    regenerateDeepBtn: string;
    cachedLocallyBadge: string;
    verifiedSourcesTitle: string;
    initialDispatchLabel: string;
    nightModeLabel: string;
    nightModeOnTooltip: string;
    nightModeOffTooltip: string;
    readOriginalBtn: string;
    aiEditorialRewriteBtn: string;
    aiEditorialRewritingBtn: string;
    aiEditorialBadge: string;
    zeroTokenHint: string;
  };
  bookmarks: {
    triggerLabel: string;
    drawerTitle: string;
    drawerSubtitle: string;
    close: string;
    clearAll: string;
    removeOne: string;
    saveAria: string;
    unsaveAria: string;
    savedToast: string;
    removedToast: string;
    clearedToast: string;
    filterAll: string;
    filterNews: string;
    filterTransfers: string;
    emptyTitle: string;
    emptyDesc: string;
    openReaderBtn: string;
    openTransferBtn: string;
    offlineReadyBadge: string;
  };
  studioModal: {
    title: string;
    subtitle: string;
    close: string;
    formatLabel: string;
    formatIg: string;
    formatTiktok: string;
    posterLangLabel: string;
    safeZonesToggle: string;
    durationLabel: string;
    zeroTokenBadge: string;
    aiCachedBadge: string;
    igCaptionLabel: string;
    tiktokScriptLabel: string;
    hookLabel: string;
    coreLabel: string;
    ctaLabel: string;
    copyIgBtn: string;
    copyTiktokBtn: string;
    aiGenerateBtn: string;
    aiRegenerateBtn: string;
    aiGeneratingBtn: string;
    toastAiGenerated: string;
    downloadPngBtn: string;
    downloadPackBtn: string;
    charCounter: string;
    toastIgCopied: string;
    toastTiktokCopied: string;
    toastPngDownloaded: string;
    toastPackReady: string;
    toastPngFailed: string;
    posterNewsTag: string;
    posterTransferTag: string;
    posterPickTag: string;
    posterDisclaimer: string;
  };
  liveAwareness: {
    tickerAriaLabel: string;
    tickerLiveBadge: string;
    tickerBreakingBadge: string;
    tickerTopValuePrefix: string;
    islandAriaLabel: string;
    islandBreakingLabel: string;
    islandTopValueLabel: string;
    islandStoriesHeading: string;
    islandExpand: string;
    islandCollapse: string;
    islandOpenPulse: string;
    islandLiveCountSuffix: string;
    pulseBtn: string;
    pulseTitle: string;
    pulseSubtitle: string;
    pulseClose: string;
    pulseFilterAll: string;
    pulseFilterNews: string;
    pulseFilterTransfers: string;
    pulseFilterMatches: string;
    pulseEmpty: string;
    pulseLegendNews: string;
    pulseLegendTransfers: string;
    pulseLegendMatches: string;
  };
  spotlight: {
    dialogAria: string;
    placeholder: string;
    clearAria: string;
    closeAria: string;
    suggestionsHeading: string;
    myClubsHeading: string;
    sectionNews: string;
    sectionTransfers: string;
    sectionMatches: string;
    resultsSuffix: string;
    emptyTitle: string;
    emptyDesc: string;
    zeroLatencyHint: string;
    keyboardHint: string;
    blacklistNoticePrefix: string;
    blacklistNoticeSuffix: string;
  };
  blacklist: {
    cardTitle: string;
    cardSubtitle: string;
    placeholder: string;
    addBtn: string;
    errorMsg: string;
    emptyMsg: string;
    resetDefaultsBtn: string;
    hiddenBadgePrefix: string;
    hiddenBadgeNone: string;
    liveBarPrefix: string;
    liveBarSuffix: string;
    addedToast: string;
    removedToast: string;
    resetToast: string;
  };
  slipSimulator: {
    pillPrefix: string;
    eventSingular: string;
    eventFew: string;
    eventMany: string;
    oddsLabel: string;
    drawerTitle: string;
    drawerSubtitle: string;
    close: string;
    clearAll: string;
    emptyTitle: string;
    emptyDesc: string;
    stakeLabel: string;
    currency: string;
    polishTaxLabel: string;
    polishTaxHint: string;
    totalOddsLabel: string;
    potentialReturnLabel: string;
    potentialProfitLabel: string;
    saveToJournalBtn: string;
    savedToast: string;
    addedToast: string;
    removedToast: string;
    dryRunNote: string;
  };
  journal: {
    triggerBtn: string;
    triggerAria: string;
    title: string;
    subtitle: string;
    close: string;
    kpiWinRate: string;
    kpiProfit: string;
    kpiStreak: string;
    kpiSettled: string;
    streakWinPrefix: string;
    streakLossPrefix: string;
    streakNone: string;
    filterAll: string;
    filterWon: string;
    filterLost: string;
    filterPending: string;
    markWon: string;
    markLost: string;
    statusPending: string;
    statusWon: string;
    statusLost: string;
    stakeShort: string;
    oddsShort: string;
    returnShort: string;
    taxAppliedBadge: string;
    deleteSlipAria: string;
    emptyTitle: string;
    emptyDesc: string;
  };
  valueCalc: {
    triggerBtn: string;
    triggerAria: string;
    title: string;
    subtitle: string;
    close: string;
    probSliderLabel: string;
    oddsSliderLabel: string;
    verdictValue: string;
    verdictNoValue: string;
    breakEvenLabel: string;
    impliedProbLabel: string;
    formulaHint: string;
  };
  reminders: {
    setAria: string;
    unsetAria: string;
    setTitle: string;
    activeTitle: string;
    addedBrowserToast: string;
    addedFallbackToast: string;
    removedToast: string;
  };
  shareCopy: {
    copyArticleBtn: string;
    copyArticleShort: string;
    copiedShort: string;
    copyArticleToast: string;
    copyTopMatchesBtn: string;
    copyTopMatchesAria: string;
    copyTopMatchesToast: string;
    copyFailedToast: string;
  };
  cachePopover: {
    pillPrefix: string;
    popoverTitle: string;
    popoverSubtitle: string;
    loadedNews: string;
    loadedTransfers: string;
    loadedMatches: string;
    freshnessFresh: string;
    freshnessAging: string;
    freshnessStale: string;
    translationsCachedLabel: string;
    analyticsCachedLabel: string;
    storageSizeLabel: string;
    refreshAllBtn: string;
    clearTranslationsBtn: string;
    clearAllBtn: string;
    clearedTranslationsToast: string;
    clearedAllToast: string;
  };
  footer: {
    tagline: string;
    copyright: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  pl: {
    breakingLabel: 'PILNE',
    prevHeadline: 'Poprzedni nagłówek',
    nextHeadline: 'Następny nagłówek',
    live: {
      badgeLabel: 'DIRECT RSS + ESPN LIVE · ZERO LIMITÓW',
      fetchBtn: 'Pobierz dane na żywo',
      fetchingBtn: 'Ładowanie źródeł na żywo…',
      refreshBtn: 'Odśwież na żywo',
      retryBtn: 'Spróbuj ponownie',
      liveFeedTag: 'RSS + ESPN LIVE',
      updatedLabel: 'Aktualizacja',
      sourcesLabel: 'Źródła na żywo',
      errorTitle: 'Nie udało się pobrać danych na żywo',
      zeroMockNote: 'Prawdziwe wiadomości (BBC, Sky Sports, Transfery.info) i wyniki na żywo (ESPN) z 15-minutową pamięcią podręczną. AI uruchamiane wyłącznie na żądanie.',
      studioNeedsDataToast: 'Najpierw pobierz dane na żywo, aby otworzyć Studio IG/TT.',
      fetchedToast: 'Zaktualizowano prawdziwe newsy RSS, transfery i mecze ESPN!',
      emptyHomeTitle: 'Ładowanie prawdziwych raportów piłkarskich',
      emptyHomeDesc: 'Portal pobiera aktualne newsy bezpośrednio z kanałów RSS oraz wyniki i terminarz na żywo z ESPN — bez żadnych zmyślonych artykułów.',
      emptyTransfersTitle: 'Centrum Transferowe (RSS na żywo)',
      emptyTransfersDesc: 'Aktualne doniesienia transferowe są automatycznie filtrowane z bezpośrednich kanałów BBC Sport, Sky Sports i Transfery.info.',
      emptyStatsTitle: 'Mecze i Wyniki na Żywo (ESPN)',
      emptyStatsDesc: 'Pobierz rzeczywisty terminarz, wyniki na żywo i formę drużyn z Premier League, La Ligi, Bundesligi, Serie A, Ligue 1 i Ligi Mistrzów.',
      emptyFeedTitle: 'Brak pobranych danych dla Mojego Feedu',
      emptyFeedDesc: 'Odśwież bezpośrednie kanały RSS, aby dopasować prawdziwe newsy i transfery do Twoich obserwowanych klubów.',
    },
    nav: {
      home: 'Główna',
      report: 'Raport Dnia',
      reportMobile: 'Raport',
      transfers: 'Transfery',
      stats: 'Mecze i Typy',
      games: 'Gry',
      clubs: 'Moje Kluby',
      myClubs: 'Moje Kluby',
      studio: 'Studio IG/TT',
      refresh: 'Odśwież',
      refreshing: 'Odświeżanie…',
      switchToLight: 'Przełącz na tryb jasny',
      switchToDark: 'Przełącz na tryb ciemny',
      languageLabel: 'Język portalu',
      searchPlaceholder: 'Szukaj…',
      searchAria: 'Otwórz wyszukiwarkę Spotlight (⌘K lub /)',
      profileLabel: 'Profil i preferencje',
      profileAria: 'Otwórz Profil i preferencje (Moje Kluby, Czarna lista, Zapisane)',
    },
    home: {
      storyOfDay: 'TEMAT DNIA',
      hottestTransfer: 'NAJGORĘTSZY TRANSFER',
      aiPickOfDay: 'OKAZJA DNIA',
      readBtn: 'Czytaj',
      fullStoryBtn: 'Czytaj pełny artykuł',
      studioBtn: 'Grafika IG/TT',
      studioShortBtn: 'Studio IG/TT',
      tldrToggle: 'W skrócie',
      leadToggle: 'Opis',
      viewAllTransfers: 'Wszystkie transfery',
      viewAllPicks: 'Wszystkie analizy',
      allLeagues: 'Wszystkie',
      myClubsOnly: 'Tylko Moje Kluby',
      latestFeedTitle: 'Najnowsze ze stadionów Europy',
      latestFeedSubtitle: 'Wyłącznie zweryfikowana piłka nożna · automatyczne tłumaczenie na żywo',
      topStoriesTab: 'Najciekawsze',
      allNewsTab: 'Wszystkie newsy',
      readingTimeSuffix: 'min czytania',
      originalSourceLink: 'Oryginał',
      emptyFeedTitle: 'Brak materiałów dla wybranych filtrów',
      emptyFeedDesc: 'Nie znaleźliśmy newsów pasujących do tej ligi oraz Twoich obserwowanych klubów i tagów.',
      resetFilters: 'Wyczyść filtry',
      reliabilityLabel: 'Wiarygodność',
      recommendedPickShort: 'Typ statystyczny',
      hitOfDayLabel: 'Hit Dnia (Top Value)',
      hitOfDayCta: 'Otwórz mecz',
      viewModeLabel: 'Układ newsów',
      viewModeGrid: 'Siatka',
      viewModeList: 'Lista',
      viewModeReport: 'Raport Dnia',
      trendingTitle: 'Gorące tematy',
      trendingAria: 'Gorące tematy dnia',
      trendingActiveLabel: 'Filtr tematu:',
      trendingClearBtn: 'Pokaż wszystko',
      hitCountdownAria: 'Zegar do hitu dnia — otwórz kartę meczu',
    },
    dailyReport: {
      hubTitle: 'Raport Dnia',
      hubSubtitle: 'Codzienna prasówka z boisk Europy oraz zweryfikowane centrum transferowe w jednym miejscu',
      subTabDigest: 'Raport z Piłkarskiego Świata',
      subTabDigestShort: 'Raport',
      subTabTransfers: 'Transfery',
      shortcutPrefix: 'Raport z Piłkarskiego Świata',
      shortcutItemsSuffix: 'newsów',
      shortcutCta: 'Otwórz raport',
      heading: 'RAPORT Z PIŁKARSKIEGO ŚWIATA',
      subtitle: 'Szybka prasówka dnia · transfery, ligi i najważniejsze wydarzenia w punktach',
      copyBtn: 'Kopiuj raport',
      copiedBtn: 'Skopiowano',
      copiedToast: 'Raport skopiowany do schowka!',
      copyFailedToast: 'Nie udało się skopiować raportu.',
      filterAll: 'Wszystko',
      filterTransfers: 'Tylko Transfery',
      filterPitch: 'Z boiska i lig',
      filterMyClubs: 'Tylko moje kluby',
      showMoreBtn: 'Pokaż kolejne newsy',
      showingCountPrefix: 'Wyświetlono',
      showingCountOf: 'z',
      emptyTitle: 'Brak punktów w tej kategorii',
      emptyDesc: 'Wybierz inny filtr raportu, aby zobaczyć pełne podsumowanie dnia.',
      emptyMyClubsDesc: 'Żaden z dzisiejszych punktów nie dotyczy Twoich obserwowanych klubów. Wybierz „Wszystko” lub dodaj kluby w Profilu.',
      resetFilterBtn: 'Pokaż cały raport',
      openRowAria: 'Otwórz pełny materiał',
    },
    insiderRadar: {
      kicker: 'RADAR TIER-1 · RSS NA ŻYWO',
      title: 'Radar Dziennikarzy X',
      subtitle: 'Najważniejsze doniesienia z darmowych kanałów RSS cytujące topowych insiderów (Romano, Ornstein, Plettenberg, Di Marzio, Włodarczyk) oraz źródła Tier-1',
      updatedAt: 'Aktualizacja',
      cacheWindow: '100% RSS · 0 limitów',
      refreshBtn: 'Odśwież kanały',
      refreshingBtn: 'Odświeżam RSS…',
      retryBtn: 'Odśwież RSS',
      readTldrBtn: 'Czytaj skrót',
      verifySourceBtn: 'Źródło',
      typeInsider: 'Dziennikarz X',
      typeOfficial: 'Oficjalnie',
      typePortal: 'Tier-1',
      scrollLeft: 'Przewiń w lewo',
      scrollRight: 'Przewiń w prawo',
      errorTitle: 'Brak doniesień w tej chwili',
      emptyTitle: 'Skanuję najnowsze kanały RSS…',
      emptyDesc: 'Najważniejsze doniesienia insiderów i oficjalne komunikaty pojawią się natychmiast po załadowaniu kanałów RSS.',
      toastRefreshed: 'Odświeżono darmowe kanały RSS i Radar Dziennikarzy X!',
    },
    transfers: {
      title: 'Centrum Transferowe',
      subtitle: 'Prawdziwe raporty RSS w czasie rzeczywistym · obiektywny indeks wiarygodności źródeł 1–10',
      filterAll: 'Wszystkie',
      filterConfirmed: 'Potwierdzone (9–10)',
      filterReliable: 'Wiarygodne (7+)',
      filterJournalists: 'Radar Dziennikarzy',
      filterRumor: 'Plotki',
      reliability7Plus: 'Wiarygodność 7+',
      favoriteClubsOnly: 'Tylko moje kluby',
      favoriteClubsEmptyHint: 'Nie obserwujesz jeszcze żadnych klubów. Dodaj je w zakładce Moje Kluby.',
      manageFavorites: 'Zarządzaj klubami',
      resultsCount: 'Wyświetlono',
      ofTotal: 'z',
      statusConfirmed: 'HERE WE GO',
      statusOfficial: 'OFICJALNIE',
      statusTalks: 'ROZMOWY',
      statusReliable: 'WIARYGODNE',
      statusRumor: 'PLOTKA',
      reliabilityMeter: 'Indeks wiarygodności',
      aiJustificationLabel: 'Ocena źródła',
      sourceLabel: 'Źródło',
      studioBtn: 'Grafika IG/TT',
      studioShortBtn: 'Grafika IG/TT',
      readFullSource: 'Czytaj pełne źródło',
      saveBtn: 'Zapisz',
      savedBtn: 'Zapisano',
      modalClose: 'Zamknij szczegóły transferu',
      modalDetailsHeading: 'Szczegóły doniesienia',
      marketFallbackTag: 'Rynek transferowy',
      emptyTitle: 'Brak transferów spełniających kryteria',
      emptyDesc: 'Wybierz inny filtr wiarygodności lub wyłącz filtr Ulubione kluby, aby zobaczyć wszystkie raporty RSS.',
      resetFilters: 'Pokaż wszystkie transfery',
      ageYears: 'lat',
    },
    clubs: {
      title: 'Ligi i Kluby',
      subtitle: 'Personalizuj swój radar — obserwuj kluby i śledź kluczowe nazwiska w czasie rzeczywistym',
      searchPlaceholder: 'Szukaj klubu, miasta lub stadionu (np. Bayern, Lech, Emirates)...',
      searchLabel: 'Wyszukaj klub',
      keywordTitle: 'Śledzone nazwiska i tagi',
      keywordPlaceholder: 'Dodaj zawodnika lub frazę (np. Bellingham, Szczęsny)...',
      addKeywordBtn: 'Dodaj tag',
      keywordError: 'Wpisz od 2 do 32 znaków (unikalna fraza).',
      trackedEmpty: 'Dodaj własne słowa kluczowe, aby wyłapywać newsy o konkretnych piłkarzach.',
      leaguesTitle: 'Wybierz ligę',
      allLeaguesCard: 'Wszystkie ligi',
      clubsCount: 'klubów',
      followBtn: 'Obserwuj',
      followingBtn: 'Obserwujesz',
      noClubsMatch: 'Brak klubów pasujących do wyszukiwania.',
      myFeedTitle: 'Mój Feed',
      myFeedSubtitle: 'Live podgląd newsów i transferów dopasowanych do Twoich klubów oraz słów kluczowych',
      myFeedEmptyTitle: 'Brak dopasowań dla wybranych klubów',
      myFeedEmptyDesc: 'Kliknij serce przy wybranym klubie powyżej lub dodaj tag piłkarza, aby rozszerzyć Mój Feed.',
      openArticle: 'Czytaj raport',
      openStudio: 'Grafika IG/TT',
    },
    stats: {
      spotlightTitle: 'Top 3 Okazje Dnia',
      spotlightSubtitle: 'Najwyżej ocenione statystycznie rynki z nadchodzącej karty meczowej ESPN obliczone czystym modelem matematycznym',
      allMatchesTitle: 'Szczegółowa Analityka Meczowa',
      allMatchesSubtitle: 'Rozkład prawdopodobieństwa modelu, forma z ostatnich 5 kolejek i rekomendacje oparte wyłącznie na danych',
      last5Form: 'Forma (ost. 5)',
      winProbabilities: 'Prawdopodobieństwo wyniku (Model Statystyczny)',
      homeShort: 'Gosp.',
      drawShort: 'Remis',
      awayShort: 'Gość',
      oddsLabel: 'Kursy orientacyjne',
      over25Label: 'Pow. 2.5',
      recommendedPick: 'Rekomendowany Typ Statystyczny',
      confidenceLabel: 'Pewność modelu',
      studioBtn: 'Otwórz w Studio IG/TT',
      aiAnalyzeBtn: 'Analizuj ten mecz AI',
      aiAnalyzingBtn: 'Analizuję mecz…',
      aiAnalyzedBadge: 'Analiza Gemini AI',
      liveScoreBadge: 'NA ŻYWO',
      finalScoreBadge: 'KONIEC',
      disclaimer: '18+ | Prezentowane analizy mają charakter wyłącznie informacyjno-statystyczny.',
      formLetters: { W: 'Z', D: 'R', L: 'P' },
      standingsBtn: 'Tabele ligowe',
      allDaysFilter: 'Wszystkie',
      marqueeFilter: 'Tylko hity',
      allLeaguesFilter: 'Wszystkie ligi',
      todayLabel: 'Dziś',
      yesterdayLabel: 'Wczoraj',
      noMatchesForFilterTitle: 'Brak meczów dla tego dnia',
      noMatchesForFilterDesc: 'Wybierz inny dzień w kalendarzu lub kliknij „Wszystkie”, aby zobaczyć pełny terminarz z 5 dni.',
      resetScheduleFilters: 'Pokaż wszystkie mecze',
      matchesLoadedBadge: 'meczów na żywo',
      timezoneNote: 'Czas polski (CET/CEST)',
      hotMatchBadge: 'Gorący mecz',
      bestValueLabel: 'Najlepszy przelicznik',
      chanceShort: 'Szansa',
      oddsShort: 'Kurs',
      valueShort: 'Value',
      sortLabel: 'Sortowanie',
      sortTopValue: 'Najlepszy przelicznik (Top Value)',
      sortWildest: 'Najbardziej szalone (Gole/Kartki)',
      sortKickoff: 'Godzina startu',
      openSheetCta: 'Serie & Playerbetsy',
      deepDataBadge: 'Serie ESPN',
      myClubsOnly: 'Tylko moje kluby',
      noMatchesForMyClubsTitle: 'Brak meczów dla Twoich klubów',
      noMatchesForMyClubsDesc: 'Żaden z Twoich obserwowanych klubów nie gra w tym oknie lub dla wybranych filtrów.',
      subViewMatches: 'Lista meczów',
      subViewTopBets: 'Topowe Bety',
      subViewTablesLeaders: 'Tabele i Liderzy',
      subViewTablesLeadersShort: 'Tabele',
      subViewStandings: 'Tabela %',
      tablesLeadersTitle: 'Tabele i Liderzy',
      tablesLeadersSubtitle: 'Tabele ligowe na żywo z przeliczaniem wyników oraz królowie strzelców, asyst, G+A i kartek z ESPN',
      cleanMatchesTitle: 'Mecze na żywo i terminarz',
      cleanMatchesSubtitle: 'Przejrzysta tablica wyników pogrupowana według lig — kliknij dowolny mecz, aby zobaczyć składy, statystyki i typy',
      openMatchDetailsAria: 'Otwórz szczegóły meczu (składy, statystyki, typy)',
    },
    topBets: {
      title: 'Topowe Bety',
      subtitle: 'Najbardziej realistyczne propozycje z aktywnych i nadchodzących meczów — czysta matematyka na bazie danych ESPN',
      catAll: 'Wszystkie',
      catPlayerbets: 'Playerbetsy',
      catGoalsBtts: 'Gole i BTTS',
      catResultDc: 'Wynik / Podwójna szansa',
      catCornersCards: 'Rożne i Kartki',
      oddsRangeLabel: 'Zakres kursu',
      oddsMinAria: 'Minimalny kurs',
      oddsMaxAria: 'Maksymalny kurs',
      presetSafe: 'Bezpieczne (1.20–1.55)',
      presetSweetSpot: 'Złoty środek (1.55–2.20)',
      presetHigh: 'Wyższe kursy (2.20+)',
      bookmakerOddsTag: 'Kurs bukmacherski',
      marketOddsTag: 'Kurs rynkowy',
      estimatedOddsTag: 'Kurs szacowany',
      addSlipShort: '+ Kupon',
      onSlipShort: 'Na kuponie',
      betsCountSuffix: 'propozycji',
      emptyTitle: 'Brak typów w wybranym zakresie kursu',
      emptyDesc: 'Rozszerz suwak kursu lub zmień kategorię, aby zobaczyć dostępne propozycje z aktywnych spotkań.',
      resetOddsBtn: 'Resetuj filtry kursów',
      playerbetsLoadingHint: 'Pobieranie statystyk zawodników ESPN dla topowych spotkań…',
      openMatchPicksAria: 'Otwórz zakładkę Typy dla tego meczu',
    },
    matchSheet: {
      close: 'Zamknij kartę meczu',
      refresh: 'Odśwież statystyki ESPN',
      loadingDeep: 'Pobieram składy, serie drużynowe, H2H i statystyki zawodników z ESPN…',
      tabTimeline: 'Przebieg',
      tabLineups: 'Składy',
      tabStats: 'Statystyki',
      tabPicks: 'Typy',
      tabStreaksH2H: 'Serie & H2H',
      tabPlayerProps: 'Playerbetsy',
      tabComparison: 'Porównanie',
      officialLineupBadge: 'Skład oficjalny',
      predictedLineupBadge: 'Przewidywany skład',
      pitchSideBoth: 'Obie drużyny',
      injuriesTitle: 'Kontuzje i zawieszenia',
      injuriesEmpty: 'Brak zgłoszonych kontuzji lub zawieszeń w raporcie ESPN.',
      benchTitle: 'Ławka rezerwowych',
      benchEmpty: 'Lista rezerwowych pojawi się po ogłoszeniu składów meczowych.',
      formAccordionTitle: 'Forma i serie drużyn (Gospodarze vs Goście)',
      teamPicksTitle: 'Typy drużynowe na ten mecz',
      teamPicksSubtitle: 'Rynki 1X2, Podwójna szansa, Gole, BTTS, Rożne i Kartki obliczone z realnych danych ESPN',
      groupResultDc: 'Wynik (1X2) i Podwójna szansa',
      groupGoalsBtts: 'Gole (Over/Under) i BTTS',
      groupCornersCards: 'Rzuty rożne i Kartki',
      teamStreaksTitle: 'Serie drużynowe (ost. 5–10 meczów)',
      teamStreaksEmpty: 'Brak wystarczającej liczby rozegranych meczów w bazie ESPN dla tego spotkania.',
      h2hStreaksTitle: 'Serie bezpośrednie (H2H)',
      h2hEmpty: 'Brak historii bezpośrednich spotkań H2H w tym sezonie ESPN.',
      h2hRecentTitle: 'Ostatnie mecze H2H',
      oddsStripTitle: 'Linia Goli (Over / Under 2.5) i Przeliczniki',
      over25Short: 'Powyżej 2.5',
      under25Short: 'Poniżej 2.5',
      espnOddsTag: 'Kurs rynkowy',
      baselineOddsTag: 'Kurs szacowany',
      allMarketsTitle: 'Tabela wartości rynków (Szansa / Kurs)',
      playerPropsTitle: 'Playerbetsy na ten mecz',
      playerPropsSubtitle: 'Obliczone wyłącznie na bazie sezonowych statystyk liderów ESPN (gole, strzały, asysty)',
      playerPropsEmpty: 'ESPN nie udostępnia jeszcze szczegółowych statystyk zawodników dla tego spotkania.',
      comparisonTitle: 'Porównanie statystyczne drużyn',
      comparisonSubtitle: 'Średnie z ostatnich rozegranych spotkań ligowych ESPN',
      metricGoalsFor: 'Śr. gole zdobyte / mecz',
      metricGoalsAgainst: 'Śr. gole stracone / mecz',
      metricOver25: 'Mecze Powyżej 2.5 gola',
      metricBtts: 'Obie drużyny strzelają (BTTS)',
      metricWinRate: 'Skuteczność zwycięstw',
      metricAvgTotalGoals: 'Śr. bramek łącznie',
      metricAvgCards: 'Śr. kartek / mecz',
      metricAvgCorners: 'Śr. rzutów rożnych',
      metricFormPoints: 'Punkty z ost. 5 meczów',
      formTrendTitle: 'Trend formy (ost. 5 meczów)',
      formTrendSubtitle: 'Skumulowana ścieżka punktów (Z=3, R=1, P=0)',
      formPtsUnit: 'pkt',
      addToSlip: '+ Kupon',
      addedToSlip: 'Na kuponie',
      comparisonReadyHint: 'Statystyki pobrane bezpośrednio z ESPN bez użycia AI.',
      complianceLine: '18+ | Analizy mają charakter wyłącznie informacyjno-statystyczny.',
    },
    standingsModal: {
      title: 'Tabele ligowe',
      subtitle: 'Aktualne tabele na żywo z ESPN · odświeżane co 30 min',
      close: 'Zamknij tabele',
      loading: 'Pobieranie aktualnej tabeli ligowej…',
      errorTitle: 'Nie udało się załadować tabeli tej ligi',
      retry: 'Spróbuj ponownie',
      empty: 'Brak dostępnej tabeli dla wybranej ligi.',
      cachedBadge: 'Cache 30 min',
      colPos: '#',
      colClub: 'Klub',
      colPlayed: 'M',
      colWdl: 'Z-R-P',
      colGd: '+/-',
      colPts: 'Pkt',
      legendUcl: 'Liga Mistrzów',
      legendEurope: 'Liga Europy / Konferencji',
      legendRelegation: 'Strefa spadkowa',
    },
    articleModal: {
      close: 'Zamknij artykuł',
      keyTakeaways: 'W skrócie · 3 najważniejsze fakty (15s)',
      sourceAttribution: 'Zweryfikowane źródło',
      openSource: 'Oryginalny materiał',
      openInStudio: 'Stwórz grafikę w Studio IG/TT',
      aiTranslateBtn: 'Przetłumacz / Streść przez AI',
      aiTranslatingBtn: 'Tłumaczę i streszczam…',
      aiTranslatedBadge: 'Opracowane przez AI',
      readerModeLabel: 'Tryb czytania artykułu',
      tabQuickSummary: 'Szybki skrót (10s)',
      tabFullDeepDive: 'Pełny artykuł',
      verdictLabel: 'Sedno w 1 zdaniu',
      jumpToDeepBtn: 'Przejdź do pełnego artykułu',
      deepLoadingTitle: 'Redakcja AI rozwija raport w stylu dziennikarskim (4 sekcje)…',
      retryDeepBtn: 'Spróbuj ponownie',
      regenerateDeepBtn: 'Odśwież wersję AI',
      cachedLocallyBadge: 'Zapisano lokalnie',
      verifiedSourcesTitle: 'Zweryfikowane źródło',
      initialDispatchLabel: 'Pełna przetłumaczona depesza',
      nightModeLabel: 'Tryb wieczorny',
      nightModeOnTooltip: 'Wyłącz Tryb wieczorny',
      nightModeOffTooltip: 'Włącz Tryb wieczorny (ciepła sepia 18px)',
      readOriginalBtn: 'Czytaj oryginalny artykuł',
      aiEditorialRewriteBtn: 'Rozwiń / Przepisz w stylu dziennikarskim (AI)',
      aiEditorialRewritingBtn: 'Redaguję w stylu dziennikarskim…',
      aiEditorialBadge: 'Wersja dziennikarska AI',
      zeroTokenHint: 'Automatyczny skrót z tekstu RSS · bez użycia tokenów AI',
    },
    bookmarks: {
      triggerLabel: 'Zapisane na później',
      drawerTitle: 'Zapisane na później',
      drawerSubtitle: 'Twoja prywatna czytelnia offline · zapisane lokalnie w przeglądarce',
      close: 'Zamknij Zapisane',
      clearAll: 'Wyczyść wszystko',
      removeOne: 'Usuń z zapisanych',
      saveAria: 'Zapisz na później',
      unsaveAria: 'Usuń z zapisanych',
      savedToast: 'Zapisano w zakładce „Zapisane na później”!',
      removedToast: 'Usunięto z zapisanych artykułów.',
      clearedToast: 'Wyczyszczono wszystkie zapisane materiały.',
      filterAll: 'Wszystkie',
      filterNews: 'Artykuły',
      filterTransfers: 'Transfery',
      emptyTitle: 'Brak zapisanych materiałów',
      emptyDesc: 'Kliknij ikonę zakładki na dowolnym newsie lub transferze, aby wrócić do niego później — również offline.',
      openReaderBtn: 'Czytaj',
      openTransferBtn: 'Zobacz transfer',
      offlineReadyBadge: 'Gotowe offline',
    },
    studioModal: {
      title: 'Studio Grafik IG / TikTok',
      subtitle: 'Natywny generator PNG (Apple Titanium) · 0 tokenów AI na start',
      close: 'Zamknij Studio',
      formatLabel: 'Format PNG',
      formatIg: 'Instagram 4:5 (1080×1350)',
      formatTiktok: 'TikTok / Reels 9:16 (1080×1920)',
      posterLangLabel: 'Język grafiki i tekstów',
      safeZonesToggle: 'Strefy bezpieczne TikTok (15% / 22%)',
      durationLabel: 'Długość skryptu',
      zeroTokenBadge: 'Szablon 0 tokenów',
      aiCachedBadge: 'Gemini AI · Cache lokalny',
      igCaptionLabel: 'Opis na Instagram (edytowalny)',
      tiktokScriptLabel: 'Skrypt TikTok / Reels (edytowalny)',
      hookLabel: '[HOOK 0-3s]',
      coreLabel: '[TREŚĆ]',
      ctaLabel: '[PYTANIE]',
      copyIgBtn: 'Kopiuj opis IG',
      copyTiktokBtn: 'Kopiuj skrypt',
      aiGenerateBtn: 'Ulepsz opis i skrypt przez Gemini AI (15s / 30s)',
      aiRegenerateBtn: 'Odśwież wersję Gemini AI',
      aiGeneratingBtn: 'Ulepszam przez Gemini AI…',
      toastAiGenerated: 'Ulepszono opis IG i skrypt TikTok przez Gemini AI (zapisano w cache)!',
      downloadPngBtn: 'Pobierz PNG',
      downloadPackBtn: 'Paczka TikTok (PNG + Skrypt)',
      charCounter: 'znaków',
      toastIgCopied: 'Skopiowano opis Instagram do schowka!',
      toastTiktokCopied: 'Skopiowano skrypt TikTok do schowka!',
      toastPngDownloaded: `Pobrano grafikę PNG w pełnej rozdzielczości (${getBrandName('pl')})!`,
      toastPackReady: 'Paczka TikTok gotowa: pobrano PNG 9:16 (1080×1920) i skopiowano skrypt!',
      toastPngFailed: 'Nie udało się wygenerować grafiki PNG.',
      posterNewsTag: 'NEWS DNIA',
      posterTransferTag: 'RAPORT TRANSFEROWY',
      posterPickTag: 'ANALIZA VALUE',
      posterDisclaimer: '18+ | Analiza statystyczna',
    },
    liveAwareness: {
      tickerAriaLabel: 'Pasek wiadomości piłkarskich na żywo',
      tickerLiveBadge: 'LIVE',
      tickerBreakingBadge: 'BREAKING',
      tickerTopValuePrefix: 'TOP VALUE',
      islandAriaLabel: 'Dynamic Island — Najważniejsze z ostatniej chwili',
      islandBreakingLabel: 'PILNE',
      islandTopValueLabel: 'TOP VALUE DNIA',
      islandStoriesHeading: '4 Najważniejsze raporty',
      islandExpand: 'Rozwiń skrót na żywo',
      islandCollapse: 'Zwiń skrót',
      islandOpenPulse: 'Otwórz Oś czasu 24h',
      islandLiveCountSuffix: 'na żywo',
      pulseBtn: 'Oś czasu',
      pulseTitle: 'Oś czasu 24h',
      pulseSubtitle: 'Chronologiczny puls dnia · Newsy, Transfery i Mecze na żywo',
      pulseClose: 'Zamknij Oś czasu',
      pulseFilterAll: 'Wszystkie',
      pulseFilterNews: 'Newsy',
      pulseFilterTransfers: 'Transfery',
      pulseFilterMatches: 'Mecze',
      pulseEmpty: 'Brak zdarzeń w tej kategorii w ostatnich 24 godzinach.',
      pulseLegendNews: 'Newsy',
      pulseLegendTransfers: 'Transfery',
      pulseLegendMatches: 'Mecze LIVE',
    },
    spotlight: {
      dialogAria: 'Wyszukiwarka Spotlight',
      placeholder: 'Szukaj klubu, piłkarza lub ligi (np. Bayern, Lewandowski, Lech, Real)…',
      clearAria: 'Wyczyść wyszukiwanie',
      closeAria: 'Zamknij wyszukiwarkę',
      suggestionsHeading: 'Szybkie wyszukiwania',
      myClubsHeading: 'Twoje obserwowane kluby',
      sectionNews: 'Newsy',
      sectionTransfers: 'Transfery',
      sectionMatches: 'Nadchodzące mecze',
      resultsSuffix: 'wyników',
      emptyTitle: 'Brak wyników dla tej frazy',
      emptyDesc: 'Spróbuj wpisać inną nazwę klubu, nazwisko zawodnika lub nazwę ligi.',
      zeroLatencyHint: 'Natychmiastowe wyszukiwanie lokalne · 0 zapytań API',
      keyboardHint: '↑↓ nawigacja · Enter otwórz · Esc zamknij',
      blacklistNoticePrefix: 'Aktywna czarna lista ukryła',
      blacklistNoticeSuffix: 'materiałów w portalu',
    },
    blacklist: {
      cardTitle: 'Nie chcę tego widzieć',
      cardSubtitle: 'Czarna lista słów · natychmiast ukrywa niechciane tematy w całym portalu',
      placeholder: 'Dodaj słowo do ukrycia (np. dart, f1, tenis, plotki)…',
      addBtn: 'Ukryj słowo',
      errorMsg: 'Wpisz od 2 do 32 znaków (unikalne słowo).',
      emptyMsg: 'Czarna lista jest pusta — wszystkie zweryfikowane raporty są widoczne.',
      resetDefaultsBtn: 'Przywróć domyślne (dart, f1, tenis)',
      hiddenBadgePrefix: 'Ukryto:',
      hiddenBadgeNone: '0 ukrytych teraz',
      liveBarPrefix: 'Czarna lista ukryła',
      liveBarSuffix: 'pozycji',
      addedToast: 'Dodano do czarnej listy — pasujące tematy zostały ukryte!',
      removedToast: 'Usunięto słowo z czarnej listy.',
      resetToast: 'Przywrócono domyślną czarną listę (dart, f1, tenis).',
    },
    slipSimulator: {
      pillPrefix: 'Kupon',
      eventSingular: 'zdarzenie',
      eventFew: 'zdarzenia',
      eventMany: 'zdarzeń',
      oddsLabel: 'Kurs',
      drawerTitle: 'Symulator Kuponu na Sucho',
      drawerSubtitle: 'Wirtualna symulacja AKO · 0 prawdziwych pieniędzy · 100% lokalnie',
      close: 'Zamknij symulator',
      clearAll: 'Wyczyść kupon',
      emptyTitle: 'Brak zdarzeń na kuponie',
      emptyDesc: 'Kliknij przycisk + przy dowolnym rynku meczowym, aby dodać zdarzenie do symulatora.',
      stakeLabel: 'Wirtualna stawka',
      currency: 'zł',
      polishTaxLabel: 'Polski podatek 12% (× 0.88)',
      polishTaxHint: 'Uwzględnia współczynnik 0.88 jak u legalnych bukmacherów w PL',
      totalOddsLabel: 'Łączny kurs AKO',
      potentialReturnLabel: 'Potencjalna wygrana (wirtualna)',
      potentialProfitLabel: 'Czysty zysk (wirtualny)',
      saveToJournalBtn: 'Zapisz do Historii Trafień',
      savedToast: 'Zapisano kupon w Historii Twoich Trafień!',
      addedToast: 'Dodano zdarzenie do symulatora kuponu!',
      removedToast: 'Usunięto zdarzenie z symulatora.',
      dryRunNote: '18+ | Symulator edukacyjno-statystyczny na wirtualnych jednostkach.',
    },
    journal: {
      triggerBtn: 'Historia Trafień',
      triggerAria: 'Otwórz Historię Twoich Trafień',
      title: 'Historia Twoich Trafień',
      subtitle: 'Twój prywatny dziennik skuteczności · zapisywany lokalnie w przeglądarce',
      close: 'Zamknij dziennik',
      kpiWinRate: 'Skuteczność',
      kpiProfit: 'Bilans (wirtualny)',
      kpiStreak: 'Aktualna seria',
      kpiSettled: 'Rozliczone',
      streakWinPrefix: 'Trafione',
      streakLossPrefix: 'Nietrafione',
      streakNone: 'Brak serii',
      filterAll: 'Wszystkie',
      filterWon: 'Weszło',
      filterLost: 'Nie weszło',
      filterPending: 'Oczekujące',
      markWon: 'Weszło ✅',
      markLost: 'Nie weszło ❌',
      statusPending: 'Oczekuje',
      statusWon: 'Weszło',
      statusLost: 'Nie weszło',
      stakeShort: 'Stawka',
      oddsShort: 'Kurs',
      returnShort: 'Wygrana',
      taxAppliedBadge: '×0.88 PL',
      deleteSlipAria: 'Usuń kupon z historii',
      emptyTitle: 'Brak zapisanych kuponów',
      emptyDesc: 'Dodaj typy do Symulatora Kuponu przyciskiem + na karcie meczu i zapisz swój pierwszy wirtualny kupon.',
    },
    valueCalc: {
      triggerBtn: 'Czy warto?',
      triggerAria: 'Otwórz kalkulator Value „Czy warto?”',
      title: 'Kalkulator „Czy warto?”',
      subtitle: 'Sprawdź matematyczne Value w 2 sekundy przed wyborem kursu',
      close: 'Zamknij kalkulator',
      probSliderLabel: 'Twoja ocena szans (%)',
      oddsSliderLabel: 'Kurs u bukmachera',
      verdictValue: 'OKAZJA / VALUE',
      verdictNoValue: 'NIE OPŁACA SIĘ',
      breakEvenLabel: 'Minimalny opłacalny kurs (Break-even)',
      impliedProbLabel: 'Szansa wg kursu bukmachera',
      formulaHint: 'Value = (Twoje szanse × Kurs) − 100%',
    },
    reminders: {
      setAria: 'Ustaw przypomnienie 15 min przed meczem',
      unsetAria: 'Usuń przypomnienie przed meczem',
      setTitle: 'Dzwoneczek 15 min przed meczem',
      activeTitle: 'Przypomnienie aktywne (15 min przed startem)',
      addedBrowserToast: 'Dzwoneczek ustawiony! Powiadomimy Cię 15 min przed startem:',
      addedFallbackToast: 'Dzwoneczek zapisany! Alert pojawi się w aplikacji 15 min przed startem (powiadomienia przeglądarki są zablokowane):',
      removedToast: 'Usunięto przypomnienie dla meczu:',
    },
    shareCopy: {
      copyArticleBtn: 'Kopiuj skrót i link',
      copyArticleShort: 'Kopiuj',
      copiedShort: 'Skopiowano',
      copyArticleToast: 'Skopiowano skrót i link — gotowe na Discord, WhatsApp lub Messenger!',
      copyTopMatchesBtn: 'Kopiuj hity dnia',
      copyTopMatchesAria: 'Skopiuj podsumowanie 5 hitów dnia i typów Value do schowka',
      copyTopMatchesToast: 'Skopiowano hity dnia z godzinami i typami Value do schowka!',
      copyFailedToast: 'Nie udało się skopiować do schowka.',
    },
    cachePopover: {
      pillPrefix: 'Dane na żywo',
      popoverTitle: 'Status danych i cache',
      popoverSubtitle: 'Lokalna pamięć przeglądarki · 0 tokenów AI w tle',
      loadedNews: 'Newsy',
      loadedTransfers: 'Transfery',
      loadedMatches: 'Mecze',
      freshnessFresh: 'Świeży cache',
      freshnessAging: 'Warto odświeżyć',
      freshnessStale: 'Cache nieaktualny',
      translationsCachedLabel: 'Tłumaczenia PL/EN w cache',
      analyticsCachedLabel: 'Analizy meczowe i AI',
      storageSizeLabel: 'Rozmiar cache',
      refreshAllBtn: 'Odśwież wszystko',
      clearTranslationsBtn: 'Wyczyść cache tłumaczeń',
      clearAllBtn: 'Wyczyść wszystko',
      clearedTranslationsToast: 'Wyczyszczono cache tłumaczeń — kolejne materiały zostaną przetłumaczone na świeżo.',
      clearedAllToast: 'Wyczyszczono cały cache portalu i rozpoczęto świeże pobieranie danych.',
    },
    footer: {
      tagline: 'Nowoczesne centrum piłkarskie · Newsy na żywo · Transfery · Analityka AI',
      copyright: getBrandCopyright('pl'),
    },
  },
  en: {
    breakingLabel: 'BREAKING',
    prevHeadline: 'Previous headline',
    nextHeadline: 'Next headline',
    live: {
      badgeLabel: 'DIRECT RSS + ESPN LIVE · ZERO QUOTA LIMITS',
      fetchBtn: 'Fetch Live Data',
      fetchingBtn: 'Loading Live Feeds…',
      refreshBtn: 'Refresh Live',
      retryBtn: 'Retry Live Fetch',
      liveFeedTag: 'RSS + ESPN LIVE',
      updatedLabel: 'Updated',
      sourcesLabel: 'Live feeds',
      errorTitle: 'Could not fetch live football feeds',
      zeroMockNote: 'Real football news (BBC, Sky Sports, Transfery.info) and live ESPN scores cached for 15 minutes. Gemini AI runs strictly on demand.',
      studioNeedsDataToast: 'Load live feeds first to open IG/TT Studio.',
      fetchedToast: 'Refreshed live RSS football news, transfers, and ESPN matches!',
      emptyHomeTitle: 'Loading real live football intelligence',
      emptyHomeDesc: `${getBrandName('en')} pulls real football dispatches directly from live RSS feeds and ESPN scoreboards — zero placeholder stories.`,
      emptyTransfersTitle: 'Transfer Hub (Live RSS Feeds)',
      emptyTransfersDesc: 'Active transfer stories are automatically classified from BBC Sport, The Guardian, Sky Sports, ESPN FC, Meczyki.pl, and Transfery.info.',
      emptyStatsTitle: 'Live Matches & Scores (ESPN)',
      emptyStatsDesc: 'Load real fixtures, live scores, official crests, and recent form across Premier League, La Liga, Bundesliga, Serie A, Ligue 1, and UCL.',
      emptyFeedTitle: 'No live reports loaded for My Feed yet',
      emptyFeedDesc: 'Refresh live RSS feeds to match real stories and transfers against your followed clubs and keywords.',
    },
    nav: {
      home: 'Home',
      report: 'Daily Report',
      reportMobile: 'Report',
      transfers: 'Transfers',
      stats: 'Matches & Picks',
      games: 'Games',
      clubs: 'My Clubs',
      myClubs: 'My Clubs',
      studio: 'IG/TT Studio',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      switchToLight: 'Switch to Light Mode',
      switchToDark: 'Switch to Dark Mode',
      languageLabel: 'Portal language',
      searchPlaceholder: 'Search…',
      searchAria: 'Open Spotlight Search (⌘K or /)',
      profileLabel: 'Profile & Preferences',
      profileAria: 'Open Profile & Preferences (My Clubs, Blacklist, Saved)',
    },
    home: {
      storyOfDay: 'MAIN STORY',
      hottestTransfer: 'HOTTEST TRANSFER',
      aiPickOfDay: 'TOP VALUE PICK',
      readBtn: 'Read',
      fullStoryBtn: 'Full Story',
      studioBtn: 'IG/TT Graphic',
      studioShortBtn: 'Studio IG/TT',
      tldrToggle: 'TL;DR',
      leadToggle: 'Lead',
      viewAllTransfers: 'All transfers',
      viewAllPicks: 'All analytics',
      allLeagues: 'All',
      myClubsOnly: 'My Clubs Only',
      latestFeedTitle: 'Latest Across European Football',
      latestFeedSubtitle: 'Verified football-only feeds · automatic live translation across PL & EN',
      topStoriesTab: 'Top Stories',
      allNewsTab: 'All News',
      readingTimeSuffix: 'min read',
      originalSourceLink: 'Original',
      emptyFeedTitle: 'No stories match these filters',
      emptyFeedDesc: 'No articles matched this competition and your followed clubs or tracked keywords.',
      resetFilters: 'Reset filters',
      reliabilityLabel: 'Reliability',
      recommendedPickShort: 'Statistical Pick',
      hitOfDayLabel: 'Hit of the Day (Top Value)',
      hitOfDayCta: 'Open Match',
      viewModeLabel: 'News layout',
      viewModeGrid: 'Grid',
      viewModeList: 'List',
      viewModeReport: 'Daily Report',
      trendingTitle: 'Trending',
      trendingAria: 'Trending football topics today',
      trendingActiveLabel: 'Topic filter:',
      trendingClearBtn: 'Show all',
      hitCountdownAria: 'Match of the day countdown — open match sheet',
    },
    dailyReport: {
      hubTitle: 'Daily Report',
      hubSubtitle: 'Scannable European football briefing & verified transfer radar in one place',
      subTabDigest: 'Daily Football Briefing',
      subTabDigestShort: 'Briefing',
      subTabTransfers: 'Transfers',
      shortcutPrefix: 'Daily Football Briefing',
      shortcutItemsSuffix: 'stories',
      shortcutCta: 'Open briefing',
      heading: 'DAILY FOOTBALL BRIEFING',
      subtitle: 'Scannable daily digest · transfers, league milestones & key football dispatches',
      copyBtn: 'Copy report',
      copiedBtn: 'Copied',
      copiedToast: 'Daily report copied to clipboard!',
      copyFailedToast: 'Could not copy report to clipboard.',
      filterAll: 'All',
      filterTransfers: 'Transfers Only',
      filterPitch: 'Pitch & Leagues',
      filterMyClubs: 'My Clubs Only',
      showMoreBtn: 'Show more stories',
      showingCountPrefix: 'Showing',
      showingCountOf: 'of',
      emptyTitle: 'No briefing points in this filter',
      emptyDesc: 'Switch to another category to view today’s full football briefing.',
      emptyMyClubsDesc: 'None of today’s briefing items match your followed clubs yet. Switch to All or follow clubs in Profile.',
      resetFilterBtn: 'Show full report',
      openRowAria: 'Open full story',
    },
    insiderRadar: {
      kicker: 'TIER-1 RADAR · LIVE RSS',
      title: 'Insider Pulse · X Radar',
      subtitle: 'Instant highlights from free live RSS feeds citing top insiders (Romano, Ornstein, Plettenberg, Di Marzio, Włodarczyk) and Tier-1 desks',
      updatedAt: 'Updated',
      cacheWindow: '100% RSS · Zero limits',
      refreshBtn: 'Refresh feeds',
      refreshingBtn: 'Refreshing RSS…',
      retryBtn: 'Reload RSS',
      readTldrBtn: 'Read brief',
      verifySourceBtn: 'Source',
      typeInsider: 'X Insider',
      typeOfficial: 'Official',
      typePortal: 'Tier-1',
      scrollLeft: 'Scroll left',
      scrollRight: 'Scroll right',
      errorTitle: 'No dispatches right now',
      emptyTitle: 'Scanning live RSS feeds…',
      emptyDesc: 'Verified insider mentions and official club statements appear automatically from your free live RSS feeds.',
      toastRefreshed: 'Refreshed free RSS feeds and Insider Pulse X Radar!',
    },
    transfers: {
      title: 'Transfer Hub',
      subtitle: 'Real-time live RSS transfer feeds · transparent rule-based 1–10 source reliability index',
      filterAll: 'All',
      filterConfirmed: 'Confirmed (9–10)',
      filterReliable: 'Reliable (7+)',
      filterJournalists: 'Journalist Radar',
      filterRumor: 'Rumors',
      reliability7Plus: 'Reliability 7+',
      favoriteClubsOnly: 'My Clubs Only',
      favoriteClubsEmptyHint: 'You are not following any clubs yet. Add favorites in My Clubs.',
      manageFavorites: 'Manage clubs',
      resultsCount: 'Showing',
      ofTotal: 'of',
      statusConfirmed: 'HERE WE GO',
      statusOfficial: 'OFFICIAL',
      statusTalks: 'TALKS',
      statusReliable: 'RELIABLE',
      statusRumor: 'RUMOUR',
      reliabilityMeter: 'Reliability Index',
      aiJustificationLabel: 'Source Score',
      sourceLabel: 'Source',
      studioBtn: 'IG/TT Graphic',
      studioShortBtn: 'IG/TT Graphic',
      readFullSource: 'Read full source',
      saveBtn: 'Save',
      savedBtn: 'Saved',
      modalClose: 'Close transfer details',
      modalDetailsHeading: 'Rumour details',
      marketFallbackTag: 'Transfer Market',
      emptyTitle: 'No transfers match your filters',
      emptyDesc: 'Switch the reliability filter or turn off Favorite Clubs to view all live RSS transfer stories.',
      resetFilters: 'Show all transfers',
      ageYears: 'yrs',
    },
    clubs: {
      title: 'Leagues & Clubs',
      subtitle: 'Personalize your radar — follow clubs and track key players in real time',
      searchPlaceholder: 'Search club, city, or stadium (e.g. Bayern, Lech, Emirates)...',
      searchLabel: 'Search clubs',
      keywordTitle: 'Tracked Players & Keywords',
      keywordPlaceholder: 'Add player or keyword (e.g. Bellingham, Saka)...',
      addKeywordBtn: 'Add tag',
      keywordError: 'Enter 2 to 32 characters (unique phrase).',
      trackedEmpty: 'Add custom keywords to capture stories mentioning specific players.',
      leaguesTitle: 'Select competition',
      allLeaguesCard: 'All leagues',
      clubsCount: 'clubs',
      followBtn: 'Follow',
      followingBtn: 'Following',
      noClubsMatch: 'No clubs match your search query.',
      myFeedTitle: 'My Feed',
      myFeedSubtitle: 'Live preview of news and transfer updates matching your followed clubs and keywords',
      myFeedEmptyTitle: 'No matches for your selected clubs yet',
      myFeedEmptyDesc: 'Heart any club above or add a player keyword to broaden your custom feed.',
      openArticle: 'Read report',
      openStudio: 'IG/TT Graphic',
    },
    stats: {
      spotlightTitle: 'Top 3 Value Picks',
      spotlightSubtitle: 'Highest-rated statistical angles across live ESPN fixtures calculated with our pure-math value model',
      allMatchesTitle: 'Detailed Match Analytics',
      allMatchesSubtitle: 'Model win probabilities, last-5 form streaks, and strictly data-backed statistical picks',
      last5Form: 'Last 5 Form',
      winProbabilities: 'Outcome Probabilities (Math Model)',
      homeShort: 'Home',
      drawShort: 'Draw',
      awayShort: 'Away',
      oddsLabel: 'Reference odds',
      over25Label: 'Over 2.5',
      recommendedPick: 'Recommended Statistical Pick',
      confidenceLabel: 'Model confidence',
      studioBtn: 'Open in IG/TT Studio',
      aiAnalyzeBtn: 'Analyze Match with AI',
      aiAnalyzingBtn: 'Analyzing Match…',
      aiAnalyzedBadge: 'Gemini AI Analyzed',
      liveScoreBadge: 'LIVE',
      finalScoreBadge: 'FT',
      disclaimer: '18+ | Presented analyses are strictly for informational and statistical purposes only.',
      formLetters: { W: 'W', D: 'D', L: 'L' },
      standingsBtn: 'Standings',
      allDaysFilter: 'All',
      marqueeFilter: 'Big Matches',
      allLeaguesFilter: 'All Leagues',
      todayLabel: 'Today',
      yesterdayLabel: 'Yesterday',
      noMatchesForFilterTitle: 'No fixtures scheduled for this day',
      noMatchesForFilterDesc: 'Select another day in the mini-calendar or tap "All" to view the full 5-day slate.',
      resetScheduleFilters: 'Show all matches',
      matchesLoadedBadge: 'live fixtures',
      timezoneNote: 'Poland time (CET/CEST)',
      hotMatchBadge: 'Hot Match',
      bestValueLabel: 'Best Value Pick',
      chanceShort: 'Chance',
      oddsShort: 'Odds',
      valueShort: 'Value',
      sortLabel: 'Sort by',
      sortTopValue: 'Top Value',
      sortWildest: 'Wildest (Goals/Cards)',
      sortKickoff: 'Kickoff Time',
      openSheetCta: 'Streaks & Props',
      deepDataBadge: 'ESPN Streaks',
      myClubsOnly: 'My Clubs Only',
      noMatchesForMyClubsTitle: 'No fixtures for your followed clubs',
      noMatchesForMyClubsDesc: 'None of your followed clubs are playing in this schedule window or filter.',
      subViewMatches: 'Match List',
      subViewTopBets: 'Top Bets',
      subViewTablesLeaders: 'Tables & Leaders',
      subViewTablesLeadersShort: 'Tables',
      subViewStandings: 'Standings %',
      tablesLeadersTitle: 'Live Tables & Leaders',
      tablesLeadersSubtitle: 'Live recalculated league tables plus top scorers, assists, G+A, and discipline rankings from ESPN',
      cleanMatchesTitle: 'Live Matches & Schedule',
      cleanMatchesSubtitle: 'Clean broadcast scoreboard grouped by league — tap any fixture for lineups, stats, and match picks',
      openMatchDetailsAria: 'Open match details (lineups, stats, picks)',
    },
    topBets: {
      title: 'Top Bets Hub',
      subtitle: 'Highest-confidence realistic bets across active and upcoming matches — pure ESPN stats & probability math',
      catAll: 'All',
      catPlayerbets: 'Player Bets',
      catGoalsBtts: 'Goals & BTTS',
      catResultDc: 'Result / Double Chance',
      catCornersCards: 'Corners & Cards',
      oddsRangeLabel: 'Odds Range',
      oddsMinAria: 'Minimum odds',
      oddsMaxAria: 'Maximum odds',
      presetSafe: 'Safe (1.20–1.55)',
      presetSweetSpot: 'Sweet Spot (1.55–2.20)',
      presetHigh: 'Higher Odds (2.20+)',
      bookmakerOddsTag: 'Bookmaker Odds',
      marketOddsTag: 'Market Odds',
      estimatedOddsTag: 'Estimated Odds',
      addSlipShort: '+ Slip',
      onSlipShort: 'On Slip',
      betsCountSuffix: 'picks',
      emptyTitle: 'No bets match this odds range',
      emptyDesc: 'Widen the odds slider or switch categories to view available picks across active fixtures.',
      resetOddsBtn: 'Reset odds filters',
      playerbetsLoadingHint: 'Loading ESPN player season telemetry for top matches…',
      openMatchPicksAria: 'Open Picks tab for this match',
    },
    matchSheet: {
      close: 'Close match sheet',
      refresh: 'Refresh ESPN stats',
      loadingDeep: 'Loading lineups, team streaks, H2H & player props from ESPN…',
      tabTimeline: 'Timeline',
      tabLineups: 'Lineups',
      tabStats: 'Stats',
      tabPicks: 'Picks',
      tabStreaksH2H: 'Streaks & H2H',
      tabPlayerProps: 'Player Props',
      tabComparison: 'Comparison',
      officialLineupBadge: 'Official XI',
      predictedLineupBadge: 'Predicted XI',
      pitchSideBoth: 'Both teams',
      injuriesTitle: 'Injuries & Suspensions',
      injuriesEmpty: 'No injuries or suspensions reported in the current ESPN bulletin.',
      benchTitle: 'Substitutes Bench',
      benchEmpty: 'Substitutes will appear once official matchday squads are published.',
      formAccordionTitle: 'Team Form & Streaks (Home vs Away)',
      teamPicksTitle: 'Match Team Picks',
      teamPicksSubtitle: '1X2, Double Chance, Goals, BTTS, Corners & Cards priced from real ESPN stats',
      groupResultDc: 'Result (1X2) & Double Chance',
      groupGoalsBtts: 'Goals (Over/Under) & BTTS',
      groupCornersCards: 'Corners & Cards',
      teamStreaksTitle: 'Team Streaks (last 5–10 matches)',
      teamStreaksEmpty: 'Not enough completed fixtures in ESPN schedule for this matchup yet.',
      h2hStreaksTitle: 'Head-to-Head Streaks (H2H)',
      h2hEmpty: 'No recent Head-to-Head meetings found in ESPN series data.',
      h2hRecentTitle: 'Recent H2H Results',
      oddsStripTitle: 'Goal Line (Over / Under 2.5) & Value Strip',
      over25Short: 'Over 2.5',
      under25Short: 'Under 2.5',
      espnOddsTag: 'Market Odds',
      baselineOddsTag: 'Estimated Odds',
      allMarketsTitle: 'Market Value Breakdown (Chance / Odds)',
      playerPropsTitle: 'Match Player Bets',
      playerPropsSubtitle: 'Calculated strictly from official ESPN season stats (goals, shots, assists)',
      playerPropsEmpty: 'ESPN has not published detailed player season stats for this match yet.',
      comparisonTitle: 'Head-to-Head Statistical Comparison',
      comparisonSubtitle: 'Averages from recent completed league matches on ESPN',
      metricGoalsFor: 'Avg Goals Scored / Match',
      metricGoalsAgainst: 'Avg Goals Conceded / Match',
      metricOver25: 'Over 2.5 Goals Rate',
      metricBtts: 'Both Teams To Score (BTTS)',
      metricWinRate: 'Win Rate',
      metricAvgTotalGoals: 'Combined Avg Goals',
      metricAvgCards: 'Avg Cards / Match',
      metricAvgCorners: 'Avg Corners / Match',
      metricFormPoints: 'Recent Points (Last 5)',
      formTrendTitle: 'Form Trend (Last 5 Matches)',
      formTrendSubtitle: 'Cumulative points trajectory (W=3, D=1, L=0)',
      formPtsUnit: 'pts',
      addToSlip: '+ Slip',
      addedToSlip: 'On Slip',
      comparisonReadyHint: 'Live statistics sourced directly from ESPN with zero AI calls.',
      complianceLine: '18+ | Analyses are strictly for informational and statistical purposes only.',
    },
    standingsModal: {
      title: 'League Standings',
      subtitle: 'Live official ESPN tables · cached for 30 minutes',
      close: 'Close standings',
      loading: 'Loading live league standings…',
      errorTitle: 'Could not load standings for this competition',
      retry: 'Retry',
      empty: 'Standings are not available for this competition right now.',
      cachedBadge: '30m cache',
      colPos: '#',
      colClub: 'Club',
      colPlayed: 'P',
      colWdl: 'W-D-L',
      colGd: 'GD',
      colPts: 'Pts',
      legendUcl: 'Champions League',
      legendEurope: 'Europa / Conference',
      legendRelegation: 'Relegation',
    },
    articleModal: {
      close: 'Close article',
      keyTakeaways: 'TL;DR · 3 Key Takeaways (15s)',
      sourceAttribution: 'Verified Source',
      openSource: 'Original dispatch',
      openInStudio: 'Create graphic in IG/TT Studio',
      aiTranslateBtn: 'Translate & Summarize with AI',
      aiTranslatingBtn: 'Translating & Summarizing…',
      aiTranslatedBadge: 'AI Summarized',
      readerModeLabel: 'Article reading mode',
      tabQuickSummary: 'Quick Summary',
      tabFullDeepDive: 'Full Story',
      verdictLabel: 'Bottom-Line Verdict',
      jumpToDeepBtn: 'Read Full Story',
      deepLoadingTitle: 'Rewriting in long-form editorial style (4 sections)…',
      retryDeepBtn: 'Retry Rewrite',
      regenerateDeepBtn: 'Refresh AI Edition',
      cachedLocallyBadge: 'Cached locally',
      verifiedSourcesTitle: 'Verified Source',
      initialDispatchLabel: 'Complete Translated Dispatch',
      nightModeLabel: 'Night Mode',
      nightModeOnTooltip: 'Turn off Night Reading Mode',
      nightModeOffTooltip: 'Turn on Night Reading Mode (warm sepia 18px)',
      readOriginalBtn: 'Read Original Article',
      aiEditorialRewriteBtn: 'Expand / Rewrite in Editorial Style (AI)',
      aiEditorialRewritingBtn: 'Crafting editorial rewrite…',
      aiEditorialBadge: 'AI Editorial Edition',
      zeroTokenHint: 'Instant 3-point extraction from live RSS · zero AI tokens',
    },
    bookmarks: {
      triggerLabel: 'Saved for Later',
      drawerTitle: 'Saved for Later',
      drawerSubtitle: 'Your offline reading list · stored locally in your browser',
      close: 'Close Saved List',
      clearAll: 'Clear all',
      removeOne: 'Remove bookmark',
      saveAria: 'Save for later',
      unsaveAria: 'Remove from saved',
      savedToast: 'Saved to your Reading List!',
      removedToast: 'Removed from saved items.',
      clearedToast: 'Cleared all saved items.',
      filterAll: 'All',
      filterNews: 'Articles',
      filterTransfers: 'Transfers',
      emptyTitle: 'Nothing saved yet',
      emptyDesc: 'Tap the bookmark ribbon on any news story or transfer report to keep it here for offline reading.',
      openReaderBtn: 'Read',
      openTransferBtn: 'View transfer',
      offlineReadyBadge: 'Offline ready',
    },
    studioModal: {
      title: 'IG / TikTok Graphic Studio',
      subtitle: 'Browser-native Apple Titanium PNG generator · 0 AI tokens on open',
      close: 'Close Studio',
      formatLabel: 'PNG Format',
      formatIg: 'Instagram 4:5 (1080×1350)',
      formatTiktok: 'TikTok / Reels 9:16 (1080×1920)',
      posterLangLabel: 'Graphic & copy language',
      safeZonesToggle: 'TikTok Safe Zones (15% / 22%)',
      durationLabel: 'Script length',
      zeroTokenBadge: 'Instant 0-token template',
      aiCachedBadge: 'Gemini AI · Cached locally',
      igCaptionLabel: 'Instagram Caption (editable)',
      tiktokScriptLabel: 'TikTok / Reels Script (editable)',
      hookLabel: '[HOOK 0-3s]',
      coreLabel: '[BODY]',
      ctaLabel: '[QUESTION]',
      copyIgBtn: 'Copy IG Caption',
      copyTiktokBtn: 'Copy Script',
      aiGenerateBtn: 'Enhance Caption & Script with Gemini AI (15s / 30s)',
      aiRegenerateBtn: 'Refresh Gemini AI Version',
      aiGeneratingBtn: 'Enhancing with Gemini AI…',
      toastAiGenerated: 'Enhanced IG caption & TikTok script with Gemini AI (cached locally)!',
      downloadPngBtn: 'Download PNG',
      downloadPackBtn: 'TikTok Pack (PNG + Script)',
      charCounter: 'characters',
      toastIgCopied: 'Instagram caption copied to clipboard!',
      toastTiktokCopied: 'TikTok script copied to clipboard!',
      toastPngDownloaded: `Full-resolution PNG graphic downloaded (${getBrandName('en')})!`,
      toastPackReady: 'TikTok Pack ready: 9:16 PNG (1080×1920) downloaded & script copied!',
      toastPngFailed: 'Could not generate the PNG graphic.',
      posterNewsTag: 'TOP STORY',
      posterTransferTag: 'TRANSFER WATCH',
      posterPickTag: 'MATCH VALUE',
      posterDisclaimer: '18+ | Statistical analysis',
    },
    liveAwareness: {
      tickerAriaLabel: 'Live football headlines ticker',
      tickerLiveBadge: 'LIVE',
      tickerBreakingBadge: 'BREAKING',
      tickerTopValuePrefix: 'TOP VALUE',
      islandAriaLabel: 'Dynamic Island — Breaking football digest',
      islandBreakingLabel: 'BREAKING',
      islandTopValueLabel: 'TOP VALUE PICK',
      islandStoriesHeading: 'Top 4 Breaking Stories',
      islandExpand: 'Expand live digest',
      islandCollapse: 'Collapse digest',
      islandOpenPulse: 'Open 24h Live Pulse',
      islandLiveCountSuffix: 'live now',
      pulseBtn: 'Live Pulse',
      pulseTitle: '24h Live Pulse',
      pulseSubtitle: 'Chronological football feed · News, Transfers & Match Kickoffs',
      pulseClose: 'Close Live Pulse',
      pulseFilterAll: 'All',
      pulseFilterNews: 'News',
      pulseFilterTransfers: 'Transfers',
      pulseFilterMatches: 'Matches',
      pulseEmpty: 'No events found in this category over the last 24 hours.',
      pulseLegendNews: 'News',
      pulseLegendTransfers: 'Transfers',
      pulseLegendMatches: 'Live Matches',
    },
    spotlight: {
      dialogAria: 'Spotlight Search',
      placeholder: 'Search any club, player, or league (e.g. Bayern, Lewandowski, Lech, Real)…',
      clearAria: 'Clear search',
      closeAria: 'Close search',
      suggestionsHeading: 'Quick Searches',
      myClubsHeading: 'Your Followed Clubs',
      sectionNews: 'News',
      sectionTransfers: 'Transfers',
      sectionMatches: 'Upcoming Matches',
      resultsSuffix: 'results',
      emptyTitle: 'No matching results',
      emptyDesc: 'Try another club name, player surname, or competition.',
      zeroLatencyHint: 'Instant client-side search · 0 API calls',
      keyboardHint: '↑↓ navigate · Enter open · Esc close',
      blacklistNoticePrefix: 'Your custom blacklist hid',
      blacklistNoticeSuffix: 'items across the portal',
    },
    blacklist: {
      cardTitle: 'Hide Unwanted Topics',
      cardSubtitle: 'Hidden Keywords · immediately hides matching news & transfers across the entire app',
      placeholder: 'Add keyword to hide (e.g. dart, f1, tenis, gossip)…',
      addBtn: 'Hide keyword',
      errorMsg: 'Enter 2 to 32 characters (unique keyword).',
      emptyMsg: 'Your blacklist is empty — all verified football stories are visible.',
      resetDefaultsBtn: 'Reset defaults (dart, f1, tenis)',
      hiddenBadgePrefix: 'Hidden:',
      hiddenBadgeNone: '0 hidden now',
      liveBarPrefix: 'Blacklist hid',
      liveBarSuffix: 'items',
      addedToast: 'Added to Hidden Keywords — matching stories hidden instantly!',
      removedToast: 'Removed keyword from Hidden Keywords.',
      resetToast: 'Restored default hidden keywords (dart, f1, tenis).',
    },
    slipSimulator: {
      pillPrefix: 'Slip',
      eventSingular: 'pick',
      eventFew: 'picks',
      eventMany: 'picks',
      oddsLabel: 'Odds',
      drawerTitle: 'Dry-Run Slip Simulator',
      drawerSubtitle: 'Virtual accumulator sandbox · zero real money · 100% local',
      close: 'Close simulator',
      clearAll: 'Clear slip',
      emptyTitle: 'No selections on your slip',
      emptyDesc: 'Tap the + pill on any match pick, goal line, or player prop to add it here.',
      stakeLabel: 'Virtual stake',
      currency: 'PLN',
      polishTaxLabel: 'Polish 12% tax (× 0.88)',
      polishTaxHint: 'Applies the standard 0.88 Polish wagering tax factor',
      totalOddsLabel: 'Total Accumulator Odds',
      potentialReturnLabel: 'Potential Virtual Return',
      potentialProfitLabel: 'Net Virtual Profit',
      saveToJournalBtn: 'Save to Hit-Rate Journal',
      savedToast: 'Slip saved to your Hit-Rate Journal!',
      addedToast: 'Pick added to Dry-Run Slip Simulator!',
      removedToast: 'Pick removed from simulator.',
      dryRunNote: '18+ | Educational statistical simulator using virtual units only.',
    },
    journal: {
      triggerBtn: 'Hit-Rate Journal',
      triggerAria: 'Open Personal Hit-Rate Journal',
      title: 'Personal Hit-Rate Journal',
      subtitle: 'Your private statistical accuracy log · stored locally in your browser',
      close: 'Close journal',
      kpiWinRate: 'Win Rate',
      kpiProfit: 'Virtual P/L',
      kpiStreak: 'Current Streak',
      kpiSettled: 'Settled',
      streakWinPrefix: 'Wins',
      streakLossPrefix: 'Losses',
      streakNone: 'No streak',
      filterAll: 'All',
      filterWon: 'Won',
      filterLost: 'Lost',
      filterPending: 'Pending',
      markWon: 'Won ✅',
      markLost: 'Lost ❌',
      statusPending: 'Pending',
      statusWon: 'Won',
      statusLost: 'Lost',
      stakeShort: 'Stake',
      oddsShort: 'Odds',
      returnShort: 'Return',
      taxAppliedBadge: '×0.88 Tax',
      deleteSlipAria: 'Delete slip from journal',
      emptyTitle: 'No saved slips yet',
      emptyDesc: 'Add picks to the Dry-Run Slip Simulator using the + pill on any match and save your first virtual slip.',
    },
    valueCalc: {
      triggerBtn: 'Worth it?',
      triggerAria: 'Open "Worth It?" Value Slider Calculator',
      title: '"Worth It?" Value Calculator',
      subtitle: 'Check mathematical expected value in 2 seconds before trusting any odds',
      close: 'Close calculator',
      probSliderLabel: 'Your estimated chance (%)',
      oddsSliderLabel: 'Bookmaker odds',
      verdictValue: 'VALUE EDGE',
      verdictNoValue: 'NO VALUE',
      breakEvenLabel: 'Break-even minimum fair odds',
      impliedProbLabel: 'Bookmaker implied chance',
      formulaHint: 'Value = (Your Chance × Odds) − 100%',
    },
    reminders: {
      setAria: 'Set match reminder 15 min before kickoff',
      unsetAria: 'Remove match reminder',
      setTitle: 'Alert 15 min before kickoff',
      activeTitle: 'Reminder armed (15 min before kickoff)',
      addedBrowserToast: 'Reminder armed! We will notify you 15 min before kickoff:',
      addedFallbackToast: 'Reminder saved! In-app alert will trigger 15 min before kickoff (browser notifications blocked):',
      removedToast: 'Removed match reminder:',
    },
    shareCopy: {
      copyArticleBtn: 'Copy summary & link',
      copyArticleShort: 'Copy',
      copiedShort: 'Copied',
      copyArticleToast: 'Copied summary & link — ready to paste on Discord, WhatsApp, or Messenger!',
      copyTopMatchesBtn: 'Copy Top Matches',
      copyTopMatchesAria: 'Copy top 5 matches today with kickoff times and Value picks',
      copyTopMatchesToast: 'Copied today’s top 5 matches & Value picks to clipboard!',
      copyFailedToast: 'Could not copy to clipboard.',
    },
    cachePopover: {
      pillPrefix: 'Live data',
      popoverTitle: 'Data & Smart Cache Status',
      popoverSubtitle: 'Browser-local cache · 0 background AI tokens',
      loadedNews: 'News',
      loadedTransfers: 'Transfers',
      loadedMatches: 'Matches',
      freshnessFresh: 'Fresh cache',
      freshnessAging: 'Aging cache',
      freshnessStale: 'Stale cache',
      translationsCachedLabel: 'Cached translations',
      analyticsCachedLabel: 'Cached analytics & AI',
      storageSizeLabel: 'Cache footprint',
      refreshAllBtn: 'Refresh all',
      clearTranslationsBtn: 'Clear translation cache',
      clearAllBtn: 'Clear all cache',
      clearedTranslationsToast: 'Translation cache cleared — fresh translations will be fetched on demand.',
      clearedAllToast: 'Cleared all portal caches and started a fresh live sync.',
    },
    footer: {
      tagline: 'Modern Football Intelligence · Live News · Transfers · AI Analytics',
      copyright: getBrandCopyright('en'),
    },
  },
};
