// ปฏิทินของบอร์ด (K7d · N13 · Calendar.png) — เปิดจากเมนู ⋯ ของบอร์ด "ดูเป็นปฏิทิน"
//   params: boardId · ?sys · ?tray=1 (เปิดแผ่น "ยังไม่กำหนดวัน" เลย — มาจากไทม์ไลน์) · ?who=me | <userId>&whoName= (ตัวกรองคนของไทม์ไลน์ ให้จำนวนตรงกัน)
//   เลือกวัน → งานของวันนั้น → แตะ = เปิดการ์ด (แท็บเล็ต = แผงเลื่อนจากขวา) · ยังไม่กำหนดวัน → แตะงาน → เลือกวัน (op: cards.setDue) มีย้อนกลับ
//   ⋯: ดูของใคร · งานที่เสร็จแล้ว · งานจากระบบอื่น (อ่านอย่างเดียว) · ไม่มีท่าลาก
import { useEffect, useState } from "react";
import { FlatList, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { useWideScreen } from "@/src/components/ui/page";
import { CalPane, LinkRow } from "@/src/features/kanban/CalPane";
import { tasksWord, type Who } from "@/src/features/kanban/calView";
import { useCardPanel, useListCol } from "@/src/features/kanban/CardPanel";
import { DuePick, H2 } from "@/src/features/kanban/cardSheets";
import { PersonFilter } from "@/src/features/kanban/pickPerson";
import { listBottom, PlanFrame, SwitchRow, ValueRow, WhoChip, whoWord } from "@/src/features/kanban/PlanBits";
import { useKbT } from "@/src/features/kanban/strings";
import { KbSheet, Opt, SubHead } from "@/src/features/kanban/ui";
import { useCard } from "@/src/features/kanban/useCard";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useBoardCal } from "@/src/features/kanban/usePlan";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanCalendarScreen() {
  const params = useLocalSearchParams<{ boardId: string; sys?: string; tray?: string; who?: string; whoName?: string }>();
  const { activeTenantId } = useAuth();
  const boardId = one(params.boardId);
  if (!activeTenantId || !boardId) return null;
  const id = one(params.who);
  const who: Who = id === "me" ? "me" : id ? { userId: id, name: one(params.whoName) } : null;
  return <BoardCalendar key={`${activeTenantId}:${boardId}`} boardId={boardId} sys={one(params.sys) || null} tenantId={activeTenantId} tray={one(params.tray) === "1"} who={who} />;
}

type Sheet = "menu" | "person" | "tray" | { due: string };
function BoardCalendar({ boardId, sys, tenantId, tray: startTray, who }: { boardId: string; sys: string | null; tenantId: string; tray: boolean; who: Who }) {
  const t = useKbT();
  const lang = useLang();
  const router = useRouter();
  const wide = useWideScreen();
  const ctl = useBoardCal({ boardId, sys, tenantId, who });
  const [sheet, setSheet] = useState<Sheet | null>(startTray ? "tray" : null);
  const panel = useCardPanel<string>();
  const col = useListCol(panel);
  const card = useCard({ cardId: wide ? panel.item : null, sys: ctl.systemId, tenantId });
  useLekaaFabHidden(true);
  const shut = !!ctl.shelved;
  const { close: closePanel } = panel;
  useEffect(() => {
    if (!shut) return;
    closePanel();
    setSheet(null); // กู้คืนแล้วแผ่นเดิมไม่เด้งกลับ
  }, [shut, closePanel]);
  useLateFails(tenantId, ctl.warn);
  const { data, can } = ctl;
  const to = ctl.systemId ? { sys: ctl.systemId } : {};
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban/b/[boardId]", params: { boardId, ...to } }));
  const openCard = (id: string) => (wide ? panel.show(id) : router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: id, ...to } }));
  const close = () => setSheet(null);
  const tray = data?.tray ?? [];
  const picking = typeof sheet === "object" && sheet ? tray.find((x) => x.id === sheet.due) : undefined;
  /** ใบสะท้อน (วันอยู่ที่ต้นฉบับ) และคนที่แก้ไม่ได้ = เปิดการ์ดแทน */
  const tap = (id: string) => {
    if (can && !ctl.mirrored(id)) return setSheet({ due: id });
    close();
    openCard(id);
  };
  const shown = sheet === "tray" ? !!data : typeof sheet === "object" && sheet ? !!picking && can : sheet !== null;
  return (
    <PlanFrame
      screen="calendar"
      title={ctl.seen?.name ?? (ctl.blocked ? t("calWord") : "")}
      sys={ctl.systemId}
      onBack={back}
      onMenu={ctl.seen ? () => setSheet("menu") : undefined}
      blocked={ctl.blocked}
      tenantId={tenantId}
      shelved={ctl.shelved && { board: { id: boardId, name: ctl.seen?.name ?? "", systemId: ctl.systemId ?? "" }, restore: ctl.shelved.restore, onRefresh: ctl.refresh }}
      plan={ctl}
      panel={panel}
      card={card}
      col={col}
      sheets={
        <KbSheet visible={shown} testID="kanban.calendar.sheet" onClose={close} onBack={() => (sheet === "person" ? setSheet("menu") : picking ? setSheet("tray") : close())}>
          {sheet === "menu" ? (
            <>
              <H2>{t("calMenu")}</H2>
              <ValueRow testID="kanban.calendar.menu.person" first title={t("people")} value={whoWord(ctl.who, t)} onPress={() => setSheet("person")} />
              <SwitchRow testID="kanban.calendar.menu.done" title={t("showDone")} on={ctl.done} onFlip={ctl.setDone} />
              <SwitchRow testID="kanban.calendar.menu.other" title={t("calShowOther")} on={ctl.ext} onFlip={ctl.setExt} />
            </>
          ) : sheet === "person" ? (
            <PersonFilter
              screen="calendar"
              board={{ id: boardId }}
              tenantId={tenantId}
              getSystems={async () => (ctl.systemId ? [{ id: ctl.systemId }] : [])}
              me={ctl.me}
              value={ctl.who}
              mine={() => (ctl.setWho("me"), close())}
              onPick={(p) => (ctl.setWho(p), close())}
            />
          ) : sheet === "tray" ? (
            <>
              <H2>{`${t("calNoDate")}  ${tasksWord(tray.length, lang)}`}</H2>
              <FlatList
                testID="kanban.calendar.tray-list"
                data={tray}
                keyExtractor={(x) => x.id}
                style={styles.list}
                showsVerticalScrollIndicator={false}
                renderItem={({ item: x, index }) => <Opt testID={`kanban.calendar.tray.${x.id}`} first={index === 0} title={x.title} sub={[x.column, ...x.people].filter(Boolean).join(" · ")} go onPress={() => tap(x.id)} />}
              />
            </>
          ) : picking ? (
            <>
              <SubHead title={picking.title} onBack={() => setSheet("tray")} />
              {/* op: cards.setDue */}
              <DuePick key={picking.id} cur={null} day={ctl.nav.day > ctl.today ? ctl.nav.day : undefined} onSave={(iso) => iso && ctl.schedule(picking.id, iso)} onClose={close} />
            </>
          ) : null}
        </KbSheet>
      }
    >
      <CalPane
        ctl={ctl}
        col={col}
        openId={panel.open ? panel.item : null}
        bottom={listBottom(ctl.fail)}
        chips={<WhoChip screen="calendar" who={ctl.who} onClear={() => ctl.setWho(null)} />}
        under={tray.length ? <LinkRow testID="kanban.calendar.tray" title={t("calNoDate")} sub={t(can ? "calNoDateSub" : "calNoDateSubView")} chip={tasksWord(tray.length, lang)} onPress={() => setSheet("tray")} /> : null}
        onPress={openCard}
      />
    </PlanFrame>
  );
}

const styles = StyleSheet.create({ list: { flexGrow: 0, flexShrink: 1 } });
