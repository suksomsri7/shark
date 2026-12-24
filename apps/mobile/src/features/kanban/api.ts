// ประตูแอปของบอร์ดงาน — /api/mobile/v1/kanban/* (CONTRACT 8.1)
// TODO(B5): เปลี่ยนไปใช้ตัวเรียก API กลางเมื่อฐานส่ง — จุดเดียวคือฟังก์ชัน `call` ข้างล่าง
//   ทำไมไม่ใช้ `api()` ของ client.ts ตรง ๆ: ใส่ header เพิ่มไม่ได้ (X-Shark-System · Idempotency-Key) และอ่าน error แบบ { error: "รหัส" }
//   แต่ซองของประตูนี้คือ { error: { code, message_th, message_en } }
import { ApiError, BASE_URL, api } from "@/src/api/client";
import { getLang } from "@/src/i18n";
import { getToken } from "@/src/lib/session";
import type { BoardFetch, ViewerCan } from "./boardStore";
import type { CardApi, CardInfo, Person } from "./cardStore";
import type { HomeBoard, HomeTask, InboxItem } from "./home";
import type { HomeApi } from "./homeStore";
import type { Anchors, BoardRole, KbCard, KbColumn } from "./model";
import { CALL_MS, inProgress, SLOW_CALL_MS, withDeadline } from "./net";
import { htmlToEditable, outgoing } from "./richtext";
import { kbTranslate } from "./strings";

export class KanbanApiError extends ApiError {
  messageEn?: string;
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
type CallOpts = { scope: Scope; ms?: number; query?: Record<string, string>; body?: unknown; key?: string };

const call = <T,>(method: Method, path: string, o: CallOpts): Promise<T> => withDeadline(o.ms ?? CALL_MS, (signal) => send<T>(method, path, o, signal));

async function send<T>(method: Method, path: string, o: CallOpts, signal: AbortSignal): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = { "content-type": "application/json", "X-Shark-System": o.scope.systemId, "x-tenant-id": o.scope.tenantId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (method !== "GET") headers["Idempotency-Key"] = o.key ?? newKey();
  const qs = o.query ? `?${new URLSearchParams(o.query).toString()}` : "";
  const res = await fetch(`${BASE_URL}/api/mobile/v1/kanban${path}${qs}`, { method, headers, signal, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message_th?: string; message_en?: string } } | null;
  if (!res.ok || !json) throw new KanbanApiError(res.status, json?.error?.code ?? "error", json?.error?.message_th, json?.error?.message_en);
  return json.data as T;
}

/** ข้อผิดพลาด → ข้อความในจอ ตามภาษา (ข้อความของเซิร์ฟเวอร์มาก่อน เช่น "คอลัมน์เต็ม (5/5) — ปิดงานที่ค้างก่อน") */
export function kbErrorText(e: unknown): string {
  const lang = getLang();
  if (!(e instanceof ApiError)) return kbTranslate(lang, "offline");
  if (e.status === 401) return kbTranslate(lang, "signedOut");
  // รหัสกันกดซ้ำเป็นเรื่องภายใน — ห้ามข้อความเทคนิคของเซิร์ฟเวอร์หลุดถึงจอ
  if (inProgress(e)) return kbTranslate(lang, "stillWorking");
  if (e.code === "idempotency_outcome_unknown") return kbTranslate(lang, "notSure");
  if (e.code.startsWith("idempotency_")) return kbTranslate(lang, "failed");
  const own = lang === "en" ? (e instanceof KanbanApiError ? e.messageEn : undefined) : e.detail;
  return own || kbTranslate(lang, "failed");
}

/** เปิดจอไม่สำเร็จ — `offline` = ต่อเซิร์ฟเวอร์ไม่ได้ (ไม่มีคำตอบกลับมาเลย) */
export type KbLoadFail = { text: string; offline: boolean };
export function kbLoadFail(e: unknown): KbLoadFail {
  const down = e instanceof ApiError && e.status >= 500; // เซิร์ฟเวอร์ล้ม: ข้อความกลาง ๆ ไม่ใช้ข้อความระบบ
  return { text: down ? kbTranslate(getLang(), "loadFailed") : kbErrorText(e), offline: !(e instanceof ApiError) };
}

const id = encodeURIComponent;

// ───────── ชนิดของคำตอบ (src/lib/modules/kanban/api/serialize.ts — เฉพาะช่องที่จอใช้) ─────────
export type ApiBoard = { id: string; name: string; unitId: string | null; cardCount: number; starred: boolean };
type ApiCard = KbCard & { columnId: string };
type ApiColumn = Omit<KbColumn, "cards"> & { cards: ApiCard[] };
type ApiBoardOpen = ApiBoard & { role: BoardRole; columns: ApiColumn[]; viewerCan?: ViewerCan | null };
type ApiTable = { rows: { assignees: { userId: string; name: string }[] }[] };

// 🔴 ตัด description ทิ้งตั้งแต่ตรงนี้ (ค่าที่คืนอาจเป็น HTML — ห้ามเรนเดอร์)
const slim = (k: ApiCard): KbCard => ({
  id: k.id,
  title: k.title,
  dueAt: k.dueAt ?? null,
  completedAt: k.completedAt ?? null,
  labels: Array.isArray(k.labels) ? k.labels : [],
  assigneeUserId: k.assigneeUserId ?? null,
});

export type KbLabel = { id: string; name: string; color: string };
/** ช่องของ cards.get (CardDetailDto) ที่จอใช้ */
type ApiCardBack = {
  description: string | null;
  dueAt: string | null;
  status: "ACTIVE" | "ARCHIVED";
  checklists: { id: string; title: string; items: { id: string; text: string; done: boolean }[] }[];
  comments: { id: string; body: string; author: { name: string }; createdAt: string; automationRuleId: string | null; aiGenerated: boolean }[];
  attachments: { id: string; name: string; contentType: string; url: string; isCover: boolean; uploadedBy: { name: string }; createdAt: string }[];
  mirror: { isMirror: boolean };
};
/** ช่องของ cards.detail (CardFullDetailDto) ที่ cards.get ไม่มี */
type ApiCardFull = { title: string; board: { id: string; name: string }; column: { id: string }; completedAt: string | null; assignees: Person[]; labels: string[] };

/** การ์ดทั้งใบ = cards.detail (ชื่อ บอร์ด คอลัมน์ คน ป้าย) + cards.get (id ของขั้นตอน ความเห็น ไฟล์) */
async function readCard(scope: Scope, cardId: string): Promise<CardInfo> {
  const path = `/cards/${id(cardId)}`;
  const [full, back] = await Promise.all([call<ApiCardFull>("GET", `${path}/detail`, { scope }), call<ApiCardBack>("GET", path, { scope })]);
  const d = htmlToEditable(back.description);
  return {
    id: cardId, // การ์ดสะท้อน: cards.get คืน id ของต้นฉบับ — จอต้องใช้ใบที่เปิด
    title: full.title,
    boardId: full.board.id,
    boardName: full.board.name,
    columnId: full.column.id,
    completedAt: full.completedAt,
    dueAt: back.dueAt,
    archived: back.status === "ARCHIVED",
    mirror: back.mirror.isMirror,
    people: full.assignees,
    labels: full.labels,
    text: d.text,
    lossy: d.lossy,
    checklists: back.checklists.map((l) => ({ id: l.id, title: l.title, items: l.items.map((s) => ({ id: s.id, text: s.text, done: s.done })) })),
    comments: back.comments.map((x) => ({ id: x.id, name: x.author.name, body: x.body, at: x.createdAt, by: x.automationRuleId ? "rule" : x.aiGenerated ? "assistant" : "person" })),
    files: back.attachments.map((f) => ({ id: f.id, name: f.name, image: f.contentType.startsWith("image/"), url: f.url, by: f.uploadedBy.name, at: f.createdAt, cover: f.isCover })),
  };
}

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
    update: (patch, key) => w("PATCH", c, key, patch.description ? { ...patch, description: outgoing(patch.description) } : patch),
    /** op cards.setDue */
    setDue: (dueAt, key) => w("POST", `${c}/due`, key, { dueAt }),
    // TODO: มี cards.assignees.change / cards.labels.change ({ add, remove }) เมื่อไหร่ ส่ง add/remove แทน all ที่สองบรรทัดนี้ (คำขอใน K5a-notes)
    /** op cards.assignees.set */
    setPeople: (x, key) => w("PUT", `${c}/assignees`, key, { userIds: x.all }),
    /** op cards.labels.set */
    setLabels: (x, key) => w("PUT", `${c}/labels`, key, { labelIds: x.all }),
    /** op cards.archive */
    archive: (key) => w("DELETE", c, key, { confirm: true, reason: "เก็บเข้าคลังจากแอป Lekha" }),
    /** op cards.restore */
    restore: (key) => w("POST", `${c}/restore`, key),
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
  };
}

type ApiTask = Omit<HomeTask, "ord" | "systemId">;
type ApiMyTasks = { groups: Record<"overdue" | "today" | "week" | "later" | "none", ApiTask[]> };
type ApiInbox = Omit<InboxItem, "systemId">;
/** group=board + due=overdue ⇒ `groups` = การ์ดที่เลยกำหนดของแต่ละบอร์ด (ไม่มีเลย = ไม่ส่งช่องนี้) · `boards[].count` = ค้างทั้งหมด ไม่ขึ้นกับตัวกรอง */
type ApiOverview = { boards: { id: string; count: number }[]; groups?: { key: string; rowIds: string[] }[] };
const inboxOf = (x: ApiInbox): ApiInbox => ({ id: x.id, title: x.title, note: x.note, source: x.source, createdAt: x.createdAt });

/** คำสั่งของหน้าแรก (ผูกกับ HomeStore) */
export function homeApi(tenantId: string): HomeApi {
  const at = (systemId: string): Scope => ({ tenantId, systemId });
  return {
    systems: () => kanbanSystems(tenantId),
    /** op my-tasks (ของตัวเอง) — จัดกลุ่มใหม่ที่จอตามเวลาปัจจุบัน จึงใช้แค่รายการ */
    tasks: async (sys) => {
      const { groups: g } = await call<ApiMyTasks>("GET", "/my-tasks", { scope: at(sys) });
      return [...g.overdue, ...g.today, ...g.week, ...g.later, ...g.none].map((x) => ({ id: x.id, title: x.title, boardId: x.boardId, boardName: x.boardName, columnName: x.columnName, dueAt: x.dueAt }));
    },
    /** op inbox.list */
    inbox: async (sys) => (await call<ApiInbox[]>("GET", "/inbox", { scope: at(sys) })).map(inboxOf),
    /** op boards.list */
    boards: async (sys) => (await kanbanApi.boards(at(sys))).map((b): Omit<HomeBoard, "systemId"> => ({ id: b.id, name: b.name, unitId: b.unitId, starred: b.starred, cardCount: b.cardCount })),
    /** op overview */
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
    /** op inbox.move */
    place: (to, itemId, key) => call("POST", `/inbox/${id(itemId)}/move`, { scope: at(to.systemId), key, body: { boardId: to.boardId, columnId: to.columnId } }),
    /** op inbox.quickAdd */
    note: async (sys, title, key) => inboxOf(await call<ApiInbox>("POST", "/inbox", { scope: at(sys), key, body: { title } })),
    /** op cards.create */
    create: (to, task, key) =>
      call("POST", `/boards/${id(to.boardId)}/cards`, {
        scope: at(to.systemId),
        key,
        body: { columnId: to.columnId, title: task.title, dueAt: task.dueAt, assigneeUserId: task.assigneeUserId, ...(task.description ? { description: outgoing(task.description) } : {}) },
      }),
  };
}

export const kanbanApi = {
  /** op cards.detail + cards.get */
  card: readCard,
  /** op boards.members.list (ผู้ดูแลบอร์ดเท่านั้น) + boards.table — คนที่เลือกเป็นผู้รับผิดชอบได้ · ยังไม่มีคำสั่งที่คืนพนักงานทั้งร้านให้ผู้แก้ไข (คำขอใน K5a-notes) */
  assignable: async (scope: Scope, boardId: string): Promise<(Person & { role?: string })[]> => {
    const [m, p] = await Promise.allSettled([
      call<{ userId: string; name: string; tenantRole: string }[]>("GET", `/boards/${id(boardId)}/members`, { scope }),
      kanbanApi.people(scope, boardId),
    ]);
    if (m.status === "rejected" && p.status === "rejected") throw p.reason;
    const out = new Map<string, Person & { role?: string }>();
    if (m.status === "fulfilled") for (const x of m.value) out.set(x.userId, { userId: x.userId, name: x.name, role: x.tenantRole });
    if (p.status === "fulfilled") for (const x of p.value) if (!out.has(x.userId)) out.set(x.userId, { userId: x.userId, name: x.name });
    return [...out.values()];
  },
  /** op boards.list */
  boards: (scope: Scope) => call<ApiBoard[]>("GET", "/boards", { scope }),
  /** op boards.get */
  board: async (scope: Scope, boardId: string): Promise<BoardFetch> => {
    const b = await call<ApiBoardOpen>("GET", `/boards/${id(boardId)}`, { scope });
    return { name: b.name, role: b.role, viewerCan: b.viewerCan ?? null, columns: b.columns.map((x) => ({ id: x.id, name: x.name, isDoneColumn: x.isDoneColumn, cards: x.cards.map(slim) })) };
  },
  /** op labels.list — ใช้สีของป้าย (boards.get คืนแค่ชื่อป้าย) */
  labels: (scope: Scope, boardId: string) => call<KbLabel[]>("GET", `/boards/${id(boardId)}/labels`, { scope }),
  /** op boards.table — ใช้ชื่อผู้รับผิดชอบ (boards.get คืนแค่ userId) */
  people: async (scope: Scope, boardId: string): Promise<{ userId: string; name: string }[]> => {
    const r = await call<ApiTable>("GET", `/boards/${id(boardId)}/table`, { scope, ms: SLOW_CALL_MS, query: { pageSize: "500" } });
    return r.rows.flatMap((x) => x.assignees);
  },
  /** op cards.move */
  move: (scope: Scope, cardId: string, toColumnId: string, anchors: Anchors, key: string) =>
    call<{ columnId: string; completedAt: string | null; placedAt?: "between" | "end" }>("POST", `/cards/${id(cardId)}/move`, { scope, key, body: { toColumnId, ...anchors } }),
  /** op cards.create */
  create: async (scope: Scope, boardId: string, columnId: string, title: string, key: string): Promise<KbCard> =>
    slim(await call<ApiCard>("POST", `/boards/${id(boardId)}/cards`, { scope, key, body: { columnId, title } })),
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
