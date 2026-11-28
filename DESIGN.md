# VideoHub Design Language

> A local, dark studio where one YouTube creator reviews drafts for hours, usually in a dim room. They watch, leave notes, mix sound and tune speech pace.

Maturity: L1 (this file).
- Tokens: `ui/style.css` `:root`
- Hub and base component rules: `ui/style.css`
- Editor rules: `ui/review.css` (the "Quiet Hierarchy" refresh block at the end overrides older rules above it)
- Pace rules: `ui/review/pace.css` (tokens only; the Pace tuner owns it)
- Thumbnail Studio: `ui/thumbstudio.css`

## 1. Visual Theme

**Theme statement:** quiet, precise review console.

**Character:**
- The film is the brightest thing on screen. Every piece of chrome steps back from it on a tonal dark ladder.
- One warm orange means "act here" or "you changed this", and nothing else competes with it.
- Hierarchy comes from weight and text colour before size.
- Every number uses tabular numerals (times, wpm and levels in the mono face), so values can be compared at a glance.

**References:** DaVinci Resolve (Edit and Fairlight pages), Frame.io review, Linear (dark), the Final Cut Pro inspector, Material 3 tonal elevation.

---

## 2. Color Palette

All values were checked with the WCAG 2.1 formula. Ratios are against the named surface.

### Surfaces (darkest to lightest)
| Token | Value | Usage |
|-------|-------|-------|
| `--well` | #0b0c0f | Recessed beds: video stage, thumbnails, timeline canvas, overview, inputs, `.segs`, readouts |
| `--bg` | #111216 | Page, editor tab body |
| `--panel` | #17181d | Sidebar, top bar, transport, tools rail, tip bar, Pace tab cards (`.pc-card`), timeline heads and ruler |
| `--row` | #1a1b21 | Row hover, the row under the playhead |
| `--card` | #1f2128 | Cards, panels, tiles, side panel, buttons, popovers |
| `--card2` | #262831 | Hover, selected seg or nav item, toasts |
| `--sel` | #2c364c | Selected list row or chapter |
| `--tip-bg` | #2e313b | Tooltips (`.vh-tip`) |

### Lines
| Token | Value | Usage |
|-------|-------|-------|
| `--rowline` | #2a2c34 | Table and list row separators |
| `--border` | #33363f | Hairlines around surfaces (decorative, 1.33:1) |
| `--border2` | #4a4e5c | Default button edge, hover edge, popover and modal edge, dashed disabled edge |
| `--ctrl-border` | #707483 | Edge of anything you type into or choose from: 3.46 on card, 3.16 on card2, 4.20 on well (meets 1.4.11) |
| `--track` | #30323c | Progress and meter tracks |
| `--hair-hi` | rgba(255,255,255,.16) | Splitter hover and drag |
| `--faint` | #5d606b | Decorative ticks, detents and the lane-bar fallback only. Never text |

### Text
| Token | Value | on card2 / card / bg | Usage |
|-------|-------|------|-------|
| `--text` | #e8e8ee | 12.03 / 13.17 / 15.34 | Data, titles, active labels |
| `--text-2` | #c6c8d1 | 8.80 / 9.63 / 11.22 | Secondary data: track names, chapter titles, chips, nav counts |
| `--muted` | #a3a6b3 | 6.06 / 6.63 / 7.72 | Labels, eyebrows, inactive tabs and nav, ghost buttons |
| `--dim` | #8e919d | 4.68 / 5.12 / 5.96 | Hints, placeholders, disabled text, arrows |
| `--on-accent` | #1a1006 | 7.50 on accent | Text on orange fills |

### Brand (accent)
| Token | Value | Usage |
|-------|-------|-------|
| `--accent` | #f08a3c | One primary action per view, play button, selection underline, "changed by you" values, Pace preview curve |
| `--accent-hover` | #f39a55 | Primary hover (8.53:1 with on-accent) |
| `--accent-press` | #e07a2c | Primary active (6.24:1) |
| `--accent-bg` | #3a2717 | Tint behind accent text (5.67:1): toggled tools, Preview on |
| `--accent-line` | rgba(240,138,60,.45) | Accent hairlines: selected note, composer, quick note, pinned A/B, Add note edge |
| `--focus` | #ffb072 | Focus ring, 2px at a 2px offset (8.96 on card, 10.43 on bg) |

### Semantic Colors (foreground on its own tint)
| Role | Foreground | Tint | Ratio | Also used as |
|------|----|------|-------|-------|
| Success / in band | `--green` #46c480 | `--green-bg` #173322 | 6.18 | `--live` (running, new) |
| Warning / fast | `--yellow` #e6c14d | `--yellow-bg` #362e14 | 7.77 | `--warn`, solo, in/out range, `--pace-fast` |
| Error / rushed | `--red` #f06a6a | `--red-bg` #341819 | 5.40 | mute, `--pace-rushed` |
| Info / slow | `--blue` #609cff | `--blue-bg` #18263d | 5.56 | links, A/B compare, info panels, `--pace-slow` |
| Published | `--violet` #a68cff | `--violet-bg` #2a2340 | 5.53 | published and web pills |

### Special
| Token | Value | Usage |
|-------|-------|-------|
| `--playhead` | #ff5c6c | Playhead in every lane, the ruler and the overview (CSS and canvas) |
| `--clip-sel` | #3fc8bb | Canvas only: selected clip stroke and snap guide |
| `--pace` | #8fa3c8 | Pace lane bar and current wpm curve (7.68 on well) |
| `--pace-band` / `--pace-band-edge` | rgba(70,196,128,.10) / rgba(70,196,128,.40) | Target wpm band fill and edges |
| `--pace-preview` | var(--accent) | Previewed wpm curve |
| `--pace-slow` / `--pace-fast` / `--pace-rushed` | blue / yellow / red | Out-of-band bars and chapter status dots |

---

## 3. Typography

**Font families (system fonts only, so it works offline):**
- Display (`--font-display`; h1, logo, tile values): "Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif
- Body (`--font`): "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif
- Mono (`--mono`; times, wpm, rates, levels, paths, counts): "Cascadia Mono", "Cascadia Code", Consolas, ui-monospace, monospace

**Type scale:**
| Token | Size | Weight | Line height | Usage |
|-------|------|--------|-------------|-------|
| `--fs-2xs` | 11px | 600 | 1.2 | Eyebrows (`.eyebrow`, `.tile .k`, `table.t th`, `.rv2-glabel`: uppercase, .06em, --muted), collapsed lane names, badges, kbd, level chips |
| `--fs-xs` | 12px | 400/500 | 1.35 | Meta, pills, hints, tooltips, lane names |
| `--fs-sm` | 13px | 400 | 1.45 | Tabs, segs, tables, side-panel body, transport timecode |
| `--fs-md` | 14px | 400/600 | 1.45 | Body (the base), buttons, card titles, film title in the top bar |
| `--fs-lg` | 16px | 600 | 1.25 | h2, logo |
| `--fs-xl` | 22px | 600 | 1.25 | h1, stat tile values, the Pace tab's film wpm (`.pc-big`, mono) |

**Weights:**
- `--fw-reg` 400
- `--fw-med` 500: pills
- `--fw-semi` 600: titles and active labels
- `--fw-bold` 700: M/S chips only

Numbers always use `font-variant-numeric: tabular-nums` (`.mono`, `td.num`, `.thumb .dur`, `.tile .v`, `.tl2-lvl`, `.zpct`, `.tc`).

---

## 4. Components

| Component | Purpose | Key variants |
|-----------|---------|-------------|
| Button (`button`) | Actions | default (card, border2, 30px min height in the hub), `.primary` (accent, one per view), `.ghost` (muted text), `.danger`; disabled is neutral and dashed with `--dim` text, never dimmed orange |
| Input / select / textarea | Text entry | on `--well` with `--ctrl-border`; focus border `--focus`; select uses an SVG chevron (native under forced colours) |
| Range | Sliders | `accent-color: --accent`; the transport volume uses `--text` |
| Segmented (`.segs .seg`) | Mutually exclusive choice | well track, 24px segs; `.on` = card2 + 2px accent underline; `.pin` = accent-line ring |
| Tabs (`.rv2-tab`) | Side panel sections | flat; hover = border2 underline; `.on` = text + 2px accent underline; `.rv2-badge` count pill |
| Pill (`.pill`) | Status | approved/fixed/final, review/open, reopened, revision/claude, published/web, in-progress/preview, done/archived, silent, clip, fam; ok/warn/bad/info (Pace); `button.pill` for clickable ones |
| Card (`.card`) | Project in the grid | 1px border that lifts to border2 on hover, thumb on well, body, cardfoot with `.cardbtn` |
| Panel / tile / rule / empty | Grouped content | all bordered `--r-lg`; tile `.k` eyebrow, `.v.zero` de-emphasised; `.empty` is a dashed, transparent box with a title, a line and an optional action |
| Table (`table.t`) | Lists | eyebrow heads, `--rowline` separators, `.isnew` live tint; tables scroll inside their `.panel` |
| Nav (`.nav a`) | Hub navigation | `.on` = card2 + semibold + inset 2px accent bar; `.count` mono pill (card2 / text-2); editor rail = 48px with masked 18px SVG glyphs |
| Top bar (`.rv2-top`) | Editor header | film title as the anchor, ghost secondary buttons, `.rv2-render` primary |
| Tools rail (`.rv2-tools .tb`) | Drawing tools | `.on` = accent-bg / accent / accent-line |
| Tip bar (`.rv2-tip`) | First-run hint | panel surface, accent "Tip", kbd chips on card |
| Transport (`.rv2-transport`) | Playback | `.play` accent pill, `.tc` mono well, `.tp-note` (card + accent-line), `.tp-shuttle`, range `button.on` yellow, A/B `.tbtn.on` blue |
| Timeline (`.tl2-*`) | Tracks | well bed, panel heads and ruler, lane head with a 3px `--c` bar, `.tl2-ms` solo (yellow) and mute (red), `.tl2-lvl` mono well chip (`.chg` accent), neutral overview window |
| Pace lane (`.tl2-head[data-id=pace]`, "Pace (wpm)") | WPM over the film | a 44px timeline row on a fixed 110-230 wpm scale: target band, rushed tint, the curve (accent while a multiplier is set), chapter rules |
| Pace tab (`.rv2-pace`, the side panel's 4th fixed tab) | Tune speed | `.pc-head` (film wpm `.pc-big`, state pill, saved pill `.pc-saved`, notes); `.pc-ctl` (Whole film / Per chapter `.segs`, `.pc-range` + `.pc-num`, `.pc-nb` nudge group, readout, `.pc-prev` toggle, `.pc-out` outcome); `.pc-chs` chapter table (`.pc-grp` per chapter: title row with the per-chapter `.pc-num-sm` and ↺ reset, numbers row wpm / length / rate / mult); `.pc-footcard` (Reset, Copy for Claude, Save pace), sticky at the bottom of the pane |
| Pace chip (`.tp-pace`) | Preview is on | accent pill in the transport, `data-pri` 8 so it outlasts the speed select; click opens the Pace tab |
| Popover (`.rv2-pop`, `.quick`, `.sedit-panel`, `.ascan-panel`, `.tl2-tip`) | Floating tools | opaque card, border2 (`.quick` accent-line), shadow-2 |
| Tooltip (`.vh-tip`) | Hints | dark `--tip-bg`, border2 |
| Toast (`.toast > div`) | Status | 3px left bar: default border2, `.err` red, `.ok` green; enters with opacity + 6px rise |
| Modal (`.modal`, side-peek) | Dialogs | r-xl, shadow-3, backdrop rgba(5,6,8,.6) |
| Thumbnail templates (`.template-actions`) | Gallery | the per-card "Apply Template" stays card2 until its card is hovered or focused, then turns accent |

---

## 5. Layout

**Grid:**
- **Hub:** a 210px sidebar plus a fluid main area. `.page` is at most 1500px wide, with padding 22px 28px 60px.
- **Editor:** a no-scroll CSS grid, `.rv2`, in four rows:
  1. the top bar
  2. the tools rail, the stage, the x-splitter and the side panel (`--side-w`, default 340px)
  3. the y-splitter
  4. the dock (`--dock-h`: default 38% of the window height, kept between 200 and 420px). The dock holds the timeline; the Pace tuner lives in the side panel's Pace tab, with its wpm lane as a timeline row.

**Spacing base unit:** 4px, with 2px (`--sp-0`) and 6px (`--sp-1h`) half steps.
- Scale: 2 / 4 / 6 / 8 / 12 / 16 / 20 / 24 / 32.
- Inside a group: 4-8px. Between groups: 12-16px. Between page sections: 24px.

**Control heights:**
- `--ctl-h` 30px: buttons, inputs, top bar and transport controls
- `--ctl-h-sm` 24px: segs, chips, note actions, stepper buttons
- Lane rows: 24-44px

**Radius:** no other radii are allowed in new rules.
- `--r-xs` 4px: kbd, thumb badges
- `--r-sm` 6px: segs, M/S chips, card icon buttons
- `--r` 8px: buttons, inputs, toasts, tooltips
- `--r-lg` 10px: cards, panels, strips, timeline, popovers
- `--r-xl` 12px: modals
- `--r-pill`: pills, badges, play button, scrollbar thumbs

**Density mode:**
- Editor: compact, with 12-13px text and 24-30px controls.
- Hub pages: default, with a 14px base.

---

## 6. Depth

In this dark UI, depth is tonal: well < bg < panel < card < card2. Recessed wells hold the content (film, tracks, values, inputs), and shadows appear only on floating layers.

**Elevation scale:**
| Token | Value | Usage |
|-------|-------|-------|
| none | none | All docked surfaces (panels, cards, strips) |
| `--shadow-1` | 0 1px 2px rgba(0,0,0,.35) | Play button only |
| `--shadow-2` | 0 6px 24px rgba(0,0,0,.45) | Popovers, tooltips, toasts, `.quick`, `.tl2-tip` |
| `--shadow-3` | 0 10px 32px rgba(0,0,0,.55) | Modals, side-peek, `.downbar`, cleanbox, thumbnail canvas |
| `--ring` | 0 0 0 2px var(--bg), 0 0 0 4px var(--focus) | Focus inside overflow:hidden parents (M/S chips, card buttons, Pace chapter-table buttons). Selected segs and side tabs, whose parents clip, use an inset ring: `inset 0 0 0 2px var(--focus)` plus their accent underline |

**Layering order (z-index):**
| Layer | z-index | Token |
|---|---|---|
| Video stage internals (zoom control 7, quick note 6, text input 5) | 1-8 | `--z-stage` 8 |
| Modal | 40 | `--z-modal` |
| Toast | 50 hub / 60 editor | `--z-toast`, `--z-toast-ed` |
| Timeline tooltip, down bar | 70 | `--z-tip` |
| Popovers | 75 | `--z-pop` |
| Side-peek sidebar | 80 | `--z-peek` |
| `.vh-tip` | 9999 | `--z-top` |

---

## 7. Do's and Don'ts

### Do
- Keep the film and the timeline in `--well`. The chrome around them stays on `--panel` or `--card`.
- Use exactly one `button.primary` per view: Render, Send to Claude, Save pace (Pace tab), or a page's main action. A chooser (presets, modes) is `.segs` with `.seg.on`, never `.primary`.
- Colour a value `--accent` when the user changed it from its default: levels, rates, chapter overrides, the Pace preview curve.
- Pair every status colour with text. Pills say "In band", "Rushed - 0:41-0:58" or "Slow", and rushed spans carry a tooltip.
- Use the pace colours consistently: blue slow, green in band, yellow fast, red rushed (more than 15 wpm above the target maximum).
- Show every time, wpm, rate and level in `--mono` with tabular numerals, right-aligned in columns.
- Build new strips as one row with `fitRow` / `data-pri`. Build new lanes as `.tl2-head` rows with a `--c` bar.
- Put inputs, segs and readouts on `--well` with `--ctrl-border`, so they read as places to type or choose.
- Draw focus with the global `--focus` ring, or with `--ring` inside clipped containers.
- Use the 16px stroke SVG set through `svg()` for every icon (1.6px stroke, currentColor).

### Don't
- Don't rename or remove any CSS custom property or class name, because JS builds the DOM with them. Change values or add tokens instead.
- Don't use emoji as icons anywhere in the chrome.
- Don't dim a primary button with opacity to show it is disabled. Use the neutral dashed disabled style.
- Don't use `--dim` for text smaller than 12px on `--card2`, and never use `--faint` for text.
- Don't add hex or rgba literals in CSS or canvas code. Add a token instead. (Film overlays drawn on the picture itself, such as captions and frame tags, keep black/white scrims.)
- Don't add a second accent hue, teal included. Teal survives only as the canvas token `--clip-sel`.
- Don't put gradients, glows or hover lifts on docked surfaces.
- Don't use `transition: all`. Don't animate layout properties, numbers or pace curves.
- Don't use blue for input focus; focus is `--focus`. Blue means info, link, slow or A/B compare.
- Don't stack more than one level of boxed sections inside a side panel.

---

## 8. Responsive

**Strategy:** desktop-first. This is a PC review tool, typically used at 1280px and wider in Chrome or Edge. Rows never wrap; they hide low-priority items instead.

**Key adaptations:**
| Element | Narrow | Wide |
|---------|--------|------|
| Hub sidebar | 160px at 850px and below. In the editor it is a 48px icon rail, and ☰ opens the side-peek | 210px with labels |
| Editor top bar and transport | `fitRow` moves `data-pri` items into the ⋯ menu | All items inline |
| Side panel | 280px (`.rv2-narrow`); tabs shrink to an ellipsis, then the strip scrolls | 340px default, sized by the splitter |
| Tools rail | A container query hides the labels and squeezes the buttons, then the rail scrolls | Full rail |
| Pace tab | The pane scrolls; the footer with Save pace stays pinned at its bottom. The per-chapter multiplier sits on each chapter's title row, so the numbers row keeps four short columns | Same |
| Hub grids and tables | `.grid` auto-fills minmax(250px,1fr); tables scroll inside their panel | Same, with more columns |
| Modals | min(560px, 92vw) | 560px |

**Side tabs:** the four fixed tabs (Notes, Sounds, Selected sound, Pace) carry text labels only; the open tab never shrinks, the others shrink to an ellipsis (full label in the title).

**Overflow cue:** `sidepanel.js` sets `.rv2-pane.ovf` while the open pane has more below than it shows (a 16px fade). The Pace pane skips the fade: its pinned footer is the cue.

---

## 9. Agent Prompt Guide

**When generating UI for this project, agents must:**
- Use tokens from Sections 2-6. Never use raw hex or pixel values outside the token block; canvas code reads tokens through getComputedStyle.
- Write English UI copy and compact ES-module code. The UI never imports server/ or Node modules.
- Reuse the components in Section 4 before adding classes. New classes get a feature prefix, such as the Pace tab's `.pc-*` (scoped under `.rv2-pace`).
- Respect `prefers-reduced-motion` and keep focus visible.
- Run `npm test` and `node --check` on changed files.

**Invariants (change these only by updating this file):**
- Existing custom property and class names are permanent.
- The film is the brightest element. No chrome surface is lighter than `--card2`, except tooltips.
- There is one accent (#f08a3c) and one primary action per view. Accent text means "changed by you".
- `--playhead` is the same colour in CSS and on the canvas.
- Every text token passes 4.5:1 on every surface it is used on. Every interactive edge and state indicator passes 3:1.
- Pace preview never re-renders. Saving writes `rate` to the pipeline's decisions, where new rate = current rate x multiplier.

**Open questions / known gaps:**
- Chrome emoji still come from JS (`review.js` top-bar labels, the tip "👆", `renderbtn.js`, `app.js` card buttons and folder links). Only the editor rail glyphs are SVG so far.
- `timeline.js` still paints its canvas with literals (#16171c fills, #0d0e12 row lines, #121318 ruler, PLAY and #25d0c2). They should move to the well family and read `--playhead` / `--clip-sel` once via getComputedStyle. The Pace lane's `PACE_BAND`, `PACE_BAND_EDGE`, `PACE_RUSH` and `PACE_PREVIEW` (timeline.js) are literals too; they mirror `--pace-band`, `--pace-band-edge`, `--red` and `--pace-preview`.
- `.tile .v.zero` is styled but needs JS to set the class.
- Thumbnail Studio is not yet fully mapped to the scales; only its literals are mapped.
- Should `--live` stay merged into `--green`, or return to a distinct #7ee787?
- A 13px editor base may be too small at 100% Windows scaling. `--fs-sm` is the single setting to change.

---

## 10. Motion

**Durations:**
- fast, 100ms: hover, press, focus
- base, 160ms: popover and toast entry
- slow, 240ms: modal

**Easing:**
- standard: `cubic-bezier(.2,0,0,1)` (`--ease`)
- exit: `cubic-bezier(.4,0,1,1)` (`--ease-in`)

**Signature transitions:**
- The toast enters with opacity plus translateY(6px).
- The card border colour changes on hover.
- Multiplier changes redraw the curve and numbers instantly.

**Reduced motion:** under `prefers-reduced-motion: reduce`, the duration tokens become 0 and a global rule forces .01ms transitions and animations. Spinners become a static state.

Only `transform`, `opacity` and colours are animated.

---

## 11. Voice & Tone

**Voice:** plain, brief, specific. Say what will happen and where.

**Terminology:**
| Use | Avoid |
|-----|-------|
| Pace, words per minute (wpm) | Tempo, speed score |
| Rate (the pipeline's speed factor, e.g. 1.21x) | Speedup, playback rate |
| Multiplier (a previewed change, e.g. x1.05) | Delta, factor |
| Target band | Goal range |
| Rushed / Slow / In band | Too fast!, Bad |
| Chapter | Section, segment |
| Render | Export, build video |
| Note | Comment, ticket |

**Microcopy:**
- Buttons are sentence-case imperative verbs: "Save pace", "Send to Claude", "Reset".
- Show counts in labels: "Send to Claude (3)".
- Status lines state the effect: "Writes rate to decisions on the next build".
- Errors say what failed and what to do next.
- Formats: times as m:ss, rates as 1.21x, wpm as whole numbers.
