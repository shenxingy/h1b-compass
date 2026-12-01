#!/usr/bin/env python3
"""
Build public/data/rent.json from the Fair Market Rents in effect for FY2027.

HUD's FY2027 FMRs took effect on October 1, 2026, except in the areas where a
valid reevaluation request kept the FY2026 FMRs in effect. This script applies
the effective fiscal year to each HUD FMR area first and only then aggregates
the metropolitan HUD areas into Census MSAs (CBSAs).

Sources (all published by HUD at https://www.huduser.gov/portal/datasets/fmr.html):
  FY27_FMRs.xlsx                          FY2027 county-level FMRs
  FY26_FMRs_revised.xlsx                  FY2026 county-level FMRs, including
                                          the revisions effective 2026-05-21
  Reevaluation-Requests-FY27-FMRs.pdf     Areas where FY2026 FMRs remain in
                                          effect as of 2026-10-01

Each source is pinned by SHA-256 below, so the output is reproducible from the
cited files. If HUD republishes a file, the hash check fails and the change has
to be reviewed (and the pins updated) before new data is generated.

Output: public/data/rent.json
  {
    "meta": { fiscal years, sources with hashes, held-over areas, counts },
    "areas": {
      cbsaCode: {
        area_name, fmr_0 .. fmr_4, metro,
        fmr_fy:    fiscal year of the HUD area that supplied each bedroom value,
        hud_areas: [{ code, name, fy, fmr: [0BR .. 4BR] }]  (every contributor)
      }
    }
  }

For Census MSAs containing multiple HUD FMR areas, each bedroom value is the
maximum effective FMR across those areas. This is an intentionally
conservative CBSA-level comparison value, not a HUD figure for the whole MSA.
The values are HUD's area-wide FMRs; ZIP-level Small Area FMRs are not used.

Usage:
  python3 scripts/fetch_fmr.py                      # download from HUD
  python3 scripts/fetch_fmr.py --fy27 FY27_FMRs.xlsx --fy26 FY26_FMRs_revised.xlsx \
      --exceptions Reevaluation-Requests-FY27-FMRs.pdf
HUD's download firewall can answer scripted requests with an empty HTTP 202;
download the files in a browser and pass them with the flags above.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import zipfile
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree as ET

# ─── Config ───────────────────────────────────────────────────────────────────

OUTPUT_PATH = Path(__file__).parent.parent / "public" / "data" / "rent.json"
FMR_SOURCE_PAGE = "https://www.huduser.gov/portal/datasets/fmr.html"

FISCAL_YEAR = 2027
HELD_OVER_FISCAL_YEAR = 2026
EFFECTIVE_FROM = "2026-10-01"
EXCEPTIONS_AS_OF = "2026-10-01"
AGGREGATION = "maximum_by_bedroom_across_effective_hud_fmr_areas_within_cbsa"
BEDROOMS = range(5)
Fmr = tuple[int, ...]  # 0BR .. 4BR


@dataclass(frozen=True)
class Source:
    role: str
    url: str
    sha256: str
    sheet: str = ""


FY27_SOURCE = Source(
    role="fy2027_county_level",
    url="https://www.huduser.gov/portal/datasets/fmr/fmr2027/FY27_FMRs.xlsx",
    sha256="423d1c6f8ef285a0fec63526768245396ec6fca0c9a086f21f709cc0ac89d1b7",
    sheet="FY27_FMRs",
)
FY26_SOURCE = Source(
    role="fy2026_revised_county_level",
    url="https://www.huduser.gov/portal/datasets/fmr/fmr2026/FY26_FMRs_revised.xlsx",
    sha256="0b130fd046c7bedbee5d206ab55654d390d27da423ff22e307e0698fbb56ad9c",
    sheet="FY26_FMRs_revised",
)
EXCEPTIONS_SOURCE = Source(
    role="fy2027_reevaluation_list",
    url="https://www.huduser.gov/portal/datasets/fmr/fmr2027/Reevaluation-Requests-FY27-FMRs.pdf",
    sha256="0e1c974df9388d7273be2de3679adb855db3ed1c3e9954babd4dfdc174220062",
)

# HUD's list of areas where FY2026 FMRs remain in effect as of 2026-10-01,
# keyed by HUD area code. The PDF names areas in prose, which differs from the
# workbook names in places (for example "IA, IL" vs "IA-IL"), so each entry
# also pins the exact workbook name; a mismatch stops generation.
#   code: (name as listed by HUD in the PDF, hud_area_name in both workbooks)
HELD_OVER_AREAS: dict[str, tuple[str, str]] = {
    "METRO19340M19340": (
        "Davenport-Moline-Rock Island, IA, IL MSA",
        "Davenport-Moline-Rock Island, IA-IL MSA",
    ),
    "METRO21500M21500": ("Erie, PA MSA", "Erie, PA MSA"),
    "METRO31540M31540": (
        "Madison, WI HUD Metro FMR Area",
        "Madison, WI HUD Metro FMR Area",
    ),
    "NCNTY33013N33013": ("Merrimack County, NH", "Merrimack County, NH"),
    "METRO33340M33340": (
        "Milwaukee-Waukesha, WI MSA",
        "Milwaukee-Waukesha, WI MSA",
    ),
    "METRO37100M37100": (
        "Oxnard-Thousand Oaks-Ventura, CA HUD Metro FMR Area",
        "Oxnard-Thousand Oaks-Ventura, CA MSA",
    ),
    "METRO38240M38240": (
        "Pinehurst-Southern Pines, NC MSA",
        "Pinehurst-Southern Pines, NC MSA",
    ),
    "METRO14460MM6450": (
        "Portsmouth-Rochester, NH HUD Metro FMR Area",
        "Portsmouth-Rochester, NH HUD Metro FMR Area",
    ),
    "METRO42020M42020": (
        "San Luis Obispo-Paso Robles-Arroyo Grande, CA MSA",
        "San Luis Obispo-Paso Robles, CA MSA",
    ),
    "METRO41940M41940": (
        "San Jose-Sunnyvale-Santa Clara, CA HUD Metro FMR Area",
        "San Jose-Sunnyvale-Santa Clara, CA HUD Metro FMR Area",
    ),
    "METRO31080MM5945": (
        "Santa Ana-Anaheim-Irvine, CA HUD Metro FMR Area",
        "Santa Ana-Anaheim-Irvine, CA HUD Metro FMR Area",
    ),
    "METRO42200M42200": (
        "Santa Maria-Santa Barbara, CA MSA",
        "Santa Maria-Santa Barbara, CA MSA",
    ),
}

# Listed exceptions this dataset cannot represent, with the reason.
OMITTED_EXCEPTIONS = [
    {
        "listedAs": "ZIP Codes 03766 and 03784 in Grafton County, NH",
        "reason": (
            "ZIP-level Small Area FMR exception. The county-level workbooks "
            "have no ZIP rows, and Grafton County, NH is nonmetropolitan, so "
            "it is outside the mapped MSAs."
        ),
    },
]

# Areas HUD lists with valid reevaluation requests where the FY2027 FMRs are
# nevertheless in effect; their values may change after reevaluation.
FY27_PENDING_REEVALUATION = [
    "Coos County, OR",
    "Curry County, OR",
    "Seattle-Bellevue, WA HUD Metro FMR Area",
    "Yolo, CA HUD Metro FMR Area",
    "San Francisco, CA HUD Metro FMR Area",
    "ZIP Code 06073 in the Hartford-West Hartford-East Hartford, CT MSA",
]

# Requests HUD received but did not count as valid; FY2027 FMRs are in effect.
FY27_INVALID_REEVALUATION_REQUESTS = [
    {
        "listedAs": "Grand Rapids-Wyoming, MI HUD Metro FMR Area",
        "reason": (
            "Not supported by agencies representing at least half of the "
            "vouchers in the FMR area, so FY2027 FMRs are in effect; agencies "
            "may still submit rental survey data by January 8, 2027."
        ),
    },
]

# ─── Source loading ───────────────────────────────────────────────────────────


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def verify_source(source: Source, data: bytes) -> None:
    if not data:
        raise RuntimeError(
            f"{source.url} returned no bytes. HUD's firewall answers scripted "
            "requests with an empty HTTP 202; download the file in a browser "
            "and pass it with --fy27/--fy26/--exceptions."
        )
    digest = sha256_hex(data)
    if digest != source.sha256:
        raise RuntimeError(
            f"SHA-256 mismatch for {source.url}: got {digest}, expected "
            f"{source.sha256}. HUD may have republished the file; review the "
            "change before updating the pinned hash."
        )


def download(source: Source) -> bytes:
    import requests  # type: ignore[import-untyped]  # only needed for downloads

    print(f"Downloading {source.url} ...")
    resp = requests.get(source.url, timeout=60, headers={"User-Agent": "h1b-compass/3.0"})
    resp.raise_for_status()
    return resp.content


def read_source(source: Source, path: Path | None) -> bytes:
    data = path.read_bytes() if path else download(source)
    verify_source(source, data)
    print(f"  {source.role}: {len(data):,} bytes, sha256 {source.sha256[:12]}… verified")
    return data


_NS = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "pr": "http://schemas.openxmlformats.org/package/2006/relationships",
}


def read_xlsx_rows(data: bytes, sheet: str) -> list[dict[str, str]]:
    """Read one worksheet into header-keyed dicts using only the stdlib.

    The FY26 revised workbook carries a malformed document-properties date
    that openpyxl refuses to open, so the sheet XML is read directly.
    """
    with zipfile.ZipFile(BytesIO(data)) as z:
        names = set(z.namelist())
        shared: list[str] = []
        if "xl/sharedStrings.xml" in names:
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            shared = [
                "".join(t.text or "" for t in si.iter(f"{{{_NS['m']}}}t"))
                for si in root.findall("m:si", _NS)
            ]
        workbook = ET.fromstring(z.read("xl/workbook.xml"))
        rels = {
            rel.get("Id"): rel.get("Target")
            for rel in ET.fromstring(z.read("xl/_rels/workbook.xml.rels")).findall(
                "pr:Relationship", _NS
            )
        }
        target = None
        sheets = workbook.find("m:sheets", _NS)
        for node in sheets if sheets is not None else []:
            if node.get("name") == sheet:
                target = (rels.get(node.get(f"{{{_NS['r']}}}id")) or "").lstrip("/")
                if not target.startswith("xl/"):
                    target = "xl/" + target
                break
        if target is None:
            raise KeyError(f"Worksheet {sheet!r} not found")
        sheet_root = ET.fromstring(z.read(target))

    grid: list[dict[str, str]] = []
    for row in sheet_root.iter(f"{{{_NS['m']}}}row"):
        cells: dict[str, str] = {}
        for cell in row.findall("m:c", _NS):
            column = re.sub(r"\d+", "", cell.get("r", ""))
            kind = cell.get("t")
            if kind == "s":
                value = shared[int(cell.findtext("m:v", default="", namespaces=_NS))]
            elif kind == "inlineStr":
                value = "".join(t.text or "" for t in cell.iter(f"{{{_NS['m']}}}t"))
            else:
                value = cell.findtext("m:v", default="", namespaces=_NS)
            cells[column] = value
        grid.append(cells)
    if not grid:
        raise ValueError(f"Worksheet {sheet!r} is empty")
    header = grid[0]
    return [{header[col]: value for col, value in cells.items() if col in header} for cells in grid[1:]]


# ─── HUD areas ────────────────────────────────────────────────────────────────


@dataclass
class HudArea:
    code: str
    name: str
    metro: bool
    fmr: Fmr
    fips: frozenset[str]

    @property
    def cbsa(self) -> str | None:
        match = re.match(r"^METRO(\d{5})", self.code)
        return match.group(1) if match else None


def hud_areas(rows: list[dict[str, str]]) -> dict[str, HudArea]:
    """Collapse county/town rows into HUD FMR areas.

    Every row of one HUD area repeats the same FMRs; a disagreement means the
    workbook is not what this script expects, so it stops instead of guessing.
    """
    areas: dict[str, HudArea] = {}
    for row in rows:
        code = (row.get("hud_area_code") or "").strip()
        if not code:
            continue
        fmr = tuple(int(float(row[f"fmr_{b}"])) for b in BEDROOMS)
        metro = str(row.get("metro", "")).strip() in {"1", "1.0"}
        name = row["hud_area_name"].strip()
        existing = areas.get(code)
        if existing is None:
            areas[code] = HudArea(code, name, metro, fmr, frozenset({row["fips"]}))
            continue
        if (existing.fmr, existing.metro, existing.name) != (fmr, metro, name):
            raise ValueError(f"Rows for HUD area {code} disagree")
        existing.fips = existing.fips | {row["fips"]}
    return areas


@dataclass(frozen=True)
class EffectiveArea:
    code: str
    name: str
    fy: int
    fmr: Fmr
    cbsa: str


def effective_metro_areas(
    current: dict[str, HudArea],
    prior: dict[str, HudArea],
    held_over: dict[str, tuple[str, str]],
) -> list[EffectiveArea]:
    """Pick the FMR year in effect for each metropolitan HUD area.

    The FY2027 workbook defines the geography. A held-over area takes its
    values from the FY2026 workbook and must have the same name and the same
    county/town membership there, otherwise the held-over values would apply
    to a different place.
    """
    for code, (_listed, workbook_name) in held_over.items():
        if code not in current:
            raise ValueError(f"Held-over area {code} is missing from the FY{FISCAL_YEAR} workbook")
        if code not in prior:
            raise ValueError(
                f"Held-over area {code} is missing from the FY{HELD_OVER_FISCAL_YEAR} workbook"
            )
        for label, area in (("current", current[code]), ("prior", prior[code])):
            if area.name != workbook_name:
                raise ValueError(
                    f"Held-over area {code} is named {area.name!r} in the {label} "
                    f"workbook, expected {workbook_name!r}"
                )
        if current[code].fips != prior[code].fips:
            raise ValueError(f"Held-over area {code} changed membership between years")

    effective = []
    for code, area in sorted(current.items()):
        if not area.metro or area.cbsa is None:
            continue
        if code in held_over:
            effective.append(
                EffectiveArea(code, area.name, HELD_OVER_FISCAL_YEAR, prior[code].fmr, area.cbsa)
            )
        else:
            effective.append(EffectiveArea(code, area.name, FISCAL_YEAR, area.fmr, area.cbsa))
    return effective


# ─── Aggregation ──────────────────────────────────────────────────────────────


def aggregate_by_cbsa(areas: list[EffectiveArea]) -> dict[str, dict]:
    """Maximum effective FMR per bedroom across the HUD areas of each CBSA.

    fmr_fy records the fiscal year of the area that supplied each maximum.
    When areas from both years tie on a value, the current fiscal year is
    reported, because the value is published for that year as well.
    """
    grouped: dict[str, list[EffectiveArea]] = {}
    for area in areas:
        grouped.setdefault(area.cbsa, []).append(area)

    result: dict[str, dict] = {}
    for cbsa in sorted(grouped):
        members = sorted(grouped[cbsa], key=lambda a: a.code)
        record: dict = {"area_name": f"Highest HUD-area FMR within CBSA {cbsa}"}
        years = []
        for b in BEDROOMS:
            winner = max(members, key=lambda a: (a.fmr[b], a.fy))
            record[f"fmr_{b}"] = winner.fmr[b]
            years.append(winner.fy)
        record["metro"] = 1
        record["fmr_fy"] = years
        record["hud_areas"] = [
            {"code": a.code, "name": a.name, "fy": a.fy, "fmr": list(a.fmr)} for a in members
        ]
        result[cbsa] = record
    return result


def year_summary(areas: dict[str, dict]) -> dict[str, int]:
    summary = {"currentOnly": 0, "heldOverOnly": 0, "mixed": 0}
    for record in areas.values():
        years = {a["fy"] for a in record["hud_areas"]}
        if years == {FISCAL_YEAR}:
            summary["currentOnly"] += 1
        elif years == {HELD_OVER_FISCAL_YEAR}:
            summary["heldOverOnly"] += 1
        else:
            summary["mixed"] += 1
    return summary


def build_catalog(
    fy27_bytes: bytes,
    fy26_bytes: bytes,
    exceptions_bytes: bytes,
    held_over: dict[str, tuple[str, str]] = HELD_OVER_AREAS,
) -> dict:
    current = hud_areas(read_xlsx_rows(fy27_bytes, FY27_SOURCE.sheet))
    prior = hud_areas(read_xlsx_rows(fy26_bytes, FY26_SOURCE.sheet))
    effective = effective_metro_areas(current, prior, held_over)
    areas = aggregate_by_cbsa(effective)

    sources = []
    for source, data in (
        (FY27_SOURCE, fy27_bytes),
        (FY26_SOURCE, fy26_bytes),
        (EXCEPTIONS_SOURCE, exceptions_bytes),
    ):
        sources.append(
            {"role": source.role, "url": source.url, "sha256": sha256_hex(data), "bytes": len(data)}
        )

    held = []
    for code, (listed, _name) in held_over.items():
        area = current[code]
        held.append(
            {
                "code": code,
                "name": area.name,
                "listedAs": listed,
                "metro": area.metro,
                "cbsa": area.cbsa if area.metro else None,
            }
        )
    held.sort(key=lambda item: str(item["code"]))

    return {
        "meta": {
            "fiscalYear": str(FISCAL_YEAR),
            "effectiveFrom": EFFECTIVE_FROM,
            "heldOverFiscalYear": str(HELD_OVER_FISCAL_YEAR),
            "exceptionsAsOf": EXCEPTIONS_AS_OF,
            "sourceUrl": FMR_SOURCE_PAGE,
            "sourceFile": FY27_SOURCE.url,
            "sources": sources,
            "aggregation": AGGREGATION,
            "granularity": "hud_area_wide_fmr_no_zip_level_small_area_fmrs",
            "heldOverAreas": held,
            "omittedExceptions": OMITTED_EXCEPTIONS,
            "fy2027PendingReevaluation": FY27_PENDING_REEVALUATION,
            "fy2027InvalidReevaluationRequests": FY27_INVALID_REEVALUATION_REQUESTS,
            "yearSummary": year_summary(areas),
            "areaCount": len(areas),
        },
        "areas": areas,
    }


# ─── CLI ──────────────────────────────────────────────────────────────────────


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--fy27", type=Path, help="Local copy of FY27_FMRs.xlsx")
    parser.add_argument("--fy26", type=Path, help="Local copy of FY26_FMRs_revised.xlsx")
    parser.add_argument(
        "--exceptions", type=Path, help="Local copy of Reevaluation-Requests-FY27-FMRs.pdf"
    )
    parser.add_argument("--output", type=Path, default=OUTPUT_PATH)
    args = parser.parse_args(argv)

    catalog = build_catalog(
        read_source(FY27_SOURCE, args.fy27),
        read_source(FY26_SOURCE, args.fy26),
        read_source(EXCEPTIONS_SOURCE, args.exceptions),
    )
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(catalog, separators=(",", ":"), ensure_ascii=False) + "\n")

    meta = catalog["meta"]
    print(f"Saved {meta['areaCount']} metropolitan CBSAs -> {args.output}")
    print(f"  year summary: {meta['yearSummary']}")
    for cbsa in ("41860", "41940", "31080"):  # San Francisco, San Jose, Los Angeles
        record = catalog["areas"].get(cbsa)
        if record:
            values = [record[f"fmr_{b}"] for b in BEDROOMS]
            print(f"  CBSA {cbsa}: {values} years {record['fmr_fy']}")


if __name__ == "__main__":
    main()
