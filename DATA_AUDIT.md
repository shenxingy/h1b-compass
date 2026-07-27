# H1B Compass Data Audit

**Audit date:** 2026-07-27  
**Executable check:** `npm run test:data`

## Freshness and provenance

| Dataset | Version in production | Official source | Audit evidence |
|---|---|---|---|
| Prevailing wages | OFLC 2026–27, effective 2026-07-01 through 2027-06-30 | [DOL OFLC wage downloads](https://flag.dol.gov/wage-data/wage-data-downloads) | Official page lists 2026–27 as current; a fresh download regenerated all wage assets with no wage-value diff. ZIP SHA-256: `edc01f64e2f805efe577337935e5c664adbd93d3135750aff8015fefe805f08f`. |
| Occupation codes | OFLC occupation table using 2018 SOC codes | [BLS 2018 SOC](https://www.bls.gov/soc/2018/major_groups.htm) | All 22 civilian major groups are present. Military-specific group 55 is outside OFLC/OEWS civilian coverage. |
| Fair Market Rents | Revised HUD FY2026, effective 2026-05-21 | [HUD FY2026 FMR data](https://www.huduser.gov/portal/datasets/fmr.html) | The active HUD page and Federal Register revision were checked. Revised metro values for Albany OR, Asheville NC, Corvallis OR, Napa CA, and San Luis Obispo CA match the production records. |
| Metro boundaries | Census 2025 CBSA cartographic file | [Census 2025 cartographic boundaries](https://www.census.gov/geographies/mapping-files/2025/geo/carto-boundary-file.html) | A fresh official download regenerated the 935 features with no geometry diff. ZIP SHA-256: `35beb9a65b08ff14d9cbce286e8e0e929229d5e2cd881aa92e462be4918d35e4`. |

The HUD download endpoint currently presents an AWS WAF challenge to
non-browser clients. The source page and Federal Register values are therefore
the live freshness checks; the generator supports a browser-downloaded workbook
through `python scripts/fetch_fmr.py --input <file>`.

## Classification scope

SOC classifies the work a person performs. NAICS classifies the employer's
industry. They are not interchangeable: a software developer at a bank and a
software developer at an energy company have the same SOC occupation but
different employer industries.

The exhaustive in-app classification is the official 22 civilian SOC major
groups. Every group contains at least one available OFLC occupation, covering
management, business/finance, computing/math, engineering, sciences, social
service, legal, education, creative/media, both healthcare groups, protective
service, food service, grounds/maintenance, personal care, sales,
administration, agriculture/forestry, construction, repair, production, and
transportation/logistics.

The popular buttons are explicitly non-exhaustive cross-industry shortcuts:

- Technology & Analytics: 26 occupations
- Environment & Climate: 15 occupations
- Energy-related: 21 occupations
- Finance, Insurance & Economics: 31 occupations

All other occupations remain available through search and the official group
selector. The app does not claim to provide employer-industry filtering; that
would require an additional NAICS/LCA data source.

## Integrity results

- The current OFLC package contains 848 occupation entries.
- 846 have complete Level 1–4 wages and one matching lazy-loaded wage file.
- Legislators (`11-1031`) and Prosthodontists (`29-1024`) are excluded because
  the source does not publish all four wage levels.
- All wage records are positive and monotonic: L1 ≤ L2 ≤ L3 ≤ L4.
- 791 occupations have wage data for all 393 mapped MSAs.
- 55 occupations have source-published geographic gaps; the sparsest is
  Pediatric Surgeons with 14 mapped MSAs. The UI marks partial area coverage
  instead of inventing values.
- The boundary asset contains 393 metropolitan (`M1`) and 542 micropolitan
  (`M2`) CBSAs. The product maps only the 393 MSAs.
- The rent asset now contains exactly those 393 MSA keys. The previous 1,960
  nonmetro county records were removed.

## Rent aggregation

HUD FMR areas do not always align one-to-one with Census MSAs. When one Census
MSA contains multiple HUD FMR areas, H1B Compass takes the maximum published
value independently for each bedroom count. This is a conservative comparison
value, not an official single-area HUD estimate. The UI and methodology page
label that distinction.

## Refresh policy

- Check DOL every July 1 and regenerate wages when a new OFLC wage year appears.
- Check HUD when a final or revised FMR release becomes effective.
- Check Census when a newer annual CBSA cartographic boundary file is published.
- Run `npm run test:data` before build/deploy; CI blocks mismatched catalogs,
  orphan files, invalid wage levels, missing groups, county leakage, or broken
  CBSA joins.
