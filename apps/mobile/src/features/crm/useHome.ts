// หาร้าน/ระบบ/ตัวเอง/ชื่อระบบ ให้จอของ CRM ใหม่ + เลขบนแท็บ "วันนี้"
import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { loadFail, resolveHome, type Home, type LoadFail, type Scope } from "./api";
import { onCount, peekCount, refreshCount } from "./todayCount";

export function useHome(tenantId: string, sys: string | null) {
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState<LoadFail | null>(null);
  const run = useCallback(() => {
    let on = true;
    setError(null);
    resolveHome(tenantId, sys).then(
      (h) => on && setHome(h),
      (e: unknown) => on && setError(loadFail(e)),
    );
    return () => {
      on = false;
    };
  }, [tenantId, sys]);
  useEffect(() => run(), [run]);
  return { home, error, retry: useCallback(() => void run(), [run]) };
}

/** เลขบนแท็บ: ตามแคชกลาง · จอที่ไม่ใช่จอวันนี้ถามเองตอนได้โฟกัส */
export function useTodayCount(scope: Scope | null, who: string, fetchHere: boolean): string {
  const [text, setText] = useState(() => (scope ? peekCount(scope, who) : ""));
  useEffect(() => {
    if (!scope) return;
    setText(peekCount(scope, who));
    return onCount(scope, who, setText);
  }, [scope, who]);
  useFocusEffect(
    useCallback(() => {
      if (scope && fetchHere) void refreshCount(scope, who);
    }, [scope, who, fetchHere]),
  );
  return text;
}
