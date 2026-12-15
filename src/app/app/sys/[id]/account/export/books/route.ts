import { contentDisposition } from "@/lib/core/content-disposition";
import { loadAccountSystem } from "@/lib/modules/account/guard";
import { assertAccountCan } from "@/lib/modules/account/access";
import { buildBooksArchive } from "@/lib/modules/account/books-export";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { logTenantDeletion } from "@/lib/platform/pdpa";

// ACC T4.5 (K2 K6 G1) — ดาวน์โหลดสมุดบัญชีที่พิมพ์ได้ + ไฟล์แนบ (ZIP) ก่อนลบร้าน/ยกเลิกบริการ
//   สิทธิ์ = ดูรายงาน (account.report.view) · ทุกครั้งที่ส่งออกลง log การลบร้าน (EXPORTED · ใคร · สมุด · จำนวน) — หน้าขอลบร้านอ่าน "ส่งออกแล้วเมื่อ"
//   ?attachments=0 = ไม่รวมไฟล์แนบ (ไฟล์เล็ก)
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { auth, tenantId, systemId, userId } = await loadAccountSystem(id);
  assertAccountCan(auth, "account.report.view");
  // audit 1214 S2-A (R2 กลาง 20) ▸ ZIP มีสมุดรายวัน + เอกสารทั้งสองฝั่ง (+ ไฟล์แนบ) ⇒ ต้องดูได้ครบทุกส่วนที่อยู่ในไฟล์ ◂
  assertAccountCan(auth, "account.journal.view");
  assertAccountCan(auth, "account.doc.view");
  assertAccountCan(auth, "account.expense.view");
  const url = new URL(req.url);
  const includeAttachments = url.searchParams.get("attachments") !== "0";
  if (includeAttachments) assertAccountCan(auth, "account.document.manage");
  // audit 1214 S2-A (R2 กลาง 20) ▸ สร้างไฟล์ได้ถึง 200MB ต่อครั้ง ⇒ เพดาน 5 ครั้ง/ชม. ต่อคนต่อสมุด ◂
  const rl = await checkRateLimitDb(`acct:books-export:${systemId}:${userId ?? "?"}`, { limit: 5, windowMs: 60 * 60_000 });
  if (!rl.ok) return new Response(`ส่งออกถี่เกินไป — ลองใหม่ในอีก ${rl.retryAfterSec ?? 60} วินาที`, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec ?? 60) } });
  const { zip, summary, filename } = await buildBooksArchive({ tenantId, systemId }, { includeAttachments });
  // audit 1214 S2-A (R2 กลาง 20) ▸ บันทึก "ส่งออกแล้ว" ของการลบร้านเฉพาะการกดดาวน์โหลดจากหน้าความเป็นส่วนตัว (?download=1) — ไม่ใช่ทุก GET ◂
  if (url.searchParams.get("download") === "1") await logTenantDeletion(tenantId, "EXPORTED", userId ?? null, { systemId, ...summary });
  return new Response(new Uint8Array(zip), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": contentDisposition(filename, { fallback: "books.zip" }),
      "cache-control": "no-store",
    },
  });
}
