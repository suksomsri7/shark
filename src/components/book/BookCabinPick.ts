// components/book/BookCabinPick.ts — อ่านการเลือกเคบิน/คนของหน้าเรือจากพารามิเตอร์ เทียบกับผังของ VM · RUN TRIPS L1.5b1
// บริสุทธิ์: ไม่มี I/O ไม่มีเงิน — นับเฉพาะเคบิน/เตียง/คน เพื่อเลือกสภาพของจอและสร้างลิงก์ · ผู้ตัดสินจริงคือ platform (ตรวจซ้ำทุกคำขอ)
import { parseBookCabins, parseBookSelection, selectionParamsOf, selectionPeople, selectionQuery, type BookCabinRateVM, type BookCabinVM, type BookLiveaboardVM, type BookSelection } from "@/lib/platform/trips-book-core";

export type BookCabinPick = {
  /** เคบินที่เลือกและใช้ได้ (เรียงตามผัง · ประเภทเดียว) */
  cabins: BookCabinVM[];
  beds: number;
  /** ประเภทคน + ราคาต่อคนของเคบินที่เลือก */
  pax: BookCabinRateVM["pax"];
  /** คนที่เลือก (เฉพาะประเภทคนที่มีราคาในเคบินนี้ · ยังไม่เลือกเคบิน ⇒ ตามพารามิเตอร์ เพื่อพาไปกับเคบินถัดไป) */
  sel: BookSelection;
  seated: number;
  people: number;
  /** TAKEN = เคบินในลิงก์ไม่ว่างแล้ว · BAD = อ้างเคบินที่ไม่มีในรอบนี้/คนละประเภท · PAX = คนไม่เท่าเตียง */
  problem: "TAKEN" | "BAD" | "PAX" | null;
  /** ref ของเคบินที่เพิ่งไม่ว่าง (กรอบแดงบนผัง) */
  taken: string[];
};

const EMPTY: BookSelection = { pax: [], extras: [], zone: null };

/** ราคาต่อคนของเคบิน (จับคู่ประเภท + จำนวนเตียงหลัก) */
export function cabinRates(vm: Pick<BookLiveaboardVM, "cabinTypes">, c: BookCabinVM): BookCabinRateVM["pax"] {
  return vm.cabinTypes[c.type]?.rates.find((r) => r.nMain === c.nMain)?.pax ?? [];
}
/** กดเลือกได้ = ว่าง และมีราคาของคนที่นับเตียง */
export const cabinOpen = (vm: Pick<BookLiveaboardVM, "cabinTypes">, c: BookCabinVM): boolean => c.state === "FREE" && cabinRates(vm, c).some((p) => p.seat);

const count = (xs: readonly number[]): number => {
  let n = 0;
  for (const x of xs) n += x;
  return n;
};
const bedsOf = (cs: readonly BookCabinVM[]): number => count(cs.map((c) => c.nMain));
const seatedOf = (sel: BookSelection, pax: BookCabinRateVM["pax"]): number => count(sel.pax.filter((p) => pax.some((x) => x.code === p.code && x.seat)).map((p) => p.qty));

export function cabinPickOf(vm: BookLiveaboardVM, sp: Record<string, unknown>): BookCabinPick {
  const params = Object.fromEntries(Object.entries(selectionParamsOf(sp)).filter(([k]) => k.startsWith("n.")));
  const asked = parseBookSelection(params);
  const none = (problem: BookCabinPick["problem"], taken: string[] = []): BookCabinPick => ({ cabins: [], beds: 0, pax: [], sel: asked ?? EMPTY, seated: 0, people: 0, problem, taken });
  if (sp.c === undefined || !vm.slot) return none(null);
  const refs = parseBookCabins(sp.c);
  if (!refs) return none("BAD");
  const cabins = vm.cabins.filter((c) => refs.includes(c.ref));
  const first = cabins[0];
  if (!first || cabins.length !== refs.length || cabins.some((c) => c.type !== first.type)) return none("BAD");
  const gone = cabins.filter((c) => !cabinOpen(vm, c));
  if (gone.length) return none("TAKEN", gone.map((c) => c.ref));
  const pax = cabinRates(vm, first);
  const sel: BookSelection = { ...EMPTY, pax: (asked?.pax ?? []).filter((p) => pax.some((x) => x.code === p.code)) };
  const beds = bedsOf(cabins);
  const seated = seatedOf(sel, pax);
  const people = selectionPeople(sel);
  return { cabins, beds, pax, sel, seated, people, problem: seated === beds && people <= vm.maxSeats ? null : "PAX", taken: [] };
}

/** คนที่พาไปกับชุดเคบินใหม่: ครบเตียงอยู่แล้ว ⇒ คงเดิม · ขาด ⇒ เติมประเภทหลัก · เกิน ⇒ ตั้งใหม่เป็นประเภทหลักเท่าเตียง (ลูกค้าปรับต่อได้ที่ปุ่ม − +) */
function fitPax(sel: BookSelection, pax: BookCabinRateVM["pax"], beds: number, max: number): BookSelection {
  const lead = pax.find((p) => p.seat && p.code === "ADULT") ?? pax.find((p) => p.seat);
  if (!lead) return EMPTY;
  const kept = sel.pax.filter((p) => pax.some((x) => x.code === p.code));
  const seats = kept.filter((p) => pax.some((x) => x.code === p.code && x.seat));
  const rest = kept.filter((p) => !seats.includes(p));
  const seated = count(seats.map((p) => p.qty));
  let next = seats;
  if (seated > beds) next = [{ code: lead.code, qty: beds }];
  else if (seated < beds) next = [...seats.filter((p) => p.code !== lead.code), { code: lead.code, qty: beds - seated + (seats.find((p) => p.code === lead.code)?.qty ?? 0) }];
  const all: BookSelection = { ...EMPTY, pax: [...next, ...rest] };
  return selectionPeople(all) <= max ? all : { ...EMPTY, pax: next };
}

/** กดเคบินนี้แล้วได้อะไร: เอาออก/เพิ่ม · null = กดไม่ได้ (ไม่ว่าง · คนละประเภท · เกินเพดานคนต่อครั้ง) */
export function cabinToggle(vm: BookLiveaboardVM, pick: BookCabinPick, c: BookCabinVM): Record<string, string> | null {
  const on = pick.cabins.some((x) => x.ref === c.ref);
  const next = on ? pick.cabins.filter((x) => x.ref !== c.ref) : [...pick.cabins, c];
  const first = pick.cabins[0];
  if (!on && (!cabinOpen(vm, c) || (first !== undefined && first.type !== c.type) || pick.beds + c.nMain > vm.maxSeats)) return null;
  const head = next[0];
  if (!head) return {};
  return cabinQuery(next, fitPax(pick.sel, cabinRates(vm, head), bedsOf(next), vm.maxSeats));
}
export function cabinQuery(cabins: readonly BookCabinVM[], sel: BookSelection): Record<string, string> {
  return cabins.length ? { c: cabins.map((c) => c.ref).join(","), ...selectionQuery(sel) } : {};
}

/** เดือนก่อน/ถัดไป "YYYY-MM" (ข้อความล้วน) */
export function shiftMonth(month: string, by: 1 | -1): string {
  const i = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by;
  return `${String(Math.floor(i / 12)).padStart(4, "0")}-${String((i % 12) + 1).padStart(2, "0")}`;
}
