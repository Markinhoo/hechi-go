import test from 'node:test';
import assert from 'node:assert/strict';
import { POTIONS } from '../../src/data/potions.js';
import { collectPotion, createPotionBoard, isCompleteTube, potionScore, pourPotion, startPotionSort } from '../../src/utils/potionSort.js';

const noShuffle = () => 0.999;

test('the eight card potions have distinct colors and every board starts with four of each', () => {
  assert.equal(POTIONS.length, 8);
  assert.equal(new Set(POTIONS.map(p => p.color)).size, 8);
  const game = startPotionSort(1000, noShuffle);
  assert.equal(game.endsAt, 61000);
  assert.equal(game.board.tubes.length, 6);
  for (const color of game.board.colors) assert.equal(game.board.tubes.flat().filter(value => value === color).length, 4);
  assert.throws(() => createPotionBoard(['a', 'b', 'c', 'c'], noShuffle));
});

test('liquid can be poured onto a different color whenever the target has space', () => {
  let game = startPotionSort(1000, noShuffle);
  game = pourPotion(game, 0, 4);
  const mixed = pourPotion(game, 1, 4);
  assert.notEqual(mixed, game);
  assert.deepEqual(mixed.board.tubes[4], [game.boards[0][1], game.boards[0][0]]);
  assert.equal(pourPotion(mixed, 1, 2), mixed);
});

test('full tubes can fill their cauldrons', () => {
  let game = startPotionSort(1000, noShuffle);
  const initial = game;
  assert.equal(pourPotion(game, 0, 1), game);
  assert.equal(collectPotion(game, 0, game.boards[0][0], 2000), game);
  for (const [from, to] of [[0,4],[1,5],[0,5],[1,4],[0,4],[1,5],[0,5],[1,4]]) game = pourPotion(game, from, to);
  assert.equal(game.moves, 8);
  assert.equal(isCompleteTube(game.board.tubes[4]), true);
  assert.equal(isCompleteTube(game.board.tubes[5]), true);
  game = collectPotion(game, 4, game.boards[0][1], 2000, noShuffle);
  game = collectPotion(game, 5, game.boards[0][0], 2000, noShuffle);
  assert.equal(game.completed, 2);
  assert.equal(game.board.tubes[4].length, 0);
  assert.ok(potionScore(game, 3000) > potionScore(initial, 3000));
});

test('both sets of four potions can be completed and scored', () => {
  let game = startPotionSort(1000, noShuffle);
  const solvePair = (first, second, emptyA, emptyB) => {
    for (const [from, to] of [
      [first,emptyA],[second,emptyB],[first,emptyB],[second,emptyA],
      [first,emptyA],[second,emptyB],[first,emptyB],[second,emptyA]
    ]) game = pourPotion(game, from, to);
    const colorA = game.board.tubes[emptyA][0];
    const colorB = game.board.tubes[emptyB][0];
    game = collectPotion(game, emptyA, colorA, 10000, noShuffle);
    game = collectPotion(game, emptyB, colorB, 10000, noShuffle);
  };
  for (let stage = 0; stage < 2; stage++) {
    solvePair(0, 1, 4, 5);
    solvePair(2, 3, 0, 1);
  }
  assert.equal(game.completed, 8);
  assert.equal(game.finishedAt, 10000);
  assert.equal(game.moves, 32);
  assert.equal(potionScore(game, 10000), 655);
});
