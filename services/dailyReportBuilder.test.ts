import test from 'node:test';
import assert from 'node:assert/strict';
import type { NewsArticle, TransferRumor } from '../src/types/portal';
import {
  buildBriefingSummary,
  buildDailyReportItems,
  extractInsiderAttribution,
  filterDailyReportItems,
  formatDailyReportPlainText,
  formatPolishDateDDMMYYYY,
} from './dailyReportBuilder';
import { CLUBS_BY_ID } from '../src/data/catalog';

function makeArticle(overrides: Partial<NewsArticle> = {}): NewsArticle {
  return {
    id: overrides.id ?? 'art-1',
    leagueId: overrides.leagueId ?? 'premier-league',
    clubIds: overrides.clubIds ?? ['man-city'],
    keywords: overrides.keywords ?? ['Haaland'],
    imageAlt: { pl: 'alt', en: 'alt' },
    publishedAgo: { pl: '15 min temu', en: '15m ago' },
    minutesAgo: overrides.minutesAgo ?? 15,
    title: overrides.title ?? {
      pl: 'Erling Haaland zdobył hat-tricka w hicie Premier League',
      en: 'Erling Haaland scores hat-trick in Premier League clash',
    },
    titlePl:
      overrides.titlePl ??
      'Erling Haaland zdobył hat-tricka w hicie Premier League',
    highlightWord: { pl: 'Haaland', en: 'Haaland' },
    teaser: { pl: '', en: '' },
    summary: overrides.summary ?? {
      pl: 'Norweski napastnik ma już 28 trafień w tym sezonie i pewnie prowadzi w klasyfikacji strzelców. Manchester City umocnił się na pozycji lidera tabeli.',
      en: 'The Norwegian striker now has 28 goals this season.',
    },
    summaryPl:
      overrides.summaryPl ??
      'Norweski napastnik ma już 28 trafień w tym sezonie i pewnie prowadzi w klasyfikacji strzelców. Manchester City umocnił się na pozycji lidera tabeli.',
    takeaways: { pl: [], en: [] },
    sourceName: overrides.sourceName ?? 'BBC Sport',
    sourceUrl: overrides.sourceUrl ?? 'https://www.bbc.com/sport/football/101',
    ...overrides,
  };
}

function makeTransfer(overrides: Partial<TransferRumor> = {}): TransferRumor {
  return {
    id: overrides.id ?? 'tr-1',
    playerName: overrides.playerName ?? 'Florian Wirtz',
    position: 'CAM',
    status: overrides.status ?? 'rumor',
    fromClubId: overrides.fromClubId ?? 'bayer-leverkusen',
    toClubId: overrides.toClubId ?? 'bayern',
    fromClub: overrides.fromClub ?? 'Bayer Leverkusen',
    toClub: overrides.toClub ?? 'Bayern Monachium',
    fee: { pl: '120 mln €', en: '€120m' },
    reliability: overrides.reliability ?? 9,
    sourceNote: overrides.sourceNote ?? {
      pl: 'Bawarczycy przyspieszają rozmowy w sprawie letniego transferu pomocnika reprezentacji Niemiec.',
      en: 'Bayern accelerate talks for Germany midfielder according to Florian Plettenberg.',
    },
    summaryPl:
      overrides.summaryPl ??
      'Bawarczycy przyspieszają rozmowy w sprawie letniego transferu pomocnika reprezentacji Niemiec.',
    titlePl:
      overrides.titlePl ??
      'Bayern Monachium prowadzi zaawansowane negocjacje w sprawie Floriana Wirtza',
    headline: overrides.headline ?? {
      pl: 'Bayern Monachium prowadzi zaawansowane negocjacje w sprawie Floriana Wirtza',
      en: 'Bayern Munich hold advanced talks for Florian Wirtz',
    },
    sourceName: overrides.sourceName ?? 'Sky Sports Germany',
    sourceUrl: overrides.sourceUrl ?? 'https://skysports.com/transfer/wirtz-1',
    matchedJournalists: overrides.matchedJournalists ?? ['Florian Plettenberg'],
    updatedAgo: { pl: '20 min temu', en: '20m ago' },
    keywords: overrides.keywords ?? ['Wirtz', 'Bayern'],
    ...overrides,
  };
}

test('formatPolishDateDDMMYYYY formats date as DD.MM.YYYY', () => {
  const d = new Date('2026-04-06T12:00:00Z');
  assert.equal(formatPolishDateDDMMYYYY(d), '06.04.2026');
});

test('extractInsiderAttribution detects recognized journalists and outlets cleanly without duplication', () => {
  assert.equal(
    extractInsiderAttribution({
      title: 'Here we go! Fabrizio Romano confirms Real Madrid deal',
      sourceName: 'Transfery.info',
    }),
    'Fabrizio Romano'
  );

  assert.equal(
    extractInsiderAttribution({
      title: 'Florian Plettenberg reports Bayern talks for Wirtz',
      sourceName: 'Sky Sports Germany',
      matchedJournalists: ['Florian Plettenberg'],
    }),
    'Florian Plettenberg, Sky Sports'
  );

  assert.equal(
    extractInsiderAttribution({
      title: 'UEFA confirms Champions League format update',
      description: 'According to Reuters, clubs voted unanimously.',
      sourceName: 'Sky Sports Football',
    }),
    'Reuters, Sky Sports'
  );

  assert.equal(
    extractInsiderAttribution({
      title: 'Lech Poznań wygrywa w Ekstraklasie',
      sourceName: 'Meczyki.pl',
    }),
    'Meczyki'
  );
});

test('buildBriefingSummary appends non-redundant first sentence and skips repeating leads', () => {
  const enriched = buildBriefingSummary(
    'Erling Haaland zdobył hat-tricka w hicie Premier League',
    'Norweski napastnik ma już 28 trafień w tym sezonie. Drugie zdanie nie powinno się zmieścić.'
  );
  assert.equal(
    enriched,
    'Erling Haaland zdobył hat-tricka w hicie Premier League. Norweski napastnik ma już 28 trafień w tym sezonie.'
  );
  assert.ok(enriched.length <= 240);

  // Redundant summary repeating the title must NOT be appended
  const deduped = buildBriefingSummary(
    'Arsenal wygrywa derbowe starcie z Chelsea na Emirates Stadium',
    'Arsenal wygrywa derbowe starcie z Chelsea na Emirates Stadium w sobotnim hicie Premier League.'
  );
  assert.equal(
    deduped,
    'Arsenal wygrywa derbowe starcie z Chelsea na Emirates Stadium.'
  );

  // Never cuts a 2nd sentence mid-word if combined length exceeds maxChars
  const longSecond = buildBriefingSummary(
    'Real Madryt potwierdził oficjalnie termin prezentacji nowego zawodnika na Santiago Bernabeu',
    'To niezwykle długie drugie zdanie z bardzo wieloma dodatkowymi informacjami o sprzedaży biletów, transmisji telewizyjnej, konferencji prasowej trenera oraz harmonogramie treningów pierwszego zespołu przed nowym sezonem La Ligi.',
    200
  );
  assert.equal(
    longSecond,
    'Real Madryt potwierdził oficjalnie termin prezentacji nowego zawodnika na Santiago Bernabeu.'
  );

  // Incomplete RSS teaser ending with "..." or "…" must NOT be appended
  const ellipsisSkipped = buildBriefingSummary(
    'Oficjalnie: Lecce i Di Francesco kończą umowę za obopólną zgodą',
    'W ciągu ostatnich 48 godzin pojawiło się już wiele zgłoszeń, że trener złożył rezygnację...'
  );
  assert.equal(
    ellipsisSkipped,
    'Oficjalnie: Lecce i Di Francesco kończą umowę za obopólną zgodą.'
  );
});

test('buildDailyReportItems combines transfers and pitch news, deduplicates overlaps, and balances default mix', () => {
  const tr1 = makeTransfer({
    id: 'tr-wirtz',
    sourceUrl: 'https://skysports.com/football/wirtz-deal?utm_source=rss',
  });
  const dupArticle = makeArticle({
    id: 'art-wirtz-dup',
    titlePl:
      'Bayern Monachium prowadzi zaawansowane negocjacje w sprawie Floriana Wirtza',
    sourceUrl: 'https://www.skysports.com/football/wirtz-deal',
    clubIds: ['bayern'],
  });
  const pitchArt = makeArticle({
    id: 'art-haaland',
    clubIds: ['man-city'],
  });
  const pitchArt2 = makeArticle({
    id: 'art-barca',
    clubIds: ['barcelona'],
    titlePl: 'FC Barcelona wygrywa Puchar Króla po dogrywce',
    title: {
      pl: 'FC Barcelona wygrywa Puchar Króla po dogrywce',
      en: 'Barcelona win Copa del Rey after extra time',
    },
    summaryPl: 'Katalończycy pokonali rywali 3:2 po golu w 116. minucie.',
    sourceName: 'Marca',
    sourceUrl: 'https://marca.com/barca-copa',
  });

  const report = buildDailyReportItems([dupArticle, pitchArt, pitchArt2], [tr1], 'pl');

  // Duplicate transfer URL/title must be collapsed into 1 item
  assert.equal(report.length, 3);
  assert.equal(report.filter((i) => i.category === 'transfers').length, 1);
  assert.equal(report.filter((i) => i.category === 'pitch').length, 2);

  // Interleaved mix: transfer + pitch right at the top
  assert.equal(report[0].category, 'transfers');
  assert.equal(report[1].category, 'pitch');

  // Filtering works across all 4 sub-filters
  assert.equal(filterDailyReportItems(report, 'all').length, 3);
  assert.equal(filterDailyReportItems(report, 'transfers').length, 1);
  assert.equal(filterDailyReportItems(report, 'pitch').length, 2);
  assert.equal(
    filterDailyReportItems(report, 'my-clubs', ['bayern'], [], CLUBS_BY_ID)
      .length,
    1
  );
  assert.equal(
    filterDailyReportItems(report, 'my-clubs', ['barcelona'], [], CLUBS_BY_ID)
      .length,
    1
  );
});

test('formatDailyReportPlainText outputs exact shareable Polish digest format', () => {
  const tr = makeTransfer();
  const art = makeArticle();
  const items = buildDailyReportItems([art], [tr], 'pl');
  const plain = formatDailyReportPlainText(
    items,
    new Date('2026-04-06T12:00:00Z'),
    'pl'
  );

  const blocks = plain.split('\n\n');
  assert.equal(blocks[0], 'RAPORT Z PIŁKARSKIEGO ŚWIATA (06.04.2026)');
  assert.ok(blocks[1].startsWith('1. '));
  assert.ok(blocks[1].endsWith('(Florian Plettenberg, Sky Sports)'));
  assert.ok(blocks[2].startsWith('2. '));
  assert.ok(blocks[2].endsWith('(BBC)'));
});
