import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import {
  extractTransferDetails,
  isDedicatedTransferFeed,
  processRssItemWithAi,
  shouldExtractTransferDetails,
  type AiClientLike,
  type AiGenerateContentParams,
  type IncomingRssItem,
} from './ai-processor';
import { FREE_AGENT_CANONICAL } from './club-matcher';
import {
  parseRssXml,
  runRssCronPipeline,
  type RssFeedConfig,
} from './rss-cron';
import { TransferRumorStore } from './transfer-store';
import { createServerApp } from '../server/index';

function createMockAiClient(
  handler: (params: AiGenerateContentParams) => unknown
): { client: AiClientLike; calls: AiGenerateContentParams[] } {
  const calls: AiGenerateContentParams[] = [];
  const client: AiClientLike = {
    models: {
      async generateContent(params: AiGenerateContentParams) {
        calls.push(params);
        const result = handler(params);
        return {
          text: typeof result === 'string' ? result : JSON.stringify(result),
        };
      },
    },
  };
  return { client, calls };
}

test('isDedicatedTransferFeed recognizes Sky Sports Transfer Centre, Transfery.info, and explicit flags', () => {
  assert.equal(
    isDedicatedTransferFeed({
      sourceName: 'Sky Sports Transfer Centre',
      link: 'https://www.skysports.com/transfer-centre',
    }),
    true
  );
  assert.equal(
    isDedicatedTransferFeed({
      sourceName: 'Transfery.info',
      feedUrl: 'https://transfery.info/rss',
      link: 'https://transfery.info/aktualnosci/test',
    }),
    true
  );
  assert.equal(
    isDedicatedTransferFeed({
      sourceName: 'BBC Sport',
      feedUrl: 'https://feeds.bbci.co.uk/sport/football/rss.xml',
      link: 'https://www.bbc.co.uk/sport/football/123',
      isTransferFeed: false,
    }),
    false
  );
  assert.equal(
    shouldExtractTransferDetails(
      { sourceName: 'BBC Sport', link: 'https://bbc.co.uk/1' },
      { isTransferRumor: true }
    ),
    true
  );
  assert.equal(
    shouldExtractTransferDetails(
      { sourceName: 'BBC Sport', link: 'https://bbc.co.uk/2' },
      { isTransferRumor: false }
    ),
    false
  );
});

test('extractTransferDetails returns structured transfer fields with canonical Free Agent and tier guardrails', async () => {
  const { client, calls } = createMockAiClient(() => ({
    playerName: 'Jonathan Tah',
    position: 'cb',
    fromClub: 'free agent',
    toClub: 'Barca',
    feeOrStatusPl: 'Wolny transfer',
    feeOrStatusEn: 'Free transfer',
    status: 'CONFIRMED',
    reliabilityScore: 9,
    aiJustificationPl: 'Fabrizio Romano potwierdził podpisanie umowy po testach medycznych.',
    aiJustificationEn: 'Fabrizio Romano confirmed the contract was signed after medicals.',
    igCaptionPl: '⚡ OFICJALNIE: Jonathan Tah w Barcelonie! Hit czy kit?',
    igCaptionEn: '⚡ HERE WE GO: Jonathan Tah joins Barcelona! Smart move or overpriced?',
    tiktokScriptPl:
      '[HOOK 0–3s]\nTah w Barcelonie za darmo!\n[CORE STORY 3–12s]\nWolny transfer potwierdzony przez Romano.\n[ENGAGEMENT CTA 12–15s]\nHit czy kit? Pisz w komentarzu!',
    tiktokScriptEn:
      '[HOOK 0–3s]\nTah joins Barcelona on a free!\n[CORE STORY 3–12s]\nFree transfer confirmed by Romano.\n[ENGAGEMENT CTA 12–15s]\nSmart move or overpriced? Comment below!',
  }));

  const item: IncomingRssItem = {
    title: 'Here we go! Jonathan Tah signs for Barcelona on a free transfer',
    link: 'https://example.com/tah-barca',
    sourceName: 'Fabrizio Romano',
    summary: 'Medicals completed for the German centre-back.',
  };

  const details = await extractTransferDetails(item, { client });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].config?.responseMimeType, 'application/json');
  assert.ok(calls[0].config?.responseSchema);
  assert.equal(details.playerName, 'Jonathan Tah');
  assert.equal(details.position, 'CB');
  assert.equal(details.fromClub, FREE_AGENT_CANONICAL);
  assert.equal(details.toClub, 'FC Barcelona');
  assert.equal(details.status, 'CONFIRMED');
  assert.equal(details.reliabilityScore, 9);
  assert.match(details.igCaptionPl, /Hit czy kit/i);
  assert.match(details.igCaptionEn, /Smart move or overpriced/i);
});

test('extractTransferDetails caps tabloid speculation to 2-4 reliability and RUMOR status', async () => {
  const { client } = createMockAiClient(() => ({
    playerName: 'Victor Osimhen',
    position: 'ST',
    fromClub: 'Napoli',
    toClub: 'Arsenal',
    feeOrStatusPl: '75 mln €',
    feeOrStatusEn: '€75M',
    status: 'CONFIRMED',
    reliabilityScore: 9,
    aiJustificationPl: 'Plotka tabloidowa bez potwierdzenia ze źródeł tier-1.',
    aiJustificationEn: 'Tabloid speculation without tier-1 confirmation.',
    igCaptionPl: 'Osimhen do Arsenalu? Hit czy kit?',
    igCaptionEn: 'Osimhen to Arsenal? Smart move or overpriced?',
    tiktokScriptPl: '[HOOK 0–3s]\nOsimhen!\n[CORE STORY 3–12s]\nPlotka z The Sun.\n[ENGAGEMENT CTA 12–15s]\nHit czy kit?',
    tiktokScriptEn: '[HOOK 0–3s]\nOsimhen!\n[CORE STORY 3–12s]\nRumor from The Sun.\n[ENGAGEMENT CTA 12–15s]\nSmart move or overpriced?',
  }));

  const details = await extractTransferDetails(
    {
      title: 'SHOCK SWOOP: Arsenal eye Osimhen',
      link: 'https://thesun.co.uk/sport/osimhen',
      sourceName: 'The Sun',
    },
    { client }
  );

  assert.equal(details.status, 'RUMOR');
  assert.ok(details.reliabilityScore >= 2 && details.reliabilityScore <= 4);
});

test('processRssItemWithAi invokes extractTransferDetails for general feed only when isTransferRumor is true', async () => {
  const { client, calls } = createMockAiClient((params) => {
    if (params.contents.includes('Classify this incoming football RSS item')) {
      return {
        isTransferRumor: false,
        isBreaking: false,
        category: 'MATCH',
        league: 'premier-league',
        clubs: ['Arsenal'],
        keywords: ['Arsenal'],
        titlePl: 'Arsenal wygrywa',
        titleEn: 'Arsenal win',
        summaryPl: 'Podsumowanie meczu.',
        summaryEn: 'Match summary.',
      };
    }
    throw new Error('extractTransferDetails should not be called for non-transfer news');
  });

  const result = await processRssItemWithAi(
    {
      title: 'Arsenal beat Chelsea 2-0 in tactical masterclass',
      link: 'https://www.bbc.co.uk/sport/football/999',
      sourceName: 'BBC Sport',
      isTransferFeed: false,
    },
    { client }
  );

  assert.equal(calls.length, 1);
  assert.equal(result.transferDetails, null);
  assert.equal(result.classification?.isTransferRumor, false);
});

test('TransferRumorStore upserts within 7 days: upgrades stronger source, skips weaker, inserts after 7 days', () => {
  const store = new TransferRumorStore({ inMemory: true });
  const day1 = new Date('2026-12-01T12:00:00.000Z');
  const day3 = new Date('2026-12-03T12:00:00.000Z');
  const day5 = new Date('2026-12-05T12:00:00.000Z');
  const day10 = new Date('2026-12-11T12:00:00.000Z');

  const basePayload = {
    playerName: 'Rafael Leão',
    position: 'LW',
    fromClub: 'AC Milan',
    toClub: 'FC Barcelona',
    feeOrStatusPl: '65 mln €',
    feeOrStatusEn: '€65M',
    igCaptionPl: 'IG PL',
    igCaptionEn: 'IG EN',
    tiktokScriptPl: '[HOOK 0–3s]\nH\n[CORE STORY 3–12s]\nC\n[ENGAGEMENT CTA 12–15s]\nCTA',
    tiktokScriptEn: '[HOOK 0–3s]\nH\n[CORE STORY 3–12s]\nC\n[ENGAGEMENT CTA 12–15s]\nCTA',
  };

  // 1. Initial Sky Sports rumor (7/10)
  const first = store.upsertTransferRumor(
    {
      ...basePayload,
      status: 'RUMOR',
      reliabilityScore: 7,
      aiJustificationPl: 'Doniesienia Sky Sports o zaawansowanych rozmowach.',
      aiJustificationEn: 'Sky Sports report on advancing talks.',
      sourceName: 'Sky Sports',
      sourceUrl: 'https://skysports.com/1',
    },
    day1
  );
  assert.equal(first.action, 'inserted');
  assert.equal(store.count(), 1);

  // 2. Weaker tabloid report 2 days later (with diacritic-free player name + Barca alias) -> skipped
  const weaker = store.upsertTransferRumor(
    {
      ...basePayload,
      playerName: 'Rafael Leao',
      toClub: 'Barca',
      status: 'RUMOR',
      reliabilityScore: 3,
      aiJustificationPl: 'Słaba plotka tabloidowa.',
      aiJustificationEn: 'Weak tabloid rumor.',
      sourceName: 'The Sun',
      sourceUrl: 'https://thesun.co.uk/1',
    },
    day3
  );
  assert.equal(weaker.action, 'skipped_weaker');
  assert.equal(store.count(), 1);
  assert.equal(store.listTransferRumors()[0].reliabilityScore, 7);

  // 3. Stronger tier-1 confirmation 4 days later -> updates existing record in place
  const stronger = store.upsertTransferRumor(
    {
      ...basePayload,
      status: 'CONFIRMED',
      reliabilityScore: 9,
      aiJustificationPl: 'Potwierdzenie Fabrizio Romano po pełnym porozumieniu klubów.',
      aiJustificationEn: 'Fabrizio Romano confirmed full club-to-club agreement.',
      sourceName: 'Fabrizio Romano',
      sourceUrl: 'https://example.com/romano',
    },
    day5
  );
  assert.equal(stronger.action, 'updated');
  assert.equal(stronger.record.id, first.record.id);
  assert.equal(store.count(), 1);
  assert.equal(store.listTransferRumors()[0].reliabilityScore, 9);
  assert.equal(store.listTransferRumors()[0].status, 'CONFIRMED');
  assert.match(store.listTransferRumors()[0].aiJustificationEn, /Fabrizio Romano/);

  // 4. Same player + club more than 7 days after last update -> inserts fresh record
  const afterWindow = store.upsertTransferRumor(
    {
      ...basePayload,
      status: 'RUMOR',
      reliabilityScore: 6,
      aiJustificationPl: 'Nowy rozdział negocjacji po tygodniu.',
      aiJustificationEn: 'Fresh negotiation chapter after 7 days.',
      sourceName: 'Kicker',
      sourceUrl: 'https://kicker.de/1',
    },
    new Date(day10.getTime() + 3 * 24 * 60 * 60 * 1000)
  );
  assert.equal(afterWindow.action, 'inserted');
  assert.equal(store.count(), 2);
});

test('runRssCronPipeline parses RSS XML, routes dedicated & classified transfer items, and deduplicates', async () => {
  const feeds: RssFeedConfig[] = [
    {
      id: 'sky',
      name: 'Sky Sports Transfer Centre',
      url: 'https://mock.local/sky.xml',
      sourceName: 'Sky Sports Transfer Centre',
      isTransferFeed: true,
      language: 'en',
    },
    {
      id: 'bbc',
      name: 'BBC Sport Football',
      url: 'https://mock.local/bbc.xml',
      sourceName: 'BBC Sport',
      isTransferFeed: false,
      language: 'en',
    },
  ];

  const skyXml = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel>
      <item>
        <title><![CDATA[Arsenal open talks for Martin Zubimendi]]></title>
        <link>https://skysports.com/zubimendi</link>
        <description><![CDATA[Sky Sports understands talks are progressing over a €60M clause.]]></description>
        <pubDate>Wed, 16 Dec 2026 10:00:00 GMT</pubDate>
      </item>
    </channel></rss>`;

  const bbcXml = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel>
      <item>
        <title>Arsenal reach full agreement to sign Martin Zubimendi</title>
        <link>https://bbc.co.uk/sport/football/zubimendi</link>
        <description>BBC Sport confirms Arsenal have triggered the €60M release clause.</description>
        <pubDate>Wed, 16 Dec 2026 12:00:00 GMT</pubDate>
      </item>
      <item>
        <title>Premier League fixtures announced for January</title>
        <link>https://bbc.co.uk/sport/football/fixtures</link>
        <description>Full broadcast schedule revealed.</description>
        <pubDate>Wed, 16 Dec 2026 12:30:00 GMT</pubDate>
      </item>
    </channel></rss>`;

  const parsedSky = parseRssXml(skyXml, feeds[0]);
  assert.equal(parsedSky.length, 1);
  assert.equal(parsedSky[0].title, 'Arsenal open talks for Martin Zubimendi');

  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    const body = url.includes('sky.xml') ? skyXml : bbcXml;
    return new Response(body, { status: 200, headers: { 'content-type': 'application/xml' } });
  };

  const { client } = createMockAiClient((params) => {
    if (params.contents.includes('Classify this incoming football RSS item')) {
      const isTransfer = params.contents.includes('Zubimendi');
      return {
        isTransferRumor: isTransfer,
        isBreaking: isTransfer,
        category: isTransfer ? 'TRANSFER' : 'NEWS',
        league: 'premier-league',
        clubs: ['Arsenal'],
        keywords: isTransfer ? ['Zubimendi', 'Arsenal'] : ['Premier League'],
        titlePl: 'Tytuł',
        titleEn: 'Title',
        summaryPl: 'Opis',
        summaryEn: 'Summary',
      };
    }

    const isBbc = params.contents.includes('BBC Sport');
    return {
      playerName: 'Martín Zubimendi',
      position: 'CDM',
      fromClub: 'Real Sociedad',
      toClub: 'Arsenal',
      feeOrStatusPl: '60 mln €',
      feeOrStatusEn: '€60M',
      status: isBbc ? 'CONFIRMED' : 'RUMOR',
      reliabilityScore: isBbc ? 9 : 7,
      aiJustificationPl: isBbc
        ? 'BBC Sport potwierdziło aktywację klauzuli wykupu.'
        : 'Sky Sports donosi o zaawansowanych negocjacjach.',
      aiJustificationEn: isBbc
        ? 'BBC Sport confirmed the release clause has been triggered.'
        : 'Sky Sports reports advancing negotiations.',
      igCaptionPl: 'Zubimendi w Arsenalu! Hit czy kit?',
      igCaptionEn: 'Zubimendi to Arsenal! Smart move or overpriced?',
      tiktokScriptPl: '[HOOK 0–3s]\nZubimendi!\n[CORE STORY 3–12s]\n60 mln €.\n[ENGAGEMENT CTA 12–15s]\nHit czy kit?',
      tiktokScriptEn: '[HOOK 0–3s]\nZubimendi!\n[CORE STORY 3–12s]\n€60M deal.\n[ENGAGEMENT CTA 12–15s]\nSmart move or overpriced?',
    };
  });

  const store = new TransferRumorStore({ inMemory: true });
  const summary = await runRssCronPipeline({
    feeds,
    fetchImpl,
    client,
    store,
    now: new Date('2026-12-16T14:00:00.000Z'),
  });

  assert.equal(summary.fetchedFeeds, 2);
  assert.equal(summary.fetchedItems, 3);
  assert.equal(summary.inserted, 1);
  assert.equal(summary.updated, 1);
  assert.equal(summary.nonTransfer, 1);
  assert.equal(summary.errors.length, 0);

  // Deduplicated into a single upgraded CONFIRMED record at 9/10
  const saved = store.listTransferRumors();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].status, 'CONFIRMED');
  assert.equal(saved[0].reliabilityScore, 9);
  assert.equal(saved[0].toClubId, 'arsenal');
});

test('Express API serves filtered /api/transfers and protects /api/cron/rss with CRON_SECRET', async () => {
  const store = new TransferRumorStore({ inMemory: true });
  store.upsertTransferRumor({
    playerName: 'Florian Wirtz',
    position: 'CAM',
    fromClub: 'Bayer Leverkusen',
    toClub: 'Real Madrid',
    feeOrStatusPl: '115 mln €',
    feeOrStatusEn: '€115M',
    status: 'CONFIRMED',
    reliabilityScore: 9,
    aiJustificationPl: 'Potwierdzenie tier-1.',
    aiJustificationEn: 'Tier-1 confirmation.',
    igCaptionPl: 'IG PL',
    igCaptionEn: 'IG EN',
    tiktokScriptPl: '[HOOK 0–3s]\nH\n[CORE STORY 3–12s]\nC\n[ENGAGEMENT CTA 12–15s]\nCTA',
    tiktokScriptEn: '[HOOK 0–3s]\nH\n[CORE STORY 3–12s]\nC\n[ENGAGEMENT CTA 12–15s]\nCTA',
    sourceName: 'Fabrizio Romano',
    sourceUrl: 'https://example.com/wirtz',
  });
  store.upsertTransferRumor({
    playerName: 'Jakub Moder',
    position: 'CM',
    fromClub: 'Borussia Dortmund',
    toClub: 'Lech Poznań',
    feeOrStatusPl: 'Wypożyczenie',
    feeOrStatusEn: 'Loan',
    status: 'RUMOR',
    reliabilityScore: 6,
    aiJustificationPl: 'Meczyki informują o rozmowach.',
    aiJustificationEn: 'Meczyki reports ongoing talks.',
    igCaptionPl: 'IG PL',
    igCaptionEn: 'IG EN',
    tiktokScriptPl: '[HOOK 0–3s]\nH\n[CORE STORY 3–12s]\nC\n[ENGAGEMENT CTA 12–15s]\nCTA',
    tiktokScriptEn: '[HOOK 0–3s]\nH\n[CORE STORY 3–12s]\nC\n[ENGAGEMENT CTA 12–15s]\nCTA',
    sourceName: 'Meczyki.pl',
    sourceUrl: 'https://example.com/moder',
  });

  const { app } = createServerApp({
    store,
    seedIfEmpty: false,
    cronSecret: 'super-secret',
    cronOptions: { feeds: [] },
  });

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const allRes = await fetch(`${baseUrl}/api/transfers`);
    assert.equal(allRes.status, 200);
    const allJson = (await allRes.json()) as { transfers: unknown[]; total: number };
    assert.equal(allJson.total, 2);
    assert.equal(allJson.transfers.length, 2);

    const filteredRes = await fetch(
      `${baseUrl}/api/transfers?status=confirmed&minReliability=7&clubs=real-madrid`
    );
    const filteredJson = (await filteredRes.json()) as { transfers: Array<{ playerName: string }> };
    assert.equal(filteredJson.transfers.length, 1);
    assert.equal(filteredJson.transfers[0].playerName, 'Florian Wirtz');

    const unauthCron = await fetch(`${baseUrl}/api/cron/rss`, { method: 'POST' });
    assert.equal(unauthCron.status, 401);

    const authCron = await fetch(`${baseUrl}/api/cron/rss`, {
      method: 'POST',
      headers: { Authorization: 'Bearer super-secret' },
    });
    assert.equal(authCron.status, 200);
    const cronJson = (await authCron.json()) as { ok: boolean };
    assert.equal(cronJson.ok, true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
