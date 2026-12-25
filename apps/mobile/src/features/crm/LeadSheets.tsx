// เพิ่มลูกค้าใหม่เร็ว (QuickLead · QuickLeadDup) + เพิ่มบริษัท (ฟอร์มสั้น) — แผ่นล่าง วางนอก AiryScreen
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { Avatar } from "./DealCardView";
import { crmApi, crmErrorText, newKey, type Scope } from "./api";
import { leadFlow } from "./leadFlow";
import { attempt } from "./net";
import { Box, ErrorText, FieldLabel, SheetTitle, TextLink } from "./sheetKit";
import { useCrmT } from "./strings";
import { CrmSheet, CtaButton, useSheetPad } from "./ui";
import { contactTypedOk, type Person } from "./wire";

type Props = { open: boolean; scope: Scope | null; onClose: () => void };

/** op contacts.create — ชื่อ + เบอร์หรืออีเมล · เจอซ้ำ = ถามก่อน (force เมื่อ "ไม่ใช่คนเดียวกัน") */
export function QuickLeadSheet({ open, scope, onClose, onSaved, onOpen }: Props & { onSaved: (name: string) => void; onOpen: (contactId: string) => void }) {
  return (
    <CrmSheet visible={open && !!scope} onClose={onClose} testID="crm.lead.sheet">
      {scope ? <LeadBody scope={scope} onClose={onClose} onSaved={onSaved} onOpen={onOpen} /> : null}
    </CrmSheet>
  );
}

function LeadBody({ scope, onClose, onSaved, onOpen }: { scope: Scope; onClose: () => void; onSaved: (name: string) => void; onOpen: (id: string) => void }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [focus, setFocus] = useState<"name" | "contact" | null>("name");
  const [bad, setBad] = useState<{ name?: string; contact?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [dup, setDup] = useState<{ existing: Person; reason: "PHONE" | "EMAIL" | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef<"idle" | "busy" | "done">("idle"); // กดซ้ำระหว่างส่ง/หลังสำเร็จ = ไม่ทำอะไร
  const on = useRef(true);
  useEffect(
    () => () => {
      on.current = false;
    },
    [],
  );
  const flow = useMemo(() => leadFlow({ send: (b, k) => crmApi.createLead(scope, b, k), newKey }), [scope]);

  const go = async (force: boolean) => {
    const n = name.trim();
    const c = contact.trim();
    if (!force) {
      setBad({ ...(n ? {} : { name: t("needName2") }), ...(!c ? { contact: t("needContact") } : contactTypedOk(c) ? {} : { contact: t("badContact") }) });
      if (!n || !c || !contactTypedOk(c)) return;
    }
    if (lock.current !== "idle") return;
    lock.current = "busy";
    setBusy(true);
    setError(null);
    const r = await (force ? flow.saveAsNew(n, c) : flow.save(n, c));
    if (r.kind === "created") {
      lock.current = "done";
      onSaved(n);
      if (on.current) onClose();
      return;
    }
    lock.current = "idle";
    if (!on.current) return;
    setBusy(false);
    if (r.kind === "dup") setDup({ existing: r.existing, reason: r.reason });
    else setError(crmErrorText(r.error));
  };

  if (dup) return <DupView dup={dup} busy={busy} error={error} onOpen={() => onOpen(dup.existing.id)} onNew={() => void go(true)} />;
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
        <CtaButton flat testID="crm.lead.save" label={t(busy ? "saving" : "save")} disabled={busy} onPress={() => void go(false)} />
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

/** op companies.create — ชื่อบริษัทอย่างเดียว · created:false = มีบริษัทคล้ายกัน */
export function NewCompanySheet({ open, scope, onClose, onSaved, onOpen }: Props & { onSaved: (name: string) => void; onOpen: (companyId: string) => void }) {
  return (
    <CrmSheet visible={open && !!scope} onClose={onClose} testID="crm.company-new.sheet">
      {scope ? <CompanyBody scope={scope} onClose={onClose} onSaved={onSaved} onOpen={onOpen} /> : null}
    </CrmSheet>
  );
}
function CompanyBody({ scope, onClose, onSaved, onOpen }: { scope: Scope; onClose: () => void; onSaved: (name: string) => void; onOpen: (id: string) => void }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const [name, setName] = useState("");
  const [bad, setBad] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [same, setSame] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef<"idle" | "busy" | "done">("idle");
  const [tries] = useState(() => attempt(newKey));
  const on = useRef(true);
  useEffect(
    () => () => {
      on.current = false;
    },
    [],
  );
  const save = async () => {
    const n = name.trim();
    if (!n) return setBad(t("needName2"));
    if (lock.current !== "idle") return;
    lock.current = "busy";
    setBusy(true);
    setError(null);
    const body = { name: n };
    try {
      const r = await crmApi.createCompany(scope, body, tries.keyFor(body));
      tries.settled();
      if (!r.created) {
        // มีบริษัทคล้ายกันอยู่แล้ว (ชื่อ/เลขภาษี/โดเมนอีเมล) — เซิร์ฟเวอร์ไม่ได้เพิ่ม
        lock.current = "idle";
        setBusy(false);
        setSame(r.candidates[0]?.companyId ?? null);
        if (!r.candidates[0]) setError(t("companySame"));
        return;
      }
      lock.current = "done";
      onSaved(n);
      if (on.current) onClose();
    } catch (e) {
      tries.settled(e);
      lock.current = "idle";
      if (!on.current) return;
      setBusy(false);
      setError(crmErrorText(e));
    }
  };
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <SheetTitle title={t("newCompany")} />
      <FieldLabel text={t("companyName")} />
      <Box testID="crm.company-new.name" label={t("companyName")} value={name} onChangeText={(x) => (setName(x), setBad(null), setSame(null))} autoFocus focused bad={!!bad} />
      <ErrorText testID="crm.company-new.name-error" text={bad} />
      <ErrorText testID="crm.company-new.error" text={error ?? (same ? t("companySame") : null)} />
      {same ? <TextLink testID="crm.company-new.open-same" label={t("companyOpenSame")} onPress={() => onOpen(same)} /> : null}
      <TextLink testID="crm.company-new.more" label={t("more")} disabled />
      <View style={styles.cta}>
        {/* op: companies.create */}
        <CtaButton flat testID="crm.company-new.save" label={t(busy ? "saving" : "save")} disabled={busy} onPress={() => void save()} />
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
