"use server";

// vat-rounding-actions.ts — TAXOPT F2: ตั้งวิธีปัด VAT ของสมุด (ต่อบรรทัด / ต่อเอกสาร) จากหน้า ตั้งค่า › อัตราภาษีและกำหนดยื่น
//   ด่าน: loadAccountSystem → assertAccountCan("account.settings.manage") → setVatRounding (AuditLog ผู้กดจริง) → revalidatePath
//   🔴 ไฟล์ "use server": export async function เท่านั้น
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadAccountSystem } from "./guard";
import { assertAccountCan } from "./access";
import { setVatRounding } from "./service";
import { isVatRounding } from "./totals";

export async function saveVatRoundingAction(formData: FormData): Promise<void> {
  const systemId = String(formData.get("systemId") ?? "").trim().slice(0, 40);
  const back = `/app/sys/${systemId}/account/settings/tax`;
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const v = String(formData.get("vatRounding") ?? "");
  if (!isVatRounding(v)) redirect(`${back}?err=${encodeURIComponent("ไม่รู้จักวิธีปัดนี้")}#vat-rounding`);
  const res = await setVatRounding({ tenantId, systemId }, v, userId);
  revalidatePath(back);
  if (!res.ok) redirect(`${back}?err=${encodeURIComponent(res.reason)}#vat-rounding`);
  redirect(`${back}?msg=${encodeURIComponent(res.changed ? "บันทึกวิธีปัด VAT แล้ว — มีผลกับเอกสารที่สร้างหลังจากนี้" : "วิธีปัด VAT เหมือนเดิม")}#vat-rounding`);
}
