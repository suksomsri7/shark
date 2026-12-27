// agent-secrets.ts — รหัสที่ "ใครถือก็ใช้ได้" ไม่ออกในคำตอบของเครื่องมือ AI (รอบ 17)
//
// โค้ด voucher = แบบปิดบัง (ตัวเดียวกับทางแอป) · รหัสรับของรางวัล = ไม่ส่งเลย (6 ตัว ปิดบังหัวท้ายแล้วเดาที่เหลือได้)
// AI ทำงานต่อด้วย `id` ของใบอยู่แล้ว (`voucherIds` ของ wallet.quote · `redemptionId` ของการส่งมอบ) จึงไม่ต้องใช้รหัส
// 🔴 ผูกที่ `defineMemberOp` ⇒ ปิดที่ตัวคำสั่ง ทุกทางที่ผู้เรียกเป็น AI (`isAgentActor`) · แอป · คีย์ API ของร้าน · ลูกค้าเอง · คนกดยืนยัน = เท่าเดิม
//    คำสั่งอ่านใหม่ที่คืนรหัสแบบนี้ ต้องเพิ่มแถวในตารางข้างล่าง (ข้อสอบ scripts/qc-member-r17-unit.mts)
// ไม่ปิด: โค้ดคูปองทั่วไปของร้าน (ใครพิมพ์ก็ใช้ได้อยู่แล้ว และ `wallet.quote` รับเป็นโค้ด) · รหัสสมาชิก · โค้ดแนะนำเพื่อน

import { maskExternalId } from "./serialize";

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);
const each = (v: unknown, f: (r: Row) => Row): unknown => (Array.isArray(v) ? v.map((x) => (isRow(x) ? f(x) : x)) : v);
const maskCode = (r: Row): Row => (typeof r.code === "string" ? { ...r, code: maskExternalId(r.code) } : r);
const dropPickup = (r: Row): Row => ({ ...r, ...("code" in r ? { code: null } : {}), ...("qrCode" in r ? { qrCode: null } : {}) });

/** รูปโค้ดของ voucher (`V-…`) และเลขบัตรกำนัล (`GC-…` · เครดิตร้าน `SC-…`) ที่อยู่ในข้อความ */
export const CODE_IN_TEXT = /\b(?:V|GC|SC)-[A-Z0-9]{4,}\b/g;

/** ไทม์ไลน์: รหัสในทุกข้อความทุกชั้น + `data.code`/`data.number` ของแถว voucher/บัตร (รูปอื่นก็ปิด) */
function maskTexts(v: unknown, known: readonly string[] = []): unknown {
  if (typeof v === "string") return known.reduce((t, c) => t.replaceAll(c, maskExternalId(c)), v).replace(CODE_IN_TEXT, maskExternalId);
  if (Array.isArray(v)) return v.map((x) => maskTexts(x, known));
  if (!isRow(v)) return v;
  const own = (v.module === "voucher" || v.module === "giftcard") && isRow(v.data) ? [v.data.code, v.data.number].filter((c): c is string => typeof c === "string" && c.length >= 4) : [];
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, maskTexts(x, own.length ? own : known)]));
}

const items = (f: (r: Row) => Row) => (d: unknown): unknown => (isRow(d) ? { ...d, items: each(d.items, f) } : d);

const FOR_AGENT: Readonly<Record<string, (data: unknown) => unknown>> = {
  "wallet.get": (d) => (isRow(d) ? { ...d, vouchers: each(d.vouchers, maskCode), rewardsPending: each(d.rewardsPending, dropPickup) } : d),
  "vouchers.list": items(maskCode),
  "vouchers.forMember": items(maskCode),
  "vouchers.validate": (d) => (isRow(d) ? maskCode(d) : d),
  "rewards.redemptions.list": items(dropPickup),
  "coupons.list": items((r) => (r.perMemberCode === true ? maskCode(r) : r)),
  "members.get": (d) => maskTexts(d),
  "members.activity": (d) => maskTexts(d),
  "members.history": (d) => maskTexts(d),
  "members.summary": (d) => maskTexts(d),
};

/** ตัวปิดของคำสั่งนี้ (ไม่มี = คำตอบไม่มีรหัสลับ) */
export const agentSecretsOf = (opId: string): ((data: unknown) => unknown) | undefined => (Object.hasOwn(FOR_AGENT, opId) ? FOR_AGENT[opId] : undefined);
