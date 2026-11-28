import test from 'node:test';
import assert from 'node:assert/strict';
import { normRate, normTarget, normChapters, wordsFromPhrases, speechSpan, countIn, chapterStats, filmStats, paceState, rolling, multAt, chapterIndexAt, rushedSpans, project, resultRate, sameRate, paceStatus, isIdentityPace, composeRate, clampMult, paceSummaryText, EPS } from './pacecalc.js';

const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
// n words evenly over [t0, t0 + sec)
const evenWords = (t0, sec, n) => Array.from({ length: n }, (_, i) => { const d = sec / n, s = t0 + i * d; return [s, s + d * 0.8, 'w']; });

test('normRate / normTarget', () => {
  assert.deepEqual(normRate(1.2), { default: 1.2, chapters: {}, ranges: [] });
  assert.equal(normRate(undefined).known, false);
  assert.equal(normRate(undefined).default, 1);
  assert.equal(normRate({ chapters: { '1': 1.1 } }).default, 1);
  assert.deepEqual(normRate({ default: 1.3, chapters: { '2': 1.1, x: 2 }, ranges: [{ from: 'l1', to: 'l2', rate: 1.2 }, { from: 3 }] }), { default: 1.3, chapters: { '2': 1.1 }, ranges: [{ from: 'l1', to: 'l2', rate: 1.2 }] });
  assert.deepEqual(normTarget([150, 170]), [150, 170]);
  assert.deepEqual(normTarget([170, 150]), [160, 175]);
  assert.deepEqual(normTarget([20, 50]), [160, 175]);
  assert.deepEqual(normTarget(null), [160, 175]);
});

test('normChapters: sorts, fills t1, n = index, tail only for a missing last t1, drops bad ones', () => {
  const C = normChapters([{ title: 'B', t0: 40 }, { title: 'A', t0: 0 }, { title: 'C', t0: 80 }], 120, 12);
  assert.deepEqual(C.map(c => [c.n, c.title, c.t0, c.t1]), [[0, 'A', 0, 40], [1, 'B', 40, 80], [2, 'C', 80, 108]]);
  const D = normChapters([{ title: 'A', t0: 0, t1: 50 }, { title: 'B', t0: 50, t1: 120 }], 120, 12);
  assert.equal(D[1].t1, 120);   // given t1: no tail
  const E = normChapters([{ title: 'bad', t0: 30, t1: 20 }, { title: 'A', t0: 0, t1: 30 }, { title: 'x', t0: 'no' }, { n: 5, title: 'Z', t0: 30, t1: 200 }], 100);
  assert.deepEqual(E.map(c => [c.n, c.t0, c.t1]), [[0, 0, 30], [5, 30, 100]]);
  const W = normChapters([], 90);
  assert.equal(W.length, 1); assert.equal(W[0].title, 'Whole film'); assert.equal(W[0].n, 0); assert.ok(W[0].synthetic);
});

test('wordsFromPhrases / speechSpan / countIn', () => {
  const W = wordsFromPhrases([[0, 3, 'a b c']]);
  assert.deepEqual(W.map(w => (w[0] + w[1]) / 2), [0.5, 1.5, 2.5]);
  assert.deepEqual(speechSpan(W), [0, 3]);
  assert.equal(speechSpan([]), null);
  assert.equal(countIn(W, 0, 1.5), 1); assert.equal(countIn(W, 0, 1.51), 2); assert.equal(countIn(W, 1.5, 3), 2);
});

test('chapterStats / filmStats: 140 / 260 / 220 wpm → slow / rushed / rushed; few words → null', () => {
  const words = [...evenWords(0, 40, 140 * 40 / 60), ...evenWords(40, 40, Math.round(260 * 40 / 60)), ...evenWords(80, 40, Math.round(220 * 40 / 60))];
  const C = normChapters([{ title: 'a', t0: 0 }, { title: 'b', t0: 40 }, { title: 'c', t0: 80 }], 120);
  const S = chapterStats(words, C, [160, 175]);
  assert.deepEqual(S.map(s => s.state), ['slow', 'rushed', 'rushed']);
  assert.ok(Math.abs(S[0].wpm - 140) < 5, S[0].wpm);
  const F = filmStats(words, C, [160, 175]);
  assert.equal(F.words, S.reduce((s, c) => s + c.words, 0)); assert.ok(F.wpm > 180 && F.wpm < 215);
  const two = chapterStats([[1, 1.3, 'x'], [2, 2.3, 'y']], [{ n: 0, title: 't', t0: 0, t1: 10 }]);
  assert.equal(two[0].wpm, null); assert.equal(two[0].state, null);
  assert.equal(paceState(178, [160, 175]), 'fast'); assert.equal(paceState(184, [160, 175]), 'rushed'); assert.equal(paceState(170, [160, 175]), 'ok'); assert.equal(paceState(null), null);
});

test('project: length and wpm at a multiplier', () => {
  const C = [{ n: 0, title: 'a', t0: 0, t1: 50 }, { n: 1, title: 'b', t0: 50, t1: 108 }];
  const words = evenWords(0, 108, 300), S = chapterStats(words, C), F = { ...filmStats(words, C), dur: 120 };
  const P = project({ multiplier: 1.1, mode: 'film', chapters: {} }, C, F, S, normRate(1.1));
  assert.ok(near(P.lenNew, 12 + 108 / 1.1)); assert.ok(near(P.deltaSec, P.lenNew - 120));
  assert.ok(near(P.wpmNew, F.wpm * 1.1, 1e-6));
  assert.equal(P.chapters[0].rateNew, 1.21);
  const Q = project({ multiplier: 1.1, mode: 'chapters', chapters: { '1': 0.95 } }, C, F, S, normRate(1.1));
  assert.ok(near(Q.lenNew, 12 + 50 / 1.1 + 58 / 0.95));
  assert.equal(Q.chapters[1].m, 0.95); assert.equal(Q.chapters[1].rateNew, 1.045); assert.equal(Q.chapters[0].rateNew, 1.21);
  assert.equal(project({ multiplier: 1.4, mode: 'film', chapters: {} }, C, F, S, normRate(1.1)).chapters[0].rateWarn, true);
});

test('resultRate', () => {
  assert.deepEqual(resultRate(1.1, { multiplier: 1.05, mode: 'film', chapters: {} }), { rate: { default: 1.155, chapters: {} }, rangesByBridge: false });
  assert.deepEqual(resultRate(1.1, { multiplier: 1.1, mode: 'chapters', chapters: { '1': 0.95 } }).rate.chapters, { '1': 1.045 });
  // the chapter falls back to the OLD default when it has its own multiplier but no baseline entry; baseline entries are scaled
  assert.deepEqual(resultRate({ default: 1.1, chapters: { '2': 1.2 } }, { multiplier: 1.1, mode: 'film', chapters: {} }).rate, { default: 1.21, chapters: { '2': 1.32 } });
  const R = resultRate({ default: 1.32, ranges: [{ from: 'l0100', to: 'l0140', rate: 1.27 }] }, { multiplier: 1.05, mode: 'film', chapters: {} });
  assert.ok(Math.abs(R.rate.ranges[0].rate - 1.334) <= EPS); assert.equal(R.rangesByBridge, false);
  const B = resultRate({ default: 1.32, ranges: [{ from: 'l1', to: 'l2', rate: 1.27 }] }, { multiplier: 1.05, mode: 'chapters', chapters: { '1': 0.9 } });
  assert.equal(B.rangesByBridge, true); assert.ok(!('ranges' in B.rate));
  // a chapter landing on the new default is dropped
  assert.deepEqual(resultRate({ default: 1.1, chapters: { '1': 1 } }, { multiplier: 1, mode: 'chapters', chapters: { '1': 1.1 } }).rate.chapters, {});
});

test('clampMult', () => {
  assert.equal(clampMult(2), 1.4); assert.equal(clampMult('x'), 1); assert.equal(clampMult(NaN), 1);
  assert.equal(clampMult(1.4, 1.32), 1.212); assert.equal(clampMult(0.5), 0.8); assert.equal(clampMult(1.0549), 1.055);
});

test('rolling: uniform 3 words/s ≈ 180 with no edge dip; NaN outside speech', () => {
  const words = evenWords(10, 60, 180), R = rolling(words, 100);
  assert.equal(R.wpm.length, 101); assert.equal(R.step, 1);
  for (const t of [11, 15, 40, 65, 69]) assert.ok(Math.abs(R.wpm[t] - 180) < 12, `${t}: ${R.wpm[t]}`);
  assert.ok(Number.isNaN(R.wpm[5])); assert.ok(Number.isNaN(R.wpm[90]));
});

test('rushedSpans: drops a short run, merges close runs, follows mAt', () => {
  const W = new Float32Array(40).fill(150);
  for (let i = 5; i < 7; i++) W[i] = 250;   // 2 s → dropped
  for (let i = 15; i < 18; i++) W[i] = 250; for (let i = 19; i < 22; i++) W[i] = 250;   // gap 1 s → merged
  const roll = { t0: 0, step: 1, wpm: W };
  assert.deepEqual(rushedSpans(roll, [160, 175]), [[15, 22]]);
  // at ×1.4 the 150 stretch (210 > 200) is rushed everywhere; mAt 0.7 only before 10 s
  assert.deepEqual(rushedSpans(roll, [160, 175], () => 1.4), [[0, 40]]);
  assert.deepEqual(rushedSpans(roll, [160, 175], t => t < 30 ? 0.7 : 1), []);
});

test('multAt / chapterIndexAt', () => {
  const C = [{ n: 0, t0: 0, t1: 40 }, { n: 1, t0: 40, t1: 80 }, { n: 2, t0: 80, t1: 120 }];
  assert.equal(chapterIndexAt(C, -5), 0); assert.equal(chapterIndexAt(C, 40), 1); assert.equal(chapterIndexAt(C, 500), 2);
  const f = multAt({ multiplier: 1.1, mode: 'chapters', chapters: { '1': 0.95 } }, C);
  assert.equal(f(10), 1.1); assert.equal(f(50), 0.95); assert.equal(f(100), 1.1);
  assert.equal(multAt({ multiplier: 1.1, mode: 'film', chapters: { '1': 0.95 } }, C)(50), 1.1);
});

test('sameRate / paceStatus: four outcomes and the tolerance', () => {
  assert.ok(sameRate({ default: 1.1550000000000002 }, 1.155));
  assert.ok(sameRate({ default: 1.1, chapters: { '1': 1.1 } }, 1.1));
  assert.ok(!sameRate({ default: 1.1, chapters: { '1': 1.2 } }, 1.1));
  const base = normRate(1.1), saved = { saved: '2026-11-28T10:00:00Z', baseline: { default: 1.1 }, result: { default: 1.155 } };
  assert.equal(paceStatus(null, base), 'none');
  assert.equal(paceStatus(saved, base), 'pending');
  assert.equal(paceStatus(saved, normRate({ default: 1.1550000000000002 })), 'applied');
  assert.equal(paceStatus(saved, normRate(1.3), { saved: saved.saved }), 'applied');
  assert.equal(paceStatus(saved, normRate(1.3)), 'stale');
});

test('paceStatus: an identity save is none; an unknown-baseline save stays pending', () => {
  const base = normRate({ default: 1.1 });
  assert.equal(paceStatus({ saved: 'x', multiplier: 1, baseline: { default: 1.1 }, result: { default: 1.1 } }, base), 'none');
  assert.equal(paceStatus({ saved: 'x', multiplier: 1, mode: 'chapters', chapters: { '1': 0.95 }, baseline: { default: 1.1 }, result: { default: 1.1, chapters: { '1': 1.045 } } }, base), 'pending');
  const unk = { multiplier: 1.1, baseline: { default: 1 }, baselineUnknown: true, result: { default: 1.1 }, saved: 'x' };
  assert.equal(paceStatus(unk, normRate(1.1)), 'pending');
  assert.equal(paceStatus(unk, normRate(1.2)), 'pending');
  assert.equal(paceStatus(unk, normRate(undefined)), 'pending');
  assert.equal(paceStatus(unk, normRate(1.21), { saved: 'x' }), 'applied');
  assert.ok(isIdentityPace({ multiplier: 1, mode: 'chapters', chapters: { '1': 1 } }));
  assert.ok(!isIdentityPace({ multiplier: 1.05 }));
});

test('composeRate', () => {
  assert.ok(near(composeRate({ speed: 1.5, paceF: 1.05, shuttle: 0 }), 1.575));
  assert.ok(near(composeRate({ speed: 1, paceF: 1.1, shuttle: 2 }), 2.2));
  assert.equal(composeRate({ speed: 1, paceF: 1.1, shuttle: -2 }), null);
});

test('paceSummaryText', () => {
  const C = [{ n: 0, title: 'a', t0: 0, t1: 60 }, { n: 1, title: 'b', t0: 60, t1: 120 }];
  const st = { multiplier: 1.05, mode: 'chapters', chapters: { '1': 0.95 } };
  const txt = paceSummaryText({ title: 'X', saved: null, state: st, baseline: 1.1, result: resultRate(1.1, st).rate, chapters: C, proj: { lenNow: 1122, lenNew: 1069, wpmNew: 181 }, film: { wpm: 172 }, rushed: [[190, 204]], target: [160, 175] });
  assert.ok(txt.startsWith('Save first in the Pace tab; Pace chosen in VideoHub for "X" (not saved yet): x1.05 whole film; chapter 2 x0.95. Draft rate 1.10 -> decisions.json "rate": {"default":1.155,"chapters":{"1":1.045}}.'), txt);
  assert.ok(txt.includes('Predicted ~18:42 -> ~17:49, 172 -> 181 wpm (target 160-175). Rushed: 3:10-3:24.'), txt);
  assert.ok(txt.includes('vh_bridge.py pace (dry run), then --apply'));
});
