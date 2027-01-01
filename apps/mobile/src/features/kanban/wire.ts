// รูปคำขอ/คำตอบของเซิร์ฟเวอร์ที่แอปต้องคุยได้ทั้งสองรุ่น (ก่อน/หลัง K3) — ล้วน ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k3wire-logic.mjs)
//   อ่าน: ช่องใหม่มี = ใช้ · ไม่มี = undefined แล้ว store ใช้ทางเดิม
//   เขียน (1): เส้นทางใหม่ = ลองก่อน เซิร์ฟเวอร์ไม่รู้จัก ⇒ ทางเดิม แล้วจำไว้จนปิดแอป (`withFallback`)
//   เขียน (2): ช่องใหม่ในคำสั่งเดิม = ห้ามลอง (schema ของรุ่นก่อนเป็น .strict() ⇒ ช่องเกิน = 422 เหมือนกรอกผิด) ส่งเมื่อคำตอบอ่านพิสูจน์แล้วว่าเป็นรุ่นใหม่
import type { ArchCard, ArchColumn } from "./archiveStore";
import type { ViewerCan } from "./boardStore";
import type { CardFile, CardInfo, Person } from "./cardStore";
import { kindOf, optionsOf, type CardField, type FieldValue } from "./fieldValue";
import type { HomeBoard, HomeTask } from "./home";
import type { BoardRole } from "./model";
import { isUnknownOp } from "./net";
import { named, personName } from "./people";
import { htmlToEditable, outgoing, toStored } from "./richtext";
import type { OvPage } from "./overview";
import type { Hit } from "./search";
import type { Rule, RuleKind, Run, RunsPage } from "./rulesStore";
import type { Member, SetField, SetLabel } from "./settingsStore";
import type { ShelfBoard } from "./shelfStore";

export { isUnknownOp };

// ───────── คำสั่งที่เซิร์ฟเวอร์รุ่นก่อนไม่มี ─────────
export type NewOp = "cards.assignees.change" | "cards.labels.change" | "cards.reopen" | "inbox.reopen" | "boards.assignees.list" | "units.list" | "boards.access.preview";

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
export type CardViewer = Record<"update" | "move" | "complete" | "archive" | "restore" | "comment" | "assign" | "label", boolean> & { /** K3d · ไม่มี = เซิร์ฟเวอร์ย้ายข้ามบอร์ดไม่ได้ */ moveToBoard?: boolean; /** K3v · false = การ์ดใบนี้บันทึกเป็นแม่แบบไม่ได้ · ไม่มี = รุ่นเก่า ดูจากบทบาท */ saveAsTemplate?: boolean };

type ApiFileRow = { id: string; name: string; contentType: string; bytes?: number; url: string; isCover: boolean; createdAt: string };
/** คำตอบของ attachments.create */
export type ApiFile = ApiFileRow & { uploadedByName: string };
/** "—" = เซิร์ฟเวอร์ไม่รู้ว่าใครแนบ ⇒ ไม่แสดง */
export const fileOf = (f: ApiFileRow, by: string): CardFile => ({ id: f.id, name: f.name, image: f.contentType.startsWith("image/"), url: f.url, by: by.trim() === "—" ? "" : personName(by), at: f.createdAt, cover: f.isCover, ...(typeof f.bytes === "number" ? { bytes: f.bytes } : {}) });

/** ช่องของ cards.get (CardDetailDto) ที่จอใช้ */
export type ApiCardBack = {
  description: string | null;
  dueAt: string | null;
  status: "ACTIVE" | "ARCHIVED";
  checklists: { id: string; title: string; items: { id: string; text: string; done: boolean }[] }[];
  comments: { id: string; body: string; author: { userId?: string; name: string }; createdAt: string; editedAt?: string | null; automationRuleId: string | null; aiGenerated: boolean }[];
  attachments: (ApiFileRow & { uploadedBy: { name: string } })[];
  mirror: { isMirror: boolean; sourceBoardId?: string | null };
  contentVersion?: string;
  watching?: boolean;
  // ใบสะท้อน = ค่าของต้นฉบับทั้งหมด
  startAt?: string | null;
  reminderMinutesBefore?: number | null;
  recurrenceRule?: string | null;
  /** กำหนดส่งปัจจุบันถูกเตือน “ใกล้ถึงกำหนด” ไปเมื่อไร (K3s) · null = ยัง · ไม่มีช่อง = เซิร์ฟเวอร์รุ่นก่อน */
  reminderSentAt?: string | null;
  /** ใบที่ระบบสร้างจากงานซ้ำ · ชื่อใบแม่ null = มองไม่เห็นใบแม่ */
  recurrenceParentId?: string | null;
  recurrenceParentTitle?: string | null;
  customFields?: ApiCardField[];
};
/** ช่องของ `customFields` และคำตอบของ cards.fields.set · `value` ของวันที่ = ISO */
export type ApiCardField = { fieldId: string; name: string; type: string; options?: unknown; value: FieldValue; display?: string; /** รุ่นของค่าช่องนี้บนการ์ดนี้ (K3s) */ contentVersion?: string };
export const cardFieldOf = (f: ApiCardField): CardField => ({ id: f.fieldId, name: f.name, kind: kindOf(f.type), options: optionsOf(f.options), value: f.value ?? null, ...(f.display ? { display: f.display } : {}), ...(f.contentVersion ? { version: f.contentVersion } : {}) });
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
    people: full.assignees.map(named),
    labels: full.labels.map((l) => (typeof l === "string" ? l : l.name)),
    text: d.text,
    lossy: d.lossy,
    checklists: back.checklists.map((l) => ({ id: l.id, title: l.title, items: l.items.map((s) => ({ id: s.id, text: s.text, done: s.done })) })),
    comments: back.comments.map((x) => ({ id: x.id, name: personName(x.author.name, x.author.userId), body: x.body, at: x.createdAt, by: x.automationRuleId ? "rule" : x.aiGenerated ? "assistant" : "person", ...(x.author.userId ? { userId: x.author.userId } : {}), ...(x.editedAt ? { edited: true as const } : {}) })),
    files: back.attachments.map((f) => fileOf(f, f.uploadedBy.name)),
    ...(full.isMirror !== undefined ? { sourceKnown: true } : {}),
    ...(tags.length === full.labels.length && full.isMirror !== undefined ? { tags } : {}),
    ...(full.role ? { role: full.role } : {}),
    ...(full.viewerCan ? { viewer: full.viewerCan } : {}),
    ...(back.contentVersion ? { version: back.contentVersion } : {}),
    ...(typeof back.watching === "boolean" ? { watching: back.watching } : {}),
    ...(back.mirror.sourceBoardId ? { labelBoardId: back.mirror.sourceBoardId } : {}),
    ...(back.startAt !== undefined ? { startAt: back.startAt } : {}),
    ...(back.reminderMinutesBefore !== undefined ? { remind: back.reminderMinutesBefore } : {}),
    ...(back.recurrenceRule !== undefined ? { rule: back.recurrenceRule } : {}),
    ...(back.reminderSentAt !== undefined ? { reminded: back.reminderSentAt } : {}),
    ...(back.recurrenceParentId ? { bornFrom: { title: back.recurrenceParentTitle ?? null } } : {}),
    ...(back.customFields ? { fields: back.customFields.map(cardFieldOf) } : {}),
  };
}

export type CardPatch = {
  /** กำหนดส่ง + วันเริ่ม + เตือนก่อน (แผ่นกำหนดส่ง) ไปในคำขอเดียว */
  dueAt?: string | null;
  startAt?: string | null;
  remind?: number | null;
  title?: string;
  description?: string | null;
  /** ต่างจากของเดิมแค่เอาเครื่องหมายหนา/เอียงออก */
  unmark?: boolean;
  /** รุ่นของเนื้อหาที่การแก้นี้วางทับ — สตริงทึบ ห้ามแยกส่วน · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */
  version?: string;
};
/** เนื้อคำขอของ cards.update */
export function updateBody({ title, description, unmark, version, dueAt, startAt, remind }: CardPatch): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(title === undefined ? {} : { title }), ...(dueAt === undefined ? {} : { dueAt }), ...(startAt === undefined ? {} : { startAt }), ...(remind === undefined ? {} : { reminderMinutesBefore: remind }) };
  if (version) out.ifContentVersion = version;
  if (description === undefined) return out;
  if (!version) out.description = description ? outgoing(description) : description;
  // ข้อความที่เหลือตรงกับรูปข้อความล้วนที่เซิร์ฟเวอร์เทียบว่า "ไม่ได้แก้" (descriptionForUpdate) ⇒ ตัวหนาจะไม่หลุด จึงส่งเป็น HTML
  else if (description && unmark) out.description = toStored(description);
  else Object.assign(out, { description }, description ? { descriptionFormat: "text" } : {});
  return out;
}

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

export type ApiBoard = { id: string; name: string; /** TENANT = ทุกคนในร้านดูได้ */ visibility?: "PRIVATE" | "TENANT"; unitId: string | null; cardCount: number; /** boards.get ตอบบอร์ดในคลังตามปกติ (ไม่ใช่ 404) บอกด้วยช่องนี้ */ status?: "ACTIVE" | "ARCHIVED"; starred: boolean; unitName?: string | null; openCount?: number; overdueCount?: number; viewerCan?: { createCard: boolean } | null };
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
/** op boards.archivedList (K3k) · `archivedByName` null = เก็บก่อนมีประวัติ */
export type ApiShelved = { id: string; name: string; archivedAt: string | null; archivedByName: string | null; cardCount: number };
export const shelvedOf = (x: ApiShelved): Omit<ShelfBoard, "systemId"> => ({ id: x.id, name: x.name, at: x.archivedAt, by: x.archivedByName ? personName(x.archivedByName) : null, cards: x.cardCount });
export type ApiHit = Omit<Hit, "systemId">;
export const hitOf = (x: ApiHit): ApiHit => ({ id: x.id, title: x.title, boardId: x.boardId, boardName: x.boardName, columnName: x.columnName, dueAt: x.dueAt, completedAt: x.completedAt });
export type ApiArchive = { cards: { id: string; title: string; archivedAt: string | null; archivedBy: { name: string } | null; columnName: string | null }[]; columns: { id: string; name: string; archivedAt: string | null; cardCount: number }[] };
export const archiveOf = (r: ApiArchive): { cards: ArchCard[]; columns: ArchColumn[] } => ({
  cards: r.cards.map((x) => ({ id: x.id, title: x.title, at: x.archivedAt, by: x.archivedBy ? personName(x.archivedBy.name) : null, column: x.columnName })),
  columns: r.columns.map((x) => ({ id: x.id, name: x.name, at: x.archivedAt, cards: x.cardCount })),
});
/** op overview · `groups` ไม่มี = ไม่มีการ์ดตรงตัวกรองเลย */
export type ApiOverview = { rows: { id: string; title: string; boardName: string; columnId: string; dueAt: string | null; assignees: { name: string }[] }[]; total: number; boards: { id: string; name: string; count: number }[]; groups?: { key: string; rowIds: string[] }[]; /** K3f · ยอดหลังกรอง */ filteredTotals?: { open: number; overdue: number; dueToday: number } };
export const overviewOf = (r: ApiOverview): OvPage => ({
  rows: r.rows.map((x) => ({ id: x.id, title: x.title, boardName: x.boardName, people: x.assignees.map((p) => personName(p.name)), dueAt: x.dueAt })),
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
const CAN_KEYS = ["moveCard", "createCard", "rename", "archive", "createColumn", "renameColumn", "configureColumn", "moveColumn", "archiveColumn", "restoreColumn", "restoreCard", "bulkUpdate", "bulkArchive", "setVisibility", "setUnit", "manageMembers", "createLabel", "editLabel", "deleteLabel", "archiveBoard", "restoreBoard"] as const;
export function boardCanOf(v: Partial<Record<string, unknown>> | null | undefined): ViewerCan | null {
  if (!v) return null;
  return Object.fromEntries(CAN_KEYS.flatMap((k) => (typeof v[k] === "boolean" ? [[k, v[k]]] : [])));
}
/** รุ่น K3d: มีสิทธิ์ของเมนู ⇒ `starred` เป็นค่าจริงด้วย (รุ่นก่อนตอบ false เสมอ) */
export const hasMenuCan = (v: Partial<Record<string, unknown>> | null | undefined): boolean => typeof v?.rename === "boolean";

// ───────── ตั้งค่าบอร์ด (K7a) ─────────
/** boards.members.list — คืนอีเมลทั้งในช่อง email (ไม่รับ) และในช่องชื่อของคนที่ยังไม่ตั้งชื่อ */
export type ApiMember = { userId: string; name: string; role: BoardRole; tenantRole: string };
export const memberOf = (m: ApiMember): Member => ({ userId: m.userId, name: personName(m.name, m.userId), role: m.role, shop: m.tenantRole });
export const setLabelOf = (l: KbLabel & { cardCount?: number }): SetLabel => ({ id: l.id, name: l.name, color: l.color, cards: l.cardCount ?? null });

/** fields.list */
export type ApiSetField = { id: string; name: string; type: string; options?: unknown; showOnCard?: boolean; /** รุ่นของชื่อ ตัวเลือก และแสดงบนการ์ด (K3s) */ contentVersion?: string };
export const setFieldOf = (f: ApiSetField): SetField => ({ id: f.id, name: f.name, kind: kindOf(f.type), options: optionsOf(f.options), show: f.showOnCard === true, ...(f.contentVersion ? { version: f.contentVersion } : {}) });

/** templates.cards.list (K7h) · steps = จำนวนขั้นตอนทั้งหมด · 🔴 ไม่มีรายละเอียดในคำตอบ และ labelCount นับป้ายที่ถูกลบแล้วด้วย (ไม่รับ) */
export type CardTemplate = { id: string; name: string; /** ชื่อการ์ดที่จะได้ */ title: string; steps: number };
export type ApiCardTemplate = { id: string; name: string; title: string; checklistItemCount?: number };
export const cardTemplateOf = (x: ApiCardTemplate): CardTemplate => ({ id: x.id, name: x.name, title: x.title, steps: x.checklistItemCount ?? 0 });

/** boards.access.preview (K3i): ถ้าเปลี่ยนแล้วกี่คนเสีย/ได้การมองเห็น · กี่คนในนั้นยังมีงานค้าง · การ์ดกี่ใบที่บอร์ดอื่นยังเห็นผ่านใบสะท้อน */
export type AccessPreview = { losing: number; gaining: number; losingAssignees: number; mirrorsElsewhere: number };
/** รูปคำตอบไม่ครบ = ไม่ใช้ (ไม่แสดงตัวเลขผิด ๆ) */
export const previewOf = (r: Partial<AccessPreview> | null | undefined): AccessPreview | null => {
  const { losing, gaining, losingAssignees, mirrorsElsewhere } = r ?? {};
  return [losing, gaining, losingAssignees, mirrorsElsewhere].every((n) => typeof n === "number") ? { losing: losing!, gaining: gaining!, losingAssignees: losingAssignees!, mirrorsElsewhere: mirrorsElsewhere! } : null;
};

/** สาขา (units.list) */
export type Unit = { id: string; name: string };

// ───────── กฎอัตโนมัติ (K7b) ─────────
const KINDS: readonly RuleKind[] = ["RULE", "CARD_BUTTON", "BOARD_BUTTON", "SCHEDULED", "DUE_DATE"];
/** automation.rules.list — 🔴 ไม่รับ conditions/actions (มีที่อยู่เว็บฮุค) เข้าแอปเลย */
export type ApiRule = { id: string; name: string; kind?: string; enabled?: boolean; runsThisMonth?: number; sentence?: string };
/** อีเมลที่เซิร์ฟเวอร์ใส่ในประโยคแทนชื่อคนที่ยังไม่ตั้งชื่อ (`automation.ts` `name ?? email`) → คำแทนเดียวกับ people.ts · ที่อยู่เว็บฮุค (`https://user:pw@host/…`) ผ่านไปทั้งก้อน ไม่แตะ */
/** อันดับตามลำดับ: ข้อความในเครื่องหมายคำพูด “…” (ผู้ใช้พิมพ์เอง ไม่แตะ) → ที่อยู่เว็บฮุค (ไม่แตะ) → อีเมล (ส่วนหน้า @ รับเฉพาะอักษรอีเมลละติน ไม่กลืนอักษรไทยที่ติดกัน) */
const URL_OR_EMAIL = /(“[^”]*”)|(https?:\/\/[^\s“”"'‘’<>]+)|([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g;
export const sentenceOf = (s: string): string => s.replace(URL_OR_EMAIL, (m, quoted?: string, url?: string) => (quoted || url ? m : personName(m)));
export const ruleOf = (r: ApiRule): Rule => ({
  id: r.id,
  name: r.name,
  kind: KINDS.find((k) => k === r.kind) ?? "RULE",
  enabled: r.enabled === true,
  runs: typeof r.runsThisMonth === "number" ? r.runsThisMonth : null,
  sentence: typeof r.sentence === "string" && r.sentence.trim() ? sentenceOf(r.sentence.trim()) : null,
});

/** automation.runs.list */
export type ApiRun = { id: string; ruleName?: string; status: string; detail?: string | null; cardTitle?: string | null; createdAt: string };
export type ApiRuns = { items: ApiRun[]; nextCursor: string | null; usage?: { used?: unknown; limit?: unknown } | null };
/** เหตุที่ล้มที่ยอมให้ขึ้นจอ = รายการอนุญาต (ไม่ใช่รายการห้าม): ข้อความไทยสั้น ๆ ที่เซิร์ฟเวอร์เขียนเอง
 *  มีได้เฉพาะอักษรไทย ตัวเลข ช่องว่าง และ ( ) / · — – - , . % “ ” ‘ ’ " ' ! ? : ⇒ ไม่มีอักษรละติน (ไม่มี `fetch failed` · `getaddrinfo` · ชื่อโฮสต์ · URL) · ไม่มี @ · ไม่มีเลขจุดคั่น (IP) หรือ :พอร์ต · ไม่หลายบรรทัด · ไม่ยาวเกิน 140 */
const SAFE_CHARS = /^[฀-๿0-9 ()/·—–\-,.%“”‘’"'!?:]+$/;
const THAI = /[฀-๿]/;
export function safeReason(s: string | null | undefined): string | null {
  const x = (s ?? "").trim();
  if (!x || x.length > 140 || !THAI.test(x) || !SAFE_CHARS.test(x) || /\d[.:]\d|:\d|\.\d/.test(x)) return null;
  return x;
}
const DELETED_RULE = "กฎที่ถูกลบไปแล้ว";
/** `automation.ts` executeActions: `${prefix}การกระทำที่ ${i + 1} (${actionKindLabel}): ${why}` · กฎ "ตามวันครบกำหนด" มี prefix `due:YYYY-MM-DD · ` (dayKey ของ sweepDueDateRules) */
const FAIL_DETAIL = /^(?:due:\d{4}-\d{2}-\d{2} · )?การกระทำที่ (\d+) \(([^)]*)\): ([\s\S]*)$/;
export function runOf(r: ApiRun): Run {
  const ok = r.status !== "FAILED";
  const detail = r.detail ?? "";
  const m = ok ? null : FAIL_DETAIL.exec(detail);
  // เว็บฮุคไม่บอกเหตุ (อาจมีโฮสต์ปลายทาง) · จับรูปไม่ได้แต่ข้อความพูดถึงเว็บฮุค = ไม่บอกเหตุเหมือนกัน
  const hook = m ? m[2]!.startsWith("ยิงเว็บฮุค") : !ok && detail.includes("เว็บฮุค");
  const what = m ? (hook ? "webhook" : (safeReason(m[2]) ?? "")) : "";
  return {
    id: r.id,
    rule: !r.ruleName || r.ruleName === DELETED_RULE ? null : r.ruleName,
    ok,
    at: r.createdAt,
    card: r.cardTitle || null,
    fail: m ? { step: Number(m[1]), what } : null,
    why: ok || hook ? null : safeReason(m ? m[3] : detail),
  };
}
export const runsOf = (r: ApiRuns): RunsPage => ({
  items: r.items.map(runOf),
  nextCursor: r.nextCursor ?? null,
  usage: typeof r.usage?.used === "number" && typeof r.usage.limit === "number" ? { used: r.usage.used, limit: r.usage.limit } : null,
});
