# H1B Compass

Interactive map for finding the best H1B worksite by DOL prevailing wage.

Enter your salary, pick your job category and wage level, and instantly see which metro areas (MSAs) qualify — colored by how much surplus you have over the prevailing wage. Add a drive-zone filter to focus on areas within a given radius of your home city.

**Live:** [h1b.alexshen.dev](https://h1b.alexshen.dev)

![H1B Compass map and occupation coverage](public/og.png)

## Feedback

Found a bug or have a feature request? Email
[shenxyalex@gmail.com](mailto:shenxyalex@gmail.com). The live tool also
provides pre-addressed bug-report and feature-request links.

## Data

- **Wages**: DOL OFLC prevailing wage database (July 2026 – June 2027)
- **Occupations**: 846 occupations in the current OFLC table with complete L1–L4 wages
- **Boundaries**: 2025 US Census CBSA GeoJSON
- **Rent**: revised HUD FY2026 Fair Market Rents, effective May 21, 2026

The OFLC package lists 848 occupations. H1B Compass exposes the 846 with
complete Level 1–4 wages; Legislators and Prosthodontists are excluded because
the source does not publish all four levels. All 22 civilian SOC major groups
are represented. The Technology & Analytics, Environment & Climate,
Energy-related, and Finance, Insurance & Economics shortcuts are
cross-industry occupation collections. “All
Industries” describes the wage estimate scope—it is not a NAICS
employer-industry filter, so the app cannot distinguish a software developer at
a bank from one at an energy company.

HUD sometimes splits one Census MSA into multiple FMR areas. The map uses the
highest published FMR for each bedroom count within the MSA as a conservative
comparison value. It does not present that aggregate as an official single-area
HUD estimate.

The generated data files are committed so production builds are reproducible.
Regenerate them when refreshing an upstream source:

```bash
pip install requests openpyxl pyshp
python scripts/fetch_bls.py
python scripts/fetch_fmr.py
python scripts/fetch_boundaries.py
npm run test:data
```

If HUD's download firewall returns an empty response, download
`FY26_FMRs_revised.xlsx` in a browser and run
`python scripts/fetch_fmr.py --input /path/to/FY26_FMRs_revised.xlsx`.

The wage pipeline generates a compact catalog plus one lazy-loaded file per
occupation:

```mermaid
graph LR
  A[OFLC 2026-27 ZIP] --> B[fetch_bls.py]
  B --> C[occupations.json]
  B --> D[wages/SOC.json]
  E[HUD FY2026 revised XLSX] --> F[fetch_fmr.py]
  F --> G[rent.json]
  H[Census 2025 CBSA ZIP] --> I[fetch_boundaries.py]
  I --> J[msas.geojson]
  C --> K[Next.js client]
  D --> K
  G --> K
  J --> K
```

## Dev

```bash
npm install
npm run dev       # http://127.0.0.1:3004
npm run build     # production build
npm run lint      # ESLint
npm run test:data # catalog, wage, rent, and geography integrity
npx tsc --noEmit  # type check
npm run test:e2e  # 320/390/768/1024/1440 Playwright interaction matrix
```

See [DESIGN.md](DESIGN.md) for responsive and interaction contracts and
[VERIFY.md](VERIFY.md) for the current coverage record. Source versions,
classification semantics, checksums, and known data limits are recorded in
[DATA_AUDIT.md](DATA_AUDIT.md).

## Deployment

The GitHub `main` branch is connected to the Vercel `h1b-compass` project.
Every push to `main` creates a production deployment and updates
`h1b.alexshen.dev`.

## Stack

Next.js 16 · React 19 · Tailwind v4 · Leaflet · Base UI · nuqs (URL state) · Vercel
