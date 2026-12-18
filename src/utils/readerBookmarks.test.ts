import test from 'node:test';
import assert from 'node:assert/strict';
import type { NewsArticle, TransferRumor } from '../types/portal';
import {
  extractQuickSummaryBullets,
  isBookmarked,
  readBookmarks,
  readNightReadingPref,
  removeBookmarkById,
  splitEditorialParagraphs,
  toggleNewsBookmark,
  toggleTransferBookmark,
  writeBookmarks,
  writeNightReadingPref,
} from './readerBookmarks';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

function makeArticle(overrides: Partial<NewsArticle> = {}): NewsArticle {
  return {
    id: overrides.id ?? 'art-reader-1',
    leagueId: overrides.leagueId ?? 'premier-league',
    clubIds: overrides.clubIds ?? ['arsenal'],
    keywords: ['Arsenal'],
    publishedAgo: { pl: '10 min temu', en: '10m ago' },
    minutesAgo: 10,
    sourceName: 'BBC Sport',
    sourceUrl: 'https://www.bbc.com/sport/football/example',
    imageAlt: { pl: 'alt', en: 'alt' },
    title: overrides.title ?? {
      pl: 'Arsenal przyspiesza rozmowy kontraktowe z kluczowym skrzydłowym',
      en: 'Arsenal accelerate contract talks with key winger',
    },
    highlightWord: { pl: 'Arsenal', en: 'Arsenal' },
    teaser: {
      pl: 'Kanonierzy chcą zamknąć negocjacje jeszcze przed końcem miesiąca.',
      en: 'The Gunners want to finalize negotiations before the end of the month.',
    },
    summary: overrides.summary ?? {
      pl: 'Arsenal rozpoczął finałową turę rozmów w sprawie przedłużenia kontraktu. Zarząd klubu przygotował nową ofertę do 2030 roku z wyższą pensją podstawową. Sztab Mikela Artety podkreśla, że stabilizacja kadry jest priorytetem na wiosnę.',
      en: 'Arsenal have opened final contract extension talks. The club board prepared a new deal running until 2030 with an improved base salary. Mikel Arteta staff emphasize squad stability is the top priority for spring.',
    },
    takeaways: { pl: [], en: [] },
  };
}

function makeTransfer(overrides: Partial<TransferRumor> = {}): TransferRumor {
  return {
    id: overrides.id ?? 'tr-reader-1',
    playerName: 'Nico Williams',
    position: 'LW',
    age: 23,
    status: 'rumor',
    fromClubId: 'bilbao',
    toClubId: 'barcelona',
    fromClub: 'Athletic Club',
    toClub: 'FC Barcelona',
    fee: { pl: '58 mln €', en: '€58m' },
    reliability: 8,
    sourceNote: { pl: 'Klauzula wykupu aktywna latem.', en: 'Release clause active in summer.' },
    sourceName: 'Marca',
    updatedAgo: { pl: '25 min temu', en: '25m ago' },
    keywords: ['Nico Williams', 'Barcelona'],
  };
}

test('extractQuickSummaryBullets splits translated RSS text into 3 clean zero-token bullets', () => {
  const article = makeArticle();
  const bulletsPl = extractQuickSummaryBullets(article, 'pl');
  assert.equal(bulletsPl.length, 3);
  assert.match(bulletsPl[0], /Arsenal rozpoczął/);
  assert.match(bulletsPl[1], /2030 roku/);
  assert.match(bulletsPl[2], /Mikela Artety/);

  const bulletsEn = extractQuickSummaryBullets(article, 'en');
  assert.equal(bulletsEn.length, 3);
  assert.match(bulletsEn[0], /final contract extension/);
});

test('splitEditorialParagraphs groups single-block prose into crisp magazine paragraphs', () => {
  const prose =
    'Pierwsze zdanie raportu z Londynu. Drugie zdanie dodaje ważne szczegóły finansowe. Trzecie zdanie cytuje dyrektora sportowego. Czwarte zdanie podsumowuje wpływ na kadrę.';
  const paragraphs = splitEditorialParagraphs(prose);
  assert.equal(paragraphs.length, 2);
  assert.match(paragraphs[0], /Pierwsze zdanie.*Drugie zdanie/);
  assert.match(paragraphs[1], /Trzecie zdanie.*Czwarte zdanie/);
});

test('Night Reading preference persists cleanly in localStorage', () => {
  const storage = createMemoryStorage();
  assert.equal(readNightReadingPref(storage), false);
  writeNightReadingPref(true, storage);
  assert.equal(readNightReadingPref(storage), true);
  writeNightReadingPref(false, storage);
  assert.equal(readNightReadingPref(storage), false);
});

test('Bookmarks toggle, remove, clear, and round-trip cleanly in localStorage for news and transfers', () => {
  const storage = createMemoryStorage();
  const article = makeArticle();
  const transfer = makeTransfer();

  const step1 = toggleNewsBookmark([], article, '2026-12-18T10:00:00.000Z');
  assert.equal(step1.saved, true);
  assert.equal(isBookmarked(step1.next, 'news', article.id), true);

  const step2 = toggleTransferBookmark(step1.next, transfer, '2026-12-18T10:05:00.000Z');
  assert.equal(step2.saved, true);
  assert.equal(step2.next.length, 2);
  assert.equal(isBookmarked(step2.next, 'transfer', transfer.id), true);

  writeBookmarks(step2.next, storage);
  const reloaded = readBookmarks(storage);
  assert.equal(reloaded.length, 2);
  assert.equal(reloaded[0].kind, 'transfer');
  assert.equal(reloaded[1].kind, 'news');

  const afterRemove = removeBookmarkById(reloaded, reloaded[0].id);
  assert.equal(afterRemove.length, 1);
  assert.equal(isBookmarked(afterRemove, 'transfer', transfer.id), false);

  const stepUntoggle = toggleNewsBookmark(afterRemove, article);
  assert.equal(stepUntoggle.saved, false);
  assert.equal(stepUntoggle.next.length, 0);
});
