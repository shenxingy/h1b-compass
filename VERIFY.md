# H1B Compass Verification Matrix

**Coverage:** 49 ✅, 0 ❌, 1 ⚠

**Last full pass:** 2026-07-27

**Executable suite:** `npm run test:e2e`

The Playwright suite runs the same product journeys at 320×568, 390×844,
768×1024, 1024×768, and 1440×1000. Desktop-only option exhaustiveness and
phone-only disclosure tests are intentionally skipped in viewports where the
corresponding behavior does not exist.

## Baseline

| ID | Checkpoint | Status | Evidence |
|---|---|---|---|
| B1 | TypeScript | ✅ | `npx tsc --noEmit` |
| B2 | ESLint | ✅ | `npm run lint` |
| B3 | Production build | ✅ | `npm run build`; all app routes prerender |
| B4 | Python data generators | ✅ | `python3 -m py_compile scripts/*.py` |
| B5 | Browser matrix | ✅ | 65 Playwright project cases; 58 run, 7 intentional viewport skips; zero console/page errors |
| B6 | Development overlay | ✅ | native range wrapper removes Base UI Slider/React 19 script warning |
| B7 | Production dependency audit | ⚠ | Next upgraded to 16.2.12; four no-fix PostCSS/Sharp transitive advisories are tracked in TODO P4 |

## Responsive Design

| ID | Checkpoint | Status | Evidence |
|---|---|---|---|
| R1 | 320px small phone | ✅ | no horizontal overflow; header controls do not overlap |
| R2 | 390px phone | ✅ | map + collapsed filters + results remain independently usable |
| R3 | 768px tablet | ✅ | 320px rail and map render without overlap |
| R4 | 1024px laptop | ✅ | desktop controls, table, and map remain visible |
| R5 | 1440px desktop | ✅ | full header metadata and map/rail layout render correctly |

## Occupation Picker

| ID | Checkpoint | Status | Evidence |
|---|---|---|---|
| O1 | Trigger and truthful defaults | ✅ | opens to All occupations + All occupational groups |
| O2 | Curated collections | ✅ | Technology & Analytics 26, Environment & Climate 15, Energy-related 21, Finance/Insurance/Economics 31; labeled cross-industry |
| O3 | Search coverage | ✅ | official title, alias, and SOC code; “machine learning engineer” → 15-2051 |
| O4 | Keyboard behavior | ✅ | ArrowUp/Down, Home, End, Enter, Escape |
| O5 | Dismiss behavior | ✅ | Escape, outside pointer, Close button |
| O6 | Focus and scroll restoration | ✅ | trigger remains focused and in viewport after selection |
| O7 | Rapid switching | ✅ | environment → finance → technology settles on final SOC with no stale map/error |

## Filter and Button Behavior

| ID | Checkpoint | Status | Evidence |
|---|---|---|---|
| C1 | Mobile filter disclosure | ✅ | `aria-expanded` matches visibility; collapsed controls leave accessibility tree |
| C2 | Salary slider | ✅ | named range input, local drag state, URL commit |
| C3 | Wage levels | ✅ | L1, L2, L3, and L4 options round-trip |
| C4 | Qualifying switch | ✅ | full-row button, keyboard/pointer state and `q` URL |
| C5 | Drive switch | ✅ | reveals origin/radius and updates `drive` URL |
| C6 | Origin options | ✅ | all 14 cities selected end-to-end |
| C7 | Radius slider | ✅ | named thumb and committed `radius` URL |
| C8 | Rent switch | ✅ | independent rent mode and `rent` URL |
| C9 | Bedroom options | ✅ | Studio through 4 bedrooms; human-readable selected value and dynamic legend |

## Map, Search, Results, and Sharing

| ID | Checkpoint | Status | Evidence |
|---|---|---|---|
| M1 | Map render | ✅ | Leaflet choropleth visible at every viewport |
| M2 | Map zoom controls | ✅ | zoom in/out clickable; 40×40px on touch |
| M3 | Polygon interaction | ✅ | click/tap highlight and tooltip; empty map clears active feature |
| M4 | Async layer ordering | ✅ | request counter prevents stale render after rapid state changes |
| M5 | Metro search | ✅ | listbox, keyboard navigation, Enter selection, clear button |
| M6 | Search repeat | ✅ | selecting the same MSA again retriggers map/result focus |
| M7 | CSV export | ✅ | browser download and filename verified |
| M8 | Share | ✅ | clipboard value, Copied feedback, ARIA live state |
| M9 | Feedback email | ✅ | responsive header link plus footer bug/feature mailto subjects and visible address |

## Data Integrity

| ID | Checkpoint | Status | Evidence |
|---|---|---|---|
| D1 | Occupation catalog | ✅ | 846 occupations; all 22 civilian major-group filters looped end-to-end |
| D2 | Source exclusions | ✅ | 11-1031 and 29-1024 explicitly excluded for incomplete L1–L4 data |
| D3 | Wage files | ✅ | exactly 846 files; positive, monotonic L1–L4 values |
| D4 | Metro wage mapping | ✅ | default SOC covers all 393 M1 CBSAs |
| D5 | Rent mapping | ✅ | exactly 393 M1 CBSAs; no county/M2 leakage; effective HUD year applied per area before the MSA maximum (FY2027, FY2026 in 11 held-over metro areas); normal, held-over and mixed-year values and source hashes checked by `npm run test:data`; year labels checked by `tests/e2e/rent-year.spec.ts` (2026-12-01) |
| D6 | Boundaries | ✅ | Census 2025 file with 935 features (393 M1, 542 M2) |
| D7 | Default lottery distribution | ✅ | $110K: none 5, L1 76, L2 235, L3 69, L4 8 |
| D8 | Generated-data joins and provenance | ✅ | `npm run test:data`; source metadata, 846 file parity, 22 groups, 393 exact wage/rent/boundary joins |

## Edge Cases, Documentation, and Delivery

| ID | Checkpoint | Status | Evidence |
|---|---|---|---|
| P1 | Invalid SOC URL | ✅ | falls back to Software Developers without broken map/results |
| P2 | Empty results/data | ✅ | explanatory empty state; missing wage/rent areas use gray/no-data state |
| P3 | Static routes and links | ✅ | `/about`, `/guide`, footer navigation responsive and current |
| P4 | Design documentation | ✅ | `DESIGN.md` tokens, responsive contracts, hard rules, decisions log |
| P5 | Maintenance/deployment docs | ✅ | README, CLAUDE, TODO, CI workflow, and Vercel auto-deploy path synchronized |

## Reproduction Commands

```bash
npm ci
npx playwright install chromium
npx tsc --noEmit
npm run lint
npm run build
npm run test:data
npm run test:e2e
python3 -m py_compile scripts/fetch_bls.py scripts/fetch_boundaries.py scripts/fetch_fmr.py
python3 -m unittest scripts/test_fetch_fmr.py
```
