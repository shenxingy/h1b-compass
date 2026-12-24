"use client";

import { useEffect, useMemo, useState } from "react";
import { DEFAULT_SOC_CODE } from "@/lib/constants";
import type {
  MsaGeoJSON,
  OccupationCatalog,
  OccupationWages,
  WagesData,
} from "@/lib/types";

const wageCache = new Map<string, WagesData>();

interface WageDataState {
  wages: WagesData | null;
  catalog: OccupationCatalog | null;
  geojson: MsaGeoJSON | null;
  resolvedSocCode: string;
  loading: boolean;
  wageLoading: boolean;
  error: string | null;
}

export function useWageData(requestedSocCode: string): WageDataState {
  const [catalog, setCatalog] = useState<OccupationCatalog | null>(null);
  const [geojson, setGeojson] = useState<MsaGeoJSON | null>(null);
  const [baseLoading, setBaseLoading] = useState(true);
  const [baseError, setBaseError] = useState<string | null>(null);
  const [wages, setWages] = useState<WagesData | null>(null);
  const [wageLoading, setWageLoading] = useState(false);
  const [wageError, setWageError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadBaseData() {
      try {
        const [catalogResponse, geojsonResponse] = await Promise.all([
          fetch("/data/occupations.json", { signal: controller.signal }),
          fetch("/data/msas.geojson", { signal: controller.signal }),
        ]);

        if (!catalogResponse.ok) {
          throw new Error(`occupations.json: ${catalogResponse.status}`);
        }
        if (!geojsonResponse.ok) {
          throw new Error(`msas.geojson: ${geojsonResponse.status}`);
        }

        const [nextCatalog, nextGeojson] = await Promise.all([
          catalogResponse.json() as Promise<OccupationCatalog>,
          geojsonResponse.json() as Promise<MsaGeoJSON>,
        ]);
        setCatalog(nextCatalog);
        setGeojson(nextGeojson);
        setBaseLoading(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        setBaseError(error instanceof Error ? error.message : String(error));
        setBaseLoading(false);
      }
    }

    loadBaseData();
    return () => controller.abort();
  }, []);

  const resolvedSocCode = useMemo(() => {
    if (!catalog) return DEFAULT_SOC_CODE;
    return catalog.occupations.some(
      (occupation) => occupation.code === requestedSocCode,
    )
      ? requestedSocCode
      : DEFAULT_SOC_CODE;
  }, [catalog, requestedSocCode]);

  useEffect(() => {
    if (!catalog) return;

    const cached = wageCache.get(resolvedSocCode);
    if (cached) {
      // Wages fetched earlier in this visit are shown at once, without a loading state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWages(cached);
      setWageError(null);
      setWageLoading(false);
      return;
    }

    const controller = new AbortController();
    setWages(null);
    setWageError(null);
    setWageLoading(true);

    async function loadOccupationWages() {
      try {
        const response = await fetch(
          `/data/wages/${encodeURIComponent(resolvedSocCode)}.json`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(`${resolvedSocCode}.json: ${response.status}`);
        }

        const occupationWages = (await response.json()) as OccupationWages;
        const nestedWages = Object.fromEntries(
          Object.entries(occupationWages).map(([areaCode, areaWages]) => [
            areaCode,
            { [resolvedSocCode]: areaWages },
          ]),
        ) as WagesData;
        wageCache.set(resolvedSocCode, nestedWages);
        setWages(nestedWages);
        setWageLoading(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        setWageError(error instanceof Error ? error.message : String(error));
        setWageLoading(false);
      }
    }

    loadOccupationWages();
    return () => controller.abort();
  }, [catalog, resolvedSocCode]);

  return {
    wages,
    catalog,
    geojson,
    resolvedSocCode,
    loading: baseLoading,
    wageLoading,
    error: baseError ?? wageError,
  };
}
