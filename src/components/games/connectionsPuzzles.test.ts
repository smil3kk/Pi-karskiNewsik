import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConnectionsShareText,
  CURATED_CONNECTIONS_PUZZLES,
  evaluateConnectionsGuess,
  generateUnlimitedConnectionsPuzzle,
  getDailyConnectionsPuzzle,
  getGuessEmojiRow,
  getInitialShuffledTiles,
} from '../../data/connectionsPuzzles';

describe('connectionsPuzzles curated catalog & unlimited generator', () => {
  it('contains at least 20 curated puzzles with 16 unique men footballers and all 4 difficulty colors', () => {
    assert.ok(
      CURATED_CONNECTIONS_PUZZLES.length >= 20,
      `Expected >= 20 curated puzzles, got ${CURATED_CONNECTIONS_PUZZLES.length}`
    );

    const puzzleIds = new Set<string>();
    for (const puzzle of CURATED_CONNECTIONS_PUZZLES) {
      assert.ok(!puzzleIds.has(puzzle.id), `Duplicate puzzle id: ${puzzle.id}`);
      puzzleIds.add(puzzle.id);

      assert.equal(puzzle.groups.length, 4, `Puzzle ${puzzle.id} must have 4 groups`);
      const diffs = puzzle.groups.map((g) => g.difficulty);
      assert.deepEqual(
        diffs,
        ['yellow', 'green', 'blue', 'purple'],
        `Puzzle ${puzzle.id} must have yellow/green/blue/purple in order`
      );

      const allPlayers = puzzle.groups.flatMap((g) => g.players);
      assert.equal(allPlayers.length, 16, `Puzzle ${puzzle.id} must have 16 players`);
      assert.equal(
        new Set(allPlayers.map((n) => n.toLowerCase())).size,
        16,
        `Puzzle ${puzzle.id} contains duplicate players`
      );
    }
  });

  it('cycles Daily puzzles deterministically across dates', () => {
    const p1 = getDailyConnectionsPuzzle('2026-12-26');
    const p2 = getDailyConnectionsPuzzle('2026-12-26');
    const pNext = getDailyConnectionsPuzzle('2026-12-27');

    assert.equal(p1.id, p2.id);
    assert.notEqual(p1.id, pNext.id);

    const tiles1 = getInitialShuffledTiles(p1, '2026-12-26:connections');
    const tiles2 = getInitialShuffledTiles(p1, '2026-12-26:connections');
    assert.deepEqual(tiles1, tiles2);
    assert.equal(tiles1.length, 16);
  });

  it('generates 100% disjoint 16-player puzzles across 60 Unlimited seeds', () => {
    const generatedTitles = new Set<string>();
    for (let i = 0; i < 60; i += 1) {
      const puzzle = generateUnlimitedConnectionsPuzzle(`unlimited:test-${i}:connections`);
      assert.equal(puzzle.groups.length, 4);

      const allPlayers = puzzle.groups.flatMap((g) => g.players);
      assert.equal(allPlayers.length, 16);
      assert.equal(
        new Set(allPlayers).size,
        16,
        `Generated puzzle seed ${i} had duplicate player across groups`
      );

      generatedTitles.add(puzzle.groups.map((g) => g.titlePl).join('|'));
    }
    assert.ok(generatedTitles.size >= 25, `Expected strong variety, got ${generatedTitles.size}`);
  });

  it('evaluates solved, 3-of-4 one-away, and wrong guesses accurately', () => {
    const puzzle = CURATED_CONNECTIONS_PUZZLES[0];
    const g0 = puzzle.groups[0];
    const g1 = puzzle.groups[1];

    // Exact match
    const solved = evaluateConnectionsGuess([...g0.players], puzzle.groups);
    assert.equal(solved.status, 'solved');
    if (solved.status === 'solved') {
      assert.equal(solved.group.id, g0.id);
    }

    // 3 of 4 ("O 1 za mało!")
    const oneAway = evaluateConnectionsGuess(
      [g0.players[0], g0.players[1], g0.players[2], g1.players[0]],
      puzzle.groups
    );
    assert.equal(oneAway.status, 'one_away');

    // Wrong (2 + 2)
    const wrong = evaluateConnectionsGuess(
      [g0.players[0], g0.players[1], g1.players[0], g1.players[1]],
      puzzle.groups
    );
    assert.equal(wrong.status, 'wrong');
  });

  it('formats 4-color emoji guess rows and viral share text cleanly', () => {
    const puzzle = CURATED_CONNECTIONS_PUZZLES[0];
    const rowPerfectYellow = getGuessEmojiRow(puzzle.groups[0].players, puzzle);
    assert.equal(rowPerfectYellow, '🟨🟨🟨🟨');

    const mixedRow = getGuessEmojiRow(
      [
        puzzle.groups[0].players[0],
        puzzle.groups[1].players[0],
        puzzle.groups[2].players[0],
        puzzle.groups[3].players[0],
      ],
      puzzle
    );
    assert.equal(mixedRow, '🟨🟩🟦🟪');

    const share = buildConnectionsShareText({
      mode: 'daily',
      dateKey: '2026-12-26',
      guessEmojiRows: ['🟨🟨🟨🟨', '🟩🟩🟦🟩', '🟩🟩🟩🟩', '🟦🟦🟦🟦', '🟪🟪🟪🟪'],
      solvedCount: 4,
      lang: 'pl',
    });
    assert.ok(share.includes('🔗 VeloGoal Połączenia (26.12.2026) — 4/4'));
    assert.ok(share.includes('🟨🟨🟨🟨\n🟩🟩🟦🟩\n🟩🟩🟩🟩\n🟦🟦🟦🟦\n🟪🟪🟪🟪'));
    assert.ok(share.endsWith('velogoal.vercel.app'));
  });
});
