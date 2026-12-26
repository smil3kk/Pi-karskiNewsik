import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGridShareText,
  computePickRarityPct,
  generateFutbolGridBoard,
  getCompactPlayerSurname,
  getMatchingPlayersForCell,
  getSampleAnswersForCell,
  hasDistinctNinePlayerSolution,
  type FilledGridCell,
} from './futbolGridEngine';
import { GAMES_PLAYERS_BY_ID } from '../../data/gamesPlayers';

describe('futbolGridEngine 3x3 guaranteed-solvable generator', () => {
  it('generates 100% solvable boards across 120 daily and unlimited seeds with >= 2 players per cell and 9-distinct solution', () => {
    const distinctBoardSignatures = new Set<string>();

    for (let i = 0; i < 120; i += 1) {
      const seed =
        i < 60
          ? `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}:grid`
          : `unlimited:stress-${i}:grid`;

      const board = generateFutbolGridBoard(seed);
      assert.equal(board.rows.length, 3);
      assert.equal(board.cols.length, 3);
      assert.equal(board.cellCandidates.length, 9);

      // All 6 criteria must be unique
      const allIds = [...board.rows, ...board.cols].map((c) => c.id);
      assert.equal(new Set(allIds).size, 6, `Duplicate criterion on seed ${seed}`);

      // Every single intersection must have >= 2 valid distinct players
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 3; c += 1) {
          const idx = r * 3 + c;
          const liveMatches = getMatchingPlayersForCell(board.rows[r], board.cols[c]);
          assert.ok(
            liveMatches.length >= 2,
            `Cell (${r},${c}) on seed ${seed} has only ${liveMatches.length} matches`
          );
          assert.equal(board.cellCandidates[idx].length, liveMatches.length);
        }
      }

      // Full 9-distinct-player bipartite matching must exist
      assert.equal(
        hasDistinctNinePlayerSolution(board.cellCandidates),
        true,
        `Board on seed ${seed} lacks a 9-distinct-player solution`
      );

      distinctBoardSignatures.add(allIds.join('|'));
    }

    // Ensure rich variety across seeds
    assert.ok(
      distinctBoardSignatures.size >= 50,
      `Expected >= 50 distinct boards, got ${distinctBoardSignatures.size}`
    );
  });

  it('is 100% deterministic for the same daily seed', () => {
    const b1 = generateFutbolGridBoard('2026-12-26:grid');
    const b2 = generateFutbolGridBoard('2026-12-26:grid');
    assert.deepEqual(
      b1.rows.map((r) => r.id),
      b2.rows.map((r) => r.id)
    );
    assert.deepEqual(
      b1.cols.map((c) => c.id),
      b2.cols.map((c) => c.id)
    );
  });

  it('computes lower rarity % for rarer/older legends than modern megastars', () => {
    const ronaldo = GAMES_PLAYERS_BY_ID['cristiano_ronaldo'];
    const dudek = GAMES_PLAYERS_BY_ID['jerzy_dudek'];
    const kroos = GAMES_PLAYERS_BY_ID['toni_kroos'];
    assert.ok(ronaldo && dudek && kroos);

    const pool = [ronaldo, kroos, dudek];
    const ronaldoRarity = computePickRarityPct(ronaldo, pool);
    const dudekRarity = computePickRarityPct(dudek, pool);

    assert.ok(ronaldoRarity >= 1 && ronaldoRarity <= 89);
    assert.ok(dudekRarity >= 1 && dudekRarity <= 89);
    assert.ok(
      dudekRarity < ronaldoRarity,
      `Expected Dudek (${dudekRarity}%) to be rarer than Cristiano Ronaldo (${ronaldoRarity}%)`
    );
  });

  it('formats viral share text exactly as specified and compacts surnames cleanly', () => {
    const sampleCell = (id: string): FilledGridCell => ({
      playerId: id,
      playerName: id,
      displaySurname: id,
      flag: '🇵🇱',
      rarityPct: 14,
    });

    const cells: (FilledGridCell | null)[] = [
      sampleCell('p1'),
      sampleCell('p2'),
      sampleCell('p3'),
      sampleCell('p4'),
      null,
      sampleCell('p6'),
      sampleCell('p7'),
      sampleCell('p8'),
      sampleCell('p9'),
    ];

    const text = buildGridShareText({
      mode: 'daily',
      dateKey: '2026-12-26',
      cells,
      lang: 'pl',
    });

    assert.equal(
      text,
      [
        '⚽ VeloGoal Siatka (26.12.2026) — 8/9',
        '🟩🟩🟩',
        '🟩⬜🟩',
        '🟩🟩🟩',
        'Zagraj: velogoal.vercel.app',
      ].join('\n')
    );

    assert.equal(getCompactPlayerSurname('Robert Lewandowski'), 'Lewandowski');
    assert.equal(getCompactPlayerSurname('Virgil van Dijk'), 'van Dijk');
    assert.equal(getCompactPlayerSurname('Neymar Jr.'), 'Neymar');
    assert.equal(getCompactPlayerSurname('Ángel Di María'), 'Di María');
  });

  it('filters already-used players out of sample answers when alternatives exist', () => {
    const board = generateFutbolGridBoard('2026-12-26:grid');
    const firstCellPool = board.cellCandidates[0];
    const firstId = firstCellPool[0].id;
    const samples = getSampleAnswersForCell(firstCellPool, new Set([firstId]), 2);
    assert.ok(samples.length >= 1);
    assert.ok(samples.every((p) => p.id !== firstId));
  });
});
