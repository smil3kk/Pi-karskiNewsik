import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractMentionedClubs,
  extractTransferFee,
  isTransferStoryText,
  parseRawRssItemToTransfer,
  scoreTransferReliability,
  TOP_120_CLUBS,
} from './transferParser';

test('TOP_120_CLUBS contains at least 120 European & Polish clubs and extracts accurately without false positives', () => {
  assert.ok(
    TOP_120_CLUBS.length >= 120,
    `Expected >= 120 clubs, got ${TOP_120_CLUBS.length}`
  );

  const clubsPl = extractMentionedClubs(
    'OFICJALNIE: FC Barcelona i Lech Poznań rozmawiają z Bayernem Monachium o wypożyczeniu',
    4
  );
  const ids = clubsPl.map((c) => c.id);
  assert.deepEqual(ids.slice(0, 3), ['barcelona', 'lech', 'bayern']);

  // Must NOT falsely match "Roma" inside "Romano" or "Inter" inside "interest" or "Nice" inside "nice"
  const falsePositiveCheck = extractMentionedClubs(
    'Fabrizio Romano reports strong interest and a nice offer for striker',
    4
  );
  assert.equal(falsePositiveCheck.length, 0);

  // Must match capitalized AS Roma and Inter Milan cleanly
  const serieA = extractMentionedClubs(
    'Inter agree loan deal with AS Roma for winger',
    4
  );
  assert.deepEqual(
    serieA.map((c) => c.id),
    ['inter', 'roma']
  );
});

test('isTransferStoryText detects bilingual PL/EN transfer keywords accurately', () => {
  assert.equal(
    isTransferStoryText('OFICJALNIE: Nowy kontrakt lidera Legii Warszawa'),
    true
  );
  assert.equal(
    isTransferStoryText('Klauzula wykupu aktywowana — FC Barcelona finalizuje wypożyczenie z opcją wykupu'),
    true
  );
  assert.equal(
    isTransferStoryText('Here we go! David Ornstein confirms Arsenal release clause bid for Martin Zubimendi'),
    true
  );
  assert.equal(
    isTransferStoryText('Florian Plettenberg: Bayern prepare summer signing'),
    true
  );
  assert.equal(
    isTransferStoryText(
      'Arsenal beat Tottenham 3-0 in North London derby',
      'Full match report and ratings from Emirates Stadium'
    ),
    false
  );
});

test('scoreTransferReliability assigns exact 9-10 (Confirmed), 7-8 (Reliable), and 4-6 (Rumor) tiers', () => {
  // 1. Official / Here We Go / Ornstein / BBC confirmed -> 9-10/10
  const officialPl = scoreTransferReliability({
    title: 'OFICJALNIE: Lech Poznań sprowadza napastnika na 4 lata',
    sourceName: 'Transfery.info',
  });
  assert.ok(officialPl.score >= 9 && officialPl.score <= 10);
  assert.equal(officialPl.tier, 'confirmed');
  assert.equal(officialPl.status, 'confirmed');

  const hereWeGo = scoreTransferReliability({
    title: 'Here we go! Fabrizio Romano confirms €70m deal to Real Madrid',
    sourceName: 'Sky Sports',
  });
  assert.equal(hereWeGo.score, 10);
  assert.equal(hereWeGo.tier, 'confirmed');
  assert.equal(hereWeGo.isJournalistRadar, true);
  assert.ok(hereWeGo.matchedJournalists.includes('Fabrizio Romano'));

  const ornstein = scoreTransferReliability({
    title: 'David Ornstein: Arsenal open talks for Premier League midfielder',
    sourceName: 'The Athletic',
  });
  assert.ok(ornstein.score >= 9);
  assert.equal(ornstein.tier, 'confirmed');
  assert.equal(ornstein.isJournalistRadar, true);

  const bbcConfirmed = scoreTransferReliability({
    title: 'Chelsea complete signing of defender on five-year deal',
    sourceName: 'BBC Sport',
  });
  assert.ok(bbcConfirmed.score >= 9);
  assert.equal(bbcConfirmed.tier, 'confirmed');

  // 2. Fabrizio Romano (without Here We Go), Plettenberg, Włodarczyk, Sky Sports, Kicker -> 7-8/10
  const plettenberg = scoreTransferReliability({
    title: 'Florian Plettenberg: Bayern Munich monitoring Bundesliga winger',
    sourceName: 'Transfery.info',
  });
  assert.ok(plettenberg.score >= 7 && plettenberg.score <= 8);
  assert.equal(plettenberg.tier, 'reliable');
  assert.equal(plettenberg.isJournalistRadar, true);

  const wlodarczyk = scoreTransferReliability({
    title: 'Tomasz Włodarczyk: Legia Warszawa blisko wypożyczenia obrońcy',
    sourceName: 'Meczyki.pl',
  });
  assert.ok(wlodarczyk.score >= 7 && wlodarczyk.score <= 8);
  assert.equal(wlodarczyk.tier, 'reliable');
  assert.equal(wlodarczyk.isJournalistRadar, true);

  const skyReport = scoreTransferReliability({
    title: 'Liverpool weigh up summer bid for Crystal Palace defender',
    sourceName: 'Sky Sports',
  });
  assert.ok(skyReport.score >= 7 && skyReport.score <= 8);
  assert.equal(skyReport.tier, 'reliable');

  // 3. General portals & tabloid gossip roundups -> 4-6/10
  const tabloid = scoreTransferReliability({
    title: 'Transfer gossip: Man Utd linked with surprise swap deal according to The Sun',
    sourceName: '90min',
  });
  assert.ok(tabloid.score >= 4 && tabloid.score <= 6);
  assert.equal(tabloid.tier, 'rumor');

  const generalPortal = scoreTransferReliability({
    title: 'Transfery: Polski pomocnik na celowniku klubu z Serie A',
    sourceName: 'Transfery.info',
  });
  assert.ok(generalPortal.score >= 4 && generalPortal.score <= 6);
  assert.equal(generalPortal.tier, 'rumor');
});

test('parseRawRssItemToTransfer builds structured card metadata with clubs, fee, and reliability reason', () => {
  const tr = parseRawRssItemToTransfer({
    title: 'Fabrizio Romano: Arsenal prepare €65m bid for Real Sociedad midfielder',
    link: 'https://www.skysports.com/football/news/arsenal-bid',
    pubDate: new Date().toISOString(),
    description: 'Arsenal and Real Sociedad are discussing a €65m release clause deal.',
    sourceName: 'Sky Sports',
    sourceLang: 'en',
  });

  assert.equal(tr.reliability, 8);
  assert.equal(tr.reliabilityTier, 'reliable');
  assert.equal(tr.isJournalistRadar, true);
  assert.deepEqual(
    tr.mentionedClubs?.map((c) => c.id),
    ['arsenal', 'real-sociedad']
  );
  assert.equal(tr.fee.en, '€65m');
  assert.equal(extractTransferFee('Wypożyczenie do końca sezonu').pl, 'Wypożyczenie');
  assert.equal(extractTransferFee('Wolny transfer bez odstępnego').pl, 'Wolny transfer');
});
