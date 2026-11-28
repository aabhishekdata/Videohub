// One writer for a film's tweaks.json (scene editor, 2D layers, sound levels, added sounds, the Pace tab's choice). Pure helpers: the
// cleaners, the field-level sound merge, the key-by-key merge PATCH uses, a strict reader and an atomic write.
// The page-side tweaks API (window.VH_EDIT) drops a file without `shots`, so every write keeps `v: 1, shots`.
import fs from 'node:fs';

export const NOTE = 'VideoHub scene editor: the engine applies these over the scene code on every frame; sound = per-scene sound levels; items2d/actors2d = 2D layers; audio = audio edits';
const LEVELS = ['music', 'sfx', 'vo', 'all'];
const fin = (v) => v != null && v !== '' && Number.isFinite(+v);

// a cut: shifted d s and/or given a transition tr { type, dur, dir, color } (2D films, engine/lib/transitions2d.js)
const TRT = /^(cut|mix|blur|zoom|whip|slide|ramp|wipe|iris|flash|light-leak|film-burn|portal)$/;
export function cleanTr(t) {
  return t && typeof t.type === 'string' && TRT.test(t.type) ? { type: t.type, ...(fin(t.dur) ? { dur: Math.max(0.05, Math.min(5, +t.dur)) } : {}), ...(/^(left|right|up|down)$/.test(t.dir) ? { dir: t.dir } : {}), ...(/^#[0-9a-f]{6}$/i.test(t.color || '') ? { color: t.color } : {}) } : null;
}
export function cleanCuts(arr) {
  return Array.isArray(arr) ? arr.filter((c) => c && Number.isFinite(+c.at) && (Number.isFinite(+c.d) || c.tr)).map((c) => { const tr = cleanTr(c.tr); return { at: +c.at, d: Number.isFinite(+c.d) ? +c.d : 0, ...(tr ? { tr } : {}) }; }).filter((c) => c.d || c.tr) : [];
}
// one sound entry: { shot, t0, t1, music?, sfx?, vo?, all? (0–4), fade? (s, 0.02–5) }
function cleanEntry(e) {
  if (!e || typeof e.shot !== 'string' || !(+e.t1 > +e.t0)) return null;
  const o = { shot: e.shot.slice(0, 120), t0: +e.t0, t1: +e.t1 };
  for (const k of LEVELS) if (fin(e[k])) o[k] = Math.max(0, Math.min(4, +e[k]));
  if (fin(e.fade)) o.fade = Math.max(0.02, Math.min(5, +e.fade));
  return o;
}
export function cleanSound(arr) {
  return Array.isArray(arr) ? arr.map(cleanEntry).filter(Boolean) : [];
}
const hasLevel = (e) => LEVELS.some((k) => e[k] != null && Math.abs(e[k] - 1) > 1e-3);

// ops = { set: [{ shot, t0?, t1?, music?, sfx?, vo?, all?, fade? }], remove: [shot] }: merged by `shot`, field by
// field (a given field replaces, null removes it); an entry with no level ≠ 1 left is dropped; sorted by t0
export function applySoundOps(list, ops) {
  const out = cleanSound(list).map((e) => ({ ...e }));
  const o = ops && typeof ops === 'object' ? ops : {};
  const rm = new Set((Array.isArray(o.remove) ? o.remove : []).filter((s) => typeof s === 'string'));
  let L = out.filter((e) => !rm.has(e.shot));
  for (const s of Array.isArray(o.set) ? o.set : []) {
    if (!s || typeof s.shot !== 'string') continue;
    const i = L.findIndex((e) => e.shot === s.shot), cur = i >= 0 ? { ...L[i] } : { shot: s.shot };
    for (const k of ['t0', 't1', ...LEVELS, 'fade']) if (s[k] !== undefined) { if (s[k] === null) { if (k !== 't0' && k !== 't1') delete cur[k]; } else cur[k] = s[k]; }
    const c = cleanEntry(cur);
    if (i >= 0) L.splice(i, 1);
    if (c && hasLevel(c)) L.push(c);
  }
  L = L.filter(hasLevel);
  return L.sort((a, b) => a.t0 - b.t0);
}

// the Pace tab's choice (ui/review/pace.js): rates are decisions.json `rate` shapes ({ default, chapters, ranges })
const r3 = (x) => Math.round(x * 1000) / 1000;
const RID = /^l\d+(s\d+)?$/;
const inR = (v, lo, hi) => fin(v) && +v >= lo && +v <= hi;
export function cleanRate(r) {
  if (fin(r) && typeof r !== 'object') return inR(r, 0.5, 2.5) ? { default: r3(+r) } : null;
  if (!r || typeof r !== 'object' || Array.isArray(r) || !inR(r.default, 0.5, 2.5)) return null;
  const out = { default: r3(+r.default) };
  if (r.chapters && typeof r.chapters === 'object' && !Array.isArray(r.chapters)) {
    const ch = {}; for (const [k, v] of Object.entries(r.chapters).slice(0, 200)) if (/^\d+$/.test(k) && inR(v, 0.5, 2.5)) ch[k] = r3(+v);
    out.chapters = ch;
  }
  if (Array.isArray(r.ranges)) {
    const rg = r.ranges.filter((x) => x && typeof x.from === 'string' && typeof x.to === 'string' && x.from.length <= 40 && x.to.length <= 40 && RID.test(x.from) && RID.test(x.to) && inR(x.rate, 0.5, 2.5)).slice(0, 200).map((x) => ({ from: x.from, to: x.to, rate: r3(+x.rate) }));
    if (rg.length) out.ranges = rg;
  }
  return out;
}
const bad = (msg) => Object.assign(new Error(msg), { code: 400 });
export function cleanPace(p) {
  if (p == null) return null;
  if (typeof p !== 'object' || Array.isArray(p)) throw bad('pace must be an object');
  if (typeof p.multiplier !== 'number' || !Number.isFinite(p.multiplier)) throw bad('pace: multiplier must be a number');
  const baseline = cleanRate(p.baseline); if (!baseline) throw bad('pace: baseline must be a rate');
  const clamp = (v) => r3(Math.max(0.5, Math.min(2, +v)));
  const out = { v: 1, multiplier: clamp(p.multiplier), mode: p.mode === 'chapters' ? 'chapters' : 'film', chapters: {}, baseline };
  if (p.chapters && typeof p.chapters === 'object' && !Array.isArray(p.chapters)) for (const [k, v] of Object.entries(p.chapters).slice(0, 200)) if (/^\d+$/.test(k) && fin(v)) out.chapters[k] = clamp(v);
  if (p.baselineUnknown === true) out.baselineUnknown = true;
  const result = cleanRate(p.result); if (result) out.result = result;
  if (p.rangesByBridge === true) out.rangesByBridge = true;
  if (Array.isArray(p.target) && p.target.length === 2 && fin(p.target[0]) && fin(p.target[1]) && +p.target[0] >= 60 && +p.target[0] < +p.target[1] && +p.target[1] <= 400) out.target = [+p.target[0], +p.target[1]];
  if (p.predicted && typeof p.predicted === 'object') { const pr = {}; for (const k of ['len', 'wpm']) if (fin(p.predicted[k])) pr[k] = +p.predicted[k]; if (Object.keys(pr).length) out.predicted = pr; }
  for (const k of ['saved', 'by']) if (typeof p[k] === 'string' && p[k]) out[k] = p[k].slice(0, 40);
  return out;
}

// a new tweaks.json from the old one and a body: each key given replaces only that key (through its cleaner),
// `soundOps` merges into the current `sound`; keys left out (and unknown keys of the old file) stay as they are
export function mergeTweaks(old, body, { cleanAudio, cleanItems, cleanActors } = {}) {
  const o = old && typeof old === 'object' && !Array.isArray(old) ? old : {}, b = body || {};
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const out = { ...o, v: 1, note: NOTE };
  out.shots = 'shots' in b && isObj(b.shots) ? b.shots : isObj(o.shots) ? o.shots : {};
  if ('cuts' in b) out.cuts = cleanCuts(b.cuts);
  if ('sound' in b) out.sound = cleanSound(b.sound);
  if (b.soundOps) out.sound = applySoundOps(out.sound || [], b.soundOps);
  if ('items2d' in b && cleanItems) out.items2d = cleanItems(b.items2d);
  if ('actors2d' in b && cleanActors) out.actors2d = cleanActors(b.actors2d);
  if ('audio' in b && cleanAudio) out.audio = cleanAudio(b.audio);
  if ('pace' in b) { const c = cleanPace(b.pace); if (c) out.pace = c; else delete out.pace; }
  for (const k of ['items2d', 'actors2d']) if (Array.isArray(out[k]) ? !out[k].length : out[k] && !Object.keys(out[k]).length) delete out[k];
  return out;
}

// the file as it is: {} when there is none; a file that exists but does not parse throws (409), so nothing ever
// overwrites a half-written or hand-broken file with a blank one
export function readTweaksStrict(file) {
  let txt;
  try { txt = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; }
  if (!txt.trim()) return {};
  try { const j = JSON.parse(txt.replace(/^﻿/, '')); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; }
  catch { throw Object.assign(new Error('Could not read tweaks.json; fix it manually'), { code: 409 }); }
}

// tmp file + rename (readers never see half a file); Windows refuses the rename while someone reads the file, so
// retry 6 × 120 ms like vhsound.mjs replaceFile, then write in place
export function writeTweaks(file, obj) {
  const txt = JSON.stringify(obj, null, 1), tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, txt);
  for (let k = 0; k < 6; k++) {
    try { fs.renameSync(tmp, file); return; } catch (e) { if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) { try { fs.unlinkSync(tmp); } catch { } throw e; } }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 120);
  }
  fs.writeFileSync(file, txt); try { fs.unlinkSync(tmp); } catch { }
}
