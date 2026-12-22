// ─────────────────────────────────────────────────────────────
// defs/ticket.ts — ค่าตั้งโดเมน «ticket» (ตั๋ว V2) (pure) · RUN TRIPS K1.1
// แหล่ง: ledger/TRIPS-DEFAULTS.md §3 (K1–K15) + ภาคผนวก X4 · ใบ ledger/trips-briefs/K1.1-current.md §3.3 + มติผู้คุม รอบ 2 ข้อ 6 · 13
//        สัญญา ledger/TRIPS-CORE-CONTRACT.md §E §N.3 (snapshot "ticket.order") · §E.5 ข้อ 8 (`_fallback` = พฤติกรรม MVP)
//
// ▸ คีย์ `ticket.<group>.<name>` · ชั้น "SHOP" = UNIT · ลำดับชั้นตามคอลัมน์ "ชั้น" ของ TRIPS-DEFAULTS ตรงตัว
// ▸ แม่แบบ DIVE_SHOP · DAY_TOUR · LIVEABOARD · ATTRACTION (version 1) — ค่าของ TD "ทุกแม่แบบ" · `_fallback` = MVP (ร้านที่ยังไม่เลือกแม่แบบ):
//   K2 0 · K4 {maxTimes:0, beforeMinutes:0} · K5 NO_REFUND · K11 ทุกช่อง null · K13 ปิดทุกชนิด · K1 10 นาที (มติ 2.6) · ที่เหลือ = TD (K14 365 · OQ-K6 ⚖️)
// ▸ sensitivity: tax = LEGAL · cancel/sell/agent = MONEY · pdpa = PRIVACY (เจ้าของเท่านั้น) · ป้าย K8 K9 ACCOUNTANT · K15 AUTHORITY (สคบ.)
// ▸ ไม่มีคำเตือนกฎหมาย (legal) ในโดเมนนี้ — WARN เท่านั้นตาม CC §E.5 · ตั๋วของสถานที่เองไม่อยู่ใต้ประกาศคืนเงินทัวร์ (TD §3 หมายเหตุ)
// ▸ K1.1 ใช้: K1 (ระยะถือ) · K2 (ปิดขาย) · K5 (cancelLadder) · K7 (taxKind) · X4 (เลขออเดอร์) — ที่เหลือลงทะเบียนให้จอ K1.2 และใบถัดไป
//
// 🔴 pure: import ได้เฉพาะ zod · ../registry · import type
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { defineSettings } from "../registry";
import type { ScopeKind, SettingDef, SettingSensitivity, SettingValueType, TableSpecTh, TemplateDef } from "../types";

const EDIT = "ticket.settings.edit";
const MONEY_EDIT = "ticket.settings.money";

const INT = (min: number, max: number) => z.number().int().min(min).max(max);
const BOOL = z.boolean();

const U = ["UNIT"] as const satisfies readonly ScopeKind[];
const U_P = ["UNIT", "PRODUCT"] as const satisfies readonly ScopeKind[];
const U_AT_A = ["UNIT", "AGENT_TIER", "AGENT"] as const satisfies readonly ScopeKind[];

/** ค่าต่อแม่แบบ: ค่าเดียวทุกแม่แบบ (TD "ทุกแม่แบบ") + `_fallback` (MVP · ไม่ระบุ = ค่าเดียวกัน) */
type Tpl = { v: unknown; fb?: unknown };
const all = (v: unknown, fb?: unknown): Tpl => (fb === undefined ? { v } : { v, fb });

const SENSITIVITY: Readonly<Record<string, SettingSensitivity>> = { tax: "LEGAL", cancel: "MONEY", sell: "MONEY", agent: "MONEY", pdpa: "PRIVACY" };

type RowInput = {
  key: string;
  type: SettingValueType;
  labelTh: string;
  helpTh?: string;
  schema: z.ZodType;
  chain: readonly ScopeKind[];
  d: Tpl;
  extra?: Partial<Pick<SettingDef, "enumLabelsTh" | "percentScale" | "reviewHint" | "reviewAuthorityTh" | "tableTh">>;
};

function row(x: RowInput): SettingDef {
  const group = x.key.split(".")[1];
  const sensitivity = SENSITIVITY[group];
  const v = x.d.v;
  return {
    key: x.key,
    domain: "ticket",
    group,
    type: x.type,
    schema: x.schema,
    defaults: { DIVE_SHOP: v, DAY_TOUR: v, LIVEABOARD: v, ATTRACTION: v, _fallback: x.d.fb === undefined ? v : x.d.fb },
    chain: x.chain,
    editPermission: sensitivity === "MONEY" ? MONEY_EDIT : EDIT,
    ...(sensitivity ? { sensitivity } : {}),
    ...(sensitivity === "PRIVACY" ? { ownerOnly: true } : {}),
    unitTypes: ["TICKET"],
    labelTh: x.labelTh,
    ...(x.helpTh ? { helpTh: x.helpTh } : {}),
    ...(x.extra ?? {}),
  };
}

// ─────────────────── รูปค่า ───────────────────
const TYPE_ROW = z
  .object({ code: z.string().regex(/^[A-Z][A-Z0-9_]{0,19}$/), labelTh: z.string().trim().min(1).max(60), ageFrom: INT(0, 120).optional(), ageTo: INT(0, 120).optional() })
  .strict();
const TYPES_SCHEMA = z.array(TYPE_ROW).min(1).max(20);
const TYPES_DEFAULT = [
  { code: "ADULT", labelTh: "ผู้ใหญ่" },
  { code: "CHILD", labelTh: "เด็ก", ageFrom: 4, ageTo: 11 },
  { code: "SENIOR", labelTh: "ผู้สูงอายุ", ageFrom: 60 },
];
const CHANGE_SCHEMA = z.object({ maxTimes: INT(0, 10), beforeMinutes: INT(0, 10_080) }).strict();
const BATCH_SCHEMA = z.object({ minQty: INT(1, 100_000), validityDays: INT(1, 3650) }).strict();
const PCT_OR_NULL = INT(0, 100).nullable();
const QUOTA_PCT_SCHEMA = z.object({ WEB: PCT_OR_NULL, COUNTER: PCT_OR_NULL, AGENT_PORTAL: PCT_OR_NULL, OTA: PCT_OR_NULL }).strict();
const QUOTA_PCT_NONE = { WEB: null, COUNTER: null, AGENT_PORTAL: null, OTA: null };
const MSG_SCHEMA = z.object({ confirmation: BOOL, reminder: BOOL, sessionCancelled: BOOL }).strict();
/** X4: อักษรนำเลขออเดอร์ — ห้ามชนชุดอื่นของ CC §K (TR LB ST CR · มติ 2.13) */
const RESERVED_PREFIXES = new Set(["TR", "LB", "ST", "CR", "TO"]); // K1.2 a3-1 ▸ "TO" = เลขออเดอร์เส้นเดิม TO-YYMMDD-NNNN ◂
const PREFIX_SCHEMA = z
  .string()
  .regex(/^[A-Z]{1,4}$/, { message: "ใช้ตัวอักษรภาษาอังกฤษพิมพ์ใหญ่ 1–4 ตัว" })
  .refine((v) => !RESERVED_PREFIXES.has(v), { message: "อักษรนี้ใช้กับเลขเอกสารชนิดอื่นแล้ว (TR LB ST CR TO)" });

const TH_TABLE: Record<string, TableSpecTh> = {
  "ticket.types": {
    item: {
      kind: "object",
      labelTh: "ประเภทตั๋ว",
      fields: {
        code: { kind: "text", labelTh: "รหัส" },
        labelTh: { kind: "text", labelTh: "ชื่อ", shortTh: "" },
        ageFrom: { kind: "int", labelTh: "อายุตั้งแต่", unitTh: "ปี", optional: true },
        ageTo: { kind: "int", labelTh: "อายุถึง", unitTh: "ปี", optional: true },
      },
    },
    emptyTh: "ยังไม่มีประเภทตั๋วตั้งต้น",
  },
  "ticket.change.session": {
    fields: { maxTimes: { kind: "int", labelTh: "เปลี่ยนได้สูงสุด", unitTh: "ครั้ง" }, beforeMinutes: { kind: "minutes", labelTh: "ต้องเปลี่ยนก่อนรอบเริ่ม" } },
  },
  "ticket.agent.batch": {
    fields: { minQty: { kind: "int", labelTh: "ขั้นต่ำต่อชุด", unitTh: "ใบ" }, validityDays: { kind: "days", labelTh: "ใช้ได้" } },
  },
  "ticket.channel.quotaPct": {
    fields: {
      WEB: { kind: "int", labelTh: "หน้าเว็บ", unitTh: "%", nullTh: "ใช้ที่ว่างรวม" },
      COUNTER: { kind: "int", labelTh: "หน้าร้าน", unitTh: "%", nullTh: "ใช้ที่ว่างรวม" },
      AGENT_PORTAL: { kind: "int", labelTh: "เอเจนซี่", unitTh: "%", nullTh: "ใช้ที่ว่างรวม" },
      OTA: { kind: "int", labelTh: "เว็บขายออนไลน์ภายนอก", unitTh: "%", nullTh: "ใช้ที่ว่างรวม" },
    },
  },
  "ticket.msg.enabled": {
    fields: {
      confirmation: { kind: "bool", labelTh: "ส่งตั๋วหลังซื้อ", onTh: "ส่งตั๋ว", offTh: "ไม่ส่งตั๋ว" },
      reminder: { kind: "bool", labelTh: "เตือนก่อนรอบ", onTh: "เตือนก่อนรอบ", offTh: "ไม่เตือน" },
      sessionCancelled: { kind: "bool", labelTh: "แจ้งเมื่อรอบถูกยกเลิก", onTh: "แจ้งรอบยกเลิก", offTh: "ไม่แจ้ง" },
    },
  },
};

// ─────────────────── K1–K15 + X4 ───────────────────
const DEFS: SettingDef[] = [
  row({ key: "ticket.sell.holdMinutes", type: "minutes", labelTh: "ถือตั๋วไว้ระหว่างลูกค้าจ่ายเงิน (นาที)", chain: U_P, schema: INT(1, 1440), d: all(10) }),
  row({ key: "ticket.sell.cutoffMinutes", type: "minutes", labelTh: "ปิดขายก่อนรอบเริ่ม (นาที)", helpTh: "0 = ขายได้จนถึงเวลารอบ", chain: U_P, schema: INT(0, 10_080), d: all(0) }),
  row({ key: "ticket.types", type: "table", labelTh: "ประเภทตั๋วตั้งต้นของงานใหม่", chain: U, schema: TYPES_SCHEMA, d: all(TYPES_DEFAULT), extra: { tableTh: TH_TABLE["ticket.types"] } }),
  row({
    key: "ticket.change.session", type: "table", labelTh: "ลูกค้าเปลี่ยนรอบเองได้", chain: U_P, schema: CHANGE_SCHEMA,
    d: all({ maxTimes: 1, beforeMinutes: 120 }, { maxTimes: 0, beforeMinutes: 0 }), extra: { tableTh: TH_TABLE["ticket.change.session"] },
  }),
  row({
    key: "ticket.cancel.refund", type: "enum", labelTh: "คืนเงินเมื่อลูกค้ายกเลิก", chain: U_P, schema: z.enum(["NO_REFUND", "LADDER"]), d: all("NO_REFUND"),
    extra: { enumLabelsTh: { NO_REFUND: "ไม่คืนเงิน", LADDER: "คืนตามขั้นบันได (ยกเลิกล่วงหน้ามากได้คืนมาก)" } },
  }),
  row({ key: "ticket.cancel.venueCancelRefundPct", type: "percent", labelTh: "คืนเงินเมื่อสถานที่ยกเลิกรอบเอง", chain: U, schema: INT(0, 100), d: all(100), extra: { percentScale: 100 } }),
  row({
    key: "ticket.tax.vatMode", type: "enum", labelTh: "ภาษีมูลค่าเพิ่มของค่าเข้าชม", chain: U_P, schema: z.enum(["STANDARD", "EXEMPT_81_1"]), d: all("STANDARD"),
    extra: { enumLabelsTh: { STANDARD: "คิด VAT 7% ตามปกติ", EXEMPT_81_1: "ยกเว้น VAT (ห้องสมุด · พิพิธภัณฑ์ · สวนสัตว์ ตามมาตรา 81(1)(ฏ))" } },
  }),
  row({
    key: "ticket.tax.invoiceForm", type: "enum", labelTh: "รูปใบกำกับภาษีของตั๋ว", chain: U, schema: z.enum(["SHORT_UPGRADE_ON_REQUEST", "FULL_ONLY"]), d: all("SHORT_UPGRADE_ON_REQUEST"),
    extra: { enumLabelsTh: { SHORT_UPGRADE_ON_REQUEST: "อย่างย่อ ขอเต็มรูปได้หลังจ่าย", FULL_ONLY: "เต็มรูปเท่านั้น" }, reviewHint: "ACCOUNTANT" },
  }),
  row({
    key: "ticket.tax.resellerBase", type: "enum", labelTh: "ขายตั๋วของสถานที่อื่นในฐานะตัวแทน: ฐานภาษีของร้าน", chain: U_P, schema: z.enum(["COMMISSION_ONLY", "FULL_PRICE"]), d: all("COMMISSION_ONLY"),
    extra: { enumLabelsTh: { COMMISSION_ONLY: "คิดภาษีจากค่านายหน้า/ส่วนต่าง", FULL_PRICE: "คิดภาษีจากราคาเต็ม" }, reviewHint: "ACCOUNTANT" },
  }),
  row({
    key: "ticket.agent.batch", type: "table", labelTh: "ชุดตั๋วที่เอเจนซี่ซื้อล่วงหน้า", chain: U_AT_A, schema: BATCH_SCHEMA, d: all({ minQty: 50, validityDays: 90 }),
    extra: { tableTh: TH_TABLE["ticket.agent.batch"] },
  }),
  row({
    key: "ticket.channel.quotaPct", type: "table", labelTh: "แบ่งโควตาตั๋วต่อช่องทางขาย (%)", helpTh: "ว่าง = ใช้ที่ว่างรวมของรอบ", chain: U_P, schema: QUOTA_PCT_SCHEMA, d: all(QUOTA_PCT_NONE),
    extra: { tableTh: TH_TABLE["ticket.channel.quotaPct"] },
  }),
  row({
    key: "ticket.scan.duplicate", type: "enum", labelTh: "เมื่อสแกนตั๋วซ้ำ", chain: U_P, schema: z.enum(["FIRST_WINS_WARN_LATER"]), d: all("FIRST_WINS_WARN_LATER"),
    extra: { enumLabelsTh: { FIRST_WINS_WARN_LATER: "ครั้งแรกผ่าน ครั้งต่อไปขึ้นเตือน" } },
  }),
  row({
    key: "ticket.msg.enabled", type: "table", labelTh: "ข้อความถึงผู้ซื้อตั๋ว", chain: U, schema: MSG_SCHEMA,
    d: all({ confirmation: true, reminder: false, sessionCancelled: true }, { confirmation: false, reminder: false, sessionCancelled: false }), extra: { tableTh: TH_TABLE["ticket.msg.enabled"] },
  }),
  row({
    key: "ticket.pdpa.buyerRetentionDays", type: "days", labelTh: "ลบชื่อและเบอร์ผู้ซื้อตั๋วหลังรอบจบ (วัน)", helpTh: "เอกสารภาษีเก็บแยกตามกำหนดของกฎหมาย", chain: U, schema: INT(1, 3650), d: all(365),
  }),
  row({
    key: "ticket.consumer.withdraw7Days", type: "bool", labelTh: "ให้ลูกค้าเลิกสัญญาได้ภายใน 7 วัน", chain: U, schema: BOOL, d: all(false),
    extra: { reviewHint: "AUTHORITY", reviewAuthorityTh: "สำนักงานคณะกรรมการคุ้มครองผู้บริโภค (สคบ.)" },
  }),
  row({ key: "ticket.sell.orderPrefix", type: "text", labelTh: "อักษรนำเลขออเดอร์ตั๋ว", helpTh: "เช่น TK → TK-6911-0318", chain: U, schema: PREFIX_SCHEMA, d: all("TK") }),
  // K1.2 a3-1 ▸ ⚖️ OQ261 สวิตช์ขายตั๋วไม่ระบุวัน (ค่าเริ่มปิดทุกแม่แบบ) ◂
  row({ key: "ticket.sell.openDatedEnabled", type: "bool", labelTh: "ขายตั๋วแบบไม่ระบุวัน", helpTh: "ข้อกฎหมายยังไม่ยืนยัน: บัตรหมดอายุแล้วไม่คืนเงิน และนับวันจากวันซื้อ (OQ261)", chain: U, schema: BOOL, d: all(false) }),
  // K1.3 a1 ▸ สวิตช์ขายตั๋วออนไลน์ให้ลูกค้าถือที่/ยืนยันเอง + รับสลิปที่พนักงานตรวจ (ค่าเริ่มปิดทุกแม่แบบ · OQ279 Q7) ◂
  row({ key: "ticket.sell.onlineEnabled", type: "bool", labelTh: "เปิดให้ลูกค้าซื้อตั๋วออนไลน์เอง", helpTh: "ลูกค้าเลือกรอบ ถือที่ แล้วจ่ายด้วย QR พร้อมเพย์ยอดล็อก · ร้านกดยืนยันเมื่อได้รับเงิน", chain: U_P, schema: BOOL, d: all(false) }),
  row({ key: "ticket.sell.slipEnabled", type: "bool", labelTh: "รับสลิปค่าตั๋วออนไลน์ (พนักงานตรวจ)", chain: U, schema: BOOL, d: all(false) }),
];

const TEMPLATES: TemplateDef[] = [
  { key: "DIVE_SHOP", version: 1, labelTh: "ร้านดำน้ำ" },
  { key: "DAY_TOUR", version: 1, labelTh: "ทัวร์เดย์ทริป" },
  { key: "LIVEABOARD", version: 1, labelTh: "เรือ Liveaboard" },
  { key: "ATTRACTION", version: 1, labelTh: "สถานที่ท่องเที่ยว/ตั๋ว" },
];

/** CC §N.3 — คีย์ที่ออเดอร์ตั๋ว (sellable) จดลง policySnapshot.policy.ticket */
const SNAPSHOTS = {
  "ticket.order": [
    "ticket.change.session",
    "ticket.cancel.refund",
    "ticket.cancel.venueCancelRefundPct",
    "ticket.tax.vatMode",
    "ticket.tax.invoiceForm",
    "ticket.tax.resellerBase",
    "ticket.consumer.withdraw7Days",
  ],
} as const;

const GROUP_LABELS_TH: Record<string, string> = {
  sell: "การขายตั๋ว",
  types: "ประเภทตั๋ว",
  change: "เปลี่ยนรอบ",
  cancel: "ยกเลิกและคืนเงิน",
  tax: "ภาษี",
  agent: "เอเจนซี่",
  channel: "ช่องทางขาย",
  scan: "สแกนหน้างาน",
  msg: "ข้อความถึงผู้ซื้อ",
  pdpa: "ข้อมูลส่วนบุคคล",
  consumer: "สิทธิผู้บริโภค",
};

defineSettings("ticket", DEFS, { templates: TEMPLATES, snapshots: SNAPSHOTS, groupLabelsTh: GROUP_LABELS_TH });

/** คีย์ทั้งหมดของโดเมน ticket (ลำดับทะเบียน) */
export const TICKET_SETTING_KEYS: readonly string[] = DEFS.map((d) => d.key);
