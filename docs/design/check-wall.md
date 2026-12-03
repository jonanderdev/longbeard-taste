# Design check: the Wall (build)

Run on 2026-12-03, build mode, over every Ready frame on Figma's Screens — Library page. The
build was the dashboard served locally against the made-up test library
(`TASTE_CONFIG=taste.test.config.json`), shot at 1440×900 and 390×844, light and dark, and
compared with each frame on meaning (structure, tokens, copy, states), not pixels.

## Frames and what was compared

| Frame | Built state | Widths | Themes |
|---|---|---|---|
| Library · Desktop — Default | the wall | 1440, 390 | light, dark |
| Library · Phone — Default | the wall | 390 | light, dark |
| Library · Desktop — Selecting | three cards selected, the selection bar | 1440 | light, dark |
| Library · Phone — Selecting | the same | 390 | light, dark |
| Library · Desktop — Empty | a part with no cards; a search with no match | 1440, 390 | light, dark |
| Library · Desktop — Loading | the library held back | 1440, 390 | light, dark |
| Library · Desktop — Error | the library refused | 1440, 390 | light, dark |
| Library · Desktop — Editing several | Edit several drawer (sheet on a phone) | 1440, 390 | light, dark |
| Library · Desktop — Menu open | the ··· card (sheet on a phone) | 1440 | light, dark |
| Library · Phone — Menu open | the ··· sheet | 390 | light, dark |
| Library · Desktop — Unsaved change, Agent picked badge | two stars changed, the save bar; PICKED bricks | 1440, 390 | light, dark |
| Library · Desktop — More filters | the drawer (sheet on a phone) | 1440, 390 | light, dark |
| Library · Desktop — Add websites | the drawer (from the ··· sheet on a phone) | 1440, 390 | light, dark |
| Card · Desktop — Default / Phone — Default | a card with part crops | 1440, 390 | light, dark |
| Card · Desktop / Phone — Scrolled to More like this | the same, scrolled | 1440, 390 | light, dark |
| Card · Desktop — To review | a To review card | 1440, 390 | light, dark |

## Floor (measured)

- `rules.mjs` (sideways scroll, targets, labels, focus, placeholder copy, clipped text, text size)
  on the wall, a card, a To review card and an Agent picked card, at 1440 and 390, two rounds.
- `screen-contrast.mjs` on the same pages at both widths, light and dark (dark forced in Chrome):
  every text read, none under AA, none left unread.
- The states no address reaches (selection bar, save bar, Edit several, ··· menu, More filters,
  Add websites, Empty, Error) were measured in the browser at both widths and both themes:
  visible labels, 24px targets, text contrast on its ground, text size, a focus ring on Tab.

## Found and fixed

| Rule | Hard/soft | Where | Fix made |
|---|---|---|---|
| Fidelity: faithful | hard | Menu open, the ··· button stayed an outline pill while the menu was open | Pressed while open: ink fill, on-ink icon (desktop and phone) |
| Fidelity: faithful (copy) | hard | Empty, a part with no cards said "Nothing matches" | The frame's words: "Nothing with a menu yet", "Cards you tag with the Menu part show here.", Show everything |
| Floor: apps (where you are) | hard | Card · To review, opened from its address, marked Library in the tabs | The card's own tab is marked; a tab on a card page now goes to that tab's wall (it did nothing before) |
| Floor: labels | hard | Card page and Edit several, Add a tag had only a placeholder | The Tags heading is the field's label |
| Floor: targets | hard | Phone top bar, the mark was 14px wide | 24px wide, same place |
| Floor: targets | hard | Search field's input was 21px high inside the 44px field | The input fills the field's height |
| Floor: targets | hard | More filters' row and Edit several's tags: the word 21px high, × and + 22px | The word fills the pill's height; × and + are 24px |
| Floor: focus | hard | Desktop ··· menu items showed focus only as the mat fill (about 1.1:1) | 2px ink ring inside the item, as the phone sheet has |
| Floor: text | warn | Card · To review, the found line at 13.5px | Drawn so in the Ready frame (type/small): marked `data-board-size`, reported with its measure |
| Floor: text | waived by mark | Card · Phone, the picture strip cuts "Full page" at the screen edge | The strip scrolls sideways on purpose: marked `data-crop` |

## Open

| Rule | Hard/soft | Where | Fix |
|---|---|---|---|
| Floor: labels | hard | Search, at every width: the field has an icon and a placeholder, no visible label (at 1440 the "/" hint only hides it from the script) | Needs a design decision: a visible label for search, or the owner's yes to the icon-led field as drawn |
| Floor: targets (apps) | reported | With `--app` (44px touch targets), the phone's pills, tabs and round buttons (32–34px) fall short | DESIGN.md sets 32px targets for this page; the web floor (24px) passes. Needs the owner's call if the phone should meet 44 |

## Deliberate differences (kept, not bugs)

- The card page shows "What a designer comes to it for" (categories) between Parts and Layout,
  only when the library has categories. The frames' library had none; the feature is kept.
- Desktop default and the card page carry the ··· button at the end of the top bar; the first
  frames lack it, the Menu open frames and DESIGN.md add it. On the phone's card page it takes
  the filter icon's place, as DESIGN.md's menu says.
- The menu shows Export edits only on a hosted page with edits kept in the browser (DESIGN.md:
  "only when there are edits"); locally the save bar does that job, so the 1440 shot has none.
- Add websites' muted line says what happens next in the mode it runs in ("captured now, on this
  machine" locally); the frame shows the hosted wording.
- Edit several shows "New and to review · Keep them" only when the selection holds such cards.
- More filters shows a group only when the cards have values for it; the test library has no
  layout, type style or look values, so those groups are absent from the shots.
- A starred card's star stays on its brick at rest and while selecting (DESIGN.md: a star that
  is on stays); the frames show no starred card.
- The filter row adds Starred after Gallery (the frame's row is cut before it).
- Pictures are the test library's made-up ones, not the frames' stand-ins.

## Not checked

- Real touch on a phone (long press, sheets by drag): only Chromium's touch emulation.
- Safari and Firefox; only Chromium was used.
- Reduced motion, and the motion itself (bars away, caption rise, sheet): not measured here.
- Focus contrast measured as present (2px ink), not its 3:1 against every ground.
- Frame mode (Figma tokens bound to variables, the Figma dark mode): not part of a build check.
- The owner's real library was not used; long names and many tags were seen only as the test
  library has them.
