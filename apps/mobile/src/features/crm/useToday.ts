// ต่อ TodayStore เข้ากับ React: โหลด · เบอร์ของลูกค้าที่งานผูกอยู่ · แถบย้อนกลับ · โทร
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Linking } from "react-native";
import { useFocusEffect } from "expo-router";
import { crmApi, isDenied, loadFail, newKey, type Home, type LoadFail } from "./api";
import { emitChanged, onChanged, say } from "./bus";
import { dialOut } from "./callStore";
import { statusOf } from "./net";
import { useCrmT } from "./strings";
import { publishCount } from "./todayCount";
import { TodayStore, type TodayData, type TodayNotice } from "./todayStore";
import { useBar } from "./useBar";
import { crmErrorText } from "./api";

export type TodayCtl = ReturnType<typeof useToday>;
const MAX_PHONES = 24;

/** `who` = คน+ร้าน (คีย์ข้อความข้ามจอ/เลขบนแท็บ) */
export function useToday(home: Home | null, tenantId: string, who: string) {
  const t = useCrmT();
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState<LoadFail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [phones, setPhones] = useState<Record<string, string | null>>({});
  const storeRef = useRef<TodayStore | null>(null);
  const { bar, show, close, clear } = useBar(() => storeRef.current?.commitTick());
  const tRef = useRef(t);
  tRef.current = t;
  const scope = home?.scope ?? null;
  const me = home?.me ?? null;

  const store = useMemo(() => {
    if (!scope) return null;
    const st: TodayStore = new TodayStore({
      open: async () => {
        const [o, d, leads] = await Promise.all([crmApi.todayTasks(scope, "overdue"), crmApi.todayTasks(scope, "today"), me ? crmApi.newLeads(scope, me) : Promise.resolve([])]);
        return { overdue: o.items, today: d.items, moreOverdue: o.more, moreToday: d.more, leads };
      },
      complete: (id, key) => crmApi.complete(scope, id, key),
      isDenied,
      newKey,
      nowMs: () => Math.floor(Date.now() / 60_000) * 60_000,
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      onData: (d) => {
        setData(d);
        publishCount(scope, who, d);
      },
      onNotice: (n: TodayNotice) => {
        const tr = tRef.current;
        if (n.kind === "ticked") return show({ text: tr("ticked"), undo: () => st.untick() });
        st.commitTick(); // แถบถูกแทน ⇒ งานที่ติ๊กไว้ส่งจริงเดี๋ยวนี้
        if (n.kind === "undone") return show({ text: tr("undone") });
        if (n.kind === "cannot") return show({ text: tr("cannotTick"), bad: true });
        show({ text: crmErrorText(n.error), bad: true });
      },
      onLoadError: (e) => setError(e === null ? null : loadFail(e)),
      onWritten: () => emitChanged("today", tenantId),
      onLate: (title) => say({ owner: who, text: tRef.current("lateTick", { title }), bad: true }),
    });
    return st;
  }, [scope, me, tenantId, who, show]);
  storeRef.current = store;

  useEffect(() => {
    setData(null);
    setError(null);
    clear();
    if (!store) return;
    store.live.alive = true;
    void store.live.load();
    const offs = [onChanged("deal", tenantId, () => void store.live.load(true)), onChanged("contact", tenantId, () => void store.live.load(true))];
    return () => {
      offs.forEach((f) => f());
      store.commitTick(); // ออกจากจอระหว่างแถบย้อนกลับยังนับอยู่ = ส่งเลย
      store.live.alive = false;
    };
  }, [store, tenantId, clear]);

  // กลับเข้าจอ/กลับจากแอปอื่น = ดึงใหม่ · ออกจากจอ/แอปไปเบื้องหลังจริง = ส่งงานที่ติ๊กไว้ทันที
  const seen = useRef<TodayStore | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!store) return;
      if (seen.current === store) void store.live.load(true);
      seen.current = store;
      const sub = AppState.addEventListener("change", (s) => {
        if (store.onApp(s)) clear();
      });
      return () => {
        sub.remove();
        if (store.commitTick()) clear();
      };
    }, [store, clear]),
  );

  // เบอร์ของลูกค้าที่งานผูกอยู่ (op contacts.get) — มาทีหลังได้ · อ่านไม่ได้/ถูกปิดตามสิทธิ์ = ไม่มีปุ่มโทร · ไม่เก็บลงเครื่อง
  const asked = useRef(new Set<string>());
  useEffect(() => {
    asked.current = new Set();
    setPhones({});
  }, [scope]);
  const ids = useMemo(() => {
    const all = [...(data?.overdue ?? []), ...(data?.today ?? [])].flatMap((x) => (x.contactId ? [x.contactId] : []));
    return [...new Set(all)].slice(0, MAX_PHONES);
  }, [data]);
  useEffect(() => {
    if (!scope) return;
    let on = true;
    const todo = ids.filter((x) => !asked.current.has(x));
    todo.forEach((x) => asked.current.add(x));
    void (async () => {
      for (const id of todo) {
        if (!on) return;
        try {
          const tel = await crmApi.phone(scope, id);
          if (on) setPhones((p) => ({ ...p, [id]: tel }));
        } catch (e) {
          if (statusOf(e) === 404 || statusOf(e) === 403) {
            if (on) setPhones((p) => ({ ...p, [id]: null }));
          } else asked.current.delete(id); // สะดุด = ถามใหม่ครั้งหน้า
        }
      }
    })();
    return () => {
      on = false;
    };
  }, [ids, scope]);

  const call = useCallback(
    async (contactId: string, dealId: string | null, phone: string) => {
      if (!scope) return;
      const ok = await dialOut((u) => Linking.openURL(u), { tenantId: scope.tenantId, systemId: scope.systemId, contactId, dealId }, phone);
      if (!ok) show({ text: tRef.current("cannotCall"), bad: true });
    },
    [scope, show],
  );

  return {
    data,
    error,
    scope,
    phones,
    bar,
    closeBar: close,
    undo: () => {
      const u = bar?.undo;
      clear();
      u?.();
    },
    warn: useCallback((text: string) => show({ text, bad: true }), [show]),
    say: useCallback((text: string, bad: boolean) => show({ text, bad }), [show]),
    retry: useCallback(() => {
      setError(null);
      void store?.live.load();
    }, [store]),
    refreshing,
    refresh: useCallback(async () => {
      setRefreshing(true);
      await store?.live.load();
      setRefreshing(false);
    }, [store]),
    reload: useCallback((quiet = true) => store?.live.load(quiet) ?? Promise.resolve(), [store]),
    tick: useCallback((id: string) => store?.tick(id), [store]),
    call,
  };
}
