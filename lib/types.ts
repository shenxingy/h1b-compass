// ─── Section Name ───

import type { Geometry } from "geojson";

export type WageLevel = "L1" | "L2" | "L3" | "L4";

export interface MsaWages {
  L1: number;
  L2: number;
  L3: number;
  L4: number;
}

/** Client shape after loading one public/data/wages/{socCode}.json file. */
export type WagesData = Record<string, Record<string, MsaWages>>;
export type OccupationWages = Record<string, MsaWages>;

export interface Occupation {
  code: string;
  title: string;
  groupCode: string;
  areaCount: number;
  aliases?: string[];
}

export interface OccupationGroup {
  code: string;
  title: string;
}

export interface OccupationCollection {
  id: string;
  title: string;
  codes: string[];
}

export interface OccupationCatalog {
  meta: {
    wageYear: string;
    validFrom: string;
    validThrough: string;
    updatedOn: string;
    socVersion: string;
    sourceUrl: string;
    sourceFile: string;
    sourceSha256: string;
    sourceOccupationCount: number;
    occupationCount: number;
    areaCount: number;
    excludedOccupationCodes: string[];
  };
  groups: OccupationGroup[];
  collections: OccupationCollection[];
  occupations: Occupation[];
}

/** One conservative CBSA-level projection derived from HUD area FMRs. */
export interface MsaRent {
  area_name: string;
  fmr_0: number; // Fair Market Rent for Studio/0BR
  fmr_1: number; // 1BR
  fmr_2: number; // 2BR
  fmr_3: number; // 3BR
  fmr_4: number; // 4BR
  metro: number; // 1 = metro, 0 = non-metro
  /** HUD fiscal year of the area that supplied each bedroom value (0BR..4BR). */
  fmr_fy?: number[];
  /** Every HUD FMR area in the MSA, with the fiscal year in effect there. */
  hud_areas?: HudAreaRent[];
}

export interface HudAreaRent {
  code: string;
  name: string;
  fy: number;
  fmr: number[]; // 0BR..4BR
}

/** Which HUD fiscal year a displayed FMR comes from. */
export interface FmrYearInfo {
  year: number;
  /** The MSA contains HUD areas on different fiscal years. */
  mixed: boolean;
  /** Name of the HUD area that supplied the value, when the MSA has several. */
  sourceArea?: string;
}

export type BedroomCount = 0 | 1 | 2 | 3 | 4;
export type RentData = Record<string, MsaRent>;

export interface RentCatalog {
  meta: {
    fiscalYear: string;
    effectiveFrom: string;
    heldOverFiscalYear: string;
    exceptionsAsOf: string;
    sourceUrl: string;
    sourceFile: string;
    sources: { role: string; url: string; sha256: string; bytes: number }[];
    aggregation: "maximum_by_bedroom_across_effective_hud_fmr_areas_within_cbsa";
    granularity: "hud_area_wide_fmr_no_zip_level_small_area_fmrs";
    heldOverAreas: {
      code: string;
      name: string;
      listedAs: string;
      metro: boolean;
      cbsa: string | null;
    }[];
    omittedExceptions: { listedAs: string; reason: string }[];
    fy2027PendingReevaluation: string[];
    fy2027InvalidReevaluationRequests: { listedAs: string; reason: string }[];
    yearSummary: { currentOnly: number; heldOverOnly: number; mixed: number };
    areaCount: number;
  };
  areas: RentData;
}

export interface MsaFeature {
  type: "Feature";
  properties: {
    CBSAFP: string;
    NAME: string;
    NAMELSAD: string;
    LSAD: string;
  };
  geometry: Geometry;
}

export interface MsaGeoJSON {
  type: "FeatureCollection";
  meta: {
    year: string;
    sourceUrl: string;
    sourceSha256: string;
    featureCount: number;
  };
  features: MsaFeature[];
}

// ─── UI / Filter Types ───────────────────────────────────────────────────────

export interface Filters {
  salary: number;
  socCode: string;
  wageLevel: WageLevel;
  qualifyingOnly: boolean;
  showDriveZone: boolean;
  showRentLayer: boolean;
  bedroomCount: BedroomCount;
  radiusMiles: number;
  originName: string;
  originLat: number;
  originLon: number;
}

export interface MsaResult {
  msaCode: string;
  name: string;
  state: string;
  prevailingWage: number;
  surplus: number;
  distanceMiles: number;
  withinDriveZone: boolean;
  fmr?: number;           // Fair Market Rent for selected bedroom type (always computed when available)
  fmrYear?: FmrYearInfo;  // HUD fiscal year behind fmr
  lotteryLevel?: WageLevel; // highest DOL wage level where salary >= prevailing wage (USCIS FY2027 weighting)
  netSurplus?: number;    // surplus - fmr*12 (annual wage surplus after rent)
}
