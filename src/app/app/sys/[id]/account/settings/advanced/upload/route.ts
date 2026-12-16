// ACC T6.6 (เลน 2) — อัปโหลดรูปตราประทับ/ลายเซ็น: ฟอร์ม HTML ธรรมดา (multipart) → route handler → 303 กลับหน้าตั้งค่า
//   (ไม่ใช้ server action กับไฟล์: การ redirect หลัง action แบบ multipart ทำให้หน้าโหลดไม่ขึ้นบนเซิร์ฟเวอร์ http — พบตอนดูจอจริง)
import { loadAccountSystem } from "@/lib/modules/account/guard";
import { accountCan } from "@/lib/modules/account/access";
import { saveSignatureImage } from "@/lib/modules/account/print-assets";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = new URL(`/app/sys/${id}/account/settings/advanced`, req.url);
  back.searchParams.set("s", "templates");
  // audit 1214 S2-A (R2 ต่ำ) ▸ ฟอร์มนี้ส่งจากหน้าของเราเท่านั้น — Origin ต่างโดเมน = ปฏิเสธ (กัน CSRF ผ่านฟอร์ม multipart ข้ามเว็บ) ◂
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return new Response("forbidden", { status: 403 });
  const { auth, tenantId, systemId, userId } = await loadAccountSystem(id);
  // audit 1214 RV2 (A2 พบเพิ่ม) ▸ ไม่มีสิทธิ์ = 403 (เดิม ForbiddenError ใน route handler ⇒ 500) — แบบเดียวกับ ZIP สมุด/ชุดปิดบัญชี ◂
  if (!accountCan(auth, "account.settings.manage")) return new Response("forbidden", { status: 403 });
  const f = await req.formData();
  const kind = f.get("kind") === "stamp" ? "stamp" : "signature";
  const label = kind === "stamp" ? "ตราประทับ" : "ลายเซ็น";
  const file = f.get("file");
  let r: { ok: true; url: string | null } | { ok: false; reason: string };
  if (f.get("remove") === "1") r = await saveSignatureImage({ tenantId, systemId }, kind, null, userId);
  else if (!(file instanceof File) || file.size === 0) r = { ok: false, reason: "กรุณาเลือกไฟล์รูป" };
  else r = await saveSignatureImage({ tenantId, systemId }, kind, { data: new Uint8Array(await file.arrayBuffer()), contentType: file.type, filename: file.name }, userId);
  back.searchParams.set(r.ok ? "msg" : "err", r.ok ? (f.get("remove") === "1" ? "ลบรูปแล้ว" : `อัปโหลด${label}แล้ว — ใช้กับเอกสารที่ออกจากนี้ไป`) : r.reason);
  back.hash = "templates";
  // Location แบบ path (ไม่ใส่ host — host ของคำขอหลัง proxy อาจไม่ใช่ host ที่เบราว์เซอร์ใช้ ⇒ cookie หลุด)
  return new Response(null, { status: 303, headers: { Location: `${back.pathname}${back.search}${back.hash}` } });
}
