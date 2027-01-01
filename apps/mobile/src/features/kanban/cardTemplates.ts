// แม่แบบการ์ดของบอร์ด (K7h) — รายการสำหรับ "จากแม่แบบ" ในแผ่นเพิ่มการ์ด · อ่านไม่ได้/ไม่มีคำสั่ง = ไม่มีแถว เพิ่มการ์ดธรรมดาได้ตามเดิม
//   🔴 คำตอบของ templates.cards.list ไม่มีรายละเอียด และ `labelCount` นับป้ายที่ถูกลบไปแล้วด้วย ⇒ แอปแสดงแค่ชื่อการ์ดกับจำนวนขั้นตอน (คำขอใน K7h-notes)
import { useCallback, useEffect, useRef, useState } from "react";
import { cardTemplates } from "./api";
import { blockOf } from "./gate";
import type { CardTemplate } from "./wire";

/** เพดานของเซิร์ฟเวอร์ (ops/templates.ts · limits.ts cardTemplatesPerBoard) */
export const TPL_NAME_MAX = 60;

export type TemplatesCtl = { list: CardTemplate[]; refresh: () => void };
/** `on` = คนนี้เพิ่มการ์ดได้ · อ่านครั้งแรกพร้อมบอร์ด แล้วอ่านใหม่ทุกครั้งที่เปิดแผ่น (มีคนเพิ่ม/ลบ) */
export function useCardTemplates({ tenantId, systemId, boardId, on }: { tenantId: string; systemId: string | null; boardId: string; on: boolean }): TemplatesCtl {
  const [list, setList] = useState<CardTemplate[]>([]);
  const seq = useRef(0);
  const refresh = useCallback(() => {
    if (!systemId || !on) return;
    const my = ++seq.current;
    cardTemplates({ tenantId, systemId }, boardId).then(
      (l) => (my === seq.current ? setList(l) : undefined),
      (e) => (my === seq.current && blockOf(e) ? setList([]) : undefined), // เน็ตสะดุด = ใช้รายการเดิม
    );
  }, [tenantId, systemId, boardId, on]);
  useEffect(() => {
    refresh();
    return () => void seq.current++;
  }, [refresh]);
  return { list: on ? list : [], refresh };
}
