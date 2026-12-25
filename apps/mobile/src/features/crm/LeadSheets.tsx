// เพิ่มลูกค้าใหม่เร็ว (QuickLead · QuickLeadDup) + เพิ่มบริษัท (ฟอร์มสั้น) — แผ่นล่าง วางนอก AiryScreen
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { Avatar } from "./DealCardView";
import { crmApi, crmErrorText, keyed, newKey, type Scope } from "./api";
import { emitChanged } from "./bus";
import { leadFlow } from "./leadFlow";
import { Box, ErrorText, FieldLabel, SheetTitle, TextLink } from "./sheetKit";
import { useCrmT } from "./strings";
import { CrmSheet, CtaButton, useSheetPad } from "./ui";
import { useKept, useSend } from "./useSend";
import { contactTypedOk, type Person } from "./wire";

/** `who` = คน+ร้าน · บันทึกแล้วรายการลูกค้า/จอวันนี้โหลดเองจาก bus */
type Props = { open: boolean; scope: Scope | null; who: string; onClose: () => void };
type Dup = { existing: Person; reason: "PHONE" | "EMAIL" | null };

/** op contacts.create — ชื่อ + เบอร์หรืออีเมล · เจอซ้ำ = ถามก่อน (force เมื่อ "ไม่ใช่คนเดียวกัน") */
export function QuickLeadSheet({ open, scope, who, onClose, onOpen }: Props & { onOpen: (contactId: string) => void }) {
  return (
    <CrmSheet visible={open && !!scope} onClose={onClose} testID="crm.lead.sheet">
      {scope ? <LeadBody scope={scope} who={who} onClose={onClose} onOpen={onOpen} /> : null}
    </CrmSheet>
  );
}

/** `flow` ถือรหัสกันซ้ำของเนื้อที่ยังไม่รู้ผล — เก็บไปกับสิ่งที่พิมพ์ */
type LeadKept = { name: string; contact: string; dup: Dup | null; flow: ReturnType<typeof leadFlow> };
function LeadBody({ scope, who, onClose, onOpen }: { scope: Scope; who: string; onClose: () => void; onOpen: (id: string) => void }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const draftKey = `${who}/lead/${scope.systemId}`;
  const kept = useKept<LeadKept>(draftKey);
  const [name, setName] = useState(kept?.values.name ?? "");
  const [contact, setContact] = useState(kept?.values.contact ?? "");
  const [focus, setFocus] = useState<"name" | "contact" | null>("name");
  const [bad, setBad] = useState<{ name?: string; contact?: string }>({});
  const [dup, setDup] = useState<Dup | null>(kept?.values.dup ?? null);
  const found = useRef(dup);
  const [flow] = useState(() => kept?.values.flow ?? leadFlow({ send: (b, k) => crmApi.createLead(scope, b, k), newKey }));
  const s = useSend<LeadKept>({ who, what: t("newLead"), title: name.trim(), okText: t("leadAdded", { name: name.trim() }), draftKey, why: kept?.why });
  const error = s.error === t("lateDup") ? null : s.error; // เจอซ้ำขณะแผ่นเปิด = ขึ้นแผ่นถามแทนข้อความ

  const go = (force: boolean) => {
    const n = name.trim();
    const c = contact.trim();
    if (!force) {
      setBad({ ...(n ? {} : { name: t("needName2") }), ...(!c ? { contact: t("needContact") } : contactTypedOk(c) ? {} : { contact: t("badContact") }) });
      if (!n || !c || !contactTypedOk(c)) return;
    }
    void s.run(
      async () => {
        const r = await (force ? flow.saveAsNew(n, c) : flow.save(n, c));
        if (r.kind === "failed") return crmErrorText(r.error);
        if (r.kind === "dup") {
          found.current = { existing: r.existing, reason: r.reason };
          setDup(found.current);
          return t("lateDup");
        }
        emitChanged("people", scope.tenantId);
        emitChanged("contact", scope.tenantId);
        return null;
      },
      onClose,
      () => ({ name, contact, dup: found.current, flow }),
    );
  };

  if (dup) return <DupView dup={dup} busy={s.busy} error={error} onOpen={() => onOpen(dup.existing.id)} onNew={() => go(true)} />;
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <SheetTitle title={t("newLead")} sub={t("newLeadSub")} />
      <FieldLabel text={t("name")} />
      <Box testID="crm.lead.name" label={t("name")} value={name} onChangeText={(x) => (setName(x), bad.name && setBad((b) => ({ ...b, name: undefined })))} autoFocus focused={focus === "name"} onFocus={() => setFocus("name")} onBlur={() => setFocus(null)} bad={!!bad.name} />
      <ErrorText testID="crm.lead.name-error" text={bad.name} />
      <FieldLabel text={t("phoneOrEmail")} />
      <Box testID="crm.lead.contact" label={t("phoneOrEmail")} value={contact} onChangeText={(x) => (setContact(x), bad.contact && setBad((b) => ({ ...b, contact: undefined })))} placeholder={t("phone")} noCaps maxLength={200} focused={focus === "contact"} onFocus={() => setFocus("contact")} onBlur={() => setFocus(null)} bad={!!bad.contact} />
      <ErrorText testID="crm.lead.contact-error" text={bad.contact} />
      <ErrorText testID="crm.lead.error" text={error} />
      <TextLink testID="crm.lead.more" label={t("more")} disabled />
      <View style={styles.cta}>
        {/* op: contacts.create */}
        <CtaButton flat testID="crm.lead.save" label={t(s.busy ? "saving" : "save")} disabled={s.busy} onPress={() => go(false)} />
      </View>
    </KeyboardFrame>
  );
}

/** QuickLeadDup — มีคนนี้อยู่แล้วหรือเปล่า */
function DupView({ dup, busy, error, onOpen, onNew }: { dup: { existing: Person; reason: "PHONE" | "EMAIL" | null }; busy: boolean; error: string | null; onOpen: () => void; onNew: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const x = dup.existing;
  const tail = x.phone ? t("phoneEnds", { n: x.phone.slice(-4) }) : null;
  const sub = [tail, x.ownerName ? t("ownerIs", { name: x.ownerName }) : null].filter(Boolean).join(" · ");
  return (
    <View testID="crm.lead.dup">
      <SheetTitle title={t("dupTitle")} sub={t(dup.reason === "EMAIL" ? "dupEmail" : "dupPhone")} />
      <View style={[styles.card, { borderColor: c.divider }]}>
        <Avatar name={x.name} />
        <View style={styles.mid}>
          <Text style={[styles.t, { color: c.text }]} numberOfLines={1}>
            {x.name}
          </Text>
          {sub ? (
            <Text style={[styles.s, { color: c.textDim }]} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
      </View>
      <ErrorText testID="crm.lead.dup-error" text={error} />
      <View style={styles.gap}>
        <CtaButton flat testID="crm.lead.dup-open" label={t("dupOpen")} onPress={onOpen} />
      </View>
      <View style={styles.gap}>
        {/* op: contacts.create (force: true) */}
        <CtaButton flat quiet testID="crm.lead.dup-new" label={t(busy ? "saving" : "dupNew")} disabled={busy} onPress={onNew} />
      </View>
    </View>
  );
}

/** op companies.create — ชื่อบริษัทอย่างเดียว · ความหมายของคำตอบ: wire.ts companyCreatedOf
 *  มีบริษัทนี้อยู่แล้ว = ไม่ได้เพิ่ม + เปิดของเดิม · ชื่อคล้าย = เพิ่มแล้ว + เตือนให้เปิดดู (เหมือนหน้าเว็บ) */
export function NewCompanySheet({ open, scope, who, onClose, onOpen }: Props & { onOpen: (companyId: string) => void }) {
  return (
    <CrmSheet visible={open && !!scope} onClose={onClose} testID="crm.company-new.sheet">
      {scope ? <CompanyBody scope={scope} who={who} onClose={onClose} onOpen={onOpen} /> : null}
    </CrmSheet>
  );
}
const LIKE_MAX = 3;
function CompanyBody({ scope, who, onClose, onOpen }: { scope: Scope; who: string; onClose: () => void; onOpen: (id: string) => void }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const draftKey = `${who}/company-new/${scope.systemId}`;
  const kept = useKept<string>(draftKey);
  const [name, setName] = useState(kept?.values ?? "");
  const [bad, setBad] = useState<string | null>(null);
  /** บริษัทเดิมที่เซิร์ฟเวอร์บอกว่าเป็นรายเดียวกัน (ไม่ได้เพิ่ม) */
  const [same, setSame] = useState<string | null>(null);
  /** เพิ่มแล้ว แต่มีรายที่ชื่อคล้ายกัน */
  const [like, setLike] = useState<string[]>([]);
  const alike = useRef<string[]>([]);
  const n = name.trim();
  const s = useSend<string>({ who, what: t("newCompany"), title: n, okText: t("companyAdded", { name: n }), draftKey, why: kept?.why, lateOk: () => t(alike.current.length ? "companyAddedLike" : "companyAdded", { name: n }) });
  const save = () => {
    if (!n) return setBad(t("needName2"));
    setSame(null);
    const body = { name: n };
    void s.run(
      async () => {
        try {
          const r = await keyed({ who, scope, body, op: "companies.create" }, (key) => crmApi.createCompany(scope, body, key));
          if (r.kind === "exists") {
            setSame(r.id);
            return t("companyExists");
          }
          alike.current = r.kind === "similar" ? r.like : [];
          emitChanged("people", scope.tenantId);
          return null;
        } catch (e) {
          return crmErrorText(e);
        }
      },
      () => (alike.current.length ? setLike(alike.current) : onClose()),
      () => name,
    );
  };
  if (like.length)
    return (
      <View testID="crm.company-new.like">
        <SheetTitle title={t("companyLikeTitle")} sub={t("companyLikeSub")} />
        {like.slice(0, LIKE_MAX).map((x, i) => (
          <View key={x} style={styles.gap}>
            <CtaButton flat quiet={i > 0} testID={`crm.company-new.open-like.${i}`} label={like.length > 1 ? t("companyOpenLikeN", { n: i + 1 }) : t("companyOpenLike")} onPress={() => onOpen(x)} />
          </View>
        ))}
        <View style={styles.gap}>
          <CtaButton flat quiet testID="crm.company-new.keep" label={t("companyKeep")} onPress={onClose} />
        </View>
      </View>
    );
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <SheetTitle title={t("newCompany")} />
      <FieldLabel text={t("companyName")} />
      <Box testID="crm.company-new.name" label={t("companyName")} value={name} onChangeText={(x) => (setName(x), setBad(null), setSame(null), s.setError(null))} autoFocus focused bad={!!bad} />
      <ErrorText testID="crm.company-new.name-error" text={bad} />
      <ErrorText testID="crm.company-new.error" text={s.error} />
      {same ? <TextLink testID="crm.company-new.open-same" label={t("companyOpenSame")} onPress={() => onOpen(same)} /> : null}
      <TextLink testID="crm.company-new.more" label={t("more")} disabled />
      <View style={styles.cta}>
        {/* op: companies.create */}
        <CtaButton flat testID="crm.company-new.save" label={t(s.busy ? "saving" : "save")} disabled={s.busy} onPress={save} />
      </View>
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  cta: { paddingTop: 12 },
  gap: { paddingTop: 10 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1.5, borderRadius: 18, padding: 12, marginTop: 6 },
  mid: { flex: 1, minWidth: 0 },
  t: { fontSize: 16, lineHeight: 22, fontWeight: "700" },
  s: { fontSize: 14, lineHeight: 20 },
});
