import type { WageLevel } from "./types";

// ─── Occupations ─────────────────────────────────────────────────────────────

export const DEFAULT_SOC_CODE = "15-1252";

// ─── Wage Level Labels ───────────────────────────────────────────────────────

export const WAGE_LEVEL_LABELS: Record<WageLevel, string> = {
  L1: "L1 (~17th pct)",
  L2: "L2 (~34th pct)",
  L3: "L3 (Median)",
  L4: "L4 (~67th pct)",
};

/** USCIS wage-weighted H1B lottery multipliers (effective FY2027, Feb 2026 rule) */
export const LOTTERY_WEIGHTS: Record<WageLevel, number> = {
  L1: 1, L2: 2, L3: 3, L4: 4,
};

// ─── Rent data (HUD Fair Market Rents) ───────────────────────────────────────
// One source for every rent-year label in the UI, SEO text and docs pages.
// `npm run test:data` fails if these disagree with public/data/rent.json meta.

/** Fiscal year of the HUD FMRs in effect for most areas. */
export const RENT_FISCAL_YEAR = 2027;
/** Fiscal year HUD keeps in effect in areas with valid reevaluation requests. */
export const RENT_HELD_OVER_FISCAL_YEAR = 2026;
export const RENT_EFFECTIVE_FROM = "2026-10-01";
/** RENT_EFFECTIVE_FROM spelled out; test:data derives it from rent.json meta. */
export const RENT_EFFECTIVE_LABEL = "October 1, 2026";
/** Metropolitan HUD FMR areas where HUD kept the FY2026 FMRs in effect. */
export const RENT_HELD_OVER_METRO_AREA_COUNT = 11;
/** One-sentence description of the rent data, reused by static pages. */
export const RENT_SOURCE_SUMMARY =
  `HUD FY${RENT_FISCAL_YEAR} Fair Market Rents, effective ${RENT_EFFECTIVE_LABEL}, ` +
  `except in the ${RENT_HELD_OVER_METRO_AREA_COUNT} metropolitan HUD areas where HUD keeps ` +
  `FY${RENT_HELD_OVER_FISCAL_YEAR} FMRs in effect while it reevaluates them`;

// ─── Origins ─────────────────────────────────────────────────────────────────

/** Preset origin cities [lat, lon] */
export const ORIGIN_CITIES: Record<string, [number, number]> = {
  "San Francisco, CA": [37.7749, -122.4194],
  "Seattle, WA":       [47.6062, -122.3321],
  "Austin, TX":        [30.2672,  -97.7431],
  "New York, NY":      [40.7128,  -74.0060],
  "Boston, MA":        [42.3601,  -71.0589],
  "Chicago, IL":       [41.8781,  -87.6298],
  "Los Angeles, CA":   [34.0522, -118.2437],
  "Denver, CO":        [39.7392, -104.9903],
  "Atlanta, GA":       [33.7490,  -84.3880],
  "Dallas, TX":        [32.7767,  -96.7970],
  "Washington, DC":    [38.9072,  -77.0369],
  "Portland, OR":      [45.5051, -122.6750],
  "Phoenix, AZ":       [33.4484, -112.0740],
  "Miami, FL":         [25.7617,  -80.1918],
};

export const DEFAULT_ORIGIN = "San Francisco, CA";
export const DEFAULT_RADIUS_MILES = 300;

// ─── Map ─────────────────────────────────────────────────────────────────────

export const MAP_CENTER: [number, number] = [38.5, -97];
export const MAP_ZOOM = 4;

// ─── Colors ──────────────────────────────────────────────────────────────────

/** Surplus tiers → tailwind-compatible hex colors */
export const COLOR_STOPS = [
  { threshold: 40000, color: "#16a34a" },  // green-600 — large surplus
  { threshold: 20000, color: "#65a30d" },  // lime-600
  { threshold: 5000,  color: "#ca8a04" },  // yellow-600
  { threshold: 0,     color: "#ea580c" },  // orange-600
  { threshold: -Infinity, color: "#dc2626" }, // red-600 — prevailing wage above the salary
] as const;
