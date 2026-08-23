import { useCallback } from "react";

export function useAction(refetch, setData, toast) {
  return useCallback(async (action, payload, optimisticUpdate, successMsg) => {
    let snapshot;
    try {
      if (optimisticUpdate && setData) {
        setData(prev => {
          snapshot = structuredClone(prev);
          return optimisticUpdate(prev);
        });
      }

      const res = await fetch("/api/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action, payload }),
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Action failed");

      await refetch(true);
      if (successMsg) toast(successMsg, "success");
      return true;
    } catch (err) {
      if (snapshot && setData) setData(snapshot);
      toast(err.message, "error");
      return false;
    }
  }, [refetch, setData, toast]);
}