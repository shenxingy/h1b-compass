# H1B Compass Data Audit

**Audit dates:** 2026-07-27 (all datasets); 2026-12-01 (Fair Market Rents)  
**Executable check:** `npm run test:data`

## 2026-12-01: Fair Market Rents moved to the FY2027 release

HUD's FY2027 FMRs took effect on October 1, 2026, except in the areas where a
valid reevaluation request keeps the FY2026 FMRs in effect. `rent.json` now
applies the effective year to each HUD FMR area before taking the MSA maximum.

| Source file (HUD) | Bytes | SHA-256 |
|---|---|---|
| [FY27_FMRs.xlsx](https://www.huduser.gov/portal/datasets/fmr/fmr2027/FY27_FMRs.xlsx) | 375,708 | `423d1c6f8ef285a0fec63526768245396ec6fca0c9a086f21f709cc0ac89d1b7` |
| [FY26_FMRs_revised.xlsx](https://www.huduser.gov/portal/datasets/fmr/fmr2026/FY26_FMRs_revised.xlsx) | 367,248 | `0b130fd046c7bedbee5d206ab55654d390d27da423ff22e307e0698fbb56ad9c` |
| [Reevaluation-Requests-FY27-FMRs.pdf](https://www.huduser.gov/portal/datasets/fmr/fmr2027/Reevaluation-Requests-FY27-FMRs.pdf) | 57,884 | `0e1c974df9388d7273be2de3679adb855db3ed1c3e9954babd4dfdc174220062` |

Scripted requests to HUD receive an empty HTTP 202 from its firewall. The three
files were downloaded through a browser session; two separate downloads were
byte-identical. `scripts/fetch_fmr.py` pins these hashes and refuses
any other bytes, and regenerating from these files reproduces the committed
`rent.json` exactly (`HUD_FMR_SOURCE_DIR=<dir> python3 -m unittest
scripts/test_fetch_fmr.py`).

Independent checks against other HUD publications of the same values:

- [FMR history 1983–2027 CSV](https://www.huduser.gov/portal/datasets/FMR/FMR_All_1983_2027.csv):
  all 2,606 FY2027 and all 2,622 FY2026 (revised) HUD areas in the workbooks
  have identical 0–4 bedroom values.
- [FY2027 FMR schedule](https://www.huduser.gov/portal/datasets/fmr/fmr2027/FY2027_FMR_Schedule.pdf),
  non-exception: San Francisco, CA HMFA $2,574 / $3,003 / $3,697 / $4,832 / $5,439.
- [FY2026 FMR schedule](https://www.huduser.gov/portal/datasets/fmr/fmr2026/FY2026_FMR_Schedule.pdf)
  and HUD's FY2026 documentation page, exceptions: San Jose-Sunnyvale-Santa
  Clara, CA HMFA $2,621 / $2,982 / $3,483 / $4,602 / $5,010 (its FY2027 studio
  FMR of $2,458 is not in effect); Santa Ana-Anaheim-Irvine, CA HMFA $2,682 /
  $2,746 / $3,236 / $4,393 / $5,246.

HUD's list, as of October 1, 2026, names 12 areas plus one ZIP-level exception
where FY2026 remains in effect:

- 11 metropolitan HUD areas, all mapped: Davenport-Moline-Rock Island, Erie,
  Madison, Milwaukee-Waukesha, Oxnard-Thousand Oaks-Ventura,
  Pinehurst-Southern Pines, Portsmouth-Rochester (inside the Boston MSA), San
  Luis Obispo (its May 21, 2026 revised FY2026 value), San Jose-Sunnyvale-Santa
  Clara, Santa Ana-Anaheim-Irvine (inside the Los Angeles MSA) and Santa
  Maria-Santa Barbara.
- Merrimack County, NH, which is nonmetropolitan and not mapped.
- ZIP Codes 03766 and 03784 in Grafton County, NH: a ZIP-level Small Area FMR
  exception in a nonmetropolitan county. The county-level workbooks have no ZIP
  rows, so it is recorded in `rent.json` metadata as omitted.

Result over the 393 MSAs: 382 use only FY2027 areas, 7 use only FY2026 areas,
and 4 mix both (Boston, Los Angeles, Madison and San Jose). Areas where a
reevaluation was requested but FY2027 is in effect (for example San Francisco
and Seattle-Bellevue) use FY2027 values, which HUD may revise after it
reevaluates them. HUD also lists a Grand Rapids-Wyoming, MI request that it did
not count as valid (not supported by agencies with at least half of the area's
vouchers); FY2027 is in effect there, and `rent.json` records it separately.

The values are HUD's area-wide FMRs. Some metros, including San Jose, Los
Angeles and Oxnard, use ZIP-level Small Area FMRs for housing vouchers; those
ZIP-level values are not used.

## Freshness and provenance

| Dataset | Version in production | Official source | Audit evidence |
|---|---|---|---|
| Prevailing wages | OFLC 2026–27, effective 2026-07-01 through 2027-06-30 | [DOL OFLC wage downloads](https://flag.dol.gov/wage-data/wage-data-downloads) | Official page lists 2026–27 as current; a fresh download regenerated all wage assets with no wage-value diff. ZIP SHA-256: `edc01f64e2f805efe577337935e5c664adbd93d3135750aff8015fefe805f08f`. |
| Occupation codes | OFLC occupation table using 2018 SOC codes | [BLS 2018 SOC](https://www.bls.gov/soc/2018/major_groups.htm) | All 22 civilian major groups are present. Military-specific group 55 is outside OFLC/OEWS civilian coverage. |
| Fair Market Rents | HUD FY2027, effective 2026-10-01, with FY2026 in held-over areas (see the 2026-12-01 section above) | [HUD FMR data](https://www.huduser.gov/portal/datasets/fmr.html) | Audited 2026-12-01: source hashes, the full HUD history file and schedule spot checks above. |
| Fair Market Rents (2026-07-27 audit, superseded 2026-12-01) | Revised HUD FY2026, effective 2026-05-21 | [HUD FY2026 FMR data](https://www.huduser.gov/portal/datasets/fmr.html) | The active HUD page and Federal Register revision were checked. Revised metro values for Albany OR, Asheville NC, Corvallis OR, Napa CA, and San Luis Obispo CA match the production records. |
| Metro boundaries | Census 2025 CBSA cartographic file | [Census 2025 cartographic boundaries](https://www.census.gov/geographies/mapping-files/2025/geo/carto-boundary-file.html) | A fresh official download regenerated the 935 features with no geometry diff. ZIP SHA-256: `35beb9a65b08ff14d9cbce286e8e0e929229d5e2cd881aa92e462be4918d35e4`. |

On 2026-07-27 the HUD download endpoint presented an AWS WAF challenge to
non-browser clients, so the source page and Federal Register values were the
live freshness checks. That still holds; the generator now takes
browser-downloaded files through `--fy27`, `--fy26` and `--exceptions`.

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
- The rent asset contains exactly those 393 MSA keys. The 1,960 nonmetro
  county records were removed on 2026-07-27.

## Rent aggregation

HUD FMR areas do not always align one-to-one with Census MSAs. When one Census
MSA contains multiple HUD FMR areas, H1B Compass takes the maximum effective
value independently for each bedroom count, after applying the fiscal year in
effect in each HUD area. Each MSA record lists every contributing HUD area with
its year, and the year behind each bedroom value; the map tooltip, results list
and CSV export show it. This is a conservative comparison
value, not an official single-area HUD estimate. The UI and methodology page
label that distinction.

## Refresh policy

- Check DOL every July 1 and regenerate wages when a new OFLC wage year appears.
- Check HUD when a final or revised FMR release becomes effective, and when
  HUD finishes reevaluating held-over areas (agencies had until 2027-01-08 to
  submit survey data); update `HELD_OVER_AREAS` in `scripts/fetch_fmr.py`.
- Check Census when a newer annual CBSA cartographic boundary file is published.
- Run `npm run test:data` before build/deploy; CI blocks mismatched catalogs,
  orphan files, invalid wage levels, missing groups, county leakage, or broken
  CBSA joins.
