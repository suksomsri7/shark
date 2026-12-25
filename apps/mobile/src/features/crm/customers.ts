// "ของฉัน / ทั้งทีม" ของแท็บลูกค้า — กติกาเดียวกับจอดีล: ตัวเลือก "ทั้งทีม" ขึ้นเมื่อคำตอบมีของคนอื่นให้เห็นจริง (ไม่เดาจากบทบาท)
//   ของตัวเองเป็นศูนย์แต่ทีมมี และผู้ใช้ยังไม่ได้เลือกเอง = เปิดเป็น "ทั้งทีม" ให้เลย (มติเจ้าของ 26 ธ.ค.) — ล้วน ไม่แตะ React
export type Mode = "mine" | "team";
export const ownerFor = (w: Mode, me: string | null): string | undefined => (w === "mine" && me ? me : undefined);
export const sawOthers = (items: readonly { ownerId: string | null }[], me: string | null): boolean => items.some((x) => x.ownerId !== me);

export type Probe = { me: string | null; mode: Mode; chosen: boolean; q: string; loaded: boolean; count: number; probed: boolean };
/** หลังโหลดหน้าแรกของ "ของฉัน" โดยไม่มีคำค้น: ต้องถามทั้งทีมไหม (ถามครั้งเดียวต่อรอบ) */
export const shouldProbe = (p: Probe): boolean => !p.probed && !!p.me && p.mode === "mine" && p.loaded && !p.q;
/** ผลถามทั้งทีม → เปิดทั้งทีมเลยไหม · canTeam */
export function afterProbe(p: Pick<Probe, "chosen" | "count" | "me">, others: readonly { ownerId: string | null }[]): { switchToTeam: boolean; canTeam: boolean } {
  const more = sawOthers(others, p.me) || (p.count === 0 && others.length > 0);
  return { canTeam: more, switchToTeam: more && p.count === 0 && !p.chosen };
}
