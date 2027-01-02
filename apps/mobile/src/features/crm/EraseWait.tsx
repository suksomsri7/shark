// รายการลูกค้าที่ "รอลบ" (ร่าง d-erase-wait-list.png) — จอเต็มที่เปิดทับจากเมนู ⋯ ของแท็บลูกค้า (WebMenu.tsx)
//   ไม่ได้เป็นหน้าของตัวเองใน app/ (เขตไฟล์) ⇒ ย้ายเป็น route ได้โดยไม่แก้เนื้อ · โทรศัพท์: แตะแถว = จอลูกค้า · แท็บเล็ต: แผงเลื่อนเข้าจากขวา
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { Text } from "@/src/components/ui/text";
import { useWideScreen } from "@/src/components/ui/page";
import { useLang } from "@/src/i18n";
import { useTheme } from "@/src/theme/index";
import { crmApi, crmErrorText, loadFail, type Scope } from "./api";
import { onChanged } from "./bus";
import { Chip, cardStyles } from "./cards";
import { statusOf } from "./net";
import { Avatar } from "./DealCardView";
import { waitRowText, type EraseRow } from "./erase";
import { listView, PagedSearch, type PagedState } from "./pagedSearch";
import { UndoBar } from "./sheets";
import { useSidePanels } from "./SidePanels";
import { useCrmT } from "./strings";
import { CrmTopBar } from "./TopBar";
import { EmptyView, LoadErrorView } from "./ui";
import { useBar } from "./useBar";
import { useEar, useFront, useHardwareBack } from "./useFront";
import { useNav } from "./useNav";

/** จำนวนที่รอลบของเมนู: ถามเมื่อเปิดเมนู · ไม่มีสิทธิ์ (403) · เซิร์ฟเวอร์รุ่นก่อน (404) · ว่าง = "" (ไม่มีแถว)
 *  เน็ตหลุด/ระบบขัดข้อง = คงจำนวนที่รู้ล่าสุดของร้านนี้ (เปิดครั้งแรกแล้วล้ม = ยังไม่รู้ว่ามีสิทธิ์ไหม จึงไม่มีแถว) */
export function useWaitCount(tenantId: string, systemId: string | null, on: boolean): string {
  const [n, setN] = useState("");
  useEffect(() => setN(""), [tenantId, systemId]);
  useEffect(() => {
    if (!on || !systemId) return;
    const ctl = new AbortController();
    crmApi.eraseList({ tenantId, systemId }, undefined, ctl.signal).then(
      (r) => !ctl.signal.aborted && setN(r.items.length ? `${r.items.length}${r.next ? "+" : ""}` : ""),
      (e: unknown) => !ctl.signal.aborted && [403, 404].includes(statusOf(e) ?? 0) && setN(""),
    );
    return () => ctl.abort();
  }, [on, tenantId, systemId]);
  return n;
}

export function EraseWaitScreen({ tenantId, systemId, who, onClose }: { tenantId: string; systemId: string; who: string; onClose: () => void }) {
  const wide = useWideScreen();
  const nav = useNav(systemId);
  const side = useSidePanels({ sys: systemId, tenantId, who, wide, nav });
  const { bar, show, close, clear } = useBar();
  useEar(who, (s) => void (side.hear(s) || show({ text: s.text, bad: s.bad })), false, true);
  return (
    <View style={StyleSheet.absoluteFill}>
      <AiryScreen testID="crm.erase-wait" topBar={wide ? <SecTopBar zone="systems" activePath={`/app/sys/${systemId}`} showPlus={false} /> : undefined}>
        {side.full ?? (
          <>
            <Rows scope={useMemo(() => ({ tenantId, systemId }), [tenantId, systemId])} wide={wide} onOpen={(id) => side.open({ kind: "contact", id })} onClose={onClose} />
            <UndoBar screen="erase-wait" bar={bar} onUndo={clear} onClose={close} wide={wide} bottom={20} />
          </>
        )}
        {side.panel}
      </AiryScreen>
      {side.sheets}
    </View>
  );
}

/** op contacts.privacy.eraseList · อยู่ก่อนแผงในต้นไม้: ปุ่มย้อนของ Android ถึงแผง/แผ่นก่อนเสมอ */
function Rows({ scope, wide, onOpen, onClose }: { scope: Scope; wide: boolean; onOpen: (contactId: string) => void; onClose: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const front = useFront();
  const [st, setSt] = useState<PagedState<EraseRow, null> | null>(null);
  const [pulling, setPulling] = useState(false);
  const list = useMemo(() => new PagedSearch<EraseRow, null>({ fetch: async (a, signal) => ({ ...(await crmApi.eraseList(scope, a.cursor, signal)), meta: null }), onState: setSt }), [scope]);
  useHardwareBack(onClose);
  // กลับจากจอลูกค้า = ถามใหม่ · ขอลบ/ยกเลิกจากแผง = ถามใหม่
  useFocusEffect(useCallback(() => void list.refresh(), [list]));
  useEffect(() => onChanged("contact", scope.tenantId, () => void (front.current && list.refresh())), [list, scope, front]);
  useEffect(() => () => list.dispose(), [list]);
  const view = listView(st);
  const rows = st?.items ?? [];
  const now = Date.now();
  return (
    <>
      <CrmTopBar screen="erase-wait" title={t("eraseListTitle")} wide={wide} onBack={onClose} />
      {view === "loading" ? (
        <View style={styles.state}><Loading testID="crm.erase-wait.loading" /></View>
      ) : view === "error" ? (
        <View style={styles.state}><LoadErrorView testID="crm.erase-wait.load-error" fail={loadFail(st?.error)} onRetry={() => void list.retry()} onBack={onClose} /></View>
      ) : view === "empty" ? (
        <EmptyView testID="crm.erase-wait.empty" title={t("eraseListNone")} sub={t("eraseListNoneSub")} />
      ) : (
        <FlatList
          testID="crm.erase-wait.list"
          data={rows}
          keyExtractor={(x) => x.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.list, wide && styles.wide]}
          onEndReachedThreshold={0.6}
          onEndReached={() => void list.more()}
          refreshControl={
            <RefreshControl
              refreshing={pulling}
              tintColor={c.textMuted}
              onRefresh={() => {
                setPulling(true);
                void list.refresh().then(() => setPulling(false));
              }}
            />
          }
          ListHeaderComponent={<Text testID="crm.erase-wait.sub" style={[styles.sub, { color: c.textDim }]}>{t("eraseListSub")}</Text>}
          ListFooterComponent={
            st?.loadingMore ? (
              <ActivityIndicator style={styles.more} color={c.textDim} />
            ) : st?.error ? (
              <Pressable testID="crm.erase-wait.retry" onPress={() => void list.retry()} accessibilityRole="button" style={styles.fail}>
                <Text style={[styles.failT, { color: c.status.fail }]}>{t(st.failed === "more" ? "moreFailed" : "refreshFailed", { why: crmErrorText(st.error) })}</Text>
                <Text style={[styles.failB, { color: c.text }]}>{t("retry")}</Text>
              </Pressable>
            ) : null
          }
          renderItem={({ item: x, index: i }) => {
            const r = waitRowText(x, now, lang);
            return (
              <Pressable testID={`crm.erase-wait.row.${x.id}`} onPress={() => onOpen(x.id)} accessibilityRole="button" accessibilityLabel={`${x.name} ${r.sub} ${r.chip}`} style={[cardStyles.row, styles.row, { backgroundColor: c.box }, i === 0 ? styles.first : { borderTopWidth: 1, borderTopColor: c.divider }, i === rows.length - 1 && styles.last]}>
                <Avatar name={x.name} />
                <View style={cardStyles.mid}>
                  <Text testID={`crm.erase-wait.name.${x.id}`} style={[cardStyles.t, { color: c.text }]} numberOfLines={2}>{x.name}</Text>
                  <Text style={[cardStyles.s, { color: c.textDim }]}>{r.sub}</Text>
                </View>
                <Chip text={r.chip} tone={r.alarm ? "alarm" : "plain"} />
                <Icon name="chevron-right" size={18} color={c.textDim} />
              </Pressable>
            );
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  state: { flex: 1, paddingHorizontal: 20 },
  list: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 40 },
  wide: { width: "100%", maxWidth: 720, alignSelf: "center" },
  sub: { fontSize: 14, lineHeight: 20, paddingHorizontal: 4, paddingBottom: 10 },
  row: { minHeight: 64, paddingVertical: 8, paddingLeft: 12, paddingRight: 12 },
  first: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  last: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  more: { paddingVertical: 16 },
  fail: { minHeight: 44, gap: 2, paddingHorizontal: 4, paddingVertical: 10 },
  failT: { fontSize: 15, lineHeight: 21 },
  failB: { fontSize: 15, lineHeight: 21, fontWeight: "700", textDecorationLine: "underline" },
});
