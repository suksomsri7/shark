// ไทม์ไลน์ของบอร์ด (K7d · N14 · Timeline.png) — รายการช่วงวัน ไม่ใช่ Gantt ลาก · เปิดจากเมนู ⋯ ของบอร์ด "ดูเป็นไทม์ไลน์"
//   params: boardId · ?sys · op: boards.timeline · แตะงาน → แผ่นวันเริ่ม/กำหนดส่ง (op: cards.update) มีย้อนกลับ · คนที่แก้ไม่ได้ = เปิดการ์ด
//   ⋯: ช่วงที่ดู (สัปดาห์/เดือน/3 เดือน) · จัดกลุ่ม · ดูของใคร · งานที่เสร็จแล้ว
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useWideScreen } from "@/src/components/ui/page";
import { kbLoadFail } from "@/src/features/kanban/api";
import { LinkRow, SpanNav } from "@/src/features/kanban/CalPane";
import { tasksWord } from "@/src/features/kanban/calView";
import { useCardPanel, useListCol } from "@/src/features/kanban/CardPanel";
import { Choice, H2 } from "@/src/features/kanban/cardSheets";
import { Empty } from "@/src/features/kanban/HomeBody";
import { PersonFilter } from "@/src/features/kanban/pickPerson";
import { listBottom, PlanFrame, SwitchRow, ValueRow, WhoChip, whoWord } from "@/src/features/kanban/PlanBits";
import { useKbT } from "@/src/features/kanban/strings";
import { RangeSheet, Ticks, TimeRows } from "@/src/features/kanban/TimeRows";
import { lastDue, TIME_GROUPS, ZOOMS, type TimeBar } from "@/src/features/kanban/timeView";
import { KbLoadError, KbSheet } from "@/src/features/kanban/ui";
import { useCard } from "@/src/features/kanban/useCard";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useTimeline } from "@/src/features/kanban/usePlan";
import { useLang } from "@/src/i18n";
import { shortDate } from "@/src/lib/cal-date";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanTimelineScreen() {
  const params = useLocalSearchParams<{ boardId: string; sys?: string }>();
  const { activeTenantId } = useAuth();
  const boardId = one(params.boardId);
  if (!activeTenantId || !boardId) return null;
  return <Timeline key={`${activeTenantId}:${boardId}`} boardId={boardId} sys={one(params.sys) || null} tenantId={activeTenantId} />;
}

type Sheet = "menu" | "zoom" | "group" | "person" | { bar: TimeBar };
function Timeline({ boardId, sys, tenantId }: { boardId: string; sys: string | null; tenantId: string }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const router = useRouter();
  const wide = useWideScreen();
  const ctl = useTimeline({ boardId, sys, tenantId });
  const [sheet, setSheet] = useState<Sheet | null>(null);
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
  const { data, can, systemId } = ctl;
  const to = systemId ? { sys: systemId } : {};
  const { show } = panel;
  const openCard = useCallback((id: string) => (wide ? show(id) : router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: id, ...(systemId ? { sys: systemId } : {}) } })), [wide, show, router, systemId]);
  const press = useCallback((bar: TimeBar) => (can ? setSheet({ bar }) : openCard(bar.id)), [can, openCard]);
  const close = () => setSheet(null);
  const editing = typeof sheet === "object" && sheet ? sheet.bar : null;
  const free = data?.unscheduled ?? 0;
  const week = ctl.zoom === "week", month = ctl.zoom === "month";
  const noDate = free ? <LinkRow testID="kanban.timeline.no-date" title={t("calNoDate")} chip={tasksWord(free, lang)} onPress={() => router.push({ pathname: "/kanban/calendar/[boardId]", params: { boardId, tray: "1", ...to, ...(ctl.who === "me" ? { who: "me" } : ctl.who ? { who: ctl.who.userId, whoName: ctl.who.name } : {}) } })} /> : null;
  /** งานที่ส่งไกลกว่าคำตอบของเซิร์ฟเวอร์ (~12 สัปดาห์): บอกไว้ ไม่ให้เข้าใจว่าไม่มี */
  const far = t("tlFar", { d: shortDate(lastDue(ctl.win), lang) });
  return (
    <PlanFrame
      screen="timeline"
      title={ctl.seen?.name ?? (ctl.blocked ? t("tlWord") : "")}
      sys={systemId}
      onBack={() => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban/b/[boardId]", params: { boardId, ...to } }))}
      onMenu={ctl.seen ? () => setSheet("menu") : undefined}
      blocked={ctl.blocked}
      tenantId={tenantId}
      shelved={ctl.shelved && { board: { id: boardId, name: ctl.seen?.name ?? "", systemId: ctl.systemId ?? "" }, restore: ctl.shelved.restore, onRefresh: ctl.refresh }}
      plan={ctl}
      panel={panel}
      card={card}
      col={col}
      sheets={
        <KbSheet visible={editing ? can : sheet !== null} testID="kanban.timeline.sheet" onClose={close} onBack={() => (sheet === "menu" || editing ? close() : setSheet("menu"))}>
          {sheet === "menu" ? (
            <>
              <H2>{t("tlMenu")}</H2>
              <ValueRow testID="kanban.timeline.menu.zoom" first title={t("tlZoom")} value={t(ZOOMS.find(([k]) => k === ctl.zoom)![1])} onPress={() => setSheet("zoom")} />
              <ValueRow testID="kanban.timeline.menu.group" title={t("groupTitle")} value={t(TIME_GROUPS.find(([k]) => k === ctl.group)![1])} onPress={() => setSheet("group")} />
              <ValueRow testID="kanban.timeline.menu.person" title={t("people")} value={whoWord(ctl.who, t)} onPress={() => setSheet("person")} />
              <SwitchRow testID="kanban.timeline.menu.done" title={t("showDone")} on={ctl.done} onFlip={ctl.setDone} />
            </>
          ) : sheet === "zoom" ? (
            <>
              <H2>{t("tlZoom")}</H2>
              {ZOOMS.map(([k, label], i) => (
                <Choice key={k} testID={`kanban.timeline.zoom.${k}`} first={i === 0} on={ctl.zoom === k} lead={null} title={t(label)} onPress={() => (ctl.setZoom(k), close())} />
              ))}
            </>
          ) : sheet === "group" ? (
            <>
              <H2>{t("groupTitle")}</H2>
              {TIME_GROUPS.map(([k, label], i) => (
                <Choice key={k} testID={`kanban.timeline.group-by.${k}`} first={i === 0} on={ctl.group === k} lead={null} title={t(label)} onPress={() => (ctl.setGroup(k), close())} />
              ))}
            </>
          ) : sheet === "person" ? (
            <PersonFilter
              screen="timeline"
              board={{ id: boardId }}
              tenantId={tenantId}
              getSystems={async () => (systemId ? [{ id: systemId }] : [])}
              me={ctl.me}
              value={ctl.who}
              mine={() => (ctl.setWho("me"), close())}
              onPick={(p) => (ctl.setWho(p), close())}
            />
          ) : editing ? (
            <RangeSheet key={editing.id} bar={editing} today={ctl.today} onSave={(p) => (ctl.setRange(editing, p), close())} onOpen={() => (close(), openCard(editing.id))} onClose={close} />
          ) : null}
        </KbSheet>
      }
    >
      <Animated.View style={col}>
        <WhoChip screen="timeline" who={ctl.who} onClear={() => ctl.setWho(null)} />
        <View style={styles.nav}>
          <SpanNav screen="timeline" title={ctl.title} prev={t(week ? "weekPrev" : month ? "prevMonth" : "prevSpan")} next={t(week ? "weekNext" : month ? "nextMonth" : "nextSpan")} onShift={ctl.shift} onToday={ctl.goToday} />
        </View>
        {ctl.lines.length ? <Ticks win={ctl.win} today={ctl.today} /> : null}
      </Animated.View>
      {!data ? (
        <View style={styles.state}>{ctl.state.error !== null ? <KbLoadError testID="kanban.timeline.load-error" fail={kbLoadFail(ctl.state.error)} onRetry={ctl.retry} /> : <Loading testID="kanban.timeline.loading" />}</View>
      ) : (
        <TimeRows
          lines={ctl.lines}
          col={col}
          openId={panel.open ? panel.item : null}
          bottom={listBottom(ctl.fail)}
          refreshing={ctl.refreshing}
          onRefresh={() => void ctl.refresh()}
          onPress={press}
          footer={
            <>
              <Text style={[styles.hint, { color: c.textDim }]}>{[can ? t("tlHint") : "", far].filter(Boolean).join("\n")}</Text>
              {noDate}
            </>
          }
          empty={
            <View style={styles.fill}>
              {noDate}
              <Empty testID="kanban.timeline.empty" icon="calendar" title={t("tlEmpty")} sub={`${t("tlEmptySub")}\n${far}`} />
            </View>
          }
        />
      )}
    </PlanFrame>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  nav: { paddingHorizontal: 20, marginTop: -4 }, // แบบ: แถบช่วงห่างหัวจอ 6
  hint: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 12 },
});
