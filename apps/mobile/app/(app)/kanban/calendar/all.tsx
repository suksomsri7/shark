// ปฏิทินงานรวม (K7d · N22) — ทุกบอร์ดของระบบบอร์ดงานหนึ่งใบ · เปิดจากเมนู ⋯ ของระบบ · โครงเดียวกับปฏิทินของบอร์ด + ป้ายเลือกบอร์ด
//   op: calendar (อ่านอย่างเดียว ไม่ส่งงานที่ยังไม่กำหนดวันและงานจากระบบอื่น ⇒ ไม่มีสองส่วนนั้น) · แตะงาน = เปิดการ์ด แก้วันได้ที่นั่น
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { useWideScreen } from "@/src/components/ui/page";
import { CalPane } from "@/src/features/kanban/CalPane";
import { useCardPanel, useListCol } from "@/src/features/kanban/CardPanel";
import { Choice, H2 } from "@/src/features/kanban/cardSheets";
import { listBottom, PlanFrame, SwitchRow } from "@/src/features/kanban/PlanBits";
import { useKbT } from "@/src/features/kanban/strings";
import { KbSheet, Pills } from "@/src/features/kanban/ui";
import { useCard } from "@/src/features/kanban/useCard";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useAllCal } from "@/src/features/kanban/usePlan";
import { useAuth } from "@/src/lib/auth-context";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanAllCalendarScreen() {
  const params = useLocalSearchParams<{ sys?: string }>();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const sys = one(params.sys);
  useEffect(() => {
    if (activeTenantId && !sys) router.replace("/kanban");
  }, [activeTenantId, sys, router]);
  if (!activeTenantId || !sys) return null;
  return <AllCalendar key={`${activeTenantId}:${sys}`} tenantId={activeTenantId} sys={sys} />;
}

function AllCalendar({ tenantId, sys }: { tenantId: string; sys: string }) {
  const t = useKbT();
  const router = useRouter();
  const wide = useWideScreen();
  const ctl = useAllCal({ sys, tenantId });
  const [sheet, setSheet] = useState<"menu" | "board" | null>(null);
  const panel = useCardPanel<string>();
  const col = useListCol(panel);
  const card = useCard({ cardId: wide ? panel.item : null, sys, tenantId });
  useLekaaFabHidden(true);
  useLateFails(tenantId, ctl.warn);
  const close = () => setSheet(null);
  const name = ctl.board ? (ctl.boards?.find((b) => b.id === ctl.board)?.name ?? t("boardWord")) : t("allBoards");
  return (
    <PlanFrame
      screen="calendar"
      title={t("calendarAll")}
      sys={sys}
      onBack={() => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban", params: { sys } }))}
      onMenu={ctl.seen ? () => setSheet("menu") : undefined}
      blocked={ctl.blocked}
      tenantId={tenantId}
      plan={ctl}
      panel={panel}
      card={card}
      col={col}
      sheets={
        <KbSheet visible={sheet !== null} testID="kanban.calendar.sheet" onClose={close}>
          {sheet === "menu" ? (
            <>
              <H2>{t("calMenu")}</H2>
              <SwitchRow testID="kanban.calendar.menu.done" first title={t("showDone")} on={ctl.done} onFlip={ctl.setDone} />
            </>
          ) : (
            <>
              <H2>{t("repBoard")}</H2>
              <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
                <Choice testID="kanban.calendar.board.any" first on={!ctl.board} lead={null} title={t("allBoards")} onPress={() => (ctl.setBoard(null), close())} />
                {(ctl.boards ?? []).map((b) => (
                  <Choice key={b.id} testID={`kanban.calendar.board.${b.id}`} first={false} on={ctl.board === b.id} lead={null} title={b.name} onPress={() => (ctl.setBoard(b.id), close())} />
                ))}
              </ScrollView>
            </>
          )}
        </KbSheet>
      }
    >
      <CalPane
        ctl={ctl}
        col={col}
        openId={panel.open ? panel.item : null}
        bottom={listBottom(ctl.fail)}
        chips={<Pills testID="kanban.calendar.pick" items={[{ key: "board", label: name, down: true, a11y: `${t("repBoard")}: ${name}` }]} value={null} onChange={() => setSheet("board")} />}
        onPress={(id) => (wide ? panel.show(id) : router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: id, sys } }))}
      />
    </PlanFrame>
  );
}

const styles = StyleSheet.create({ list: { flexGrow: 0, flexShrink: 1 } });
