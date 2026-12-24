// สถานะของบอร์ดหนึ่งใบ: โหลด · ย้ายแบบขึ้นจอก่อน (optimistic) · ถอยเมื่อเซิร์ฟเวอร์ปฏิเสธ · ย้อนกลับ · เพิ่มการ์ด
//   `epoch` เพิ่มทุกครั้งที่ข้อมูลเปลี่ยน ⇒ การ์ดรู้ว่าระยะเลื่อนหลบของการลากรอบก่อนใช้ไม่ได้แล้ว (ดู drag.ts)
//   🔴 ระหว่างนิ้วยกการ์ดอยู่ (`busy`) ห้ามเปลี่ยนข้อมูล — ทุกการเปลี่ยนรอใน `later` จนวางเสร็จ
//   คำสั่งย้ายส่งทีละตัวตามลำดับ (`queue`) เพราะตัวถัดไปอ้างเพื่อนบ้านที่ตัวก่อนหน้าเพิ่งย้าย
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/src/api/client";
import { kanbanApi, kanbanSystems, kbErrorText, kbLoadFail, newKey, type KbLoadFail } from "./api";
import { applyMove, indexOfOrigin, locate, reuseCards, type BoardRole, type KbColumn, type Origin } from "./model";
import { useKbT } from "./strings";

export type Bar = { id: number; text: string; bad?: boolean; undo?: { cardId: string; origin: Origin } };
export type BoardData = { name: string; role: BoardRole; columns: KbColumn[]; epoch: number; now: number };

const BAR_MS = 5000;
/** ชื่อคนที่เคยโหลดแล้ว (อยู่ในหน่วยความจำ) — boards.table หนักกว่า boards.get จึงเรียกเฉพาะเมื่อเจอคนที่ยังไม่รู้จัก */
const nameCache = new Map<string, string>();

export function useBoard(boardId: string, sysParam: string | null) {
  const t = useKbT();
  const [data, setData] = useState<BoardData | null>(null);
  const [error, setError] = useState<KbLoadFail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [labelColors, setLabelColors] = useState<Record<string, string>>({});
  const [people, setPeople] = useState<Record<string, string>>(() => Object.fromEntries(nameCache));
  const [systemId, setSystemId] = useState<string | null>(sysParam);
  const [bar, setBar] = useState<Bar | null>(null);

  const dataRef = useRef<BoardData | null>(null);
  const sysRef = useRef<string | null>(sysParam);
  const alive = useRef(true);
  const busy = useRef(false);
  const later = useRef<(() => void)[]>([]);
  const pending = useRef(0);
  const stale = useRef(false);
  const seq = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const put = useCallback((next: BoardData) => {
    dataRef.current = next;
    setData(next);
  }, []);
  const putCols = useCallback(
    (columns: KbColumn[]) => {
      const d = dataRef.current;
      if (d) put({ ...d, columns, epoch: d.epoch + 1 });
    },
    [put],
  );
  const whenIdle = useCallback((fn: () => void) => {
    if (busy.current) later.current.push(fn);
    else if (alive.current) fn();
  }, []);

  // ── แถบข้อความล่างจอ (ย้อนกลับ/ข้อผิดพลาด) หายเองใน 5 วินาที ──
  const barId = useRef(0);
  const show = useCallback((b: Omit<Bar, "id">) => setBar({ ...b, id: ++barId.current }), []);
  useEffect(() => {
    if (!bar) return;
    const h = setTimeout(() => setBar((b) => (b?.id === bar.id ? null : b)), BAR_MS);
    return () => clearTimeout(h);
  }, [bar]);

  /** เปิดบอร์ดด้วยระบบที่รู้ · ไม่รู้ (ลิงก์ตรง) = ไล่ระบบบอร์ดงานของร้านจนเจอ (บอร์ดที่มองไม่เห็น = 404) */
  const open = useCallback(async () => {
    if (sysRef.current) return kanbanApi.board(sysRef.current, boardId);
    let last: unknown = new ApiError(404, "not_found", t("notFound"));
    for (const s of await kanbanSystems()) {
      try {
        const b = await kanbanApi.board(s.id, boardId);
        sysRef.current = s.id;
        setSystemId(s.id);
        return b;
      } catch (e) {
        if (!(e instanceof ApiError) || e.status !== 404) throw e;
        last = e;
      }
    }
    throw last;
  }, [boardId, t]);

  const load = useCallback(async () => {
    const my = ++seq.current;
    try {
      const b = await open();
      if (!alive.current || my !== seq.current) return;
      whenIdle(() => {
        // มีคำสั่งย้ายค้างส่งอยู่ ⇒ ผลที่อ่านมาอาจเก่ากว่าจอ — ทิ้งแล้วโหลดใหม่เมื่อส่งครบ
        if (pending.current > 0) {
          stale.current = true;
          return;
        }
        if (my !== seq.current) return;
        const d = dataRef.current;
        setError(null);
        put({ name: b.name, role: b.role, columns: reuseCards(d?.columns ?? [], b.columns), epoch: (d?.epoch ?? 0) + 1, now: Date.now() });
      });
      // ของประกอบการ์ด (สีป้าย · ชื่อคน) มาทีหลังได้ ไม่บล็อกจอ และพลาดได้ (จุดเทา/ไม่มีอักษรย่อ)
      const sys = sysRef.current!;
      if (b.columns.some((x) => x.cards.some((k) => k.labels.length > 0))) {
        kanbanApi
          .labels(sys, boardId)
          .then((ls) => alive.current && setLabelColors(Object.fromEntries(ls.map((l) => [l.name, l.color]))))
          .catch(() => {});
      }
      if (b.columns.some((x) => x.cards.some((k) => k.assigneeUserId && !nameCache.has(k.assigneeUserId)))) {
        kanbanApi
          .people(sys, boardId)
          .then((ps) => {
            for (const p of ps) nameCache.set(p.userId, p.name);
            if (alive.current) setPeople(Object.fromEntries(nameCache));
          })
          .catch(() => {});
      }
    } catch (e) {
      if (!alive.current || my !== seq.current) return;
      if (dataRef.current) show({ text: kbErrorText(e), bad: true });
      else setError(kbLoadFail(e));
    }
  }, [open, boardId, put, whenIdle, show]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    if (alive.current) setRefreshing(false);
  }, [load]);

  /** นิ้วยกการ์ด = true · วางเสร็จ (จอนิ่งแล้ว) = false แล้วทำสิ่งที่รอไว้ */
  const setBusy = useCallback((on: boolean) => {
    busy.current = on;
    if (on) return;
    const fns = later.current;
    later.current = [];
    if (alive.current) fns.forEach((fn) => fn());
  }, []);

  /** op cards.move — ขึ้นจอทันที แล้วส่งตามคิว · `isUndo` = ย้ายกลับ (ไม่มีปุ่มย้อนซ้อน) */
  const move = useCallback(
    (cardId: string, toColumnId: string, index: number, isUndo = false) => {
      const d = dataRef.current;
      const sys = sysRef.current;
      const from = d ? locate(d.columns, cardId) : null;
      const res = d ? applyMove(d.columns, cardId, toColumnId, index, new Date().toISOString()) : null;
      if (!d || !sys || !from || !res) return;
      const origin: Origin = { columnId: from.columnId, index: from.index, nextId: from.nextId, prevId: from.prevId };
      putCols(res.cols);
      const colName = d.columns.find((x) => x.id === toColumnId)?.name ?? "";
      show(isUndo ? { text: t("undone") } : { text: from.columnId === toColumnId ? t("reordered") : t("moved", { col: colName }), undo: { cardId, origin } });
      const key = newKey();
      pending.current++;
      queue.current = queue.current.then(async () => {
        try {
          await kanbanApi.move(sys, cardId, toColumnId, res.anchors, key);
        } catch (e) {
          stale.current = true; // ถอยใบนี้ใบเดียว (การย้ายอื่นที่ทำต่อยังอยู่) แล้วโหลดของจริงมาทับ
          whenIdle(() => {
            const cur = dataRef.current;
            const now = cur ? locate(cur.columns, cardId) : null;
            if (cur && now?.columnId === toColumnId) {
              const back = applyMove(cur.columns, cardId, origin.columnId, indexOfOrigin(cur.columns, cardId, origin), from.card.completedAt ?? new Date().toISOString());
              if (back) putCols(back.cols);
            }
            show({ text: kbErrorText(e), bad: true });
          });
        } finally {
          pending.current--;
          if (pending.current === 0 && stale.current && alive.current) {
            stale.current = false;
            void load();
          }
        }
      });
    },
    [putCols, show, t, whenIdle, load],
  );

  const undo = useCallback(() => {
    const u = bar?.undo;
    if (!u) return;
    setBar(null);
    whenIdle(() => {
      const d = dataRef.current;
      if (d) move(u.cardId, u.origin.columnId, indexOfOrigin(d.columns, u.cardId, u.origin), true);
    });
  }, [bar, move, whenIdle]);

  /** op cards.create — โยน error ให้แผ่นเพิ่มการ์ดแสดงในแผ่น · `key` เดิมเมื่อกดลองใหม่ด้วยข้อความเดิม */
  const addCard = useCallback(
    async (columnId: string, title: string, key: string) => {
      const sys = sysRef.current;
      if (!sys) return;
      const card = await kanbanApi.create(sys, boardId, columnId, title, key);
      whenIdle(() => {
        const d = dataRef.current;
        if (!d || locate(d.columns, card.id)) return;
        putCols(d.columns.map((x) => (x.id === columnId ? { ...x, cards: [...x.cards, card] } : x)));
        show({ text: t("added", { col: d.columns.find((x) => x.id === columnId)?.name ?? "" }) });
      });
    },
    [boardId, putCols, show, t, whenIdle],
  );

  return { data, error, refreshing, labelColors, people, systemId, bar, closeBar: () => setBar(null), load, refresh, setBusy, move, undo, addCard };
}
