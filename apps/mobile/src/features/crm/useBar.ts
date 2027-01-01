// แถบข้อความล่างจอ (ผลการทำ · ย้อนกลับ · ข้อผิดพลาด) หายเอง: 5 วินาที · ข้อความล้ม 7 วินาทีนับจากตอนที่จอนี้ถูกเห็น
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { crmErrorText, failText } from "./api";
import type { LateMove, MoveNotice, MoveOp } from "./moves";
import { codeOf, unanswered, unsureOf } from "./net";
import { onSheetsClosed, sheetsOpen } from "./sheetSend";
import type { CrmT } from "./strings";

export type Bar = { id: number; text: string; bad?: boolean; undo?: () => void };
const BAR_MS = 5000;
/** จอเลื่อนเข้ากินเวลาราวครึ่งวินาที ⇒ เห็นจริงเกิน 6 วินาที */
export const BAD_BAR_MS = 7000;

/** `leave` = แถบกำลังจะหายหรือถูกแทน (งานที่ติ๊กไว้ส่งจริงตอนนี้) */
export function useBar(leave?: () => void) {
  const [bar, setBar] = useState<Bar | null>(null);
  const seq = useRef(0);
  const out = useRef(leave);
  out.current = leave;
  const show = useCallback((b: Omit<Bar, "id">) => {
    setBar({ ...b, id: ++seq.current });
  }, []);
  const close = useCallback(() => {
    out.current?.();
    setBar(null);
  }, []);
  const id = bar?.id;
  const undoable = !!bar?.undo;
  const ms = bar?.bad ? BAD_BAR_MS : BAR_MS;
  const front = useRef(false);
  /** แถบที่ยังไม่เริ่มนับเพราะจอถูกบังอยู่ */
  const waiting = useRef<(() => void) | null>(null);
  useFocusEffect(
    useCallback(() => {
      front.current = true;
      if (!sheetsOpen()) waiting.current?.();
      return () => {
        front.current = false;
      };
    }, []),
  );
  useEffect(() => {
    if (id === undefined) return;
    let h: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      if (!undoable && !front.current) return void (waiting.current = start);
      waiting.current = null;
      clearTimeout(h);
      h = setTimeout(() => {
        out.current?.();
        setBar((b) => (b?.id === id ? null : b));
      }, ms);
    };
    // แถบอยู่ใต้ม่านของแผ่นที่เปิดอยู่ มองไม่เห็น ⇒ เริ่มนับเมื่อแผ่นปิด (แถบย้อนกลับนับเลย — งานที่ติ๊กต้องส่งตามเวลา)
    const off = undoable ? undefined : onSheetsClosed(start);
    if (undoable || !sheetsOpen()) start();
    return () => {
      off?.();
      waiting.current = null;
      clearTimeout(h);
    };
  }, [id, undoable, ms]);
  return { bar, show, close, clear: useCallback(() => setBar(null), []) };
}

export function moveBar(n: MoveNotice, t: CrmT, undo: (op: MoveOp) => void): Omit<Bar, "id"> {
  switch (n.kind) {
    case "moved":
      return { text: t("moved", { to: n.to }), undo: () => undo(n.undo) };
    case "closed":
      return { text: t("closedAs", { to: n.to }) };
    case "undone":
      return { text: t("undone") };
    case "undoGone":
      return { text: t("undoGone"), bad: true };
    case "denied":
      return { text: t("cannotMove"), bad: true };
    case "failed":
      return { text: failText(n.error, n.wrote), bad: true };
  }
}

/** ย้ายไม่สำเร็จหลังออกจากจอ — ต้องบอกว่าดีลไหน เพราะผู้ใช้ไม่ได้มองดีลนั้นอยู่แล้ว */
export function lateMoveText(m: LateMove, t: CrmT): string {
  const title = m.others ? t("andMore", { title: m.title, n: m.others }) : `“${m.title}”`;
  const v = { title, to: m.to };
  if (m.error === null) return t("lateMove", v);
  if (codeOf(m.error) === "stage_requirements") return t("lateNeed", v);
  return unanswered(m.error) ? t("lateUnsure", v) : unsureOf(m.error) ? t("lateUnsureMove", v) : `${t("lateMove", v)} · ${crmErrorText(m.error)}`;
}
