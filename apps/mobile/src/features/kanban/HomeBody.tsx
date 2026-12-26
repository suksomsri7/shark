// เนื้อของหน้าแรกบอร์ดงาน: งานของฉัน (Main.png) · งานเข้า (Inbox.png) · บอร์ด (Boards.png) · จอว่าง (Empty.png)
import { memo, useRef, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { Icon, type IconName } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { shadow, useTheme } from "@/src/theme/index";
import { Tick } from "./CardBody";
import { lateColors } from "./colors";
import { agoText, byBranch, groupTasks, taskChip, type GroupKey, type HomeBoard, type InboxItem } from "./home";
import type { HomeData } from "./homeStore";
import { useKbT, type KbKey } from "./strings";

const GROUP: Record<GroupKey, KbKey> = { overdue: "overdue", today: "today", week: "thisWeek", later: "later", none: "noDate" };

export function Sec({ title, n, late = false }: { title: string; n?: number | string; late?: boolean }) {
  const { c } = useTheme();
  const color = late ? lateColors(c).fg : c.textDim;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={n === undefined ? title : `${title} ${n}`} style={styles.sec}>
      <Text style={[styles.secT, { color }]}>{title}</Text>
      {n === undefined ? null : <Text style={[styles.secT, { color }]}>{n}</Text>}
    </View>
  );
}
export function List({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <View style={[styles.list, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>{children}</View>;
}
export function Chip({ text, late = false, line = false, on = false }: { text: string; late?: boolean; /** กรอบบาง ไม่มีพื้น (.chip.line) */ line?: boolean; /** อยู่บนแถวที่เลือก (พื้นเทา) */ on?: boolean }) {
  const { c } = useTheme();
  const red = lateColors(c);
  return (
    <View style={[styles.chip, line ? { borderWidth: 1, borderColor: c.divider } : { backgroundColor: late ? red.bg : on ? c.surface : c.chip.bg }]}>
      <Text style={[styles.chipT, { color: late ? red.fg : line ? c.textDim : c.text }]}>{text}</Text>
    </View>
  );
}
const corners = (first: boolean, last: boolean) => [first && styles.top, last && styles.bottom];

export function Empty({ testID, icon = "check", title, sub }: { testID: string; icon?: IconName; title: string; sub?: string }) {
  const { c } = useTheme();
  return (
    <View testID={testID} style={styles.empty}>
      <View style={[styles.emptyI, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
        <Icon name={icon} size={30} />
      </View>
      <Text style={[styles.emptyT, { color: c.text }]}>{title}</Text>
      {sub ? <Text style={[styles.emptyS, { color: c.textDim }]}>{sub}</Text> : null}
    </View>
  );
}

type Task = NonNullable<HomeData["tasks"]>[number];

export function TaskList({ tasks, now, openId, onOpen, onDone }: { tasks: Task[]; now: number; openId: string | null; onOpen: (t: Task) => void; onDone: (id: string) => void }) {
  const t = useKbT();
  return (
    <>
      {groupTasks(tasks, now).map((g) => (
        <View key={g.key} testID={`kanban.home.group.${g.key}`}>
          <Sec title={t(GROUP[g.key])} n={g.rows.filter((x) => !x.done).length} late={g.key === "overdue"} />
          <List>
            {g.rows.map((x, i) => (
              <TaskRow key={x.id} task={x} now={now} first={i === 0} last={i === g.rows.length - 1} on={x.id === openId} onOpen={onOpen} onDone={onDone} />
            ))}
          </List>
        </View>
      ))}
    </>
  );
}
/** วงกลมกับเนื้อแถวเป็นปุ่มแยกกัน (โปรแกรมอ่านจอเข้าถึงได้ทั้งคู่) · ติ๊กไม่ได้ = ไม่มีวงกลม · เพิ่งติ๊ก = ขีดฆ่าค้างไว้ แตะวงกลมซ้ำ = ย้อนกลับ */
const TaskRow = memo(function TaskRow({ task, now, first, last, on, onOpen, onDone }: { task: Task; now: number; first: boolean; last: boolean; on: boolean; onOpen: (t: Task) => void; onDone: (id: string) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const due = taskChip(task.dueAt, now, lang);
  const where = `${task.boardName} · ${task.columnName}`;
  return (
    <View style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }, on && [{ backgroundColor: c.chip.bg }, ...corners(first, last)]]}>
      {task.tick ? (
        // op: cards.complete · แตะซ้ำ: undo
        <Pressable testID={`kanban.home.done.${task.id}`} onPress={() => onDone(task.id)} accessibilityRole="checkbox" accessibilityState={{ checked: task.done }} accessibilityLabel={`${t(task.done ? "markUndone" : "markDone")} ${task.title}`} style={styles.ck}>
          <Tick done={task.done} />
        </Pressable>
      ) : null}
      <Pressable testID={`kanban.home.task.${task.id}`} onPress={() => onOpen(task)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={[task.title, where, due?.text].filter(Boolean).join(" ")} accessibilityHint={t("openHint")} style={[styles.main, !task.tick && styles.noTick]}>
        <View style={styles.mid}>
          <Text style={[styles.t, { color: task.done ? c.textDim : c.text }, task.done && styles.strike]} numberOfLines={2}>
            {task.title}
          </Text>
          <Text style={[styles.s, { color: c.textDim }]} numberOfLines={1}>
            {where}
          </Text>
        </View>
        {due ? <Chip text={due.text} late={due.tone === "late" && !task.done} on={on} /> : null}
      </Pressable>
    </View>
  );
});

export function InboxList({ items, now, canPlace, onOpen, onPlace, onDrop }: { items: InboxItem[]; now: number; canPlace: (x: InboxItem) => boolean; onOpen: (x: InboxItem) => void; onPlace: (x: InboxItem) => void; onDrop: (id: string) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <>
      <Text style={[styles.s, styles.lead, { color: c.textDim }]}>{t("inboxNote")}</Text>
      <List>
        {items.map((x, i) => (
          <InboxRow key={x.id} item={x} now={now} first={i === 0} last={i === items.length - 1} canPlace={canPlace(x)} onOpen={onOpen} onPlace={onPlace} onDrop={onDrop} />
        ))}
      </List>
      <Text style={[styles.s, styles.hint, { color: c.textDim }]}>{t("inboxHint")}</Text>
    </>
  );
}
export const sourceText = (t: ReturnType<typeof useKbT>, x: InboxItem) => t(`src${x.source}`);

/** ปัดซ้ายเลยครึ่งปุ่มแล้วปล่อย = ทิ้งเลย มีแถบย้อนกลับ · ทางแตะ: แตะแถว → "ไม่เอาแล้ว" */
const DROP_W = 94;
function InboxRow({ item, now, first, last, canPlace, onOpen, onPlace, onDrop }: { item: InboxItem; now: number; first: boolean; last: boolean; canPlace: boolean; onOpen: (x: InboxItem) => void; onPlace: (x: InboxItem) => void; onDrop: (id: string) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const gone = useRef(false);
  return (
    <ReanimatedSwipeable
      testID={`kanban.inbox.swipe.${item.id}`}
      containerStyle={[styles.swipe, ...corners(first, last)]}
      friction={1}
      rightThreshold={DROP_W / 2}
      dragOffsetFromRightEdge={12}
      renderRightActions={() => (
        <View style={[styles.drop, { backgroundColor: c.danger.bg }]}>
          <Icon name="trash-2" size={20} color={c.danger.fg} />
          <Text style={[styles.dropT, { color: c.danger.fg }]}>{t("drop")}</Text>
        </View>
      )}
      onSwipeableWillOpen={() => {
        if (gone.current) return;
        gone.current = true;
        onDrop(item.id); // op: inbox.dismiss
      }}
    >
      <View style={[styles.row, styles.pad, { backgroundColor: c.surface }, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
        <Pressable
          testID={`kanban.inbox.item.${item.id}`}
          onPress={() => onOpen(item)}
          accessibilityRole="button"
          accessibilityActions={[{ name: "delete", label: t("dismiss") }]}
          onAccessibilityAction={(e) => (e.nativeEvent.actionName === "delete" ? onDrop(item.id) : undefined)}
          style={styles.main}
        >
          <View style={styles.mid}>
            <Text style={[styles.t, { color: c.text }]} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={[styles.s, { color: c.textDim }]} numberOfLines={1}>
              {[sourceText(t, item), agoText(item.createdAt, now, lang)].filter(Boolean).join(" · ")}
            </Text>
          </View>
        </Pressable>
        {canPlace ? (
          // แผ่นเลือกบอร์ด (op: inbox.move)
          <Pressable testID={`kanban.inbox.place.${item.id}`} onPress={() => onPlace(item)} accessibilityRole="button" accessibilityLabel={`${t("toBoard")} ${item.title}`} style={styles.toHit}>
            <View style={[styles.to, { backgroundColor: c.chip.bg }]}>
              <Text style={[styles.toT, { color: c.text }]}>{t("toBoard")}</Text>
            </View>
          </Pressable>
        ) : null}
      </View>
    </ReanimatedSwipeable>
  );
}

/** ติดดาว → สาขาละกลุ่ม → ทั้งกิจการ (เซิร์ฟเวอร์รุ่นก่อนไม่บอกชื่อสาขา = "บอร์ดของสาขา" กลุ่มเดียว) · หลายระบบ = แยกตามชื่อระบบ */
export function BoardList({ data, onOpen }: { data: HomeData; onOpen: (b: HomeBoard) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const rows = data.boards ?? [];
  const systems = data.systems ?? [];
  const rest = rows.filter((x) => !x.starred);
  const sections = [
    { key: "starred", title: t("starred"), rows: rows.filter((x) => x.starred) },
    ...(systems.length > 1
      ? systems.map((s) => ({ key: s.id, title: s.label, rows: rest.filter((x) => x.systemId === s.id) }))
      : [
          ...byBranch(rest).map((x) => ({ key: x.key, title: x.name ?? t("branchBoards"), rows: x.rows })),
          { key: "shop", title: t("wholeShop"), rows: rest.filter((x) => !x.unitId) },
        ]),
  ].filter((s) => s.rows.length > 0);
  const { counts } = data;
  return (
    <>
      {sections.map((s) => (
        <View key={s.key}>
          <Sec title={s.title} />
          <List>
            {s.rows.map((b, i) => {
              const n = counts && counts !== "none" ? counts[b.id] : null;
              const sub = n ? t("open", { n: n.open }) : counts ? t("cards", { n: b.cardCount }) : " "; // ยังโหลดอยู่ = เว้นบรรทัดไว้ แถวไม่กระตุก
              return (
                <Pressable
                  key={b.id}
                  testID={`kanban.boards.open.${b.id}`} // ปลายทางเรียก op: boards.get
                  accessibilityRole="button"
                  onPress={() => onOpen(b)}
                  style={[styles.row, styles.pad, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}
                >
                  <View style={styles.mid}>
                    <Text style={[styles.t, { color: c.text }]} numberOfLines={1}>
                      {b.name}
                    </Text>
                    <Text style={[styles.s, { color: c.textDim }]}>{sub}</Text>
                  </View>
                  {n?.late ? <Chip late text={t("lateCount", { n: n.late })} /> : null}
                  <Icon name="chevron-right" size={18} color={c.textDim} />
                </Pressable>
              );
            })}
          </List>
        </View>
      ))}
    </>
  );
}

const R = 20;
const styles = StyleSheet.create({
  sec: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 18, paddingBottom: 8, paddingHorizontal: 4 },
  secT: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  list: { borderRadius: R },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, paddingLeft: 8, paddingRight: 14 },
  pad: { paddingLeft: 16 },
  top: { borderTopLeftRadius: R, borderTopRightRadius: R },
  bottom: { borderBottomLeftRadius: R, borderBottomRightRadius: R },
  ck: { width: 44, alignSelf: "stretch", minHeight: 44, alignItems: "center", justifyContent: "center" },
  strike: { textDecorationLine: "line-through" },
  main: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 61, paddingVertical: 9 },
  noTick: { paddingLeft: 8 },
  mid: { flex: 1, minWidth: 0 },
  // paddingTop เผื่อวรรณยุกต์ชั้นบน (ดู CardView)
  t: { fontSize: 16, lineHeight: 21.6, fontWeight: "600", paddingTop: 4, marginTop: -4 },
  s: { fontSize: 14, lineHeight: 19.6 },
  chip: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  chipT: { fontSize: 13, lineHeight: 18, fontWeight: "600", paddingTop: 3, marginTop: -3 },
  // ── งานเข้า ──
  lead: { paddingTop: 16, paddingBottom: 10, paddingHorizontal: 4 },
  hint: { textAlign: "center", paddingTop: 14 },
  swipe: { overflow: "hidden" },
  drop: { width: DROP_W, alignItems: "center", justifyContent: "center", gap: 2 },
  dropT: { fontSize: 13, lineHeight: 18, fontWeight: "700" },
  toHit: { minHeight: 44, justifyContent: "center" },
  to: { height: 36, borderRadius: 10, paddingHorizontal: 12, justifyContent: "center" },
  toT: { fontSize: 16, lineHeight: 22 },
  // ── จอว่าง ──
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingBottom: 86 },
  emptyI: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  emptyT: { fontSize: 22, lineHeight: 28.6, fontWeight: "700", textAlign: "center", paddingTop: 18 },
  emptyS: { fontSize: 16, lineHeight: 22.4, textAlign: "center", paddingTop: 6 },
});
