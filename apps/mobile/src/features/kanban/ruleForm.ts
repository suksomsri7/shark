// ตัวสร้าง/แก้กฎอัตโนมัติ (K7c · N24) — ร่างของฟอร์ม ⇄ รูปที่เซิร์ฟเวอร์รับ · ล้วน ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7c-logic.mjs)
//   รูปที่เซิร์ฟเวอร์รับ = RuleInputSchema ของ src/lib/modules/kanban/automation.ts · เซิร์ฟเวอร์เป็นผู้ตรวจ ที่นี่ตรวจแค่ช่องว่าง/รูปแบบ
//   🔴 เงื่อนไข/การกระทำที่มาจากเซิร์ฟเวอร์เก็บ `raw` ไว้ทั้งก้อน: ไม่แตะ = ส่งกลับก้อนเดิม (ช่องที่จอไม่รู้จักไม่หาย) · แตะ = ประกอบใหม่จากช่องของฟอร์ม
//   🔴 ที่อยู่ที่ถูกปิดบัง (`https://โดเมน/…`): แก้กฎส่งเฉพาะช่องที่เปลี่ยน ⇒ ไม่แตะการกระทำ = ไม่ส่งช่อง actions (เซิร์ฟเวอร์คงของเดิม) · แตะแล้วยังเหลือค่าปิดบัง = ไม่ให้ส่ง
import type { RuleKind } from "./rulesStore";
import type { KbKey, KbT } from "./strings";

type Obj = Record<string, unknown>;
export const MAX_ITEMS = 20;
export const NAME_MAX = 120;
/** ช่อง amountSatang ของคำขออนุมัติเป็นจำนวนเต็ม 32 บิต */
export const SATANG_MAX = 2_147_483_647;

// ───────── เมื่อไหร่ ─────────
/** ครบทุกตัวของ KANBAN_AUTOMATION_EVENTS (src/lib/automation/labels.ts) */
export const RULE_EVENTS = ["kanban.card.moved", "kanban.card.created", "kanban.card.assigned", "kanban.card.completed", "kanban.card.due_soon", "kanban.card.overdue", "kanban.checklist.completed", "kanban.comment.added"] as const;
export type WhenKey = "moved" | "created" | "due" | "schedule" | "button" | "assigned" | "completed" | "checklist" | "comment";
export const WHEN_MAIN: readonly WhenKey[] = ["moved", "created", "due", "schedule", "button"];
export const WHEN_MORE: readonly WhenKey[] = ["completed", "assigned", "checklist", "comment"];
const EVENT_OF: Partial<Record<WhenKey, string>> = { moved: "kanban.card.moved", created: "kanban.card.created", assigned: "kanban.card.assigned", completed: "kanban.card.completed", checklist: "kanban.checklist.completed", comment: "kanban.comment.added" };
const SOON = "kanban.card.due_soon";
const LATE = "kanban.card.overdue";
/** on/before/after = กฎชนิด DUE_DATE · soon/late = เหตุการณ์ที่ระบบยิงตามกำหนดส่ง */
export type DueMode = "on" | "before" | "after" | "soon" | "late";
export const DUE_MODES: readonly DueMode[] = ["on", "before", "after", "soon", "late"];

// ───────── กับการ์ดแบบไหน ─────────
export type CondKey = "column:is" | "column:is_not" | "label:has" | "label:not_has" | "assignee:is" | "assignee:is_empty" | "due:within_days" | "due:overdue" | "due:none" | "source:is" | "custom_field";
/** ลำดับ = ที่แสดง · สามข้อแรกอยู่หน้า (แบบ RuleStep2) */
export const COND_MAIN: readonly CondKey[] = ["label:has", "assignee:is", "due:overdue"];
export const COND_MORE: readonly CondKey[] = ["label:not_has", "assignee:is_empty", "due:within_days", "due:none", "column:is", "column:is_not", "source:is", "custom_field"];
export const FIELD_OPS = ["eq", "neq", "gt", "lt", "contains"] as const;
export type FieldOp = (typeof FIELD_OPS)[number];
export const SOURCES = ["MANUAL", "TEMPLATE", "CHAT", "FORM", "EMAIL", "AUTOMATION", "AI"] as const;
export type FieldType = "TEXT" | "NUMBER" | "DATE" | "CHECKBOX" | "SELECT";
/** การเทียบที่ได้ผลจริงกับช่องแต่ละชนิด (fieldMatches ของเซิร์ฟเวอร์: gt/lt เทียบเป็นตัวเลข · ช่องวันที่ = ข้อความเวลาเต็มแบบ UTC ⇒ ใช้ได้เฉพาะ "มีคำว่า" เช่น 2026-12 · มากกว่า/น้อยกว่าเป็นเท็จเสมอ เท่ากับต้องตรงถึงวินาที) */
export const OPS_OF: Record<FieldType, readonly FieldOp[]> = { TEXT: ["eq", "neq", "contains"], NUMBER: ["eq", "neq", "gt", "lt"], SELECT: ["eq", "neq"], CHECKBOX: ["eq"], DATE: ["contains"] };

/** `raw` = ก้อนเดิมจากเซิร์ฟเวอร์ที่ยังไม่ถูกแตะ · `hoist` = คอลัมน์ของ "การ์ดย้ายเข้าคอลัมน์" (เลือกที่ขั้น 1 ไม่ขึ้นที่ขั้น 2) */
export type Cond = { k: number; raw: Obj | null; hoist?: true; field: string; op: string; value: string; fieldId: string; vtype: "string" | "number" | "boolean" };

// ───────── ให้ทำอะไร ─────────
export const ACT_MAIN = ["notify", "assign", "move_column", "add_label"] as const;
export const ACT_MORE = ["comment", "set_due", "add_checklist", "create_card", "remove_label", "unassign_all", "archive", "open_approval", "webhook"] as const;
/** รายการพับที่ให้เลือก — ซ่อน "เปิดคำขออนุมัติ" ไว้ก่อน (มติเจ้าของ 2 ม.ค. K4a: สายอนุมัติของการ์ดยังตั้งไม่ได้) · กฎเดิมที่ใช้อยู่ (`current`) ยังเห็น แก้ และเปลี่ยนได้ */
export const moreActs = (current: ActType | null): ActType[] => ACT_MORE.filter((x) => x !== "open_approval" || x === current);
export type ActType = (typeof ACT_MAIN)[number] | (typeof ACT_MORE)[number];
export const ACT_TYPES: readonly ActType[] = [...ACT_MAIN, ...ACT_MORE];
export const TARGETS = ["admins", "assignees", "creator"] as const;
export type Target = (typeof TARGETS)[number] | string[];
/** ช่องของทุกชนิดรวมกัน (ชนิดไหนใช้ช่องไหนดู `buildAct`) · `message: null` = ใช้ข้อความที่แอปเดาให้ · `keep` = นับจากกำหนดส่งเดิม (undefined = ไม่ระบุ) */
export type Act = { k: number; raw: Obj | null; type: ActType | null; columnId: string; labelId: string; userId: string; days: string; back: boolean; keep?: boolean; title: string; items: string; templateId: string; text: string; to: Target; message: string | null; baht: string; boardId: string; toColumnId: string; url: string };

export type Draft = {
  /** null = สร้างใหม่ */
  from: { kind: RuleKind; acts: Act[]; conds: Cond[]; body: Obj } | null;
  kind: RuleKind;
  event: string;
  cron: string;
  due: { dir: -1 | 0 | 1; days: string };
  conds: Cond[];
  acts: Act[];
  /** null = ชื่อที่แอปเดาให้ */
  name: string | null;
};

let seq = 0;
const nextK = () => ++seq;
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});

export const newAct = (type: ActType | null = null): Act => ({ k: nextK(), raw: null, type, columnId: "", labelId: "", userId: "", days: "1", back: false, title: "", items: "", templateId: "", text: "", to: "admins", message: null, baht: "", boardId: "", toColumnId: "", url: "" });
export function newCond(key: CondKey, value = "", fieldId = "", vtype: Cond["vtype"] = "string"): Cond {
  const [field, op] = key === "custom_field" ? [key, "eq"] : (key.split(":") as [string, string]);
  return { k: nextK(), raw: null, field, op, value, fieldId, vtype };
}
export const condKey = (c: Cond): CondKey => (c.field === "custom_field" ? "custom_field" : (`${c.field}:${c.op}` as CondKey));

export type DoneColumn = { id: string; isDoneColumn?: boolean };
/** กฎใหม่: การ์ดย้ายเข้าคอลัมน์เสร็จ → แจ้งเตือนผู้ดูแลบอร์ด (ตัวเลือกแรกของแบบ · แก้ได้ทุกข้อ) */
export function newDraft(columns: readonly DoneColumn[]): Draft {
  const done = columns.find((x) => x.isDoneColumn);
  return { from: null, kind: "RULE", event: EVENT_OF.moved!, cron: "0 8 * * *", due: { dir: 0, days: "1" }, conds: done ? [{ ...newCond("column:is", done.id), hoist: true }] : [], acts: [newAct("notify")], name: null };
}

/** กฎหนึ่งใบจาก automation.rules.list (รวม conditions/actions) */
export type ApiRuleFull = { id: string; name: string; kind?: string; event?: string | null; scheduleCron?: string | null; dueOffsetDays?: number | null; conditions?: unknown; actions?: unknown };
const KINDS: readonly RuleKind[] = ["RULE", "CARD_BUTTON", "BOARD_BUTTON", "SCHEDULED", "DUE_DATE"];

function condOf(raw: unknown): Cond {
  const r = obj(raw);
  const field = str(r.field);
  const inner = field === "custom_field" ? obj(r.value) : null;
  const v = inner ? inner.value : r.value;
  return { k: nextK(), raw: r, field, op: str(r.op), value: typeof v === "boolean" ? String(v) : str(v), fieldId: inner ? str(inner.fieldId) : "", vtype: typeof v === "boolean" ? "boolean" : typeof v === "number" ? "number" : "string" };
}
function actOf(raw: unknown): Act {
  const r = obj(raw);
  const p = obj(r.params);
  const type = ACT_TYPES.find((x) => x === r.type) ?? null;
  const days = typeof p.offsetDays === "number" ? p.offsetDays : 1;
  return {
    ...newAct(type),
    raw: r,
    columnId: type === "move_column" ? str(p.columnId) : "",
    toColumnId: type === "create_card" ? str(p.columnId) : "",
    labelId: str(p.labelId),
    userId: type === "create_card" ? str(p.assigneeUserId) : str(p.userId),
    days: String(Math.abs(days)),
    back: days < 0,
    ...(typeof p.keepTime === "boolean" ? { keep: p.keepTime } : {}),
    title: str(p.title),
    items: Array.isArray(p.items) ? p.items.map(str).join("\n") : "",
    templateId: str(p.templateId),
    text: str(p.text),
    to: Array.isArray(p.to) ? p.to.map(str) : (TARGETS.find((x) => x === p.to) ?? "admins"),
    message: type === "notify" ? str(p.message) : null,
    baht: typeof p.amountSatang === "number" ? satangToBaht(p.amountSatang) : "",
    boardId: str(p.boardId),
    url: str(p.url),
  };
}

export function draftOf(r: ApiRuleFull): Draft {
  const kind = KINDS.find((k) => k === r.kind) ?? "RULE";
  const event = r.event ?? "";
  const conds = (Array.isArray(r.conditions) ? r.conditions : []).map(condOf);
  // เซิร์ฟเวอร์อ่าน "คอลัมน์คือ" ข้อแรกของเหตุการณ์ย้ายการ์ดเป็นคอลัมน์ปลายทาง (describeRule) — จอทำเหมือนกัน ลำดับเดิมไม่ขยับ
  const at = kind === "RULE" && event === EVENT_OF.moved ? conds.findIndex((c) => c.field === "column" && c.op === "is") : -1;
  if (at >= 0) conds[at] = { ...conds[at]!, hoist: true };
  const acts = (Array.isArray(r.actions) ? r.actions : []).map(actOf);
  const n = r.dueOffsetDays ?? 0;
  const d: Draft = { from: null, kind, event, cron: r.scheduleCron || "0 8 * * *", due: { dir: n < 0 ? -1 : n > 0 ? 1 : 0, days: String(Math.abs(n) || 1) }, conds, acts, name: r.name };
  return { ...d, from: { kind, acts, conds, body: { name: r.name, kind, ...whenBody(d), conditions: conds.map((c) => c.raw), actions: acts.map((a) => a.raw) } } };
}

// ───────── เงิน: บาท (สตริง) → สตางค์ (จำนวนเต็ม) ─────────
const digits = (s: string): string => s.normalize("NFKC").replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));
/** null = ไม่กรอก (ไม่ระบุยอด) · "bad" = รูปแบบไม่รับ (ติดลบ · ทศนิยมเกิน 2 ตำแหน่ง · ไม่ใช่ตัวเลข) · "big" = เกินที่ระบบเก็บได้ · ต่อสตริงแล้วอ่านเป็นจำนวนเต็ม ไม่มีการคูณ */
export function bahtToSatang(raw: string): number | null | "bad" | "big" {
  const s = digits(raw).trim();
  if (!s) return null;
  const plain = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, "") : s;
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(plain);
  if (!m) return "bad";
  const joined = `${m[1]}${(m[2] ?? "").padEnd(2, "0")}`.replace(/^0+(?=\d)/, "");
  if (joined.length > 10) return "big";
  const n = Number.parseInt(joined, 10);
  return n > SATANG_MAX ? "big" : n;
}
export function satangToBaht(n: number): string {
  const s = String(n).padStart(3, "0");
  const frac = s.slice(-2);
  return frac === "00" ? s.slice(0, -2) : `${s.slice(0, -2)}.${frac}`;
}

const withCommas = (s: string): string => {
  const [whole, frac] = s.split(".") as [string, string?];
  return whole.replace(/\B(?=(\d{3})+$)/g, ",") + (frac ? `.${frac}` : "");
};

/** จำนวนเต็มไม่ติดลบจากช่องพิมพ์ · ว่าง/ไม่ใช่ตัวเลข = null */
export function intOf(raw: string): number | null {
  const s = digits(raw).trim();
  return /^\d{1,4}$/.test(s) ? Number.parseInt(s, 10) : null;
}
/** ค่าเทียบของช่องตัวเลข */
function numOf(raw: string): number | null {
  const s = digits(raw).trim();
  return /^-?\d{1,15}(\.\d{1,6})?$/.test(s) ? Number(s) : null;
}

// ───────── เวลา (parseKanbanCron ของเซิร์ฟเวอร์: "นาที ชั่วโมง * * วัน") ─────────
/** `days` null = ทุกวัน */
export type Cron = { minute: number; hour: number; days: number[] | null };
export function cronOf(raw: string): Cron | null {
  // รับเท่าที่เซิร์ฟเวอร์รับทุกตัว (เช่น "0 008 * * 1," ที่มาทาง API) ไม่งั้นจอแสดงเวลาผิดจากของจริง
  const [m, h, dom, month, dow, ...rest] = raw.trim().split(/\s+/);
  if (!m || !h || !dow || rest.length || dom !== "*" || month !== "*" || !/^\d+$/.test(m) || !/^\d+$/.test(h)) return null;
  const minute = Number(m);
  const hour = Number(h);
  const days = dow === "*" ? null : [...new Set(dow.split(",").map(Number))].sort((a, b) => a - b);
  if (minute > 59 || hour > 23 || days?.some((n) => !Number.isInteger(n) || n < 0 || n > 6)) return null;
  return { minute, hour, days };
}
export const cronText = ({ minute, hour, days }: Cron): string => `${minute} ${hour} * * ${!days || !days.length || days.length === 7 ? "*" : [...days].sort((a, b) => a - b).join(",")}`;
export const clock = ({ minute, hour }: Cron): string => `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

// ───────── ที่อยู่ที่ถูกปิดบัง (src/lib/core/mask-url.ts) ─────────
const DOTS = /…|%e2%80%a6/i;
/** ปิดบังทั้งก้อน (ช่องที่อยู่ของเว็บฮุค) — กว้างกว่าตัวจับของเซิร์ฟเวอร์โดยตั้งใจ: มี … ตรงไหนก็ไม่ใช่ที่อยู่เต็ม */
export const isMaskedUrl = (url: string): boolean => DOTS.test(url);
/** ที่อยู่ปิดบังที่ฝังอยู่ในข้อความ (ชื่อกฎ · ความเห็น · ข้อความแจ้งเตือน) */
const MASKED_IN_TEXT = /[a-z][a-z0-9+.-]*:\/\/(?:[^\s“”<>/]*\/)?(?:…|%e2%80%a6)/i;
/** มีค่าปิดบังอยู่ที่ไหนสักแห่งในก้อนนี้ — ด่านสุดท้ายก่อนส่งทุกคำสั่ง */
export function hasMasked(v: unknown): boolean {
  if (typeof v === "string") return MASKED_IN_TEXT.test(v);
  if (Array.isArray(v)) return v.some(hasMasked);
  if (!v || typeof v !== "object") return false;
  const o = v as Obj;
  if (o.type === "webhook" && isMaskedUrl(str(obj(o.params).url))) return true;
  return Object.values(o).some(hasMasked);
}

// ───────── คำของสิ่งที่เลือก ─────────
export type ListKey = "columns" | "labels" | "people" | "fields" | "templates" | "boards" | `cols:${string}`;
/** `t` = คำแปล · `name` = ชื่อที่ขึ้นจอของสิ่งที่อ้างถึง (ยังโหลด/ไม่พบ = คำแทน) · `sure` = ชื่อจริงเท่านั้น (null = ยังไม่รู้) · `kind` = ชนิดของช่องข้อมูล (null = ยังไม่รู้) */
export type Words = { t: KbT; kind(fieldId: string): FieldType | null; /** รายการนี้ยังไม่มาถึง: คำที่ขึ้นแทนค่า · null = โหลดแล้ว */ waiting(list: ListKey): KbKey | null; name(list: ListKey, id: string): string; sure(list: ListKey, id: string): string | null };

export function whenKey(d: Draft): WhenKey | null {
  if (d.kind === "SCHEDULED") return "schedule";
  if (d.kind === "DUE_DATE") return "due";
  if (d.kind !== "RULE") return "button";
  if (d.event === SOON || d.event === LATE) return "due";
  return (Object.keys(EVENT_OF) as WhenKey[]).find((k) => EVENT_OF[k] === d.event) ?? null;
}
export const dueMode = (d: Draft): DueMode => (d.kind === "RULE" ? (d.event === SOON ? "soon" : "late") : d.due.dir < 0 ? "before" : d.due.dir > 0 ? "after" : "on");
export const hoisted = (d: Draft): Cond | null => d.conds.find((c) => c.hoist) ?? null;

/** กฎที่ทำกับการ์ดใบหนึ่ง (มีการ์ดให้ย้าย/ติดป้าย) — ตามเวลาและปุ่มบนบอร์ดไม่มีการ์ด (executeActions ได้ card = null) */
export const hasCard = (kind: RuleKind): boolean => kind !== "SCHEDULED" && kind !== "BOARD_BUTTON";
/** เซิร์ฟเวอร์ดูเงื่อนไขเฉพาะกฎสองชนิดนี้ (runForKanbanEvent · sweepDueDateRules) — ปุ่มกับตามเวลาไม่ดู */
export const usesConds = (kind: RuleKind): boolean => kind === "RULE" || kind === "DUE_DATE";
export function fits(kind: RuleKind, a: Act): boolean {
  if (hasCard(kind) || a.type === null || a.type === "webhook" || a.type === "create_card") return true;
  return a.type === "notify" && (Array.isArray(a.to) || a.to === "admins");
}

/** เพดานการ์ดที่ dryRun ของเซิร์ฟเวอร์หยิบมาดู (ใหม่ก่อน) — ได้เท่านี้ = อาจมีมากกว่า */
export const DRY_MAX = 200;
export const dryCount = (n: number, of: number, t: KbT): string => t(of >= DRY_MAX ? "rbAtLeast" : "rbCards", { n });
/** ผลลอง: บอกแค่ว่า "ตรงเงื่อนไข" ในการ์ดกลุ่มไหน — เซิร์ฟเวอร์ไม่ได้ดูว่าเหตุการณ์ของขั้น 1 เกิดกับการ์ดนั้นจริง จึงไม่ใช่จำนวนครั้งที่กฎจะทำงาน */
export function drySay(d: Draft, total: number, t: KbT): string {
  if (!total) return t("rbTriedNone");
  return t(d.kind === "DUE_DATE" ? "rbTriedAhead" : d.event === EVENT_OF.created ? "rbTriedNew" : "rbTriedBack", { n: dryCount(total, total, t) });
}

/** ลองย้อนหลังได้ไหม (dryRun ของเซิร์ฟเวอร์: กฎเหตุการณ์มองย้อน 30 วัน · วันครบกำหนดมองไปข้างหน้า 30 วัน · ปุ่ม/ตามเวลาคืนศูนย์เสมอ) */
export const dryLook = (kind: RuleKind): "back" | "ahead" | null => (kind === "RULE" ? "back" : kind === "DUE_DATE" ? "ahead" : null);

const DUE_WORD: Record<DueMode, KbKey> = { on: "rbDueOn", before: "rbDueBefore", after: "rbDueAfter", soon: "rbDueSoon", late: "rbDueLate" };
export const dueWord = (d: Draft, t: KbT): string => t(DUE_WORD[dueMode(d)], { n: intOf(d.due.days) ?? "?" });
export function daysWord(c: Cron, w: Words): string {
  return !c.days || c.days.length === 7 ? w.t("rbEveryDay") : c.days.map((i) => w.t(`rbDay${i}` as KbKey)).join(" ");
}
const WHEN_SAY: Record<Exclude<WhenKey, "moved" | "due" | "schedule" | "button">, KbKey> = { created: "rbSayCreated", assigned: "rbSayAssigned", completed: "rbSayCompleted", checklist: "rbSayChecklist", comment: "rbSayComment" };
/** "เมื่อ…" ของกล่องสรุป */
export function whenSay(d: Draft, w: Words): string {
  const k = whenKey(d);
  if (k === "moved") {
    const col = hoisted(d);
    return col ? w.t("rbSayMovedTo", { col: w.name("columns", col.value) }) : w.t("rbSayMoved");
  }
  if (k === "due") return w.t("rbSayDue", { when: dueWord(d, w.t) });
  if (k === "schedule") {
    const c = cronOf(d.cron);
    return c ? w.t("rbSaySchedule", { days: daysWord(c, w), time: clock(c) }) : w.t("rbSayTime");
  }
  if (k === "button") return w.t(d.kind === "CARD_BUTTON" ? "rbSayCardButton" : "rbSayBoardButton");
  return k ? w.t(WHEN_SAY[k]) : w.t("rbSayOther");
}
const COND_SAY: Record<CondKey, KbKey> = { "column:is": "rbCSayCol", "column:is_not": "rbCSayNotCol", "label:has": "rbCSayLabel", "label:not_has": "rbCSayNoLabel", "assignee:is": "rbCSayWho", "assignee:is_empty": "rbCSayNobody", "due:within_days": "rbCSayWithin", "due:overdue": "rbCSayLate", "due:none": "rbCSayNoDue", "source:is": "rbCSaySource", custom_field: "rbCSayField" };
/** ช่องติ๊กไหม — ดูชนิดของช่องก่อน (เว็บเก็บค่าทุกชนิดเป็นข้อความ "true") */
export const isTick = (c: Cond, type: FieldType | null): boolean => (type ? type === "CHECKBOX" : c.vtype === "boolean");
/** ยังไม่รู้ชนิดของช่อง (รายการช่องกำลังโหลด หรือโหลดไม่ได้) ⇒ ค่าที่เก็บไว้อ่านไม่ออกว่าเป็นคำหรือช่องติ๊ก: ขึ้นคำนี้แทนและล็อกค่า · null = แก้ได้ */
export const fieldWait = (c: Cond, w: Pick<Words, "t" | "kind" | "waiting">): string | null => {
  const why = c.field === "custom_field" && c.fieldId && w.kind(c.fieldId) === null ? w.waiting("fields") : null;
  return why && w.t(why === "loadingWord" ? why : "rbValueUnknown");
};
export const fieldValueWord = (c: Cond, w: Pick<Words, "t" | "kind" | "waiting">): string => fieldWait(c, w) ?? (isTick(c, w.kind(c.fieldId)) && (c.value === "true" || c.value === "false") ? w.t(c.value === "true" ? "rbYes" : "rbNo") : c.value || "…");
/** การ์ดที่ยังไม่เคยกรอกช่องนี้ไม่ตรงเงื่อนไขใดเลย (fieldMatches: ไม่มีค่า = เท็จ) — ขัดกับที่คนเข้าใจเฉพาะ "ไม่เท่ากับ" กับ "ไม่ได้ติ๊ก" */
export const skipsBlank = (c: Cond, type: FieldType | null): boolean => c.field === "custom_field" && (c.op === "neq" || (isTick(c, type) && c.value === "false"));
/** ชนิดค่าที่ส่งตามชนิดช่อง (ไม่รู้ชนิด = คงเดิม) */
const vtypeOf = (type: FieldType | null, old: Cond["vtype"]): Cond["vtype"] => (type === "CHECKBOX" ? "boolean" : type === "NUMBER" ? "number" : type ? "string" : old);
export function condSay(c: Cond, w: Words): string {
  const key = COND_SAY[condKey(c)];
  if (!key) return w.t("rbCOther");
  const x = c.field === "column" ? w.name("columns", c.value) : c.field === "label" ? w.name("labels", c.value) : c.field === "assignee" ? w.name("people", c.value) : c.field === "source" ? w.t(`rbSrc${c.value}` as KbKey) : c.field === "custom_field" ? w.name("fields", c.fieldId) : c.value;
  return w.t(key, { x, op: w.t(`rbOp_${c.op}` as KbKey), v: fieldValueWord(c, w) });
}
export const toWord = (to: Target, w: Words): string => (Array.isArray(to) ? (to.length ? to.map((u) => w.name("people", u)).join(", ") : w.t("rbChoose")) : w.t(`rbTo_${to}`));
/** "ให้…" ของกล่องสรุปและการ์ดของการกระทำ · 🔴 เว็บฮุคไม่พิมพ์ที่อยู่ */
export function actSay(a: Act, w: Words): string {
  const { t } = w;
  switch (a.type) {
    case "notify":
      return t("rbDoNotify", { who: toWord(a.to, w) });
    case "assign":
      return t("rbDoAssign", { who: w.name("people", a.userId) });
    case "move_column":
      return t("rbDoMove", { col: w.name("columns", a.columnId) });
    case "add_label":
      return t("rbDoLabel", { label: w.name("labels", a.labelId) });
    case "remove_label":
      return t("rbDoUnlabel", { label: w.name("labels", a.labelId) });
    case "comment":
      return t("rbDoComment", { text: a.text.trim() || "…" });
    case "set_due": {
      const n = intOf(a.days) ?? 0;
      return n === 0 ? t(a.keep ? "rbDoDueSame" : "rbDoDueToday") : t(a.keep ? (a.back ? "rbDoDueShiftBack" : "rbDoDueShift") : a.back ? "rbDoDueBack" : "rbDoDue", { n });
    }
    case "add_checklist":
      return a.templateId ? t("rbDoStepsFrom", { name: w.name("templates", a.templateId) }) : t("rbDoSteps", { n: linesOf(a.items).length });
    case "create_card":
      return t("rbDoCreate", { title: a.title.trim() || "…", board: a.boardId ? w.name("boards", a.boardId) : "…" });
    case "open_approval": {
      const n = bahtToSatang(a.baht);
      return typeof n === "number" ? t("rbDoApprovalOf", { baht: withCommas(satangToBaht(n)) }) : t("rbDoApproval");
    }
    case "unassign_all":
      return t("rbDoUnassign");
    case "archive":
      return t("rbDoArchive");
    case "webhook":
      return t("rbDoWebhook");
    default:
      return a.raw ? t("rbDoOther") : t("rbChoose");
  }
}

/** ตัวแปรที่เซิร์ฟเวอร์แทนให้ตอนกฎทำงาน (fillTemplate) — เป็นคำไทยเสมอ ทั้งสองภาษา */
export const CARD_VAR = "{ชื่อการ์ด}";
/** ตัวแปรที่มีค่าเฉพาะเมื่อกฎมีการ์ด (ไม่มีการ์ด = ส่งออกไปเป็นตัวอักษรดิบ) */
export const CARD_VARS = [CARD_VAR, "{คอลัมน์}", "{เลขการ์ด}"] as const;
export function autoMessage(d: Draft, w: Words): string {
  const { t } = w;
  const card = CARD_VAR;
  const k = whenKey(d);
  if (k === "moved") {
    const col = hoisted(d);
    const name = col && w.sure("columns", col.value);
    return name ? t("rbMsgMovedTo", { card, col: name }) : t("rbMsgMoved", { card });
  }
  if (k === "due") return t(({ on: "rbMsgDueOn", before: "rbMsgDueBefore", after: "rbMsgDueAfter", soon: "rbMsgDueSoon", late: "rbMsgDueLate" } as const)[dueMode(d)], { card, n: intOf(d.due.days) ?? "" });
  if (k === "schedule") return t("rbMsgSchedule");
  if (k === "button") return t(d.kind === "CARD_BUTTON" ? "rbMsgCardButton" : "rbMsgBoardButton", { card });
  if (k === null) return t("rbMsgOther", { card });
  return t(({ created: "rbMsgCreated", assigned: "rbMsgAssigned", completed: "rbMsgCompleted", checklist: "rbMsgChecklist", comment: "rbMsgComment" } as const)[k], { card });
}
export function autoName(d: Draft, w: Words): string {
  const first = d.acts[0];
  const act = first?.type ? w.t(`rbA_${first.type}`) : "";
  if (d.kind === "CARD_BUTTON" || d.kind === "BOARD_BUTTON") return act.slice(0, NAME_MAX);
  const k = whenKey(d);
  const col = k === "moved" ? hoisted(d) : null;
  const colName = col && w.sure("columns", col.value);
  const when = colName ? w.t("rbNameTo", { col: colName }) : k === "due" ? dueWord(d, w.t) : k ? w.t(`rbW_${k}`) : w.t("rbSayOther");
  return [when, act].filter(Boolean).join(" → ").slice(0, NAME_MAX);
}
export const nameOf = (d: Draft, w: Words): string => (d.name ?? autoName(d, w)).trim();
export const messageOf = (d: Draft, a: Act, w: Words): string => a.message ?? autoMessage(d, w);

// ───────── ร่าง → เนื้อคำขอ ─────────
export const linesOf = (s: string): string[] => s.split("\n").map((x) => x.trim()).filter(Boolean);

export function buildCond(c: Cond): Obj {
  if (c.raw) return c.raw;
  if (c.field === "custom_field") return { field: c.field, op: c.op, value: { fieldId: c.fieldId, value: c.vtype === "boolean" ? c.value === "true" : c.vtype === "number" ? (numOf(c.value) ?? c.value) : c.value } };
  if (c.field === "due") return c.op === "within_days" ? { field: c.field, op: c.op, value: intOf(c.value) ?? 0 } : { field: c.field, op: c.op };
  return c.op === "is_empty" ? { field: c.field, op: c.op } : { field: c.field, op: c.op, value: c.value };
}
export function buildAct(d: Draft, a: Act, w: Words): Obj {
  if (a.raw) return a.raw;
  const act = (params: Obj): Obj => ({ type: a.type, params });
  switch (a.type) {
    case "move_column":
      return act({ columnId: a.columnId });
    case "add_label":
    case "remove_label":
      return act({ labelId: a.labelId });
    case "assign":
      return act({ userId: a.userId });
    case "set_due": {
      const n = intOf(a.days) ?? 0;
      return act({ offsetDays: a.back && n ? -n : n, ...(a.keep === undefined ? {} : { keepTime: a.keep }) });
    }
    case "add_checklist": {
      if (a.templateId) return act({ templateId: a.templateId });
      const items = linesOf(a.items);
      return act({ ...(a.title.trim() ? { title: a.title.trim() } : {}), ...(items.length ? { items } : {}) });
    }
    case "comment":
      return act({ text: a.text });
    case "notify":
      return act({ to: a.to, message: messageOf(d, a, w) });
    case "open_approval": {
      const n = bahtToSatang(a.baht);
      return act(typeof n === "number" ? { amountSatang: n } : {});
    }
    case "create_card":
      return act({ boardId: a.boardId, ...(a.toColumnId ? { columnId: a.toColumnId } : {}), title: a.title, ...(a.userId ? { assigneeUserId: a.userId } : {}) });
    case "webhook":
      return act({ url: a.url.trim() });
    default:
      return act({});
  }
}
function whenBody(d: Pick<Draft, "kind" | "event" | "cron" | "due">): Obj {
  if (d.kind === "RULE") return { event: d.event };
  if (d.kind === "SCHEDULED") return { scheduleCron: d.cron };
  if (d.kind === "DUE_DATE") return { dueOffsetDays: d.due.dir === 0 ? 0 : d.due.dir * (intOf(d.due.days) ?? 0) };
  return {};
}
/** ทั้งใบ (สร้าง · ลอง) */
export const bodyOf = (d: Draft, w: Words): Obj => ({ name: nameOf(d, w), kind: d.kind, ...whenBody(d), conditions: d.conds.map(buildCond), actions: d.acts.map((a) => buildAct(d, a, w)) });
/** แก้: เฉพาะช่องที่ต่างจากของเดิม (เซิร์ฟเวอร์คงช่องที่ไม่ส่ง) · null = ไม่มีอะไรเปลี่ยน */
export function patchOf(d: Draft, w: Words): Obj | null {
  const old = d.from!.body;
  const out = Object.fromEntries(Object.entries(bodyOf(d, w)).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(old[k])));
  return Object.keys(out).length ? out : null;
}

// ───────── ตรวจก่อนไปขั้นถัดไป (ช่องว่าง/รูปแบบเท่านั้น) ─────────
export type Step = 1 | 2 | 3 | 4;
export type Problem = { step: Step; key: KbKey; vars?: Record<string, string | number>; /** การกระทำที่ต้องเปิดให้แก้ */ act?: number };

/** ไม่ได้แตะการกระทำเลยสักข้อ ⇒ ไม่ส่งช่อง actions (ที่อยู่ที่ถูกปิดบังยังเป็นของเดิมในระบบ) */
export const actsKept = (d: Draft): boolean => !!d.from && d.acts.length === d.from.acts.length && d.acts.every((a, i) => a === d.from!.acts[i]);

/** ข้อนี้ทำไม่ได้กับกฎที่ไม่มีการ์ด (ตามเวลา · ปุ่มบนบอร์ด): ต้องมีการ์ดให้ทำ หรือข้อความอ้างการ์ด */
export function cardless(d: Draft, a: Act, w: Words): Omit<Problem, "step" | "act"> | null {
  if (hasCard(d.kind) || a.type === null) return null;
  if (!fits(d.kind, a)) return a.type === "notify" ? { key: "rbNoCardWho" } : { key: "rbNoCardAct", vars: { what: w.t(`rbA_${a.type}`) } };
  const text = a.type === "notify" ? messageOf(d, a, w) : a.type === "create_card" ? a.title : "";
  const card = CARD_VARS.find((v) => text.includes(v));
  return card ? { key: "rbNoCardVar", vars: { card } } : null;
}
function actProblem(d: Draft, a: Act, w: Words): Omit<Problem, "step" | "act"> | null {
  if (a.type === null) return a.raw ? null : { key: "rbNeedAct" };
  // ของเดิมที่ไม่ได้แตะและกฎยังชนิดเดิม = เซิร์ฟเวอร์รับไปแล้ว
  const kept = !!a.raw && d.from?.kind === d.kind;
  const lone = kept ? null : cardless(d, a, w);
  if (lone) return lone;
  if (a.raw) return null;
  switch (a.type) {
    case "move_column":
      return a.columnId ? null : { key: "rbNeedColumn" };
    case "add_label":
    case "remove_label":
      return a.labelId ? null : { key: "rbNeedLabel" };
    case "assign":
      return a.userId ? null : { key: "rbNeedPerson" };
    case "set_due": {
      const n = intOf(a.days);
      return n === null || n > 365 ? { key: "rbNeedDays365" } : null;
    }
    case "add_checklist": {
      const items = linesOf(a.items);
      return a.templateId ? null : !items.length ? { key: "rbNeedSteps" } : items.length > 50 || items.some((x) => x.length > 200) ? { key: "rbStepsTooMany" } : null;
    }
    case "comment":
      return !a.text.trim() ? { key: "rbNeedText" } : hasMasked(a.text) ? { key: "rbMaskedText" } : null;
    case "notify":
      return Array.isArray(a.to) && !a.to.length ? { key: "rbNeedPerson" } : Array.isArray(a.to) && a.to.length > MAX_ITEMS ? { key: "rbTooManyPeople" } : !messageOf(d, a, w).trim() ? { key: "rbNeedMessage" } : hasMasked(messageOf(d, a, w)) ? { key: "rbMaskedText" } : null;
    case "open_approval": {
      const n = bahtToSatang(a.baht);
      return n === "bad" ? { key: "rbBadBaht" } : n === "big" ? { key: "rbBigBaht" } : null;
    }
    case "create_card":
      return !a.boardId ? { key: "rbNeedBoard" } : !a.title.trim() ? { key: "rbNeedTitle" } : hasMasked(a.title) ? { key: "rbMaskedText" } : null;
    case "webhook":
      return !a.url.trim() ? { key: "rbNeedUrl" } : isMaskedUrl(a.url) ? { key: "rbMaskedUrl" } : !/^https:\/\/[^\s/]+/i.test(a.url.trim()) || /\s/.test(a.url.trim()) ? { key: "rbBadUrl" } : null;
    default:
      return null;
  }
}
/** `only` = ตรวจการกระทำใบเดียว (ออกจากจอแก้ของใบนั้น) */
export function check(d: Draft, step: Step, w: Words, only?: number): Problem | null {
  if (step === 1) {
    if (d.kind === "DUE_DATE" && d.due.dir !== 0) {
      const n = intOf(d.due.days);
      if (n === null || n < 1 || n > 30) return { step, key: "rbNeedDays30" };
    }
    return null;
  }
  if (step === 2) {
    if (d.conds.length > MAX_ITEMS) return { step, key: "rbTooManyConds" };
    // ส่งช่อง conditions ทั้งช่องเมื่อมีข้อใดเปลี่ยน — กติกาเดียวกับ actions ข้างล่าง
    const same = !!d.from && d.conds.length === d.from.conds.length && d.conds.every((c, i) => c === d.from!.conds[i]);
    for (const c of d.conds) {
      if (c.raw && !same && hasMasked(c.raw)) return { step, key: "rbMaskedText" };
      if (c.raw) continue;
      if (c.field === "due" && c.op === "within_days") {
        const n = intOf(c.value);
        if (n === null || n > 365) return { step, key: "rbNeedDays365" };
      } else if (c.field === "custom_field") {
        if (c.vtype === "number" ? numOf(c.value) === null : !c.value) return { step, key: c.vtype === "number" ? "rbNeedNumber" : "rbNeedValue" };
        if (c.vtype === "boolean" && c.value !== "true" && c.value !== "false") return { step, key: "rbNeedValue" };
        if (hasMasked(c.value)) return { step, key: "rbMaskedText" };
      } else if (c.field !== "due" && c.op !== "is_empty" && !c.value) return { step, key: "rbNeedValue" };
    }
    return null;
  }
  if (step === 3) {
    if (!d.acts.length) return { step, key: "rbNeedAct" };
    if (d.acts.length > MAX_ITEMS) return { step, key: "rbTooManyActs" };
    // ส่งช่อง actions เมื่อมีข้อใดเปลี่ยน ⇒ ทุกข้อที่ยังเป็นค่าปิดบังต้องพิมพ์ใหม่ก่อน ไม่เว้นข้อที่ไม่ได้แตะ
    const same = actsKept(d);
    for (const a of d.acts) {
      if (only !== undefined && a.k !== only) continue;
      const p = actProblem(d, a, w) ?? (!same && a.raw && hasMasked(a.raw) ? { key: a.type === "webhook" ? ("rbMaskedUrl" as const) : ("rbMaskedText" as const) } : null);
      if (p) return { step, act: a.k, ...p };
    }
    return null;
  }
  const name = nameOf(d, w);
  return !name ? { step, key: "rbNeedName" } : name.length > NAME_MAX ? { step, key: "rbLongName" } : name !== d.from?.body.name && hasMasked(name) ? { step, key: "rbMaskedText" } : null;
}

// ───────── แก้ร่าง ─────────
/** เปลี่ยนเหตุการณ์ · คอลัมน์ปลายทางของ "ย้ายเข้าคอลัมน์" เป็นของขั้น 1 จึงไปพร้อมกัน ไม่ค้างเป็นเงื่อนไขที่ขั้น 2 */
export function setWhen(d: Draft, key: WhenKey, columns: readonly DoneColumn[]): Draft {
  if (whenKey(d) === key) return d;
  const conds = d.conds.filter((c) => !c.hoist);
  if (key === "moved") {
    const back = d.from?.conds.find((c) => c.hoist);
    const done = columns.find((x) => x.isDoneColumn);
    const add = conds.some((c) => c.field === "column" && c.op === "is") ? null : (back ?? (done ? { ...newCond("column:is", done.id), hoist: true as const } : null));
    return { ...d, kind: "RULE", event: EVENT_OF.moved!, conds: add ? [add, ...conds] : conds };
  }
  if (key === "due") return { ...d, kind: "DUE_DATE", event: "", conds };
  if (key === "schedule") return { ...d, kind: "SCHEDULED", event: "", conds };
  if (key === "button") return { ...d, kind: "CARD_BUTTON", event: "", conds };
  return { ...d, kind: "RULE", event: EVENT_OF[key]!, conds };
}
export function setDueMode(d: Draft, m: DueMode): Draft {
  if (m === "soon" || m === "late") return { ...d, kind: "RULE", event: m === "soon" ? SOON : LATE };
  return { ...d, kind: "DUE_DATE", event: "", due: { ...d.due, dir: m === "before" ? -1 : m === "after" ? 1 : 0 } };
}
/** null = คอลัมน์ไหนก็ได้ */
export function setHoist(d: Draft, columnId: string | null): Draft {
  const at = d.conds.findIndex((c) => c.hoist);
  if (columnId === null) return at < 0 ? d : { ...d, conds: d.conds.filter((c) => !c.hoist) };
  if (at < 0) return { ...d, conds: [{ ...newCond("column:is", columnId), hoist: true }, ...d.conds] };
  return d.conds[at]!.value === columnId ? d : { ...d, conds: d.conds.map((c, i) => (i === at ? { ...c, raw: null, value: columnId } : c)) };
}
export const addCond = (d: Draft, c: Cond): Draft => ({ ...d, conds: [...d.conds, c] });
export const dropCond = (d: Draft, k: number): Draft => ({ ...d, conds: d.conds.filter((c) => c.k !== k) });
export const editCond = (d: Draft, k: number, p: Partial<Cond>): Draft => ({ ...d, conds: d.conds.map((c) => (c.k === k ? { ...c, ...p, raw: null } : c)) });
/** แก้เงื่อนไขของช่องข้อมูล: ค่าที่ส่งกลายเป็นชนิดของช่อง (ตอนแตะเท่านั้น) · เลือกค่าเดิม = ไม่ถือว่าแก้ ก้อนเดิมอยู่ครบ */
export function editField(d: Draft, k: number, p: Partial<Pick<Cond, "op" | "value">>, type: FieldType | null): Draft {
  const c = d.conds.find((x) => x.k === k);
  if (!c || Object.entries(p).every(([x, v]) => c[x as "op"] === v)) return d;
  return editCond(d, k, { ...p, vtype: vtypeOf(type, c.vtype) });
}
/** เลือกช่องข้อมูล (`k` = เปลี่ยนช่องของข้อเดิม) */
export function pickField(d: Draft, k: number | undefined, fieldId: string, type: FieldType): Draft {
  if (d.conds.some((c) => c.k === k && c.fieldId === fieldId)) return d;
  const p = { op: OPS_OF[type][0]!, vtype: vtypeOf(type, "string"), value: type === "CHECKBOX" ? "true" : "" };
  return k === undefined ? addCond(d, { ...newCond("custom_field", p.value, fieldId, p.vtype), op: p.op }) : editCond(d, k, { fieldId, ...p });
}
export const editAct = (d: Draft, k: number, p: Partial<Act>): Draft => ({ ...d, acts: d.acts.map((a) => (a.k === k ? { ...a, ...p, raw: null } : a)) });
/** เปลี่ยนชนิด = เริ่มช่องใหม่ (ไม่ลากที่อยู่/ข้อความของชนิดเดิมไป) */
export const setActType = (d: Draft, k: number, type: ActType): Draft => ({ ...d, acts: d.acts.map((a) => (a.k === k && a.type !== type ? { ...newAct(type), k } : a)) });
export const dropAct = (d: Draft, k: number): Draft => ({ ...d, acts: d.acts.filter((a) => a.k !== k) });
export function moveAct(d: Draft, k: number, by: -1 | 1): Draft {
  const i = d.acts.findIndex((a) => a.k === k);
  const j = i + by;
  if (i < 0 || j < 0 || j >= d.acts.length) return d;
  const acts = [...d.acts];
  [acts[i], acts[j]] = [acts[j]!, acts[i]!];
  return { ...d, acts };
}

/** รายการที่ต้องโหลดเพื่อรู้ชื่อของสิ่งที่ร่างอ้างถึง */
export function listsOf(d: Draft): ListKey[] {
  const out = new Set<ListKey>();
  for (const c of d.conds) {
    if (c.field === "column") out.add("columns");
    if (c.field === "label") out.add("labels");
    if (c.field === "assignee" && c.op === "is") out.add("people");
    if (c.field === "custom_field") out.add("fields");
  }
  for (const a of d.acts) {
    if (a.type === "move_column") out.add("columns");
    if (a.labelId) out.add("labels");
    if (a.userId || (a.type === "notify" && Array.isArray(a.to))) out.add("people");
    if (a.templateId) out.add("templates");
    if (a.type === "create_card" && a.boardId) out.add("boards").add(`cols:${a.boardId}`);
  }
  return [...out];
}

// ───────── เซิร์ฟเวอร์ไม่รับ (422) → ขั้นที่ต้องแก้ ─────────
type Ref = "columns" | "labels" | "people" | "fields";
/** การอ้างถึงที่หายไปจากบอร์ด (รายการโหลดแล้วแต่ไม่พบ) มาก่อน · ไม่รู้ว่าข้อไหน = ข้อแรกที่อ้าง */
function refPlace(d: Draft, ref: Ref, gone: (list: ListKey, id: string) => boolean): { step: Step; act?: number } {
  const refs: { id: string; step: Step; act?: number }[] = [];
  for (const c of d.conds) {
    const id = c.field === "custom_field" ? c.fieldId : c.value;
    if (id && { column: "columns", label: "labels", assignee: "people", custom_field: "fields" }[c.field] === ref) refs.push({ id, step: c.hoist ? 1 : 2 });
  }
  for (const a of d.acts) for (const id of ref === "columns" ? [a.columnId] : ref === "labels" ? [a.labelId] : ref === "people" ? [a.userId, ...(Array.isArray(a.to) ? a.to : [])] : []) if (id) refs.push({ id, step: 3, act: a.k });
  const hit = refs.find((r) => gone(ref, r.id)) ?? refs[0];
  return hit ? { step: hit.step, ...(hit.act === undefined ? {} : { act: hit.act }) } : { step: ref === "fields" ? 2 : 3 };
}
/** `message` = ข้อความไทยของเซิร์ฟเวอร์ (automation.ts parseRuleInput · parseKanbanCron · assertRefsBelongToBoard) · `paths` = ช่องที่ไม่ผ่านรูปแบบ (code validation) · null = ไม่รู้ว่าขั้นไหน */
export function placeOf(d: Draft, message: string, paths: readonly string[], gone: (list: ListKey, id: string) => boolean): Problem | null {
  if (message.startsWith("คอลัมน์ที่เลือก")) return { ...refPlace(d, "columns", gone), key: "rbGoneColumn" };
  if (message.startsWith("ป้ายกำกับที่เลือก")) return { ...refPlace(d, "labels", gone), key: "rbGoneLabel" };
  if (message.startsWith("ฟิลด์กำหนดเองที่เลือก")) return { ...refPlace(d, "fields", gone), key: "rbGoneField" };
  if (message.startsWith("เลือกได้เฉพาะพนักงาน")) return { ...refPlace(d, "people", gone), key: "rbGonePerson" };
  const act = (type: ActType) => d.acts.find((a) => a.type === type)?.k;
  if (message.startsWith("บอร์ดปลายทาง") || message.startsWith("คอลัมน์ปลายทาง")) return { step: 3, key: "rbGoneTarget", act: act("create_card") };
  if (message.startsWith("ที่อยู่เว็บฮุคนี้เป็นฉบับปิดบัง")) return { step: 3, key: "rbMaskedUrl", act: act("webhook") };
  if (message.startsWith("ที่อยู่เว็บฮุค")) return { step: 3, key: "rbBadUrl", act: act("webhook") };
  if (message.startsWith("ต้องเลือกอย่างน้อย 1 การกระทำ")) return { step: 3, key: "rbNeedAct" };
  if (message.startsWith("กฎเดียวมีการกระทำได้สูงสุด")) return { step: 3, key: "rbTooManyActs" };
  if (/^(ต้องเลือกเหตุการณ์|กฎแบบตั้งเวลา|กฎแบบตามวันครบกำหนด|รูปแบบเวลาไม่ถูกต้อง|ระบุนาที|ระบุชั่วโมง|ช่องวันที่ของเดือน|ระบุวันของสัปดาห์)/.test(message)) return { step: 1, key: "rbBadWhen" };
  const top = paths.map((p) => p.split(/[.[]/)[0]!);
  if (top.some((p) => p === "kind" || p === "event" || p === "scheduleCron" || p === "dueOffsetDays")) return { step: 1, key: "rbBadWhen" };
  if (top.includes("conditions")) return { step: 2, key: "rbBadCond" };
  if (top.includes("actions")) return { step: 3, key: "rbBadAct" };
  if (top.includes("name")) return { step: 4, key: "rbNeedName" };
  return null;
}
