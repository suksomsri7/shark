// ประโยคบนแถบหลังย้ายการ์ดไปบอร์ดอื่น — ล้วน (ข้อสอบ: apps/mobile/qc/kanban-k5d-logic.mjs)
//   บรรทัดละเรื่อง · บอกเฉพาะเรื่องที่เกิดจริง เรียงตามที่คนย้ายต้องทำอะไรต่อ: ใครเปิดไม่ได้แล้ว → ของที่ไม่ตามมา → ยังแสดงที่อื่น → ป้ายที่เพิ่มให้
import type { KbT } from "./strings";
import type { MovedNews } from "./cardStore";

/** สองชื่อแรก แล้วบอกจำนวนที่เหลือ */
const names = (t: KbT, l: string[]) => (l.length > 2 ? t("andMore", { names: l.slice(0, 2).join(", "), n: l.length - 2 }) : l.join(", "));

export function movedText(t: KbT, board: string, n: MovedNews): { text: string; long: boolean } {
  const news = [
    n.unseen.length ? t("movedUnseen", { names: names(t, n.unseen) }) : "",
    n.dropped.length ? t("movedDropped", { names: names(t, n.dropped) }) : "",
    n.hidden.length ? t("movedHidden", { names: names(t, n.hidden) }) : "",
    n.mirrors ? t("movedMirrors", { n: n.mirrors }) : "",
    n.created.length ? t("movedCreated", { names: names(t, n.created) }) : "",
  ].filter(Boolean);
  return { text: [t("movedBoard", { board }), ...news].join("\n"), long: news.length > 0 };
}
