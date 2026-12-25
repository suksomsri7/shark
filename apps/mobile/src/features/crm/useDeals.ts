// ต่อ DealsStore เข้ากับ React: หาระบบ · "ของฉัน/ทั้งทีม" · แถบข้อความ — ตรรกะโหลด/ย้าย/ถอย/ย้อนกลับ อยู่ใน dealsStore.ts + moves.ts
import { useCallback, useEffect, useRef, useState } from "react";
import { crmApi, crmSystems, loadFail, newKey, openIn, type LoadFail, type Scope } from "./api";
import { emitChanged, onChanged } from "./bus";
import { DealsStore, type Board, type DealsData } from "./dealsStore";
import { totalOf } from "./model";
import type { Ask, Extra, MoveNotice } from "./moves";
import { useCrmT } from "./strings";
import { moveBar, useBar } from "./useBar";
import { missingOf } from "./wire";

export type Whose = "mine" | "team";

export function useDeals(tenantId: string, sysParam: string | null) {
  const t = useCrmT();
  const [data, setData] = useState<DealsData | null>(null);
  const [error, setError] = useState<LoadFail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [title, setTitle] = useState("CRM");
  const [systemId, setSystemId] = useState<string | null>(sysParam);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [whose, setWhose] = useState<Whose>("mine");
  /** มีดีลของคนอื่นให้ดูไหม — รู้จากคำตอบของ deals.board เอง (ไม่เดาจากบทบาท) */
  const [canTeam, setCanTeam] = useState(false);
  const { bar, show, close, clear } = useBar();
  const tRef = useRef(t);
  tRef.current = t;

  // ตัวเก็บสถานะหนึ่งตัวต่อหนึ่งจอ (จอผูก key กับร้าน+ระบบ)
  const [{ store, pick }] = useState(() => {
    let sys = sysParam;
    let me: string | null | undefined;
    let view: Whose = "mine";
    const scope = (): Scope => ({ tenantId, systemId: sys! });
    const read = async (): Promise<Board> => {
      me ??= await crmApi.me(scope());
      if (!me) return crmApi.board(scope()); // ไม่อยู่ในรายชื่อผู้ดูแล = ไม่มี "ของฉัน"
      return crmApi.board(scope(), view === "mine" ? me : undefined);
    };
    /** ถามเบื้องหลังว่ามองเห็นดีลนอกเหนือของตัวเองไหม — พลาดได้ (ตัวเลือก "ทั้งทีม" แค่ยังไม่ขึ้น) */
    const probe = (mine: Board) => {
      if (!me) {
        st.live.whenIdle(() => setWhose("team"));
        return;
      }
      if (view !== "mine") return;
      crmApi
        .board(scope())
        .then((all) => {
          const more = totalOf(all.cols) > totalOf(mine.cols);
          st.live.whenIdle(() => setCanTeam((was) => was || more));
        })
        .catch(() => {});
    };
    const st: DealsStore = new DealsStore({
      board: async () => {
        let b: Board;
        if (sys) b = await read();
        else {
          const r = await openIn(tenantId, null, async (s) => {
            sys = s.systemId;
            me = undefined;
            try {
              return await read();
            } catch (e) {
              sys = null;
              throw e;
            }
          });
          sys = r.systemId;
          setSystemId(r.systemId);
          b = r.value;
        }
        probe(b);
        return b;
      },
      send: (dealId, body, key) => crmApi.move(scope(), dealId, body, key),
      missingOf,
      newKey,
      nowMs: () => Date.now(),
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      onData: setData,
      onNotice: (n: MoveNotice) => show(moveBar(n, tRef.current, (op) => st.moves.undo(op))),
      onAsk: (a) => {
        if (a.need) clear(); // ย้ายไม่สำเร็จ: แถบ "ย้ายไป … แล้ว" ไม่จริงแล้ว
        setAsk(a);
      },
      onLoadError: (e) => setError(e === null ? null : loadFail(e)),
      onWritten: () => emitChanged("deals", tenantId),
    });
    const choose = (w: Whose) => {
      view = w;
      setWhose(w);
      return st.live.load();
    };
    return { store: st, pick: choose };
  });
  useEffect(() => {
    store.live.alive = true;
    const off = onChanged("deal", tenantId, () => void store.live.load(true));
    return () => {
      off();
      store.live.alive = false;
    };
  }, [store, tenantId]);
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
    whose,
    canTeam,
    pickWhose: useCallback(
      async (w: Whose) => {
        setRefreshing(true);
        await pick(w);
        setRefreshing(false);
      },
      [pick],
    ),
    load: useCallback((quiet = false) => store.live.load(quiet), [store]),
    refreshing,
    refresh: useCallback(async () => {
      setRefreshing(true);
      await store.live.load();
      setRefreshing(false);
    }, [store]),
    setBusy: useCallback((on: boolean) => store.live.setBusy(on), [store]),
    move: useCallback((dealId: string, stageId: string) => store.move(dealId, stageId), [store]),
    ask,
    closeAsk: useCallback(() => setAsk(null), []),
    confirm: useCallback((a: Ask, extra: Extra, key: string) => store.moves.confirm(a, extra, key), [store]),
  };
}
