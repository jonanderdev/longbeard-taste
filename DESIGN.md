---
version: alpha
name: Taste
colors:
  primary: "{colors.light.ink}"
  light:
    primary: "{colors.light.ink}"
    bg: "#ffffff"
    mat: "#f3f1ef"
    mat-2: "#ebe8e5"
    chip: "#eae8e6"
    ink: "#0f0f0f"
    muted: "#6b6866"
    line: "#e4e1de"
    line-strong: "#cfcbc7"
    on-ink: "#ffffff"
    on-ink-muted: "#bdbab7"
    bar-pill: "#2a2a2a"
    float: "#ffffff"
  dark:
    primary: "{colors.dark.ink}"
    bg: "#111112"
    mat: "#1b1b1d"
    mat-2: "#262629"
    chip: "#262629"
    ink: "#ececea"
    muted: "#9d9d99"
    line: "#2c2c2f"
    line-strong: "#3a3a3e"
    on-ink: "#111112"
    on-ink-muted: "#55554f"
    bar-pill: "#d6d6d2"
    float: "#303034"
typography:
  body:
    fontFamily: Inter Tight
    fontSize: 15px
    fontWeight: 500
    lineHeight: 1.4
  small:
    fontFamily: Inter Tight
    fontSize: 13.5px
    fontWeight: 500
    lineHeight: 1.3
  count:
    fontFamily: Inter Tight
    fontSize: 12.5px
    fontWeight: 500
    lineHeight: 1.2
  label:
    fontFamily: Inter Tight
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.3
  logo:
    fontFamily: Inter Tight
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.2
  name:
    fontFamily: Newsreader
    fontSize: 24px
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: -0.01em
  section:
    fontFamily: Newsreader
    fontSize: 30px
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: -0.015em
  why:
    fontFamily: Newsreader
    fontSize: 21px
    fontWeight: 500
    lineHeight: 1.35
rounded:
  pill: 999px
  brick: 12px
  field: 12px
  search: 14px
  mat: 16px
spacing:
  "2xs": 4px
  xs: 6px
  sm: 8px
  md: 10px
  lg: 12px
  xl: 20px
  "2xl": 64px
motion:
  bars:
    duration: 280ms
    timingFunction: cubic-bezier(.2,.7,.2,1)
  hover:
    duration: 150ms
    timingFunction: ease
  rise:
    duration: 200ms
    timingFunction: ease
  sheet:
    duration: 350ms
    timingFunction: cubic-bezier(.2,.7,.2,1)
  select:
    duration: 180ms
    timingFunction: cubic-bezier(.2,.7,.2,1)
---

# Design

Figma: https://www.figma.com/design/VimnliFjyQhNlKzpIvqy6J. Figma is the truth for screens. This file is the rules behind them.

## Idea
Your references come first: a wall of pictures at their own shape, with words only when you ask for them.
- ownable: the mat. Every picture sits on the same warm grey, so posters, phones and sites of any shape read as one wall.

## Principles
- Pictures at their real shape, edge to edge in columns. No words under a picture; its name and parts come on hover (desktop) or on its own page.
- One control shape: the pill. Black when on, warm grey at rest. No accent colour.
- Type is the main filter. The fixed row holds the types and parts used on every site; more are one click away.
- Editing sits beside the picture, on one screen, with no scrolling to reach a field.
- The bars step aside while you look (scroll down) and come back when you reach for them (scroll up).

## Voice
- plain, short, yours
- "Kept 3. Save to put them in your library." Never: "Awesome! Your inspiration has been curated ✨"

## Colour
| Token | Light | Dark | Use |
|---|---|---|---|
| color/bg | #ffffff | #111112 | page ground, bars |
| color/mat | #f3f1ef | #1b1b1d | under every picture, search, fields |
| color/mat-2 | #ebe8e5 | #262629 | pill hover, a pressed segment in dark |
| color/chip | #eae8e6 | #262629 | pills at rest, current tab |
| color/ink | #0f0f0f | #ececea | text, pressed pills, buttons, focus ring |
| color/muted | #6b6866 | #9d9d99 | counts, secondary words, placeholders |
| color/line | #e4e1de | #2c2c2f | hairlines, outline pills |
| color/line-strong | #cfcbc7 | #3a3a3e | an outline pill on hover |
| color/on-ink | #ffffff | #111112 | text on a pressed pill or button |
| color/on-ink-muted | #bdbab7 | #55554f | a count on a pressed pill |
| color/bar-pill | #2a2a2a | #d6d6d2 | pills inside the selection bar |
| color/float | #ffffff | #303034 | caption, star and select circles over a picture (at 95%) |

Contrast (scripts/contrast.mjs, at AA):
- color/ink on color/bg: 19.16:1 AAA (dark 15.95:1 AAA)
- color/ink on color/mat: 17.01:1 AAA (dark 14.53:1 AAA)
- color/ink on color/chip: 15.68:1 AAA (dark 12.75:1 AAA)
- color/muted on color/bg: 5.53:1 AA (dark 6.93:1 AA)
- color/muted on color/mat: 4.90:1 AA (dark 6.31:1 AA)
- color/muted on color/chip: 4.52:1 AA (dark 5.54:1 AA)
- color/on-ink on color/ink: 19.16:1 AAA (dark 15.95:1 AAA)
- color/on-ink-muted on color/ink: 9.92:1 AAA (dark 6.34:1 AA)
- color/on-ink on color/bar-pill: 14.35:1 AAA (dark 12.94:1 AAA)
- color/ink on color/float: 19.16:1 AAA (dark 11.10:1 AAA)
- select circle ring (#7b7b7b over white): 4.23:1, non-text, passes 3:1

## Type
| Token | Face, weight | Size / line height | Tracking | Use |
|---|---|---|---|---|
| type/body | Inter Tight, 500 | 15 / 1.4 | | controls, captions, fields |
| type/small | Inter Tight, 500 | 13.5 / 1.3 | | result count, hover detail, small pills |
| type/count | Inter Tight, 500 | 12.5 / 1.2 | | numbers in pills and tabs (tabular) |
| type/label | Inter Tight, 500 | 12 / 1.3 | | field labels, badges |
| type/logo | Inter Tight, 600 | 16 / 1.2 | | the name in the bar |
| type/name | Newsreader, 500 | 24 / 1.1 | -0.01em | a card's name on its page |
| type/section | Newsreader, 500 | 30 / 1.1 | -0.015em | More like this, page headings (24 on a phone) |
| type/why | Newsreader, 500 | 21 / 1.35 | | your why, read and edited |

- Licence: both are on Google Fonts under the SIL Open Font License; fine for web and app.

## Spacing
- Density: dense. The wall is the page: four to five columns at 1440, two on a phone, 10px between pictures (6px on a phone).

| Token | Value | Use |
|---|---|---|
| space/2xs | 4 | inside badges, between flags |
| space/xs | 6 | between pills, phone gutters between pictures |
| space/sm | 8 | inside the selection bar, phone filter padding |
| space/md | 10 | between pictures |
| space/lg | 12 | phone page edge, filter row padding |
| space/xl | 20 | page edge, between fields on the card page (22) |
| space/2xl | 64 | bar height (58 on a phone) |
| radius/pill | 999 | pills, tabs, the selection bar, circles |
| radius/brick | 12 | a picture on the wall (10 on a phone) |
| radius/field | 12 | inputs, the hover caption (10) |
| radius/search | 14 | search, the why field |
| radius/mat | 16 | the big mat on a card's page |

## Components
- Pill: rest (chip), hover (mat-2), on (ink, white text), outline (line ring), black (a button), small (26 high). Focus: 2px ink ring, 2px out.
- Tab: rest (muted text), hover (ink), current (chip), focus. Library, To review, Agent picked. On a phone: 11 side padding, 2 between, so the three fit.
- Search: mat field, 44 high, an icon, a key hint.
- Filter row: the fixed pills (Website, App, Motion, Poster, Hero, Nav, Menu, Footer, Gallery, Starred) scroll sideways and slide under a clear edge at the end of the row: a 1px color/line-strong hairline with a 24px shadow cast left (black 0, 8% at 60%, 20% at the edge), so a cut pill reads as going under, not broken; More filters sits outside the scroll, icon only on a phone.
- Brick: a picture or clip at its own shape on the mat. The picture overscans the brick by 2px on every side and an inset hairline (ink at 7%) draws the edge, so a picture's own border never meets the rounded corner. Hover: caption card at the bottom (name in type/small, kind and parts in type/count), star circle. Selected: a 3px ink ring and the picture eases to 94% with an 8 radius. A picture still loading shows the bare mat.
- Lead picture: a card leads with what the page is good at. With part crops (hero, menu, gallery, footer…), the wall shows the lead crop (hero first) at its own shape, and the card page shows it on the mat with a strip of the other crops, the phone and menu states, and the full page last, to switch between. Without crops, a picture taller than 2:1 shows its top at 1:2. A full page is never shrunk to fit a mat.
- Select circle: white circle with a ring, top right of a brick. Desktop: on hover or focus. Phone: hidden; a long press (450ms) selects and starts selecting, then a tap selects. Pressed: ink with a white check.
- Selection bar: black pill at the bottom: count, Select all shown, Edit, Remove, Copy for Claude, close.
- Edit several: a 440 drawer from the right over a shaded wall (black at 18%). Star all / Unstar all; tags with how many carry each (k/n), × takes one off all; Add a tag to all; parts as small pills, on (all), dashed ink outline (some), rest (none); projects; Keep them for new, picked or to-review cards; Remove N from library at the foot, asking twice.
- Round button: a 32 floating circle (color/float at 95%, shadow/float) for previous, next and close.
- Select field: a label above an outline pill with a chevron (Layout, Type, Sort).
- Menu ("···"): an icon-only outline pill at the end of the top bar (desktop) or the round button top right (phone). Desktop: a 272 float card under it (radius/search, shadow/float, hairline) with Switch library (chevron), Open a file, Export edits (count; only when there are edits), Theme (System, Light, Dark as three segments, drawn like the columns switch). Phone: a bottom sheet with Add websites, Export, Sort, Switch library, Open a file, Export edits, Theme; the row's More filters then takes the filter icon.
- Save bar (local only): drawn like the selection bar: "3 changes, not saved", Discard (bar pill), Save (on-ink pill). Stacks above the selection bar when both show.
- More filters: the same 440 drawer as Edit several. Your row first (the pinned pills with ×, drag to reorder, Reset row), then Show, Format, Layout, Type style, Light or dark, Shape, Density, Led by, Project, Tags, each pills with counts; a hovered pill shows + to pin it. Foot: count, Clear, Show N.
- Add websites: the same drawer. Addresses one per line (a why after a tab), a Why for all, a muted line on what happens next in this mode, a black Add N sites.
- Review card page: on a To review card the actions start with Like (black) and No (outline), Agent picked with Keep and Remove; no star until it is kept; a muted line under the meta says where and why it was found. Answering goes to the next card in the tab.
- Badge: NEW, CLIP, PICKED (an Agent picked card on the wall; PICKED takes NEW's place, CLIP sits beside).
- Empty and error: a serif line (type/section), one muted sentence, one pill, centred on the ground under the bars.
- Card page: split. Left, the picture on a large mat (sticky on desktop). Right, the name, where it is from, actions, then Why, Tags, Parts, Layout / Type / Move, Projects, Measured. Then More like this as a wall. On a phone, picture first, panel below.
- Card page scroll: the whole page scrolls as one. The bars step aside on scroll down and return on scroll up, as on the library. On desktop the picture's mat stays pinned under the bars while the panel scrolls beside it, and lets go when the panel ends; More like this follows at full width. On a phone nothing is pinned: picture, panel, then More like this. There is no bottom bar.
- Filter pills show their count; a pinned filter with no cards yet shows none.
- Mark: logo.svg as drawn, a white sticker (face and 2px edge) under the black drawing, in both themes.
- Icons: one drawn set, 24 grid, 1.8 stroke, round caps and joins; filled for star and play. No text glyphs as icons.

## Motion
- Little, driven by scroll and hover, quick and soft. CSS only.
- The top bar and filter rows slide away on scroll down (past 220px) and slide back on any scroll up.
- Hover caption fades in and rises 4px; the select circle fades in.
- Reduced motion: no transitions; the bars stay put.

| Token | Duration | Easing | Use |
|---|---|---|---|
| motion/bars | 280 | cubic-bezier(.2,.7,.2,1) | bars away and back |
| motion/hover | 150 | ease | caption, select circle, star |
| motion/rise | 200 | ease | caption's 4px rise |
| motion/sheet | 350 | cubic-bezier(.2,.7,.2,1) | the Edit drawer and phone sheets |
| motion/select | 180 | cubic-bezier(.2,.7,.2,1) | a selected picture easing to 94% |

## Accessibility
- Level: AA. Every contrast pair above meets it. Targets 32px or more (28 for the phone's select circle, inside a larger brick). Every control has a visible focus ring. Labels are visible above every field.

## Imagery
- Your own references: screenshots, posters, phones, clips. Never cropped to a grid shape, never filtered. A clip plays muted in the wall.
- Finish: none. A shadow only on floating things: `box-shadow: 0 1px 3px rgba(0,0,0,.1)` on circles, `0 10px 30px rgba(0,0,0,.22)` on the selection bar.

## Still to supply
- Dark mode: the owner has seen it in the browser (2026-12-03, on the preview of the build).
- Figma type: Inter stands in for Inter Tight in the Figma file (not installed there) — stand-in. Switching the text styles' face replaces it everywhere.

## Decisions

- 2026-12-03 (owner, from the phone preview): a Theme switch in the ··· menu (System by default); the mark keeps its white sticker in dark; on a phone, round buttons 44, pills 40, fields 16px (no zoom on focus), the selection bar shows the number alone with 38 buttons; filters picked in More filters show on the row with ×; a card's page keeps Back in the phone's top bar; filter icon = two sliders; menu icon = two lines (the lower shorter, to the right) that cross into an × while the menu is open; the row's edge hairline black at 32% and no taller than the pills; small pills 34 high on a phone; pictures hold their shape before loading and fade in; with a part filter on, a card leads with its picture of that part.
- 2026-12-02: the Wall direction, its type and colours as first built — Jon's pick.
- 2026-12-02: plain wall with the 2px overscan and inner hairline, not a light mat around each picture — keeps pictures at full size; the mat variant stays in Explorations.
- 2026-12-02: placeholders use color/muted, not a lighter grey — the lighter one read at 3.2:1.
- 2026-12-02: badges at 12px, not 11.5 — the floor.
- 2026-12-02: the filter row ends in a hairline and a soft shadow, not a fade — Jon: a cut pill looked broken; the edge says the row goes on.
- 2026-12-02: no accent colour; buttons black, white in dark — Jon.
- 2026-12-02: color/line-strong added for an outline pill's hover — the concept's #cfcbc7, named so Figma and code share it.
- 2026-12-02: focus ring in Figma is a 2px ink stroke outside the control; the build keeps the 2px offset — Figma has no outline offset.
- 2026-12-02: the top tabs follow the app: Library, To review, Agent picked (the concept had New) — Agent picked shipped in 0.5.0.
- 2026-12-02: Empty, Loading and Error drawn on the desktop library only; the phone uses the same message, centred — the layout does not change by device.
- 2026-12-02: the Cover is the mark, the name and one grey line; the identity board lives on its own Identity page — Jon.
- 2026-12-02: every frame on Screens — Library marked Ready; the filter-row edge shadow made stronger first — Jon.
- 2026-12-02: the pieces the first frames lacked (menu, save bar, More filters, Add websites, review card page, PICKED badge) drawn as Draft frames from the Plan grilling — Jon's answers; Export stays one press, no panel.
- 2026-12-02: cards lead with their part crops (hero, menu, gallery…), the full page last in the strip — Jon: a full page squeezed into the mat was an unreadable strip, and the interesting parts are what he wants.

## Do not
- A brand accent colour, gradients, or coloured tags.
- Words under every picture, or boxed cards.
- Text characters as icons.
- Style or industry families as filters.
