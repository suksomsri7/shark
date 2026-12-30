// เปิดระบบจากไอคอนระบบ (แถบบน topbar2 + ตารางในแผ่นดึงลง · 17 พ.ย.) — ทางเดียวกันทั้ง 2 ที่ (แตะไอคอนบนแถบ = แตะช่องเดียวกันในตาราง)
//   ระบบเว็บ = หน้าระบบ "/" (WebView) ด้วย ?open=<href>&t=<nonce> (M3.11 OPEN_PATH_RE ใน app/(app)/index.tsx · t = แตะซ้ำแล้วยังเปิดอีก)
//   15 พ.ย. (เจ้าของสั่ง): ระบบแชทลูกค้า (CHAT · มีสิทธิ์อ่าน) = จอแชท native /customers — เลิกใช้หน้าแชทเว็บในแอป
//     (ไม่มีสิทธิ์อ่าน ⇒ href = หน้าตั้งค่าช่องทาง /chat/channels ของเว็บ ยังเปิดใน WebView ได้)
//   แผ่นเปิดอยู่ = ปิดก่อนแล้วค่อยไป
// 17 พ.ย. (เจ้าของสั่งจากเครื่องจริง: ทีม/ปฏิทิน จัดลำดับได้ · เว้นที่เหนือแถวแรก): ช่อง TEAM / CALENDAR (NATIVE_CODES) = จอ native ของโซน
//   href = /secretary/staff · /secretary/calendar (router.navigate แบบปุ่มโซนเดิม)
// B4/F3 (โครงการ native): ระบบที่แพลตฟอร์มเปิดจอ native ให้ร้านนี้ + แอปรุ่นนี้มีจอ = จอ native พร้อม ?sys=<systemId> · นอกนั้น WebView ตามเดิม (src/lib/native-systems.ts)
//   ลิงก์จากแจ้งเตือน/ปฏิทินที่ชี้ /app/sys/… ไม่ผ่านที่นี่ ⇒ ยังเปิดใน WebView (งานถัดไป)
import { useCallback, useMemo } from "react";
import { useRouter } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { nativeRoute, webRoute, webSystemHref } from "@/src/lib/native-systems";
import { useT } from "@/src/i18n";
import { useBusinessSwitcher } from "./BusinessSwitcherSheet";
import { NATIVE_CODES, loadNavSystems, navKey, navRowOf } from "./navSystems";

export function useOpenSystem(): (href: string, code?: string) => void {
  const router = useRouter();
  const switcher = useBusinessSwitcher();
  const { user, activeTenantId } = useAuth();
  const key = navKey(user?.id, activeTenantId);
  return useCallback(
    (href: string, code?: string) => {
      switcher.close();
      if (code && NATIVE_CODES.includes(code)) {
        router.navigate(href);
        return;
      }
      if (code === "CHAT" && !href.includes("/chat/channels")) {
        router.navigate("/customers");
        return;
      }
      void loadNavSystems(key); // รายการเก่าเกิน 5 นาที = โหลดใหม่เบื้องหลัง · เพิ่งสลับร้าน = ตัดค่า native เก่าก่อนอ่านแถวข้างล่าง
      router.navigate(nativeRoute(navRowOf(key, href)) ?? webRoute(href, String(Date.now())));
    },
    [router, switcher, key],
  );
}

/**
 * ทางถอยของจอ native: "เปิดแบบเว็บ" = หน้าเดียวกันของระบบนี้ใน WebView — จอ native ของทุกระบบใส่เป็นรายการในเมนู ⋯ (CONTRACT 4ก: ไม่ใช่ปุ่มหลัก)
 *   ใช้: const web = useOpenAsWeb(systemId); <แถวเมนู testID={web.testID} label={web.label} onPress={web.open} />
 *   sub = หน้าย่อยของระบบเดียวกัน เช่น useOpenAsWeb(systemId, "/settings") (จอผู้ดูแลที่ไม่ทำเป็นจอแอป) · ไม่ใส่ = หน้าหลักของระบบ
 *   แตะไอคอนระบบครั้งถัดไปยังไปจอ native (ปิดถาวร = แพลตฟอร์มปิดสวิตช์ของร้าน)
 */
export function useOpenAsWeb(systemId: string | null | undefined, sub?: string): { label: string; testID: string; open: () => void } {
  const router = useRouter();
  const t = useT();
  const label = t("sys.openWeb");
  return useMemo(() => ({ label, testID: "sys-open-web", open: () => router.navigate(webRoute(webSystemHref(systemId ?? "", sub), String(Date.now()))) }), [label, router, systemId, sub]);
}
