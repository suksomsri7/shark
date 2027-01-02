// ตัวเก็บสถานะของการ์ดหนึ่งใบ — ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k5a-logic.mjs) · หลักเดียวกับ boardStore.ts
//   base = ข้อมูลที่เซิร์ฟเวอร์ยืนยันแล้ว · ops = การแก้ที่ยังไม่รู้ผล · ที่เห็นบนจอ = base + ops เสมอ ⇒ ถูกปฏิเสธก็แค่เอาออก
//   🔴 ผลโหลดใช้ได้เมื่อไม่มีการเขียนคาบเกี่ยว (`writes`) — ไม่งั้นของเก่าทับการแก้ที่เพิ่งทำ
//   คำสั่งส่งทีละตัวตามลำดับ (`queue`): ติ๊กข้อที่เพิ่งเพิ่มต้องรอ id จริงก่อน
//   🔴 แผ่นทุกแผ่นส่ง "ค่าใหม่" พร้อม "ค่าที่เห็นตอนเลือก" (`was`) — store คิดเฉพาะส่วนที่ผู้ใช้เปลี่ยน แล้ววางบนค่าล่าสุด
//   🔴 ข้อความที่พิมพ์แล้วส่งไม่สำเร็จ ไม่ว่าเหตุใด กลับเข้า `notes` เสมอ (drafts.ts) แม้ปิดจอไปแล้ว
//   ลบขั้นตอน: ซ่อนจากจอทันที แต่ส่งจริงเมื่อแถบ "ย้อนกลับ" หายไป (เซิร์ฟเวอร์ลบถาวร กู้คืนไม่ได้)
import type { BoardFetch } from "./boardStore";
import { blankNotes, sameKey, type CardNotes, type Doubt, type Kept, type KeptStep, type SentText, type Upload } from "./drafts";
import type { CardField, FieldValue } from "./fieldValue";
import { FILES_PER_CARD, sortPicked, type FileNo, type Picked } from "./files";
import { applyMove, indexOfOrigin, locate, replayMove, type Anchors, type BoardRole, type KbColumn, type Origin } from "./model";
import { clashed, codeOf, inProgress, isUnknownOp, RESYNC_MS, sendKeyed, statusOf, unanswered } from "./net";
import { htmlToEditable, plainOf, toStored } from "./richtext";
import type { CardPatch, CardViewer } from "./wire";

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
/** ผลข้างเคียงของการย้ายที่คนย้ายต้องรู้ (ชื่อคนมาจาก personName ของเซิร์ฟเวอร์แล้ว) */
export type MovedNews = { unseen: string[]; dropped: string[]; hidden: string[]; created: string[]; mirrors: number };
export const movedNews = (r: ApiMoved): MovedNews => ({ unseen: (r.unseenAssignees ?? []).map((x) => x.name), dropped: r.droppedLabels ?? [], hidden: r.hiddenFields ?? [], created: (r.createdLabels ?? []).map((x) => x.name), mirrors: r.activeMirrors ?? 0 });

export type Person = { userId: string; name: string };
export type Step = { id: string; text: string; done: boolean };
export type Checklist = { id: string; title: string; items: Step[] };
/** by: คนเขียน · ผู้ช่วยเขียน · กฎอัตโนมัติเขียน (ห้ามแสดงสองอย่างหลังเป็นคำพูดของคน) */
export type CardComment = {
  id: string;
  name: string;
  body: string;
  at: string;
  by: "person" | "assistant" | "rule";
  /** ผู้เขียน (ความเห็นของกฎ/ผู้ช่วย = คนที่สั่ง) */
  userId?: string;
  edited?: true;
  /** กำลังส่งการแก้ */
  busy?: true;
  /** ทำกับความเห็นนี้ได้ไหม — store คิดให้ตามกติกาของเซิร์ฟเวอร์ (`mayTouch`) */
  may?: { edit: boolean; drop: boolean };
};
export type CardFile = { id: string; name: string; image: boolean; url: string; by: string; at: string; cover: boolean; bytes?: number };
/** ความเห็นที่จะแก้ถูกลบไปแล้ว (คนอื่นลบก่อน) */
export class GoneError extends Error {}
export type CardInfo = {
  id: string;
  title: string;
  boardId: string;
  boardName: string;
  columnId: string;
  completedAt: string | null;
  dueAt: string | null;
  archived: boolean;
  /** การ์ดสะท้อนจากบอร์ดอื่น — คน/ป้ายที่อ่านได้ไม่ใช่ของจริง ห้ามแก้ (จะทับของต้นฉบับ) เว้นแต่ `sourceKnown` */
  mirror: boolean;
  // ── ช่องของเซิร์ฟเวอร์รุ่นใหม่ (ไม่มี = รุ่นก่อน) ──
  /** คน/ป้ายของการ์ดสะท้อนมาจากต้นฉบับจริง และแก้ผ่านใบนี้ได้ */
  sourceKnown?: boolean;
  /** ป้ายบนการ์ดพร้อม id/สี */
  tags?: (Tag & { color: string })[];
  role?: BoardRole;
  viewer?: CardViewer;
  /** รุ่นของชื่อ/รายละเอียด/วัน */
  version?: string;
  /** บอร์ดเจ้าของป้าย (การ์ดสะท้อน = บอร์ดต้นฉบับ) */
  labelBoardId?: string;
  /** ฉันติดตามการ์ดนี้อยู่ไหม · ไม่มี = ไม่รู้ ⇒ ไม่แสดงแถว */
  watching?: boolean;
  // ── K7g · ไม่มี = เซิร์ฟเวอร์ไม่บอก ⇒ จอไม่แสดงแถว ──
  startAt?: string | null;
  /** เตือนกี่นาทีก่อนกำหนดส่ง */
  remind?: number | null;
  /** กฎทำซ้ำ (repeat.ts) */
  rule?: string | null;
  /** กำหนดส่งนี้ถูกเตือนไปแล้วเมื่อไร · null = ยัง · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน K3s (คำบอกใน repeat.ts แยกรุ่นด้วยช่องนี้) */
  reminded?: string | null;
  /** ใบที่ระบบสร้างจากงานซ้ำ · title null = มองไม่เห็นใบแม่ */
  bornFrom?: { title: string | null };
  /** ช่องข้อมูลเพิ่มเติมของบอร์ด (ใบสะท้อน = ของบอร์ดต้นฉบับ) ตามลำดับ */
  fields?: CardField[];
  people: Person[];
  labels: string[];
  /** ข้อความล้วน (ดู richtext.ts) · lossy = มีรูปแบบที่แอปรักษาไม่ได้ ⇒ อ่านอย่างเดียว */
  text: string;
  lossy: boolean;
  checklists: Checklist[];
  comments: CardComment[];
  files: CardFile[];
};
export type CardGroup = "move" | "edit" | "label" | "comment" | "archive" | "copy" | "watch" | "toBoard" | "attach" | "template";
/** complete: วงกลมของการ์ดที่ยังไม่เสร็จ (เสร็จแล้ว = move) · people: ผู้รับผิดชอบ
 *  steps: ขั้นตอนงาน — การ์ดสะท้อนของเซิร์ฟเวอร์รุ่นก่อนอ่านอย่างเดียว (ตรวจสิทธิ์ที่บอร์ดต้นฉบับ อาจปฏิเสธทั้งที่แก้ใบนี้ได้) */
export type CardCan = Record<CardGroup, boolean> & { complete: boolean; people: boolean; restore: boolean; steps: boolean; /** ลบไฟล์แนบ (ไม่มีกติการายไฟล์: ผู้แก้ไขลบได้ทุกไฟล์) */ dropFile: boolean; /** ตั้ง "ทำซ้ำ" · ใบสะท้อน: คำสั่งแก้ที่นั่งซึ่งไม่มีกำหนดส่ง ไม่ถึงต้นฉบับ · ใบที่เกิดจากงานซ้ำ: เซิร์ฟเวอร์รับแต่ไม่ทำซ้ำให้ ⇒ ไม่มีปุ่มทั้งคู่ (recurrence.ts) */ repeat: boolean; /** กรอกช่องข้อมูลเพิ่มเติม */ fields: boolean; /** มีอย่างน้อยหนึ่งแถวในเมนู ⋯ */ menu: boolean };
/** การ์ดสะท้อนที่ไม่รู้คน/ป้ายจริง */
export const blindMirror = (k: CardInfo): boolean => k.mirror && !k.sourceKnown;
/** ข้อความที่พิมพ์แล้วยังไม่ได้บันทึก */
export type Unsent = { title: Kept | null; detail: Kept | null; steps: Pick<KeptStep, "id" | "listId" | "text">[]; /** ที่พิมพ์ในช่องข้อมูลที่ไม่อยู่บนการ์ดนี้แล้ว */ lost?: CardNotes["lost"] };
export type CardData = { card: CardInfo; columns: KbColumn[]; /** บอร์ดของการ์ดอยู่ในคลัง (จาก boards.get): แก้อะไรไม่ได้ จอแสดงข้อความเดียวกับจอบอร์ด · restore null = เซิร์ฟเวอร์รุ่นก่อนไม่บอก */ shelved?: { restore: boolean | null }; can: CardCan; unsent: Unsent; /** ไฟล์ที่กำลังส่ง/ส่งไม่สำเร็จ */ uploads: Upload[]; now: number };
export type Tag = { id: string; name: string };
/** add/remove = เฉพาะที่ผู้ใช้เปลี่ยน · all = ชุดเต็มหลังแก้ (ทางถอยของเซิร์ฟเวอร์รุ่นก่อนที่ตั้งได้แต่ทั้งชุด) */
export type SetChange = { all: string[]; add: string[]; remove: string[] };
/** คำตอบของคำสั่งเพิ่ม/เอาออก (รุ่นก่อนไม่มี `changed`) */
export type SetResult = { changed?: boolean; assigneeUserIds?: string[]; labelIds?: string[]; /** ที่เปลี่ยนจริง */ added?: string[]; removed?: string[] } | null | void;
export type CardUndo = { kind: "move"; origin: Origin; /** วันที่เสร็จก่อนย้าย และรหัสย้อนจากคำตอบ (เซิร์ฟเวอร์ K3f) */ was?: string | null; token?: string | null } | { kind: "step"; id: string } | { kind: "detail"; saved: string; back: string } | { kind: "copy"; id: string }
  /** ย้ายข้ามบอร์ด · from = บอร์ดเดิม */
  | { kind: "board"; token: string; from: string }
  /** กลับด้านของที่เซิร์ฟเวอร์บอกว่าเพิ่ม/เอาออกจริง */
  | { kind: "people"; add: Person[]; remove: Person[] }
  /** ค่าของช่องก่อนล้าง */
  | { kind: "field"; id: string; name: string; value: FieldValue }
  | { kind: "labels"; add: Tag[]; remove: Tag[] };
export type CardNotice =
  | { kind: "moved"; col: string; undo: CardUndo }
  | { kind: "completed"; undo: CardUndo }
  | { kind: "stepGone"; undo: CardUndo }
  | { kind: "undone" }
  /** บันทึกรายละเอียดแล้ว / คืนข้อความเดิมแล้ว */
  | { kind: "described"; undo: CardUndo }
  | { kind: "detailBack"; /** ข้อความเดิมของรายละเอียด (ไม่ใช่คน/ป้าย) */ detail?: true }
  /** step = ขั้นตอนถูกลบจริงไปแล้ว · detail = รายละเอียดถูกแก้ต่อไปแล้ว */
  | { kind: "undoGone"; step?: boolean; detail?: boolean }
  /** ย้อนการย้ายข้ามบอร์ดไม่ได้ — เหตุอยู่ในข้อความของเซิร์ฟเวอร์ (คอลัมน์เต็ม · มีคนย้ายต่อ · หมดเวลา) */
  | { kind: "boardStays"; error: unknown }
  | { kind: "movedBoard"; board: string; news: MovedNews; undo?: CardUndo }
  | { kind: "peopleChanged" | "labelsSaved"; undo: CardUndo }
  /** ย้ายกลับแล้ว แต่ที่เดิมไม่อยู่ เซิร์ฟเวอร์วางไว้ท้ายคอลัมน์ */
  | { kind: "placedEnd"; col: string }
  /** มีป้ายบนการ์ดที่ไม่รู้จัก — ไม่ส่ง เพราะตั้งทั้งชุดแล้วป้ายนั้นจะหลุด */
  | { kind: "labelsChanged" }
  | { kind: "restored" }
  | { kind: "commented" }
  | { kind: "commentGone"; /** เราเพิ่งลบเอง · ไม่มี = คนอื่นลบไปก่อน */ mine?: true; /** ข้อความที่แก้ค้างไว้ย้ายไปช่องเขียนใหม่ */ kept?: true }
  | { kind: "fileGone"; mine?: true }
  | { kind: "commentLong"; over: number }
  /** ไม่ได้ส่งเลย: ชนิด/ขนาด/จำนวน · n = จำนวนไฟล์ที่ถูกคัดออก */
  | { kind: "fileNo"; name: string; why: FileNo; n: number }
  /** ส่งไฟล์ไม่สำเร็จ — แถวแดงในจอไฟล์ลองใหม่ได้ (จอไฟล์เปิดอยู่ = ไม่ขึ้นแถบซ้ำ) */
  | { kind: "fileFail"; name: string }
  /** เซิร์ฟเวอร์รุ่นนี้ไม่มีคำสั่ง */
  | { kind: "noWay" }
  | { kind: "copied"; undo?: CardUndo }
  | { kind: "copyGone" }
  | { kind: "watching"; on: boolean }
  | { kind: "denied"; what: CardGroup }
  /** มีคนแก้การ์ดก่อน ยังไม่ได้บันทึก — ข้อความอยู่ใน "ยังไม่ได้บันทึก" */
  | { kind: "conflict" }
  /** เหมือนข้างบน แต่เป็นกำหนดส่ง/เตือนก่อน — ไม่มีข้อความค้างให้แตะ เปิดแผ่นตั้งใหม่ */
  | { kind: "datesConflict" }
  /** ช่องที่กำลังกรอกไม่มีบนการ์ดนี้แล้ว (ช่องถูกลบ · การ์ดย้ายบอร์ด) · kept = ที่พิมพ์ไว้แสดงเป็นแถวให้คัดลอก */
  | { kind: "fieldGone"; kept?: true }
  | { kind: "fieldCleared"; name: string; /** ไม่มี = ค่าเดิมตั้งกลับไม่ได้ (ตัวเลือกถูกเอาออกแล้ว) */ undo?: CardUndo }
  /** มีคนกรอกใหม่แล้ว · old = ค่าเดิมไม่อยู่ในตัวเลือกแล้ว */
  | { kind: "fieldUndoGone"; name: string; old?: string }
  /** อ่านหรือส่งไม่ได้ ⇒ ยังย้อนได้ กดอีกครั้ง */
  | { kind: "fieldUndoFail"; error: unknown; undo: CardUndo }
  /** วัน/เตือน/วันเริ่มบันทึกแล้ว เหลือทำซ้ำที่ล้ม */
  | { kind: "repeatFailed"; error: unknown }
  /** ยังไม่ได้บันทึกเพราะบอร์ดอยู่ในคลัง (ข้อความที่พิมพ์ยังอยู่) */
  | { kind: "shelved" }
  /** บันทึกการ์ดเป็นแม่แบบแล้ว */
  | { kind: "templated"; name: string }
  /** แผ่นบันทึกแม่แบบถูกปฏิเสธ แล้วอ่านของจริงพบว่าใบนี้บันทึกไม่ได้ (แผ่นกำลังจะปิด) — บอกคำของเซิร์ฟเวอร์ต่อ */
  | { kind: "templateNo"; error: unknown }
  /** ไม่รู้คอลัมน์เดิม ให้จอเปิดแผ่นเลือกคอลัมน์ */
  | { kind: "pickColumn" }
  /** บอร์ดยังไม่มีคอลัมน์งานเสร็จ (บอร์ดเปล่าที่เพิ่งสร้าง) — ไม่ได้ส่งอะไร */
  | { kind: "noDoneColumn" }
  /** n = จำนวนคำสั่งที่ไม่ได้บันทึกรวมที่ค้างคิว */
  | { kind: "failed"; error: unknown; n?: number };

export type CardApi = {
  open(): Promise<{ card: CardInfo; board: BoardFetch }>;
  move(toColumnId: string, anchors: Anchors, key: string): Promise<{ columnId: string; completedAt: string | null; placedAt?: "between" | "end"; undoToken?: string | null }>;
  complete(key: string): Promise<unknown>;
  /** null = เซิร์ฟเวอร์ยังไม่มีคำสั่งนี้ */
  reopen?(key: string): Promise<{ columnId: string; columnName: string } | null>;
  /** คืนรุ่นใหม่ของเนื้อหา (รุ่นก่อนไม่คืน) */
  update(patch: CardPatch, key: string): Promise<{ contentVersion?: string } | null | void>;
  /** ไม่มีด่านรุ่นเนื้อหา: `contentVersion` เป็นของเนื้อหาล่าสุดทั้งใบ อาจรวมของคนอื่นที่จอยังไม่เห็น */
  setDue(dueAt: string | null, key: string): Promise<{ contentVersion?: string; title?: string; description?: string | null } | null | void>;
  /** op cards.recurrence.set */
  setRepeat?(rule: string | null, key: string): Promise<unknown>;
  /** op cards.fields.set · คืนช่องพร้อมค่าที่เก็บจริง */
  setField?(fieldId: string, value: FieldValue, key: string, /** รุ่นที่ผู้ใช้เห็น — มีคนแก้ก่อน = 409 ไม่เขียน */ version?: string): Promise<CardField>;
  setPeople(change: SetChange, key: string): Promise<SetResult>;
  setLabels(change: SetChange, key: string): Promise<SetResult>;
  archive(key: string): Promise<unknown>;
  restore(key: string): Promise<unknown>;
  /** op cards.duplicate — สำเนาวางถัดจากใบนี้ */
  duplicate?(key: string): Promise<{ id: string }>;
  /** ย้อนการทำสำเนา = เก็บสำเนาเข้าคลัง */
  dropCopy?(cardId: string, key: string): Promise<unknown>;
  /** op templates.cards.create */
  saveTemplate?(name: string, key: string): Promise<unknown>;
  watch?(on: boolean, key: string): Promise<unknown>;
  /** op cards.moveToBoard */
  toBoard?(boardId: string, columnId: string, key: string): Promise<ApiMoved>;
  /** op undo */
  undoToken?(token: string, key: string): Promise<unknown>;
  addChecklist(title: string, key: string): Promise<{ id: string }>;
  addStep(checklistId: string, text: string, key: string): Promise<{ id: string }>;
  tickStep(stepId: string, done: boolean, key: string): Promise<unknown>;
  dropStep(stepId: string, key: string): Promise<unknown>;
  comment(body: string, key: string): Promise<{ id: string; createdAt: string | null }>;
  /** op comments.update */
  editComment?(commentId: string, body: string, key: string): Promise<{ body: string; edited: boolean }>;
  /** op comments.delete */
  dropComment?(commentId: string, key: string): Promise<unknown>;
  /** op attachments.create */
  attach?(file: Picked, key: string, still?: () => Promise<boolean>): Promise<CardFile>;
  /** จำคนที่ล็อกอินอยู่ตอนนี้ → ถามได้ทีหลังว่ายังเป็นคนเดิมไหม (คิวส่งไฟล์ห้ามไปในชื่อคนอื่น) */
  still?(): () => Promise<boolean>;
  /** op attachments.delete */
  dropFile?(fileId: string, key: string): Promise<unknown>;
};
export type CardDeps = {
  api: CardApi;
  /** รหัสผู้ใช้ที่ล็อกอิน (ความเห็นของฉัน) */
  me?: string;
  newKey(): string;
  nowMs(): number;
  sleep(ms: number): Promise<void>;
  onData(d: CardData): void;
  /** `late` = เหตุของคำสั่งก่อนหน้าที่เพิ่งรู้หลังอ่านของจริง (เซิร์ฟเวอร์ที่บอกรุ่นเนื้อหาเท่านั้น) ⇒ ไม่ทับแถบที่ยังย้อนได้ */
  onNotice(n: CardNotice, late?: boolean): void;
  /** รายละเอียดที่แถบบอกว่าบันทึกแล้ว ยังไม่ได้บันทึก — เหตุตามมาหลังอ่านของจริง */
  onUnsaved?(): void;
  onLoadError(e: unknown | null): void;
  /** บันทึกที่เซิร์ฟเวอร์สำเร็จ ⇒ จอบอร์ดโหลดใหม่ */
  onWritten(boardId: string): void;
  /** ตั้งกำหนดส่งของใบนี้สำเร็จ (จอปฏิทินข้างหลังล้างข้อความล้มของใบนี้) */
  onDated?(): void;
  /** ที่เก็บข้อความที่ยังไม่ได้บันทึก (อยู่นานกว่าจอ) */
  notes?: CardNotes;
  /** คำสั่งล้มหลังปิดจอไปแล้ว ⇒ ให้จออื่นบอกผู้ใช้ */
  onLateFail?(cardTitle: string): void;
};

type Base = { shelved?: { restore: boolean | null }; card: CardInfo; columns: KbColumn[]; role: BoardRole; moveOk: boolean; copyOk: boolean; /** เซิร์ฟเวอร์คืนรหัสย้อนของการย้าย (K3f) */ sets: boolean; /** อยู่ในคลังตอนโหลด — `card.viewer` คิดจากสถานะนี้ */ stored: boolean };
type Apply = (b: Base) => Base;
/** silent = บอร์ดไม่แสดงสิ่งนี้ (ขั้นตอน ความเห็น) ไม่ต้องให้บอร์ดโหลดใหม่ */
type Op = { apply: Apply; silent?: boolean; /** กำหนดส่ง/เตือนก่อน (มีด่านรุ่นเนื้อหา แต่ไม่มีข้อความที่พิมพ์) */ dates?: true; /** ผู้เรียกแสดงข้อผิดพลาดเอง (แผ่นค้างรอผล) */ quiet?: true; /** คำบอกเมื่อล้มแทนคำทั่วไป (undefined = คำทั่วไป) */ failed?: (e: unknown) => CardNotice | undefined; /** ช่องข้อความเดียวกัน อันหลังชนะ */ field?: "title" | "detail"; /** ล้ม = เก็บข้อความที่พิมพ์ไว้ */ keep?: (e: unknown) => void; /** ค้างคิวตอนเน็ตหลุด ไม่ได้ส่ง — เรียกแม้มีอันใหม่ต่อท้ายแล้ว (อันใหม่เริ่มพิมพ์จากอันนี้) */ dropped?: () => unknown; /** สิทธิ์ตัดสินรายชิ้น: 403 ที่ไม่ใช่สิทธิ์รายข้อ = ชิ้นนี้ชิ้นเดียว (ไม่ใช่ทั้งการ์ด) */ one?: string; /** คำสั่งที่ใช้ — เซิร์ฟเวอร์ไม่รู้จัก = ซ่อนทางเข้า */ way?: Way };
type Way = "template" | "editComment" | "dropComment" | "attach" | "dropFile" | "repeat" | "field";
/** ที่เปลี่ยนในแผ่นกำหนดส่ง · ไม่มีช่อง = ไม่ได้แตะ */
export type DatePlan = { dueAt?: string | null; startAt?: string | null; remind?: number | null; rule?: string | null };
const onCard = (fn: (k: CardInfo) => CardInfo): Apply => (b) => ({ ...b, card: fn(b.card) });
/** กำหนดส่งเปลี่ยน = เซิร์ฟเวอร์เริ่มรอบเตือนใหม่ (cards.ts updateCardFields) */
const freshRound = (k: CardInfo): Partial<CardInfo> => (k.reminded === undefined ? {} : { reminded: null });
const onSteps = (fn: (l: Step[], listId: string) => Step[]): Apply => onCard((k) => ({ ...k, checklists: k.checklists.map((l) => ({ ...l, items: fn(l.items, l.id) })) }));

/** ค่าเป็นตัวเลือกที่ถูกเอาออกจากรายการแล้ว ⇒ ตั้งกลับไม่ได้อีก */
export const staleChoice = (f: CardField): boolean => f.kind === "SELECT" && typeof f.value === "string" && !f.options.choices?.includes(f.value);

/** ค่าของช่องบนเซิร์ฟเวอร์ · version ไม่มี = เซิร์ฟเวอร์รุ่นก่อน (เทียบด้วยค่า) */
type FieldAt = { version?: string; value: FieldValue };
/** สิ่งที่ผู้ใช้เห็นตอนเริ่มกรอกช่อง · `after` = คำสั่งของเราเองที่ยังไม่รู้ผล ณ ตอนนั้น: ช่องเป็นอะไรหลังคำสั่งนั้นจบ (สำเร็จแล้วรุ่นขยับตามมัน ไม่ใช่คนอื่นแก้) */
export type FieldSeen = FieldAt & { after?: { at?: FieldAt } };
/** มีคนกรอกช่องนี้ก่อน — ยังไม่ได้เขียน · now = ค่าที่อ่านได้ · seen = ใช้กับการบันทึกครั้งถัดไป (ผู้ใช้เห็นของเขาแล้ว) */
export class FieldTakenError extends Error {
  readonly status = 409; // ได้คำตอบจากเซิร์ฟเวอร์แล้ว (net.ts `unanswered`)
  readonly code = "field_taken";
  constructor(readonly now: CardField, readonly seen: FieldSeen) {
    super("field changed");
  }
}

/** เซิร์ฟเวอร์ที่ไม่มีด่านรุ่น: อ่านก่อนเขียนแล้วพบว่ามีคนเปลี่ยนชื่อการ์ด/รายละเอียดไปแล้ว — ยังไม่ได้เขียน */
class TextTakenError extends Error {
  readonly status = 409;
  readonly code = "text_taken";
  constructor(readonly now: string) {
    super("text changed");
  }
}
type TextField = "title" | "detail";
const textOf = (f: TextField, k: CardInfo): string => (f === "title" ? k.title : k.text);
/** ข้อความเดียวกันไหม · รายละเอียดเทียบในรูปที่เซิร์ฟเวอร์เก็บ (เว้นวรรคต่างได้) */
const sameText = (f: TextField, a: string, b: string): boolean => a === b || (f === "detail" && toStored(a) === toStored(b));
/** คำสั่งกรอกช่องที่ยังไม่รู้ผล · `at` = ช่องเป็นอะไรหลังคำสั่งนี้จบ · `done` = ผลของคำสั่ง (การย้อนไม่มี: อาจจบโดยไม่ได้ตั้งค่า) */
type Filling = { at?: FieldAt; done?: Promise<void> };

/** ช่องเป็นอะไรตอนถึงคิวส่ง ถ้าไม่มีคนอื่นแก้ */
const fieldAt = (s: FieldSeen): FieldAt => s.after?.at ?? { version: s.version, value: s.value };

class Dropped extends Error {}

export class CardStore {
  data: CardData | null = null;
  private base: Base | null = null;
  private ops: Op[] = [];
  private alive = true;
  private pending = 0;
  private writes = 0;
  private stale = false;
  private unsure = false;
  private seq = 0;
  private gen = 0;
  private tmp = 0;
  /** id ชั่วคราว → id จริง (ข้อที่เพิ่งเพิ่ม) */
  private real = new Map<string, string>();
  private denied = new Set<CardGroup>();
  private queue: Promise<void> = Promise.resolve();
  private held: { id: string; op: Op } | null = null;
  /** แถบย้อนคน/ป้ายที่ผลมาถึงขณะแถบลบขั้นตอนยังย้อนได้ ⇒ รอจนแถบนั้นจบ */
  private nextBar: CardNotice | null = null;
  /** คีย์ของการย้ายข้ามบอร์ด → บอร์ดต้นทาง (คำตอบหายแล้วโหลดใหม่ การ์ดอาจอยู่บอร์ดใหม่แล้วตอนกดซ้ำ) */
  private movedFrom = new Map<string, string>();
  /** ที่เดิมก่อนกดทำเสร็จในรอบนี้ ⇒ กดวงกลมซ้ำ = กลับที่เดิม */
  private before: Origin | null = null;
  private usedUndo: CardUndo | null = null;
  private noReopen = false;
  private copying = false;
  /** ชิ้นที่เซิร์ฟเวอร์ปฏิเสธรายชิ้น · คำสั่งที่เซิร์ฟเวอร์ไม่มี */
  private locked = new Set<string>();
  private noWay = new Set<Way>();
  /** คำสั่งกรอกล่าสุดของช่องที่ยังไม่รู้ผล */
  private filling = new Map<string, Filling>();
  /** ชื่อป้าย → id ที่เคยเห็น */
  private tags = new Map<string, string>();
  /** คำสั่งได้ 409 แล้วยังไม่ได้อ่านของจริง: บอร์ดอยู่ในคลังหรือไม่ · held = "มีคนแก้ก่อน" ที่ยังไม่ได้บอก เพราะอาจไม่ใช่เหตุนั้น */
  private clash: { error: unknown; held: boolean; title: string; /** ที่ค้างบอกมีแต่กำหนดส่ง/เตือนก่อน */ dates?: boolean; /** มีชื่อการ์ดที่พิมพ์รวมอยู่ */ named?: boolean } | null = null;
  /** เหตุที่บันทึกแม่แบบไม่ได้ (อยู่ในแผ่น) จนกว่าจะอ่านของจริง — แผ่นอาจปิดเพราะใบนี้บันทึกไม่ได้แล้ว */
  private tplNo: unknown = null;
  private readonly notes: CardNotes;

  constructor(private readonly deps: CardDeps) {
    this.notes = deps.notes ?? blankNotes();
  }

  setAlive(on: boolean): void {
    this.alive = on;
    if (on) this.notes.heard = this.heard;
    else if (this.notes.heard === this.heard) this.notes.heard = null;
    if (on || !this.clash) return;
    if (this.clash.held) this.deps.onLateFail?.(this.clash.title); // ปิดจอก่อนได้บอก
    this.clash = null;
  }

  private now(): string {
    return new Date(this.deps.nowMs()).toISOString();
  }
  private view(): Base | null {
    return this.base && this.ops.reduce<Base>((b, o) => o.apply(b), this.base);
  }
  private emit(): void {
    const v = this.view();
    if (!v || !this.alive) return;
    const live = !v.shelved && !v.card.archived;
    const edit = !v.shelved && (v.role === "EDITOR" || v.role === "ADMIN");
    const w = v.card.viewer; // รู้สิทธิ์จริงตั้งแต่แรก · ไม่มี = เดาจากบทบาท แล้วปิดเมื่อถูกปฏิเสธ
    const ok = (g: CardGroup, may: keyof CardViewer) => edit && (!w || w[may] === true) && !v.card.archived && !this.denied.has(g);
    const move = ok("move", "move") && (!!w || v.moveOk);
    // เก็บเข้าคลังในรอบนี้: `restore` ที่โหลดมายังเป็นของการ์ดที่ใช้งานอยู่ ⇒ ดูสิทธิ์แก้ซึ่งเป็นสิทธิ์เดียวกัน
    const back = !w || (v.stored ? w.restore : w.update) === true;
    const archive = ok("archive", "archive");
    const steps = ok("edit", "update") && !blindMirror(v.card);
    // ใบสะท้อน: สำเนาจะได้แต่เปลือก (เนื้อหาอยู่ที่ต้นฉบับ) ⇒ ไม่มีแถวนี้
    const copy = edit && v.copyOk && !v.card.archived && !v.card.mirror && !this.denied.has("copy") && !!this.deps.api.duplicate;
    const toBoard = w?.moveToBoard === true && live && !this.denied.has("toBoard") && !!this.deps.api.toBoard;
    const watch = v.card.watching !== undefined && live && !this.denied.has("watch") && !!this.deps.api.watch;
    const attach = ok("attach", "update") && !this.noWay.has("attach") && !!this.deps.api.attach;
    // ผู้ดูแลบอร์ดเท่านั้น (card-templates.ts) · ใบสะท้อน: เซิร์ฟเวอร์รับแต่อ่านแถวของใบสะท้อนเอง ได้แม่แบบที่มีแค่ชื่อ ⇒ ไม่มีแถวนี้
    const template = v.role === "ADMIN" && w?.saveAsTemplate !== false && live && !v.card.mirror && !this.denied.has("template") && !this.noWay.has("template") && !!this.deps.api.saveTemplate;
    this.data = {
      card: { ...v.card, comments: v.card.comments.map((x) => ({ ...x, may: this.mayTouch(v, x) })) },
      columns: v.columns,
      ...(v.shelved ? { shelved: v.shelved } : {}),
      can: {
        move,
        complete: w ? ok("move", "complete") : move,
        edit: ok("edit", "update"),
        people: ok("edit", "assign") && !blindMirror(v.card),
        label: ok("label", "label") && ok("edit", "update") && !blindMirror(v.card),
        comment: ok("comment", "comment"),
        archive,
        copy,
        watch,
        toBoard,
        template,
        menu: template || move || toBoard || steps || archive || copy || watch || attach,
        restore: edit && back && v.card.archived && !this.denied.has("archive"),
        steps,
        repeat: ok("edit", "update") && v.card.rule !== undefined && !v.card.mirror && !v.card.bornFrom && !this.noWay.has("repeat") && !!this.deps.api.setRepeat,
        fields: ok("edit", "update") && !!v.card.fields?.length && !this.noWay.has("field") && !!this.deps.api.setField,
        attach,
        dropFile: attach && !v.card.mirror && !this.noWay.has("dropFile") && !!this.deps.api.dropFile,
      },
      unsent: { title: this.notes.title, detail: this.notes.detail, steps: [...this.notes.steps], lost: [...this.notes.lost] },
      uploads: [...this.notes.uploads],
      now: this.deps.nowMs(),
    };
    this.deps.onData(this.data);
  }
  /** กติกาเดียวกับเซิร์ฟเวอร์ (ไม่มีธงรายความเห็นในคำตอบ): แก้ = ผู้เขียนที่ยังเป็นผู้แก้ไขบอร์ด (`comments.ts` editComment) · ลบ = ผู้เขียน หรือผู้ดูแลบอร์ด (`deleteComment`)
   *  · ที่ผู้ช่วย/กฎเขียนแก้ไม่ได้ (ปุ่มเว็บก็ไม่มี) แต่ลบได้
   *  · การ์ดสะท้อน: เซิร์ฟเวอร์ตรวจบทบาทที่บอร์ดต้นฉบับ ซึ่งคำตอบไม่บอก ⇒ ไม่มีปุ่ม */
  private mayTouch(v: Base, x: CardComment): { edit: boolean; drop: boolean } {
    const { api, me } = this.deps;
    const w = v.card.viewer;
    const editor = v.role === "EDITOR" || v.role === "ADMIN";
    const mine = !!me && x.userId === me;
    const live = !v.shelved && !v.card.archived && !v.card.mirror && !x.busy && !x.id.startsWith("tmp-") && !this.locked.has(x.id) && !this.denied.has("comment");
    const may = live && (!w || !editor || w.comment === true); // ผู้ดูที่เคยเขียนไว้: `viewer.comment` เป็น false เพราะบทบาท ไม่ได้บอกเรื่องสิทธิ์ ⇒ ให้ลองลบของตัวเองได้
    return { edit: may && editor && mine && x.by === "person" && !!api.editComment && !this.noWay.has("editComment"), drop: may && (mine || v.role === "ADMIN") && !!api.dropComment && !this.noWay.has("dropComment") };
  }
  /** `notes` ถูกแก้จากที่อื่น (จอก่อนหน้าของการ์ดใบเดียวกันเพิ่งล้ม) */
  refresh(): void {
    this.emit();
  }

  /** op cards.get + cards.detail + boards.get */
  async load(quiet = false, attempt = 0): Promise<void> {
    const my = ++this.seq;
    const at = this.writes;
    let r: { card: CardInfo; board: BoardFetch };
    try {
      r = await this.deps.api.open();
    } catch (e) {
      if (!this.alive || my !== this.seq) return;
      this.explain(null);
      // การ์ดหาย/ถูกถอดจากบอร์ดขณะเปิดอยู่ ⇒ ปิดเนื้อหา แม้เป็นการโหลดเบื้องหลัง
      if (statusOf(e) === 403 || statusOf(e) === 404) {
        this.base = null;
        this.data = null;
      }
      if (!this.data) this.deps.onLoadError(e);
      else if (!quiet) this.deps.onNotice({ kind: "failed", error: e });
      if (this.data && this.unsure && attempt < RESYNC_MS.length) {
        void this.deps.sleep(RESYNC_MS[attempt]!).then(() => {
          if (this.alive && this.unsure && my === this.seq) void this.load(true, attempt + 1);
        });
      }
      return;
    }
    if (!this.alive || my !== this.seq) return;
    if (this.pending > 0) {
      this.stale = true; // โหลดใหม่เมื่อส่งครบ
      return;
    }
    if (at !== this.writes) return this.load(quiet);
    this.unsure = false;
    this.settleDoubts(r.card);
    for (const l of r.card.tags ?? []) this.tags.set(l.name, l.id);
    this.base = { ...(r.board.archived ? { shelved: { restore: r.board.viewerCan?.restoreBoard ?? null } } : {}), card: r.card, columns: r.board.columns, role: r.card.role ?? r.board.role, stored: r.card.archived, moveOk: !r.board.viewerCan || r.board.viewerCan.moveCard === true, copyOk: !r.board.viewerCan || r.board.viewerCan.createCard === true, sets: r.board.viewerCan?.bulkUpdate !== undefined };
    this.deps.onLoadError(null);
    const no = this.tplNo;
    this.tplNo = null;
    if (no && r.card.viewer?.saveAsTemplate === false) this.deps.onNotice({ kind: "templateNo", error: no }); // ก่อน emit: แผ่นยังเปิดอยู่
    // กำลังจะบอกว่ามีคนแก้ และจอเป็นชื่อของเขาแล้ว ⇒ แตะชื่อที่พิมพ์ไว้อีกครั้ง = ใช้ของเรา ไม่ถามซ้ำ
    if (this.clash?.held && this.clash.named && this.notes.title && !r.board.archived) this.notes.title = { ...this.notes.title, was: r.card.title };
    this.emit();
    this.explain(!!r.board.archived);
  }
  /** บอกเหตุของ 409 ตามของจริงที่เพิ่งอ่าน · null = อ่านไม่ได้: ใช้คำของเซิร์ฟเวอร์ แล้วรอการอ่านครั้งถัดไป */
  private explain(shelved: boolean | null): void {
    const x = this.clash;
    if (!x) return;
    this.clash = shelved === null ? { ...x, held: false } : null;
    const late = !!this.base?.card.version;
    if (shelved) this.deps.onNotice({ kind: "shelved" }, late);
    else if (x.held) this.deps.onNotice(shelved === null ? { kind: "failed", error: x.error } : { kind: x.dates ? "datesConflict" : "conflict" }, late);
  }

  /** ขึ้นจอทันที → ส่งตามคิว → ยืนยันลง base หรือเอาออก · `send` คืนวิธีลง base ได้เอง (เช่นใส่ id จริง) */
  private write(group: CardGroup, apply: Apply, send: () => Promise<Apply | void>, held?: Op, more: Omit<Op, "apply"> = {}): Promise<void> {
    const boardId = this.base?.card.boardId ?? "";
    const title = this.base?.card.title ?? "";
    const op: Op = held ?? { ...more, apply };
    if (!held) {
      this.ops.push(op);
      this.emit();
    }
    const gen = this.gen;
    this.pending++;
    this.writes++;
    const done = this.queue.then(async () => {
      const drop = () => {
        this.ops = this.ops.filter((x) => x !== op);
      };
      try {
        if (gen !== this.gen) throw new Dropped();
        const settle = await send();
        if (this.base) this.base = (settle ?? op.apply)(this.base);
        drop();
        if (!op.silent) this.deps.onWritten(boardId);
      } catch (e) {
        drop();
        this.stale = true;
        if (e instanceof Dropped) op.dropped?.();
        // พิมพ์ช่องเดียวกันใหม่ไปแล้ว = อันใหม่แทน ไม่ต้องคืนอันเก่า
        if (!op.field || !this.ops.some((x) => x.field === op.field)) op.keep?.(e);
        if (!this.alive) this.deps.onLateFail?.(title);
        // ย้ายข้ามบอร์ด: 403 ที่ไม่ใช่สิทธิ์รายข้อ = บอร์ดปลายทาง (หรือบอร์ดเดิมตอนย้อน) ไม่รับ — การ์ดใบนี้ยังแก้ได้ตามเดิม โหลดใหม่แล้วเซิร์ฟเวอร์บอกสิทธิ์จริงเอง
        if (statusOf(e) === 403 && ((group !== "toBoard" && !op.one) || codeOf(e) === "scope_missing")) this.deny(group, e);
        else if (op.way && isUnknownOp(e)) {
          this.noWay.add(op.way);
          if (this.alive) this.deps.onNotice({ kind: "noWay" });
        }
        else if (!(e instanceof Dropped)) {
          if (op.one && statusOf(e) === 403) this.locked.add(op.one);
          const lost = unanswered(e);
          if (lost) this.gen++; // เน็ตตาย: ที่ค้างคิวไม่ต้องรอหมดเวลาทีละตัว
          // "มีคนแก้ก่อน" บอกหลังอ่านของจริงแล้วเท่านั้น (บอร์ดในคลังใช้รหัสเดียวกัน) · คำสั่งอื่นคำของเซิร์ฟเวอร์ตรงเหตุอยู่แล้ว
          const held = clashed(e) && (!!op.field || !!op.dates) && !!this.base?.card.version;
          if (this.alive && clashed(e)) this.clash = { error: e, held: held || !!this.clash?.held, title, dates: held ? !!op.dates && (!this.clash?.held || !!this.clash.dates) : this.clash?.dates, named: op.field === "title" || this.clash?.named };
          if (this.alive && held && op.field === "detail") this.deps.onUnsaved?.();
          if (this.alive && !held && !op.quiet) this.deps.onNotice(op.failed?.(e) ?? { kind: "failed", error: e, n: lost ? this.pending : 1 });
        }
        throw e;
      } finally {
        this.emit();
        this.pending--;
        this.writes++;
        if (this.pending === 0 && this.stale && this.alive) {
          this.stale = false;
          this.unsure = true;
          void this.load(true);
        }
      }
    });
    this.queue = done.catch(() => {});
    return done;
  }
  private go(group: CardGroup, apply: Apply, send: () => Promise<Apply | void>, more: Omit<Op, "apply"> = {}): void {
    if (!this.data?.can[group]) {
      more.keep?.(null); // สิทธิ์เพิ่งถูกปิดระหว่างพิมพ์
      this.emit();
      if (more.keep) this.kept();
      return;
    }
    void this.write(group, apply, send, undefined, more).catch(() => {});
  }
  /** ข้อความที่พิมพ์ค้างไม่ได้ส่งเพราะบอร์ดเพิ่งถูกเก็บ (ช่องพิมพ์ถูกถอดไปแล้ว) = บอก ไม่เก็บเงียบ */
  private kept(): void {
    if (this.data?.shelved && this.alive) this.deps.onNotice({ kind: "shelved" });
  }
  private keyed<T>(run: (key: string) => Promise<T>): () => Promise<T> {
    const key = this.deps.newKey();
    return () => sendKeyed(() => run(key), this.deps.sleep);
  }
  /** ขาดสิทธิ์รายข้อ = ซ่อนตัวควบคุมกลุ่มนั้น · 403 อื่น (ยศบอร์ด/ร้าน/ระบบ) = อ่านอย่างเดียวทั้งใบ */
  private deny(what: CardGroup, e: unknown): void {
    const first = !this.denied.has(what);
    for (const g of codeOf(e) === "scope_missing" ? [what] : ([what, "move", "edit", "label", "comment", "archive", "copy", "toBoard", "attach"] as const)) this.denied.add(g);
    if (first && this.alive) this.deps.onNotice({ kind: "denied", what });
  }

  // ───────── ช่องข้อมูล ─────────
  /** op cards.update — อ้างรุ่นล่าสุดที่รู้ "ตอนถึงคิวส่ง" (คำสั่งก่อนหน้าในคิวของเราเองเปลี่ยนรุ่นไปแล้ว) · ส่งซ้ำ = เนื้อเดิม คีย์เดิม */
  private update(patch: CardPatch, apply: Apply, more: Omit<Op, "apply">, sent?: () => void): void {
    const key = this.deps.newKey();
    const f = more.field;
    const value = (f === "title" ? patch.title : patch.description) ?? "";
    const text: Partial<Op> = f ? { failed: (e) => (e instanceof TextTakenError ? { kind: "conflict" } : undefined), dropped: () => this.missed(f, { from: this.base ? textOf(f, this.base.card) : "", value, unsure: false }) } : {};
    this.go("edit", apply, async () => {
      const version = this.base?.card.version;
      const put = (v: string | undefined, k: string) => sendKeyed(() => this.deps.api.update(v ? { ...patch, version: v } : patch, k), this.deps.sleep);
      const send = (v: string | undefined, k: string) => (f ? this.sendText(f, value, v, () => put(v, k)) : put(v, k));
      const r = await send(version, key).catch(async (e) => {
        const now = clashed(e) ? await this.ownTextOnly() : null;
        if (!now) throw e;
        this.stale = true; // ข้อความบนจอยังเป็นของก่อนหน้า
        return send(now, this.deps.newKey()); // เนื้อคำขอเปลี่ยน (รุ่นใหม่) = คีย์ใหม่
      });
      sent?.();
      return this.versioned(apply, r);
    }, { ...text, ...more });
  }
  /** ส่งชื่อการ์ด/รายละเอียด: จำของก่อนส่งคู่กับที่ส่งเมื่อไม่สำเร็จ · รู้ผลจริง = ล้าง · ไม่มีด่านรุ่น = อ่านก่อนเขียน (ชื่อ = ทุกครั้ง · รายละเอียด = เมื่อครั้งก่อนล้ม) อ่านไม่ได้ = โยน ไม่เขียน */
  private async sendText<T>(f: TextField, value: string, version: string | undefined, send: () => Promise<T>): Promise<T | null> {
    const was = this.base?.card;
    const from = was ? textOf(f, was) : "";
    let asked = false;
    try {
      if (version === undefined && (f === "title" || this.notes.sent[f].length)) {
        const k = (await this.deps.api.open()).card;
        const now = textOf(f, k);
        // รูปแบบ (หนา หัวข้อ) ที่แก้ในแอปไม่ได้ โผล่มาใหม่ = คนอื่นแก้ แม้ตัวหนังสือเท่าเดิม
        const his = f === "detail" && k.lossy && !was?.lossy;
        if (his || (!sameText(f, now, from) && !sameText(f, now, value) && !this.mayBe(f, now))) throw new TextTakenError(now);
        if (sameText(f, now, value)) {
          this.notes.sent[f] = [];
          return null;
        }
      }
      asked = true;
      const r = await send();
      this.notes.sent[f] = this.alive ? [] : [...this.notes.sent[f].filter((x) => x.landed), { from, value, unsure: true, landed: true }];
      return r;
    } catch (e) {
      if (e instanceof TextTakenError) this.notes.sent[f] = [];
      else this.missed(f, { from, value, unsure: asked && (unanswered(e) || inProgress(e)) });
      throw e;
    }
  }
  private missed(f: TextField, x: SentText): void {
    this.notes.sent[f] = [...this.notes.sent[f], x];
  }
  /** ข้อความนี้คือที่เราส่งไปแล้วไม่รู้ผล */
  private mayBe(f: TextField, x: string): boolean {
    return this.notes.sent[f].some((s) => s.unsure && sameText(f, s.value, x));
  }
  /** ที่เราส่งไปอาจลงแล้ว และต่างจากที่จอแสดง ⇒ พิมพ์กลับเป็นที่จอแสดงก็ต้องส่ง · มีคำสั่งของช่องนี้รออยู่ = อันนั้นตัดสิน */
  private mayDiffer(f: TextField, now: string): boolean {
    return !this.ops.some((o) => o.field === f) && this.notes.sent[f].some((s) => s.unsure && !sameText(f, s.value, now));
  }
  /** จอเปลี่ยนจาก `was` (ตอนเริ่มแก้) เป็น `now` เพราะเราเอง: `was` คือที่เราส่งแล้วล้ม จอจึงกลับเป็นของก่อนส่ง · หรือที่อยู่บนจอคือที่เราส่งไปแล้วไม่ได้คำตอบ */
  private ownChange(f: TextField, was: string, now: string): boolean {
    if (this.mayBe(f, now)) return true;
    // ไล่ย้อน: ที่ส่ง → ของก่อนส่ง → … (แก้รวดหลายครั้ง แล้วจอใหม่ยังเป็นของก่อนทั้งหมด)
    const back = [was];
    for (const x of back) for (const s of this.notes.sent[f]) if (sameText(f, s.value, x) && !back.includes(s.from)) back.push(s.from);
    return back.some((x) => sameText(f, x, now));
  }
  /** รุ่นเนื้อหาไม่ตรง: อ่านดูว่าต่างจากที่จอรู้เพียงชื่อ/รายละเอียดที่เราเองส่งไว้ (คำตอบหาย) ไหม ⇒ คืนรุ่นล่าสุดให้ส่งต่อ · มีคนแก้อย่างอื่นด้วย/อ่านไม่ได้ = null */
  private async ownTextOnly(): Promise<string | null> {
    if (![...this.notes.sent.title, ...this.notes.sent.detail].some((x) => x.unsure)) return null;
    const r = await this.deps.api.open().catch(() => null);
    const was = this.base?.card;
    if (!r || !was || r.board.archived || r.card.archived) return null;
    const k = r.card;
    const kept = k.title === was.title;
    const same = sameText("detail", k.text, was.text) && k.lossy === was.lossy;
    if (!(kept || this.mayBe("title", k.title)) || !(same || (!k.lossy && this.mayBe("detail", k.text))) || (kept && same)) return null;
    const rest = (x: CardInfo) => JSON.stringify([x.dueAt, x.startAt, x.remind]);
    return rest(k) === rest(was) ? (k.version ?? null) : null;
  }
  private versioned(apply: Apply, r: { contentVersion?: string } | null | void): Apply {
    return (b) => {
      const n = apply(b);
      return n.card.version ? { ...n, card: { ...n.card, version: r?.contentVersion } } : n;
    };
  }
  /** ชื่อและรายละเอียดในคำตอบตรงกับที่จอถืออยู่ไหม · ไม่มีให้เทียบ = ไม่ตรง (เทียบในรูปที่เซิร์ฟเวอร์เก็บ — ข้อความที่เพิ่งพิมพ์เองเว้นวรรคต่างได้) */
  private sameContent(k: CardInfo, r: { title?: string; description?: string | null }): boolean {
    if (r.title === undefined || r.description === undefined) return false;
    const d = htmlToEditable(r.description);
    return r.title === k.title && d.lossy === k.lossy && (d.text === k.text || toStored(d.text) === toStored(k.text));
  }
  /** ชุดจริงหลังแก้ไม่ตรงกับที่จอคิด (คนอื่นแก้พร้อมกัน) ⇒ โหลดใหม่ */
  private checkSet(r: SetResult, want: string[]): void {
    const got = r?.changed === undefined ? null : (r.assigneeUserIds ?? r.labelIds);
    if (got && (got.length !== want.length || got.some((x) => !want.includes(x)))) this.stale = true;
  }
  /** `was` = ชื่อตอนเริ่มแก้ */
  rename(title: string, was = this.data?.card.title ?? ""): void {
    const now = this.data?.card.title;
    const t = title.trim();
    // พิมพ์กลับเป็นชื่อบนจอ = ไม่มีอะไรต้องส่ง เว้นแต่ชื่อที่ส่งไปอาจลงแล้ว · แก้จากข้อความค้าง = ตั้งใจเปลี่ยน แม้กลับเป็นชื่อตอนเริ่มแก้
    const typed = !!t && (t === now ? this.mayDiffer("title", now) : t !== was || !!this.notes.title);
    // เนื้อหาถูกปิดไปแล้ว (การ์ดหาย) ช่องพิมพ์เพิ่งถูกถอด = เก็บไว้ก่อน
    this.notes.title = typed && now === undefined ? { text: t, was } : null;
    if (!typed || now === undefined) return this.emit();
    // จอโหลดชื่อของคนอื่นมาแล้วหลังเริ่มพิมพ์ (หรือที่พิมพ์ค้างไว้คราวก่อน) = บอกก่อน ไม่ทับ · แตะแก้อีกครั้งโดยเห็นชื่อของเขาแล้ว = ใช้ของเรา
    if (now !== was && !this.ownChange("title", was, now) && this.data?.can.edit) {
      this.notes.title = { text: t, was: now };
      this.emit();
      if (this.alive) this.deps.onNotice({ kind: "conflict" });
      return;
    }
    this.update({ title: t }, (b) => ({ ...b, card: { ...b.card, title: t } }), { field: "title", keep: (e) => {
      if (this.base?.card.title !== t || this.mayDiffer("title", t)) this.notes.title = { text: t, was: e instanceof TextTakenError ? e.now : was }; // การ์ดยังเป็นชื่อนั้นอยู่ = ไม่มีอะไรค้าง
    } });
  }
  /** `was` = รายละเอียดตอนเปิดแผ่น · "changed" = มีคนแก้ระหว่างนั้น (หรือมีรูปแบบที่จะหาย) ยังไม่ส่ง ให้จอถามก่อน แล้วเรียกซ้ำด้วย `force` */
  describe(text: string, was = this.data?.card.text ?? "", force = false): "ok" | "changed" {
    const now = this.data?.card;
    if (!now) return "ok";
    const t = text.trim();
    // เหมือน `rename`
    if (t === now.text ? !this.mayDiffer("detail", t) : t === was && !this.notes.detail) {
      this.notes.detail = null;
      this.emit();
      return "ok";
    }
    if (!force && ((now.text !== was && !this.ownChange("detail", was, now.text)) || now.lossy)) return "changed";
    this.notes.detail = null;
    if (this.data?.can.edit) this.deps.onNotice({ kind: "described", undo: { kind: "detail", saved: t, back: now.text } });
    this.setDetail(t, was, true);
    return "ok";
  }
  private setDetail(t: string, was: string, /** ผู้ใช้พิมพ์เอง (ไม่ใช่ปุ่มย้อนกลับ) */ typed = false): void {
    const old = this.data?.card.text ?? "";
    const unmark = !!t && t !== old && t === plainOf(old);
    const keep = () => {
      if (this.base?.card.text !== t || (typed && this.mayDiffer("detail", t))) this.notes.detail = { text: t, was }; // ย้อนกลับไม่ทันได้ส่ง แต่การ์ดยังเป็นข้อความนั้นอยู่ = ไม่มีอะไรค้าง
    };
    this.update({ description: t || null, ...(unmark ? { unmark } : {}) }, onCard((k) => ({ ...k, text: t, lossy: false })), { field: "detail", keep });
  }
  /** ปิดแผ่นรายละเอียดโดยยังไม่ได้ส่ง */
  keepDetail(text: string, was: string): void {
    this.notes.detail = text.trim() === was ? null : { text: text.trim(), was };
    this.emit();
  }
  /** ไม่เอาข้อความที่ยังไม่ได้บันทึกแล้ว ("title" | "detail" | id ของขั้นตอน) */
  discard(what: string): void {
    if (what === "title" || what === "detail") this.notes[what] = null;
    else this.notes.steps = this.notes.steps.filter((x) => x.id !== what);
    this.emit();
  }
  /** แผ่นกำหนดส่งทั้งใบ — วัน+เตือนก่อน = คำขอเดียว (cards.update · มีด่านรุ่นเนื้อหา) · วันอย่างเดียว = cards.setDue เหมือนเดิม · ทำซ้ำ = cards.recurrence.set ส่งหลังวันสำเร็จเท่านั้น (กฎนับจากวันส่ง) */
  setPlan({ dueAt, startAt, remind, rule }: DatePlan): void {
    const now = this.data?.card;
    if (!now || !this.data?.can.edit) return;
    const moved = dueAt !== undefined && dueAt !== now.dueAt;
    const bell = remind !== undefined && remind !== (now.remind ?? null) && dueAt !== null;
    const begin = startAt !== undefined && startAt !== (now.startAt ?? null);
    const dates = moved || bell || begin;
    let dated = !dates;
    const sent = () => {
      dated = true;
      if (moved || begin) this.deps.onDated?.();
    };
    const patch = { ...(moved ? { dueAt } : {}), ...(begin ? { startAt } : {}), ...(bell ? { remind } : {}) };
    if (bell || begin) this.update(patch, onCard((k) => ({ ...k, ...patch, ...(patch.dueAt === null ? { remind: null } : {}), ...(moved ? freshRound(k) : {}) })), { dates: true }, sent);
    else if (moved) this.setDue(dueAt, sent);
    if (rule === undefined || rule === (now.rule ?? null) || !this.data?.can.repeat) return;
    const send = this.keyed((key) => this.deps.api.setRepeat!(rule, key));
    this.go("edit", onCard((k) => ({ ...k, rule })), async () => {
      if (!dated) throw new Dropped(); // วันไม่ได้บันทึก — เหตุบอกไปแล้ว
      await send();
    }, { silent: true, way: "repeat", ...(dates ? { failed: (error: unknown): CardNotice => ({ kind: "repeatFailed", error }) } : {}) });
  }
  setDue(dueAt: string | null, sent: () => void = () => this.deps.onDated?.()): void {
    if (dueAt === this.data?.card.dueAt) return;
    const send = this.keyed((key) => this.deps.api.setDue(dueAt, key));
    // เอากำหนดส่งออก = เซิร์ฟเวอร์ล้างเตือนก่อนด้วย (cards.ts updateCardFields) · กฎทำซ้ำยังอยู่แต่ไม่ทำงาน
    const put = onCard((k) => ({ ...k, dueAt, ...(dueAt === null && k.remind !== undefined ? { remind: null } : {}), ...freshRound(k) }));
    this.go("edit", put, async () => {
      const r = await send();
      sent();
      if (this.base?.card.remind !== undefined) this.stale = true; // คำตอบไม่บอก "เตือนก่อน" ซึ่งอยู่ในรุ่นเนื้อหาด้วย ⇒ อ่านของจริง ก่อนการแก้ครั้งหน้าจะอ้างรุ่นนี้
      return (b) => {
        const n = put(b);
        if (!n.card.version) return n;
        if (r?.contentVersion && this.sameContent(n.card, r)) return { ...n, card: { ...n.card, version: r.contentVersion } };
        // 🔴 มีคนแก้ไปแล้ว: คงรุ่นเก่าไว้ ⇒ การแก้ที่รอคิวอยู่ได้ 409 แทนที่จะทับของเขาเงียบ ๆ · แล้วโหลดใหม่
        this.stale = true;
        return n;
      };
    });
  }
  /** op cards.fields.set — ขึ้นจอทันที · โยนข้อผิดพลาดให้แผ่นที่รอผล (`quiet`) · ไม่ส่ง `quiet` = บอกบนแถบ */
  async setField(id: string, value: FieldValue, /** ค่าที่ผู้ใช้พิมพ์ในแผ่นซึ่งค้างรอผล */ quiet?: true, /** ไม่ส่ง = ที่จอแสดงอยู่ตอนนี้ */ seen: FieldSeen = this.seeField(id)): Promise<void> {
    const f = this.data?.card.fields?.find((x) => x.id === id);
    if (!f || !this.data?.can.fields) return;
    // จอแสดงค่านี้อยู่แล้ว = จบ เว้นแต่เคยส่งแล้วไม่รู้ผล หรือผู้ใช้เริ่มจากค่าอื่น: ที่จอแสดงอาจเก่า (เราลงแล้วคนอื่นแก้ต่อ) ⇒ ถามเซิร์ฟเวอร์ก่อนบอกว่าสำเร็จ
    //   คำสั่งก่อนหน้าของเรากำลังส่งค่านี้อยู่ = ผลเดียวกับคำสั่งนั้น (ล้ม = แผ่นรู้ ข้อความยังอยู่) ไม่ส่งซ้ำ
    if (f.value === value) {
      const going = this.filling.get(id);
      if (going?.done) return going.done;
      if (!going && fieldAt(seen).value === value && !this.ours(id, value).length) return;
    }
    const key = this.deps.newKey();
    const put = (v: CardField | FieldValue): Apply => onCard((k) => ({ ...k, fields: k.fields?.map((x) => (x.id !== id ? x : v !== null && typeof v === "object" ? { ...x, value: v.value, ...(v.display ? { display: v.display } : {}), ...(v.version ? { version: v.version } : {}) } : { ...x, value: v })) }));
    const mine: Filling = {};
    this.filling.set(id, mine);
    mine.done = this.write("edit", put(value), async () => {
      mine.at = fieldAt(seen); // ล้ม = ช่องยังเป็นของก่อนหน้า (คำสั่งที่ต่อคิวเทียบกับอันนี้)
      const r = await this.fill(id, value, key, mine.at, !!quiet);
      if (r !== null) {
        mine.at = { version: r.version, value: r.value };
        return put(r);
      }
      const kept = quiet && value !== null; // เฉพาะที่พิมพ์เอง
      if (kept) this.notes.lost = [...this.notes.lost.filter((x) => x.id !== id), { id, name: f.name, text: String(value) }];
      if (this.alive) this.deps.onNotice({ kind: "fieldGone", ...(kept ? { kept } : {}) });
      return onCard((k) => ({ ...k, fields: k.fields?.filter((x) => x.id !== id) }));
    }, undefined, { silent: true, way: "field", dropped: () => (mine.at = fieldAt(seen)), ...(quiet ? { quiet } : {}) }).finally(() => {
      if (this.filling.get(id) === mine) this.filling.delete(id);
    });
    return mine.done;
  }
  /** เปิดแผ่นใหม่พร้อมข้อความค้าง (`seen` = ที่เห็นตอนพิมพ์) ขณะคำสั่งก่อนหน้าของเราเองยังไม่จบ: ผลของคำสั่งนั้นไม่ใช่คนอื่นแก้ */
  resumeField(id: string, seen: FieldSeen | undefined): FieldSeen | undefined {
    const after = this.filling.get(id);
    return seen && after ? { ...seen, after } : seen;
  }
  /** จับไว้ตอนเปิดแผ่น แล้วส่งคืนตอนบันทึก: มีคนกรอกระหว่างนั้น (แม้จอโหลดของเขามาแล้ว) = บอกก่อน ไม่ทับ */
  seeField(id: string): FieldSeen {
    const f = this.base?.card.fields?.find((x) => x.id === id);
    return { version: f?.version, value: f?.value ?? null, after: this.filling.get(id) };
  }
  /** ค่าที่เราส่งจาก `from` แล้วไม่รู้ผล · รวมที่ส่งต่อจากค่านั้นอีกทอด (แก้รวดหลายครั้งแล้วปิดจอ จอใหม่ยังเป็นค่าก่อนทั้งหมด) */
  private ours(id: string, from: FieldValue): Doubt[] {
    const all = this.notes.doubts.get(id) ?? [];
    const out: Doubt[] = [];
    for (let at: FieldValue[] = [from]; at.length; ) {
      const next = all.filter((x) => !out.includes(x) && at.includes(x.from));
      out.push(...next);
      at = next.map((x) => x.value);
    }
    return out;
  }
  /** เห็นของจริงแล้ว: ครั้งที่ไม่รู้ผลยังมีความหมายเฉพาะเมื่อช่องเป็นค่านั้นอยู่ (แผ่นที่เปิดค้างไว้ยังถือรุ่นก่อนหน้า) · เป็นค่าอื่น = ไม่ได้ลง หรือมีคนแก้ต่อแล้ว */
  private settleDoubts(k: CardInfo): void {
    const { doubts } = this.notes;
    for (const [id, l] of doubts) {
      const v = k.fields?.find((x) => x.id === id)?.value;
      const left = l.filter((x) => x.value === v);
      if (left.length) doubts.set(id, left);
      else doubts.delete(id);
    }
    // ชื่อ/รายละเอียดที่ส่งแล้วล้ม: จอเป็นของก่อนส่ง = ไม่ได้ลงแน่ · เป็นที่ส่ง = ลงแล้ว (ไม่มี "ก่อนส่ง" ให้กลับไปอีก) · อย่างอื่น = มีคนแก้ต่อแล้ว
    for (const f of ["title", "detail"] as const) {
      const is = (x: string) => sameText(f, textOf(f, k), x);
      this.notes.sent[f] = this.notes.sent[f].flatMap((x) => (is(x.from) && !x.landed ? [{ ...x, unsure: x.unsure && sameText(f, x.from, x.value) }] : x.unsure && is(x.value) ? [{ from: x.value, value: x.value, unsure: true }] : []));
    }
  }
  /** ส่งพร้อมรุ่นที่เห็น · 409 = อ่านของจริงดูว่าเขากรอกอะไร: ตรงกับของเรา (คำตอบครั้งก่อนหาย) = สำเร็จ · ต่าง = FieldTakenError
   *  คีย์ใหม่ทุกการกด แม้ครั้งก่อนไม่รู้ผล: ด่านรุ่นกันเขียนซ้ำแล้ว และคีย์เดิมจะได้ผลเก่าทั้งที่ฐานอาจถูกคนอื่นแก้ต่อไปแล้ว */
  private async fill(id: string, value: FieldValue, key: string, from: FieldAt, /** ข้อความที่พิมพ์ */ typed: boolean): Promise<CardField | null> {
    const { api, sleep } = this.deps;
    /** ของบนเซิร์ฟเวอร์ไม่ใช่ที่ผู้ใช้เห็น: เป็นที่จะเขียนอยู่แล้ว = จบ · เป็นของเราที่คำตอบหาย = เขียนต่อได้ · ของคนอื่น = โยน */
    const judge = (now: CardField): CardField | null => {
      if (now.value === value) return now;
      if (this.ours(id, from.value).some((x) => x.value === now.value)) return null;
      throw new FieldTakenError(now, { version: now.version, value: now.value });
    };
    const put = async (version: string | undefined, k: string): Promise<CardField | null> => {
      try {
        return await this.orGone(() => sendKeyed(() => api.setField!(id, value, k, version), sleep));
      } catch (e) {
        if (unanswered(e) || inProgress(e)) this.notes.doubts.set(id, [...(this.notes.doubts.get(id) ?? []), { from: from.value, value }]);
        throw e;
      }
    };
    const run = async (): Promise<CardField | null> => {
      if (from.version === undefined) {
        // เซิร์ฟเวอร์รุ่นก่อนไม่มีด่านรุ่น: ข้อความที่พิมพ์ = อ่านก่อนเขียนทุกครั้ง (จออาจยังไม่โหลดของคนอื่น) · แตะเลือก = อ่านเมื่อครั้งก่อนไม่รู้ผล · อ่านไม่ได้ = โยน ไม่เขียน
        if (typed || this.ours(id, from.value).length) {
          const now = (await api.open()).card.fields?.find((x) => x.id === id);
          const done = now && now.value !== from.value ? judge(now) : null;
          if (done) return done;
        }
        return put(undefined, key);
      }
      try {
        return await put(from.version, key);
      } catch (e) {
        if (!clashed(e)) throw e;
        const r = await api.open().catch(() => null); // อ่านไม่ได้ = ไม่รู้ของเขา: คงรุ่นเดิม กดอีกครั้งก็ยังไม่ทับ
        const now = r?.card.fields?.find((x) => x.id === id);
        if (!now || r!.board.archived || r!.card.archived || now.version === from.version) throw e; // 409 เหตุอื่น (บอร์ด/การ์ดในคลัง) = ทางเดิม
        return judge(now) ?? (await put(now.version, this.deps.newKey()));
      }
    };
    try {
      const r = await run();
      // ปิดจอไปแล้ว: จอใหม่ของการ์ดใบนี้อาจอ่านไว้ก่อนคำสั่งนี้ลง ⇒ ต้องรู้ว่าที่เปลี่ยนเป็นของเราเอง
      if (this.alive) this.notes.doubts.delete(id);
      else this.notes.doubts.set(id, [...(this.notes.doubts.get(id) ?? []), { from: from.value, value }]);
      return r;
    } catch (e) {
      if (e instanceof FieldTakenError) this.notes.doubts.delete(id); // ผู้ใช้เห็นของเขาแล้ว
      throw e;
    }
  }
  /** ล้างค่า — ไม่ถามก่อน แต่ย้อนได้: แอปถือค่าเดิมอยู่ ส่งกลับด้วยคำสั่งเดียวกัน */
  clearField(id: string): void {
    const f = this.data?.card.fields?.find((x) => x.id === id);
    if (!f || f.value === null || !this.data?.can.fields) return;
    this.deps.onNotice({ kind: "fieldCleared", name: f.name, ...(staleChoice(f) ? {} : { undo: { kind: "field", id, name: f.name, value: f.value } }) });
    void this.setField(id, null).catch(() => {});
  }
  /** ตั้งค่าเดิมกลับ — อ่านการ์ดจริงก่อนในคิวเดียวกัน (หลังการล้างลงแล้ว): มีคนกรอกใหม่ = ไม่ทับ · อ่านไม่ได้ = ไม่ส่ง */
  private unclear(u: Extract<CardUndo, { kind: "field" }>): void {
    const key = this.deps.newKey();
    const put = (f: CardField | null): Apply => onCard((k) => ({ ...k, fields: k.fields?.flatMap((x) => (x.id !== u.id ? [x] : f ? [{ ...x, ...f }] : [])) }));
    const say = (n: CardNotice) => void (this.alive ? this.deps.onNotice(n) : undefined);
    const mine: Filling = {};
    const seen = this.seeField(u.id); // ล้ม/ไม่ได้ส่ง = ช่องยังเป็นของก่อนหน้า
    this.filling.set(u.id, mine);
    void this.write("edit", onCard((k) => ({ ...k, fields: k.fields?.map((x) => (x.id === u.id ? { ...x, value: u.value } : x)) })), async () => {
      mine.at = fieldAt(seen);
      const now = (await this.deps.api.open()).card.fields?.find((x) => x.id === u.id);
      const no: CardNotice | null = !now ? { kind: "fieldGone" } : now.value !== null ? { kind: "fieldUndoGone", name: u.name } : staleChoice({ ...now, value: u.value }) ? { kind: "fieldUndoGone", name: u.name, old: String(u.value) } : null;
      if (no) {
        say(no);
        return put(now ?? null);
      }
      const r = await this.orGone(() => sendKeyed(() => this.deps.api.setField!(u.id, u.value, key, now!.version), this.deps.sleep));
      if (r) mine.at = { version: r.version, value: r.value };
      say(r ? { kind: "detailBack" } : { kind: "fieldGone" });
      return put(r);
    }, undefined, { silent: true, way: "field", dropped: () => (mine.at = fieldAt(seen)), failed: (error) => ((this.usedUndo = null), { kind: "fieldUndoFail", error, undo: u }) })
      .catch(() => {})
      .finally(() => {
        if (this.filling.get(u.id) === mine) this.filling.delete(u.id);
      });
  }
  /** op templates.cards.create — รอการแก้ที่ค้างคิวลงก่อน (แม่แบบได้ของล่าสุด) · โยน error ให้แผ่น */
  async saveTemplate(name: string, key: string): Promise<void> {
    const { api } = this.deps;
    if (!this.data?.can.template) return;
    await this.write("template", (b) => b, async () => void (await sendKeyed(() => api.saveTemplate!(name, key), this.deps.sleep)), undefined, { silent: true, quiet: true, way: "template" }).catch((e) => {
      this.tplNo = e;
      throw e;
    });
    if (this.alive) this.deps.onNotice({ kind: "templated", name });
  }
  /** กากบาทของแถว "ช่องไม่มีบนการ์ดนี้แล้ว" */
  dropLost(id: string): void {
    this.notes.lost = this.notes.lost.filter((x) => x.id !== id);
    this.emit();
  }
  /** ย้อนได้เมื่อเซิร์ฟเวอร์บอกว่าอะไรเปลี่ยนจริง (รุ่นก่อนไม่บอก = ไม่มีแถบ เหมือนเดิม) · ย้อน = กลับด้านเฉพาะส่วนนั้น ของที่คนอื่นแก้ระหว่างนั้นอยู่ครบ */
  private offerBack(kind: "peopleChanged" | "labelsSaved", r: SetResult, back: (add: string[], remove: string[]) => CardUndo, quiet: boolean): void {
    if (quiet || !this.alive || !r?.added || !r.removed || !(r.added.length || r.removed.length)) return;
    const n: CardNotice = { kind, undo: back(r.removed, r.added) };
    if (this.held) this.nextBar = n;
    else this.deps.onNotice(n);
  }
  private showNext(): void {
    const n = this.nextBar;
    this.nextBar = null;
    if (n && this.alive) this.deps.onNotice(n);
  }
  /** `was` = คนที่แสดงตอนเลือก — ส่งเฉพาะที่ต่างกัน วางบนค่าล่าสุด */
  setPeople(next: Person[], was: Person[] = this.data?.card.people ?? [], quiet = false): void {
    const now = this.data?.card;
    const has = (l: Person[], p: Person) => l.some((x) => x.userId === p.userId);
    const add = next.filter((p) => !has(was, p));
    const remove = was.filter((p) => !has(next, p));
    const change = (l: Person[]) => [...l.filter((p) => !has(remove, p)), ...add.filter((p) => !has(l, p))];
    if (!now || !this.data?.can.people || !(remove.some((p) => has(now.people, p)) || add.some((p) => !has(now.people, p)))) return;
    const ids = (l: Person[]) => l.map((p) => p.userId);
    const key = this.deps.newKey();
    this.go("edit", onCard((k) => ({ ...k, people: change(k.people) })), async () => {
      const body: SetChange = { all: ids(change(this.base?.card.people ?? now.people)), add: ids(add), remove: ids(remove) };
      const r = await sendKeyed(() => this.deps.api.setPeople(body, key), this.deps.sleep);
      this.checkSet(r, body.all);
      const known = [...now.people, ...was, ...next];
      const pick = (l: string[]) => l.flatMap((id) => known.find((p) => p.userId === id) ?? []);
      this.offerBack("peopleChanged", r, (add, remove) => ({ kind: "people", add: pick(add), remove: pick(remove) }), quiet);
    });
  }
  /** เหมือน setPeople · การ์ดคืนแค่ชื่อป้าย ⇒ ป้ายที่ผู้ใช้ไม่ได้แตะแต่ไม่รู้ id = ไม่ส่งเลย (ส่งไปป้ายนั้นจะหลุด) */
  setLabels(next: Tag[], was?: Tag[], quiet = false): void {
    const now = this.data?.card;
    if (!now || blindMirror(now)) return;
    for (const l of [...(was ?? []), ...next]) this.tags.set(l.name, l.id);
    const names = next.map((l) => l.name);
    const seen = was?.map((l) => l.name) ?? now.labels;
    const add = names.filter((n) => !seen.includes(n));
    const remove = seen.filter((n) => !names.includes(n));
    const change = (l: string[]) => [...l.filter((n) => !remove.includes(n)), ...add.filter((n) => !l.includes(n))];
    if (!(remove.some((n) => now.labels.includes(n)) || add.some((n) => !now.labels.includes(n)))) return;
    if (change(now.labels).some((n) => !this.tags.has(n))) {
      this.deps.onNotice({ kind: "labelsChanged" });
      void this.load(true);
      return;
    }
    const ids = (l: string[]) => l.flatMap((n) => this.tags.get(n) ?? []);
    const key = this.deps.newKey();
    this.go("label", onCard((k) => ({ ...k, labels: change(k.labels) })), async () => {
      const all = change(this.base?.card.labels ?? now.labels);
      if (all.some((n) => !this.tags.has(n))) throw new Dropped();
      const body: SetChange = { all: ids(all), add: ids(add), remove: ids(remove) };
      const r = await sendKeyed(() => this.deps.api.setLabels(body, key), this.deps.sleep);
      this.checkSet(r, body.all);
      const byId = new Map([...this.tags].map(([name, id]) => [id, name]));
      const pick = (l: string[]) => l.flatMap((id) => (byId.has(id) ? [{ id, name: byId.get(id)! }] : []));
      this.offerBack("labelsSaved", r, (add, remove) => ({ kind: "labels", add: pick(add), remove: pick(remove) }), quiet);
    });
  }

  // ───────── ย้าย / ทำเสร็จ ─────────
  private relocate(toColumnId: string, index: number, notice: (undo: CardUndo) => CardNotice): Origin | null {
    const d = this.data;
    if (!d?.can.move) return null;
    const id = d.card.id;
    const at = this.now();
    const from = locate(d.columns, id);
    const res = applyMove(d.columns, id, toColumnId, index, at);
    if (!from || !res) return null;
    const { columnId, index: i, nextId, prevId } = from;
    const origin: Origin = { columnId, index: i, nextId, prevId };
    const op = { cardId: id, toColumnId, anchors: res.anchors, at };
    const done = !!d.columns.find((x) => x.id === toColumnId)?.isDoneColumn;
    const put = (anchors: Anchors): Apply => (b) => ({ ...b, columns: replayMove(b.columns, { ...op, anchors }), card: { ...b.card, columnId: toColumnId, completedAt: done ? (b.card.completedAt ?? at) : null } });
    const send = this.keyed((key) => this.deps.api.move(toColumnId, res.anchors, key));
    const back: CardUndo & { token?: string | null } = { kind: "move", origin, was: from.card.completedAt };
    const said = notice(back);
    this.deps.onNotice(said);
    this.go("move", put(res.anchors), async () => {
      const r = await send();
      back.token = r.undoToken ?? null;
      const atEnd = r.placedAt === "end" && !!(res.anchors.beforeCardId ?? res.anchors.afterCardId);
      if (atEnd) {
        this.stale = true;
        // ย้ายไปท้ายคอลัมน์อยู่แล้ว = ตรงที่ตั้งใจ · บอกเฉพาะตอนย้ายกลับที่เดิม
        if (said.kind === "undone" && this.alive) this.deps.onNotice({ kind: "placedEnd", col: d.columns.find((x) => x.id === toColumnId)?.name ?? "" });
      }
      return (b) => {
        const n = put(atEnd ? {} : res.anchors)(b);
        return { ...n, card: { ...n.card, completedAt: r.completedAt } };
      };
    });
    return origin;
  }
  /** op undo ของการย้าย — คืนวันที่เสร็จเดิมด้วย · ไม่มีรหัส (การย้ายล้ม) = ย้ายกลับเอง */
  private moveBack(u: { origin: Origin; token?: string | null }, was: string | null): void {
    const d = this.data!;
    const id = d.card.id;
    const at = this.now();
    const { columnId } = u.origin;
    const res = applyMove(d.columns, id, columnId, indexOfOrigin(d.columns, id, u.origin), at);
    if (!res) return;
    const put: Apply = (b) => ({ ...b, columns: replayMove(b.columns, { cardId: id, toColumnId: columnId, anchors: res.anchors, at }), card: { ...b.card, columnId, completedAt: was } });
    const key = this.deps.newKey();
    this.deps.onNotice({ kind: "undone" });
    this.go("move", put, async () => {
      this.stale = true; // ลำดับจริงมาจากเซิร์ฟเวอร์
      if (u.token) return void (await sendKeyed(() => this.deps.api.undoToken!(u.token!, key), this.deps.sleep));
      const r = await sendKeyed(() => this.deps.api.move(columnId, res.anchors, key), this.deps.sleep);
      return (b) => {
        const n = put(b);
        return { ...n, card: { ...n.card, completedAt: r.completedAt } };
      };
    });
  }
  /** op cards.move — ไปท้ายคอลัมน์ */
  move(toColumnId: string): void {
    const d = this.data;
    const col = d?.columns.find((x) => x.id === toColumnId);
    if (!d || !col || toColumnId === d.card.columnId) return;
    this.before = null;
    this.relocate(toColumnId, col.cards.length, (undo) => ({ kind: "moved", col: col.name, undo }));
  }
  /** วงกลมหน้าชื่อ · op cards.complete · กดซ้ำ = กลับที่เดิม (cards.move) · เสร็จมาก่อนเปิดจอ = cards.reopen · "pick" = ไม่รู้ที่เดิม ให้จอเปิดแผ่นเลือกคอลัมน์ */
  toggleDone(): "ok" | "pick" {
    const d = this.data;
    if (!d || !(d.card.completedAt ? d.can.move : d.can.complete)) return "ok";
    if (d.card.completedAt) {
      const o = this.before;
      if (!o || !d.columns.some((x) => x.id === o.columnId)) return this.reopen() ? "ok" : "pick";
      this.before = null;
      this.relocate(o.columnId, indexOfOrigin(d.columns, d.card.id, o), () => ({ kind: "undone" }));
      return "ok";
    }
    const to = d.columns.find((x) => x.isDoneColumn);
    const from = locate(d.columns, d.card.id);
    if (!to) this.deps.onNotice({ kind: "noDoneColumn" });
    if (!to || !from) return "ok";
    const at = this.now();
    const op = { cardId: d.card.id, toColumnId: to.id, anchors: {}, at };
    const origin: Origin = { columnId: from.columnId, index: from.index, nextId: from.nextId, prevId: from.prevId };
    this.before = from.columnId === to.id ? null : origin;
    const send = this.keyed((key) => this.deps.api.complete(key));
    this.deps.onNotice({ kind: "completed", undo: { kind: "move", origin } });
    void this.write("move", (b) => ({ ...b, columns: replayMove(b.columns, op), card: { ...b.card, columnId: to.id, completedAt: at } }), async () => void (await send())).catch(() => {});
    return "ok";
  }
  /** op cards.reopen — เซิร์ฟเวอร์รู้คอลัมน์เดิมจากประวัติ · false = รู้แล้วว่าไม่มีคำสั่งนี้ */
  private reopen(): boolean {
    const d = this.data;
    const { api } = this.deps;
    if (!d || !api.reopen || this.noReopen) return false;
    const send = this.keyed((key) => api.reopen!(key));
    const from = locate(d.columns, d.card.id);
    const origin: Origin = from ? { columnId: from.columnId, index: from.index, nextId: from.nextId, prevId: from.prevId } : { columnId: d.card.columnId, index: 0, nextId: null, prevId: null };
    this.go("move", onCard((k) => ({ ...k, completedAt: null })), async () => {
      const r = await send();
      if (!r) {
        this.noReopen = true;
        if (this.alive) this.deps.onNotice({ kind: "pickColumn" });
        return (b) => b;
      }
      this.stale = true; // ลำดับจริงในคอลัมน์มาจากเซิร์ฟเวอร์
      if (this.alive) this.deps.onNotice({ kind: "moved", col: r.columnName, undo: { kind: "move", origin } });
      const op = { cardId: d.card.id, toColumnId: r.columnId, anchors: {}, at: this.now() };
      return (b) => ({ ...b, columns: replayMove(b.columns, op), card: { ...b.card, columnId: r.columnId, completedAt: null } });
    });
    return true;
  }

  // ───────── คลัง ─────────
  /** op cards.archive */
  archive(): void {
    const send = this.keyed((key) => this.deps.api.archive(key));
    this.go("archive", onCard((k) => ({ ...k, archived: true })), async () => void (await send()));
  }
  /** op cards.restore — ใช้แทนรหัสเลิกทำ (ไม่หมดอายุ) */
  restore(): void {
    if (!this.data?.can.restore) return;
    const send = this.keyed((key) => this.deps.api.restore(key));
    this.deps.onNotice({ kind: "restored" });
    void this.write("archive", onCard((k) => ({ ...k, archived: false })), async () => {
      await send();
      this.stale = true; // การ์ดกลับไปท้ายคอลัมน์ — ลำดับจริงมาจากเซิร์ฟเวอร์
    }).catch(() => {});
  }

  // ───────── สำเนา / ติดตาม ─────────
  /** op cards.duplicate — กดซ้ำระหว่างรอผล = ใบเดียว */
  duplicate(): void {
    const api = this.deps.api;
    if (!this.data?.can.copy || !api.duplicate || this.copying) return;
    this.copying = true;
    const send = this.keyed((key) => api.duplicate!(key));
    void this.write("copy", (b) => b, async () => {
      const made = await send();
      this.stale = true; // ใบถัดไปในคอลัมน์เปลี่ยน — ลำดับจริงมาจากเซิร์ฟเวอร์
      if (this.alive) this.deps.onNotice({ kind: "copied", ...(this.data?.can.archive ? { undo: { kind: "copy", id: made.id } } : {}) });
    })
      .catch(() => {})
      .finally(() => (this.copying = false));
  }
  /** op cards.moveToBoard — แผ่นค้างจนรู้ผล · โยน error ให้แผ่นแสดง · หลังย้ายจอนี้เป็นการ์ดบนบอร์ดใหม่ */
  async moveToBoard(to: { boardId: string; column: { id: string; name: string; isDoneColumn: boolean } }, key: string): Promise<void> {
    const api = this.deps.api;
    const here = this.data?.card.boardId;
    if (!this.data?.can.toBoard || !api.toBoard || !here) return;
    const from = this.movedFrom.get(key) ?? here;
    this.movedFrom.set(key, from);
    await this.write("toBoard", (b) => b, async () => {
      const r = await sendKeyed(() => api.toBoard!(to.boardId, to.column.id, key), this.deps.sleep).catch((e) => {
        if (unanswered(e)) this.deps.onWritten(from); // อาจย้ายไปแล้ว — บอร์ดข้างหลังต้องดูของจริง
        throw e;
      });
      if (from !== here) this.deps.onWritten(from);
      this.before = null;
      this.stale = true; // คอลัมน์ ป้าย เลขการ์ด สิทธิ์ เป็นของบอร์ดใหม่ — โหลดของจริง
      this.deps.onWritten(r.boardId);
      if (this.alive) this.deps.onNotice({ kind: "movedBoard", board: r.boardName, news: movedNews(r), ...(r.undoToken && api.undoToken ? { undo: { kind: "board", token: r.undoToken, from } } : {}) });
      return (b) => {
        const me = { id: b.card.id, title: b.card.title, dueAt: b.card.dueAt, completedAt: r.completedAt, labels: b.card.labels, assigneeUserId: null };
        return { ...b, card: { ...b.card, boardId: r.boardId, boardName: r.boardName, columnId: r.columnId, completedAt: r.completedAt }, columns: [{ ...to.column, id: r.columnId, cards: [me] }] };
      };
    });
  }
  /** op undo ของการย้ายข้ามบอร์ด · 409 state_conflict = ย้อนไม่ได้ เหตุอยู่ในข้อความ · 409 idempotency_* = ไม่รู้ผล เป็นข้อผิดพลาดปกติ */
  private boardBack(u: { token: string; from: string }): void {
    const send = this.keyed((key) => this.deps.api.undoToken!(u.token, key));
    void this.write("toBoard", (b) => b, async () => {
      this.stale = true;
      try {
        await send();
      } catch (e) {
        if (statusOf(e) !== 409 || codeOf(e) !== "state_conflict") throw e;
        if (this.alive) this.deps.onNotice({ kind: "boardStays", error: e });
        return;
      }
      this.deps.onWritten(u.from);
      if (this.alive) this.deps.onNotice({ kind: "undone" });
    }).catch(() => {});
  }
  /** op cards.watch / cards.unwatch — ของตัวเอง ผู้ดูก็ทำได้ */
  watch(on: boolean): void {
    const api = this.deps.api;
    if (!this.data?.can.watch || this.data.card.watching === on) return;
    const send = this.keyed((key) => api.watch!(on, key));
    this.deps.onNotice({ kind: "watching", on });
    void this.write("watch", onCard((k) => ({ ...k, watching: on })), async () => void (await send()), undefined, { silent: true }).catch(() => {});
  }

  // ───────── ขั้นตอนงาน ─────────
  /** op checklist-items.create · `checklistId` null = ยังไม่มีเช็กลิสต์ ⇒ สร้างชุดแรกก่อน (checklists.create) */
  addStep(checklistId: string | null, text: string, firstTitle: string, again?: KeptStep): void {
    const t = text.trim();
    if (!t) return;
    const id = `tmp-${++this.tmp}`;
    const step: Step = { id, text: t, done: false };
    const lists = this.data?.card.checklists ?? [];
    const known = (lists.find((l) => l.id === checklistId) ?? lists[0])?.id ?? null;
    const key = again?.key ?? this.deps.newKey();
    const listKey = again?.listKey ?? this.deps.newKey();
    const keep = (e: unknown) => {
      const at = known && this.real.get(known);
      const same = e !== null && sameKey(e);
      const next = same ? key : this.deps.newKey();
      this.notes.steps = [...this.notes.steps, { id: `kept-${next}`, text: t, listId: known?.startsWith("tmp-") ? (at ?? null) : known, key: next, listKey: same ? listKey : this.deps.newKey() }];
    };
    if (!this.data?.can.steps) {
      keep(null);
      this.emit();
      return this.kept();
    }
    const list = known ?? `tmp-l${this.tmp}`;
    const put = (listId: string, s: Step | null): Apply => onCard((k) => {
      // ชุดที่เพิ่งสร้างอาจได้ id จริงไปแล้วระหว่างที่ข้อถัดไปยังรอคิว
      const same = (l: Checklist) => l.id === listId || l.id === this.real.get(listId);
      const has = k.checklists.some(same) ? k.checklists : [...k.checklists, { id: listId, title: firstTitle, items: [] }];
      return { ...k, checklists: has.map((l) => (s && same(l) && !l.items.some((x) => x.id === s.id) ? { ...l, items: [...l.items, s] } : l)) };
    });
    this.go("edit", put(list, step), async () => {
      const listId = known ? this.idOf(known) : (await sendKeyed(() => this.deps.api.addChecklist(firstTitle, listKey), this.deps.sleep)).id;
      this.real.set(list, listId);
      if (!known && this.base) this.base = put(listId, null)(this.base); // ข้อล้มทีหลัง ชุดนี้ก็มีอยู่จริงแล้ว — ห้ามสร้างซ้ำ
      const made = await sendKeyed(() => this.deps.api.addStep(listId, t, key), this.deps.sleep);
      this.real.set(id, made.id);
      return put(listId, { ...step, id: made.id });
    }, { silent: true, keep });
  }
  /** แตะขั้นตอนที่ยังไม่ได้บันทึก = ส่งอีกครั้ง */
  retryStep(id: string, firstTitle: string): void {
    const x = this.notes.steps.find((s) => s.id === id);
    if (!x || !this.data?.can.steps) return;
    this.notes.steps = this.notes.steps.filter((s) => s !== x);
    this.addStep(x.listId, x.text, firstTitle, x);
  }
  /** id ที่เซิร์ฟเวอร์รู้จัก · ข้อที่เพิ่มไม่สำเร็จ = เลิกคำสั่งที่ตามมา */
  private idOf(id: string): string {
    const r = this.real.get(id) ?? id;
    if (r.startsWith("tmp-")) throw new Dropped();
    return r;
  }
  private isStep(id: string): (s: Step) => boolean {
    return (s) => s.id === id || s.id === this.real.get(id);
  }
  /** op checklist-items.update */
  tick(stepId: string, done: boolean): void {
    if (!this.data?.can.steps) return;
    const key = this.deps.newKey();
    const me = this.isStep(stepId);
    this.go("edit", onSteps((l) => l.map((s) => (me(s) ? { ...s, done } : s))), async () => {
      const real = this.idOf(stepId);
      await sendKeyed(() => this.deps.api.tickStep(real, done, key), this.deps.sleep);
    }, { silent: true });
  }
  /** op checklist-items.delete — ยังไม่ส่งจนกว่า `flush` */
  removeStep(stepId: string): void {
    if (!this.data?.can.steps) return;
    this.flush();
    const me = this.isStep(stepId);
    const op: Op = { silent: true, apply: onSteps((l) => l.filter((s) => !me(s))) };
    this.held = { id: stepId, op };
    this.ops.push(op);
    this.emit();
    this.deps.onNotice({ kind: "stepGone", undo: { kind: "step", id: stepId } });
  }
  /** แถบย้อนกลับหายแล้ว/ออกจากจอ ⇒ ลบจริง · true = มีของที่เพิ่งส่ง (แถบย้อนกลับใช้ไม่ได้แล้ว ต้องปิด) */
  flush(): boolean {
    const h = this.held;
    if (!h) return false;
    this.held = null;
    const key = this.deps.newKey();
    void this.write("edit", h.op.apply, async () => {
      const real = this.idOf(h.id);
      await sendKeyed(() => this.deps.api.dropStep(real, key), this.deps.sleep);
    }, h.op).catch(() => {});
    this.showNext();
    return true;
  }

  // ───────── ความเห็น ─────────
  /** op comments.create — โยน error เพื่อให้ช่องพิมพ์คืนข้อความ (แถบบอกเหตุไปแล้ว) */
  async comment(body: string, name: string, key: string): Promise<void> {
    if (!this.data?.can.comment) return;
    const row: CardComment = { id: `tmp-${++this.tmp}`, name, body, at: this.now(), by: "person", ...(this.deps.me ? { userId: this.deps.me } : {}) };
    const put = (c: CardComment): Apply => onCard((k) => ({ ...k, comments: k.comments.some((x) => x.id === c.id) ? k.comments : [...k.comments, c] }));
    await this.write("comment", put(row), async () => {
      const r = await sendKeyed(() => this.deps.api.comment(body, key), this.deps.sleep);
      return put({ ...row, id: r.id, at: r.createdAt ?? row.at });
    }, undefined, { silent: true });
    if (this.alive) this.deps.onNotice({ kind: "commented" });
  }
  /** op comments.update — ขึ้นจอทันที · โยน error ให้ช่องแก้เอาข้อความกลับมา (แถบบอกเหตุไปแล้ว) · GoneError = คนอื่นลบไปแล้ว */
  async editComment(id: string, body: string, key: string): Promise<void> {
    const row = this.data?.card.comments.find((x) => x.id === id);
    if (this.data && !row) {
      this.deps.onNotice({ kind: "commentGone", kept: true });
      throw new GoneError();
    }
    if (!row?.may?.edit) {
      if (this.alive && !row?.busy) this.deps.onNotice(this.data?.shelved ? { kind: "shelved" } : { kind: "denied", what: "comment" });
      throw new Dropped();
    }
    const set = (p: Partial<CardComment>): Apply => onCard((k) => ({ ...k, comments: k.comments.map((x) => (x.id === id ? { ...x, ...p } : x)) }));
    let gone = false;
    await this.write("comment", set({ body, edited: true, busy: true }), async () => {
      const r = await this.orGone(() => sendKeyed(() => this.deps.api.editComment!(id, body, key), this.deps.sleep));
      gone = r === null;
      return r ? set({ body: r.body, ...(r.edited ? { edited: true as const } : {}), busy: undefined }) : onCard((k) => ({ ...k, comments: k.comments.filter((x) => x.id !== id) }));
    }, undefined, { silent: true, one: id, way: "editComment" });
    if (!gone) return;
    if (this.alive) this.deps.onNotice({ kind: "commentGone", kept: true });
    throw new GoneError();
  }
  /** op comments.delete — กู้คืนไม่ได้ (จอถามยืนยันแล้ว) · หายจากจอทันที ล้มแล้วกลับมา */
  dropComment(id: string): void {
    if (!this.data?.card.comments.find((x) => x.id === id)?.may?.drop) return;
    const send = this.keyed((key) => this.deps.api.dropComment!(id, key));
    this.dropOne("comment", id, onCard((k) => ({ ...k, comments: k.comments.filter((x) => x.id !== id) })), send, "dropComment", "commentGone");
  }
  /** op attachments.delete — กู้คืนไม่ได้ (จอถามยืนยันแล้ว) */
  dropFile(id: string): void {
    if (!this.data?.can.dropFile || !this.data.card.files.some((x) => x.id === id)) return;
    const send = this.keyed((key) => this.deps.api.dropFile!(id, key));
    this.dropOne("attach", id, onCard((k) => ({ ...k, files: k.files.filter((x) => x.id !== id) })), send, "dropFile", "fileGone");
  }
  private dropOne(group: CardGroup, id: string, apply: Apply, send: () => Promise<unknown>, way: Way, kind: "commentGone" | "fileGone"): void {
    void this.write(group, apply, async () => {
      const r = await this.orGone(send);
      if (this.alive) this.deps.onNotice({ kind, ...(r === null ? {} : { mine: true }) });
    }, undefined, { silent: true, one: way === "dropComment" ? id : undefined, way }).catch(() => {});
  }
  /** null = ไม่มีแล้ว (มีคนลบไปก่อน) ⇒ เอาออกจากจอ แล้วโหลดใหม่ดูของจริง (อาจเป็นทั้งการ์ดที่หาย) */
  private async orGone<T>(send: () => Promise<T>): Promise<T | null> {
    try {
      return (await send()) ?? ({} as T);
    } catch (e) {
      if (statusOf(e) !== 404 || isUnknownOp(e)) throw e;
      this.stale = true;
      return null;
    }
  }

  // ───────── ไฟล์แนบ ─────────
  //   ไม่อยู่ในคิวคำสั่งของการ์ด: ไฟล์ใหญ่บนเน็ตช้าใช้เวลาเป็นนาที ห้ามขวางการติ๊ก/ความเห็น · รายการอยู่ใน `notes` ⇒ ปิดจอแล้วส่งต่อจนจบ กลับมาเปิดยังเห็น
  /** op attachments.create ทีละไฟล์ · ขนาด/ชนิด/จำนวนไม่ผ่าน = ไม่ส่งเลย บอกเหตุ */
  attach(list: Picked[]): void {
    if (!list.length) return;
    if (!this.data?.can.attach) {
      if (this.alive) this.deps.onNotice(this.data?.shelved ? { kind: "shelved" } : { kind: "denied", what: "attach" });
      return;
    }
    const { ok, no } = sortPicked(list, this.room());
    const ups = ok.map((file): Upload => ({ id: `up-${this.deps.newKey()}`, file, key: this.deps.newKey(), busy: true, error: null, still: this.deps.api.still?.() }));
    this.notes.uploads = [...this.notes.uploads, ...ups];
    this.emit();
    if (no.length) this.deps.onNotice({ kind: "fileNo", name: no[0]!.name, why: no[0]!.why, n: no.length });
    for (const u of ups) this.sendFile(u);
  }
  /** แนบได้อีกกี่ไฟล์ (ที่ล้มค้างอยู่ก็นับ — กดลองใหม่ได้ทุกเมื่อ) */
  room(): number {
    return Math.max(0, FILES_PER_CARD - (this.data?.card.files.length ?? 0) - this.notes.uploads.length);
  }
  /** ลองใหม่ด้วยไฟล์เดิม */
  retryFile(id: string): void {
    const u = this.notes.uploads.find((x) => x.id === id);
    if (!u || u.busy || !this.data?.can.attach) return;
    this.sendFile(this.putUpload({ ...u, busy: true, error: null, still: this.deps.api.still?.() }));
  }
  /** กากบาทของแถวที่ล้ม */
  forgetFile(id: string): void {
    this.notes.uploads = this.notes.uploads.filter((x) => x.id !== id || x.busy);
    this.emit();
  }
  private putUpload(u: Upload): Upload {
    this.notes.uploads = this.notes.uploads.map((x) => (x.id === u.id ? u : x));
    this.emit();
    return u;
  }
  private sendFile(u: Upload): void {
    const title = this.base?.card.title ?? "";
    const { notes } = this;
    notes.line = notes.line.then(async () => {
      try {
        const file = await sendKeyed(() => this.deps.api.attach!(u.file, u.key, u.still), this.deps.sleep);
        notes.uploads = notes.uploads.filter((x) => x.id !== u.id);
        notes.heard?.(file, null, u.file.name);
      } catch (e) {
        notes.uploads = notes.uploads.map((x) => (x.id === u.id ? { ...u, busy: false, error: e, key: sameKey(e) ? u.key : this.deps.newKey() } : x));
        if (notes.heard) notes.heard(null, e, u.file.name);
        else this.deps.onLateFail?.(title);
      }
    });
  }
  /** รู้ผลของไฟล์ (จอไหนเริ่มส่งก็ได้) · สำเร็จ = ลงของจริงทันที และผลโหลดที่อ่านก่อนหน้านี้ใช้ไม่ได้ (`writes`) */
  private heard = (file: CardFile | null, e: unknown, name: string): void => {
    if (file) {
      this.writes++;
      if (this.base) this.base = onCard((k) => (k.files.some((x) => x.id === file.id) ? k : { ...k, files: [...k.files, file] }))(this.base);
      return this.emit();
    }
    if (isUnknownOp(e)) this.noWay.add("attach");
    if (statusOf(e) === 403) this.deny("attach", e);
    else this.deps.onNotice({ kind: "fileFail", name });
    this.emit();
    // การ์ด/บอร์ดหาย · บอร์ดถูกเก็บ · สิทธิ์เปลี่ยน ⇒ ดูของจริง (มีคำสั่งค้างอยู่ = โหลดหลังส่งครบ)
    if (statusOf(e) === 403 || statusOf(e) === 404 || clashed(e)) void this.load(true);
  };

  /** ปุ่ม "ย้อนกลับ" บนแถบ — กดซ้ำก่อนจอวาดใหม่ไม่ทำสองครั้ง */
  undo(u: CardUndo): void {
    if (this.usedUndo === u) return;
    this.usedUndo = u;
    if (u.kind === "step") {
      if (this.held?.id !== u.id) return this.deps.onNotice({ kind: "undoGone", step: true });
      const { op } = this.held;
      this.held = null;
      this.ops = this.ops.filter((x) => x !== op);
      this.emit();
      this.showNext();
      return;
    }
    const d = this.data;
    if (u.kind === "board") return this.boardBack(u);
    if (u.kind === "people") {
      if (!d?.can.people) return;
      const { people } = d.card;
      this.deps.onNotice({ kind: "detailBack" });
      return this.setPeople([...people.filter((p) => !u.remove.some((x) => x.userId === p.userId)), ...u.add.filter((x) => !people.some((p) => p.userId === x.userId))], people, true);
    }
    if (u.kind === "labels") {
      if (!d?.can.label) return;
      const cur = d.card.labels.flatMap((name) => (this.tags.has(name) ? [{ id: this.tags.get(name)!, name }] : []));
      if (cur.length !== d.card.labels.length) return this.deps.onNotice({ kind: "undoGone" }); // มีป้ายที่ไม่รู้ id — ส่งไปป้ายนั้นอาจหลุด
      this.deps.onNotice({ kind: "detailBack" });
      return this.setLabels([...cur.filter((l) => !u.remove.some((x) => x.name === l.name)), ...u.add.filter((x) => !cur.some((l) => l.name === x.name))], undefined, true);
    }
    if (u.kind === "field") {
      if (!d?.can.fields || d.card.fields?.find((x) => x.id === u.id)?.value !== null) return this.deps.onNotice({ kind: "fieldUndoGone", name: u.name });
      return this.unclear(u);
    }
    if (u.kind === "copy") {
      if (!d?.can.archive) return;
      const send = this.keyed((key) => this.deps.api.dropCopy!(u.id, key));
      this.deps.onNotice({ kind: "copyGone" });
      void this.write("archive", (b) => b, async () => {
        await send();
        this.stale = true;
      }).catch(() => {});
      return;
    }
    if (u.kind === "detail") {
      // เทียบแบบที่เซิร์ฟเวอร์เก็บ (โหลดใหม่แล้วช่องว่างซ้ำหายไป ไม่ใช่มีคนแก้)
      if (!d?.can.edit || toStored(d.card.text) !== toStored(u.saved)) return this.deps.onNotice({ kind: "undoGone", detail: true });
      this.deps.onNotice({ kind: "detailBack", detail: true });
      return this.setDetail(u.back, u.saved);
    }
    if (!d?.can.move) return;
    this.before = null;
    if (this.base?.sets && this.deps.api.undoToken && u.was !== undefined && u.origin.columnId !== d.card.columnId && d.columns.some((x) => x.id === u.origin.columnId)) return this.moveBack(u, u.was);
    const ok = d.columns.some((x) => x.id === u.origin.columnId) && this.relocate(u.origin.columnId, indexOfOrigin(d.columns, d.card.id, u.origin), () => ({ kind: "undone" }));
    if (!ok) this.deps.onNotice({ kind: "undoGone" });
  }
}
