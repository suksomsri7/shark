// ต่อ TodayStore เข้ากับ React: โหลด · แถบย้อนกลับ — เบอร์ลูกค้าไม่ขอล่วงหน้า (ขอตอนกดโทร · useCall)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { crmApi, failText, isDenied, loadFail, newKey, type Home, type LoadFail } from "./api";
import { emitChanged, onChanged, say } from "./bus";
import { useCrmT } from "./strings";
import { publishCount } from "./todayCount";
import { TodayStore, type TodayData, type TodayNotice } from "./todayStore";
import { useBar } from "./useBar";
import { useFront } from "./useFront";

export type TodayCtl = ReturnType<typeof useToday>;

/** `who` = คน+ร้าน (คีย์ข้อความข้ามจอ/เลขบนแท็บ) */
export function useToday(home: Home | null, tenantId: string, who: string) {
  const t = useCrmT();
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState<LoadFail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const storeRef = useRef<TodayStore | null>(null);
  const { bar, show, close, clear } = useBar(() => storeRef.current?.commitTick());
  const tRef = useRef(t);
  tRef.current = t;
  const front = useFront();
  /** แผงขวาของแท็บเล็ตเปิดทับอยู่ — แถบของจอนี้อยู่ใต้ม่าน */
  const covered = useRef(false);
  const scope = home?.scope ?? null;
  const me = home?.me ?? null;

  const store = useMemo(() => {
    if (!scope) return null;
    const st: TodayStore = new TodayStore({
      open: async () => {
        const [o, d, leads] = await Promise.all([crmApi.todayTasks(scope, "overdue"), crmApi.todayTasks(scope, "today"), me ? crmApi.newLeads(scope, me) : Promise.resolve({ items: [], more: false })]);
        return { overdue: o.items, today: d.items, moreOverdue: o.more, moreToday: d.more, leads: leads.items, moreLeads: leads.more, can: o.can ?? d.can };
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
        show({ text: failText(n.error, n.wrote), bad: true });
      },
      onLoadError: (e) => setError(e === null ? null : loadFail(e)),
      onWritten: () => emitChanged("today", tenantId),
      hidden: () => !front.current || covered.current,
      onLate: (title, unsure) => say({ owner: who, text: tRef.current(unsure ? "lateTaskUnsure" : "lateTask", { title }), bad: true }),
    });
    return st;
  }, [scope, me, tenantId, who, show, front]);
  storeRef.current = store;
  /** ต้องโหลดเมื่อจอได้โฟกัส (เคยเปิดแล้ว หรือพลาดข่าวการแก้ไขระหว่างถูกบัง) */
  const seen = useRef<TodayStore | null>(null);
  /** พลาดข่าวการแก้ไขระหว่างแผงเปิดทับ — โหลดครั้งเดียวตอนแผงปิด */
  const missed = useRef(false);

  useEffect(() => {
    setData(null);
    setError(null);
    clear();
    if (!store) return;
    store.live.alive = true;
    void store.live.load();
    // ถูกจอ/แผงบังอยู่ = ไม่โหลดตามทุกการแก้ (โหลดครั้งเดียวตอนกลับมา)
    const off = onChanged(["deal", "contact", "tasks"], tenantId, () => {
      if (!front.current) seen.current = store;
      else if (covered.current) missed.current = true;
      else void store.live.load(true);
    });
    return () => {
      off();
      store.commitTick(); // ออกจากจอระหว่างแถบย้อนกลับยังนับอยู่ = ส่งเลย
      store.live.alive = false;
    };
  }, [store, tenantId, clear, front]);

  // กลับเข้าจอ/กลับจากแอปอื่น = ดึงใหม่ · ออกจากจอ/แอปไปเบื้องหลังจริง = ส่งงานที่ติ๊กไว้ทันที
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

  return {
    data,
    error,
    scope,
    bar,
    closeBar: close,
    undo: () => {
      const u = bar?.undo;
      clear();
      u?.();
    },
    say: useCallback(
      (text: string, bad: boolean) => {
        storeRef.current?.commitTick(); // แถบย้อนกลับถูกแทน
        show({ text, bad });
      },
      [show],
    ),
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
    /** แผงเปิดทับ/ปิด · เปิดทับ = งานที่ติ๊กไว้ส่งเลย (เหมือนออกจากจอบนโทรศัพท์ — กดย้อนกลับไม่ได้แล้ว) */
    cover: useCallback(
      (on: boolean) => {
        covered.current = on;
        if (on && storeRef.current?.commitTick()) clear();
        if (on || !missed.current) return;
        missed.current = false;
        void storeRef.current?.live.load(true);
      },
      [clear],
    ),
    tick: useCallback((id: string) => store?.tick(id), [store]),
  };
}
