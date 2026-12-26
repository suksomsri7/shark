"use server";
// ACC T7.9 (Job C) — ⋯ "พักการตามหนี้" / "เลิกพัก" บนหน้าเอกสาร · สิทธิ์เดียวกับ "เตือนชำระ" (account.payment.record)
import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R1 ▸ ข้อความตามสวิตช์ AI ของเราเอง ◂
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { loadAccountSystem } from "./guard";
import { assertAccountCan } from "./access";
import { setCollectionHold } from "./collection-hold";

const trim = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

export async function setCollectionHoldAction(formData: FormData) {
  const systemId = trim(formData.get("systemId"), 40);
  const id = trim(formData.get("id"), 40);
  const hold = trim(formData.get("hold"), 2) === "1";
  const reason = trim(formData.get("reason"), 300);
  const backTo = trim(formData.get("backTo"), 300);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.payment.record");
  const res = await setCollectionHold({ tenantId, systemId }, id, { hold, reason, actorId: userId, actorType: "USER" });
  // 🔴 ปลายทางต้องเป็นเส้นทางภายในเสมอ (กัน open redirect)
  const safeBack = backTo.startsWith("/app/") ? backTo : `/app/sys/${systemId}/account`;
  revalidatePath(safeBack);
  redirect(
    res.ok
      ? `${safeBack}?msg=${encodeURIComponent(hold ? `พักการตามหนี้ของใบนี้แล้ว — ${ownAiEnabled() ? "เลขาและ" : ""}การเตือนชำระจะไม่ทวง (อายุหนี้ยังแสดงยอด)` : "เลิกพักการตามหนี้แล้ว")}`
      : `${safeBack}?err=${encodeURIComponent(res.reason)}`,
  );
}
