// แถบข้อความล่างจอ (ผลการทำ · ย้อนกลับ · ข้อผิดพลาด) หายเองใน 5 วินาที
import { useCallback, useEffect, useRef, useState } from "react";
import { crmErrorText } from "./api";
import type { LateMove, MoveNotice, MoveOp } from "./moves";
import { codeOf, unanswered } from "./net";
import { onSheetsClosed, sheetsOpen } from "./sheetSend";
import type { CrmT } from "./strings";

export type Bar = { id: number; text: string; bad?: boolean; undo?: () => void };
const BAR_MS = 5000;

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
  useEffect(() => {
    if (id === undefined) return;
    let h: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      clearTimeout(h);
      h = setTimeout(() => {
        out.current?.();
        setBar((b) => (b?.id === id ? null : b));
      }, BAR_MS);
    };
    // แถบอยู่ใต้ม่านของแผ่นที่เปิดอยู่ มองไม่เห็น ⇒ เริ่มนับเมื่อแผ่นปิด (แถบย้อนกลับนับเลย — งานที่ติ๊กต้องส่งตามเวลา)
    const off = undoable ? undefined : onSheetsClosed(start);
    if (undoable || !sheetsOpen()) start();
    return () => {
      off?.();
      clearTimeout(h);
    };
  }, [id, undoable]);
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
      return { text: crmErrorText(n.error), bad: true };
  }
}

/** ย้ายไม่สำเร็จหลังออกจากจอ — ต้องบอกว่าดีลไหน เพราะผู้ใช้ไม่ได้มองดีลนั้นอยู่แล้ว */
export function lateMoveText(m: LateMove, t: CrmT): string {
  const title = m.others ? t("andMore", { title: m.title, n: m.others }) : `“${m.title}”`;
  const v = { title, to: m.to };
  if (m.error === null) return t("lateMove", v);
  if (codeOf(m.error) === "stage_requirements") return t("lateNeed", v);
  return unanswered(m.error) ? t("lateUnsure", v) : `${t("lateMove", v)} · ${crmErrorText(m.error)}`;
}
