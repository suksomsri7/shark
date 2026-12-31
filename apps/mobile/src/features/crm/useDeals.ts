// ต่อ DealsStore เข้ากับ React: หาระบบ · "ของฉัน/ทั้งทีม" · แถบข้อความ — ตรรกะโหลด/ย้าย/ถอย/ย้อนกลับ อยู่ใน dealsStore.ts + moves.ts
import { useCallback, useEffect, useRef, useState } from "react";
import { crmApi, crmSystems, loadFail, newKey, openIn, type LoadFail, type Scope } from "./api";
import { emitChanged, onChanged, say as tell } from "./bus";
import { memo } from "./remember";
import { DealsStore, type DealsData } from "./dealsStore";
import type { Ask, Extra, MoveNotice } from "./moves";
import { useCrmT } from "./strings";
import { lateMoveText, moveBar, useBar } from "./useBar";
import { useFront } from "./useFront";
import { WhoseReader, type Whose } from "./whose";
import { missingOf } from "./wire";

/** `owner` = คน+ร้าน (คีย์ของข้อความข้ามจอ) */
export function useDeals(tenantId: string, sysParam: string | null, owner: string) {
  const t = useCrmT();
  const [data, setData] = useState<DealsData | null>(null);
  const [error, setError] = useState<LoadFail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [title, setTitle] = useState("CRM");
  const [systemId, setSystemId] = useState<string | null>(sysParam);
  const [ask, setAsk] = useState<Ask | null>(null);
  const { bar, show, close, clear } = useBar();
  const tRef = useRef(t);
  tRef.current = t;
  const ownerRef = useRef(owner);
  ownerRef.current = owner;
  /** จอดีลอยู่ข้างหน้าไหม — ถูกจอดีลรายตัวบังอยู่ = ข้อความต้องไปรอที่ bus ไม่ใช่แถบที่ไม่มีใครเห็น */
  const front = useFront();
  /** แผงดีลของแท็บเล็ตเปิดทับอยู่ — แถบของจอนี้อยู่ใต้ม่าน */
  const covered = useRef(false);
  const missed = useRef(false);

  // ตัวเก็บสถานะหนึ่งตัวต่อหนึ่งจอ (จอผูก key กับร้าน+ระบบ)
  const [{ store, pick }] = useState(() => {
    let sys = sysParam;
    const scope = (): Scope => ({ tenantId, systemId: sys! });
    const reader = new WhoseReader({
      me: () => crmApi.me(scope()),
      board: (owner) => crmApi.board(scope(), owner),
      onTeam: () => st.teamSeen(),
      saved: () => memo<Whose>(ownerRef.current, sys!, "deals.whose"),
    });
    const st: DealsStore = new DealsStore({
      board: async () => {
        if (sys) return reader.read();
        const r = await openIn(tenantId, null, async (s) => {
          sys = s.systemId;
          reader.reset();
          try {
            return await reader.read();
          } catch (e) {
            sys = null;
            throw e;
          }
        });
        sys = r.systemId;
        setSystemId(r.systemId);
        return r.value;
      },
      page: (stage, cursor) => crmApi.stagePage(scope(), { pipelineId: st.data!.pipelineId, stage, cursor, owner: reader.shownOwner() }),
      send: (dealId, body, key) => crmApi.move(scope(), dealId, body, key),
      missingOf,
      newKey,
      nowMs: () => Math.floor(Date.now() / 60_000) * 60_000, // เป็น prop ของทุกการ์ด ⇒ ปัดเป็นนาที โหลดใหม่แล้วการ์ดที่ไม่เปลี่ยนไม่ต้องวาดซ้ำ
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      onData: setData,
      onNotice: (n: MoveNotice) => show(moveBar(n, tRef.current, (op) => st.moves.undo(op))),
      onAsk: (a) => {
        if (a.need) clear(); // ย้ายไม่สำเร็จ: แถบ "ย้ายไป … แล้ว" ไม่จริงแล้ว
        setAsk(a);
      },
      onLoadError: (e) => setError(e === null ? null : loadFail(e)),
      onWritten: () => emitChanged("deals", tenantId),
      onShown: (w) => reader.shown(w),
      hidden: () => !front.current || covered.current,
      onLate: (m) => tell({ owner: ownerRef.current, text: lateMoveText(m, tRef.current), bad: true }),
    });
    // ป้ายตัวกรองมาจากข้อมูลที่ขึ้นจอแล้ว (data.whose) — ระหว่างรอ/โหลดล้ม ป้ายยังเป็นของชุดเดิม
    const choose = (w: Whose) => (reader.pick(w) ? st.live.load() : Promise.resolve());
    return { store: st, pick: choose };
  });
  useEffect(() => {
    store.live.alive = true;
    // ถูกจออื่นบังอยู่ = โหลดเองตอนกลับมา · แผงเปิดทับ: ย้ายขั้นในแผงต้องเห็นบนบอร์ดข้าง ๆ ทันที ส่วนการแก้ลูกค้า/งาน โหลดครั้งเดียวตอนแผงปิด
    const offs = [
      onChanged("deal", tenantId, () => void (front.current && store.live.load(true))),
      onChanged(["contact", "tasks"], tenantId, () => {
        if (covered.current) missed.current = true;
        else if (front.current) void store.live.load(true);
      }),
    ];
    return () => {
      offs.forEach((f) => f());
      store.live.alive = false;
    };
  }, [store, tenantId, front]);
  // ชื่อระบบบนหัวจอ (พลาดได้ = "CRM")
  useEffect(() => {
    if (!systemId) return;
    let on = true;
    crmSystems(tenantId)
      .then((all) => on && setTitle(all.find((x) => x.id === systemId)?.title ?? "CRM"))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [tenantId, systemId]);

  return {
    data,
    error,
    title,
    systemId,
    scope: systemId ? { tenantId, systemId } : null,
    bar,
    closeBar: close,
    undo: () => {
      const u = bar?.undo;
      clear();
      u?.();
    },
    say: useCallback((text: string, bad: boolean) => show({ text, bad }), [show]),
    whose: data?.whose ?? "mine",
    canTeam: !!data?.canTeam,
    pickWhose: useCallback(
      async (w: Whose) => {
        setRefreshing(true);
        await pick(w);
        setRefreshing(false);
      },
      [pick],
    ),
    load: useCallback((quiet = false) => store.live.load(quiet), [store]),
    /** ปุ่มลองใหม่บนจอผิดพลาด: กลับไปเป็น "กำลังโหลด" ทันที */
    retry: useCallback(() => {
      setError(null);
      void store.live.load();
    }, [store]),
    refreshing,
    refresh: useCallback(async () => {
      setRefreshing(true);
      await store.live.load();
      setRefreshing(false);
    }, [store]),
    cover: useCallback(
      (on: boolean) => {
        covered.current = on;
        if (on || !missed.current) return;
        missed.current = false;
        void store.live.load(true);
      },
      [store],
    ),
    /** โหลดใบถัดไปของขั้น · `again` = แตะลองใหม่ */
    more: useCallback((stageId: string, again: boolean) => void store.more(stageId, again), [store]),
    setBusy: useCallback((on: boolean) => store.live.setBusy(on), [store]),
    move: useCallback((dealId: string, stageId: string) => store.move(dealId, stageId), [store]),
    ask,
    closeAsk: useCallback(() => setAsk(null), []),
    confirm: useCallback((a: Ask, extra: Extra, key: string) => store.moves.confirm(a, extra, key), [store]),
  };
}
