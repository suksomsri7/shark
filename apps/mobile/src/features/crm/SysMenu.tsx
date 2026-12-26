// เมนู ⋯ ของระบบ (แบบ CrmMenu.png) — เปิดจากหัวจอ วันนี้/ดีล/ลูกค้า
//   🔴 ตอนนี้มีแถวเดียว: ปฏิทิน · อีเมล · รายงาน · ค่าคอม · ข้อมูลอื่น · ตั้งค่า ยังไม่มีคำสั่งเปิดทางแอป (app-access.ts undecided) ⇒ ไม่โชว์ของที่กดไม่ได้ · ไม่มีรายการ AI/สแกนนามบัตร
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { MenuRow, SheetTitle } from "./sheetKit";
import { useCrmT } from "./strings";
import { CrmSheet } from "./ui";

export function SysMenu({ open, title, systemId, onClose }: { open: boolean; title: string; systemId: string | null; onClose: () => void }) {
  const t = useCrmT();
  const web = useOpenAsWeb(systemId);
  return (
    <CrmSheet visible={open} onClose={onClose} testID="crm.sys-menu">
      <SheetTitle title={title} />
      {/* ไม่เรียก op — หน้าเดียวกันของระบบใน WebView */}
      <MenuRow
        first
        arrow={false}
        icon="globe"
        testID="crm.sys-menu.web"
        label={t("openWeb")}
        onPress={() => {
          onClose();
          web.open();
        }}
      />
    </CrmSheet>
  );
}
