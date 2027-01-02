// ลูกค้ารายคน (แบบ Contact.png · แผงของ TabContactOpen.png) — เนื้อจออย่างเดียว · แผ่นอยู่ใน ContactSheets.tsx (ต้องวางนอก AiryScreen)
import { useCallback, useRef, useState } from "react";
import { BackHandler, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, Loading } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { useTheme } from "@/src/theme/index";
import { Avatar } from "./DealCardView";
import { Chip, Field, List, Section, cardStyles } from "./cards";
import { EraseBar, ErasedView } from "./EraseBar";
import { MemberRow } from "./MemberRow";
import { lateDays, money, whenText } from "./format";
import { UndoBar } from "./sheets";
import { useCrmT } from "./strings";
import { CrmTopBar } from "./TopBar";
import { LoadErrorView, PlainIconBtn } from "./ui";
import type { ContactCtl } from "./useContact";
import { useCall, type CrmNav } from "./useNav";
import { contactTaps, noteButton } from "./viewerCan";

export function ContactBody({ ctl, wide, nav, onClose }: { ctl: ContactCtl; wide: boolean; nav: CrmNav; onClose: () => void }) {
  const t = useCrmT();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const back = useRef(onClose);
  back.current = onClose;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        back.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
  const d = ctl.data;
  const { call } = useCall(ctl.scope, (text) => ctl.say(text, true));
  const pad = Math.max(10, (wide ? 22 : 26) - insets.bottom);
  const [h, setH] = useState(0);
  const phone = d?.contact.phone ?? null;
  const note = noteButton({ phone: !!phone, create: d?.acts?.create });
  const strong = note === "main";
  return (
    <View style={cardStyles.fill}>
      {/* op: contacts.get */}
      <CrmTopBar quiet screen="contact" title={t("tabCustomers")} wide={wide} onBack={onClose} right={d?.contact.erased ? undefined : <PlainIconBtn testID="crm.contact.menu" icon="more-horizontal" label={t("contactMenu")} onPress={d ? () => ctl.setSheet("menu") : undefined} />} />
      {d?.contact.erased ? (
        <ErasedView day={d.contact.erased.day} />
      ) : d ? (
        <>
          <Main ctl={ctl} nav={nav} />
          {d.contact.archived ? null : (
            <View onLayout={(e) => setH(e.nativeEvent.layout.height)} style={[styles.foot, { backgroundColor: c.bg.base, borderTopColor: c.divider, paddingBottom: pad }]}>
              {/* ไม่มีเบอร์ให้โทร (ไม่มี/ปิดตามสิทธิ์) = ไม่มีปุ่มโทร "จดโน้ต" เป็นปุ่มหลักแทน */}
              {note === "off" ? (
                <Text testID="crm.contact.note-why" style={[styles.why, { color: c.textDim }]}>{t("cannotNote")}</Text>
              ) : note === "none" ? null : (
                <Pressable testID="crm.contact.note" onPress={() => ctl.setSheet("note")} accessibilityRole="button" style={[styles.btn, strong ? [styles.main, { backgroundColor: c.accent }] : { backgroundColor: c.chip.bg }]}>
                  <Icon name="file-text" size={20} color={strong ? c.onAccent : undefined} />
                  <Text style={[styles.btnT, { color: strong ? c.onAccent : c.text }]}>{t("writeNote")}</Text>
                </Pressable>
              )}
              {phone ? (
                // เบอร์ที่จอนี้แสดงอยู่แล้ว (op contacts.get)
                <Pressable testID="crm.contact.call" onPress={() => call(d.contact.id, null, phone)} accessibilityRole="button" style={[styles.btn, styles.main, { backgroundColor: c.accent }]}>
                  <Icon name="phone" size={20} color={c.onAccent} />
                  <Text style={[styles.btnT, { color: c.onAccent }]}>{t("call")}</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </>
      ) : (
        <View style={styles.state}>{ctl.error ? <LoadErrorView testID="crm.contact.load-error" fail={ctl.error} onRetry={ctl.retry} onBack={onClose} /> : <Loading testID="crm.contact.loading" />}</View>
      )}
      {/* อยู่นอกเงื่อนไขข้อมูล: ข้อความจากจอ/แผ่นก่อนหน้าต้องเห็นแม้จอนี้ยังโหลดอยู่ */}
      <View style={[styles.float, { bottom: (d ? h : pad) + 10 }]} pointerEvents="box-none">
        <UndoBar screen="contact" bar={ctl.bar} onUndo={() => {}} onClose={ctl.closeBar} wide={false} bottom={0} />
      </View>
    </View>
  );
}

function Main({ ctl, nav }: { ctl: ContactCtl; nav: CrmNav }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const [refreshing, setRefreshing] = useState(false);
  const { contact: p, tasks } = ctl.data!;
  const now = Date.now();
  const may = contactTaps({ archived: p.archived, can: p.can, acts: ctl.data!.acts });
  const sub = [p.company, p.jobTitle].filter(Boolean).join(" · ");
  return (
    <ScrollView
      testID="crm.contact.scroll"
      style={cardStyles.fill}
      contentContainerStyle={styles.page}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={c.textMuted}
          onRefresh={() => {
            setRefreshing(true);
            void ctl.reload().then(() => setRefreshing(false));
          }}
        />
      }
    >
      {p.erasure ? <EraseBar e={p.erasure} again={ctl.eraseAgain} onCancel={() => ctl.setSheet("erase-cancel")} /> : null}
      <View style={[styles.head, p.erasure && styles.headLow]}>
        <View style={styles.bigAv}>
          <Avatar name={p.name} />
        </View>
        <View style={cardStyles.mid}>
          <Text testID="crm.contact.name" accessibilityRole="header" selectable style={[styles.big, { color: c.text }]}>
            {p.name}
          </Text>
          {sub ? (
            <Text style={[cardStyles.s, { color: c.textDim }]} numberOfLines={2}>
              {sub}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={styles.chips}>
        {p.archived ? <Chip testID="crm.contact.archived" tone="red" text={t("archivedChip")} /> : null}
        <Chip text={t(`lead_${p.lead}`)} />
        {p.tags.map((x) => (
          <Chip key={x} text={x} />
        ))}
      </View>

      <List style={styles.gap14}>
        {p.member ? <MemberRow member={p.member} onOpen={nav.member} /> : null}
        <Field first={!p.member} testID="crm.contact.phone" label={t("phone")} value={p.phoneHidden ? t("hiddenByRight") : p.phoneText} dim={p.phoneHidden} empty={t("none")} />
        <Field testID="crm.contact.email" label={t("email")} value={p.emailHidden ? t("hiddenByRight") : p.email} dim={p.emailHidden} empty={t("none")} />
        <Field testID="crm.contact.owner" label={t("owner")} value={ctl.data!.contact.owner} empty={t("nobody")} onPress={may.owner ? () => ctl.setSheet("owner") : undefined} />
      </List>

      <Section title={t("deals")} n={p.deals.length} />
      <List>
        {p.deals.length ? (
          p.deals.map((x, i) => (
            <Pressable key={x.id} testID={`crm.contact.deal.${x.id}`} onPress={() => nav.deal(x.id)} accessibilityRole="button" style={[cardStyles.row, styles.dealRow, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
              <View style={cardStyles.mid}>
                <Text style={[cardStyles.t, { color: c.text }]} numberOfLines={1}>
                  {x.title}
                </Text>
                <Text style={[cardStyles.s, { color: c.textDim }]}>{x.stage}</Text>
              </View>
              <Text style={[styles.amt, { color: c.text }]}>{money(x.valueSatang)}</Text>
            </Pressable>
          ))
        ) : (
          <View style={cardStyles.row}>
            <Text style={[styles.val, { color: c.textDim }]}>{t("noDealsHere")}</Text>
          </View>
        )}
      </List>

      {tasks ? (
        <>
          <Section title={t("tasks")} n={tasks.length} />
          <List>
            {tasks.map((x, i) => {
              const late = x.at ? lateDays(x.at, now) : 0;
              return (
                <View key={x.id} testID={`crm.contact.task.${x.id}`} style={[cardStyles.row, styles.dealRow, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
                  <View style={cardStyles.mid}>
                    <Text style={[cardStyles.t, { color: c.text }]}>{x.title}</Text>
                    <Text style={[cardStyles.s, { color: late ? c.status.fail : c.textDim }]}>{x.at ? `${whenText(x.at, now, lang, true)}${late ? ` · ${t("lateDays", { n: late })}` : ""}` : t("noTime")}</Text>
                  </View>
                </View>
              );
            })}
            {!may.addTask ? null : (
              <Pressable testID="crm.contact.add-task" onPress={() => ctl.setSheet("task")} accessibilityRole="button" style={[cardStyles.row, tasks.length > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
                <Icon name="plus" size={20} />
                <Text style={[cardStyles.t, { color: c.text }]}>{t("newTask")}</Text>
              </Pressable>
            )}
          </List>
        </>
      ) : null}

      <List style={styles.gap12}>
        <Pressable testID="crm.contact.timeline" onPress={() => nav.timeline({ kind: "contact", id: p.id })} accessibilityRole="button" accessibilityLabel={`${t("activity")} ${p.moves}`} style={cardStyles.row}>
          <Text style={[cardStyles.t, cardStyles.mid, { color: c.text }]}>{t("activity")}</Text>
          <Text style={[styles.val, { color: c.textDim }]}>{p.moves}</Text>
          <Icon name="chevron-right" size={18} color={c.textDim} />
        </Pressable>
      </List>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  state: { flex: 1, paddingHorizontal: 20 },
  page: { paddingHorizontal: 20, paddingBottom: 90, width: "100%", maxWidth: 720, alignSelf: "center" },
  head: { flexDirection: "row", alignItems: "center", gap: 14, paddingTop: 4 },
  headLow: { paddingTop: 14 },
  bigAv: { transform: [{ scale: 1.35 }], marginHorizontal: 6 },
  big: { fontSize: 24, lineHeight: 31, fontWeight: "700" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 12 },
  gap14: { marginTop: 14 },
  gap12: { marginTop: 12 },
  dealRow: { minHeight: 62, paddingVertical: 9 },
  amt: { fontSize: 17, lineHeight: 24, fontWeight: "700", fontVariant: ["tabular-nums"] },
  val: { fontSize: 15, lineHeight: 21 },
  float: { position: "absolute", left: 0, right: 0, height: 0, zIndex: 2 },
  foot: { flexDirection: "row", gap: 10, paddingTop: 10, paddingHorizontal: 16, borderTopWidth: 1 },
  btn: { height: 54, borderRadius: 27, paddingHorizontal: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  main: { flex: 1 },
  why: { flex: 1, fontSize: 15, lineHeight: 21, textAlign: "center", paddingVertical: 12 },
  btnT: { fontSize: 16, lineHeight: 23, fontWeight: "500" },
});
