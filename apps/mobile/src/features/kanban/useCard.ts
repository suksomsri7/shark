// ต่อ CardStore เข้ากับ React: เรียก API · แถบข้อความ · แผ่น/หน้าย่อยที่เปิดอยู่
//   ใช้สองที่: จอเต็มของโทรศัพท์ (c/[cardId]) และแผงขวาของแท็บเล็ตในจอบอร์ด (เปลี่ยนการ์ดโดยไม่ถอดบอร์ด ⇒ รับ cardId เป็น null ได้)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Keyboard } from "react-native";
import { ApiError } from "@/src/api/client";
import { getLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { cardWrites, kanbanApi, kanbanSystems, fileNoText, kbErrorText, kbLoadFail, newKey, type KbLabel, type KbLoadFail, type Scope } from "./api";
import { emitChanged, emitDated, emitLate, emitNoted, onChanged, onLate, onNoted } from "./bus";
import type { BoardFetch } from "./boardStore";
import { CardStore, FieldTakenError, GoneError, type CardCan, type CardData, type CardGroup, type CardNotice, type CardUndo, type Person } from "./cardStore";
import { editOver, notesOf, parkEdit, returnComment, returnEdit, startEdit, stopEdit, takeComment, takeEdit, type KeptField } from "./drafts";
import type { Picked } from "./files";
import { lateText } from "./lateText";
import { movedText } from "./movedText";
import { statusOf } from "./net";
import { personName } from "./people";
import { useKbT, type KbKey, type KbT } from "./strings";
import { useBarTimer, type Bar } from "./useBoard";

export type CardSheet = "move" | "menu" | "people" | "due" | "labels" | "detail" | "board" | "comment" | "file" | "attach" | "field" | "template";
export type CardPane = "card" | "comments" | "files";
type State = { key: string; data: CardData | null; error: KbLoadFail | null; bar: Bar<CardUndo> | null; sheet: CardSheet | null; /** ความเห็น/ไฟล์/ช่องข้อมูลของแผ่นที่เปิดอยู่ */ target: string | null; /** รูปที่เปิดเต็มจอ (id ของไฟล์) */ photo: string | null; pane: CardPane; labels: KbLabel[]; /** เปลี่ยน = ช่องความเห็นอ่านข้อความใหม่ */ rev: number; /** เพิ่ม = เปิดช่องพิมพ์ขั้นตอน (จากเมนู ⋯) */ stepAsk: number };
const blank = (key: string): State => ({ key, data: null, error: null, bar: null, sheet: null, target: null, photo: null, pane: "card", labels: [], rev: 0, stepAsk: 0 });
/** แผ่นไหนต้องมีสิทธิ์อะไร — สิทธิ์หายขณะแผ่นเปิด = แผ่นปิด */
const NEEDS: Record<Exclude<CardSheet, "comment" | "file" | "field">, keyof CardCan> = { move: "move", menu: "menu", people: "people", due: "edit", labels: "label", detail: "edit", board: "toBoard", attach: "attach", template: "template" };
/** ความเห็น/ไฟล์: ดูรายชิ้น — ชิ้นหาย (มีคนลบ) หรือทำอะไรไม่ได้แล้ว = แผ่นปิด */
export function sheetOk(d: CardData, sheet: CardSheet, target: string | null): boolean {
  if (sheet === "comment") {
    const may = d.card.comments.find((x) => x.id === target)?.may;
    return !!may && (may.edit || may.drop);
  }
  if (sheet === "file") return d.can.dropFile && d.card.files.some((x) => x.id === target);
  if (sheet === "field") return d.can.fields && !!d.card.fields?.some((x) => x.id === target);
  return d.can[NEEDS[sheet]];
}

const DENIED: Record<CardGroup, KbKey> = { move: "cannotMove", edit: "cannotEdit", label: "cannotLabel", comment: "cannotComment", archive: "cannotArchive", copy: "cannotCopy", watch: "cannotEdit", toBoard: "cannotMoveBoard", attach: "cannotAttach", template: "cannotTemplates" };
const shortName = (n: string): string => (n.length > 30 ? `${n.slice(0, 18)}…${n.slice(-10)}` : n);
function barOf(n: CardNotice, t: KbT, doneCol: string): Omit<Bar<CardUndo>, "id"> {
  switch (n.kind) {
    case "moved":
      return { text: t("moved", { col: n.col }), undo: n.undo };
    case "completed":
      return { text: t("completed", { col: doneCol }), undo: n.undo };
    case "stepGone":
      return { text: t("stepGone"), undo: n.undo };
    case "described":
      return { text: t("detailSaved"), undo: n.undo, detail: true };
    case "detailBack":
      return { text: t("backAgain"), ...(n.detail ? { detail: true as const } : {}) };
    case "undone":
    case "restored":
    case "commented":
      return { text: t(n.kind) };
    case "commentGone":
      return { text: t(n.mine ? "commentDropped" : n.kept ? "commentGoneKept" : "commentGone"), ...(n.kept ? { bad: true, long: true } : {}) };
    case "commentLong":
      return { text: t("commentLong", { n: n.over }), bad: true };
    case "fileGone":
      return { text: t(n.mine ? "fileDropped" : "fileGoneAway") };
    case "fileNo":
      return { text: [t("fileNo", { name: shortName(n.name), why: fileNoText(getLang(), n.why) }), n.n > 1 ? t("fileNoMore", { n: n.n - 1 }) : ""].filter(Boolean).join(" · "), bad: true, long: true };
    case "fileFail":
      return { text: t("fileFail", { name: shortName(n.name) }), bad: true };
    case "noWay":
      return { text: t("noWay"), bad: true };
    case "copied":
      return { text: t("copied"), undo: n.undo };
    case "copyGone":
      return { text: t("copyGone") };
    case "watching":
      return { text: t(n.on ? "watchedCard" : "unwatchedCard") };
    case "movedBoard":
      return { ...movedText(t, n.board, n.news), undo: n.undo };
    case "peopleChanged":
    case "labelsSaved":
      return { text: t(n.kind), undo: n.undo };
    case "undoGone":
      return { text: t(n.step ? "stepUndoGone" : n.detail ? "detailUndoGone" : "undoGone"), bad: true };
    case "boardStays":
      return { text: kbErrorText(n.error, "boardUndoGone"), bad: true };
    case "placedEnd":
      return { text: t("placedEnd", { col: n.col }) };
    case "labelsChanged":
      return { text: t("labelsChanged"), bad: true };
    case "conflict":
      return { text: t("conflict"), bad: true, unsent: true };
    case "datesConflict":
      return { text: t(n.kind), bad: true, long: true };
    case "fieldGone":
      return { text: t(n.kept ? "fieldGoneKept" : "fieldGone"), bad: true, long: true };
    case "fieldCleared":
      return { text: t("fieldCleared", { name: shortName(n.name) }), undo: n.undo };
    case "fieldUndoGone":
      return { text: n.old ? t("fieldUndoOld", { x: shortName(n.old) }) : t("fieldUndoGone", { name: shortName(n.name) }), bad: true, long: true };
    case "fieldUndoFail":
      return { text: kbErrorText(n.error), bad: true, undo: n.undo, again: true };
    case "repeatFailed":
      return { text: t("repeatFailed", { why: kbErrorText(n.error) }), bad: true, long: true };
    case "shelved":
      return { text: t("unsavedShelf"), bad: true, long: true, shelf: true };
    case "templateNo":
      return { text: kbErrorText(n.error), bad: true, long: true };
    case "templated":
      return { text: t("tplSaved", { name: shortName(n.name) }) };
    case "noDoneColumn":
      return { text: t("noDoneColumn"), bad: true };
    case "pickColumn":
      return { text: "" }; // ไม่ขึ้นแถบ (เปิดแผ่นแทน)
    case "denied":
      return { text: t(DENIED[n.what]), bad: true };
    case "failed":
      return { text: [kbErrorText(n.error), (n.n ?? 1) > 1 ? t("unsavedN", { n: n.n! }) : ""].filter(Boolean).join(" · "), bad: true, ...(n.error instanceof FieldTakenError ? { long: true } : {}) };
  }
}
/** โหลดบอร์ดไม่ได้ (เน็ตสะดุด บอร์ดใหญ่) แต่การ์ดบอกคอลัมน์มาแล้ว ⇒ เปิดการ์ดได้ แค่ไม่รู้ลำดับในคอลัมน์
 *  `shelved` = ครั้งล่าสุดที่อ่านบอร์ดนี้ได้ มันอยู่ในคลัง ⇒ ยังถือว่าอยู่ (เน็ตสะดุดต้องไม่ทำให้กลับมาแก้ได้) */
function boardFrom(card: Awaited<ReturnType<typeof kanbanApi.card>>, e: unknown, shelved: BoardFetch | null): BoardFetch {
  const s = statusOf(e);
  if (!card.columns || !card.role || s === 401 || s === 403 || s === 404) throw e;
  const me = { id: card.id, title: card.title, dueAt: card.dueAt, completedAt: card.completedAt, labels: card.labels, assigneeUserId: null };
  return { ...(shelved ? { archived: true as const, ...(shelved.viewerCan ? { viewerCan: shelved.viewerCan } : {}) } : {}), name: card.boardName, role: card.role, columns: card.columns.map((x) => ({ ...x, cards: x.id === card.columnId ? [me] : [] })) };
}

export type CardCtl = ReturnType<typeof useCard>;

export function useCard({ cardId, sys, tenantId }: { cardId: string | null; sys: string | null; tenantId: string }) {
  const t = useKbT();
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const key = cardId ?? "";
  const [raw, setRaw] = useState<State>(() => blank(key));
  const st = raw.key === key ? raw : blank(key);
  const env = useRef({ t, key, sheet: st.sheet });
  env.current = { t, key, sheet: st.sheet };

  const box = useMemo(() => {
    if (!cardId) return null;
    /** การ์ดใบก่อนที่ตอบช้า ห้ามเขียนทับใบที่เปิดอยู่ */
    const patch = (p: Partial<State> | ((s: State) => Partial<State>)) => {
      if (env.current.key !== cardId) return;
      setRaw((s) => {
        const cur = s.key === cardId ? s : blank(cardId);
        return { ...cur, ...(typeof p === "function" ? p(cur) : p) };
      });
    };
    let system = sys;
    let pane: CardPane = "card";
    let barId = 0;
    /** บอร์ดที่ถามรายการป้ายไปแล้ว (ย้ายการ์ดข้ามบอร์ด = ถามใหม่) */
    let labelsAsked: string | null = null;
    /** การ์ดที่อ่านได้ล่าสุด */
    let seen: Awaited<ReturnType<typeof kanbanApi.card>> | null = null;
    /** บอร์ดที่อ่านได้ครั้งล่าสุดว่าอยู่ในคลัง (null = ใช้งานอยู่/ไม่รู้) */
    let shut: { id: string; board: BoardFetch; /** รู้เพราะเซิร์ฟเวอร์ไม่ให้อ่านการ์ด (K3l) ⇒ อ่านการ์ดได้อีก = บอร์ดกลับมาแล้ว · รุ่น production ให้อ่านได้เสมอ การอ่านได้จึงไม่บอกอะไร */ refused?: true } | null = null;
    const boardOf = async (id: string): Promise<BoardFetch> => {
      const board = await kanbanApi.board(scope(), id);
      shut = board.archived ? { id, board } : null;
      return board;
    };
    const owner = `${uid}:${tenantId}`;
    const notes = notesOf(owner, cardId);
    parkEdit(notes);
    const scope = (): Scope => ({ tenantId, systemId: system! });
    /** ลิงก์ตรงไม่รู้ระบบ = ไล่ระบบบอร์ดงานของร้านจนเจอ (แบบเดียวกับ useBoard) */
    const read = async (): ReturnType<typeof kanbanApi.card> => {
      if (system) return kanbanApi.card(scope(), cardId);
      let last: unknown = new ApiError(404, "not_found", env.current.t("cardNotFound"));
      for (const s of await kanbanSystems(tenantId)) {
        try {
          const k = await kanbanApi.card({ tenantId, systemId: s.id }, cardId);
          system = s.id;
          return k;
        } catch (e) {
          if (statusOf(e) !== 404 && statusOf(e) !== 403) throw e;
          last = e;
        }
      }
      throw last;
    };
    /** แถบที่ขึ้นอยู่ · เหตุที่รอแถบย้อนกลับจบก่อน */
    let up: Bar<CardUndo> | null = null;
    let reason: (Omit<Bar<CardUndo>, "id"> & { of: string }) | null = null;
    const say = (b: Omit<Bar<CardUndo>, "id">) => {
      up = { ...b, id: ++barId };
      patch({ bar: up });
    };
    const clear = (id?: number) => {
      if (id === undefined || up?.id === id) up = null;
      patch((s) => (id === undefined || s.bar?.id === id ? { bar: null } : {}));
    };
    /** เรียกหลังแถบหาย (และหลังแถบอื่นที่ตามมากับการปิดนั้น) */
    const showReason = () => {
      if (up || !reason) return;
      const { of: _, ...b } = reason;
      reason = null;
      say(b);
    };
    const store: CardStore = new CardStore({
      api: {
        ...cardWrites(scope, cardId),
        open: async () => {
          const known = shut;
          let card: Awaited<ReturnType<typeof read>>;
          try {
            card = await read();
          } catch (e) {
            // เซิร์ฟเวอร์รุ่นถัดไป (K3l) ไม่ให้อ่านการ์ดของบอร์ดในคลัง (409): ใบที่เปิดอยู่แล้ว ถามบอร์ดว่าใช่เรื่องนี้ไหม
            if (statusOf(e) !== 409 || !seen) throw e;
            const board = await boardOf(seen.boardId);
            if (!board.archived) throw e;
            if (shut) shut.refused = true;
            return { card: seen, board };
          }
          seen = card;
          const home = card.labelBoardId ?? card.boardId;
          if (labelsAsked !== home) {
            labelsAsked = home;
            // สี + รายการป้ายของบอร์ด มาทีหลังได้ (จุดเทา · แถวป้ายยังไม่ขึ้นถ้าการ์ดไม่มีป้าย)
            kanbanApi.labels(scope(), home).then((labels) => (labelsAsked === home ? patch({ labels }) : undefined), () => void (labelsAsked = null));
          }
          return { card, board: await boardOf(card.boardId).catch((e) => boardFrom(card, e, shut?.id === card.boardId && !(shut.refused && shut === known) ? shut.board : null)) };
        },
      },
      ...(uid ? { me: uid } : {}),
      newKey,
      nowMs: () => Date.now(),
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      onData: (data) => {
        const back = !data.shelved && !!up?.shelf;
        if (back) up = null;
        // เหตุที่ไม่จริงแล้วก่อนได้บอก: บอร์ดกลับมา · ไม่มีข้อความค้างแล้ว
        if (reason?.shelf ? !data.shelved : reason?.unsent && !data.unsent.title && !data.unsent.detail) reason = null;
        patch((s) => ({ data, bar: s.bar?.shelf && !data.shelved ? null : s.bar, sheet: s.sheet && sheetOk(data, s.sheet, s.target) ? s.sheet : null, photo: data.card.files.some((f) => f.id === s.photo) ? s.photo : null }));
        if (back) showReason();
      },
      onUnsaved: () => {
        if (!up?.detail) return;
        clear();
        showReason();
      },
      onNotice: (n, late) => {
        if (n.kind === "fileFail" && pane === "files") return;
        if (n.kind === "templateNo" && env.current.sheet !== "template") return; // อ่านในแผ่นแล้วปิดเอง หรือแถบบอกไปแล้ว
        if (late && up?.undo) return void (reason = { ...barOf(n, env.current.t, ""), of: store.data?.card.title ?? "" });
        if (n.kind !== "stepGone") store.flush(); // แถบอื่นมาแทน = ย้อนการลบไม่ได้แล้ว
        if (n.kind === "pickColumn") return patch((s) => (s.data?.can.move ? { sheet: "move" } : {}));
        const done = store.data?.columns.find((x) => x.isDoneColumn)?.name ?? "";
        say(barOf(n, env.current.t, done));
      },
      // มี error = ไม่มีเนื้อหาบนจอแล้ว (เปิดไม่ได้ หรือการ์ดหาย/ถูกถอดจากบอร์ดขณะเปิดอยู่)
      onLoadError: (e) => {
        if (e !== null) pane = "card";
        patch(e === null ? { error: null } : { error: kbLoadFail(e), data: null, sheet: null, photo: null, pane: "card" });
      },
      onWritten: (boardId) => emitChanged("card", boardId),
      onDated: () => emitDated(cardId),
      notes,
      onLateFail: (title) => emitLate({ owner, cardId, title }),
    });
    /** ปิดจอทั้งที่ยังไม่ได้บอกเหตุ = จออื่นบอก */
    const leave = () => {
      if (reason) emitLate({ owner, cardId, title: reason.of });
      reason = null;
    };
    return { store, patch, scope, /** หน้าย่อยที่เปิดอยู่ */ setPane: (p: CardPane) => {
      pane = p;
      patch({ pane: p });
    }, say, clear, showReason, leave, notes, owner, sys: () => system, /** บอร์ดที่รู้ว่าอยู่ในคลังเพิ่งเปลี่ยนสถานะ = ถูกกู้แล้ว */ unshut: () => void (shut = null) };
  }, [cardId, sys, tenantId, uid]);

  const store = box?.store;
  const boardId = st.data?.card.boardId;
  /** ใบสะท้อน: ป้ายและช่องข้อมูลเป็นของบอร์ดต้นฉบับ */
  const homeId = st.data?.card.labelBoardId;
  useEffect(() => {
    if (!store || !box) return;
    store.setAlive(true);
    void store.load();
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") void store.load(true);
      // iOS แจ้ง "inactive" แค่ดึงศูนย์แจ้งเตือนลงมา — ยังไม่ได้ออกจากแอป ห้ามส่งคำสั่งลบ
      else if (s === "background" && store.flush()) {
        box.clear();
        box.showReason();
      }
    });
    // จอก่อนหน้าของการ์ดใบนี้ปิดไปแล้วคำสั่งเพิ่งล้ม
    const off = onLate(box.owner, cardId, (l) => {
      store.refresh();
      box.patch((s) => ({ rev: s.rev + 1 }));
      box.say({ text: lateText(l, env.current.t), bad: true });
    });
    const unheard = onNoted(box.notes, () => box.patch((s) => ({ rev: s.rev + 1 })));
    return () => {
      app.remove();
      off();
      unheard();
      box.leave();
      store.setAlive(false);
      store.flush(); // ออกจากจอ = ลบจริง (คำสั่งยังส่งต่อจนจบ)
    };
  }, [store, box, cardId]);
  useEffect(() => {
    if (!store || !box || !boardId) return;
    const again = () => void store.load(true);
    const shelf = () => {
      box.unshut();
      again();
    };
    const offs = [onChanged("board", boardId, again), onChanged("home", boardId, again), onChanged("shelf", boardId, shelf), ...(homeId && homeId !== boardId ? [onChanged("board", homeId, again)] : [])];
    return () => offs.forEach((off) => off());
  }, [store, box, boardId, homeId]);

  const closeBar = useCallback(
    (id?: number) => {
      box?.clear(id);
      store?.flush(); // หลังปิดแถบ: แถบที่รออยู่ขึ้นต่อจากนี้
      box?.showReason();
    },
    [store, box],
  );
  useBarTimer(st.bar, closeBar);

  return {
    ...st,
    store,
    tenantId,
    /** ระบบของการ์ด (ลิงก์ตรง = รู้หลังโหลด) */
    systemId: box?.sys() ?? null,
    reload: async () => void (await store?.load()),
    closeBar,
    undo: () => {
      const u = st.bar?.undo;
      if (!u) return;
      box?.clear();
      store?.undo(u);
      if (u.kind !== "board") box?.showReason(); // ย้อนข้ามบอร์ดบอกผลทีหลัง — ขึ้นตอนนี้จะถูกทับ
    },
    retry: () => {
      box?.patch({ error: null });
      void store?.load();
    },
    openSheet: (sheet: CardSheet | null, target: string | null = null) => {
      Keyboard.dismiss(); // ช่องชื่อ/ขั้นตอนที่พิมพ์ค้างอยู่บันทึกก่อน
      box?.patch({ sheet, target });
    },
    askStep: () => box?.patch((s) => ({ stepAsk: s.stepAsk + 1 })),
    setPane: (pane: CardPane) => {
      Keyboard.dismiss();
      box?.setPane(pane);
    },
    /** ข้อความในช่องความเห็น — ไม่อยู่ใน state ของจอ (พิมพ์แล้วไม่ต้องวาดทั้งจอ) และจำต่อการ์ด */
    comment: () => box?.notes.editing?.text ?? box?.notes.comment ?? "",
    setComment: (x: string) => {
      const e = box?.notes.editing;
      if (e && e.text !== x) Object.assign(e, { text: x, key: null }); // คนละข้อความ = คีย์กันซ้ำคนละตัว
      else if (box && !e) box.notes.comment = x;
    },
    /** ความเห็นที่กำลังแก้อยู่ในช่องพิมพ์ */
    editing: box?.notes.editing?.id ?? null,
    /** ข้อที่แก้ไม่สำเร็จ ข้อความพักไว้ */
    keptEdit: (id: string): boolean => box?.notes.edits.has(id) ?? false,
    editComment: (id: string) => {
      const row = box?.store.data?.card.comments.find((x) => x.id === id);
      if (!box || !row?.may?.edit) return;
      startEdit(box.notes, id, row.body);
      box.patch((s) => ({ rev: s.rev + 1 }));
    },
    cancelEdit: () => {
      const id = box?.notes.editing?.id;
      if (!box || !id) return;
      stopEdit(box.notes, id);
      box.patch((s) => ({ rev: s.rev + 1 }));
    },
    /** จอถามยืนยันแล้ว */
    dropComment: (id: string) => {
      if (!box) return;
      stopEdit(box.notes, id);
      box.patch((s) => ({ rev: s.rev + 1 }));
      box.store.dropComment(id);
    },
    /** ที่พิมพ์ในช่องข้อมูลแล้วยังไม่ได้บันทึก · null = ไม่มี */
    keptField: (id: string): KeptField | null => box?.notes.fields.get(id) ?? null,
    keepField: (id: string, kept: KeptField | null) => {
      if (!box || (!kept && !box.notes.fields.has(id))) return;
      if (!kept) box.notes.fields.delete(id);
      else box.notes.fields.set(id, kept);
      emitNoted(box.notes);
    },
    /** ปิดแผ่นไปก่อนแล้วคำขอล้ม */
    fail: (e: unknown) => box?.say({ text: kbErrorText(e), bad: true }),
    attach: (files: Picked[]) => box?.store.attach(files),
    /** รูปเต็มจอ */
    showPhoto: (photo: string | null) => box?.patch({ photo }),
    me: user ? ({ userId: user.id, name: personName(user.name, user.id) } satisfies Person) : null,
    /** op comments.create — ช่องว่างทันที · ส่งไม่สำเร็จ = ข้อความกลับมาในช่อง */
    send: async () => {
      if (!box?.store.data?.can.comment) return;
      const { patch, notes } = box;
      const bump = () => patch((s) => ({ rev: s.rev + 1 }));
      if (notes.editing) {
        // op comments.update
        const over = editOver(notes);
        if (over) return box.say(barOf({ kind: "commentLong", over }, t, ""));
        const e = takeEdit(notes, newKey);
        if (!e) return;
        bump();
        if (e.same) return;
        try {
          await box.store.editComment(e.was.id, e.body, e.key);
        } catch (err) {
          returnEdit(notes, e, err, err instanceof GoneError);
          bump();
        }
        return;
      }
      const out = takeComment(notes, newKey);
      if (!out) return;
      bump();
      try {
        await box.store.comment(out.text, user?.name ?? "", out.key);
      } catch (e) {
        returnComment(notes, out, e);
        bump();
      }
    },
    /** แผ่นป้าย: รายการป้าย + ค่าล่าสุดของการ์ด (การ์ดรู้แค่ชื่อป้าย ต้องตรงกับรายการชุดเดียวกัน) */
    loadLabels: async () => {
      if (!box || !boardId) return;
      const from = st.data?.card.labelBoardId;
      // การ์ดสะท้อนจากบอร์ดที่เราไม่ได้อยู่: เพิ่มป้ายไม่ได้ แต่ยังเอาป้ายที่ติดอยู่ออกได้
      const none = (e: unknown): KbLabel[] => {
        if (from && (statusOf(e) === 403 || statusOf(e) === 404)) return [];
        throw e;
      };
      const [labels] = await Promise.all([kanbanApi.labels(box.scope(), from ?? boardId).catch(none), box.store.load(true)]);
      box.patch({ labels });
    },
    /** แผ่นย้ายไปบอร์ดอื่น: บอร์ดที่เพิ่มการ์ดได้ (ไม่รวมบอร์ดนี้) · คอลัมน์ของบอร์ดปลายทาง */
    otherBoards: async () => (box ? (await kanbanApi.boards(box.scope())).filter((b) => b.id !== boardId && b.viewerCan?.createCard === true).map((b) => ({ id: b.id, name: b.name, open: b.visibility === "TENANT" })) : []),
    columnsOf: async (id: string) => (box ? (await kanbanApi.board(box.scope(), id)).columns : []),
    /** แผ่นผู้รับผิดชอบ: คนที่เลือกได้ + ค่าล่าสุดของการ์ด */
    assignable: () => (box && boardId ? Promise.all([kanbanApi.assignable(box.scope(), boardId), box.store.load(true)]).then(([l]) => l) : Promise.resolve([])),
  };
}
