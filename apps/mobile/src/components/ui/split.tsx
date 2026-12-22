// จอกว้าง (แท็บเล็ต) — 2 คอลัมน์: ซ้าย = รายการห้องแชท · ขวา = เนื้อหาห้องที่เลือก (เจ้าของสั่ง 22 ธ.ค.)
// ใช้กับแชทลูกค้า (customers/index) และแชททีม (secretary/staff/index) · จอโทรศัพท์ไม่ใช้ (เข้าห้องแบบเต็มจอเหมือนเดิม)
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Icon } from "@/src/components/airy/Icon";
import { useTheme } from "@/src/theme/index";
import { useT } from "@/src/i18n";

/** ความกว้างคอลัมน์รายการ */
export const SPLIT_LIST_W = 360;

export function SplitView({ list, detail, testID = "split" }: { list: ReactNode; detail: ReactNode | null; testID?: string }) {
  const { c } = useTheme();
  const t = useT();
  return (
    <View testID={testID} style={styles.row}>
      <View style={styles.list}>{list}</View>
      <View testID={`${testID}-detail`} style={[styles.detail, { borderLeftColor: c.divider }]}>
        {detail ?? (
          <View testID={`${testID}-empty`} style={styles.empty}>
            <Icon name="message-circle" size={34} color={c.iconDim} />
            <Text style={[styles.emptyT, { color: c.textMuted }]}>{t("split.pick")}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row" },
  list: { width: SPLIT_LIST_W },
  detail: { flex: 1, minWidth: 0, borderLeftWidth: StyleSheet.hairlineWidth },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  emptyT: { fontSize: 15, lineHeight: 22, textAlign: "center" },
});
