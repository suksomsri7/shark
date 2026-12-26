// แถบแท็บ วันนี้ / ดีล / ลูกค้า ของโซน CRM ใหม่ — เลขบนแท็บวันนี้ = งานเลยกำหนด + งานวันนี้ จากเซิร์ฟเวอร์ · สลับด้วย replace (ไม่ซ้อนจอ)
import { useCrmT } from "./strings";
import { CrmTabs } from "./ui";
import type { CrmNav } from "./useNav";

export type TabKey = "today" | "deals" | "customers";
export function CrmTabBar({ at, count, nav, wide }: { at: TabKey; count: string; nav: CrmNav; wide: boolean }) {
  const t = useCrmT();
  return <CrmTabs testID="crm.tab" inline={wide} value={at} onChange={(k) => (k === at ? undefined : nav.tab(k))} tabs={[{ key: "today", label: count ? `${t("tabToday")} ${count}` : t("tabToday") }, { key: "deals", label: t("tabDeals") }, { key: "customers", label: t("tabCustomers") }]} />;
}
