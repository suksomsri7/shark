// ต่อ BoardStore เข้ากับ React: เรียก API · ข้อความบนแถบ · ของประกอบการ์ด (สีป้าย ชื่อคน)
//   ตรรกะ โหลด/ย้าย/ถอย/ย้อนกลับ/เพิ่มการ์ด/ปิดสิทธิ์ อยู่ใน boardStore.ts ทั้งหมด
import { useCallback, useEffect, useRef, useState } from "react";
import { emitChanged, emitLate, onChanged } from "./bus";
import { ApiError } from "@/src/api/client";
import { useAuth } from "@/src/lib/auth-context";
import { kanbanApi, kanbanSystems, manageApi, manyApi, kbErrorText, kbLoadFail, newKey, undoSet, type KbLoadFail, type Scope } from "./api";
import { BoardStore, type BoardData, type BoardFetch, type ManyWhat, type Notice, type Undo } from "./boardStore";
import { nextBar, type Bar } from "./bar";
import { statusOf } from "./net";
import { useKbT, type KbKey, type KbT } from "./strings";
import { getLang } from "@/src/i18n";

export type { BoardData } from "./boardStore";
export type { Bar } from "./bar";

const BAR_MS = 5000;
const LONG_BAR_MS = 12_000;
/** แถบข้อความหายเอง · `close` ได้ id ของแถบที่หมดเวลา */
export function useBarTimer(bar: { id: number; long?: boolean; sticky?: boolean } | null, close: (id: number) => void) {
  const id = bar?.id;
  const ms = bar?.sticky ? 0 : bar?.long ? LONG_BAR_MS : BAR_MS;
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => {
    if (id === undefined || !ms) return;
    const h = setTimeout(() => ref.current(id), ms);
    return () => clearTimeout(h);
  }, [id, ms]);
}
/** ชื่อคนที่เคยโหลดแล้ว (อยู่ในหน่วยความจำ) — boards.table หนักกว่า boards.get จึงเรียกเฉพาะเมื่อเจอคนที่ยังไม่รู้จัก */
const nameCache = new Map<string, string>();
const sameMap = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).length === Object.keys(b).length && Object.keys(b).every((k) => a[k] === b[k]);

const DENIED: Record<Extract<Notice, { kind: "denied" }>["what"], KbKey> = { move: "cannotMove", create: "cannotCreate", addColumn: "cannotColumns", renameColumn: "cannotColumns", moveColumn: "cannotColumns", doneColumn: "cannotColumns", dropColumn: "cannotColumns", restoreColumn: "cannotColumns", flag: "cannotFlag", rename: "cannotRenameBoard", archive: "cannotArchiveBoard", many: "cannotMany", drop: "cannotDropMany" };
const MANY: Record<ManyWhat, KbKey> = { moved: "movedMany", done: "doneMany", dropped: "droppedMany", due: "dueMany", labels: "labelMany", people: "peopleMany" };
const NOT_MANY: Record<ManyWhat, KbKey> = { moved: "notMoved", done: "notFinished", dropped: "notDropped", due: "notDue", labels: "notLabels", people: "notPeople" };
/** เหตุของใบที่ข้ามมีแต่ภาษาไทย (เซิร์ฟเวอร์) */
const whyOf = (why: string | undefined, t: KbT) => (why ? (getLang() === "en" ? t("skippedWhy") : why.replace(/ — (ไม่ได้ย้อน|.*ต้นฉบับ)$/, "")) : "");
/** ประโยคท้ายของเซิร์ฟเวอร์พูดถึงคำสั่งส่วนที่ล้ม — ส่วนก่อนหน้าทำไปแล้ว ขึ้นจอคู่กันจะขัดกัน */
const partOnly = (x: string) => x.replace(/\s*·?\s*ยังไม่ได้แก้การ์ดใบไหนเลย|\s*Nothing was changed\./g, "");
function barOf(n: Notice, t: KbT, max: number): Omit<Bar, "id"> {
  switch (n.kind) {
    case "moved":
      return { text: t("moved", { col: n.col }), undo: n.undo };
    case "reordered":
      return { text: t("reordered"), undo: n.undo };
    case "placedEnd":
      return { text: t("placedEnd", { col: n.col }), undo: n.undo };
    case "many":
      return { text: [t(MANY[n.what], { n: n.n, col: n.col }), n.stuck ? t("stuckMany", { n: n.stuck }) : "", n.slow ? t(n.tail ? "slowTail" : "slowMany", { n: n.slow }) : "", n.mirrors ? t("mirrorMany", { n: n.mirrors }) : ""].filter(Boolean).join(" · "), undo: n.undo, sticky: n.hold, long: true };
    case "working":
      if (n.step) return { text: t(n.step === "last" ? "waitLast" : "checkBack"), sticky: true };
      return { text: [t(n.back ? "workingBack" : "working", { n: n.n, total: n.total }), n.wait ? t("workingWait") : ""].filter(Boolean).join(" · "), undo: n.undo, sticky: true };
    case "backLeft":
      return { text: [t("backLeft", { left: n.left }), n.error !== null ? partOnly(kbErrorText(n.error)) : n.moved && n.why?.startsWith("การ์ดนี้ถูกแก้") ? "" : whyOf(n.why, t), n.moved ? t("touchedMany", { n: n.moved }) : "", n.kept ? t("keptMany", { n: n.kept }) : ""].filter(Boolean).join(" · "), bad: true, undo: n.again, again: true, sticky: true };
    case "onlyMirrors":
      return { text: t("mirrorOnly", { n: n.n }), bad: true };
    case "same":
      return { text: t("sameMany") };
    case "tooMany":
      return { text: t("tooMany", { n: max }), bad: true };
    case "manyBack":
      return { text: t(n.end ? "manyBackEnd" : n.gone ? "backAgain" : "undone") };
    case "partly":
      return { text: [t(n.n ? "partly" : "noneDone", { n: n.n, left: n.left }), n.half ? t("halfMany", { n: n.half }) : "", n.error !== null ? partOnly(kbErrorText(n.error)) : whyOf(n.why, t) || t("someoneElse")].filter(Boolean).join(" · "), bad: true, undo: n.undo, long: true };
    case "added":
      return { text: t("added", { col: n.col }) };
    case "addedBefore":
      return { text: t(n.plain ? "addedBeforeCard" : "addedBefore") };
    case "undone":
      return { text: t("undone") };
    case "undoGone":
      return { text: t("undoGone"), bad: true };
    case "columnGone":
      return { text: t("columnGone", { col: n.col }), undo: n.undo };
    case "columnAdded":
      return { text: t("columnAdded", { col: n.col }) };
    case "columnBack":
    case "renamed":
      return { text: t(n.kind) };
    case "doneColumn":
      return { text: t(n.on ? "doneColumnOn" : "doneColumnOff", { col: n.col }) };
    case "flag":
      return { text: t(n.flag === "starred" ? (n.on ? "starredNow" : "unstarred") : n.on ? "watchedBoard" : "unwatchedBoard") };
    case "shelved":
      return { text: t("unsavedShelf"), bad: true, long: true, shelf: true };
    case "denied":
      return { text: t(DENIED[n.what]), bad: true };
    case "failed":
      return { text: n.many ? `${t(NOT_MANY[n.many.what], { n: n.many.n })} · ${partOnly(kbErrorText(n.error))}` : kbErrorText(n.error), bad: true, long: !!n.many };
  }
}

export function useBoard(boardId: string, sysParam: string | null, tenantId: string) {
  const t = useKbT();
  const { user } = useAuth();
  const owner = useRef("");
  owner.current = `${user?.id ?? ""}:${tenantId}`;
  const [data, setData] = useState<BoardData | null>(null);
  const [error, setError] = useState<KbLoadFail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [labelColors, setLabelColors] = useState<Record<string, string>>({});
  const [people, setPeople] = useState<Record<string, string>>(() => Object.fromEntries(nameCache));
  const [systemId, setSystemId] = useState<string | null>(sysParam);
  const [bar, setBar] = useState<Bar | null>(null);

  // ── แถบข้อความล่างจอ (ย้อนกลับ/ข้อผิดพลาด) หายเองใน 5 วินาที ──
  const barId = useRef(0);
  const maxRef = useRef(0);
  maxRef.current = data?.maxMany ?? 0;
  const tRef = useRef(t);
  tRef.current = t;
  const show = useCallback((n: Notice) => {
    const next = barOf(n, tRef.current, maxRef.current);
    const id = ++barId.current;
    setBar((old) => nextBar(old, n, next, id));
  }, []);
  useBarTimer(bar, (id) => setBar((b) => (b?.id === id ? null : b)));

  // ── ตัวเก็บสถานะหนึ่งตัวต่อหนึ่งจอ (จอผูก key กับ boardId · ร้านจับไว้ตอนเปิด) ──
  const [store] = useState(() => {
    let sys = sysParam;
    const scope = (): Scope => ({ tenantId, systemId: sys! });
    /** เปิดบอร์ดด้วยระบบที่รู้ · ไม่รู้ (ลิงก์ตรง) = ไล่ระบบบอร์ดงานของร้านจนเจอ (มองไม่เห็นบอร์ด 404 / เข้าระบบนั้นไม่ได้ 403 = ไประบบถัดไป) */
    const open = async (): Promise<BoardFetch> => {
      if (sys) return kanbanApi.board(scope(), boardId);
      let last: unknown = new ApiError(404, "not_found", tRef.current("notFound"));
      for (const s of await kanbanSystems(tenantId)) {
        try {
          const b = await kanbanApi.board({ tenantId, systemId: s.id }, boardId);
          sys = s.id;
          setSystemId(s.id);
          return b;
        } catch (e) {
          if (statusOf(e) !== 404 && statusOf(e) !== 403) throw e;
          last = e;
        }
      }
      throw last;
    };
    /** คนที่ถามชื่อแล้วแต่ไม่ได้ (นอก 500 การ์ดแรก) — ไม่ถามซ้ำทุกการโหลด */
    const asked = new Set<string>();
    // ของประกอบการ์ดมาทีหลังได้ ไม่บล็อกจอ และพลาดได้ (จุดเทา/ไม่มีอักษรย่อ) · ค่าเท่าเดิม/กำลังลาก = ไม่วาดใหม่
    const extras = (b: BoardFetch) => {
      const cards = b.columns.flatMap((x) => x.cards);
      if (cards.some((k) => k.labels.length > 0)) {
        kanbanApi
          .labels(scope(), boardId)
          .then((ls) => {
            const next = Object.fromEntries(ls.map((l) => [l.name, l.color]));
            st.whenIdle(() => setLabelColors((p) => (sameMap(p, next) ? p : next)));
          })
          .catch(() => {});
      }
      const unknown = cards.flatMap((k) => (k.assigneeUserId && !nameCache.has(k.assigneeUserId) && !asked.has(k.assigneeUserId) ? [k.assigneeUserId] : []));
      if (unknown.length) {
        kanbanApi
          .people(scope(), boardId)
          .then((ps) => {
            for (const p of ps) nameCache.set(p.userId, p.name);
            unknown.forEach((x) => asked.add(x));
            const next = Object.fromEntries(nameCache);
            st.whenIdle(() => setPeople((p) => (sameMap(p, next) ? p : next)));
          })
          .catch(() => {});
      }
    };
    const st: BoardStore = new BoardStore({
      api: {
        board: async () => {
          const b = await open();
          extras(b);
          return b;
        },
        move: (cardId, to, anchors, key) => kanbanApi.move(scope(), cardId, to, anchors, key),
        create: (columnId, title, key) => kanbanApi.create(scope(), boardId, columnId, title, key),
        fromTemplate: (tplId, columnId, title, key) => kanbanApi.fromTemplate(scope(), tplId, columnId, title, key),
        undo: (token, key) => undoSet(scope(), token, key),
        manage: manageApi(scope, boardId),
        many: manyApi(scope, boardId),
      },
      newKey,
      nowMs: () => Date.now(),
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      onData: (d) => {
        setData(d);
        if (!d.archived) setBar((b) => (b?.shelf ? null : b));
      },
      onNotice: show,
      onLoadError: (e) => setError(e === null ? null : kbLoadFail(e)),
      onWritten: () => emitChanged("board", boardId, st),
      onLate: (n) => {
        const name = st.data?.name ?? "";
        const text = [`“${name}” ${barOf(n, tRef.current, maxRef.current).text}`, n.kind === "backLeft" && n.again && "act" in n.again && n.again.act.kind === "drop" ? tRef.current("backLeftArchive") : ""].filter(Boolean).join(" · ");
        emitLate({ owner: owner.current, cardId: `board:${boardId}`, title: name, text });
      },
    });
    return st;
  });
  useEffect(() => {
    store.setAlive(true);
    // จอการ์ดบันทึกสำเร็จ (ข้าง ๆ หรือทับอยู่) ⇒ บอร์ดตามของจริง
    const offs = [onChanged("shelf", boardId, () => void store.load(true)), onChanged("card", boardId, () => void store.load(true)), onChanged("board", boardId, () => void store.load(true), store)]; // "board" = อีกจอของบอร์ดเดียวกัน (รายการทับจอบอร์ด)
    return () => {
      offs.forEach((off) => off());
      store.setAlive(false);
    };
  }, [store, boardId]);

  const load = useCallback((quiet = false) => store.load(quiet), [store]);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await store.load();
    setRefreshing(false);
  }, [store]);
  const undo = () => {
    if (!bar?.undo) return;
    setBar(null);
    store.undo(bar.undo);
  };

  return {
    data,
    error,
    refreshing,
    labelColors,
    people,
    systemId,
    bar,
    closeBar: () => setBar(null),
    /** ข้อความเตือนบนแถบ */
    warn: (text: string) => setBar({ text, bad: true, late: true, long: true, id: ++barId.current }),
    /** บอกผลบนแถบ */
    tell: (text: string) => setBar({ text, id: ++barId.current }),
    /** ข้อผิดพลาดที่ไม่มีที่แสดงแล้ว (ปิดแผ่นไปก่อนได้คำตอบ) */
    fail: (e: unknown) => show({ kind: "failed", error: e }),
    load,
    refresh,
    setBusy: useCallback((on: boolean) => store.setBusy(on), [store]),
    move: useCallback((cardId: string, columnId: string, index: number) => store.move(cardId, columnId, index), [store]),
    undo,
    store,
    /** เปิดเมนู ⋯: ถามดาวจากรายการบอร์ด */
    askStar: useCallback(() => (systemId ? void store.learnStar(() => kanbanApi.starred({ tenantId, systemId }, boardId)) : undefined), [store, systemId, tenantId, boardId]),
    fromTemplate: useCallback((tpl: { id: string; title: string }, columnId: string, title?: string) => store.fromTemplate(tpl, columnId, title), [store]),
    addCard: useCallback((columnId: string, title: string, key: string) => store.addCard(columnId, title, key), [store]),
  };
}
