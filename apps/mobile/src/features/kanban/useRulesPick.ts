// เลือกบอร์ดของจอกฎ (rulesPick.ts) ต่อเข้ากับ React — แยกจากจอเพื่อให้ข้อสอบรัน effect ตัวเดียวกับที่จอใช้ (kanban-k7b-logic.mjs นับจำนวนครั้งที่วาด)
//   🔴 `pick` เป็นก้อนใหม่ทุกครั้งที่วาด ⇒ effect ผูกกับค่าเดี่ยว (allShut) เท่านั้น
import { useCallback, useEffect, useState } from "react";
import { shutWhy } from "./gate";
import { rulesPick, settleMenu, type PickBoard, type RulesPick } from "./rulesPick";

/** `redraw` = ทางเข้าบางบอร์ดเพิ่งถูกปิด (gate.ts) ให้เลือกใหม่ */
export function useRulesPick({ boards, first, picked, owner, sys }: { boards: readonly PickBoard[] | null; first: string; picked: string | null; owner: string; sys: string }): RulesPick & { redraw: () => void } {
  const [, bump] = useState(0);
  const redraw = useCallback(() => bump((n) => n + 1), []);
  const pick = rulesPick({ boards, first, picked, why: (w) => shutWhy(owner, w) });
  const { allShut } = pick;
  // เลือกบอร์ดแรกที่เปิดกฎได้แล้วถูกปฏิเสธครบทุกใบ = ปิดแถวเมนูด้วย (ไม่ให้เข้ามาลองไล่ทีละบอร์ดอีก)
  useEffect(() => {
    if (settleMenu(allShut, owner, sys)) redraw();
  }, [allShut, owner, sys, redraw]);
  return { ...pick, redraw };
}
