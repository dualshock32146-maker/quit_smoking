// 画面に依存しない計算。ブラウザと node --test の両方から読み込む。
export const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const URGE_MS = 5 * MIN;
export const TRIGGERS = ['食後', 'お酒', '仕事の合間', 'ストレス', '手持ちぶさた', '喫煙者といた', '起きてすぐ', 'その他'];

// WHO "Health benefits of smoking cessation" に基づく一般的な目安
export const MILESTONES = [
  { ms: 20 * MIN, when: '20分', text: '心拍数と血圧が下がりはじめる' },
  { ms: 12 * HOUR, when: '12時間', text: '血液中の一酸化炭素が正常な値に下がる' },
  { ms: 14 * DAY, when: '2週間', text: '2〜12週間で、血のめぐりと肺の働きがよくなる' },
  { ms: 30 * DAY, when: '1か月', text: '1〜9か月で、せきや息切れが減っていく' },
  { ms: 365 * DAY, when: '1年', text: '心臓病のリスクが、吸い続けた場合の約半分になる' },
];

const dayKey = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

export function stats({ cfg, logs }, now) {
  const smokes = logs.filter((l) => l.type === 'smoke' && l.t >= cfg.quitAt && l.t <= now);
  const started = now >= cfg.quitAt;
  const smoked = smokes.reduce((n, l) => n + l.count, 0);
  const lastSmoke = smokes.reduce((m, l) => Math.max(m, l.t), cfg.quitAt);
  const expected = started ? ((now - cfg.quitAt) / DAY) * cfg.perDay : 0;
  const avoided = Math.max(0, Math.floor(expected - smoked));
  // 夏時間のある地域でも日数がずれないよう丸める
  const totalDays = started ? Math.round((dayKey(now) - dayKey(cfg.quitAt)) / DAY) + 1 : 0;
  const smokeDays = new Set(smokes.map((l) => dayKey(l.t))).size;
  return {
    started, smoked, avoided, totalDays,
    freeDays: totalDays - smokeDays,
    sinceMs: Math.max(0, now - lastSmoke),
    untilMs: Math.max(0, cfg.quitAt - now),
    saved: Math.floor((avoided * cfg.packPrice) / cfg.packSize),
    urgesBeaten: logs.filter((l) => l.type === 'urge').length,
  };
}

export function triggerCounts(logs) {
  const m = new Map();
  for (const l of logs) if (l.trigger) m.set(l.trigger, (m.get(l.trigger) || 0) + 1);
  return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
}

export function splitTime(ms) {
  const m = Math.floor(ms / MIN);
  return { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), m: m % 60 };
}

// 波の高さ 0..1。1分すぎに山が来て、5分でほぼ引く。
export function waveHeight(p) {
  const x = Math.min(1, Math.max(0, p));
  return x < 0.25 ? 0.6 + 0.4 * Math.sin((x / 0.25) * (Math.PI / 2)) : 0.08 + 0.92 * (1 + Math.cos(((x - 0.25) / 0.75) * Math.PI)) / 2;
}

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

// 保存データやバックアップを検証し、必要な項目だけ取り出す。不正なら null。
export function parseState(raw) {
  let s;
  try { s = JSON.parse(raw); } catch { return null; }
  const c = s?.cfg;
  if (!c || !num(c.quitAt, 0, 8e15) || !num(c.perDay, 1, 200) || !num(c.packPrice, 1, 100000) || !num(c.packSize, 1, 100)) return null;
  if (!Array.isArray(s.logs)) return null;
  const logs = [];
  for (const l of s.logs) {
    if (!l || !num(l.t, 0, 8e15) || !['urge', 'smoke'].includes(l.type)) return null;
    if (l.type === 'smoke' && !num(l.count, 1, 200)) return null;
    logs.push({ t: l.t, type: l.type, trigger: TRIGGERS.includes(l.trigger) ? l.trigger : null, ...(l.type === 'smoke' && { count: l.count }) });
  }
  return {
    cfg: { quitAt: c.quitAt, perDay: c.perDay, packPrice: c.packPrice, packSize: c.packSize, reason: String(c.reason ?? '').slice(0, 100) },
    logs,
    urgeStart: num(s.urgeStart, 0, 8e15) ? s.urgeStart : null,
  };
}
