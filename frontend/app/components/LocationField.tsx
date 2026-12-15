"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { type AddressCandidate, isOutsideCity } from "@/lib/api";
import { MIN_ADDRESS_CHARS, useAddressSearch } from "@/lib/useAddressSearch";
import { AddressMap } from "./AddressMap";
import { FieldError } from "./QuestionField";

const outlineButton =
  "inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-civic-600 bg-white px-5 py-2.5 text-base font-semibold text-civic-700 hover:bg-civic-50 disabled:cursor-not-allowed disabled:opacity-60";
const notice = "mt-3 rounded-md bg-sand-100 p-3 text-sm";

interface Props {
  /** The verified address, or null while the user is still looking for one. */
  selected: AddressCandidate | null;
  onSelect: (candidate: AddressCandidate | null) => void;
  error?: string;
}

/**
 * Location Of Issue: a combobox that suggests addresses from our backend as
 * the user types. Choosing a suggestion verifies it; an address outside the
 * City of Los Angeles is refused, as the city form does.
 */
export function LocationField({ selected, onSelect, error }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [outside, setOutside] = useState<AddressCandidate | null>(null);
  const { search, searchNow } = useAddressSearch(query, selected !== null);
  const inputRef = useRef<HTMLInputElement>(null);
  const changeRef = useRef<HTMLButtonElement>(null);
  /** Set by the user's own choose/change actions, so focus follows them and nothing else. */
  const moveFocus = useRef(false);

  const options = search.results ?? [];
  const text = query.trim();
  const tooShort = text.length < MIN_ADDRESS_CHARS;
  const expanded = open && options.length > 0;

  // Fresh results open the list, but only while the user is still in the field.
  useEffect(() => {
    setActive(-1);
    setOpen((search.results?.length ?? 0) > 0 && document.activeElement === inputRef.current);
  }, [search.results]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (selected ? changeRef.current : inputRef.current)?.focus();
  }, [selected]);

  useEffect(() => {
    if (expanded && active >= 0) document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
  }, [expanded, active]);

  function choose(candidate: AddressCandidate) {
    setOpen(false);
    if (isOutsideCity(candidate)) {
      setOutside(candidate);
      return;
    }
    setOutside(null);
    moveFocus.current = true;
    onSelect(candidate);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (options.length === 0) return;
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      const edge = step > 0 ? 0 : options.length - 1;
      setActive((index) => (!expanded || index < 0 ? edge : (index + step + options.length) % options.length));
      setOpen(true);
    } else if (e.key === "Enter") {
      // Never submit the step from here: Enter picks the highlighted match, or searches.
      e.preventDefault();
      if (expanded && active >= 0) choose(options[active]);
      else if (search.status === "done" && search.searched === text && options.length > 0) {
        setOpen(true);
        setActive(0); // a second Enter then chooses the best match
      } else searchNow();
    } else if (e.key === "Escape" && expanded) {
      e.preventDefault();
      setOpen(false);
    }
  }

  if (selected) {
    return (
      <div role="group" aria-labelledby="address-label">
        <p id="address-label" className="text-base font-semibold text-navy-900">
          Location Of Issue
        </p>
        <div className="mt-2 rounded-md border border-flag-green bg-green-50 p-3 ring-1 ring-flag-green">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p id="address-verified" className="text-sm">
              <span className="block font-semibold text-flag-green">
                <span aria-hidden="true">✓ </span>Verified address
              </span>
              <span className="block text-base font-semibold text-ink">{selected.address}</span>
            </p>
            <button
              ref={changeRef}
              type="button"
              className={outlineButton}
              aria-describedby="address-verified"
              onClick={() => {
                moveFocus.current = true;
                onSelect(null);
              }}
            >
              Change<span className="sr-only"> address</span>
            </button>
          </div>
          <AddressMap latitude={selected.latitude} longitude={selected.longitude} label={selected.address} />
        </div>
      </div>
    );
  }

  const describedBy = ["address-hint", error && "address-error", outside && "address-outside"].filter(Boolean).join(" ");
  return (
    <div>
      <label id="address-label" className="block text-base font-semibold text-navy-900" htmlFor="address">
        Location Of Issue
      </label>
      <p id="address-hint" className="mt-1 text-sm text-ink-soft">
        Start typing the street address (at least {MIN_ADDRESS_CHARS} characters), then choose a match from the list.
        The address must be within the City of Los Angeles.
      </p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="relative w-full">
          <input
            ref={inputRef}
            id="address"
            className="field-input"
            role="combobox"
            aria-expanded={expanded}
            aria-controls="address-listbox"
            aria-autocomplete="list"
            aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
            aria-invalid={error || outside ? true : undefined}
            aria-describedby={describedBy}
            maxLength={200}
            autoComplete="off"
            spellCheck={false}
            placeholder="For example, 200 N Main St"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOutside(null);
            }}
            onKeyDown={onKeyDown}
            onFocus={() => setOpen(options.length > 0 && search.searched === text)}
            onBlur={() => setOpen(false)}
          />
          <ul
            id="address-listbox"
            role="listbox"
            aria-labelledby="address-label"
            hidden={!expanded}
            className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-auto rounded-md border border-[#8794a3] bg-white py-1 shadow-lg"
          >
            {options.map((candidate, index) => (
              <li
                key={`${candidate.address}-${candidate.latitude}-${candidate.longitude}`}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                className={`cursor-pointer px-3 py-2.5 text-sm font-semibold ${index === active ? "bg-civic-100 text-navy-900" : "text-ink hover:bg-civic-50"}`}
                // Keep focus in the input, so the list does not close before the click lands.
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(candidate)}
              >
                {candidate.address}
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          className={outlineButton}
          disabled={tooShort}
          onClick={() => {
            inputRef.current?.focus();
            if (search.status === "done" && search.searched === text && options.length > 0) setOpen(true);
            else searchNow();
          }}
        >
          Search<span className="sr-only"> for this address</span>
        </button>
      </div>
      <FieldError id="address-error">{error}</FieldError>
      {outside && (
        <FieldError id="address-outside">
          {`${outside.address} is outside the City of Los Angeles. The address must be within the City of Los Angeles; choose a different address.`}
        </FieldError>
      )}

      <div aria-live="polite">
        {search.status === "searching" && <p className={notice}>Searching for matching addresses…</p>}
        {search.status === "error" && (
          <p className={`${notice} border-l-4 border-flag-red`}>
            {search.error} Your address was not checked; use Search to try again.
          </p>
        )}
        {search.status === "done" && options.length === 0 && (
          <p className={notice}>
            No address matched “{search.searched}”. Check the street number and spelling, or add the ZIP code.
          </p>
        )}
        {search.status === "done" && options.length > 0 && (
          <p className={expanded ? "sr-only" : "mt-3 text-sm text-ink-soft"}>
            {options.length === 1 ? "1 matching address." : `${options.length} matching addresses.`}{" "}
            {expanded
              ? "Use the up and down arrow keys to choose one, then press Enter."
              : "Press the down arrow key or Search to show the list, then choose one to verify it."}
          </p>
        )}
      </div>
    </div>
  );
}

function optionId(index: number): string {
  return `address-option-${index}`;
}
