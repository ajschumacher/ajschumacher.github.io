// Small, fast seeded PRNG (mulberry32) + helpers.

export function makeRng(seed = (Math.random() * 2 ** 32) >>> 0) {
  let a = seed >>> 0;
  const rng = function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.seed = seed;
  return rng;
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function shuffle(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

export function pick(arr, rng = Math.random) { return arr[Math.floor(rng() * arr.length)]; }

// Weighted pick from an object {key: weight} or array of [item, weight]
export function weightedPick(entries, rng = Math.random) {
  const list = Array.isArray(entries) ? entries : Object.entries(entries);
  let total = 0;
  for (const [, w] of list) total += Math.max(0, w);
  if (total <= 0) return list[Math.floor(rng() * list.length)][0];
  let r = rng() * total;
  for (const [k, w] of list) { r -= Math.max(0, w); if (r <= 0) return k; }
  return list[list.length - 1][0];
}

export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const sigmoid = (x) => 1 / (1 + Math.exp(-x));
