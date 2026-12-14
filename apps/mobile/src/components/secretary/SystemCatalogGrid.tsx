// ตารางเปิด/ปิดระบบ 24 รายการ (12 ธ.ค. 2026 · เจ้าของอนุมัติภาพ biz-switch-v2 จอ 3) — ใช้ในแผ่นกิจการ มุมมอง "catalog"
//   ตารางเดียว 4 คอลัมน์ (14 ธ.ค.: ไม่แยกกลุ่ม · เปิดอยู่ขึ้นก่อน) หน้าตาเดียวกับตาราง "ระบบของร้าน"
//   เปิด = สีประจำระบบ + ✓ เขียวมุมขวาบน · ปิด = เทาจาง · soon = จาง + ป้าย "เร็ว ๆ นี้" (แตะไม่ได้) · locked (KB) = ✓ + ป้าย "เปิดเสมอ" (แตะไม่ได้)
//   busy = รหัสที่กำลังส่ง (หมุนแทน ✓) · แตะ = onTap (ผู้เรียกตัดสินว่าต้องยืนยันไหม)
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { Icon } from "@/src/components/airy";
import type { CatalogItem } from "@/src/api/secretary";
import { SYS_ICON } from "./navSystems";
import { useT } from "@/src/i18n";
import { useTheme } from "@/src/theme/index";
import { type as T } from "@/src/theme/tokens";

export function SystemCatalogGrid({ items, busy, onTap }: { items: CatalogItem[]; busy: string | null; onTap: (x: CatalogItem) => void }) {
  // 14 ธ.ค. (เจ้าของสั่งจากเครื่องจริง): ไม่แยกกลุ่มหน้าร้าน/ข้อมูล · ที่เปิดอยู่ขึ้นบนสุด → ที่เปิดได้ → "เร็ว ๆ นี้" ท้ายสุด (ในกลุ่มเรียงตามทะเบียน)
  const rank = (x: CatalogItem) => (x.on ? 0 : x.soon ? 2 : 1);
  const rows = items.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i).map((r) => r.x);
  return (
    <View testID="sec-cat" style={[styles.grid, styles.top]}>
      {rows.map((x) => (
        <CatalogTile key={x.code} item={x} busy={busy === x.code} onTap={onTap} />
      ))}
    </View>
  );
}

function CatalogTile({ item, busy, onTap }: { item: CatalogItem; busy: boolean; onTap: (x: CatalogItem) => void }) {
  const t = useT();
  const { c } = useTheme();
  const look = (c.navSys as Record<string, { fg: string; bg: string }>)[item.code] ?? c.navSys.other;
  const dim = item.soon || !item.on;
  const tap = !item.soon && !item.locked && !busy;
  const state = item.soon ? t("sec.cat.soon") : item.locked ? t("sec.cat.always") : item.on ? "✓" : "–";
  return (
    <Pressable
      testID={`sec-cat-${item.code}`}
      accessibilityRole="switch"
      accessibilityState={{ checked: item.on, disabled: !tap }}
      accessibilityLabel={`${item.label} · ${state}`}
      disabled={!tap}
      onPress={() => onTap(item)}
      style={styles.tile}
    >
      <View style={[styles.ic, { backgroundColor: dim ? c.chip.bg : look.bg }, dim && styles.dim]}>
        <Icon name={SYS_ICON[item.code] ?? "package"} size={24} color={dim ? c.iconDim : look.fg} />
      </View>
      {item.on || busy ? (
        <View testID={`sec-cat-${item.code}-on`} style={[styles.tick, { backgroundColor: c.sysOn, borderColor: c.topPanel.bg }]}>
          {busy ? <ActivityIndicator size="small" color={c.onAccent} style={styles.spin} /> : <Icon name="check" size={11} color={c.onAccent} />}
        </View>
      ) : null}
      {item.soon || item.locked ? (
        <View style={[styles.pill, { backgroundColor: c.textMuted }]}>
          <Text style={[styles.pillT, { color: c.onAccent }]} numberOfLines={1}>
            {item.soon ? t("sec.cat.soon") : t("sec.cat.always")}
          </Text>
        </View>
      ) : null}
      <Text style={[styles.tileT, { color: dim ? c.textMuted : c.textDim }]} numberOfLines={1}>
        {item.label}
      </Text>
    </Pressable>
  );
}

const ICON = 56;
const styles = StyleSheet.create({
  top: { marginTop: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 12 },
  tile: { width: "25%", alignItems: "center", gap: 6 },
  ic: { width: ICON, height: ICON, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.55 },
  tick: { position: "absolute", top: -5, left: "50%", marginLeft: ICON / 2 - 14, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  spin: { transform: [{ scale: 0.6 }] },
  pill: { position: "absolute", top: ICON - 9, borderRadius: 8, paddingHorizontal: 6, maxWidth: "92%" },
  pillT: { fontSize: 9.5, lineHeight: 14, fontWeight: "600" },
  tileT: { fontSize: T.cap - 1, lineHeight: 18, textAlign: "center", paddingHorizontal: 2 },
});
