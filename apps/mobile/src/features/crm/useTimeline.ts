// ต่อแถบเวลา (op activities.list) เข้ากับ React — หน้าถัดไป/ลองใหม่/ทิ้งคำตอบเก่า = pagedSearch.ts · ตัวกรอง = คำค้นของมัน
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { crmApi, loadFail, notSeen, openIn, type Scope } from "./api";
import { onChanged } from "./bus";
import { HeldSearch, PagedSearch, listView, type PagedState } from "./pagedSearch";
import { timelineFetch, wordOf, type Filter } from "./timeline";
import { useFront } from "./useFront";
import type { Act } from "./wire";

export type TimelineOf = { kind: "deal" | "contact"; id: string };
export function useTimeline(of: TimelineOf, sys: string | null, tenantId: string, rev: number, /** รู้แล้วว่าเห็นลูกค้าคนนี้ (แผงเปิดจากจอลูกค้า) */ seen = false, /** ยังไม่รู้ว่าอยู่ระบบไหน (จอกำลังถามอยู่) ⇒ ยังไม่ถามรายการ */ wait = false) {
  const [filter, setFilterState] = useState<Filter>("all");
  const [state, setState] = useState<PagedState<Act, null> | null>(null);
  const front = useFront();
  const { kind, id } = of;
  const seenRef = useRef(seen);
  seenRef.current = seen;
  const [s] = useState(() => new HeldSearch<Act, null>());
  useEffect(() => {
    if (wait) return;
    let at = sys;
    return s.open(
      new PagedSearch<Act, null>({
        delay: 0, // เลือกตัวกรอง ไม่ใช่การพิมพ์
        fetch: timelineFetch<Scope>({
          open: async (go) => {
            const r = await openIn(tenantId, at, go);
            at = r.systemId;
            return r.value;
          },
          list: (x, { q, cursor }, signal) => crmApi.activities(x, { ...(kind === "deal" ? { dealId: id } : { contactId: id }), type: q || undefined, cursor }, signal),
          sees: kind === "contact" ? async (x, signal) => seenRef.current || crmApi.seesContact(x, id, signal) : null,
          notSeen,
        }),
        onState: setState,
      }),
    );
  }, [s, kind, id, sys, tenantId, wait]);
  // จดโน้ตจากจอนี้สำเร็จ
  const first = useRef(rev);
  useEffect(() => {
    if (first.current === rev) return;
    first.current = rev;
    void s.refresh();
  }, [s, rev]);
  // บันทึกสาย/เพิ่มงาน/ติ๊กงาน/ย้ายขั้นจากที่อื่น (ถูกบังอยู่ = โหลดตอนกลับมา)
  const old = useRef(false);
  useEffect(
    () =>
      onChanged(["tasks", "today", "deal", "deals"], tenantId, () => {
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
    filter,
    setFilter: useCallback(
      (f: Filter) => {
        setFilterState(f);
        s.setWord(wordOf(f));
      },
      [s],
    ),
    view: listView(state),
    acts: state?.items ?? [],
    more: !!state?.next,
    loadingMore: !!state?.loadingMore,
    failed: state?.failed ?? null,
    fail: state?.error ? loadFail(state.error) : null,
    next: useCallback(() => void s.more(), [s]),
    retry: useCallback(() => void s.retry(), [s]),
    refresh: s.refresh,
  };
}
