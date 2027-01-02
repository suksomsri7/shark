// ปุ่ม + ของทุกระบบ (บอร์ดงานมีตัวของตัวเองที่ใช้ค่าชุดเดียวกัน — ชุดตรวจจอบอร์ดงานเรนเดอร์เฉพาะไฟล์ใน features/kanban): วงกลมลอยมุมขวาล่างในแผ่นขาว — ขนาด/ระยะที่ ui/shell.ts (FAB · FAB_GAP)
//   ไม่มีคำบนปุ่ม (เจ้าของสั่ง 24 ธ.ค.) โปรแกรมอ่านจออ่าน `label` · `inline` = วางในแถวปุ่มล่างของจอเอง (หน้าแรกสมาชิก)
import { Pressable } from "react-native";
import { Icon } from "@/src/components/airy";
import { shadow, useTheme } from "@/src/theme/index";
import { FAB_FLOAT, FAB_ICON, FAB_ROUND } from "./shell";

export function AddFab({ label, testID, inline = false, onPress }: { label: string; testID: string; inline?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[inline ? FAB_ROUND : FAB_FLOAT, { backgroundColor: c.accent }, shadow(c.accentShadow)]}>
      <Icon name="plus" size={FAB_ICON} color={c.onAccent} />
    </Pressable>
  );
}
