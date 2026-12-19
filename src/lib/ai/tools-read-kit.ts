// tools-read-kit.ts — ตัวช่วยร่วมของเครื่องมืออ่านชุด A (MCP batch A · 16 ธ.ค.) — booking · queue · chat · meeting · kb · coupon · inventory
//
// 🔴 ไฟล์นี้เบาโดยตั้งใจ: import ได้เฉพาะ core/db + ด่านของผู้ช่วย (ทะเบียน AI ต้องโหลดได้ในโหมดไร้ env — fitness F10)
//    บริการของโมดูลที่ลาก env/session มาด้วย ให้ไฟล์เครื่องมือแต่ละไฟล์ import แบบ lazy ตอนเรียก
// หลักเดียวกับ tools.ts: ขอบเขตสาขา = `actorBranches` (ความหมายเดียวกับ `requireUnit` → `canAccessUnit`) ·
//   อาร์กิวเมนต์ unitId เป็นแค่ตัวกรอง — ต้องผ่านการมองเห็นของผู้ถามก่อนเสมอ (ไม่ใช่ใบผ่าน)

import type { UnitType } from "@prisma/client";
import { prisma } from "@/lib/core/db";
import { actorProblem } from "./actor";
import { actorBranches } from "./tool-access";
import type { AiTool, ToolCtx } from "./tools";

export const asArgs = (args: unknown): Record<string, unknown> => (args && typeof args === "object" && !Array.isArray(args) ? (args as Record<string, unknown>) : {});

/** สตริงที่ตัดช่องว่างแล้ว · ไม่ใช่สตริง/ว่าง = "" */
export const str = (v: unknown, max = 200): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** จำนวนเต็มในช่วง [1, max] · ไม่ส่ง/ผิดรูป = def */
export function clampInt(v: unknown, def: number, max: number, min = 1): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(Math.max(Math.floor(n), min), max);
}

/** YYYY-MM-DD ที่เป็นวันจริง */
export function isDay(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return t.getUTCFullYear() === Number(m[1]) && t.getUTCMonth() === Number(m[2]) - 1 && t.getUTCDate() === Number(m[3]);
}

/** วันนี้ (เวลาไทย) YYYY-MM-DD */
export const todayBkk = (now = new Date()): string => new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);

/** เที่ยงคืนเวลาไทยของวันนั้น (UTC Date) */
export const bkkMidnight = (day: string): Date => new Date(`${day}T00:00:00+07:00`);

export const addDays = (day: string, n: number): string => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * วันเวลาไทย "2026-12-16T14:30" — 🔴 ต้องคง "T" ไว้: ตัวปิดเลขยาวของ runTool (`maskLongDigits` ใน tools.ts) มองตัวเลขที่คั่นด้วย
 *   ช่องว่าง/ขีดเป็นเลขก้อนเดียว ⇒ "2026-12-16 14:30" ถูกปิดเหลือ "••••••••14:30" (โมเดลไม่เห็นวันที่) · "T" ตัดก้อนให้เหลือ 8 หลัก ไม่ถูกปิด
 */
export function bkkDateTime(d: Date | null | undefined): string | null {
  if (!d || Number.isNaN(d.getTime())) return null;
  return new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16);
}

export const hhmm = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** ตัดข้อความยาว (นับตามตัวอักษรจริง) — คืน [ข้อความ, ถูกตัดไหม] */
export function cut(text: string | null | undefined, max: number): [string, boolean] {
  const chars = [...String(text ?? "")];
  return chars.length > max ? [`${chars.slice(0, max).join("")}…`, true] : [chars.join(""), false];
}

export const baht = (satang: number | null | undefined): number | null => (typeof satang === "number" && Number.isFinite(satang) ? Math.round(satang) / 100 : null);

export const json = (v: unknown): string => JSON.stringify(v);

/**
 * กิจการ (BusinessUnit) ชนิดนี้ (undefined = ทุกชนิด) ที่ผู้ถามเปิดได้ — ความหมายเดียวกับ `requireUnit` (canAccessUnit) ของหน้าเว็บ
 * `unitId` = ตัวกรอง (ต้องเป็นกิจการที่ผู้ถามเห็นอยู่แล้ว) · คีย์ API/OWNER/"*" = ทุกกิจการของร้าน (แบบ today_appointments)
 */
export const UNIT_CAP = 50;
/** รายการกิจการที่เห็น — `partial` = ร้านมีกิจการที่เห็นมากกว่า UNIT_CAP (คำตอบครอบคลุมแค่ UNIT_CAP แรก) */
export type VisibleUnits = { id: string; name: string }[] & { partial?: boolean };

export async function visibleUnitsOf(ctx: ToolCtx, type: UnitType | undefined, unitId?: string): Promise<VisibleUnits> {
  const branches = actorBranches(ctx.actor);
  const and: object[] = [{ tenantId: ctx.tenantId, ...(type ? { type } : {}) }];
  if (branches !== null) and.push({ id: { in: branches } });
  if (unitId) and.push({ id: unitId });
  const rows = await prisma.businessUnit.findMany({
    where: { AND: and },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true },
    take: UNIT_CAP + 1,
  });
  // MCP batch A fix ▸ เกินเพดาน = บอกว่าคำตอบไม่ครบ (ไม่ตัดเงียบ) — ผู้เรียกใส่ `unitsPartialNote` ในคำตอบ ◂
  return Object.assign(rows.slice(0, UNIT_CAP), rows.length > UNIT_CAP ? { partial: true } : {});
}

/** ส่วนเสริมของคำตอบเมื่อรายการกิจการถูกตัดที่เพดาน (ว่าง = ครบ) */
export const unitsPartialNote = (units: { partial?: boolean }): Record<string, unknown> =>
  units.partial ? { สาขาไม่ครบ: true, หมายเหตุสาขา: `ร้านนี้มีสาขาที่คุณดูได้มากกว่า ${UNIT_CAP} แห่ง — คำตอบนี้ครอบคลุม ${UNIT_CAP} แห่งแรกเท่านั้น ระบุ unitId เพื่อดูสาขาอื่น` } : {};

/** ข้อความเมื่อไม่มีกิจการที่เห็น — แยก "ระบุสาขาที่ไม่เห็น" จาก "ร้านไม่มีกิจการชนิดนี้" */
export const noUnitMessage = (label: string, unitId?: string): string =>
  json({ error: unitId ? `ไม่พบ${label}นี้ หรือคุณไม่มีสิทธิ์ดูสาขานี้` : `ยังไม่มี${label}ที่คุณดูได้` });

/** ห่อเครื่องมืออ่าน: ด่าน actor ซ้ำ (ทะเบียนห่อด้วย `guarded` อยู่แล้ว — ที่นี่สำหรับผู้ที่เรียก execute ตรง) */
export function readTool(def: AiTool["def"], exec: (ctx: ToolCtx, a: Record<string, unknown>) => Promise<string>): AiTool {
  return {
    def,
    async execute(ctx: ToolCtx, args: unknown): Promise<string> {
      const bad = actorProblem(ctx);
      if (bad) return json({ error: bad });
      return exec(ctx, asArgs(args));
    },
  };
}
