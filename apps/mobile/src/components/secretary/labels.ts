// ป้ายของรายการรออนุมัติ (ชนิดงาน · ที่มา) — แยกจาก ApprovalCard ให้ FullCardSheet ใช้ร่วมได้โดยไม่วนโหลด (MOBILE-CARDS 22 ธ.ค.)
import { getOwnAi } from "@/src/lib/own-ai-core";
import { isExternalOrigin, type Origin } from "@/src/api/secretary";
import { getLang, type I18nKey, type useT } from "@/src/i18n";
import th from "@/src/i18n/th";
import { sysName } from "./RoomCard";

/**
 * ชื่อชนิดงาน (ไทย/อังกฤษตาม i18n) · แอปไม่มีคำของ kind นี้ ⇒ ชื่อไทยที่เซิร์ฟเวอร์ส่งมา (`kindLabel` ของ DTO · เฉพาะภาษาไทย —
 *   kind ใหม่ไม่ต้องรอออกแอป) ⇒ ไม่มีอีก = "งานใน <ระบบ>"
 */
export function kindLabel(t: ReturnType<typeof useT>, kind: string, module: string, server?: string | null): string {
  const k = `sec.kind.${kind}`;
  if (k in th) return t(k as I18nKey);
  if (server && getLang() === "th") return server;
  return t("sec.kind.fallback", { sys: sysName(t, module) });
}

/** งานบุคคล (`hr.*`) ที่ยืนยันสองชั้น ไม่ใช่การลบ/ย้อนกลับไม่ได้เสมอ (อนุมัติใบลา เผยแพร่กะ แก้ค่าตั้ง …) ⇒ ใช้ถ้อยคำกลาง + ชื่องาน */
export const isNeutralTwoStep = (kind: string | null | undefined): boolean => typeof kind === "string" && kind.startsWith("hr.");

/** ป้ายที่มาของรายการ: คีย์ API / แอปที่เชื่อม OAuth = "จากผู้ช่วยภายนอก · <ชื่อ>" (แปลตามภาษา) · ชนิดอื่น = ป้ายของเซิร์ฟเวอร์ · ไม่มี = null */
export function originText(t: ReturnType<typeof useT>, o: Origin | null | undefined): string | null {
  if (!o) return null;
  if (isExternalOrigin(o)) return o.name ? t(getOwnAi() ? "sec.origin.key" : "ownai.origin.key", { name: o.name }) : t(getOwnAi() ? "sec.origin.keyUnknown" : "ownai.origin.keyUnknown");
  return o.label || null;
}
