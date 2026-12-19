"use server";

// t6c-actions.ts — server actions ของ T6.13 (ส่งออกงบตามผังสำหรับกรอก DBD e-Filing) · T6.10 (ไฟล์รายการโอน รูปแบบที่ร้านตั้งเอง)
//   ทุกตัวตรวจสิทธิ์ก่อนแตะข้อมูล (fitness F6) · ไม่มีอะไรส่งออกไป DBD/ธนาคาร
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadAccountSystem } from "./guard";
import { assertAccountCan, mc } from "./access";
import { loadDbdMapping, saveDbdMapping } from "./dbd-export";
import { markPayfileSent, preparePayfile, savePayfileTemplates, setContactPayeeBank, voidPayfile } from "./payment-file";
import type { DbdMapRow } from "./dbd-export-shared";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const go = (back: string, ok: boolean, text: string): never => {
  const [path, hash] = back.split("#");
  const clean = path!.replace(/([?&])(msg|err)=[^&]*/g, "$1").replace(/[?&]+$/, "").replace(/\?&/, "?");
  return redirect(`${clean}${clean.includes("?") ? "&" : "?"}${ok ? "msg" : "err"}=${encodeURIComponent(text)}${hash ? `#${hash}` : ""}`);
};
const backOf = (f: FormData, systemId: string) => {
  const b = str(f, "back");
  return b.startsWith(`/app/sys/${systemId}/account/`) ? b : `/app/sys/${systemId}/account`;
};

// ═══════════════ T6.13 จับคู่บัญชีกับบรรทัดผังงบ DBD ═══════════════

export async function addDbdMapRowAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const cur = await loadDbdMapping({ tenantId, systemId });
  const row = { form: str(f, "form"), from: str(f, "from"), to: str(f, "to") || null, line: str(f, "line") };
  const r = await saveDbdMapping({ ...mc(auth), userId }, { tenantId, systemId }, [...cur, row]);
  revalidatePath(`/app/sys/${systemId}/account/reports/dbd`);
  if (!r.ok) go(back, false, r.reason);
  go(back, true, `บันทึกแถวจับคู่ ${row.from}${row.to ? `–${row.to}` : ""} → ${row.line} แล้ว`);
}

export async function removeDbdMapRowAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const idx = Number(str(f, "index"));
  const cur: DbdMapRow[] = await loadDbdMapping({ tenantId, systemId });
  if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) go(back, false, "ไม่พบแถวที่จะลบ");
  const r = await saveDbdMapping({ ...mc(auth), userId }, { tenantId, systemId }, cur.filter((_, i) => i !== idx));
  revalidatePath(`/app/sys/${systemId}/account/reports/dbd`);
  if (!r.ok) go(back, false, r.reason);
  go(back, true, "ลบแถวจับคู่แล้ว");
}

// ═══════════════ T6.10 ไฟล์รายการโอน ═══════════════

export async function savePayeeBankAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.contact.manage");
  const r = await setContactPayeeBank({ tenantId, systemId }, str(f, "contactId").slice(0, 40), { payBankName: str(f, "payBankName"), payBankCode: str(f, "payBankCode"), payAccountNo: str(f, "payAccountNo"), payAccountName: str(f, "payAccountName") }, userId);
  revalidatePath(`/app/sys/${systemId}/account/payment-files`);
  if (!r.ok) go(back, false, r.reason);
  go(back, true, r.ok && r.payee.complete ? "บันทึกบัญชีรับเงินแล้ว" : `บันทึกแล้ว — ยังขาด ${r.ok ? r.payee.missing.join(" · ") : ""}`);
}

export async function preparePayfileAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.payment.record");
  const docIds = f.getAll("doc").map((x) => String(x).slice(0, 40)).filter(Boolean);
  const r = await preparePayfile({ tenantId, systemId }, { groupId: str(f, "group") || null, docIds, templateId: str(f, "template") || undefined, payDate: str(f, "date") || undefined, acknowledge: str(f, "ackDuplicate") === "1" ? ["PAYFILE_DUPLICATE"] : [] }, userId);
  revalidatePath(`/app/sys/${systemId}/account/payment-files`);
  if (!r.ok) go(back, false, r.warnings?.length ? `${r.reason} — ติ๊ก "ยืนยันใส่รายการที่อยู่ในไฟล์อื่น" ถ้าตั้งใจ` : r.reason);
  if (r.ok) redirect(`/app/sys/${systemId}/account/payment-files?file=${r.file.id}&msg=${encodeURIComponent(`สร้างไฟล์ ${r.file.batchNo} แล้ว (${r.file.itemCount} รายการ) — ดาวน์โหลดแล้วตรวจกับธนาคารก่อนใช้`)}`);
}

export async function markPayfileSentAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.payment.record");
  const r = await markPayfileSent({ tenantId, systemId }, str(f, "fileId").slice(0, 40), str(f, "note") || null, userId);
  revalidatePath(`/app/sys/${systemId}/account/payment-files`);
  if (!r.ok) go(back, false, r.reason);
  go(back, true, "ทำเครื่องหมายว่าส่งให้ธนาคารแล้ว — ระบบไม่ได้ส่งเอง · บันทึกจ่ายของแต่ละใบเมื่อเงินออกจริง");
}

export async function voidPayfileAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.payment.record");
  const r = await voidPayfile({ tenantId, systemId }, str(f, "fileId").slice(0, 40), str(f, "reason"), userId);
  revalidatePath(`/app/sys/${systemId}/account/payment-files`);
  if (!r.ok) go(back, false, r.reason);
  go(back, true, "ยกเลิกไฟล์แล้ว");
}

export async function savePayfileTemplatesAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  let list: unknown;
  try {
    list = JSON.parse(str(f, "templates") || "[]");
  } catch {
    go(back, false, "แม่แบบต้องเป็น JSON ที่ถูกต้อง");
  }
  if (!Array.isArray(list)) go(back, false, "แม่แบบต้องเป็นรายการ (JSON array)");
  const r = await savePayfileTemplates({ ...mc(auth), userId }, { tenantId, systemId }, list as unknown[], str(f, "debitAccount"));
  revalidatePath(`/app/sys/${systemId}/account/payment-files`);
  if (!r.ok) go(back, false, r.reason);
  go(back, true, "บันทึกแม่แบบไฟล์แล้ว");
}
