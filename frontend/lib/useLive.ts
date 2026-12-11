"use client";
// Polls the backend (FE-6, API-2): the live snapshot, the timeline (through its cursor, keeping the newest MAX_ITEMS
// items) and the event deliveries finished since the last poll (FE-17; the first read sets only the cursor, so a page
// load replays none). A new poll starts POLL_MS after the previous one finished, so slow answers never pile up.

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, Handed, Live, TimelineItem } from "./api";

const POLL_MS = 1500;
const MAX_ITEMS = 1500;
const FULL_PAGE = 200;  // the observer's page size: a full page means more is waiting, so read again at once

export function useLive() {
  const [live, setLive] = useState<Live | null>(null);
  const [items, setItems] = useState<TimelineItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);  // when the last good snapshot arrived
  // true once the timeline backlog is read (a page that was not full): later items are news, earlier ones are history
  const [caughtUp, setCaughtUp] = useState(false);
  const cursor = useRef<string | null>(null);
  const handedCursor = useRef<string | null>(null);
  // the last poll's new deliveries; a new object each time, so one batch is taken once
  const [handed, setHanded] = useState<{ items: Handed[] }>({ items: [] });
  const busy = useRef(false);

  /** One poll; returns true when the timeline page was full (more items are waiting). */
  const poll = useCallback(async (): Promise<boolean> => {
    if (busy.current) return false;  // one poll at a time: the same timeline page is never read twice
    busy.current = true;
    try {
      const after = (c: string | null) => (c ? `?after=${encodeURIComponent(c)}` : "");
      const [snapshot, page, given] = await Promise.all([
        api.get<Live>("/observer/live"),
        api.get<{ items: TimelineItem[]; next: string | null }>(`/observer/timeline${after(cursor.current)}`),
        api.get<{ items: Handed[]; next: string }>(`/observer/deliveries${after(handedCursor.current)}`),
      ]);
      handedCursor.current = given.next;
      if (given.items.length) setHanded({ items: given.items });
      setLive(snapshot);
      setUpdatedAt(Date.now());
      if (page.items.length) {
        cursor.current = page.next;
        setItems((old) => [...old, ...page.items].slice(-MAX_ITEMS));
      }
      setError(null);
      if (page.items.length < FULL_PAGE) setCaughtUp(true);
      return page.items.length >= FULL_PAGE;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
      return false;
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      const more = await poll();
      if (!stopped) timer = setTimeout(loop, more ? 50 : POLL_MS);
    };
    loop();
    return () => { stopped = true; clearTimeout(timer); };
  }, [poll]);

  const reset = useCallback(() => {
    cursor.current = null;
    handedCursor.current = null;
    setItems([]);
    setCaughtUp(false);
  }, []);

  return { live, items, handed, error, updatedAt, caughtUp, refresh: poll, reset };
}
