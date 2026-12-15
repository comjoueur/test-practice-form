"use client";

import type { AddressCandidate } from "@/lib/api";
import { FieldError } from "./QuestionField";

const verifyButton =
  "inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-civic-600 bg-white px-5 py-2.5 text-base font-semibold text-civic-700 hover:bg-civic-50 disabled:cursor-not-allowed disabled:opacity-60";

interface Props {
  query: string;
  onQueryChange: (value: string) => void;
  candidates: AddressCandidate[] | null;
  selected: AddressCandidate | null;
  onSelect: (candidate: AddressCandidate) => void;
  searching: boolean;
  error?: string;
  onSearch: () => void;
}

/** Location Of Issue: free-text address, verified through the backend, then a choice of matches. */
export function LocationField({ query, onQueryChange, candidates, selected, onSelect, searching, error, onSearch }: Props) {
  return (
    <div>
      <label className="block text-base font-semibold text-navy-900" htmlFor="address">
        Location Of Issue
      </label>
      <p id="address-hint" className="mt-1 text-sm text-ink-soft">
        Enter the street address, then verify it. The address must be within the city.
      </p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="address"
          className="field-input"
          maxLength={200}
          autoComplete="street-address"
          placeholder="For example, 200 N Main St"
          aria-invalid={error ? true : undefined}
          aria-describedby={`address-hint${error ? " address-error" : ""}`}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (query.trim().length >= 3) onSearch();
            }
          }}
        />
        <button
          type="button"
          className={verifyButton}
          disabled={searching || query.trim().length < 3}
          onClick={onSearch}
        >
          {searching ? "Verifying…" : "Verify address"}
        </button>
      </div>
      <FieldError id="address-error">{error}</FieldError>

      <div aria-live="polite">
        {candidates?.length === 0 && (
          <p className="mt-3 rounded-md bg-sand-100 p-3 text-sm">
            No matching address was found. Check the spelling or add the ZIP code.
          </p>
        )}
        {candidates && candidates.length > 0 && (
          <fieldset className="mt-3">
            <legend className="text-sm font-semibold text-navy-900">
              {candidates.length === 1 ? "Verified address" : "Choose the matching address"}
            </legend>
            <div className="mt-2 flex flex-col gap-2">
              {candidates.map((candidate) => {
                const checked = selected === candidate;
                return (
                  <label
                    key={`${candidate.address}-${candidate.latitude}-${candidate.longitude}`}
                    className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm ${checked ? "border-flag-green bg-green-50 ring-1 ring-flag-green" : "border-[#8794a3] bg-white hover:border-civic-600"}`}
                  >
                    <input
                      type="radio"
                      name="candidate"
                      className="mt-0.5 h-4 w-4 accent-civic-600"
                      checked={checked}
                      onChange={() => onSelect(candidate)}
                    />
                    <span className="font-semibold">{candidate.address}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
      </div>
    </div>
  );
}
