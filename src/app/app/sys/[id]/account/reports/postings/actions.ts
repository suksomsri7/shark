"use server";

// audit 1214 B2 (R3 กลาง 9) — ลองใหม่รายการลงบัญชีจากระบบอื่นที่ค้าง/ล้ม (หน้า รายงาน › รายการลงบัญชีที่ค้าง)
// สิทธิ์ = account.journal.adjust (ตัวเดียวกับ "ลงบัญชีเงินขาด/เกินปิดกะ" ของหน้า POS กับสมุดบัญชี — งานลงบัญชีจากระบบอื่นแบบเดียวกัน)
// ขั้น: รีเซ็ตแบบ CAS (posting-queue) → ประมวลผลทันทีผ่านทางเดียวกับ drain (lease + ตัวรับ idempotent) → บันทึก audit → กลับหน้าเดิมพร้อมผล

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadAccountSystem } from "@/lib/modules/account/guard";
import { assertAccountCan, writeAudit } from "@/lib/modules/account/access";
import { acknowledgePostingEvents, POSTING_ACK_REASON_MIN, resetPostingEventsForRetry } from "@/lib/modules/account/posting-queue";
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

// audit 1214 RV3 (M2) — "รับทราบ/ปิดรายการ" ของรายการที่ลงไม่ได้จริง: เลิกกันปิดงวด (ยังแสดงในรายการ) · สิทธิ์ = account.period.close (ตัวเดียวกับปิดงวด) ·
//   ต้องมีเหตุผล · audit `account.posting.ack` ผู้กดจริง + เหตุผล + id ที่รับทราบได้
export async function ackPostingsAction(formData: FormData): Promise<void> {
  const systemId = String(formData.get("systemId") ?? "").slice(0, 40);
  const back = `/app/sys/${systemId}/account/reports/postings`;
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.period.close");
  const ids = formData.getAll("eventId").map(String).filter(Boolean);
  const reason = String(formData.get("reason") ?? "");
  const r = await acknowledgePostingEvents({ tenantId, systemId }, ids, { userId, reason });
  if (r.reasonTooShort) redirect(`${back}?err=${encodeURIComponent(`กรอกเหตุผลที่รับทราบ (อย่างน้อย ${POSTING_ACK_REASON_MIN} ตัวอักษร)`)}`);
  await writeAudit({ tenantId, actorId: userId, action: "account.posting.ack", targetType: "AppSystem", targetId: systemId, after: { systemId, requested: ids, acked: r.acked, skipped: r.skipped, reason: reason.trim().slice(0, 300) } });
  revalidatePath(back);
  redirect(`${back}?${r.acked.length ? "msg" : "err"}=${encodeURIComponent(r.acked.length ? `รับทราบ ${r.acked.length} รายการ — ไม่กันปิดงวดแล้ว` : "ไม่มีรายการที่รับทราบได้ (รับทราบได้เฉพาะรายการที่ล้มถาวร)")}`);
}

// audit 1214 RV3 (SF7) — ลงบัญชีรอบเงินเดือนที่อนุมัติแล้วแต่ไม่ได้ลง (การเชื่อมสมุดชี้มาที่เล่มนี้แล้ว) · สิทธิ์ = account.journal.adjust (เท่าลองใหม่)
export async function postPayrollRunAction(formData: FormData): Promise<void> {
  const systemId = String(formData.get("systemId") ?? "").slice(0, 40);
  const hrSystemId = String(formData.get("hrSystemId") ?? "").slice(0, 40);
  const runId = String(formData.get("runId") ?? "").slice(0, 40);
  const back = `/app/sys/${systemId}/account/reports/postings`;
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.journal.adjust");
  const hr = await import("@/lib/modules/hr");
  const own = (await hr.unpostedPayrollRunsForBook(tenantId, systemId)).find((x) => x.runId === runId && x.hrSystemId === hrSystemId);
  const r = own?.postable ? await hr.postUnpostedPayrollRun({ tenantId, systemId: hrSystemId }, runId, systemId) : { ok: false as const, reason: own?.why ?? "ไม่พบรอบจ่ายที่ลงบัญชีได้ในสมุดนี้" };
  await writeAudit({ tenantId, actorId: userId, action: "account.payroll.post_late", targetType: "HrPayrollRun", targetId: runId, after: { systemId, hrSystemId, ...(r.ok ? { entryId: r.entryId } : { error: r.reason }) } });
  revalidatePath(back);
  redirect(`${back}?${r.ok ? "msg" : "err"}=${encodeURIComponent(r.ok ? `ลงบัญชีเงินเดือนงวด ${own?.periodKey ?? ""} แล้ว` : r.reason)}`);
}
