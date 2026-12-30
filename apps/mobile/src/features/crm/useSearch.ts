// ต่อการค้นหาทั้งระบบ (op search) เข้ากับ React — กติกาอยู่ใน pagedSearch.ts + search.ts
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { crmApi, loadFail, openIn, type Scope } from "./api";
import { onChanged } from "./bus";
import { PagedSearch, type PagedState } from "./pagedSearch";
import { groupHits, searchFetch, searchView } from "./search";
import { useFront } from "./useFront";
import type { Hit } from "./wire";

export function useSearch(tenantId: string, sys: string | null) {
  const [q, setQ] = useState("");
  const [state, setState] = useState<PagedState<Hit, null> | null>(null);
  /** ระบบที่ค้นจริง (ลิงก์ตรงไม่มี sys = หาเองครั้งแรก) */
  const [systemId, setSystemId] = useState(sys);
  const front = useFront();
  const s = useMemo(() => {
    let at = sys;
    return new PagedSearch<Hit, null>({
      fetch: searchFetch(async (word, signal) => {
        const r = await openIn(tenantId, at, (x) => crmApi.search(x, word, signal));
        at = r.systemId;
        setSystemId(r.systemId);
        return r.value;
      }),
      onState: setState,
    });
  }, [tenantId, sys]);
  useEffect(() => () => s.dispose(), [s]);
  // แก้/ลบ/ย้ายจากแผงหรือจอที่เปิดจากผลค้น ⇒ ผลเดิมไม่จริงแล้ว (ถูกบังอยู่ = โหลดตอนกลับมา)
  const old = useRef(false);
  useEffect(
    () =>
      onChanged(["deals", "deal", "contact", "people"], tenantId, () => {
        if (front.current) void s.refresh();
        else old.current = true;
      }),
    [s, tenantId, front],
  );
  useFocusEffect(
    useCallback(() => {
      if (!old.current) return;
      old.current = false;
      void s.refresh();
    }, [s]),
  );
  return {
    q,
    setQ: useCallback(
      (x: string) => {
        setQ(x);
        s.setQuery(x);
      },
      [s],
    ),
    view: searchView(q, state),
    groups: groupHits(state?.items ?? []),
    fail: state?.error ? loadFail(state.error) : null,
    retry: useCallback(() => void s.retry(), [s]),
    scope: useMemo<Scope | null>(() => (systemId ? { tenantId, systemId } : null), [tenantId, systemId]),
  };
}
