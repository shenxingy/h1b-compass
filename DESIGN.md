# H1B Compass Design System

## Direction

H1B Compass uses **calm analytical cartography**: the map is the dominant
visual object, while controls resemble a compact research instrument. The
interface should feel credible, legible, and fast rather than decorative.

The memorable element is the immediate red-to-green geographic answer. UI
chrome stays neutral so it never competes with the wage and rent data.

## Foundations

### Typography

- UI and body: Geist Sans (`--font-geist-sans`)
- Numeric values and codes: Geist Mono (`--font-geist-mono`)
- Use 12–14px text for dense controls, but never below 10px.
- Headings use weight and spacing rather than oversized type.

### Color

- Page and cards: white, `gray-50`, `gray-100`
- Primary interaction: `blue-600`; focus ring: `blue-400`
- Positive state: `green-600`; warning state: `amber-600`
- Wage choropleth: green → lime → amber → orange → red
- Missing data: `gray-300`; de-emphasized geography: reduced opacity

The semantic map colors in `lib/constants.ts` and `lib/utils.ts` are canonical.
Do not use them decoratively elsewhere.

### Shape, spacing, and touch

- Controls: `rounded-lg`; cards: `rounded-xl`; small tags: pills
- Main spacing rhythm: 4, 8, 12, 16, and 20px
- Primary form controls are at least 32px high.
- Map zoom controls are 40×40px on touch devices.
- A switch row is one full-width button; label and hint activate the switch.

## Responsive Layout

| Width | Layout | Filter behavior |
|---|---|---|
| 320–767px | header, 42dvh map, scrollable results panel | collapsed summary by default; disclosure button controls the entire form |
| 768–1023px | 320px left rail + map | filter form always visible |
| 1024px+ | 320px left rail + expanded map/header metadata | filter form always visible |

Rules:

- The document must never horizontally overflow at 320px.
- Header brand, metro search, and share button must never overlap.
- Framework development indicators stay disabled because their fixed phone
  overlay obscures real controls during interaction testing.
- Collapsed mobile controls use `display: none`, not visual clipping, so hidden
  controls leave both the tab order and accessibility tree.
- Selecting an occupation must restore the occupation trigger into view without
  moving the document or losing focus.

## Component Contracts

### Occupation picker

- Trigger opens an inline dialog; opening resets to All occupations / All groups.
- Search supports title, alias, and SOC code.
- Arrow keys, Home, End, Enter, and Escape work from the search combobox.
- Outside click and Close dismiss the panel.
- Technology & Analytics, Environment & Climate, Energy-related, and Finance,
  Insurance & Economics are curated cross-industry occupation shortcuts, not
  NAICS employer-industry filters. The official 22-group selector remains the
  exhaustive classification.
- Results show at most 100 rows and state the total match count.

### Selects and sliders

- Base UI selects remain `modal={false}` so map gestures continue on touch.
- Select popups do not align an item over the trigger; they remain anchored
  above/below the trigger while the filter rail scrolls.
- A select popup becomes invisible when its trigger is clipped or hidden,
  including when a responsive breakpoint collapses the filter form.
- Every trigger and slider thumb has an explicit accessible name.
- The mobile select backdrop is below popup content and above all Leaflet panes.
- Slider changes update local visual state while dragging and URL state on
  commit.

### Map

- Map remains the largest surface at every viewport.
- Drive zone pane: z-index 350; choropleth overlay: 400; metro search: 500;
  select backdrop/popup: 9998/9999.
- Polygon hover/tap highlights and opens the tooltip; tapping empty map clears
  selection.
- Async layer renders are request-ordered so rapid filter changes cannot restore
  stale data.
- Rent colors and values are labeled as the highest HUD-area FMR within each
  Census MSA; never imply HUD publishes one official value for a split MSA.

### Feedback and state

- Data loading uses specific copy (“Loading occupation wages…”).
- Errors are visible in both map and sidebar regions.
- Share reports copied or failed state through visible text and an ARIA live
  region.
- The header feedback link remains available at every viewport and opens a
  pre-addressed email. The footer distinguishes bug reports from feature
  requests and keeps the contact address visible.
- Empty result lists explain which filters to adjust.

## Accessibility and Interaction Checklist

- [ ] All controls have an accessible name and visible focus state.
- [ ] Disclosure state matches what is actually visible.
- [ ] Popup controls support Escape and outside-click dismissal.
- [ ] Keyboard selection produces the same URL state as pointer selection.
- [ ] No hidden control remains focusable.
- [ ] No relevant console error or unhandled page error occurs during switching.
- [ ] 320, 390, 768, 1024, and 1440px layouts have no overlap or overflow.
- [ ] Touch controls meet the component size rules above.

Run `npm run test:e2e` for the executable version of this checklist.

## Hard Rules

- Never use `h-screen`; use `h-dvh`.
- Never remove `modal={false}` from a Base UI Select.
- Never enable `alignItemWithTrigger` on a Select inside the scrollable rail.
- Never make the drive-zone circle interactive.
- Never hide mobile controls with height/opacity alone; remove them from layout.
- Never add an icon-only button without `aria-label`.
- Never hand-edit generated files under `public/data/`.

## Decisions Log

| Date | Decision | Rationale |
|---|---|---|
| 2026-07-27 | Keep the existing neutral cartographic visual language | It supports dense federal data and preserves map dominance. |
| 2026-07-27 | Make the occupation catalog inline rather than a portal | It remains understandable inside the scrollable filter rail on phones. |
| 2026-07-27 | Reset occupation filters whenever the picker opens | “All occupations” must be truthful and predictable. |
| 2026-07-27 | Restore focus and scroll after occupation selection | Prevents the collapsing result panel from jumping users into later filters. |
| 2026-07-27 | Use a full-row switch button | Removes synthesized label clicks and gives keyboard/touch one behavior path. |
| 2026-07-27 | Keep rent and wage color scales separate | They encode different quantities and should not share semantics. |
| 2026-07-27 | Keep select popups attached above/below their trigger and hide them with the anchor | Base UI item alignment disables mouse anchor tracking, while a portal otherwise survives rail clipping and responsive collapse. |
| 2026-07-27 | Separate environment/climate and energy shortcuts | Their occupational inclusion rules differ, and combining them obscured missing energy roles. |
| 2026-07-27 | Label CBSA rent as a conservative HUD-area maximum | Some Census MSAs span multiple HUD FMR areas; one unlabeled “metro FMR” is not an official HUD value. |
| 2026-07-27 | Put feedback email in both the live tool header and shared footer | The header makes contact immediate on the full-screen map; the footer provides explicit bug and feature-request paths without crowding mobile controls. |

## Current Tension

The product favors information density, while touch interfaces benefit from
larger controls and more whitespace. The current solution keeps the map tall
and the filter rail scrollable, with 32–40px controls; future additions should
not reduce those targets to fit more controls above the fold.
