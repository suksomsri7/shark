// serialize-read.ts — คำตอบของตัวอ่านชุด HRAPI-1 สร้างจาก "รายชื่อช่องที่อนุญาต" เท่านั้น (กติกาเดียวกับ serialize.ts · มติ R3)
//
// 🔴 สร้าง object ใหม่ทีละช่อง — ห้าม spread แถวของตัวอ่าน ⇒ ช่องที่ตัวอ่านเพิ่มในอนาคตไม่หลุดออกเอง
// `See` = ผู้รับคำตอบเห็นอะไรได้ (ผู้เรียกคิดจาก actor):
//   freeText = คนในแอป (คีย์ API ไม่ได้ข้อความอิสระใด ๆ: เหตุผล · บันทึก · หมายเหตุ — ช่องนั้นไม่มีในคำตอบเลย)
//   pay      = ผู้ดูเงินเดือน / คีย์ที่ถือ hr.payroll.read (ไม่ใช่ = ช่องเงินเป็น null)
// เหตุผลการลาไม่ส่งให้ใครเลยแม้เป็นคน (ข้อมูลสุขภาพ — เหมือน leaves.list / hr_leave_balance เดิม)
// ไม่มีเลย: เลขประจำตัว · ธนาคาร · ที่อยู่/เบอร์/อีเมล · รูป · พิกัด (รวมจุดกลางของสาขา) · อุปกรณ์ · รหัส LINE · ลิงก์
import { csvRow } from "@/lib/core/csv";
import { HR_NAME_BAD } from "../privacy-shared";
import { formulaLike } from "../bank-files/generic";
import { REPORT_CATALOG, reportTextFor, type ReportId } from "../reports-rules";
import { WORK_MIN_KEYS } from "../work-entries-rules";

export type See = { freeText: boolean; pay: boolean };

type Row = Record<string, unknown>;
const obj = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v));
const strOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const yes = (v: unknown): boolean => v === true;
const yesOrNull = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
const dayOf = (v: unknown): string | null => (v instanceof Date ? v.toISOString().slice(0, 10) : strOrNull(v));
const isoOf = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : strOrNull(v));

// ═════════════ พนักงาน ═════════════
/** ตารางประจำ 7 วัน (0 = อาทิตย์) · วันที่ยังไม่ตั้ง = set: false */
export function serializeSchedule(employeeId: string, raw: unknown) {
  return {
    employeeId,
    days: arr(raw).map((x, weekday) => {
      const r = obj(x);
      return { weekday, set: x !== null && x !== undefined, dayOff: yes(r.dayOff), startMin: num(r.startMin), endMin: num(r.endMin), graceMin: num(r.graceMin) };
    }),
  };
}

const taskOf = (x: unknown) => {
  const r = obj(x);
  return { id: str(r.id), title: str(r.title), dueDate: dayOf(r.dueDate), done: yes(r.done), doneAt: isoOf(r.doneAt), hasCard: yes(r.hasCard) };
};
/**
 * วงจรพนักงาน — คีย์ API ได้วันที่ · รายการตรวจ (ไม่มีบันทึกเลยแม้แต่จำนวน และไม่มีเหตุผลการสิ้นสุด)
 * `checklist`/`notes` = null เมื่อหน้าจอซ่อนส่วนนั้นจากผู้ดูคนนี้
 */
export function serializeLifecycle(employeeId: string, raw: { life: unknown; checklist: unknown; notes: unknown }, see: See) {
  const l = obj(raw.life);
  const c = raw.checklist ? obj(raw.checklist) : null;
  const off = l.offboard ? obj(l.offboard) : null;
  const notes = raw.notes ? arr(obj(raw.notes).items) : null;
  return {
    employeeId,
    status: strOrNull(l.status),
    startDate: dayOf(l.startDate),
    probationEndAt: dayOf(l.probationEndAt),
    contractEndAt: dayOf(l.contractEndAt),
    offboard: off ? { at: isoOf(off.at), endDate: dayOf(off.endDate), ...(see.freeText ? { reasonCode: strOrNull(off.reason), note: strOrNull(off.note) } : {}) } : null,
    onboarding: c ? arr(c.onboarding).map(taskOf) : null,
    offboarding: c ? arr(c.offboarding).map(taskOf) : null,
    ...(see.freeText
      ? {
          noteCount: notes ? notes.length : null,
          notes: notes
            ? notes.map((x) => {
                const n = obj(x);
                return { id: str(n.id), kind: strOrNull(n.kind), title: str(n.title), body: str(n.body), periodLabel: strOrNull(n.periodLabel), score: num(n.score), createdAt: isoOf(n.createdAt), authorName: strOrNull(n.authorName), visibleToEmployee: yes(n.visibleToEmployee), acknowledgedAt: isoOf(n.acknowledgedAt) };
              })
            : null,
        }
      : {}),
  };
}
export function serializeLifecycleDue(raw: unknown) {
  const r = obj(raw);
  return { employeeId: str(r.employeeId), name: str(r.name), kind: strOrNull(r.kind), date: dayOf(r.date), openTasks: num(r.open) ?? 0 };
}
/** สถานะการผูก LINE — ไม่มีชื่อ/รหัส LINE */
export function serializeLineLink(employeeId: string, raw: unknown) {
  const r = obj(raw);
  return { employeeId, state: strOrNull(r.state), linkedAt: isoOf(r.linkedAt) };
}

// ═════════════ เวลา ═════════════
/** รหัสต่อวันที่ส่ง (ปกติ 1–3 ช่อง) — ที่เหลือขึ้นใหม่เองหลังคิดผลชุดแรก */
const DAY_IDS_CAP = 10;
/** `hidden` = พนักงานที่ผู้รับไม่ควรเห็น (คีย์: พ้นสภาพแล้ว) ⇒ นับใหม่จากแถวที่ส่งจริง */
export function serializeRecomputeNeeded(raw: unknown, hidden: ReadonlySet<string>) {
  const days = arr(obj(raw).days).filter((x) => !hidden.has(str(obj(x).employeeId)));
  return { count: days.length, days: days.map((x) => ({ day: str(obj(x).day), employeeId: str(obj(x).employeeId), name: str(obj(x).name), dayId: strOrNull(obj(x).dayId), dayIds: arr(obj(x).dayIds).slice(0, DAY_IDS_CAP).map(str) })) };
}
/** หลักฐานกะ POS ของคำขอแก้เวลา (ไม่มีอุปกรณ์/สาขา) */
const evidenceOf = (v: unknown) =>
  v
    ? arr(obj(v).posShifts).map((x) => {
        const s = obj(x);
        return { shiftNo: num(s.shiftNo), openedAt: isoOf(s.openedAt), closedAt: isoOf(s.closedAt), forced: yes(s.forced) };
      })
    : null;
export function serializeCorrection(raw: unknown, see: See) {
  const r = obj(raw);
  return {
    id: str(r.id),
    employeeId: str(r.employeeId),
    employeeName: str(r.employeeName),
    action: strOrNull(r.action),
    kind: strOrNull(r.kind),
    day: dayOf(r.day),
    originalAt: isoOf(r.originalAt),
    proposedAt: isoOf(r.proposedAt),
    status: strOrNull(r.status),
    filedOnBehalf: yes(r.filedOnBehalf),
    selfApplied: yes(r.selfApplied),
    createdAt: isoOf(r.createdAt),
    decidedAt: isoOf(r.decidedAt),
    periodCount: num(r.periodCount),
    repeat: yesOrNull(r.repeat),
    posShifts: evidenceOf(r.evidence),
    ...(see.freeText ? { reason: strOrNull(r.reason) } : {}),
  };
}
export function serializePunch(raw: unknown) {
  const r = obj(raw);
  return { id: str(r.id), employeeId: str(r.employeeId), kind: strOrNull(r.kind), at: isoOf(r.at) };
}
const nonZero = (x: Row): Record<string, number> => Object.fromEntries(WORK_MIN_KEYS.flatMap((k) => (num(x[k]) ? [[k, num(x[k])!]] : [])));
const tenths = (v: unknown): number => Math.round((Number(v) || 0) * 10);
/** นาทีล้วน ไม่มีเงิน · นาทีที่เป็น 0 ไม่ส่ง (ทั้งเดือนต้องพอดีผลเครื่องมือ 8 KB) · `totals` = ทั้งเดือนเสมอ แม้ `days` ถูกตัด · `leaveNames` false = บอกแค่ว่าลา ไม่บอกประเภท (ผู้ไม่มีสิทธิ์อ่านใบลา) */
export function serializeWorkEntryDays(raw: unknown, leaveNames: boolean) {
  const r = obj(raw);
  const e = obj(r.employee);
  const rows = arr(r.days).map(obj);
  const sum: Row = Object.fromEntries(WORK_MIN_KEYS.map((k) => [k, rows.reduce((a, d) => a + (num(d[k]) ?? 0), 0)]));
  const byStatus: Record<string, number> = {};
  for (const d of rows) byStatus[str(d.dayStatus)] = (byStatus[str(d.dayStatus)] ?? 0) + 1;
  return {
    employee: { id: str(e.id), name: str(e.name) },
    month: str(r.periodKey),
    state: strOrNull(r.state),
    totals: { days: rows.length, byStatus, lateDays: rows.filter((d) => (num(d.lateMin) ?? 0) > 0).length, leaveDays: (rows.reduce((a, d) => a + tenths(d.leaveDays), 0) / 10).toFixed(1), minutes: nonZero(sum) },
    days: rows.map((d) => {
      const minutes = nonZero(d);
      return { day: str(d.day), dayClass: strOrNull(d.dayClass), dayStatus: strOrNull(d.dayStatus), leaveDays: strOrNull(d.leaveDays), leaveLabel: d.leaveLabel ? (leaveNames ? String(d.leaveLabel) : "ลา") : null, review: arr(d.review).map(String), minutes };
    }),
  };
}

const sideOf = (v: unknown) => {
  if (!v) return null;
  const s = obj(v);
  return { entryId: str(s.entryId), date: dayOf(s.date), shiftName: str(s.shiftName), startMin: num(s.startMin), endMin: num(s.endMin), crossesMidnight: yes(s.crossesMidnight) };
};
const personOf = (v: unknown) => ({ employeeId: str(obj(v).employeeId), name: str(obj(v).name) });
/** คำขอสลับกะ — `to` null ทั้งที่ shape = SWAP แปลว่ากะอีกฝั่งอยู่สาขาที่ผู้ดูไม่เห็น */
export function serializeSwap(raw: unknown, see: See) {
  const r = obj(raw);
  return {
    id: str(r.id),
    shape: strOrNull(r.shape),
    status: strOrNull(r.status),
    requester: personOf(r.requester),
    target: personOf(r.target),
    from: sideOf(r.from),
    to: sideOf(r.to),
    createdAt: isoOf(r.createdAt),
    peerDecidedAt: isoOf(r.peerDecidedAt),
    decidedAt: isoOf(r.decidedAt),
    outcome: strOrNull(r.outcome),
    ...(see.freeText && "reason" in r ? { reason: strOrNull(r.reason) } : {}),
  };
}
/** คำขอ OT — เงิน (amountSatang · segments) เฉพาะเมื่อตัวอ่านส่งมา (ขอบเขตค่าจ้าง) และผู้รับเป็นผู้ดูเงินเดือน */
export function serializeOtRequest(raw: unknown, see: See) {
  const r = obj(raw);
  const pay = see.pay && "amountSatang" in r;
  return {
    id: str(r.id),
    employeeId: str(r.employeeId),
    employeeName: str(r.employeeName),
    date: dayOf(r.date),
    startAt: isoOf(r.startAt),
    endAt: isoOf(r.endAt),
    requestedMin: num(r.requestedMin),
    paidMin: num(r.paidMin),
    timing: strOrNull(r.timing),
    status: strOrNull(r.status),
    dayClass: strOrNull(r.dayClass),
    multiplierBp: num(r.multiplierBp),
    warnWeek: yes(r.warnWeek),
    settled: yes(r.settled),
    amountSatang: pay ? num(r.amountSatang) : null,
    segments: pay ? arr(r.segments).map((x) => ({ cls: strOrNull(obj(x).cls), minutes: num(obj(x).minutes), multiplierBp: num(obj(x).multiplierBp), amountSatang: num(obj(x).amountSatang) })) : null,
    ...(see.freeText ? { reason: strOrNull(r.reason) } : {}),
  };
}

/** หน้าจอแสดงผู้แทนคนเดียว — ส่งไม่เกิน 5 คนแรก (ชั่วโมงสัปดาห์น้อยสุดก่อน) พร้อมจำนวนทั้งหมด */
const COVER_MAX = 5;
const coverItem = (x: unknown) => {
  const i = obj(x);
  return {
    entryId: str(i.entryId),
    date: dayOf(i.date),
    unitId: strOrNull(i.unitId),
    startMin: num(i.startMin),
    endMin: num(i.endMin),
    crossesMidnight: yes(i.crossesMidnight),
    part: strOrNull(i.part),
    others: num(i.others) ?? 0,
    candidateCount: arr(i.candidates).length,
    candidates: arr(i.candidates).slice(0, COVER_MAX).map((c) => ({ employeeId: str(obj(c).employeeId), name: str(obj(c).name), weekMin: num(obj(c).weekMin), weekMinAfter: num(obj(c).weekMinAfter) })),
  };
};
/** กะที่กระทบเมื่อลา + คนที่แทนได้ (ไม่มีประเภท/เหตุผลการลา) */
export function serializeCoverage(leaveId: string, raw: unknown) {
  const r = obj(raw);
  return { leaveId, incomplete: yes(r.incomplete), items: arr(r.items).map(coverItem) };
}

// ═════════════ กล่องคำขอรวม ═════════════
function requestDetail(type: unknown, raw: unknown, see: See) {
  const d = obj(raw);
  const why = (key: "reason" | "note") => (see.freeText && key in d ? { [key]: strOrNull(d[key]) } : {});
  if (type === "LEAVE") return { category: strOrNull(d.category), policyName: strOrNull(d.policyName), fromDate: dayOf(d.fromDate), toDate: dayOf(d.toDate), halfDay: strOrNull(d.halfDay), hours: strOrNull(d.hours), days: strOrNull(d.days), needsAttachment: yes(d.needsAttachment) };
  if (type === "OT") return { date: dayOf(d.date), startAt: isoOf(d.startAt), endAt: isoOf(d.endAt), requestedMin: num(d.requestedMin), timing: strOrNull(d.timing), dayClass: strOrNull(d.dayClass), multiplierBp: num(d.multiplierBp), warnWeek: yes(d.warnWeek), ...why("reason") };
  if (type === "SWAP") return { shape: strOrNull(d.shape), requester: personOf(d.requester), target: personOf(d.target), from: sideOf(d.from), to: sideOf(d.to), ...why("reason") };
  if (type === "CORRECTION")
    return { action: strOrNull(d.action), kind: strOrNull(d.kind), day: dayOf(d.day), originalAt: isoOf(d.originalAt), proposedAt: isoOf(d.proposedAt), filedOnBehalf: yes(d.filedOnBehalf), periodCount: num(d.periodCount), repeat: yesOrNull(d.repeat), posShifts: evidenceOf(d.evidence), ...why("reason") };
  if (type === "ADJUSTMENT") {
    const c = d.consent ? obj(d.consent) : null;
    return { kind: strOrNull(d.kind), amountSatang: see.pay ? num(d.amountSatang) : null, periodKey: strOrNull(d.periodKey), source: strOrNull(d.source), consent: c ? { at: dayOf(c.at), employeeEnded: yes(c.employeeEnded) } : null, ...why("note") };
  }
  if (type === "CERT") return { purpose: strOrNull(d.purpose), requestedAt: isoOf(d.requestedAt) };
  return {};
}
function requestImpact(type: unknown, raw: unknown, see: See) {
  if (!raw) return null;
  const i = obj(raw);
  if (type === "LEAVE") {
    const b = i.balance ? obj(i.balance) : null;
    const duty = obj(i.duty);
    return {
      balance: b ? { available: strOrNull(b.available), pending: strOrNull(b.pending), used: strOrNull(b.used) } : null,
      shiftsAffected: yes(duty.ok) ? arr(duty.items).length : null,
      othersOff: arr(i.othersOff).map((x) => ({ name: str(obj(x).name), fromDate: dayOf(obj(x).fromDate), toDate: dayOf(obj(x).toDate) })),
    };
  }
  if (type === "OT") return { measuredMin: num(i.measuredMin), weekWarn: yes(i.weekWarn) };
  if (type === "CORRECTION") return { deltaMin: num(i.deltaMin), monthClosed: see.pay ? yesOrNull(i.monthClosed) : null };
  if (type === "ADJUSTMENT") return { targetPeriod: see.pay ? strOrNull(i.targetPeriod) : null };
  return null;
}
export function serializeRequest(raw: unknown, see: See) {
  const r = obj(raw);
  return {
    id: str(r.id),
    type: strOrNull(r.type),
    employeeId: str(r.employeeId),
    employeeName: str(r.employeeName),
    unitId: strOrNull(r.unitId),
    createdAt: isoOf(r.createdAt),
    ageDays: num(r.ageDays) ?? 0,
    canDecide: yes(r.canDecide),
    blocker: strOrNull(r.blocker),
    // HRAPI-INT-3 ▸ สองปุ่มสองคีย์ (B14): กดได้ปุ่มเดียว = บอกว่าปุ่มไหน · กดได้ทั้งคู่/ไม่ได้เลย = null ◂
    only: strOrNull(r.only),
    detail: requestDetail(r.type, r.detail, see),
    impact: requestImpact(r.type, r.impact, see),
  };
}
/** ตัวนับ: เฉพาะชนิดที่ผู้รับเห็นได้ */
export function serializeRequestCounts(raw: unknown, types: readonly string[]) {
  const c = obj(raw);
  const out: Record<string, number> = {};
  for (const t of types) out[t] = num(c[t]) ?? 0;
  out.total = num(c.total) ?? 0;
  out.decidable = num(c.decidable) ?? 0;
  return out;
}

// ═════════════ ค่าแรงต่อยอดขาย ═════════════
const laborFlags = (v: unknown, see: See) => ({ noPayProfile: see.pay ? num(obj(v).noProfile) : null, lawMissing: yes(obj(v).lawMissing), truncated: yes(obj(v).truncated) });
export function serializeLaborDay(raw: unknown, see: See) {
  const r = obj(raw);
  const m = see.pay && r.money ? obj(r.money) : null;
  const d = r.demand ? obj(r.demand) : null;
  return {
    day: str(r.day),
    unitId: strOrNull(r.unitId),
    basis: strOrNull(r.basis),
    sales: strOrNull(r.sales),
    demand: d ? { peakHour: num(d.peak), hours: arr(d.hours).map((h) => ({ hour: num(obj(h).hour), scheduled: num(obj(h).scheduled), needed: num(obj(h).needed) })) } : null,
    money: m
      ? {
          costSatang: num(m.costSatang),
          wageSatang: num(m.wageSatang),
          ssoSatang: num(m.ssoSatang),
          unallocatedSatang: num(m.unallocatedSatang),
          salesSatang: num(m.salesSatang),
          soFarSatang: num(m.soFarSatang),
          pctTenths: num(m.pctTenths),
          targetTenths: num(m.targetTenths),
          excludedHeadcount: num(m.excludedHeadcount),
          partial: yes(m.partial),
          truncated: yes(m.truncated),
          hours: arr(m.hours).map((h) => ({ hour: num(obj(h).hour), costSatang: num(obj(h).costSatang), salesSatang: num(obj(h).salesSatang), forecastSatang: num(obj(h).forecastSatang) })),
          shifts: arr(m.shifts).map((s) => ({ shiftId: str(obj(s).shiftId), label: str(obj(s).label), costSatang: num(obj(s).costSatang), salesSatang: num(obj(s).salesSatang), pctTenths: num(obj(s).pctTenths) })),
        }
      : null,
    flags: laborFlags(r.flags, see),
  };
}
/** จำนวนคนที่จัด/ต้องการ (แถบหัววัน + แผงความต้องการคนของหน้าตารางกะ) — ไม่มียอดขาย ค่าแรง หรือสถานะยอดขาย */
export function serializeHeadcount(raw: unknown) {
  const r = obj(raw);
  const d = r.demand ? obj(r.demand) : null;
  const flags = { truncated: yes(obj(r.flags).truncated) };
  return "week" in r
    ? { week: str(r.week), unitId: strOrNull(r.unitId), days: arr(r.days).map((x) => ({ day: str(obj(x).day), peakHour: num(obj(x).peak), scheduledAtPeak: num(obj(x).scheduledAtPeak), neededAtPeak: num(obj(x).neededAtPeak) })), ...flags }
    : { day: str(r.day), unitId: strOrNull(r.unitId), peakHour: d ? num(d.peak) : null, hours: d ? arr(d.hours).map((h) => ({ hour: num(obj(h).hour), scheduled: num(obj(h).scheduled), needed: num(obj(h).needed) })).filter((h) => (h.scheduled ?? 0) > 0 || (h.needed ?? 0) > 0) : null, ...flags };
}
/** ของคีย์: กะที่ประกาศแล้วเท่านั้น · `needed` เป็น null เสมอ · ชั่วโมงพีค = ชั่วโมงที่จัดคนมากที่สุด (ไม่ใช่จากยอดขาย) */
export function serializePublishedHeadcount(raw: unknown, week: string | null) {
  const r = obj(raw);
  const days = arr(r.days).map((x) => {
    const hours = arr(obj(x).hours).map((h) => ({ hour: num(obj(h).hour), scheduled: num(obj(h).scheduled) ?? 0, needed: null }));
    const top = hours.reduce<(typeof hours)[number] | null>((a, h) => (!a || h.scheduled > a.scheduled ? h : a), null);
    return { day: str(obj(x).day), top, hours };
  });
  const flags = { publishedOnly: true, truncated: yes(r.truncated) };
  const d = days[0];
  return week
    ? { week, unitId: strOrNull(r.unitId), days: days.map((x) => ({ day: x.day, peakHour: x.top?.hour ?? null, scheduledAtPeak: x.top?.scheduled ?? null, neededAtPeak: null })), ...flags }
    : { day: d?.day ?? "", unitId: strOrNull(r.unitId), peakHour: d?.top?.hour ?? null, hours: d?.hours ?? [], ...flags };
}
export function serializeLaborWeek(raw: unknown, see: See) {
  const r = obj(raw);
  const f = obj(r.footer);
  return {
    week: str(r.week),
    unitId: strOrNull(r.unitId),
    basis: strOrNull(r.basis),
    sales: strOrNull(r.sales),
    days: arr(r.days).map((x) => ({ day: str(obj(x).day), peakHour: num(obj(x).peak), scheduledAtPeak: num(obj(x).scheduledAtPeak), neededAtPeak: num(obj(x).neededAtPeak) })),
    paidMinutes: num(f.paidMinutes) ?? 0,
    money:
      see.pay && "costSatang" in f
        ? { costSatang: num(f.costSatang), forecastSalesSatang: num(f.forecastSalesSatang), pctTenths: num(f.pctTenths), targetTenths: num(f.targetTenths), excludedHeadcount: num(f.excludedHeadcount), partial: yes(f.partial), truncated: yes(f.truncated) }
        : null,
    flags: laborFlags(r.flags, see),
  };
}

// ═════════════ ค่าตั้ง · กฎหมาย · วันหยุด ═════════════
export function serializeHoliday(raw: unknown) {
  const r = obj(raw);
  return { id: str(r.id), unitId: strOrNull(r.unitId), date: dayOf(r.date), name: str(r.name), kind: strOrNull(r.kind), shopOpen: yes(r.shopOpen), presetYear: num(r.presetYear) };
}
/** ค่าของแถวกฎหมาย = ค่าคงที่สาธารณะที่แพลตฟอร์มดูแล (ตารางกลาง ไม่มีข้อมูลร้าน/คน · หน้าจอแสดงดิบ) — คัดลอกเฉพาะตัวเลข/ข้อความ/ตรรกะ */
function plain(v: unknown, depth = 0): unknown {
  if (v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (depth >= 4) return null;
  if (Array.isArray(v)) return v.map((x) => plain(x, depth + 1));
  return Object.fromEntries(Object.entries(obj(v)).map(([k, x]) => [k, plain(x, depth + 1)]));
}
export function serializeLaw(raw: unknown) {
  const r = obj(raw);
  return {
    onDay: str(r.onDay),
    pendingSignOff: yes(r.pendingSignOff),
    groups: arr(r.groups).map((g) => ({
      kind: strOrNull(obj(g).kind),
      rows: arr(obj(g).rows).map((x) => ({ effectiveFrom: dayOf(obj(x).effectiveFrom), status: strOrNull(obj(x).status), inForce: yes(obj(x).inForce), values: plain(obj(x).values), approvedAt: isoOf(obj(x).approvedAt) })),
    })),
  };
}

export type SettingsRead = { normalMinutesPerDay: unknown; clock: unknown; clockSites: unknown; attendance: unknown; overtime: unknown; attendancePay: unknown; labor: unknown; line: unknown; lineSentThisMonth: unknown; lifecycle: unknown };
const templateOf = (v: unknown) => arr(v).map((x) => ({ key: str(obj(x).key), title: str(obj(x).title), dueDays: num(obj(x).dueDays) }));
/** ค่าตั้ง HR — ส่วนที่หน้าจอซ่อนจากผู้ดู = null · จุดลงเวลาบอกแค่ว่าตั้งตำแหน่งแล้วหรือยัง (ไม่มีพิกัด) */
export function serializeSettings(i: SettingsRead) {
  const c = i.clock ? obj(i.clock) : null;
  const a = i.attendance ? obj(i.attendance) : null;
  const o = i.overtime ? obj(i.overtime) : null;
  const p = obj(i.attendancePay);
  const l = i.labor ? obj(i.labor) : null;
  const n = obj(i.line);
  const ev = obj(n.events);
  const f = i.lifecycle ? obj(i.lifecycle) : null;
  return {
    normalMinutesPerDay: num(i.normalMinutesPerDay),
    clock: c ? { earlyInMin: num(c.earlyInMin), closeGraceMin: num(c.closeGraceMin) } : null,
    clockSites: i.clockSites
      ? arr(i.clockSites).map((x) => {
          const s = obj(x);
          return { unitId: strOrNull(s.unitId), mobileEnabled: yes(s.mobileEnabled), gpsRequired: yes(s.gpsRequired), hasLocation: s.centerLat !== null && s.centerLat !== undefined && s.centerLng !== null && s.centerLng !== undefined, radiusM: num(s.radiusM), minAccuracyM: num(s.minAccuracyM), pdpaAccepted: !!s.noticeAcceptedAt };
        })
      : null,
    attendance: a ? { notInAlertMin: num(a.notInAlertMin), absentAfterMin: num(a.absentAfterMin), earlyOutGraceMin: num(a.earlyOutGraceMin), flagEarlyOut: yes(a.flagEarlyOut), otStepMin: num(a.otStepMin), alertsOn: yes(a.alertsOn), alertEmployee: yes(a.alertEmployee) } : null,
    overtime: o ? { afterHours: num(o.afterHours), maxAheadDays: num(o.maxAheadDays), otRoundMin: num(o.otRoundMin) } : null,
    attendancePay: { enabled: yes(p.enabled), late: yes(p.late), earlyOut: yes(p.earlyOut), absent: yes(p.absent), freeMin: num(p.freeMin), stepMin: num(p.stepMin) },
    labor: l ? { targetTenths: num(l.targetTenths), splhSatang: num(l.splhSatang), minStaff: num(l.minStaff) } : null,
    lineNotify: { enabled: yes(n.enabled), events: { ROSTER: yes(ev.ROSTER), LEAVE: yes(ev.LEAVE), OT: yes(ev.OT), SWAP: yes(ev.SWAP), SLIP: yes(ev.SLIP) }, mode: strOrNull(n.mode), digestAt: strOrNull(n.digestAt), monthlyCap: num(n.monthlyCap), unitId: strOrNull(n.unitId), sentThisMonth: num(i.lineSentThisMonth) },
    lifecycle: f
      ? { probationLeadDays: num(f.probationLeadDays), contractLeadDays: num(f.contractLeadDays), assignTo: strOrNull(f.assignTo), kanban: { enabled: yes(obj(f.kanban).enabled), boardId: strOrNull(obj(f.kanban).boardId) }, autoRevokePin: yes(f.autoRevokePin), revokeAppAccess: yes(f.revokeAppAccess), onboardingTemplate: templateOf(f.onboardingTemplate), offboardingTemplate: templateOf(f.offboardingTemplate) }
      : null,
  };
}

// ═════════════ รายงานเป็น CSV (RP3) ═════════════
const badChars = new RegExp(HR_NAME_BAD.source, "g");
/** ช่องข้อความ: ตัดอักขระควบคุม/ตัวกลับทิศ แล้วกันสูตร (รวมเครื่องหมายเต็มความกว้าง ซึ่ง csvRow ไม่รู้จัก) */
const csvText = (v: unknown): string => {
  const s = str(v).replace(badChars, "");
  return !/^-?\d+(\.\d+)?$/.test(s) && formulaLike(s) ? `'${s}` : s;
};
/** ผลของ serializeReport → CSV: คอลัมน์/แถว/ยอดรวมชุดเดียวกับ JSON (คอลัมน์เลขประจำตัวและเงินถูกตัดมาก่อนแล้ว) · หัว + แถวรวมแบบเดียวกับไฟล์ของหน้าจอ */
export function reportCsvOf(data: unknown): string {
  const r = obj(data);
  const cols = arr(r.columns).map((c) => ({ key: str(obj(c).key), label: str(obj(c).label) }));
  const out = [cols.map((c) => csvText(c.label)), ...arr(r.rows).map((x) => cols.map((c) => csvText(obj(obj(x).values)[c.key])))];
  if (r.totals && REPORT_CATALOG[r.report as ReportId]?.totals) out.push(cols.map((c, i) => (i === 0 ? reportTextFor(null).total : csvText(obj(r.totals)[c.key]))));
  return out.map((cells) => csvRow(cells) + "\r\n").join("");
}
