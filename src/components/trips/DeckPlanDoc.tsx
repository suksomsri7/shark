// TRIPS L1.2 b2 ▸ ผังร่างฝั่งเครื่อง (pure · ไม่มี React) ของตัวสร้างผัง — VM → เอกสาร · เอกสาร → อินพุต saveDraft · จับคู่แถวใหม่หลังบันทึก · การแก้แต่ละแบบ
//   🔴 ไม่คิดกติกาผังแทนบริการ (validatePlan อยู่ที่บริการ) — ตรวจเฉพาะสิ่งที่ส่งไม่ได้แน่ ๆ ก่อนยิง (รหัสว่าง/ซ้ำ · ชื่อว่าง) เพื่อไม่ยิงคำขอที่บริการต้องปฏิเสธ
//   แถวเดิม = id + กุญแจ (cabinKey · berthKey + sortKey) ตามที่ writePlan ต้องการ · แถวใหม่ = tempId (ref ขึ้นต้น "t") · หลังบันทึก อ่าน VM ใหม่แล้วจับคู่ tempId → id จริง
//   (ดาดฟ้าตามลำดับ · เคบินตามรหัส · เตียงตามเคบิน+รหัส — รหัสซ้ำบันทึกไม่ได้อยู่แล้ว จึงจับคู่ได้แน่นอน)
import type { DeckPlanVM } from "@/lib/modules/trips";

export const BED_TYPES = ["TWIN_OR_DOUBLE", "TWIN", "DOUBLE", "BUNK", "MIXED"] as const;
export const BED_KINDS = ["SINGLE", "DOUBLE_HALF", "BUNK_LOWER", "BUNK_UPPER", "EXTRA"] as const;
export type BedType = (typeof BED_TYPES)[number];
export type BedKind = (typeof BED_KINDS)[number];
export type I18n = { th: string; en: string };
export type Lay = { x: number; y: number; w: number; h: number };
export type Area = { key: string; label: I18n; layout: Lay };
export type CanvasMode = "GRID" | "LIST" | "IMAGE";
export type DDeck = { ref: string; uid: string; id?: string; name: I18n; canvas: { mode: CanvasMode; cols: number; rows: number }; areas: Area[]; backgroundFileId: string | null };
export type DCabin = { ref: string; uid: string; id?: string; cabinKey?: string; deck: string; code: string; cabinTypeId: string; bedType: BedType; sellPerBerth: boolean; sortOrder: number; layout: Lay };
export type DBerth = { ref: string; uid: string; id?: string; berthKey?: string; sortKey?: string; cabin: string; code: string; sortOrder: number; bedKind: BedKind; sellable: boolean };
/** ดาดฟ้าเรียงตามลำดับในอาร์เรย์ (sortOrder = ตำแหน่ง) */
export type Doc = { decks: DDeck[]; cabins: DCabin[]; berths: DBerth[] };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const int = (v: unknown, d: number, min = 0, max = 1000) => {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : d;
  return Math.min(max, Math.max(min, n));
};
const i18n = (v: unknown, d: string): I18n => {
  if (typeof v === "string") return { th: v, en: v };
  const r = isRec(v) ? v : {};
  const th = typeof r.th === "string" ? r.th : "";
  const en = typeof r.en === "string" ? r.en : "";
  return { th: th || en || d, en: en || th || d };
};
const lay = (v: unknown): Lay => {
  const r = isRec(v) ? v : {};
  return { x: int(r.x, 0), y: int(r.y, 0), w: int(r.w, 2, 1), h: int(r.h, 1, 1) };
};
const asBed = (v: string): BedType => ((BED_TYPES as readonly string[]).includes(v) ? (v as BedType) : "MIXED");
const asKind = (v: string): BedKind => ((BED_KINDS as readonly string[]).includes(v) ? (v as BedKind) : "SINGLE");
let seq = 0;
/** ref ของแถวใหม่ (ใช้เป็น tempId) */
export const newRef = (p: string) => `t${p}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const isNewRef = (r: { id?: string }) => r.id === undefined;

/** VM ของบริการ → เอกสาร (แถวเดิมทั้งหมด) */
export function docOf(vm: Pick<DeckPlanVM, "decks" | "cabins" | "berths">): Doc {
  const decks = [...vm.decks].sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    decks: decks.map((d) => {
      const c = isRec(d.canvas) ? d.canvas : {};
      const mode: CanvasMode = c.mode === "LIST" || c.mode === "IMAGE" ? c.mode : "GRID";
      const areas = Array.isArray(d.areas) ? d.areas.filter(isRec).map((a) => ({ key: String(a.key ?? newRef("a")), label: i18n(a.label, "—"), layout: lay(a.layout) })) : [];
      return { ref: d.id, uid: d.id, id: d.id, name: i18n(d.name, "—"), canvas: { mode, cols: int(c.cols, 12, 1), rows: int(c.rows, 2, 1) }, areas, backgroundFileId: d.backgroundFileId ?? null };
    }),
    cabins: vm.cabins.map((c) => ({ ref: c.id, uid: c.id, id: c.id, cabinKey: c.cabinKey, deck: c.deckId, code: c.code, cabinTypeId: c.cabinTypeId, bedType: asBed(c.bedType), sellPerBerth: c.sellPerBerth, sortOrder: c.sortOrder, layout: lay(c.layout) })),
    berths: vm.berths.map((b) => ({ ref: b.id, uid: b.id, id: b.id, berthKey: b.berthKey, sortKey: b.sortKey, cabin: b.cabinId, code: b.code, sortOrder: b.sortOrder, bedKind: asKind(b.bedKind), sellable: b.sellable })),
  };
}

/** เคบินของดาดฟ้าตามลำดับอ่าน (GRID: บน→ล่าง ซ้าย→ขวา · อื่น ๆ: sortOrder) */
export function cabinsOf(doc: Doc, deckRef: string): DCabin[] {
  const d = doc.decks.find((x) => x.ref === deckRef);
  const cs = doc.cabins.filter((c) => c.deck === deckRef);
  return d?.canvas.mode === "GRID" ? [...cs].sort((a, b) => a.layout.y - b.layout.y || a.layout.x - b.layout.x || a.code.localeCompare(b.code)) : [...cs].sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
}
export const berthsOf = (doc: Doc, cabinRef: string): DBerth[] => doc.berths.filter((b) => b.cabin === cabinRef).sort((a, b) => a.sortOrder - b.sortOrder);

/** เอกสาร → อินพุต plan ของ saveDraft (ลำดับดาดฟ้า/เคบิน/เตียงคิดใหม่ทุกครั้ง · แถวเดิมถือ id + กุญแจ · แถวใหม่ tempId) */
export function payloadOf(doc: Doc) {
  const decks = doc.decks.map((d, i) => ({ ...(d.id ? { id: d.id } : { tempId: d.ref }), name: { th: d.name.th.trim(), en: d.name.en.trim() }, sortOrder: i, canvas: d.canvas, areas: d.areas.map((a) => ({ key: a.key, label: { th: a.label.th.trim(), en: a.label.en.trim() }, layout: a.layout })), backgroundFileId: d.backgroundFileId }));
  const cabins: Rec[] = [];
  const berths: Rec[] = [];
  for (const d of doc.decks) {
    cabinsOf(doc, d.ref).forEach((c, ci) => {
      cabins.push({ ...(c.id ? { id: c.id, cabinKey: c.cabinKey } : { tempId: c.ref }), deckId: c.deck, code: c.code.trim(), cabinTypeId: c.cabinTypeId, bedType: c.bedType, sellPerBerth: c.sellPerBerth, sortOrder: Math.min(ci, 9999), layout: c.layout });
      berthsOf(doc, c.ref).forEach((b, bi) => berths.push({ ...(b.id ? { id: b.id, berthKey: b.berthKey, sortKey: b.sortKey } : { tempId: b.ref }), cabinId: b.cabin, code: b.code, sortOrder: Math.min(bi, 99), bedKind: b.bedKind, sellable: b.sellable }));
    });
  }
  // เคบินที่ดาดฟ้าหาย (ไม่ควรเกิด) ส่งไปให้บริการตอบ ORPHAN_ROW
  for (const c of doc.cabins) if (!doc.decks.some((d) => d.ref === c.deck)) cabins.push({ ...(c.id ? { id: c.id, cabinKey: c.cabinKey } : { tempId: c.ref }), deckId: c.deck, code: c.code.trim(), cabinTypeId: c.cabinTypeId, bedType: c.bedType, sellPerBerth: c.sellPerBerth, sortOrder: 0, layout: c.layout });
  return { decks, cabins, berths };
}
export const docKey = (doc: Doc) => JSON.stringify(payloadOf(doc));

/** สิ่งที่ส่งบันทึกไม่ได้แน่ ๆ (ไม่ยิงคำขอ) — รหัสว่าง/ยาวเกิน · รหัสเคบินซ้ำ (= DUP_CABIN_CODE ที่บริการบล็อกบันทึก) · ชื่อดาดฟ้า/พื้นที่ว่าง */
export type LocalBlock = { kind: "codeEmpty" | "codeDup" | "deckName" | "areaName"; refs: string[]; code?: string };
export function localBlocks(doc: Doc): LocalBlock[] {
  const out: LocalBlock[] = [];
  const empty = doc.cabins.filter((c) => !c.code.trim() || c.code.trim().length > 16);
  if (empty.length) out.push({ kind: "codeEmpty", refs: empty.map((c) => c.ref) });
  const by = new Map<string, string[]>();
  for (const c of doc.cabins) if (c.code.trim()) by.set(c.code.trim(), [...(by.get(c.code.trim()) ?? []), c.ref]);
  for (const [code, refs] of by) if (refs.length > 1) out.push({ kind: "codeDup", refs, code });
  const dn = doc.decks.filter((d) => !d.name.th.trim() || !d.name.en.trim());
  if (dn.length) out.push({ kind: "deckName", refs: dn.map((d) => d.ref) });
  const an = doc.decks.flatMap((d) => d.areas.filter((a) => !a.label.th.trim() || !a.label.en.trim()).map((a) => a.key));
  if (an.length) out.push({ kind: "areaName", refs: an });
  return out;
}

// ═══════════════ จับคู่แถวใหม่หลังบันทึก ═══════════════
export type RefMap = Map<string, { id: string; cabinKey?: string; berthKey?: string; sortKey?: string }>;
/** sent = เอกสารที่ส่งบันทึก · vm = ผังที่อ่านใหม่หลังบันทึกสำเร็จ ⇒ tempId → แถวจริง */
export function refMapOf(sent: Doc, vm: Pick<DeckPlanVM, "decks" | "cabins" | "berths">): RefMap {
  const m: RefMap = new Map();
  const knownD = new Set(sent.decks.flatMap((d) => (d.id ? [d.id] : [])));
  const knownC = new Set(sent.cabins.flatMap((c) => (c.id ? [c.id] : [])));
  const knownB = new Set(sent.berths.flatMap((b) => (b.id ? [b.id] : [])));
  const freshD = vm.decks.filter((d) => !knownD.has(d.id));
  sent.decks.forEach((d, i) => {
    if (d.id) return;
    const s = freshD.find((x) => x.sortOrder === i);
    if (s) m.set(d.ref, { id: s.id });
  });
  const freshC = vm.cabins.filter((c) => !knownC.has(c.id));
  for (const c of sent.cabins) {
    if (c.id) continue;
    const s = freshC.find((x) => x.code === c.code.trim());
    if (s) m.set(c.ref, { id: s.id, cabinKey: s.cabinKey });
  }
  const freshB = vm.berths.filter((b) => !knownB.has(b.id));
  for (const b of sent.berths) {
    if (b.id) continue;
    const cabinId = m.get(b.cabin)?.id ?? b.cabin;
    const s = freshB.find((x) => x.cabinId === cabinId && x.code === b.code);
    if (s) m.set(b.ref, { id: s.id, berthKey: s.berthKey, sortKey: s.sortKey });
  }
  return m;
}
/** แทน tempId ด้วยแถวจริงทั้งเอกสาร (ใช้กับเอกสารปัจจุบัน + ประวัติ undo/redo) */
export function applyRefMap(doc: Doc, m: RefMap): Doc {
  if (!m.size) return doc;
  const r = (x: string) => m.get(x)?.id ?? x;
  return {
    decks: doc.decks.map((d) => (!d.id && m.has(d.ref) ? { ...d, ref: r(d.ref), id: r(d.ref) } : d)),
    cabins: doc.cabins.map((c) => {
      const hit = !c.id ? m.get(c.ref) : undefined;
      return { ...c, ...(hit ? { ref: hit.id, id: hit.id, cabinKey: hit.cabinKey } : {}), deck: r(c.deck) };
    }),
    berths: doc.berths.map((b) => {
      const hit = !b.id ? m.get(b.ref) : undefined;
      return { ...b, ...(hit ? { ref: hit.id, id: hit.id, berthKey: hit.berthKey, sortKey: hit.sortKey } : {}), cabin: r(b.cabin) };
    }),
  };
}
/** id ของแถวทั้งหมดในผังล่าสุดของเซิร์ฟเวอร์ */
export function idsOf(vm: Pick<DeckPlanVM, "decks" | "cabins" | "berths">): Set<string> {
  return new Set([...vm.decks.map((d) => d.id), ...vm.cabins.map((c) => c.id), ...vm.berths.map((b) => b.id)]);
}
/** ภาพ undo/redo ใช้ได้เมื่อทุกแถวที่ถือ id ยังอยู่บนเซิร์ฟเวอร์ (แถวที่ลบและบันทึกไปแล้วเอากลับด้วย id เดิมไม่ได้ — INVALID_INPUT) */
export function snapValid(doc: Doc, ids: ReadonlySet<string>): boolean {
  return [...doc.decks, ...doc.cabins, ...doc.berths].every((r) => r.id === undefined || ids.has(r.id));
}
export const mapRef = (ref: string | null, m: RefMap) => (ref ? (m.get(ref)?.id ?? ref) : ref);

// ═══════════════ ตำแหน่งบนตาราง ═══════════════
const hit = (a: Lay, b: Lay) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** กล่องบนดาดฟ้า (เคบิน + พื้นที่) ยกเว้นตัวที่ระบุ */
export function boxesOf(doc: Doc, deckRef: string, except?: string): Lay[] {
  const d = doc.decks.find((x) => x.ref === deckRef);
  return [...doc.cabins.filter((c) => c.deck === deckRef && c.ref !== except).map((c) => c.layout), ...(d?.areas ?? []).filter((a) => a.key !== except).map((a) => a.layout)];
}
/** วางได้: อยู่ในตาราง (แถวขยายได้ทีละ 1 ใต้ขอบ) · ไม่ทับกล่องอื่น */
export function fits(doc: Doc, deckRef: string, l: Lay, except?: string): boolean {
  const d = doc.decks.find((x) => x.ref === deckRef);
  if (!d) return false;
  if (l.x < 0 || l.y < 0 || l.w < 1 || l.h < 1 || l.x + l.w > d.canvas.cols || l.y + l.h > d.canvas.rows + 1) return false;
  return !boxesOf(doc, deckRef, except).some((b) => hit(b, l));
}
/** ช่องว่างแรก (บน→ล่าง ซ้าย→ขวา) ของกล่องขนาด w×h — ไม่มี ⇒ แถวใหม่ใต้สุด */
export function freeSpot(doc: Doc, deckRef: string, w = 2, h = 1): Lay {
  const d = doc.decks.find((x) => x.ref === deckRef);
  const cols = d?.canvas.cols ?? 12;
  const rows = d?.canvas.rows ?? 1;
  const ww = Math.min(w, cols);
  const boxes = boxesOf(doc, deckRef);
  for (let y = 0; y + h <= rows; y++) for (let x = 0; x + ww <= cols; x++) if (!boxes.some((b) => hit(b, { x, y, w: ww, h }))) return { x, y, w: ww, h };
  const bottom = Math.max(rows, ...boxes.map((b) => b.y + b.h));
  return { x: 0, y: bottom, w: ww, h };
}
/** แถว/คอลัมน์ของดาดฟ้าให้พอกับกล่องทั้งหมด (ขยายอย่างเดียว) */
export function fitCanvas(doc: Doc, deckRef: string): Doc {
  const d = doc.decks.find((x) => x.ref === deckRef);
  if (!d || d.canvas.mode !== "GRID") return doc;
  const boxes = boxesOf(doc, deckRef);
  const rows = Math.min(1000, Math.max(d.canvas.rows, ...boxes.map((b) => b.y + b.h)));
  const cols = Math.min(1000, Math.max(d.canvas.cols, ...boxes.map((b) => b.x + b.w)));
  if (rows === d.canvas.rows && cols === d.canvas.cols) return doc;
  return { ...doc, decks: doc.decks.map((x) => (x.ref === deckRef ? { ...x, canvas: { ...x.canvas, rows, cols } } : x)) };
}
/** ขนาดเล็กสุดที่ตารางย่อได้ (ไม่ตัดกล่อง) */
export function minCanvas(doc: Doc, deckRef: string): { cols: number; rows: number } {
  const boxes = boxesOf(doc, deckRef);
  return { cols: Math.max(1, ...boxes.map((b) => b.x + b.w)), rows: Math.max(1, ...boxes.map((b) => b.y + b.h)) };
}

// ═══════════════ เคบิน/เตียง ═══════════════
/** รหัสถัดไป: ตัวอักษรนำของเคบินล่าสุดบนดาดฟ้า (ไม่มี ⇒ C) + เลขถัดจากเลขสูงสุดของตัวอักษรนั้นทั้งผัง */
export function nextCode(doc: Doc, deckRef: string, like?: string): string {
  const onDeck = cabinsOf(doc, deckRef);
  const src = like ?? onDeck[onDeck.length - 1]?.code ?? doc.cabins[doc.cabins.length - 1]?.code ?? "C0";
  const pre = (src.match(/^[^\d]*/)?.[0] ?? "C").slice(0, 8) || "C";
  const used = new Set(doc.cabins.map((c) => c.code.trim()));
  let n = Math.max(0, ...doc.cabins.map((c) => (c.code.startsWith(pre) && /^\d+$/.test(c.code.slice(pre.length)) ? Number(c.code.slice(pre.length)) : 0))) + 1;
  while (used.has(`${pre}${n}`)) n++;
  return `${pre}${n}`.slice(0, 16);
}
/** ชนิดเตียงตั้งต้นตามแบบเตียงของเคบิน (ตำแหน่งที่ i) */
export function kindFor(bed: BedType, i: number): BedKind {
  return bed === "DOUBLE" ? "DOUBLE_HALF" : bed === "BUNK" ? (i % 2 === 0 ? "BUNK_LOWER" : "BUNK_UPPER") : "SINGLE";
}
const nextBerthCode = (bs: DBerth[]) => {
  const used = new Set(bs.map((b) => b.code));
  let n = Math.max(0, ...bs.map((b) => (/^\d+$/.test(b.code) ? Number(b.code) : 0))) + 1;
  while (used.has(String(n))) n++;
  return String(n);
};
export function addCabin(doc: Doc, deckRef: string, cabinTypeId: string, at?: Lay, from?: DCabin): { doc: Doc; ref: string } {
  const ref = newRef("c");
  const l = at ?? freeSpot(doc, deckRef, from?.layout.w ?? 2, from?.layout.h ?? 1);
  const code = nextCode(doc, deckRef, from?.code);
  const bed = from?.bedType ?? "TWIN_OR_DOUBLE";
  const src = from ? berthsOf(doc, from.ref) : null;
  const n = src ? src.length : 2;
  const cabin: DCabin = { ref, uid: ref, deck: deckRef, code, cabinTypeId: from?.cabinTypeId ?? cabinTypeId, bedType: bed, sellPerBerth: from?.sellPerBerth ?? false, sortOrder: doc.cabins.filter((c) => c.deck === deckRef).length, layout: l };
  const berths: DBerth[] = Array.from({ length: n }, (_, i) => { const br = newRef("b"); return { ref: br, uid: br, cabin: ref, code: src?.[i]?.code ?? String(i + 1), sortOrder: i, bedKind: src?.[i]?.bedKind ?? kindFor(bed, i), sellable: src?.[i]?.sellable ?? true }; });
  return { doc: fitCanvas({ ...doc, cabins: [...doc.cabins, cabin], berths: [...doc.berths, ...berths] }, deckRef), ref };
}
export function removeCabin(doc: Doc, ref: string): Doc {
  return { ...doc, cabins: doc.cabins.filter((c) => c.ref !== ref), berths: doc.berths.filter((b) => b.cabin !== ref) };
}
export function patchCabin(doc: Doc, ref: string, p: Partial<DCabin>): Doc {
  const c0 = doc.cabins.find((c) => c.ref === ref);
  if (!c0) return doc;
  let next: Doc = { ...doc, cabins: doc.cabins.map((c) => (c.ref === ref ? { ...c, ...p } : c)) };
  if (p.bedType && p.bedType !== c0.bedType && p.bedType !== "MIXED") {
    // เปลี่ยนแบบเตียง ⇒ ชนิดเตียงทุกเตียง (ยกเว้นเสริม) ตามแบบใหม่ · เตียงคู่ ⇒ ขายทั้งห้อง
    let i = 0;
    next = { ...next, berths: next.berths.map((b) => (b.cabin === ref && b.bedKind !== "EXTRA" ? { ...b, bedKind: kindFor(p.bedType as BedType, i++) } : b)) };
    if (p.bedType === "DOUBLE") next = { ...next, cabins: next.cabins.map((c) => (c.ref === ref ? { ...c, sellPerBerth: false } : c)) };
  }
  if (p.deck && p.deck !== c0.deck) {
    const moved = next.cabins.find((c) => c.ref === ref)!;
    const spot = freeSpot({ ...next, cabins: next.cabins.filter((c) => c.ref !== ref) }, p.deck, moved.layout.w, moved.layout.h);
    next = fitCanvas({ ...next, cabins: next.cabins.map((c) => (c.ref === ref ? { ...c, layout: spot, sortOrder: 9999 } : c)) }, p.deck);
  }
  return next;
}
/** จำนวนเตียงทั้งหมดของเคบิน (เพิ่มท้าย/ลบท้าย) */
export function setBerthCount(doc: Doc, cabinRef: string, n: number): Doc {
  const c = doc.cabins.find((x) => x.ref === cabinRef);
  if (!c) return doc;
  const bs = berthsOf(doc, cabinRef);
  const want = Math.max(0, Math.min(99, n));
  if (want === bs.length) return doc;
  if (want < bs.length) {
    const drop = new Set(bs.slice(want).map((b) => b.ref));
    return { ...doc, berths: doc.berths.filter((b) => !drop.has(b.ref)) };
  }
  const add: DBerth[] = [];
  const all = [...bs];
  for (let i = bs.length; i < want; i++) {
    const r = newRef("b");
    const b: DBerth = { ref: r, uid: r, cabin: cabinRef, code: nextBerthCode(all), sortOrder: (all[all.length - 1]?.sortOrder ?? -1) + 1, bedKind: kindFor(c.bedType, i), sellable: true };
    all.push(b);
    add.push(b);
  }
  return { ...doc, berths: [...doc.berths, ...add] };
}
export function addBerth(doc: Doc, cabinRef: string, kind?: BedKind): Doc {
  const c = doc.cabins.find((x) => x.ref === cabinRef);
  if (!c) return doc;
  const bs = berthsOf(doc, cabinRef);
  const r = newRef("b");
  const b: DBerth = { ref: r, uid: r, cabin: cabinRef, code: nextBerthCode(bs), sortOrder: (bs[bs.length - 1]?.sortOrder ?? -1) + 1, bedKind: kind ?? kindFor(c.bedType, bs.length), sellable: true };
  return { ...doc, berths: [...doc.berths, b] };
}
export const patchBerth = (doc: Doc, ref: string, p: Partial<DBerth>): Doc => ({ ...doc, berths: doc.berths.map((b) => (b.ref === ref ? { ...b, ...p } : b)) });
export const removeBerth = (doc: Doc, ref: string): Doc => ({ ...doc, berths: doc.berths.filter((b) => b.ref !== ref) });
export const setLayout = (doc: Doc, ref: string, l: Lay): Doc => {
  const c = doc.cabins.find((x) => x.ref === ref);
  if (c) return fitCanvas({ ...doc, cabins: doc.cabins.map((x) => (x.ref === ref ? { ...x, layout: l } : x)) }, c.deck);
  const d = doc.decks.find((x) => x.areas.some((a) => a.key === ref));
  if (!d) return doc;
  return fitCanvas({ ...doc, decks: doc.decks.map((x) => (x.ref === d.ref ? { ...x, areas: x.areas.map((a) => (a.key === ref ? { ...a, layout: l } : a)) } : x)) }, d.ref);
};

// ═══════════════ ดาดฟ้า/พื้นที่ ═══════════════
export function addDeck(doc: Doc, name: I18n): { doc: Doc; ref: string } {
  const ref = newRef("d");
  return { doc: { ...doc, decks: [...doc.decks, { ref, uid: ref, name, canvas: { mode: "GRID", cols: 12, rows: 2 }, areas: [], backgroundFileId: null }] }, ref };
}
export const patchDeck = (doc: Doc, ref: string, p: Partial<DDeck>): Doc => ({ ...doc, decks: doc.decks.map((d) => (d.ref === ref ? { ...d, ...p } : d)) });
/** ลบดาดฟ้าได้เมื่อไม่มีเคบิน (พื้นที่ถูกลบตามไปด้วย) */
export function removeDeck(doc: Doc, ref: string): Doc {
  if (doc.cabins.some((c) => c.deck === ref)) return doc;
  return { ...doc, decks: doc.decks.filter((d) => d.ref !== ref) };
}
export function moveDeck(doc: Doc, ref: string, dir: -1 | 1): Doc {
  const i = doc.decks.findIndex((d) => d.ref === ref);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= doc.decks.length) return doc;
  const decks = [...doc.decks];
  [decks[i], decks[j]] = [decks[j]!, decks[i]!];
  return { ...doc, decks };
}
export function addArea(doc: Doc, deckRef: string, label: I18n, at?: Lay, from?: Area): { doc: Doc; key: string } {
  const key = newRef("a").slice(0, 40);
  const l = at ?? freeSpot(doc, deckRef, from?.layout.w ?? 2, from?.layout.h ?? 1);
  return { doc: fitCanvas({ ...doc, decks: doc.decks.map((d) => (d.ref === deckRef ? { ...d, areas: [...d.areas, { key, label: from ? { ...from.label } : label, layout: l }] } : d)) }, deckRef), key };
}
export const patchArea = (doc: Doc, key: string, p: Partial<Area>): Doc => ({ ...doc, decks: doc.decks.map((d) => ({ ...d, areas: d.areas.map((a) => (a.key === key ? { ...a, ...p } : a)) })) });
export const removeArea = (doc: Doc, key: string): Doc => ({ ...doc, decks: doc.decks.map((d) => ({ ...d, areas: d.areas.filter((a) => a.key !== key) })) });
/** ดาดฟ้าแบบรายการ/รูป ⇒ จัดลงตาราง (แถวละ 6 เคบิน กว้าง 2) */
export function toGrid(doc: Doc, deckRef: string): Doc {
  const d = doc.decks.find((x) => x.ref === deckRef);
  if (!d || d.canvas.mode === "GRID") return doc;
  const cs = cabinsOf(doc, deckRef);
  const pos = new Map(cs.map((c, i) => [c.ref, { x: (i % 6) * 2, y: Math.floor(i / 6), w: 2, h: 1 }] as [string, Lay]));
  const rows = Math.max(1, Math.ceil(cs.length / 6));
  const areas = d.areas.map((a, i) => ({ ...a, layout: { x: (i % 6) * 2, y: rows + Math.floor(i / 6), w: 2, h: 1 } }));
  return {
    ...doc,
    decks: doc.decks.map((x) => (x.ref === deckRef ? { ...x, canvas: { mode: "GRID", cols: 12, rows: rows + Math.ceil(areas.length / 6) }, areas } : x)),
    cabins: doc.cabins.map((c) => (pos.has(c.ref) ? { ...c, layout: pos.get(c.ref)! } : c)),
  };
}
