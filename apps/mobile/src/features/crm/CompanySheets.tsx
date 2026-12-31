// แผ่นของบริษัทรายตัว: เมนู ⋯ · แก้ไข · เปลี่ยนผู้ดูแล · เก็บเข้าคลัง/กู้คืน · จดโน้ต — วางนอก AiryScreen
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { Box, BusyText, ChoiceRow, ErrorText, FieldLabel, FreshNote, MenuRow, SheetTitle } from "./sheetKit";
import { dropDraft } from "./sheetSend";
import { useCrmT } from "./strings";
import { useTheme } from "@/src/theme/index";
import { companyMenu, menuNone } from "./viewerCan";
import { CrmSheet, CtaButton, useSheetPad } from "./ui";
import { useAlready } from "./ContactSheets";
import type { CompanyCtl } from "./useCompany";
import { useEditForm } from "./useEditForm";
import { useFresh } from "./useFresh";
import { useKept, useSend } from "./useSend";
import { isMasked, type CompanyFull } from "./wire";

const REASON_MIN = 5;
const keyOf = (ctl: CompanyCtl, sheet: string) => `${ctl.who}/company/${ctl.id}/${sheet}`;

export function CompanySheets({ ctl }: { ctl: CompanyCtl }) {
  const d = ctl.data;
  if (!d) return null;
  return (
    <>
      <Menu ctl={ctl} d={d} />
      {ctl.sheet === "edit" ? <Edit ctl={ctl} d={d} /> : null}
      {ctl.sheet === "owner" ? <Owner ctl={ctl} d={d} /> : null}
      {ctl.sheet === "archive" ? <Archive ctl={ctl} d={d} /> : null}
      {ctl.sheet === "note" ? <Note ctl={ctl} d={d} /> : null}
    </>
  );
}

/** แถวไหนมี = companyMenu (viewerCan.ts) */
function Menu({ ctl, d }: { ctl: CompanyCtl; d: CompanyFull }) {
  const t = useCrmT();
  const { c } = useTheme();
  const rows = companyMenu(d);
  const none = menuNone(rows.length, d.archived);
  const label = { restore: "restore", edit: "editInfo", owner: "changeOwner", archive: "archive" } as const;
  return (
    <CrmSheet visible={ctl.sheet === "menu"} onClose={ctl.close} testID="crm.company.menu-sheet">
      <SheetTitle title={d.name} />
      {rows.map((k, i) => (
        <MenuRow key={k} first={i === 0} arrow={k === "edit" || k === "owner"} testID={`crm.company.menu.${k}`} label={t(label[k])} value={k === "owner" ? (d.owner ?? undefined) : undefined} onPress={() => ctl.setSheet(k === "restore" ? "archive" : k)} />
      ))}
      {!none ? null : <Text testID="crm.company.menu.none" style={[styles.none, { color: c.textDim }]}>{t(none)}</Text>}
    </CrmSheet>
  );
}

/** op companies.update — ส่งเฉพาะช่องที่แก้ (editForm.ts) */
function Edit({ ctl, d }: { ctl: CompanyCtl; d: CompanyFull }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const hiddenPhone = !!d.phoneText && isMasked(d.phoneText);
  const hiddenEmail = !!d.emailText && d.emailText.includes("***@");
  const labels = { name: t("companyName"), industry: t("industry"), phone: t("phone"), email: t("email") };
  const e = useEditForm({
    at: { who: ctl.who, kind: "firms", id: d.id },
    draftKey: keyOf(ctl, "edit"),
    title: d.name,
    store: ctl.store,
    now: { name: d.name, industry: d.industry ?? "", phone: hiddenPhone ? "" : (d.phoneText ?? ""), email: hiddenEmail ? "" : (d.emailText ?? "") },
    hidden: [hiddenPhone && "phone", hiddenEmail && "email"],
    name: "name",
    labels,
    send: ctl.edit,
    close: ctl.close,
  });
  const field = (k: keyof typeof labels, hidden = false) => (
    <>
      <FieldLabel text={labels[k]} />
      <Box testID={`crm.company.edit.${k}`} label={labels[k]} value={hidden ? t("hiddenByRight") : e.v[k]} editable={!hidden && e.ready} onChangeText={(x) => e.type(k, x)} noCaps={k === "email" || k === "phone"} maxLength={200} />
    </>
  );
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.company.edit-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t("editInfo")} />
        {e.ready ? null : <FreshNote fresh={e.fresh} testID="crm.company.edit" />}
        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {field("name")}
          {field("industry")}
          {field("phone", hiddenPhone)}
          {field("email", hiddenEmail)}
          <ErrorText testID="crm.company.edit.error" text={e.error} />
        </ScrollView>
        <View style={styles.cta}>
          <CtaButton flat testID="crm.company.edit.save" label={t(e.busy ? "saving" : "save")} disabled={e.busy || !e.ready} onPress={e.save} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

/** op deals.owners.list → companies.setOwner (visible:false = ปิดแผง + โหลดรายการใหม่ ใน useCompany) */
function Owner({ ctl, d }: { ctl: CompanyCtl; d: CompanyFull }) {
  const t = useCrmT();
  const s = useSend({ who: ctl.who, what: t("changeOwner"), title: d.name, okText: t("saved") });
  const o = ctl.owners;
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.company.owner-sheet">
      <SheetTitle title={t("changeOwner")} />
      {o === "error" ? (
        <CtaButton flat quiet testID="crm.company.owner.retry" label={t("retry")} onPress={ctl.retryOwners} />
      ) : !o ? (
        <Text style={styles.wait}>{t("loading")}</Text>
      ) : (
        <ScrollView style={styles.scroll}>
          {o.map((x, i) => (
            <ChoiceRow key={x.id} first={i === 0} disabled={s.busy} testID={`crm.company.owner.${x.id}`} label={x.me ? `${x.name} (${t("me")})` : x.name} on={d.ownerId === x.id} onPress={() => (d.ownerId === x.id && !s.unsure ? ctl.close() : void s.run(() => ctl.setOwner(x.id), ctl.close))} />
          ))}
        </ScrollView>
      )}
      <BusyText testID="crm.company.owner.busy" on={s.busy} />
      <ErrorText testID="crm.company.owner.error" text={s.error} />
    </CrmSheet>
  );
}

/** op companies.archive / companies.restore */
function Archive({ ctl, d }: { ctl: CompanyCtl; d: CompanyFull }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const [restore] = useState(d.archived); // ห้ามพลิกตามข้อมูลที่โหลดใหม่ (ดู ContactSheets Archive)
  const key = keyOf(ctl, restore ? "restore" : "archive");
  const kept = useKept<string>(key);
  const [reason, setReason] = useState(kept?.values ?? "");
  const s = useSend<string>({ who: ctl.who, what: t(restore ? "restore" : "archive"), title: d.name, okText: t(restore ? "restored" : "archived"), draftKey: key, why: kept?.why });
  const fresh = useFresh(ctl.store);
  const other = keyOf(ctl, restore ? "archive" : "restore");
  useEffect(() => dropDraft(other), [other]);
  useAlready(d.archived !== restore && !s.busy, ctl, t(restore ? "restored" : "archived"));
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.company.archive-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t(restore ? "restoreTitle" : "archiveTitle", { name: d.name })} sub={t(restore ? "restoreSubCompany" : "archiveSubCompany")} />
        <FreshNote fresh={fresh} testID="crm.company.archive" />
        <FieldLabel text={t("reason")} />
        <Box testID="crm.company.archive.reason" label={t("reason")} value={reason} onChangeText={setReason} maxLength={500} autoFocus />
        <ErrorText testID="crm.company.archive.error" text={s.error} />
        <View style={styles.cta}>
          <CtaButton flat testID="crm.company.archive.save" label={t(s.busy ? "saving" : restore ? "restore" : "archive")} disabled={s.busy || fresh.state !== "ok" || reason.trim().length < REASON_MIN} onPress={() => void s.run(() => (restore ? ctl.restore(reason.trim()) : ctl.archive(reason.trim())), ctl.close, () => reason)} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

/** op activities.log (NOTE) ของบริษัท */
function Note({ ctl, d }: { ctl: CompanyCtl; d: CompanyFull }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const key = keyOf(ctl, "note");
  const kept = useKept<string>(key);
  const [text, setText] = useState(kept?.values ?? "");
  const s = useSend<string>({ who: ctl.who, what: t("writeNote"), title: d.name, okText: t("noted"), draftKey: key, why: kept?.why });
  return (
    <CrmSheet visible onClose={ctl.close} testID="crm.company.note-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t("writeNote")} />
        <Box testID="crm.company.note-input" label={t("notePlaceholder")} placeholder={t("notePlaceholder")} value={text} onChangeText={setText} multiline maxLength={8000} autoFocus />
        <ErrorText testID="crm.company.note.error" text={s.error} />
        <View style={styles.cta}>
          <CtaButton flat testID="crm.company.note-send" label={t(s.busy ? "saving" : "save")} disabled={s.busy || !text.trim()} onPress={() => void s.run(() => ctl.note(text.trim()), ctl.close, () => text)} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  cta: { paddingTop: 12 },
  none: { fontSize: 15, lineHeight: 22, paddingVertical: 12 },
  wait: { paddingVertical: 24, textAlign: "center", fontSize: 16 },
});
