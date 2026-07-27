"use client";

import { useMemo, useState } from "react";
import type { OccupationCatalog } from "@/lib/types";

interface Props {
  catalog: OccupationCatalog;
  value: string;
  onChange: (socCode: string) => void;
}

const RESULT_LIMIT = 100;

export function OccupationPicker({ catalog, value, onChange }: Props) {
  const selected = catalog.occupations.find((occupation) => occupation.code === value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [collectionId, setCollectionId] = useState<string>("all");
  const [groupCode, setGroupCode] = useState(selected?.groupCode ?? "all");

  const groupTitles = useMemo(
    () => new Map(catalog.groups.map((group) => [group.code, group.title])),
    [catalog.groups],
  );

  const collectionCodes = useMemo(() => {
    if (collectionId === "all") return null;
    const collection = catalog.collections.find((item) => item.id === collectionId);
    return new Set(collection?.codes ?? []);
  }, [catalog.collections, collectionId]);

  const matches = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return catalog.occupations
      .filter((occupation) => {
        if (collectionCodes && !collectionCodes.has(occupation.code)) return false;
        if (groupCode !== "all" && occupation.groupCode !== groupCode) return false;
        if (!normalizedQuery) return true;
        return [
          occupation.code,
          occupation.title,
          ...(occupation.aliases ?? []),
        ].some((text) => text.toLowerCase().includes(normalizedQuery));
      })
      .slice(0, RESULT_LIMIT);
  }, [catalog.occupations, collectionCodes, groupCode, query]);

  function selectOccupation(socCode: string) {
    onChange(socCode);
    setQuery("");
    setOpen(false);
  }

  function selectCollection(id: string) {
    setCollectionId(id);
    setGroupCode("all");
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          setGroupCode(selected?.groupCode ?? "all");
          setOpen((current) => !current);
        }}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-left text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
      >
        <span className="min-w-0">
          <span className="block truncate text-gray-800">
            {selected?.title ?? "Select an occupation"}
          </span>
          <span className="block font-mono text-[11px] text-gray-400">
            {selected
              ? `${selected.code} · ${selected.areaCount} wage areas`
              : value}
          </span>
        </span>
        <span className="flex-shrink-0 text-xs text-gray-400">
          {open ? "▲" : "▼"}
        </span>
      </button>

      {open && (
        <div className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-2 shadow-inner">
          <div className="flex flex-wrap gap-1 pb-0.5">
            <button
              type="button"
              onClick={() => selectCollection("all")}
              className={`whitespace-nowrap rounded-full px-2 py-1 text-[11px] ${
                collectionId === "all"
                  ? "bg-blue-600 text-white"
                  : "bg-white text-gray-600 ring-1 ring-gray-200"
              }`}
            >
              All
            </button>
            {catalog.collections.map((collection) => (
              <button
                type="button"
                key={collection.id}
                onClick={() => selectCollection(collection.id)}
                className={`whitespace-nowrap rounded-full px-2 py-1 text-[11px] ${
                  collectionId === collection.id
                    ? "bg-blue-600 text-white"
                    : "bg-white text-gray-600 ring-1 ring-gray-200"
                }`}
              >
                {collection.title}
              </button>
            ))}
          </div>

          <input
            autoFocus
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              if (event.target.value) setGroupCode("all");
            }}
            placeholder="Search title, alias, or SOC code"
            className="w-full rounded-md border border-gray-200 bg-white px-2.5 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />

          <select
            aria-label="Occupation group"
            value={groupCode}
            onChange={(event) => setGroupCode(event.target.value)}
            className="w-full rounded-md border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-600 outline-none focus:border-blue-400"
          >
            <option value="all">All occupational groups</option>
            {catalog.groups.map((group) => (
              <option key={group.code} value={group.code}>
                {group.title}
              </option>
            ))}
          </select>

          <div
            role="listbox"
            aria-label="Occupations"
            className="max-h-72 space-y-1 overflow-y-auto rounded-md bg-white p-1 ring-1 ring-gray-200"
          >
            {matches.map((occupation, index) => {
              const previous = matches[index - 1];
              const showGroup =
                groupCode === "all" &&
                occupation.groupCode !== previous?.groupCode;
              return (
                <div key={occupation.code}>
                  {showGroup && (
                    <p className="sticky top-0 bg-gray-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                      {groupTitles.get(occupation.groupCode)}
                    </p>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={occupation.code === value}
                    onClick={() => selectOccupation(occupation.code)}
                    className={`flex w-full items-start gap-2 rounded px-2 py-1.5 text-left hover:bg-blue-50 ${
                      occupation.code === value ? "bg-blue-50" : ""
                    }`}
                  >
                    <span className="w-14 flex-shrink-0 font-mono text-[11px] text-gray-400">
                      {occupation.code}
                    </span>
                    <span className="text-xs leading-4 text-gray-700">
                      {occupation.title}
                      {occupation.areaCount < catalog.meta.areaCount && (
                        <span className="ml-1 text-[10px] text-amber-600">
                          ({occupation.areaCount} areas)
                        </span>
                      )}
                    </span>
                  </button>
                </div>
              );
            })}
            {matches.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-gray-400">
                No matching occupations
              </p>
            )}
          </div>

          <div className="flex items-center justify-between text-[10px] text-gray-400">
            <span>
              {matches.length === RESULT_LIMIT ? "Showing first 100 matches" : `${matches.length} matches`}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-blue-600 hover:underline"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
