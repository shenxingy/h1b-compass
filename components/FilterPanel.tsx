"use client";

import { useEffect, useRef, useState } from "react";
import type { Ref } from "react";
import {
  ORIGIN_CITIES,
  RENT_EFFECTIVE_LABEL,
  RENT_FISCAL_YEAR,
  RENT_HELD_OVER_FISCAL_YEAR,
  RENT_HELD_OVER_METRO_AREA_COUNT,
  WAGE_LEVEL_LABELS,
} from "@/lib/constants";
import type { BedroomCount, Filters, OccupationCatalog, WageLevel } from "@/lib/types";
import { bedroomLabel, formatCurrency, RENT_COLOR_STOPS } from "@/lib/utils";
import { OccupationPicker } from "@/components/OccupationPicker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";

interface Props {
  filters: Filters;
  onChange: (f: Filters) => void;
  qualifyingCount: number;
  totalCount: number;
  occupationCatalog: OccupationCatalog;
  rentLoading?: boolean;
  /** Short reason the rent data failed to load, or null when healthy. */
  rentError?: string | null;
  onRetryRent?: () => void;
}

export function FilterPanel({
  filters,
  onChange,
  qualifyingCount,
  totalCount,
  occupationCatalog,
  rentLoading,
  rentError,
  onRetryRent,
}: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [localSalary, setLocalSalary] = useState(filters.salary);
  const [localRadius, setLocalRadius] = useState(filters.radiusMiles);

  // Track last-seen parent values so we can reset local state when they change
  // externally (URL navigation, reset). Using setState-during-render avoids the
  // extra commit cycle of useEffect and satisfies react-hooks/set-state-in-effect.
  const [prevSalary, setPrevSalary] = useState(filters.salary);
  const [prevRadius, setPrevRadius] = useState(filters.radiusMiles);
  if (filters.salary !== prevSalary) {
    setPrevSalary(filters.salary);
    setLocalSalary(filters.salary);
  }
  if (filters.radiusMiles !== prevRadius) {
    setPrevRadius(filters.radiusMiles);
    setLocalRadius(filters.radiusMiles);
  }

  // Return focus to the rent switch when a successful retry removes the
  // focused Retry button, so keyboard users are not dropped to <body>.
  const rentSwitchRef = useRef<HTMLButtonElement>(null);
  const restoreRentFocusRef = useRef(false);
  useEffect(() => {
    if (rentError || !restoreRentFocusRef.current) return;
    restoreRentFocusRef.current = false;
    const active = document.activeElement;
    if (!active || active === document.body) rentSwitchRef.current?.focus();
  }, [rentError]);

  function retryRent() {
    if (rentLoading) return;
    restoreRentFocusRef.current = true;
    onRetryRent?.();
  }

  // base-ui Slider passes a single number for single-thumb drag, number[] for keyboard
  function sliderVal(v: number | readonly number[]): number {
    return Array.isArray(v) ? (v as number[])[0] : v as number;
  }

  function set<K extends keyof Filters>(key: K, value: Filters[K]) {
    onChange({ ...filters, [key]: value });
  }

  function setOriginCity(name: string) {
    const coords = ORIGIN_CITIES[name];
    if (!coords) return;
    onChange({ ...filters, originName: name, originLat: coords[0], originLon: coords[1] });
  }

  return (
    <div className="flex flex-col gap-5 p-4 md:p-5 bg-white rounded-xl shadow-sm border border-gray-100">
      {/* Desktop header is static; mobile header is the disclosure control. */}
      <div className="hidden items-center justify-between md:flex">
        <FilterHeader
          qualifyingCount={qualifyingCount}
          totalCount={totalCount}
          expanded
        />
      </div>
      <button
        type="button"
        className="flex min-h-8 w-full items-center justify-between rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-400 md:hidden"
        onClick={() => setMobileOpen((o) => !o)}
        aria-expanded={mobileOpen}
        aria-controls="filter-panel-body"
      >
        <FilterHeader
          qualifyingCount={qualifyingCount}
          totalCount={totalCount}
          expanded={mobileOpen}
        />
      </button>

      {/* Compact summary chips — mobile collapsed state only */}
      {!mobileOpen && (
        <div className="md:hidden flex flex-wrap gap-2 -mt-3">
          <span className="text-xs bg-gray-100 rounded-full px-2.5 py-1 text-gray-600 font-mono">
            {formatCurrency(filters.salary)}
          </span>
          <span className="text-xs bg-gray-100 rounded-full px-2.5 py-1 text-gray-600">
            {occupationCatalog.occupations
              .find((occupation) => occupation.code === filters.socCode)
              ?.title.split(" ")[0]}
          </span>
          <span className="text-xs bg-gray-100 rounded-full px-2.5 py-1 text-gray-600">
            {filters.wageLevel}
          </span>
          {filters.showRentLayer && rentError && (
            <span className="text-xs bg-red-50 rounded-full px-2.5 py-1 text-red-700">
              Rent data unavailable
            </span>
          )}
        </div>
      )}

      {/* Full filter body — hidden on mobile when collapsed */}
      <div
        id="filter-panel-body"
        className={`${mobileOpen ? "flex" : "hidden"} flex-col gap-5 md:flex`}
      >

      {/* Salary Slider */}
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <label className="font-medium text-gray-700">Your Salary</label>
          <span className="font-mono font-semibold text-blue-700">
            {formatCurrency(localSalary)}
          </span>
        </div>
        <Slider
          aria-label="Annual salary"
          min={60000}
          max={300000}
          step={5000}
          value={[localSalary]}
          onValueChange={(vals) => setLocalSalary(sliderVal(vals as number | number[]))}
          onValueCommitted={(vals) => set("salary", sliderVal(vals as number | number[]))}
          className="w-full"
        />
        <div className="flex justify-between text-xs text-gray-400">
          <span>$60K</span>
          <span>$300K</span>
        </div>
      </div>

      {/* SOC Code */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-gray-700">Occupation</label>
        <OccupationPicker
          catalog={occupationCatalog}
          value={filters.socCode}
          onChange={(socCode) => set("socCode", socCode)}
        />
        <p className="text-xs text-gray-400">
          {occupationCatalog.meta.occupationCount} official OFLC occupations
        </p>
      </div>

      {/* Wage Level */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-gray-700">Wage Level</label>
        <Select
          value={filters.wageLevel}
          onValueChange={(v) => v && set("wageLevel", v as WageLevel)}
          modal={false}
        >
          <SelectTrigger aria-label="Wage level" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.entries(WAGE_LEVEL_LABELS) as [WageLevel, string][]).map(([level, label]) => (
              <SelectItem key={level} value={level}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-gray-400">H1B requires prevailing wage ≤ your salary</p>
      </div>

      {/* Qualifying Only */}
      <Toggle
        checked={filters.qualifyingOnly}
        onChange={(v) => set("qualifyingOnly", v)}
        label="Qualifying areas only"
        hint="Hides MSAs where prevailing wage exceeds your salary"
        color="green"
      />

      {/* ─── Drive Zone ─────────────────────────────── */}
      <div className="space-y-3 pt-1 border-t border-gray-100">
        <Toggle
          checked={filters.showDriveZone}
          onChange={(v) => set("showDriveZone", v)}
          label="Drive zone filter"
          hint="Dims and filters MSAs outside radius"
          color="blue"
        />

        {filters.showDriveZone && (
          <div className="space-y-3 pl-1">
            {/* Origin city */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-600">Origin city</label>
              <Select value={filters.originName} onValueChange={(v) => v && setOriginCity(v)} modal={false}>
                <SelectTrigger aria-label="Origin city" className="w-full h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(ORIGIN_CITIES).map((city) => (
                    <SelectItem key={city} value={city} className="text-xs">
                      {city}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Radius slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label className="font-medium text-gray-600">Max distance</label>
                <span className="font-mono font-semibold text-blue-600">
                  {localRadius} mi
                </span>
              </div>
              <Slider
                aria-label="Maximum drive distance"
                min={50}
                max={600}
                step={25}
                value={[localRadius]}
                onValueChange={(vals) => setLocalRadius(sliderVal(vals as number | number[]))}
                onValueCommitted={(vals) => set("radiusMiles", sliderVal(vals as number | number[]))}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-gray-400">
                <span>50 mi</span>
                <span>600 mi</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ─── Rent Layer ─────────────────────────────── */}
      <div className="pt-1 border-t border-gray-100">
        <Toggle
          ref={rentSwitchRef}
          checked={filters.showRentLayer}
          onChange={(v) => set("showRentLayer", v)}
          label="Rent layer"
          hint={
            rentError
              ? rentLoading
                ? "Retrying rent data..."
                : "Rent data unavailable"
              : rentLoading
                ? "Loading rent data..."
                : `Highest HUD area FMR (${bedroomLabel(filters.bedroomCount)}), FY${RENT_FISCAL_YEAR}`
          }
          color="blue"
        />

        {filters.showRentLayer && rentError && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 py-2 pl-3 pr-2">
            <p role="alert" className="text-xs text-red-700">
              {rentLoading
                ? "Retrying rent data..."
                : `Couldn't load rent data (${rentError}).`}
            </p>
            <button
              type="button"
              onClick={retryRent}
              aria-disabled={rentLoading || undefined}
              className="h-8 flex-shrink-0 rounded-lg border border-red-300 bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 aria-disabled:cursor-wait aria-disabled:opacity-60"
            >
              Retry
            </button>
          </div>
        )}

        {filters.showRentLayer && (
          <div className="mt-3 ml-1 space-y-1.5">
            <label className="text-xs font-medium text-gray-600">Bedroom count</label>
            <Select
              value={String(filters.bedroomCount)}
              onValueChange={(v) => v && set("bedroomCount", Number(v) as BedroomCount)}
              modal={false}
            >
              <SelectTrigger aria-label="Bedroom count" className="w-full h-8 text-xs">
                <SelectValue>
                  {filters.bedroomCount === 0
                    ? "Studio"
                    : `${filters.bedroomCount} bedroom${
                        filters.bedroomCount === 1 ? "" : "s"
                      }`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {([0, 1, 2, 3, 4] as BedroomCount[]).map((br) => (
                  <SelectItem key={br} value={String(br)}>
                    {br === 0 ? "Studio" : `${br} bedroom${br === 1 ? "" : "s"}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* Color Legend */}
      <div className="pt-2 border-t border-gray-100">
        <p className="text-xs font-medium text-gray-500 mb-2">Visualization guide</p>
        <div className="space-y-1.5">
          <p className="text-xs text-gray-500 font-medium">
            {filters.showRentLayer
              ? `Fill color = highest ${bedroomLabel(filters.bedroomCount)} FMR in MSA`
              : "Fill color = wage surplus"}
          </p>
          {filters.showRentLayer && (
            <p data-testid="rent-year-note" className="text-xs text-gray-500">
              {`HUD FY${RENT_FISCAL_YEAR} FMRs, effective ${RENT_EFFECTIVE_LABEL}. ` +
                `${RENT_HELD_OVER_METRO_AREA_COUNT} metro HUD areas keep FY${RENT_HELD_OVER_FISCAL_YEAR} ` +
                `while HUD reevaluates them. Results mark those values FY${RENT_HELD_OVER_FISCAL_YEAR}, ` +
                `and "mixed" for MSAs that combine both years.`}
            </p>
          )}
          {(filters.showRentLayer
            ? [
                { color: RENT_COLOR_STOPS[0].color, label: "$4,000+ / month" },
                { color: RENT_COLOR_STOPS[1].color, label: "$2,500–$3,999 / month" },
                { color: RENT_COLOR_STOPS[2].color, label: "$1,500–$2,499 / month" },
                { color: RENT_COLOR_STOPS[3].color, label: "$1,000–$1,499 / month" },
                { color: RENT_COLOR_STOPS[4].color, label: "Under $1,000 / month" },
              ]
            : [
                { color: "#16a34a", label: "> $40K surplus" },
                { color: "#65a30d", label: "$20K–$40K surplus" },
                { color: "#ca8a04", label: "$5K–$20K surplus" },
                { color: "#ea580c", label: "$0–$5K surplus" },
                { color: "#dc2626", label: "Prevailing wage above your salary" },
              ]
          ).map(({ color, label }) => (
            <div key={color} className="flex items-center gap-2">
              <span
                className="inline-block w-3 h-3 rounded-sm flex-shrink-0"
                style={{ backgroundColor: color }}
              />
              <span className="text-xs text-gray-600">{label}</span>
            </div>
          ))}
          {filters.showRentLayer && (
            <div className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 flex-shrink-0 rounded-sm bg-gray-300" />
              <span className="text-xs text-gray-600">No rent data</span>
            </div>
          )}
          <div className="flex items-center gap-2 mt-2">
            <span className="inline-block w-3 h-3 rounded-sm flex-shrink-0 bg-blue-200 border border-blue-400" />
            <span className="text-xs text-gray-600">Opacity = within drive zone</span>
          </div>
        </div>
      </div>
      </div> {/* end collapsible body */}
    </div>
  );
}

function FilterHeader({
  qualifyingCount,
  totalCount,
  expanded,
}: {
  qualifyingCount: number;
  totalCount: number;
  expanded: boolean;
}) {
  return (
    <>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
        Filters
      </h2>
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="border-green-300 bg-green-50 text-green-700">
          {qualifyingCount} qualifying
        </Badge>
        <Badge variant="outline" className="hidden text-gray-500 sm:inline-flex">
          {totalCount} total
        </Badge>
        <span aria-hidden="true" className="ml-1 text-xs text-gray-400 md:hidden">
          {expanded ? "▲" : "▼"}
        </span>
      </div>
    </>
  );
}

// ─── Toggle ──────────────────────────────────────────────────────────────────

function Toggle({
  ref,
  checked,
  onChange,
  label,
  hint,
  color = "blue",
}: {
  ref?: Ref<HTMLButtonElement>;
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  color?: "blue" | "green";
}) {
  const activeColor = color === "green" ? "bg-green-600" : "bg-blue-600";
  return (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex w-full cursor-pointer select-none items-start gap-3 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2"
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${
          checked ? activeColor : "bg-gray-200"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-1"
          }`}
        />
      </span>
      <div>
        <span className="text-sm text-gray-700">{label}</span>
        {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
      </div>
    </button>
  );
}
