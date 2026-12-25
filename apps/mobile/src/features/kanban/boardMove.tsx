// แผ่น "ย้ายไปบอร์ดอื่น" ของการ์ด (op cards.moveToBoard) — บอร์ด → คอลัมน์ แล้วส่ง · แผ่นค้างจนรู้ผล ล้ม = บอกในแผ่น
//   ปลายทาง = บอร์ดระบบเดียวกันที่เซิร์ฟเวอร์บอกว่าเพิ่มการ์ดได้ (boards.list viewerCan.createCard)
import { useRef, useState, type RefObject } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { kbErrorText, newKey } from "./api";
import { SheetWait, useSheetLoad } from "./cardSheets";
import type { KbColumn } from "./model";
import { addAttempt } from "./net";
import { useKbT } from "./strings";
import { Opt, SubHead } from "./ui";
import type { CardCtl } from "./useCard";

type To = { id: string; name: string; /** ทุกคนในร้านดูบอร์ดนี้ได้ */ open: boolean };

/** `step` = ปุ่มย้อนของ Android ถอยทีละขั้น */
export function BoardMove({ ctl, step, onBack, onClose }: { ctl: CardCtl; step: RefObject<() => void>; onBack: () => void; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const [boards, setBoards] = useState<To[]>([]);
  const [to, setTo] = useState<To | null>(null);
  const { state, again } = useSheetLoad(async () => setBoards(await ctl.otherBoards()));
  step.current = to ? () => setTo(null) : onBack;
  if (to) return <Columns key={to.id} ctl={ctl} to={to} onBack={() => setTo(null)} onClose={onClose} />;
  return (
    <>
      <SubHead title={t("moveBoardTitle")} onBack={onBack} />
      {state !== "ok" ? (
        <SheetWait id="to-board" state={state} again={again} />
      ) : (
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          {boards.map((b, i) => (
            <Opt key={b.id} testID={`kanban.to-board.${b.id}`} first={i === 0} title={b.name} go onPress={() => setTo(b)} />
          ))}
          {boards.length ? null : <Text testID="kanban.to-board.none" style={[styles.note, { color: c.textDim }]}>{t("noOtherBoard")}</Text>}
        </ScrollView>
      )}
    </>
  );
}

function Columns({ ctl, to, onBack, onClose }: { ctl: CardCtl; to: To; onBack: () => void; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const [cols, setCols] = useState<KbColumn[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const sent = useRef(false); // แตะสองคอลัมน์ติดกันก่อนจอวาดใหม่ = คำสั่งเดียว
  const [error, setError] = useState<string | null>(null);
  const [attempt] = useState(() => addAttempt(newKey));
  const { state, again } = useSheetLoad(async () => setCols(await ctl.columnsOf(to.id)));
  const move = async (x: KbColumn) => {
    if (sent.current) return;
    sent.current = true;
    setBusy(x.id);
    setError(null);
    try {
      await ctl.store?.moveToBoard({ boardId: to.id, column: { id: x.id, name: x.name, isDoneColumn: x.isDoneColumn } }, attempt.keyFor(x.id, to.id));
      attempt.settled();
      onClose();
    } catch (e) {
      attempt.settled(e);
      setError(kbErrorText(e));
      setBusy(null);
      sent.current = false;
    }
  };
  return (
    <>
      <SubHead title={to.name} onBack={onBack} />
      {state !== "ok" ? (
        <SheetWait id="to-column" state={state} again={again} />
      ) : (
        <>
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {cols.map((x, i) => (
              // op: cards.moveToBoard — ไปท้ายคอลัมน์
              <Opt key={x.id} testID={`kanban.to-column.${i}`} first={i === 0} title={x.name} sub={busy === x.id ? t("movingCard") : undefined} onPress={() => void move(x)} />
            ))}
          </ScrollView>
          {error ? (
            <Text testID="kanban.to-column.error" accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
              {error}
            </Text>
          ) : null}
          <Text style={[styles.note, { color: c.textDim }]}>{cols.length ? t(to.open ? "moveBoardOpen" : "moveBoardNote", { board: to.name }) : t("noColumns")}</Text>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 10 },
  err: { fontSize: 16, lineHeight: 22, paddingTop: 10 },
});
