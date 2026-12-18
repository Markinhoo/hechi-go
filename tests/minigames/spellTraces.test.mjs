import test from 'node:test';
import assert from 'node:assert/strict';
import { SPELL_TRACES, cardPoint, tracePoints } from '../../src/data/spellTraces.js';
import { efectosCartas } from '../../src/data/gameData.js';
import { followSpellPath } from '../../src/utils/spellTracePath.js';

test('named spell cards each have a distinct trace inside the play area', () => {
  assert.equal(SPELL_TRACES.length, 11);
  assert.equal(new Set(SPELL_TRACES.map(spell => spell.card)).size, SPELL_TRACES.length);
  for (const spell of SPELL_TRACES) {
    assert.equal(spell.name, efectosCartas[spell.card - 1].titulo);
    const points = tracePoints(spell.points.map(point => cardPoint(point, spell)), 9, spell.curve);
    assert.ok(points.length >= 20);
    assert.ok(points.every(([x, y]) => x >= 0 && x <= 320 && y >= 0 && y <= 320));
    for (let index = 1; index < points.length; index++)
      assert.ok(Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]) <= 12.01);
  }
});

test('tracing follows nearby points and rejects shortcuts across a glyph', () => {
  const points = tracePoints([[40, 250], [40, 80], [260, 80], [260, 250]]);
  const first = followSpellPath(points, 0, points[0], [40, 180]);
  assert.equal(first.offRoute, false);
  assert.ok(first.progress > 0);
  const shortcut = followSpellPath(points, 0, points[0], points.at(-1));
  assert.equal(shortcut.offRoute, true);
  const deviation = followSpellPath(points, 0, points[0], [120, 250]);
  assert.equal(deviation.offRoute, true);
});
