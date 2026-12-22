// ใบเต็มของรายการรออนุมัติ (MOBILE-CARDS · 22 ธ.ค. 2026) — ที่เดียวที่ข้อเสนอหลายบรรทัด/ยาว และแผนหลายขั้น กดอนุมัติได้
//   ใช้โดย useApprovalFlow (ApprovalCard.tsx): กล่องรออนุมัติ · การ์ดในห้องงาน (จอเต็มและในแผ่น Lekaa) · แชทเดิม /chat/[id]
//   mode "read"    = อ่านก่อนอนุมัติ (ปิด / ตีกลับ / อนุมัติ)
//   mode "confirm" = ยืนยันครั้งที่ 2 ของงานที่ย้อนกลับไม่ได้ — แสดงทั้งใบอีกครั้ง (ยกเลิก / ยืนยัน ทำเลย)
// กติกา: ปุ่มหลักกดได้เมื่อ "เนื้อหาบรรทัดสุดท้ายเคยอยู่บนจอ" — วัดความสูงเนื้อหาเทียบช่องมองจริง (ไม่ใช้เวลา):
//   เนื้อหาพอดีช่อง = กดได้ทันที · ยาวกว่า = ต้องเลื่อนถึงท้าย · เนื้อหาเปลี่ยน/ยืนยันรอบสอง = เริ่มอ่านใหม่
// ผู้เรียก mount เฉพาะตอนเปิด (ปิด = unmount ⇒ เปิดใหม่ต้องอ่านใหม่)
// ข้อความผ่าน i18n · สีจากธีม · JS ล้วน
import { useCallback, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/src/components/ui/text";
import { Icon, Sheet, SysBadge } from "@/src/components/airy";
import { needsFullCard, type ApprovalItem } from "@/src/api/secretary";
import { useT } from "@/src/i18n";
import { glassStyle, shadow, useTheme } from "@/src/theme/index";
import { radii, size, spacing, type as T } from "@/src/theme/tokens";
import { kindLabel, originText } from "./labels";
import { sysColor, sysShortKey } from "./sys";

export type FullCardState = "loading" | "ready" | "error" | "gone" | "partial";
/** chat.send: เซิร์ฟเวอร์ต่อท้ายบรรทัดลงชื่อตอนส่งจริง (R-S1.12c) — ลูกค้าเห็นด้วย จึงต้องอยู่ในใบเต็ม */
export const CHAT_SIGNATURE_KIND = "chat.send";
/** เหลือใต้ช่องมองได้ไม่เกินนี้ = ถือว่าถึงท้าย (เท่าระยะขอบล่างของเนื้อหา — บรรทัดสุดท้ายอยู่บนจอแล้ว) */
const END_SLACK = 12;

/** ช่องเลื่อนที่บอกว่าเนื้อหาถูกแสดงครบแล้วหรือยัง — remount (key) ทุกครั้งที่เนื้อหาเปลี่ยน */
function ReadScroll({ testID, onRead, style, children }: { testID: string; onRead: (v: boolean) => void; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const m = useRef({ view: 0, content: 0, y: 0, reached: false });
  const check = () => {
    const s = m.current;
    if (s.view <= 0 || s.content <= 0) return; // ยังวัดไม่ครบ = ยังไม่ถือว่าอ่าน
    const atEnd = s.y + s.view >= s.content - END_SLACK;
    if (atEnd && s.y > 0) s.reached = true; // เลื่อนถึงท้ายแล้ว = จำไว้ (หมุนจอ/ปุ่มขยับไม่ต้องอ่านใหม่)
    onRead(atEnd || s.reached);
  };
  return (
    <ScrollView
      testID={testID}
      style={style}
      contentContainerStyle={styles.scrollIn}
      showsVerticalScrollIndicator
      persistentScrollbar
      scrollEventThrottle={16}
      onLayout={(e) => {
        m.current.view = e.nativeEvent.layout.height;
        check();
      }}
      onContentSizeChange={(_w, h) => {
        m.current.content = h;
        check();
      }}
      onScroll={(e) => {
        m.current.y = e.nativeEvent.contentOffset.y;
        m.current.view = e.nativeEvent.layoutMeasurement.height;
        m.current.content = e.nativeEvent.contentSize.height;
        check();
      }}
    >
      {children}
    </ScrollView>
  );
}

export function FullCardSheet({
  mode,
  item,
  state = "ready",
  context,
  note,
  error,
  busy,
  testID,
  onClose,
  onApprove,
  onReject,
}: {
  mode: "read" | "confirm";
  item: ApprovalItem | null;
  state?: FullCardState;
  /** บริบทหน้าข้อความ (ชื่อกิจการในกล่องรวม) */
  context?: string | null;
  /** ข้อความของเซิร์ฟเวอร์ตอนขอยืนยันครั้งที่ 2 (เช่น สิ่งที่จะเกิดและย้อนไม่ได้ของงานบัญชี) */
  note?: string | null;
  error?: string | null;
  busy: boolean;
  testID: string;
  onClose: () => void;
  onApprove: () => void;
  onReject?: () => void;
}) {
  const { c } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  /** จอเตี้ย (แนวนอน) = ชีตชิดขอบบน ให้ช่องอ่านสูงที่สุด */
  const low = useWindowDimensions().height < 480;
  /** เนื้อหาที่อ่านครบแล้ว (ตัวข้อความเอง — เปลี่ยน = ต้องอ่านใหม่) */
  const [readOf, setReadOf] = useState<string | null>(null);
  const plan = item?.type === "plan" ? item : null;
  const text = !item ? "" : item.type === "plan" ? [item.title, ...item.steps.map((s) => s.summary)].join("\n") : item.summary;
  const contentKey = `${mode}|${item?.id ?? ""}|${text}`;
  const onRead = useCallback((v: boolean) => setReadOf((x) => (v ? contentKey : x === contentKey ? null : x)), [contentKey]);
  if (!item) return null;

  const shown = state === "ready" && text.trim().length > 0 && (!plan || plan.steps.length > 0);
  const read = shown && readOf === contentKey;
  const module = item.type === "proposal" ? item.module : (item.steps[0]?.module ?? "");
  const origin = originText(t, item.origin);
  const dead = item.origin?.inactive === true;
  const long = state !== "ready" || needsFullCard(item);
  const title = item.type === "plan" ? item.title || t("sec.inbox.plan") : kindLabel(t, item.kind, item.module, item.kindLabel);
  const lead = mode === "confirm" ? t("sec.room.c2.body") : plan ? t("sec.inbox.detail.planHint", { n: plan.steps.length }) : t("sec.inbox.detail.hint");
  const problem = state === "error" ? t("sec.room.ap.err") : state === "gone" ? t("sec.inbox.detail.gone") : state === "partial" ? t("sec.full.partial") : state === "ready" && !shown ? t("sec.full.partial") : null;
  const off = busy || !item.canApprove || dead || !read;
  const okLabel =
    mode === "confirm" ? t("sec.room.c2.ok") : item.type === "plan" ? t("sec.room.ap.approvePlan") : item.customerFacing ? t("sec.room.ap.approveSend") : t("sec.room.ap.approve");
  const id = (read_: string, confirm_: string) => `${testID}-${mode === "confirm" ? confirm_ : read_}`;

  return (
    <Sheet visible onClose={busy ? undefined : onClose} testID={testID} top={low ? 4 : 56 + insets.top} fit={!long}>
      <View style={long ? styles.fill : styles.shrink}>
        {mode === "confirm" ? <Text style={[styles.big, { color: c.text }]}>{t("sec.room.c2.title")}</Text> : null}
        <View style={styles.head}>
          {module ? <SysBadge sys={sysColor(module)} label={t(sysShortKey(module))} solid /> : null}
          <Text style={[mode === "confirm" ? styles.title2 : styles.title, { color: c.text }]} numberOfLines={2}>
            {title}
          </Text>
        </View>
        {origin ? (
          <Text testID={`${testID}-origin`} style={[styles.cap, { color: c.textMuted }]} numberOfLines={1}>
            {origin}
          </Text>
        ) : null}
        {low || (plan && !shown) ? null : <Text style={[styles.cap, { color: c.textMuted }]}>{context ? `${context} · ${lead}` : lead}</Text>}
        {note ? <Text testID={`${testID}-servernote`} style={[styles.box, { color: c.warn.fg, backgroundColor: c.warn.bg }]}>{note}</Text> : null}
        {!shown ? (
          <View style={[glassStyle(c, radii.k + 4), styles.scroll, long ? styles.fill : null, styles.scrollIn]}>
            {state === "loading" ? <ActivityIndicator color={c.textMuted} /> : null}
            {problem ? <Text testID={`${testID}-problem`} style={[styles.body, { color: c.warn.fg }]}>{problem}</Text> : null}
          </View>
        ) : (
          <ReadScroll key={contentKey} testID={`${testID}-scroll`} onRead={onRead} style={[glassStyle(c, radii.k + 4), styles.scroll, long ? styles.fill : styles.fitScroll]}>
            {plan ? (
              <View testID={`${testID}-steps`}>
                {plan.steps.map((s, i) => (
                  <View key={`${i}-${s.kind}`} testID={`${testID}-step`} style={[styles.step, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.textMuted } : null]}>
                    <View style={styles.stepHead}>
                      <Text style={[styles.stepN, { color: c.textMuted }]}>{t("sec.inbox.detail.stepN", { n: i + 1 })}</Text>
                      {s.module ? <SysBadge sys={sysColor(s.module)} label={t(sysShortKey(s.module))} /> : null}
                      <Text style={[styles.stepK, { color: c.text }]} numberOfLines={2}>
                        {kindLabel(t, s.kind, s.module, s.kindLabel)}
                      </Text>
                    </View>
                    {s.destructive ? (
                      <Text testID={`${testID}-step-destructive`} style={[styles.stepX, { color: c.bad.fg, backgroundColor: c.warn.bg }]}>
                        {t("sec.inbox.detail.stepDestructive")}
                      </Text>
                    ) : null}
                    <Text style={[styles.body, { color: c.text }]} selectable>
                      {s.summary}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text testID={`${testID}-text`} style={[styles.body, { color: c.text }]} selectable>
                {text}
              </Text>
            )}
            {item.type === "proposal" && item.kind === CHAT_SIGNATURE_KIND ? (
              <View style={[styles.sig, { borderTopColor: c.divider }]}>
                <Text style={[styles.sigL, { color: c.textMuted }]}>{t("sec.room.ap.sigLabel")}</Text>
                <Text style={[styles.sigT, { color: c.textDim }]}>{t("sec.room.ap.signature")}</Text>
              </View>
            ) : null}
          </ReadScroll>
        )}
        {mode === "read" && item.why && item.canApprove ? <Text style={[styles.box, { color: c.warn.fg, backgroundColor: c.warn.bg }]}>{t("sec.inbox.why", { why: item.why })}</Text> : null}
        {dead || !item.canApprove ? (
          <Text testID={`${testID}-cannot`} style={[styles.box, { color: c.textDim, backgroundColor: c.chip.bg }]}>
            {dead ? t("sec.full.keyInactive") : t("sec.inbox.cannot")}
          </Text>
        ) : shown && !read ? (
          <View testID={`${testID}-scrollhint`} style={[styles.hint, { backgroundColor: c.chip.bg }]}>
            <Icon name="chevron-down" size={15} color={c.textDim} />
            <Text style={[styles.hintT, { color: c.textDim }]}>{mode === "confirm" ? t("sec.full.scrollHint2") : t("sec.full.scrollHint")}</Text>
          </View>
        ) : null}
        {error ? <Text testID={`${testID}-error`} style={[styles.box, { color: c.warn.fg, backgroundColor: c.warn.bg }]}>{error}</Text> : null}
        <View style={[styles.acts, { paddingBottom: insets.bottom }]}>
          <Pressable testID={id("close", "cancel")} accessibilityRole="button" disabled={busy} onPress={onClose} style={[glassStyle(c, size.iconBtn / 2), styles.btn]}>
            <Text style={[styles.btnT, { color: c.text }]} numberOfLines={1}>{mode === "confirm" ? t("sec.room.c2.cancel") : t("sec.inbox.detail.close")}</Text>
          </Pressable>
          {onReject ? (
            (() => {
              const rejOff = busy || state === "gone" || !(item.canApprove || dead);
              return (
                <Pressable testID={`${testID}-reject`} accessibilityRole="button" accessibilityState={{ disabled: rejOff }} disabled={rejOff} onPress={onReject} style={[glassStyle(c, size.iconBtn / 2), styles.btn, styles.rej]}>
                  <Text style={[styles.btnT, { color: rejOff ? c.btnOff.fg : c.text }]} numberOfLines={1}>{t("sec.inbox.reject")}</Text>
                </Pressable>
              );
            })()
          ) : null}
          <Pressable
            testID={id("approve", "ok")}
            accessibilityRole="button"
            accessibilityState={{ disabled: off, busy }}
            accessibilityHint={shown && !read ? t(mode === "confirm" ? "sec.full.scrollHint2" : "sec.full.scrollHint") : undefined}
            disabled={off}
            onPress={onApprove}
            style={[styles.btn, styles.main, off ? { backgroundColor: c.btnOff.bg } : [{ backgroundColor: c.accent }, shadow(c.accentShadow)]]}
          >
            <Text style={[styles.btnT, { color: off ? c.btnOff.fg : c.onAccent }]} numberOfLines={1}>
              {okLabel}
            </Text>
          </Pressable>
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  shrink: { flexShrink: 1, minHeight: 0 },
  big: { fontSize: T.h + 1, fontWeight: "700", lineHeight: 26, marginBottom: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, minWidth: 0, fontSize: T.h + 1, fontWeight: "700", lineHeight: 26 },
  title2: { flex: 1, minWidth: 0, fontSize: T.sub + 1, fontWeight: "600", lineHeight: 21 },
  cap: { fontSize: T.cap, lineHeight: 18, marginTop: 5 },
  scroll: { marginTop: spacing.md },
  fitScroll: { flexGrow: 0, flexShrink: 1 },
  scrollIn: { paddingVertical: 12, paddingHorizontal: 14 },
  body: { fontSize: T.sub + 0.5, lineHeight: 23 },
  sig: { marginTop: 10, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth },
  sigL: { fontSize: 11.5, lineHeight: 16 },
  sigT: { fontSize: T.cap, lineHeight: 18, fontStyle: "italic" },
  step: { paddingVertical: 10 },
  stepHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  stepN: { fontSize: T.cap, fontWeight: "700" },
  stepK: { flex: 1, minWidth: 0, fontSize: T.sub, fontWeight: "700", lineHeight: 20 },
  stepX: { alignSelf: "flex-start", fontSize: T.cap, fontWeight: "700", lineHeight: 18, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, marginBottom: 6, overflow: "hidden" },
  box: { fontSize: 13, lineHeight: 19.5, borderRadius: radii.k + 2, paddingVertical: 8, paddingHorizontal: 12, marginTop: 10, overflow: "hidden" },
  hint: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radii.k + 2, paddingVertical: 7, paddingHorizontal: 12, marginTop: 10 },
  hintT: { flex: 1, minWidth: 0, fontSize: 13, lineHeight: 19, fontWeight: "600" },
  acts: { flexDirection: "row", gap: 8, marginTop: 12 },
  btn: { flex: 1, height: size.iconBtn, borderRadius: size.iconBtn / 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  rej: { flex: 1.2 },
  main: { flex: 1.7 },
  btnT: { fontSize: T.sub + 1, fontWeight: "600" },
});
