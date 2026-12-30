// ความเคลื่อนไหวของดีล/ลูกค้า (แบบ Timeline.png) — เนื้อจอ · กิจกรรม (op activities.list) + การย้ายขั้น (ประวัติใน deals.get)
import { useState, type ReactNode } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Loading } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { shadow, useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import { Avatar } from "./DealCardView";
import type { StageMove } from "./dealStore";
import { TextLink } from "./sheetKit";
import { UndoBar } from "./sheets";
import { useCrmT } from "./strings";
import { FILTERS, actLine, emptyOf, mergeTimeline, moveLine, timelineView, type Entry } from "./timeline";
import type { LoadFail } from "./api";
import { CrmTopBar } from "./TopBar";
import { EmptyView, LoadErrorView } from "./ui";
import type { Bar } from "./useBar";
import { useHardwareBack } from "./useFront";
import { useTimeline, type TimelineOf } from "./useTimeline";
import type { Act } from "./wire";

const NO_MOVES: readonly StageMove[] = [];
/** เนื้อยาวกว่านี้ = พับ แตะเพื่ออ่านทั้งหมด */
const FOLD = 6;

/** ดีลของแถบนี้โหลดได้ไหม (deals.get ที่จอเรียกอยู่แล้ว) — แถบว่างเพราะมองไม่เห็นดีล ≠ ยังไม่มีความเคลื่อนไหว */
export type OwnerLoad = { ready: boolean; fail: LoadFail | null; retry: () => void };

export function TimelineBody({ of, sys, tenantId, wide, moves = NO_MOVES, owner, seen, rev = 0, bar, onCloseBar, foot, onClose }: { of: TimelineOf; sys: string | null; tenantId: string; wide: boolean; moves?: readonly StageMove[]; owner?: OwnerLoad; /** รู้แล้วว่าเห็นลูกค้าคนนี้ */ seen?: boolean; /** เปลี่ยน = โหลดใหม่ (จดโน้ตสำเร็จ) */ rev?: number; bar: Bar | null; onCloseBar: () => void; /** แถบล่าง (จดโน้ตของดีล · มีแถบข้อความในตัว) */ foot?: ReactNode; onClose: () => void }) {
  const t = useCrmT();
  const { c } = useTheme();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  useHardwareBack(onClose);
  // ลิงก์ตรงของดีลที่ไม่มี sys: รอผล deals.get บอกระบบ แล้วถามรายการรอบเดียว
  const held = !!owner && !sys;
  const s = useTimeline(of, sys, tenantId, rev, seen, held);
  const [pulling, setPulling] = useState(false);
  const now = Date.now();
  const rows = mergeTimeline(s.acts, moves, s.more, s.filter);
  const none = emptyOf(s.filter);
  const view = timelineView({ list: s.view, rows: rows.length, owner: !owner || owner.ready ? "ok" : owner.fail ? "fail" : "wait", held });
  const failRow = s.fail ? (
    <View testID="crm.timeline.list-error" accessibilityLiveRegion="polite" style={styles.fail}>
      <Text style={[styles.failT, { color: c.status.fail }]}>{t(s.failed === "more" ? "moreFailed" : "refreshFailed", { why: s.fail.text })}</Text>
      <TextLink testID="crm.timeline.list-retry" label={t("retry")} onPress={s.retry} />
    </View>
  ) : null;
  return (
    <KeyboardFrame inSheet={false} bottomInset={insets.bottom} style={styles.fill}>
      <CrmTopBar screen="timeline" title={t("activity")} wide={wide} onBack={onClose} />
      <View accessibilityRole="tablist" style={styles.tabs}>
        {FILTERS.map((f) => {
          const on = f === s.filter;
          return (
            <Pressable key={f} testID={`crm.timeline.filter.${f}`} onPress={() => (on ? undefined : s.setFilter(f))} hitSlop={{ top: 4, bottom: 4 }} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, { backgroundColor: on ? c.accent : c.chip.bg }]}>
              <Text style={[styles.tabT, { color: on ? c.onAccent : c.chip.fg }]}>{t(`tl_${f}`)}</Text>
            </Pressable>
          );
        })}
      </View>
      {view === "loading" ? (
        <View style={styles.state}>
          <Loading testID="crm.timeline.loading" />
        </View>
      ) : view === "error" && s.fail ? (
        <View style={styles.state}>
          <LoadErrorView testID="crm.timeline.load-error" fail={s.fail} onRetry={s.retry} onBack={onClose} />
        </View>
      ) : view === "owner-error" && owner?.fail ? (
        <View style={styles.state}>
          <LoadErrorView testID="crm.timeline.load-error" fail={owner.fail} onRetry={owner.retry} onBack={onClose} />
        </View>
      ) : view === "empty" ? (
        <EmptyView testID="crm.timeline.empty" title={t(none.title)} sub={t(none.sub)} />
      ) : (
        <FlatList<Entry>
          testID="crm.timeline.list"
          style={styles.fill}
          data={rows}
          keyExtractor={(x) => `${x.kind}:${x.id}`}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.page}
          onEndReachedThreshold={0.6}
          onEndReached={s.next}
          refreshControl={
            <RefreshControl
              refreshing={pulling}
              tintColor={c.textMuted}
              onRefresh={() => {
                setPulling(true);
                void s.refresh().then(() => setPulling(false));
              }}
            />
          }
          ListHeaderComponent={s.failed === "first" ? failRow : null}
          ListFooterComponent={s.loadingMore ? <ActivityIndicator testID="crm.timeline.more-loading" style={styles.more} color={c.textDim} /> : s.failed === "more" ? failRow : null}
          renderItem={({ item: x }) =>
            x.kind === "act" ? (
              <ActCard x={x.act} now={now} />
            ) : (
              <Text testID={`crm.timeline.move.${x.id}`} style={[styles.move, { color: c.textDim }]}>
                {moveLine(x.move, now, lang, t)}
              </Text>
            )
          }
        />
      )}
      {foot ?? <UndoBar screen="timeline" bar={bar} onUndo={onCloseBar} onClose={onCloseBar} wide={false} bottom={CTA_BOTTOM} />}
    </KeyboardFrame>
  );
}

function ActCard({ x, now }: { x: Act; now: number }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const a = actLine(x, now, lang, t);
  return (
    <Pressable testID={`crm.timeline.act.${x.id}`} disabled={!long} onPress={() => setOpen(!open)} accessibilityRole={long ? "button" : undefined} accessibilityHint={long && !open ? t("readMore") : undefined} style={[styles.card, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
      <View style={styles.who}>
        <Avatar name={a.by} />
        <Text style={[styles.meta, { color: c.textDim }]}>
          <Text style={[styles.by, { color: c.text }]}>{a.by}</Text>
          {`  ${a.meta}`}
        </Text>
      </View>
      {a.title ? <Text style={[styles.title, { color: c.text }]}>{a.title}</Text> : null}
      {a.body ? (
        // ข้อความยาว = พับที่ FOLD บรรทัด (นับจากความสูงจริง: วัดครั้งแรกแบบไม่จำกัด)
        <Text onLayout={(e) => (long ? undefined : setLong(e.nativeEvent.layout.height > FOLD * LINE + 2))} numberOfLines={long && !open ? FOLD : undefined} style={[styles.body, { color: c.text }]}>
          {a.body}
        </Text>
      ) : null}
      {long && !open ? <Text style={[styles.readMore, { color: c.textDim }]}>{t("readMore")}</Text> : null}
    </Pressable>
  );
}

const LINE = 23;
const styles = StyleSheet.create({
  fill: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  tabs: { flexDirection: "row", gap: 8, paddingTop: 8, paddingHorizontal: 20, paddingBottom: 8 },
  tab: { minHeight: 38, borderRadius: 14, paddingHorizontal: 14, justifyContent: "center" },
  tabT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  page: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 92, gap: 10, width: "100%", maxWidth: 720, alignSelf: "center" },
  card: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 },
  who: { flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 6 },
  meta: { flex: 1, fontSize: 14, lineHeight: 20 },
  by: { fontWeight: "600" },
  title: { fontSize: 16, lineHeight: LINE, fontWeight: "600" },
  body: { fontSize: 16, lineHeight: LINE },
  readMore: { fontSize: 14, lineHeight: 20, paddingTop: 4, textDecorationLine: "underline" },
  move: { fontSize: 14, lineHeight: 20, paddingHorizontal: 6, paddingVertical: 4 },
  more: { paddingVertical: 16 },
  fail: { paddingHorizontal: 4 },
  failT: { fontSize: 15, lineHeight: 21 },
});
