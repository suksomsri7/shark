// ข้อมูลบอร์ดในจอ + การย้ายแบบบริสุทธิ์ (ไม่แตะ React/เครือข่าย)
// 🔴 แอปไม่คิดคีย์ตำแหน่งเอง — ส่งแค่ id ของเพื่อนบ้านให้เซิร์ฟเวอร์ (กติกาเดียวกับเว็บ BoardView.tsx / moves.ts)

export type BoardRole = "VIEWER" | "EDITOR" | "ADMIN";

export type KbCard = {
  id: string;
  title: string;
  dueAt: string | null;
  completedAt: string | null;
  labels: string[];
  assigneeUserId: string | null;
  /** ใบสะท้อนจากบอร์ดอื่น: คน/ป้าย/วันของใบนี้ว่างเพราะอยู่ที่ต้นฉบับ (เซิร์ฟเวอร์ก่อน K3f ไม่บอก) */
  mirror?: true;
};
/** ใบที่กำลังสร้างจากแม่แบบ ยังไม่มี id จริง — เปิด/ย้าย/เลือกไม่ได้จนเซิร์ฟเวอร์ตอบ */
export const isGhost = (id: string): boolean => id.startsWith("new-");
export type KbColumn = { id: string; name: string; isDoneColumn: boolean; cards: KbCard[] };

/** ตำแหน่งเดิมของการ์ด — จำเพื่อนบ้านไว้ด้วย (ลำดับอาจเปลี่ยนไปแล้วตอนย้ายกลับ) */
export type Origin = { columnId: string; index: number; nextId: string | null; prevId: string | null };
export type Anchors = { beforeCardId?: string; afterCardId?: string };

export function locate(cols: readonly KbColumn[], cardId: string): (Origin & { card: KbCard }) | null {
  for (const col of cols) {
    const index = col.cards.findIndex((x) => x.id === cardId);
    if (index >= 0) {
      return { card: col.cards[index]!, columnId: col.id, index, nextId: col.cards[index + 1]?.id ?? null, prevId: col.cards[index - 1]?.id ?? null };
    }
  }
  return null;
}

/** ลำดับที่จะวางเมื่อย้ายกลับ `at` (นับหลังเอาการ์ดใบนั้นออกแล้ว) */
export function indexOfOrigin(cols: readonly KbColumn[], cardId: string, at: Origin): number {
  const cards = (cols.find((x) => x.id === at.columnId)?.cards ?? []).filter((x) => x.id !== cardId);
  const next = at.nextId ? cards.findIndex((x) => x.id === at.nextId) : -1;
  if (next >= 0) return next;
  const prev = at.prevId ? cards.findIndex((x) => x.id === at.prevId) : -1;
  if (prev >= 0) return prev + 1;
  return Math.min(at.index, cards.length);
}

/** ย้ายการ์ดไปคอลัมน์/ลำดับ (index นับหลังเอาการ์ดออก) · คืนคอลัมน์ชุดใหม่ + เพื่อนบ้านที่ต้องส่งให้ cards.move */
export function applyMove(cols: readonly KbColumn[], cardId: string, toColumnId: string, index: number, nowIso: string): { cols: KbColumn[]; anchors: Anchors } | null {
  const from = locate(cols, cardId);
  const target = cols.find((x) => x.id === toColumnId);
  if (!from || !target) return null;
  // เข้า/ออกคอลัมน์ "เสร็จ" ⇒ เซิร์ฟเวอร์ตั้ง/ล้าง completedAt (moves.ts §11.3) — แสดงผลไว้ก่อนแบบเดียวกัน
  const card: KbCard = from.columnId === toColumnId ? from.card : { ...from.card, completedAt: target.isDoneColumn ? (from.card.completedAt ?? nowIso) : null };
  const rest = target.cards.filter((x) => x.id !== cardId);
  const at = Math.max(0, Math.min(index, rest.length));
  const placed = [...rest.slice(0, at), card, ...rest.slice(at)];
  const next = rest[at]?.id;
  const prev = rest[at - 1]?.id;
  return {
    cols: cols.map((x) => (x.id === toColumnId ? { ...x, cards: placed } : x.id === from.columnId ? { ...x, cards: x.cards.filter((k) => k.id !== cardId) } : x)),
    anchors: next ? { beforeCardId: next } : prev ? { afterCardId: prev } : {},
  };
}

/** เอาการ์ดที่ถูกเก็บไปกลับมาไว้ที่เดิม (exact) หรือท้ายคอลัมน์เดิม · อยู่บนบอร์ดแล้ว/คอลัมน์เดิมไม่อยู่ = ไม่ทำอะไร */
export function putBack(cols: readonly KbColumn[], p: Origin & { card: KbCard }, exact: boolean): { cols: KbColumn[]; anchors: Anchors } {
  const target = cols.find((x) => x.id === p.columnId);
  if (!target || locate(cols, p.card.id)) return { cols: [...cols], anchors: {} };
  const at = exact ? indexOfOrigin(cols, p.card.id, p) : target.cards.length;
  const next = target.cards[at]?.id;
  const prev = target.cards[at - 1]?.id;
  return {
    cols: cols.map((x) => (x === target ? { ...x, cards: [...x.cards.slice(0, at), p.card, ...x.cards.slice(at)] } : x)),
    anchors: next ? { beforeCardId: next } : prev ? { afterCardId: prev } : {},
  };
}

/** การ์ดกลับเป็นอย่างก่อนทำทั้งชุด: ที่เดิม วัน ป้าย คน วันที่เสร็จ (ชื่อใช้ของล่าสุด) · ถูกเก็บไป = ใส่กลับ · คอลัมน์เดิมไม่อยู่ = ไม่แตะ */
export function asBefore(cols: readonly KbColumn[], p: Origin & { card: KbCard }): KbColumn[] {
  const now = locate(cols, p.card.id);
  if (!cols.some((x) => x.id === p.columnId)) return [...cols];
  const { title } = now?.card ?? p.card;
  const card: KbCard = { ...p.card, title };
  if (now?.columnId === p.columnId) return cols.map((x) => (x.id === p.columnId ? { ...x, cards: x.cards.map((k) => (k.id === card.id ? card : k)) } : x));
  const out = now ? cols.map((x) => (x.id === now.columnId ? { ...x, cards: x.cards.filter((k) => k.id !== card.id) } : x)) : cols;
  return putBack(out, { ...p, card }, true).cols;
}

/** ข้างคอลัมน์ไหน · ไม่มี/หาไม่เจอ = ท้ายบอร์ด (กติกาเดียวกับ moveColumn ใน moves.ts) */
export type Beside = { beforeColumnId?: string; afterColumnId?: string };
/** วางคอลัมน์ `col` (มีอยู่แล้ว = ย้าย) */
export function placeColumn(cols: readonly KbColumn[], col: KbColumn, at: Beside): KbColumn[] {
  const mine = cols.find((x) => x.id === col.id) ?? col;
  const rest = cols.filter((x) => x.id !== col.id);
  const i = rest.findIndex((x) => x.id === (at.beforeColumnId ?? at.afterColumnId));
  const to = i < 0 ? rest.length : at.beforeColumnId ? i : i + 1;
  return [...rest.slice(0, to), mine, ...rest.slice(to)];
}

export type MoveOp = { cardId: string; toColumnId: string; anchors: Anchors; at: string };

/** ทำคำสั่งย้ายซ้ำบนข้อมูลอีกชุด ด้วยกติกาเดียวกับเซิร์ฟเวอร์ (resolveNeighbors ใน moves.ts): อ้างเพื่อนบ้าน · หาไม่เจอ = ท้ายคอลัมน์ */
export function replayMove(cols: readonly KbColumn[], op: MoveOp): KbColumn[] {
  const rest = (cols.find((x) => x.id === op.toColumnId)?.cards ?? []).filter((x) => x.id !== op.cardId);
  const { beforeCardId, afterCardId } = op.anchors;
  const i = rest.findIndex((x) => x.id === (beforeCardId ?? afterCardId));
  const at = i < 0 ? rest.length : beforeCardId ? i : i + 1;
  return applyMove(cols, op.cardId, op.toColumnId, at, op.at)?.cols ?? [...cols];
}

/** การ์ดชุดเดียวกัน ลำดับเดียวกัน สถานะเสร็จเดียวกัน ชื่อและธงเสร็จของคอลัมน์เดิม — ไม่ต้องวาดใหม่ */
export function samePlaces(a: readonly KbColumn[], b: readonly KbColumn[]): boolean {
  return (
    a.length === b.length &&
    a.every((x, i) => {
      const y = b[i]!;
      return x.id === y.id && x.name === y.name && x.isDoneColumn === y.isDoneColumn && x.cards.length === y.cards.length && x.cards.every((k, j) => k.id === y.cards[j]!.id && k.completedAt === y.cards[j]!.completedAt);
    })
  );
}

/** ใช้การ์ดตัวเดิมต่อเมื่อเนื้อหาไม่เปลี่ยน ⇒ โหลดใหม่แล้วการ์ดที่ไม่เปลี่ยนไม่ต้องวาดซ้ำ */
export function reuseCards(prev: readonly KbColumn[], next: readonly KbColumn[]): KbColumn[] {
  const old = new Map(prev.flatMap((x) => x.cards).map((x) => [x.id, x]));
  return next.map((col) => ({
    ...col,
    cards: col.cards.map((x) => {
      const o = old.get(x.id);
      return o && JSON.stringify(o) === JSON.stringify(x) ? o : x;
    }),
  }));
}

/** อักษรย่อของคน: ข้ามคำนำหน้าที่เว้นวรรค และสระหน้าของไทย ("คุณ เอก" → "อ") */
export function initialOf(name: string): string {
  const s = name.trim().replace(/^(คุณ|นาย|นางสาว|นาง)\s+/, "");
  return (s.match(/[^\sเแโใไ]/u)?.[0] ?? "?").toUpperCase();
}
