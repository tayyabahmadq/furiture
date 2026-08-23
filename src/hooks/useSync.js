import { useState, useEffect, useCallback, useRef } from "react";

export function useSync(authedAdmin) {
  const [data, setData] = useState({ items: [], showrooms: [], payments: [], logs: [], consignments: [], milestones: [], transactions: [], currentAdmin: authedAdmin });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const versionRef = useRef("0");

  const fetchFull = useCallback(async (silent = false) => {
    if (!authedAdmin) return;
    if (silent) setSyncing(true); else setLoading(true);

    try {
      const res = await fetch("/api/data", { credentials: "include" });
      if (res.status === 401) { window.dispatchEvent(new CustomEvent("auth:expired")); return; }
      if (!res.ok) throw new Error("Fetch failed");
      const json = await res.json();
      versionRef.current = String(json._version || Date.now());
      setData(json);
    } catch (err) {
      console.warn("Sync error:", err.message);
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [authedAdmin]);

  useEffect(() => {
    if (!authedAdmin) return;
    fetchFull();

    const tick = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/pulse", { credentials: "include" });
        if (res.status === 401) { window.dispatchEvent(new CustomEvent("auth:expired")); return; }
        if (!res.ok) return;
        const { version } = await res.json();
        if (version !== versionRef.current) {
          await fetchFull(true);
        }
      } catch (e) {}
    };

    const interval = setInterval(tick, 3500);
    const onVis = () => { if (!document.hidden) tick(); };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [authedAdmin, fetchFull]);

  return { data, loading, syncing, refetch: fetchFull, setData };
}