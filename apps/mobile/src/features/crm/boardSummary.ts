// บรรทัดสรุปบนหัวจอดีล (แบบ Deals.png · TabDeals.png) — ล้วน ไม่แตะ React · 🔴 ยอดเงินจากเซิร์ฟเวอร์เท่านั้น เพิ่งย้ายดีล = ยังไม่แสดงจนได้ตัวเลขใหม่
import type { DealsData } from "./dealsStore";
import { money } from "./format";
import { openCount } from "./model";
import type { CrmT } from "./strings";

/** โทรศัพท์: ของขั้นที่เปิดอยู่ (ขั้นชนะ = ชนะเดือนนี้) · แท็บเล็ต: ทั้งกระดาน + ชนะเดือนนี้ · `totals` ไม่มา = แบบเดิม */
export function boardSummary(d: Pick<DealsData, "cols" | "totals">, page: number, wide: boolean, t: CrmT): string {
  const stage = d.cols[Math.min(page, d.cols.length - 1)];
  const fresh = d.cols.every((x) => x.sumSatang !== null);
  const totals = fresh ? d.totals : undefined;
  const won = totals && [t("wonMonth", { n: totals.wonCount }), money(totals.wonSatang)];
  const line = (...x: (string | null | undefined)[]) => x.filter(Boolean).join(" · ");
  if (wide) return totals && won ? line(t("openCount", { n: totals.openCount }), money(totals.openSumSatang), ...won) : t("openCount", { n: openCount(d.cols) });
  if (!stage) return "";
  if (stage.kind === "WON" && won) return line(...won);
  return line(t("stageCount", { n: stage.count }), stage.sumSatang === null ? null : money(stage.sumSatang));
}
