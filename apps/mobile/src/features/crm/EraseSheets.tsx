// แผ่นขอลบข้อมูลส่วนบุคคล / ยกเลิกการลบ (ร่าง d-erase-sheet*.png · d-erase-cancel-sheet.png) — คำและกติกาอยู่ใน erase.ts
//   ขอลบ = ยังไม่ลบ รอ 7 วัน ยกเลิกได้ · ปุ่มกดไม่ได้จนกรอกเหตุผล + ติ๊ก + รู้ค่าล่าสุด (วันที่บอกในแผ่นต้องไม่เก่า) · ไม่ใช้ Alert
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { useTheme } from "@/src/theme/index";
import { say } from "./bus";
import { askReady, foundText, memberNote, reaches, REASON_MAX, reasonOk, type ErasePreview, type Erasure } from "./erase";
import { alarm, dayText } from "./format";
import { Box, CheckRow, ErrorText, FadeList, FieldLabel, FreshNote, SheetTitle } from "./sheetKit";
import { useCrmT, type CrmKey } from "./strings";
import { CrmSheet, CtaButton, useSheetPad } from "./ui";
import type { ContactCtl } from "./useContact";
import { useFresh } from "./useFresh";
import { useKept, useSend } from "./useSend";
import type { ContactFull } from "./wire";

type Props = { ctl: ContactCtl; p: ContactFull };
/** แผ่นนี้ทำต่อไม่ได้แล้ว (คนอื่นทำไปก่อน/ลบไปแล้ว) ⇒ ปิดแผ่น + บอกที่จอ */
function useOver(why: CrmKey | null, ctl: ContactCtl) {
  const t = useCrmT();
  const { who, close } = ctl;
  useEffect(() => {
    if (!why) return;
    say({ owner: who, text: t(why), bad: why === "eraseTooLate" });
    close();
  }, [why, who, close, t]);
}

/** op contacts.privacy.eraseRequest */
export function AskEraseSheet({ ctl, p }: Props) {
  const t = useCrmT();
  const { c } = useTheme();
  const lang = useLang();
  const pad = useSheetPad();
  const key = `${ctl.who}/contact/${ctl.id}/erase`;
  const kept = useKept<string>(key);
  const [reason, setReason] = useState(kept?.values ?? "");
  const [agreed, setAgreed] = useState(false);
  const had = useRef<Erasure | null>(null);
  /** แผ่นนี้เคยส่งแล้วไม่รู้ผล */
  const lost = useRef(!!kept?.unsure);
  const s = useSend<string>({ who: ctl.who, what: t("eraseMenu"), title: p.name, okText: () => t(had.current ? foundText(had.current, ctl.who, lost.current) : "eraseAsked"), lateOk: () => t(!had.current || foundText(had.current, ctl.who, lost.current) === "eraseAsked" ? "lateErase" : "lateEraseAlready", { title: p.name }), unsureText: { open: t("eraseUnsure"), late: () => t("lateEraseUnsure", { what: t("eraseMenu"), title: p.name }) }, draftKey: key, why: kept?.why });
  if (s.unsure) lost.current = true;
  const fresh = useFresh(ctl.store);
  // คำตอบสำเร็จทำให้ `erasePreview` หายก่อนแผ่นปิด — ค้างค่าที่แสดงอยู่ไว้
  const last = useRef<ErasePreview | null>(null);
  if (p.erasePreview) last.current = p.erasePreview;
  const v = last.current;
  useOver(s.busy || p.erasePreview ? null : p.erasure ? foundText(p.erasure, ctl.who, lost.current) : "eraseNoMore", ctl);
  if (!v) return null;
  const a = alarm(c, c.surface);
  const member = memberNote(v);
  const now = Date.now();
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.erase-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t("eraseMenu")} />
        {/* จอเตี้ย/ตัวอักษรใหญ่/แป้นพิมพ์ขึ้น: เนื้อเลื่อนได้ ปุ่มอยู่ในจอเสมอ */}
        <FadeList testID="crm.contact.erase.form">
          <Text testID="crm.contact.erase.lead" style={[styles.lead, { color: c.textDim }]}>{t(reaches(v) ? "eraseLeadMember" : "eraseLead")}</Text>
          <View testID="crm.contact.erase.dates" style={[styles.box, { backgroundColor: a.bg, borderColor: a.line }]}>
            <Icon name="calendar" size={22} color={a.ink} />
            <View style={styles.fill}>
              <Text style={[styles.head, { color: a.ink }]}>{t("eraseSheetOn", { day: dayText(v.eraseOn, now, lang) })}</Text>
              <Text style={[styles.noteT, { color: a.ink }]}>{t("eraseUntil", { day: dayText(v.cancelUntil, now, lang) })}</Text>
            </View>
          </View>
          {member ? <Note testID="crm.contact.erase.member-note" icon={member === "eraseMemberNot" ? "shield" : "user"} text={t(member)} more={reaches(v) ? t("eraseReach") : undefined} /> : null}
          <FieldLabel text={t("eraseReason")} />
          <Box testID="crm.contact.erase.reason" label={`${t("eraseReason")} ${t("eraseReasonHint")}`} placeholder={t("eraseReasonEg")} value={reason} onChangeText={setReason} editable={!s.busy} multiline maxLength={REASON_MAX} />
          <Hint reason={reason} testID="crm.contact.erase.hint" />
          <CheckRow testID="crm.contact.erase.agree" label={t("eraseAgree")} on={agreed} disabled={s.busy} onPress={() => setAgreed((x) => !x)} />
        </FadeList>
        <FreshNote fresh={fresh} testID="crm.contact.erase" />
        <ErrorText testID="crm.contact.erase.error" text={s.error} />
        <View style={styles.cta}>
          <CtaButton flat danger fade testID="crm.contact.erase.go" label={t(s.busy ? "eraseGoing" : "eraseGo")} disabled={!askReady({ reason, agreed, known: fresh.state === "ok", busy: s.busy })} onPress={() => void s.run(() => ctl.askErase(reason.trim(), (x) => void (had.current = x)), ctl.close, () => reason)} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

/** ค้างนานกว่านี้ = บอกว่าระบบยังตรวจอยู่ (ชนกับตัวลบ เซิร์ฟเวอร์รอได้ 1–2 นาที) */
const SLOW_MS = 3000;
/** op contacts.privacy.eraseCancel — ทางปลอดภัย ปุ่มจึงเป็นสีปกติ ไม่ใช่แดง */
export function CancelEraseSheet({ ctl, p }: Props) {
  const t = useCrmT();
  const { c } = useTheme();
  const pad = useSheetPad();
  const key = `${ctl.who}/contact/${ctl.id}/erase-cancel`;
  const kept = useKept<string>(key);
  const [reason, setReason] = useState(kept?.values ?? "");
  const s = useSend<string>({ who: ctl.who, what: t("eraseCancel"), title: p.name, okText: t("eraseCancelled"), lateOk: () => t("lateEraseCancel", { title: p.name }), unsureText: { open: t("eraseUnsure"), late: () => t("lateEraseUnsure", { what: t("eraseCancel"), title: p.name }) }, draftKey: key, why: kept?.why });
  useOver(s.busy || p.erasure ? null : p.erased ? "eraseTooLate" : "eraseGone", ctl);
  // ยกเลิกสำเร็จแล้ว `erasure` หายก่อนแผ่นปิด — คงข้อความเดิมไว้
  const linked = useRef(false);
  if (p.erasure) linked.current = p.erasure.memberLinked === true;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!s.busy) return;
    const h = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(h);
  }, [s.busy]);
  return (
    <CrmSheet visible onClose={ctl.close} testID="crm.contact.erase-cancel-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t("eraseCancel")} />
        <FadeList testID="crm.contact.erase-cancel.form">
          <Text testID="crm.contact.erase-cancel.lead" style={[styles.lead, { color: c.textDim }]}>{t("eraseCancelLead")}</Text>
          {linked.current ? <Note testID="crm.contact.erase-cancel.member" icon="user" text={t("eraseCancelMember")} /> : null}
          <FieldLabel text={t("eraseCancelReason")} />
          <Box testID="crm.contact.erase-cancel.reason" label={`${t("eraseCancelReason")} ${t("eraseReasonHint")}`} placeholder={t("eraseCancelEg")} value={reason} onChangeText={setReason} editable={!s.busy} multiline maxLength={REASON_MAX} />
          <Hint reason={reason} testID="crm.contact.erase-cancel.hint" />
        </FadeList>
        {slow ? <Text testID="crm.contact.erase-cancel.slow" accessibilityLiveRegion="polite" style={[styles.slow, { color: c.textDim }]}>{t("eraseSlow")}</Text> : null}
        <ErrorText testID="crm.contact.erase-cancel.error" text={s.error} />
        <View style={styles.cta}>
          <CtaButton flat testID="crm.contact.erase-cancel.go" label={t(s.busy ? "eraseCancelling" : "eraseCancel")} disabled={s.busy || !reasonOk(reason)} onPress={() => void s.run(() => ctl.cancelErase(reason.trim()), ctl.close, () => reason)} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

/** ใต้ช่องเหตุผล: ห้ามใส่ชื่อ/เบอร์ · พิมพ์แล้วแต่ยังสั้นไป = บอกว่าทำไมปุ่มยังกดไม่ได้ (ที่เดียวกัน แผ่นไม่ขยับ) */
function Hint({ reason, testID }: { reason: string; testID: string }) {
  const { c } = useTheme();
  const t = useCrmT();
  return <Text testID={testID} style={[styles.small, styles.hint, { color: c.textDim }]}>{t(reason.trim() && !reasonOk(reason) ? "eraseReasonShort" : "eraseReasonHint")}</Text>;
}
function Note({ icon, text, more, testID }: { icon: IconName; text: string; more?: string; testID: string }) {
  const { c } = useTheme();
  return (
    <View testID={testID} style={[styles.box, styles.note, { backgroundColor: c.box, borderColor: c.box }]}>
      <Icon name={icon} size={22} color={c.textDim} />
      <View style={styles.fill}>
        <Text style={[styles.noteT, { color: c.text }]}>{text}</Text>
        {more ? <Text testID={`${testID}.more`} style={[styles.noteT, styles.more, { color: c.text }]}>{more}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  fill: { flex: 1, minWidth: 0 },
  lead: { fontSize: 16, lineHeight: 23, paddingBottom: 12 },
  box: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  note: { alignItems: "flex-start", marginTop: 10 },
  more: { paddingTop: 4 },
  noteT: { fontSize: 16, lineHeight: 23 },
  head: { fontSize: 16, lineHeight: 23, fontWeight: "700" },
  small: { fontSize: 14, lineHeight: 20 },
  hint: { paddingTop: 6, paddingHorizontal: 4 },
  slow: { fontSize: 15, lineHeight: 21, paddingTop: 8, paddingHorizontal: 4 },
  cta: { paddingTop: 12 },
});
