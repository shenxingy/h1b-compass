#!/usr/bin/env node

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataRoot = path.join(projectRoot, "public", "data");

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(dataRoot, relativePath), "utf8"));
}

function sorted(values) {
  return [...values].sort();
}

const expectedGroups = [
  ["11-0000", "Management Occupations"],
  ["13-0000", "Business and Financial Operations Occupations"],
  ["15-0000", "Computer and Mathematical Occupations"],
  ["17-0000", "Architecture and Engineering Occupations"],
  ["19-0000", "Life, Physical, and Social Science Occupations"],
  ["21-0000", "Community and Social Service Occupations"],
  ["23-0000", "Legal Occupations"],
  ["25-0000", "Educational Instruction and Library Occupations"],
  ["27-0000", "Arts, Design, Entertainment, Sports, and Media Occupations"],
  ["29-0000", "Healthcare Practitioners and Technical Occupations"],
  ["31-0000", "Healthcare Support Occupations"],
  ["33-0000", "Protective Service Occupations"],
  ["35-0000", "Food Preparation and Serving Related Occupations"],
  ["37-0000", "Building and Grounds Cleaning and Maintenance Occupations"],
  ["39-0000", "Personal Care and Service Occupations"],
  ["41-0000", "Sales and Related Occupations"],
  ["43-0000", "Office and Administrative Support Occupations"],
  ["45-0000", "Farming, Fishing, and Forestry Occupations"],
  ["47-0000", "Construction and Extraction Occupations"],
  ["49-0000", "Installation, Maintenance, and Repair Occupations"],
  ["51-0000", "Production Occupations"],
  ["53-0000", "Transportation and Material Moving Occupations"],
];

const catalog = readJson("occupations.json");
const boundaries = readJson("msas.geojson");
const rentCatalog = readJson("rent.json");

assert.equal(catalog.meta.wageYear, "2026-27");
assert.equal(catalog.meta.validFrom, "2026-07-01");
assert.equal(catalog.meta.validThrough, "2027-06-30");
assert.equal(catalog.meta.updatedOn, "2026-07-01");
assert.equal(catalog.meta.socVersion, "2018");
assert.match(catalog.meta.sourceSha256, /^[a-f0-9]{64}$/);
assert.equal(catalog.meta.sourceOccupationCount, 848);
assert.equal(catalog.meta.occupationCount, catalog.occupations.length);
assert.equal(
  catalog.meta.sourceOccupationCount,
  catalog.meta.occupationCount + catalog.meta.excludedOccupationCodes.length,
);
assert.deepEqual(
  catalog.groups.map(({ code, title }) => [code, title]),
  expectedGroups,
  "The catalog must retain every civilian 2018 SOC major group with its official title",
);

const groupCodes = new Set(catalog.groups.map(({ code }) => code));
const occupationCodes = new Set();
for (const occupation of catalog.occupations) {
  assert.match(occupation.code, /^\d{2}-\d{4}$/);
  assert(!occupationCodes.has(occupation.code), `Duplicate occupation ${occupation.code}`);
  occupationCodes.add(occupation.code);
  assert(groupCodes.has(occupation.groupCode), `Unknown group for ${occupation.code}`);
  assert.equal(occupation.groupCode, `${occupation.code.slice(0, 2)}-0000`);
  assert(occupation.title.length > 0, `Missing official title for ${occupation.code}`);
}

for (const groupCode of groupCodes) {
  assert(
    catalog.occupations.some(({ groupCode: occupationGroup }) => occupationGroup === groupCode),
    `Empty occupation group ${groupCode}`,
  );
}

const collectionById = new Map(catalog.collections.map((collection) => [
  collection.id,
  collection,
]));
assert.deepEqual(sorted(collectionById.keys()), [
  "energy",
  "environment",
  "finance",
  "technology",
]);
for (const collection of catalog.collections) {
  assert.equal(
    new Set(collection.codes).size,
    collection.codes.length,
    `Duplicate code in ${collection.id}`,
  );
  for (const code of collection.codes) {
    assert(occupationCodes.has(code), `${collection.id} references unavailable ${code}`);
  }
}
for (const [collectionId, representativeCodes] of Object.entries({
  technology: ["11-3021", "15-1252", "17-2061", "25-1021"],
  environment: ["17-2081", "19-2041", "19-2043", "45-4011"],
  energy: ["17-2161", "17-2171", "47-2231", "49-9081", "51-8011"],
  finance: ["11-3031", "13-2011", "13-2051", "15-2011", "19-3011"],
})) {
  const codes = new Set(collectionById.get(collectionId).codes);
  for (const code of representativeCodes) {
    assert(codes.has(code), `${collectionId} is missing representative occupation ${code}`);
  }
}

const wageFiles = fs
  .readdirSync(path.join(dataRoot, "wages"))
  .filter((fileName) => fileName.endsWith(".json"));
assert.deepEqual(
  sorted(wageFiles.map((fileName) => fileName.slice(0, -5))),
  sorted(occupationCodes),
  "Wage files and occupation catalog must be one-to-one",
);

const m1Features = boundaries.features.filter(({ properties }) => properties.LSAD === "M1");
const m2Features = boundaries.features.filter(({ properties }) => properties.LSAD === "M2");
assert.equal(boundaries.meta.year, "2025");
assert.match(boundaries.meta.sourceSha256, /^[a-f0-9]{64}$/);
assert.equal(boundaries.meta.featureCount, boundaries.features.length);
assert.equal(boundaries.features.length, 935);
assert.equal(m1Features.length, 393);
assert.equal(m2Features.length, 542);

const m1Codes = new Set(m1Features.map(({ properties }) => properties.CBSAFP));
assert.equal(m1Codes.size, m1Features.length, "Duplicate metropolitan CBSA boundary");

let fullMetroCoverage = 0;
let sparseMetroCoverage = 0;
let minimumMetroCoverage = Number.POSITIVE_INFINITY;
for (const occupation of catalog.occupations) {
  const wageData = readJson(path.join("wages", `${occupation.code}.json`));
  const areaEntries = Object.entries(wageData);
  assert.equal(areaEntries.length, occupation.areaCount, `areaCount mismatch for ${occupation.code}`);
  let metroCoverage = 0;

  for (const [areaCode, levels] of areaEntries) {
    // OFLC uses 5-digit CBSAs plus 6/7-digit state nonmetropolitan area codes.
    assert.match(areaCode, /^\d{5,7}$/, `Invalid wage area ${areaCode}`);
    assert.deepEqual(sorted(Object.keys(levels)), ["L1", "L2", "L3", "L4"]);
    assert(
      Number.isInteger(levels.L1)
        && levels.L1 > 0
        && levels.L1 <= levels.L2
        && levels.L2 <= levels.L3
        && levels.L3 <= levels.L4,
      `Invalid wage levels for ${occupation.code}/${areaCode}`,
    );
    if (m1Codes.has(areaCode)) metroCoverage += 1;
  }

  assert(metroCoverage > 0, `${occupation.code} has no metropolitan wage data`);
  minimumMetroCoverage = Math.min(minimumMetroCoverage, metroCoverage);
  if (metroCoverage === m1Codes.size) fullMetroCoverage += 1;
  else sparseMetroCoverage += 1;
}

// ─── Rent (HUD Fair Market Rents) ────────────────────────────────────────────

const RENT_YEAR = 2027;
const HELD_OVER_YEAR = 2026;
const rentMeta = rentCatalog.meta;

assert.equal(rentMeta.fiscalYear, String(RENT_YEAR));
assert.equal(rentMeta.effectiveFrom, "2026-10-01");
assert.equal(rentMeta.heldOverFiscalYear, String(HELD_OVER_YEAR));
assert.equal(rentMeta.exceptionsAsOf, "2026-10-01");
assert.equal(
  rentMeta.aggregation,
  "maximum_by_bedroom_across_effective_hud_fmr_areas_within_cbsa",
);
assert.equal(rentMeta.granularity, "hud_area_wide_fmr_no_zip_level_small_area_fmrs");
assert.equal(rentMeta.areaCount, Object.keys(rentCatalog.areas).length);
assert.deepEqual(
  sorted(Object.keys(rentCatalog.areas)),
  sorted(m1Codes),
  "Rent data must contain exactly the 393 mapped MSAs and no county/micropolitan records",
);

// Source files: the generated metadata must cite exactly the files and hashes
// pinned in the generator, so the data is reproducible from cited sources.
const generatorSource = fs.readFileSync(path.join(projectRoot, "scripts", "fetch_fmr.py"), "utf8");
const pinnedSources = [
  ...generatorSource.matchAll(
    /Source\(\s*role="([^"]+)",\s*url="([^"]+)",\s*sha256="([a-f0-9]{64})"/g,
  ),
].map(([, role, url, sha256]) => ({ role, url, sha256 }));
assert.deepEqual(
  pinnedSources.map(({ role }) => role),
  ["fy2027_county_level", "fy2026_revised_county_level", "fy2027_reevaluation_list"],
);
assert.deepEqual(
  rentMeta.sources.map(({ role, url, sha256 }) => ({ role, url, sha256 })),
  pinnedSources,
  "rent.json sources must match the hashes pinned in scripts/fetch_fmr.py",
);
for (const source of rentMeta.sources) {
  assert(Number.isInteger(source.bytes) && source.bytes > 0, `Empty source ${source.role}`);
  assert(source.url.startsWith("https://www.huduser.gov/"), `Non-HUD source ${source.url}`);
}
assert.equal(rentMeta.sourceFile, pinnedSources[0].url);

// HUD's list of areas where FY2026 FMRs remain in effect (as of 2026-10-01).
const expectedHeldOver = {
  METRO14460MM6450: "14460", // Portsmouth-Rochester, NH (inside Boston CBSA)
  METRO19340M19340: "19340", // Davenport-Moline-Rock Island
  METRO21500M21500: "21500", // Erie, PA
  METRO31080MM5945: "31080", // Santa Ana-Anaheim-Irvine (inside Los Angeles CBSA)
  METRO31540M31540: "31540", // Madison, WI
  METRO33340M33340: "33340", // Milwaukee-Waukesha
  METRO37100M37100: "37100", // Oxnard-Thousand Oaks-Ventura
  METRO38240M38240: "38240", // Pinehurst-Southern Pines
  METRO41940M41940: "41940", // San Jose-Sunnyvale-Santa Clara
  METRO42020M42020: "42020", // San Luis Obispo
  METRO42200M42200: "42200", // Santa Maria-Santa Barbara
  NCNTY33013N33013: null, // Merrimack County, NH (nonmetropolitan)
};
assert.deepEqual(
  Object.fromEntries(rentMeta.heldOverAreas.map(({ code, cbsa }) => [code, cbsa])),
  expectedHeldOver,
);
for (const area of rentMeta.heldOverAreas) {
  assert.equal(area.metro, area.cbsa !== null, `Held-over metro flag mismatch for ${area.code}`);
  assert(area.listedAs.length > 0 && area.name.length > 0);
}
assert.deepEqual(
  rentMeta.omittedExceptions.map(({ listedAs }) => listedAs),
  ["ZIP Codes 03766 and 03784 in Grafton County, NH"],
);
// HUD's six valid requests where FY2027 is nevertheless in effect, and the
// Grand Rapids request HUD did not count as valid (FY2027 in effect; survey
// data may still be submitted).
assert.deepEqual(rentMeta.fy2027PendingReevaluation, [
  "Coos County, OR",
  "Curry County, OR",
  "Seattle-Bellevue, WA HUD Metro FMR Area",
  "Yolo, CA HUD Metro FMR Area",
  "San Francisco, CA HUD Metro FMR Area",
  "ZIP Code 06073 in the Hartford-West Hartford-East Hartford, CT MSA",
]);
assert.deepEqual(
  rentMeta.fy2027InvalidReevaluationRequests.map(({ listedAs }) => listedAs),
  ["Grand Rapids-Wyoming, MI HUD Metro FMR Area"],
);
assert(rentMeta.fy2027InvalidReevaluationRequests.every(({ reason }) => reason.length > 0));

// Every CBSA: contributions are well formed, the effective year is applied per
// HUD area, and each bedroom value is the maximum of those effective values.
const heldOverCodes = new Set(Object.keys(expectedHeldOver));
const seenHudAreas = new Set();
const yearSummary = { currentOnly: 0, heldOverOnly: 0, mixed: 0 };
for (const [cbsaCode, rent] of Object.entries(rentCatalog.areas)) {
  assert.equal(rent.metro, 1, `Nonmetro record leaked into rent data: ${cbsaCode}`);
  assert.equal(rent.area_name, `Highest HUD-area FMR within CBSA ${cbsaCode}`);
  assert(Array.isArray(rent.hud_areas) && rent.hud_areas.length > 0, `No HUD areas in ${cbsaCode}`);
  assert(Array.isArray(rent.fmr_fy) && rent.fmr_fy.length === 5, `Bad fmr_fy for ${cbsaCode}`);

  for (const area of rent.hud_areas) {
    assert.match(area.code, new RegExp(`^METRO${cbsaCode}[A-Z0-9]{6}$`), `Foreign HUD area in ${cbsaCode}`);
    assert(!seenHudAreas.has(area.code), `HUD area ${area.code} counted twice`);
    seenHudAreas.add(area.code);
    assert.equal(
      area.fy,
      heldOverCodes.has(area.code) ? HELD_OVER_YEAR : RENT_YEAR,
      `Wrong effective year for ${area.code}`,
    );
    assert.equal(area.fmr.length, 5);
    assert(area.fmr.every((value) => Number.isInteger(value) && value > 0), `Bad FMR in ${area.code}`);
  }
  const years = new Set(rent.hud_areas.map(({ fy }) => fy));
  if (years.size > 1) yearSummary.mixed += 1;
  else if (years.has(RENT_YEAR)) yearSummary.currentOnly += 1;
  else yearSummary.heldOverOnly += 1;

  for (let bedroom = 0; bedroom <= 4; bedroom += 1) {
    const value = rent[`fmr_${bedroom}`];
    assert(Number.isInteger(value) && value > 0, `Invalid ${bedroom}BR FMR for ${cbsaCode}`);
    const maximum = Math.max(...rent.hud_areas.map(({ fmr }) => fmr[bedroom]));
    assert.equal(value, maximum, `${cbsaCode} ${bedroom}BR is not the effective maximum`);
    // Ties between years report the current year (the value is published for it too).
    const winningYear = Math.max(
      ...rent.hud_areas.filter(({ fmr }) => fmr[bedroom] === maximum).map(({ fy }) => fy),
    );
    assert.equal(rent.fmr_fy[bedroom], winningYear, `${cbsaCode} ${bedroom}BR year label mismatch`);
  }
}
assert.equal(seenHudAreas.size, 649, "FY2027 workbook has 649 metropolitan HUD FMR areas");
for (const [code, cbsa] of Object.entries(expectedHeldOver)) {
  if (cbsa) assert(seenHudAreas.has(code), `Held-over metro area ${code} is missing`);
}
assert.deepEqual(rentMeta.yearSummary, yearSummary);
assert.deepEqual(yearSummary, { currentOnly: 382, heldOverOnly: 7, mixed: 4 });

// Official values. FY2027 values match HUD's FY2027 FMR schedule; FY2026 values
// match HUD's FY2026 schedule or, for San Luis Obispo, the FY2026 revision.
function cbsaRecord(cbsaCode) {
  const rent = rentCatalog.areas[cbsaCode];
  return {
    fmr: [0, 1, 2, 3, 4].map((bedroom) => rent[`fmr_${bedroom}`]),
    fmrFy: rent.fmr_fy,
    hudAreas: Object.fromEntries(rent.hud_areas.map(({ code, fy, fmr }) => [code, [fy, fmr]])),
  };
}
const ALL_CURRENT = [2027, 2027, 2027, 2027, 2027];
const ALL_HELD = [2026, 2026, 2026, 2026, 2026];
for (const [cbsaCode, expected] of Object.entries({
  // Normal FY2027: San Francisco HMFA (a reevaluation was requested, FY2027 stays in effect).
  "41860": {
    fmr: [2574, 3003, 3697, 4832, 5439],
    fmrFy: ALL_CURRENT,
    hudAreas: {
      METRO41860MM5775: [2027, [2088, 2290, 2805, 3592, 4250]],
      METRO41860MM7360: [2027, [2574, 3003, 3697, 4832, 5439]],
    },
  },
  // Held over, whole MSA: Oxnard and San Luis Obispo (FY2026 revised value).
  "37100": {
    fmr: [1998, 2250, 2693, 3652, 4240],
    fmrFy: ALL_HELD,
    hudAreas: { METRO37100M37100: [2026, [1998, 2250, 2693, 3652, 4240]] },
  },
  "42020": {
    fmr: [1842, 2036, 2671, 3584, 4105],
    fmrFy: ALL_HELD,
    hudAreas: { METRO42020M42020: [2026, [1842, 2036, 2671, 3584, 4105]] },
  },
  // Mixed: Los Angeles CBSA = Los Angeles HMFA (FY2027) + Santa Ana HMFA (held FY2026).
  // Aggregating FY2027 first would give 2580 for a studio; the effective maximum is 2682.
  "31080": {
    fmr: [2682, 2746, 3236, 4393, 5246],
    fmrFy: ALL_HELD,
    hudAreas: {
      METRO31080MM4480: [2027, [2151, 2402, 2964, 3760, 4208]],
      METRO31080MM5945: [2026, [2682, 2746, 3236, 4393, 5246]],
    },
  },
  // Mixed: San Jose HMFA (held FY2026) + San Benito County (FY2027).
  // HUD's FY2027 San Jose studio FMR (2458) is not in effect.
  "41940": {
    fmr: [2621, 2982, 3483, 4602, 5010],
    fmrFy: ALL_HELD,
    hudAreas: {
      METRO41940M41940: [2026, [2621, 2982, 3483, 4602, 5010]],
      METRO41940N06069: [2027, [2279, 2296, 3004, 4160, 4555]],
    },
  },
  // Mixed: Boston CBSA, where only Portsmouth-Rochester keeps FY2026 and the
  // maximum still comes from the FY2027 Boston HMFA.
  "14460": {
    fmr: [2440, 2518, 3008, 3584, 3953],
    fmrFy: ALL_CURRENT,
    hudAreas: {
      METRO14460MM1120: [2027, [2440, 2518, 3008, 3584, 3953]],
      METRO14460MM1200: [2027, [1678, 1842, 2409, 3015, 3166]],
      METRO14460MM4160: [2027, [1677, 1809, 2367, 2820, 3111]],
      METRO14460MM4560: [2027, [1659, 1831, 2383, 2878, 3132]],
      METRO14460MM4760: [2027, [1782, 1794, 2347, 3189, 3201]],
      METRO14460MM6450: [2026, [1601, 1677, 2194, 2693, 2941]],
    },
  },
})) {
  assert.deepEqual(cbsaRecord(cbsaCode), expected, `Effective FMR mismatch for CBSA ${cbsaCode}`);
}

// Every held-over metro area carries HUD's FY2026 (revised) values, never its
// FY2027 values. Both rows are copied from the pinned workbooks; for San Luis
// Obispo and Santa Maria the held-over FY2026 values are lower than FY2027.
const HELD_OVER_VALUES = {
  //                  [FY2026 revised (in effect)],      [FY2027 (not in effect)]
  METRO14460MM6450: [[1601, 1677, 2194, 2693, 2941], [1489, 1600, 2093, 2494, 2813]],
  METRO19340M19340: [[817, 928, 1143, 1498, 1819], [787, 852, 1056, 1396, 1697]],
  METRO21500M21500: [[836, 945, 1212, 1499, 1683], [753, 851, 1091, 1350, 1564]],
  METRO31080MM5945: [[2682, 2746, 3236, 4393, 5246], [2580, 2610, 3057, 4153, 4964]],
  METRO31540M31540: [[1268, 1482, 1694, 2236, 2509], [1196, 1375, 1565, 2047, 2264]],
  METRO33340M33340: [[1027, 1119, 1338, 1648, 1784], [985, 1060, 1263, 1553, 1664]],
  METRO37100M37100: [[1998, 2250, 2693, 3652, 4240], [1827, 2035, 2424, 3287, 3816]],
  METRO38240M38240: [[1157, 1239, 1358, 1889, 2278], [1042, 1116, 1223, 1701, 2051]],
  METRO41940M41940: [[2621, 2982, 3483, 4602, 5010], [2458, 2778, 3272, 4396, 4688]],
  METRO42020M42020: [[1842, 2036, 2671, 3584, 4105], [1894, 2079, 2720, 3634, 4208]],
  METRO42200M42200: [[2459, 2746, 3124, 4075, 4647], [2479, 2711, 3106, 3990, 4557]],
};
assert.deepEqual(
  Object.keys(HELD_OVER_VALUES).sort(),
  Object.entries(expectedHeldOver).filter(([, cbsa]) => cbsa).map(([code]) => code).sort(),
);
for (const [code, [heldValues, currentValues]] of Object.entries(HELD_OVER_VALUES)) {
  const cbsaCode = expectedHeldOver[code];
  const area = rentCatalog.areas[cbsaCode].hud_areas.find((entry) => entry.code === code);
  assert(area, `Held-over area ${code} missing from CBSA ${cbsaCode}`);
  assert.equal(area.fy, HELD_OVER_YEAR, `${code} must be labelled FY${HELD_OVER_YEAR}`);
  assert.deepEqual(area.fmr, heldValues, `${code} must carry its FY${HELD_OVER_YEAR} values`);
  assert.notDeepEqual(area.fmr, currentValues, `${code} carries FY${RENT_YEAR} values`);
}

// Madison: the held-over Madison HMFA (FY2026) sets every bedroom; its three
// county HMFAs keep FY2027.
assert.deepEqual(cbsaRecord("31540"), {
  fmr: [1268, 1482, 1694, 2236, 2509],
  fmrFy: ALL_HELD,
  hudAreas: {
    METRO31540M31540: [2026, [1268, 1482, 1694, 2236, 2509]],
    METRO31540N55021: [2027, [791, 868, 1136, 1573, 1623]],
    METRO31540N55045: [2027, [798, 806, 1016, 1211, 1335]],
    METRO31540N55049: [2027, [830, 836, 1093, 1460, 1827]],
  },
});

// Labels: every UI/SEO rent-year claim reads lib/constants.ts, which must
// agree with the generated metadata; owned pages must not restate a stale year.
const constantsSource = fs.readFileSync(path.join(projectRoot, "lib", "constants.ts"), "utf8");
function constantValue(name) {
  const match = constantsSource.match(new RegExp(`export const ${name} = ("?)([^";\\n]+)\\1;`));
  assert(match, `lib/constants.ts must export ${name}`);
  return match[2];
}
assert.equal(constantValue("RENT_FISCAL_YEAR"), rentMeta.fiscalYear);
assert.equal(constantValue("RENT_HELD_OVER_FISCAL_YEAR"), rentMeta.heldOverFiscalYear);
assert.equal(constantValue("RENT_EFFECTIVE_FROM"), rentMeta.effectiveFrom);
assert.equal(
  constantValue("RENT_EFFECTIVE_LABEL"),
  new Date(`${rentMeta.effectiveFrom}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  }),
  "RENT_EFFECTIVE_LABEL must spell out rent.json meta.effectiveFrom",
);
assert.equal(
  Number(constantValue("RENT_HELD_OVER_METRO_AREA_COUNT")),
  rentMeta.heldOverAreas.filter(({ metro }) => metro).length,
);
for (const relativePath of [
  "app/layout.tsx",
  "app/about/page.tsx",
  "app/guide/page.tsx",
  "components/StaticContent.tsx",
  "components/Footer.tsx",
  "components/FilterPanel.tsx",
  "README.md",
  "public/llms.txt",
]) {
  const text = fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
  assert.doesNotMatch(
    text,
    /(revised )?HUD FY ?2026 (area )?(Fair Market Rents?|FMR)|FY2026 Fair Market Rents? data/,
    `${relativePath} still describes the rent data as FY2026`,
  );
}

// Unit tests for the generator: held-over areas, aggregation order, year labels,
// workbook parsing and source verification, on synthetic workbooks.
if (process.env.SKIP_PYTHON_TESTS === "1") {
  console.warn("SKIPPED: scripts/test_fetch_fmr.py (SKIP_PYTHON_TESTS=1)");
} else {
  const unitTests = spawnSync(
    "python3",
    ["-m", "unittest", "-q", path.join("scripts", "test_fetch_fmr.py")],
    { cwd: projectRoot, encoding: "utf8" },
  );
  assert.notEqual(
    unitTests.error?.code,
    "ENOENT",
    "python3 is required for scripts/test_fetch_fmr.py (set SKIP_PYTHON_TESTS=1 to skip explicitly)",
  );
  assert.equal(unitTests.status, 0, `scripts/test_fetch_fmr.py failed:\n${unitTests.stderr}`);
}

console.log(
  [
    "Data validation passed:",
    `${catalog.occupations.length} OFLC occupations`,
    `${catalog.groups.length} civilian SOC groups`,
    `${m1Features.length} MSAs`,
    `${fullMetroCoverage} occupations with full MSA wage coverage`,
    `${sparseMetroCoverage} occupations with published gaps`,
    `minimum published MSA coverage ${minimumMetroCoverage}`,
    `${Object.keys(rentCatalog.areas).length} metro-only FMR records`,
    `HUD FY${rentMeta.fiscalYear} rents: ${yearSummary.currentOnly} MSAs FY${rentMeta.fiscalYear}, `
      + `${yearSummary.heldOverOnly} FY${rentMeta.heldOverFiscalYear}, ${yearSummary.mixed} mixed`,
  ].join("\n- "),
);
