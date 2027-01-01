// แถบเมนูล่างของโทรศัพท์ บนพื้นเทาใต้แผ่นขาว (โครงจอใหม่ ชิ้น 2B · ภาพร่าง app-shell-v2-mock/shell-5): ไอคอนที่ปัก + ระบบที่เปิดอยู่ (วงกลมทึบแบบราง) + ⋯ = แผ่นเมนูที่เหลือ
//   SecTopBar วาดตัวนี้แทนแถวบนเมื่ออยู่ใต้ PhoneNavCtx (AiryScreen prop navBar · หน้าระบบ) · ขวาสุดเว้นที่ว่างไว้หนึ่งช่องตามภาพร่าง
//   รายการที่ปักอยู่ที่ ./navPins (PHONE_PINS)
import { useContext, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, Sheet, type IconName } from "@/src/components/airy";
import { NavCoveredCtx } from "@/src/components/ui/rail";
import { NAV_H, navPad } from "@/src/components/ui/shell";
import { Text } from "@/src/components/ui/text";
import { useT } from "@/src/i18n";
import { useTheme } from "@/src/theme/index";
import { size } from "@/src/theme/tokens";
import type { NavTile } from "./navSystems";
import { splitPhoneNav } from "./navPins";

const tileId = (key: string) => (key === "team" ? "sec-top-team" : key === "calendar" ? "sec-top-calendar" : `sec-top-sys-${key}`);

export function PhoneNav({ testID, home, atHome, loaded, tiles, activeKey, onOpen, badgeOf }: { testID: string; /** ช่องแรกของแผ่น ⋯ */ home: NavTile; atHome: boolean; /** รายการระบบของร้านมาแล้ว */ loaded: boolean; tiles: NavTile[]; activeKey: string | null; onOpen: (x: NavTile) => void; badgeOf: (n: number) => string | null }) {
  const { c } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const covered = useContext(NavCoveredCtx);
  const [more, setMore] = useState(false);
  const { pins, gap, open, rest, dot } = splitPhoneNav(tiles, activeKey, loaded);
  const label = (x: NavTile) => (x.badge > 0 ? `${x.label} · ${t("sec.sheet.unread", { n: x.badge })}` : x.label);
  const btn = (x: NavTile) => <NavBtn key={x.key} testID={tileId(x.key)} icon={x.icon} fg={x.fg} on={x.key === activeKey} label={label(x)} badge={badgeOf(x.badge)} onPress={() => onOpen(x)} />;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View testID={testID} accessibilityRole="tablist" pointerEvents={covered ? "none" : "auto"} aria-hidden={covered} accessibilityElementsHidden={covered} importantForAccessibility={covered ? "no-hide-descendants" : "auto"} style={[styles.bar, { bottom: navPad(insets.bottom) }, covered && styles.covered]}>
        {pins.map(btn)}
        {Array.from({ length: gap }, (_, i) => (
          <View key={`gap${i}`} style={styles.slot} />
        ))}
        {open ? btn(open) : null}
        <NavBtn testID="sec-nav-more" icon="more-horizontal" fg={c.tab.fg} on={false} label={t("sec.nav.more")} dot={dot} onPress={() => setMore(true)} />
        <View style={styles.slot} />
      </View>
      <Sheet visible={more} fit onClose={() => setMore(false)} testID="sec-nav-sheet">
        <ScrollView style={{ maxHeight: win.height * 0.7 }} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.grid, { paddingBottom: Math.max(insets.bottom - 8, 4) }]}>
          {[home, ...rest].map((x) => {
            const on = x === home ? atHome : x.key === activeKey;
            const badge = badgeOf(x.badge);
            return (
              <Pressable
                key={x.key}
                testID={`sec-nav-item-${x.key}`}
                accessibilityRole="button"
                accessibilityLabel={label(x)}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setMore(false);
                  onOpen(x);
                }}
                style={styles.cell}
              >
                <View>
                  <View style={[styles.round, { backgroundColor: on ? c.accent : c.box }]}>
                    <Icon name={x.icon} size={23} color={on ? c.onAccent : x.fg} />
                  </View>
                  {badge ? <Badge testID={`sec-nav-item-${x.key}-badge`} text={badge} edge={c.surface} /> : null}
                </View>
                <Text style={[styles.cellT, { color: c.text }]} numberOfLines={2}>
                  {x.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>
    </View>
  );
}

function Badge({ testID, text, edge }: { testID: string; text: string; edge: string }) {
  const { c } = useTheme();
  return (
    <View testID={testID} pointerEvents="none" style={[styles.badge, { backgroundColor: c.danger.bg, borderColor: edge }]}>
      <Text style={[styles.badgeT, { color: c.danger.fg }]}>{text}</Text>
    </View>
  );
}

function NavBtn({ testID, icon, fg, on, label, badge = null, dot = false, onPress }: { testID: string; icon: IconName; fg: string; on: boolean; label: string; badge?: string | null; dot?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <View style={styles.slot}>
      <View>
        <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} hitSlop={6} onPress={onPress} style={[styles.btn, on && { backgroundColor: c.accent }]}>
          <Icon name={icon} size={23} color={on ? c.onAccent : fg} />
        </Pressable>
        {badge ? <Badge testID={`${testID}-badge`} text={badge} edge={c.shell.bg} /> : null}
        {dot ? <View testID={`${testID}-dot`} pointerEvents="none" style={[styles.dot, { backgroundColor: c.danger.bg, borderColor: c.shell.bg }]} /> : null}
      </View>
    </View>
  );
}

const BTN = size.iconBtn + 2; // ภาพร่าง .mi = 46
const styles = StyleSheet.create({
  bar: { position: "absolute", left: 10, right: 10, height: NAV_H, flexDirection: "row", alignItems: "center" },
  covered: { opacity: 0 },
  slot: { flex: 1, alignItems: "center" },
  btn: { width: BTN, height: BTN, borderRadius: BTN / 2, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -2, right: -4, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 1.5, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  badgeT: { fontSize: 10.5, fontWeight: "700", lineHeight: 13 },
  dot: { position: "absolute", top: 6, right: 6, width: 11, height: 11, borderRadius: 6, borderWidth: 1.5 },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 18, paddingTop: 8 },
  cell: { width: "25%", alignItems: "center", gap: 7, paddingHorizontal: 2 },
  round: { width: 54, height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center" },
  cellT: { fontSize: 12.5, lineHeight: 17, textAlign: "center" },
});
