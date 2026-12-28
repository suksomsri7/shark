// มุมมองที่บันทึกไว้ + ตัวกรองของจอรายการ (K7h) — ต่อ BoardViews และ Lookup เข้ากับ React
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { boardViewsApi, kanbanApi, newKey } from "./api";
import { askOf, BoardViews, gapsOf, sameState, STATE_START, stateOf, ViewClashError, ViewGoneError, type BoardView, type ListState, type Narrow, type ViewConfig } from "./boardViews";
import { onChanged } from "./bus";
import { Lookup, type Look } from "./lookup";

type At = { tenantId: string; systemId: string | null; boardId: string };
/** มุมมองที่เลือกอยู่: was = สถานะที่มุมมองหมายถึงตอนเลือก · seen = config ที่ผู้ใช้เห็น (ชนกันแล้วบอกไป = ของล่าสุด) */
type Active = { id: string; was: ListState; seen: ViewConfig };

export function useBoardViews({ tenantId, systemId, boardId, on }: At & { /** บอร์ดเปิดได้แล้ว */ on: boolean }) {
  const [views, setViews] = useState<BoardView[] | null>(null);
  const [state, setState] = useState<ListState>(STATE_START);
  const [active, setActive] = useState<Active | null>(null);
  const store = useMemo(
    () => (systemId ? new BoardViews({ api: boardViewsApi({ tenantId, systemId }, boardId), newKey, sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)), onData: setViews }) : null),
    [tenantId, systemId, boardId],
  );
  useEffect(() => {
    if (!store || !on) return;
    store.setAlive(true);
    const off = onChanged("board", boardId, () => void store.load()); // จอจัดการมุมมอง/ตั้งค่าเพิ่งแก้
    return () => {
      off();
      store.setAlive(false);
    };
  }, [store, on, boardId]);
  useFocusEffect(
    useCallback(() => {
      if (store && on) void store.load();
    }, [store, on]),
  );
  const picked = active && views ? (views.find((v) => v.id === active.id) ?? null) : null;
  // มุมมองที่เลือกอยู่ถูกลบ: ตัวกรองบนจออยู่ต่อ แค่ไม่ผูกกับมุมมองแล้ว
  useEffect(() => {
    if (active && views && !views.some((v) => v.id === active.id)) setActive(null);
  }, [active, views]);
  const use = useCallback((v: BoardView | null) => {
    const was = v ? stateOf(v.config) : STATE_START;
    setActive(v ? { id: v.id, was, seen: v.config } : null);
    setState(was);
  }, []);
  return {
    /** null = อ่านไม่ได้/เซิร์ฟเวอร์ไม่ให้ ⇒ ไม่มีแถวป้ายและปุ่มบันทึก */
    views,
    state,
    setState,
    picked,
    changed: !sameState(state, active?.was ?? STATE_START),
    gaps: picked ? gapsOf(active!.seen) : [],
    use,
    /** op views.create — โยน error ให้แผ่น · สำเร็จ = เลือกมุมมองใหม่ถ้าผู้ใช้ยังไม่ได้เปลี่ยนอะไรต่อ */
    create: async (name: string, team: boolean, config: ViewConfig): Promise<void> => {
      if (!store) return;
      const made = await store.create({ name, team, config });
      setState((now) => {
        if (sameState(now, stateOf(config))) setActive({ id: made.id, was: stateOf(made.config), seen: made.config });
        return now;
      });
    },
    /** op views.update — ชนกัน/ถูกลบ = ไม่ได้เขียน โยนให้จอบอก · กดอีกครั้งหลังบอก = รวมกับของล่าสุด */
    update: async (): Promise<void> => {
      if (!store || !active) return;
      try {
        const done = await store.update(active.id, active.seen, active.was, state);
        const was = stateOf(done.config);
        setActive((a) => (a?.id === done.id ? { id: done.id, was, seen: done.config } : a)); // เปลี่ยนไปมุมมองอื่นระหว่างรอ = ไม่ดึงกลับ
        setState((now) => (sameState(now, state) ? was : now)); // ปรับต่อระหว่างรอ = ของผู้ใช้อยู่
      } catch (e) {
        if (e instanceof ViewClashError) setActive((a) => (a?.id === active.id ? { ...a, seen: e.latest } : a));
        else if (e instanceof ViewGoneError) setActive(null);
        throw e;
      }
    },
  };
}

type Ids = ReadonlySet<string>;
/** การ์ดที่ผ่านตัวกรอง — ถามเซิร์ฟเวอร์ (op boards.table) เพราะจอไม่มีผู้รับผิดชอบครบทุกคนและไม่มีรายละเอียด · `stamp` เปลี่ยน = บอร์ดโหลดใหม่ ถามซ้ำแบบเงียบ
 *  ids null = ยังไม่รู้ผล (ห้ามแสดงรายการที่ยังไม่ได้กรอง) · undefined = ไม่ได้กรอง */
export function useMatching({ tenantId, systemId, boardId, narrow, stamp }: At & { narrow: Narrow; stamp: number }): { ids: Ids | null | undefined; error: unknown; retry: () => void; again: () => void } {
  const ask = askOf(narrow);
  const key = ask ? JSON.stringify(ask) : null;
  const [st, setSt] = useState<Look<string, Ids>>({ q: null, busy: false, result: null, error: null });
  const at = useRef({ tenantId, systemId, boardId });
  at.current = { tenantId, systemId, boardId };
  const [look] = useState(
    () =>
      new Lookup<string, Ids>({
        after: (ms, fn) => {
          const h = setTimeout(fn, ms);
          return () => clearTimeout(h);
        },
        run: (q, stop) => kanbanApi.matching({ tenantId: at.current.tenantId, systemId: at.current.systemId! }, at.current.boardId, JSON.parse(q) as Record<string, string>, stop),
        onState: setSt,
      }),
  );
  useEffect(() => () => look.cancel(), [look]);
  useEffect(() => {
    if (key === null) look.clear();
    else if (systemId) look.ask(key);
  }, [look, key, systemId]);
  const again = useCallback(() => void look.again(), [look]);
  const seen = useRef(stamp);
  useEffect(() => {
    if (seen.current === stamp) return;
    seen.current = stamp;
    again();
  }, [stamp, again]);
  // การ์ดถูกแก้ในแผง/จอการ์ด หรือคำสั่งของจอนี้เองเพิ่งลง (ทำเสร็จ ย้าย มอบหมายหลายใบ)
  useEffect(() => {
    const offs = [onChanged("card", boardId, again), onChanged("board", boardId, again)];
    return () => offs.forEach((off) => off());
  }, [boardId, again]);
  const mine = st.q === key;
  return { ids: key === null ? undefined : mine ? st.result : null, error: key !== null && mine ? st.error : null, retry: () => (key === null ? undefined : look.ask(key)), again };
}
