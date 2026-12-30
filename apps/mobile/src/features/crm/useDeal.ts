// ต่อ DealStore เข้ากับ React: โหลดดีล · โน้ตที่พิมพ์ค้าง · แถบข้อความ
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { useFront, useLeave } from "./useFront";
import { crmApi, isDenied, loadFail, newKey, openIn, whyOf, type LoadFail, type Scope, type Why } from "./api";
import { emitChanged, onChanged, say } from "./bus";
import { saveLinesFlow, withApproval } from "./dealAct";
import { dealGo } from "./dealCmd";
import { isBoss } from "./dealMenu";
import { viewerOf } from "./approvals";
import { DOC_BODY, type DocKind, type LinesGo } from "./dealMoney";
import { DealStore, type DealData, type DealNotice, type Forecast } from "./dealStore";
import { draftOf, sendDraft, takeNote } from "./drafts";
import { askOwner, learnDeal, runAct, type Target } from "./entityAct";
import type { Ask, Extra } from "./moves";
import { useCrmT } from "./strings";
import { lateMoveText, moveBar, useBar } from "./useBar";
import { missingOf } from "./wire";

/** แผ่นของดีล (DealSheets · LinesSheet) — เปิดได้ทีละแผ่น */
export type DealSheetKind = "menu" | "edit" | "owner" | "forecast" | "pipeline" | "reopen" | "delete" | "quote" | "invoice" | "lines";
const sleep = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export type DealCtl = ReturnType<typeof useDeal>;

/** `dealId` null = ยังไม่เปิด (แผงของแท็บเล็ต) */
export function useDeal({ dealId, sys, tenantId, onGone }: { dealId: string | null; sys: string | null; tenantId: string; /** ดีลถูกลบ/โอนจนมองไม่เห็น ⇒ ปิดจอ/แผง */ onGone: () => void }) {
  const t = useCrmT();
  const { user, tenants } = useAuth();
  const role = tenants.find((x) => x.tenantId === tenantId)?.role;
  const boss = isBoss(role);
  const viewer = useMemo(() => viewerOf(user?.id, role), [user?.id, role]);
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const [data, setData] = useState<DealData | null>(null);
  const [error, setError] = useState<LoadFail | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [scope, setScope] = useState<Scope | null>(null);
  const [sheet, setSheet] = useState<DealSheetKind | null>(null);
  /** โน้ตที่ส่งสำเร็จแล้วกี่ใบ (แถบเวลาโหลดใหม่ตามนี้) */
  const [noted, setNoted] = useState(0);
  const [rev, setRev] = useState(0); // ช่องโน้ตอ่านค่าใหม่เมื่อถูกหยิบไปส่ง/คืนกลับมา
  const storeRef = useRef<DealStore | null>(null);
  const { bar, show, close, clear } = useBar(() => storeRef.current?.commitTick());
  const tRef = useRef(t);
  tRef.current = t;
  const front = useFront();
  const leave = useLeave(onGone, front);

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
      sleep,
      onLoaded: (v) => learnDeal({ who: owner, kind: "deal", id: dealId }, v.deal.docs.map((x) => x.type), v.deal.approvals ? undefined : v.deal.ownerId),
      onData: (d) => {
        setData(d);
        setScope((s) => (s?.systemId === at ? s : sc()));
      },
      onNotice: (n: DealNotice) => {
        const tr = tRef.current;
        if (n.kind === "ticked") return show({ text: tr("ticked"), undo: () => st.untick() });
        st.commitTick(); // แถบถูกแทน ⇒ งานที่ติ๊กไว้ส่งจริงเดี๋ยวนี้
        if (n.kind === "noted") return show({ text: tr(n.already ? "notedBefore" : "noted") });
        if (n.kind === "cannot") return show({ text: tr(n.what === "tick" ? "cannotTick" : "cannotNote"), bad: true });
        show(moveBar(n, tr, (op) => st.moves.undo(op)));
      },
      onAsk: (a) => {
        if (a.need) close(); // ย้ายไม่สำเร็จ: แถบ "ย้ายไป … แล้ว" ไม่จริงแล้ว
        setAsk(a);
      },
      onLoadError: (e) => setError(e === null ? null : loadFail(e)),
      onWritten: () => emitChanged("deal", tenantId),
      hidden: () => !front.current,
      onLate: (what, title, unsure) => say({ owner, text: tRef.current(what === "tick" ? (unsure ? "lateTickUnsure" : "lateTick") : unsure ? "lateNoteUnsure" : "lateNote", { title }), bad: true }),
      onLateMove: (m) => {
        emitChanged("deal", tenantId); // จอดีลต้องแสดงขั้นจริง (ไม่ได้คำตอบ = อาจย้ายไปแล้วก็ได้)
        say({ owner, text: lateMoveText(m, tRef.current), bad: true });
      },
      onGone: (title, by) => {
        setData(null);
        setAsk(null);
        setSheet(null);
        clear();
        emitChanged("deal", tenantId); // การ์ดหายจากจอดีล
        say({ owner, text: tRef.current(by === "deleted" ? "dealDeleted" : by === "moved" ? "dealHanded" : "dealGone", { title }), bad: !by, leaving: true });
        leave();
      },
    });
    return st;
  }, [dealId, sys, tenantId, owner, show, close, clear, front, leave]);
  storeRef.current = store;
  /** ใบที่ต้องโหลดเมื่อจอได้โฟกัส (เคยเปิดแล้ว หรือพลาดข่าวการแก้ไขระหว่างถูกบัง) */
  const seen = useRef<DealStore | null>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    setAsk(null);
    setSheet(null);
    clear();
    if (!store) return;
    store.live.alive = true;
    void store.live.load();
    const off = onChanged(["deals", "tasks", "today"], tenantId, () => void (front.current ? store.live.load(true) : (seen.current = store)));
    return () => {
      off();
      store.commitTick(); // ออกจากดีลระหว่างแถบย้อนกลับยังนับอยู่ = ส่งเลย
      store.live.alive = false;
    };
  }, [store, tenantId, clear, front]);

  // กลับเข้าจอ/กลับจากแอปอื่น = ดึงใหม่ · ออกจากจอ/แอปไปเบื้องหลัง = ส่งงานที่ติ๊กไว้ทันที แล้วเก็บแถบ "ย้อนกลับ" (ย้อนไม่ได้แล้ว)
  useFocusEffect(
    useCallback(() => {
      if (!store) return;
      if (seen.current === store) void store.live.load(true); // ครั้งแรกโหลดจาก effect ข้างบนแล้ว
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

  const draft = draftOf(owner, dealId ?? "");
  // ── แผ่นของดีล: ใบ/ระบบจับไว้ตอนกด · รหัสกันซ้ำคงเดิมเมื่อยังไม่รู้ผล (entityAct.ts) ──
  const did = dealId ?? "";
  const ownerNow = data?.deal.ownerId ?? null;
  const act = useCallback(
    async (name: string, body: unknown, go: (s: Scope, key: string) => Promise<unknown>, load: "all" | "none" = "all"): Promise<Why | null> => {
      if (!store || !scope) return { text: tRef.current("failed"), unsure: false };
      const at: Target = { who: owner, kind: "deal", id: did };
      return runAct(store, at, name, body, (key) => go(scope, key), { load }, sleep);
    },
    [store, scope, owner, did],
  );
  return {
    data: data && data.deal.id === dealId ? data : null,
    error,
    scope,
    bar,
    closeBar: close,
    undo: () => {
      const u = bar?.undo;
      clear();
      u?.();
    },
    id: dealId,
    who: owner,
    store,
    /** เจ้าของร้าน/ผู้จัดการ */
    boss,
    /** คนที่เปิดดู (คำขอโอน — approvals.ts) */
    viewer,
    sheet,
    setSheet,
    close: useCallback(() => setSheet(null), []),
    noted,
    /** op deals.update */
    edit: useCallback((body: { title?: string; valueSatang?: number; expectedCloseAt?: string | null }) => act("edit", body, (s, k) => crmApi.updateDeal(s, did, body, k)), [act, did]),
    setForecast: useCallback((v: Forecast) => act("forecast", v, (s, k) => crmApi.updateDeal(s, did, { forecastCategory: v }, k)), [act, did]),
    /** op deals.reassign — โอนแล้วตัวเองมองไม่เห็น = โหลดซ้ำได้ 404 แล้วปิดเอง */
    assign: useCallback(
      async (userId: string) => {
        askOwner({ who: owner, kind: "deal", id: did }, ownerNow);
        store?.expect("moved");
        const r = await withApproval((watch) => act("owner", userId, (s, k) => watch(() => dealGo.assign(did, userId)(s, k))));
        if (r.asked || (r.why && !r.why.unsure)) store?.expect(null);
        return r;
      },
      [act, did, owner, ownerNow, store],
    ),
    /** op deals.pipeline.set */
    movePipeline: useCallback((pipelineId: string) => act("pipeline", pipelineId, (s, k) => crmApi.setPipeline(s, did, pipelineId, k)), [act, did]),
    /** op deals.reopen */
    reopen: useCallback((body: { stageId: string; reason: string }) => act("reopen", body, dealGo.reopen(did, body)), [act, did]),
    /** op deals.delete — สำเร็จ = ปิดจอ/แผงเอง (ข้อความขึ้นที่จอถัดไป) */
    remove: useCallback(
      async (reason: string) => {
        store?.commitTick();
        store?.expect("deleted"); // คำตอบหายแล้วโหลดไม่พบ = ลบสำเร็จ ไม่ใช่ "คนอื่นลบ"
        const r = await act("delete", reason, dealGo.remove(did, reason), "none");
        const why = store ? store.settleDelete(r) : r;
        if (!why && store?.live.alive) {
          store.removed();
          setData(null);
          setSheet(null);
          clear();
          leave();
        }
        return why;
      },
      [act, did, store, clear, leave],
    ),
    /** op deals.quote / deals.invoice — เนื้อคงที่ (DOC_BODY) */
    issue: useCallback(
      async (doc: DocKind) => {
        let created = true;
        const why = await act(doc, DOC_BODY[doc], async (s, k) => {
          const r = await dealGo.issue(did, doc)(s, k);
          created = r?.created !== false;
        });
        return { why, created };
      },
      [act, did],
    ),
    /** op deals.lines.set — กันทับด้วยรุ่นที่เห็นตอนเปิดแผ่น (`base.rev`) · เซิร์ฟเวอร์รุ่นก่อน = อ่านของจริงก่อนแล้วค่อยแทนที่ทั้งชุด · รับเฉพาะใบผ่านด่านจาก saveStep (dealMoney.ts) */
    saveLines: useCallback(
      async ({ mine, base, tried, sure }: LinesGo) => {
        if (!scope) return { why: { text: tRef.current("failed"), unsure: false }, asked: false, now: null };
        const r = await saveLinesFlow({
          base,
          mine,
          tried,
          read: () => crmApi.dealNow(scope, did),
          write: (expected) => withApproval((watch) => act("lines", expected === undefined ? mine : { mine, expected }, (s, k) => watch(() => crmApi.setLines(s, did, expected === undefined ? mine : { ...mine, expected }, k)))),
          whyRead: whyOf,
          clash: tRef.current(tried ? "itemsClashTried" : "itemsClash"),
          sure,
          say: (k) => tRef.current(k),
        });
        if (r.now || (!r.why && !r.asked)) void store?.live.load(true); // จอข้างหลังต้องเป็นของจริง (ทำไปแล้ว/คนอื่นแก้)
        return r;
      },
      [act, did, scope, store],
    ),
    say: useCallback(
      (text: string, bad: boolean) => {
        storeRef.current?.commitTick(); // แถบย้อนกลับถูกแทน
        show({ text, bad });
      },
      [show],
    ),
    retry: useCallback(() => {
      setError(null); // กลับไปเป็น "กำลังโหลด" ทันที
      void store?.live.load();
    }, [store]),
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
      const r = await sendDraft(draft, sent, {
        // op activities.list — โน้ตของเราเองในดีลนี้ ใหม่สุดก่อน
        mine: async () => (scope ? (await crmApi.activities(scope, { dealId: did, type: "NOTE", scope: "mine" })).items : []),
        send: () => store.note(sent.text, sent.key),
        now: Date.now,
      });
      if (r === "already") store.notedBefore();
      if (r !== "back") setNoted((n) => n + 1);
      setRev((n) => n + 1);
    },
  };
}
