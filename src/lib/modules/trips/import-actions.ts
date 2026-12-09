"use server";
// ─────────────────────────────────────────────────────────────
// trips/import-actions.ts — server action ของจอนำเข้าจาก Excel/CSV (RUN TRIPS T1.10d · ใบ T1.10 มติรอบ 7)
// ทุกตัว: requireUnit (หน่วยของร้านที่เข้าได้ ไม่งั้น 404) → หน่วย TRIPS → assertCan trips.import → บริการนำเข้า
//   (บริการตรวจซ้ำทุกด่านจากสมาชิกภาพสด: หน่วย/ร้าน · trips.import · สิทธิ์ปลายทางต่อชนิด · ย้อน = สิทธิ์ย้อนต่อชนิด)
// 🔴 "use server" ⇒ ส่งออกเฉพาะ async function · unitId มาจาก slug ของหน้าเสมอ (ไม่รับจากผู้เรียก)
// 🔴 ไฟล์: จำกัดขนาดแข็งที่นี่ (≤ 10 MB = เพดานสูงสุดของค่าตั้ง) ก่อนอ่านไบต์ · ขนาดตามค่าตั้งร้าน + ชนิดไฟล์ (ตัดสินจากไบต์) ตรวจที่บริการ
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { ForbiddenError, assertCan, type MembershipCtx } from "@/lib/core/rbac";
import {
  applyTripImport,
  canImportTripKind,
  previewTripImport,
  undoTripImport,
  uploadTripImport,
  type TripImportApplyResult,
  type TripImportFail,
  type TripImportPreviewResult,
  type TripImportUndoResult,
  type TripImportUploadResult,
} from "./import";

type Guarded = { ctx: { tenantId: string; actorUserId: string }; unitId: string };
const FAIL = (code: string, th: string, en: string): TripImportFail => ({ ok: false, code, reason: th, reasonEn: en });
const NO_RIGHT = () => FAIL("FORBIDDEN", "บัญชีนี้ยังไม่ได้รับสิทธิ์นำเข้าข้อมูล — ติดต่อเจ้าของร้านหรือผู้จัดการ", "This account cannot import data. Ask the owner or a manager.");
const NOT_TRIPS = () => FAIL("NOT_FOUND", "ไม่พบหน่วยทัวร์นี้", "This tour unit was not found.");
/** เพดานแข็งของไฟล์ที่ action รับ (ค่าสูงสุดของ trips.import.maxFileBytes) — ค่าตั้งร้านตรวจซ้ำที่บริการ */
const HARD_MAX_BYTES = 10_000_000;

async function guard(unitSlug: string): Promise<Guarded | TripImportFail> {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  if (unit.type !== "TRIPS") return NOT_TRIPS();
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  try {
    assertCan(m, { module: "trips", action: "trips.import", unitId: unit.id });
  } catch (e) {
    if (e instanceof ForbiddenError) return NO_RIGHT();
    throw e;
  }
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id };
}
const isFail = (x: unknown): x is TripImportFail => typeof x === "object" && x !== null && (x as { ok?: unknown }).ok === false;
const rec = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

/** ขั้น 1: อัปโหลด (FormData: file · kind · sheet?) */
export async function uploadTripImportAction(unitSlug: string, form: FormData): Promise<TripImportUploadResult | TripImportFail> {
  const g = await guard(unitSlug);
  if (isFail(g)) return g;
  const kind = form instanceof FormData ? str(form.get("kind"), 40) : "";
  // สิทธิ์ของชนิด (ปลายทาง) ก่อนรับไฟล์ — ผู้มีแค่ trips.import ส่งไฟล์ตรงทาง HTTP ไม่เกิดร่าง
  if (!(await canImportTripKind(g.ctx, { unitId: g.unitId, kind }))) return NO_RIGHT();
  const file = form instanceof FormData ? form.get("file") : null;
  if (!(file instanceof File) || file.size === 0) return FAIL("EMPTY_FILE", "ไม่มีไฟล์ หรือไฟล์ว่าง — เลือกไฟล์ .xlsx หรือ .csv", "No file, or the file is empty. Choose an .xlsx or .csv file.");
  if (file.size > HARD_MAX_BYTES)
    return FAIL("FILE_TOO_LARGE", "ไฟล์ใหญ่เกินที่ระบบรับ — แบ่งเป็นหลายไฟล์ หรือลบคอลัมน์ที่ไม่ใช้", "The file is larger than the system accepts. Split it or remove unused columns.");
  const data = new Uint8Array(await file.arrayBuffer());
  const sheet = str(form.get("sheet"), 120).trim();
  return uploadTripImport(g.ctx, { unitId: g.unitId, kind, fileName: str(file.name, 200), data, ...(sheet ? { sheet } : {}) });
}

/** ขั้น 3: ตรวจก่อนนำเข้า (การจับคู่ + ตัวเลือก + แถวที่ข้าม/ติ๊ก) */
export async function previewTripImportAction(unitSlug: string, input: unknown): Promise<TripImportPreviewResult | TripImportFail> {
  const g = await guard(unitSlug);
  if (isFail(g)) return g;
  const i = rec(input);
  return previewTripImport(g.ctx, { unitId: g.unitId, batchId: str(i.batchId, 64), mapping: i.mapping, options: i.options });
}

/** ขั้น 4: นำเข้า (เรียกซ้ำด้วยคีย์เดิมจนได้ APPLIED · ทีละ ≤ 100 แถว) */
export async function applyTripImportAction(unitSlug: string, input: unknown): Promise<TripImportApplyResult | TripImportFail> {
  const g = await guard(unitSlug);
  if (isFail(g)) return g;
  const i = rec(input);
  return applyTripImport(g.ctx, { unitId: g.unitId, batchId: str(i.batchId, 64), previewHash: str(i.previewHash, 128), idempotencyKey: str(i.idempotencyKey, 90) });
}

/** ย้อนทั้งไฟล์ / ย้อนเฉพาะที่ย้อนได้ (การจอง) */
export async function undoTripImportAction(unitSlug: string, input: unknown): Promise<TripImportUndoResult | TripImportFail> {
  const g = await guard(unitSlug);
  if (isFail(g)) return g;
  const i = rec(input);
  return undoTripImport(g.ctx, { unitId: g.unitId, batchId: str(i.batchId, 64), reason: str(i.reason, 500), partial: i.partial === true });
}
