import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isMensEspnSlug,
  isStrictMensFootballItem,
  isWomensFootballItem,
  isWomensFootballText,
  isWomensFootballUrl,
} from './mensFootballFilter.ts';
import { ESPN_SCOREBOARD_ENDPOINTS } from './directFeeds.ts';
import { TABLES_LEADERS_LEAGUES } from './standingsEngine.ts';

test('isWomensFootballUrl rejects every women football URL & tag pattern', () => {
  const blockedUrls = [
    'https://www.bbc.co.uk/sport/football/womens/articles/c12345',
    'https://www.theguardian.com/football/womens-super-league/2026/arsenal-charlton',
    'https://www.skysports.com/football/womens-football/news/123',
    'https://www.espn.com/soccer/league/_/name/eng.w.1/women',
    'https://example.com/news/uwcl-quarterfinal-draw',
    'https://example.com/news/nwsl-playoffs',
    'https://example.com/liga-f/barcelona-femeni-win',
    'https://example.com/real-madrid-femenino/result',
    'https://example.com/bundesliga-frauen/bayern-win',
    'https://example.com/d1-feminine/lyon',
    'https://sport.tvp.pl/pilka-kobiet/mecz-polski',
    'https://weszlo.com/kobieca-pilka/ekstraliga',
    'https://example.com/barclays-wsl/highlights',
  ];

  for (const url of blockedUrls) {
    assert.equal(isWomensFootballUrl(url), true, `URL should be blocked: ${url}`);
  }

  const allowedUrls = [
    'https://www.bbc.co.uk/sport/football/articles/arsenal-premier-league-win',
    'https://www.theguardian.com/football/2026/dec/real-madrid-barcelona',
    'https://transfery.info/aktualnosci/lech-poznan-transfer/212345',
    'https://www.skysports.com/football/news/11661/liverpool-salah',
  ];

  for (const url of allowedUrls) {
    assert.equal(isWomensFootballUrl(url), false, `Men's URL should pass: ${url}`);
  }
});

test('isWomensFootballItem drops BBC Sport Arsenal vs Charlton women fixture and all EN/PL women football keywords', () => {
  // Exact reported bug: BBC Sport "Arsenal beat Charlton" women's match
  assert.equal(
    isStrictMensFootballItem({
      title: 'Arsenal beat Charlton to reach quarter-finals',
      link: 'https://www.bbc.co.uk/sport/football/womens/articles/arsenal-charlton',
      description: 'Renee Slegers guided Arsenal to a comfortable win over Charlton Athletic Women.',
    }),
    false
  );

  // Caught via RSS categories/tags even if title & link look neutral
  assert.equal(
    isStrictMensFootballItem({
      title: 'Arsenal beat Charlton 4-0 in cup tie',
      link: 'https://www.bbc.co.uk/sport/football/articles/c99999',
      categories: ['Football', "Women's Football", 'WSL'],
      description: 'Comfortable victory at Meadow Park.',
    }),
    false
  );

  const womensTexts = [
    "Women's Super League: Chelsea stay top after late winner",
    "Women's FA Cup fifth round draw confirmed",
    "Women's Champions League quarter-final schedule announced",
    'Barclays WSL title race heats up ahead of weekend',
    'Lionesses boss Sarina Wiegman names squad for friendly',
    'USWNT head coach Emma Hayes previews SheBelieves Cup',
    'Sonia Bompastor praises squad depth after UWCL win',
    'Matildas star returns from injury ahead of international window',
    'Barcelona Femeni extend unbeaten Liga F streak',
    'Real Madrid Femenino sign midfielder in winter window',
    'Reprezentacja kobiet zagra towarzysko w Gdańsku',
    'Polskie piłkarki awansowały w rankingu FIFA',
    'Piłkarka FC Barcelony Ewa Pajor z kolejnym golem',
    'Kobieca piłka nożna zyskuje rekordową oglądalność',
    'NWSL playoffs draw record crowd',
  ];

  for (const text of womensTexts) {
    assert.equal(isWomensFootballText(text), true, `Text should be dropped: "${text}"`);
    assert.equal(
      isWomensFootballItem({ title: text, link: 'https://example.com/story' }),
      true,
      `Item should be dropped: "${text}"`
    );
  }

  // Real men's football items MUST pass cleanly
  const mensItems = [
    {
      title: 'Arsenal beat Chelsea 2-1 at Emirates Stadium in Premier League',
      link: 'https://www.bbc.co.uk/sport/football/articles/arsenal-chelsea',
      categories: ['Premier League', 'Arsenal', 'Chelsea'],
      description: 'Mikel Arteta hailed his team after a key Premier League win.',
    },
    {
      title: 'FC Barcelona blisko porozumienia z nowym pomocnikiem',
      link: 'https://transfery.info/aktualnosci/barcelona-transfer/123',
      categories: ['La Liga', 'Transfery'],
      description: 'Duma Katalonii prowadzi zaawansowane negocjacje w sprawie transferu.',
    },
    {
      title: 'Lech Poznań wygrywa hit kolejki w PKO BP Ekstraklasie',
      link: 'https://www.meczyki.pl/newsy/pilka-nozna/lech-poznan-ekstraklasa',
      categories: ['Ekstraklasa'],
      description: 'Kolejorz pokonał rywala po dwóch trafieniach w drugiej połowie.',
    },
  ];

  for (const item of mensItems) {
    assert.equal(
      isStrictMensFootballItem(item),
      true,
      `Men's item should pass: "${item.title}"`
    );
  }
});

test('All configured ESPN scoreboard and standings slugs strictly target men leagues only', () => {
  assert.equal(isMensEspnSlug('eng.1'), true);
  assert.equal(isMensEspnSlug('eng.w.1'), false);
  assert.equal(isMensEspnSlug('usa.nwsl'), false);
  assert.equal(isMensEspnSlug('uefa.weuro'), false);

  for (const cfg of ESPN_SCOREBOARD_ENDPOINTS) {
    assert.equal(
      isMensEspnSlug(cfg.slug),
      true,
      `ESPN scoreboard slug must be men's only: ${cfg.slug}`
    );
  }

  for (const cfg of TABLES_LEADERS_LEAGUES) {
    assert.equal(
      isMensEspnSlug(cfg.espnSlug ?? ''),
      true,
      `ESPN standings slug must be men's only: ${cfg.espnSlug}`
    );
  }
});
