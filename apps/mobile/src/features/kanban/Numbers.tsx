// กล่องตัวเลข (.kpi) และแถบเทียบจำนวน (.br) — จอสรุปของบอร์ด · ภาพรวมทุกบอร์ด
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";
import { lateColors } from "./colors";
import { List, Sec } from "./HomeBody";
import type { Bar } from "./summary";

export function Kpis({ screen, items }: { screen: string; items: { id: string; n: number; label: string; /** สีแดงเมื่อมี */ late?: boolean }[] }) {
  const { c } = useTheme();
  return (
    <View style={styles.kpis}>
      {items.map((x) => (
        <View key={x.id} testID={`kanban.${screen}.kpi.${x.id}`} accessible accessibilityLabel={`${x.label} ${x.n}`} style={[styles.kpi, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
          <Text style={[styles.n, { color: x.late && x.n ? lateColors(c).fg : c.text }]}>{x.n}</Text>
          <Text style={[styles.l, { color: c.textDim }]}>{x.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** `onPress` = แถวแตะได้ (ชื่อคน/บอร์ด → ดูรายการ) · ไม่ส่ง = แสดงเฉย ๆ · `skip` = แถวที่แตะไม่ได้ · `title` ว่าง = ไม่มีหัวกลุ่ม */
export function Bars({ testID, title, rows, onPress, skip }: { testID: string; title: string; rows: Bar[]; onPress?: (key: string) => void; skip?: (key: string) => boolean }) {
  const { c } = useTheme();
  if (!rows.length) return null;
  return (
    <View testID={testID}>
      {title ? <Sec title={title} /> : null}
      <List>
        <View style={styles.bars}>
          {rows.map((x) => {
            const body = (
              <>
                <Text style={[styles.name, { color: c.text }]} numberOfLines={2}>
                  {x.label}
                </Text>
                <View style={[styles.track, { backgroundColor: c.chip.bg }]}>{x.n ? <View style={[styles.fill, { width: `${Math.max(4, Math.round(x.part * 100))}%`, backgroundColor: c.accent }]} /> : null}</View>
                <Text style={[styles.v, { color: c.text }]}>{x.n}</Text>
              </>
            );
            return onPress && !skip?.(x.key) ? (
              <Pressable key={x.key} testID={`${testID}.${x.key}`} onPress={() => onPress(x.key)} accessibilityRole="button" accessibilityLabel={`${x.label} ${x.n}`} style={[styles.br, styles.brTap]}>
                {body}
              </Pressable>
            ) : (
              <View key={x.key} accessible accessibilityLabel={`${x.label} ${x.n}`} style={[styles.br, onPress && styles.brTap]}>
                {body}
              </View>
            );
          })}
        </View>
      </List>
    </View>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingTop: 8 },
  kpi: { flexGrow: 1, flexBasis: "46%", borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16 },
  n: { fontSize: 28, lineHeight: 33.6, fontWeight: "700" },
  l: { fontSize: 14, lineHeight: 20 },
  bars: { paddingVertical: 10, paddingHorizontal: 16 },
  br: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 },
  brTap: { minHeight: 48 },
  name: { width: 96, fontSize: 15, lineHeight: 20 },
  track: { flex: 1, height: 12, borderRadius: 6, overflow: "hidden" },
  fill: { height: 12, borderRadius: 6 },
  v: { minWidth: 34, textAlign: "right", fontSize: 15, lineHeight: 21, fontWeight: "700" },
});
