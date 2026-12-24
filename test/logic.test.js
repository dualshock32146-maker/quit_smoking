import test from 'node:test';
import assert from 'node:assert/strict';
import { stats, triggerCounts, splitTime, waveHeight, parseState, DAY, HOUR } from '../logic.js';

const quitAt = new Date(2026, 0, 1, 9).getTime();
const cfg = { quitAt, perDay: 20, packPrice: 600, packSize: 20, reason: '' };
const smoke = (t, count = 1) => ({ t, type: 'smoke', count, trigger: 'お酒' });

test('10日吸わなければ200本・6000円', () => {
  const s = stats({ cfg, logs: [] }, quitAt + 10 * DAY);
  assert.deepEqual([s.avoided, s.saved, s.totalDays, s.freeDays], [200, 6000, 11, 11]);
});
test('1本吸っても積み上げは残る', () => {
  const s = stats({ cfg, logs: [smoke(quitAt + 5 * DAY), smoke(quitAt + 5 * DAY + HOUR)] }, quitAt + 10 * DAY);
  assert.deepEqual([s.avoided, s.saved, s.freeDays], [198, 5940, 10]);
  assert.equal(s.sinceMs, 5 * DAY - HOUR);
});
test('開始前はカウントダウンだけ', () => {
  const s = stats({ cfg, logs: [smoke(quitAt - DAY)] }, quitAt - HOUR);
  assert.deepEqual([s.started, s.avoided, s.saved, s.totalDays, s.freeDays, s.untilMs], [false, 0, 0, 0, 0, HOUR]);
});
test('節約額はマイナスにならない', () => {
  assert.equal(stats({ cfg, logs: [smoke(quitAt, 50)] }, quitAt + HOUR).saved, 0);
});
test('場面は多い順', () => {
  assert.deepEqual(triggerCounts([{ trigger: '食後' }, { trigger: 'お酒' }, { trigger: 'お酒' }, {}]), [{ name: 'お酒', n: 2 }, { name: '食後', n: 1 }]);
});
test('時間の分解', () => assert.deepEqual(splitTime(DAY + 2 * HOUR + 59e3), { d: 1, h: 2, m: 0 }));
test('波は山を越えて引く', () => {
  assert.ok(waveHeight(0) < waveHeight(0.25) && waveHeight(1) < 0.1);
});
test('壊れたデータは受け付けない', () => {
  for (const x of ['{', 'null', '{}', JSON.stringify({ cfg: { ...cfg, packSize: 0 }, logs: [] }), JSON.stringify({ cfg, logs: [{ t: 1, type: 'x' }] })]) assert.equal(parseState(x), null);
  assert.deepEqual(parseState(JSON.stringify({ cfg, logs: [smoke(quitAt)] })).logs, [smoke(quitAt)]);
});
