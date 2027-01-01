// แก้ไข/สร้างธีม (22 ธ.ค. 2026 · ภาพร่าง rail4 จอ 2–3) — ตัวอย่างสดด้านบน · หน้า: สีหลัก / พื้นหลัง / ชื่อ
//   ?id=<ธีมที่แก้> หรือ ?from=<ธีมต้นแบบ> (สร้างใหม่/ทำสำเนา) · บันทึก = เก็บเข้าคลัง (ยังไม่เปลี่ยนธีมที่ใช้อยู่ เว้นแต่แก้ธีมที่ใช้อยู่)
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Text } from "@/src/components/ui/text";
import { AiryScreen, Segment } from "@/src/components/airy";
import { SettingsTop } from "@/src/components/secretary/SettingRow";
import { ThemeMini } from "@/src/components/theme/ThemeMini";
import { getThemeState, newThemeId, saveTheme, themeById } from "@/src/lib/custom-theme-store";
import { useT, type I18nKey } from "@/src/i18n";
import { ACCENTS, MONO_ID, SHADE_STEPS, TONES, TONE_KEYS, onColor, shade, type CustomTheme, type ToneKey } from "@/src/theme/custom";
import { glassStyle, useTheme } from "@/src/theme/index";
import { radii, size, spacing, type as T } from "@/src/theme/tokens";

type Page = "color" | "tone" | "name";
const PAGES: readonly Page[] = ["color", "tone", "name"];
const PAGE_LABEL: Record<Page, I18nKey> = { color: "theme.page.color", tone: "theme.page.tone", name: "theme.page.name" };
const SW = 44;

export default function ThemeEditScreen() {
  const { c } = useTheme();
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; from?: string }>();
  const editId = typeof params.id === "string" && params.id !== MONO_ID ? params.id : null;
  const [src] = useState(() => themeById(getThemeState(), editId ?? (typeof params.from === "string" ? params.from : MONO_ID)));
  const [base, setBase] = useState(src.accent);
  const [step, setStep] = useState(0);
  const [tone, setTone] = useState<ToneKey>(src.tone);
  const [name, setName] = useState(editId ? src.name : "");
  const [page, setPage] = useState<Page>("color");

  const accent = shade(base, step);
  const draft: CustomTheme = { id: editId ?? "draft", name, accent, tone };
  const picked = ACCENTS.find((x) => x.hex.toLowerCase() === base.toLowerCase());
  const back = () => (router.canGoBack() ? router.back() : router.replace("/secretary/settings/theme"));
  const save = () => {
    const label = name.trim().slice(0, 24) || (picked ? t(`theme.color.${picked.key}` as I18nKey) : t("theme.untitled"));
    saveTheme({ id: editId ?? newThemeId(), name: label, accent, tone });
    back();
  };

  return (
    <AiryScreen testID="theme-edit-screen">
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.pad}>
          <SettingsTop testID="theme-edit-top" title={t(editId ? "theme.editTitle" : "theme.newTitle")} />
        </View>
        <View style={styles.preview}>
          <ThemeMini testID="theme-preview" theme={draft} width={200} selected />
        </View>
        <View style={styles.pad}>
          <Segment testID="theme-page" value={page} onChange={(k) => setPage(k as Page)} options={PAGES.map((p) => ({ key: p, label: t(PAGE_LABEL[p]) }))} />
        </View>

        {page === "color" ? (
          <>
            <Text style={[styles.cname, { color: c.text }]}>{picked ? t(`theme.color.${picked.key}` as I18nKey) : t("theme.color.custom")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} testID="theme-colors">
              {ACCENTS.map((x) => {
                const on = picked?.key === x.key;
                return (
                  <Pressable
                    key={x.key}
                    testID={`theme-color-${x.key}`}
                    accessibilityRole="button"
                    accessibilityLabel={t(`theme.color.${x.key}` as I18nKey)}
                    onPress={() => {
                      setBase(x.hex);
                      setStep(0);
                    }}
                    style={[styles.ring, { borderColor: on ? x.hex : "transparent" }]}
                  >
                    <View style={[styles.swatch, { backgroundColor: x.hex }]} />
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={[styles.pad, styles.shadeRow]}>
              <Text style={[styles.shadeT, { color: c.textMuted }]}>{t("theme.light")}</Text>
              <View style={styles.shades}>
                {SHADE_STEPS.map((s) => {
                  const col = shade(base, s);
                  return (
                    <Pressable key={s} testID={`theme-shade-${s}`} accessibilityRole="button" onPress={() => setStep(s)} style={[styles.shade, { backgroundColor: col, borderColor: s === step ? c.text : "transparent" }]}>
                      {s === step ? <View style={[styles.shadeDot, { backgroundColor: onColor(col) }]} /> : null}
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[styles.shadeT, { color: c.textMuted }]}>{t("theme.deep")}</Text>
            </View>
          </>
        ) : null}

        {page === "tone" ? (
          <View style={[styles.pad, styles.tones]}>
            {TONE_KEYS.map((k) => (
              <Pressable key={k} testID={`theme-tone-${k}`} accessibilityRole="button" onPress={() => setTone(k)} style={styles.toneCell}>
                <View style={[styles.toneBox, { backgroundColor: TONES[k].base, borderColor: k === tone ? accent : c.divider, borderWidth: k === tone ? 2.5 : 1 }]}>
                  <View style={[styles.toneSheet, { backgroundColor: TONES[k].sheet }]} />
                </View>
                <Text style={[styles.toneT, { color: k === tone ? c.text : c.textMuted }]}>{t(`theme.tone.${k}` as I18nKey)}</Text>
              </Pressable>
            ))}
            <Text style={[styles.note, { color: c.textMuted }]}>{t("theme.tone.note")}</Text>
          </View>
        ) : null}

        {page === "name" ? (
          <View style={styles.pad}>
            <View style={[glassStyle(c, radii.input), styles.input]}>
              <TextInput testID="theme-name-input" value={name} onChangeText={setName} maxLength={24} placeholder={t("theme.name.ph")} placeholderTextColor={c.placeholder} style={[styles.inputT, { color: c.text }]} />
            </View>
          </View>
        ) : null}

        <View style={[styles.pad, styles.acts]}>
          <Pressable testID="theme-edit-cancel" accessibilityRole="button" onPress={back} style={[glassStyle(c, size.iconBtn / 2), styles.btn]}>
            <Text style={[styles.btnT, { color: c.text }]}>{t("theme.cancel")}</Text>
          </Pressable>
          <Pressable testID="theme-edit-save" accessibilityRole="button" onPress={save} style={[styles.btn, styles.main, { backgroundColor: accent }]}>
            <Text style={[styles.btnT, { color: onColor(accent) }]}>{t("theme.save")}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </AiryScreen>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 14, paddingBottom: spacing.xxl },
  pad: { paddingHorizontal: spacing.page },
  preview: { alignItems: "center", marginTop: 10, marginBottom: spacing.lg },
  cname: { fontSize: T.h, fontWeight: "700", textAlign: "center", marginTop: spacing.lg },
  strip: { paddingHorizontal: spacing.page, gap: 8, paddingVertical: 12 },
  ring: { width: SW + 10, height: SW + 10, borderRadius: (SW + 10) / 2, borderWidth: 2.5, alignItems: "center", justifyContent: "center" },
  swatch: { width: SW, height: SW, borderRadius: SW / 2 },
  shadeRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  shadeT: { fontSize: T.cap },
  shades: { flex: 1, flexDirection: "row", gap: 6 },
  shade: { flex: 1, height: 34, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  shadeDot: { width: 8, height: 8, borderRadius: 4 },
  tones: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: spacing.lg },
  toneCell: { width: "47%", alignItems: "center" },
  toneBox: { width: "100%", height: 70, borderRadius: 16, paddingTop: 12, paddingHorizontal: 12, overflow: "hidden" },
  toneSheet: { flex: 1, borderTopLeftRadius: 10, borderTopRightRadius: 10 },
  toneT: { fontSize: T.cap, fontWeight: "600", marginTop: 6 },
  note: { width: "100%", fontSize: T.cap, lineHeight: 18, textAlign: "center", marginTop: 4 },
  input: { height: size.inputH, paddingHorizontal: 16, justifyContent: "center", marginTop: spacing.lg },
  inputT: { fontSize: T.sub + 1, paddingVertical: 0, outlineWidth: 0 },
  acts: { flexDirection: "row", gap: 10, marginTop: spacing.xl },
  btn: { flex: 1, height: size.iconBtn, borderRadius: size.iconBtn / 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  main: { flex: 1.6 },
  btnT: { fontSize: T.sub + 1, fontWeight: "700" },
});
