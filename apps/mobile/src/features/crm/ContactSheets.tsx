// แผ่นของลูกค้ารายคน: เมนู ⋯ (ContactMenu) · แก้ไข · สถานะ · ป้าย · ผู้ดูแล · ข่าวสาร/ความยินยอม · เก็บเข้าคลัง/กู้คืน · จดโน้ต · งานติดตามใหม่
//   ทุกแผ่นวางนอก AiryScreen (ม่านคลุมเต็มจอ) · ล้มแล้วข้อความอยู่ในแผ่น สิ่งที่กรอกไม่หาย · "ลบข้อมูลส่วนบุคคล" ไม่แสดง (ยังไม่มีคำสั่ง)
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { say } from "./bus";
import { choicesOf } from "./consent";
import { consentRows, type SheetRow } from "./consentSheet";
import { editBody, editDoubtOf } from "./editForm";
import { slotOf } from "./entityAct";
import { NewTaskSheet } from "./NewTaskSheet";
import { Box, BusyText, ChoiceRow, ErrorText, FieldLabel, FreshNote, MenuRow, SheetTitle } from "./sheetKit";
import { dropDraft } from "./sheetSend";
import { useCrmT } from "./strings";
import { CrmSheet, CtaButton, useSheetPad } from "./ui";
import type { ContactCtl } from "./useContact";
import { useFresh } from "./useFresh";
import type { CrmNav } from "./useNav";
import { lateText, useKept, useSend } from "./useSend";
import { LEADS, type ContactFull } from "./wire";

const REASON_MIN = 5;
/** คีย์ของสิ่งที่พิมพ์ค้างไว้ของแผ่นนี้ */
const keyOf = (ctl: ContactCtl, sheet: string) => `${ctl.who}/contact/${ctl.id}/${sheet}`;

export function ContactSheets({ ctl, nav }: { ctl: ContactCtl; nav: CrmNav }) {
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
      {ctl.sheet === "note" ? <Note ctl={ctl} p={data} /> : null}
      <NewTaskSheet open={ctl.sheet === "task"} scope={ctl.scope} who={ctl.who} about={{ id: data.id, name: data.name }} onClose={ctl.close} />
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
  const key = keyOf(ctl, "edit");
  const kept = useKept<{ v: typeof now; was: typeof now; doubt: string[] }>(key);
  const doubt = editDoubtOf(slotOf({ who: ctl.who, kind: "people", id: p.id }, "edit")); // ช่องที่เคยส่งแล้วไม่รู้ผล = ส่งเสมอ
  useEffect(() => doubt.sheet(kept?.values.doubt), [doubt, kept]);
  const now = { firstName: p.firstName ?? p.name, lastName: p.lastName ?? "", phone: p.phoneHidden ? "" : (p.phoneText ?? ""), email: p.emailHidden ? "" : (p.email ?? ""), jobTitle: p.jobTitle ?? "" };
  // เทียบกับค่าตอนเปิดแผ่น: มีคนแก้ช่องอื่นระหว่างนี้ ต้องไม่ถูกส่งทับด้วยค่าเก่าที่ผู้ใช้ไม่ได้แตะ
  const [was] = useState(kept?.values.was ?? now);
  const [v, setV] = useState(kept?.values.v ?? now);
  const [bad, setBad] = useState<string | null>(null);
  const s = useSend<{ v: typeof now; was: typeof now; doubt: string[] }>({ who: ctl.who, what: t("editInfo"), title: p.name, okText: t("saved"), draftKey: key, why: kept?.why });
  const save = () => {
    if (!v.firstName.trim()) return setBad(t("needName2"));
    const body = editBody(v, was, { doubt, name: "firstName", hidden: [p.phoneHidden && "phone", p.emailHidden && "email"] });
    if (!Object.keys(body).length) return ctl.close();
    // ลูกค้าเก่าที่ยังไม่เคยแยกชื่อ: ช่อง "ชื่อ" ที่เห็นคือชื่อเต็ม ต้องส่งไปด้วย ไม่งั้นแก้นามสกุลแล้วชื่อเดิมหาย
    if (!p.firstName && "lastName" in body) body.firstName = v.firstName.trim();
    const send = async () => {
      const why = await ctl.edit(body);
      doubt.settle(Object.keys(body), why);
      return why;
    };
    void s.run(send, ctl.close, () => ({ v, was, doubt: doubt.list() }));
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
  const s = useSend({ who: ctl.who, what: t("status"), title: p.name, okText: t("saved") });
  const fresh = useFresh(ctl.store);
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.status-sheet">
      <SheetTitle title={t("status")} />
      <FreshNote fresh={fresh} testID="crm.contact.status" />
      {LEADS.map((x, i) => (
        <ChoiceRow key={x} first={i === 0} disabled={s.busy || fresh.state !== "ok"} testID={`crm.contact.status.${x}`} label={t(`lead_${x}`)} on={p.lead === x} onPress={() => (p.lead === x && !s.unsure ? ctl.close() : void s.run(() => ctl.setLead(x), ctl.close))} />
      ))}
      <BusyText testID="crm.contact.status.busy" on={s.busy} />
      <ErrorText testID="crm.contact.status.error" text={s.error} />
    </CrmSheet>
  );
}

/** op contacts.setTags — เพิ่ม/ลบทีละอัน */
function Tags({ ctl, p }: { ctl: ContactCtl; p: ContactFull }) {
  const t = useCrmT();
  const { c } = useTheme();
  const pad = useSheetPad();
  const key = keyOf(ctl, "tags");
  const kept = useKept<string>(key);
  const [text, setText] = useState(kept?.values ?? "");
  const s = useSend<string>({ who: ctl.who, what: t("tags"), title: p.name, okText: t("saved"), draftKey: key, why: kept?.why });
  const add = () => {
    const x = text.trim();
    if (!x) return;
    void s.run(() => ctl.setTags({ add: [x] }), () => setText(""), () => x, true); // แผ่นเปิดต่อ เพิ่มอันถัดไปได้เลย
  };
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.tags-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t("tags")} />
        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
          {p.tags.length ? (
            p.tags.map((x, i) => (
              <Pressable key={x} testID={`crm.contact.tag.${i}`} disabled={s.busy} onPress={() => void s.run(() => ctl.setTags({ remove: [x] }))} accessibilityRole="button" accessibilityLabel={`${t("removeTag")} ${x}`} style={[styles.tagRow, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
                <Text style={[styles.tagT, styles.fill, { color: c.text }]}>{x}</Text>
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
  const s = useSend({ who: ctl.who, what: t("changeOwner"), title: p.name, okText: t("saved") });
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
            <ChoiceRow key={x.id} first={i === 0} disabled={s.busy} testID={`crm.contact.owner.${x.id}`} label={x.me ? `${x.name} (${t("me")})` : x.name} on={p.ownerId === x.id} onPress={() => (p.ownerId === x.id && !s.unsure ? ctl.close() : void s.run(() => ctl.assign(x.id), ctl.close))} />
          ))}
        </ScrollView>
      )}
      <BusyText testID="crm.contact.owner.busy" on={s.busy} />
      <ErrorText testID="crm.contact.owner.error" text={s.error} />
    </CrmSheet>
  );
}

/** op contacts.setOptOut · contacts.setTrackingOptOut · contacts.consents.set — 403 ของลูกค้าที่ผูกสมาชิก = ข้อความในแผ่น
 *  🔴 หลักฐานตามกฎหมาย: ทุกแถวเป็นปุ่มสองค่าตายตัว ไม่มีปุ่มสลับค่า · ป้าย/ค่า/คำสั่งมาจาก consent.ts · กติกาการส่ง (กดซ้ำ · ไม่รู้ผล) อยู่ใน consentDesk.ts
 *  🔴 ข้อความอยู่ใต้หัวแผ่นในที่ที่จองไว้สองบรรทัด: แผ่นชิดล่างจอ ข้อความล่างแผ่นโผล่/หายเอง = ทุกแถวเลื่อน นิ้วอาจลงแถวอื่น */
function Consent({ ctl, p }: { ctl: ContactCtl; p: ContactFull }) {
  const t = useCrmT();
  const { c } = useTheme();
  const pad = useSheetPad();
  const { desk, consent: at, who, store } = ctl;
  const fresh = useFresh(store);
  useEffect(() => desk?.sheet(), [desk]);
  if (!desk) return null;
  // ป้าย · ปุ่มที่ไฮไลต์ · ค่าที่ส่ง มาจาก consentRows ทั้งหมด (ข้อสอบเรียกตัวเดียวกัน)
  const rows = consentRows({
    p,
    at,
    desk,
    known: fresh.state === "ok",
    from: store,
    send: ctl.sendConsent,
    done: (why, late) => {
      const what = t("consentMenu");
      if (!why) say({ owner: who, text: late ? t("lateSaved", { what, title: p.name }) : t("saved"), bad: false });
      else if (late) say({ owner: who, text: lateText(t, what, p.name, why), bad: true });
    },
  });
  const nameOf = (x: SheetRow | undefined) => (x?.label ? t(x.label) : (x?.name ?? ""));
  const doubt = at?.unsure[at.unsure.length - 1];
  const note = !doubt ? null : doubt.checked ? t("consentDiffers", { label: nameOf(rows.find((x) => x.row === doubt.row)), state: t(choicesOf(doubt.row)[doubt.yes ? 0 : 1].label) }) : t("consentChecking");
  const problem = at?.error || note;
  const edge = { borderTopWidth: 1, borderTopColor: c.divider };
  // กำลังบันทึก = บอกในแถวนั้น แทนบรรทัดสถานะ (ความสูงเท่าเดิม)
  const stateOf = (x: SheetRow, id: string) =>
    x.saving ? (
      <Text testID="crm.contact.consent.busy" accessibilityLiveRegion="polite" style={[styles.sub, styles.saving, { color: c.text }]}>{t("saving")}</Text>
    ) : (
      <Text testID={`${id}-state`} style={[styles.sub, { color: c.textDim }]}>{t(x.state)}</Text>
    );
  const pair = (x: SheetRow, id: string, wide: boolean) => (
    <View accessibilityRole="radiogroup" accessibilityLabel={nameOf(x)} style={[styles.pair, wide && styles.pairWide]}>
      {x.buttons.map((b) => (
        <Pressable
          key={b.key}
          testID={`${id}.${b.key}`}
          disabled={b.disabled}
          onPress={b.press}
          accessibilityRole="radio"
          accessibilityState={{ checked: b.on, disabled: b.disabled && !b.on, busy: x.saving }}
          accessibilityLabel={t("consentOf", { label: nameOf(x), state: t(b.label) })}
          style={[styles.pick, wide && styles.pickWide, b.on ? { backgroundColor: c.accent, borderColor: c.accent } : { borderColor: c.divider }]}
        >
          <Text style={[styles.pickT, { color: b.on ? c.onAccent : b.disabled ? c.btnOff.fg : c.text }]}>{t(b.label)}</Text>
        </Pressable>
      ))}
    </View>
  );
  const main = rows.filter((x) => x.label);
  const channels = rows.filter((x) => !x.label);
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.consent-sheet">
      <SheetTitle title={t("consentMenu")} />
      <View style={styles.slot}>
        <FreshNote fresh={fresh} testID="crm.contact.consent">
          <Text testID={problem ? "crm.contact.consent.error" : "crm.contact.consent.hint"} accessibilityLiveRegion="polite" style={[styles.slotT, { color: problem ? c.status.fail : c.textDim }]}>
            {problem || t(p.memberLinked ? "consentMember" : "consentHint")}
          </Text>
        </FreshNote>
      </View>
      {/* รายการยาวถึงขอบล่างจอ: ยังมีต่อ = เห็นว่าถูกขอบจอตัด ไม่มีพื้นว่างใต้รายการ */}
      <ScrollView testID="crm.contact.consent.list" style={[styles.scroll, { marginBottom: -pad }]} contentContainerStyle={{ paddingBottom: pad }} persistentScrollbar>
        {main.map((x, i) => (
          <View key={x.row} testID={`crm.contact.${x.row}`} style={[styles.mainRow, i > 0 && edge]}>
            <Text style={[styles.tagT, { color: c.text }]}>{nameOf(x)}</Text>
            <View style={x.row === "marketing" && styles.sub2}>{stateOf(x, `crm.contact.${x.row}`)}</View>
            {pair(x, `crm.contact.${x.row}`, true)}
          </View>
        ))}
        {channels.length ? <FieldLabel text={t("consentPerChannel")} /> : null}
        {channels.map((x, i) => {
          const id = `crm.contact.consent.${x.row.slice(3)}`;
          return (
            <View key={x.row} testID={id} style={[styles.tagRow, styles.chan, i > 0 && edge]}>
              <View style={styles.fill}>
                <Text style={[styles.tagT, { color: c.text }]}>{nameOf(x)}</Text>
                {stateOf(x, id)}
                {x.row === "ch:EMAIL" && p.emailBounced ? <Text testID="crm.contact.email-bounced" style={[styles.sub, { color: c.status.fail }]}>{t("emailBounced")}</Text> : null}
              </View>
              {pair(x, id, false)}
            </View>
          );
        })}
      </ScrollView>
    </CrmSheet>
  );
}

/** ค่าจริงเป็นอย่างที่ตั้งใจอยู่แล้ว (คำขอก่อนหน้าสำเร็จแต่ไม่ได้คำตอบ) ⇒ ปิดแผ่น + บอก */
export function useAlready(already: boolean, ctl: { who: string; close: () => void }, text: string) {
  const { who, close } = ctl;
  useEffect(() => {
    if (!already) return;
    say({ owner: who, text, bad: false });
    close();
  }, [already, who, close, text]);
}

/** op contacts.archive / contacts.restore — ยืนยัน + เหตุผล (≥ 5 ตัวอักษร) */
function Archive({ ctl, p }: { ctl: ContactCtl; p: ContactFull }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const [restore] = useState(p.archived); // แผ่นนี้เปิดมาทำอะไร — ห้ามพลิกตามข้อมูลที่โหลดใหม่ (เก็บแล้วไม่ได้คำตอบ → กดซ้ำกลายเป็นกู้คืน)
  const key = keyOf(ctl, restore ? "restore" : "archive");
  const kept = useKept<string>(key);
  const [reason, setReason] = useState(kept?.values ?? "");
  const s = useSend<string>({ who: ctl.who, what: t(restore ? "restore" : "archive"), title: p.name, okText: t(restore ? "restored" : "archived"), draftKey: key, why: kept?.why });
  useAlready(p.archived !== restore && !s.busy, ctl, t(restore ? "restored" : "archived"));
  const fresh = useFresh(ctl.store);
  // เปิดมาทำด้านตรงข้าม = ด้านก่อนหน้าสำเร็จไปแล้ว: เหตุผลที่ค้างของมันห้ามโผล่ครั้งหน้า
  const other = keyOf(ctl, restore ? "archive" : "restore");
  useEffect(() => dropDraft(other), [other]);
  const ok = reason.trim().length >= REASON_MIN && fresh.state === "ok";
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.contact.archive-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t(restore ? "restoreTitle" : "archiveTitle", { name: p.name })} sub={t(restore ? "restoreSub" : "archiveSub")} />
        <FreshNote fresh={fresh} testID="crm.contact.archive" />
        <FieldLabel text={t("reason")} />
        <Box testID="crm.contact.archive.reason" label={t("reason")} value={reason} onChangeText={setReason} maxLength={500} autoFocus />
        <ErrorText testID="crm.contact.archive.error" text={s.error} />
        <View style={styles.cta}>
          <CtaButton flat testID="crm.contact.archive.save" label={t(s.busy ? "saving" : restore ? "restore" : "archive")} disabled={s.busy || !ok} onPress={() => void s.run(() => (restore ? ctl.restore(reason.trim()) : ctl.archive(reason.trim())), ctl.close, () => reason)} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

/** op activities.log (NOTE) */
function Note({ ctl, p }: { ctl: ContactCtl; p: ContactFull }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const key = keyOf(ctl, "note");
  const kept = useKept<string>(key);
  const [text, setText] = useState(kept?.values ?? "");
  const s = useSend<string>({ who: ctl.who, what: t("writeNote"), title: p.name, okText: t("noted"), draftKey: key, why: kept?.why });
  return (
    <CrmSheet visible onClose={ctl.close} testID="crm.contact.note-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t("writeNote")} />
        <Box testID="crm.contact.note-input" label={t("notePlaceholder")} placeholder={t("notePlaceholder")} value={text} onChangeText={setText} multiline maxLength={8000} autoFocus />
        <ErrorText testID="crm.contact.note.error" text={s.error} />
        <View style={styles.cta}>
          <CtaButton flat testID="crm.contact.note-send" label={t(s.busy ? "saving" : "save")} disabled={s.busy || !text.trim()} onPress={() => void s.run(() => ctl.note(text.trim()), ctl.close, () => text)} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  cta: { paddingTop: 12 },
  fill: { flex: 1, minWidth: 0, paddingVertical: 8 },
  chan: { minHeight: 62 },
  pair: { flexDirection: "row", gap: 8 },
  pick: { minHeight: 44, borderRadius: 22, borderWidth: 1.5, paddingHorizontal: 14, justifyContent: "center" },
  pickT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  tagRow: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 10 },
  tagT: { flexShrink: 1, fontSize: 16, lineHeight: 23 },
  sub: { fontSize: 14, lineHeight: 20 },
  empty: { fontSize: 15, lineHeight: 22, paddingVertical: 12 },
  wait: { paddingVertical: 24, textAlign: "center", fontSize: 16 },
  mainRow: { paddingVertical: 10 },
  saving: { fontWeight: "600" },
  sub2: { minHeight: 40 }, // สองบรรทัดเสมอ: คำสั้น/ยาวไม่ทำให้แถวล่างเลื่อน
  pairWide: { paddingTop: 8 },
  pickWide: { flex: 1, alignItems: "center" },
  slot: { minHeight: 48, justifyContent: "center", paddingBottom: 4 },
  slotT: { fontSize: 14, lineHeight: 21 },
});
