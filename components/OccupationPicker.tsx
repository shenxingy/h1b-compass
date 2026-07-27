"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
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
  const [groupCode, setGroupCode] = useState("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelId = useId();
  const listboxId = useId();

  const groupTitles = useMemo(
    () => new Map(catalog.groups.map((group) => [group.code, group.title])),
    [catalog.groups],
  );

  const collectionCodes = useMemo(() => {
    if (collectionId === "all") return null;
    const collection = catalog.collections.find((item) => item.id === collectionId);
    return new Set(collection?.codes ?? []);
  }, [catalog.collections, collectionId]);

  const filteredOccupations = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return catalog.occupations.filter((occupation) => {
      if (collectionCodes && !collectionCodes.has(occupation.code)) return false;
      if (groupCode !== "all" && occupation.groupCode !== groupCode) return false;
      if (!normalizedQuery) return true;
      return [
        occupation.code,
        occupation.title,
        ...(occupation.aliases ?? []),
      ].some((text) => text.toLowerCase().includes(normalizedQuery));
    });
  }, [catalog.occupations, collectionCodes, groupCode, query]);

  const matches = filteredOccupations.slice(0, RESULT_LIMIT);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  function focusResult(index: number) {
    setActiveIndex(index);
    requestAnimationFrame(() => {
      document
        .getElementById(`${listboxId}-option-${index}`)
        ?.scrollIntoView({ block: "nearest" });
    });
  }

  function openPicker() {
    setCollectionId("all");
    setGroupCode("all");
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }

  function closePicker(restoreFocus = true) {
    setOpen(false);
    if (!restoreFocus) return;
    requestAnimationFrame(() => {
      triggerRef.current?.focus({ preventScroll: true });
      triggerRef.current?.scrollIntoView({ block: "nearest" });
    });
  }

  function selectOccupation(socCode: string) {
    onChange(socCode);
    setQuery("");
    closePicker();
  }

  function selectCollection(id: string) {
    setCollectionId(id);
    setGroupCode("all");
    setActiveIndex(0);
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      closePicker();
      return;
    }
    if (!matches.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusResult(Math.min(activeIndex + 1, matches.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusResult(Math.max(activeIndex - 1, 0));
    } else if (event.key === "Home") {
      event.preventDefault();
      focusResult(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusResult(matches.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      selectOccupation(matches[activeIndex].code);
    }
  }

  return (
    <div ref={containerRef} className="space-y-2">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        onClick={() => (open ? closePicker(false) : openPicker())}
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
        <span aria-hidden="true" className="flex-shrink-0 text-xs text-gray-400">
          {open ? "▲" : "▼"}
        </span>
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Choose an occupation"
          className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-2 shadow-inner"
        >
          <p className="text-[10px] leading-4 text-gray-500">
            Cross-industry occupation shortcuts. All 22 official civilian SOC groups
            remain available below.
          </p>
          <div aria-label="Occupation collections" className="flex flex-wrap gap-1 pb-0.5">
            <button
              type="button"
              aria-pressed={collectionId === "all"}
              onClick={() => selectCollection("all")}
              className={`min-h-8 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] ${
                collectionId === "all"
                  ? "bg-blue-600 text-white"
                  : "bg-white text-gray-600 ring-1 ring-gray-200"
              }`}
            >
              All occupations
            </button>
            {catalog.collections.map((collection) => (
              <button
                type="button"
                aria-pressed={collectionId === collection.id}
                key={collection.id}
                onClick={() => selectCollection(collection.id)}
                className={`min-h-8 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] ${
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
            ref={inputRef}
            type="search"
            role="combobox"
            aria-label="Search occupations"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={
              matches.length ? `${listboxId}-option-${activeIndex}` : undefined
            }
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search title, alias, or SOC code"
            className="w-full rounded-md border border-gray-200 bg-white px-2.5 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />

          <select
            aria-label="Occupation group"
            value={groupCode}
            onChange={(event) => {
              setGroupCode(event.target.value);
              setActiveIndex(0);
            }}
            className="w-full truncate rounded-md border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-600 outline-none focus:border-blue-400"
          >
            <option value="all">All occupational groups</option>
            {catalog.groups.map((group) => (
              <option key={group.code} value={group.code}>
                {group.title}
              </option>
            ))}
          </select>

          <div
            id={listboxId}
            role="listbox"
            aria-label="Occupations"
            className="max-h-72 overflow-y-auto rounded-md bg-white p-1 ring-1 ring-gray-200"
          >
            {matches.map((occupation, index) => {
              const previous = matches[index - 1];
              const showGroup =
                groupCode === "all" &&
                occupation.groupCode !== previous?.groupCode;
              return (
                <div role="presentation" key={occupation.code}>
                  {showGroup && (
                    <p
                      role="presentation"
                      className="sticky top-0 bg-gray-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400"
                    >
                      {groupTitles.get(occupation.groupCode)}
                    </p>
                  )}
                  <div
                    id={`${listboxId}-option-${index}`}
                    role="option"
                    aria-selected={occupation.code === value}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => selectOccupation(occupation.code)}
                    onPointerEnter={() => setActiveIndex(index)}
                    className={`flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 text-left ${
                      index === activeIndex || occupation.code === value
                        ? "bg-blue-50"
                        : "hover:bg-gray-50"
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
                  </div>
                </div>
              );
            })}
            {matches.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-gray-400">
                No matching occupations
              </p>
            )}
          </div>

          <div
            aria-live="polite"
            className="flex items-center justify-between text-[10px] text-gray-400"
          >
            <span>
              {filteredOccupations.length > RESULT_LIMIT
                ? `Showing ${RESULT_LIMIT} of ${filteredOccupations.length} matches`
                : `${filteredOccupations.length} matches`}
            </span>
            <button
              type="button"
              onClick={() => closePicker()}
              className="min-h-7 rounded px-2 py-1 text-blue-600 hover:bg-blue-50 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-300"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
