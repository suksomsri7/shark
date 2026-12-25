// ต่อ EntityStore เข้ากับ React สำหรับจอรายตัว (ลูกค้า · บริษัท): โหลด · เขียนแล้วโหลดใหม่ · แถบข้อความ · คำสั่งเขียนแบบมีรหัสกันซ้ำ
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { crmErrorText, loadFail, newKey, openIn, type LoadFail, type Scope } from "./api";
import { emitChanged, say } from "./bus";
import { EntityStore } from "./entityStore";
import { attempt, sendKeyed } from "./net";
import { useCrmT, type CrmKey } from "./strings";
import { useBar } from "./useBar";

export type EntityCtl<T> = ReturnType<typeof useEntity<T>>;
type Opts<T> = {
  id: string | null;
  sys: string | null;
  tenantId: string;
  /** คน+ร้าน (คีย์ข้อความข้ามจอ) */
  who: string;
  open(scope: Scope, id: string): Promise<T>;
  titleOf(d: T): string;
  goneText: CrmKey;
  /** มองไม่เห็นแล้ว ⇒ ปิดจอ/แผง */
  onGone(): void;
};

export function useEntity<T>(o: Opts<T>) {
  const t = useCrmT();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<LoadFail | null>(null);
  const [scope, setScope] = useState<Scope | null>(null);
  const { bar, show, close, clear } = useBar();
  const tRef = useRef(t);
  tRef.current = t;
  const goneRef = useRef(o.onGone);
  goneRef.current = o.onGone;
  const tries = useRef(attempt(newKey)).current;
  const optsRef = useRef(o);
  optsRef.current = o;

  const store = useMemo(() => {
    if (!o.id) return null;
    const id = o.id;
    let at: string | null = o.sys;
    const st: EntityStore<T> = new EntityStore<T>({
      open: async () => {
        const r = await openIn(o.tenantId, at, (s) => optsRef.current.open(s, id));
        at = r.systemId;
        return r.value;
      },
      titleOf: (d) => optsRef.current.titleOf(d),
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      onData: (d) => {
        setData(d);
        setScope((s) => (s?.systemId === at ? s : { tenantId: o.tenantId, systemId: at! }));
      },
      onLoadError: (e) => setError(e === null ? null : loadFail(e)),
      onQuietFail: (e) => show({ text: crmErrorText(e), bad: true }),
      onGone: (title) => {
        setData(null);
        clear();
        emitChanged("contact", o.tenantId); // รายการลูกค้าต้องไม่มีของที่มองไม่เห็นแล้ว
        say({ owner: o.who, text: tRef.current(optsRef.current.goneText, { title }), bad: true });
        goneRef.current();
      },
    });
    return st;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- o.* อ่านผ่าน optsRef · เปลี่ยนเฉพาะเมื่อเปลี่ยนใบ/ร้าน/ระบบ
  }, [o.id, o.sys, o.tenantId, o.who, show, clear]);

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

  /** คำสั่งเขียนหนึ่งตัว · คืนข้อความผิดพลาด (null = สำเร็จ) · รหัสกันซ้ำคงเดิมเมื่อยังไม่รู้ผล */
  const act = useCallback(
    async (name: string, body: unknown, fn: (scope: Scope, key: string) => Promise<unknown>): Promise<string | null> => {
      if (!store || !scope) return tRef.current("failed");
      const key = tries.keyFor({ name, body });
      try {
        await store.write(() => sendKeyed(() => fn(scope, key), (ms) => new Promise((ok) => setTimeout(ok, ms))));
        tries.settled();
        emitChanged("contact", optsRef.current.tenantId);
        return null;
      } catch (e) {
        tries.settled(e);
        return crmErrorText(e);
      }
    },
    [store, scope, tries],
  );

  return {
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
