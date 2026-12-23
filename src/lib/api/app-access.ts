// app-access.ts — "op ไหนเรียกผ่านประตูแอปได้" (native B1-R1) · ชนิดของตารางตัดสิน + ตัวบังคับ
//
// 🔴 ปิดเป็นค่าเริ่มต้น: op เรียกผ่าน `/api/mobile/v1/*` ได้ต่อเมื่ออยู่ใน `open` ของตารางโมดูลเท่านั้น
//    (`src/lib/modules/<โมดูล>/api/app-access.ts` — session ของระบบนั้นเป็นคนเติม) · นอกนั้นประตูตอบ 404 เหมือนไม่มี op
// 🔴 ทำไม: op ส่วนใหญ่เขียนให้คีย์ API ของร้าน (เห็นทั้งร้าน · scope เป็นด่านเดียว) — คนที่ถูกจำกัดสิทธิ์/สาขา/บอร์ดต้องการมากกว่านั้น
//    จะลง `open` ได้เมื่อพิสูจน์แล้วว่า (ก) สิทธิ์ที่ประตูตรวจ = สิทธิ์ของปุ่มเว็บงานเดียวกัน (ข) ขอบเขตระดับแถวถูกบังคับเท่าเว็บ
// 🔴 เงื่อนไขที่นี่มีผลเฉพาะประตูแอป (ทำงานบนสำเนาของ op) — REST ของคีย์ API และข้อเสนอของผู้ช่วยไม่เปลี่ยน

import { evaluate, type AccessQuery } from "@/lib/core/rbac";
import type { ApiActor } from "./actor";
import type { ApiOp, ApiOpCtx } from "./op";
import { ApiError } from "./respond";

/** เงื่อนไขก่อนถึง handler (ขอบเขตแถว · ค่าที่เว็บไม่ให้ส่ง) — ไม่ผ่าน = โยน error ของโมดูลหรือ `ApiError` · ห้ามเขียนข้อมูล */
export type AppGuard = (ctx: ApiOpCtx<Record<string, unknown>>) => void | Promise<void>;

export type AppOpen = {
  /** หลักฐานฝั่งเว็บ: `<ไฟล์ใต้ src/>:<บรรทัด> <ชื่อฟังก์ชันที่ตรวจสิทธิ์>` */
  web: string;
  /** สิทธิ์ของปุ่มเว็บเมื่อไม่ตรงกับ `op.action` (มีข้อใดข้อหนึ่ง = ผ่าน) — ใช้ **แทน** สิทธิ์ของ op ที่ประตูแอป */
  can?: readonly [string, ...string[]];
  /** สิทธิ์ที่ต้องมีเพิ่มทุกข้อ (เช่นสิทธิ์แพลตฟอร์ม `api.key.create`) — ตัดสินด้วย `evaluate` ของ Membership */
  requires?: readonly AccessQuery[];
  /** ช่องของ input ที่ต้องมีสิทธิ์เพิ่มเมื่อส่งมา (ข้อใดข้อหนึ่ง) · `[]` = เว็บไม่มีช่องนี้ ⇒ ไม่รับ */
  fields?: Readonly<Record<string, readonly string[]>>;
  guard?: AppGuard;
};

export type AppAccessTable = {
  open: Readonly<Record<string, AppOpen>>;
  /** op ที่ตัดสินแล้วว่าไม่เปิด → เหตุผล */
  closed: Readonly<Record<string, string>>;
  /** ยังไม่มีใครตัดสิน (งานค้างของ session ระบบ) — ประตูตอบเหมือน closed */
  undecided: readonly string[];
};

/** op ฉบับของประตูแอป — `requires` ติดมาให้ด่านตัวตนตรวจ */
export type AppOp = ApiOp & { requires?: readonly AccessQuery[] };

export function meetsAppRequirements(actor: ApiActor, op: AppOp): boolean {
  return (op.requires ?? []).every((q) => evaluate(actor.membership, q));
}

function assertFields(fields: NonNullable<AppOpen["fields"]>, ctx: ApiOpCtx<Record<string, unknown>>): void {
  for (const [name, keys] of Object.entries(fields)) {
    if (ctx.input?.[name] === undefined) continue;
    if (keys.length === 0) {
      throw new ApiError(422, "validation", "ช่องนี้ตั้งจากแอปไม่ได้", "This field cannot be set from the app.", undefined, [{ path: name, message: "ช่องนี้ตั้งจากแอปไม่ได้" }]);
    }
    if (!keys.some((k) => ctx.actor.can(k))) {
      throw new ApiError(403, "scope_missing", ctx.actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "Setting this field needs a permission the account does not have.", `ต้องการสิทธิ์ ${keys[0]}`, [{ path: name, message: "บัญชีของคุณยังไม่มีสิทธิ์ตั้งช่องนี้" }]);
    }
  }
}

function openedOp(op: ApiOp, rule: AppOpen): AppOp {
  const inner = op.handler;
  return {
    ...op,
    ...(rule.can ? { action: rule.can[0], altActions: rule.can.slice(1), auditAction: op.auditAction ?? op.action } : {}),
    ...(rule.requires ? { requires: rule.requires } : {}),
    handler: async (ctx) => {
      const c = ctx as ApiOpCtx<Record<string, unknown>>;
      if (rule.fields) assertFields(rule.fields, c);
      await rule.guard?.(c);
      return inner(ctx);
    },
  };
}

const cache = new WeakMap<AppAccessTable, AppOp[]>();

/** op ที่ประตูแอปเปิด (สำเนาพร้อมเงื่อนไขของตาราง) เรียงตามทะเบียน */
export function appOpsOf(m: { ops: readonly ApiOp[]; access: AppAccessTable }): AppOp[] {
  let out = cache.get(m.access);
  if (!out) {
    out = m.ops.flatMap((op) => (Object.hasOwn(m.access.open, op.id) ? [openedOp(op, m.access.open[op.id]!)] : []));
    cache.set(m.access, out);
  }
  return out;
}

/**
 * ปัญหาของตารางเทียบกับทะเบียน ([] = ครบ) — ใช้โดย fitness F13.25 และ `scripts/qc-app-gateway.mts`
 *   op ที่ไม่มีแถว · แถวซ้ำ/ค้างจาก op ที่ไม่มีแล้ว · เปิดเลนลูกค้า/สาธารณะ (`auth` ของสมาชิก · `idempotency: "optional"`) · ไม่มีเหตุผล/หลักฐาน
 *   (จำนวน `undecided` ไม่ใช่ปัญหา — ผู้เรียกพิมพ์เป็นตัวเลขงานค้าง)
 */
export function appAccessProblems(ops: readonly ApiOp[], t: AppAccessTable): string[] {
  const out: string[] = [];
  const rows = [...Object.keys(t.open), ...Object.keys(t.closed), ...t.undecided];
  const seen = new Set<string>();
  for (const id of rows) {
    if (seen.has(id)) out.push(`${id}: มีหลายแถว`);
    seen.add(id);
  }
  const byId = new Map(ops.map((o) => [o.id, o]));
  for (const op of ops) if (!seen.has(op.id)) out.push(`${op.id}: ยังไม่มีแถวในตาราง`);
  for (const id of seen) if (!byId.has(id)) out.push(`${id}: ไม่มี op นี้ในทะเบียนแล้ว`);
  for (const [id, rule] of Object.entries(t.open)) {
    const op = byId.get(id) as (ApiOp & { auth?: string }) | undefined;
    if (op && (op.idempotency === "optional" || (op.auth !== undefined && op.auth !== "key"))) out.push(`${id}: เลนลูกค้า/สาธารณะ เปิดให้แอปพนักงานไม่ได้`);
    if (!/^\S+:\d+ \S+/.test(rule.web)) out.push(`${id}: หลักฐานฝั่งเว็บต้องเป็น "ไฟล์:บรรทัด ชื่อฟังก์ชัน"`);
  }
  for (const [id, why] of Object.entries(t.closed)) if (!why.trim()) out.push(`${id}: ปิดโดยไม่มีเหตุผล`);
  return out;
}
