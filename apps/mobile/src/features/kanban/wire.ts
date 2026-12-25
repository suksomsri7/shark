// รูปคำขอ/คำตอบของเซิร์ฟเวอร์ที่แอปต้องคุยได้ทั้งสองรุ่น (ก่อน/หลัง K3) — ล้วน ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k3wire-logic.mjs)
//   อ่าน: ช่องใหม่มี = ใช้ · ไม่มี = undefined แล้ว store ใช้ทางเดิม
//   เขียน (1): เส้นทางใหม่ = ลองก่อน เซิร์ฟเวอร์ไม่รู้จัก ⇒ ทางเดิม แล้วจำไว้จนปิดแอป (`withFallback`)
//   เขียน (2): ช่องใหม่ในคำสั่งเดิม = ห้ามลอง (schema ของรุ่นก่อนเป็น .strict() ⇒ ช่องเกิน = 422 เหมือนกรอกผิด) ส่งเมื่อคำตอบอ่านพิสูจน์แล้วว่าเป็นรุ่นใหม่
import type { ArchCard, ArchColumn } from "./archiveStore";
import type { ViewerCan } from "./boardStore";
import type { CardInfo, Person } from "./cardStore";
import type { HomeBoard, HomeTask } from "./home";
import type { BoardRole } from "./model";
import { codeOf, statusOf } from "./net";
import { htmlToEditable, outgoing, toStored } from "./richtext";
import type { OvPage } from "./overview";
import type { Hit } from "./search";
import type { Member, SetLabel } from "./settingsStore";

// ───────── คำสั่งที่เซิร์ฟเวอร์รุ่นก่อนไม่มี ─────────
export type NewOp = "cards.assignees.change" | "cards.labels.change" | "cards.reopen" | "inbox.reopen" | "boards.assignees.list" | "units.list";

/** ประตูแอปบอกว่าไม่มีเส้นทางนี้ (src/lib/api/dispatch.ts · app-gateway.ts)
 *  405 method_not_allowed = มีเส้นทางแต่คนละ method · 404 not_found = ไม่มีเส้นทาง
 *  🔴 404 ของ "ไม่พบการ์ด/บอร์ด" ใช้รหัสเดียวกัน ⇒ แยกด้วยข้อความอังกฤษคงที่ของประตู */
export function isUnknownOp(e: unknown): boolean {
  if (statusOf(e) === 405) return codeOf(e) === "method_not_allowed";
  const en = (e as { messageEn?: unknown } | null)?.messageEn;
  return statusOf(e) === 404 && codeOf(e) === "not_found" && typeof en === "string" && /^No (API )?operation matches this path\.?$/.test(en);
}

/** ความสามารถของเซิร์ฟเวอร์ที่รู้แล้วในรอบที่เปิดแอปนี้ */
export function createCaps() {
  const missing = new Set<NewOp>();
  let k3b = false;
  let k3d = false;
  return {
    /** ลองคำสั่งใหม่ · ไม่รู้จัก = ทางเดิม และครั้งต่อไปไม่ลองอีก · ผิดพลาดแบบอื่น (403/409/422/เน็ต) = โยนต่อ ห้ามถอย */
    async withFallback<T>(op: NewOp, run: () => Promise<T>, old: () => Promise<T>): Promise<T> {
      if (missing.has(op)) return old();
      try {
        return await run();
      } catch (e) {
        if (!isUnknownOp(e)) throw e;
        missing.add(op);
        return old();
      }
    },
    /** คำตอบอ่านล่าสุดมีช่องของรุ่นใหม่ไหม */
    saw: (on: boolean): void => void (k3b = on),
    /** คำตอบอ่าน (boards.list · boards.get · search) มีช่องของ K3d ไหม ⇒ search รับ boardId/sort/this_week */
    sawSearch: (on: boolean): void => void (k3d = on),
    search: (): boolean => k3d,
    /** inbox.quickAdd รับ `note` */
    note: (): boolean => k3b,
    /** ทิ้งงานเข้าแล้วเปิดคืนได้ — ต้องรู้ก่อนทิ้ง ลองทีหลังไม่ได้ (ทิ้งไปแล้วคืนไม่ได้) */
    inboxReopen: (): boolean => k3b && !missing.has("inbox.reopen"),
  };
}
export type Caps = ReturnType<typeof createCaps>;

// ───────── การ์ด ─────────
export type KbLabel = { id: string; name: string; color: string };
/** สิ่งที่ผู้ใช้คนนี้ทำกับการ์ดได้จริง (สิทธิ์ ∩ บทบาท ∩ สถานะการ์ด) */
export type CardViewer = Record<"update" | "move" | "complete" | "archive" | "restore" | "comment" | "assign" | "label", boolean> & { /** K3d · ไม่มี = เซิร์ฟเวอร์ย้ายข้ามบอร์ดไม่ได้ */ moveToBoard?: boolean };

/** ช่องของ cards.get (CardDetailDto) ที่จอใช้ */
export type ApiCardBack = {
  description: string | null;
  dueAt: string | null;
  status: "ACTIVE" | "ARCHIVED";
  checklists: { id: string; title: string; items: { id: string; text: string; done: boolean }[] }[];
  comments: { id: string; body: string; author: { name: string }; createdAt: string; automationRuleId: string | null; aiGenerated: boolean }[];
  attachments: { id: string; name: string; contentType: string; url: string; isCover: boolean; uploadedBy: { name: string }; createdAt: string }[];
  mirror: { isMirror: boolean; sourceBoardId?: string | null };
  contentVersion?: string;
  watching?: boolean;
};
/** ช่องของ cards.detail (CardFullDetailDto) ที่ cards.get ไม่มี · ตั้งแต่ `role` ลงไป = รุ่นใหม่เท่านั้น */
export type ApiCardFull = {
  title: string;
  board: { id: string; name: string };
  column: { id: string };
  completedAt: string | null;
  assignees: Person[];
  labels: (string | KbLabel)[];
  role?: BoardRole | null;
  viewerCan?: CardViewer | null;
  columns?: { id: string; name: string; isDoneColumn: boolean }[];
  contentVersion?: string;
  isMirror?: boolean;
};

/** อ่านคนละจังหวะกับที่มีคนแก้ ⇒ ชื่อกับรายละเอียดคนละรุ่น ต้องอ่านใหม่ */
export const torn = (full: ApiCardFull, back: ApiCardBack): boolean => full.contentVersion !== back.contentVersion;

/** cards.detail (ชื่อ บอร์ด คอลัมน์ คน ป้าย สิทธิ์) + cards.get (รายละเอียดแบบมีรูปแบบ ขั้นตอน ความเห็นครบทุกข้อ ไฟล์) */
export function cardOf(cardId: string, full: ApiCardFull, back: ApiCardBack): CardInfo {
  const d = htmlToEditable(back.description);
  const tags = full.labels.filter((l): l is KbLabel => typeof l !== "string");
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
    labels: full.labels.map((l) => (typeof l === "string" ? l : l.name)),
    text: d.text,
    lossy: d.lossy,
    checklists: back.checklists.map((l) => ({ id: l.id, title: l.title, items: l.items.map((s) => ({ id: s.id, text: s.text, done: s.done })) })),
    comments: back.comments.map((x) => ({ id: x.id, name: x.author.name, body: x.body, at: x.createdAt, by: x.automationRuleId ? "rule" : x.aiGenerated ? "assistant" : "person" })),
    files: back.attachments.map((f) => ({ id: f.id, name: f.name, image: f.contentType.startsWith("image/"), url: f.url, by: f.uploadedBy.name, at: f.createdAt, cover: f.isCover })),
    ...(full.isMirror !== undefined ? { sourceKnown: true } : {}),
    ...(tags.length === full.labels.length && full.isMirror !== undefined ? { tags } : {}),
    ...(full.role ? { role: full.role } : {}),
    ...(full.viewerCan ? { viewer: full.viewerCan } : {}),
    ...(back.contentVersion ? { version: back.contentVersion } : {}),
    ...(typeof back.watching === "boolean" ? { watching: back.watching } : {}),
    ...(back.mirror.sourceBoardId ? { labelBoardId: back.mirror.sourceBoardId } : {}),
  };
}

export type CardPatch = {
  title?: string;
  description?: string | null;
  /** ต่างจากของเดิมแค่เอาเครื่องหมายหนา/เอียงออก */
  unmark?: boolean;
  /** รุ่นของเนื้อหาที่การแก้นี้วางทับ — สตริงทึบ ห้ามแยกส่วน · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */
  version?: string;
};
/** เนื้อคำขอของ cards.update */
export function updateBody({ title, description, unmark, version }: CardPatch): Record<string, unknown> {
  const out: Record<string, unknown> = title === undefined ? {} : { title };
  if (version) out.ifContentVersion = version;
  if (description === undefined) return out;
  if (!version) out.description = description ? outgoing(description) : description;
  // ข้อความที่เหลือตรงกับรูปข้อความล้วนที่เซิร์ฟเวอร์เทียบว่า "ไม่ได้แก้" (descriptionForUpdate) ⇒ ตัวหนาจะไม่หลุด จึงส่งเป็น HTML
  else if (description && unmark) out.description = toStored(description);
  else Object.assign(out, { description }, description ? { descriptionFormat: "text" } : {});
  return out;
}

/** คำตอบของ cards.moveToBoard (K3d/K3e) */
export type ApiMoved = {
  boardId: string;
  boardName: string;
  columnId: string;
  completedAt: string | null;
  createdLabels?: { id: string; name: string }[];
  droppedLabels?: string[];
  hiddenFields?: string[];
  /** คนที่ยังรับผิดชอบแต่เปิดการ์ดไม่ได้แล้ว · null = นับไม่ได้ */
  unseenAssignees?: { userId: string; name: string }[] | null;
  /** ใบสะท้อนบนบอร์ดอื่นที่ยังแสดงอยู่ */
  activeMirrors?: number;
  undoToken: string | null;
};
/** ผลข้างเคียงของการย้ายที่คนย้ายต้องรู้ */
export type MovedNews = { unseen: string[]; dropped: string[]; hidden: string[]; created: string[]; mirrors: number };
export const movedNews = (r: ApiMoved): MovedNews => ({ unseen: (r.unseenAssignees ?? []).map((x) => x.name), dropped: r.droppedLabels ?? [], hidden: r.hiddenFields ?? [], created: (r.createdLabels ?? []).map((x) => x.name), mirrors: r.activeMirrors ?? 0 });

// ───────── หน้าแรก ─────────
/** `sys` = ระบบที่แตะไอคอนเข้ามา (ร้านหนึ่งมีบอร์ดงานได้หลายใบ) ⇒ ใบนั้นใบเดียว · ไม่มี หรือไม่ใช่ใบของร้านนี้ (สลับร้านขณะจอเปิดค้าง · ใบถูกลบ) = ทุกใบ */
export function systemsShown<T extends { id: string }>(all: T[], sys: string | null): T[] {
  const one = all.filter((x) => x.id === sys);
  return one.length ? one : all;
}
export type ApiTask = Omit<HomeTask, "ord" | "systemId" | "can"> & { viewerCan?: { complete: boolean; update: boolean } | null };
export type ApiMyTasks = { groups: Record<"overdue" | "today" | "week" | "later" | "none", ApiTask[]>; truncated?: boolean };
export const tasksOf = ({ groups: g }: ApiMyTasks): Omit<HomeTask, "ord" | "systemId">[] =>
  [...g.overdue, ...g.today, ...g.week, ...g.later, ...g.none].map((x) => ({ id: x.id, title: x.title, boardId: x.boardId, boardName: x.boardName, columnName: x.columnName, dueAt: x.dueAt, ...(x.viewerCan ? { can: x.viewerCan.complete === true } : {}) }));

export type ApiBoard = { id: string; name: string; /** TENANT = ทุกคนในร้านดูได้ */ visibility?: "PRIVATE" | "TENANT"; unitId: string | null; cardCount: number; starred: boolean; unitName?: string | null; openCount?: number; overdueCount?: number; viewerCan?: { createCard: boolean } | null };
export const boardOf = (b: ApiBoard): Omit<HomeBoard, "systemId"> => ({
  id: b.id,
  name: b.name,
  unitId: b.unitId,
  starred: b.starred,
  cardCount: b.cardCount,
  ...(b.unitName ? { unitName: b.unitName } : {}),
  ...(b.openCount !== undefined ? { count: { open: b.openCount, late: b.overdueCount ?? 0 } } : {}),
  ...(b.viewerCan ? { can: b.viewerCan.createCard === true } : {}),
});

// ───────── ค้นหา · คลังเก็บ · แม่แบบ (K5c — คำสั่งพวกนี้มีครบทั้งสองรุ่น รูปคำตอบเดียวกัน) ─────────
export type ApiHit = Omit<Hit, "systemId">;
export const hitOf = (x: ApiHit): ApiHit => ({ id: x.id, title: x.title, boardId: x.boardId, boardName: x.boardName, columnName: x.columnName, dueAt: x.dueAt, completedAt: x.completedAt });
export type ApiArchive = { cards: { id: string; title: string; archivedAt: string | null; archivedBy: { name: string } | null; columnName: string | null }[]; columns: { id: string; name: string; archivedAt: string | null; cardCount: number }[] };
export const archiveOf = (r: ApiArchive): { cards: ArchCard[]; columns: ArchColumn[] } => ({
  cards: r.cards.map((x) => ({ id: x.id, title: x.title, at: x.archivedAt, by: x.archivedBy?.name ?? null, column: x.columnName })),
  columns: r.columns.map((x) => ({ id: x.id, name: x.name, at: x.archivedAt, cards: x.cardCount })),
});
/** op overview · `groups` ไม่มี = ไม่มีการ์ดตรงตัวกรองเลย */
export type ApiOverview = { rows: { id: string; title: string; boardName: string; columnId: string; dueAt: string | null; assignees: { name: string }[] }[]; total: number; boards: { id: string; name: string; count: number }[]; groups?: { key: string; rowIds: string[] }[]; /** K3f · ยอดหลังกรอง */ filteredTotals?: { open: number; overdue: number; dueToday: number } };
export const overviewOf = (r: ApiOverview): OvPage => ({
  rows: r.rows.map((x) => ({ id: x.id, title: x.title, boardName: x.boardName, people: x.assignees.map((p) => p.name), dueAt: x.dueAt })),
  total: r.total,
  ...(r.filteredTotals ? { totals: { open: r.filteredTotals.open, late: r.filteredTotals.overdue, today: r.filteredTotals.dueToday } } : {}),
  groups: Object.fromEntries((r.groups ?? []).map((g) => [g.key, g.rowIds])),
  boards: r.boards.map((b) => ({ id: b.id, name: b.name })),
});

/** columns/cards = จำนวนคอลัมน์และงานตัวอย่างในแม่แบบ · ไม่มี = เซิร์ฟเวอร์ไม่บอก */
export type Template = { id: string; key: string | null; name: string; columns?: number; cards?: number };
export type ApiTemplate = { id: string; key: string | null; name: string; structure?: { columns?: unknown; cards?: unknown } | null };
export function templateOf(x: ApiTemplate): Template {
  const { columns, cards } = x.structure ?? {};
  return { id: x.id, key: x.key, name: x.name, ...(Array.isArray(columns) ? { columns: columns.length } : {}), ...(Array.isArray(cards) ? { cards: cards.length } : {}) };
}

/** boards.get.viewerCan: รุ่นก่อน K3 = ไม่มี · K3 = moveCard/createCard · K3d เพิ่มแถวเมนู — ช่องที่ไม่มี = ไม่รู้ ให้ store ใช้บทบาทบอร์ดแล้วปิดเมื่อ 403 */
const CAN_KEYS = ["moveCard", "createCard", "rename", "archive", "createColumn", "renameColumn", "configureColumn", "moveColumn", "archiveColumn", "restoreColumn", "restoreCard", "bulkUpdate", "bulkArchive", "setVisibility", "setUnit", "manageMembers", "createLabel", "editLabel", "deleteLabel"] as const;
export function boardCanOf(v: Partial<Record<string, unknown>> | null | undefined): ViewerCan | null {
  if (!v) return null;
  return Object.fromEntries(CAN_KEYS.flatMap((k) => (typeof v[k] === "boolean" ? [[k, v[k]]] : [])));
}
/** รุ่น K3d: มีสิทธิ์ของเมนู ⇒ `starred` เป็นค่าจริงด้วย (รุ่นก่อนตอบ false เสมอ) */
export const hasMenuCan = (v: Partial<Record<string, unknown>> | null | undefined): boolean => typeof v?.rename === "boolean";

// ───────── ตั้งค่าบอร์ด (K7a) ─────────
/** boards.members.list — คืนอีเมลมาด้วย ตัดทิ้งตรงนี้ จอไม่ใช้ */
export type ApiMember = { userId: string; name: string; role: BoardRole; tenantRole: string };
export const memberOf = (m: ApiMember): Member => ({ userId: m.userId, name: m.name, role: m.role, shop: m.tenantRole });
export const setLabelOf = (l: KbLabel & { cardCount?: number }): SetLabel => ({ id: l.id, name: l.name, color: l.color, cards: l.cardCount ?? null });

/** สาขา (units.list) */
export type Unit = { id: string; name: string };
