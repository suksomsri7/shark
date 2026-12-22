// ops/settings-shared.ts — ของกลางของ op ค่าตั้งงานบุคคล (ใบ HRAPI-5): คำปฏิเสธของบริการ → HTTP · ด่านของคน · ข้อความการ์ด "เดิม → ใหม่"
//   บริการตัดสินสิทธิ์/สาขา/ค่าเองทุกตัว — ด่านที่นี่มีไว้ให้ปฏิเสธ "ก่อนสร้าง/ก่อนจอง" ข้อเสนอ ไม่ใช่แทนบริการ
import { z } from "zod";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { tenantDb } from "@/lib/core/db";
import { hrOpViewer } from "../actor";
import { hrForbidden, hrNotFound, hrStateConflict, hrUnprocessable } from "../http-errors";
import { change, HR_ID, line, typed, type HrCardLine, type HrTarget, type HrTargetCtx } from "../op";
import { LEAVE_PRESET_TEXT } from "../../leave-presets";
import { HR_UNIT_NOT_FOUND_TEXT, hrScopeOf, isAllBranches } from "../../scope";
import { LABOR_TEXT } from "../../labor-rules";
import { SETTINGS_TEXT } from "../../settings";

export const SETTINGS_TEST = "qc-hr-api-5";
export const ID = HR_ID;
export const UNIT = ID.nullable().optional();
/** อย่างน้อยหนึ่งช่อง (PATCH ว่าง = 422 ไม่ใช่ "สำเร็จ" ลวง) */
export const notEmpty = (v: object): boolean => Object.values(v).some((x) => x !== undefined);
export const NOT_EMPTY = { message: "ต้องส่งอย่างน้อย 1 ช่องที่ต้องการเปลี่ยน" };

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
/** ข้อความบรรทัดเดียวแบบช่อง <input> ของหน้าจอ — ขึ้นบรรทัด/อักขระควบคุม = 422 (หน้าจอพิมพ์ไม่ได้ และเปิดแก้ครั้งถัดไปค่าจะเปลี่ยนเอง · F4 N4) */
export const oneLine = (min: number, max: number, forbid = "") =>
  z.string().trim().min(min).max(max).refine((s) => !CONTROL.test(s) && ![...forbid].some((c) => s.includes(c)), { message: `ใช้ข้อความบรรทัดเดียว${forbid ? ` และไม่มีเครื่องหมาย ${forbid}` : ""}` });

// ── ต้องมีคนกดยืนยัน (คีย์เรียก REST ตรง) ──
/** ช่องนี้/ทิศทางนี้คีย์สั่งเองไม่ได้ (op ที่เหลือยังสั่งตรงได้) — ตอบแบบเดียวกับ op ที่เป็น tool อย่างเดียว พร้อมบอกเครื่องมือที่ใช้เสนอแทน */
export const needsPerson = (th: string, en: string, tool?: string): ApiError => nothingWritten(new ApiError(403, "human_confirmation_required", th, en, tool ? `ใช้เครื่องมือ ${tool} (MCP /api/v1/mcp)` : undefined));

// ── ด่านของคน (ใช้เป็น hr.personGate) ──
/** ปุ่มทุกปุ่มของหน้าตั้งค่า = OWNER หรือ hr.employee.create (settings.ts canManageHrSettings) — ประกาศชัดทุก op ไม่พึ่งค่าปริยาย */
export const SETTINGS_KEYS = ["hr.employee.create"] as const;

// ── คำปฏิเสธของบริการ → HTTP ──
const FORBIDDEN: ReadonlySet<string> = new Set([SETTINGS_TEXT.noPermission, SETTINGS_TEXT.otherUnit, SETTINGS_TEXT.shopWide]);
const DUPLICATE: ReadonlySet<string> = new Set([SETTINGS_TEXT.shiftDup, SETTINGS_TEXT.policyDup, SETTINGS_TEXT.holidayDup, LEAVE_PRESET_TEXT.exists]);
/** ฐานข้อมูลสะดุด: ไม่รู้ว่าเขียนไปแล้วหรือยัง (OT · รอบลงเวลา · วงจรพนักงาน · LINE ใช้ข้อความเดียวกับ SETTINGS_TEXT.failed) */
const FAILED: ReadonlySet<string> = new Set([SETTINGS_TEXT.failed, LABOR_TEXT.settingsFailed]);
const LOCKED: ReadonlySet<string> = new Set([SETTINGS_TEXT.yearStartLocked, SETTINGS_TEXT.quotaBelowUsed, SETTINGS_TEXT.paidLocked]);
const forbidden = (th: string): ApiError => hrForbidden(th, "The HR settings screen does not allow this for the acting person. See message_th.");

/** ผลของบริการค่าตั้ง — ปฏิเสธ = โยน ApiError · `noRight` = ข้อความ "ไม่มีสิทธิ์" เฉพาะของบริการนั้น */
export function assertSaved<T extends { ok: true }>(r: T | { ok: false; reason: string }, noRight: readonly string[] = []): asserts r is T {
  if (r.ok) return;
  const th = r.reason;
  if (FAILED.has(th)) throw new ApiError(503, "upstream_unavailable", th, "The settings could not be saved right now. Read them again before retrying."); // ไม่ติดธง: ไม่รู้ว่าเขียนไปแล้วหรือยัง
  if (FORBIDDEN.has(th) || noRight.includes(th)) throw forbidden(th);
  if (th === SETTINGS_TEXT.notFound) throw hrNotFound();
  if (th === HR_UNIT_NOT_FOUND_TEXT) throw unitNotFound();
  if (DUPLICATE.has(th)) throw nothingWritten(new ApiError(409, "duplicate", th, "The same item already exists. See message_th."));
  if (LOCKED.has(th)) throw hrStateConflict(th);
  throw hrUnprocessable(th);
}
export const unitNotFound = (): ApiError => nothingWritten(new ApiError(404, "not_found", HR_UNIT_NOT_FOUND_TEXT, "No such branch in this shop."));

/** ผู้กระทำแก้ของชิ้นนี้ไม่ได้ — ตอนเสนอ = บอกเหตุผล · ตอนกดยืนยัน = สะพานแปลงเป็น "ไม่มีสิทธิ์" ข้อเสนอคงอยู่ให้ผู้มีสิทธิ์กด */
export const noRight = (th: string): never => {
  throw forbidden(th);
};

// ── สาขา ──
export const SHOP_WIDE = "ทั้งร้าน"; // ไม่มี « » ⇒ แยกจากสาขาที่ตั้งชื่อว่า "ทั้งร้าน"
/** สาขาปลายทางของการเขียน (null = ทั้งร้าน) ต้องเป็นสาขาของร้านในขอบเขตของผู้กระทำ — ไม่ใช่ = โยน · คืนชื่อสาขา */
export async function assertWriteUnit(c: HrTargetCtx, unitId: unknown): Promise<string> {
  const id = typeof unitId === "string" && unitId.trim() ? unitId.trim() : null;
  const scope = hrScopeOf(await hrOpViewer(c.actor));
  if (id === null) return isAllBranches(scope) ? SHOP_WIDE : noRight(SETTINGS_TEXT.shopWide);
  const u = await tenantDb({ tenantId: c.ctx.tenantId }).businessUnit.findFirst({ where: { id, tenantId: c.ctx.tenantId }, select: { name: true } });
  if (!u) throw unitNotFound();
  if (scope.unitIds !== "*" && !scope.unitIds.includes(id)) return noRight(SETTINGS_TEXT.otherUnit);
  return typed(u.name) ?? "สาขาที่ไม่มีชื่อ";
}
/** แถวเดิม (สาขาจากฐาน) → เป้าหมายของข้อเสนอ · ไม่มีแล้ว = gone · แถวของสาขาอื่น = เหมือนไม่มี (หน้าจอก็ไม่แสดง) · แถวทั้งร้านที่คนจำกัดสาขาแก้ไม่ได้ = บอกเหตุผล */
export async function rowTarget(c: HrTargetCtx, row: { unitId: string | null } | null, label: (scope: string) => string): Promise<HrTarget> {
  if (!row) return { ok: false, gone: true };
  const scope = hrScopeOf(await hrOpViewer(c.actor));
  if (scope.unitIds !== "*") {
    if (row.unitId === null) return noRight(SETTINGS_TEXT.shopWide);
    if (!scope.unitIds.includes(row.unitId)) return { ok: false };
  }
  if (c.input.unitId !== undefined) await assertWriteUnit(c, c.input.unitId); // ย้ายสาขา: ปลายทางต้องอยู่ในขอบเขตด้วย
  return { ok: true, label: label(await unitName(c, row.unitId)) };
}
export async function unitName(c: HrTargetCtx, unitId: string | null): Promise<string> {
  if (!unitId) return SHOP_WIDE;
  const u = await tenantDb({ tenantId: c.ctx.tenantId }).businessUnit.findFirst({ where: { id: unitId, tenantId: c.ctx.tenantId }, select: { name: true } });
  return u ? (typed(u.name) ?? "สาขาที่ไม่มีชื่อ") : "สาขาที่ไม่พบ";
}

// ── บรรทัดการ์ด (hr.card) ──
/** [ชื่อช่องใน input, ป้ายไทย, แปลงค่าเป็นข้อความ] */
export type Field = readonly [key: string, label: string, fmt: (v: never) => string | null];
export const onOff = (b: unknown): string => (b === true ? "เปิด" : "ปิด");
export const hm = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const minutes = (v: unknown): string => `${String(v)} นาที`;
/** ข้อความที่คนพิมพ์ → «…» (card.ts typed) */
export const text = (v: string | null): string | null => typed(v);
export const plain = (v: unknown): string | null => (v === null ? null : String(v));
/** ของใหม่: ทุกช่องที่ส่งมา + ค่าที่ระบบเติมให้ (defaults) */
export function newLines(c: HrTargetCtx, fields: readonly Field[], defaults: Record<string, unknown> = {}): HrCardLine[] {
  const v = { ...defaults, ...Object.fromEntries(Object.entries(c.input).filter(([, x]) => x !== undefined)) };
  return fields.filter(([k]) => v[k] !== undefined).map(([k, l, f]) => line(k, l, f(v[k] as never)));
}
/** ของเดิม: ทุกช่องที่ส่งมา "เดิม → ใหม่" */
export const changeLines = (c: HrTargetCtx, fields: readonly Field[], before: object | null): HrCardLine[] =>
  fields.filter(([k]) => c.input[k] !== undefined).map(([k, l, f]) => (before ? change(k, l, f((before as Record<string, unknown>)[k] as never), f(c.input[k] as never)) : line(k, l, f(c.input[k] as never))));
/** บรรทัดเตือน/ผลที่ตามมา (ไม่ใช่ช่องของ input) */
export const note = (th: string): HrCardLine => ({ f: [], th });
/** ช่อง "สาขา" ของแถว — โหลดชื่อเดิม/ใหม่ไว้ก่อน */
export async function unitField(c: HrTargetCtx, before: string | null): Promise<Field> {
  const names = new Map<string | null, string>();
  for (const id of [before, (c.input.unitId as string | null | undefined) ?? null]) names.set(id, await unitName(c, id));
  return ["unitId", "สาขา", (v: string | null) => names.get(v) ?? SHOP_WIDE];
}
export const fingerprint = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) && typeof (x as { toFixed?: unknown }).toFixed !== "function" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, (x as Record<string, unknown>)[k]])) : x));
