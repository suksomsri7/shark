// หน้าย่อย "ไฟล์แนบ" ของจอการ์ด (แบบ Files.png): รายการ · กำลังส่ง · ส่งไม่สำเร็จ · ปุ่ม + มุมล่างขวา
//   แผ่นเลือกที่มา/เมนูของไฟล์/ดูรูปเต็มจอ อยู่ใน itemSheets.tsx (ต้องวางนอก AiryScreen)
//   🔴 ที่อยู่ไฟล์เป็นลิงก์สาธารณะของที่เก็บไฟล์ ไม่มีและห้ามใส่โทเคน · โฮสต์อื่นนอกจากของเรา = ไม่โหลดรูปย่อ ไม่เปิด (`ourFile`)
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { shadow, useTheme } from "@/src/theme/index";
import { kbErrorText } from "./api";
import type { CardData, CardFile } from "./cardStore";
import type { Upload } from "./drafts";
import { whenText } from "./due";
import { canRetry, FILE_MAX_MB, FILES_PER_CARD, ourFile, sizeText } from "./files";
import { OpenWeb } from "./frame";
import { useKbT } from "./strings";
import { KbTopBar } from "./TopBar";
import { AddFab, LIST_PAD, PlainIconBtn } from "./ui";
import type { CardCtl } from "./useCard";

/** รูปย่อ · โหลดไม่ได้ (เช่น HEIC บน Android) = ไอคอนแทน */
function Thumb({ image, uri, children }: { image: boolean; uri: string | null; children?: ReactNode }) {
  const { c } = useTheme();
  const [bad, setBad] = useState<string | null>(null);
  return (
    <View style={[styles.thumb, { backgroundColor: c.chip.bg }]}>
      {children ?? (image && uri && bad !== uri ? <Image source={{ uri }} resizeMethod="resize" onError={() => setBad(uri)} accessibilityIgnoresInvertColors style={styles.img} /> : <Icon name={image ? "image" : "file"} size={22} />)}
    </View>
  );
}

export function Files({ ctl, data, wide }: { ctl: CardCtl; data: CardData; wide: boolean }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  /** ไฟล์ที่เพิ่งแตะแล้วเปิดไม่ได้ · web = ไม่ใช่ที่อยู่ของเรา ⇒ มีทางไปหน้าเว็บ */
  const [bad, setBad] = useState<{ id: string; web: boolean } | null>(null);
  const { can, card, uploads } = data;
  const open = (f: CardFile) => {
    setBad(null);
    if (!ourFile(f.url)) return setBad({ id: f.id, web: true });
    if (f.image) return ctl.showPhoto(f.id);
    Linking.openURL(f.url).catch(() => setBad({ id: f.id, web: false })); // เปิดด้วยแอปที่เครื่องมี — ไม่เรียก op
  };
  const line = (i: number) => (i > 0 ? { borderTopWidth: 1, borderTopColor: c.divider } : null);
  const type = (f: { image: boolean }) => t(f.image ? "fileImage" : "fileDoc");
  return (
    <>
      <KbTopBar screen="files" title={t("files")} wide={wide} onBack={() => ctl.setPane("card")} />
      <ScrollView testID="kanban.files.list" style={styles.fill} contentContainerStyle={[wide ? styles.pageWide : styles.page, can.attach && { paddingBottom: LIST_PAD }]} showsVerticalScrollIndicator={false}>
        {card.files.length || uploads.length ? (
          <View style={[styles.list, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
            {card.files.map((f, i) => {
              const sub = [type(f), f.bytes === undefined ? "" : sizeText(f.bytes), f.by, whenText(f.at, data.now, lang, false)].filter(Boolean).join(" · ");
              return (
                <View key={f.id} style={[styles.row, line(i)]}>
                  <Pressable testID={`kanban.files.open.${f.id}`} onPress={() => open(f)} accessibilityRole="button" accessibilityLabel={`${f.name} ${sub}`} accessibilityHint={t("fileOpen")} style={styles.open}>
                    <Thumb image={f.image} uri={ourFile(f.url) ? f.url : null} />
                    <View style={styles.mid}>
                      <Text style={[styles.t, { color: c.text }]} numberOfLines={1} ellipsizeMode="middle">
                        {f.name}
                      </Text>
                      <Text style={[bad?.id === f.id ? styles.no : styles.s, { color: bad?.id === f.id ? c.status.fail : c.textDim }]} numberOfLines={2}>
                        {bad?.id === f.id ? t(bad.web ? "fileWebOnly" : "cannotOpenFile") : sub}
                      </Text>
                    </View>
                    {f.cover ? (
                      <View style={[styles.cover, { backgroundColor: c.chip.bg }]}>
                        <Text style={[styles.coverT, { color: c.text }]}>{t("cover")}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                  {can.dropFile ? <PlainIconBtn testID={`kanban.files.menu.${f.id}`} icon="more-horizontal" label={t("fileMenu", { name: f.name })} onPress={() => ctl.openSheet("file", f.id)} /> : null}
                </View>
              );
            })}
            {uploads.map((u, i) => (
              <UploadRow key={u.id} ctl={ctl} up={u} retry={can.attach && canRetry(u.error)} line={line(card.files.length + i)} />
            ))}
          </View>
        ) : (
          <Text testID="kanban.files.empty" style={[styles.empty, { color: c.textDim }]}>
            {t("noFiles")}
          </Text>
        )}
        {bad?.web ? (
          <View style={styles.web}>
            <OpenWeb screen="files" sys={ctl.systemId} />
          </View>
        ) : null}
        {card.files.length || can.attach ? (
          <Text style={[styles.note, { color: c.textDim }]}>{[card.files.length ? t(can.dropFile ? "filesNoteDrop" : "filesNote") : "", can.attach ? t("filesLimit", { mb: FILE_MAX_MB, max: FILES_PER_CARD }) : ""].filter(Boolean).join("\n")}</Text>
        ) : null}
      </ScrollView>
      {/* แผ่นเลือกที่มา → op: attachments.create */}
      {can.attach && !ctl.sheet ? <AddFab testID="kanban.files.add" label={t("attach")} wide={wide} onPress={() => ctl.openSheet("attach")} /> : null}
    </>
  );
}

/** ไฟล์ที่ยังไม่ถึงเซิร์ฟเวอร์: กำลังส่ง = วงหมุน · ล้ม = แดง + ลองอีกครั้ง (ไฟล์เดิม) + กากบาท */
function UploadRow({ ctl, up, retry, line }: { ctl: CardCtl; up: Upload; retry: boolean; line: object | null }) {
  const { c } = useTheme();
  const t = useKbT();
  const { file, busy } = up;
  return (
    <View testID={`kanban.files.${busy ? "uploading" : "failed"}`} style={[styles.row, line]}>
      <View style={styles.open}>
        <Thumb image={file.type.startsWith("image/")} uri={file.uri}>
          {busy ? <ActivityIndicator color={c.text} /> : undefined}
        </Thumb>
        <View style={styles.mid}>
          <Text style={[styles.t, { color: c.text }]} numberOfLines={1} ellipsizeMode="middle">
            {file.name}
          </Text>
          <Text accessibilityLiveRegion="polite" style={[busy ? styles.s : styles.no, { color: busy ? c.textDim : c.status.fail }]}>
            {busy ? t("uploading") : t("uploadFail", { why: kbErrorText(up.error) })}
          </Text>
          {!busy && retry ? (
            <Pressable testID="kanban.files.retry" onPress={() => ctl.store?.retryFile(up.id)} accessibilityRole="button" accessibilityLabel={`${t("tryAgain")} ${file.name}`} style={styles.again}>
              <Text style={[styles.againT, { color: c.text }]}>{t("tryAgain")}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {busy ? null : <PlainIconBtn testID="kanban.files.forget" icon="x" label={t("uploadDrop")} onPress={() => ctl.store?.forgetFile(up.id)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  pageWide: { paddingHorizontal: 28, paddingTop: 8, paddingBottom: 24 },
  list: { borderRadius: 20 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 62, paddingRight: 8 },
  open: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, paddingLeft: 16, paddingRight: 6 },
  mid: { flex: 1, minWidth: 0 },
  thumb: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  img: { width: 44, height: 44 },
  t: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  s: { fontSize: 14, lineHeight: 20 },
  no: { fontSize: 16, lineHeight: 22 },
  cover: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  coverT: { fontSize: 13, lineHeight: 18, fontWeight: "600", paddingTop: 3, marginTop: -3 },
  again: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingRight: 16 },
  againT: { fontSize: 16, lineHeight: 22, fontWeight: "700", textDecorationLine: "underline" },
  web: { paddingTop: 14 },
  empty: { fontSize: 16, lineHeight: 22, textAlign: "center", paddingTop: 28 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 14 },
});
