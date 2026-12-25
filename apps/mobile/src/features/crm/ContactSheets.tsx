// แผ่นของลูกค้ารายคน: เมนู ⋯ (ContactMenu) · แก้ไข · สถานะ · ป้าย · ผู้ดูแล · ข่าวสาร/ความยินยอม · เก็บเข้าคลัง/กู้คืน · จดโน้ต · งานติดตามใหม่
//   ทุกแผ่นวางนอก AiryScreen (ม่านคลุมเต็มจอ) · ล้มแล้วข้อความอยู่ในแผ่น สิ่งที่กรอกไม่หาย · "ลบข้อมูลส่วนบุคคล" ไม่แสดง (ยังไม่มีคำสั่ง)
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { NewTaskSheet } from "./NewTaskSheet";
import { Box, ChoiceRow, ErrorText, FieldLabel, MenuRow, SheetTitle } from "./sheetKit";
import { useCrmT } from "./strings";
import { CrmSheet, CtaButton, useSheetPad } from "./ui";
import type { ContactCtl } from "./useContact";
import type { CrmNav } from "./useNav";
import { LEADS, type ContactFull } from "./wire";

const REASON_MIN = 5;

/** ตัวห่อแผ่นที่มีฟอร์มพิมพ์: จัดการคีย์บอร์ด + ปุ่มบันทึกล็อกตอนส่ง */
export function useSend(ctl: { say: (t: string, bad?: boolean) => void }, okText: string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const on = useRef(true);
  useEffect(
    () => () => {
      on.current = false;
    },
    [],
  );
  const run = async (fn: () => Promise<string | null>, after?: () => void) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    const err = await fn();
    lock.current = false;
    if (err) {
      if (on.current) {
        setError(err);
        setBusy(false);
      }
      return;
    }
    ctl.say(okText);
    after?.();
  };
  return { busy, error, run, setError };
}

export function ContactSheets({ ctl, nav }: { ctl: ContactCtl; nav: CrmNav }) {
  const t = useCrmT();
  const data = ctl.data?.contact ?? null;
  if (!data) return null;
  return (
    <>
      <Menu ctl={ctl} nav={nav} p={data} />
      {ctl.sheet === "edit" ? <Edit ctl={ctl} p={data} /> : null}
      {ctl.sheet === "status" ? <Status ctl={ctl} p={data} /> : null}
      {ctl.sheet === "tags" ? <Tags ctl={ctl} p={data} /> : null}
      {ctl.sheet === "owner" ? <Owner ctl={ctl} p={data} /> : null}
      {ctl.sheet === "consent" ? <Consent ctl={ctl} p={data} /> : null}
      {ctl.sheet === "archive" ? <Archive ctl={ctl} p={data} /> : null}
      {ctl.sheet === "note" ? <Note ctl={ctl} /> : null}
      <NewTaskSheet open={ctl.sheet === "task"} scope={ctl.scope} about={{ id: data.id, name: data.name }} onClose={ctl.close} onSaved={() => (ctl.say(t("taskSaved")), void ctl.reload())} />
    </>
  );
}
function Menu({ ctl, nav, p }: { ctl: ContactCtl; nav: CrmNav; p: ContactFull }) {
  const t = useCrmT();
  const open = ctl.sheet === "menu";
  const go = (k: NonNullable<ContactCtl["sheet"]>) => () => ctl.setSheet(k);
  return (
    <CrmSheet visible={open} onClose={ctl.close} testID="crm.contact.menu-sheet">
      <SheetTitle title={p.name} />
      {p.archived ? (
        <MenuRow first arrow={false} testID="crm.contact.menu.restore" label={t("restore")} onPress={go("archive")} />
      ) : (
        <>
          <MenuRow first testID="crm.contact.menu.edit" label={t("editInfo")} onPress={go("edit")} />
          <MenuRow
            testID="crm.contact.menu.new-deal"
            label={t("newDealWith")}
            onPress={() => {
              ctl.close();
              nav.newDeal({ id: p.id, name: p.name });
            }}
          />
          <MenuRow testID="crm.contact.menu.status" label={t("status")} value={t(`lead_${p.lead}`)} onPress={go("status")} />
          <MenuRow testID="crm.contact.menu.tags" label={t("tags")} value={p.tags.join(", ")} onPress={go("tags")} />
          <MenuRow testID="crm.contact.menu.owner" label={t("changeOwner")} value={p.owner ?? undefined} onPress={go("owner")} />
          <MenuRow testID="crm.contact.menu.consent" label={t("consentMenu")} onPress={go("consent")} />
          <MenuRow arrow={false} testID="crm.contact.menu.archive" label={t("archive")} onPress={go("archive")} />
        </>
      )}
    </CrmSheet>
  );
}

/** op contacts.update — ส่งเฉพาะช่องที่แก้ · ช่องที่ถูกปิดตามสิทธิ์แก้ไม่ได้ */
function Edit({ ctl, p }: { ctl: ContactCtl; p: ContactFull }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const [v, setV] = useState({ firstName: p.firstName ?? p.name, lastName: p.lastName ?? "", phone: p.phoneHidden ? "" : (p.phoneText ?? ""), email: p.emailHidden ? "" : (p.email ?? ""), jobTitle: p.jobTitle ?? "" });
  const [bad, setBad] = useState<string | null>(null);
  const s = useSend(ctl, t("saved"));
  const was = { firstName: p.firstName ?? p.name, lastName: p.lastName ?? "", phone: p.phoneHidden ? "" : (p.phoneText ?? ""), email: p.emailHidden ? "" : (p.email ?? ""), jobTitle: p.jobTitle ?? "" };
  const save = () => {
    if (!v.firstName.trim()) return setBad(t("needName2"));
    const body: Record<string, unknown> = {};
    (Object.keys(v) as (keyof typeof v)[]).forEach((k) => {
      if (v[k].trim() === was[k].trim()) return;
      if ((k === "phone" && p.phoneHidden) || (k === "email" && p.emailHidden)) return;
      body[k] = v[k].trim() || (k === "firstName" ? v[k].trim() : null);
    });
    if (!Object.keys(body).length) return ctl.close();
    void s.run(() => ctl.edit(body), ctl.close);
  };
  const field = (k: keyof typeof v, label: string, hidden = false) => (
    <>
      <FieldLabel text={label} />
      <Box testID={`crm.contact.edit.${k}`} label={label} value={hidden ? t("hiddenByRight") : v[k]} editable={!hidden} onChangeText={(x) => (setV((o) => ({ ...o, [k]: x })), setBad(null))} noCaps={k === "email" || k === "phone"} maxLength={200} />
    </>
  );
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.edit-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t("editInfo")} />
        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {field("firstName", t("firstName"))}
          {field("lastName", t("lastName"))}
          {field("phone", t("phone"), p.phoneHidden)}
          {field("email", t("email"), p.emailHidden)}
          {field("jobTitle", t("jobTitle"))}
          <ErrorText testID="crm.contact.edit.error" text={bad ?? s.error} />
        </ScrollView>
        <View style={styles.cta}>
          <CtaButton flat testID="crm.contact.edit.save" label={t(s.busy ? "saving" : "save")} disabled={s.busy} onPress={save} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

/** op contacts.setLeadStatus */
function Status({ ctl, p }: { ctl: ContactCtl; p: ContactFull }) {
  const t = useCrmT();
  const s = useSend(ctl, t("saved"));
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.status-sheet">
      <SheetTitle title={t("status")} />
      {LEADS.map((x, i) => (
        <ChoiceRow key={x} first={i === 0} testID={`crm.contact.status.${x}`} label={t(`lead_${x}`)} on={p.lead === x} onPress={() => (p.lead === x ? ctl.close() : void s.run(() => ctl.setLead(x), ctl.close))} />
      ))}
      <ErrorText testID="crm.contact.status.error" text={s.error} />
    </CrmSheet>
  );
}

/** op contacts.setTags — เพิ่ม/ลบทีละอัน */
function Tags({ ctl, p }: { ctl: ContactCtl; p: ContactFull }) {
  const t = useCrmT();
  const { c } = useTheme();
  const pad = useSheetPad();
  const [text, setText] = useState("");
  const s = useSend(ctl, t("saved"));
  const add = () => {
    const x = text.trim();
    if (!x) return;
    void s.run(() => ctl.setTags({ add: [x] }), () => setText(""));
  };
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.tags-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t("tags")} />
        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
          {p.tags.length ? (
            p.tags.map((x, i) => (
              <Pressable key={x} testID={`crm.contact.tag.${i}`} onPress={() => void s.run(() => ctl.setTags({ remove: [x] }))} accessibilityRole="button" accessibilityLabel={`${t("removeTag")} ${x}`} style={[styles.tagRow, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
                <Text style={[styles.tagT, { color: c.text }]}>{x}</Text>
                <Icon name="x" size={20} color={c.textDim} />
              </Pressable>
            ))
          ) : (
            <Text style={[styles.empty, { color: c.textDim }]}>{t("noTags")}</Text>
          )}
        </ScrollView>
        <FieldLabel text={t("newTag")} />
        <Box testID="crm.contact.tag-input" label={t("newTag")} value={text} onChangeText={setText} maxLength={60} />
        <ErrorText testID="crm.contact.tags.error" text={s.error} />
        <View style={styles.cta}>
          <CtaButton flat testID="crm.contact.tag-add" label={t(s.busy ? "saving" : "addTag")} disabled={s.busy || !text.trim()} onPress={add} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

/** op deals.owners.list → contacts.assign */
function Owner({ ctl, p }: { ctl: ContactCtl; p: ContactFull }) {
  const t = useCrmT();
  const s = useSend(ctl, t("saved"));
  const o = ctl.owners;
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.owner-sheet">
      <SheetTitle title={t("changeOwner")} />
      {o === "error" ? (
        <CtaButton flat quiet testID="crm.contact.owner.retry" label={t("retry")} onPress={ctl.retryOwners} />
      ) : !o ? (
        <Text style={styles.wait}>{t("loading")}</Text>
      ) : (
        <ScrollView style={styles.scroll}>
          {o.map((x, i) => (
            <ChoiceRow key={x.id} first={i === 0} testID={`crm.contact.owner.${x.id}`} label={x.me ? `${x.name} (${t("me")})` : x.name} on={p.ownerId === x.id} onPress={() => (p.ownerId === x.id ? ctl.close() : void s.run(() => ctl.assign(x.id), ctl.close))} />
          ))}
        </ScrollView>
      )}
      <ErrorText testID="crm.contact.owner.error" text={s.error} />
    </CrmSheet>
  );
}

/** op contacts.setOptOut · contacts.setTrackingOptOut · contacts.consents.set — 403 ของลูกค้าที่ผูกสมาชิก = ข้อความในแผ่น */
function Consent({ ctl, p }: { ctl: ContactCtl; p: ContactFull }) {
  const t = useCrmT();
  const { c } = useTheme();
  const s = useSend(ctl, t("saved"));
  const row = (testID: string, label: string, on: boolean | null, onText: string, offText: string, flip: () => Promise<string | null>, first = false) => (
    <Pressable key={testID} testID={testID} onPress={() => void s.run(flip)} accessibilityRole="switch" accessibilityState={{ checked: !!on }} accessibilityLabel={`${label} ${on === null ? t("consentUnknown") : on ? onText : offText}`} style={[styles.tagRow, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <View style={styles.fill}>
        <Text style={[styles.tagT, { color: c.text }]}>{label}</Text>
        <Text style={[styles.sub, { color: c.textDim }]}>{on === null ? t("consentUnknown") : on ? onText : offText}</Text>
      </View>
      <View style={[styles.sw, { backgroundColor: on ? c.accent : c.chip.bg }]}>
        <View style={[styles.knob, on ? styles.knobOn : null, { backgroundColor: on ? c.onAccent : c.surface }]} />
      </View>
    </Pressable>
  );
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.consent-sheet">
      <SheetTitle title={t("consentMenu")} sub={p.memberLinked ? t("consentMember") : undefined} />
      <ScrollView style={styles.scroll}>
        {row("crm.contact.optout", t("optOutMarketing"), !p.optOut, t("optOutOff"), t("optOutOn"), () => ctl.setOptOut(!p.optOut), true)}
        {row("crm.contact.tracking", t("trackingTitle"), !p.trackingOptOut, t("trackingOff"), t("trackingOn"), () => ctl.setTracking(!p.trackingOptOut))}
        {p.channels.map((x) =>
          row(`crm.contact.consent.${x.channel}`, x.label, x.granted, t("consentYes"), t("consentNo"), () => ctl.setConsent(x.channel, x.granted !== true)),
        )}
      </ScrollView>
      <ErrorText testID="crm.contact.consent.error" text={s.error} />
    </CrmSheet>
  );
}

/** op contacts.archive / contacts.restore — ยืนยัน + เหตุผล (≥ 5 ตัวอักษร) */
function Archive({ ctl, p }: { ctl: ContactCtl; p: ContactFull }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const [reason, setReason] = useState("");
  const s = useSend(ctl, t(p.archived ? "restored" : "archived"));
  const ok = reason.trim().length >= REASON_MIN;
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.archive-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t(p.archived ? "restoreTitle" : "archiveTitle", { name: p.name })} sub={t(p.archived ? "restoreSub" : "archiveSub")} />
        <FieldLabel text={t("reason")} />
        <Box testID="crm.contact.archive.reason" label={t("reason")} value={reason} onChangeText={setReason} maxLength={500} autoFocus />
        <ErrorText testID="crm.contact.archive.error" text={s.error} />
        <View style={styles.cta}>
          <CtaButton flat testID="crm.contact.archive.save" label={t(s.busy ? "saving" : p.archived ? "restore" : "archive")} disabled={s.busy || !ok} onPress={() => void s.run(() => (p.archived ? ctl.restore(reason.trim()) : ctl.archive(reason.trim())), ctl.close)} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

/** op activities.log (NOTE) */
function Note({ ctl }: { ctl: ContactCtl }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const [text, setText] = useState("");
  const s = useSend(ctl, t("noted"));
  return (
    <CrmSheet visible onClose={ctl.close} testID="crm.contact.note-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t("writeNote")} />
        <Box testID="crm.contact.note-input" label={t("notePlaceholder")} placeholder={t("notePlaceholder")} value={text} onChangeText={setText} multiline maxLength={8000} autoFocus />
        <ErrorText testID="crm.contact.note.error" text={s.error} />
        <View style={styles.cta}>
          <CtaButton flat testID="crm.contact.note-send" label={t(s.busy ? "saving" : "save")} disabled={s.busy || !text.trim()} onPress={() => void s.run(() => ctl.note(text.trim()), ctl.close)} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  cta: { paddingTop: 12 },
  fill: { flex: 1, minWidth: 0 },
  tagRow: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 10 },
  tagT: { flex: 1, fontSize: 16, lineHeight: 23 },
  sub: { fontSize: 14, lineHeight: 20 },
  empty: { fontSize: 15, lineHeight: 22, paddingVertical: 12 },
  wait: { paddingVertical: 24, textAlign: "center", fontSize: 16 },
  sw: { width: 52, height: 32, borderRadius: 16, padding: 3, justifyContent: "center" },
  knob: { width: 26, height: 26, borderRadius: 13 },
  knobOn: { alignSelf: "flex-end" },
});
