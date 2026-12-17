import type { Language } from '../types/portal';

export interface Translations {
  breakingLabel: string;
  prevHeadline: string;
  nextHeadline: string;
  nav: {
    home: string;
    transfers: string;
    clubs: string;
    stats: string;
    myClubs: string;
    studio: string;
    menu: string;
    closeMenu: string;
    languageLabel: string;
  };
  home: {
    storyOfDay: string;
    hottestTransfer: string;
    aiPickOfDay: string;
    readBtn: string;
    studioBtn: string;
    viewAllTransfers: string;
    viewAllPicks: string;
    allLeagues: string;
    myClubsOnly: string;
    latestFeedTitle: string;
    latestFeedSubtitle: string;
    emptyFeedTitle: string;
    emptyFeedDesc: string;
    resetFilters: string;
    reliabilityLabel: string;
    recommendedPickShort: string;
  };
  transfers: {
    title: string;
    subtitle: string;
    filterAll: string;
    filterConfirmed: string;
    filterRumor: string;
    reliability7Plus: string;
    favoriteClubsOnly: string;
    favoriteClubsEmptyHint: string;
    manageFavorites: string;
    resultsCount: string;
    ofTotal: string;
    statusConfirmed: string;
    statusRumor: string;
    reliabilityMeter: string;
    aiJustificationLabel: string;
    sourceLabel: string;
    studioBtn: string;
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
    disclaimer: string;
    formLetters: { W: string; D: string; L: string };
  };
  articleModal: {
    close: string;
    keyTakeaways: string;
    sourceAttribution: string;
    openSource: string;
    openInStudio: string;
  };
  studioModal: {
    title: string;
    subtitle: string;
    close: string;
    formatLabel: string;
    formatIg: string;
    formatTiktok: string;
    posterLangLabel: string;
    igCaptionLabel: string;
    tiktokScriptLabel: string;
    hookLabel: string;
    coreLabel: string;
    ctaLabel: string;
    copyIgBtn: string;
    copyTiktokBtn: string;
    downloadPngBtn: string;
    toastIgCopied: string;
    toastTiktokCopied: string;
    toastPngDownloaded: string;
    posterNewsTag: string;
    posterTransferTag: string;
    posterPickTag: string;
    posterDisclaimer: string;
    downloadPackBtn: string;
    queueBtn: string;
    queueingBtn: string;
    adminLogin: string;
    adminLogout: string;
    adminPrompt: string;
    adminBadge: string;
    charCounter: string;
    previewLoading: string;
    previewError: string;
    retry: string;
    toastPackReady: string;
    toastPngFailed: string;
    toastQueued: string;
    toastQueueFailed: string;
    toastAdminOn: string;
    toastAdminInvalid: string;
  };
  footer: {
    tagline: string;
    copyright: string;
    adminPanel: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  pl: {
    breakingLabel: 'PILNE',
    prevHeadline: 'Poprzedni nagłówek',
    nextHeadline: 'Następny nagłówek',
    nav: {
      home: 'Główna',
      transfers: 'Transfery',
      clubs: 'Ligi i Kluby',
      stats: 'Statystyki i Typy AI',
      myClubs: 'Moje Kluby',
      studio: 'Studio IG/TT',
      menu: 'Ustawienia i język',
      closeMenu: 'Zamknij menu',
      languageLabel: 'Język portalu',
    },
    home: {
      storyOfDay: 'TEMAT DNIA',
      hottestTransfer: 'NAJGORĘTSZY TRANSFER',
      aiPickOfDay: 'TYP DNIA AI',
      readBtn: 'Czytaj',
      studioBtn: 'Grafika IG/TT',
      viewAllTransfers: 'Wszystkie transfery',
      viewAllPicks: 'Wszystkie analizy',
      allLeagues: 'Wszystkie',
      myClubsOnly: 'Tylko Moje Kluby',
      latestFeedTitle: 'Najnowsze ze stadionów Europy',
      latestFeedSubtitle: 'Wyselekcjonowane doniesienia, kulisy szatni i raporty pomeczowe',
      emptyFeedTitle: 'Brak materiałów dla wybranych filtrów',
      emptyFeedDesc: 'Nie znaleźliśmy newsów pasujących do tej ligi oraz Twoich obserwowanych klubów i tagów.',
      resetFilters: 'Wyczyść filtry',
      reliabilityLabel: 'Wiarygodność',
      recommendedPickShort: 'Rekomendacja AI',
    },
    transfers: {
      title: 'Centrum Transferowe',
      subtitle: 'Zweryfikowane ruchy, zaawansowane negocjacje i indeks wiarygodności źródeł 1–10',
      filterAll: 'Wszystkie',
      filterConfirmed: 'Potwierdzone (Here We Go)',
      filterRumor: 'Gorące Plotki',
      reliability7Plus: 'Wiarygodność 7+',
      favoriteClubsOnly: 'Ulubione kluby',
      favoriteClubsEmptyHint: 'Nie obserwujesz jeszcze żadnych klubów. Dodaj je w zakładce Ligi i Kluby.',
      manageFavorites: 'Zarządzaj klubami',
      resultsCount: 'Wyświetlono',
      ofTotal: 'z',
      statusConfirmed: 'HERE WE GO',
      statusRumor: 'GORĄCA PLOTKA',
      reliabilityMeter: 'Indeks wiarygodności',
      aiJustificationLabel: 'Ocena AI',
      sourceLabel: 'Źródło',
      studioBtn: 'Grafika Transferowa IG/TT',
      emptyTitle: 'Brak transferów spełniających kryteria',
      emptyDesc: 'Zmień filtr statusu, wyłącz próg wiarygodności 7+ lub filtr Ulubione kluby, aby zobaczyć wszystkie raporty.',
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
      myFeedEmptyTitle: 'Twój spersonalizowany feed jest pusty',
      myFeedEmptyDesc: 'Kliknij gwiazdkę przy wybranym klubie powyżej lub dodaj tag piłkarza, aby uruchomić Mój Feed.',
      openArticle: 'Czytaj raport',
      openStudio: 'Grafika IG/TT',
    },
    stats: {
      spotlightTitle: '3 TYPY DNIA AI',
      spotlightSubtitle: 'Najwyżej ocenione statystycznie rynki z dzisiejszej karty meczowej na podstawie xG, formy i tempa gry',
      allMatchesTitle: 'Szczegółowa Analityka Meczowa',
      allMatchesSubtitle: 'Rozkład prawdopodobieństwa modelu, forma z ostatnich 5 kolejek i rekomendacje oparte wyłącznie na danych',
      last5Form: 'Forma (ost. 5)',
      winProbabilities: 'Prawdopodobieństwo wyniku (Model AI)',
      homeShort: 'Gosp.',
      drawShort: 'Remis',
      awayShort: 'Gość',
      oddsLabel: 'Kursy orientacyjne',
      over25Label: 'Pow. 2.5',
      recommendedPick: 'Rekomendowany Typ Statystyczny',
      confidenceLabel: 'Pewność modelu',
      studioBtn: 'Otwórz w Studio IG/TT',
      disclaimer: '18+ | Prezentowane analizy mają charakter wyłącznie informacyjno-statystyczny.',
      formLetters: { W: 'Z', D: 'R', L: 'P' },
    },
    articleModal: {
      close: 'Zamknij artykuł',
      keyTakeaways: 'Kluczowe wnioski',
      sourceAttribution: 'Źródło raportu',
      openSource: 'Oryginalny materiał',
      openInStudio: 'Stwórz grafikę w Studio IG/TT',
    },
    studioModal: {
      title: 'Studio IG / TikTok',
      subtitle: 'Podgląd grafiki w standardzie broadcast oraz gotowe teksty do publikacji',
      close: 'Zamknij Studio',
      formatLabel: 'Format grafiki',
      formatIg: 'Instagram 4:5 (1080×1350)',
      formatTiktok: 'TikTok / Reels 9:16 (1080×1920)',
      posterLangLabel: 'Język grafiki i tekstów',
      igCaptionLabel: 'Opis na Instagram (edytowalny)',
      tiktokScriptLabel: 'Scenariusz lektorski TikTok 15s (edytowalny)',
      hookLabel: '[HOOK 0–3s]',
      coreLabel: '[CORE STORY 3–12s]',
      ctaLabel: '[ENGAGEMENT CTA 12–15s]',
      copyIgBtn: 'Kopiuj opis IG',
      copyTiktokBtn: 'Kopiuj skrypt TikTok',
      downloadPngBtn: 'Pobierz PNG',
      toastIgCopied: 'Skopiowano opis Instagram do schowka!',
      toastTiktokCopied: 'Skopiowano 15-sekundowy skrypt TikTok!',
      toastPngDownloaded: 'Wygenerowano i pobrano grafikę PNG (PitchPulse Studio)!',
      posterNewsTag: 'NEWS DNIA',
      posterTransferTag: 'RAPORT TRANSFEROWY',
      posterPickTag: 'ANALIZA AI',
      posterDisclaimer: '18+ | Charakter wyłącznie informacyjno-statystyczny',
      downloadPackBtn: 'Pobierz Paczkę TikTok',
      queueBtn: 'Dodaj do kolejki IG',
      queueingBtn: 'Dodawanie…',
      adminLogin: 'Zaloguj jako admin',
      adminLogout: 'Wyloguj admina',
      adminPrompt: 'Podaj hasło admina (ADMIN_PASSWORD):',
      adminBadge: 'ADMIN',
      charCounter: 'znaków',
      previewLoading: 'Generowanie grafiki…',
      previewError: 'Nie udało się wygenerować grafiki.',
      retry: 'Spróbuj ponownie',
      toastPackReady: 'Paczka TikTok gotowa: pobrano PNG 9:16 i skopiowano skrypt!',
      toastPngFailed: 'Nie udało się pobrać grafiki PNG.',
      toastQueued: 'Dodano do kolejki Instagram!',
      toastQueueFailed: 'Nie udało się dodać do kolejki.',
      toastAdminOn: 'Zalogowano jako admin.',
      toastAdminInvalid: 'Nieprawidłowe hasło admina.',
    },
    footer: {
      tagline: 'Nowoczesne centrum piłkarskie · Newsy · Transfery · Analityka AI',
      copyright: '© 2026 PitchPulse Media. Prototyp portalu sportowego.',
      adminPanel: 'Panel Admina',
    },
  },
  en: {
    breakingLabel: 'BREAKING',
    prevHeadline: 'Previous headline',
    nextHeadline: 'Next headline',
    nav: {
      home: 'Home',
      transfers: 'Transfers',
      clubs: 'Leagues & Clubs',
      stats: 'Stats & AI Picks',
      myClubs: 'My Clubs',
      studio: 'IG/TT Studio',
      menu: 'Settings & language',
      closeMenu: 'Close menu',
      languageLabel: 'Portal language',
    },
    home: {
      storyOfDay: 'MAIN STORY',
      hottestTransfer: 'HOTTEST TRANSFER',
      aiPickOfDay: 'AI PICK OF THE DAY',
      readBtn: 'Read',
      studioBtn: 'IG/TT Graphic',
      viewAllTransfers: 'All transfers',
      viewAllPicks: 'All analytics',
      allLeagues: 'All',
      myClubsOnly: 'My Clubs Only',
      latestFeedTitle: 'Latest Across European Football',
      latestFeedSubtitle: 'Curated newsroom dispatches, dressing-room intel, and tactical match reports',
      emptyFeedTitle: 'No stories match these filters',
      emptyFeedDesc: 'No articles matched this competition and your followed clubs or tracked keywords.',
      resetFilters: 'Reset filters',
      reliabilityLabel: 'Reliability',
      recommendedPickShort: 'AI Recommendation',
    },
    transfers: {
      title: 'Transfer Hub',
      subtitle: 'Verified agreements, late-stage negotiations, and 1–10 source reliability index',
      filterAll: 'All',
      filterConfirmed: 'Confirmed (Here We Go)',
      filterRumor: 'Hot Rumors',
      reliability7Plus: 'Reliability 7+',
      favoriteClubsOnly: 'Favorite Clubs',
      favoriteClubsEmptyHint: 'You are not following any clubs yet. Add favorites in Leagues & Clubs.',
      manageFavorites: 'Manage clubs',
      resultsCount: 'Showing',
      ofTotal: 'of',
      statusConfirmed: 'HERE WE GO',
      statusRumor: 'HOT RUMOR',
      reliabilityMeter: 'Reliability Index',
      aiJustificationLabel: 'AI Rationale',
      sourceLabel: 'Source',
      studioBtn: 'Transfer IG/TT Graphic',
      emptyTitle: 'No transfers match your filters',
      emptyDesc: 'Adjust the deal status filter, turn off Reliability 7+, or disable Favorite Clubs to view all active reports.',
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
      myFeedEmptyTitle: 'Your personalized feed is empty',
      myFeedEmptyDesc: 'Star any club above or add a player keyword to activate your custom feed.',
      openArticle: 'Read report',
      openStudio: 'IG/TT Graphic',
    },
    stats: {
      spotlightTitle: 'TOP 3 AI PICKS OF THE DAY',
      spotlightSubtitle: 'Highest-rated statistical angles across today’s slate based on xG, form curves, and tempo',
      allMatchesTitle: 'Detailed Match Analytics',
      allMatchesSubtitle: 'Model win probabilities, last-5 form streaks, and strictly data-backed statistical picks',
      last5Form: 'Last 5 Form',
      winProbabilities: 'Outcome Probabilities (AI Model)',
      homeShort: 'Home',
      drawShort: 'Draw',
      awayShort: 'Away',
      oddsLabel: 'Reference odds',
      over25Label: 'Over 2.5',
      recommendedPick: 'Recommended Statistical Pick',
      confidenceLabel: 'Model confidence',
      studioBtn: 'Open in IG/TT Studio',
      disclaimer: '18+ | Presented analyses are strictly for informational and statistical purposes only.',
      formLetters: { W: 'W', D: 'D', L: 'L' },
    },
    articleModal: {
      close: 'Close article',
      keyTakeaways: 'Key Takeaways',
      sourceAttribution: 'Source Attribution',
      openSource: 'Original dispatch',
      openInStudio: 'Create graphic in IG/TT Studio',
    },
    studioModal: {
      title: 'IG / TikTok Studio',
      subtitle: 'Broadcast-grade social poster preview with ready-to-publish captions and scripts',
      close: 'Close Studio',
      formatLabel: 'Graphic format',
      formatIg: 'Instagram 4:5 (1080×1350)',
      formatTiktok: 'TikTok / Reels 9:16 (1080×1920)',
      posterLangLabel: 'Graphic & copy language',
      igCaptionLabel: 'Instagram Caption (editable)',
      tiktokScriptLabel: '15-Second TikTok Voiceover Script (editable)',
      hookLabel: '[HOOK 0–3s]',
      coreLabel: '[CORE STORY 3–12s]',
      ctaLabel: '[ENGAGEMENT CTA 12–15s]',
      copyIgBtn: 'Copy IG Caption',
      copyTiktokBtn: 'Copy TikTok Script',
      downloadPngBtn: 'Download PNG',
      toastIgCopied: 'Instagram caption copied to clipboard!',
      toastTiktokCopied: '15-second TikTok script copied!',
      toastPngDownloaded: 'PNG graphic generated and downloaded (PitchPulse Studio)!',
      posterNewsTag: 'TOP STORY',
      posterTransferTag: 'TRANSFER WATCH',
      posterPickTag: 'AI ANALYTICS',
      posterDisclaimer: '18+ | Informational & statistical purposes only',
      downloadPackBtn: 'Download TikTok Pack',
      queueBtn: 'Queue for Instagram',
      queueingBtn: 'Queueing…',
      adminLogin: 'Admin login',
      adminLogout: 'Admin logout',
      adminPrompt: 'Enter admin password (ADMIN_PASSWORD):',
      adminBadge: 'ADMIN',
      charCounter: 'characters',
      previewLoading: 'Generating graphic…',
      previewError: 'Could not generate the graphic.',
      retry: 'Retry',
      toastPackReady: 'TikTok Pack ready: 9:16 PNG downloaded and script copied!',
      toastPngFailed: 'Could not download the PNG graphic.',
      toastQueued: 'Added to the Instagram queue!',
      toastQueueFailed: 'Could not add to the queue.',
      toastAdminOn: 'Logged in as admin.',
      toastAdminInvalid: 'Invalid admin password.',
    },
    footer: {
      tagline: 'Modern Football Intelligence · News · Transfers · AI Analytics',
      copyright: '© 2026 PitchPulse Media. Sports portal prototype.',
      adminPanel: 'Admin Panel',
    },
  },
};
