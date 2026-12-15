"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type AddressCandidate, ApiError, isAbort, searchAddresses } from "./api";

export const MIN_ADDRESS_CHARS = 4;
const DEBOUNCE_MS = 350;

export interface AddressSearch {
  status: "idle" | "searching" | "done" | "error";
  /** Matches for `searched`; null until a search has finished. */
  results: AddressCandidate[] | null;
  /** The text the results or the error belong to. */
  searched: string;
  error: string | null;
}

const IDLE: AddressSearch = { status: "idle", results: null, searched: "", error: null };

/**
 * Address suggestions as the user types: waits for a pause in typing, and
 * aborts the request in flight whenever the text changes, so an older, slower
 * answer can never replace a newer one. `paused` stops searching once an
 * address has been chosen.
 */
export function useAddressSearch(query: string, paused: boolean) {
  const [search, setSearch] = useState<AddressSearch>(IDLE);
  const controller = useRef<AbortController | null>(null);
  /** Text of the search that is running or shown, so the same text is not sent twice. */
  const current = useRef("");

  const cancel = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    current.current = "";
  }, []);

  const run = useCallback(
    async (text: string) => {
      cancel();
      const mine = new AbortController();
      controller.current = mine;
      current.current = text;
      setSearch((previous) => ({ ...previous, status: "searching", error: null }));
      try {
        const results = await searchAddresses(text, mine.signal);
        if (mine.signal.aborted) return;
        setSearch({ status: "done", results, searched: text, error: null });
      } catch (error) {
        if (mine.signal.aborted || isAbort(error)) return;
        current.current = ""; // let the same text be tried again
        setSearch({
          status: "error",
          results: null,
          searched: text,
          error: error instanceof ApiError ? error.message : "Address search failed. Please try again.",
        });
      }
    },
    [cancel],
  );

  useEffect(() => {
    if (paused) return;
    const text = query.trim();
    if (text === current.current) return;
    cancel();
    if (text.length < MIN_ADDRESS_CHARS) {
      setSearch(IDLE);
      return;
    }
    setSearch((previous) => ({ ...previous, status: "searching", error: null }));
    const timer = setTimeout(() => {
      if (text !== current.current) void run(text);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, paused, run, cancel]);

  useEffect(() => cancel, [cancel]);

  /** Search straight away (the Search button, or Enter), skipping the typing pause. */
  const searchNow = useCallback(() => {
    const text = query.trim();
    if (text.length >= MIN_ADDRESS_CHARS) void run(text);
  }, [query, run]);

  return { search, searchNow };
}
