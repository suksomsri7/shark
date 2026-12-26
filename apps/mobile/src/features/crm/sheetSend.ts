// ผลของแผ่นที่กดบันทึกแล้ว: แผ่นยังเปิด = บอกในแผ่น · แผ่นถูกปิดไปก่อนรู้ผล = บอกที่จอที่เห็นอยู่ + เก็บสิ่งที่พิมพ์ไว้ให้เปิดแผ่นใหม่ — ล้วน ไม่แตะ React
//   🔴 สำเร็จช้าห้ามปิดแผ่น/แผงที่เปิดอยู่ตอนนี้ (อาจเป็นแผ่นอื่นหรือลูกค้าคนอื่น)
/** สิ่งที่พิมพ์ค้างของแผ่นที่บันทึกไม่สำเร็จหลังปิดไปแล้ว — ในหน่วยความจำเท่านั้น (ปิดแอป = หาย) · คีย์มีรหัสคน+ร้าน · เปิดแผ่นแล้วทิ้ง */
const kept = new Map<string, unknown>();
export const peekDraft = <V,>(key: string | null): V | undefined => (key === null ? undefined : (kept.get(key) as V | undefined));
export const dropDraft = (key: string | null): void => void (key !== null && kept.delete(key));

/** คนอื่นเข้าใช้เครื่องนี้ (คีย์ขึ้นต้นด้วยรหัสคน) ⇒ ทิ้งสิ่งที่คนก่อนพิมพ์ค้างไว้ */
export function keepDraftsOf(userId: string): void {
  for (const k of [...kept.keys()]) if (!k.startsWith(`${userId}:`)) kept.delete(k);
}

export type SheetEnds<W> = {
  /** แผ่นที่กดบันทึกยังเปิดอยู่ไหม */
  isOpen(): boolean;
  /** สำเร็จ (บอกเสมอ) */
  done(late: boolean): void;
  /** สำเร็จขณะแผ่นยังเปิด: ปิดแผ่นของตัวเอง */
  close?(): void;
  /** ล้มขณะแผ่นยังเปิด: ข้อความในแผ่น */
  failed(why: W): void;
  /** ล้มหลังปิดแผ่น: ข้อความที่จอที่เห็นอยู่ */
  late(why: W): void;
  /** เก็บสิ่งที่พิมพ์ไว้ให้แผ่นเดิมที่เปิดใหม่ */
  draft?: { key: string; values(why: W): unknown };
};
/** `go` คืนเหตุผลที่ล้ม (null = สำเร็จ) */
export async function settleSheet<W>(go: () => Promise<W | null>, o: SheetEnds<W>): Promise<void> {
  const why = await go();
  const open = o.isOpen();
  if (why === null) {
    o.done(!open);
    if (open) {
      if (o.draft) kept.delete(o.draft.key); // บันทึกแล้ว: ร่างของครั้งก่อนที่เพิ่งล้มตามมาห้ามโผล่ตอนเปิดครั้งหน้า
      o.close?.();
    }
    return;
  }
  if (open) return o.failed(why);
  if (o.draft) kept.set(o.draft.key, o.draft.values(why));
  o.late(why);
}

// ── แผ่นล่างเปิดอยู่กี่แผ่น — แถบข้อความใต้ม่านรอให้แผ่นปิดก่อนค่อยนับเวลาหาย ──
let sheets = 0;
const waiters = new Set<() => void>();
export const sheetsOpen = (): boolean => sheets > 0;
export function sheetShown(): () => void {
  sheets++;
  let off = false;
  return () => {
    if (off) return;
    off = true;
    sheets--;
    if (!sheets) for (const f of [...waiters]) f();
  };
}
export function onSheetsClosed(fn: () => void): () => void {
  waiters.add(fn);
  return () => void waiters.delete(fn);
}
