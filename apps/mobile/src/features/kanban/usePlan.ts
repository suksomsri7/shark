// ต่อ PlanStore เข้ากับ React (K7d): ปฏิทินของบอร์ด · ไทม์ไลน์ · ปฏิทินงานรวม — จอละหนึ่ง store
//   ตรรกะทั้งหมดอยู่ใน calView.ts · timeView.ts · planStore.ts · hook พวกนี้มีข้อสอบ React จริง (qc/kanban-k7d-logic.mjs)
//   🔴 effect ผูกกับสตริงคีย์ของคำถาม (`key`) ไม่ใช่ก้อนคำถามที่สร้างใหม่ทุกครั้งที่วาด
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { ApiError } from "@/src/api/client";
import { getLang, useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { dayOfIso, dayOfMs, shortDate } from "@/src/lib/cal-date";
import { kanbanApi, kanbanSystems, kbErrorText, newKey, planApi, type Scope } from "./api";
import type { BoardFetch } from "./boardStore";
import { emitChanged, emitDated, emitLate, onChanged, onDated, type Late } from "./bus";
import { applyCal, cellsOf, dayLines, earlyCal, externalRows, gridDays, narrow, navMode, navPick, navShift, navStart, navTitle, whoKey, windowOf, type AllCal, type CalData, type CalMode, type CalQuery, type Who } from "./calView";
import { dueText } from "./due";
import { blockOf, shutBy, shutWhy, type Block } from "./gate";
import { statusOf } from "./net";
import { personName } from "./people";
import { addFail, dropFail, failText, shortTitle as short, type DateFail } from "./planFails";
import { PlanStore, type Dates, type Edit, type PlanDeps, type PlanNotice, type PlanState } from "./planStore";
import { useKbT, type KbT } from "./strings";
import { applyTime, rangeDraft, timeLines, timeShift, timeWin, winTitle, type RangePick, type TimeBar, type TimeData, type TimeGroup, type TimeQuery, type TimeZoom } from "./timeView";
import { useBarTimer, type Bar } from "./useBoard";
import { lateDates, lateText } from "./lateText";

function barOf(n: PlanNotice, t: KbT): Omit<Bar<Edit>, "id"> {
  switch (n.kind) {
    case "set": {
      const due = n.undo.was.dueAt; // `was` ของการย้อน = ค่าที่เพิ่งตั้ง
      return { text: "startAt" in n.undo.was ? t("rangeSet") : due ? t("dueSet", { d: dueText(due, Date.now(), getLang()) }) : t("dueNone"), undo: n.undo };
    }
    case "undone":
      return { text: t("datesBack") };
    case "mirror":
      return { text: t("calMirror", { title: short(n.edit.title) }), bad: true, long: true };
    case "shelved":
      return { text: t("calShelved", { title: short(n.edit.title) }), bad: true, long: true };
    case "order":
      return { text: t("calOrder", { title: short(n.edit.title), d: shortDate(dayOfIso(n.start), getLang()) }), bad: true, long: true };
    case "moved":
      return { text: t("datesMoved", { title: short(n.edit.title), d: n.due ? dueText(n.due, Date.now(), getLang()) : t("calNoDate") }), bad: true, long: true };
    case "denied":
      return { text: t("cannotEdit"), bad: true, long: true };
    case "failed":
      return { text: t("datesFail", { title: short(n.edit.title), why: kbErrorText(n.error) }), bad: true, long: true, ...(n.again ? { undo: n.again, again: true } : {}) };
    case "stale":
      return { text: kbErrorText(n.error), bad: true };
  }
}
/** ผลล้มของการ์ดหนึ่งใบ · null = ไม่ใช่ผลล้มของการ์ด */
function failOf(n: PlanNotice, t: KbT): DateFail | null {
  if (n.kind === "set" || n.kind === "undone" || n.kind === "stale") return null;
  return { cardId: n.edit.cardId, title: n.edit.title, text: barOf(n, t).text, why: n.kind === "failed" ? kbErrorText(n.error) : n.kind === "denied" ? barOf(n, t).text : n.kind === "shelved" ? t("shelfHere") : "", ...(n.kind === "failed" && n.again ? { again: n.again } : {}) };
}

type Cfg<Q, D> = {
  tenantId: string;
  /** ทางเข้าใน gate.ts */
  gate: string;
  /** null = ทุกบอร์ด (อ่านอย่างเดียว) */
  boardId: string | null;
  q: Q;
  keyOf(q: Q): string;
  deps: Pick<PlanDeps<Q, D>, "load" | "apply" | "early" | "save" | "truth" | "can"> & { /** กลับเข้าจอ/ดึงลง = อ่านชื่อและสิทธิ์ของบอร์ดใหม่ด้วย */ refresh?(): void };
};
/** `deps` จับไว้ครั้งแรกครั้งเดียว (จอผูก key กับร้าน+บอร์ด) */
function usePlan<Q, D>(cfg: Cfg<Q, D>) {
  const { tenantId, gate, boardId, q } = cfg;
  const t = useKbT();
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const [bar, setBar] = useState<Bar<Edit> | null>(null);
  /** 🔴 ผลล้มอยู่คนละแถบกับผลสำเร็จ และค้างจนผู้ใช้ปิด/ใบนั้นสำเร็จ — ใบถัดไปที่สำเร็จจึงไม่ทับ */
  const [fails, setFails] = useState<readonly DateFail[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [blocked, setBlocked] = useState<Block | null>(() => shutWhy(owner, gate));
  const front = useRef(false);
  const ref = useRef({ t, cfg });
  ref.current = { t, cfg };
  const say = useCallback((b: Omit<Bar<Edit>, "id">) => setBar((old) => ({ ...b, id: (old?.id ?? 0) + 1 })), []);
  const [first] = useState(cfg);
  const [store] = useState(() => {
    const st: PlanStore<Q, D> = new PlanStore<Q, D>(
      {
        ...first.deps,
        keyOf: first.keyOf,
        front: () => front.current,
        newKey,
        nowMs: () => Date.now(),
        sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
        onState: (s) => setState(s),
        onNotice: (n) => {
          const bad = failOf(n, ref.current.t);
          if (bad) return setFails((l) => addFail(l, bad));
          const okId = n.kind === "set" ? n.undo.cardId : n.kind === "undone" ? n.cardId : null;
          if (okId) emitDated(okId); // ทุกจอที่ค้างข้อความล้มของใบนี้ รวมจอนี้
          say(barOf(n, ref.current.t));
        },
        // คีย์แยกต่อการ์ด: ล้มหลายใบตอนไม่มีจอฟัง = ได้ยินครบทุกใบ
        onLate: (n, title) => {
          const bad = failOf(n, ref.current.t);
          if (bad) emitLate({ owner, cardId: `plan:${gate}:${bad.cardId}`, title, text: bad.text, dates: bad.why ?? "" });
        },
        blocked: (e) => {
          const why = blockOf(e);
          if (!why) return false;
          shutBy(owner, gate, why);
          setBlocked(why);
          return true;
        },
        onWritten: () => boardId && emitChanged("board", boardId, st),
        onStart: (id) => setBar((b) => (b?.undo?.cardId === id ? null : b)),
      },
      first.q,
    );
    return st;
  });
  const [state, setState] = useState<PlanState<Q, D>>(() => store.state);
  // หัวจอไม่กะพริบระหว่างโหลดช่วงใหม่: ชื่อบอร์ด/รายชื่อบอร์ดใช้ของที่อ่านได้ล่าสุด
  const seen = useRef<D | null>(null);
  if (state.data) seen.current = state.data;
  useBarTimer(bar, (id) => setBar((b) => (b?.id === id ? null : b)));
  const key = first.keyOf(q);
  useEffect(() => {
    store.setAlive(true);
    const again = () => void store.load(true);
    /** ทั้งบอร์ดถูกเก็บ/กู้: หัวบอร์ดที่จำไว้ (อยู่ในคลังไหม) ก็เก่าแล้ว */
    const shelf = () => {
      first.deps.refresh?.();
      store.forget();
    };
    // การ์ดบันทึกที่จออื่น/แผงข้าง ๆ · จอบอร์ด/รายการของบอร์ดเดียวกัน · หน้าแรก
    const offs = [onChanged("card", boardId, again), onChanged("board", boardId, again, store), onChanged("home", boardId, again), onChanged("shelf", boardId, shelf), onDated((id) => setFails((l) => dropFail(l, id)))];
    return () => {
      offs.forEach((off) => off());
      store.setAlive(false);
    };
  }, [store, boardId, first]);
  // ก่อนวาดลงจอ: ช่วง/กลุ่มใหม่ต้องไม่แวบข้อมูลของช่วงเก่า
  useLayoutEffect(() => {
    store.ask(ref.current.cfg.q);
  }, [store, key]);
  useFocusEffect(
    useCallback(() => {
      const go = () => {
        first.deps.refresh?.();
        void store.load(true);
      };
      front.current = true;
      go();
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") go();
      });
      return () => {
        front.current = false;
        sub.remove();
      };
    }, [store, first]),
  );
  return {
    store,
    owner,
    state,
    /** ข้อมูลล่าสุดที่เคยอ่านได้ ไม่ว่าช่วงไหน — ใช้กับหัวจอเท่านั้น */
    seen: seen.current,
    blocked,
    /** ผลสำเร็จ (มีย้อนกลับ) · โหลดใหม่ไม่ได้ */
    bar,
    /** ผลล้มที่ผู้ใช้ยังไม่ได้ปิด */
    fail: fails.length ? { text: failText(fails, t), again: fails.length === 1 && !!fails[0]!.again } : null,
    refreshing,
    closeBar: () => setBar(null),
    closeFail: () => setFails([]),
    /** ลองย้อนกลับอีกครั้ง (มีเมื่อล้มใบเดียวเพราะเน็ต/เซิร์ฟเวอร์) */
    retryFail: () => {
      const again = fails[0]?.again;
      setFails([]);
      if (again) store.undo(again);
    },
    /** ข้อความล้มของจออื่นที่ปิดไปแล้ว */
    warn: (_: string, l: Late[]) => {
      const rest = l.filter((x) => x.dates === undefined);
      setFails((old) => [...lateDates(l), ...(rest.length ? [{ cardId: "late", title: "", text: lateText(rest, t) }] : [])].reduce(addFail, old as DateFail[]));
    },
    refresh: async () => {
      setRefreshing(true);
      first.deps.refresh?.();
      await store.load();
      setRefreshing(false);
    },
    retry: () => {
      first.deps.refresh?.();
      store.retry();
    },
    undo: () => {
      if (!bar?.undo) return;
      setBar(null);
      store.undo(bar.undo);
    },
    me: user ? { userId: user.id, name: personName(user.name, user.id) } : null,
  };
}

type Head = { /** อยู่ในคลัง: จอแสดงข้อความแทน ตั้งวันไม่ได้ */ archived?: { restore: boolean | null }; name: string; can: boolean; /** ใบสะท้อนที่เซิร์ฟเวอร์บอกมา (รุ่น production ไม่บอก — ถามรายใบก่อนเขียน) */ mirrors: ReadonlySet<string> };
const headOf = (b: BoardFetch): Head => ({
  ...(b.archived ? { archived: { restore: b.viewerCan?.restoreBoard ?? null } } : {}),
  name: b.name,
  can: !b.archived && (b.role === "EDITOR" || b.role === "ADMIN") && b.viewerCan?.bulkUpdate !== false, // cards.bulk ใช้สิทธิ์เดียวกับ cards.update
  mirrors: new Set(b.columns.flatMap((x) => x.cards.filter((k) => k.mirror).map((k) => k.id))),
});
/** ชื่อบอร์ด + สิทธิ์ (op boards.get) · ไม่รู้ระบบ (ลิงก์ตรง) = ไล่ระบบบอร์ดงานของร้านจนเจอ แบบเดียวกับ useBoard */
function boardHead(tenantId: string, sysParam: string | null, boardId: string, onSys: (id: string) => void) {
  let sys = sysParam;
  let head: Promise<Head> | null = null;
  const scope = (): Scope => ({ tenantId, systemId: sys! });
  const open = async (): Promise<Head> => {
    if (sys) return headOf(await kanbanApi.board(scope(), boardId));
    let last: unknown = new ApiError(404, "not_found");
    for (const s of await kanbanSystems(tenantId)) {
      try {
        const b = await kanbanApi.board({ tenantId, systemId: s.id }, boardId);
        sys = s.id;
        onSys(s.id);
        return headOf(b);
      } catch (e) {
        if (statusOf(e) !== 404 && statusOf(e) !== 403) throw e;
        last = e;
      }
    }
    throw last;
  };
  const get = (): Promise<Head> => {
    if (!head) {
      const p: Promise<Head> = open();
      head = p;
      p.catch(() => void (head === p && (head = null))); // ล้ม = ครั้งหน้าถามใหม่
    }
    return head;
  };
  return {
    scope,
    refresh: () => void (head = null),
    /** ของจริงของการ์ดก่อนเขียน + บอร์ดยังไม่ถูกเก็บ (จอเปิดค้าง เซิร์ฟเวอร์ยังรับการเขียน) */
    truth: async (cardId: string) => {
      head = null;
      const card = planApi.truth(scope(), cardId);
      card.catch(() => {});
      // อยู่ในคลัง = พอแล้ว (เซิร์ฟเวอร์รุ่นถัดไปไม่ให้อ่านการ์ดของบอร์ดในคลังด้วย)
      return (await get()).archived ? { startAt: null, dueAt: null, mirror: false, shelved: true } : card;
    },
    /** หัวบอร์ดพร้อมข้อมูลของช่วง — รู้ระบบแล้วถามพร้อมกัน · บอร์ดอยู่ในคลังแล้วเซิร์ฟเวอร์ไม่ให้อ่านช่วง = `none` (จอแสดงข้อความ ไม่ใช้ข้อมูลอยู่แล้ว) */
    with: async <T,>(run: () => Promise<T>, none: T): Promise<[Head, T]> => {
      const early = sys ? run() : null;
      early?.catch(() => {}); // หัวบอร์ดล้มก่อน = ไม่มีใครรอตัวนี้
      const h = await get();
      const r = early ?? run();
      return [h, await (h.archived ? r.catch(() => none) : r)];
    },
  };
}

type BoardAt = { boardId: string; sys: string | null; tenantId: string };
export type CalBoard = CalData & Head;
/** ปฏิทินของบอร์ด (op boards.calendar · cards.setDue) */
export function useBoardCal({ boardId, sys, tenantId, who: startWho = null }: BoardAt & { /** ดูของใคร ตั้งแต่เปิดจอ (ตามตัวกรองของไทม์ไลน์) */ who?: Who }) {
  const lang = useLang();
  const [systemId, setSystemId] = useState(sys);
  const [nav, setNav] = useState(() => navStart(dayOfMs(Date.now())));
  const [who, setWho] = useState<Who>(startWho);
  const [done, setDone] = useState(false);
  const [ext, setExt] = useState(false);
  const [head] = useState(() => boardHead(tenantId, sys, boardId, setSystemId));
  /** ใบสะท้อนที่เพิ่งรู้จากการถามก่อนเขียน — แตะครั้งต่อไปเปิดการ์ดเลย */
  const [foreign] = useState(() => new Set<string>());
  const q: CalQuery = { ...windowOf(gridDays(nav)), who, done, ext };
  const plan = usePlan<CalQuery, CalBoard>({
    tenantId,
    gate: `calendar:${boardId}`,
    boardId,
    q,
    keyOf: (x) => JSON.stringify([x.from, x.to, whoKey(x.who), x.done, x.ext]),
    deps: {
      load: async (x) => {
        const [h, d] = await head.with(() => planApi.boardCal(head.scope(), boardId, x), { days: {}, tray: [] });
        return { ...h, ...d };
      },
      apply: applyCal,
      early: earlyCal,
      save: (e, key) => planApi.setDue(head.scope(), e.cardId, e.to, key),
      truth: async (id) => {
        const real = await head.truth(id);
        if (real.mirror) foreign.add(id);
        return real;
      },
      can: (d) => d.can,
      refresh: head.refresh,
    },
  });
  const cal = useCalView(plan.state.data, plan.state.now, nav, setNav, lang);
  return {
    ...plan,
    ...cal,
    systemId,
    data: plan.state.data,
    can: plan.state.can,
    shelved: (plan.state.data ?? plan.seen)?.archived ?? null,
    who, setWho, done, setDone, ext, setExt,
    others: plan.state.data ? externalRows(plan.state.data, nav.day, lang) : [],
    /** วันของใบนี้อยู่ที่บอร์ดต้นทาง ตั้งจากที่นี่ไม่ได้ */
    mirrored: (id: string) => foreign.has(id) || !!plan.state.data?.mirrors.has(id),
    /** ตั้งวันให้งานในถาด: ขึ้นจอทันที และเลือกวันนั้นให้เห็น */
    schedule: (id: string, dueAt: string) => {
      const x = plan.state.data?.tray.find((k) => k.id === id);
      if (!x || !plan.state.can) return;
      plan.store.set({ cardId: id, title: x.title, to: { dueAt }, was: { dueAt: null } });
      cal.pick(dayOfMs(Date.parse(dueAt)));
    },
  };
}
export type BoardCalCtl = ReturnType<typeof useBoardCal>;

type SetNav = (fn: (n: ReturnType<typeof navStart>) => ReturnType<typeof navStart>) => void;
/** ส่วนที่ปฏิทินสองจอใช้ร่วมกัน: เดินเดือน/สัปดาห์ · ช่องของตาราง · งานของวันที่เลือก */
function useCalView(data: CalData | null, now: number, nav: ReturnType<typeof navStart>, setNav: SetNav, lang: "th" | "en") {
  const today = dayOfMs(now);
  return {
    nav,
    today,
    now,
    title: navTitle(nav, today, lang),
    cells: useMemo(() => cellsOf(data, nav, today, lang), [data, nav, today, lang]),
    lines: useMemo(() => (data ? dayLines(data, nav.day, now, lang) : []), [data, nav.day, now, lang]),
    pick: (day: string) => setNav((n) => navPick(n, day)),
    shift: (by: 1 | -1) => setNav((n) => navShift(n, by, today)),
    setMode: (mode: CalMode) => setNav((n) => navMode(n, mode)),
    goToday: () => setNav((n) => navPick(n, today)),
  };
}

/** ปฏิทินงานรวม (op calendar) — อ่านอย่างเดียว · เลือกบอร์ด/ซ่อนงานเสร็จที่จอจากคำตอบเดียว */
export function useAllCal({ sys, tenantId }: { sys: string; tenantId: string }) {
  const lang = useLang();
  const [nav, setNav] = useState(() => navStart(dayOfMs(Date.now())));
  const [board, setBoard] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const plan = usePlan<{ from: string; to: string }, AllCal>({
    tenantId,
    gate: `calendarAll:${sys}`,
    boardId: null,
    q: windowOf(gridDays(nav)),
    keyOf: (x) => `${x.from}|${x.to}`,
    deps: { load: (x) => planApi.allCal({ tenantId, systemId: sys }, x), apply: applyCal },
  });
  const all = plan.state.data;
  const data = useMemo(() => all && narrow(all, board, done), [all, board, done]);
  const cal = useCalView(data, plan.state.now, nav, setNav, lang);
  // บอร์ดที่เลือกไว้ถูกเก็บ/หมดสิทธิ์ ⇒ ชื่อหาย ใช้คำกลาง
  return { ...plan, ...cal, systemId: sys, data, boards: plan.seen?.boards ?? null, board, setBoard, done, setDone };
}
export type AllCalCtl = ReturnType<typeof useAllCal>;

export type TimeBoard = TimeData & Head;
/** ไทม์ไลน์ (op boards.timeline · cards.update) */
export function useTimeline({ boardId, sys, tenantId }: BoardAt) {
  const lang = useLang();
  const [systemId, setSystemId] = useState(sys);
  const [zoom, setZoomRaw] = useState<TimeZoom>("week");
  const [group, setGroup] = useState<TimeGroup>("none");
  const [at, setAt] = useState(() => dayOfMs(Date.now()));
  const [who, setWho] = useState<Who>(null);
  const [done, setDone] = useState(false);
  const [head] = useState(() => boardHead(tenantId, sys, boardId, setSystemId));
  const win = useMemo(() => timeWin(zoom, at), [zoom, at]);
  const plan = usePlan<TimeQuery, TimeBoard>({
    tenantId,
    gate: `timeline:${boardId}`,
    boardId,
    q: { from: win.from, group, who, done },
    keyOf: (x) => JSON.stringify([x.from, x.group === "none" ? "column" : x.group, whoKey(x.who), x.done]),
    deps: {
      load: async (x) => {
        // แสดงงานเสร็จ: จำนวน "ยังไม่กำหนดวัน" ของเซิร์ฟเวอร์นับงานเสร็จด้วย แต่ถาดในปฏิทินไม่นับ ⇒ ใช้จำนวนของงานที่ยังไม่เสร็จเสมอ
        const ask = (done: boolean) => planApi.timeline(head.scope(), boardId, { ...x, done });
        const [h, [d, open]] = await head.with<[TimeData, TimeData | null]>(() => Promise.all([ask(x.done), x.done ? ask(false) : null]), [{ rows: [], unscheduled: 0 }, null]);
        return { ...h, ...d, unscheduled: (open ?? d).unscheduled };
      },
      apply: applyTime,
      save: (e, key) => planApi.setRange(head.scope(), e.cardId, e.to, key),
      truth: head.truth,
      can: (d) => d.can,
      refresh: head.refresh,
    },
  });
  const { data, now } = plan.state;
  const today = dayOfMs(now);
  return {
    ...plan,
    systemId,
    data,
    can: plan.state.can,
    shelved: (plan.state.data ?? plan.seen)?.archived ?? null,
    zoom, group, setGroup, who, setWho, done, setDone,
    /** เปลี่ยนซูม: ช่วงใหม่ครอบวันที่ดูอยู่ (เห็นวันนี้อยู่ = วันนี้) */
    setZoom: (z: TimeZoom) => {
      setZoomRaw(z);
      setAt((d) => {
        const w = timeWin(zoom, d);
        return today >= w.from && today <= w.to ? today : w.from;
      });
    },
    win,
    today,
    title: winTitle(win, today, lang),
    lines: useMemo(() => (data ? timeLines(data, win, group, lang) : []), [data, win, group, lang]),
    shift: (by: 1 | -1) => setAt((d) => timeShift(zoom, d, by)),
    goToday: () => setAt(today),
    /** false = ไม่ได้ส่ง (วันเริ่มหลังกำหนดส่ง หรือไม่ได้แก้) */
    setRange: (b: TimeBar, p: RangePick): boolean => {
      const d = rangeDraft(b, p);
      if (d.bad || !d.changed || !plan.state.can) return false;
      // เฉพาะช่องที่เปลี่ยน: อีกช่องอาจมีคนแก้ไปแล้วระหว่างที่จอเปิดค้าง
      const to: Dates = { ...(d.startAt !== b.startAt ? { startAt: d.startAt } : {}), ...(d.dueAt !== b.dueAt ? { dueAt: d.dueAt } : {}) };
      plan.store.set({ cardId: b.id, title: b.title, to, was: { startAt: b.startAt, dueAt: b.dueAt } });
      return true;
    },
  };
}
export type TimelineCtl = ReturnType<typeof useTimeline>;
