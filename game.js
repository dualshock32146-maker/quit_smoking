// 「かたち集め」の盤面の計算。同じ形が2つ以上つながったところを押すと消え、上から補充される。
export const SIZE = 6;
export const KINDS = ['丸', '星', 'しずく', 'ひし形'];
const pick = (rng) => Math.floor(rng() * KINDS.length);

export function group(board, i) {
  const seen = new Set([i]), stack = [i];
  while (stack.length) {
    const c = stack.pop(), x = c % SIZE;
    for (const n of [x > 0 && c - 1, x < SIZE - 1 && c + 1, c - SIZE, c + SIZE]) {
      if (n === false || n < 0 || n >= board.length || seen.has(n) || board[n] !== board[i]) continue;
      seen.add(n); stack.push(n);
    }
  }
  return [...seen];
}

export const hasMove = (board) => board.some((_, i) => group(board, i).length > 1);

export function newBoard(rng = Math.random) {
  const b = Array.from({ length: SIZE * SIZE }, () => pick(rng));
  // 手詰まりの盤面は作らない
  if (!hasMove(b)) b[1] = b[0];
  return b;
}

// 消せなければ null。falls は、各マスのかけらが何段落ちてきたか。
export function pop(board, i, rng = Math.random) {
  const gone = new Set(group(board, i));
  if (gone.size < 2) return null;
  const next = Array(board.length), falls = Array(board.length).fill(0);
  for (let x = 0; x < SIZE; x++) {
    let to = SIZE - 1;
    for (let y = SIZE - 1; y >= 0; y--) {
      const c = y * SIZE + x;
      if (gone.has(c)) continue;
      next[to * SIZE + x] = board[c]; falls[to * SIZE + x] = to - y; to--;
    }
    for (let y = to; y >= 0; y--) { next[y * SIZE + x] = pick(rng); falls[y * SIZE + x] = to + 1; }
  }
  if (!hasMove(next)) next[1] = next[0];
  return { board: next, falls, count: gone.size };
}
