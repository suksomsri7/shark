// ดีลใหม่ (C3 · แบบ NewDeal.png) — ชื่อ · ลูกค้า · มูลค่า · วันที่คาดว่าปิดได้ (op pipelines.list · contacts.search · deals.create)
//   params: ?sys=<systemId> · ?pl=<pipelineId> (ไม่มี = สายงานหลัก) · ?cid=<contactId>&cn=<ชื่อ> (เปิดดีลใหม่กับลูกค้าคนนี้ — เลือกไว้ให้แล้ว)
//   "เพิ่มรายละเอียด" ยังไม่เปิดใช้ (C4) · บันทึกแล้วกลับจอดีล ข้อความยืนยันขึ้นที่จอนั้น
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Icon } from "@/src/components/airy";
import { KeyboardFrame, useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text, TextInput } from "@/src/components/ui/text";
import { crmApi, crmErrorText, isDenied, newKey, openIn, whyOf, type NewDeal, type Scope } from "@/src/features/crm/api";
import { say } from "@/src/features/crm/bus";
import { ContactPick } from "@/src/features/crm/ContactPick";
import { DayBox, MonthPick } from "@/src/features/crm/DayPick";
import { DEAL_MAX_SATANG, satangOf, typedBaht } from "@/src/features/crm/format";
import { saveOnce } from "@/src/features/crm/net";
import { useCrmT } from "@/src/features/crm/strings";
import { CrmTopBar } from "@/src/features/crm/TopBar";
import { CrmSheet, CtaButton } from "@/src/features/crm/ui";
import { startOf, type Found } from "@/src/features/crm/wire";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function CrmNewDealScreen() {
  const params = useLocalSearchParams<{ sys?: string; pl?: string; cid?: string; cn?: string }>();
  const { activeTenantId } = useAuth();
  if (!activeTenantId) return null;
  return <Form sys={one(params.sys) || null} pl={one(params.pl) || null} first={one(params.cid) ? { id: one(params.cid), name: one(params.cn), company: null } : null} activeTenantId={activeTenantId} />;
}

type Start = { pipelineId: string; stage: string };

function Form({ sys, pl, first, activeTenantId }: { sys: string | null; pl: string | null; first: Found | null; activeTenantId: string }) {
  const { c } = useTheme();
  const t = useCrmT();
  const router = useRouter();
  const wide = useWideScreen();
  const { user } = useAuth();
  const [tenantId] = useState(activeTenantId); // ดีลลงร้านที่เปิดอยู่ตอนเข้าจอ
  const sameShop = tenantId === activeTenantId;
  const [at, setAt] = useState<{ scope: Scope; start: Start | null } | null>(null);
  const [title, setTitle] = useState("");
  const [who, setWho] = useState<Found | null>(first);
  const [value, setValue] = useState("");
  const [day, setDay] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"who" | "day" | null>(null);
  const [focus, setFocus] = useState<"title" | "value" | null>(null);
  const [bad, setBad] = useState<{ title?: string; who?: string; value?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** โหลดขั้นเริ่มต้นไม่สำเร็จ — ยังเลือกลูกค้าไม่ได้จนกว่าจะลองใหม่สำเร็จ */
  const [stuck, setStuck] = useState<string | null>(null);
  const [once] = useState(() => saveOnce(newKey));
  const on = useRef(true);
  useLekaaFabHidden(true);
  useFocusEffect(
    useCallback(() => {
      if (!sameShop) router.dismissTo("/crm/n/deals");
    }, [sameShop, router]),
  );

  const prepare = useCallback(async () => {
    setStuck(null);
    try {
      const r = await openIn(tenantId, sys, (s) => crmApi.pipelines(s));
      const next = { scope: { tenantId, systemId: r.systemId }, start: startOf(r.value, pl) };
      if (on.current) setAt(next);
      return next;
    } catch (e) {
      if (on.current) setStuck(crmErrorText(e));
      throw e;
    }
  }, [tenantId, sys, pl]);
  const retry = useCallback(() => void prepare().catch(() => {}), [prepare]); // ข้อความอยู่ใน stuck แล้ว
  useEffect(() => {
    on.current = true;
    retry();
    return () => {
      on.current = false;
    };
  }, [retry]);

  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/crm/n/deals", params: sys ? { sys } : {} }));
  const save = async () => {
    const name = title.trim();
    const satang = satangOf(value);
    const over = satang !== null && satang > DEAL_MAX_SATANG;
    setBad({ ...(name ? {} : { title: t("needName") }), ...(who ? {} : { who: t("needCustomer") }), ...(over ? { value: t("tooMuch") } : {}) });
    if (!name || !who || over) return;
    if (!once.start()) return; // กำลังส่ง หรือบันทึกแล้วและจอกำลังเลื่อนออก
    setBusy(true);
    setError(null);
    let sent = false;
    try {
      const { scope, start } = at?.start ? at : await prepare(); // ยังไม่มีขั้นเริ่มต้น: ถามใหม่ทุกครั้งที่กดบันทึก
      if (!start) {
        once.cancel();
        setError(t("noStagesSub"));
        setBusy(false);
        return;
      }
      const body: NewDeal = { pipelineId: start.pipelineId, title: name, contactId: who.id, ...(satang === null ? {} : { valueSatang: satang }), ...(day ? { expectedCloseAt: day } : {}) };
      sent = true;
      await crmApi.create(scope, body, once.keyFor(body));
      once.done(); // สำเร็จแล้วไม่คืนปุ่ม: แตะซ้ำระหว่างจอเลื่อนออก = ไม่มีดีลใบที่สอง
      say({ owner: `${user?.id ?? ""}:${tenantId}`, text: t("created", { title: name }), bad: false });
      if (on.current) close();
    } catch (e) {
      once.fail(e);
      const why = isDenied(e) ? { text: t("cannotCreate"), unsure: false } : whyOf(e);
      if (!on.current) return say({ owner: `${user?.id ?? ""}:${tenantId}`, text: why.unsure && sent ? t("lateCreateUnsure", { title: name }) : t("lateCreate", { title: name, why: why.unsure ? crmErrorText(e) : why.text }), bad: true }); // ปิดฟอร์มไปก่อนรู้ผล
      if (sent) setError(why.text); // เตรียมฟอร์มไม่สำเร็จ = บอกพร้อมปุ่มลองใหม่ใน stuck แล้ว
      setBusy(false);
    }
  };

  const label = (text: string) => <Text style={[styles.lbl, { color: c.textDim }]}>{text}</Text>;
  const wrong = (text: string | undefined, id: string) =>
    text ? (
      <Text testID={`crm.new-deal.${id}-error`} accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
        {text}
      </Text>
    ) : null;
  const edge = (isOn: boolean, isBad = false) => ({ borderColor: isBad ? c.status.fail : isOn ? c.accent : c.divider });
  if (!sameShop) return null;
  return (
    <View style={styles.root}>
      <AiryScreen testID="crm.new-deal" topBar={wide ? <SecTopBar zone="systems" activePath={at ? `/app/sys/${at.scope.systemId}` : null} showPlus={false} /> : undefined}>
        <KeyboardFrame inSheet={false} style={styles.root}>
          <CrmTopBar closes screen="new-deal" title={t("newDeal")} wide={wide} onBack={close} />
          <ScrollView style={styles.root} contentContainerStyle={[styles.page, wide && styles.pageWide]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {label(t("dealName"))}
            <TextInput
              testID="crm.new-deal.title"
              accessibilityLabel={t("dealName")}
              value={title}
              onChangeText={(x) => {
                setTitle(x);
                if (bad.title) setBad((b) => ({ ...b, title: undefined }));
              }}
              autoFocus
              maxLength={200}
              placeholder={t("dealNamePh")}
              placeholderTextColor={c.textDim}
              onFocus={() => setFocus("title")}
              onBlur={() => setFocus(null)}
              style={[styles.field, title ? styles.set : null, { color: c.text }, edge(focus === "title", !!bad.title)]}
            />
            {wrong(bad.title, "title")}

            {label(t("customer"))}
            {/* op: contacts.search */}
            <Pressable testID="crm.new-deal.customer" onPress={() => (at ? setSheet("who") : stuck ? retry() : undefined)} accessibilityState={{ busy: !at && !stuck }} accessibilityRole="button" accessibilityLabel={`${t("customer")} ${who?.name ?? t("pickCustomer")}`} style={[styles.field, styles.line, edge(sheet === "who", !!bad.who)]}>
              <Text style={[styles.lineT, who ? styles.set : null, { color: who ? c.text : c.textDim }]} numberOfLines={1}>
                {who ? [who.name, who.company].filter(Boolean).join(" · ") : t("pickCustomer")}
              </Text>
              <Icon name="chevron-right" size={18} color={c.textDim} />
            </Pressable>
            {wrong(bad.who, "customer")}

            {label(t("value"))}
            <TextInput
              testID="crm.new-deal.value"
              accessibilityLabel={t("value")}
              value={value}
              onChangeText={(x) => {
                setValue(typedBaht(x));
                if (bad.value) setBad((b) => ({ ...b, value: undefined }));
              }}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={c.textDim}
              onFocus={() => setFocus("value")}
              onBlur={() => setFocus(null)}
              style={[styles.field, value ? styles.set : null, { color: c.text }, edge(focus === "value", !!bad.value)]}
            />
            {wrong(bad.value, "value")}

            {label(t("needClose"))}
            <DayBox testID="crm.new-deal.close-at" label={t("needClose")} day={day} empty={t("noDate")} open={sheet === "day"} onPress={() => setSheet("day")} />

            <Pressable testID="crm.new-deal.more" disabled accessibilityRole="button" accessibilityState={{ disabled: true }} accessibilityHint={t("soon")} style={styles.moreHit}>
              <Text style={[styles.more, { color: c.btnOff.fg }]}>{t("more")}</Text>
            </Pressable>
            {at?.start ? <Text style={[styles.note, { color: c.textDim }]}>{t("startsAt", { stage: at.start.stage })}</Text> : null}
            {wrong(error ?? undefined, "save")}
            {stuck ? (
              // op: pipelines.list
              <View testID="crm.new-deal.stuck">
                {wrong(stuck, "load")}
                <Pressable testID="crm.new-deal.retry" onPress={retry} accessibilityRole="button" style={styles.moreHit}>
                  <Text style={[styles.more, { color: c.text }]}>{t("retry")}</Text>
                </Pressable>
              </View>
            ) : null}
          </ScrollView>
          {/* op: deals.create */}
          <View style={[styles.cta, wide && styles.ctaWide]}>
            <CtaButton testID="crm.new-deal.save" label={t(busy ? "saving" : "save")} disabled={busy} onPress={() => void save()} />
          </View>
        </KeyboardFrame>
      </AiryScreen>
      <ContactPick
        open={sheet === "who"}
        scope={at?.scope ?? null}
        onClose={() => setSheet(null)}
        onPick={(x) => {
          setWho(x);
          setBad((b) => ({ ...b, who: undefined }));
          setSheet(null);
        }}
      />
      <CrmSheet visible={sheet === "day"} onClose={() => setSheet(null)} testID="crm.new-deal.day-sheet">
        <Text accessibilityRole="header" style={[styles.h2, { color: c.text }]}>
          {t("needClose")}
        </Text>
        <MonthPick
          testID="crm.new-deal.day"
          day={day}
          onPick={(x) => {
            setDay(x);
            setSheet(null);
          }}
        />
        {day ? (
          <Pressable
            testID="crm.new-deal.day-clear"
            accessibilityRole="button"
            onPress={() => {
              setDay(null);
              setSheet(null);
            }}
            style={styles.clear}
          >
            <Text style={[styles.more, { color: c.text }]}>{t("clearDate")}</Text>
          </Pressable>
        ) : null}
      </CrmSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  page: { paddingHorizontal: 20, paddingBottom: 24 },
  pageWide: { width: "100%", maxWidth: 600, alignSelf: "center" },
  lbl: { fontSize: 14, lineHeight: 20, fontWeight: "600", paddingTop: 12, paddingBottom: 6, paddingHorizontal: 4 },
  field: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 14, fontSize: 17 },
  set: { fontWeight: "600" },
  line: { flexDirection: "row", alignItems: "center", gap: 10 },
  lineT: { flex: 1, fontSize: 17, lineHeight: 24 },
  err: { fontSize: 16, lineHeight: 22, paddingTop: 6, paddingHorizontal: 4 },
  moreHit: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", marginTop: 4 },
  more: { fontSize: 15, lineHeight: 21, fontWeight: "600", textDecorationLine: "underline" },
  note: { fontSize: 14, lineHeight: 20, paddingTop: 6 },
  cta: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: CTA_BOTTOM },
  ctaWide: { width: "100%", maxWidth: 600, alignSelf: "center" },
  h2: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2 },
  clear: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 6 },
});
