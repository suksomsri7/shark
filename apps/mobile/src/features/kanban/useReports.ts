// ต่อรายงานเข้ากับ React (K7b · N25) — โหลดทีละแท็บเมื่อเปิดแท็บ · จำผลต่อ (แท็บ × บอร์ด) จนดึงโหลดใหม่ · ตัวเลขคิดที่เซิร์ฟเวอร์
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/src/lib/auth-context";
import { kanbanApi, reportsApi, type Scope } from "./api";
import { blockOf, isShut, shutBy } from "./gate";
import { WEEKS, type ReportTab } from "./reports";
import type { ApiBoard } from "./wire";

export type Slot = { data: unknown | null; error: unknown | null };
const keyOf = (tab: ReportTab, board: string | null) => `${tab}|${board ?? ""}`;

export function useReports({ tenantId, sys }: { tenantId: string; sys: string }) {
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const scope: Scope = { tenantId, systemId: sys };
  const [tab, setTab] = useState<ReportTab>("workload");
  const [board, setBoard] = useState<string | null>(null);
  const [boards, setBoards] = useState<Slot>({ data: null, error: null });
  const [slots, setSlots] = useState<Record<string, Slot>>({});
  const [blocked, setBlocked] = useState<"denied" | "missing" | null>(() => (isShut(owner, "reports") ? "denied" : null));
  const [refreshing, setRefreshing] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => void (live.current = false);
  }, []);

  const fail = useCallback(
    (e: unknown): boolean => {
      const why = blockOf(e);
      if (!why) return false;
      shutBy(owner, "reports", why);
      if (live.current) setBlocked(why);
      return true;
    },
    [owner],
  );
  const loadBoards = useCallback(async () => {
    try {
      const l = (await kanbanApi.boards({ tenantId, systemId: sys })) as ApiBoard[];
      if (live.current) setBoards({ data: l, error: null });
    } catch (e) {
      if (live.current && !fail(e)) setBoards({ data: null, error: e });
    }
  }, [tenantId, sys, fail]);
  const fetchSlot = useCallback(
    async (t: ReportTab, b: string | null) => {
      if (t === "open") return;
      const k = keyOf(t, b);
      try {
        const data = await (t === "overdue" ? reportsApi.overdue({ tenantId, systemId: sys }, b) : t === "workload" ? reportsApi.workload({ tenantId, systemId: sys }, b) : t === "throughput" ? reportsApi.throughput({ tenantId, systemId: sys }, b, WEEKS) : reportsApi.aging({ tenantId, systemId: sys }, b));
        if (live.current) setSlots((s) => ({ ...s, [k]: { data, error: null } }));
      } catch (e) {
        if (live.current && !fail(e)) setSlots((s) => ({ ...s, [k]: { data: null, error: e } }));
      }
    },
    [tenantId, sys, fail],
  );
  useEffect(() => {
    if (!blocked) void loadBoards();
  }, [blocked, loadBoards]);
  // เปิดแท็บ/เปลี่ยนบอร์ด: มีผลในหน่วยความจำแล้ว = ไม่ถามซ้ำ
  const have = slots[keyOf(tab, board)];
  useEffect(() => {
    if (!blocked && !have?.data && !have?.error) void fetchSlot(tab, board);
  }, [blocked, tab, board, have, fetchSlot]);

  const slot: Slot | null = tab === "open" ? boards : (have ?? null);
  return {
    scope,
    owner,
    tab,
    setTab,
    board,
    setBoard,
    boards: (boards.data as ApiBoard[] | null) ?? null,
    boardsError: boards.error,
    slot,
    blocked,
    refreshing,
    /** ลองใหม่เฉพาะแท็บนี้ */
    retry: () => {
      setSlots((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== keyOf(tab, board))));
      if (tab === "open") void loadBoards();
    },
    refresh: async () => {
      setRefreshing(true);
      setSlots({});
      await loadBoards(); // แท็บที่เปิดอยู่โหลดใหม่เองเมื่อผลเดิมถูกล้าง
      setRefreshing(false);
    },
  };
}
