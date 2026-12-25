// ต่อ EntityStore เข้ากับ React สำหรับจอรายตัว (ลูกค้า · บริษัท): โหลด · เขียนแล้วโหลดเท่าที่จำเป็น · แถบข้อความ · คำสั่งเขียนแบบมีรหัสกันซ้ำ
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { crmErrorText, keyed, loadFail, openIn, type LoadFail, type Scope } from "./api";
import { emitChanged, emitRow, onChanged, say, type RowNews } from "./bus";
import { EntityStore, type After, type Part } from "./entityStore";
import { sendKeyed } from "./net";
import { useCrmT, type CrmKey } from "./strings";
import { useBar } from "./useBar";
import { useFront, useLeave } from "./useFront";

export type EntityCtl<T> = ReturnType<typeof useEntity<T>>;
type Opts<T> = {
  id: string | null;
  sys: string | null;
  tenantId: string;
  /** คน+ร้าน (คีย์ข้อความข้ามจอ) */
  who: string;
  open(scope: Scope, id: string, part: Part, prev: T | null): Promise<T>;
  titleOf(d: T): string;
  /** แถวเดียวกันในรายการลูกค้า */
  kind: RowNews["kind"];
  rowOf(d: T): object;
  goneText: CrmKey;
  /** มองไม่เห็นแล้ว ⇒ ปิดจอ/แผง */
  onGone(): void;
};
/** `people` = จอวันนี้/จออื่นที่แสดงลูกค้าคนนี้ต้องโหลดใหม่ (ชื่อ สถานะ ผู้ดูแล) */
export type ActOpts<T, R> = After<T, R> & { people?: boolean };

export function useEntity<T>(o: Opts<T>) {
  const t = useCrmT();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<LoadFail | null>(null);
  const [scope, setScope] = useState<Scope | null>(null);
  const { bar, show, close, clear } = useBar();
  const tRef = useRef(t);
  tRef.current = t;
  const front = useFront();
  const leave = useLeave(o.onGone, front);
  const optsRef = useRef(o);
  optsRef.current = o;

  const store = useMemo(() => {
    if (!o.id) return null;
    const { id, kind } = o as Opts<T> & { id: string };
    let at: string | null = o.sys;
    const st: EntityStore<T> = new EntityStore<T>({
      open: async (part, prev) => {
        const r = await openIn(o.tenantId, at, (s) => optsRef.current.open(s, id, part, prev));
        at = r.systemId;
        return r.value;
      },
      titleOf: (d) => optsRef.current.titleOf(d),
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      onData: (d) => {
        setData(d);
        setScope((s) => (s?.systemId === at ? s : { tenantId: o.tenantId, systemId: at! }));
        emitRow(o.tenantId, { kind, id, row: optsRef.current.rowOf(d) });
      },
      onLoadError: (e) => setError(e === null ? null : loadFail(e)),
      onQuietFail: (e) => show({ text: crmErrorText(e), bad: true }),
      onGone: (title) => {
        setData(null);
        clear();
        emitRow(o.tenantId, { kind, id, row: null }); // รายการลูกค้าต้องไม่มีของที่มองไม่เห็นแล้ว
        emitChanged("contact", o.tenantId);
        say({ owner: o.who, text: tRef.current(optsRef.current.goneText, { title }), bad: true, leaving: true });
        leave();
      },
    });
    return st;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- o.* อ่านผ่าน optsRef · เปลี่ยนเฉพาะเมื่อเปลี่ยนใบ/ร้าน/ระบบ
  }, [o.id, o.sys, o.tenantId, o.who, show, clear, leave]);

  useEffect(() => {
    setData(null);
    setError(null);
    clear();
    if (!store) return;
    store.live.alive = true;
    void store.live.load();
    return () => {
      store.live.alive = false;
    };
  }, [store, clear]);

  const seen = useRef<EntityStore<T> | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!store) return;
      if (seen.current === store) void store.live.load(true);
      seen.current = store;
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void store.live.load(true);
      });
      return () => sub.remove();
    }, [store]),
  );
  // บันทึกสาย/เพิ่มงาน/ติ๊กงานขณะจอนี้เปิดอยู่ ⇒ งานและความเคลื่อนไหวต้องใหม่ (ถูกบังอยู่ = โหลดเองตอนกลับมา)
  const { tenantId } = o;
  useEffect(() => (store ? onChanged(["tasks", "today", "deal"], tenantId, () => void (front.current && store.live.load(true))) : undefined), [store, tenantId, front]);

  /** คำสั่งเขียนหนึ่งตัว · คืนข้อความผิดพลาด (null = สำเร็จ) · รหัสกันซ้ำคงเดิมเมื่อยังไม่รู้ผล */
  const act = useCallback(
    async <R,>(name: string, body: unknown, fn: (scope: Scope, key: string) => Promise<R>, after: ActOpts<T, R> = { load: "all" }): Promise<string | null> => {
      if (!store || !scope) return tRef.current("failed");
      const o2 = optsRef.current;
      const sent = { who: o2.who, kind: o2.kind, id: o2.id, name, body };
      try {
        await keyed(sent, (key) => store.write(() => sendKeyed(() => fn(scope, key), (ms) => new Promise((ok) => setTimeout(ok, ms))), after));
        if (after.people) emitChanged("contact", o2.tenantId);
        return null;
      } catch (e) {
        return crmErrorText(e);
      }
    },
    [store, scope],
  );

  return {
    id: o.id,
    who: o.who,
    data,
    error,
    scope,
    store,
    act,
    bar,
    closeBar: close,
    say: useCallback((text: string, bad = false) => show({ text, bad }), [show]),
    retry: useCallback(() => {
      setError(null);
      void store?.live.load();
    }, [store]),
    reload: useCallback(() => store?.live.load() ?? Promise.resolve(), [store]),
  };
}
