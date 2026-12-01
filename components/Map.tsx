"use client";

import { useEffect, useRef } from "react";
import type L from "leaflet";
import type { Circle, Map as LeafletMap, GeoJSON as LeafletGeoJSON } from "leaflet";
import type { BedroomCount, MsaGeoJSON, MsaWages, WagesData, WageLevel, RentData } from "@/lib/types";
import { bedroomLabel, fmrYearDetail, getColor, getFmr, getFmrYear, getRentColor, isWithinRadius, formatCurrency, formatSurplus, getCentroid } from "@/lib/utils";
import { MAP_CENTER, MAP_ZOOM } from "@/lib/constants";

/** Tooltip HTML is built as a string; escape data-derived text. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

interface Props {
  geojson: MsaGeoJSON;
  wages: WagesData;
  rent: RentData | null;
  salary: number;
  socCode: string;
  wageLevel: WageLevel;
  qualifyingOnly: boolean;
  showDriveZone: boolean;
  showRentLayer: boolean;
  bedroomCount: BedroomCount;
  originLat: number;
  originLon: number;
  radiusMiles: number;
  focusMsaCode?: string | null;
}

export function Map({
  geojson,
  wages,
  rent,
  salary,
  socCode,
  wageLevel,
  qualifyingOnly,
  showDriveZone,
  showRentLayer,
  bedroomCount,
  originLat,
  originLon,
  radiusMiles,
  focusMsaCode,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LeafletGeoJSON | null>(null);
  const circleLayerRef = useRef<Circle | null>(null);
  const activeFeatureRef = useRef<L.Path | null>(null);
  const layerRequestRef = useRef(0);
  const circleRequestRef = useRef(0);
  // msaCode → feature layer, populated in renderLayer's onEachFeature
  const featureLayersRef = useRef<Record<string, L.Path>>({});

  // Initialize map once, destroy on unmount
  useEffect(() => {
    if (!containerRef.current) return;
    let destroyed = false;

    async function init() {
      const L = (await import("leaflet")).default;
      const container = containerRef.current;
      if (!container || destroyed) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((container as any)._leaflet_id) return;

      const map = L.map(container, {
        center: MAP_CENTER,
        zoom: MAP_ZOOM,
        zoomControl: true,
        scrollWheelZoom: true,
      });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      // Create a pane below the overlayPane so the drive-zone circle
      // is always rendered under the GeoJSON choropleth layer.
      map.createPane("driveZonePane");
      map.getPane("driveZonePane")!.style.zIndex = "350"; // overlayPane = 400

      // Tap on empty map area deselects the active feature (touch devices)
      map.on("click", () => {
        if (activeFeatureRef.current && layerRef.current) {
          layerRef.current.resetStyle(activeFeatureRef.current);
          activeFeatureRef.current = null;
        }
      });

      mapRef.current = map;
      renderLayer();
    }

    init();
    return () => {
      destroyed = true;
      layerRequestRef.current += 1;
      circleRequestRef.current += 1;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-render choropleth when any wage/filter changes
  useEffect(() => {
    if (!mapRef.current) return;
    renderLayer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geojson, wages, rent, salary, socCode, wageLevel, qualifyingOnly, showDriveZone, showRentLayer, bedroomCount, originLat, originLon, radiusMiles]);

  // Render/remove drive-zone circle
  useEffect(() => {
    if (!mapRef.current) return;
    renderCircle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showDriveZone, originLat, originLon, radiusMiles]);

  // Pan + briefly highlight when user selects an MSA from search
  useEffect(() => {
    if (!focusMsaCode || !mapRef.current) return;
    const feature = geojson.features.find((f) => f.properties.CBSAFP === focusMsaCode);
    if (!feature) return;
    const centroid = getCentroid(feature);
    if (!centroid) return;
    mapRef.current.setView(centroid, 7, { animate: true });
    const fl = featureLayersRef.current[focusMsaCode];
    if (!fl) return;
    fl.setStyle({ weight: 3, color: "#2563eb" });
    const t = setTimeout(() => { layerRef.current?.resetStyle(fl); }, 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusMsaCode]);

  async function renderLayer() {
    if (!mapRef.current) return;
    const requestId = ++layerRequestRef.current;
    const L = (await import("leaflet")).default;
    if (requestId !== layerRequestRef.current || !mapRef.current) return;

    if (layerRef.current) {
      layerRef.current.remove();
      layerRef.current = null;
    }
    activeFeatureRef.current = null;
    featureLayersRef.current = {};

    const layer = L.geoJSON(geojson as Parameters<typeof L.geoJSON>[0], {
      style: (feature) => {
        if (!feature) return {};
        const msaCode = feature.properties?.CBSAFP ?? "";
        const socWages: MsaWages | undefined = wages[msaCode]?.[socCode];

        // Rent layer mode: color by selected-bedroom FMR
        if (showRentLayer) {
          const fmr = getFmr(rent?.[msaCode] ?? null, bedroomCount);
          const inZone =
            !showDriveZone ||
            isWithinRadius(
              feature as Parameters<typeof isWithinRadius>[0],
              originLat,
              originLon,
              radiusMiles,
            );
          return {
            fillColor: fmr != null ? getRentColor(fmr) : "#d1d5db",
            fillOpacity: inZone ? 0.75 : 0.18,
            weight: 0.8,
            color: "#ffffff",
          };
        }

        // Wage surplus mode (default)
        if (!socWages) {
          return { fillColor: "#d1d5db", weight: 0.5, color: "#9ca3af", fillOpacity: 0.3 };
        }

        const surplus = salary - socWages[wageLevel];

        // Qualifying filter: hide non-qualifying MSAs entirely
        if (qualifyingOnly && surplus < 0) {
          return { fillColor: "transparent", weight: 0, fillOpacity: 0 };
        }

        // Drive zone filter: dim MSAs outside radius
        const inZone =
          !showDriveZone ||
          isWithinRadius(
            feature as Parameters<typeof isWithinRadius>[0],
            originLat,
            originLon,
            radiusMiles,
          );

        return {
          fillColor: getColor(surplus),
          fillOpacity: inZone ? 0.75 : 0.18,
          weight: 0.8,
          color: "#ffffff",
        };
      },
      onEachFeature: (feature, featureLayer) => {
        const msaCode = feature.properties?.CBSAFP ?? "";
        featureLayersRef.current[msaCode] = featureLayer as L.Path;
        const name = feature.properties?.NAMELSAD ?? msaCode;
        const socWages: MsaWages | undefined = wages[msaCode]?.[socCode];
        const fmr = showRentLayer ? getFmr(rent?.[msaCode] ?? null, bedroomCount) : undefined;
        const fmrYear = fmr != null ? getFmrYear(rent?.[msaCode] ?? null, bedroomCount) : undefined;

        const tooltipContent = showRentLayer
          ? (fmr != null
              ? `<div style="font-size:13px;line-height:1.6">
                  <strong>${name}</strong><br>
                  ${bedroomLabel(bedroomCount)} Fair Market Rent: <strong>${formatCurrency(fmr)}</strong>/mo
                  ${fmrYear ? `<br><span style="font-size:12px;color:#6b7280">${escapeHtml(fmrYearDetail(fmrYear))}</span>` : ""}
                </div>`
              : `<strong>${name}</strong><br><em>No rent data</em>`)
          : (!socWages
              ? `<strong>${name}</strong><br><em>No data</em>`
              : (() => {
                  const prevailing = socWages[wageLevel];
                  const surplus = salary - prevailing;
                  return `<div style="font-size:13px;line-height:1.6">
                    <strong>${name}</strong><br>
                    Prevailing: <strong>${formatCurrency(prevailing)}</strong><br>
                    Your salary: ${formatCurrency(salary)}<br>
                    Surplus: <strong style="color:${getColor(surplus)}">${formatSurplus(surplus)}</strong>
                  </div>`;
                })());

        featureLayer.bindTooltip(tooltipContent, { sticky: true });

        // Desktop: mouseover/mouseout for hover highlight
        featureLayer.on("mouseover", function (this: L.Path) {
          this.setStyle({ weight: 2, color: "#1d4ed8" });
        });
        featureLayer.on("mouseout", function () {
          // Don't reset style if this feature is tap-selected (touch devices)
          if (activeFeatureRef.current !== featureLayer) {
            layer.resetStyle(featureLayer);
          }
        });

        // Touch: tap to highlight + show tooltip, tap elsewhere to deselect
        featureLayer.on("click", function (this: L.Path, event) {
          L.DomEvent.stopPropagation(event);
          if (activeFeatureRef.current && activeFeatureRef.current !== this) {
            layer.resetStyle(activeFeatureRef.current);
          }
          this.setStyle({ weight: 2, color: "#1d4ed8" });
          this.openTooltip();
          activeFeatureRef.current = this;
        });
      },
    });

    layer.addTo(mapRef.current);
    layerRef.current = layer;
  }

  async function renderCircle() {
    if (!mapRef.current) return;
    const requestId = ++circleRequestRef.current;
    const L = (await import("leaflet")).default;
    if (requestId !== circleRequestRef.current || !mapRef.current) return;

    if (circleLayerRef.current) {
      circleLayerRef.current.remove();
      circleLayerRef.current = null;
    }

    if (!showDriveZone) return;

    const radiusMeters = radiusMiles * 1609.34;
    const circle = L.circle([originLat, originLon], {
      radius: radiusMeters,
      color: "#2563eb",
      weight: 2.5,
      dashArray: "8 5",
      fillColor: "#3b82f6",
      fillOpacity: 0.04,
      interactive: false,
      pane: "driveZonePane",
    });
    circle.addTo(mapRef.current);
    circleLayerRef.current = circle;
  }

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label="Interactive prevailing wage map"
      className="w-full h-full rounded-xl overflow-hidden"
      style={{ minHeight: "200px" }}
    />
  );
}
