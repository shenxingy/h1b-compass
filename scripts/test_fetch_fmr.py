#!/usr/bin/env python3
"""
Deterministic tests for scripts/fetch_fmr.py on small synthetic HUD workbooks.

Run: python3 -m unittest scripts/test_fetch_fmr.py   (also run by npm run test:data)

The optional reproduction test regenerates public/data/rent.json from the real
HUD files when HUD_FMR_SOURCE_DIR points at a directory holding
FY27_FMRs.xlsx, FY26_FMRs_revised.xlsx and Reevaluation-Requests-FY27-FMRs.pdf.
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import sys
import tempfile
import unittest
import zipfile
from dataclasses import replace
from pathlib import Path
from xml.sax.saxutils import escape

sys.path.insert(0, str(Path(__file__).parent))

import fetch_fmr as fmr  # noqa: E402

HEADER = [
    "stusps", "state", "hud_area_code", "countyname", "county_town_name", "metro",
    "hud_area_name", "fips", "pop", "fmr_0", "fmr_1", "fmr_2", "fmr_3", "fmr_4",
]


# ─── Synthetic workbook ───────────────────────────────────────────────────────


def column(index: int) -> str:
    return "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[index]


def make_xlsx(sheet: str, rows: list[list], extra_sheet: str = "Field_Descriptions") -> bytes:
    """Minimal workbook: shared strings for text, numbers inline, two sheets."""
    shared: list[str] = []

    def cell(ref: str, value) -> str:
        if isinstance(value, (int, float)):
            return f'<c r="{ref}"><v>{value}</v></c>'
        shared.append(str(value))
        return f'<c r="{ref}" t="s"><v>{len(shared) - 1}</v></c>'

    body = "".join(
        f'<row r="{r + 1}">'
        + "".join(cell(f"{column(c)}{r + 1}", v) for c, v in enumerate(row))
        + "</row>"
        for r, row in enumerate([HEADER, *rows])
    )
    main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    rel_ns = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr(
            "xl/workbook.xml",
            f'<workbook xmlns="{main}" xmlns:r="{rel_ns}"><sheets>'
            f'<sheet name="{extra_sheet}" sheetId="1" r:id="rId1"/>'
            f'<sheet name="{sheet}" sheetId="2" r:id="rId2"/></sheets></workbook>',
        )
        z.writestr(
            "xl/_rels/workbook.xml.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Target="worksheets/sheet2.xml"/>'
            '<Relationship Id="rId2" Target="/xl/worksheets/sheet1.xml"/></Relationships>',
        )
        z.writestr("xl/worksheets/sheet1.xml", f'<worksheet xmlns="{main}"><sheetData>{body}</sheetData></worksheet>')
        z.writestr(
            "xl/worksheets/sheet2.xml",
            f'<worksheet xmlns="{main}"><sheetData><row r="1">'
            f'<c r="A1" t="inlineStr"><is><t>Field_Name</t></is></c></row>'
            f'<row r="2"><c r="A2" t="inlineStr"><is><t>hud_area_code</t></is></c></row>'
            "</sheetData></worksheet>",
        )
        z.writestr(
            "xl/sharedStrings.xml",
            f'<sst xmlns="{main}">' + "".join(f"<si><t>{escape(s)}</t></si>" for s in shared) + "</sst>",
        )
    return buf.getvalue()


def row(code: str, name: str, fips: str, values: list[int], metro: int = 1) -> list:
    return ["CA", "06", code, "Some County", "", metro, name, fips, 1000, *values]


# A synthetic world mirroring the real cases:
#   CBSA 31080: one FY2027 area + one held-over area  (Los Angeles / Santa Ana)
#   CBSA 41940: held-over area + FY2027 county       (San Jose / San Benito)
#   CBSA 41860: FY2027 only                          (San Francisco)
#   NCNTY:      held-over nonmetro county            (Merrimack County, NH)
LA, SA = "METRO31080MM4480", "METRO31080MM5945"
SJ, SB = "METRO41940M41940", "METRO41940N06069"
SF1, SF2 = "METRO41860MM7360", "METRO41860MM5775"
NONMETRO = "NCNTY33013N33013"

FY27_ROWS = [
    row(LA, "Los Angeles HMFA", "0603799999", [2151, 2402, 2964, 3760, 4208]),
    row(SA, "Santa Ana HMFA", "0605999999", [2580, 2610, 3057, 4153, 4964]),
    row(SJ, "San Jose HMFA", "0608599999", [2458, 2778, 3272, 4396, 4688]),
    row(SB, "San Benito County", "0606999999", [2279, 2296, 3004, 4160, 4555]),
    row(SF1, "San Francisco HMFA", "0607599999", [2574, 3003, 3697, 4832, 5439]),
    row(SF1, "San Francisco HMFA", "0604199999", [2574, 3003, 3697, 4832, 5439]),
    row(SF2, "Oakland HMFA", "0600199999", [2088, 2290, 2805, 3592, 4250]),
    row(NONMETRO, "Merrimack County, NH", "3301399999", [1253, 1376, 1800, 2357, 2366], metro=0),
]
FY26_ROWS = [
    row(LA, "Los Angeles HMFA", "0603799999", [1863, 2085, 2601, 3298, 3672]),
    row(SA, "Santa Ana HMFA", "0605999999", [2682, 2746, 3236, 4393, 5246]),
    row(SJ, "San Jose HMFA", "0608599999", [2621, 2982, 3483, 4602, 5010]),
    row(SB, "San Benito County", "0606999999", [2000, 2100, 2700, 3700, 4100]),
    row(SF1, "San Francisco HMFA", "0607599999", [2485, 2977, 3604, 4604, 4772]),
    row(SF1, "San Francisco HMFA", "0604199999", [2485, 2977, 3604, 4604, 4772]),
    row(SF2, "Oakland HMFA", "0600199999", [1900, 2100, 2600, 3300, 3900]),
    row(NONMETRO, "Merrimack County, NH", "3301399999", [1200, 1300, 1700, 2200, 2300], metro=0),
]
HELD_OVER = {
    SA: ("Santa Ana-Anaheim-Irvine, CA HUD Metro FMR Area", "Santa Ana HMFA"),
    SJ: ("San Jose-Sunnyvale-Santa Clara, CA HUD Metro FMR Area", "San Jose HMFA"),
    NONMETRO: ("Merrimack County, NH", "Merrimack County, NH"),
}


def areas(rows: list[list]) -> dict[str, fmr.HudArea]:
    return fmr.hud_areas(fmr.read_xlsx_rows(make_xlsx("S", rows), "S"))


def build(fy27_rows=FY27_ROWS, fy26_rows=FY26_ROWS, held_over=HELD_OVER) -> dict:
    return fmr.build_catalog(
        make_xlsx(fmr.FY27_SOURCE.sheet, fy27_rows),
        make_xlsx(fmr.FY26_SOURCE.sheet, fy26_rows),
        b"%PDF synthetic exceptions list",
        held_over,
    )


def values(record: dict) -> list[int]:
    return [record[f"fmr_{b}"] for b in range(5)]


# ─── Workbook reading ─────────────────────────────────────────────────────────


class ReadXlsxTest(unittest.TestCase):
    def test_reads_named_sheet_with_shared_and_numeric_cells(self):
        rows = fmr.read_xlsx_rows(make_xlsx("FY27_FMRs", FY27_ROWS), "FY27_FMRs")
        self.assertEqual(len(rows), len(FY27_ROWS))
        self.assertEqual(rows[0]["hud_area_code"], LA)
        self.assertEqual(rows[0]["fmr_4"], "4208")
        self.assertEqual(rows[-1]["metro"], "0")

    def test_reads_inline_strings_from_the_other_sheet(self):
        rows = fmr.read_xlsx_rows(make_xlsx("FY27_FMRs", FY27_ROWS), "Field_Descriptions")
        self.assertEqual(rows, [{"Field_Name": "hud_area_code"}])

    def test_missing_sheet_is_an_error(self):
        with self.assertRaises(KeyError):
            fmr.read_xlsx_rows(make_xlsx("FY27_FMRs", FY27_ROWS), "FY26_FMRs")


# ─── HUD areas and effective year ─────────────────────────────────────────────


class EffectiveYearTest(unittest.TestCase):
    def test_rows_collapse_to_areas_with_all_fips(self):
        result = areas(FY27_ROWS)
        self.assertEqual(result[SF1].fips, {"0607599999", "0604199999"})
        self.assertEqual(result[SF1].cbsa, "41860")
        self.assertIsNone(result[NONMETRO].cbsa)

    def test_disagreeing_rows_in_one_area_stop_generation(self):
        bad = [*FY27_ROWS, row(SF1, "San Francisco HMFA", "0608199999", [1, 2, 3, 4, 5])]
        with self.assertRaisesRegex(ValueError, "disagree"):
            areas(bad)

    def test_held_over_area_uses_fy2026_and_others_fy2027(self):
        effective = {
            a.code: a for a in fmr.effective_metro_areas(areas(FY27_ROWS), areas(FY26_ROWS), HELD_OVER)
        }
        self.assertEqual((effective[SA].fy, effective[SA].fmr), (2026, (2682, 2746, 3236, 4393, 5246)))
        self.assertEqual((effective[SJ].fy, effective[SJ].fmr), (2026, (2621, 2982, 3483, 4602, 5010)))
        self.assertEqual((effective[LA].fy, effective[LA].fmr), (2027, (2151, 2402, 2964, 3760, 4208)))
        self.assertEqual(effective[SB].fy, 2027)
        self.assertNotIn(NONMETRO, effective, "nonmetropolitan areas are not mapped")

    def test_held_over_name_must_match_both_workbooks(self):
        renamed = {**HELD_OVER, SA: ("Santa Ana listed", "Some other name")}
        with self.assertRaisesRegex(ValueError, "named"):
            fmr.effective_metro_areas(areas(FY27_ROWS), areas(FY26_ROWS), renamed)

    def test_held_over_area_missing_from_prior_year_stops_generation(self):
        prior = [r for r in FY26_ROWS if r[2] != SJ]
        with self.assertRaisesRegex(ValueError, "missing from the FY2026"):
            fmr.effective_metro_areas(areas(FY27_ROWS), areas(prior), HELD_OVER)

    def test_held_over_area_with_changed_membership_stops_generation(self):
        prior = [*FY26_ROWS, row(SJ, "San Jose HMFA", "0608799999", [2621, 2982, 3483, 4602, 5010])]
        with self.assertRaisesRegex(ValueError, "membership"):
            fmr.effective_metro_areas(areas(FY27_ROWS), areas(prior), HELD_OVER)


# ─── Aggregation and year labels ──────────────────────────────────────────────


class AggregateTest(unittest.TestCase):
    def setUp(self):
        self.catalog = build()
        self.areas = self.catalog["areas"]

    def test_year_is_applied_before_the_maximum(self):
        # Aggregating FY2027 first would give Santa Ana's FY2027 2580; the
        # value in effect is Santa Ana's FY2026 2682.
        self.assertEqual(values(self.areas["31080"]), [2682, 2746, 3236, 4393, 5246])
        self.assertEqual(self.areas["31080"]["fmr_fy"], [2026] * 5)
        # San Jose: FY2027 HMFA value 2458 is not in effect.
        self.assertEqual(values(self.areas["41940"]), [2621, 2982, 3483, 4602, 5010])

    def test_normal_msa_takes_fy2027_maximum(self):
        self.assertEqual(values(self.areas["41860"]), [2574, 3003, 3697, 4832, 5439])
        self.assertEqual(self.areas["41860"]["fmr_fy"], [2027] * 5)

    def test_contributions_list_every_area_with_its_year(self):
        self.assertEqual(
            [(a["code"], a["fy"], a["fmr"]) for a in self.areas["31080"]["hud_areas"]],
            [
                (LA, 2027, [2151, 2402, 2964, 3760, 4208]),
                (SA, 2026, [2682, 2746, 3236, 4393, 5246]),
            ],
        )

    def test_per_bedroom_year_follows_the_winning_area(self):
        # Make the FY2027 county win 3BR and 4BR only.
        fy27 = [
            row(SB, "San Benito County", "0606999999", [2279, 2296, 3004, 4700, 5100]) if r[2] == SB else r
            for r in FY27_ROWS
        ]
        record = build(fy27_rows=fy27)["areas"]["41940"]
        self.assertEqual(values(record), [2621, 2982, 3483, 4700, 5100])
        self.assertEqual(record["fmr_fy"], [2026, 2026, 2026, 2027, 2027])

    def test_tie_between_years_reports_current_year(self):
        fy27 = [
            row(SB, "San Benito County", "0606999999", [2621, 2296, 3004, 4160, 4555]) if r[2] == SB else r
            for r in FY27_ROWS
        ]
        record = build(fy27_rows=fy27)["areas"]["41940"]
        self.assertEqual(record["fmr_0"], 2621)
        self.assertEqual(record["fmr_fy"][0], 2027)

    def test_year_summary_counts_current_held_and_mixed(self):
        self.assertEqual(self.catalog["meta"]["yearSummary"], {"currentOnly": 1, "heldOverOnly": 0, "mixed": 2})

    def test_metadata_records_years_exceptions_and_hashes(self):
        meta = self.catalog["meta"]
        self.assertEqual((meta["fiscalYear"], meta["heldOverFiscalYear"]), ("2027", "2026"))
        self.assertEqual(meta["effectiveFrom"], "2026-10-01")
        self.assertEqual(meta["areaCount"], 3)
        self.assertEqual(
            {h["code"]: h["cbsa"] for h in meta["heldOverAreas"]},
            {SA: "31080", SJ: "41940", NONMETRO: None},
        )
        self.assertEqual(meta["omittedExceptions"][0]["listedAs"], "ZIP Codes 03766 and 03784 in Grafton County, NH")
        pdf = next(s for s in meta["sources"] if s["role"] == "fy2027_reevaluation_list")
        self.assertEqual(pdf["sha256"], hashlib.sha256(b"%PDF synthetic exceptions list").hexdigest())

    def test_output_is_deterministic(self):
        self.assertEqual(json.dumps(build()), json.dumps(build()))


# ─── Source verification ──────────────────────────────────────────────────────


class VerifySourceTest(unittest.TestCase):
    def test_empty_http_202_body_is_rejected_with_instructions(self):
        with self.assertRaisesRegex(RuntimeError, "202"):
            fmr.verify_source(fmr.FY27_SOURCE, b"")

    def test_hash_mismatch_is_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "SHA-256 mismatch"):
            fmr.verify_source(fmr.FY27_SOURCE, b"not the workbook")

    def test_matching_hash_is_accepted(self):
        data = b"pinned bytes"
        source = replace(fmr.FY27_SOURCE, sha256=hashlib.sha256(data).hexdigest())
        fmr.verify_source(source, data)

    def test_held_over_pins_cover_hud_list(self):
        self.assertEqual(len(fmr.HELD_OVER_AREAS), 12)
        self.assertEqual(sum(code.startswith("METRO") for code in fmr.HELD_OVER_AREAS), 11)


# ─── Optional: reproduce the committed file from the real HUD sources ─────────


@unittest.skipUnless(os.environ.get("HUD_FMR_SOURCE_DIR"), "HUD_FMR_SOURCE_DIR not set")
class ReproduceCommittedDataTest(unittest.TestCase):
    def test_regenerated_rent_json_matches_committed_bytes(self):
        source_dir = Path(os.environ["HUD_FMR_SOURCE_DIR"])
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "rent.json"
            fmr.main([
                "--fy27", str(source_dir / "FY27_FMRs.xlsx"),
                "--fy26", str(source_dir / "FY26_FMRs_revised.xlsx"),
                "--exceptions", str(source_dir / "Reevaluation-Requests-FY27-FMRs.pdf"),
                "--output", str(out),
            ])
            self.assertEqual(out.read_bytes(), fmr.OUTPUT_PATH.read_bytes())


if __name__ == "__main__":
    unittest.main()
