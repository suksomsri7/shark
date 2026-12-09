// ─────────────────────────────────────────────────────────────
// trips/liveaboard/plan-core.ts — ตัวคิดบริสุทธิ์ของผังเรือ Liveaboard · RUN TRIPS L1.1 (ใบ §3.1 · §8 P · M5 · OC-3)
//   berthSortKey · validatePlan (คืนรายการ ไม่ throw) · diffPlans (ต่อ berthKey)
// 🔴 pure ล้วน: ไม่ import ฐาน/เครือข่าย/โมดูลแอป · ไม่สร้างที่ขาย — ผู้ใช้: L1.2 (ตัวสร้าง/เผยแพร่/ตัวตรวจผลกระทบ) · seed
// กติกาความหมาย (ผูกทั้งสาย L · ใบ §3.1):
//   1. cabinKey/berthKey = cuid ที่แอปสร้าง ผู้ใช้ไม่เห็น · ไม่ได้มาจาก code · ไม่ใช้ซ้ำ (กุญแจที่หายจากเวอร์ชันหนึ่งห้ามกลับมา)
//   2. berthKey ผูก cabinKey ตลอดชีวิต (ย้ายเตียงข้ามเคบิน = เตียงใหม่กุญแจใหม่)
//   3. เปิดร่างใหม่ = คัดลอกทั้งชุด (id ใหม่ · กุญแจ + sortKey คัดลอกตาม) · คัดลอกเรือ = กุญแจใหม่ทั้งหมด
//   4. sortKey = berthSortKey(deck.sortOrder, cabin.sortOrder, berth.sortOrder) คำนวณครั้งเดียวตอนสร้างเตียง
// ─────────────────────────────────────────────────────────────

export type PlanDeck = { id: string; sortOrder: number };
export type PlanCabin = {
  id: string;
  deckId: string;
  cabinKey: string;
  code: string;
  cabinTypeId: string;
  bedType: string;
  sellPerBerth: boolean;
  sortOrder: number;
  layout?: unknown;
};
export type PlanBerth = { id: string; cabinId: string; berthKey: string; code: string; sortOrder: number; bedKind: string; sellable: boolean };
/** แผน = แถวแบนแบบตารางฐาน · เตียงโยงเคบินด้วย cabinId ภายในแผนเดียวกัน */
export type Plan = { vesselId: string; decks: readonly PlanDeck[]; cabins: readonly PlanCabin[]; berths: readonly PlanBerth[] };
export type PlanCabinType = { id: string; code: string; vesselId: string | null; status: string };
export type ValidatePlanOptions = {
  /** เวอร์ชันฐานของร่าง (basedOn) — ใช้ตรวจ BERTH_KEY_MOVED / KEY_REUSED */
  base?: Plan | null;
  /** กุญแจที่เรือนี้เคยใช้ในทุกเวอร์ชัน (รวมฐาน) */
  everCabinKeys?: readonly string[];
  everBerthKeys?: readonly string[];
  maxGuests: number;
  licenceCapacity?: number | null;
  cabinTypes: readonly PlanCabinType[];
};
export type PlanIssueCode =
  | "DUP_CABIN_CODE"
  | "DUP_CABIN_KEY"
  | "DUP_BERTH_KEY"
  | "DUP_BERTH_CODE"
  | "ORPHAN_ROW"
  | "CABIN_NO_BERTHS"
  | "BED_KIND_MISMATCH"
  | "DOUBLE_SELL_PER_BERTH"
  | "OVER_MAX_GUESTS"
  | "CABIN_TYPE_ARCHIVED"
  | "CABIN_TYPE_UNKNOWN"
  | "CABIN_TYPE_OTHER_VESSEL"
  | "DUP_TYPE_LABEL"
  | "BERTH_KEY_MOVED"
  | "KEY_REUSED"
  | "W28";
export type PlanIssue = {
  level: "ERROR" | "WARN";
  code: PlanIssueCode;
  messageTh: string;
  cabinId?: string;
  berthId?: string;
  cabinKey?: string;
  berthKey?: string;
};

const DECK_MAX = 999;
const CABIN_MAX = 9999;
const BERTH_MAX = 99;
const part = (n: number, max: number, width: number, what: string): string => {
  if (!Number.isInteger(n) || n < 0 || n > max) throw new RangeError(`berthSortKey: ลำดับ${what}ต้องเป็นจำนวนเต็ม 0–${max} (ได้ ${n})`);
  return String(n).padStart(width, "0");
};
/** "DDD|CCCC|BB" — เรียงสตริง = เรียงตามผัง (ดาดฟ้า → เคบิน → เตียง) · นอกช่วง/ไม่ใช่จำนวนเต็ม ⇒ throw */
export function berthSortKey(deckSort: number, cabinSort: number, berthSort: number): string {
  return `${part(deckSort, DECK_MAX, 3, "ดาดฟ้า")}|${part(cabinSort, CABIN_MAX, 4, "เคบิน")}|${part(berthSort, BERTH_MAX, 2, "เตียง")}`;
}

/** เตียงที่เข้ากับชนิดเตียงของเคบิน (ไม่นับ EXTRA = เตียงเสริม ใส่ได้ทุกชนิดเคบิน) */
function bedKindsOk(bedType: string, kinds: readonly string[]): boolean {
  const all = (k: string) => kinds.every((x) => x === k);
  switch (bedType) {
    case "DOUBLE":
      return kinds.length === 2 && all("DOUBLE_HALF");
    case "TWIN_OR_DOUBLE":
      return kinds.length === 2 && (all("SINGLE") || all("DOUBLE_HALF"));
    case "TWIN":
      return kinds.length > 0 && all("SINGLE");
    case "BUNK":
      return kinds.length > 0 && kinds.every((x) => x === "BUNK_UPPER" || x === "BUNK_LOWER");
    case "MIXED":
      return true;
    default:
      return false;
  }
}

const dupes = (xs: readonly string[]): Set<string> => {
  const seen = new Set<string>();
  const out = new Set<string>();
  for (const x of xs) (seen.has(x) ? out : seen).add(x);
  return out;
};

/** ตรวจแผนทั้งชุด — คืนรายการปัญหา (ไม่ throw) · แผนถูกต้องไม่มีคำเตือน ⇒ [] */
export function validatePlan(plan: Plan, opts: ValidatePlanOptions): PlanIssue[] {
  const out: PlanIssue[] = [];
  const err = (code: PlanIssueCode, messageTh: string, at: Omit<PlanIssue, "level" | "code" | "messageTh"> = {}) => out.push({ level: "ERROR", code, messageTh, ...at });

  // รหัส/กุญแจซ้ำในแผน
  const dupCode = dupes(plan.cabins.map((c) => c.code));
  for (const c of plan.cabins) if (dupCode.has(c.code)) err("DUP_CABIN_CODE", `รหัสเคบิน ${c.code} ซ้ำกันในผัง`, { cabinId: c.id });
  const dupCk = dupes(plan.cabins.map((c) => c.cabinKey));
  for (const c of plan.cabins) if (dupCk.has(c.cabinKey)) err("DUP_CABIN_KEY", `เคบิน ${c.code} ใช้กุญแจซ้ำกับเคบินอื่น`, { cabinId: c.id, cabinKey: c.cabinKey });
  const dupBk = dupes(plan.berths.map((b) => b.berthKey));
  for (const b of plan.berths) if (dupBk.has(b.berthKey)) err("DUP_BERTH_KEY", `เตียง ${b.code} ใช้กุญแจซ้ำกับเตียงอื่น`, { berthId: b.id, berthKey: b.berthKey });
  // รหัสเตียงซ้ำในเคบินเดียวกัน (คู่กับ unique VesselBerth(cabinId, code) · มติรอบ 3 mn-4)
  const seenBerthCode = new Set<string>();
  const dupBc = new Set<string>();
  for (const b of plan.berths) {
    const k = `${b.cabinId}\u0000${b.code}`;
    (seenBerthCode.has(k) ? dupBc : seenBerthCode).add(k);
  }
  for (const b of plan.berths) if (dupBc.has(`${b.cabinId}\u0000${b.code}`)) err("DUP_BERTH_CODE", `รหัสเตียง ${b.code} ซ้ำกันในเคบินเดียวกัน`, { berthId: b.id, berthKey: b.berthKey });

  // แถวกำพร้า: เคบินที่ deckId ไม่อยู่ในแผน · เตียงที่ cabinId ไม่อยู่ในแผน (มติรอบ 3 mn-4)
  const deckIds = new Set(plan.decks.map((d) => d.id));
  const cabinIds = new Set(plan.cabins.map((c) => c.id));
  for (const c of plan.cabins) if (!deckIds.has(c.deckId)) err("ORPHAN_ROW", `เคบิน ${c.code} อยู่บนดาดฟ้าที่ไม่มีในผัง`, { cabinId: c.id, cabinKey: c.cabinKey });
  for (const b of plan.berths) if (!cabinIds.has(b.cabinId)) err("ORPHAN_ROW", `เตียง ${b.code} อยู่ในเคบินที่ไม่มีในผัง`, { berthId: b.id, berthKey: b.berthKey });

  // เตียงต่อเคบิน · ชนิดเตียง · ขายแยกเตียงคู่
  const berthsOf = new Map<string, PlanBerth[]>();
  for (const b of plan.berths) berthsOf.set(b.cabinId, [...(berthsOf.get(b.cabinId) ?? []), b]);
  for (const c of plan.cabins) {
    const bs = berthsOf.get(c.id) ?? [];
    if (bs.length === 0) err("CABIN_NO_BERTHS", `เคบิน ${c.code} ยังไม่มีเตียง`, { cabinId: c.id });
    else if (!bedKindsOk(c.bedType, bs.filter((b) => b.bedKind !== "EXTRA").map((b) => b.bedKind)))
      err("BED_KIND_MISMATCH", `ชนิดเตียงในเคบิน ${c.code} ไม่ตรงกับชนิดเตียงของเคบิน`, { cabinId: c.id });
    if (c.bedType === "DOUBLE" && c.sellPerBerth) err("DOUBLE_SELL_PER_BERTH", `เคบิน ${c.code} เตียงคู่ ขายแยกเตียงไม่ได้`, { cabinId: c.id }); // m2 · OQ3
  }

  // ความจุ
  const sellable = plan.berths.filter((b) => b.sellable).length;
  if (sellable > opts.maxGuests) err("OVER_MAX_GUESTS", `เตียงที่ขายได้ ${sellable} เกินจำนวนแขกสูงสุดของเรือ ${opts.maxGuests}`);

  // ประเภทเคบิน
  const types = new Map(opts.cabinTypes.map((t) => [t.id, t] as [string, PlanCabinType]));
  const used = new Map<string, PlanCabinType>();
  for (const c of plan.cabins) {
    const t = types.get(c.cabinTypeId);
    if (!t) {
      err("CABIN_TYPE_UNKNOWN", `เคบิน ${c.code} ใช้ประเภทที่ไม่มีในหน่วยนี้`, { cabinId: c.id });
      continue;
    }
    used.set(t.id, t);
    if (t.vesselId !== null && t.vesselId !== plan.vesselId) err("CABIN_TYPE_OTHER_VESSEL", `เคบิน ${c.code} ใช้ประเภทของเรือลำอื่น`, { cabinId: c.id });
    if (t.status === "ARCHIVED") err("CABIN_TYPE_ARCHIVED", `เคบิน ${c.code} ใช้ประเภท ${t.code} ที่เลิกใช้แล้ว`, { cabinId: c.id });
  }
  const labelDup = dupes([...used.values()].map((t) => t.code));
  for (const code of labelDup) err("DUP_TYPE_LABEL", `ป้ายประเภท ${code} ซ้ำกันในผัง (ประเภทใช้ร่วมกับประเภทเฉพาะเรือ)`);

  // กุญแจเทียบฐาน (M5)
  const cabinById = new Map(plan.cabins.map((c) => [c.id, c] as [string, PlanCabin]));
  const base = opts.base ?? null;
  const baseCabinKeys = new Set(base?.cabins.map((c) => c.cabinKey) ?? []);
  const baseBerthKeys = new Set(base?.berths.map((b) => b.berthKey) ?? []);
  if (base) {
    const baseCabinById = new Map(base.cabins.map((c) => [c.id, c] as [string, PlanCabin]));
    const baseOwner = new Map(base.berths.map((b) => [b.berthKey, baseCabinById.get(b.cabinId)?.cabinKey] as [string, string | undefined]));
    for (const b of plan.berths) {
      if (!baseOwner.has(b.berthKey)) continue;
      const now = cabinById.get(b.cabinId)?.cabinKey;
      if (now !== baseOwner.get(b.berthKey)) err("BERTH_KEY_MOVED", `เตียง ${b.code} ถูกย้ายข้ามเคบิน — ให้ลบเตียงเดิมแล้วเพิ่มเตียงใหม่`, { berthId: b.id, berthKey: b.berthKey });
    }
  }
  const everC = new Set(opts.everCabinKeys ?? []);
  const everB = new Set(opts.everBerthKeys ?? []);
  for (const c of plan.cabins)
    if (everC.has(c.cabinKey) && !baseCabinKeys.has(c.cabinKey)) err("KEY_REUSED", `เคบิน ${c.code} ใช้กุญแจของเคบินที่เคยลบไปแล้ว`, { cabinId: c.id, cabinKey: c.cabinKey });
  for (const b of plan.berths)
    if (everB.has(b.berthKey) && !baseBerthKeys.has(b.berthKey)) err("KEY_REUSED", `เตียง ${b.code} ใช้กุญแจของเตียงที่เคยลบไปแล้ว`, { berthId: b.id, berthKey: b.berthKey });

  // คำเตือนใบอนุญาต (W28 · ไม่บล็อก)
  const lic = opts.licenceCapacity ?? null;
  if (lic !== null && sellable > lic) out.push({ level: "WARN", code: "W28", messageTh: `เตียงที่ขายได้ ${sellable} เกินความจุตามใบอนุญาต ${lic}` });
  return out;
}

export type PlanDiffKind = "ADDED" | "REMOVED" | "STRUCT_CHANGED" | "UNCHANGED";
export type PlanDiffRow = {
  berthKey: string;
  kind: PlanDiffKind;
  cabinKey: string | null;
  baseBerthId: string | null;
  nextBerthId: string | null;
  /** คอลัมน์โครงที่เปลี่ยน (เฉพาะ STRUCT_CHANGED) */
  changed: string[];
};
type Side = { berth: PlanBerth; cabin: PlanCabin | undefined };
const sideMap = (p: Plan): Map<string, Side> => {
  const cabins = new Map(p.cabins.map((c) => [c.id, c] as [string, PlanCabin]));
  return new Map(p.berths.map((b) => [b.berthKey, { berth: b, cabin: cabins.get(b.cabinId) }] as [string, Side]));
};
/**
 * เทียบสองแผนต่อ berthKey (หนึ่งแถวต่อกุญแจที่อยู่ในแผนใดแผนหนึ่ง · เรียงตามฐานแล้วตามด้วยที่เพิ่ม)
 * STRUCT_CHANGED = cabinKey (เคบินที่ถือเตียงเปลี่ยน · มติรอบ 3 mn-3) · cabinTypeId · bedType · sellPerBerth (ของเคบินที่ถือเตียง) · bedKind · sellable เปลี่ยน — ย้ายดาดฟ้า/รหัส/layout/sortOrder ไม่นับ
 */
export function diffPlans(base: Plan, next: Plan): PlanDiffRow[] {
  const a = sideMap(base);
  const b = sideMap(next);
  const out: PlanDiffRow[] = [];
  for (const [k, x] of a) {
    const y = b.get(k);
    if (!y) {
      out.push({ berthKey: k, kind: "REMOVED", cabinKey: x.cabin?.cabinKey ?? null, baseBerthId: x.berth.id, nextBerthId: null, changed: [] });
      continue;
    }
    const changed: string[] = [];
    if (x.cabin?.cabinKey !== y.cabin?.cabinKey) changed.push("cabinKey");
    if (x.cabin?.cabinTypeId !== y.cabin?.cabinTypeId) changed.push("cabinTypeId");
    if (x.cabin?.bedType !== y.cabin?.bedType) changed.push("bedType");
    if (x.cabin?.sellPerBerth !== y.cabin?.sellPerBerth) changed.push("sellPerBerth");
    if (x.berth.bedKind !== y.berth.bedKind) changed.push("bedKind");
    if (x.berth.sellable !== y.berth.sellable) changed.push("sellable");
    out.push({ berthKey: k, kind: changed.length ? "STRUCT_CHANGED" : "UNCHANGED", cabinKey: y.cabin?.cabinKey ?? null, baseBerthId: x.berth.id, nextBerthId: y.berth.id, changed });
  }
  for (const [k, y] of b) if (!a.has(k)) out.push({ berthKey: k, kind: "ADDED", cabinKey: y.cabin?.cabinKey ?? null, baseBerthId: null, nextBerthId: y.berth.id, changed: [] });
  return out;
}
