#!/usr/bin/env python3
"""
Fetch DOL OFLC prevailing wages for Wage Year 2026-27.

Source:
  https://flag.dol.gov/sites/default/files/wages/OFLC_Wages_2026-27.zip

Outputs:
  public/data/occupations.json
  public/data/wages/{socCode}.json

The occupation catalog is generated from the official OEWS occupation table.
Wages are split by SOC code so the browser only downloads the selected
occupation instead of a monolithic file containing the full source catalog.
"""

import csv
import hashlib
import io
import json
import shutil
import zipfile
from collections import defaultdict
from pathlib import Path

import requests

DATA_DIR = Path(__file__).parent.parent / "public" / "data"
CATALOG_PATH = DATA_DIR / "occupations.json"
WAGES_DIR = DATA_DIR / "wages"

OFLC_URL = "https://flag.dol.gov/sites/default/files/wages/OFLC_Wages_2026-27.zip"
HOURS_PER_YEAR = 2080

WAGE_YEAR = {
    "wageYear": "2026-27",
    "validFrom": "2026-07-01",
    "validThrough": "2027-06-30",
    "updatedOn": "2026-07-01",
    "socVersion": "2018",
    "sourceUrl": "https://flag.dol.gov/wage-data/wage-data-downloads",
}

MAJOR_GROUPS = {
    "11-0000": "Management Occupations",
    "13-0000": "Business and Financial Operations Occupations",
    "15-0000": "Computer and Mathematical Occupations",
    "17-0000": "Architecture and Engineering Occupations",
    "19-0000": "Life, Physical, and Social Science Occupations",
    "21-0000": "Community and Social Service Occupations",
    "23-0000": "Legal Occupations",
    "25-0000": "Educational Instruction and Library Occupations",
    "27-0000": "Arts, Design, Entertainment, Sports, and Media Occupations",
    "29-0000": "Healthcare Practitioners and Technical Occupations",
    "31-0000": "Healthcare Support Occupations",
    "33-0000": "Protective Service Occupations",
    "35-0000": "Food Preparation and Serving Related Occupations",
    "37-0000": "Building and Grounds Cleaning and Maintenance Occupations",
    "39-0000": "Personal Care and Service Occupations",
    "41-0000": "Sales and Related Occupations",
    "43-0000": "Office and Administrative Support Occupations",
    "45-0000": "Farming, Fishing, and Forestry Occupations",
    "47-0000": "Construction and Extraction Occupations",
    "49-0000": "Installation, Maintenance, and Repair Occupations",
    "51-0000": "Production Occupations",
    "53-0000": "Transportation and Material Moving Occupations",
}

ALIASES = {
    "15-1212": ["Cybersecurity", "Security Engineer"],
    "15-1243": ["Data Engineer", "DB Architect"],
    "15-1244": ["DevOps", "Site Reliability Engineer", "SRE"],
    "15-1252": ["Software Developer", "Software Engineer"],
    "15-1254": ["Frontend Developer", "Web Developer"],
    "15-1255": ["Frontend Designer", "UI/UX Designer"],
    "15-2051": ["AI Engineer", "Machine Learning Engineer"],
    "17-2061": ["Hardware Engineer"],
    "19-2041": ["Environmental Scientist"],
    "13-2051": ["Financial Analyst", "Investment Analyst"],
}

COLLECTIONS = [
    {
        "id": "technology",
        "title": "Technology & Analytics",
        "codes": [
            "11-3021",
            "15-1211", "15-1212", "15-1221", "15-1231", "15-1232",
            "15-1241", "15-1242", "15-1243", "15-1244", "15-1251",
            "15-1252", "15-1253", "15-1254", "15-1255", "15-1299",
            "15-2011", "15-2021", "15-2031", "15-2041", "15-2051",
            "15-2099", "17-2061", "17-2071", "17-2072", "25-1021",
        ],
    },
    {
        "id": "environment",
        "title": "Environment & Climate",
        "codes": [
            "17-2081", "17-3025", "19-1031", "19-1032",
            "19-2021", "19-2041", "19-2042", "19-2043", "19-4042",
            "19-4043", "19-4044", "19-4071", "25-1043", "25-1053",
            "45-4011",
        ],
    },
    {
        "id": "energy",
        "title": "Energy-related",
        "codes": [
            "17-2071", "17-2151", "17-2161", "17-2171", "19-4051",
            "47-2011", "47-2111", "47-2231", "47-5011", "47-5012",
            "47-5013", "47-5071", "49-2095", "49-9051", "49-9081",
            "51-8011", "51-8012", "51-8013", "51-8092", "51-8093",
            "53-7071",
        ],
    },
    {
        "id": "finance",
        "title": "Finance, Insurance & Economics",
        "codes": [
            "11-3031", "13-1031", "13-1032", "13-2011", "13-2022",
            "13-2023", "13-2031", "13-2041", "13-2051", "13-2052",
            "13-2053", "13-2054", "13-2061", "13-2071", "13-2072",
            "13-2081", "13-2082", "13-2099", "15-2011", "19-3011",
            "25-1063", "41-3021", "41-3031", "43-3011", "43-3031",
            "43-3051", "43-3099", "43-4041", "43-4131", "43-4141",
            "43-9041",
        ],
    },
]


def major_group_for(soc_code: str) -> str:
    return f"{soc_code[:2]}-0000"


def main() -> None:
    print(f"Downloading OFLC wage data from {OFLC_URL}...")
    response = requests.get(
        OFLC_URL,
        timeout=120,
        headers={"User-Agent": "h1b-compass/2.0"},
    )
    response.raise_for_status()
    print(f"Downloaded {len(response.content) / 1024 / 1024:.1f} MB")
    source_sha256 = hashlib.sha256(response.content).hexdigest()

    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        with archive.open("oes_soc_occs.csv") as occupations_file:
            occupation_rows = list(
                csv.DictReader(io.TextIOWrapper(occupations_file, encoding="utf-8-sig"))
            )

        official_titles = {
            row["soccode"].strip(): row["Title"].strip()
            for row in occupation_rows
        }

        wages_by_soc: dict[str, dict[str, dict[str, int]]] = defaultdict(dict)
        with archive.open("ALC_Export.csv") as wage_file:
            for row in csv.DictReader(
                io.TextIOWrapper(wage_file, encoding="utf-8-sig")
            ):
                soc_code = row["SocCode"].strip()
                if soc_code not in official_titles:
                    continue

                try:
                    wages = {
                        f"L{level}": round(
                            float(row[f"Level{level}"]) * HOURS_PER_YEAR
                        )
                        for level in range(1, 5)
                    }
                except (KeyError, ValueError):
                    continue

                wages_by_soc[soc_code][row["Area"].strip()] = wages

    missing_groups = {
        major_group_for(code)
        for code in official_titles
        if major_group_for(code) not in MAJOR_GROUPS
    }
    if missing_groups:
        raise ValueError(f"Missing major-group labels: {sorted(missing_groups)}")

    excluded_codes = sorted(set(official_titles) - set(wages_by_soc))
    if excluded_codes:
        print(
            "Excluding occupations without complete L1-L4 wages: "
            + ", ".join(
                f"{code} ({official_titles[code]})" for code in excluded_codes
            )
        )

    if WAGES_DIR.exists():
        shutil.rmtree(WAGES_DIR)
    WAGES_DIR.mkdir(parents=True)

    for soc_code, area_wages in sorted(wages_by_soc.items()):
        output_path = WAGES_DIR / f"{soc_code}.json"
        output_path.write_text(
            json.dumps(area_wages, separators=(",", ":"), sort_keys=True)
        )

    available_codes = set(wages_by_soc)
    occupations = [
        {
            "code": code,
            "title": official_titles[code],
            "groupCode": major_group_for(code),
            "areaCount": len(wages_by_soc[code]),
            **({"aliases": ALIASES[code]} if code in ALIASES else {}),
        }
        for code in sorted(available_codes)
    ]
    collections = [
        {
            **collection,
            "codes": [
                code for code in collection["codes"] if code in available_codes
            ],
        }
        for collection in COLLECTIONS
    ]

    area_codes = {
        area_code
        for area_wages in wages_by_soc.values()
        for area_code in area_wages
    }
    catalog = {
        "meta": {
            **WAGE_YEAR,
            "sourceFile": OFLC_URL,
            "sourceSha256": source_sha256,
            "sourceOccupationCount": len(official_titles),
            "occupationCount": len(occupations),
            "areaCount": len(area_codes),
            "excludedOccupationCodes": excluded_codes,
        },
        "groups": [
            {"code": code, "title": title}
            for code, title in MAJOR_GROUPS.items()
        ],
        "collections": collections,
        "occupations": occupations,
    }
    CATALOG_PATH.write_text(json.dumps(catalog, separators=(",", ":")))

    print(
        f"Saved {len(occupations)} occupation files across "
        f"{len(area_codes)} wage areas"
    )
    print(f"Catalog -> {CATALOG_PATH}")
    print(f"Wages  -> {WAGES_DIR}")


if __name__ == "__main__":
    main()
