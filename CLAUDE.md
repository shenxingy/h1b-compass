# H1B Compass — Claude Code Context

## What This Is
Interactive choropleth map for exploring H1B prevailing wages across US metro areas (MSAs). Users filter by salary, job category, wage level, and optional drive-zone radius to find qualifying worksites.

## Tech Stack
- **Framework**: Next.js 16 (App Router, `"use client"` for interactive components)
- **UI**: React 19, Tailwind v4, `@base-ui/react` (Select/Button), native range sliders
- **Map**: Leaflet 1.9 (dynamically imported, SSR disabled)
- **State**: `nuqs` for URL query params; local `useState` for slider buffering
- **Data**: Static catalog + lazy-loaded JSON/GeoJSON served from `public/data/`
- **Deploy**: Vercel

## Project Structure
```
app/              Next.js App Router (layout, page, globals.css)
components/       React components
  ui/             Headless UI wrappers (select, slider, button, badge)
  FilterPanel.tsx Filter sidebar (salary slider, SOC/level dropdowns, toggles)
  OccupationPicker.tsx Searchable official SOC picker + curated collections
  Map.tsx         Leaflet choropleth + drive zone circle
  ResultsList.tsx Sorted MSA table with CSV export
  HomePage.tsx    Layout + URL state + data wiring
hooks/
  useWageData.ts  Fetches catalog/boundaries + selected SOC wage file with cache
lib/
  constants.ts    Defaults, wage levels, origin cities, color stops, map config
  types.ts        TypeScript types (Filters, MsaResult, MsaWages, etc.)
  utils.ts        getColor, haversine, centroid, formatCurrency, parseState
public/data/
  occupations.json Generated official SOC catalog and data-version metadata
  wages/          One DOL OFLC wage JSON file per SOC code (lazy-loaded)
  rent.json       Revised HUD FMR metadata + 393 metro-only aggregates
  msas.geojson    US MSA boundaries (GeoJSON FeatureCollection)
scripts/          Data generators + validate-data.mjs integrity gate
tests/e2e/        Playwright interaction and responsive coverage matrix
```

## Commands
```bash
npm run dev      # Dev server — MUST use -H 127.0.0.1 (port-allocation policy)
npm run build    # Production build
npm run lint     # ESLint
npm run test:data # Static source/catalog/join integrity
npx tsc --noEmit # Type check
npm run test:e2e # 320/390/768/1024/1440 browser matrix
```

## Design System

Read `DESIGN.md` before changing UI. It defines the responsive layout,
component behavior contracts, z-index layers, accessibility rules, and the
design decisions log.

## Port Binding Rule

**Dev server MUST bind to `127.0.0.1` — never `0.0.0.0`**

- Use `npm run dev` which already includes `-H 127.0.0.1 -p 3004`
- If starting manually: `npx next dev -H 127.0.0.1 -p 3004`
- Access via VPN: https://h1b-compass.internal.scam.ai
- This is enforced by server-infra port-allocation policy

## Key Patterns

### Slider local state (prevents URL snap-back during drag)
Sliders use a two-state pattern: `localSalary` for visual feedback + `prevSalary` for
detecting external changes. `onValueChange` updates local only; `onValueCommitted` writes
to URL state. External state changes are detected via "setState during render" (not useEffect).

### Map pane z-indices
- `driveZonePane`: z-index 350 (below choropleth overlayPane at 400)
- Drive zone circle has `interactive: false` to avoid stealing pointer events

### Select dropdowns
All `<Select>` components use `modal={false}` to prevent Base UI's focus trap from
blocking map drag on touch devices. `SelectContent` defaults
`alignItemWithTrigger={false}` so an open popup tracks its trigger when the
scrollable filter rail moves. The positioner is invisible whenever Base UI
marks its anchor hidden.

### Toggle component
Each toggle is one full-width `<button role="switch">`. Do not wrap it in a
clickable label or add a second click handler.

### Data semantics
- SOC codes classify work performed, not the employer's NAICS industry.
- The four popular collections are cross-industry shortcuts; the 22 official
  civilian SOC groups are the exhaustive navigation.
- Rent data contains exactly the 393 mapped MSAs. For a Census MSA spanning
  multiple HUD FMR areas, each bedroom value is the maximum published value in
  that MSA and must be labeled as a conservative aggregate.

## DON'T
- Don't import `useEffect` just to call `setState` — use "setState during render" pattern
- Don't add `modal={true}` or remove `modal={false}` from Select components (breaks mobile)
- Don't enable `alignItemWithTrigger` inside the filter rail (detaches the popup on mouse scroll)
- Don't use `h-screen` — use `h-dvh` to avoid iOS Safari address bar issues
- Don't make the drive zone circle `interactive: true`
- Don't hand-edit generated `public/data/` files; regenerate them with the scripts
- Don't call an occupation collection an employer-industry filter

## Auto-Promoted Rules
<!-- Promoted from .claude/corrections/rules.md via /audit. -->

- **Third-party library error attribution** `[auto-promoted 2026-04-19 from 2026-03-31 console-error-attribution]`: When a console error stack points to a wrapper component but the wrapper contains no problematic pattern, inspect the dependency source before changing the caller. The former Base UI Slider warning was resolved on 2026-07-27 by replacing that isolated primitive with the native range wrapper.
