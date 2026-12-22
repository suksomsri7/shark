// ตัวอย่างหน้าแอปย่อส่วนในสีของธีม (ภาพร่าง rail4/rail5) — ใช้ในคลังธีม · หน้าแก้ไข (ตัวอย่างสด) · ตัวเลือกธีมของระบบ
import { StyleSheet, View } from "react-native";
import { shadow, usePaletteOf } from "@/src/theme/index";
import type { CustomTheme } from "@/src/theme/custom";

export function ThemeMini({ theme, width = 150, selected = false, testID }: { theme: CustomTheme; width?: number; selected?: boolean; testID?: string }) {
  const p = usePaletteOf(theme);
  const k = width / 150;
  const h = Math.round(width * 1.42);
  const sheet = p.glass.fillFrom;
  const dot = (d: number, color: string) => ({ width: d * k, height: d * k, borderRadius: (d * k) / 2, backgroundColor: color });
  return (
    <View testID={testID} style={[styles.box, { width, height: h, borderRadius: 18 * k, backgroundColor: p.bg.base, borderColor: selected ? p.accent : p.divider, padding: 6 * k, gap: 5 * k }, shadow(p.glass.shadow)]}>
      <View style={[styles.rail, { width: 18 * k, gap: 5 * k, paddingTop: 4 * k }]}>
        <View style={dot(11, p.text)} />
        <View style={dot(14, p.accent)} />
        <View style={dot(10, p.divider)} />
        <View style={dot(10, p.divider)} />
        <View style={dot(10, p.divider)} />
      </View>
      <View style={[styles.sheet, { backgroundColor: sheet, borderRadius: 12 * k, padding: 7 * k, gap: 5 * k }]}>
        <View style={[styles.row, { gap: 3 * k }]}>
          <View style={{ flex: 1, height: 9 * k, borderRadius: 5 * k, backgroundColor: p.accent }} />
          <View style={{ flex: 1, height: 9 * k, borderRadius: 5 * k, backgroundColor: p.chip.bg }} />
          <View style={{ flex: 1, height: 9 * k, borderRadius: 5 * k, backgroundColor: p.chip.bg }} />
        </View>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.row, { gap: 5 * k, padding: 3 * k, borderRadius: 7 * k }]}>
            <View style={dot(13, p.chip.bg)} />
            <View style={styles.flex}>
              <View style={{ height: 4 * k, width: "60%", borderRadius: 2 * k, backgroundColor: p.text }} />
              <View style={{ height: 3 * k, width: "85%", borderRadius: 2 * k, backgroundColor: p.textFaint, marginTop: 3 * k }} />
            </View>
            {i === 1 || i === 2 ? <View style={dot(8, p.accent)} /> : null}
          </View>
        ))}
        <View style={{ marginTop: "auto", alignSelf: "flex-end", width: "55%", height: 15 * k, borderRadius: 8 * k, backgroundColor: p.accent }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: "row", borderWidth: 2, overflow: "hidden" },
  rail: { alignItems: "center" },
  sheet: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center" },
  flex: { flex: 1 },
});
