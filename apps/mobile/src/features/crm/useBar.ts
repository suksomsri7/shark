// แถบข้อความล่างจอ (ผลการทำ · ย้อนกลับ · ข้อผิดพลาด) หายเองใน 5 วินาที
import { useCallback, useEffect, useRef, useState } from "react";
import { crmErrorText } from "./api";
import type { MoveNotice, MoveOp } from "./moves";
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
  useEffect(() => {
    if (id === undefined) return;
    const h = setTimeout(() => {
      out.current?.();
      setBar((b) => (b?.id === id ? null : b));
    }, BAR_MS);
    return () => clearTimeout(h);
  }, [id]);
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
