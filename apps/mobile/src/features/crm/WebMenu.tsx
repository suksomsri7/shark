// เมนู ⋯ ของระบบ CRM — ทางไป "หน้าเว็บในแอป" ของส่วนที่ไม่ทำเป็นจอแอป (ตั้งค่า · รายงาน · ค่าคอม · อีเมล)
//   แถว "ปฏิทิน" = ปฏิทินกลางของแอป (/secretary/calendar · งาน CRM ของฉันอยู่ในนั้นแล้ว) — ไม่เปิดหน้าเว็บ (เจ้าของสั่ง 31 ธ.ค.)
//   แถวบนสุด = ทางถอยเดิม: เปิดหน้าหลักของระบบแบบเว็บ (ของกลาง useOpenAsWeb · แบบเดียวกับ features/kanban/WebMenu.tsx)
//   แถว "รอลบ" (แท็บลูกค้า · เฉพาะคนที่มีสิทธิ์ลบ และมีรายการจริง) = รายการลูกค้าที่รอลบข้อมูล เปิดทับจอนี้ (EraseWait.tsx)
//   แถวถัดไป = หน้าย่อยของระบบเดียวกัน (useOpenAsWeb(systemId, sub) · พาธ = route เว็บจริง /app/sys/<id>/crm/…)
import { useState } from "react";
import { usePathname, useRouter } from "expo-router";
import { Pressable, StyleSheet } from "react-native";
import { Icon } from "@/src/components/airy";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { Text } from "@/src/components/ui/text";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { EraseWaitScreen, useWaitCount } from "./EraseWait";
import { MenuRow } from "./sheetKit";
import { useCrmT } from "./strings";
import { CrmSheet } from "./ui";

/** หน้าเว็บของ CRM ที่เมนูพาไปตรง ๆ — ข้อสอบตรรกะอ่านรายการเดียวกันนี้ */
export const WEB_PAGES = [
  { key: "settings", sub: "/crm/settings", label: "web_settings" },
  { key: "reports", sub: "/crm/reports", label: "web_reports" },
  { key: "commissions", sub: "/crm/commissions", label: "web_commissions" },
  { key: "emails", sub: "/crm/emails", label: "web_emails" },
] as const;

function Row({ systemId, sub, label, testID, onClose }: { systemId: string | null; sub?: string; label?: string; testID?: string; onClose: () => void }) {
  const { c } = useTheme();
  const web = useOpenAsWeb(systemId, sub); // hook หนึ่งตัว = ปลายทางเดียว
  return (
    <Pressable
      testID={testID ?? web.testID}
      accessibilityRole="button"
      onPress={() => {
        onClose();
        web.open();
      }}
      style={styles.opt}
    >
      <Text style={[styles.optT, { color: c.text }]}>{label ?? web.label}</Text>
      <Icon name="chevron-right" size={18} color={c.textDim} />
    </Pressable>
  );
}

/** ปฏิทินกลางของแอป — จอเดียวกับช่อง "ปฏิทิน" บนแถบระบบ */
export const CALENDAR_HREF = "/secretary/calendar";
function CalendarRow({ label, onClose }: { label: string; onClose: () => void }) {
  const { c } = useTheme();
  const router = useRouter();
  return (
    <Pressable
      testID="crm.menu.calendar"
      accessibilityRole="button"
      onPress={() => {
        onClose();
        router.push(CALENDAR_HREF);
      }}
      style={styles.opt}
    >
      <Text style={[styles.optT, { color: c.text }]}>{label}</Text>
      <Icon name="chevron-right" size={18} color={c.textDim} />
    </Pressable>
  );
}

/** เมนูเดียวกันใช้ทั้งสามแท็บ — แถว "รอลบ" อยู่ที่แท็บลูกค้าแท็บเดียวตามร่าง */
const CUSTOMERS_PATH = "/crm/n/customers";

/** วางนอก AiryScreen (ดู CrmSheet) · `systemId` null = หน้าหลักของร้าน (ไม่มีแถวหน้าย่อย) */
export function WebMenuSheet({ open, title, systemId, onClose }: { open: boolean; title: string; systemId: string | null; onClose: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const { user, activeTenantId } = useAuth();
  const tenantId = activeTenantId ?? "";
  const here = usePathname() === CUSTOMERS_PATH;
  const waiting = useWaitCount(tenantId, systemId, open && here);
  const [listing, setListing] = useState(false);
  // จอแม่ถือว่าเมนูยังเปิดอยู่จนปิดรายการ (ปัดย้อนและปุ่ม + ของจอแม่ต้องไม่ทำงานข้างใต้)
  const closeList = () => {
    setListing(false);
    onClose();
  };
  if (listing && open && systemId) return <EraseWaitScreen tenantId={tenantId} systemId={systemId} who={`${user?.id ?? ""}:${tenantId}`} onClose={closeList} />;
  return (
    <CrmSheet visible={open} onClose={onClose} testID="crm.deals.menu-sheet">
      <Text accessibilityRole="header" style={[styles.h2, { color: c.text }]} numberOfLines={2}>
        {title}
      </Text>
      {/* op contacts.privacy.eraseList · มาทีหลังได้: อยู่แถวบนสุด แผ่นชิดล่างจอ แถวอื่นจึงไม่เลื่อนหนีนิ้ว */}
      {here && waiting ? <MenuRow first testID="crm.menu.erase-wait" label={t("eraseListTitle")} value={waiting} onPress={() => setListing(true)} /> : null}
      {/* ไม่เรียก op — เปิดหน้าของระบบใน WebView */}
      <Row systemId={systemId} onClose={onClose} />
      {systemId ? WEB_PAGES.map((p) => <Row key={p.key} systemId={systemId} sub={p.sub} label={t(p.label)} testID={`crm.menu.web.${p.key}`} onClose={onClose} />) : null}
      {systemId ? <CalendarRow label={t("web_calendar")} onClose={onClose} /> : null}
    </CrmSheet>
  );
}
const styles = StyleSheet.create({
  h2: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2, paddingBottom: 10 },
  opt: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12 },
  optT: { flex: 1, fontSize: 16, lineHeight: 23 },
});
