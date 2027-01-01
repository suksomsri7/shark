// ใบเต็มของรายการรออนุมัติ (MOBILE-CARDS · 22 ธ.ค. 2026) — ที่เดียวที่ข้อเสนอหลายบรรทัด/ยาว และแผนหลายขั้น กดอนุมัติได้
//   ใช้โดย useApprovalFlow (ApprovalCard.tsx): กล่องรออนุมัติ · การ์ดในห้องงาน (จอเต็มและในแผ่น Lekaa) · แชทเดิม /chat/[id]
//   mode "read"    = อ่านก่อนอนุมัติ (ปิด / ตีกลับ / อนุมัติ)
//   mode "confirm" = ยืนยันครั้งที่ 2 ของงานที่ย้อนกลับไม่ได้ — แสดงทั้งใบอีกครั้ง (ยกเลิก / ยืนยัน ทำเลย)
// กติกา: ปุ่มหลักกดได้เมื่อ "เนื้อหาบรรทัดสุดท้ายเคยอยู่บนจอ" — วัดความสูงเนื้อหาเทียบช่องมองจริง (ไม่ใช้เวลา):
//   ช่องมองจริง = ความสูงของช่องเลื่อนตามที่จัดวางได้จริง หักส่วนที่คีย์บอร์ดบัง · เนื้อหาพอดีช่อง = กดได้ทันที · ยาวกว่า = ต้องเลื่อนถึงท้าย · เนื้อหาเปลี่ยน/ยืนยันรอบสอง = เริ่มอ่านใหม่
// ตัวอักษรใหญ่/จอเล็ก: คำนำ ข้อความเซิร์ฟเวอร์ เหตุผล อยู่ในช่องเลื่อน · ส่วนที่ตรึงไว้จำกัดการขยายตัวอักษร (FIXED_SCALE) ·
//   ช่องอ่านยังเตี้ยกว่า MIN_VIEW ⇒ หัวใบและคำแนะนำย้ายเข้าช่องเลื่อนด้วย เหลือตรึงแค่ปุ่ม (ไม่มีสภาพที่อ่านไม่ได้แล้วปุ่มไม่มีวันเปิด)
// ผู้เรียก mount เฉพาะตอนเปิด (ปิด = unmount ⇒ เปิดใหม่ต้องอ่านใหม่)
// ข้อความผ่าน i18n · สีจากธีม · JS ล้วน
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/src/components/ui/text";
import { Icon, Sheet, SysBadge } from "@/src/components/airy";
import { textNeedsFullCard, type ApprovalItem } from "@/src/api/secretary";
import { useKeyboardTop } from "@/src/lib/keyboard-top";
import { useT } from "@/src/i18n";
import { useOwnAi } from "@/src/lib/own-ai";
import { glassStyle, shadow, useTheme } from "@/src/theme/index";
import { radii, size, spacing, type as T } from "@/src/theme/tokens";
import { isNeutralTwoStep, kindLabel, originText } from "./labels";
import { sysColor, sysShortKey } from "./sys";

export type FullCardState = "loading" | "ready" | "error" | "gone" | "partial";
/** chat.send: เซิร์ฟเวอร์ต่อท้ายบรรทัดลงชื่อตอนส่งจริง (R-S1.12c) — ลูกค้าเห็นด้วย จึงต้องอยู่ในใบเต็ม */
export const CHAT_SIGNATURE_KIND = "chat.send";
/** เหลือใต้ช่องมองได้ไม่เกินนี้ = ถือว่าถึงท้าย (เท่าระยะขอบล่างของเนื้อหา — บรรทัดสุดท้ายอยู่บนจอแล้ว) */
const END_SLACK = 12;
/** ช่องอ่านเตี้ยกว่านี้ (ราว 4 บรรทัด) = ย้ายส่วนหัวเข้าช่องเลื่อน */
const MIN_VIEW = 120;
/** ส่วนที่ตรึงไว้ (หัวใบ · คำแนะนำ · ปุ่ม) ขยายตามขนาดตัวอักษรของเครื่องได้ไม่เกินนี้ — เนื้อหาในช่องเลื่อนขยายเต็มที่ */
const FIXED_SCALE = 1.3;
const BTN_SCALE = 1.15;

/** ช่องเลื่อนที่บอกว่าเนื้อหาถูกแสดงครบแล้วหรือยัง — remount (key) ทุกครั้งที่เนื้อหาเปลี่ยน */
function ReadScroll({ testID, onRead, onCramped, style, children }: { testID: string; onRead: (v: boolean) => void; onCramped: () => void; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const m = useRef({ laid: false, view: 0, content: 0, y: 0, reached: false });
  const box = useRef<ScrollView>(null);
  const kbTop = useKeyboardTop();
  /** visible = ความสูงของช่องที่คนเห็นจริง */
  const judge = (visible: number) => {
    const s = m.current;
    const atEnd = visible > 0 && s.y + visible >= s.content - END_SLACK;
    if (atEnd && s.y > 0) s.reached = true; // เลื่อนถึงท้ายแล้ว = จำไว้ (หมุนจอ/ปุ่มขยับไม่ต้องอ่านใหม่)
    onRead(atEnd || s.reached);
  };
  const check = () => {
    const s = m.current;
    if (!s.laid || s.content <= 0) return; // ยังวัดไม่ครบ = ยังไม่ถือว่าอ่าน
    if (kbTop === null) {
      if (s.view < MIN_VIEW && s.content > s.view + END_SLACK) onCramped();
      return judge(s.view);
    }
    // คีย์บอร์ดเปิดอยู่: ส่วนที่อยู่ใต้ขอบบนของคีย์บอร์ดไม่นับว่าเห็น · วัดตำแหน่งไม่ได้ = ไม่นับทั้งช่อง (รอคีย์บอร์ดปิด)
    const node = box.current?.getNativeScrollRef?.();
    if (!node?.measureInWindow) return judge(0);
    node.measureInWindow((_x: number, y: number, _w: number, h: number) => judge(Math.min(s.view, Math.max(0, Math.min(y + h, kbTop) - y))));
  };
  const checkRef = useRef(check);
  checkRef.current = check;
  useEffect(() => {
    if (kbTop !== null) Keyboard.dismiss(); // ชีตนี้ไม่มีช่องพิมพ์ — คีย์บอร์ดที่ค้าง/เพิ่งเด้งขึ้นมา = ปิด
    checkRef.current(); // คีย์บอร์ดเปิด/ปิด = ตัดสินใหม่
  }, [kbTop]);
  return (
    <ScrollView
      ref={box}
      keyboardDismissMode="on-drag"
      testID={testID}
      style={style}
      contentContainerStyle={styles.scrollIn}
      showsVerticalScrollIndicator
      persistentScrollbar
      scrollEventThrottle={16}
      onLayout={(e) => {
        m.current.laid = true;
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
  fields = [],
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
  /** ช่องที่ถูกแก้ก่อนอนุมัติ (ป้าย · ค่าใหม่) — ต่อท้ายข้อความของใบ */
  fields?: { key: string; label: string; value: string }[];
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
  const ownAi = useOwnAi();
  const insets = useSafeAreaInsets();
  /** จอเตี้ย (แนวนอน) = ชีตชิดขอบบน ให้ช่องอ่านสูงที่สุด */
  const win = useWindowDimensions();
  const low = win.height < 480;
  /** ช่องอ่านเหลือน้อยเกินไป ⇒ ตรึงไว้แค่ปุ่ม ที่เหลือเลื่อนไปกับเนื้อหา · ขนาดจอ/ตัวอักษรเปลี่ยน = วัดใหม่ */
  const dims = `${win.width}x${win.height}@${win.fontScale}`;
  const [tightAt, setTightAt] = useState<string | null>(null);
  const tight = tightAt === dims;
  const onCramped = useCallback(() => setTightAt(dims), [dims]);
  /** เนื้อหาที่อ่านครบแล้ว (ตัวข้อความเอง — เปลี่ยน = ต้องอ่านใหม่) */
  const [readOf, setReadOf] = useState<string | null>(null);
  const plan = item?.type === "plan" ? item : null;
  const text = !item ? "" : item.type === "plan" ? [item.title, ...item.steps.map((s) => s.summary)].join("\n") : item.summary;
  const contentKey = `${mode}|${item?.id ?? ""}|${text}|${fields.map((f) => `${f.key}=${f.value}`).join("|")}`;
  const onRead = useCallback((v: boolean) => setReadOf((x) => (v ? contentKey : x === contentKey ? null : x)), [contentKey]);
  if (!item) return null;

  const shown = state === "ready" && text.trim().length > 0 && (!plan || (plan.steps.length > 0 && plan.steps.every((s) => s.summary.trim().length > 0))); // ขั้นที่ไม่มีข้อความ = ยังอ่านไม่ครบ
  const read = shown && readOf === contentKey;
  const module = item.type === "proposal" ? item.module : (item.steps[0]?.module ?? "");
  const origin = originText(t, item.origin);
  const dead = item.origin?.inactive === true;
  /** ชีตเต็มความสูง (เนื้อหายาว/ยังโหลด/ช่องแคบ) · ไม่งั้นสูงตามเนื้อหา */
  const long = state !== "ready" || tight || textNeedsFullCard(text);
  // แผน: ชื่อแผนยาวได้ (ผู้ช่วยภายนอกตั้งเอง) ⇒ อยู่เต็ม ๆ เป็นบรรทัดแรกของเนื้อหา · หัวใบบอกแค่ว่าเป็นแผน
  const title = item.type === "plan" ? (item.steps.length > 0 ? t("sec.room.ap.plan", { n: item.steps.length }) : t("sec.inbox.plan")) : kindLabel(t, item.kind, item.module, item.kindLabel);
  const neutral = (item.type === "proposal" && isNeutralTwoStep(item.kind)) || item.confirmKind === "important"; // ไม่ใช่การลบ
  const send = item.confirmKind === "send"; // ส่งถึงลูกค้าจริง (ประเภทจากเซิร์ฟเวอร์)
  const lead = mode === "confirm" ? (send ? t("sec.confirm.send.body") : neutral ? t("sec.room.c2.bodyNeutral", { job: title }) : t("sec.room.c2.body")) : t("sec.inbox.detail.hint");
  const also = plan?.alsoSends ? ` · ${t("sec.confirm.send.also")}` : "";
  const problem = state === "error" ? t("sec.room.ap.err") : state === "gone" ? t("sec.inbox.detail.gone") : state === "partial" ? t("sec.full.partial") : state === "ready" && !shown ? t("sec.full.partial") : null;
  const off = busy || !item.canApprove || dead || !read;
  const okLabel =
    mode === "confirm" ? t(send ? "sec.confirm.send.ok" : "sec.room.c2.ok") : item.type === "plan" ? t("sec.room.ap.approvePlan") : item.customerFacing || send ? t("sec.room.ap.approveSend") : t("sec.room.ap.approve");
  const id = (read_: string, confirm_: string) => `${testID}-${mode === "confirm" ? confirm_ : read_}`;

  const head = (
    <>
      {mode === "confirm" ? <Text maxFontSizeMultiplier={FIXED_SCALE} style={[styles.big, { color: c.text }]}>{t(send ? "sec.confirm.send.title" : "sec.room.c2.title")}</Text> : null}
      <View style={styles.head}>
        {module ? <SysBadge sys={sysColor(module)} label={t(sysShortKey(module))} solid /> : null}
        <Text maxFontSizeMultiplier={FIXED_SCALE} style={[mode === "confirm" ? styles.title2 : styles.title, { color: c.text }]} numberOfLines={2}>
          {title}
        </Text>
      </View>
      {origin ? (
        <Text testID={`${testID}-origin`} maxFontSizeMultiplier={FIXED_SCALE} style={[styles.cap, { color: c.textMuted }]} numberOfLines={1}>
          {origin}
        </Text>
      ) : null}
    </>
  );
  const hint =
    dead || !item.canApprove ? (
      <Text testID={`${testID}-cannot`} maxFontSizeMultiplier={FIXED_SCALE} style={[styles.box, { color: c.textDim, backgroundColor: c.chip.bg }]}>
        {dead ? t("sec.full.keyInactive") : t("sec.inbox.cannot")}
      </Text>
    ) : shown && !read ? (
      <View testID={`${testID}-scrollhint`} style={[styles.hint, { backgroundColor: c.chip.bg }]}>
        <Icon name="chevron-down" size={15} color={c.textDim} />
        <Text maxFontSizeMultiplier={FIXED_SCALE} style={[styles.hintT, { color: c.textDim }]}>{mode === "confirm" ? t("sec.full.scrollHint2") : t("sec.full.scrollHint")}</Text>
      </View>
    ) : null;
  /** คำนำ + ข้อความของเซิร์ฟเวอร์ (สิ่งที่จะเกิด/ย้อนไม่ได้) — อยู่บนสุดของเนื้อหา */
  const intro = (
    <>
      {plan && !shown ? null : <Text testID={`${testID}-lead`} style={[styles.lead, { color: c.textMuted }]}>{`${context ? `${context} · ` : ""}${lead}${also}`}</Text>}
      {note ? <Text testID={`${testID}-servernote`} style={[styles.box, styles.inBox, { color: c.warn.fg, backgroundColor: c.warn.bg }]}>{note}</Text> : null}
    </>
  );

  return (
    <Sheet visible onClose={busy ? undefined : onClose} testID={testID} top={low ? 4 : tight ? 4 + insets.top : 56 + insets.top} fit={!long}>
      <View style={long ? styles.fill : styles.shrink}>
        {tight ? null : head}
        {!shown ? (
          <View style={[glassStyle(c, radii.k + 4), styles.scroll, long ? styles.fill : null, styles.scrollIn]}>
            {intro}
            {state === "loading" ? <ActivityIndicator color={c.textMuted} /> : null}
            {problem ? <Text testID={`${testID}-problem`} style={[styles.body, { color: c.warn.fg }]}>{problem}</Text> : null}
          </View>
        ) : (
          <ReadScroll key={contentKey} testID={`${testID}-scroll`} onRead={onRead} onCramped={onCramped} style={[glassStyle(c, radii.k + 4), styles.scroll, long ? styles.fill : styles.fitScroll]}>
            {tight ? <View style={styles.tightHead}>{head}{hint}</View> : null}
            {intro}
            {plan ? (
              <View testID={`${testID}-steps`}>
                {plan.title ? (
                  <Text testID={`${testID}-plantitle`} style={[styles.planT, { color: c.text }]} selectable>
                    {plan.title}
                  </Text>
                ) : null}
                {plan.steps.map((s, i) => (
                  <View key={`${i}-${s.kind}`} testID={`${testID}-step`} style={[styles.step, i > 0 || plan.title ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.textMuted } : null]}>
                    <View style={styles.stepHead}>
                      <Text style={[styles.stepN, { color: c.textMuted }]}>{t("sec.inbox.detail.stepN", { n: i + 1 })}</Text>
                      {s.module ? <SysBadge sys={sysColor(s.module)} label={t(sysShortKey(s.module))} /> : null}
                      <Text style={[styles.stepK, { color: c.text }]} numberOfLines={2}>
                        {kindLabel(t, s.kind, s.module, s.kindLabel)}
                      </Text>
                    </View>
                    {s.destructive ? (
                      <Text testID={`${testID}-step-destructive`} style={[styles.stepX, { color: c.bad.fg, backgroundColor: c.warn.bg }]}>
                        {t(s.confirmKind === "send" ? "sec.confirm.send.step" : s.confirmKind === "important" ? "sec.room.ap.cls.twoStep" : "sec.inbox.detail.stepDestructive")}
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
            {ownAi && item.type === "proposal" && item.kind === CHAT_SIGNATURE_KIND ? (
              <View style={[styles.sig, { borderTopColor: c.divider }]}>
                <Text style={[styles.sigL, { color: c.textMuted }]}>{t("sec.room.ap.sigLabel")}</Text>
                <Text style={[styles.sigT, { color: c.textDim }]}>{t("sec.room.ap.signature")}</Text>
              </View>
            ) : null}
            {fields.length > 0 ? (
              <View testID={`${testID}-fields`} style={[styles.fields, { backgroundColor: c.chip.bg }]}>
                <Text style={[styles.sigL, { color: c.textMuted }]}>{t("sec.room.ap.editedFields")}</Text>
                {fields.map((f) => (
                  <Text key={f.key} style={[styles.fieldT, { color: c.text }]} selectable>
                    <Text style={{ color: c.textMuted }}>{`${f.label}: `}</Text>
                    {f.value}
                  </Text>
                ))}
              </View>
            ) : null}
            {mode === "read" && item.why && item.canApprove ? <Text testID={`${testID}-why`} style={[styles.box, { color: c.warn.fg, backgroundColor: c.warn.bg }]}>{t("sec.inbox.why", { why: item.why })}</Text> : null}
          </ReadScroll>
        )}
        {tight && shown ? null : hint}
        {error ? <Text testID={`${testID}-error`} maxFontSizeMultiplier={FIXED_SCALE} numberOfLines={5} style={[styles.box, { color: c.warn.fg, backgroundColor: c.warn.bg }]}>{error}</Text> : null}
        <View style={[styles.acts, { paddingBottom: insets.bottom }]}>
          <Pressable testID={id("close", "cancel")} accessibilityRole="button" disabled={busy} onPress={onClose} style={[glassStyle(c, size.iconBtn / 2), styles.btn]}>
            <Text maxFontSizeMultiplier={BTN_SCALE} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.btnT, { color: c.text }]} numberOfLines={1}>{mode === "confirm" ? t("sec.room.c2.cancel") : t("sec.inbox.detail.close")}</Text>
          </Pressable>
          {onReject ? (
            (() => {
              const rejOff = busy || state === "gone" || !(item.canApprove || dead);
              return (
                <Pressable testID={`${testID}-reject`} accessibilityRole="button" accessibilityState={{ disabled: rejOff }} disabled={rejOff} onPress={onReject} style={[glassStyle(c, size.iconBtn / 2), styles.btn, styles.rej]}>
                  <Text maxFontSizeMultiplier={BTN_SCALE} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.btnT, { color: rejOff ? c.btnOff.fg : c.text }]} numberOfLines={1}>{t("sec.inbox.reject")}</Text>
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
            <Text maxFontSizeMultiplier={BTN_SCALE} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.btnT, { color: off ? c.btnOff.fg : c.onAccent }]} numberOfLines={1}>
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
  lead: { fontSize: T.cap, lineHeight: 18, marginBottom: 8 },
  inBox: { marginTop: 0, marginBottom: 10 },
  tightHead: { marginBottom: 10 },
  planT: { fontSize: T.sub + 1.5, fontWeight: "700", lineHeight: 23, marginBottom: 8 },
  fields: { borderRadius: radii.k + 2, paddingVertical: 8, paddingHorizontal: 12, marginTop: 10 },
  fieldT: { fontSize: T.sub, lineHeight: 21, marginTop: 2 },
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
