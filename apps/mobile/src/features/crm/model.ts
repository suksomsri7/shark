// ข้อมูลของจอดีล + การย้ายขั้นแบบบริสุทธิ์ (ไม่แตะ React/เครือข่าย)
// 🔴 แอปไม่บวกเงินเอง: ย้ายดีลแล้วยอดของสองขั้นนั้น = "ยังไม่รู้" (null) จนกว่าเซิร์ฟเวอร์ตอบชุดใหม่

export type StageKind = "OPEN" | "WON" | "LOST";
export type Stage = { id: string; name: string; kind: StageKind };
export type DealCard = {
  id: string;
  title: string;
  /** บริษัท · ผู้ติดต่อ */
  who: string;
  valueSatang: number;
  owner: string | null;
  /** วันที่ระบบทำเครื่องหมายว่านิ่ง */
  stalledAt: string | null;
  nextAt: string | null;
  /** ชนิดของงานนัดถัดไป (CALL · MEETING …) */
  nextType?: string;
  /** ปิดดีลเมื่อไร (ชนะ/แพ้) */
  closedAt?: string;
  kind: StageKind;
};
export type StageCol = Stage & {
  /** จำนวนจริงของขั้น (การ์ดที่ส่งมาไม่เกิน 60 ใบ) */
  count: number;
  /** null = เพิ่งย้าย รอตัวเลขจากเซิร์ฟเวอร์ */
  sumSatang: number | null;
  cards: DealCard[];
  /** โหลดใบถัดไปของขั้นนี้ · null = ครบแล้ว · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน (โหลดต่อไม่ได้) */
  next?: string | null;
  /** กำลังโหลดเพิ่ม/ล้ม */
  more?: "loading" | "failed";
};
/** ยอดรวมทั้งกระดานจากเซิร์ฟเวอร์ (ตัวกรองเดียวกับคอลัมน์ · เดือน = ปฏิทินไทย) */
export type Totals = { openCount: number; openSumSatang: number; wonCount: number; wonSatang: number };
/** วาดกี่ใบต่อ เมื่อจำนวนใบของขั้นเปลี่ยนจาก `was` เป็น `now`: วาดครบแล้วและมีหน้าใหม่ต่อท้าย = วาดเพิ่มหนึ่งช่วงเลย (นิ้วอาจนิ่งอยู่ท้ายรายการ ไม่มีการเลื่อนมาปลุก) */
export const drawMore = (limit: number, was: number, now: number, step: number): number => (was > 0 && limit >= was && now > limit ? limit + step : limit);
/** ต่อหน้าถัดไปท้ายขั้น (ใบซ้ำข้าม) */
export function addPage(col: StageCol, p: { cards: readonly DealCard[]; next: string | null }): StageCol {
  const had = new Set(col.cards.map((x) => x.id));
  const { more: _more, ...rest } = col;
  return { ...rest, next: p.next, cards: [...col.cards, ...p.cards.filter((x) => !had.has(x.id))] };
}

/** ดีลหนึ่งใบอยู่ได้ขั้นเดียว: ใบที่มากับหน้าต่อแต่กระดาน (`first`) บอกว่าอยู่ขั้นอื่น = ทิ้ง · ซ้ำกันเองระหว่างหน้าต่อ = ขั้นแรกที่เจอ */
export function onePlace(cols: readonly StageCol[], first: readonly StageCol[]): StageCol[] {
  const at = new Map<string, string>();
  for (const col of [...first, ...cols]) for (const x of col.cards) if (!at.has(x.id)) at.set(x.id, col.id);
  return cols.map((col) => (col.cards.every((x) => at.get(x.id) === col.id) ? col : { ...col, cards: col.cards.filter((x) => at.get(x.id) === col.id) }));
}

export function locate(cols: readonly StageCol[], dealId: string): { card: DealCard; stage: StageCol } | null {
  for (const stage of cols) {
    const card = stage.cards.find((x) => x.id === dealId);
    if (card) return { card, stage };
  }
  return null;
}

/** วางดีลที่หัวขั้นปลายทาง (เซิร์ฟเวอร์เรียงตามเวลาที่เข้าขั้น ใหม่สุดก่อน) · หาไม่เจอ/อยู่แล้ว = ไม่เปลี่ยน */
export function placeDeal(cols: readonly StageCol[], dealId: string, toStageId: string): StageCol[] {
  const from = locate(cols, dealId);
  const to = cols.find((x) => x.id === toStageId);
  if (!from || !to || from.stage.id === toStageId) return [...cols];
  const card: DealCard = { ...from.card, kind: to.kind, stalledAt: null };
  return cols.map((x) => {
    if (x.id === toStageId) return { ...x, count: x.count + 1, sumSatang: null, cards: [card, ...x.cards] };
    if (x.id === from.stage.id) return { ...x, count: Math.max(0, x.count - 1), sumSatang: null, cards: x.cards.filter((k) => k.id !== dealId) };
    return x;
  });
}

/** ใช้ของเดิมต่อเมื่อเนื้อหาไม่เปลี่ยน ⇒ โหลดใหม่แล้วการ์ด/คอลัมน์ที่ไม่เปลี่ยนไม่ต้องวาดซ้ำ */
export function reuse(prev: readonly StageCol[], next: readonly StageCol[]): StageCol[] {
  const cards = new Map(prev.flatMap((x) => x.cards).map((x) => [x.id, x]));
  const cols = new Map(prev.map((x) => [x.id, x]));
  return next.map((col) => {
    const list = col.cards.map((x) => {
      const o = cards.get(x.id);
      return o && JSON.stringify(o) === JSON.stringify(x) ? o : x;
    });
    const o = cols.get(col.id);
    const same = o && o.name === col.name && o.kind === col.kind && o.count === col.count && o.sumSatang === col.sumSatang && o.next === col.next && o.more === col.more && o.cards.length === list.length && list.every((x, i) => x === o.cards[i]);
    return same ? o : { ...col, cards: list };
  });
}

export const totalOf = (cols: readonly StageCol[]): number => cols.reduce((n, x) => n + x.count, 0);
export const openCount = (cols: readonly StageCol[]): number => cols.reduce((n, x) => n + (x.kind === "OPEN" ? x.count : 0), 0);

/** อักษรย่อของคน: ข้ามคำนำหน้า และสระหน้าของไทย ("คุณมานพ" → "ม") */
export function initialOf(name: string): string {
  const s = name.trim().replace(/^(คุณ|นางสาว|นาย|นาง)\s*(?=\S)/, "");
  return (s.match(/[^\sเแโใไ]/u)?.[0] ?? "?").toUpperCase();
}
