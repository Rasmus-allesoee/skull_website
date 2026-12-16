import { useEffect, useRef, useState } from "react";
import { countryName } from "@/domain/vocabulary/countries";
import { PinIcon } from "./MapControlIcons";
import { searchPlaces, type Place, type PlaceOption } from "./places";

export function PlacePicker({
  value,
  options,
  onChange,
}: {
  value: Place;
  options: PlaceOption[];
  onChange: (place: Place) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const active =
    value.locality || (value.country && countryName(value.country));
  const results = searchPlaces(options, query);
  useEffect(() => {
    if (!open) return;
    input.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function choose({ country, locality }: Place) {
    onChange({ country, locality });
    close();
  }
  return (
    <div
      ref={root}
      className="map-places"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (!open) return;
        if (event.key === "Escape") {
          event.preventDefault();
          close();
          return;
        }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const targets = Array.from(
            root.current!.querySelectorAll<HTMLElement>(
              ".place-panel :is(input,button)",
            ),
          );
          const next =
            targets.indexOf(event.target as HTMLElement) +
            (event.key === "ArrowDown" ? 1 : -1);
          targets[(next + targets.length) % targets.length]?.focus();
        }
      }}
    >
      <button
        type="button"
        className="map-places-trigger"
        ref={trigger}
        aria-expanded={open}
        aria-label={active ? "Places, " + active : "Places"}
        title={active || "Search countries and localities"}
        data-active={!!active}
        onClick={() => {
          setQuery("");
          setOpen(!open);
        }}
      >
        <PinIcon />
        <span>{active || "Places"}</span>
        <span aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div className="place-panel">
          <input
            ref={input}
            type="search"
            placeholder="Country or locality…"
            aria-label="Search countries and localities"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && results[0]) choose(results[0]);
            }}
          />
          <div className="place-options">
            {active && (
              <button
                type="button"
                onClick={() => choose({ country: null, locality: null })}
              >
                All places <span aria-hidden="true">×</span>
              </button>
            )}
            {(["Countries", "Localities"] as const).map((group) => {
              const entries = results.filter(
                (item) => !!item.locality === (group === "Localities"),
              );
              return (
                entries.length > 0 && (
                  <section key={group} aria-label={group}>
                    <h2>{group}</h2>
                    {entries.map((item) => (
                      <button
                        type="button"
                        key={JSON.stringify([item.country, item.locality])}
                        onClick={() => choose(item)}
                        aria-pressed={
                          value.country === item.country &&
                          value.locality === item.locality
                        }
                      >
                        <span>{item.label}</span>
                        {item.country &&
                          !item.label.includes(countryName(item.country)) && (
                            <small>{item.country}</small>
                          )}
                        <b>{item.count}</b>
                      </button>
                    ))}
                  </section>
                )
              );
            })}
            {results.length === 0 && (
              <p role="status">
                No recorded places match. Try another name or clear filters.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
