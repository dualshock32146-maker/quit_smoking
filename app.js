import { stats, vapeDays, DEFAULT_VAPE_PRICE, triggerCounts, splitTime, waveHeight, parseState, TRIGGERS, MILESTONES, URGE_MS } from './logic.js';
import { SIZE, KINDS, newBoard, pop } from './game.js';

const KEY = 'namimachi-v1';
const $ = (id) => document.getElementById(id);
const TIPS = [
  '鼻から4秒吸って、口から6秒で吐く。ゆっくり3回。',
  '冷たい水を、ひと口ずつ飲んでみましょう。',
  '立ち上がって、いまいる場所から離れてみましょう。',
  '歯をみがくか、ガムをかむのも効きます。',
  '肩をぐっと上げて、すとんと落とす。',
  '手を洗ってみましょう。冷たい水がおすすめです。',
  'あと少し。波はもう引きはじめています。',
];
const load = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let state = parseState(load());
let recordType = null, toastTimer;

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  // 開いているダイアログより前面に出すため、毎回出し直す
  if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidePopover?.(), 3500);
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { toast('保存できませんでした。ブラウザの設定や空き容量を確認してください。'); }
  render();
}

function setClock(ms) {
  const t = splitTime(ms), c = $('clock');
  c.replaceChildren();
  const parts = t.d ? [[t.d, '日'], [t.h, '時間'], [t.m, '分']] : t.h ? [[t.h, '時間'], [t.m, '分']] : [[t.m, '分']];
  for (const [n, u] of parts) c.append(el('b', n), u);
}

function renderNumbers() {
  if (!state) return;
  const s = stats(state, Date.now());
  $('heroLabel').textContent = !s.started ? '紙タバコをやめるまで' : s.smoked ? '最後の紙タバコから' : '紙タバコを吸わずにいる時間';
  setClock(s.started ? s.sinceMs : s.untilMs);
  $('heroSub').textContent = !s.started ? '始まる前でも、「吸いたい」で練習できます。' : s.smoked ? `${s.totalDays}日のうち、${s.freeDays}日は紙タバコを吸いませんでした。` : `今日で${s.totalDays}日目です。`;
  $('saved').textContent = `${s.saved.toLocaleString('ja-JP')}円`;
  $('avoided').textContent = `${s.avoided.toLocaleString('ja-JP')}本`;
  $('beaten').textContent = `${s.urgesBeaten}回`;
  $('bodySection').hidden = !s.started;
  const next = MILESTONES.findIndex((m) => s.cleanMs < m.ms);
  $('milestones').replaceChildren(...MILESTONES.map((m, i) => {
    const li = el('li');
    li.append(el('b', m.when), el('span', m.text));
    if (s.cleanMs >= m.ms) li.className = 'done';
    if (i === next) {
      const p = el('progress'); p.max = m.ms; p.value = s.cleanMs; p.setAttribute('aria-label', `${m.when}までの進み具合`); li.append(p);
    }
    return li;
  }));
  $('vapeSection').hidden = !state.logs.some((l) => l.type === 'vape');
  const v = splitTime(s.sinceVapeMs ?? 0);
  $('vapeSince').textContent = s.sinceVapeMs == null ? '' : `最後に使ってから ${v.d ? `${v.d}日` : ''}${v.d || v.h ? `${v.h}時間` : ''}${v.m}分`;
  const days = vapeDays(state.logs, Date.now()), most = Math.max(1, ...days.map((d) => d.n));
  $('vapeDays').replaceChildren(...days.map((d, i) => bar(i ? new Date(d.t).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' }) : '今日', d.n, most)));
}

function bar(name, n, max) {
  const li = el('li'), p = el('progress');
  p.max = max; p.value = n; p.setAttribute('aria-hidden', 'true');
  li.append(el('span', name), p, el('span', `${n}回`));
  return li;
}

function render() {
  $('home').hidden = !state;
  if (!state) return;
  $('reason').textContent = $('urgeReason').textContent = state.cfg.reason;
  renderNumbers();
  const counts = triggerCounts(state.logs);
  $('noTriggers').hidden = counts.length > 0;
  $('triggers').replaceChildren(...counts.map(({ name, n }) => bar(name, n, counts[0].n)));
  const recent = [...state.logs].sort((a, b) => b.t - a.t).slice(0, 10);
  $('logs').replaceChildren(...recent.map((log) => {
    const li = el('li'), d = el('div', { urge: '波を越えた', smoke: `紙タバコを${log.count}本`, vape: `加熱式・電子タバコを${log.count}回` }[log.type]), del = el('button', '消す', 'text');
    const when = new Date(log.t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    d.append(el('small', log.trigger ? `${when}　${log.trigger}` : when));
    del.setAttribute('aria-label', `${when}の記録を消す`);
    del.onclick = () => { if (confirm('この記録を消しますか？')) { state.logs = state.logs.filter((l) => l !== log); save(); } };
    li.append(d, del);
    return li;
  }));
}

// --- 吸いたい波のタイマー（開始時刻を保存し、画面を閉じても続きから） ---
const still = matchMedia('(prefers-reduced-motion: reduce)');
let lastTip = -1, running = false;
function openUrge() {
  if (!state.urgeStart) { state.urgeStart = Date.now(); save(); }
  lastTip = -1;
  if (!$('urge').open) $('urge').showModal();
  if (!running) { running = true; requestAnimationFrame(tick); }
}
function closeUrge() { setPlaying(false); state.urgeStart = null; save(); $('urge').close(); }
function tick(ts) {
  if (!$('urge').open) { running = false; return; }
  const p = Math.min(1, Math.max(0, (Date.now() - state.urgeStart) / URGE_MS));
  const left = Math.ceil((URGE_MS * (1 - p)) / 1000);
  const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  if ($('timer').textContent !== text) $('timer').textContent = text;
  const tip = p >= 1 ? TIPS.length : Math.floor(p * TIPS.length);
  if (tip !== lastTip) {
    lastTip = tip;
    $('urgeTitle').textContent = p >= 1 ? '5分たちました' : '波が引くまで、あと';
    $('tip').textContent = TIPS[tip] ?? 'よく待ちました。まだつらければ、このまま続けて大丈夫です。';
  }
  drawWave(p, still.matches ? 0 : ts / 1000);
  requestAnimationFrame(tick);
}
function drawWave(p, t) {
  const c = $('wave'), r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const g = c.getContext('2d'), css = getComputedStyle(document.documentElement);
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, w, h);
  g.fillStyle = css.getPropertyValue('--sea2');
  const level = h * (1 - 0.52 * waveHeight(p)), amp = 5 + 12 * waveHeight(p);
  for (const [k, sp, off, a] of [[1.1, 0.5, 0, 0.35], [0.8, 0.8, 14, 0.45], [1.4, 0.65, 30, 0.8]]) {
    g.globalAlpha = a;
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, level + off + Math.sin((x / w) * 6.28 * k + t * sp + off) * amp);
    g.lineTo(w + 8, h); g.fill();
  }
}

// --- かたち集め（気をまぎらわすゲーム。結果は保存しない） ---
const SHAPES = [
  'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z',
  'M12 1.5l3.2 6.9 7.5.9-5.6 5.1 1.5 7.4-6.6-3.7-6.6 3.7 1.5-7.4L1.3 9.3l7.5-.9z',
  'M12 1.5C15 7 20 10.5 20 15a8 7.5 0 0 1-16 0C4 10.5 9 7 12 1.5z',
  'M12 1l9.5 11L12 23 2.5 12z',
];
let board = null, collected = 0;
function paintBoard() {
  [...$('board').children].forEach((b, i) => {
    const k = board[i], path = b.querySelector('path');
    path.setAttribute('d', SHAPES[k]); path.setAttribute('class', `k${k}`);
    b.setAttribute('aria-label', `${Math.floor(i / SIZE) + 1}段目 ${(i % SIZE) + 1}列目 ${KINDS[k]}`);
  });
  $('gameCount').textContent = `${collected}個`;
}
function tapPiece(i) {
  const b = $('board').children[i], r = pop(board, i);
  if (!r) {
    if (!still.matches) b.animate({ transform: ['none', 'translateX(-4px)', 'translateX(4px)', 'none'] }, 180);
    return;
  }
  board = r.board; collected += r.count;
  paintBoard();
  if (still.matches) return;
  const step = b.offsetHeight + 4;
  r.falls.forEach((n, k) => {
    if (n) $('board').children[k].animate({ transform: [`translateY(${-n * step}px)`, 'none'] }, { duration: 160 + n * 45, easing: 'cubic-bezier(.3,0,.4,1)' });
  });
}
$('board').append(...Array.from({ length: SIZE * SIZE }, (_, i) => {
  const b = el('button'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  b.type = 'button';
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
  b.append(svg); b.onclick = () => tapPiece(i);
  return b;
}));
function setPlaying(on) {
  $('urge').classList.toggle('playing', on);
  $('game').hidden = $('endGame').hidden = !on;
  if (on) { board = newBoard(); collected = 0; paintBoard(); }
  $('urge').scrollTop = 0;
}
$('playGame').onclick = () => { setPlaying(true); $('board').firstChild.focus({ preventScroll: true }); };
$('endGame').onclick = () => { setPlaying(false); $('playGame').focus({ preventScroll: true }); };

// --- 記録 ---
function openRecord(type) {
  recordType = type;
  $('recordForm').reset();
  $('recordTitle').textContent = { urge: '波をひとつ越えました', smoke: 'また、ここから', vape: '加熱式・電子タバコの記録' }[type];
  $('countLabel').textContent = type === 'vape' ? '使った回数（加熱式は1本で1回）' : '吸った本数';
  $('recordText').textContent = {
    urge: '場面を残しておくと、次の波に備えられます。',
    smoke: 'これまでの日数やお金は消えません。正直に記録できたことも前進です。',
    vape: '紙タバコを吸わずにいる時間は、そのまま続きます。',
  }[type];
  $('countField').hidden = type === 'urge';
  $('record').showModal();
}
$('chips').append(...TRIGGERS.map((name) => {
  const l = el('label'), i = el('input');
  i.type = 'radio'; i.name = 'trigger'; i.value = name;
  l.append(i, el('span', name));
  return l;
}));
$('recordForm').onsubmit = (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  state.logs.push({ t: Date.now(), type: recordType, trigger: f.get('trigger'), ...(recordType !== 'urge' && { count: Number(f.get('count')) }) });
  save(); $('record').close(); toast('記録しました');
};
$('closeRecord').onclick = () => $('record').close();
$('openSmoke').onclick = () => openRecord('smoke');
$('openVape').onclick = () => openRecord('vape');
$('startUrge').onclick = openUrge;
$('beat').onclick = () => { closeUrge(); openRecord('urge'); };
$('gaveIn').onclick = () => { closeUrge(); openRecord('smoke'); };
$('vapeInstead').onclick = () => { closeUrge(); openRecord('vape'); };
$('cancelUrge').onclick = closeUrge;
$('urge').oncancel = (e) => { e.preventDefault(); closeUrge(); };
$('share').onclick = async () => {
  const text = 'いま、たばこを吸いたいのを我慢してる。ちょっと話せる？';
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('メッセージをコピーしました。友だちに送ってください。'); }
  } catch (e) { if (e.name !== 'AbortError') toast('共有できませんでした。電話やLINEで直接連絡してみてください。'); }
};

// --- 設定とデータ ---
const localInput = (t) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); };
function openSettings() {
  const f = $('settingsForm').elements, c = state?.cfg ?? { quitAt: Date.now(), perDay: 20, packPrice: 600, packSize: 20, vapePrice: DEFAULT_VAPE_PRICE, reason: '' };
  for (const k of ['perDay', 'packPrice', 'packSize', 'vapePrice', 'reason']) f[k].value = c[k];
  f.quitAt.value = localInput(c.quitAt);
  $('settingsTitle').textContent = state ? '設定' : 'なみまちへようこそ';
  $('settingsText').hidden = !!state;
  $('closeSettings').hidden = $('exportData').hidden = $('wipe').hidden = !state;
  $('saveSettings').textContent = state ? '保存する' : 'はじめる';
  if (!$('settings').open) $('settings').showModal();
}
$('settingsForm').onsubmit = (e) => {
  e.preventDefault();
  const f = e.target.elements, first = !state;
  const cfg = { quitAt: new Date(f.quitAt.value).getTime(), perDay: +f.perDay.value, packPrice: +f.packPrice.value, packSize: +f.packSize.value, vapePrice: +f.vapePrice.value, reason: f.reason.value.trim() };
  state = { logs: [], urgeStart: null, ...state, cfg };
  $('settings').close(); save();
  if (first) navigator.storage?.persist?.().catch(() => {});
};
$('settings').oncancel = (e) => { if (!state) e.preventDefault(); };
// ブラウザによってはEscの連打でcancelを止められないため、未設定なら開き直す
$('settings').onclose = () => { if (!state) openSettings(); };
$('openSettings').onclick = openSettings;
$('closeSettings').onclick = () => $('settings').close();
$('exportData').onclick = () => {
  const a = el('a'), url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
  a.href = url; a.download = `namimachi-${localInput(Date.now()).slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
$('importData').onclick = () => $('importFile').click();
$('importFile').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const next = parseState(await file.text());
  e.target.value = '';
  if (!next) return toast('このファイルは読み込めません。なみまちのバックアップを選んでください。');
  if (state && !confirm('いまの記録を、バックアップの内容に置きかえますか？')) return;
  state = { ...next, urgeStart: null }; $('settings').close(); save(); toast('バックアップから戻しました');
};
$('wipe').onclick = () => {
  if (!confirm('設定と記録をすべて消しますか？ 元には戻せません。')) return;
  localStorage.removeItem(KEY); state = null; render(); openSettings();
};

render();
if (!state) openSettings(); else if (state.urgeStart) openUrge();
setInterval(renderNumbers, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderNumbers(); });
// 別タブでの変更を取り込み、古い内容で上書きしない
addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) location.reload(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
