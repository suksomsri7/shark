// ข้อตกลงกลางของ Lekha AI (ขั้น 2ก) — สำเนาฝั่งเซิร์ฟเวอร์ · ความหมายและกติกา: ledger/native-plan/CONTRACT.md ข้อ 9
// ชนิดข้อมูล + ค่าคงที่ล้วน ห้าม import (ทะเบียนกลางต้องไม่รู้จักโมดูลธุรกิจ)
// 🔴 คู่แฝด: apps/mobile/src/lib/lekha/contract.ts (แอปกับเซิร์ฟเวอร์ใช้ alias `@/` คนละราก แชร์ไฟล์ไม่ได้) — แก้ต้องแก้ทั้งคู่ · ตรวจ: scripts/qc-lekha-ai-contract.mts
// ═══ เนื้อร่วม — ใต้บรรทัดนี้สองสำเนาต้องเหมือนกันทุกตัวอักษร (ข้อสอบ L2A-1) ═══

// ───────── ก1 ชิ้นบนจอ ─────────

/** ของที่เซิร์ฟเวอร์อ่านชื่อใหม่ด้วยสิทธิ์คนสั่งได้แล้ววันนี้ = `PAGE_ENTITY_TYPES` ของ page-context.ts ทุกตัว ลำดับเดียวกัน */
export const LEKHA_ENTITY_TYPES = ["ACCOUNT_DOC", "CRM_CONTACT", "CRM_DEAL", "KANBAN_CARD", "MEMBER", "BOOKING_APPT", "CHAT", "STAFF", "CAL_DAY"] as const;
/** จองชื่อไว้สำหรับขั้น 2ค — เซิร์ฟเวอร์ยังไม่รู้จัก (ส่งไปถูกตัดทิ้งเฉย ๆ) · ใส่ตัวอ่านแล้วย้ายขึ้นแถวบน */
export const LEKHA_PLANNED_TYPES = ["KANBAN_BOARD", "KANBAN_COLUMN", "KANBAN_CHECKLIST", "KANBAN_CHECKLIST_ITEM", "CRM_COMPANY"] as const;
/** ปุ่ม/ส่วนของจอที่ไม่ใช่ข้อมูลร้าน: id = testID คงที่ · ใช้อธิบายและเน้นในเครื่องเท่านั้น ห้ามส่งให้เซิร์ฟเวอร์ */
export const LEKHA_UI_TYPE = "UI";

export type LekhaEntityType = (typeof LEKHA_ENTITY_TYPES)[number] | (typeof LEKHA_PLANNED_TYPES)[number];
export type LekhaEntityRef = { type: LekhaEntityType; id: string };

/** ชิ้นที่จอลงทะเบียน · ชิ้นเดียวกัน = type + id + field เดียวกัน */
export type LekhaPiece = {
  type: LekhaEntityType | typeof LEKHA_UI_TYPE;
  /** รหัสจริงจากฐาน — ห้ามใช้ลำดับ */
  id: string;
  /** ชื่อที่จอแสดงอยู่ (ใช้ในเครื่องเท่านั้น ไม่ส่งให้เซิร์ฟเวอร์) */
  label: string;
  /** ของที่ชิ้นนี้อยู่ข้างใน เช่น ข้อย่อย → การ์ด */
  parent?: LekhaEntityRef;
  /** ช่องหนึ่งของของชิ้นนั้น เช่น "dueAt" ของการ์ด (ชื่อช่องของคำสั่งในทะเบียน) */
  field?: string;
};
/** กรอบบนจอ (หน่วย dp นับจากมุมซ้ายบนของหน้าต่างแอป) */
export type LekhaFrame = { x: number; y: number; width: number; height: number };
/** วัดกรอบตอนเข้าโหมดเลือกเท่านั้น */
export type LekhaPieceOnScreen = LekhaPiece & { frame: LekhaFrame };

/** สิ่งที่แอปส่งให้เซิร์ฟเวอร์ต่อหนึ่งชิ้น — ไม่มีชื่อ เซิร์ฟเวอร์อ่านเองด้วยสิทธิ์คนสั่ง */
export type LekhaFocus = LekhaEntityRef & { parent?: LekhaEntityRef; field?: string };
export const LEKHA_FOCUS_MAX = 20;

// ───────── ก2 การ์ดสรุป ─────────

/** ข้อความทุกช่องจัดรูปและปิดข้อมูลส่วนบุคคลตามสิทธิ์มาแล้ว — ตัววาดแสดงตามที่ได้ ไม่คิดยอดเอง */
export type LekhaCardFact = {
  label: string;
  text: string;
  /** แก้ในการ์ดได้ = เรียกคำสั่งเดิมในทะเบียนนี้ · ไม่มี = อ่านอย่างเดียว */
  edit?: { module: string; op: string; field: string };
};
export type LekhaSummaryCard = {
  entity: LekhaEntityRef;
  systemId: string | null;
  title: string;
  subtitle?: string;
  status?: { text: string; tone: "neutral" | "good" | "danger" };
  facts: LekhaCardFact[];
};
export const LEKHA_CARD_FACTS_MAX = 3;
/** ผลของตัวดึงการ์ด · GONE = ไม่พบหรือไม่มีสิทธิ์ (ไม่บอกว่าอย่างไหน) */
export type LekhaCardResult = { ok: true; card: LekhaSummaryCard } | { ok: false; reason: "GONE" | "OFFLINE" };

// ───────── ก3 ที่อยู่จอ ─────────

export type LekhaScreen = {
  /** ชนิดระบบ (SystemType) · null = ไม่ผูกระบบ */
  system: string | null;
  /** เส้นทาง expo-router ที่มีไฟล์จริง */
  pathname: `/${string}`;
  /** ชนิดของที่จอนี้เปิดตรงได้ · null = จอรวม */
  entity: LekhaEntityType | null;
  /** พารามิเตอร์ที่รับรหัสของ entity */
  param: string | null;
  /** พารามิเตอร์ที่รับรหัสระบบ */
  sys: string | null;
  /** พารามิเตอร์ที่ขาดแล้วจอพากลับหน้าแรกของระบบ (นอกจาก param) */
  needs: readonly string[];
};

const board = (pathname: `/${string}`, needsSys = false) =>
  ({ system: "KANBAN", pathname, entity: "KANBAN_BOARD", param: "boardId", sys: "sys", needs: needsSys ? ["sys"] : [] }) as const;

/** จอที่เปิดตรงได้จริงในแอปวันนี้ · บอร์ดงานครบทุกจอ · ระบบอื่นมีหน้าแรก + จอของข้อมูลหลัก ห้องเจ้าของเติมเอง */
export const LEKHA_SCREENS = {
  "kanban.home": { system: "KANBAN", pathname: "/kanban", entity: null, param: null, sys: "sys", needs: [] },
  "kanban.search": { system: "KANBAN", pathname: "/kanban/search", entity: null, param: null, sys: "sys", needs: [] },
  "kanban.overview": { system: "KANBAN", pathname: "/kanban/overview", entity: null, param: null, sys: "sys", needs: [] },
  "kanban.archived-boards": { system: "KANBAN", pathname: "/kanban/archived-boards", entity: null, param: null, sys: "sys", needs: [] },
  "kanban.reports": { system: "KANBAN", pathname: "/kanban/reports", entity: null, param: null, sys: "sys", needs: ["sys"] },
  "kanban.calendar-all": { system: "KANBAN", pathname: "/kanban/calendar/all", entity: null, param: null, sys: "sys", needs: ["sys"] },
  "kanban.board": board("/kanban/b/[boardId]"),
  "kanban.list": board("/kanban/list/[boardId]"),
  "kanban.calendar": board("/kanban/calendar/[boardId]"),
  "kanban.timeline": board("/kanban/timeline/[boardId]"),
  "kanban.summary": board("/kanban/summary/[boardId]"),
  "kanban.archive": board("/kanban/archive/[boardId]", true),
  "kanban.settings": board("/kanban/settings/[boardId]", true),
  "kanban.members": board("/kanban/members/[boardId]", true),
  "kanban.labels": board("/kanban/labels/[boardId]", true),
  "kanban.rules": board("/kanban/rules/[boardId]", true),
  "kanban.card": { system: "KANBAN", pathname: "/kanban/c/[cardId]", entity: "KANBAN_CARD", param: "cardId", sys: "sys", needs: [] },
  "crm.today": { system: "CRM", pathname: "/crm/n", entity: null, param: null, sys: "sys", needs: [] },
  "crm.deal": { system: "CRM", pathname: "/crm/n/d/[dealId]", entity: "CRM_DEAL", param: "dealId", sys: "sys", needs: [] },
  "crm.contact": { system: "CRM", pathname: "/crm/n/c/[contactId]", entity: "CRM_CONTACT", param: "contactId", sys: "sys", needs: [] },
  "crm.company": { system: "CRM", pathname: "/crm/n/co/[companyId]", entity: "CRM_COMPANY", param: "companyId", sys: "sys", needs: [] },
  "member.home": { system: "MEMBER", pathname: "/member", entity: null, param: null, sys: "sys", needs: [] },
  "member.detail": { system: "MEMBER", pathname: "/member/[customerId]", entity: "MEMBER", param: "customerId", sys: "sys", needs: [] },
  "customers.room": { system: "CHAT", pathname: "/customers/[id]", entity: "CHAT", param: "id", sys: "s", needs: [] },
  "team.person": { system: null, pathname: "/secretary/staff/[membershipId]", entity: "STAFF", param: "membershipId", sys: null, needs: [] },
  "calendar.day": { system: null, pathname: "/secretary/calendar", entity: "CAL_DAY", param: "day", sys: null, needs: [] },
} as const satisfies Record<string, LekhaScreen>;
export type LekhaScreenName = keyof typeof LEKHA_SCREENS;

/**
 * ชนิด → จอหลักของปุ่ม "ไปหน้า…"
 *   { via } = ไม่มีจอของตัวเอง ไปจอของ parent แล้วเลื่อนไป/เน้น (ก5) · "WEB" = ยังไม่มีจอในแอป เปิดหน้าเว็บ
 */
export const LEKHA_HOME_SCREEN = {
  ACCOUNT_DOC: "WEB",
  BOOKING_APPT: "WEB",
  CRM_CONTACT: "crm.contact",
  CRM_DEAL: "crm.deal",
  CRM_COMPANY: "crm.company",
  KANBAN_CARD: "kanban.card",
  KANBAN_BOARD: "kanban.board",
  KANBAN_COLUMN: { via: "KANBAN_BOARD" },
  KANBAN_CHECKLIST: { via: "KANBAN_CARD" },
  KANBAN_CHECKLIST_ITEM: { via: "KANBAN_CARD" },
  MEMBER: "member.detail",
  CHAT: "customers.room",
  STAFF: "team.person",
  CAL_DAY: "calendar.day",
} as const satisfies Record<LekhaEntityType, LekhaScreenName | "WEB" | { via: LekhaEntityType }>;

/** ที่อยู่หนึ่งแห่ง · ร้านบังคับเสมอ (รหัสอย่างเดียวบอกไม่ได้ว่าของร้านไหน) */
export type LekhaAddress =
  | { kind: "screen"; tenantId: string; screen: LekhaScreenName; id?: string; systemId?: string; /** เปิดแล้วเลื่อนไป/เน้นชิ้นนี้ */ focus?: LekhaFocus }
  | { kind: "web"; tenantId: string; /** ใต้ /app เท่านั้น */ path: `/app/${string}` };
/** ผลก่อนออกจากจอเดิม · ของหาไม่พบ/ไม่มีสิทธิ์ = จอปลายทางบอกเอง */
export type LekhaOpenResult = { ok: true } | { ok: false; reason: "NOT_MY_SHOP" | "SWITCH_FAILED" | "BAD_ADDRESS" };

/** จอที่เปิดอยู่ ส่งไปกับทุกคำสั่ง */
export type LekhaScreenContext = { screen: LekhaScreenName; systemId?: string; entity?: LekhaEntityRef };

// ───────── ก4 คู่มือของชิ้น ─────────

export type LekhaText = { th: string; en: string };
export type LekhaPieceGuide = { title: LekhaText; body: LekhaText };
/** ASK = ถามข้อมูล · DO = สั่งงาน (แสดงเมื่อเปิดขั้นสั่งงานแล้วเท่านั้น) */
export type LekhaSuggestion = { kind: "ASK" | "DO"; text: LekhaText };
export type LekhaScreenGuide = { about: LekhaText; suggestions: readonly [LekhaSuggestion, LekhaSuggestion, LekhaSuggestion] };
/** ไฟล์คู่มือของระบบหนึ่ง — อยู่ในตัวแอป ใช้ได้ตอนเน็ตหลุด · คีย์ชิ้น = ชนิด หรือ "UI:<testID>" */
export type LekhaGuide = {
  pieces: Partial<Record<LekhaEntityType | `${typeof LEKHA_UI_TYPE}:${string}`, LekhaPieceGuide>>;
  screens: Partial<Record<LekhaScreenName, LekhaScreenGuide>>;
};

// ───────── ก5 คำสั่งถึงจอ (รอบแรก: เลื่อนไป/เน้น เท่านั้น) ─────────

/** ห้ามเพิ่ม "เติมค่า" จนมีโหมดยังไม่บันทึก (ช่องของการ์ดบันทึกเองเมื่อออกจากช่อง) */
export const LEKHA_UI_COMMANDS = ["SCROLL_TO", "HIGHLIGHT"] as const;
export type LekhaUiCommand = { kind: (typeof LEKHA_UI_COMMANDS)[number]; target: Pick<LekhaPiece, "type" | "id" | "field"> };
export type LekhaUiResult = { ok: true } | { ok: false; reason: "NOT_ON_SCREEN" };

// ───────── สถานะ Lekha AI ต่อร้าน ─────────

/** ช่องเพิ่มในแถว `memberships[]` ของ GET /api/mobile/me · มีเฉพาะร้านที่เปิด ไม่มีช่อง/ค่าอื่น = ปิด · คนละตัวกับ features.ownAi */
export type LekhaMembershipFlag = { lekhaAi?: true };
