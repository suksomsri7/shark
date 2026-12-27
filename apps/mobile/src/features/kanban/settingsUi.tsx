// โครงของจอตั้งค่าบอร์ด · สมาชิก · ป้าย · ช่องข้อมูลเพิ่มเติม (K7a · แบบ BoardSettings / Members / Labels) — จอเต็มทีละเรื่อง
//   แท็บเล็ต: คอลัมน์เดียวกลางจอ ไม่แบ่งสองคอลัมน์ (คำเจ้าของ 24 ธ.ค.) · params ทุกจอ: boardId · sys
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import type { SetParts } from "./api";
import { LIST_MAX } from "./panel";
import type { SetData } from "./settingsStore";
import { UndoBar } from "./sheets";
import { KbTopBar } from "./TopBar";
import { AddFab, KbLoadError, LIST_PAD, TOAST_BOTTOM } from "./ui";
import { SHELVED_BAR, ShelfBars, ShelvedNote } from "./Shelved";
import { useOpenBoard } from "./shelfUi";
import { useSettings, type SettingsCtl } from "./useSettings";
import { useShelf } from "./useShelf";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
type At = { boardId: string; sys: string };
/** เปิดจากเมนูของบอร์ดเท่านั้น — ไม่รู้ระบบ (ลิงก์ผิด) = ไปหน้าแรก */
export function SettingsGate({ children }: { children: (at: At & { activeTenantId: string }) => ReactNode }) {
  const params = useLocalSearchParams<{ boardId: string; sys?: string }>();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const boardId = one(params.boardId);
  const sys = one(params.sys);
  useEffect(() => {
    if (activeTenantId && !sys) router.replace("/kanban");
  }, [activeTenantId, sys, router]);
  return activeTenantId && sys && boardId ? children({ boardId, sys, activeTenantId }) : null;
}

type Screen = "settings" | "members" | "labels" | "fields";
export function SettingsScreen({ boardId, sys, activeTenantId, screen, parts, title, add, sheet, children }: At & { activeTenantId: string; screen: Screen; parts: SetParts; title: string; /** ปุ่ม + · on = คนนี้ทำได้ */ add?: { label: string; on: (d: SetData) => boolean; press: () => void; /** แผ่นเปิดอยู่ */ hide: boolean }; /** แผ่นล่าง (นอก AiryScreen) */ sheet: (ctl: SettingsCtl, d: SetData) => ReactNode; children: (ctl: SettingsCtl, d: SetData) => ReactNode }) {
  const { c } = useTheme();
  const router = useRouter();
  const wide = useWideScreen();
  const [tenantId] = useState(activeTenantId); // ร้านตอนเปิดจอ — สลับร้านกลางทาง คำสั่งต้องไปร้านเดิม
  const sameShop = tenantId === activeTenantId;
  const ctl = useSettings({ boardId, sys, tenantId, sameShop, parts });
  const shelf = useShelf({ tenantId, sys, list: false }); // บอร์ดถูกเก็บขณะจอนี้เปิดอยู่: กู้จากที่นี่ได้
  const openBoard = useOpenBoard();
  useLekaaFabHidden(true);
  if (!sameShop) return null;
  const { data } = ctl;
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: screen === "settings" ? "/kanban/b/[boardId]" : "/kanban/settings/[boardId]", params: { boardId, sys } }));
  const gone = !!data?.archived;
  const canAdd = !!add && !!data && !gone && add.on(data);
  return (
    <View style={styles.root}>
      <AiryScreen testID={`kanban.${screen}`} topBar={wide ? <SecTopBar zone="systems" activePath={`/app/sys/${sys}`} showPlus={false} /> : undefined}>
        <View style={[styles.root, wide && styles.center]}>
          <KbTopBar screen={screen} title={title} wide={wide} onBack={back} />
          {!data ? (
            <View style={styles.state}>{ctl.error ? <KbLoadError testID={`kanban.${screen}.load-error`} fail={ctl.error} onRetry={() => void ctl.store.load()} /> : <Loading testID={`kanban.${screen}.loading`} />}</View>
          ) : gone ? (
            <ShelvedNote board={{ id: boardId, name: data.name, systemId: sys }} restore={data.canRestore ?? null} ctl={shelf} onRefresh={() => ctl.store.load()} />
          ) : (
            <ScrollView testID={`kanban.${screen}.body`} style={styles.root} contentContainerStyle={[styles.page, { paddingBottom: canAdd ? LIST_PAD : 40 }]} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={ctl.refreshing} onRefresh={() => void ctl.refresh()} tintColor={c.textMuted} />}>
              {children(ctl, data)}
            </ScrollView>
          )}
          <ShelfBars ctl={shelf} bottom={canAdd ? TOAST_BOTTOM : gone ? SHELVED_BAR : CTA_BOTTOM} onOpen={openBoard}>
            <UndoBar stacked screen={screen} bar={ctl.bar} canUndo={false} onUndo={() => {}} onClose={ctl.closeBar} wide={false} bottom={0} />
          </ShelfBars>
        </View>
        {canAdd && !(wide && add.hide) ? <AddFab testID={`kanban.${screen}.add`} label={add.label} wide={wide} onPress={add.press} /> : null}
      </AiryScreen>
      {data && !gone ? sheet(ctl, data) : null}
    </View>
  );
}

/** แถวของรายการ (.row.pad ใน .list.tight) · ไม่ส่ง onPress = ดูได้อย่างเดียว */
export function SetRow({ testID, first, flat = false, lead, title, value, onPress }: { testID: string; first: boolean; /** ในแผ่น (ไม่มีพื้นขาวครอบ) */ flat?: boolean; lead?: ReactNode; title: string; value?: string | null; onPress?: () => void }) {
  const { c } = useTheme();
  const body = (
    <>
      {lead}
      <Text style={[styles.t, { color: c.text }]}>{title}</Text>
      {value ? (
        <Text style={[styles.v, { color: c.textDim }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {onPress ? <Icon name="chevron-right" size={18} color={c.textDim} /> : null}
    </>
  );
  const line = [flat && styles.flat, !first && { borderTopWidth: 1, borderTopColor: c.divider }];
  return onPress ? (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${title} ${value}` : title} style={[styles.row, line]}>
      {body}
    </Pressable>
  ) : (
    <View testID={testID} accessible accessibilityLabel={value ? `${title} ${value}` : title} style={[styles.row, line]}>
      {body}
    </View>
  );
}
export function Note({ children }: { children: string }) {
  const { c } = useTheme();
  return <Text style={[styles.note, { color: c.textDim }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { width: "100%", maxWidth: LIST_MAX, alignSelf: "center" },
  state: { flex: 1, paddingHorizontal: 20 },
  page: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 8 },
  row: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 16, paddingRight: 14, paddingVertical: 6 },
  flat: { minHeight: 54, paddingLeft: 0, paddingRight: 0 },
  t: { flex: 1, minWidth: 0, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  v: { flexShrink: 1, maxWidth: "55%", fontSize: 15, lineHeight: 21 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 14 },
});
