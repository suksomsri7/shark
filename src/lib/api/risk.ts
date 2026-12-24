// risk.ts — ชั้นความเสี่ยง 1–4 ของคำสั่งในทะเบียน (native B2a · CONTRACT ข้อ 3 และ 8.6 · วิธีใช้: ledger/native-plan/base/RISK-TIERS-HOWTO.md)
//
// 🔴 ประกาศที่ตารางของโมดูลเท่านั้น (`src/lib/modules/<โมดูล>/api/risk-tiers.ts`) — ทะเบียนเป็นคนแปะ `op.risk` ผ่าน `withRisk`
// 🔴 อ่านชั้นผ่าน `tierOf` เท่านั้น · ไม่ประกาศ / อ่านไม่ออก = ชั้น 4 · ไม่บอก input = ชั้นสูงสุดที่คำสั่งนั้นเป็นได้
// 🔴 คนละเรื่องกับ `op.kind` (REST: ต้องส่งเหตุผลไหม) และ `op.tool.risk` (ข้อเสนอต้องยืนยันสองชั้นไหม)
// บังคับแล้ว (B2b): คำสั่งอ่านชั้น ≥ 3 ของผู้ช่วย/MCP = ข้อเสนอ (`needsProposal`) · ยังไม่บังคับ: ทำทันที + ยกชั้นตาม input/สภาพ (B2d) · `toolInput` + ชั้น 4 เป็นเครื่องมือ (B2g)

import { LEGACY_READ_TOOLS } from "./risk-legacy-reads";

export { LEGACY_READ_TOOLS };

export type RiskTier = 1 | 2 | 3 | 4;
export type RiskScalar = string | number | boolean | null;

/** ยกชั้นตามค่าที่ส่งมา (หนึ่งเงื่อนไขต่อแถว · ช่องระดับบนสุดของ input) — `notIn` นับการไม่ส่งช่องว่าเข้าเงื่อนไขด้วย (ค่าปริยายของคำสั่งอาจเป็นค่าเสี่ยง) */
export type RiskByInput = { field: string; tier: 3 | 4; why: string } & (
  | { sent: true; in?: never; notIn?: never }
  | { in: readonly RiskScalar[]; sent?: never; notIn?: never }
  | { notIn: readonly RiskScalar[]; sent?: never; in?: never }
);

/** ยกชั้นตามสภาพข้อมูล (ดูจาก input ไม่ได้) — ถือว่าเข้าเงื่อนไขเสมอ จนผู้เรียกตรวจฐานแล้วส่งชื่อนี้ใน `cleared` */
export type RiskByState = { check: string; tier: 3 | 4; why: string };

/** "ทำทันทีได้" + หลักฐานครบ (ฐานเติมหลังผู้ตรวจอิสระผ่าน) — ไม่มีก้อนนี้ = ข้อเสนอเสมอ */
export type RiskImmediate = {
  /** จุดที่ต้นทางตรวจการมองเห็นระดับแถว: `<ไฟล์ใต้ src/>:<บรรทัด> <ชื่อฟังก์ชัน>` */
  row: string;
  /** ลายนิ้วมือช่อง input ตอนตรวจ (`inputShapeOf`) — op เพิ่มช่อง = ต้องตรวจใหม่ */
  input: string;
  /** ข้อสอบ "คนที่มองไม่เห็นแถว = ไม่ได้ทำ": `<ไฟล์ใน scripts/>#<รหัสข้อ>` */
  test: string;
  /** ไฟล์บันทึกของผู้ตรวจอิสระ (จากรากรีโป) */
  review: string;
};

export type RiskRow = {
  /** ชั้นต่ำสุดของคำสั่ง (ก่อนยกด้วย `byInput` / `byState`) */
  tier: RiskTier;
  why: string;
  /** คำสั่งที่คืนสภาพเดิม (โมดูลเดียวกัน · ชื่อตัวเอง = ส่งค่าเดิมกลับ) — คำสั่งเขียนชั้น 2 ต้องมี */
  undo?: string | readonly string[];
  byInput?: readonly RiskByInput[];
  byState?: readonly RiskByState[];
  /** ช่องที่เครื่องมือ AI/MCP ต้องไม่รับ (`omit`) หรือถูกบังคับค่า (`force`) · REST และประตูแอปไม่เกี่ยว */
  toolInput?: { omit?: readonly string[]; force?: Readonly<Record<string, RiskScalar>> };
  /** หนึ่งคำสั่งแตะหลายรายการ — ทำทันทีไม่ได้ */
  many?: true;
  immediate?: RiskImmediate;
};

export type RiskTable = {
  rows: Readonly<Record<string, RiskRow>>;
  /** หลักฐานว่าช่องระดับแถวของโมดูล (อ่าน + เขียน) ปิดครบ · null = ทั้งโมดูลทำทันทีไม่ได้ */
  immediateReady: string | null;
};

/** แปะชั้นจากตารางลงบน op ของทะเบียน (ก้อนเดิม ไม่ทำสำเนา) — ตารางเป็นแหล่งเดียว: op ที่ไม่มีแถวจะไม่มี `risk` แม้ประกาศเอง */
export function withRisk<T extends { id: string; risk?: RiskRow }>(ops: T[], table: RiskTable): T[] {
  for (const op of ops) {
    if (Object.hasOwn(table.rows, op.id)) op.risk = table.rows[op.id];
    else delete op.risk;
  }
  return ops;
}

const isTier = (v: unknown): v is RiskTier => v === 1 || v === 2 || v === 3 || v === 4;

function inputHits(rule: RiskByInput, input: unknown): boolean {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return true;
  const value = Object.hasOwn(input, rule.field) ? (input as Record<string, unknown>)[rule.field] : undefined;
  if (rule.sent) return value !== undefined;
  if (rule.in) return (rule.in as readonly unknown[]).includes(value);
  if (rule.notIn) return !(rule.notIn as readonly unknown[]).includes(value);
  return true;
}

/**
 * ชั้นของคำสั่งนี้ — ตัวอ่านเดียวของทั้งระบบ
 * @param seen.input ค่าที่จะลงมือจริง (หลังตรวจสคีมาและหลังตัด/บังคับช่อง) · ไม่ส่ง = ถือว่าเข้าทุกเงื่อนไข
 * @param seen.cleared ชื่อ `byState.check` ที่ตรวจฐานแล้วว่า **ไม่** เข้าเงื่อนไข
 */
export function tierOf(op: { risk?: RiskRow | null }, seen: { input?: unknown; cleared?: ReadonlySet<string> } = {}): RiskTier {
  const row = op.risk;
  if (!row || !isTier(row.tier)) return 4;
  const hit = [...(row.byInput ?? []).filter((r) => inputHits(r, seen.input)), ...(row.byState ?? []).filter((r) => !seen.cleared?.has(r.check))];
  return hit.reduce<RiskTier>((top, r) => (!isTier(r.tier) ? 4 : r.tier > top ? r.tier : top), row.tier);
}

/** คำสั่งนี้ "อาจ" ทำทันทีได้ไหม (B2d) — ประกาศครบและโมดูลผ่านการตรวจแล้ว · ชั้นจริงตาม input/สภาพข้อมูลยังต้องถาม `tierOf` แยก */
export function declaredAtOnce(table: RiskTable, op: { kind: string; risk?: RiskRow | null }): boolean {
  return !!table.immediateReady && op.kind === "write" && op.risk?.tier === 2 && !!op.risk.immediate && !op.risk.many;
}

/**
 * ผู้ช่วย/MCP เรียกคำสั่งนี้แล้วต้องเป็นข้อเสนอไหม — ใช้แทนการดู `op.kind` ในทางของผู้ช่วยทุกโมดูล (REST คีย์และคนในแอปไม่ใช้)
 *   เขียน = เสมอ · อ่าน = เมื่อชั้น ≥ 3 และไม่อยู่ในรายชื่อยกเว้นชั่วคราว
 */
export function needsProposal(module: string, op: { id: string; kind: string; risk?: RiskRow | null }): boolean {
  if (op.kind !== "read") return true;
  if (tierOf(op) < 3) return false;
  return !(Object.hasOwn(LEGACY_READ_TOOLS, module) && LEGACY_READ_TOOLS[module]!.has(op.id));
}
