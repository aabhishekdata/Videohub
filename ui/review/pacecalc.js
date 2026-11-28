// Pace tuner maths (pure, no imports; pacecalc.test.js runs it in node). Words are [start, end, text] in film time,
// sorted by midpoint. The draft under review was cut at its baseline rate: a preview multiplier m means
// new rate = baseline × m, new wpm ≈ draft wpm × m, new speech span ≈ draft span / m. Ranges in decisions.json are
// absolute overrides (the bridge rescales them per chapter); chapter keys are 0-based rate keys (String(n)).

export const PACE_TARGET = [160, 175];
export const MULT_MIN = 0.80, MULT_MAX = 1.40, MULT_STEP = 0.01;
export const RATE_MIN = 0.80, RATE_MAX = 1.60, RATE_WARN = 1.35;   // RATE_WARN: apple-v7 SKILL rule 25
export const RUSH_MARGIN = 8, RUSH_LOCAL = 25, WIN = 10, STEP = 1;
export const EPS = 0.0015;   // rate equality: JS and Python round .5 ties differently

export const r3 = x => Math.round(x * 1000) / 1000;
const num = x => typeof x === 'number' && Number.isFinite(x);
const mid = w => (w[0] + w[1]) / 2;

export function clampMult(m, rateNow = 1) {
  if (!num(m)) return 1;
  const rn = num(rateNow) && rateNow > 0 ? rateNow : 1;
  const lo = Math.max(MULT_MIN, RATE_MIN / rn), hi = Math.min(MULT_MAX, RATE_MAX / rn);
  return r3(Math.max(lo, Math.min(hi, m)));
}

// a number, an object or nothing → { default, chapters, ranges } (+ known: false when there was nothing)
export function normRate(r) {
  if (num(r)) return { default: r, chapters: {}, ranges: [] };
  if (!r || typeof r !== 'object' || Array.isArray(r)) return { default: 1, chapters: {}, ranges: [], known: false };
  const chapters = {};
  if (r.chapters && typeof r.chapters === 'object') for (const [k, v] of Object.entries(r.chapters)) if (/^\d+$/.test(k) && num(+v) && +v > 0) chapters[k] = +v;
  const ranges = Array.isArray(r.ranges) ? r.ranges.filter(x => x && typeof x.from === 'string' && typeof x.to === 'string' && num(+x.rate)).map(x => ({ from: x.from, to: x.to, rate: +x.rate })) : [];
  return { default: num(+r.default) && +r.default > 0 ? +r.default : 1, chapters, ranges };
}

export function normTarget(t) {
  if (Array.isArray(t) && t.length === 2 && num(+t[0]) && num(+t[1])) { const lo = +t[0], hi = +t[1]; if (lo >= 60 && lo < hi && hi <= 400) return [lo, hi]; }
  return PACE_TARGET.slice();
}

// project.json chapters [{n?, title, t0, t1?}] → sorted [{n, title, t0, t1}]; none → one synthetic "Whole film"
export function normChapters(list, dur, tail = 0) {
  const D = num(dur) && dur > 0 ? dur : 0, T = num(tail) && tail > 0 ? tail : 0;
  const src = (Array.isArray(list) ? list : []).filter(c => c && num(+c.t0)).map(c => ({ ...c, t0: +c.t0 })).sort((a, b) => a.t0 - b.t0);
  const out = [];
  src.forEach((c, i) => {
    const next = src[i + 1];
    let t1 = c.t1 != null && num(+c.t1) ? +c.t1 : next ? next.t0 : D - T;
    const t0 = Math.max(0, Math.min(D, c.t0)); t1 = Math.max(0, Math.min(D, t1));
    if (t1 > t0) out.push({ n: Number.isInteger(c.n) ? c.n : i, title: String(c.title ?? `Chapter ${i + 1}`), t0, t1 });
  });
  if (!out.length) out.push({ n: 0, title: 'Whole film', t0: 0, t1: Math.max(0.001, D - T), synthetic: true });
  return out;
}

// subtitle-like phrases [s, e, "a few words"] → words spread evenly over each phrase
export function wordsFromPhrases(phrases) {
  const out = [];
  for (const p of phrases || []) {
    if (!p || !num(+p[0]) || !num(+p[1])) continue;
    const ws = String(p[2] ?? '').split(/\s+/).filter(Boolean); if (!ws.length) continue;
    const s = +p[0], d = Math.max(0, +p[1] - s) / ws.length;
    ws.forEach((w, i) => out.push([s + i * d, s + (i + 1) * d, w]));
  }
  return out.sort((a, b) => mid(a) - mid(b));
}

export function speechSpan(words) {
  if (!words || !words.length) return null;
  let a = Infinity, b = -Infinity; for (const w of words) { if (w[0] < a) a = w[0]; if (w[1] > b) b = w[1]; }
  return [a, b];
}

// first index whose midpoint is ≥ t
function lowerBound(words, t) { let lo = 0, hi = words.length; while (lo < hi) { const m = (lo + hi) >> 1; if (mid(words[m]) < t) lo = m + 1; else hi = m; } return lo; }
export const countIn = (words, a, b) => b > a ? lowerBound(words, b) - lowerBound(words, a) : 0;

export function paceState(wpm, [lo, hi] = PACE_TARGET) {
  if (wpm == null || !Number.isFinite(wpm)) return null;
  if (wpm > hi + RUSH_MARGIN) return 'rushed';
  if (wpm > hi) return 'fast';
  if (wpm < lo) return 'slow';
  return 'ok';
}
const wpmOf = (n, sec) => sec < 3 || n < 5 ? null : n / (sec / 60);

export function chapterStats(words, chapters, target = PACE_TARGET) {
  const W = words || [];
  return chapters.map(c => {
    const i0 = lowerBound(W, c.t0), i1 = lowerBound(W, c.t1), n = Math.max(0, i1 - i0);
    let span = null, sec = 0;
    if (n) { let a = Infinity, b = -Infinity; for (let i = i0; i < i1; i++) { if (W[i][0] < a) a = W[i][0]; if (W[i][1] > b) b = W[i][1]; } span = [Math.max(c.t0, a), Math.min(c.t1, b)]; sec = Math.max(0, span[1] - span[0]); }
    const wpm = wpmOf(n, sec);
    return { n: c.n, title: c.title, t0: c.t0, t1: c.t1, span, sec, words: n, wpm, state: paceState(wpm, target) };
  });
}
export function filmStats(words, chapters, target = PACE_TARGET) {
  const S = chapterStats(words, chapters, target), n = S.reduce((s, c) => s + c.words, 0), sec = S.reduce((s, c) => s + c.sec, 0), wpm = wpmOf(n, sec);
  return { words: n, sec, wpm, state: paceState(wpm, target) };
}

// rolling wpm: per STEP s, the words whose midpoint is in [t − WIN/2, t + WIN/2), over the window's overlap with speech
export function rolling(words, dur) {
  const D = num(dur) && dur > 0 ? dur : 0, n = Math.floor(D / STEP) + 1, out = new Float32Array(n), sp = speechSpan(words);
  for (let i = 0; i < n; i++) {
    const t = i * STEP, a = t - WIN / 2, b = t + WIN / 2;
    if (!sp || t < sp[0] || t > sp[1]) { out[i] = NaN; continue; }
    const ov = Math.min(b, sp[1]) - Math.max(a, sp[0]);
    out[i] = ov < 3 ? NaN : countIn(words, a, b) * 60 / ov;
  }
  return { t0: 0, step: STEP, wpm: out };
}

export function chapterIndexAt(chapters, t) {
  const n = chapters?.length || 0; if (!n) return -1;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (chapters[m].t0 <= t) lo = m; else hi = m - 1; }
  return lo;
}
// state = { multiplier, mode: 'film' | 'chapters', chapters: { [rateKey]: m } }
const multOf = (state, n) => state.mode === 'chapters' && state.chapters && num(state.chapters[String(n)]) ? state.chapters[String(n)] : state.multiplier;
export function multAt(state, chapters) {
  if (state.mode !== 'chapters' || !chapters?.length) { const m = state.multiplier; return () => m; }
  const ms = chapters.map(c => multOf(state, c.n));
  return t => ms[chapterIndexAt(chapters, t)];
}

// stretches where the (previewed) local wpm is over hi + RUSH_LOCAL: gaps < 2 s merged, runs < 3 s dropped
export function rushedSpans(roll, [, hi] = PACE_TARGET, mAt = () => 1) {
  const runs = [], W = roll?.wpm || [], st = roll?.step || STEP, t0 = roll?.t0 || 0;
  let cur = null;
  for (let i = 0; i < W.length; i++) {
    const t = t0 + i * st, v = W[i], hot = Number.isFinite(v) && v * mAt(t) > hi + RUSH_LOCAL;
    if (hot) { if (cur) cur[1] = t + st; else cur = [t, t + st]; } else if (cur) { runs.push(cur); cur = null; }
  }
  if (cur) runs.push(cur);
  const merged = [];
  for (const r of runs) { const last = merged[merged.length - 1]; if (last && r[0] - last[1] < 2) last[1] = r[1]; else merged.push(r.slice()); }
  return merged.filter(r => r[1] - r[0] >= 3);
}

// film = { dur, words, target? } (filmStats + the video length); chStats = chapterStats(); baseline = normRate()
export function project(state, chapters, film, chStats, baseline) {
  const target = normTarget(film?.target), dur = film?.dur || 0, B = baseline || normRate(1);
  let covered = 0, coveredNew = 0, spanNew = 0, words = 0;
  const rows = chapters.map((c, i) => {
    const m = multOf(state, c.n), S = chStats?.[i] || {}, len = c.t1 - c.t0;
    covered += len; coveredNew += len / m; spanNew += (S.sec || 0) / m; words += S.words || 0;
    const rateNow = B.chapters[String(c.n)] ?? B.default, rateNew = r3(rateNow * m), wpmNew = S.wpm == null ? null : S.wpm * m;
    return { n: c.n, m, rateNow, rateNew, wpmNow: S.wpm ?? null, wpmNew, secNow: len, secNew: len / m, state: paceState(wpmNew, target), rateWarn: rateNew > RATE_WARN + 1e-9 };
  });
  const lenNew = dur - covered + coveredNew, wpmNew = wpmOf(words, spanNew);
  return { chapters: rows, lenNow: dur, lenNew, deltaSec: lenNew - dur, wpmNew, filmState: paceState(wpmNew, target) };
}

// the decisions.json rate this choice gives (informational; vh_bridge.py pace recomputes it)
export function resultRate(baseline, state) {   // (a 3rd chapters argument is accepted and unused)
  const B = normRate(baseline), m = state.multiplier, def = r3(B.default * m), chapters = {};
  const keys = new Set([...Object.keys(B.chapters), ...(state.mode === 'chapters' ? Object.keys(state.chapters || {}) : [])]);
  for (const k of [...keys].sort((a, b) => a - b)) {
    const v = r3((B.chapters[k] ?? B.default) * multOf(state, k));
    if (Math.abs(v - def) > EPS) chapters[k] = v;
  }
  const rate = { default: def, chapters };
  if (!B.ranges.length) return { rate, rangesByBridge: false };
  const differ = state.mode === 'chapters' && Object.values(state.chapters || {}).some(x => Math.abs(x - m) > 1e-9);
  if (!differ) { rate.ranges = B.ranges.map(r => ({ ...r, rate: r3(r.rate * m) })); return { rate, rangesByBridge: false }; }
  return { rate, rangesByBridge: true };
}

export function sameRate(a, b) {
  if (!a || !b) return false;
  const A = normRate(a), B = normRate(b);
  if (Math.abs(A.default - B.default) > EPS) return false;
  for (const k of new Set([...Object.keys(A.chapters), ...Object.keys(B.chapters)])) if (Math.abs((A.chapters[k] ?? A.default) - (B.chapters[k] ?? B.default)) > EPS) return false;
  return true;
}

// a saved choice that changes nothing (x1.00, no chapter that differs)
export function isIdentityPace(p) {
  if (!p || typeof p !== 'object') return true;
  const m = +p.multiplier;
  if (!num(m) || Math.abs(m - 1) > 1e-9) return false;
  return !(p.mode === 'chapters' && Object.values(p.chapters || {}).some(x => num(+x) && Math.abs(+x - m) > 1e-9));
}

// none · applied (this draft was cut with it) · pending (saved on this cut, not applied yet) · stale (saved on an older cut).
// An identity save is 'none' (nothing to apply). A save made on an unknown baseline rate is never 'applied' or 'stale'
// by rate comparison: the bridge applies its multiplier to decisions.json's current rate, so it stays 'pending'.
export function paceStatus(saved, baseline, applied) {
  if (!saved) return 'none';
  if (applied?.saved && applied.saved === saved.saved) return 'applied';
  if (isIdentityPace(saved)) return 'none';
  if (saved.baselineUnknown) return 'pending';
  if (sameRate(saved.result, baseline)) return 'applied';
  if (sameRate(saved.baseline, baseline)) return 'pending';
  return 'stale';
}

// the playbackRate to write: speed select × pace, or the forward shuttle × pace; reverse (seeks) writes nothing
export function composeRate({ speed = 1, paceF = 1, shuttle = 0 }) {
  if (shuttle > 0) return shuttle * paceF;
  if (shuttle < 0) return null;
  return speed * paceF;
}

export const fmtLen = s => { s = Math.max(0, Math.round(+s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = s % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + ':' + String(r).padStart(2, '0'); };
const fx = x => (+x).toFixed(2);

// "Copy for Claude": one paragraph an agent can act on
export function paceSummaryText({ title, saved, state, baseline, result, rangesByBridge, chapters, proj, film, rushed, target, skill = '<skill>' }) {
  const parts = [`x${fx(state.multiplier)} whole film`];
  if (state.mode === 'chapters') for (const c of chapters) { const m = state.chapters?.[String(c.n)]; if (num(m) && Math.abs(m - state.multiplier) > 1e-9) parts.push(`chapter ${c.n + 1} x${fx(m)}`); }
  const when = saved?.saved ? `saved ${String(saved.saved).slice(0, 10)}` : 'not saved yet';
  const T = normTarget(target), wNow = film?.wpm != null ? Math.round(film.wpm) : '-', wNew = proj?.wpmNew != null ? Math.round(proj.wpmNew) : '-';
  const rush = rushed?.length ? ` Rushed: ${rushed.map(([a, b]) => `${fmtLen(a)}-${fmtLen(b)}`).join(', ')}.` : '';
  return `${saved ? '' : 'Save first in the Pace tab; '}Pace chosen in VideoHub for "${title}" (${when}): ${parts.join('; ')}. Draft rate ${fx(normRate(baseline).default)} -> decisions.json "rate": ${JSON.stringify(result)}${rangesByBridge ? ', ranges: scaled per chapter by the bridge' : ''}. `
    + `Predicted ~${fmtLen(proj?.lenNow)} -> ~${fmtLen(proj?.lenNew)}, ${wNow} -> ${wNew} wpm (target ${T[0]}-${T[1]}).${rush} `
    + `Apply: python ${skill}/scripts/vh_bridge.py pace (dry run), then --apply, then re-cut per SKILL.md rule 44.`;
}
