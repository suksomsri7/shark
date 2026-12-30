// ประตูแอปของบอร์ดงาน — /api/mobile/v1/kanban/* (CONTRACT 8.1)
// TODO(B5): เปลี่ยนไปใช้ตัวเรียก API กลางเมื่อฐานส่ง — จุดเดียวคือฟังก์ชัน `call` ข้างล่าง
//   ทำไมไม่ใช้ `api()` ของ client.ts ตรง ๆ: ใส่ header เพิ่มไม่ได้ (X-Shark-System · Idempotency-Key) และอ่าน error แบบ { error: "รหัส" }
//   แต่ซองของประตูนี้คือ { error: { code, message_th, message_en } }
import { ApiError, BASE_URL, api } from "@/src/api/client";
import { getLang, type Lang } from "@/src/i18n";
import { getToken } from "@/src/lib/session";
import type { ArchApi } from "./archiveStore";
import type { BoardFetch, ManageApi, ManyApi, ManyResult } from "./boardStore";
import { FieldTakenError, type ApiMoved, type CardApi, type CardInfo, type Person } from "./cardStore";
import { boardViewOf, type ApiBoardView, type BoardViewsApi } from "./boardViews";
import { allCalOf, allCalQuery, boardCalOf, boardCalQuery, type AllCal, type ApiAllCal, type ApiBoardCal, type CalData, type CalQuery } from "./calView";
import { fieldText } from "./fieldValue";
import { blockOf } from "./gate";
import { FILE_MAX_MB, FileError, FILES_PER_CARD, bodyOf, UPLOAD_MS, type FileNo } from "./files";
import type { InboxItem } from "./home";
import type { HomeApi } from "./homeStore";
import type { Anchors, BoardRole, KbCard, KbColumn } from "./model";
import { CALL_MS, clashed, inProgress, isUnknownOp, ShelvedError, SLOW_CALL_MS, statusOf, withDeadline } from "./net";
import type { ApiView, OvPage, ViewsApi } from "./overview";
import type { Dates, Truth } from "./planStore";
import { named } from "./people";
import { outgoing } from "./richtext";
import type { SearchQuery } from "./search";
import type { ApiAging, ApiOverdue, ApiThroughput, ApiWorkload, OpenCounts } from "./reports";
import type { ApiRuleFull } from "./ruleForm";
import type { DryResult, Item, RuleFormApi } from "./ruleFormStore";
import type { RulesApi, RunsApi } from "./rulesStore";
import { ViewClashError, ViewGoneError, ViewUnkeptError } from "./boardViews";
import { FieldClashError, ItemGoneError, NameClashError, type SetApi } from "./settingsStore";
import type { ShelfApi } from "./shelfStore";
import { kbTranslate, type KbKey } from "./strings";
import { timelineOf, timelineQuery, type ApiTimeline, type TimeData, type TimeQuery } from "./timeView";
import { summaryOf, type ApiSummary, type BoardSummary, type OpenCard } from "./summary";
import { archiveOf, boardCanOf, boardOf, cardOf, cardTemplateOf, type ApiCardTemplate, type CardTemplate, createCaps, hasMenuCan, hitOf, memberOf, overviewOf, previewOf, setLabelOf, shelvedOf, systemsShown, tasksOf, templateOf, torn, updateBody, type AccessPreview, type ApiArchive, type ApiRule, type ApiRuns, type ApiShelved, ruleOf, runsOf, type ApiBoard, type ApiCardBack, type ApiCardField, type ApiCardFull, type ApiSetField, cardFieldOf, setFieldOf, type ApiFile, fileOf, type ApiHit, type ApiMember, type ApiMyTasks, type ApiOverview, type ApiTemplate, type KbLabel, type Template, type Unit } from "./wire";

export type { KbLabel, Template, Unit };

export class KanbanApiError extends ApiError {
  messageEn?: string;
  /** 429: เซิร์ฟเวอร์ให้รอกี่วินาที */
  retryAfterSec?: number;
  /** 422 validation: ช่องที่ไม่ผ่าน (`error.details[].path` เช่น `actions.0`) */
  paths?: string[];
  constructor(status: number, code: string, messageTh?: string, messageEn?: string) {
    super(status, code, messageTh);
    this.messageEn = messageEn;
  }
}

/** รหัสกันกดซ้ำ — ออกใหม่ 1 ตัวต่อการกด 1 ครั้ง (Hermes ไม่มี crypto.randomUUID · ใช้กันซ้ำเท่านั้น ไม่ใช่ความลับ) */
export function newKey(): string {
  const r = () => Math.random().toString(36).slice(2, 12);
  return `kb-${Date.now().toString(36)}-${r()}${r()}`;
}

/** ร้าน + ระบบของบอร์ดที่เปิดอยู่ — จับไว้ตอนเปิดจอ (สลับร้านกลางทาง คำสั่งที่ค้างต้องไปร้านเดิม ไม่ใช่ร้านใหม่) */
export type Scope = { tenantId: string; systemId: string };
type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
type CallOpts = { scope: Scope; ms?: number; query?: Record<string, string>; body?: unknown; key?: string; /** ผู้เรียกยกเลิกได้ (ค้นหา) */ stop?: AbortSignal };

const call = <T,>(method: Method, path: string, o: CallOpts): Promise<T> => withDeadline(o.ms ?? CALL_MS, async (signal) => (await send<T>(method, path, o, signal)).data, o.stop);
/** ทั้งซอง — ยอดรวมของการค้นหาอยู่ข้าง `data` */
const callAll = <T,>(method: Method, path: string, o: CallOpts) => withDeadline(o.ms ?? CALL_MS, (signal) => send<T>(method, path, o, signal), o.stop);
const callWhole = <T,>(path: string, o: CallOpts) => callAll<T>("GET", path, o);
/** แปลง `data` โดยคงเครื่องหมาย "คำตอบเดิมของคีย์นี้" */
const withReplay = <T, R extends object>(r: Envelope<T>, of: (x: T) => R): R & { replayed?: true } => ({ ...of(r.data), ...(r.replayed ? { replayed: true as const } : {}) });

/** `data` + ช่องระดับบนที่จอใช้ (search · boards.list) */
type Envelope<T> = { data: T; /** คำตอบเดิมของคีย์นี้ ไม่ได้ทำใหม่ (หัว Idempotent-Replayed) */ replayed?: boolean; total?: number; truncated?: boolean; viewerCan?: { createBoard?: boolean } | null };
async function send<T>(method: Method, path: string, o: CallOpts, signal: AbortSignal): Promise<Envelope<T>> {
  const token = await getToken();
  const headers: Record<string, string> = { "content-type": "application/json", "X-Shark-System": o.scope.systemId, "x-tenant-id": o.scope.tenantId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (method !== "GET") headers["Idempotency-Key"] = o.key ?? newKey();
  const qs = o.query ? `?${new URLSearchParams(o.query).toString()}` : "";
  const res = await fetch(`${BASE_URL}/api/mobile/v1/kanban${path}${qs}`, { method, headers, signal, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
  const json = (await res.json().catch(() => null)) as Partial<Envelope<T>> & { error?: { code?: string; message_th?: string; message_en?: string; details?: { path?: unknown }[] } } | null;
  if (!res.ok || !json) {
    const e = new KanbanApiError(res.status, json?.error?.code ?? "error", json?.error?.message_th, json?.error?.message_en);
    if (res.status === 429) e.retryAfterSec = Number(res.headers.get("retry-after")) || undefined;
    if (Array.isArray(json?.error?.details)) e.paths = json.error.details.map((d) => String(d?.path ?? ""));
    throw e;
  }
  return (method !== "GET" && res.headers?.get("idempotent-replayed") === "true" ? { ...json, replayed: true } : json) as Envelope<T>;
}

const FILE_NO: Record<FileNo, KbKey> = { type: "fileType", big: "fileBig", empty: "fileEmpty", full: "fileFull", gone: "fileGone", heic: "fileHeic", broken: "fileBroken", left: "fileLeft" };
/** เหตุที่แนบไฟล์ไม่ได้ เป็นภาษาคน พร้อมขีดจำกัดจริง */
export const fileNoText = (lang: Lang, why: FileNo): string => kbTranslate(lang, FILE_NO[why], { mb: FILE_MAX_MB, max: FILES_PER_CARD });
/** ค่าของช่องในข้อความ (ช่องข้อความยาวได้ 500) */
const TAKEN_MAX = 60;
/** ข้อผิดพลาด → ข้อความในจอ ตามภาษา (ข้อความของเซิร์ฟเวอร์มาก่อน เช่น "คอลัมน์เต็ม (5/5) — ปิดงานที่ค้างก่อน") · `other` = ใช้เมื่อเซิร์ฟเวอร์ไม่มีข้อความที่ขึ้นจอได้ */
export function kbErrorText(e: unknown, other: KbKey = "failed"): string {
  const lang = getLang();
  if (e instanceof ShelvedError) return kbTranslate(lang, "shelfHere");
  if (e instanceof FieldTakenError) {
    const x = fieldText(e.now, lang);
    return x === "—" ? kbTranslate(lang, "fieldTakenEmpty") : kbTranslate(lang, "fieldTaken", { x: x.length > TAKEN_MAX ? `${x.slice(0, TAKEN_MAX)}…` : x });
  }
  if (e instanceof FieldClashError) return kbTranslate(lang, "fieldClashLate");
  if (e instanceof ItemGoneError) return kbTranslate(lang, e.what === "template" ? "tplGone" : "viewGone");
  if (e instanceof ViewGoneError) return kbTranslate(lang, "viewGone");
  if (e instanceof ViewUnkeptError) return kbTranslate(lang, "viewUnkept");
  if (e instanceof ViewClashError) return kbTranslate(lang, "viewClash");
  if (e instanceof NameClashError) return kbTranslate(lang, "nameClash", { x: e.theirs });
  if (e instanceof FileError) return fileNoText(lang, e.why);
  if (e instanceof ApiError && e.status === 413) return fileNoText(lang, "big"); // โฮสต์ตัดคำขอใหญ่ก่อนถึงระบบเรา (ไม่มีซองของเรา)
  if (!(e instanceof ApiError)) return kbTranslate(lang, "offline");
  if (e.status === 401) return kbTranslate(lang, "signedOut");
  // รหัสกันกดซ้ำเป็นเรื่องภายใน — ห้ามข้อความเทคนิคของเซิร์ฟเวอร์หลุดถึงจอ
  if (inProgress(e)) return kbTranslate(lang, "stillWorking");
  if (e.code === "idempotency_outcome_unknown") return kbTranslate(lang, "notSure");
  if (e.code.startsWith("idempotency_")) return kbTranslate(lang, "failed");
  const own = lang === "en" ? (e instanceof KanbanApiError ? e.messageEn : undefined) : e.detail;
  // ข้อความที่เขียนให้ผู้เชื่อมต่อ API ("… POST /cards/{id}/move" · "`details` holds …") ห้ามถึงจอ
  return own && !/\b(GET|POST|PATCH|PUT|DELETE) \/|`/.test(own) ? own : kbTranslate(lang, own?.includes("`") && clashed(e) ? "changedFirst" : other);
}

/** เปิดจอไม่สำเร็จ — `offline` = ต่อเซิร์ฟเวอร์ไม่ได้ (ไม่มีคำตอบกลับมาเลย) */
export type KbLoadFail = { text: string; offline: boolean };
export function kbLoadFail(e: unknown): KbLoadFail {
  const down = e instanceof ApiError && e.status >= 500; // เซิร์ฟเวอร์ล้ม: ข้อความกลาง ๆ ไม่ใช้ข้อความระบบ
  return { text: down ? kbTranslate(getLang(), "loadFailed") : kbErrorText(e), offline: !(e instanceof ApiError) };
}

const id = encodeURIComponent;

// ───────── ชนิดของคำตอบ (src/lib/modules/kanban/api/serialize.ts — เฉพาะช่องที่จอใช้) ─────────
type ApiCard = Omit<KbCard, "mirror"> & { columnId: string; isMirror?: boolean };
type ApiColumn = Omit<KbColumn, "cards"> & { cards: ApiCard[] };
type ApiBoardOpen = Omit<ApiBoard, "viewerCan"> & { watching?: boolean; role: BoardRole; columns: ApiColumn[]; viewerCan?: Record<string, unknown> | null };
type ApiTable = { rows: { id: string; assignees: { userId: string; name: string }[] }[] };

// 🔴 ตัด description ทิ้งตั้งแต่ตรงนี้ (ค่าที่คืนอาจเป็น HTML — ห้ามเรนเดอร์)
const slim = (k: ApiCard): KbCard => ({
  id: k.id,
  title: k.title,
  dueAt: k.dueAt ?? null,
  completedAt: k.completedAt ?? null,
  labels: Array.isArray(k.labels) ? k.labels : [],
  assigneeUserId: k.assigneeUserId ?? null,
  ...(k.isMirror ? { mirror: true as const } : {}),
});

/** การ์ดทั้งใบ = cards.detail + cards.get (ดู wire.ts) */
async function readCard(scope: Scope, cardId: string, again = false): Promise<CardInfo & { columns?: ApiCardFull["columns"] }> {
  const path = `/cards/${id(cardId)}`;
  const [full, back] = await Promise.all([call<ApiCardFull>("GET", `${path}/detail`, { scope }), call<ApiCardBack>("GET", path, { scope })]);
  if (torn(full, back) && !again) return readCard(scope, cardId, true);
  return { ...cardOf(cardId, full, back), columns: full.columns };
}

/** รู้แล้วว่าเซิร์ฟเวอร์รุ่นนี้มีอะไร — จำไว้จนปิดแอป */
const caps = createCaps();
/** เซิร์ฟเวอร์ค้นเฉพาะบอร์ดด้วย id ได้ไหม (รู้จากคำตอบอ่านล่าสุด) */
export const searchById = (): boolean => caps.search();

/** คำสั่งเขียนของการ์ดใบเดียว (ผูกกับ CardStore) */
export function cardWrites(scope: () => Scope, cardId: string): Omit<CardApi, "open"> {
  const c = `/cards/${id(cardId)}`;
  const w = <T,>(method: Method, path: string, key: string, body?: unknown) => call<T>(method, path, { scope: scope(), key, body });
  return {
    /** op cards.move */
    move: (toColumnId, anchors, key) => w("POST", `${c}/move`, key, { toColumnId, ...anchors }),
    /** op cards.complete */
    complete: (key) => w("POST", `${c}/complete`, key),
    /** op cards.update */
    update: (patch, key) => w("PATCH", c, key, updateBody(patch)),
    /** op cards.setDue */
    setDue: (dueAt, key) => w("POST", `${c}/due`, key, { dueAt }),
    /** op cards.recurrence.set */
    setRepeat: (rule, key) => w("PUT", `${c}/recurrence`, key, { rule }),
    /** op cards.fields.set */
    setField: async (fieldId, value, key, version) => cardFieldOf(await w<ApiCardField>("PUT", `${c}/fields/${id(fieldId)}`, key, { value, ...(version ? { ifContentVersion: version } : {}) })),
    /** op cards.reopen · null = เซิร์ฟเวอร์ยังไม่มีคำสั่งนี้ */
    reopen: (key) => caps.withFallback<{ columnId: string; columnName: string } | null>("cards.reopen", () => w("POST", `${c}/reopen`, key), async () => null),
    // คำขอที่เซิร์ฟเวอร์ไม่รู้จักไม่ถึงชั้นกันซ้ำ ⇒ ทางเดิมใช้คีย์เดียวกันได้
    /** op cards.assignees.change · ถอย: cards.assignees.set */
    setPeople: ({ add, remove, all }, key) => caps.withFallback("cards.assignees.change", () => w("PATCH", `${c}/assignees`, key, { add, remove }), () => w("PUT", `${c}/assignees`, key, { userIds: all })),
    /** op cards.labels.change · ถอย: cards.labels.set */
    setLabels: ({ add, remove, all }, key) => caps.withFallback("cards.labels.change", () => w("PATCH", `${c}/labels`, key, { add, remove }), () => w("PUT", `${c}/labels`, key, { labelIds: all })),
    /** op cards.archive */
    archive: (key) => w("DELETE", c, key, { confirm: true, reason: "เก็บเข้าคลังจากแอป Lekha" }),
    /** op cards.restore */
    restore: (key) => w("POST", `${c}/restore`, key),
    /** op cards.duplicate */
    duplicate: (key) => w("POST", `${c}/duplicate`, key),
    /** op cards.archive (ของสำเนาที่เพิ่งทำ) */
    dropCopy: (copyId, key) => w("DELETE", `/cards/${id(copyId)}`, key, { confirm: true, reason: "ย้อนกลับการทำสำเนาจากแอป Lekha" }),
    /** op templates.cards.create — แม่แบบของบอร์ดที่การ์ดอยู่ */
    saveTemplate: (name, key) => w("POST", `${c}/card-templates`, key, { name }),
    /** op cards.watch / cards.unwatch */
    watch: (on, key) => w(on ? "PUT" : "DELETE", `${c}/watch`, key),
    /** op cards.moveToBoard */
    toBoard: (boardId, columnId, key) => w<ApiMoved>("POST", `${c}/move-to-board`, key, { boardId, columnId }),
    /** op undo (ของการย้ายข้ามบอร์ด) */
    undoToken: (token, key) => w("POST", "/undo", key, { token }),
    /** op checklists.create */
    addChecklist: (title, key) => w("POST", `${c}/checklists`, key, { title }),
    /** op checklist-items.create */
    addStep: (listId, text, key) => w("POST", `/checklists/${id(listId)}/items`, key, { text }),
    /** op checklist-items.update */
    tickStep: (stepId, done, key) => w("PATCH", `/checklist-items/${id(stepId)}`, key, { done }),
    /** op checklist-items.delete */
    dropStep: (stepId, key) => w("DELETE", `/checklist-items/${id(stepId)}`, key),
    /** op comments.create */
    comment: (body, key) => w("POST", `${c}/comments`, key, { body }),
    /** op comments.update (เฉพาะผู้เขียน) */
    editComment: async (commentId, body, key) => {
      const r = await w<{ body: string; editedAt: string | null }>("PATCH", `/comments/${id(commentId)}`, key, { body });
      return { body: r.body, edited: !!r.editedAt };
    },
    /** op comments.delete — ไม่มีคำสั่งกู้คืน */
    dropComment: (commentId, key) => w("DELETE", `/comments/${id(commentId)}`, key),
    /** op attachments.create — เนื้อไฟล์อ่านตอนส่ง (ลองใหม่ = อ่านไฟล์เดิมในเครื่องอีกครั้ง) */
    attach: async (file, key, still) => {
      const body = await bodyOf(file);
      if (still && !(await still())) throw new FileError("left");
      const r = await call<ApiFile>("POST", `${c}/attachments`, { scope: scope(), key, ms: UPLOAD_MS, body });
      return fileOf(r, r.uploadedByName);
    },
    still: () => {
      const then = getToken();
      return async () => (await then) === (await getToken());
    },
    /** op attachments.delete — ไม่มีคำสั่งกู้คืน */
    dropFile: (fileId, key) => w("DELETE", `/attachments/${id(fileId)}`, key),
  };
}

type ApiInbox = Omit<InboxItem, "systemId">;
const inboxOf = (x: ApiInbox): ApiInbox => ({ id: x.id, title: x.title, note: x.note, source: x.source, createdAt: x.createdAt });

/** คำสั่งของหน้าแรก (ผูกกับ HomeStore) */
export function homeApi(tenantId: string, sys: string | null = null): HomeApi {
  const at = (systemId: string): Scope => ({ tenantId, systemId });
  const make = new Map<string, boolean>();
  return {
    canMake: (systemId) => make.get(systemId) ?? null,
    systems: async () => systemsShown(await kanbanSystems(tenantId), sys),
    /** op my-tasks (ของตัวเอง) — จัดกลุ่มใหม่ที่จอตามเวลาปัจจุบัน จึงใช้แค่รายการ */
    tasks: async (sys) => {
      const r = await call<ApiMyTasks>("GET", "/my-tasks", { scope: at(sys) });
      caps.saw(r.truncated !== undefined);
      return tasksOf(r);
    },
    /** op inbox.list */
    inbox: async (sys) => (await call<ApiInbox[]>("GET", "/inbox", { scope: at(sys) })).map(inboxOf),
    /** op boards.list */
    boards: async (sys) => {
      const r = await callWhole<ApiBoard[]>("/boards", { scope: at(sys) });
      sawBoards(r);
      if (typeof r.viewerCan?.createBoard === "boolean") make.set(sys, r.viewerCan.createBoard);
      else make.delete(sys);
      return r.data.map(boardOf);
    },
    /** op overview — group=board + due=overdue ⇒ `groups` = การ์ดที่เลยกำหนดของแต่ละบอร์ด · `boards[].count` = ค้างทั้งหมด ไม่ขึ้นกับตัวกรอง */
    counts: async (sys) => {
      const r = await call<ApiOverview>("GET", "/overview", { scope: at(sys), ms: SLOW_CALL_MS, query: { group: "board", due: "overdue", pageSize: "1" } });
      const late = new Map((r.groups ?? []).map((g) => [g.key, g.rowIds.length]));
      return Object.fromEntries(r.boards.map((b) => [b.id, { open: b.count, late: late.get(b.id) ?? 0 }]));
    },
    /** op boards.get */
    board: (sys, boardId) => kanbanApi.board(at(sys), boardId),
    /** op cards.complete */
    complete: (sys, cardId, key) => call("POST", `/cards/${id(cardId)}/complete`, { scope: at(sys), key }),
    /** op undo */
    undo: (sys, token, key) => call("POST", "/undo", { scope: at(sys), key, body: { token } }),
    /** op inbox.dismiss */
    dismiss: (sys, itemId, key) => call("POST", `/inbox/${id(itemId)}/dismiss`, { scope: at(sys), key }),
    /** op inbox.reopen */
    reopen: (sys, itemId, key) =>
      caps.withFallback("inbox.reopen", () => call("POST", `/inbox/${id(itemId)}/reopen`, { scope: at(sys), key }), async () => {
        throw new KanbanApiError(404, "not_found");
      }),
    canReopen: caps.inboxReopen,
    canNote: caps.note,
    /** op inbox.move */
    place: (to, itemId, key) => call("POST", `/inbox/${id(itemId)}/move`, { scope: at(to.systemId), key, body: { boardId: to.boardId, columnId: to.columnId } }),
    /** op inbox.quickAdd */
    note: async (sys, title, key, note) => withReplay(await callAll<ApiInbox>("POST", "/inbox", { scope: at(sys), key, body: { title, ...(note ? { note } : {}) } }), inboxOf),
    /** op cards.create */
    create: async (to, task, key) =>
      withReplay(
        await callAll<{ id: string }>("POST", `/boards/${id(to.boardId)}/cards`, {
          scope: at(to.systemId),
          key,
          body: { columnId: to.columnId, title: task.title, dueAt: task.dueAt, assigneeUserId: task.assigneeUserId, ...(task.description ? { description: outgoing(task.description) } : {}) },
        }),
        (x) => ({ id: x.id }),
      ),
  };
}

export type NewBoard = { name: string; visibility: "PRIVATE" | "TENANT"; template?: string; unitId?: string };
const sawBoards = (r: Envelope<unknown>): void => {
  if (typeof r.viewerCan?.createBoard === "boolean") caps.sawSearch(true);
};

export const kanbanApi = {
  /** op cards.detail + cards.get */
  card: readCard,
  /** คนที่เลือกเป็นผู้รับผิดชอบได้ — op boards.assignees.list (ครบทั้งร้าน) · ถอย: boards.table (คนที่มีงานในบอร์ด)
   *  บวก boards.members.list เสมอ: มีตำแหน่งในร้าน (ผู้ดูแลบอร์ดเท่านั้น คนอื่น 403 = ไม่มีตำแหน่ง) */
  assignable: async (scope: Scope, boardId: string): Promise<(Person & { role?: string })[]> => {
    const at = `/boards/${id(boardId)}`;
    const [m, p] = await Promise.allSettled([
      call<{ userId: string; name: string; tenantRole: string }[]>("GET", `${at}/members`, { scope }),
      caps.withFallback("boards.assignees.list", async () => ({ all: true, list: (await call<Person[]>("GET", `${at}/assignees`, { scope })).map(named) }), async () => ({ all: false, list: await kanbanApi.people(scope, boardId) })),
    ]);
    if (p.status === "rejected" && m.status === "rejected") throw p.reason;
    const members = m.status === "fulfilled" ? m.value.map(named) : [];
    const role = new Map(members.map((x) => [x.userId, x.tenantRole]));
    if (p.status === "fulfilled" && p.value.all) return p.value.list.map((x) => ({ userId: x.userId, name: x.name, role: role.get(x.userId) }));
    const out = new Map<string, Person & { role?: string }>(members.map((x) => [x.userId, { userId: x.userId, name: x.name, role: x.tenantRole }]));
    if (p.status === "fulfilled") for (const x of p.value.list) if (!out.has(x.userId)) out.set(x.userId, { userId: x.userId, name: x.name });
    return [...out.values()];
  },
  /** op boards.list */
  boards: async (scope: Scope) => {
    const r = await callWhole<ApiBoard[]>("/boards", { scope });
    sawBoards(r);
    return r.data;
  },
  /** op units.list — รุ่นก่อนไม่มี หรือคนนี้สร้างบอร์ดไม่ได้ (403) = ไม่มีให้เลือก */
  units: (scope: Scope): Promise<Unit[]> =>
    caps.withFallback("units.list", async () => (await call<Unit[]>("GET", "/units", { scope })).map((x) => ({ id: x.id, name: x.name })), async () => []).catch((e) => {
      if (e instanceof ApiError && e.status === 403) return [];
      throw e;
    }),
  /** op boards.get */
  board: async (scope: Scope, boardId: string): Promise<BoardFetch> => {
    const b = await call<ApiBoardOpen>("GET", `/boards/${id(boardId)}`, { scope });
    if (hasMenuCan(b.viewerCan)) caps.sawSearch(true);
    return { ...(b.status === "ARCHIVED" ? { archived: true as const } : {}), name: b.name, role: b.role, viewerCan: boardCanOf(b.viewerCan), ...(typeof b.watching === "boolean" ? { watching: b.watching } : {}), ...(hasMenuCan(b.viewerCan) ? { starred: b.starred === true } : {}), columns: b.columns.map((x) => ({ id: x.id, name: x.name, isDoneColumn: x.isDoneColumn, cards: x.cards.map(slim) })) };
  },
  /** ดาวของฉัน — op boards.list (เฉพาะเซิร์ฟเวอร์ก่อน K3d ที่ boards.get ตอบ starred เป็น false เสมอ) */
  starred: async (scope: Scope, boardId: string): Promise<boolean | null> => (await kanbanApi.boards(scope)).find((b) => b.id === boardId)?.starred ?? null,
  /** op boards.create */
  makeBoard: (scope: Scope, b: NewBoard, key: string) => call<{ id: string }>("POST", "/boards", { scope, key, body: b }),
  /** op templates.list */
  templates: async (scope: Scope): Promise<Template[]> => (await call<ApiTemplate[]>("GET", "/templates", { scope })).map(templateOf),
  /** op search */
  search: async (scope: Scope, query: SearchQuery, stop: AbortSignal) => {
    const r = await callWhole<ApiHit[]>("/search", { scope, query, stop });
    caps.sawSearch(typeof r.truncated === "boolean");
    return { items: r.data.map(hitOf), total: r.total ?? r.data.length, ...(typeof r.truncated === "boolean" ? { truncated: r.truncated } : {}) };
  },
  /** op labels.list — ใช้สีของป้าย (boards.get คืนแค่ชื่อป้าย) */
  labels: (scope: Scope, boardId: string) => call<KbLabel[]>("GET", `/boards/${id(boardId)}/labels`, { scope }),
  /** op boards.table — ใช้ชื่อผู้รับผิดชอบ (boards.get คืนแค่ userId) */
  people: async (scope: Scope, boardId: string): Promise<{ userId: string; name: string }[]> => {
    const r = await call<ApiTable>("GET", `/boards/${id(boardId)}/table`, { scope, ms: SLOW_CALL_MS, query: { pageSize: "500" } });
    return r.rows.flatMap((x) => x.assignees.map(named));
  },
  /** op cards.move */
  move: (scope: Scope, cardId: string, toColumnId: string, anchors: Anchors, key: string) =>
    call<{ columnId: string; completedAt: string | null; placedAt?: "between" | "end"; undoToken?: string | null }>("POST", `/cards/${id(cardId)}/move`, { scope, key, body: { toColumnId, ...anchors } }),
  /** op cards.create */
  create: (scope: Scope, boardId: string, columnId: string, title: string, key: string): Promise<KbCard & { replayed?: true }> =>
    withDeadline(CALL_MS, async (signal) => {
      const r = await send<ApiCard>("POST", `/boards/${id(boardId)}/cards`, { scope, key, body: { columnId, title } }, signal);
      return { ...slim(r.data), ...(r.replayed ? { replayed: true as const } : {}) };
    }),
  /** op cards.createFromTemplate · title ไม่ส่ง = ชื่อในแม่แบบ */
  fromTemplate: (scope: Scope, templateId: string, columnId: string, title: string | undefined, key: string): Promise<{ card: KbCard; replayed: boolean }> =>
    withDeadline(CALL_MS, async (signal) => {
      const r = await send<ApiCard>("POST", `/card-templates/${id(templateId)}/cards`, { scope, key, body: { columnId, ...(title ? { title } : {}) } }, signal);
      return { card: slim(r.data), replayed: r.replayed === true };
    }),
  /** การ์ดที่ผ่านตัวกรองของบอร์ด (op boards.table · ทุกหน้า) — ตัวกรองเดียวกับหน้าเว็บ: นับผู้รับผิดชอบทุกคนและคำในรายละเอียด */
  matching: async (scope: Scope, boardId: string, filter: Record<string, string>, stop: AbortSignal): Promise<Set<string>> => {
    const out = new Set<string>();
    for (let page = 1, n = 0; page <= 50; page++) {
      const r = await call<{ rows: { id: string }[]; total?: number }>("GET", `/boards/${id(boardId)}/table`, { scope, stop, ms: SLOW_CALL_MS, query: { ...filter, pageSize: "500", page: String(page) } });
      for (const x of r.rows) out.add(x.id);
      n += r.rows.length;
      if (!r.rows.length || n >= (r.total ?? 0)) break;
    }
    return out;
  },
};

/** op templates.cards.list */
export const cardTemplates = async (scope: Scope, boardId: string): Promise<CardTemplate[]> => (await call<ApiCardTemplate[]>("GET", `/boards/${id(boardId)}/card-templates`, { scope })).map(cardTemplateOf);
const boardViews = async (scope: Scope, boardId: string) => (await call<ApiBoardView[]>("GET", `/boards/${id(boardId)}/views`, { scope })).map(boardViewOf);
/** มุมมองที่บันทึกไว้ของบอร์ด (ผูกกับ BoardViews) */
export const boardViewsApi = (scope: Scope, boardId: string): BoardViewsApi => ({
  /** op views.list */
  list: () => boardViews(scope, boardId),
  /** op views.create · scope ไม่ส่ง = ของฉันคนเดียว */
  create: async ({ name, team, config }, key) => boardViewOf(await call<ApiBoardView>("POST", `/boards/${id(boardId)}/views`, { scope, key, body: { name, ...(team ? { scope: "BOARD" } : {}), config } })),
  /** op views.update — แทน config ทั้งก้อน ⇒ ผู้เรียกรวมกับของล่าสุดมาแล้ว */
  update: async (viewId, config, key) => boardViewOf(await call<ApiBoardView>("PATCH", `/views/${id(viewId)}`, { scope, key, body: { config } })),
});

/** คำสั่งเก็บบังคับยืนยัน + เหตุผลอย่างน้อย 5 ตัวอักษร (dispatch.ts) */
const SHELVE = { confirm: true, reason: "เก็บเข้าคลังจากแอป Lekha" };
/** บอร์ดในคลัง (ผูกกับ ShelfStore) · `sys` null = ทุกระบบบอร์ดงานของร้าน */
export function shelfApi(tenantId: string, sys: string | null): ShelfApi {
  return {
    systems: async () => systemsShown(await kanbanSystems(tenantId), sys),
    /** op boards.archivedList */
    list: async (systemId) => (await call<ApiShelved[]>("GET", "/boards/archived", { scope: { tenantId, systemId } })).map(shelvedOf),
    /** op boards.restore */
    restore: (systemId, boardId, key) => call("POST", `/boards/${id(boardId)}/restore`, { scope: { tenantId, systemId }, key }),
  };
}
/** เมนูของบอร์ดและคอลัมน์ (ผูกกับ BoardStore) */
export function manageApi(scope: () => Scope, boardId: string): ManageApi {
  const b = `/boards/${id(boardId)}`;
  const w = <T,>(method: Method, path: string, key: string, body?: unknown) => call<T>(method, path, { scope: scope(), key, body });
  const bye = SHELVE;
  return {
    /** op boards.update — ส่งชื่ออย่างเดียว (ช่องอื่นปิดในประตูแอป) */
    rename: (name, key) => w("PATCH", b, key, { name }),
    /** op boards.archive */
    archive: (key) => w("DELETE", b, key, bye),
    /** op boards.star · boards.watch / boards.unwatch */
    flag: (f, on, key) => (f === "starred" ? w("PUT", `${b}/star`, key, { starred: on }) : w(on ? "PUT" : "DELETE", `${b}/watch`, key)),
    /** op columns.create */
    addColumn: (name, key) => w("POST", `${b}/columns`, key, { name }),
    /** op columns.update */
    renameColumn: (c, name, key) => w("PATCH", `/columns/${id(c)}`, key, { name }),
    /** op columns.update (ธงคอลัมน์เสร็จ · ผู้ดูแลบอร์ด) */
    doneColumn: (c, on, key) => w("PATCH", `/columns/${id(c)}`, key, { isDoneColumn: on }),
    /** op columns.move */
    moveColumn: (c, at, key) => w("POST", `/columns/${id(c)}/move`, key, at),
    /** op columns.archive */
    archiveColumn: (c, key) => w("DELETE", `/columns/${id(c)}`, key, bye),
    /** op columns.restore */
    restoreColumn: (c, key) => w("POST", `/columns/${id(c)}/restore`, key),
  };
}

/** เซิร์ฟเวอร์ทำชุดหนึ่งไม่เกินราว 45 วินาที แล้วคืนส่วนที่เหลือ */
const SET_MS = 75_000;
/** หลายการ์ดพร้อมกัน (จอรายการ · ผูกกับ BoardStore) — เซิร์ฟเวอร์ตรวจครบก่อนเขียน: ใบไหนทำไม่ได้ = ไม่ทำเลยทั้งคำสั่ง · `skip` = ข้ามใบนั้นแล้วบอกเหตุ */
export function manyApi(scope: () => Scope, boardId: string): ManyApi {
  const b = `/boards/${id(boardId)}/cards`;
  return {
    /** op cards.bulk (คำสั่งละเรื่อง) */
    change: (cardIds, patch, key, skip) => call<ManyResult>("POST", `${b}/bulk`, { scope: scope(), key, ms: skip ? SET_MS : SLOW_CALL_MS, body: { cardIds, ...patch, ...(skip ? { skipProblems: true } : {}) } }),
    /** op cards.bulkArchive */
    archive: (cardIds, key, skip) => call<ManyResult>("POST", `${b}/bulk-archive`, { scope: scope(), key, ms: skip ? SET_MS : SLOW_CALL_MS, body: { cardIds, ...(skip ? { skipProblems: true } : {}), confirm: true, reason: "เก็บเข้าคลังหลายใบจากแอป Lekha" } }),
    /** op cards.restore */
    restore: (cardId, key) => call("POST", `/cards/${id(cardId)}/restore`, { scope: scope(), key }),
  };
}

/** งานค้างจริงของบอร์ดหนึ่งใบ (op: overview กรองบอร์ด · ทุกหน้า) — ไม่รวมใบสะท้อน จึงเท่ากับตัวเลขบนหน้าแรกและภาพรวม */
export async function openCards(scope: Scope, boardId: string): Promise<OpenCard[]> {
  const out: OpenCard[] = [];
  for (let page = 1; page <= 50; page++) {
    const r = await call<ApiOverview>("GET", "/overview", { scope, ms: SLOW_CALL_MS, query: { board: boardId, pageSize: "200", page: String(page) } });
    out.push(...r.rows.map((x) => ({ id: x.id, columnId: x.columnId, dueAt: x.dueAt, owned: x.assignees.length > 0 })));
    if (!r.rows.length || out.length >= r.total) break;
  }
  return out;
}
/** ตัวเลขสรุปของบอร์ดจากเซิร์ฟเวอร์ (op: boards.summary) · null = รุ่นก่อน K3f ให้จอคิดเอง */
export const readSummary = async (scope: Scope, boardId: string): Promise<BoardSummary | null> => summaryOf(await call<ApiSummary>("GET", `/boards/${id(boardId)}/summary`, { scope }), getLang());
/** op undo — ของชุดคืน `skipped` (ใบที่มีคนแก้ต่อ) · ของใบเดียวไม่มี */
export const undoSet = (scope: Scope, token: string, key: string) => call<Partial<ManyResult>>("POST", "/undo", { scope, key, ms: SLOW_CALL_MS, body: { token } });
/** ผู้รับผิดชอบทุกคนของทุกการ์ดในบอร์ด (op: boards.table · ทุกหน้า) */
export async function ownersOf(scope: Scope, boardId: string): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (let page = 1, n = 0; page <= 50; page++) {
    const r = await call<ApiTable & { total?: number }>("GET", `/boards/${id(boardId)}/table`, { scope, ms: SLOW_CALL_MS, query: { pageSize: "500", page: String(page) } });
    for (const x of r.rows) out[x.id] = x.assignees.map((p) => p.userId);
    n += r.rows.length;
    if (!r.rows.length || n >= (r.total ?? 0)) break;
  }
  return out;
}
/** คนที่มอบงานได้ (op: boards.assignees.list) · null = เซิร์ฟเวอร์รุ่นก่อนไม่มีคำสั่งนี้ ⇒ ไม่มีแถวมอบหมายหลายใบ */
export const assignees = (scope: Scope, boardId: string): Promise<Person[] | null> =>
  caps.withFallback<Person[] | null>("boards.assignees.list", async () => (await call<Person[]>("GET", `/boards/${id(boardId)}/assignees`, { scope })).map((x) => named({ userId: x.userId, name: x.name })), async () => null);

/** op overview — ภาพรวมข้ามบอร์ดของระบบหนึ่ง */
export const readOverview = async (scope: Scope, query: Record<string, string>, stop: AbortSignal): Promise<OvPage> => overviewOf(await call<ApiOverview>("GET", "/overview", { scope, ms: SLOW_CALL_MS, query, stop }));
/** มุมมองที่บันทึกไว้ของภาพรวม (ผูกกับ SavedViews) */
export function viewsApi(tenantId: string): ViewsApi {
  const at = (systemId: string): Scope => ({ tenantId, systemId });
  return {
    /** op views.system.list */
    list: (sys) => call<ApiView[]>("GET", "/views", { scope: at(sys) }),
    /** op views.system.create — ไม่ส่ง scope = ของฉันคนเดียว */
    save: (sys, name, config, key) => call<ApiView>("POST", "/views", { scope: at(sys), key, body: { name, config } }),
    /** op views.delete */
    drop: (sys, viewId, key) => call("DELETE", `/views/${id(viewId)}`, { scope: at(sys), key }),
  };
}

/** คลังเก็บของบอร์ด (ผูกกับ ArchiveStore) */
export function archiveApi(scope: Scope, boardId: string): ArchApi {
  return {
    board: () => kanbanApi.board(scope, boardId),
    /** op boards.archived */
    list: async (q, stop) => archiveOf(await call<ApiArchive>("GET", `/boards/${id(boardId)}/archive`, { scope, stop, ...(q ? { query: { q } } : {}) })),
    /** op cards.restore */
    restoreCard: (c, key) => call("POST", `/cards/${id(c)}/restore`, { scope, key }),
    /** op columns.restore */
    restoreColumn: (c, key) => call("POST", `/columns/${id(c)}/restore`, { scope, key }),
  };
}

/** `parts` = ของที่จอนี้ต้องมี (อ่านไม่ได้ = เปิดจอไม่สำเร็จ) · จอรวม: อ่านบางส่วนไม่ได้ = ไม่มีตัวเลขของแถวนั้น */
export type SetParts = "all" | "members" | "labels" | "fields" | "templates" | "views";
/** ตั้งค่าบอร์ด · สมาชิก · ป้าย (ผูกกับ SettingsStore) */
export function settingsApi(scope: Scope, boardId: string, parts: SetParts): SetApi {
  const b = `/boards/${id(boardId)}`;
  const w = <T,>(method: Method, path: string, key: string, body?: unknown) => call<T>(method, path, { scope, key, body });
  const soft = <T,>(p: Promise<T>): Promise<T | null> => (parts === "all" ? p.catch(() => null) : p);
  /** ปิดให้คนนี้หรือไม่มีคำสั่ง = "shut" (ซ่อนทางเข้า) · อย่างอื่นอ่านไม่ได้: จอของตัวเองเปิดไม่สำเร็จ จอรวมไม่มีตัวเลข */
  const part = <T,>(own: SetParts, p: Promise<T[]>): Promise<T[] | "shut" | null> => p.catch((e): "shut" | null => { if (blockOf(e)) return "shut"; if (parts === own) throw e; return null; });
  /** จอที่ไม่ใช้รายชื่อสมาชิก/ป้าย */
  const lone = parts === "fields" || parts === "templates" || parts === "views";
  return {
    read: async () => {
      // op boards.get · labels.list
      const [o, labels] = await Promise.all([call<ApiBoardOpen>("GET", b, { scope }), parts === "members" || lone ? null : soft(call<(KbLabel & { cardCount?: number })[]>("GET", `${b}/labels`, { scope }))]);
      const [members, unitName, units, fields, templates, views] = await Promise.all([
        // op boards.members.list — ผู้ดูแลบอร์ดเท่านั้น
        parts === "labels" || lone || o.role !== "ADMIN" ? null : soft(call<ApiMember[]>("GET", `${b}/members`, { scope })),
        // boards.get บอกชื่อสาขาเอง (K3i) · รุ่นก่อน: op boards.list (ก่อน K3b ไม่บอก = ไม่แสดง)
        o.unitName !== undefined ? o.unitName : parts === "all" && o.unitId ? kanbanApi.boards(scope).then((l) => l.find((x) => x.id === boardId)?.unitName ?? null, () => null) : null,
        // op units.list — เฉพาะคนที่เปลี่ยนสาขาได้ · โหลดไม่ได้ = null
        parts === "all" && o.role === "ADMIN" && o.viewerCan?.setUnit === true ? call<Unit[]>("GET", "/units", { scope }).then((l) => l.map((x) => ({ id: x.id, name: x.name })), () => null) : undefined,
        // op fields.list — แถวในตั้งค่าเฉพาะผู้ดูแลบอร์ด · 403/ไม่มีคำสั่ง = "shut" (ซ่อนทางเข้า)
        parts === "fields" || (parts === "all" && o.role === "ADMIN") ? call<ApiSetField[]>("GET", `${b}/fields`, { scope }).then((l) => l.map(setFieldOf), (e): "shut" | null => { if (blockOf(e)) return "shut"; if (parts === "fields") throw e; return null; }) : undefined,
        // op templates.cards.list — แถวในตั้งค่าเฉพาะผู้ดูแลบอร์ด (คนอื่นแก้ไม่ได้ ใช้ได้จากแผ่นเพิ่มการ์ด) · op views.list — ทุกคนมีมุมมองของตัวเอง
        parts === "templates" || (parts === "all" && o.role === "ADMIN") ? part("templates", cardTemplates(scope, boardId)) : undefined,
        parts === "views" || parts === "all" ? part("views", boardViews(scope, boardId)) : undefined,
      ]);
      return { ...(o.status === "ARCHIVED" ? { archived: true as const } : {}), ...(typeof o.cardCount === "number" ? { cards: o.cardCount } : {}), name: o.name, role: o.role, viewerCan: boardCanOf(o.viewerCan), sees: o.visibility ?? null, unitId: o.unitId ?? null, unitName, members: members && members.map(memberOf), labels: labels && labels.map(setLabelOf), ...(units === undefined ? {} : { units }), ...(fields === undefined ? {} : fields === "shut" ? { fields: null, noFields: true as const } : { fields }), ...(templates === undefined ? {} : templates === "shut" ? { templates: null, noTemplates: true as const } : { templates }), ...(views === undefined ? {} : views === "shut" ? { views: null, noViews: true as const } : { views }) };
    },
    /** op boards.update — ส่งทีละช่อง (visibility · unitId ยังปิดในประตูแอป) */
    rename: (name, key) => w("PATCH", b, key, { name }),
    sees: (visibility, key) => w("PATCH", b, key, { visibility }),
    unit: (unitId, key) => w("PATCH", b, key, { unitId }),
    /** op boards.members.add / .update / .remove (ยังปิดในประตูแอป) */
    addMember: (userId, role, key) => w("POST", `${b}/members`, key, { userId, role }),
    setRole: (userId, role, key) => w("PATCH", `${b}/members/${id(userId)}`, key, { role }),
    dropMember: (userId, key) => w("DELETE", `${b}/members/${id(userId)}`, key, { confirm: true, reason: "เอาออกจากบอร์ดจากแอป Lekha" }),
    /** op boards.archive */
    archive: (key) => w("DELETE", b, key, SHELVE),
    /** op labels.create */
    addLabel: (l, key) => w("POST", `${b}/labels`, key, l),
    /** op labels.update / .delete (ยังปิดในประตูแอป) */
    editLabel: (labelId, l, key) => w("PATCH", `/labels/${id(labelId)}`, key, l),
    dropLabel: (labelId, key) => w("DELETE", `/labels/${id(labelId)}`, key),
    /** op fields.create / .update / .delete / .reorder (ผู้ดูแลบอร์ด) */
    addField: async ({ name, kind, options, show }, key) => setFieldOf(await w<ApiSetField>("POST", `${b}/fields`, key, { name, type: kind, ...(options ? { options } : {}), showOnCard: show })),
    editField: async (fieldId, { name, options, show }, key, version) => setFieldOf(await w<ApiSetField>("PATCH", `/fields/${id(fieldId)}`, key, { ...(name === undefined ? {} : { name }), ...(options ? { options } : {}), ...(show === undefined ? {} : { showOnCard: show }), ...(version ? { ifContentVersion: version } : {}) })),
    dropField: (fieldId, key) => w("DELETE", `/fields/${id(fieldId)}`, key),
    orderFields: (fieldIds, key) => w("PUT", `${b}/fields/order`, key, { fieldIds }),
    templates: () => cardTemplates(scope, boardId),
    /** op templates.cards.update / .delete / .reorder (ผู้ดูแลบอร์ด) */
    editTemplate: async (tplId, { detail, ...patch }, key) => cardTemplateOf(await w<ApiCardTemplate>("PATCH", `/card-templates/${id(tplId)}`, key, { ...patch, ...(detail === undefined ? {} : { description: outgoing(detail) }) })),
    dropTemplate: (tplId, key) => w("DELETE", `/card-templates/${id(tplId)}`, key),
    orderTemplates: (templateIds, key) => w("PUT", `${b}/card-templates/order`, key, { templateIds }),
    views: () => boardViews(scope, boardId),
    /** op views.update (ชื่ออย่างเดียว) / .delete / .reorder */
    renameView: async (viewId, name, key) => boardViewOf(await w<ApiBoardView>("PATCH", `/views/${id(viewId)}`, key, { name })),
    dropView: (viewId, key) => w("DELETE", `/views/${id(viewId)}`, key),
    orderViews: (viewIds, key) => w("PUT", `${b}/views/order`, key, { viewIds }),
  };
}

/** op boards.access.preview · ไม่มีคำสั่ง ช้า หรือล้ม = null (คำถามยืนยันใช้ได้ตามปกติ แค่ไม่มีจำนวน) */
export const accessPreview = (scope: Scope, boardId: string, to: { visibility: "PRIVATE" | "TENANT" } | { unitId: string | null }): Promise<AccessPreview | null> =>
  caps.withFallback("boards.access.preview", async () => previewOf(await call<Partial<AccessPreview>>("GET", `/boards/${id(boardId)}/access-preview`, { scope, query: "visibility" in to ? to : { unitId: to.unitId ?? "none" } })), async () => null).catch(() => null);

/** กฎอัตโนมัติของบอร์ด (ผูกกับ RulesStore) */
export function rulesApi(scope: Scope, boardId: string): RulesApi {
  return {
    /** op automation.rules.list */
    list: async () => (await call<ApiRule[]>("GET", `/boards/${id(boardId)}/automation/rules`, { scope })).map(ruleOf),
    /** op automation.rules.toggle */
    toggle: (ruleId, enabled, key) => call("PUT", `/automation/rules/${id(ruleId)}/toggle`, { scope, key, body: { enabled } }),
    /** op automation.rules.delete (ชั้นย้อนไม่ได้ · ต้องมีเหตุผลและ confirm) */
    drop: (ruleId, key) => call("DELETE", `/automation/rules/${id(ruleId)}`, { scope, key, body: { confirm: true, reason: "ลบกฎจากแอป Lekha" } }),
  };
}
type ApiField = { id: string; name: string; type?: Item["type"]; options?: { choices?: unknown } | null };
/** ผลลองที่เซิร์ฟเวอร์ให้ข้อความการกระทำมาด้วย (มีที่อยู่เว็บฮุค) — จอไม่ใช้ ไม่รับเข้ามา */
type ApiDry = { matched: { cardId: string; cardNo?: number | null; title: string }[]; total: number };
/** ตัวสร้าง/แก้กฎ (ผูกกับ RuleFormStore) */
export function ruleFormApi(scope: Scope, boardId: string): RuleFormApi {
  const b = `/boards/${id(boardId)}`;
  const columns = async (at: string): Promise<Item[]> => (await kanbanApi.board(scope, at)).columns.map((x) => ({ id: x.id, name: x.name, isDoneColumn: x.isDoneColumn }));
  return {
    /** op automation.rules.list (ไม่มีคำสั่งอ่านทีละใบ) */
    rule: async (ruleId) => (await call<ApiRuleFull[]>("GET", `${b}/automation/rules`, { scope })).find((r) => r.id === ruleId) ?? null,
    list: async (key) => {
      if (key === "columns") return columns(boardId);
      /** op labels.list */
      if (key === "labels") return (await kanbanApi.labels(scope, boardId)).map((x) => ({ id: x.id, name: x.name, color: x.color }));
      if (key === "people") return (await kanbanApi.assignable(scope, boardId)).map((x) => ({ id: x.userId, name: x.name }));
      /** op fields.list */
      if (key === "fields") return (await call<ApiField[]>("GET", `${b}/fields`, { scope })).map((x) => ({ id: x.id, name: x.name, type: x.type, choices: Array.isArray(x.options?.choices) ? x.options.choices.map(String) : [] }));
      /** op templates.cards.list */
      if (key === "templates") return (await call<{ id: string; name: string }[]>("GET", `${b}/card-templates`, { scope })).map((x) => ({ id: x.id, name: x.name }));
      if (key === "boards") return (await kanbanApi.boards(scope)).map((x) => ({ id: x.id, name: x.name }));
      return columns(key.slice("cols:".length));
    },
    /** op automation.rules.create */
    create: (body, key) => call("POST", `${b}/automation/rules`, { scope, key, body }),
    /** op automation.rules.update — เฉพาะช่องที่เปลี่ยน */
    update: (ruleId, body, key) => call("PATCH", `/automation/rules/${id(ruleId)}`, { scope, key, body }),
    /** op automation.rules.dryRun — อ่านอย่างเดียว ไม่เขียนอะไร */
    dry: async (body): Promise<DryResult> => {
      const r = await call<ApiDry>("POST", `${b}/automation/rules/dry-run`, { scope, ms: SLOW_CALL_MS, body: { ...body, days: DRY_DAYS } });
      return { total: r.total, cards: r.matched.map((x) => ({ id: x.cardId, no: x.cardNo ?? null, title: x.title })) };
    },
  };
}
export const DRY_DAYS = 30;
/** ประวัติการทำงานของกฎ (op automation.runs.list · เลื่อนโหลดเพิ่มด้วย nextCursor) */
export const RUNS_PAGE = 30;
export const runsApi = (scope: Scope, boardId: string): RunsApi => ({
  page: async (cursor) => runsOf(await call<ApiRuns>("GET", `/boards/${id(boardId)}/automation/runs`, { scope, query: { take: String(RUNS_PAGE), ...(cursor ? { cursor } : {}) } })),
});
/** รายงานข้ามบอร์ด (op reports.overdue · workload · throughput · aging) · `boardId` ไม่ส่ง = ทุกบอร์ด */
export const reportsApi = {
  overdue: (scope: Scope, boardId: string | null) => call<ApiOverdue>("GET", "/reports/overdue", { scope, ms: SLOW_CALL_MS, query: boardId ? { boardId } : {} }),
  workload: (scope: Scope, boardId: string | null) => call<ApiWorkload>("GET", "/reports/workload", { scope, ms: SLOW_CALL_MS, query: boardId ? { boardId } : {} }),
  throughput: (scope: Scope, boardId: string | null, weeks: number) => call<ApiThroughput>("GET", "/reports/throughput", { scope, ms: SLOW_CALL_MS, query: { weeks: String(weeks), ...(boardId ? { boardId } : {}) } }),
  aging: (scope: Scope, boardId: string | null) => call<ApiAging>("GET", "/reports/aging", { scope, ms: SLOW_CALL_MS, query: boardId ? { boardId } : {} }),
  /** แท็บ "ค้าง" (ไม่มีคำสั่ง reports.open) · op boards.list — รุ่นถัดไปส่ง openCount/overdueCount มาเอง · รุ่น production ไม่ส่ง ⇒ ถอยไปใช้ overview ต่อบอร์ดตัวเดียวกับแท็บบอร์ด (homeApi.counts) · ไม่มีคำสั่ง/ไม่มีสิทธิ์ = ไม่มีตัวเลข (counts = null) */
  open: async (scope: Scope): Promise<{ boards: ApiBoard[]; counts: OpenCounts | null }> => {
    const boards = await kanbanApi.boards(scope);
    if (boards.every((b) => typeof b.openCount === "number")) return { boards, counts: null };
    try {
      return { boards, counts: await homeApi(scope.tenantId).counts(scope.systemId) };
    } catch (e) {
      if (isUnknownOp(e) || statusOf(e) === 403) return { boards, counts: null };
      throw e;
    }
  },
};

/** ปฏิทินของบอร์ด · ไทม์ไลน์ · ปฏิทินงานรวม (K7d) */
export const planApi = {
  /** op boards.calendar */
  boardCal: async (scope: Scope, boardId: string, q: CalQuery): Promise<CalData> => boardCalOf(await call<ApiBoardCal>("GET", `/boards/${id(boardId)}/calendar`, { scope, ms: SLOW_CALL_MS, query: boardCalQuery(q) })),
  /** op calendar */
  allCal: async (scope: Scope, q: Pick<CalQuery, "from" | "to">): Promise<AllCal> => allCalOf(await call<ApiAllCal>("GET", "/calendar", { scope, ms: SLOW_CALL_MS, query: allCalQuery(q) })),
  /** op boards.timeline */
  timeline: async (scope: Scope, boardId: string, q: TimeQuery): Promise<TimeData> => timelineOf(await call<ApiTimeline>("GET", `/boards/${id(boardId)}/timeline`, { scope, ms: SLOW_CALL_MS, query: timelineQuery(q) })),
  /** op cards.setDue (กำหนดส่งอย่างเดียว · วันเริ่มของการ์ดไม่ถูกแตะ) */
  setDue: (scope: Scope, cardId: string, to: Dates, key: string) => call("POST", `/cards/${id(cardId)}/due`, { scope, key, body: { dueAt: to.dueAt ?? null } }),
  /** op cards.update (วันเริ่ม/กำหนดส่ง) · ไม่ส่งช่อง = เซิร์ฟเวอร์คงไว้ · null = ลบ ⇒ ส่งเฉพาะช่องที่มีใน `to` */
  setRange: (scope: Scope, cardId: string, to: Dates, key: string) => call("PATCH", `/cards/${id(cardId)}`, { scope, key, body: { ...(to.startAt !== undefined ? { startAt: to.startAt } : {}), ...(to.dueAt !== undefined ? { dueAt: to.dueAt } : {}) } }),
  /** op cards.get — ใบสะท้อนได้ค่าของต้นฉบับ */
  truth: async (scope: Scope, cardId: string): Promise<Truth> => {
    const c = await call<{ startAt?: string | null; dueAt: string | null; mirror?: { isMirror?: boolean } }>("GET", `/cards/${id(cardId)}`, { scope });
    return { startAt: c.startAt ?? null, dueAt: c.dueAt, mirror: c.mirror?.isMirror === true };
  },
};

export type KanbanSystem = { id: string; label: string };

/** ระบบบอร์ดงานของร้านที่เปิดอยู่ (ทะเบียนเดียวกับแถบบน · GET secretary/systems) — ยังไม่มี op กลางที่คืน systemId ให้แอป */
export async function kanbanSystems(tenantId: string): Promise<KanbanSystem[]> {
  const r = await withDeadline(CALL_MS, () => api<{ items?: { code: string; href: string; label: string }[] }>("/api/mobile/secretary/systems", { tenantId }));
  return (r.items ?? []).flatMap((x) => {
    const m = x.code === "KANBAN" ? /^\/app\/sys\/([^/?#]+)/.exec(x.href) : null;
    return m ? [{ id: decodeURIComponent(m[1]!), label: x.label }] : [];
  });
}
