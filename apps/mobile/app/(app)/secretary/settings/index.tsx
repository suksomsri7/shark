// ตั้งค่า — หน้าเดียวของแอป (22 ธ.ค. 2026 · เจ้าของสั่งรวม ⚙ ของราง กับ ⚙ ในรายการกิจการ)
//   ทางเข้า: จอกว้าง = ⚙ ล่างสุดของราง · โทรศัพท์ = แถบล่าง ⋯ → ตั้งค่า หรือไอคอนกิจการ → "ตั้งค่า"
//   ของฉัน: บัญชีของฉัน · ธีมสี (เหมือนกันทุกกิจการ)
//   กิจการที่ใช้อยู่ (ชื่อ + ลูกศร = สลับกิจการ): OWNER/MANAGER = จอตั้งค่ากิจการทั้งชุด (business/[tenantId]/settings ฝัง) · STAFF = บันทึกการกระทำ
//   ตั้งค่ากิจการอื่น = สลับไปกิจการนั้นก่อน (กันแก้ผิดร้าน)
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Text } from "@/src/components/ui/text";
import { AiryScreen, SectionLabel } from "@/src/components/airy";
import { useWideScreen } from "@/src/components/ui/page";
import { PhoneHead } from "@/src/components/secretary/PhoneHead";
import { SecTopBar, TenantTitle } from "@/src/components/secretary/SecTopBar";
import { SettingRow } from "@/src/components/secretary/SettingRow";
import { BIZ_SETTING_ROLES } from "@/src/api/secretary";
import { useAuth } from "@/src/lib/auth-context";
import { useOwnAi } from "@/src/lib/own-ai";
import { useT } from "@/src/i18n";
import { F, useTheme } from "@/src/theme/index";
import { spacing, type as T } from "@/src/theme/tokens";
import BusinessSettingsScreen from "../../business/[tenantId]/settings";

export default function SecretarySettingsScreen() {
  const { c } = useTheme();
  const wide = useWideScreen();
  const shell = !useOwnAi() && !wide; // โครงจอใหม่ของโทรศัพท์ (แถบล่าง + หัวจอ) · เปิด AI ของเรา = จอแบบเดิม
  const t = useT();
  const ownAi = useOwnAi();
  const router = useRouter();
  const { tenants, activeTenantId } = useAuth();
  const role = tenants.find((x) => x.tenantId === activeTenantId)?.role;
  const admin = !!activeTenantId && !!role && BIZ_SETTING_ROLES.includes(role);

  const topBar = <SecTopBar zone="secretary" center="none" />;
  const header = (
    <>
      {wide || shell ? null : topBar}
      {shell ? (
        <PhoneHead testID="sec-settings-title" title={t("sec.title.settings")} />
      ) : (
        <Text testID="sec-settings-title" style={[styles.h, !wide && styles.hPhone, { color: c.text }]}>
          {t("sec.title.settings")}
        </Text>
      )}
      <SectionLabel testID="sec-settings-me">{t("sec.set.group.me")}</SectionLabel>
      {/* 22 ธ.ค.: แถว "เลขาของฉัน" (/secretary/settings/secretary) เจ้าของสั่งเอาออกก่อน — หน้ายังเข้าได้จาก บัญชีของฉัน → ภาษา */}
      <SettingRow testID="sec-settings-row-account" icon="user-check" title={t("sec.title.settingsAccount")} sub={t("sec.set.row.account")} onPress={() => router.push("/secretary/settings/account")} />
      <SettingRow testID="sec-settings-row-theme" icon="droplet" title={t("theme.title")} sub={t("theme.row.sub")} onPress={() => router.push("/secretary/settings/theme")} />
      {/* ใบ H3: AI ของเราปิด ⇒ ศูนย์ช่วยเหลือมีทางเข้าที่นี่ (ปุ่ม ? บนแถบยังซ่อน) */}
      {ownAi ? null : <SettingRow testID="sec-settings-row-help" icon="help-circle" title={t("ownai.help.title")} sub={t("ownai.help.sub")} onPress={() => router.push("/secretary/help")} />}
      <SectionLabel testID="sec-settings-biz">{t("sec.set.group.biz")}</SectionLabel>
      <View style={styles.tenant}>
        <TenantTitle big testID="sec-settings-tenant" />
      </View>
    </>
  );

  if (admin) {
    return <BusinessSettingsScreen key={activeTenantId} embed={{ tenantId: activeTenantId, header, topBar: wide ? topBar : undefined, navBar: shell ? topBar : undefined, testID: "sec-settings" }} />;
  }
  return (
    <AiryScreen testID="sec-settings" topBar={wide ? topBar : undefined} navBar={shell ? topBar : undefined}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        {header}
        <SettingRow testID="sec-settings-row-log" icon="list" title={ownAi ? t("sec.title.settingsLog") : t("ownai.set.log")} sub={ownAi ? t("sec.set.row.log") : t("ownai.set.row.log")} onPress={() => router.push("/secretary/settings/log")} />
      </ScrollView>
    </AiryScreen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: spacing.page, paddingTop: 14, paddingBottom: spacing.xxl },
  tenant: { alignItems: "flex-start" },
  h: { fontSize: T.title, fontWeight: "700", letterSpacing: -0.8, lineHeight: 42, marginTop: F.v(10) },
  hPhone: { marginTop: 18 }, // ใต้แถบไอคอนบนของโทรศัพท์ (เปิด AI ของเรา)
});
