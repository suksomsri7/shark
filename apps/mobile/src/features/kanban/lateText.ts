// ข้อความของคำสั่งที่ล้มหลังปิดจอไปแล้ว (ล้วน)
import type { Late } from "./bus";
import { failText, shortTitle as short, type DateFail } from "./planFails";
import type { KbT } from "./strings";

export function lateText(l: Late[], t: KbT): string {
  const dates = lateDates(l);
  const rest = l.filter((x) => x.dates === undefined);
  const other = rest.length ? ([...rest].reverse().find((x) => x.text)?.text ?? (rest.length === 1 ? t("lateFail", { title: short(rest[0]!.title) }) : t("lateFailN", { n: rest.length }))) : "";
  return [failText(dates, t), other].filter(Boolean).join("\n");
}
/** ใบที่ตั้งวันไม่สำเร็จจากจอปฏิทิน/ไทม์ไลน์ที่ปิดไปแล้ว (คีย์ `plan:<จอ>:<การ์ด>` → รหัสการ์ด) */
export const lateDates = (l: Late[]): DateFail[] => l.flatMap((x) => (x.dates === undefined ? [] : [{ cardId: x.cardId.slice(x.cardId.lastIndexOf(":") + 1), title: x.title, text: x.text ?? "", why: x.dates }]));
