// ต่อรายงานเข้ากับ React (K7b · N25) — โหลดทีละแท็บเมื่อเปิดแท็บ · จำผลต่อ (แท็บ × บอร์ด) · ตัวเลขคิดที่เซิร์ฟเวอร์
//   ดึงโหลดใหม่/กลับจากการ์ดที่แก้ไข = โหลดใหม่เงียบ ๆ โดยเก็บผลเดิมไว้บนจอจนผลใหม่มา · ล้มแล้วตัวเลขเดิมยังอยู่ + บอกที่แถบ
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { kanbanApi, kbErrorText, reportsApi, type Scope } from "./api";
import { onChanged } from "./bus";
import { blockOf, shutBy, shutWhy, type Block } from "./gate";
import { WEEKS, type ReportTab } from "./reports";
import { ReportsStore } from "./reportsStore";
import type { ApiBoard } from "./wire";

type BoardsSlot = { data: unknown | null; error: unknown | null };

export function useReports({ tenantId, sys, say }: { tenantId: string; sys: string; /** แถบข้อผิดพลาดของจอ */ say: (text: string) => void }) {
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const scope: Scope = { tenantId, systemId: sys };
  const [tab, setTab] = useState<ReportTab>("workload");
  const [board, setBoard] = useState<string | null>(null);
  const [boards, setBoards] = useState<BoardsSlot>({ data: null, error: null });
  const [, redraw] = useState(0);
  const [blocked, setBlocked] = useState<Block | null>(() => shutWhy(owner, "reports"));
  const [pulled, setPulled] = useState(false);
  const live = useRef(true);
  const sayRef = useRef(say);
  sayRef.current = say;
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
  const [store] = useState(
    () =>
      new ReportsStore({
        load: (t, b) => {
          const at = { tenantId, systemId: sys };
          return t === "open" ? reportsApi.open(at) : t === "overdue" ? reportsApi.overdue(at, b) : t === "workload" ? reportsApi.workload(at, b) : t === "throughput" ? reportsApi.throughput(at, b, WEEKS) : reportsApi.aging(at, b);
        },
        blocked: fail,
        say: (e) => sayRef.current(kbErrorText(e)),
        onChange: () => redraw((n) => n + 1),
      }),
  );
  useEffect(() => {
    store.start();
    return () => store.dispose();
  }, [store]);
  /** รายชื่อบอร์ดของตัวเลือก — ล้มแล้วมีรายการเดิม = ใช้ของเดิมต่อ */
  const loadBoards = useCallback(async () => {
    try {
      const l = (await kanbanApi.boards({ tenantId, systemId: sys })) as ApiBoard[];
      if (live.current) setBoards({ data: l, error: null });
    } catch (e) {
      if (live.current && !fail(e)) setBoards((old) => (old.data ? old : { data: null, error: e }));
    }
  }, [tenantId, sys, fail]);
  const gen = store.gen;
  useEffect(() => {
    if (!blocked) void loadBoards();
  }, [blocked, loadBoards, gen]);
  // เปิดแท็บ/เปลี่ยนบอร์ด: ไม่มีผล หรือผลเป็นรุ่นเก่า = ถาม (ผลเก่ายังอยู่บนจอจนผลใหม่มา)
  const have = store.slotOf(tab, board);
  useEffect(() => {
    if (!blocked) void store.ask(tab, board);
  }, [blocked, tab, board, have, gen, store]);
  useEffect(() => {
    if (pulled && (blocked || (have && have.gen === gen))) setPulled(false);
  }, [pulled, blocked, have, gen]);
  // การ์ดบันทึกที่เซิร์ฟเวอร์ (เสร็จ/เลื่อนกำหนด/มอบหมาย) = ตัวเลขเปลี่ยนได้ ⇒ จออยู่ข้างหน้าโหลดใหม่ทันที · อยู่ข้างหลังจำไว้โหลดตอนกลับมา
  useEffect(() => {
    const offs = [onChanged("card", null, () => store.changed()), onChanged("shelf", null, () => store.changed())]; // เก็บ/กู้ทั้งบอร์ดเปลี่ยนทุกตัวเลขและรายชื่อบอร์ด
    return () => offs.forEach((off) => off());
  }, [store]);
  useFocusEffect(
    useCallback(() => {
      store.setFocused(true);
      return () => store.setFocused(false);
    }, [store]),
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
    /** เซิร์ฟเวอร์เคยตอบรายงานให้คนนี้แล้ว = มีสิทธิ์ดูรายงาน (แท็บ "ค้าง" มาจากรายชื่อบอร์ด ไม่ได้พิสูจน์) */
    allowed: !blocked && Object.entries(store.slots).some(([k, x]) => !k.startsWith("open|") && x.data !== null),
    /** ลองใหม่เฉพาะแท็บนี้ */
    retry: () => store.retry(tab, board),
    /** ดึงลงโหลดใหม่: ผลเดิมอยู่บนจอจนผลใหม่มา */
    refresh: () => {
      setPulled(true);
      store.bump();
    },
  };
}
