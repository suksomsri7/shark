// สมัครสมาชิกใหม่ (จอ 7) — จอแรก 3 ช่อง: ชื่อ · เบอร์ · ยินยอมรับข่าวสาร · "เพิ่มรายละเอียด" พับเก็บ (ช่องของร้านจาก fields.layout)
// ปุ่ม → คำสั่ง: เพิ่มรายละเอียด=fields.layout · สมัครสมาชิก=members.create (เบอร์ซ้ำ ⇒ บอกในจอ + ปุ่มเปิดคนเดิม)
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Chip, Glass, Icon, Loading, PrimaryButton } from "@/src/components/airy";
import { Avatar, Field, GhostButton, MbTopBar, Msg, UnitChips, UnsureBox } from "@/src/components/member/parts";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { intentKey, intentPending, intentSettle, isUnsure, mbErrorText, memberApi, missingField, type MemberRow, type Section } from "@/src/features/member/api";
import { useMbT } from "@/src/features/member/strings";
import { tierLine, useMemberSystem, useUnits } from "@/src/features/member/util";
import { type } from "@/src/theme/tokens";

const TOP_SYSTEM = new Set(["firstName", "lastName", "phone", "name", "source"]); // จอแรกถามเอง/ระบบกำหนดเอง
const SYS_INPUT = new Set(["email", "birthDate", "gender", "nickname"]); // ช่องระบบที่ members.create รับตรง ๆ
const BASIC = new Set(["TEXT", "LONG_TEXT", "NUMBER", "MONEY", "DATE", "SELECT", "BOOLEAN"]);

export default function NewMemberScreen() {
  const { sys } = useLocalSearchParams<{ sys?: string }>();
  const { c } = useTheme();
  const t = useMbT();
  const router = useRouter();
  const wide = useWideScreen();
  const s = useMemberSystem(sys ? String(sys) : undefined);
  const systemId = s.systemId;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [more, setMore] = useState(false);
  const [layout, setLayout] = useState<Section[] | "loading" | "fail" | null>(null);
  const [vals, setVals] = useState<Record<string, string | boolean>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [dup, setDup] = useState<MemberRow | null>(null);
  const units = useUnits(systemId);
  const [needUnit, setNeedUnit] = useState(false); // เซิร์ฟเวอร์ 422 ต้องเลือกสาขา ⇒ บังคับแสดงแถวสาขา
  const [unsure, setUnsure] = useState(false);
  const scroller = useRef<ScrollView>(null);
  const unitY = useRef(0);

  useEffect(() => {
    if (!more || layout || !systemId) return;
    setLayout("loading");
    memberApi.layout(systemId).then(setLayout, () => setLayout("fail")); // op fields.layout
  }, [more, layout, systemId]);

  const fields = Array.isArray(layout)
    ? layout.filter((x) => !x.sensitive).flatMap((x) => x.fields.filter((f) => !f.sensitive && !(f.isSystem && f.systemKey && TOP_SYSTEM.has(f.systemKey)) && !(f.isSystem && !f.systemKey)))
    : [];
  const set = (k: string, v: string | boolean) => setVals((p) => ({ ...p, [k]: v }));

  // ตัวเนื้อที่จะส่ง (ใช้ทั้งส่งจริงและทำรหัสกันกดซ้ำ) — ความยินยอมส่งธงเดียว ไม่ส่ง source ของความยินยอมเอง
  const buildBody = (): Record<string, unknown> => {
    const body: Record<string, unknown> = { name: name.trim(), phone: phone.trim(), source: "WALK_IN" };
    if (consent) body.marketingConsent = true;
    if (units.unitId) body.homeUnitId = units.unitId;
    const custom: Record<string, unknown> = {};
    for (const f of fields) {
      const v = vals[f.key];
      if (v === undefined || v === "") continue;
      const key = f.isSystem && f.systemKey ? f.systemKey : f.key;
      const out = f.type === "NUMBER" || f.type === "MONEY" ? Number(String(v).replace(/,/g, "")) : v;
      if (f.isSystem && f.systemKey && SYS_INPUT.has(f.systemKey)) body[key] = out;
      else if (!f.isSystem) custom[key] = out;
    }
    if (Object.keys(custom).length) body.fields = custom;
    return body;
  };
  const scope = `create|${systemId}|${JSON.stringify(buildBody())}`;
  useEffect(() => {
    setUnsure(intentPending(scope));
  }, [scope]);

  const submit = async () => {
    if (busy || !systemId) return;
    if (!name.trim() || !phone.trim()) return setMsg(t("needBoth"));
    const body = buildBody();
    setBusy(true);
    setMsg(null);
    setDup(null);
    try {
      const r = await memberApi.create(systemId, body, intentKey(scope)); // op members.create
      intentSettle(scope);
      setUnsure(false);
      if (!r.created) {
        setDup(r.duplicate ?? { id: r.customerId, memberCode: "", name: "", phoneMasked: "", tier: null, points: 0 });
        return;
      }
      router.replace({ pathname: "/member/[customerId]", params: { customerId: r.customerId, sys: systemId } });
    } catch (e) {
      intentSettle(scope, e);
      if (isUnsure(e)) setUnsure(true);
      else {
        if (missingField(e, "homeUnitId")) {
          // ต้องเลือกสาขา: แสดงแถวสาขา (โหลดใหม่ถ้ายังไม่มี) แล้วพาเลื่อนไปที่แถวนั้น
          setNeedUnit(true);
          units.reload();
          setTimeout(() => scroller.current?.scrollTo({ y: Math.max(0, unitY.current - 12), animated: true }), 60);
        }
        setMsg(mbErrorText(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace("/member"));
  return (
    <AiryScreen testID="member.new" topBar={wide ? <SecTopBar zone="systems" activePath={systemId ? `/app/sys/${systemId}` : null} showPlus={false} /> : undefined}>
      <MbTopBar testID="member.new" title={t("newTitle")} wide={wide} onBack={back} backLabel={t("back")} />
      <View style={[styles.fill, wide && styles.col]}>
      <ScrollView ref={scroller} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Field testID="member.new.name" label={t("name")} value={name} onChangeText={setName} placeholder={t("namePlaceholder")} />
        <Field testID="member.new.phone" label={t("phone")} value={phone} onChangeText={setPhone} placeholder={t("phonePlaceholder")} keyboardType="phone-pad" />
        {units.show || needUnit ? (
          <View testID="member.new.unit-row" onLayout={(e) => (unitY.current = e.nativeEvent.layout.y)}>
            <UnitChips testID="member.new.unit" label={t("unitLabel")} items={units.items} value={units.unitId} onPick={units.setUnit} />
          </View>
        ) : null}
        {/* แตะได้ทั้งแถว (พื้นที่แตะ ≥44) */}
        <Pressable testID="member.new.consent-row" onPress={() => setConsent((v) => !v)} accessibilityRole="switch" accessibilityState={{ checked: consent }} accessibilityLabel={t("consent")}>
          <Glass style={styles.consent}>
            <View style={styles.consentMid}>
              <Text style={[styles.consentT, { color: c.text }]}>{t("consent")}</Text>
              <Text style={[styles.consentS, { color: c.textDim }]}>{t("consentSub")}</Text>
            </View>
            <Switch testID="member.new.consent" value={consent} onValueChange={setConsent} trackColor={{ true: c.accent, false: c.btnOff.bg }} accessibilityLabel={t("consent")} />
          </Glass>
        </Pressable>
        <Pressable testID="member.new.more" onPress={() => setMore((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: more }} style={styles.moreBtn}>
          <Text style={[styles.moreT, { color: c.text }]}>{more ? t("hideDetails") : t("addDetails")}</Text>
          <Icon name={more ? "chevron-up" : "chevron-down"} size={20} color={c.textDim} />
        </Pressable>
        {more ? (
          <View testID="member.new.details" style={styles.details}>
            {layout === "loading" || layout === null ? <Loading testID="member.new.details-loading" label={t("detailsLoading")} /> : null}
            {layout === "fail" ? <Msg testID="member.new.details-fail" text={t("detailsFail")} tone="bad" /> : null}
            {Array.isArray(layout) && fields.length === 0 ? <Text style={[styles.consentS, { color: c.textDim }]}>{t("detailsNone")}</Text> : null}
            {fields.map((f) =>
              !BASIC.has(f.type) ? (
                <View key={f.key} style={styles.field}>
                  <Text style={[styles.fl, { color: c.textDim }]}>{f.label}</Text>
                  <Text testID={`member.new.field.${f.key}`} style={[styles.consentS, { color: c.textDim }]}>{t("webOnly")}</Text>
                </View>
              ) : f.type === "SELECT" ? (
                <View key={f.key} style={styles.field}>
                  <Text style={[styles.fl, { color: c.textDim }]}>{f.label}</Text>
                  <View style={styles.chips}>
                    {(f.options.choices ?? []).map((o) => (
                      <Chip key={o.value} testID={`member.new.field.${f.key}.${o.value}`} label={o.label} active={vals[f.key] === o.value} onPress={() => set(f.key, vals[f.key] === o.value ? "" : o.value)} />
                    ))}
                  </View>
                </View>
              ) : f.type === "BOOLEAN" ? (
                <Pressable key={f.key} onPress={() => set(f.key, vals[f.key] !== true)} accessibilityRole="switch" accessibilityState={{ checked: vals[f.key] === true }} accessibilityLabel={f.label} style={styles.boolRow}>
                  <Text style={[styles.consentT, { color: c.text }]}>{f.label}</Text>
                  <Switch testID={`member.new.field.${f.key}`} value={vals[f.key] === true} onValueChange={(v) => set(f.key, v)} trackColor={{ true: c.accent, false: c.btnOff.bg }} accessibilityLabel={f.label} />
                </Pressable>
              ) : (
                <Field
                  key={f.key}
                  testID={`member.new.field.${f.key}`}
                  label={f.label}
                  value={String(vals[f.key] ?? "")}
                  onChangeText={(v) => set(f.key, v)}
                  keyboardType={f.type === "NUMBER" || f.type === "MONEY" ? "decimal-pad" : "default"}
                  multiline={f.type === "LONG_TEXT"}
                  hint={f.type === "DATE" ? t("dateHint") : undefined}
                />
              ),
            )}
          </View>
        ) : null}
        <Msg testID="member.new.msg" text={msg} tone="bad" />
        {unsure ? <UnsureBox testID="member.new.unsure" text={t("unsure")} label={t("recheck")} busyLabel={t("rechecking")} busy={busy} onRecheck={() => void submit()} /> : null}
        {dup ? (
          <Glass testID="member.new.dup" style={styles.dup}>
            <View style={styles.dupHead}>
              {dup.name ? <Avatar name={dup.name} /> : null}
              <View style={styles.consentMid}>
                <Text style={[styles.consentT, { color: c.text }]}>{t("dupTitle")}</Text>
                {dup.name ? <Text style={[styles.consentS, { color: c.textDim }]}>{dup.name} · {tierLine(t, dup.tier, dup.points)}</Text> : null}
              </View>
            </View>
            <GhostButton testID="member.new.dup-open" label={t("dupOpen")} icon="user" onPress={() => systemId && router.replace({ pathname: "/member/[customerId]", params: { customerId: dup.id, sys: systemId } })} />
          </Glass>
        ) : null}
      </ScrollView>
      <View style={styles.foot}>
        {/* op: members.create */}
        <PrimaryButton testID="member.new.submit" label={busy ? t("registering") : t("register")} disabled={busy || !systemId} onPress={() => void submit()} />
      </View>
      </View>
    </AiryScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  col: { width: "100%", maxWidth: 640, alignSelf: "center" },
  page: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 16 },
  consent: { flexDirection: "row", alignItems: "center", gap: 12 },
  consentMid: { flex: 1, minWidth: 0 },
  consentT: { fontSize: 17, lineHeight: 23, fontWeight: "600" },
  consentS: { fontSize: type.sub, lineHeight: 20 }, // บรรทัดรอง
  moreBtn: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  moreT: { fontSize: 17, fontWeight: "600" },
  details: { gap: 16 },
  field: { gap: 6 },
  fl: { fontSize: type.body, lineHeight: 22, fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  boolRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 },
  dup: { gap: 12 },
  dupHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  foot: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
});
