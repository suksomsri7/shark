// ชิ้นส่วนที่ปฏิทินกับไทม์ไลน์ใช้ร่วมกัน (K7d): ชิปตัวกรองคน · แถวในแผ่นตัวเลือก · แผ่นเลือกคน · โครงจอ (หัวจอ + เนื้อ + แถบ + แผงการ์ดของแท็บเล็ต)
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Stack } from "expo-router";
import { AiryScreen, Icon } from "@/src/components/airy";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { Toggle } from "@/src/components/secretary/SettingRow";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import { CardBody } from "./CardBody";
import { CardPanel, useBarCol, type CardPanelCtl, type useListCol } from "./CardPanel";
import { CardSheets } from "./cardSheets";
import type { Who } from "./calView";
import { Blocked } from "./frame";
import type { Block } from "./gate";
import type { Edit } from "./planStore";
import { SHELVED_BAR, ShelfBars, ShelvedNote } from "./Shelved";
import type { ShelfRef } from "./shelfStore";
import { UndoBar } from "./sheets";
import { useKbT, type KbKey } from "./strings";
import { KbTopBar } from "./TopBar";
import { Opt, PlainIconBtn } from "./ui";
import type { Bar } from "./useBoard";
import type { CardCtl } from "./useCard";
import { useShelf } from "./useShelf";

type Screen = "calendar" | "timeline";
type Props = {
  screen: Screen;
  title: string;
  sys: string | null;
  onBack: () => void;
  /** ไม่ส่ง = ไม่มีปุ่ม ⋯ (ถูกปิด/ยังเปิดไม่ได้) */
  onMenu?: () => void;
  blocked: Block | null;
  tenantId: string;
  /** บอร์ดอยู่ในคลัง: ข้อความแทนเนื้อจอ */
  shelved?: { board: ShelfRef; restore: boolean | null; onRefresh: () => Promise<void> } | null;
  plan: { bar: Bar<Edit> | null; undo: () => void; closeBar: () => void; fail: { text: string; again: boolean } | null; retryFail: () => void; closeFail: () => void };
  panel: CardPanelCtl<string>;
  card: CardCtl;
  col: ReturnType<typeof useListCol>;
  /** แผ่นล่างของจอ (วางนอก AiryScreen) */
  sheets?: ReactNode;
  children: ReactNode;
};
const WORDS: Record<Screen, Record<"no" | "missing" | "menu", KbKey>> = { calendar: { no: "calDenied", missing: "calMissing", menu: "calMenu" }, timeline: { no: "tlDenied", missing: "tlMissing", menu: "tlMenu" } };

export function PlanFrame({ screen, title, sys, onBack, onMenu, blocked, tenantId, shelved = null, plan, panel, card, col, sheets, children }: Props) {
  const wide = useWideScreen();
  const t = useKbT();
  const w = WORDS[screen];
  const open = panel.item;
  const barCol = useBarCol(panel);
  const shelf = useShelf({ tenantId, sys, list: false }); // บอร์ดถูกเก็บขณะเปิดอยู่: กู้จากที่นี่ได้
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !panel.open }} />
      <AiryScreen testID={`kanban.${screen}`} topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
        <View style={col}>
          <KbTopBar screen={screen} title={title} wide={wide} onBack={onBack} right={onMenu && !blocked && !shelved ? <PlainIconBtn testID={`kanban.${screen}.menu`} icon="more-horizontal" label={t(w.menu)} onPress={onMenu} /> : undefined} />
        </View>
        {blocked ? (
          <Blocked screen={screen} sys={sys} why={blocked} no={w.no} missing={w.missing} />
        ) : shelved ? (
          <View style={[styles.root, col]}>
            <ShelvedNote {...shelved} ctl={shelf} />
          </View>
        ) : (
          children
        )}
        <Animated.View pointerEvents="box-none" style={[styles.over, wide ? null : styles.overPhone, barCol]}>
          {/* ผลล้มอยู่เหนือผลสำเร็จ ไม่ทับกัน */}
          <ShelfBars ctl={shelf} bottom={shelved ? SHELVED_BAR : CTA_BOTTOM} onOpen={() => {}}>
            <UndoBar stacked screen={screen} bar={plan.fail && { id: 0, text: plan.fail.text, bad: true, ...(plan.fail.again ? { undo: true, again: true } : {}) }} canUndo={!shelved} onUndo={plan.retryFail} onClose={plan.closeFail} wide={false} bottom={0} />
            <UndoBar stacked screen={screen} bar={plan.bar} canUndo={!shelved} onUndo={plan.undo} onClose={plan.closeBar} wide={false} bottom={0} />
          </ShelfBars>
        </Animated.View>
        {wide && open ? (
          <CardPanel ctl={panel}>
            <CardBody key={open} ctl={card} wide onClose={panel.close} />
          </CardPanel>
        ) : null}
      </AiryScreen>
      {shelved ? null : sheets}
      {wide && open ? <CardSheets ctl={card} /> : null}
    </View>
  );
}

/** ตัวกรองคนที่ใช้อยู่ — แตะ = เอาออก */
export function WhoChip({ screen, who, onClear }: { screen: Screen; who: Who; onClear: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  if (!who) return null;
  const label = who === "me" ? t("mine") : who.name;
  return (
    <View style={styles.chips}>
      <Pressable testID={`kanban.${screen}.chip.person`} onPress={onClear} accessibilityRole="button" accessibilityLabel={t("removeFilter", { x: label })} style={styles.chipHit}>
        <View style={[styles.chip, { backgroundColor: c.accent }]}>
          <Text style={[styles.chipT, { color: c.onAccent }]} numberOfLines={1}>
            {label}
          </Text>
          <Icon name="x" size={16} color={c.onAccent} />
        </View>
      </Pressable>
    </View>
  );
}
/** แถวมีสวิตช์ในแผ่น ⋯ (มีผลทันที แผ่นค้างไว้) */
export function SwitchRow({ testID, first = false, title, on, onFlip }: { testID: string; first?: boolean; title: string; on: boolean; onFlip: (on: boolean) => void }) {
  return <Opt testID={testID} first={first} title={title} right={<Toggle testID={`${testID}-switch`} label={title} value={on} onChange={() => onFlip(!on)} />} onPress={() => onFlip(!on)} />;
}
/** แถว "หัวข้อ · ค่าปัจจุบัน ›" ในแผ่น ⋯ */
export function ValueRow({ testID, first = false, title, value, onPress }: { testID: string; first?: boolean; title: string; value: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Opt
      testID={testID}
      first={first}
      title={title}
      go
      right={
        <Text style={[styles.val, { color: c.textDim }]} numberOfLines={1}>
          {value}
        </Text>
      }
      onPress={onPress}
    />
  );
}
/** ที่ว่างท้ายรายการ: ข้อความล้มค้างอยู่จนกว่าจะปิด ต้องเลื่อนแถวสุดท้ายพ้นแถบได้ */
export const listBottom = (fail: unknown): number => (fail ? 260 : 96);
export const whoWord = (who: Who, t: (k: KbKey) => string): string => (who === "me" ? t("mine") : (who?.name ?? t("anyPerson")));

const styles = StyleSheet.create({
  root: { flex: 1 },
  over: { position: "absolute", top: 0, bottom: 0 },
  overPhone: { left: 0, right: 0 },
  chips: { flexDirection: "row", paddingHorizontal: 20, paddingTop: 8 },
  chipHit: { paddingVertical: 3, maxWidth: "100%" },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 14, paddingVertical: 9, paddingLeft: 14, paddingRight: 10 },
  chipT: { flexShrink: 1, fontSize: 15, lineHeight: 21, fontWeight: "600" },
  val: { flexShrink: 1, maxWidth: "60%", fontSize: 16, lineHeight: 22 },
});
