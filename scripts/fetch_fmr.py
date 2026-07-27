#!/usr/bin/env python3
"""
Fetch HUD FY2026 Fair Market Rents and produce rent.json.

Source: HUD Exchange FY26 FMR County Level Data
  https://www.huduser.gov/portal/datasets/fmr/fmr2026/FY26_FMRs_revised.xlsx

Output: public/data/rent.json
  {
    "meta": { source and aggregation metadata },
    "areas": {
      cbsaCode: { area_name, fmr_0, fmr_1, fmr_2, fmr_3, fmr_4, metro }
    }
  }

The hud_area_code field encodes the 5-digit CBSA code:
  METROnnnnnMnnnnn  → metro CBSA nnnnn
  NCNTYnnnnnNnnnnn  → non-metro county (skip, no CBSA)

For Census MSAs containing multiple HUD FMR areas, take the maximum published
FMR independently for each bedroom count. This is an intentionally conservative
CBSA-level approximation, not a claim that HUD publishes one value for the
entire Census MSA.
"""

import argparse
import io
import json
import re
from pathlib import Path

import requests
import openpyxl

# ─── Config ───────────────────────────────────────────────────────────────────

OUTPUT_PATH = Path(__file__).parent.parent / "public" / "data" / "rent.json"
FMR_URL = "https://www.huduser.gov/portal/datasets/fmr/fmr2026/FY26_FMRs_revised.xlsx"
FMR_SOURCE_PAGE = "https://www.huduser.gov/portal/datasets/fmr.html"
FMR_EFFECTIVE_FROM = "2026-05-21"


def extract_cbsa(code: str) -> str | None:
    """Extract a CBSA only from a HUD metropolitan-area code."""
    m = re.match(r"^METRO(\d{5})", code)
    if m:
        return m.group(1)
    return None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--input",
        type=Path,
        help="Use a manually downloaded FY26_FMRs_revised.xlsx file",
    )
    args = parser.parse_args()

    if args.input:
        workbook_bytes = args.input.read_bytes()
        print(f"Reading revised FY26 FMR data from {args.input}...")
    else:
        print(f"Downloading revised FY26 FMR data from {FMR_URL}...")
        resp = requests.get(
            FMR_URL,
            timeout=60,
            headers={"User-Agent": "h1b-compass/2.0"},
        )
        resp.raise_for_status()
        workbook_bytes = resp.content
        if not workbook_bytes:
            raise RuntimeError(
                "HUD returned an empty response. Download FY26_FMRs_revised.xlsx "
                "in a browser and rerun with --input /path/to/file."
            )
        print(f"Downloaded {len(workbook_bytes) / 1024:.0f} KB")

    wb = openpyxl.load_workbook(
        io.BytesIO(workbook_bytes), read_only=True, data_only=True
    )
    ws = wb["FY26_FMRs"]

    # Aggregate: CBSA → maximum published value for each bedroom count.
    cbsa_rents: dict[str, dict] = {}

    for i, row in enumerate(ws.iter_rows(values_only=True)):
        if i == 0:
            # Header: stusps, state, hud_area_code, countyname, county_town_name,
            #         metro, hud_area_name, fips, pop2023, fmr_0, fmr_1, fmr_2, fmr_3, fmr_4
            continue

        if len(row) < 14:
            continue

        hud_code = str(row[2]) if row[2] else ""
        cbsa = extract_cbsa(hud_code)
        if not cbsa:
            continue

        try:
            fmr_0 = float(row[9]) if row[9] else 0
            fmr_1 = float(row[10]) if row[10] else 0
            fmr_2 = float(row[11]) if row[11] else 0
            fmr_3 = float(row[12]) if row[12] else 0
            fmr_4 = float(row[13]) if row[13] else 0
        except (ValueError, TypeError):
            fmr_0 = fmr_1 = fmr_2 = fmr_3 = fmr_4 = 0

        metro = int(row[5]) if row[5] else 0
        if metro != 1:
            continue

        if cbsa not in cbsa_rents:
            cbsa_rents[cbsa] = {
                "fmr_0": fmr_0,
                "fmr_1": fmr_1,
                "fmr_2": fmr_2,
                "fmr_3": fmr_3,
                "fmr_4": fmr_4,
                "metro": metro,
            }
        else:
            # Take max for each bedroom type across HUD FMR areas in the CBSA.
            cbsa_rents[cbsa]["fmr_0"] = max(cbsa_rents[cbsa]["fmr_0"], fmr_0)
            cbsa_rents[cbsa]["fmr_1"] = max(cbsa_rents[cbsa]["fmr_1"], fmr_1)
            cbsa_rents[cbsa]["fmr_2"] = max(cbsa_rents[cbsa]["fmr_2"], fmr_2)
            cbsa_rents[cbsa]["fmr_3"] = max(cbsa_rents[cbsa]["fmr_3"], fmr_3)
            cbsa_rents[cbsa]["fmr_4"] = max(cbsa_rents[cbsa]["fmr_4"], fmr_4)

    wb.close()

    # Convert to records with CBSA as key.
    result = {}
    for cbsa, data in cbsa_rents.items():
        result[cbsa] = {
            "area_name": f"Highest HUD-area FMR within CBSA {cbsa}",
            "fmr_0": data["fmr_0"],
            "fmr_1": data["fmr_1"],
            "fmr_2": data["fmr_2"],
            "fmr_3": data["fmr_3"],
            "fmr_4": data["fmr_4"],
            "metro": data["metro"],
        }

    catalog = {
        "meta": {
            "fiscalYear": "2026",
            "effectiveFrom": FMR_EFFECTIVE_FROM,
            "sourceUrl": FMR_SOURCE_PAGE,
            "sourceFile": FMR_URL,
            "aggregation": "maximum_by_bedroom_across_hud_fmr_areas_within_cbsa",
            "areaCount": len(result),
        },
        "areas": result,
    }

    print(f"Processed {len(result)} metropolitan CBSA areas with FMR data")

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_PATH, "w") as f:
        json.dump(catalog, f, separators=(",", ":"))
    print(f"Saved → {OUTPUT_PATH}")

    # Spot-check a few MSAs
    for cbsa in ["26420", "41860", "31080"]:  # Houston, SF, LA
        entry = result.get(cbsa)
        if entry:
            print(f"  CBSA {cbsa} ({entry['area_name']}): 0BR=${entry['fmr_0']} 1BR=${entry['fmr_1']} 2BR=${entry['fmr_2']} 3BR=${entry['fmr_3']} 4BR=${entry['fmr_4']}")


if __name__ == "__main__":
    main()
