// app-access.ts — "op ไหนเรียกผ่านประตูแอปได้" (native B1-R1) · ชนิดของตารางตัดสิน + ตัวบังคับ
//
// 🔴 ปิดเป็นค่าเริ่มต้น: op เรียกผ่าน `/api/mobile/v1/*` ได้ต่อเมื่ออยู่ใน `open` ของตารางโมดูลเท่านั้น
//    (`src/lib/modules/<โมดูล>/api/app-access.ts` — session ของระบบนั้นเป็นคนเติม) · นอกนั้นประตูตอบ 404 เหมือนไม่มี op
// 🔴 ทำไม: op ส่วนใหญ่เขียนให้คีย์ API ของร้าน (เห็นทั้งร้าน · scope เป็นด่านเดียว) — คนที่ถูกจำกัดสิทธิ์/สาขา/บอร์ดต้องการมากกว่านั้น
//    จะลง `open` ได้เมื่อพิสูจน์แล้วว่า (ก) สิทธิ์ที่ประตูตรวจ = สิทธิ์ของปุ่มเว็บงานเดียวกัน (ข) ขอบเขตระดับแถวถูกบังคับเท่าเว็บ
// 🔴 เงื่อนไขที่นี่มีผลเฉพาะประตูแอป (ทำงานบนสำเนาของ op) — REST ของคีย์ API และข้อเสนอของผู้ช่วยไม่เปลี่ยน

import { z, type ZodType } from "zod";
import { evaluate, type AccessQuery } from "@/lib/core/rbac";
import type { ApiActor } from "./actor";
import type { ApiOp, ApiOpCtx } from "./op";
import { ApiError, nothingWritten, paged, unwrapEnvelope, withExtra } from "./respond";

/** เงื่อนไขก่อนถึง handler (ขอบเขตแถว · ค่าที่เว็บไม่ให้ส่ง) — ไม่ผ่าน = โยน error ของโมดูลหรือ `ApiError` · ห้ามเขียนข้อมูล */
export type AppGuard = (ctx: ApiOpCtx<Record<string, unknown>>) => void | Promise<void>;

export type AppOpen = {
  /** หลักฐานฝั่งเว็บ: `<ไฟล์ใต้ src/>:<บรรทัด> <ชื่อฟังก์ชันที่ตรวจสิทธิ์>` */
  web: string;
  /**
   * ช่องระดับบนสุดของ input ตอนที่แถวนี้ถูกตัดสิน (`inputShapeOf` — เรียงตามตัวอักษร คั่นด้วยวรรค · "" = ไม่มี)
   * op ที่รับช่องไม่ประกาศ (`*`) ต้องระบุคำนำหน้าที่รับ เช่น `f.*` — ประตูแอปปฏิเสธช่องอื่น (422) · `*` เปล่า = F13.40 แดง
   * op เปลี่ยนช่อง ⇒ F13.40 แดง จนกว่าจะมีคนเทียบช่องใหม่กับปุ่มเว็บแล้วแก้ค่านี้
   */
  input: string;
  /** ใส่เมื่อ `web` ชี้หน้าเว็บที่ไม่มีด่านสิทธิ์ในไฟล์ (ด่านอยู่ในบริการที่หน้าเรียก) = สิทธิ์ที่คาดหวัง · APPGW-18 เทียบกับประตู */
  pageCan?: readonly [string, ...string[]];
  /** สิทธิ์ของปุ่มเว็บเมื่อไม่ตรงกับ `op.action` (มีข้อใดข้อหนึ่ง = ผ่าน) — ใช้ **แทน** สิทธิ์ของ op ที่ประตูแอป */
  can?: readonly [string, ...string[]];
  /** สิทธิ์ที่ต้องมีเพิ่มทุกข้อ (เช่นสิทธิ์แพลตฟอร์ม `api.key.create`) — ตัดสินด้วย `evaluate` ของ Membership */
  requires?: readonly AccessQuery[];
  /** ช่องของ input ที่ต้องมีสิทธิ์เพิ่มเมื่อส่งมา (ข้อใดข้อหนึ่ง) · `[]` = เว็บไม่มีช่องนี้ ⇒ ไม่รับ */
  fields?: Readonly<Record<string, readonly string[]>>;
  /** ใคร/แถวไหน — ตรวจก่อนทุกคำตอบ รวมคำตอบซ้ำจากแถวกันซ้ำ ⇒ ห้ามใส่เงื่อนไขที่ผลของ op เองทำให้ไม่ผ่าน */
  guard?: AppGuard;
  /** กติกาธุรกิจที่ปุ่มเว็บตรวจก่อนบันทึก (เช่นนโยบายข้อมูลซ้ำ) — ตรวจเฉพาะตอนลงมือจริง ไม่ตรวจตอนตอบซ้ำ */
  precondition?: AppGuard;
  /**
   * ตัด/ปิดบังช่องในคำตอบที่หน้าเว็บไม่แสดงให้คนสิทธิ์เดียวกัน · รับ data หลังแกะซอง
   * op เขียน: ทำงานหลังบันทึก ก่อนเก็บแถวกันซ้ำ (คำตอบซ้ำ = ฉบับที่ตัดแล้ว) ⇒ ห้ามเขียนข้อมูล 
   * 🔴 ห้ามโยน `nothingWritten` หลังบันทึกจริง — การจองกันซ้ำถูกปล่อย กดซ้ำจะเขียนซ้ำ (โยนได้เฉพาะทางที่ op ไม่ได้เขียนอะไร) · ตัวตรวจจับไม่ได้ ผู้ตรวจต้องดูเองทุกครั้ง
   */
  filter?: (data: unknown, ctx: ApiOpCtx<Record<string, unknown>>) => unknown | Promise<unknown>;
};

export type AppAccessTable = {
  open: Readonly<Record<string, AppOpen>>;
  /** op ที่ตัดสินแล้วว่าไม่เปิด → เหตุผล */
  closed: Readonly<Record<string, string>>;
  /** ยังไม่มีใครตัดสิน (งานค้างของ session ระบบ) — ประตูตอบเหมือน closed */
  undecided: readonly string[];
};

/** op ฉบับของประตูแอป — `requires` ให้ด่านตัวตนตรวจ · `beforeRun` = `fields` + `guard` ให้ dispatch เรียกหลังตรวจ input ก่อนแถวกันซ้ำ */
export type AppOp = ApiOp & { requires?: readonly AccessQuery[]; beforeRun?: (ctx: ApiOpCtx<unknown>) => Promise<void> };

export function meetsAppRequirements(actor: ApiActor, op: AppOp): boolean {
  return (op.requires ?? []).every((q) => evaluate(actor.membership, q));
}

const tokens = (shape: string): string[] => shape.split(" ").filter(Boolean);

/** ช่องที่ไม่ประกาศต้องขึ้นต้นด้วยคำนำหน้าของแถว (`f.*`) — แถวที่ไม่มี `*` สคีมาของ op เป็นคนตัดสินเอง */
function assertDeclared(shape: string, input: Record<string, unknown> | undefined): void {
  const names = tokens(shape);
  const prefixes = names.filter((n) => n.endsWith("*")).map((n) => n.slice(0, -1));
  if (prefixes.length === 0) return;
  const odd = Object.keys(input ?? {}).filter((k) => !names.includes(k) && !prefixes.some((p) => k.startsWith(p)));
  if (odd.length > 0) {
    throw new ApiError(422, "validation", "มีช่องที่คำสั่งนี้ไม่รับ", "The request contains fields this command does not accept.", undefined, odd.slice(0, 20).map((path) => ({ path, message: "ไม่รับช่องนี้" })));
  }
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
    beforeRun: async (ctx) => {
      const c = ctx as ApiOpCtx<Record<string, unknown>>;
      assertDeclared(rule.input, c.input);
      if (rule.fields) assertFields(rule.fields, c);
      await rule.guard?.(c);
    },
    handler: async (ctx) => {
      const c = ctx as ApiOpCtx<Record<string, unknown>>;
      try {
        await rule.precondition?.(c);
      } catch (e) {
        throw nothingWritten(e as Error); // 409 ของกติกาธุรกิจไม่ค้างในแถวกันซ้ำ — แก้เหตุแล้วส่งคีย์เดิมได้
      }
      const out = await inner(ctx);
      if (!rule.filter) return out;
      const env = unwrapEnvelope(out);
      const data = await rule.filter(env.data, c);
      return env.page ? paged(data, env.page, env.extra) : env.extra ? withExtra(data, env.extra) : data;
    },
  };
}

const cache = new WeakMap<AppAccessTable, AppOp[]>();

/** แถวที่มีผล: อยู่ใน `open` และไม่อยู่ใน `closed` (ขัดกัน = ปิดชนะ) */
const openRow = (t: AppAccessTable, id: string): AppOpen | null => (Object.hasOwn(t.open, id) && !Object.hasOwn(t.closed, id) ? t.open[id]! : null);

/** op ที่ประตูแอปเปิด (สำเนาพร้อมเงื่อนไขของตาราง) เรียงตามทะเบียน */
export function appOpsOf(m: { ops: readonly ApiOp[]; access: AppAccessTable }): AppOp[] {
  let out = cache.get(m.access);
  if (!out) {
    out = m.ops.flatMap((op) => {
      const rule = openRow(m.access, op.id);
      return rule ? [openedOp(op, rule)] : [];
    });
    cache.set(m.access, out);
  }
  return out;
}

type JsonNode = { properties?: Record<string, unknown>; additionalProperties?: unknown; anyOf?: JsonNode[]; oneOf?: JsonNode[]; allOf?: JsonNode[] };

/** ลายนิ้วมือของสคีมา input: ช่องระดับบนสุดเรียงตามตัวอักษร (union = รวมทุกแบบ) · "*" = รับช่องที่ไม่ได้ประกาศ · อ่านสคีมาไม่ออก = "?" */
export function inputShapeOf(schema: ZodType | undefined): string {
  if (!schema) return "";
  const keys = new Set<string>();
  const walk = (n: JsonNode): void => {
    const parts = [...(n.anyOf ?? []), ...(n.oneOf ?? []), ...(n.allOf ?? [])];
    if (!n.properties && parts.length === 0) keys.add(n.additionalProperties ? "*" : "?");
    for (const k of Object.keys(n.properties ?? {})) keys.add(k);
    if (n.properties && n.additionalProperties) keys.add("*");
    parts.forEach(walk);
  };
  try {
    walk(z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as JsonNode);
  } catch {
    return "?";
  }
  return [...keys].sort().join(" ");
}

function shapeDiff(was: string, now: string): string {
  const [a, b] = [tokens(was), tokens(now)];
  return [...b.filter((k) => !a.includes(k)).map((k) => `+${k}`), ...a.filter((k) => !b.includes(k)).map((k) => `-${k}`)].join(" ");
}

/**
 * ปัญหาของตารางเทียบกับทะเบียน ([] = ครบ) — ใช้โดย fitness F13.40 และ `scripts/qc-app-gateway.mts`
 *   op ที่ไม่มีแถว · id ซ้ำในทะเบียน · แถวซ้ำ/ค้างจาก op ที่ไม่มีแล้ว · ช่อง input ไม่ตรงกับตอนตัดสิน · เปิดเลนลูกค้า/สาธารณะ (`auth` ของสมาชิก · `idempotency: "optional"`) · ไม่มีเหตุผล/หลักฐาน
 *   🔴 ที่นี่มองไม่เห็น: `filter` ของ op เขียนโยน `nothingWritten` หลังบันทึกจริงหรือไม่ (กดซ้ำจะเขียนซ้ำ) — ผู้ตรวจต้องอ่านเองทุกครั้ง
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
  for (const id of new Set(ops.map((o) => o.id).filter((id, i, all) => all.indexOf(id) !== i))) out.push(`${id}: มี op รหัสนี้ซ้ำในทะเบียน`);
  for (const op of ops) if (!seen.has(op.id)) out.push(`${op.id}: ยังไม่มีแถวในตาราง`);
  for (const id of seen) if (!byId.has(id)) out.push(`${id}: ไม่มี op นี้ในทะเบียนแล้ว`);
  for (const [id, rule] of Object.entries(t.open)) {
    const op = byId.get(id) as (ApiOp & { auth?: string }) | undefined;
    if (op && (op.idempotency === "optional" || (op.auth !== undefined && op.auth !== "key"))) out.push(`${id}: เลนลูกค้า/สาธารณะ เปิดให้แอปพนักงานไม่ได้`);
    if (op) {
      const now = inputShapeOf(op.input);
      const decided = [...new Set(tokens(rule.input).map((n) => (n.endsWith("*") ? "*" : n)))].sort().join(" ");
      if (tokens(rule.input).includes("*")) out.push(`${id}: op รับช่องที่ไม่ประกาศ — ระบุคำนำหน้าที่รับใน \`input\` เช่น \`f.*\``);
      if (now !== decided || now.split(" ").includes("?")) out.push(`${id}: ช่อง input ไม่ตรงกับตอนที่ตัดสิน (${shapeDiff(decided, now) || now}) — เทียบกับปุ่มเว็บใหม่แล้วแก้ \`input\` ของแถว`);
    }
    if (!/^\S+:\d+ \S+/.test(rule.web)) out.push(`${id}: หลักฐานฝั่งเว็บต้องเป็น "ไฟล์:บรรทัด ชื่อฟังก์ชัน"`);
  }
  for (const [id, why] of Object.entries(t.closed)) if (!why.trim()) out.push(`${id}: ปิดโดยไม่มีเหตุผล`);
  return out;
}
