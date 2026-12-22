// serialize-settings.ts — คำตอบของ op ค่าตั้งงานบุคคล (ใบ HRAPI-5) สร้างทีละช่องจากรายชื่อที่อนุญาต — กติกาเดียวกับ serialize.ts
//
// 🔴 ห้าม spread แถว · ไม่มีพิกัดของจุดลงเวลา (มติ R3) — บอกแค่ "ตั้งตำแหน่งแล้วหรือยัง" · ไม่มีผู้กดยอมรับ/เวลาแก้
type Row = Record<string, unknown>;
const obj = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const dayOrNull = (v: unknown): string | null => (v instanceof Date ? (Number.isFinite(v.getTime()) ? v.toISOString().slice(0, 10) : null) : strOrNull(v));

export function serializeSettingsHoliday(raw: unknown) {
  const r = obj(raw);
  return { id: String(r.id ?? ""), unitId: strOrNull(r.unitId), date: dayOrNull(r.date), name: String(r.name ?? ""), kind: strOrNull(r.kind), shopOpen: r.shopOpen === true };
}
export function serializeClockSite(raw: unknown) {
  const r = obj(raw);
  return {
    id: String(r.id ?? ""),
    unitId: strOrNull(r.unitId),
    mobileEnabled: r.mobileEnabled === true,
    gpsRequired: r.gpsRequired === true,
    locationSet: r.centerLat !== null && r.centerLat !== undefined && r.centerLng !== null && r.centerLng !== undefined,
    radiusM: numOrNull(r.radiusM),
    minAccuracyM: numOrNull(r.minAccuracyM),
    privacyAcknowledged: r.noticeAcceptedAt instanceof Date,
  };
}
export function serializeClockPolicy(raw: unknown) {
  const r = obj(raw);
  return { earlyInMin: numOrNull(r.earlyInMin), closeGraceMin: numOrNull(r.closeGraceMin) };
}
export function serializeAttendancePolicy(raw: unknown) {
  const r = obj(raw);
  return {
    notInAlertMin: numOrNull(r.notInAlertMin),
    absentAfterMin: numOrNull(r.absentAfterMin),
    earlyOutGraceMin: numOrNull(r.earlyOutGraceMin),
    otStepMin: numOrNull(r.otStepMin),
    flagEarlyOut: r.flagEarlyOut === true,
    alertsOn: r.alertsOn === true,
    alertEmployee: r.alertEmployee === true,
  };
}
export function serializeOtPolicy(raw: unknown) {
  const r = obj(raw);
  return { afterHours: numOrNull(r.afterHours), maxAheadDays: numOrNull(r.maxAheadDays), otRoundMin: numOrNull(r.otRoundMin) };
}
export function serializeLaborSettings(raw: unknown) {
  const r = obj(raw);
  return { targetTenths: numOrNull(r.targetTenths), splhSatang: numOrNull(r.splhSatang), minStaff: numOrNull(r.minStaff) };
}
const templateRows = (v: unknown) =>
  (Array.isArray(v) ? v : []).map((x) => {
    const r = obj(x);
    return { key: String(r.key ?? ""), title: String(r.title ?? ""), dueDays: numOrNull(r.dueDays) };
  });
export function serializeLifecyclePolicy(raw: unknown) {
  const r = obj(raw);
  const k = obj(r.kanban);
  return {
    probationLeadDays: numOrNull(r.probationLeadDays),
    contractLeadDays: numOrNull(r.contractLeadDays),
    assignTo: strOrNull(r.assignTo),
    kanban: { enabled: k.enabled === true, boardId: strOrNull(k.boardId) },
    autoRevokePin: r.autoRevokePin === true,
    revokeAppAccess: r.revokeAppAccess === true,
    onboardingTemplate: templateRows(r.onboardingTemplate),
    offboardingTemplate: templateRows(r.offboardingTemplate),
  };
}
export function serializeLinePolicy(raw: unknown) {
  const r = obj(raw);
  const e = obj(r.events);
  return {
    enabled: r.enabled === true,
    events: { ROSTER: e.ROSTER === true, LEAVE: e.LEAVE === true, OT: e.OT === true, SWAP: e.SWAP === true, SLIP: e.SLIP === true },
    mode: strOrNull(r.mode),
    digestAt: strOrNull(r.digestAt),
    monthlyCap: numOrNull(r.monthlyCap),
    unitId: strOrNull(r.unitId),
  };
}
export function serializeLeavePreset(raw: unknown, name: string) {
  const r = obj(raw);
  const has = obj(r.existing);
  return {
    key: String(r.key ?? ""),
    name,
    category: strOrNull(r.category),
    quotaDays: numOrNull(r.quotaDays),
    paid: r.paid === true,
    minServiceDays: numOrNull(r.minServiceDays),
    attachmentAfterDays: numOrNull(r.attachmentAfterDays),
    lawRef: strOrNull(r.ref),
    perEvent: r.perEvent === true,
    supported: r.supported === true,
    existingPolicyId: strOrNull(has.id),
  };
}
