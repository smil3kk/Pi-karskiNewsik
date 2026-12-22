import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLUB_CREST_MAP,
  LEAGUE_LOGO_MAP,
  findClubCrestEntry,
  getClubCrestUrl,
  getLeagueLogoUrl,
  isDarkClubCrest,
  isDarkLeagueLogo,
} from './crests.ts';
import { ALL_COMPETITIONS, CLUBS } from '../src/data/catalog.ts';

describe('Central Crest & League Logo Map (/config/crests.ts)', () => {
  it('contains at least 85 verified clubs & national teams mapped to ESPN CDN PNGs', () => {
    const entries = Object.values(CLUB_CREST_MAP);
    assert.ok(entries.length >= 85, `Expected >= 85 clubs & national teams, got ${entries.length}`);
    for (const entry of entries) {
      assert.match(
        entry.logoUrl,
        /^https:\/\/a\.espncdn\.com\/i\/teamlogos\/(soccer\/500\/\d+|countries\/500\/[a-z]+)\.png$/
      );
    }
  });

  it('covers 100% of non-Ekstraklasa clubs, National Teams, and ESPN-indexed Ekstraklasa clubs in /src/data/catalog.ts', () => {
    assert.ok(CLUBS.length >= 80, `Expected >= 80 teams in catalog, got ${CLUBS.length}`);
    const ekstraklasaTeams = CLUBS.filter((c) => c.directoryGroup === 'ekstraklasa');
    const nationalTeams = CLUBS.filter((c) => c.directoryGroup === 'national-teams');
    assert.equal(ekstraklasaTeams.length, 18);
    assert.equal(nationalTeams.length, 10);

    const espnEkstraklasaIds = new Set(['lech', 'legia', 'rakow', 'jagiellonia']);
    for (const club of CLUBS) {
      if (club.directoryGroup === 'ekstraklasa' && !espnEkstraklasaIds.has(club.id)) {
        continue;
      }
      const url = getClubCrestUrl(club.id, undefined, club.name);
      assert.ok(url, `Missing crest URL for catalog team ${club.id} (${club.name})`);
    }
  });

  it('resolves major European & Polish club aliases in Polish and English', () => {
    assert.equal(
      getClubCrestUrl('Bayern Monachium'),
      'https://a.espncdn.com/i/teamlogos/soccer/500/132.png'
    );
    assert.equal(
      getClubCrestUrl('Real Madryt'),
      'https://a.espncdn.com/i/teamlogos/soccer/500/86.png'
    );
    assert.equal(
      getClubCrestUrl('FC Barcelona'),
      'https://a.espncdn.com/i/teamlogos/soccer/500/83.png'
    );
    assert.equal(
      getClubCrestUrl('Lech Poznań'),
      'https://a.espncdn.com/i/teamlogos/soccer/500/2990.png'
    );
    assert.equal(
      getClubCrestUrl('Legia Warszawa'),
      'https://a.espncdn.com/i/teamlogos/soccer/500/555.png'
    );
    assert.equal(
      getClubCrestUrl('Raków Częstochowa'),
      'https://a.espncdn.com/i/teamlogos/soccer/500/21005.png'
    );
    assert.equal(
      getClubCrestUrl('Jagiellonia Białystok'),
      'https://a.espncdn.com/i/teamlogos/soccer/500/11505.png'
    );
    assert.equal(
      getClubCrestUrl('Atlético Madryt'),
      'https://a.espncdn.com/i/teamlogos/soccer/500/1068.png'
    );
  });

  it('prioritizes explicit ESPN API team.logo and league.logos[0].href URLs when supplied', () => {
    const apiLogo = 'https://a.espncdn.com/i/teamlogos/soccer/500/99999.png';
    assert.equal(getClubCrestUrl('arsenal', apiLogo), apiLogo);

    const apiLeagueLogo = 'https://a.espncdn.com/i/leaguelogos/soccer/500/23.png';
    assert.equal(getLeagueLogoUrl('premier-league', apiLeagueLogo), apiLeagueLogo);
  });

  it('maps all major European competitions to official ESPN league logos', () => {
    for (const comp of ALL_COMPETITIONS) {
      assert.ok(LEAGUE_LOGO_MAP[comp.id], `Missing LEAGUE_LOGO_MAP entry for ${comp.id}`);
      if (comp.id !== 'ekstraklasa') {
        const url = getLeagueLogoUrl(comp.id);
        assert.match(
          url ?? '',
          /^https:\/\/a\.espncdn\.com\/i\/leaguelogos\/soccer\/500\/\d+\.png$/
        );
      }
    }
  });

  it('flags dark-colored logos for soft white backing pill ONLY in Dark Titanium mode', () => {
    assert.equal(isDarkClubCrest('juventus'), true);
    assert.equal(isDarkClubCrest('Tottenham Hotspur'), true);
    assert.equal(isDarkClubCrest('Newcastle United'), true);
    assert.equal(isDarkClubCrest('bayern'), false);
    assert.equal(isDarkClubCrest('arsenal'), false);
    assert.equal(isDarkClubCrest('lech'), false);

    assert.equal(isDarkLeagueLogo('premier-league'), true);
    assert.equal(isDarkLeagueLogo('ucl'), true);
    assert.equal(isDarkLeagueLogo('bundesliga'), false);
    assert.equal(isDarkLeagueLogo('la-liga'), false);
  });

  it('returns undefined cleanly for unknown clubs so monogram fallback activates', () => {
    assert.equal(findClubCrestEntry('Unknown FC 12345'), undefined);
    assert.equal(getClubCrestUrl('Unknown FC 12345'), undefined);
  });
});
