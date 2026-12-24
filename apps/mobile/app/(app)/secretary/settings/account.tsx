// บัญชีของฉัน (ใบ S2.22 · แบบ G4 sec-g.jpg หน้า 4 + sec-dark-g.jpg หน้า 4) — ระดับผู้ใช้ (ตามไปทุกกิจการ)
//   เบอร์ (ยังไม่ผูก ⇒ /phone ของ S2.12 · ผูกแล้ว ⇒ เปลี่ยนต้องติดต่อทีมงาน R-S1.19e) · อีเมล (pendingEmail = ป้าย "ยังไม่ยืนยัน" R-S1.19a) · Apple ผูกแล้ว/ไม่
//   ธีม ตามระบบ/สว่าง/มืด = theme-store (คีย์ shark_theme · R-UI3) · แจ้งเตือน 4 ชนิด (GET/PUT secretary/notify · ร้านที่เลือกอยู่)
//   เข้า/ออกเวร (POST inbox/shift · สถานะ + เวลาเข้าเวรจาก GET inbox/shift · ตอบลูกค้าได้ = อยู่ใน GET inbox/staff · ไม่ได้ = ปิดใช้)
//   ลบบัญชี 2 ขั้น (R-Z29 · สัญญา server R-Z21): preview (GET account/delete/preview) → พิมพ์คำยืนยัน → requestCode = ขอรหัส 6 หลัก
//     (มีเบอร์ ⇒ POST auth/sms/request ของเบอร์ตัวเอง · ไม่มีเบอร์ ⇒ POST auth/otp ของอีเมล · ไม่มีทั้งคู่ ⇒ ให้ติดต่อทีมงาน) →
//     ใส่รหัส → POST account/delete {confirm, code} → signOut · 401 invalid_code = รหัสผิด/หมดอายุ (ล้างช่อง) · 401 locked = ผิดเกินเพดาน (ปิดช่องจนขอรหัสใหม่) · code_required = กลับขั้นใส่รหัส · ออกจากระบบ = แตะ 2 ครั้ง
//   คำเชิญที่ส่งถึงเบอร์เรา = การ์ดรับคำเชิญ (R-S1.25b)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, TextInput } from "@/src/components/ui/text";
import { AiryScreen, LoadError, Note, Segment, Sheet } from "@/src/components/airy";
import { SettingRow, SettingsTop, Toggle } from "@/src/components/secretary/SettingRow";
import { ReceivedInvites } from "@/src/components/secretary/InviteRow";
import { Avatar } from "@/src/components/secretary/MemberBubble";
import { hhmmBkk } from "@/src/components/secretary/bkk";
import {
  NOTIFY_KINDS,
  loadSecretaryMe,
  NOTIFY_MODES,
  isDenied,
  normalizeNotify,
  secGet,
  secPost,
  secPut,
  serverNote,
  useSecretaryMe,
  type DeletePreview,
  type NotifyKind,
  type NotifyMode,
  type NotifyPrefs,
} from "@/src/api/secretary";
import { ApiError } from "@/src/api/client";
import { useAuth } from "@/src/lib/auth-context";
import { authErrorCode, authErrorKey, emailOtpRequest, keepCodeOnError, smsRequest } from "@/src/lib/auth-api";
import { localThaiMobile, formatThaiMobileInput, maskPhone } from "@/src/lib/phone";
import th from "@/src/i18n/th";
import { useT, type I18nKey } from "@/src/i18n";
import { useOwnAi } from "@/src/lib/own-ai";
import { F, glassStyle, useTheme } from "@/src/theme/index";
import { radii, size, spacing, type as T } from "@/src/theme/tokens";

/** คำที่เซิร์ฟเวอร์ต้องการตอนลบบัญชี (route account/delete เทียบตรงตัว) — ใช้คำไทยเสมอไม่ว่าภาษาจอ */
const CONFIRM_WORD = th["acct.delete.word"];
const KIND_LABEL: Record<NotifyKind, I18nKey> = { approval: "acct.notify.approval", room: "acct.notify.room", inbox: "acct.notify.inbox", help: "acct.notify.help" };
const MODE_LABEL: Record<NotifyMode, I18nKey> = { ALL: "acct.notify.ALL", ASSIGNED: "acct.notify.ASSIGNED", OFF: "acct.notify.OFF" };
/** รอส่งรหัสซ้ำ (วินาที) เมื่อ server ไม่บอก resendAfterSec */
const RESEND_SEC = 60;
/** อีเมลแบบปิดกลาง "s•••@shark.in.th" (แสดงว่าส่งรหัสไปที่ไหน) */
const maskEmail = (e: string) => {
  const at = e.indexOf("@");
  return at > 0 ? `${e.slice(0, 1)}•••${e.slice(at)}` : e;
};

export default function AccountScreen() {
  const { c } = useTheme();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, tenants, activeTenantId, signOut } = useAuth();
  const sec = useSecretaryMe();
  const ownAi = useOwnAi();
  const kinds = useMemo(() => (ownAi ? NOTIFY_KINDS : NOTIFY_KINDS.filter((k) => k !== "room")), [ownAi]); // ใบ H3: AI ของเราปิด = ไม่มีห้องเลขาให้แจ้ง
  const [langBusy, setLangBusy] = useState(false);

  const [prefs, setPrefs] = useState<NotifyPrefs | null>(null);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [shift, setShift] = useState<{ can: boolean; on: boolean; at: string | null } | null>(null);
  // R-S2.14h: notify / shift ล้ม (ไม่ใช่ 403) = LoadError acct-error + ลองใหม่ แทนแถวนั้น (แถวจาก /me แสดงตามเดิม)
  const [notifyFailed, setNotifyFailed] = useState(false);
  const [shiftFailed, setShiftFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [note, setNote] = useState<{ text: string; warn: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [outArmed, setOutArmed] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [preview, setPreview] = useState<DeletePreview | null>(null);
  const [typed, setTyped] = useState("");
  const [delNote, setDelNote] = useState<string | null>(null);
  // R-Z29: ขั้น 1 = คำยืนยัน + ขอรหัส · ขั้น 2 = ใส่รหัส 6 หลัก แล้วลบ
  const [delStep, setDelStep] = useState<"word" | "code">("word");
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  /** 401 locked = ใส่รหัสผิดเกินเพดาน ⇒ ปิดช่องรหัส/ปุ่มลบ จนกว่าจะขอรหัสใหม่ */
  const [codeLocked, setCodeLocked] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      if (activeTenantId) {
        secGet("secretary/notify")
          .then((v) => {
            if (!live) return;
            setPrefs(normalizeNotify(v));
            setNotifyFailed(false);
          })
          .catch((e) => {
            if (!live) return;
            setPrefs(null);
            setNotifyFailed(!isDenied(e));
          });
        // S2.14: ตอบลูกค้าได้ไหม = อยู่ในรายชื่อ inbox/staff (คนที่ตอบได้) · สถานะเวร + เวลาเข้าเวร = GET inbox/shift (S1.14b)
        void Promise.allSettled([secGet("inbox/staff"), secGet("inbox/shift")]).then(([st, sh]) => {
          if (!live) return;
          const bad = [st, sh].some((x) => x.status === "rejected" && !isDenied(x.reason));
          setShiftFailed(bad);
          if (bad) return;
          const me = st.status === "fulfilled" ? (st.value.items ?? []).find((x) => x.userId === user?.id) : undefined;
          const cur = sh.status === "fulfilled" ? sh.value : null;
          setShift({ can: !!me, on: cur ? cur.onDuty : me?.onDuty === true, at: cur?.onDutyAt ?? null });
        });
      }
      return () => {
        live = false;
      };
    }, [activeTenantId, user?.id, tick]),
  );
  const retryLoad = useCallback(() => {
    setNotifyFailed(false);
    setShiftFailed(false);
    setTick((x) => x + 1);
  }, []);

  const guard = async (fn: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await fn();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const setMode = (kind: NotifyKind, mode: NotifyMode) =>
    void guard(async () => {
      const before = prefs;
      if (prefs) setPrefs({ ...prefs, [kind]: mode });
      try {
        const r = await secPut("secretary/notify", { kind, mode });
        setPrefs(normalizeNotify(r));
      } catch (e) {
        setPrefs(before);
        setNote({ text: serverNote(e) ?? t("acct.notify.fail"), warn: true });
      }
    });

  const toggleShift = (on: boolean) =>
    void guard(async () => {
      setNote(null);
      try {
        const r = await secPost("inbox/shift", { onDuty: on });
        setShift({ can: true, on: r.onDuty, at: r.onDutyAt });
      } catch (e) {
        setNote({ text: serverNote(e) ?? t("acct.shift.fail"), warn: true });
      }
    });

  const tapPhone = () => {
    if (!user?.phone) router.push("/phone");
    else setNote({ text: t("acct.phone.locked"), warn: false });
  };

  // ช่องทางรับรหัส: เบอร์ของบัญชี (SMS) ก่อน · ไม่มีเบอร์ = อีเมลที่ยืนยันแล้ว · ไม่มีทั้งคู่ = ลบเองไม่ได้
  const channel: "sms" | "email" | null = user?.phone ? "sms" : user?.email ? "email" : null;
  const sentTo = channel === "sms" ? maskPhone(user?.phone) || (user?.phone ?? "") : channel === "email" ? maskEmail(user?.email ?? "") : "";

  useEffect(() => {
    if (!delOpen || cooldown <= 0) return;
    const h = setTimeout(() => setCooldown((x) => Math.max(0, x - 1)), 1000);
    return () => clearTimeout(h);
  }, [delOpen, cooldown]);

  const openDelete = () => {
    setDelOpen(true);
    setTyped("");
    setDelNote(null);
    setPreview(null);
    setDelStep("word");
    setCode("");
    setCooldown(0);
    setCodeLocked(false);
    secGet("secretary/account/delete/preview")
      .then(setPreview)
      .catch((e) => setDelNote(serverNote(e) ?? t("acct.delete.previewFail")));
  };
  /** ขั้น 1 → 2: ขอรหัส (sms/request ของเบอร์ตัวเอง หรือ auth/otp ของอีเมล) · ส่งแล้ว = ไปขั้นใส่รหัส */
  const requestCode = () =>
    void guard(async () => {
      setDelNote(null);
      if (!channel) {
        setDelNote(t("acct.delete.noContact"));
        return;
      }
      try {
        if (channel === "sms") {
          const r = await smsRequest(user?.phone ?? "");
          setCooldown(typeof r?.resendAfterSec === "number" && r.resendAfterSec >= 0 ? Math.ceil(r.resendAfterSec) : RESEND_SEC);
        } else {
          await emailOtpRequest(user?.email ?? "");
          setCooldown(RESEND_SEC);
        }
        setCode("");
        setCodeLocked(false);
        setDelStep("code");
      } catch (e) {
        // 503 = ส่ง SMS ไม่ได้ (ข้อความของจอเข้าสู่ระบบชวนใช้วิธีอื่น — ไม่ตรงกับจอนี้) · อื่น ๆ = เหตุผลกลางของ auth (ถี่เกิน · เน็ต) หรือข้อความไทยของ server
        const k = authErrorCode(e);
        const key = authErrorKey(k);
        setDelNote(k === "sms_unavailable" ? t("acct.delete.smsDown") : k === "network" ? t(key) : serverNote(e) ?? (key === "auth.common.generic" ? t("acct.delete.sendFail") : t(key)));
      }
    });
  /** ขั้น 2: POST account/delete {confirm, code} */
  const doDelete = () =>
    void guard(async () => {
      const c6 = code.replace(/\D/g, "");
      if (c6.length !== 6) return;
      setDelNote(null);
      try {
        await secPost("secretary/account/delete", { confirm: CONFIRM_WORD, code: c6 });
        setDelOpen(false);
        await signOut(); // ยามหน้าประตูพาไป /login
      } catch (e) {
        if (!keepCodeOnError(e)) setCode("");
        if (e instanceof ApiError && e.code === "code_required") {
          setDelStep("code");
          setDelNote(t("acct.delete.codeRequired"));
        } else if (e instanceof ApiError && e.status === 401 && e.code === "locked") {
          // ผิดเกินเพดาน — รหัสนี้ใช้ไม่ได้แล้ว ต้องขอใหม่ (ไม่ใช่ "รหัสผิด")
          setCodeLocked(true);
          setDelNote(t("acct.delete.locked"));
        } else if (e instanceof ApiError && e.status === 401 && e.code !== "unauthorized") setDelNote(t("acct.delete.codeWrong")); // invalid_code = ผิด/หมดอายุ
        else setDelNote(serverNote(e) ?? t("acct.delete.fail"));
      }
    });

  const logout = () => {
    if (!outArmed) {
      setOutArmed(true);
      return;
    }
    void signOut();
  };

  const owned = tenants.filter((x) => x.role === "OWNER").length;
  const staffOf = tenants.length - owned;
  const roles = [...(owned ? [t("acct.ownerOf", { n: owned })] : []), ...(staffOf ? [t("acct.staffOf", { n: staffOf })] : [])].join(" · ");
  const phoneText = user?.phone ? formatThaiMobileInput(localThaiMobile(user.phone) ?? user.phone) : t("acct.phone.none");
  const emailText = user?.email ?? user?.pendingEmail ?? t("acct.email.none");
  const emailPending = !user?.email && !!user?.pendingEmail;
  const apple = user?.appleLinked === true ? t("acct.apple.yes") : user?.appleLinked === false ? t("acct.apple.no") : t("acct.apple.unknown");
  const notifySummary = useMemo(() => {
    if (!prefs) return "";
    const on = kinds.filter((k) => prefs[k] !== "OFF").map((k) => t(KIND_LABEL[k]));
    return on.length ? on.join(" · ") : t("acct.notify.allOff");
  }, [prefs, t, kinds]);
  const shiftText = !shift ? "" : !shift.can ? t("acct.shift.cannot") : shift.on ? (shift.at ? t("acct.shift.onAt", { time: hhmmBkk(shift.at) }) : t("acct.shift.on")) : t("acct.shift.off");
  const saveLang = async (l: string) => {
    if (langBusy || (sec && l === (sec.languages?.[0] ?? "th"))) return;
    setLangBusy(true);
    setNote(null);
    try {
      // ใบ H3: ภาษาเก็บในค่าเดิมของเส้น secretary/me — ยังไม่โหลด (หรือโหลดพลาดตอนเปิดแอป) = โหลดตอนนี้ ไม่ปล่อยให้ปุ่มกดแล้วเงียบ
      const cur = sec ?? (await loadSecretaryMe(user?.id, true));
      if (!cur) throw new Error("secretary_me_unavailable");
      await secPut("secretary", { name: cur.name, suffix: cur.suffix, tone: cur.tone ?? "polite", languages: [l, ...(cur.languages ?? []).filter((x) => x !== l)] }); // ภาษาหลัก = ตัวแรก · ภาษาอื่นที่เลือกไว้เดิมคงอยู่
      await loadSecretaryMe(user?.id, true);
    } catch (e) {
      setNote({ text: serverNote(e) ?? t("sec.set.saveFail"), warn: true });
    } finally {
      setLangBusy(false);
    }
  };
  const lang = (sec?.languages?.[0] ?? "th") === "en" ? t("sec.me.lang.en") : t("sec.me.lang.th");
  const typedOk = typed.trim() === CONFIRM_WORD;
  const codeOk = code.replace(/\D/g, "").length === 6;
  const canAsk = typedOk && !!preview && !!channel && !busy;
  const canDelete = codeOk && !busy && !codeLocked;
  const list = (rows: { name: string }[] | undefined) => (rows ?? []).map((r) => r.name).join(", ");

  return (
    <AiryScreen testID="acct">
      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 40 + insets.bottom }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <SettingsTop testID="acct-top" title={t("sec.title.settingsAccount")} />
        <View style={styles.hero}>
          <Avatar name={user?.name ?? ""} seed={user?.id ?? ""} size={38} />
          <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
            {user?.name || t("acct.noName")}
          </Text>
          {roles ? <Text style={[styles.sub, { color: c.textMuted }]}>{roles}</Text> : null}
        </View>
        <ReceivedInvites testID="acct-received" />

        <SettingRow testID="acct-phone" title={t("acct.phone")} value={phoneText} onPress={tapPhone} />
        <SettingRow testID="acct-email" title={t("acct.email")} value={emailText} sub={emailPending ? t("acct.email.pending") : undefined} />
        <SettingRow testID="acct-apple" title={t("acct.apple")} value={apple} />

        {/* 22 ธ.ค. (เจ้าของสั่ง): ตัวเลือกโหมด สว่าง/มืด/ตามระบบ ย้ายไปหน้า ธีมสี (settings/theme) */}
        <View style={styles.gap} />
        {activeTenantId && !notifyFailed ? <SettingRow testID="acct-notify" title={t("acct.notify")} value={notifySummary} onPress={() => setNotifyOpen(true)} /> : null}
        {ownAi ? (
          <SettingRow testID="acct-lang" title={t("acct.lang")} value={lang} onPress={() => router.push("/secretary/settings/secretary")} />
        ) : (
          // ใบ H3: AI ของเราปิด ⇒ ไม่มีจอเลขา — เลือกภาษาในจอนี้ บันทึกผ่านเส้นเดิม PUT secretary {languages}
          <View testID="acct-lang" style={styles.langBox}>
            <Text style={[styles.langT, { color: c.text }]}>{t("acct.lang")}</Text>
            <View style={styles.langRow}>
              {(["th", "en"] as const).map((l) => {
                const on = (sec?.languages?.[0] ?? "th") === "en" ? l === "en" : l === "th";
                return (
                  <Pressable
                    key={l}
                    testID={`acct-lang-seg-${l}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on, disabled: langBusy }}
                    disabled={langBusy}
                    onPress={() => void saveLang(l)}
                    style={[styles.langBtn, on ? { backgroundColor: c.accent } : glassStyle(c, 24)]}
                  >
                    <Text style={[styles.langBtnT, { color: on ? c.onAccent : c.text }]}>{t(l === "th" ? "sec.me.lang.th" : "sec.me.lang.en")}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
        {activeTenantId && !shiftFailed ? (
          <SettingRow testID="acct-shift" title={t("acct.shift")} value={shiftText}>
            <Toggle testID="acct-shift-toggle" value={!!shift?.on} disabled={!shift?.can || busy} label={t("acct.shift")} onChange={toggleShift} />
          </SettingRow>
        ) : null}
        {activeTenantId && (notifyFailed || shiftFailed) ? <LoadError testID="acct-error" onRetry={retryLoad} /> : null}

        {note ? (
          <Note warn={note.warn} testID="acct-note">
            {note.text}
          </Note>
        ) : null}

        <View style={styles.acts}>
          <Pressable testID="acct-logout" accessibilityRole="button" onPress={logout} style={[glassStyle(c, size.iconBtn / 2), styles.btn]}>
            <Text style={[styles.btnT, { color: c.text }]}>{outArmed ? t("acct.logoutAgain") : t("acct.logout")}</Text>
          </Pressable>
          <Pressable testID="acct-delete" accessibilityRole="button" onPress={openDelete} style={[glassStyle(c, size.iconBtn / 2), styles.btn]}>
            <Text style={[styles.btnT, { color: c.bad.fg }]}>{t("acct.delete")}</Text>
          </Pressable>
        </View>
        <Text style={[styles.foot, { color: c.textMuted }]}>{t(ownAi ? "acct.deleteFoot" : "ownai.acct.deleteFoot")}</Text>
      </ScrollView>

      <Sheet visible={notifyOpen} onClose={() => setNotifyOpen(false)} testID="acct-notify-sheet" top={300}>
        <Text style={[styles.sh, { color: c.text }]}>{t("acct.notify")}</Text>
        <Text style={[styles.sb, { color: c.textMuted }]}>{t("acct.notify.sub")}</Text>
        {kinds.map((k) => (
          <View key={k} style={styles.kind}>
            <Text style={[styles.kindT, { color: c.textDim }]}>{t(KIND_LABEL[k])}</Text>
            <Segment testID={`acct-notify-${k}`} value={prefs?.[k] ?? "ALL"} onChange={(m) => setMode(k, m as NotifyMode)} options={NOTIFY_MODES.map((m) => ({ key: m, label: t(MODE_LABEL[m]) }))} />
          </View>
        ))}
      </Sheet>

      <Sheet visible={delOpen} onClose={() => setDelOpen(false)} testID="acct-delete-sheet" top={250}>
        <Text style={[styles.sh, { color: c.text }]}>{t("acct.delete.title")}</Text>
        <Text testID="acct-delete-preview" style={[styles.sb, { color: c.textMuted }]}>
          {!preview
            ? t("acct.delete.loading")
            : [
                preview.tenantsToDelete?.length ? t("acct.delete.toDelete", { list: list(preview.tenantsToDelete) }) : null,
                preview.tenantsHandedOver?.length
                  ? t("acct.delete.handedOver", {
                      list: preview.tenantsHandedOver.map((x) => (x.newOwner ? t("acct.delete.toOwner", { name: x.name, owner: x.newOwner }) : x.name)).join(", "),
                    })
                  : null,
                preview.tenantsLeftAlone?.length ? t("acct.delete.leftAlone", { list: list(preview.tenantsLeftAlone) }) : null,
                t(ownAi ? "acct.delete.personal" : "ownai.acct.deletePersonal"),
              ]
                .filter(Boolean)
                .join("\n")}
        </Text>
        {delStep === "word" ? (
          <>
            <Text style={[styles.kindT, { color: c.textDim }]}>{t("acct.delete.type", { word: CONFIRM_WORD })}</Text>
            <TextInput
              testID="acct-delete-input"
              value={typed}
              onChangeText={setTyped}
              placeholder={CONFIRM_WORD}
              placeholderTextColor={c.placeholder}
              style={[styles.input, { color: c.text, backgroundColor: c.inputBg, borderColor: c.glass.border }]}
            />
            <Text style={[styles.hintT, { color: c.textMuted }]}>{channel ? t(channel === "sms" ? "acct.delete.willSms" : "acct.delete.willEmail", { to: sentTo }) : t("acct.delete.noContact")}</Text>
          </>
        ) : (
          <>
            <Text testID="acct-delete-sent" style={[styles.kindT, { color: c.textDim }]}>
              {t(channel === "email" ? "acct.delete.sentEmail" : "acct.delete.sentSms", { to: sentTo })}
            </Text>
            <TextInput
              testID="acct-delete-code"
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
              editable={!codeLocked}
              keyboardType="number-pad"
              inputMode="numeric"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              placeholder={t("acct.delete.codePh")}
              placeholderTextColor={c.placeholder}
              accessibilityLabel={t("acct.delete.codeLabel")}
              style={[styles.input, code ? styles.code : styles.codePh, codeLocked && styles.off, { color: c.text, backgroundColor: c.inputBg, borderColor: c.glass.border }]}
            />
            <Pressable
              testID="acct-delete-resend"
              accessibilityRole="button"
              accessibilityState={{ disabled: cooldown > 0 || busy }}
              disabled={cooldown > 0 || busy}
              onPress={requestCode}
              style={styles.resend}
            >
              <Text style={[styles.resendT, { color: cooldown > 0 ? c.textMuted : c.text }]}>{cooldown > 0 ? t("acct.delete.resendIn", { s: cooldown }) : t("acct.delete.resend")}</Text>
            </Pressable>
          </>
        )}
        {delNote ? (
          <Note warn testID="acct-delete-note">
            {delNote}
          </Note>
        ) : null}
        <View style={styles.acts}>
          <Pressable testID="acct-delete-cancel" accessibilityRole="button" onPress={() => setDelOpen(false)} style={[glassStyle(c, size.iconBtn / 2), styles.btn]}>
            <Text style={[styles.btnT, { color: c.text }]}>{t("perm.keep")}</Text>
          </Pressable>
          {delStep === "word" ? (
            <Pressable
              testID="acct-delete-confirm"
              accessibilityRole="button"
              accessibilityState={{ disabled: !canAsk }}
              disabled={!canAsk}
              onPress={requestCode}
              style={[styles.btn, styles.main, { backgroundColor: canAsk ? c.bad.fg : c.btnOff.bg }]}
            >
              <Text style={[styles.btnT, { color: canAsk ? c.onAccent : c.btnOff.fg }]}>{busy ? t("acct.delete.sending") : t("acct.delete.sendCode")}</Text>
            </Pressable>
          ) : (
            <Pressable
              testID="acct-delete-final"
              accessibilityRole="button"
              accessibilityState={{ disabled: !canDelete }}
              disabled={!canDelete}
              onPress={doDelete}
              style={[styles.btn, styles.main, { backgroundColor: canDelete ? c.bad.fg : c.btnOff.bg }]}
            >
              <Text style={[styles.btnT, { color: canDelete ? c.onAccent : c.btnOff.fg }]}>{busy ? t("acct.delete.deleting") : t("acct.delete.ok")}</Text>
            </Pressable>
          )}
        </View>
      </Sheet>
    </AiryScreen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: spacing.page, paddingTop: 14 },
  hero: { alignItems: "center", marginTop: F.v(10), marginBottom: 6 },
  name: { fontSize: T.lt - 2, fontWeight: "700", marginTop: 10, lineHeight: 30 },
  sub: { fontSize: T.sub - 0.5, marginTop: 4, textAlign: "center" },
  label: { fontSize: T.cap, marginTop: F.v(26), marginBottom: 6, marginLeft: 2 },
  gap: { height: 4 },
  langBox: { marginTop: 10, marginBottom: 4 },
  langT: { fontSize: T.body, fontWeight: "700", marginBottom: 8, marginLeft: 4 },
  langRow: { flexDirection: "row", gap: 10 },
  langBtn: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  langBtnT: { fontSize: 17, fontWeight: "700" },
  acts: { flexDirection: "row", gap: 10, marginTop: spacing.lg },
  btn: { flex: 1, height: size.iconBtn + 2, borderRadius: (size.iconBtn + 2) / 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  main: { flex: 1.4 },
  btnT: { fontSize: T.sub + 0.5, fontWeight: "700" },
  foot: { fontSize: T.cap - 1, lineHeight: 18, marginTop: 10, textAlign: "center" },
  sh: { fontSize: T.h + 1, fontWeight: "700", lineHeight: 26 },
  sb: { fontSize: T.sub, lineHeight: 21, marginTop: 6, marginBottom: 6 },
  kind: { marginTop: 12, gap: 6 },
  kindT: { fontSize: T.cap, fontWeight: "600", marginTop: 6 },
  input: { height: 48, borderRadius: radii.segIn + 4, borderWidth: 1, paddingHorizontal: 14, fontSize: T.body, marginTop: 6 },
  code: { letterSpacing: 6, fontWeight: "700", textAlign: "center" },
  codePh: { textAlign: "center" },
  off: { opacity: 0.45 },
  hintT: { fontSize: T.cap, lineHeight: 18, marginTop: 8 },
  resend: { alignSelf: "flex-start", paddingVertical: spacing.xs, marginTop: 6 },
  resendT: { fontSize: T.sub, fontWeight: "700", textDecorationLine: "underline" },
});
