// app-contact.ts — "คนนี้ดูฟิลด์นี้ได้ไหม" และการปิดเบอร์/อีเมลที่หลุดอยู่ในชื่อ/ข้อความ ของประตูแอป (native B1-R3 · M2 M3)
//
// สมาชิกที่สมัครด้วยเบอร์/อีเมลอย่างเดียวมี `name` = เบอร์/อีเมลนั้น และไทม์ไลน์การผูกช่องทางมีชื่อที่ลูกค้าตั้งเป็นเบอร์
// 🔴 คำตัดสินใช้ `evaluateSensitiveAccess` ตัวเดียวกับหน้าโปรไฟล์ · ร้านที่ไม่ได้ตั้งเบอร์/อีเมลเป็นอ่อนไหว = ไม่ปิด (เท่าหน้าเว็บ)

import type { ApiActor } from "@/lib/api/actor";
import { ApiError } from "@/lib/api/respond";
import type { AppGuard } from "@/lib/api/app-access";
import { isUnitScoped } from "../access";
import { prisma } from "../db";
import { listLayout } from "../fields";
import { evaluateSensitiveAccess, type SensitiveTarget } from "../privacy";
import { listSavedViews } from "../views";
import { memberActorOf, memberCtxOf } from "./actor";
import { maskExternalId } from "./serialize";

// ───────────────────────── คำตัดสินต่อฟิลด์ ─────────────────────────

type Target = Pick<SensitiveTarget, "targetType" | "targetId"> | null;

/** ตัวตัดสินของผู้เรียกคนนี้: true = ดูค่าได้ · false = ฟิลด์อ่อนไหวที่ดูไม่ได้ · null = ร้านไม่มีฟิลด์ชื่อนี้ (นับฟิลด์ที่เก็บถาวรด้วย) */
export function fieldGate(actor: ApiActor): (key: string, customerId: string) => Promise<boolean | null> {
  const [ctx, who] = [memberCtxOf(actor), memberActorOf(actor)];
  let targets: Promise<Map<string, Target>> | null = null;
  const cache = new Map<string, Promise<boolean>>();
  const load = async () => {
    const { sections } = await listLayout(ctx, { includeArchived: true });
    return new Map(
      sections.flatMap((s) => s.fields.map((f): [string, Target] => [f.key, s.sensitive ? { targetType: "SECTION", targetId: s.id } : f.sensitive ? { targetType: "FIELD", targetId: f.id } : null])),
    );
  };
  return async (key, customerId) => {
    const target = (await (targets ??= load())).get(key);
    if (target === undefined) return null;
    if (target === null) return true;
    // คำตอบขึ้นกับตัวสมาชิกเฉพาะผู้เรียกที่จำกัดสาขา (`sameUnitOnly`)
    const id = `${target.targetType}:${target.targetId}:${isUnitScoped(who) ? customerId : ""}`;
    let hit = cache.get(id);
    if (!hit) cache.set(id, (hit = evaluateSensitiveAccess(ctx, who, { ...target, customerId }).then((d) => d.allowed)));
    return hit;
  };
}

// ───────────────────────── ปิดค่าในข้อความ ─────────────────────────

const GAP = "[^\\p{L}\\p{N}]{0,3}";
const esc = (s: string) => s.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

/** ปิดค่าดิบค่าหนึ่งในข้อความ — ไม่แยกตัวพิมพ์ · ค่าที่เป็นเบอร์: เขียนคั่น/ขึ้นต้น 0, 66, +66 ก็นับ */
export function cover(text: string, raw: string): string {
  const value = raw.trim();
  if (!value) return text;
  let out = text.replace(new RegExp(esc(value), "giu"), maskExternalId);
  const core = value.includes("@") ? "" : value.replace(/\D/g, "").replace(/^(?:0066|66|0)0?/, "");
  if (core.length >= 7) out = out.replace(new RegExp(`(?:(?:\\+|00)?66${GAP})?(?:0${GAP})?${core.split("").join(GAP)}`, "gu"), maskExternalId);
  return out;
}

/** รูปของเบอร์ (ไทย 9–10 หลัก · ต่างประเทศที่ขึ้นด้วย + หรือ 00) และอีเมล — จับค่าเก่าที่ไม่ตรงกับค่าปัจจุบันของสมาชิกแล้ว */
const PHONE_SHAPE = /(?<![A-Za-z\d]|[A-Za-z\d]-)(?:(?:\+|00)\d(?:[\s().-]{0,2}\d){6,14}|(?:66|0)(?:[\s().-]{0,2}\d){8,9})(?!\d)/gu;
const EMAIL_SHAPE = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

/** ค่าติดต่อที่ผู้เรียกดูไม่ได้ (null = ดูได้ ไม่ต้องปิด) */
export type HiddenContact = { phone: string[] | null; email: string[] | null };

export function coverContact(text: string, hidden: HiddenContact): string {
  let out = text;
  if (hidden.phone) out = hidden.phone.reduce(cover, out).replace(PHONE_SHAPE, maskExternalId);
  if (hidden.email) out = hidden.email.reduce(cover, out).replace(EMAIL_SHAPE, maskExternalId);
  return out;
}

type Named = { id: string; name: string; memberCode: string };
const NO_NAME = "สมาชิกไม่มีชื่อ";

/** ชื่อที่มีเบอร์/อีเมลที่ผู้เรียกดูไม่ได้ → รหัสสมาชิก (ค่าอื่นของแถวคงเดิม) · ใช้กับทุกคำตอบที่คืนรายการสมาชิก */
export async function coverNames<T>(actor: ApiActor, rows: T[]): Promise<T[]> {
  const list = rows as (T & Named)[];
  const gate = fieldGate(actor);
  const ctx = memberCtxOf(actor);
  const raw = await prisma.customer.findMany({ where: { id: { in: list.map((r) => r.id) }, tenantId: ctx.tenantId, memberSystemId: ctx.systemId }, select: { id: true, phone: true, phone2: true, email: true } });
  const byId = new Map(raw.map((r) => [r.id, r]));
  const out: T[] = [];
  for (const r of list) {
    const c = byId.get(r.id);
    const name = String(r.name ?? "");
    const all: HiddenContact = { phone: [c?.phone ?? "", c?.phone2 ?? ""], email: [c?.email ?? ""] };
    // ถามคำตัดสินเฉพาะแถวที่ชื่อมีเบอร์/อีเมลจริง
    const inName = { phone: coverContact(name, { ...all, email: null }) !== name, email: coverContact(name, { ...all, phone: null }) !== name };
    const deny = (inName.phone && (await gate("phone", r.id)) === false) || (inName.email && (await gate("email", r.id)) === false);
    out.push(deny ? { ...r, name: r.memberCode || NO_NAME } : r);
  }
  return out;
}

// ───────────────────────── ตัวกรองของรายชื่อ ─────────────────────────

/** กรองด้วยฟิลด์อ่อนไหว = ถามค่าได้ทีละคำถาม (กรองแล้วดูว่าใครโผล่) ⇒ ต้องดูค่าฟิลด์นั้นได้ · รวมตัวกรองที่มากับมุมมองที่บันทึกไว้ */
export const filterableByCaller: AppGuard = async ({ actor, input }) => {
  const own = Object.keys(input).filter((k) => k.startsWith("f."));
  const view = typeof input.viewId === "string" ? (await listSavedViews(memberCtxOf(actor), memberActorOf(actor))).find((v) => v.id === input.viewId) : undefined;
  const saved = (view?.filters ?? {}) as { f?: Record<string, unknown>; source?: unknown };
  // ค่าที่ส่งมาทับของมุมมองทั้งก้อน (เหมือน `listMembers`)
  const asked = (own.length > 0 ? own.map((k) => k.slice(2)) : Object.keys(saved.f ?? {})).map((key) => ({ key, path: own.length > 0 ? `f.${key}` : "viewId" }));
  if (input.source ?? saved.source) asked.push({ key: "source", path: input.source ? "source" : "viewId" });
  const gate = fieldGate(actor);
  for (const { key, path } of asked) {
    if ((await gate(key, "")) !== false) continue;
    throw new ApiError(403, "scope_missing", "ตัวกรองนี้ใช้ข้อมูลอ่อนไหวที่บัญชีของคุณดูไม่ได้ — ขอสิทธิ์ดูข้อมูลอ่อนไหวจากเจ้าของร้านก่อน", "This filter uses a sensitive field the account cannot read.", undefined, [{ path, message: "กรองด้วยข้อมูลอ่อนไหวไม่ได้" }]);
  }
};
