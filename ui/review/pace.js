// Pace tab: words per minute over the film (per chapter, against a target band), an instant preview of a speed
// multiplier (whole film or per chapter; the review page writes playbackRate, pitch preserved) and the choice saved
// to tweaks.json "pace" for the pipeline (apple-v7: vh_bridge.py pace). Every multiplier is relative to the draft as
// rendered: the draft was cut at its baseline rate, so new rate = baseline × m. The maths is in pacecalc.js.
import { h, api, toast } from '../app.js';
import {
  MULT_MIN, MULT_MAX, MULT_STEP, RATE_MAX, RATE_WARN, r3, clampMult, normRate, normTarget, normChapters, wordsFromPhrases,
  chapterStats, filmStats, rolling, multAt as mkMultAt, chapterIndexAt, rushedSpans, project, resultRate, paceStatus, paceSummaryText, fmtLen,
} from './pacecalc.js';

const STATE_WORD = { ok: 'on target', fast: 'a bit fast', rushed: 'rushed', slow: 'slow' };
const fx = x => (+x).toFixed(2);
const fr = x => (+x).toFixed(3).replace(/0$/, '');   // a rate: 1.10 · 1.155
const sgn = s => (s >= 0 ? '+' : '−') + Math.abs(Math.round(s)) + ' s';
const mid = w => (w[0] + w[1]) / 2;
const trailing = (fn, ms) => { let t = 0; const f = () => { clearTimeout(t); t = setTimeout(fn, ms); }; f.cancel = () => clearTimeout(t); return f; };

// ctx: { projectId, title, meta, dur(), isLive, isLatest, latestName, seek(t), now(), speed?(), onPreview(on), onChange(), timeline }
export function createPacePanel(ctx) {
  const meta = ctx.meta || {}, pm = meta.pace && typeof meta.pace === 'object' ? meta.pace : {};
  const baseline = normRate(pm.rate), known = baseline.known !== false, target = normTarget(pm.target), tail = +pm.tail > 0 ? +pm.tail : 0;
  const canPreview = !ctx.isLive && ctx.isLatest !== false, canSave = ctx.isLatest !== false;
  const rateOf = n => baseline.chapters[String(n)] ?? baseline.default;
  // ---- state
  const st = { multiplier: 1, mode: 'film', chapters: {} };
  let words = [], estimated = false, hasTr = false, B = null, D = null, previewOn = false, saved = null, status = 'none', dead = false, lastDur = -1, justSaved = false;

  // ---- DOM
  const big = h('span', { class: 'pc-big mono' }, '–'), bigUnit = h('span', { class: 'pc-unit' }, 'wpm');
  const statePill = h('span', { class: 'pill', hidden: true });
  const savedPill = h('span', { class: 'pill pc-saved' }, 'Not saved');
  const headLine = h('div', { class: 'pc-line' });
  const notesBox = h('div', { class: 'pc-notes' });
  const staleBox = h('div', { class: 'pc-stale', hidden: true });
  const head = h('section', { class: 'pc-card pc-head', 'aria-label': 'Film pace' },
    h('div', { class: 'pc-headrow' }, h('span', { class: 'pc-bigwrap' }, big, bigUnit), statePill, h('span', { class: 'spacer' }), savedPill), headLine, staleBox, notesBox);

  const modeFilm = h('button', { class: 'seg', type: 'button', 'aria-pressed': 'true', onclick: () => setMode('film') }, 'Whole film');
  const modeCh = h('button', { class: 'seg', type: 'button', 'aria-pressed': 'false', onclick: () => setMode('chapters') }, 'Per chapter');
  const modeSeg = h('span', { class: 'segs', role: 'group', 'aria-label': 'Pace mode' }, modeFilm, modeCh);
  const range = h('input', { type: 'range', class: 'pc-range', min: MULT_MIN, max: MULT_MAX, step: MULT_STEP, value: 1, 'aria-label': 'Speed multiplier' });
  const numIn = h('input', { type: 'number', class: 'pc-num mono', min: MULT_MIN, max: MULT_MAX, step: MULT_STEP, value: '1.00', 'aria-label': 'Speed multiplier (number)' });
  const nudge = (d, label) => h('button', { class: 'pc-nb', type: 'button', title: d ? `${d > 0 ? 'Faster' : 'Slower'} by 0.05` : 'Back to the draft pace', onclick: () => { setMult(d ? st.multiplier + d : 1); announce(); } }, label);
  const readout = h('div', { class: 'pc-rd mono' }), rateWarn = h('div', { class: 'pc-note pc-warn', hidden: true });
  const prevBtn = h('button', { class: 'pc-prev', type: 'button', 'aria-pressed': 'false', onclick: () => setPreview(!previewOn) }, '▶ Preview at this pace');
  const prevWhy = h('div', { class: 'pc-note pc-why', hidden: true });
  const playing = h('div', { class: 'pc-note mono', hidden: true });
  const outVis = h('div', { class: 'pc-outv' }), live = h('span', { class: 'pc-sr', 'aria-live': 'polite' });
  const out = h('div', { class: 'pc-out' }, outVis, live);
  const ctl = h('section', { class: 'pc-card pc-ctl', 'aria-label': 'Pace controls' },
    modeSeg,
    h('div', { class: 'pc-slider' }, range, numIn),
    h('div', { class: 'pc-nudge' }, h('span', { class: 'pc-nbs', role: 'group', 'aria-label': 'Nudge the multiplier' }, nudge(-0.05, '−5%'), nudge(0, '1.00x'), nudge(0.05, '+5%')), h('span', { class: 'spacer' }), readout),
    rateWarn,
    h('div', { class: 'pc-prevrow' }, prevBtn, playing), prevWhy,
    h('div', { class: 'pc-note' }, 'Preview speeds everything (music, holds, animations); the re-cut speeds only the speech.'),
    out);

  const multTh = h('th', { scope: 'col', class: 'pc-cm' }, 'mult', h('span', { class: 'pc-sr' }, 'iplier'));
  const th = (vis, sr, cls = 'num') => h('th', { scope: 'col', class: cls }, vis, h('span', { class: 'pc-sr' }, sr));
  const table = h('table', { class: 'pc-table' }, h('caption', { class: 'pc-sr' }, 'Pace per chapter'),
    h('thead', {}, h('tr', {}, th('wpm', ' now → new'), th('length', ' now → new'), th('rate', ' now → new'), multTh)));
  const chs = h('section', { class: 'pc-card pc-chs', 'aria-label': 'Chapters' }, h('div', { class: 'pc-scroll' }, table));

  const saveBtn = h('button', { class: 'primary', type: 'button', onclick: () => save() }, 'Save pace');
  const foot = h('div', { class: 'pc-foot' },
    h('button', { class: 'ghost', type: 'button', title: 'Multiplier back to 1.00, chapter values cleared (the preview stays as it is)', onclick: () => { st.multiplier = 1; st.chapters = {}; changed(); announce(); } }, 'Reset'),
    h('button', { class: 'ghost', type: 'button', title: 'Copy a summary of this choice for the agent', onclick: () => copy() }, 'Copy for Claude'),
    h('span', { class: 'spacer' }), saveBtn);
  const saveHint = h('div', { class: 'pc-note pc-savehint' }, 'Saves to tweaks.json; vh_bridge.py pace writes it to decisions.json before the next cut.');
  const empty = h('div', { class: 'pc-empty', hidden: true }, h('b', {}, 'No transcript - pace needs word timings.'), ' Set transcript.file in .videohub/project.json (apple-v7: run vh_bridge.py setup).');
  const el = h('div', { class: 'rv2-pace' }, head, empty, ctl, chs, h('div', { class: 'pc-card pc-footcard' }, foot, saveHint));

  // the slider's keys are its own: review.js's frame-stepping onKey lets range inputs through
  range.addEventListener('keydown', e => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) e.stopPropagation(); });
  range.addEventListener('input', () => setMult(+range.value));
  range.addEventListener('change', () => announce());
  numIn.addEventListener('input', () => { const v = +numIn.value; if (numIn.value !== '' && v >= MULT_MIN && v <= MULT_MAX) setMult(v, { keepNum: true }); });
  numIn.addEventListener('change', () => { if (numIn.value.trim() === '' || !Number.isFinite(+numIn.value)) { renderCtl(); return; } setMult(+numIn.value); announce(); });

  // ---- data
  const bounds = () => { const rs = [baseline.default, ...Object.values(baseline.chapters), ...baseline.ranges.map(r => r.rate)]; return [Math.min(...rs), Math.max(...rs)]; };
  const clampFilm = m => { const [lo, hi] = bounds(); return clampMult(clampMult(m, hi), lo); };
  function rebuild() {   // words / chapters / video length changed
    const dur = ctx.dur() || 0; lastDur = dur;
    const chapters = normChapters(meta.chapters, dur, tail);
    const chStats = chapterStats(words, chapters, target);
    const film = { ...filmStats(words, chapters, target), dur, target };
    const raw = (Array.isArray(meta.chapters) ? meta.chapters : []).filter(c => c && Number.isFinite(+c.t0)).sort((a, b) => a.t0 - b.t0), last = raw[raw.length - 1];
    const mismatch = !!last && dur > 1 && Math.abs((Number.isFinite(+last.t1) ? +last.t1 : dur - tail) + tail - dur) > 1.5;
    B = { dur, chapters, chStats, film, roll: words.length ? rolling(words, dur) : null, mismatch, synthetic: !!chapters[0]?.synthetic };
    if (B.synthetic && st.mode === 'chapters') st.mode = 'film';
    buildRows(); changed(true);
  }
  // ---- derived (every change)
  function derive() {
    const mAt = mkMultAt(st, B.chapters), proj = project(st, B.chapters, B.film, B.chStats, baseline);
    const rushed = B.roll ? rushedSpans(B.roll, target, mAt) : [];
    const res = resultRate(known ? baseline : { default: 1 }, st);
    D = { mAt, proj, rushed, ...res };
  }
  // the chapter values that count: st.chapters keeps every row the user set (moving the film multiplier never drops one);
  // only the rows that differ from the film multiplier are saved, compared or shown as "+ chapters"
  const own = () => st.mode !== 'chapters' ? {} : Object.fromEntries(Object.entries(st.chapters).filter(([, x]) => Math.abs(x - st.multiplier) > 1e-9));
  const hasOwn = () => Object.keys(own()).length > 0;
  const isIdentity = () => Math.abs(st.multiplier - 1) < 1e-9 && !hasOwn();
  const savedOwn = () => Object.fromEntries(Object.entries(saved?.mode === 'chapters' ? saved.chapters || {} : {}).filter(([, x]) => Math.abs(x - saved.multiplier) > 1e-9));
  const sameAsSaved = () => !!saved && Math.abs(saved.multiplier - st.multiplier) < 1e-9
    && JSON.stringify(sortObj(savedOwn())) === JSON.stringify(sortObj(own()));
  const hiddenSaved = () => !!B?.synthetic && status === 'pending' && Object.keys(savedOwn()).length > 0;   // a per-chapter save the tab cannot show
  const sortObj = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a - b));

  // ---- render
  function renderHead() {
    const f = B.film, w = f.wpm;
    big.textContent = w == null ? '–' : String(Math.round(w));
    statePill.hidden = !f.state; statePill.className = 'pill pc-' + (f.state || 'ok'); statePill.textContent = STATE_WORD[f.state] || '';
    headLine.textContent = `Target ${target[0]}-${target[1]} wpm · Film ${fmtLen(B.dur)} · drafted at ${fx(baseline.default)}x`;
    savedPill.className = 'pill pc-saved ' + ({ applied: 'ok', stale: 'warn', pending: 'info' }[status] || '');
    savedPill.textContent = { none: 'Not saved', pending: 'Saved, not applied yet', applied: 'Applied in this draft', stale: 'Saved on an older cut' }[status];
    staleBox.hidden = status !== 'stale';
    if (status === 'stale') staleBox.replaceChildren(h('span', {}, `Saved ${String(saved.saved || '').slice(0, 10)}: x${fx(saved.multiplier)}${saved.mode === 'chapters' && Object.keys(saved.chapters || {}).length ? ' + chapters' : ''} on draft rate ${fx(saved.baseline?.default ?? 1)}.`), h('button', { class: 'ghost', type: 'button', onclick: () => loadSaved() }, 'Load'));
    const N = [];
    const note = (t, warn) => N.push(h('div', { class: 'pc-note' + (warn ? ' pc-warn' : '') }, t));
    if (!known) note('Baseline rate unknown - shown as 1.00x (run vh_bridge.py setup)', true);
    if (status === 'pending' && saved?.baselineUnknown) note(`Saved on an unknown draft rate: vh_bridge.py pace applies x${fx(saved.multiplier)} to the rate in decisions.json.`, true);
    if (hiddenSaved()) note('Saved per-chapter pace cannot be shown: project.json has no chapters. The bridge still applies its chapter values; saving here replaces them with a whole-film pace.', true);
    if (ctx.isLatest === false) note(`Pace data describes the latest draft (${ctx.latestName}). Open it to tune.`, true);
    if (ctx.isLive) note('Pace preview works on rendered drafts', true);
    if (B.mismatch) note('Chapters do not match this video (project.json older than the draft?)', true);
    if (B.synthetic) note('No chapters in project.json - whole film only');
    if (estimated) note('Word times estimated from subtitle lines');
    if (baseline.ranges.length) note(`${baseline.ranges.length} rate range${baseline.ranges.length === 1 ? '' : 's'} (hook/quotes) scale with their chapter (done by vh_bridge.py pace)`);
    notesBox.replaceChildren(...N); notesBox.hidden = !N.length;
  }
  let rowEls = [];
  function buildRows() {
    rowEls = B.chapters.map((c, i) => {
      const S = B.chStats[i], k = String(c.n);
      const inp = h('input', { type: 'number', class: 'pc-num-sm mono', min: MULT_MIN, max: MULT_MAX, step: MULT_STEP, 'aria-label': `Chapter ${c.n + 1} multiplier` });
      inp.addEventListener('change', () => {   // an empty box means "back to the film multiplier"
        if (inp.value.trim() === '' || !Number.isFinite(+inp.value)) { delete st.chapters[k]; changed(); announce(); return; }
        setChapter(k, +inp.value, rateOf(c.n)); announce();
      });
      inp.addEventListener('input', () => { const v = +inp.value; if (inp.value !== '' && v >= MULT_MIN && v <= MULT_MAX) setChapter(k, v, rateOf(c.n), true); });
      const rst = h('button', { class: 'ghost pc-x', type: 'button', 'aria-label': `Reset chapter ${c.n + 1}`, title: 'Back to the film multiplier', onclick: () => { delete st.chapters[k]; changed(); announce(); } }, '↺');
      const multTxt = h('span', { class: 'mono pc-mtxt' });
      const cells = { wpm: h('td', { class: 'num mono' }), len: h('td', { class: 'num mono' }), rate: h('td', { class: 'num mono' }), mult: h('td', { class: 'pc-cm' }, multTxt) };
      const dot = h('span', { class: 'pc-dot', 'aria-hidden': 'true' }), word = h('span', { class: 'pc-word' });
      const title = h('button', { class: 'pc-title', type: 'button', title: `Go to ${fmtLen(c.t0)}: ${c.title}`, onclick: () => ctx.seek(c.t0 + 0.001) }, h('span', { class: 'pc-idx mono' }, String(c.n + 1)), h('span', { class: 'pc-tt' }, c.title));
      // one row group per chapter: its title over its numbers (the panel is ~300 px wide)
      const trT = h('tr', { class: 'pc-row pc-trow' }, h('th', { scope: 'rowgroup', colspan: 4, class: 'pc-ct' },
        h('div', { class: 'pc-ctw' }, title, h('span', { class: 'pc-st' }, dot, word), h('span', { class: 'pc-cin' }, inp, rst))));
      const trN = h('tr', { class: 'pc-row pc-nrow' }, cells.wpm, cells.len, cells.rate, cells.mult);
      const grp = h('tbody', { class: 'pc-grp' }, trT, trN);
      return { grp, els: [grp, trT, trN], c, S, k, inp, rst, multTxt, cells, word };
    });
    table.querySelectorAll('tbody').forEach(b => b.remove()); table.append(...rowEls.map(r => r.grp));
    curRow = -1;
  }
  function renderRows() {
    const per = st.mode === 'chapters';
    table.classList.toggle('pc-per', per);   // per chapter: the multiplier is the title row's input, so its column goes
    rowEls.forEach((R, i) => {
      const P = D.proj.chapters[i], S = R.S, stt = P.state || S.state, own = per && st.chapters[R.k] != null;
      for (const e of R.els) for (const k of ['rushed', 'slow', 'fast', 'ok']) e.classList.toggle('pc-' + k, stt === k);
      R.word.textContent = STATE_WORD[stt] || 'no speech';
      const ch = Math.abs(P.m - 1) > 1e-9;
      R.cells.wpm.textContent = S.wpm == null ? '-' : ch ? `${Math.round(S.wpm)}→${Math.round(P.wpmNew)}` : String(Math.round(S.wpm));
      R.cells.len.textContent = ch ? `${fmtLen(P.secNow)}→${fmtLen(P.secNew)}` : fmtLen(P.secNow);
      R.cells.rate.textContent = ch ? `${fx(P.rateNow)}→${fr(P.rateNew)}` : fr(P.rateNow);
      R.cells.rate.classList.toggle('pc-warnc', P.rateWarn);
      R.inp.hidden = !per; R.rst.hidden = !own; R.multTxt.textContent = '×' + fx(P.m); R.multTxt.classList.toggle('pc-own', own);
      if (per && document.activeElement !== R.inp) R.inp.value = fx(P.m);
      R.inp.classList.toggle('pc-own', own);
    });
  }
  function renderCtl() {
    const m = st.multiplier, rate = r3(baseline.default * m);
    if (document.activeElement !== range || +range.value !== m) range.value = m;
    range.setAttribute('aria-valuetext', `${fx(m)} times, rate ${rate}`);
    if (document.activeElement !== numIn) numIn.value = fx(m);
    modeFilm.setAttribute('aria-pressed', String(st.mode === 'film')); modeCh.setAttribute('aria-pressed', String(st.mode === 'chapters'));
    modeFilm.classList.toggle('on', st.mode === 'film'); modeCh.classList.toggle('on', st.mode === 'chapters');
    modeSeg.hidden = B.synthetic;
    readout.textContent = `x${fx(m)} → rate ${fr(rate)}`;
    // rule 25, for the chapters and for decisions.json's rate ranges (each scales with its chapter: the top multiplier bounds it)
    const topM = Math.max(m, ...Object.values(own())), hotR = baseline.ranges.filter(r => r3(r.rate * topM) > RATE_WARN), overR = hotR.filter(r => r3(r.rate * topM) > RATE_MAX);
    const W = [];
    if (D.proj.chapters.some(c => c.rateWarn)) W.push('Rate above 1.35x (SKILL rule 25)');
    if (hotR.length) W.push(`${hotR.length} rate range${hotR.length === 1 ? '' : 's'} up to ${fr(Math.max(...hotR.map(r => r3(r.rate * topM))))}x (rule 25)${overR.length ? '; vh_bridge.py pace clamps ranges to 1.60x' : ''}`);
    rateWarn.hidden = !W.length; rateWarn.textContent = W.join(' · ');
    prevBtn.disabled = !canPreview; prevBtn.setAttribute('aria-pressed', String(previewOn && canPreview)); prevBtn.classList.toggle('on', previewOn && canPreview);
    prevBtn.textContent = previewOn && canPreview ? `Preview on (x${fx(m)}${hasOwn() ? ' + chapters' : ''})` : '▶ Preview at this pace';
    prevWhy.hidden = canPreview; prevWhy.textContent = ctx.isLive ? 'Pace preview works on rendered drafts' : `Preview is off on older versions: open the latest draft (${ctx.latestName}).`;
    // the outcome, every input; the live region only on change (announce)
    const P = D.proj, R = D.rushed, kids = [`New length ~${fmtLen(P.lenNew)} (${sgn(P.deltaSec)}) · ${P.wpmNew == null ? '-' : Math.round(P.wpmNew)} wpm · `];
    if (!hasTr) kids.push('no word timings');
    else if (!R.length) kids.push('nowhere rushed');
    else { kids.push(`rushed in ${R.length} place${R.length === 1 ? '' : 's'}: `); R.forEach(([a, b], i) => { if (i) kids.push(' '); kids.push(h('button', { class: 'ghost pc-span mono', type: 'button', 'aria-label': `Seek to ${fmtLen(a)}`, onclick: () => ctx.seek(a + 0.001) }, `${fmtLen(a)}-${fmtLen(b)}`)); }); }
    outVis.replaceChildren(...kids);
    outVis.classList.toggle('pc-bad', R.length > 0);
    const eqSaved = status === 'pending' && sameAsSaved() && !hiddenSaved(), clear = status === 'pending' && isIdentity();
    saveBtn.disabled = !canSave || (status === 'pending' ? eqSaved : isIdentity());
    saveBtn.textContent = eqSaved && justSaved ? 'Saved' : clear ? 'Clear saved pace' : 'Save pace';
    saveBtn.title = !canSave ? `Open the latest draft (${ctx.latestName}) to save a pace` : eqSaved ? 'This is the saved pace' : clear ? 'Remove the saved pace: the pipeline keeps the draft rate'
      : isIdentity() ? 'Change the multiplier first' : hiddenSaved() ? 'Replace the saved per-chapter pace with this whole-film pace' : 'Save this pace for the pipeline (tweaks.json "pace")';
  }
  function announce() {
    if (!D) return;
    const P = D.proj, R = D.rushed;
    live.textContent = `Multiplier ${fx(st.multiplier)}. New length about ${fmtLen(P.lenNew)}, ${P.wpmNew == null ? 'unknown' : Math.round(P.wpmNew)} words per minute, ${R.length ? `rushed in ${R.length} place${R.length === 1 ? '' : 's'}` : 'nowhere rushed'}.`;
  }
  const pushTimeline = trailing(() => { if (!dead) pushNow(); }, 120);
  const notify = trailing(() => { if (!dead) ctx.onChange?.(); }, 120);
  function changed(now = false) {
    if (!B || dead) return;
    if (justSaved && !sameAsSaved()) justSaved = false;
    status = paceStatus(saved, baseline, pm.applied);
    derive(); renderHead(); renderRows(); renderCtl();
    empty.hidden = hasTr;
    if (now) { pushTimeline.cancel(); pushNow(); } else pushTimeline();
    if (previewOn) notify();
  }
  function pushNow() { if (!B?.roll || ctx.isLive) ctx.timeline?.setPace?.(null); else ctx.timeline?.setPace?.({ roll: B.roll, chapters: B.chapters.map((c, i) => ({ ...c, wpm: B.chStats[i].wpm })), target, mAt: D.mAt, rushed: D.rushed, changed: !isIdentity() }); }

  // ---- actions
  function setMult(v, { keepNum = false } = {}) {
    const m = clampFilm(v); if (Math.abs(m - st.multiplier) < 1e-9 && !keepNum) { renderCtl(); return; }
    st.multiplier = m;   // chapter values stay as set: only setChapter / Reset / loadSaved change them
    changed();
  }
  function setChapter(k, v, rateNow, typing = false) {
    if (!Number.isFinite(v)) return;
    const m = clampMult(v, rateNow);
    if (Math.abs(m - st.multiplier) < 1e-9) delete st.chapters[k]; else st.chapters[k] = m;
    if (!typing) changed(); else { derive(); renderHead(); renderCtl(); pushTimeline(); if (previewOn) notify(); rowEls.forEach(R => { if (R.k === k) R.rst.hidden = st.chapters[k] == null; }); }
  }
  function setMode(m) { if (m === st.mode || (m === 'chapters' && B?.synthetic)) return; st.mode = m; changed(); announce(); }
  function setPreview(on) {
    if (!canPreview) return;
    previewOn = !!on; changed(); ctx.onPreview?.(previewOn);
  }
  function loadSaved() {
    if (!saved) return;
    st.multiplier = clampFilm(saved.multiplier); st.mode = saved.mode === 'chapters' && !B?.synthetic ? 'chapters' : 'film';
    st.chapters = {}; for (const [k, v] of Object.entries(saved.chapters || {})) if (Math.abs(v - st.multiplier) > 1e-9) st.chapters[k] = v;
    changed(); announce();
  }
  async function save() {
    if (!canSave || !D) return;
    if (status === 'pending' && isIdentity()) return clearSaved();
    const P = D.proj, base = known ? { default: baseline.default, chapters: baseline.chapters, ranges: baseline.ranges } : { default: 1, chapters: {}, ranges: [] };
    const pace = {
      v: 1, multiplier: st.multiplier, mode: st.mode, chapters: own(), baseline: base,
      ...(known ? {} : { baselineUnknown: true }), result: D.rate, ...(D.rangesByBridge ? { rangesByBridge: true } : {}), target,
      predicted: { len: Math.round(P.lenNew * 10) / 10, ...(P.wpmNew != null ? { wpm: Math.round(P.wpmNew) } : {}) }, saved: new Date().toISOString(), by: 'videohub',
    };
    saveBtn.disabled = true;
    try {
      const r = await api(`/api/project/${ctx.projectId}/tweaks`, { method: 'PATCH', body: { pace } });
      saved = r.pace || pace; justSaved = true; changed();
      toast(`Pace saved: x${fx(st.multiplier)} → rate ${D.rate.default}${Object.keys(D.rate.chapters).length ? ' + chapters' : ''}. Apply with vh_bridge.py pace.`);
    } catch (e) { toast('Could not save the pace: ' + e.message, true); changed(); }
  }
  async function clearSaved() {
    saveBtn.disabled = true;
    try {
      await api(`/api/project/${ctx.projectId}/tweaks`, { method: 'PATCH', body: { pace: null } });
      saved = null; justSaved = false; changed(); toast('Saved pace cleared');
    } catch (e) { toast('Could not clear the saved pace: ' + e.message, true); changed(); }
  }
  async function copy() {
    if (!D) return;
    const text = paceSummaryText({ title: ctx.title, saved: status === 'pending' && sameAsSaved() ? saved : null, state: st, baseline: known ? baseline : { default: 1 }, result: D.rate, rangesByBridge: D.rangesByBridge, chapters: B.chapters, proj: D.proj, film: B.film, rushed: D.rushed, target });
    try { await navigator.clipboard.writeText(text); }
    catch { const ta = h('textarea', { style: { position: 'fixed', left: '-9999px' } }); ta.value = text; document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch { } ta.remove(); }
    toast('Copied');
  }

  // ---- the playing chapter (while the tab is visible) + the speed readout; the video length once known
  let curRow = -1;
  const poll = setInterval(() => {
    if (dead || !B) return;
    const d = ctx.dur() || 0; if (Math.abs(d - lastDur) > 0.05) { rebuild(); return; }
    if (!el.isConnected || !el.closest('.rv2-pane.on')) return;
    const k = chapterIndexAt(B.chapters, ctx.now());
    if (k !== curRow) {
      for (const e of rowEls[curRow]?.els || []) e.classList.remove('on'); rowEls[curRow]?.grp.removeAttribute('aria-current');
      curRow = k; for (const e of rowEls[k]?.els || []) e.classList.add('on'); rowEls[k]?.grp.setAttribute('aria-current', 'true');
    }
    const sp = ctx.speed?.() ?? 1, f = active() ? D.mAt(ctx.now()) : 1, show = active() && Math.abs(sp - 1) > 1e-9;
    playing.hidden = !show; if (show) { const t = `playing at ${r3(sp * f)}x (speed ${sp} x pace ${fx(f)})`; if (playing.textContent !== t) playing.textContent = t; }
  }, 250);

  const active = () => previewOn && canPreview;
  api(`/api/project/${ctx.projectId}/tweaks`).then(tw => {
    if (dead) return;
    saved = tw?.pace && typeof tw.pace === 'object' ? tw.pace : null;
    if (saved && paceStatus(saved, baseline, pm.applied) === 'pending') loadSaved(); else changed();
  }).catch(() => { });
  setTimeout(() => { if (!dead && !B) rebuild(); }, 0);   // the page's dur() / now() exist only after it is built

  return {
    el,
    setTranscript(tr) {
      if (dead) return;
      const W = tr?.ok && Array.isArray(tr.words) ? tr.words.filter(w => Array.isArray(w) && Number.isFinite(+w[0]) && Number.isFinite(+w[1])).map(w => [+w[0], +w[1], w[2]]) : [];
      estimated = !W.length && !!tr?.phrases?.length;
      words = (W.length ? W : estimated ? wordsFromPhrases(tr.phrases) : []).sort((a, b) => mid(a) - mid(b));
      hasTr = words.length > 0; rebuild();
    },
    multAt: t => D ? D.mAt(t) : 1,
    active,
    chapterAt: t => B ? chapterIndexAt(B.chapters, t) : -1,
    destroy() { if (previewOn) { previewOn = false; ctx.onPreview?.(false); } dead = true; clearInterval(poll); pushTimeline.cancel(); notify.cancel(); ctx.timeline?.setPace?.(null); },
  };
}
