// ต่อ DealStore เข้ากับ React: โหลดดีล · เบอร์ของผู้ติดต่อหลัก · โน้ตที่พิมพ์ค้าง · แถบข้อความ
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { crmApi, isDenied, loadFail, newKey, openIn, type LoadFail, type Scope } from "./api";
import { emitChanged, onChanged, say } from "./bus";
import { DealStore, type DealData, type DealNotice } from "./dealStore";
import { draftOf, returnNote, takeNote } from "./drafts";
import type { Ask, Extra } from "./moves";
import { useCrmT } from "./strings";
import { moveBar, useBar } from "./useBar";
import { missingOf } from "./wire";

export type DealCtl = ReturnType<typeof useDeal>;

/** `dealId` null = ยังไม่เปิด (แผงของแท็บเล็ต) */
export function useDeal({ dealId, sys, tenantId }: { dealId: string | null; sys: string | null; tenantId: string }) {
  const t = useCrmT();
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const [data, setData] = useState<DealData | null>(null);
  const [error, setError] = useState<LoadFail | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [scope, setScope] = useState<Scope | null>(null);
  const [phone, setPhone] = useState<{ contactId: string; tel: string | null } | null>(null);
  const [rev, setRev] = useState(0); // ช่องโน้ตอ่านค่าใหม่เมื่อถูกหยิบไปส่ง/คืนกลับมา
  const storeRef = useRef<DealStore | null>(null);
  const { bar, show, close, clear } = useBar(() => storeRef.current?.commitTick());
  const tRef = useRef(t);
  tRef.current = t;

  const store = useMemo(() => {
    if (!dealId) return null;
    let at: string | null = sys;
    const sc = (): Scope => ({ tenantId, systemId: at! });
    const st: DealStore = new DealStore({
      open: async () => {
        const r = await openIn(tenantId, at, (s) => crmApi.deal(s, dealId));
        at = r.systemId;
        return r.value;
      },
      send: (id, body, key) => crmApi.move(sc(), id, body, key),
      complete: (id, key) => crmApi.complete(sc(), id, key),
      note: (text, key) => crmApi.note(sc(), dealId, text, key),
      missingOf,
      isDenied,
      newKey,
      nowMs: () => Date.now(),
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      onData: (d) => {
        setData(d);
        setScope((s) => (s?.systemId === at ? s : sc()));
      },
      onNotice: (n: DealNotice) => {
        const tr = tRef.current;
        if (n.kind === "ticked") return show({ text: tr("ticked"), undo: () => st.untick() });
        st.commitTick(); // แถบถูกแทน ⇒ งานที่ติ๊กไว้ส่งจริงเดี๋ยวนี้
        if (n.kind === "noted") return show({ text: tr("noted") });
        if (n.kind === "cannot") return show({ text: tr(n.what === "tick" ? "cannotTick" : "cannotNote"), bad: true });
        show(moveBar(n, tr, (op) => st.moves.undo(op)));
      },
      onAsk: (a) => {
        if (a.need) close(); // ย้ายไม่สำเร็จ: แถบ "ย้ายไป … แล้ว" ไม่จริงแล้ว
        setAsk(a);
      },
      onLoadError: (e) => setError(e === null ? null : loadFail(e)),
      onWritten: () => emitChanged("deal", tenantId),
      onLate: (what, title) => say({ owner, text: tRef.current(what === "tick" ? "lateTick" : "lateNote", { title }), bad: true }),
    });
    return st;
  }, [dealId, sys, tenantId, owner, show, close]);
  storeRef.current = store;

  useEffect(() => {
    setData(null);
    setError(null);
    setAsk(null);
    setPhone(null);
    clear();
    if (!store) return;
    store.live.alive = true;
    void store.live.load();
    const off = onChanged("deals", tenantId, () => void store.live.load(true));
    return () => {
      off();
      store.commitTick(); // ออกจากดีลระหว่างแถบย้อนกลับยังนับอยู่ = ส่งเลย
      store.live.alive = false;
    };
  }, [store, tenantId, clear]);

  // กลับเข้าจอ/กลับจากแอปอื่น = ดึงใหม่ · ออกจากจอ/แอปไปเบื้องหลัง = ส่งงานที่ติ๊กไว้ทันที
  const seen = useRef<DealStore | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!store) return;
      if (seen.current === store) void store.live.load(true); // ครั้งแรกโหลดจาก effect ข้างบนแล้ว
      seen.current = store;
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void store.live.load(true);
        else store.commitTick();
      });
      return () => {
        sub.remove();
        store.commitTick();
      };
    }, [store]),
  );

  // เบอร์ของผู้ติดต่อหลัก — มาทีหลังได้ · อ่านไม่ได้/ถูกปิดตามสิทธิ์ = ไม่มีปุ่มโทร
  const contactId = data?.deal.contact.id ?? null;
  useEffect(() => {
    if (!scope || !contactId) return;
    let on = true;
    crmApi
      .phone(scope, contactId)
      .then((tel) => on && setPhone({ contactId, tel }))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [scope, contactId]);

  const draft = draftOf(owner, dealId ?? "");
  return {
    data: data && data.deal.id === dealId ? data : null,
    error,
    scope,
    phone: phone && phone.contactId === contactId ? phone.tel : null,
    bar,
    closeBar: close,
    undo: () => {
      const u = bar?.undo;
      clear();
      u?.();
    },
    warn: useCallback((text: string) => show({ text, bad: true }), [show]),
    retry: useCallback(() => void store?.live.load(), [store]),
    reload: useCallback(() => store?.live.load() ?? Promise.resolve(), [store]),
    move: useCallback((to: string) => store?.move(to), [store]),
    tick: useCallback((id: string) => store?.tick(id), [store]),
    ask,
    closeAsk: useCallback(() => setAsk(null), []),
    confirm: useCallback((a: Ask, extra: Extra, key: string) => store!.moves.confirm(a, extra, key), [store]),
    rev,
    noteText: () => draft.text,
    setNote: (x: string) => {
      draft.text = x;
    },
    sendNote: async () => {
      const sent = takeNote(draft, newKey);
      if (!sent || !store) return;
      setRev((n) => n + 1);
      await store.note(sent.text, sent.key).catch((e: unknown) => returnNote(draft, sent, e));
      setRev((n) => n + 1);
    },
  };
}
