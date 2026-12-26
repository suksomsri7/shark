// assistant-limits.ts — ACC T7.6 วงเงินที่เลขา AI เสนอรายการเงินได้ต่อบทบาทบัญชี (ค่าตั้งของร้าน · ไม่ใช่ด่านกฎหมาย)
//   เก็บที่ `AccountSettings.assistantLimits` = { [roleKey]: satang | null } · ไม่มีคีย์ = ใช้เพดานอนุมัติของแต่ละคน (`_maxApproveSatang`)
//   ตัวบังคับใช้อยู่ที่ `src/lib/ai/account-fence.ts` (ตอนเสนอ: ผู้ถาม · ตอนยืนยัน: คนกด)
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R1 ◂
import { allRoles } from "./permissions-matrix";

export type BookCtx = { tenantId: string; systemId: string };

export type AssistantLimitRow = {
  roleKey: string;
  roleName: string;
  /** ค่าที่ร้านตั้ง (สตางค์) · null = ไม่จำกัด · undefined = ยังไม่ตั้ง (ใช้เพดานอนุมัติของแต่ละคน) */
  limitSatang: number | null | undefined;
  /** เพดานอนุมัติของบทบาท (แม่แบบ) — ค่าที่ใช้เมื่อร้านไม่ได้ตั้งวงเงินของเลขา */
  approveCapSatang: number | null;
  origin: "SHOP" | "APPROVE_CAP";
};

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export async function assistantLimitsView(ctx: BookCtx): Promise<{ rows: AssistantLimitRow[]; noteTh: string }> {
  const st = await tenantDb(ctx).accountSettings.findFirst({ where: { systemId: ctx.systemId }, select: { assistantLimits: true, accountRoles: true } });
  const limits = rec(st?.assistantLimits);
  const rows = allRoles(st?.accountRoles).map((r): AssistantLimitRow => {
    const has = Object.prototype.hasOwnProperty.call(limits, r.key);
    const v = limits[r.key];
    return {
      roleKey: r.key,
      roleName: r.name,
      limitSatang: has ? (typeof v === "number" ? v : null) : undefined,
      approveCapSatang: r.capSatang ?? null,
      origin: has ? "SHOP" : "APPROVE_CAP",
    };
  });
  return {
    rows,
    // H2-R1 ข้อ 4 ▸ วงเงินยังบังคับกับข้อเสนอจาก AI ภายนอก (account-fence) — ปิด AI ของเราเอง = อธิบายด้วยคำกลาง ◂
    noteTh: !ownAiEnabled()
      ? "วงเงินต่อรายการที่ AI ภายนอกซึ่งคนในบทบาทนั้นเชื่อมไว้เสนอได้ (และที่คนในบทบาทนั้นกดยืนยันรายการจาก AI ภายนอกได้) — ไม่ได้ตั้ง = ใช้เพดานอนุมัติของแต่ละคน · เป็นการควบคุมภายในของร้าน ไม่ใช่ข้อกำหนดทางกฎหมาย"
      : "วงเงินต่อรายการที่เลขาเสนอแทนคนในบทบาทนั้นได้ (และที่คนในบทบาทนั้นกดยืนยันแทนเลขาได้) — ไม่ได้ตั้ง = ใช้เพดานอนุมัติของแต่ละคน · เป็นการควบคุมภายในของร้าน ไม่ใช่ข้อกำหนดทางกฎหมาย",
  };
}

export type AssistantLimitsPatch = Record<string, number | null | "default">;

/** ตั้ง/ล้างวงเงินต่อบทบาท — "default" = ล้างค่า (กลับไปใช้เพดานอนุมัติ) · บทบาทที่ไม่มีจริง = ปฏิเสธ */
export async function saveAssistantLimits(ctx: BookCtx, patch: AssistantLimitsPatch): Promise<{ ok: true } | { ok: false; reason: string }> {
  const db = tenantDb(ctx);
  const st = await db.accountSettings.findFirst({ where: { systemId: ctx.systemId }, select: { id: true, assistantLimits: true, accountRoles: true } });
  const known = new Set(allRoles(st?.accountRoles).map((r) => r.key));
  const next: Record<string, number | null> = {};
  for (const [k, v] of Object.entries(rec(st?.assistantLimits))) if (v === null || typeof v === "number") next[k] = v as number | null;
  for (const [k, v] of Object.entries(patch)) {
    if (!known.has(k)) return { ok: false, reason: `ไม่พบบทบาทบัญชี "${k}" ในสมุดนี้` };
    if (v === "default") delete next[k];
    else if (v === null) next[k] = null;
    else if (Number.isInteger(v) && v >= 0) next[k] = v;
    else return { ok: false, reason: "วงเงินต้องเป็นจำนวนสตางค์ที่ไม่ติดลบ" };
  }
  if (st) await db.accountSettings.update({ where: { id: st.id }, data: { assistantLimits: next as Prisma.InputJsonValue } });
  else await db.accountSettings.create({ data: { assistantLimits: next } as unknown as Prisma.AccountSettingsCreateInput });
  return { ok: true };
}
