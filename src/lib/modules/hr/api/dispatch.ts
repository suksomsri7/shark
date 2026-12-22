// dispatch.ts — เส้นทางเดียวของทุกคำขอ REST ระบบงานบุคคล (ใบ H4.8)
//
// ตรรกะทั้งหมด (จับคู่ path · ด่านคีย์/ระบบ/เพดาน/สิทธิ์ · กันซ้ำ · ซอง · audit) อยู่ที่แกนกลาง `src/lib/api/dispatch.ts` (แช่แข็ง)
// ที่นี่เพิ่มอย่างเดียว (มติ 14 พ.ย. ข้อ 4): บอก actor ว่าคีย์ "ผูกระบบ HR ที่คำขอนี้ทำงานอยู่" ไหม
//   คีย์กลาง (ไม่ผูกระบบ) ที่ส่ง X-Shark-System มา และคีย์ของระบบอื่น ⇒ actor ไม่มีสิทธิ์ใดเลย ⇒ แกนตอบ 403 scope_missing
//   ไบต์เดียวกับคีย์ผูกระบบที่ไม่มี scope ของ HR — คีย์ที่ไม่ได้ออกจากหน้าตั้งค่า HR (เจ้าของร้าน + ยินยอมข้อมูลเงินเดือน) ใช้กับ HR ไม่ได้เลย
// รอบแก้ (มติ ข้อ 6 · รอบ 2 ข้อ 3): คำขอเขียนต้องเป็น Content-Type: application/json และไม่มีช่อง __proto__/constructor/prototype —
//   อ่านไว้ที่นี่ แต่ปฏิเสธใน op หลังด่านระบบ/เพดาน/สิทธิ์ของแกน (คีย์ระบบอื่น/ไม่มีสิทธิ์ ได้ 403 เหมือนการอ่านเสมอ)
// 🔴 ตรวจคีย์ที่นี่แค่ "อ่านว่าผูกระบบไหน" — การยืนยันตัวตน/หมดอายุ/เพิกถอนยังเป็นของแกน (คำตอบ 401 มาจากแกนเท่านั้น)
import { dispatch as coreDispatch, matchOpIn } from "@/lib/api/dispatch";
import type { ApiMethod } from "@/lib/api/op";
import { fail, newRequestId } from "@/lib/api/respond";
import type { ApiModuleConfig } from "@/lib/api/require";
import { verifyApiKeyDetailed } from "@/lib/api-keys/service";
import { hrApiKeyActor, type HrWriteVerdict } from "./actor";
import { HR_API_CONFIG } from "./config";
import { hrChannelRefusal } from "./http-errors";
import type { HrApiOp } from "./op";
import { HR_OPS } from "./registry";

/** คีย์ใน Authorization ใช้ได้ไหม + ผูกระบบไหน (null = ไม่ผูก) — ไม่ใช้ได้ = แกนตัดสินเอง (401) */
async function keyOf(req: Request): Promise<{ ok: boolean; systemId: string | null }> {
  const m = /^Bearer\s+(.+)$/i.exec((req.headers.get("authorization") ?? "").trim());
  const raw = m?.[1]?.trim();
  if (!raw) return { ok: false, systemId: null };
  const v = await verifyApiKeyDetailed(raw);
  return v.status === "ok" ? { ok: true, systemId: v.key.systemId } : { ok: false, systemId: null };
}

/** ชื่อช่องที่ไม่มีวันเป็นช่องของ HR — JSON.parse สร้างเป็น own property ได้ (มติรอบแก้ ข้อ 6) */
const POISON_KEYS = new Set(["__proto__", "constructor", "prototype"]);
function hasPoisonKey(v: unknown, depth = 0): string | null {
  if (depth > 20 || v === null || typeof v !== "object") return null;
  for (const k of Object.getOwnPropertyNames(v)) {
    if (POISON_KEYS.has(k)) return k;
    const inner = hasPoisonKey((v as Record<string, unknown>)[k], depth + 1);
    if (inner) return inner;
  }
  return null;
}

/**
 * อ่านเนื้อคำขอเขียนล่วงหน้า (ไม่ตัดสินที่นี่ — มติรอบแก้ 2 ข้อ 3): ผลไปกับ actor แล้ว op.ts ปฏิเสธหลังด่านของแกน
 *   Content-Type ไม่ใช่ application/json ⇒ 415 invalid_json · ช่อง __proto__/constructor/prototype ⇒ 422 validation
 */
async function writeVerdict(hit: ReturnType<typeof matchOpIn>, req: Request): Promise<HrWriteVerdict> {
  if (!hit || hit.op.kind === "read") return null;
  const ct = (req.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  let body: unknown = null;
  try {
    const t = await req.clone().text();
    body = t.trim() ? JSON.parse(t) : null;
  } catch {
    body = null; // JSON เสีย = 400 invalid_json ของแกน
  }
  return { badContentType: ct !== "application/json", poisonKey: hasPoisonKey(body) };
}

export async function dispatch(method: ApiMethod, req: Request, params: { path?: string[] }): Promise<Response> {
  // HRAPI-9-FIX (N2) ▸ ส่วนของ path ที่ถอดรหัส % ไม่ได้ (decodeURIComponent โยน) = 400 ซองปกติ — เดิมหลุดเป็น 500 ดิบ เพราะที่นี่จับคู่ path นอก try ของแกน ◂
  let hit: ReturnType<typeof matchOpIn>;
  try {
    hit = matchOpIn(HR_OPS, method, params.path ?? []);
  } catch {
    return fail(400, "validation", "ที่อยู่ของคำขอมีรหัส % ที่อ่านไม่ได้", "The request path has a malformed percent-encoding.", newRequestId());
  }
  const key = await keyOf(req);
  const write = key.ok ? await writeVerdict(hit, req) : null;
  const bound = key.systemId;
  const cfg: ApiModuleConfig = {
    ...HR_API_CONFIG,
    // แกนเรียกหลังด่านคีย์/ระบบ/เพดาน และก่อนด่าน scope + อ่านเนื้อคำขอ — โยน ApiError ที่นี่ = ซองปฏิเสธปกติ
    makeActor: (input) => {
      const actor = hrApiKeyActor({ ...input, bound: bound !== null && bound === input.systemId, write });
      // HRAPI-0 มติ R1: op ที่คีย์เรียกตรงไม่ได้ ตอบก่อน confirm/schema — ขาด scope ยังได้ scope_missing ของแกนตามเดิม
      const op = hit?.op as HrApiOp | undefined;
      const no = op && (op.hr.person || actor.can(op.action)) ? hrChannelRefusal(op, { key: true, via: "rest" }) : null;
      if (no) throw no;
      return actor;
    },
  };
  const res = await coreDispatch(HR_OPS, method, req, params, cfg);
  // HRAPI-9 ▸ คำตอบที่เป็นเนื้อไฟล์ (เลขบัญชี/เลขบัตร) ห้ามค้างในแคชตัวกลางใด ๆ — ทั้งสำเร็จและปฏิเสธ (แบบเดียวกับ route ดาวน์โหลดของหน้าจอ) ◂
  if (hit?.op.action === "hr.files.read") {
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("X-Content-Type-Options", "nosniff");
  }
  return res;
}
