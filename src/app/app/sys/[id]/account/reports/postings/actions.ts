"use server";

// audit 1214 B2 (R3 กลาง 9) — ลองใหม่รายการลงบัญชีจากระบบอื่นที่ค้าง/ล้ม (หน้า รายงาน › รายการลงบัญชีที่ค้าง)
// สิทธิ์ = account.journal.adjust (ตัวเดียวกับ "ลงบัญชีเงินขาด/เกินปิดกะ" ของหน้า POS กับสมุดบัญชี — งานลงบัญชีจากระบบอื่นแบบเดียวกัน)
// ขั้น: รีเซ็ตแบบ CAS (posting-queue) → ประมวลผลทันทีผ่านทางเดียวกับ drain (lease + ตัวรับ idempotent) → บันทึก audit → กลับหน้าเดิมพร้อมผล

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadAccountSystem } from "@/lib/modules/account/guard";
import { assertAccountCan, writeAudit } from "@/lib/modules/account/access";
import { resetPostingEventsForRetry } from "@/lib/modules/account/posting-queue";
import { dispatchOutboxNow } from "@/lib/outbox-consumers";

export async function retryPostingsAction(formData: FormData): Promise<void> {
  const systemId = String(formData.get("systemId") ?? "").slice(0, 40);
  const back = `/app/sys/${systemId}/account/reports/postings`;
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.journal.adjust");
  const ids = formData.getAll("eventId").map(String).filter(Boolean);
  const { reset, skipped } = await resetPostingEventsForRetry({ tenantId, systemId }, ids);
  const result = reset.length ? await dispatchOutboxNow(reset) : {};
  const done = Object.values(result).filter((r) => r === "DONE").length;
  const failed = reset.length - done;
  await writeAudit({ tenantId, actorId: userId, action: "account.posting.retry", targetType: "AppSystem", targetId: systemId, after: { systemId, requested: ids.length, reset, skipped, result } });
  revalidatePath(back);
  const msg = reset.length === 0 ? "ไม่มีรายการที่ลองใหม่ได้ (สำเร็จไปแล้ว หรือระบบกำลังประมวลผลอยู่)" : `ลองใหม่ ${reset.length} รายการ · สำเร็จ ${done}${failed ? ` · ยังไม่สำเร็จ ${failed} (ดูสาเหตุในรายการ)` : ""}`;
  redirect(`${back}?${failed && !done ? "err" : "msg"}=${encodeURIComponent(msg)}`);
}
