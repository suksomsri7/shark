// รายการบอร์ด — ทางเข้าชั่วคราวของ K4 (หน้าตาตาม Boards.png เท่าที่ boards.list ให้ข้อมูล · ของจริงเป็นใบ K5)
//   TODO(K5): ปุ่มค้นหา · เมนู ⋯ — ซ่อนไว้จนกว่าจอปลายทางจะมี
//   ยังไม่มี: แท็บ งานของฉัน/งานเข้า · แยกตามสาขา (boards.list คืนแค่ unitId) · จำนวนค้าง/เลยกำหนด · สร้างบอร์ด
import { useCallback, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { kanbanApi, kanbanSystems, kbLoadFail, type ApiBoard, type KbLoadFail } from "@/src/features/kanban/api";
import { useKbT } from "@/src/features/kanban/strings";
import { statusOf } from "@/src/features/kanban/net";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { KbLoadError } from "@/src/features/kanban/ui";
import { useAuth } from "@/src/lib/auth-context";
import { shadow, useTheme } from "@/src/theme/index";

type Row = ApiBoard & { systemId: string };
type Section = { key: string; title: string; rows: Row[] };

export default function KanbanBoardsScreen() {
  const { c } = useTheme();
  const t = useKbT();
  const wide = useWideScreen();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const [loaded, setState] = useState<{ tenantId: string; systems: { id: string; label: string }[]; rows: Row[] } | null>(null);
  // ของร้านเดิมห้ามค้างบนจอหลังสลับร้าน
  const state = loaded?.tenantId === activeTenantId ? loaded : null;
  const [error, setError] = useState<KbLoadFail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!activeTenantId) return;
    const my = ++seq.current;
    try {
      const systems = await kanbanSystems(activeTenantId);
      // ระบบที่คนนี้เข้าไม่ได้ (403/404) ข้ามไป ไม่ทำให้รายการของระบบอื่นหาย
      const lists = await Promise.all(
        systems.map(async (s) => {
          try {
            return (await kanbanApi.boards({ tenantId: activeTenantId, systemId: s.id })).map((b) => ({ ...b, systemId: s.id }));
          } catch (e) {
            if (systems.length > 1 && (statusOf(e) === 403 || statusOf(e) === 404)) return [];
            throw e;
          }
        }),
      );
      if (my !== seq.current) return;
      setState({ tenantId: activeTenantId, systems, rows: lists.flat() });
      setError(null);
    } catch (e) {
      if (my === seq.current) setError(kbLoadFail(e));
    }
  }, [activeTenantId]);
  useFocusEffect(
    useCallback(() => {
      setError(null);
      void load(); // สลับกิจการ = load ตัวใหม่ = โหลดใหม่
    }, [load]),
  );
  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const systems = state?.systems ?? [];
  const rows = state?.rows ?? [];
  const sections: Section[] = [
    { key: "starred", title: t("starred"), rows: rows.filter((x) => x.starred) },
    ...systems.map((s) => ({ key: s.id, title: systems.length > 1 ? s.label : t("boards"), rows: rows.filter((x) => !x.starred && x.systemId === s.id) })),
  ].filter((s) => s.rows.length > 0);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  return (
    <AiryScreen testID="kanban.boards" topBar={wide ? <SecTopBar zone="systems" activePath={systems[0] ? `/app/sys/${systems[0].id}` : null} showPlus={false} /> : undefined}>
      <KbTopBar screen="boards" title={t("title")} wide={wide} onBack={back} />
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={c.textMuted} />}>
        {error ? <KbLoadError testID="kanban.boards.load-error" fail={error} onRetry={() => void load()} /> : null}
        {!state && !error ? <Loading testID="kanban.boards.loading" /> : null}
        {state && !error && sections.length === 0 ? (
          <View testID="kanban.boards.empty" style={styles.empty}>
            <Text style={[styles.emptyT, { color: c.text }]}>{t(systems.length ? "noBoards" : "noSystem")}</Text>
            <Text style={[styles.emptyS, { color: c.textDim }]}>{t(systems.length ? "noBoardsSub" : "noSystemSub")}</Text>
          </View>
        ) : null}
        {sections.map((s) => (
          <View key={s.key}>
            <Text style={[styles.sec, { color: c.textDim }]}>{s.title}</Text>
            <View style={[styles.list, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
              {s.rows.map((b, i) => (
                <Pressable
                  key={b.id}
                  testID={`kanban.boards.open.${b.id}`} // ปลายทางเรียก op: boards.get
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/kanban/b/[boardId]", params: { boardId: b.id, sys: b.systemId } })}
                  style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}
                >
                  <View style={styles.mid}>
                    <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                      {b.name}
                    </Text>
                    <Text style={[styles.sub, { color: c.textDim }]}>{t("cards", { n: b.cardCount })}</Text>
                  </View>
                  <Icon name="chevron-right" size={18} color={c.textDim} />
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </AiryScreen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingBottom: 32 },
  sec: { fontSize: 14, lineHeight: 20, fontWeight: "600", paddingTop: 18, paddingBottom: 8, paddingHorizontal: 4 },
  list: { borderRadius: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, paddingVertical: 9, paddingLeft: 16, paddingRight: 14 },
  mid: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  sub: { fontSize: 14, lineHeight: 20 },
  empty: { alignItems: "center", paddingTop: 120, gap: 6 },
  emptyT: { fontSize: 22, lineHeight: 30, fontWeight: "700", textAlign: "center" },
  emptyS: { fontSize: 16, lineHeight: 23, textAlign: "center" },
});
