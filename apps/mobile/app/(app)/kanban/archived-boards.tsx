// บอร์ดในคลัง (K7e · แบบแผน Archive.png / Boards.png) — เข้าจากท้ายแท็บ "บอร์ด" และเมนู ⋯ ของระบบ
//   ?sys = ระบบเดียว · ไม่มี = ทุกระบบบอร์ดงานของร้าน (หลายระบบ = แยกหัวตามระบบ)
//   แตะแถว → แผ่นรายละเอียด → "กู้บอร์ดคืน" (op: boards.restore) แถวหายทันที ล้มแล้วกลับมา · เซิร์ฟเวอร์ส่งมาเฉพาะบอร์ดที่คนนี้กู้ได้
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { kbLoadFail } from "@/src/features/kanban/api";
import { H2 } from "@/src/features/kanban/cardSheets";
import { whenText } from "@/src/features/kanban/due";
import { Blocked } from "@/src/features/kanban/frame";
import { Empty, List, Sec } from "@/src/features/kanban/HomeBody";
import { boardsTab } from "@/src/features/kanban/homeTab";
import { LIST_MAX } from "@/src/features/kanban/panel";
import { SetRow } from "@/src/features/kanban/settingsUi";
import type { ShelfBoard } from "@/src/features/kanban/shelfStore";
import { ShelfBars, useOpenBoard } from "@/src/features/kanban/shelfUi";
import { useKbT, type KbT } from "@/src/features/kanban/strings";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { CtaButton, KbLoadError, KbSheet } from "@/src/features/kanban/ui";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useShelf } from "@/src/features/kanban/useShelf";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanArchivedBoardsScreen() {
  const params = useLocalSearchParams<{ sys?: string }>();
  const { activeTenantId } = useAuth();
  const sys = one(params.sys) || null;
  if (!activeTenantId) return null;
  return <ArchivedBoards key={`${activeTenantId}:${sys ?? ""}`} tenantId={activeTenantId} sys={sys} />;
}

/** "เก็บเมื่อ 21 ธ.ค. · โดย ธนา" */
const lineOf = (b: ShelfBoard, now: number, lang: "th" | "en", t: KbT) => [b.at ? t("archivedOn", { d: whenText(b.at, now, lang, false) }) : t("shelfNoWhen"), b.by ? t("shelfBy", { name: b.by }) : ""].filter(Boolean).join(" · ");

function ArchivedBoards({ tenantId, sys }: { tenantId: string; sys: string | null }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const router = useRouter();
  const wide = useWideScreen();
  const ctl = useShelf({ tenantId, sys });
  const [openId, setOpenId] = useState<string | null>(null);
  const openBoard = useOpenBoard();
  useLekaaFabHidden(true);
  useLateFails(tenantId, ctl.warn); // ผลล้มของจออื่นที่ปิดไปแล้ว
  const { rows, systems, error, blocked } = ctl.data;
  const now = Date.now();
  const back = () => (router.canGoBack() ? router.back() : router.replace(boardsTab(sys)));
  const groups = (systems?.length ?? 0) > 1 ? systems!.map((s) => ({ key: s.id, title: s.label, rows: (rows ?? []).filter((b) => b.systemId === s.id) })).filter((g) => g.rows.length) : [{ key: "all", title: "", rows: rows ?? [] }];
  const picked = rows?.find((b) => b.id === openId) ?? null;
  const close = () => setOpenId(null);
  const here = sys ?? systems?.[0]?.id ?? null;
  return (
    <View style={styles.root}>
      <AiryScreen testID="kanban.archived-boards" topBar={wide ? <SecTopBar zone="systems" activePath={here ? `/app/sys/${here}` : null} showPlus={false} /> : undefined}>
        <View style={[styles.root, wide && styles.center]}>
          <KbTopBar screen="archived-boards" title={t("shelfTitle")} wide={wide} onBack={back} />
          {blocked ? (
            <Blocked screen="archived-boards" sys={here} why={blocked} no="shelfNoRight" missing="shelfMissing" />
          ) : !rows ? (
            <View style={styles.state}>{error !== null ? <KbLoadError testID="kanban.archived-boards.load-error" fail={kbLoadFail(error)} onRetry={ctl.retry} /> : <Loading testID="kanban.archived-boards.loading" />}</View>
          ) : (
            <ScrollView testID="kanban.archived-boards.list" style={styles.root} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={ctl.refreshing} onRefresh={() => void ctl.refresh()} tintColor={c.textMuted} />}>
              {!rows.length ? (
                <Empty testID="kanban.archived-boards.empty" icon="archive" title={t("shelfEmpty")} sub={t("shelfEmptySub")} />
              ) : (
                groups.map((g) => (
                  <View key={g.key}>
                    {g.title ? <Sec title={g.title} /> : null}
                    <List>
                      {g.rows.map((b, i) => {
                        const line = lineOf(b, now, lang, t);
                        const n = t("cards", { n: b.cards });
                        return (
                          <Pressable key={b.id} testID={`kanban.archived-boards.row.${b.id}`} onPress={() => setOpenId(b.id)} accessibilityRole="button" accessibilityLabel={`${b.name} ${line} ${n}`} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
                            <View style={styles.mid}>
                              <Text style={[styles.t, { color: c.text }]} numberOfLines={2}>
                                {b.name}
                              </Text>
                              <Text style={[styles.s, { color: c.textDim }]} numberOfLines={2}>
                                {line}
                              </Text>
                            </View>
                            <Text style={[styles.n, { color: c.textDim }]}>{n}</Text>
                            <Icon name="chevron-right" size={18} color={c.textDim} />
                          </Pressable>
                        );
                      })}
                    </List>
                  </View>
                ))
              )}
            </ScrollView>
          )}
          <ShelfBars ctl={ctl} bottom={CTA_BOTTOM} onOpen={openBoard} />
        </View>
      </AiryScreen>
      <KbSheet visible={!!picked} onClose={close} testID="kanban.archived-boards.sheet">
        {picked ? (
          <>
            <H2>{picked.name}</H2>
            <View>
              <SetRow testID="kanban.archived-boards.when" flat first title={t("shelfWhen")} value={picked.at ? whenText(picked.at, now, lang) : t("shelfNoWhen")} />
              {picked.by ? <SetRow testID="kanban.archived-boards.by" flat first={false} title={t("shelfByWord")} value={picked.by} /> : null}
              <SetRow testID="kanban.archived-boards.cards" flat first={false} title={t("shelfCards")} value={String(picked.cards)} />
            </View>
            <Text style={[styles.inside, { color: c.textDim }]}>{t("shelfInside")}</Text>
            {/* op: boards.restore */}
            <CtaButton flat testID="kanban.archived-boards.restore" label={t("shelfRestore")} onPress={() => (close(), ctl.restore(picked))} />
          </>
        ) : null}
      </KbSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { width: "100%", maxWidth: LIST_MAX, alignSelf: "center" },
  state: { flex: 1, paddingHorizontal: 20 },
  page: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 150 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 66, paddingLeft: 16, paddingRight: 14, paddingVertical: 10 },
  mid: { flex: 1, minWidth: 0 },
  t: { fontSize: 16, lineHeight: 26, fontWeight: "600" }, // 22 = สระบนของบรรทัดที่ถูกตัดทิ้งโผล่ใต้บรรทัดที่สอง · แถวชื่อบรรทัดเดียวสูงเท่าเดิม (66)
  s: { fontSize: 14, lineHeight: 20 },
  n: { fontSize: 15, lineHeight: 21 },
  inside: { fontSize: 16, lineHeight: 23, paddingTop: 12, paddingBottom: 18 },
});
