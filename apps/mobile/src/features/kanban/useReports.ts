// ต่อรายงานเข้ากับ React (K7b · N25) — โหลดทีละแท็บเมื่อเปิดแท็บ · จำผลต่อ (แท็บ × บอร์ด) · ตัวเลขคิดที่เซิร์ฟเวอร์
//   ดึงโหลดใหม่/กลับจากการ์ดที่แก้ไข = โหลดใหม่เงียบ ๆ โดยเก็บผลเดิมไว้บนจอจนผลใหม่มา · ล้มแล้วตัวเลขเดิมยังอยู่ + บอกที่แถบ
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { kanbanApi, kbErrorText, reportsApi, type Scope } from "./api";
import { onChanged } from "./bus";
import { blockOf, shutBy, shutWhy, type Block } from "./gate";
import { WEEKS, type ReportTab } from "./reports";
import type { ApiBoard } from "./wire";

/** `gen` = รุ่นของการโหลดที่ได้ผลนี้ (ต่ำกว่ารุ่นปัจจุบัน = ผลเก่า โหลดใหม่เงียบ ๆ ได้) */
export type Slot = { data: unknown | null; error: unknown | null; gen: number };
const keyOf = (tab: ReportTab, board: string | null) => `${tab}|${board ?? ""}`;

export function useReports({ tenantId, sys, say }: { tenantId: string; sys: string; /** แถบข้อผิดพลาดของจอ */ say: (text: string) => void }) {
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const scope: Scope = { tenantId, systemId: sys };
  const [tab, setTab] = useState<ReportTab>("workload");
  const [board, setBoard] = useState<string | null>(null);
  const [boards, setBoards] = useState<Slot>({ data: null, error: null, gen: 0 });
  const [slots, setSlots] = useState<Record<string, Slot>>({});
  const [gen, setGen] = useState(0);
  const [blocked, setBlocked] = useState<Block | null>(() => shutWhy(owner, "reports"));
  const [pulled, setPulled] = useState(false);
  const live = useRef(true);
  const seen = useRef(slots);
  seen.current = slots;
  const sayRef = useRef(say);
  sayRef.current = say;
  const asked = useRef(new Set<string>());
  const dirty = useRef(false);
  const first = useRef(true);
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
  /** รายชื่อบอร์ดของตัวเลือก — ล้มแล้วมีรายการเดิม = ใช้ของเดิมต่อ */
  const loadBoards = useCallback(async () => {
    try {
      const l = (await kanbanApi.boards({ tenantId, systemId: sys })) as ApiBoard[];
      if (live.current) setBoards({ data: l, error: null, gen: 0 });
    } catch (e) {
      if (live.current && !fail(e)) setBoards((old) => (old.data ? old : { data: null, error: e, gen: 0 }));
    }
  }, [tenantId, sys, fail]);
  const fetchSlot = useCallback(
    async (t: ReportTab, b: string | null, g: number) => {
      const k = keyOf(t, b);
      const mark = `${k}#${g}`;
      if (asked.current.has(mark)) return;
      asked.current.add(mark);
      const at = { tenantId, systemId: sys };
      try {
        const data = await (t === "open" ? reportsApi.open(at) : t === "overdue" ? reportsApi.overdue(at, b) : t === "workload" ? reportsApi.workload(at, b) : t === "throughput" ? reportsApi.throughput(at, b, WEEKS) : reportsApi.aging(at, b));
        if (live.current) setSlots((s) => ({ ...s, [k]: { data, error: null, gen: g } }));
      } catch (e) {
        if (!live.current || fail(e)) return;
        // ตัวเลขเดิมยังอยู่ = เก็บไว้ บอกที่แถบ · ไม่มีของเดิม = จอผิดพลาดพร้อมลองใหม่
        if (seen.current[k]?.data) {
          sayRef.current(kbErrorText(e));
          setSlots((s) => ({ ...s, [k]: { ...s[k]!, gen: g } }));
        } else setSlots((s) => ({ ...s, [k]: { data: null, error: e, gen: g } }));
      }
    },
    [tenantId, sys, fail],
  );
  useEffect(() => {
    if (!blocked) void loadBoards();
  }, [blocked, loadBoards, gen]);
  // เปิดแท็บ/เปลี่ยนบอร์ด: ไม่มีผล หรือผลเป็นรุ่นเก่า = ถาม (ผลเก่ายังอยู่บนจอจนผลใหม่มา)
  const have = slots[keyOf(tab, board)];
  useEffect(() => {
    if (!blocked && (!have || have.gen !== gen)) void fetchSlot(tab, board, gen);
  }, [blocked, tab, board, have, gen, fetchSlot]);
  useEffect(() => {
    if (pulled && (blocked || (have && have.gen === gen))) setPulled(false);
  }, [pulled, blocked, have, gen]);
  // กลับมาจากการ์ดที่เพิ่งบันทึก (เสร็จ/เลื่อนกำหนด/มอบหมาย) = ตัวเลขเปลี่ยนได้ ⇒ โหลดใหม่เงียบ ๆ
  useEffect(() => onChanged("card", null, () => void (dirty.current = true)), []);
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false;
      else if (dirty.current) {
        dirty.current = false;
        setGen((n) => n + 1);
      }
    }, []),
  );

  return {
    scope,
    owner,
    tab,
    setTab,
    board,
    setBoard,
    boards: (boards.data as ApiBoard[] | null) ?? null,
    boardsError: boards.error,
    slot: have ?? null,
    blocked,
    refreshing: pulled,
    /** ลองใหม่เฉพาะแท็บนี้ */
    retry: () => {
      asked.current.clear();
      setSlots((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== keyOf(tab, board))));
    },
    /** ดึงลงโหลดใหม่: ผลเดิมอยู่บนจอจนผลใหม่มา */
    refresh: () => {
      setPulled(true);
      setGen((n) => n + 1);
    },
  };
}
