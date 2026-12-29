import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES_PLAYERS_BY_ID } from '../../data/gamesPlayers';
import {
  buildCareerShareText,
  evaluateCareerGuess,
  getRevealedClubCount,
  selectCareerTarget,
} from './careerPathEngine';
import {
  BINGO_DECK_SIZE,
  buildBingoShareText,
  evaluateBingoBoard,
  generateBingoSession,
  playerMatchesBingoCriterion,
  type FilledBingoSquare,
} from './futbolBingoEngine';

describe('careerPathEngine deterministic target & Wordle 5-chip evaluator', () => {
  it('always selects deterministic players with >= 3 clubs across 50 seeds', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 50; i += 1) {
      const seed = `2026-12-${String((i % 28) + 1).padStart(2, '0')}:career:${i}`;
      const p1 = selectCareerTarget(seed);
      const p2 = selectCareerTarget(seed);
      assert.equal(p1.id, p2.id);
      assert.ok(p1.clubs.length >= 3, `Expected >= 3 clubs for ${p1.id}`);
      ids.add(p1.id);
    }
    assert.ok(ids.size >= 25);
  });

  it('reveals 2 initial clubs, unlocks +1 per miss, and reveals all at game over', () => {
    assert.equal(getRevealedClubCount(5, 0, false), 2);
    assert.equal(getRevealedClubCount(5, 1, false), 3);
    assert.equal(getRevealedClubCount(5, 2, false), 4);
    assert.equal(getRevealedClubCount(5, 4, false), 5);
    assert.equal(getRevealedClubCount(6, 0, true), 6);
  });

  it('evaluates nationality, league, position, ±2 birthYear arrows, and shared club accurately', () => {
    const lewy = GAMES_PLAYERS_BY_ID['robert_lewandowski']; // PL, MLS (2026), FWD, 1988, [znicz, lech, dortmund, bayern, barcelona, chicago_fire]
    const szczesny = GAMES_PLAYERS_BY_ID['wojciech_szczesny']; // PL, La Liga, GK, 1990, [..., barcelona]
    const mbappe = GAMES_PLAYERS_BY_ID['kylian_mbappe']; // FR, La Liga, FWD, 1998, [monaco, psg, real_madrid]

    assert.ok(lewy && szczesny && mbappe);

    // Szczęsny vs Lewandowski: PL exact, La Liga!=MLS miss, GK!=FWD miss, 1990 vs 1988 close+older, shared barcelona exact
    const fb1 = evaluateCareerGuess(szczesny, lewy);
    assert.equal(fb1.isCorrect, false);
    assert.equal(fb1.nationalityTone, 'exact');
    assert.equal(fb1.leagueTone, szczesny.currentLeague === lewy.currentLeague ? 'exact' : 'miss');
    assert.equal(fb1.positionTone, 'miss');
    assert.equal(fb1.birthYearTone, 'close');
    assert.equal(fb1.birthYearDirection, 'older');
    assert.equal(fb1.sharedClubTone, 'exact');
    assert.equal(fb1.sharedClubId, 'barcelona');

    // Mbappé vs Lewandowski: FR miss, FWD exact, 1998 vs 1988 miss+older, no shared club
    const fb2 = evaluateCareerGuess(mbappe, lewy);
    assert.equal(fb2.nationalityTone, 'miss');
    assert.equal(fb2.leagueTone, mbappe.currentLeague === lewy.currentLeague ? 'exact' : 'miss');
    assert.equal(fb2.positionTone, 'exact');
    assert.equal(fb2.birthYearTone, 'miss');
    assert.equal(fb2.birthYearDirection, 'older');
    assert.equal(fb2.sharedClubTone, 'miss');

    // Exact hit
    const fbHit = evaluateCareerGuess(lewy, lewy);
    assert.equal(fbHit.isCorrect, true);
    assert.equal(fbHit.emojiRow, '🟩🟩🟩🟩🟩');

    const share = buildCareerShareText({
      mode: 'daily',
      dateKey: '2026-12-26',
      guesses: [fb2, fb1, fbHit],
      won: true,
      lang: 'pl',
    });
    assert.ok(share.includes('🧭 VeloGoal Ścieżka Kariery (26.12.2026) — 3/6'));
    assert.ok(share.includes(`${fb2.emojiRow}\n${fb1.emojiRow}\n🟩🟩🟩🟩🟩`));
    assert.ok(share.endsWith('velogoal.vercel.app'));
  });
});

describe('futbolBingoEngine 4x4 board & guaranteed-reachable 36-player deck', () => {
  it('generates 16 unique squares and a 36-unique-player deck where all 16 squares are simultaneously reachable across 50 seeds', () => {
    for (let i = 0; i < 50; i += 1) {
      const seed = i < 25 ? `2026-12-${String((i % 28) + 1).padStart(2, '0')}:bingo` : `unlimited:b-${i}:bingo`;
      const session = generateBingoSession(seed);

      assert.equal(session.squares.length, 16);
      assert.equal(new Set(session.squares.map((s) => s.id)).size, 16);

      assert.equal(session.deck.length, BINGO_DECK_SIZE);
      assert.equal(new Set(session.deck.map((p) => p.id)).size, BINGO_DECK_SIZE);

      // Verify bipartite matching: 16 distinct deck players can cover all 16 squares!
      const ownerByPlayer = new Map<string, number>();
      const tryMatch = (sqIdx: number, visited: Set<string>): boolean => {
        const sq = session.squares[sqIdx];
        for (const player of session.deck) {
          if (visited.has(player.id)) continue;
          if (!playerMatchesBingoCriterion(player, sq)) continue;
          visited.add(player.id);
          const owner = ownerByPlayer.get(player.id);
          if (owner === undefined || tryMatch(owner, visited)) {
            ownerByPlayer.set(player.id, sqIdx);
            return true;
          }
        }
        return false;
      };

      for (let sqIdx = 0; sqIdx < 16; sqIdx += 1) {
        assert.equal(
          tryMatch(sqIdx, new Set<string>()),
          true,
          `Square ${sqIdx} (${session.squares[sqIdx].id}) unreachable on seed ${seed}`
        );
      }
    }
  });

  it('evaluates Bronze (1 line), Silver (2+ lines), Gold (16/16), and formats share text', () => {
    const cell = (id: string): FilledBingoSquare => ({
      playerId: id,
      playerName: id,
      shortName: id,
      flag: '🇵🇱',
    });

    const board: (FilledBingoSquare | null)[] = Array.from({ length: 16 }, () => null);
    assert.equal(evaluateBingoBoard(board).tier, 'none');

    // Fill diagonal [0, 5, 10, 15] -> Bronze Bingo
    board[0] = cell('a');
    board[5] = cell('b');
    board[10] = cell('c');
    board[15] = cell('d');
    const bronze = evaluateBingoBoard(board);
    assert.equal(bronze.tier, 'bronze');
    assert.equal(bronze.completedLines.length, 1);

    // Fill top row [0, 1, 2, 3] -> Silver Bingo (2 lines)
    board[1] = cell('e');
    board[2] = cell('f');
    board[3] = cell('g');
    const silver = evaluateBingoBoard(board);
    assert.equal(silver.tier, 'silver');
    assert.equal(silver.completedLines.length, 2);

    // Fill all 16 -> Gold Bingo (10 lines!)
    const full = Array.from({ length: 16 }, (_, i) => cell(`p${i}`));
    const gold = evaluateBingoBoard(full);
    assert.equal(gold.tier, 'gold');
    assert.equal(gold.completedLines.length, 10);

    const share = buildBingoShareText({
      mode: 'daily',
      dateKey: '2026-12-26',
      filled: full,
      tier: gold.tier,
      linesCount: gold.completedLines.length,
      cardsUsed: 20,
      lang: 'pl',
    });
    assert.ok(share.includes('ZŁOTE BINGO 16/16'));
    assert.ok(share.includes('🟨🟨🟨🟨'));
    assert.ok(share.endsWith('velogoal.vercel.app'));
  });
});
