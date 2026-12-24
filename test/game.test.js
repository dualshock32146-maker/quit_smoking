import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, KINDS, group, hasMove, newBoard, pop } from '../game.js';

const checker = Array.from({ length: SIZE * SIZE }, (_, i) => ((i % SIZE) + Math.floor(i / SIZE)) % 2);
function rngOf(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

test('行の端と次の行の先頭はつながらない', () => {
  const b = [...checker]; b[SIZE - 1] = b[SIZE] = 3;
  assert.deepEqual(group(b, SIZE - 1), [SIZE - 1]);
});
test('ひとつだけでは消えない', () => assert.equal(pop(checker, 0), null));
test('消えた分だけ上のかけらが落ちる', () => {
  const b = [...checker], bottom = SIZE * (SIZE - 1);
  b[bottom] = b[bottom - SIZE] = 3;
  const r = pop(b, bottom, () => 0.5);
  assert.equal(r.count, 2);
  assert.equal(r.board[bottom], b[bottom - 2 * SIZE]);
  assert.deepEqual([r.falls[bottom], r.falls[0], r.falls[1]], [2, 2, 0]);
});
test('同じ形しか補充されなくても、交互でも手詰まりにならない', () => {
  let n = 0;
  assert.ok(hasMove(newBoard(() => (checker[n++] ? 0.3 : 0))));
});
test('長く遊んでも盤面は壊れず、必ず次の手がある', () => {
  const rng = rngOf(42);
  let b = newBoard(rng);
  for (let t = 0; t < 3000; t++) {
    const i = b.findIndex((_, k) => group(b, k).length > 1);
    assert.ok(i >= 0);
    b = pop(b, i, rng).board;
    assert.ok(b.length === SIZE * SIZE && b.every((k) => k >= 0 && k < KINDS.length));
  }
});
