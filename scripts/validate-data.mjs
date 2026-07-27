#!/usr/bin/env node

import assert from "node:assert/strict";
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

assert.equal(rentCatalog.meta.fiscalYear, "2026");
assert.equal(rentCatalog.meta.effectiveFrom, "2026-05-21");
assert.equal(
  rentCatalog.meta.aggregation,
  "maximum_by_bedroom_across_hud_fmr_areas_within_cbsa",
);
assert.equal(rentCatalog.meta.areaCount, Object.keys(rentCatalog.areas).length);
assert.deepEqual(
  sorted(Object.keys(rentCatalog.areas)),
  sorted(m1Codes),
  "Rent data must contain exactly the 393 mapped MSAs and no county/micropolitan records",
);

for (const [cbsaCode, rent] of Object.entries(rentCatalog.areas)) {
  assert.equal(rent.metro, 1, `Nonmetro record leaked into rent data: ${cbsaCode}`);
  assert.equal(rent.area_name, `Highest HUD-area FMR within CBSA ${cbsaCode}`);
  for (let bedroom = 0; bedroom <= 4; bedroom += 1) {
    assert(
      Number.isFinite(rent[`fmr_${bedroom}`]) && rent[`fmr_${bedroom}`] > 0,
      `Invalid ${bedroom}BR FMR for ${cbsaCode}`,
    );
  }
}

for (const [cbsaCode, expectedFmr] of Object.entries({
  "10540": [1169, 1396, 1695, 2294, 2662],
  "11700": [1436, 1674, 1835, 2231, 3078],
  "18700": [1350, 1451, 1824, 2537, 2862],
  "34900": [2286, 2526, 3315, 4222, 4942],
  "42020": [1842, 2036, 2671, 3584, 4105],
})) {
  assert.deepEqual(
    expectedFmr.map((_, bedroom) => rentCatalog.areas[cbsaCode][`fmr_${bedroom}`]),
    expectedFmr,
    `Revised FY2026 FMR mismatch for ${cbsaCode}`,
  );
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
  ].join("\n- "),
);
