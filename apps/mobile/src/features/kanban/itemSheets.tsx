// แผ่นของชิ้นเดียวบนการ์ด (K7f · วางนอก AiryScreen): เมนู/ถามลบความเห็น · เมนู/ถามลบไฟล์ · แนบจากไหน (Files.png) · ดูรูปเต็มจอ
//   🔴 ลบความเห็นและลบไฟล์ไม่มีคำสั่งกู้คืนทั้งสองรุ่นของเซิร์ฟเวอร์ ⇒ ถามก่อนเสมอ ปุ่มเด่น = ยังไม่ลบ · ไม่มีแถบย้อนกลับ
import { useCallback, useRef, useState } from "react";
import { BackHandler, Image, Linking, Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, Loading } from "@/src/components/airy";
import { useLekaaSuppress } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { Ask } from "./boardSheets";
import { H2 } from "./cardSheets";
import type { CardData, CardFile } from "./cardStore";
import { pickFiles, type PickFrom } from "./filePick";
import { ourFile } from "./files";
import { commentParts } from "./richtext";
import { useKbT, type KbKey } from "./strings";
import { CtaButton, KbSheet, Opt } from "./ui";
import type { CardCtl } from "./useCard";

export function ItemSheets({ ctl, data }: { ctl: CardCtl; data: CardData }) {
  const { sheet, target } = ctl;
  const close = () => ctl.openSheet(null);
  const file = data.card.files.find((x) => x.id === target);
  const photo = data.card.files.find((x) => x.id === ctl.photo);
  return (
    <>
      <KbSheet visible={sheet === "comment"} onClose={close} testID="kanban.comment.sheet">
        <CommentMenu key={target} ctl={ctl} data={data} onClose={close} />
      </KbSheet>
      <KbSheet visible={sheet === "file" && !!file} onClose={close} testID="kanban.file.sheet">
        {file ? <FileMenu key={target} ctl={ctl} file={file} onClose={close} /> : null}
      </KbSheet>
      <KbSheet visible={sheet === "attach"} onClose={close} testID="kanban.attach.sheet">
        <AttachFrom ctl={ctl} onClose={close} />
      </KbSheet>
      {photo && ourFile(photo.url) ? <Photo key={photo.id} file={photo} onClose={() => ctl.showPhoto(null)} /> : null}
    </>
  );
}

function CommentMenu({ ctl, data, onClose }: { ctl: CardCtl; data: CardData; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const [ask, setAsk] = useState(false);
  const row = data.card.comments.find((x) => x.id === ctl.target);
  if (!row?.may) return null;
  const { edit, drop } = row.may;
  if (ask && drop) {
    // op: comments.delete
    return (
      <Ask
        danger
        keep
        title={t("commentAsk")}
        note={t("commentAskNote")}
        yes={t("commentDropYes")}
        no={t("fileKeep")}
        onBack={onClose}
        onYes={() => {
          onClose();
          ctl.dropComment(row.id);
        }}
      />
    );
  }
  return (
    <>
      <H2>{t("commentWhat")}</H2>
      <Text style={[styles.quote, { color: c.textDim }]} numberOfLines={2}>
        {commentParts(row.body)
          .map((p) => p.text)
          .join("")}
      </Text>
      {edit ? (
        // op: comments.update เมื่อกดส่ง
        <Opt
          testID="kanban.comment.edit"
          first
          title={t("commentEdit")}
          onPress={() => {
            onClose();
            ctl.editComment(row.id);
          }}
        />
      ) : null}
      {drop ? <Opt testID="kanban.comment.drop" first={!edit} title={t("commentDrop")} onPress={() => setAsk(true)} /> : null}
    </>
  );
}

function FileMenu({ ctl, file, onClose }: { ctl: CardCtl; file: CardFile; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const [ask, setAsk] = useState(false);
  if (ask) {
    // op: attachments.delete
    return (
      <Ask
        danger
        keep
        title={t("fileAsk")}
        note={t("fileAskNote", { name: file.name })}
        yes={t("fileDrop")}
        no={t("fileKeep")}
        onBack={onClose}
        onYes={() => {
          onClose();
          ctl.store?.dropFile(file.id);
        }}
      />
    );
  }
  return (
    <>
      <H2>{t("fileWhat")}</H2>
      <Text style={[styles.quote, { color: c.textDim }]} numberOfLines={2}>
        {file.name}
      </Text>
      <Opt testID="kanban.file.drop" first title={t("fileDrop")} onPress={() => setAsk(true)} />
    </>
  );
}

const FROM: { from: PickFrom; label: KbKey }[] = [
  { from: "camera", label: "fromCamera" },
  { from: "library", label: "fromLibrary" },
  { from: "file", label: "fromFile" },
];
/** แผ่นค้างไว้ระหว่างตัวเลือกของเครื่องเปิดอยู่ · ไม่ให้สิทธิ์ = บอกเหตุ + ทางไปตั้งค่าในแผ่นนี้ */
function AttachFrom({ ctl, onClose }: { ctl: CardCtl; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const busy = useRef(false);
  const [no, setNo] = useState<{ text: KbKey; settings: boolean } | null>(null);
  const pick = async (from: PickFrom) => {
    if (busy.current) return; // แตะรัว = ตัวเลือกเดียว
    busy.current = true;
    setNo(null);
    const r = await pickFiles(from, ctl.store?.room() ?? 1, t("photoWord"));
    busy.current = false;
    if ("no" in r) return setNo(r.no === "denied" ? { text: from === "camera" ? "noCamera" : "noPhotos", settings: true } : { text: "pickBroken", settings: false });
    if (!r.files.length) return; // ยกเลิก = แผ่นยังอยู่ เลือกทางอื่นได้
    onClose();
    ctl.attach(r.files);
  };
  return (
    <>
      <H2>{t("attachFrom")}</H2>
      {FROM.map((x, i) => (
        <Opt key={x.from} testID={`kanban.attach.${x.from}`} first={i === 0} title={t(x.label)} onPress={() => void pick(x.from)} />
      ))}
      {no ? (
        <View style={styles.no}>
          <Text testID="kanban.attach.no" accessibilityLiveRegion="polite" style={[styles.noT, { color: c.status.fail }]}>
            {t(no.text)}
          </Text>
          {no.settings ? <CtaButton flat testID="kanban.attach.settings" label={t("toSettings")} onPress={() => void Linking.openSettings().catch(() => {})} /> : null}
        </View>
      ) : null}
    </>
  );
}

/** รูปเต็มจอ — พื้นดำทั้งสองธีม (รูปเด่นที่สุด) · แตะที่ว่าง กากบาท หรือปุ่มย้อนของ Android = ปิด */
function Photo({ file, onClose }: { file: CardFile; onClose: () => void }) {
  const t = useKbT();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<"wait" | "ok" | "bad">("wait");
  useLekaaSuppress(true);
  const quit = useRef(onClose);
  quit.current = onClose;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        quit.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
  return (
    <View testID="kanban.photo" accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.dark]}>
      <Pressable onPress={onClose} accessible={false} style={StyleSheet.absoluteFill} />
      <Image testID="kanban.photo.image" source={{ uri: file.url }} resizeMode="contain" resizeMethod="resize" accessible accessibilityRole="image" accessibilityLabel={file.name} onLoad={() => setState("ok")} onError={() => setState("bad")} style={[styles.full, { marginTop: insets.top + 52, marginBottom: insets.bottom + 12 }]} />
      {state === "ok" ? null : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
          {state === "bad" ? <Text style={styles.white}>{t("cannotOpenFile")}</Text> : <Loading testID="kanban.photo.loading" />}
        </View>
      )}
      <View style={[styles.head, { top: insets.top + 4 }]}>
        <Text numberOfLines={1} ellipsizeMode="middle" style={[styles.white, styles.name]}>
          {file.name}
        </Text>
        <Pressable testID="kanban.photo.close" onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} style={styles.x}>
          <Icon name="x" size={26} color={WHITE} />
        </Pressable>
      </View>
    </View>
  );
}

const WHITE = "#ffffff";
const styles = StyleSheet.create({
  quote: { fontSize: 16, lineHeight: 22, paddingBottom: 6 },
  no: { paddingTop: 12, gap: 12 },
  noT: { fontSize: 16, lineHeight: 22 },
  dark: { backgroundColor: "#000000" },
  center: { alignItems: "center", justifyContent: "center" },
  full: { flex: 1, width: "100%" },
  head: { position: "absolute", left: 20, right: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flex: 1 },
  white: { color: WHITE, fontSize: 16, lineHeight: 22 },
  x: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
});
