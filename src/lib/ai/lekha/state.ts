// state.ts — "ร้านนี้ใช้ Lekha AI ได้ไหม" ตัวถามเดียวของ Lekha AI v2 (ใบ W02 · W01)
//
// ต่อร้านเสมอ ไม่มีค่าตั้งใดเปิดทุกร้านพร้อมกัน · ไม่ขึ้นกับสวิตช์เดิมของทั้งแพลตฟอร์ม (core/own-ai.ts) และไม่เปลี่ยนมัน
// 🔴 ปิดไว้ก่อนเสมอ: ค่าร้านใช้ไม่ได้ · ร้านไม่มีจริง/ถูกระงับ · อ่านสถานะล้ม/ค้าง/รูปเพี้ยน = ปิด (ไม่โยน)
import { prisma, tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";

export type LekhaAiOffReason =
  | "bad_tenant" // ไม่บอกร้าน/ค่าร้านใช้ไม่ได้
  | "unknown_shop"
  | "shop_inactive" // ร้านถูกระงับ/ปิด/รอลบ
  | "platform_off" // แพลตฟอร์มพักทุกร้าน
  | "not_allowed" // แพลตฟอร์มยังไม่อนุญาตร้านนี้
  | "paused" // แพลตฟอร์มพักร้านนี้
  | "not_opened" // ร้านยังไม่เปิดเอง
  | "state_unreadable";
export type LekhaAiState = { on: true } | { on: false; reason: LekhaAiOffReason };
/** แหล่งสถานะ — ของจริงตัวเดียวคือ `shopStateSource` ข้างล่าง · ข้อสอบเสียบตัวปลอมผ่าน `createLekhaModelGate` (ห้ามใช้ใน src/ · LAI-2.7) */
export type LekhaAiStateSource = (tenantId: string) => Promise<LekhaAiState>;

export const STATE_TIMEOUT_MS = 5_000;
const off = (reason: LekhaAiOffReason): LekhaAiState => ({ on: false, reason });

/** รหัสร้านที่ใช้ได้: ข้อความตรงตัว ไม่มีช่องว่าง/อักขระพิเศษ (รับ object/array จาก JSON ไม่ได้ — กัน where แบบ {not:""}) */
export function isTenantId(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);
}

/**
 * แหล่งจริง = ตาราง LekhaAiShop (เขียนได้เฉพาะ scripts/lekha-ai-shop.mts): แพลตฟอร์มอนุญาต + ร้านเปิด + ไม่ถูกพัก
 *   ตาราง/client ยังไม่มี (โค้ดขึ้นก่อน migration) = โยน ⇒ `readLekhaAiState` ตอบปิด · ไม่มีแคช: พักร้านมีผลในการเรียกครั้งถัดไป
 */
const shopStateSource: LekhaAiStateSource = async (tenantId) => {
  const r = await tenantDb({ tenantId }).lekhaAiShop.findFirst({ where: { tenantId }, select: { allowedAt: true, openedAt: true, pausedAt: true } });
  if (!r?.allowedAt) return off("not_allowed");
  if (r.pausedAt) return off("paused");
  return r.openedAt ? { on: true } : off("not_opened");
};

async function read(source: LekhaAiStateSource, tenantId: string): Promise<LekhaAiState> {
  const s: unknown = await source(tenantId);
  if (!s || typeof s !== "object" || typeof (s as { on?: unknown }).on !== "boolean") throw new Error("รูปสถานะไม่ถูกต้อง");
  if (!(s as LekhaAiState).on) return off((s as { reason?: LekhaAiOffReason }).reason ?? "not_allowed");
  // ไม่ว่าแหล่งตอบอะไร ร้านต้องมีจริงและใช้งานอยู่
  const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { status: true } });
  if (!t) return off("unknown_shop");
  return t.status === "ACTIVE" ? { on: true } : off("shop_inactive");
}

const NOTE_WAIT_MS = 300;
/** จดเหตุการณ์แบบรอไม่เกิน 300 มิลลิวินาที: ปล่อยลอยไม่ได้ (Vercel หยุดงานหลังตอบ) · รอจนจบไม่ได้ (ฐานค้างแล้วคำตอบ "ปิด" จะค้างตาม) */
export async function noteOps(message: string, tenantId: string, detail: string): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    logOps("WARN", "lekha-ai", message, { tenantId, detail }).catch(() => {}),
    new Promise<void>((done) => {
      timer = setTimeout(done, NOTE_WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
}

/** ถามสถานะจากแหล่งที่ให้ แบบปิดเมื่อสงสัย — ไม่โยน ไม่จำผล */
export async function readLekhaAiState(source: LekhaAiStateSource, tenantId: unknown, timeoutMs = STATE_TIMEOUT_MS): Promise<LekhaAiState> {
  if (!isTenantId(tenantId)) return off("bad_tenant");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      read(source, tenantId),
      new Promise<never>((_, no) => {
        timer = setTimeout(() => no(new Error("อ่านสถานะเกินเวลา")), timeoutMs);
      }),
    ]);
  } catch (e) {
    await noteOps("อ่านสถานะ Lekha AI ของร้านไม่ได้ — ถือว่าปิด", tenantId, e instanceof Error ? e.name : "unknown");
    return off("state_unreadable");
  } finally {
    clearTimeout(timer);
  }
}

/** สถานะ Lekha AI ของร้านนี้ ณ ตอนนี้ (อ่านสดทุกครั้ง) */
export function lekhaAiStateOf(tenantId: string): Promise<LekhaAiState> {
  return readLekhaAiState(shopStateSource, tenantId);
}

/** แหล่งจริงสำหรับประตูโมเดล */
export const defaultStateSource: LekhaAiStateSource = shopStateSource;
