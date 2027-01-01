// ตั้งค่า → ธีมสี (22 ธ.ค. 2026 · ภาพร่าง /root/mockups/lekaa-rail rail4 + rail5)
//   คลังธีมของฉัน: ปัดซ้าย–ขวาเลือกธีม (ใบแรก = "ขาวดำ" ค่าเริ่มต้น ลบ/แก้ไม่ได้) → ใช้เป็นธีมหลัก · แก้ไข · ทำสำเนา · ลบ · สร้างใหม่
//   ธีมแยกตามระบบ: เปิดสวิตช์แล้วแต่ละระบบ (ช่องของแถบบน) เลือกธีมจากคลัง หรือ "ตามธีมหลัก"
//   ที่เก็บ = src/lib/custom-theme-store · ชุดสี/การคำนวณอยู่ src/theme/custom.ts · ผูกกับบัญชี (เซิร์ฟเวอร์เก็บ User.prefs.appTheme)
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useRouter } from "expo-router";
import { Text } from "@/src/components/ui/text";
import { AiryScreen, Icon, Segment, Sheet } from "@/src/components/airy";
import { THEME_MODES, setThemeMode, useThemeMode, type ThemeMode } from "@/src/lib/theme-store";
import { SettingRow, SettingsTop, Toggle } from "@/src/components/secretary/SettingRow";
import { useNavTiles } from "@/src/components/secretary/navSystems";
import { ThemeMini } from "@/src/components/theme/ThemeMini";
import { canAddTheme, deleteTheme, setMainTheme, setPerSystem, setSystemTheme, themeById, useThemeState } from "@/src/lib/custom-theme-store";
import { useT, type I18nKey } from "@/src/i18n";
import { MONO_ID, MONO_THEME, type CustomTheme } from "@/src/theme/custom";
import { glassStyle, themePalette, useTheme } from "@/src/theme/index";
import { radii, size, spacing, type as T } from "@/src/theme/tokens";

const MODE_LABEL: Record<ThemeMode, I18nKey> = { system: "acct.theme.system", light: "acct.theme.light", dark: "acct.theme.dark" };
const CARD_W = 170;
const CARD_GAP = 16;

export default function ThemeSettingsScreen() {
  const { c, scheme } = useTheme();
  const t = useT();
  const router = useRouter();
  const st = useThemeState();
  const mode = useThemeMode();
  const { tiles } = useNavTiles();
  const all: CustomTheme[] = [MONO_THEME, ...st.themes];
  const nameOf = (th: CustomTheme) => (th.id === MONO_ID ? t("theme.mono") : th.name || t("theme.untitled"));
  const [at, setAt] = useState(() => Math.max(0, all.findIndex((x) => x.id === st.mainId)));
  const cur = all[Math.min(at, all.length - 1)] ?? MONO_THEME;
  const scroll = useRef<ScrollView>(null);
  const [boxW, setBoxW] = useState(0);
  const [picking, setPicking] = useState<{ key: string; label: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  const step = CARD_W + CARD_GAP;
  const side = Math.max(spacing.page, (boxW - CARD_W) / 2);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x; // อ่านทันที
    const i = Math.max(0, Math.min(all.length - 1, Math.round(x / step)));
    if (i !== at) setAt(i);
  };
  // รู้ความกว้างแล้ว (ขอบซ้ายขวาเปลี่ยน) ⇒ จัดการ์ดที่เลือกให้อยู่กลางอีกครั้ง
  useEffect(() => {
    if (boxW > 0) scroll.current?.scrollTo({ x: at * step, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxW]);
  const go = (i: number) => {
    setAt(i);
    scroll.current?.scrollTo({ x: i * step, animated: true });
  };
  const edit = (id: string | null, from?: string) => router.push(`/secretary/settings/theme-edit?${id ? `id=${encodeURIComponent(id)}` : `from=${encodeURIComponent(from ?? MONO_ID)}`}`);
  const using = cur.id === st.mainId;
  const canAdd = canAddTheme(st);

  return (
    <AiryScreen testID="theme-settings">
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <View style={styles.pad}>
          <SettingsTop testID="theme-top" title={t("theme.title")} />
          {/* 22 ธ.ค. (เจ้าของสั่ง): โหมด สว่าง/มืด/ตามระบบ ย้ายมาจากหน้าบัญชีของฉัน */}
          <Text style={[styles.label, { color: c.textDim }]}>{t("theme.mode")}</Text>
          <Segment testID="theme-mode" value={mode} onChange={(k) => void setThemeMode(k as ThemeMode)} options={THEME_MODES.map((m) => ({ key: m, label: t(MODE_LABEL[m]) }))} />
          <Text style={[styles.label, { color: c.textDim }]}>{t("theme.gallery")}</Text>
          <Text style={[styles.hint, { color: c.textMuted }]}>{t("theme.swipe")}</Text>
        </View>

        <View
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width; // อ่านทันที
            setBoxW(w);
          }}
        >
          <ScrollView
            ref={scroll}
            testID="theme-gallery"
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={step}
            decelerationRate="fast"
            scrollEventThrottle={32}
            onScroll={onScroll}
            contentOffset={{ x: at * step, y: 0 }}
            contentContainerStyle={{ paddingHorizontal: side, gap: CARD_GAP, paddingVertical: 14 }}
          >
            {all.map((th, i) => (
              <Pressable key={th.id} testID={`theme-card-${th.id}`} accessibilityRole="button" accessibilityLabel={nameOf(th)} onPress={() => go(i)} style={{ opacity: i === at ? 1 : 0.55 }}>
                <ThemeMini theme={th} width={CARD_W} selected={i === at} />
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={styles.pad}>
          <Text testID="theme-name" style={[styles.name, { color: c.text }]}>
            {nameOf(cur)}
          </Text>
          <Text style={[styles.state, { color: using ? c.accent : c.textMuted }]}>{using ? t("theme.inUse") : cur.id === MONO_ID ? t("theme.default") : t("theme.mine")}</Text>
          <View style={styles.dots}>
            {all.map((th, i) => (
              <View key={th.id} style={[styles.dot, { backgroundColor: i === at ? c.text : c.divider }]} />
            ))}
          </View>

          <View style={styles.acts}>
            <Pressable
              testID="theme-edit"
              accessibilityRole="button"
              onPress={() => (cur.id === MONO_ID ? edit(null, MONO_ID) : edit(cur.id))}
              disabled={cur.id === MONO_ID && !canAdd}
              style={[glassStyle(c, size.iconBtn / 2), styles.btn]}
            >
              <Text style={[styles.btnT, { color: c.text }]}>{cur.id === MONO_ID ? t("theme.copy") : t("theme.edit")}</Text>
            </Pressable>
            <Pressable testID="theme-use" accessibilityRole="button" disabled={using} onPress={() => setMainTheme(cur.id)} style={[styles.btn, styles.main, { backgroundColor: using ? c.btnOff.bg : themePalette(scheme, cur).accent }]}>
              <Text style={[styles.btnT, { color: using ? c.btnOff.fg : themePalette(scheme, cur).onAccent }]}>{using ? t("theme.inUseBtn") : t("theme.use")}</Text>
            </Pressable>
          </View>

          <View style={styles.list}>
            {canAdd ? <SettingRow testID="theme-new" icon="plus" title={t("theme.new")} onPress={() => edit(null, MONO_ID)} /> : null}
            {canAdd && cur.id !== MONO_ID ? <SettingRow testID="theme-dup" icon="copy" title={t("theme.dup")} onPress={() => edit(null, cur.id)} /> : null}
            {cur.id !== MONO_ID ? <SettingRow testID="theme-del" icon="trash-2" danger title={t("theme.del")} onPress={() => setConfirmDel(true)} /> : null}
          </View>

          <View style={styles.sysHead}>
            <View style={styles.flex}>
              <Text style={[styles.h2, { color: c.text }]}>{t("theme.perSystem")}</Text>
              <Text style={[styles.sub, { color: c.textMuted }]}>{t("theme.perSystem.sub")}</Text>
            </View>
            <Toggle testID="theme-per-system" value={st.perSystem} label={t("theme.perSystem")} onChange={setPerSystem} />
          </View>
          {st.perSystem ? (
            <View style={styles.list}>
              {tiles.filter((x) => x.code !== "APPROVALS").map((x) => {
                const id = st.bySystem[x.key];
                const th = id ? themeById(st, id) : null;
                return (
                  <Pressable key={x.key} testID={`theme-sys-${x.key}`} accessibilityRole="button" onPress={() => setPicking({ key: x.key, label: x.label })} style={[glassStyle(c, radii.sugg), styles.sysRow]}>
                    <Icon name={x.icon} size={20} color={x.fg} />
                    <Text style={[styles.sysName, { color: c.text }]} numberOfLines={1}>
                      {x.label}
                    </Text>
                    {th ? <View style={[styles.sw, { backgroundColor: themePalette(scheme, th).accent }]} /> : null}
                    <Text style={[styles.sysVal, { color: th ? c.text : c.textMuted }]} numberOfLines={1}>
                      {th ? nameOf(th) : t("theme.followMain")}
                    </Text>
                    <Icon name="chevron-right" size={16} color={c.iconDim} />
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <Sheet visible={!!picking} onClose={() => setPicking(null)} testID="theme-pick-sheet" top={220}>
        <Text style={[styles.h2, { color: c.text }]}>{t("theme.pickFor", { name: picking?.label ?? "" })}</Text>
        <ScrollView style={styles.pickList} showsVerticalScrollIndicator={false}>
          {[null, ...all].map((th) => {
            const on = picking ? (st.bySystem[picking.key] ?? null) === (th?.id ?? null) : false;
            return (
              <Pressable
                key={th?.id ?? "main"}
                testID={`theme-pick-${th?.id ?? "main"}`}
                accessibilityRole="button"
                onPress={() => {
                  if (picking) setSystemTheme(picking.key, th?.id ?? null);
                  setPicking(null);
                }}
                style={[styles.pickRow, { borderBottomColor: c.divider }]}
              >
                <View style={[styles.sw, styles.swBig, th ? { backgroundColor: themePalette(scheme, th).accent } : { borderWidth: 1.5, borderStyle: "dashed", borderColor: c.iconDim }]} />
                <Text style={[styles.pickT, { color: c.text }]}>{th ? nameOf(th) : t("theme.followMain")}</Text>
                {on ? <Icon name="check" size={18} color={c.accent} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>

      <Sheet visible={confirmDel} onClose={() => setConfirmDel(false)} testID="theme-del-sheet" top={480}>
        <Text style={[styles.h2, { color: c.text }]}>{t("theme.del.title", { name: nameOf(cur) })}</Text>
        <View style={styles.acts}>
          <Pressable testID="theme-del-no" accessibilityRole="button" onPress={() => setConfirmDel(false)} style={[glassStyle(c, size.iconBtn / 2), styles.btn]}>
            <Text style={[styles.btnT, { color: c.text }]}>{t("theme.cancel")}</Text>
          </Pressable>
          <Pressable
            testID="theme-del-ok"
            accessibilityRole="button"
            onPress={() => {
              deleteTheme(cur.id);
              setConfirmDel(false);
              go(0);
            }}
            style={[styles.btn, styles.main, { backgroundColor: c.danger.bg }]}
          >
            <Text style={[styles.btnT, { color: c.danger.fg }]}>{t("theme.del.ok")}</Text>
          </Pressable>
        </View>
      </Sheet>
    </AiryScreen>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 14, paddingBottom: spacing.xxl },
  pad: { paddingHorizontal: spacing.page },
  flex: { flex: 1, minWidth: 0 },
  label: { fontSize: T.cap, marginTop: spacing.lg, marginBottom: 6, marginLeft: 2 },
  hint: { fontSize: T.cap, textAlign: "center", marginTop: 2 },
  name: { fontSize: T.h + 3, fontWeight: "700", textAlign: "center" },
  state: { fontSize: T.cap, fontWeight: "600", textAlign: "center", marginTop: 2 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 7, marginTop: 12, flexWrap: "wrap" },
  dot: { width: 7, height: 7, borderRadius: 4 },
  acts: { flexDirection: "row", gap: 10, marginTop: spacing.lg },
  btn: { flex: 1, height: size.iconBtn, borderRadius: size.iconBtn / 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  main: { flex: 1.6 },
  btnT: { fontSize: T.sub + 1, fontWeight: "700" },
  list: { marginTop: spacing.lg },
  sysHead: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: spacing.xl },
  h2: { fontSize: T.h, fontWeight: "700", lineHeight: 24 },
  sub: { fontSize: T.cap, lineHeight: 18, marginTop: 2 },
  sysRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 13, paddingHorizontal: 14, marginTop: 8 },
  sysName: { flex: 1, minWidth: 0, fontSize: T.sub + 1, fontWeight: "600" },
  sysVal: { fontSize: T.cap + 0.5, maxWidth: 130 },
  sw: { width: 12, height: 12, borderRadius: 6 },
  swBig: { width: 22, height: 22, borderRadius: 11 },
  pickList: { marginTop: 10, maxHeight: 380 },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  pickT: { flex: 1, fontSize: T.sub + 1, fontWeight: "600" },
});
