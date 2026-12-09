// TRIPS T1.4b ▸ ร่างแผนรถฝั่งจอ (ภาพ 12c ฉาก B–O) — ฟังก์ชันบริสุทธิ์: ร่างจาก VM · ย้าย/แทรกตามเวลา · เติมค่าเสนอ · สิ่งที่แก้ · ตรวจช่อง · payload ของ saveVehiclePlanAction
//   🔴 ไม่มี I/O ไม่อ่านนาฬิกา · ไม่ตัดสินแทนบริการ: บริการตรวจซ้ำทุกข้อ (ตัวเขียนเข้ม) — ฝั่งจอตรวจเพื่อชี้ช่องก่อนส่งเท่านั้น
//   🔴 ไม่คิดเงิน · ไม่แตะที่นั่งของรอบ (จำนวนคนในรถ = ผลรวมที่นั่งของการจองจาก VM เพื่อแสดงตัวนับเท่านั้น)
import type { VehiclePlanVM } from "@/lib/modules/trips/vehicle-plan";
import { CTL_RE, DRIVER_NAME_MAX, END_PLACE_MAX, HM_RE, STOP_TEXT_MAX, type Proposal } from "@/lib/modules/trips/vehicle-plan-core";

export type DStop = { bookingId: string; time: string; place: string; note: string; proposed: boolean };
export type DRun = {
  /** id รถของแผน · รถที่เพิ่มในร่าง = "new-<resourceId>" */
  key: string;
  id: string | null;
  resourceId: string;
  vehicleName: string | null;
  seats: number | null;
  driverName: string;
  endPlace: string;
  endTime: string;
  stops: DStop[];
  assigned: boolean;
  active: boolean;
};
export type Draft = { runs: DRun[]; self: DStop[]; none: string[]; staleCleared: boolean };
/** ที่อยู่ของการจองในร่าง: key ของรถ · "self" · "none" */
export type Where = string;
export const SELF = "self";
export const NONE = "none";

const stopOfVm = (s: { bookingId: string; place: string; note: string | null; time: string }): DStop => ({ bookingId: s.bookingId, time: s.time, place: s.place, note: s.note ?? "", proposed: false });

/** ร่างตั้งต้น = แผนที่โหลด (ลำดับรถ/จุดตามบริการ) */
/** เวลาที่พิมพ์ → "HH:MM" (รับ 730 · 0730 · 7:30 · 7.30) · อ่านไม่ได้ ⇒ คืนค่าเดิม (ตัวตรวจจะแจ้ง) — ช่องเวลาเป็นข้อความ 24 ชม. ไม่ขึ้นกับภาษาของเบราว์เซอร์ */
export function normHm(v: string): string {
  const t = v.trim().replace(/[.\s]/g, ":");
  const m = /^(\d{1,2}):?(\d{2})$/.exec(t);
  if (!m) return v.trim();
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h <= 23 && mi <= 59 ? `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}` : v.trim();
}
const nameKey = new Intl.Collator("th", { numeric: true });
export function draftOf(vm: VehiclePlanVM): Draft {
  // รถเรียงตามชื่อ (รถตู้ 1, 2, …) — รถที่สร้างพร้อมกันมีเวลาสร้างเท่ากัน ลำดับจากบริการจึงไม่คงที่
  const runs = [...vm.runs].sort((a, b) => nameKey.compare(a.vehicleName ?? "", b.vehicleName ?? "") || a.id.localeCompare(b.id));
  return {
    runs: runs.map((r) => ({
      key: r.id,
      id: r.id,
      resourceId: r.resourceId,
      vehicleName: r.vehicleName,
      seats: r.seats,
      driverName: r.driverName ?? "",
      endPlace: r.endPlace ?? "",
      endTime: r.endTime ?? "",
      stops: r.stops.map(stopOfVm),
      assigned: r.assigned,
      active: r.active,
    })),
    self: vm.self.map(stopOfVm),
    none: vm.unassigned.map((u) => u.bookingId),
    staleCleared: false,
  };
}

export type Loc = { where: Where; index: number; stop: DStop | null };
export function locsOf(d: Draft): Map<string, Loc> {
  const out = new Map<string, Loc>();
  for (const r of d.runs) r.stops.forEach((s, i) => out.set(s.bookingId, { where: r.key, index: i, stop: s }));
  d.self.forEach((s, i) => out.set(s.bookingId, { where: SELF, index: i, stop: s }));
  d.none.forEach((id, i) => out.set(id, { where: NONE, index: i, stop: null }));
  return out;
}

/** แทรกตามเวลา (เวลาว่างไปท้าย · เวลาเท่ากันไปหลังจุดเดิม) — คืนลำดับใหม่ + ตำแหน่งที่แทรก (เริ่ม 1) */
export function insertByTime(stops: readonly DStop[], s: DStop): { stops: DStop[]; pos: number } {
  const i = s.time ? stops.findIndex((x) => !x.time || x.time > s.time) : -1;
  const at = i < 0 ? stops.length : i;
  return { stops: [...stops.slice(0, at), s, ...stops.slice(at)], pos: at + 1 };
}

export type Fill = { time: string; place: string; note: string; proposed: boolean };
/** ค่าที่ระบบเติมเมื่อย้ายการจองไปปลายทาง (ภาพ C "ระบบจะเติมให้") — รถ→รถ คงค่าเดิม · เข้ารถจากที่อื่น = ค่าเสนอตามโซน · มาเอง = ค่าเริ่มของผู้มาเอง */
export function fillFor(d: Draft, vm: VehiclePlanVM, bookingId: string, dest: Where): Fill | null {
  if (dest === NONE) return null;
  const loc = locsOf(d).get(bookingId);
  const cur = loc?.stop ?? null;
  if (dest === SELF) return { time: vm.defaults.self.time, place: vm.defaults.self.place, note: "", proposed: true };
  if (cur && loc && loc.where !== SELF && loc.where !== NONE) return { time: cur.time, place: cur.place, note: cur.note, proposed: cur.proposed };
  const p: Proposal | undefined = vm.defaults.stops.find((x) => x.bookingId === bookingId);
  const zoneTime = p && p.source !== "SELF" ? p.time : null;
  const hint = vm.bookings[bookingId]?.hint ?? "";
  return { time: zoneTime ?? "", place: p && p.source !== "SELF" ? p.place : hint, note: "", proposed: true };
}

/** ย้ายการจองไปปลายทาง (ตำแหน่งในรถตามเวลา) — คืนร่างใหม่ + ตำแหน่งที่แทรก */
export function moveTo(d: Draft, bookingId: string, dest: Where, fill: Fill | null): { draft: Draft; pos: number } {
  const runs = d.runs.map((r) => ({ ...r, stops: r.stops.filter((s) => s.bookingId !== bookingId) }));
  let self = d.self.filter((s) => s.bookingId !== bookingId);
  let none = d.none.filter((id) => id !== bookingId);
  let pos = 0;
  const stop: DStop | null = fill ? { bookingId, time: fill.time, place: fill.place, note: fill.note, proposed: fill.proposed } : null;
  if (dest === NONE || !stop) none = [...none, bookingId];
  else if (dest === SELF) {
    self = [...self, stop];
    pos = self.length;
  } else {
    const r = runs.find((x) => x.key === dest);
    if (!r) none = [...none, bookingId];
    else {
      const ins = insertByTime(r.stops, stop);
      r.stops = ins.stops;
      pos = ins.pos;
    }
  }
  return { draft: { ...d, runs, self, none }, pos };
}

/** ตำแหน่งที่จะแทรก (สำหรับข้อความในกล่องย้าย) */
export function previewPos(d: Draft, bookingId: string, dest: Where, fill: Fill | null): number {
  return moveTo(d, bookingId, dest, fill).pos;
}

/** ปุ่ม "เติมเวลาและจุดรับตามโซน": เติมเฉพาะช่องว่าง (ไม่ทับที่ผู้ใช้แก้) แล้วเรียงแต่ละคันตามเวลา · ไม่ย้ายใครเข้ารถ (ใบ §0 · มติรอบ 2 ข้อ 1) */
export function proposeFill(d: Draft, vm: VehiclePlanVM): { draft: Draft; filled: number } {
  const pOf = new Map(vm.defaults.stops.map((p) => [p.bookingId, p]));
  let filled = 0;
  const fillStop = (s: DStop, t: string | null, pl: string): DStop => {
    const time = s.time || t || "";
    const place = s.place.trim() ? s.place : pl;
    if (time === s.time && place === s.place) return s;
    filled++;
    return { ...s, time, place, proposed: true };
  };
  const runs = d.runs.map((r) => {
    const stops = r.stops.map((s) => {
      const p = pOf.get(s.bookingId);
      const zone = p && p.source !== "SELF" ? p : null;
      return fillStop(s, zone?.time ?? null, zone?.place ?? vm.bookings[s.bookingId]?.hint ?? "");
    });
    const sorted = stops.map((s, i) => ({ s, i })).sort((a, b) => (a.s.time ? 0 : 1) - (b.s.time ? 0 : 1) || a.s.time.localeCompare(b.s.time) || a.i - b.i);
    return { ...r, stops: sorted.map((x) => x.s) };
  });
  const self = d.self.map((s) => fillStop(s, vm.defaults.self.time, vm.defaults.self.place));
  return { draft: { ...d, runs, self }, filled };
}

export function moveWithin(d: Draft, runKey: string, index: number, delta: -1 | 1): Draft {
  return {
    ...d,
    runs: d.runs.map((r) => {
      if (r.key !== runKey) return r;
      const j = index + delta;
      if (j < 0 || j >= r.stops.length) return r;
      const stops = [...r.stops];
      [stops[index], stops[j]] = [stops[j], stops[index]];
      return { ...r, stops };
    }),
  };
}

export function patchStop(d: Draft, bookingId: string, patch: Partial<Pick<DStop, "time" | "place" | "note">>): Draft {
  const up = (s: DStop): DStop => (s.bookingId === bookingId ? { ...s, ...patch, proposed: false } : s);
  return { ...d, runs: d.runs.map((r) => ({ ...r, stops: r.stops.map(up) })), self: d.self.map(up) };
}

/** เอารถออกจากแผน — ผู้โดยสารกลับ "ยังไม่จัด" (ไม่ปลดรถจากรอบ · OQ-B8) */
export function removeRun(d: Draft, runKey: string): Draft {
  const r = d.runs.find((x) => x.key === runKey);
  if (!r) return d;
  return { ...d, runs: d.runs.filter((x) => x.key !== runKey), none: [...d.none, ...r.stops.map((s) => s.bookingId)] };
}

/** เพิ่มรถเข้าร่าง · รถที่อยู่ในแผนที่โหลด (เอาออกแล้วเพิ่มคืนในร่างเดียวกัน) ⇒ ใช้ key/id เดิมของคันนั้น (จุดรับว่าง · ค่าตั้งใหม่) — บริการคืน DUPLICATE_RUN ถ้าส่งคันเดิมโดยไม่มี id (มติรอบ 5 ข้อ 1) */
export function addRun(d: Draft, v: { id: string; name: string; seats: number | null; assigned: boolean }, s: { driverName: string; endPlace: string; endTime: string }, orig?: Draft): Draft {
  if (d.runs.some((r) => r.resourceId === v.id)) return d;
  const o = orig?.runs.find((r) => r.resourceId === v.id && r.id);
  const key = o ? o.key : `new-${v.id}`;
  return { ...d, runs: [...d.runs, { key, id: o?.id ?? null, resourceId: v.id, vehicleName: v.name, seats: v.seats, driverName: s.driverName, endPlace: s.endPlace, endTime: s.endTime, stops: [], assigned: v.assigned, active: o ? o.active : true }] };
}

/** จัดรูปเวลาทุกช่องของร่าง (เวลารับ · เวลาถึงปลายทาง) — ใช้ก่อนตรวจ/บันทึก (มติรอบ 5 ข้อ 4 · คลิกบันทึกครั้งเดียวพอ) · ไม่มีอะไรเปลี่ยน ⇒ คืนตัวเดิม */
export function normDraft(d: Draft): Draft {
  let changed = false;
  const st = (s: DStop): DStop => {
    const time = normHm(s.time);
    if (time === s.time) return s;
    changed = true;
    return { ...s, time };
  };
  const runs = d.runs.map((r) => {
    const stops = r.stops.map(st);
    const endTime = r.endTime.trim() ? normHm(r.endTime) : "";
    if (endTime === r.endTime && stops.every((s, i) => s === r.stops[i])) return r;
    changed = true;
    return { ...r, stops, endTime };
  });
  const self = d.self.map(st);
  return changed ? { ...d, runs, self } : d;
}

export function patchRun(d: Draft, runKey: string, s: { driverName: string; endPlace: string; endTime: string }): Draft {
  return { ...d, runs: d.runs.map((r) => (r.key === runKey ? { ...r, ...s } : r)) };
}

export const seatsOf = (vm: VehiclePlanVM, ids: readonly string[]): number => ids.reduce((n, id) => n + (vm.bookings[id]?.seats ?? 0), 0);
export const runPeople = (vm: VehiclePlanVM, r: DRun): number => seatsOf(vm, r.stops.map((s) => s.bookingId));

// ═══════════════ สิ่งที่แก้ (แถบบันทึก "แก้ n จุด" · กล่อง STALE) ═══════════════
export type Change =
  | { kind: "time"; bookingId: string; from: string; to: string }
  | { kind: "place" | "note"; bookingId: string }
  | { kind: "move"; bookingId: string; to: Where }
  | { kind: "order"; runKey: string }
  | { kind: "run" | "added"; runKey: string }
  | { kind: "removed"; runKey: string }
  | { kind: "stale" };

export function changesOf(orig: Draft, d: Draft): Change[] {
  const a = locsOf(orig);
  const b = locsOf(d);
  const out: Change[] = [];
  const orderTouched = new Set<string>();
  for (const [id, now] of b) {
    const was = a.get(id);
    if (!was || was.where !== now.where) {
      out.push({ kind: "move", bookingId: id, to: now.where });
      continue;
    }
    const s0 = was.stop;
    const s1 = now.stop;
    if (s0 && s1) {
      if (s0.time !== s1.time) out.push({ kind: "time", bookingId: id, from: s0.time, to: s1.time });
      else if (s0.place.trim() !== s1.place.trim()) out.push({ kind: "place", bookingId: id });
      else if (s0.note.trim() !== s1.note.trim()) out.push({ kind: "note", bookingId: id });
    }
  }
  // ลำดับ: เทียบลำดับของการจองที่อยู่คันเดิมทั้งก่อนและหลัง (การแทรก/เอาออกไม่นับเป็นเปลี่ยนลำดับ)
  for (const r of d.runs) {
    const o = orig.runs.find((x) => x.key === r.key);
    if (!o) continue;
    const both = new Set(o.stops.map((s) => s.bookingId).filter((id) => r.stops.some((s) => s.bookingId === id)));
    const seqA = o.stops.map((s) => s.bookingId).filter((id) => both.has(id)).join("|");
    const seqB = r.stops.map((s) => s.bookingId).filter((id) => both.has(id)).join("|");
    if (seqA !== seqB) orderTouched.add(r.key);
  }
  for (const k of orderTouched) out.push({ kind: "order", runKey: k });
  for (const r of orig.runs) if (!d.runs.some((x) => x.key === r.key)) out.push({ kind: "removed", runKey: r.key });
  for (const r of d.runs) {
    const o = orig.runs.find((x) => x.key === r.key);
    if (!o) out.push({ kind: "added", runKey: r.key });
    else if (o.driverName.trim() !== r.driverName.trim() || o.endPlace.trim() !== r.endPlace.trim() || o.endTime !== r.endTime) out.push({ kind: "run", runKey: r.key });
  }
  if (d.staleCleared) out.push({ kind: "stale" });
  return out;
}

// ═══════════════ ตรวจช่องฝั่งจอ (ภาพ O) ═══════════════
export type FieldErr = { k: string; p?: Record<string, string | number> };
export type Sensitive = "phone" | "email" | "room" | "doc";
/** ช่วงเวลา/เวลา (07.30-08.00 · 7:30) ไม่นับเป็นเบอร์ */
const TIME_RE = /(^|[^\d])\d{1,2}[.:]\d{2}(?!\d)/g;
/** รูปเบอร์โทร: ตัวเลขต่อเนื่อง (คั่นด้วยเว้นวรรค - . ( ) + ได้) ตั้งแต่ 7 หลัก — หลังตัดเวลาออกแล้ว */
export function hasPhone(s: string): boolean {
  const t = s.replace(TIME_RE, "$1 ");
  return (t.match(/\+?\d[\d\s\-.()]*\d/g) ?? []).some((run) => run.replace(/\D/g, "").length >= 7);
}
/** ข้อมูลที่ห้ามอยู่ในช่องที่คนขับเห็น (PDPA) — คืนเหตุ (ข้อความเตือนตรงเหตุ · มติรอบ 5 ข้อ 3) · `@` เดี่ยว ๆ ไม่ใช่อีเมล */
export function sensitiveOf(s: string): Sensitive | null {
  if (/[^\s@]+@[^\s@]+\.[^\s@]{2,}/.test(s)) return "email";
  if (/\b[a-z]{1,2}\d{6,}\b/i.test(s)) return "doc";
  if (hasPhone(s)) return "phone";
  if (/(ห้อง|room|rm\.?)\s*#?\s*\d/i.test(s)) return "room";
  return null;
}
export const looksSensitive = (s: string): boolean => sensitiveOf(s) !== null;
const SENS_KEY: Record<Sensitive, string> = { phone: "runs.err.hasPhone", email: "runs.err.hasEmail", room: "runs.err.hasRoom", doc: "runs.err.hasDoc" };
const sensErr = (s: string): FieldErr | null => {
  const k = sensitiveOf(s);
  return k ? { k: SENS_KEY[k] } : null;
};
const textErr = (v: string, max: number, required: boolean, reqKey: string): FieldErr | null => {
  if (CTL_RE.test(v)) return { k: "runs.err.badChars" };
  const t = v.trim();
  if (required && !t) return { k: reqKey };
  if (t.length > max) return { k: "runs.err.tooLong", p: { n: max } };
  return null;
};
/** เวลารับ: ต้องมี · HH:MM · ไม่หลังเวลาออก (รับวันก่อน ⇒ ข้อความเฉพาะ · B-m7) */
function timeErr(v: string, departTime: string): FieldErr | null {
  if (!v) return { k: "runs.err.timeRequired" };
  if (!HM_RE.test(v)) return { k: "runs.err.endTimeBad" };
  if (v > departTime) return departTime < "12:00" && v >= "18:00" ? { k: "runs.err.timePrevDay" } : { k: "runs.err.timeAfterDepart", p: { time: departTime } };
  return null;
}
/** คีย์ช่อง: "<bookingId>.time|place|note" · "<runKey>.driver|endPlace|endTime|inactive" */
export function errorsOf(d: Draft, departTime: string): Map<string, FieldErr> {
  const out = new Map<string, FieldErr>();
  const put = (k: string, e: FieldErr | null) => {
    if (e) out.set(k, e);
  };
  const stop = (s: DStop) => {
    put(`${s.bookingId}.time`, timeErr(s.time, departTime));
    // จุดรับ: เตือนเฉพาะรูปเบอร์โทร (ชื่อโรงแรมอาจมีคำว่า Room/เลขอื่นได้)
    put(`${s.bookingId}.place`, textErr(s.place, STOP_TEXT_MAX, true, "runs.err.placeRequired") ?? (hasPhone(s.place) ? { k: "runs.err.hasPhonePlace" } : null));
    put(`${s.bookingId}.note`, textErr(s.note, STOP_TEXT_MAX, false, "") ?? sensErr(s.note));
  };
  for (const r of d.runs) {
    r.stops.forEach(stop);
    put(`${r.key}.driver`, textErr(r.driverName, DRIVER_NAME_MAX, false, "") ?? sensErr(r.driverName));
    put(`${r.key}.endPlace`, textErr(r.endPlace, END_PLACE_MAX, false, ""));
    if (r.endTime && !HM_RE.test(r.endTime)) out.set(`${r.key}.endTime`, { k: "runs.err.endTimeBad" });
    if (!r.active) out.set(`${r.key}.inactive`, { k: "runs.err.inactive" });
  }
  d.self.forEach(stop);
  return out;
}

// ═══════════════ payload ของ saveVehiclePlanAction ═══════════════
const stopIn = (s: DStop) => ({ bookingId: s.bookingId, place: s.place.trim(), note: s.note.trim() ? s.note.trim() : null, time: s.time });
export function payloadOf(d: Draft) {
  return {
    runs: d.runs.map((r) => ({
      ...(r.id ? { id: r.id } : {}),
      resourceId: r.resourceId,
      driverName: r.driverName.trim() ? r.driverName.trim() : null,
      endPlace: r.endPlace.trim() ? r.endPlace.trim() : null,
      endTime: r.endTime ? r.endTime : null,
      stops: r.stops.map(stopIn),
    })),
    self: d.self.map(stopIn),
  };
}

/** path ของบริการ (runs[i].stops[j].time · self[j].place · runs[i].resourceId) → คีย์ช่องของร่าง */
export function fieldOfPath(d: Draft, path: string | undefined): string | null {
  if (!path) return null;
  const m = /^runs\[(\d+)\](?:\.stops\[(\d+)\])?\.?(\w+)?/.exec(path);
  if (m) {
    const r = d.runs[Number(m[1])];
    if (!r) return null;
    if (m[2] !== undefined) {
      const s = r.stops[Number(m[2])];
      return s ? `${s.bookingId}.${m[3] === "bookingId" ? "place" : (m[3] ?? "place")}` : null;
    }
    const f = m[3] === "driverName" ? "driver" : m[3] === "endPlace" || m[3] === "endTime" ? m[3] : "inactive";
    return `${r.key}.${f}`;
  }
  const s = /^self\[(\d+)\]\.?(\w+)?/.exec(path);
  if (s) {
    const x = d.self[Number(s[1])];
    return x ? `${x.bookingId}.${s[2] === "bookingId" ? "place" : (s[2] ?? "place")}` : null;
  }
  return null;
}

// ═══════════════ สิ่งที่ลูกค้าได้รับแจ้ง (ภาพ J · กติกาเดียวกับ pickupFactsOf: เฉพาะในรถ · มาเอง/ยังไม่จัด = "ร้านจะแจ้งเวลารับ") ═══════════════
export type Fact = { time: string; place: string; runKey: string } | null;
export function factsOf(d: Draft): Map<string, Fact> {
  const out = new Map<string, Fact>();
  const sorted = [...d.runs].sort((x, y) => (x.stops[0]?.time || "99:99").localeCompare(y.stops[0]?.time || "99:99"));
  for (const r of sorted) for (const s of r.stops) if (!out.has(s.bookingId)) out.set(s.bookingId, { time: s.time, place: s.place.trim(), runKey: r.key });
  for (const s of d.self) if (!out.has(s.bookingId)) out.set(s.bookingId, null);
  for (const id of d.none) if (!out.has(id)) out.set(id, null);
  return out;
}
export function changedFactsOf(orig: Draft, d: Draft): { bookingId: string; got: Fact; now: Fact }[] {
  const a = factsOf(orig);
  const b = factsOf(d);
  const out: { bookingId: string; got: Fact; now: Fact }[] = [];
  for (const [id, now] of b) {
    const got = a.get(id) ?? null;
    const same = (got === null && now === null) || (got !== null && now !== null && got.time === now.time && got.place === now.place);
    if (!same) out.push({ bookingId: id, got, now });
  }
  return out;
}
