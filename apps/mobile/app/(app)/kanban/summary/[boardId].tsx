// สรุปของบอร์ด (K6a · Summary.png) — เปิดจากเมนู ⋯ ของบอร์ดและของจอรายการ · อ่านอย่างเดียว ผู้ดูก็เห็น
//   เซิร์ฟเวอร์ K3f = op boards.summary ทั้งหมด (รายสัปดาห์รวมที่เก็บเข้าคลัง) · รุ่นก่อน:
//   งานค้าง = op overview ของบอร์ดนี้ (เท่ากับตัวเลขบนหน้าแรกและภาพรวม · ไม่นับใบสะท้อน ⇒ อาจน้อยกว่าจำนวนใบที่เห็นบนบอร์ด) · งานที่เสร็จ = op boards.get
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { kbLoadFail, openCards, readSummary, type KbLoadFail } from "@/src/features/kanban/api";
import { Bars, Kpis } from "@/src/features/kanban/Numbers";
import { LIST_MAX } from "@/src/features/kanban/panel";
import { UndoBar } from "@/src/features/kanban/sheets";
import { useKbT } from "@/src/features/kanban/strings";
import { summarize, type BoardSummary, type OpenCard } from "@/src/features/kanban/summary";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { KbLoadError } from "@/src/features/kanban/ui";
import { useBoard } from "@/src/features/kanban/useBoard";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanSummaryScreen() {
  const params = useLocalSearchParams<{ boardId: string; sys?: string }>();
  const { activeTenantId } = useAuth();
  const boardId = one(params.boardId);
  if (!activeTenantId || !boardId) return null;
  return <Summary key={boardId} boardId={boardId} sys={one(params.sys) || null} activeTenantId={activeTenantId} />;
}

function Summary({ boardId, sys, activeTenantId }: { boardId: string; sys: string | null; activeTenantId: string }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const router = useRouter();
  const wide = useWideScreen();
  const [tenantId] = useState(activeTenantId);
  const sameShop = tenantId === activeTenantId;
  const b = useBoard(boardId, sys, tenantId);
  const { data, load } = b;
  useLekaaFabHidden(true);
  useFocusEffect(
    useCallback(() => {
      if (!sameShop) {
        router.dismissTo("/kanban");
        return;
      }
      void load();
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void load(true);
      });
      return () => sub.remove();
    }, [load, sameShop, router]),
  );
  const { systemId } = b;
  const [open, setOpen] = useState<OpenCard[] | null>(null);
  const [ready, setReady] = useState<BoardSummary | null>(null); // เซิร์ฟเวอร์คิดให้ (K3f)
  const [bad, setBad] = useState<KbLoadFail | null>(null);
  // อ่านงานค้างใหม่ทุกครั้งที่บอร์ดโหลดใหม่ — ตัวเลขสองส่วนมาจากเวลาใกล้กัน · ผลเก่าไม่ทับผลใหม่
  useEffect(() => {
    if (!data || !systemId) return;
    let on = true;
    const scope = { tenantId, systemId };
    const read = async () => {
      const s = data.sets ? await readSummary(scope, boardId) : null;
      return { s, l: s ? null : await openCards(scope, boardId) };
    };
    read().then(
      ({ s, l }) => {
        if (!on) return;
        setReady(s);
        if (l) setOpen(l);
        setBad(null);
      },
      (e) => (on ? setBad(kbLoadFail(e)) : undefined),
    );
    return () => void (on = false);
  }, [data, systemId, tenantId, boardId]);
  const sum = useMemo(() => ready ?? (data && open ? summarize(data.columns, open, data.now, lang) : null), [ready, data, open, lang]);
  const fail = b.error ?? (sum ? null : bad);
  if (!sameShop) return null;
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban/b/[boardId]", params: { boardId, ...(b.systemId ? { sys: b.systemId } : {}) } }));
  return (
    <AiryScreen testID="kanban.summary" topBar={wide ? <SecTopBar zone="systems" activePath={b.systemId ? `/app/sys/${b.systemId}` : null} showPlus={false} /> : undefined}>
      <View style={[styles.root, wide && styles.center]}>
        <KbTopBar screen="summary" title={data ? t("summaryTitle", { board: data.name }) : ""} wide={wide} onBack={back} />
        {!sum ? (
          <View style={styles.state}>{fail ? <KbLoadError testID="kanban.summary.load-error" fail={fail} onRetry={() => void load()} /> : <Loading testID="kanban.summary.loading" />}</View>
        ) : (
          <ScrollView testID="kanban.summary.body" style={styles.root} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={b.refreshing} onRefresh={() => void b.refresh()} tintColor={c.textMuted} />}>
            <Kpis
              screen="summary"
              items={[
                { id: "open", n: sum.open, label: t("kpiOpen") },
                { id: "late", n: sum.late, label: t("overdue"), late: true },
                { id: "done", n: sum.doneWeek, label: t("kpiDone") },
                { id: "nobody", n: sum.noOwner, label: t("noOwner") },
              ]}
            />
            <Bars testID="kanban.summary.weeks" title={t("weeksTitle")} rows={sum.weeks} />
            <Bars testID="kanban.summary.columns" title={t("columnsTitle")} rows={sum.columns} />
            <Text style={[styles.note, { color: c.textDim }]}>{t(ready ? "summaryNoteAll" : "summaryNote")}</Text>
          </ScrollView>
        )}
        {/* ดึงโหลดใหม่ไม่สำเร็จ = ตัวเลขเดิมยังอยู่ */}
        <UndoBar screen="overview" bar={b.bar} canUndo={false} onUndo={() => {}} onClose={b.closeBar} wide={false} bottom={CTA_BOTTOM} />
      </View>
    </AiryScreen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { width: "100%", maxWidth: LIST_MAX, alignSelf: "center" },
  state: { flex: 1, paddingHorizontal: 20 },
  page: { paddingHorizontal: 20, paddingBottom: 40 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 14 },
});
