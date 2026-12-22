import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearWikiPhotoMemoryCache,
  containsMatchJunk,
  extractPlayerNameFromTransfer,
  fetchWikipediaPlayerPhoto,
  filterGenuineTransfers,
  getTransferCompactStatus,
  isCommentaryOrRetrospectiveFluff,
  isGenuineTransferCandidate,
  resolveTransferClubRelation,
  selectSpotlightTransfer,
  sortTransfersByTrustPriority,
  stripFeedFooterJunk,
  WIKI_PLAYER_PHOTO_CACHE_KEY,
} from './transferFilter';
import { parseRawRssItemToTransfer } from './transferParser';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    dump() {
      return Object.fromEntries(store.entries());
    },
  };
}

test('containsMatchJunk hard-rejects matchday/liveblog junk and fixture v/vs patterns', () => {
  const junkCases = [
    ['Liverpool v Spurs: Premier League buildup and team news', ''],
    ['Arsenal vs Chelsea: Matchday preview and predicted lineups', ''],
    ['Real Madrid vs. Barcelona: Player ratings and highlights', ''],
    ['Premier League clockwatch: as it happened', 'Today’s fixtures | Tables | Top scorers | Email scott@guardian.co.uk'],
    ['Transfery.info: Zapowiedź hitu i przewidywane składy', 'Relacja na żywo i wyniki'],
    ['Tabela Ekstraklasy po 25. kolejce', 'Najważniejsze wyniki weekendu'],
    ['Live blog: Manchester City build-up and predictions', 'Transfer talk in the comments'],
    ['Arsenal recap after dramatic win', 'Email us your thoughts'],
  ];

  for (const [title, desc] of junkCases) {
    assert.equal(
      containsMatchJunk(title, desc),
      true,
      `Expected junk rejection for: "${title}"`
    );
    assert.equal(
      isGenuineTransferCandidate({
        title,
        description: desc,
        sourceName: 'Transfery.info',
        sourceUrl: 'https://transfery.info/aktualnosci/test',
      }),
      false,
      `Expected hard rejection even from Transfery.info for: "${title}"`
    );
  }
});

test('isGenuineTransferCandidate stops classifying articles merely because two clubs appear and requires real transfer keywords or dedicated source', () => {
  // Two clubs mentioned, NO transfer keywords -> MUST REJECT
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Arsenal and Liverpool locked in tense Premier League title race',
      description: 'Both clubs face tricky away trips next weekend.',
      sourceName: 'BBC Sport',
      sourceUrl: 'https://www.bbc.com/sport/football/articles/title-race',
    }),
    false
  );

  // Real English transfer keywords -> ACCEPT
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Arsenal prepare £65m bid for Real Sociedad midfielder',
      description: 'Talks over the release clause are advancing.',
      sourceName: 'Sky Sports',
    }),
    true
  );
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Viktor Gyokeres free agent swap rumours heat up',
      description: 'Strong interest in summer move to Premier League.',
      sourceName: 'BBC Sport',
    }),
    true
  );

  // Real Polish transfer keywords -> ACCEPT
  assert.equal(
    isGenuineTransferCandidate({
      title: 'OFICJALNIE: Lech Poznań przedłużył kontrakt z kluczowym obrońcą',
      description: 'Nowa umowa obowiązuje do 2029 roku.',
      sourceName: 'Meczyki.pl',
    }),
    true
  );
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Krzysztof Piątek blisko wypożyczenia, testy medyczne jeszcze dziś',
      description: 'Klub chce pozyskać zawodnika przed końcem okna.',
      sourceName: 'Weszło',
    }),
    true
  );

  // Dedicated transfer source (Transfery.info) without match junk -> ACCEPT
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Robert Lewandowski zabrał głos na temat swojej przyszłości w Barcelonie',
      description: 'Polski snajper skomentował plany na kolejny sezon.',
      sourceName: 'Transfery.info',
      sourceUrl: 'https://transfery.info/aktualnosci/lewandowski',
    }),
    true
  );
});

test('stripFeedFooterJunk removes Guardian/portal nav & email clutter before display or translation', () => {
  const dirty =
    "Arsenal open talks for Viktor Gyokeres. Today's fixtures | Tables | Top scorers | Email scott.murray@theguardian.com Continue reading...";
  const cleaned = stripFeedFooterJunk(dirty);
  assert.equal(cleaned, 'Arsenal open talks for Viktor Gyokeres.');
  assert.equal(cleaned.includes('Tables'), false);
  assert.equal(cleaned.includes('Email'), false);
});

test('resolveTransferClubRelation shows Club A -> Club B only for genuine moves and single Klub/Zainteresowanie badge otherwise', () => {
  // 1. Genuine two-club move with directional inference ("Arsenal prepare bid for Real Sociedad...")
  const twoClubMove = parseRawRssItemToTransfer({
    title: 'Fabrizio Romano: Arsenal prepare €65m bid for Real Sociedad midfielder',
    link: 'https://www.skysports.com/football/news/arsenal-bid',
    pubDate: new Date().toISOString(),
    description: 'Arsenal want to sign Martin Zubimendi from Real Sociedad via his release clause.',
    sourceName: 'Sky Sports',
    sourceLang: 'en',
  });
  const moveRel = resolveTransferClubRelation(twoClubMove);
  assert.equal(moveRel.kind, 'move');
  if (moveRel.kind === 'move') {
    assert.equal(moveRel.fromClub.id, 'real-sociedad');
    assert.equal(moveRel.toClub.id, 'arsenal');
  }

  // 2. Single-club contract renewal -> single "Klub:" badge (NEVER fake arrow!)
  const renewal = parseRawRssItemToTransfer({
    title: 'OFICJALNIE: FC Barcelona przedłużyła kontrakt z młodym talentem',
    link: 'https://transfery.info/aktualnosci/barcelona-kontrakt',
    pubDate: new Date().toISOString(),
    description: 'Zawodnik zostaje na Camp Nou na kolejne cztery lata.',
    sourceName: 'Transfery.info',
    sourceLang: 'pl',
  });
  const renewalRel = resolveTransferClubRelation(renewal);
  assert.equal(renewalRel.kind, 'single');
  if (renewalRel.kind === 'single') {
    assert.equal(renewalRel.club.id, 'barcelona');
    assert.equal(renewalRel.label.pl, 'Klub');
  }

  // 3. Single-club interest rumour -> single "Zainteresowanie:" badge
  const singleInterest = parseRawRssItemToTransfer({
    title: 'Liverpool target striker ahead of summer transfer window',
    link: 'https://www.bbc.com/sport/football/liverpool-target',
    pubDate: new Date().toISOString(),
    description: 'Liverpool have shown strong interest in signing a new forward.',
    sourceName: 'BBC Sport',
    sourceLang: 'en',
  });
  const interestRel = resolveTransferClubRelation(singleInterest);
  assert.equal(interestRel.kind, 'single');
  if (interestRel.kind === 'single') {
    assert.equal(interestRel.club.id, 'liverpool');
    assert.equal(interestRel.label.pl, 'Zainteresowanie');
  }

  // 4. Zero clubs mentioned -> kind: 'none' (NEVER fake Sky Sports -> Rynek transferowy!)
  const noClub = parseRawRssItemToTransfer({
    title: 'Free agent striker attracts summer transfer talks',
    link: 'https://www.skysports.com/football/free-agent',
    pubDate: new Date().toISOString(),
    description: 'Several European sides are holding talks over a free transfer.',
    sourceName: 'Sky Sports',
    sourceLang: 'en',
  });
  assert.equal(resolveTransferClubRelation(noClub).kind, 'none');
});

test('selectSpotlightTransfer and sortTransfersByTrustPriority prioritize trusted sources & real RSS photos while excluding match junk', () => {
  const nowIso = new Date().toISOString();
  const fakeMatchJunk = parseRawRssItemToTransfer({
    title: 'Liverpool v Spurs: live blog, buildup and lineups',
    link: 'https://www.theguardian.com/football/live/liv-tot',
    pubDate: nowIso,
    description: "Today's fixtures | Tables | Top scorers | Email live@guardian.co.uk",
    imageUrl: 'https://i.guim.co.uk/img/media/live.jpg',
    sourceName: 'The Guardian',
    sourceLang: 'en',
  });

  const lowTrustRumor = parseRawRssItemToTransfer({
    title: 'Transfer gossip: Jonathan David linked with surprise loan deal',
    link: 'https://www.90min.com/posts/gossip-1',
    pubDate: nowIso,
    description: 'Media speculation from The Sun over a summer loan.',
    sourceName: '90min',
    sourceLang: 'en',
  });

  const trustedWithPhoto = parseRawRssItemToTransfer({
    title: 'Fabrizio Romano: Arsenal advance in talks to sign Viktor Gyokeres',
    link: 'https://www.skysports.com/football/news/gyokeres-arsenal',
    pubDate: nowIso,
    description: 'Negotiations over a €70m transfer deal are underway.',
    imageUrl: 'https://e0.365dm.com/25/05/gyokeres.jpg',
    sourceName: 'Sky Sports',
    sourceLang: 'en',
  });

  const genuineOnly = filterGenuineTransfers([fakeMatchJunk, lowTrustRumor, trustedWithPhoto]);
  assert.equal(genuineOnly.length, 2);
  assert.equal(genuineOnly.some((t) => t.id === fakeMatchJunk.id), false);

  const sorted = sortTransfersByTrustPriority([fakeMatchJunk, lowTrustRumor, trustedWithPhoto]);
  assert.equal(sorted[0].id, trustedWithPhoto.id);

  const spotlight = selectSpotlightTransfer([fakeMatchJunk, lowTrustRumor, trustedWithPhoto]);
  assert.equal(spotlight?.id, trustedWithPhoto.id);
  assert.equal(spotlight?.imageUrl, 'https://e0.365dm.com/25/05/gyokeres.jpg');
});

test('extractPlayerNameFromTransfer and fetchWikipediaPlayerPhoto fetch and cache footballer portraits cleanly', async () => {
  clearWikiPhotoMemoryCache();
  const storage = createMemoryStorage();

  const tr = parseRawRssItemToTransfer({
    title: 'Fabrizio Romano: Real Madrid monitor Florian Wirtz ahead of summer transfer',
    link: 'https://www.skysports.com/football/news/wirtz',
    pubDate: new Date().toISOString(),
    description: 'Real Madrid hold transfer talks for Bayer Leverkusen star.',
    sourceName: 'Sky Sports',
    sourceLang: 'en',
  });

  const detected = extractPlayerNameFromTransfer(tr);
  assert.equal(detected, 'Florian Wirtz');

  let calls = 0;
  const mockFetch = (async (url: string | URL | Request) => {
    calls += 1;
    assert.ok(String(url).includes('Florian_Wirtz'));
    return new Response(
      JSON.stringify({
        type: 'standard',
        description: 'German professional footballer',
        extract: 'Florian Wirtz is a German professional footballer who plays as an attacking midfielder.',
        thumbnail: {
          source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/wirtz.jpg',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const photo1 = await fetchWikipediaPlayerPhoto('Florian Wirtz', {
    fetchImpl: mockFetch,
    storage,
  });
  assert.equal(
    photo1,
    'https://upload.wikimedia.org/wikipedia/commons/thumb/wirtz.jpg'
  );
  assert.equal(calls, 1);

  // Second call hits cache -> zero extra HTTP calls
  clearWikiPhotoMemoryCache();
  const photo2 = await fetchWikipediaPlayerPhoto('Florian Wirtz', {
    fetchImpl: mockFetch,
    storage,
  });
  assert.equal(photo2, photo1);
  assert.equal(calls, 1);
  assert.ok(storage.getItem(WIKI_PLAYER_PHOTO_CACHE_KEY)?.includes('florian wirtz'));
});

test('Ruthless title-only gate hard-rejects interviews, description-only keywords, and substring false positives', () => {
  // 1. Exact reported bug: Guardian player interview (`Xaver Schlager: "Trenujemy nasze ciało..."`)
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Xaver Schlager: "We train our body to suffer and survive"',
      titlePl: 'Xaver Schlager: "Trenujemy nasze ciało..."',
      description: 'The midfielder signed a deal years ago and talks about his career.',
      sourceName: 'The Guardian',
      sourceUrl: 'https://www.theguardian.com/football/2026/xaver-schlager-interview',
    }),
    false
  );

  // 2. Even Transfery.info interview quote WITHOUT hard transfer keyword -> REJECTED
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Jan Kowalski: "Musimy ciężko trenować przed kolejnym meczem"',
      description: 'Piłkarz opowiedział o przygotowaniach do sezonu.',
      sourceName: 'Transfery.info',
      sourceUrl: 'https://transfery.info/aktualnosci/wywiad-kowalski',
    }),
    false
  );

  // 3. Interview quote THAT EXPLICITLY contains hard transfer keyword in TITLE -> ACCEPTED
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Viktor Gyokeres: "Latem czeka mnie nowy klub i transfer do Anglii"',
      description: 'Napastnik potwierdził chęć zmiany otoczenia.',
      sourceName: 'Meczyki.pl',
    }),
    true
  );

  // 4. Title-only check: transfer keyword ONLY in description/URL MUST BE REJECTED
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Arteta praises squad mentality after dramatic Champions League night',
      description: 'Arsenal are also planning a huge summer transfer bid to sign a striker.',
      sourceName: 'BBC Sport',
      sourceUrl: 'https://www.bbc.com/sport/football/transfers/arsenal-news',
    }),
    false
  );

  // 5. Strict whole-word boundaries (`\b`): design/resign/ideal/alone/forbid MUST NEVER match
  const falsePositiveTitles = [
    'Adidas unveils bold new kit design for Bayern Munich',
    'Club director decides to resign after board meeting',
    'Pep Guardiola searches for ideal midfield balance',
    'Liverpool stand alone at the top of the league',
    'Manager decides to forbid phones in the dressing room',
    'Arsenal hold talks over stadium expansion',
  ];
  for (const title of falsePositiveTitles) {
    assert.equal(
      isGenuineTransferCandidate({
        title,
        description: 'Football news update.',
        sourceName: 'Sky Sports',
      }),
      false,
      `Expected false-positive rejection for: "${title}"`
    );
  }
});

test('filterGenuineTransfers rejects translated Guardian interview TransferRumor and never backfills', () => {
  const nowIso = new Date().toISOString();
  const leakedInterview = parseRawRssItemToTransfer({
    title: 'Xaver Schlager: "Trenujemy nasze ciało i głowę każdego dnia"',
    link: 'https://www.theguardian.com/football/2026/xaver-schlager',
    pubDate: nowIso,
    description: 'He signed for Leipzig in 2022 and discusses mentality.',
    sourceName: 'The Guardian',
    sourceLang: 'en',
  });
  const realTransfer = parseRawRssItemToTransfer({
    title: 'Bayern Munich agree loan deal for Chelsea defender',
    link: 'https://www.bbc.com/sport/football/bayern-loan',
    pubDate: nowIso,
    description: 'Short-term loan agreed.',
    sourceName: 'BBC Sport',
    sourceLang: 'en',
  });

  const filtered = filterGenuineTransfers([leakedInterview, realTransfer]);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, realTransfer.id);
});

test('Commentary and retrospective fluff is strictly blocked even from Transfery.info unless active move is named', () => {
  const blockedHeadlines = [
    'Rutkowski ubolewa nad transferem Lecha Poznań sprzed roku',
    'Właściciel klubu podsumował niektóre decyzje w oknie transferowym',
    'Prezes Legii tłumaczy i ocenił zimowe ruchy kadrowe',
    'Dyrektor sportowy żałuje transferu i wspomina kulisy rozmowy sprzed lat',
    'Trener ostrzega przed presją i komentuje politykę klubu',
    'Były piłkarz przyznał, że transfer był błędem',
    'Wywiad z właścicielem klubu o historii transferów',
  ];

  for (const title of blockedHeadlines) {
    assert.equal(
      isCommentaryOrRetrospectiveFluff(title),
      true,
      `Expected commentary fluff detection for: "${title}"`
    );
    assert.equal(
      isGenuineTransferCandidate({
        title,
        description: 'Komentarz po sezonie.',
        sourceName: 'Transfery.info',
        sourceUrl: 'https://transfery.info/aktualnosci/komentarz',
      }),
      false,
      `Expected strict rejection even from Transfery.info for: "${title}"`
    );

    const parsed = parseRawRssItemToTransfer({
      title,
      link: 'https://transfery.info/aktualnosci/komentarz',
      pubDate: new Date().toISOString(),
      description: 'Komentarz po sezonie.',
      sourceName: 'Transfery.info',
      sourceLang: 'pl',
    });
    assert.equal(
      filterGenuineTransfers([parsed]).length,
      0,
      `Expected filterGenuineTransfers to strip: "${title}"`
    );
  }

  // Active live transfer signal in title with concrete club/player overrides executive/commentary mention
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Prezes Lecha Poznań potwierdza: Mikael Ishak odejdzie jeszcze latem, rozmowy trwają',
      description: 'Klub otrzymał konkretną ofertę z zagranicy.',
      sourceName: 'Transfery.info',
      sourceUrl: 'https://transfery.info/aktualnosci/aktywny-ruch',
    }),
    true
  );

  // Active valuation headline passes cleanly from any source
  assert.equal(
    isGenuineTransferCandidate({
      title: 'Zagłębie wyceniło Marcela Regułę na 7 mln euro',
      description: 'Utalentowany pomocnik może odejść latem za rekordową kwotę.',
      sourceName: 'Meczyki.pl',
    }),
    true
  );
});

test('resolveTransferClubRelation never labels a selling/current club as Zainteresowanie and uses departure arrow', () => {
  const valuationItem = parseRawRssItemToTransfer({
    title: 'Zagłębie wyceniło Marcela Regułę na 7 mln euro',
    link: 'https://transfery.info/aktualnosci/zaglebie-regula',
    pubDate: new Date().toISOString(),
    description: 'Zagłębie Lubin oczekuje 7 mln euro za swojego młodego pomocnika.',
    sourceName: 'Transfery.info',
    sourceLang: 'pl',
  });
  const valuationRel = resolveTransferClubRelation(valuationItem);
  assert.equal(valuationRel.kind, 'departure');
  if (valuationRel.kind === 'departure') {
    assert.equal(valuationRel.fromClub.id, 'zaglebie');
    assert.equal(valuationRel.fromClub.name, 'Zagłębie Lubin');
    assert.equal(valuationRel.targetLabel.pl, 'Plotki o odejściu');
  }

  const exitItem = parseRawRssItemToTransfer({
    title: 'Młody pomocnik odejdzie z Zagłębia już tego lata',
    link: 'https://transfery.info/aktualnosci/odejdzie-z-zaglebia',
    pubDate: new Date().toISOString(),
    description: 'Zawodnik szuka nowego klubu za granicą.',
    sourceName: 'Transfery.info',
    sourceLang: 'pl',
  });
  const exitRel = resolveTransferClubRelation(exitItem);
  assert.equal(exitRel.kind, 'departure');
  if (exitRel.kind === 'departure') {
    assert.equal(exitRel.fromClub.id, 'zaglebie');
    assert.equal(exitRel.fromClub.name, 'Zagłębie Lubin');
  }

  // Compact status checks
  assert.equal(getTransferCompactStatus(valuationItem), 'talks');
  const confirmedItem = parseRawRssItemToTransfer({
    title: 'OFICJALNIE: Robert Lewandowski przedłużył kontrakt z FC Barceloną',
    link: 'https://transfery.info/aktualnosci/oficjalnie',
    pubDate: new Date().toISOString(),
    description: 'Klub potwierdził nową umowę.',
    sourceName: 'Transfery.info',
    sourceLang: 'pl',
  });
  assert.equal(getTransferCompactStatus(confirmedItem), 'official');
});

test('fetchWikipediaPlayerPhoto tries Polish Wikipedia first and falls back cleanly to English Wikipedia', async () => {
  clearWikiPhotoMemoryCache();
  const storage = createMemoryStorage();
  const calledUrls: string[] = [];

  const mockFetch = (async (url: string | URL | Request) => {
    const href = String(url);
    calledUrls.push(href);

    if (href.startsWith('https://pl.wikipedia.org/')) {
      if (href.includes('Kamil_Grosicki')) {
        return new Response(
          JSON.stringify({
            type: 'standard',
            description: 'polski piłkarz',
            extract: 'Kamil Grosicki – polski piłkarz występujący na pozycji pomocnika w Pogoni Szczecin.',
            thumbnail: {
              source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/grosicki_pl.jpg',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      // PL miss -> should trigger EN fallback
      return new Response(JSON.stringify({ type: 'not_found' }), { status: 404 });
    }

    if (href.startsWith('https://en.wikipedia.org/') && href.includes('Bukayo_Saka')) {
      return new Response(
        JSON.stringify({
          type: 'standard',
          description: 'English footballer',
          extract: 'Bukayo Saka is an English professional footballer who plays as a winger for Arsenal.',
          thumbnail: {
            source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/saka_en.jpg',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ type: 'not_found' }), { status: 404 });
  }) as typeof fetch;

  // 1. PL Wikipedia hit -> stops immediately without hitting EN
  const plResult = await fetchWikipediaPlayerPhoto('Kamil Grosicki', {
    fetchImpl: mockFetch,
    storage,
  });
  assert.equal(
    plResult,
    'https://upload.wikimedia.org/wikipedia/commons/thumb/grosicki_pl.jpg'
  );
  assert.equal(calledUrls.length, 1);
  assert.ok(calledUrls[0].startsWith('https://pl.wikipedia.org/'));

  // 2. PL Wikipedia 404 -> falls back to EN Wikipedia
  const enFallback = await fetchWikipediaPlayerPhoto('Bukayo Saka', {
    fetchImpl: mockFetch,
    storage,
  });
  assert.equal(
    enFallback,
    'https://upload.wikimedia.org/wikipedia/commons/thumb/saka_en.jpg'
  );
  assert.equal(calledUrls.length, 3);
  assert.ok(calledUrls[1].startsWith('https://pl.wikipedia.org/'));
  assert.ok(calledUrls[2].startsWith('https://en.wikipedia.org/'));
});

test('Ruthless transfer junk blocker rejects TOP15/WIDEO listicles, mentality opinion pieces, vague clickbait, women\'s items, and never attaches fake body clubs', () => {
  const blockedJunk = [
    {
      title: 'TOP15 najgorszych transferów w historii Premier League [WIDEO]',
      description: 'Ranking największych wpadek i niewypałów transferowych.',
      sourceName: 'Transfery.info',
      sourceUrl: 'https://transfery.info/aktualnosci/top15-najgorszych-transferow',
    },
    {
      title: 'Styczniowe nabytki potrzebują mentalności zwycięzców',
      description: 'Analiza zimowych transferów w lidze.',
      sourceName: 'Transfery.info',
      sourceUrl: 'https://transfery.info/aktualnosci/styczniowe-nabytki',
    },
    {
      title: 'January signings need stronger mentality to survive title race',
      description: 'Opinion column on winter arrivals.',
      sourceName: 'Sky Sports',
      sourceUrl: 'https://www.skysports.com/football/news/january-signings',
    },
    {
      title: 'Klub rozwiązał kontrakt z Polakiem. Sam bardzo chciał zostać',
      description: 'Wcześniej łączony z Crystal Palace oraz Lechem Poznań.',
      sourceName: 'Transfery.info',
      sourceUrl: 'https://transfery.info/aktualnosci/klub-rozwiazal-kontrakt',
    },
    {
      title: 'Hit czy kit? Oceniamy największe niewypały lata',
      description: 'Podsumowanie okienka transferowego.',
      sourceName: 'Meczyki.pl',
    },
    {
      title: 'Arsenal Women sign striker from Charlton in record WSL deal',
      description: 'Barclays WSL transfer news.',
      sourceName: 'BBC Sport',
      sourceUrl: 'https://www.bbc.com/sport/football/womens/articles/arsenal-sign',
    },
  ];

  for (const item of blockedJunk) {
    assert.equal(
      isGenuineTransferCandidate(item),
      false,
      `Expected strict rejection for: "${item.title}"`
    );
  }

  // Verify parseRawRssItemToTransfer NEVER pulls Crystal Palace / Lech Poznań from description into mentionedClubs
  const parsedVague = parseRawRssItemToTransfer({
    title: 'Klub rozwiązał kontrakt z Polakiem. Sam bardzo chciał zostać',
    link: 'https://transfery.info/aktualnosci/klub-rozwiazal-kontrakt',
    pubDate: new Date().toISOString(),
    description: 'Zawodnik grał wcześniej w Lechu Poznań i miał ofertę z Crystal Palace.',
    sourceName: 'Transfery.info',
    sourceLang: 'pl',
  });
  assert.deepEqual(parsedVague.mentionedClubs ?? [], []);
  assert.equal(resolveTransferClubRelation(parsedVague).kind, 'none');
  assert.equal(filterGenuineTransfers([parsedVague]).length, 0);
});



