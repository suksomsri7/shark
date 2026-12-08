// ─────────────────────────────────────────────────────────────
// trips/agent-statement-core.ts — แกนบริสุทธิ์ของใบแจ้งยอดรายงวดเอเจนซี่ · RUN TRIPS A1.6a1
// ใบสั่ง ledger/trips-briefs/A1.6.md §2 + "มติผู้คุม รอบ 1" (R1–R11) + "รอบ 2" (OA-1…15) + "รอบ 3" (R1″ · OA-7 แก้ · OA-16) + "รอบ 4" (R1‴ · F1–F5) — มติชนะตัวใบ
// 🔴 บริสุทธิ์ล้วน: ไม่มี import · ไม่มี db/ค่าตั้ง/นาฬิกาเครื่อง/I-O (Intl ใช้แปลงเขตเวลาเท่านั้น) · เงินเป็นจำนวนเต็มสตางค์ (number · ยอดรวมต่อใบไม่ถึง 2^53)
// 🔴 วันที่ = สตริง 'YYYY-MM-DD' (วันท้องถิ่นของหน่วยอ้างอิง) · เวลา = Date (UTC) · periodEnd/dueAt = 00:00 ท้องถิ่นของวันถัดจาก periodTo/dueDate
// ─────────────────────────────────────────────────────────────

export const STATEMENT_CYCLES = ["WEEKLY", "SEMI_MONTHLY_1_16", "MONTHLY"] as const;
export type StatementCycle = (typeof STATEMENT_CYCLES)[number];
export type Period = { periodKey: string; periodFrom: string; periodTo: string };

const DAY_MS = 86_400_000;
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const BKK = "Asia/Bangkok";

// ═══════════════ วันที่ (UTC ล้วน) ═══════════════
function ymdValid(ymd: string): boolean {
  const m = YMD_RE.exec(ymd);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === ymd;
}
const utcMs = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
export function addDaysYmd(ymd: string, n: number): string {
  return new Date(utcMs(ymd) + n * DAY_MS).toISOString().slice(0, 10);
}
const pad2 = (n: number) => String(n).padStart(2, "0");
const lastDayOf = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** ผลต่างวัน b − a (ทั้งคู่ 'YYYY-MM-DD') */
export function daysBetween(a: string, b: string): number {
  return Math.round((utcMs(b) - utcMs(a)) / DAY_MS);
}

// ═══════════════ เขตเวลา (Intl · ไม่อ่านนาฬิกา) ═══════════════
const FMT = new Map<string, Intl.DateTimeFormat | null>();
function fmtOf(tz: string): Intl.DateTimeFormat | null {
  if (FMT.has(tz)) return FMT.get(tz) ?? null;
  let f: Intl.DateTimeFormat | null = null;
  try {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  } catch {
    f = null;
  }
  FMT.set(tz, f);
  return f;
}
/** เวลาผนังของ instant ในเขต tz (แทนเป็น ms แบบ UTC) */
function wallMs(tz: string, ms: number): number {
  const f = tz === BKK ? null : fmtOf(tz);
  if (!f) return ms + 7 * 3_600_000;
  const p = f.formatToParts(new Date(ms));
  const g = (t: string) => Number(p.find((x) => x.type === t)?.value ?? "0");
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"), g("second")) + (ms % 1000 + 1000) % 1000;
}
/** วันท้องถิ่นของ instant */
export function localDateOf(at: Date, tz: string): string {
  return new Date(wallMs(tz, at.getTime())).toISOString().slice(0, 10);
}
/** 00:00 ท้องถิ่นของวัน ymd เป็น instant (DST: ใช้ออฟเซ็ตที่ทำให้เวลาผนังตรง · ไม่ตรง ⇒ ออฟเซ็ตก่อนกระโดด) */
export function localMidnight(ymd: string, tz: string): Date {
  const wall = utcMs(ymd);
  if (tz === BKK || !fmtOf(tz)) return new Date(wall - 7 * 3_600_000);
  const offB = wallMs(tz, wall - DAY_MS) - (wall - DAY_MS), offA = wallMs(tz, wall + DAY_MS) - (wall + DAY_MS);
  const c = [wall - offB, wall - offA].filter((t) => wallMs(tz, t) === wall).sort((a, b) => a - b);
  return new Date(c[0] ?? wall - offB);
}

// ═══════════════ งวด (§2.1) ═══════════════
/** งวดของวันท้องถิ่น — WEEKLY W:<จันทร์> (จันทร์–อาทิตย์) · SEMI S:<YYYY-MM>:1 (1–15) / :2 (16–สิ้นเดือน) · MONTHLY M:<YYYY-MM> */
export function periodOf(cycle: StatementCycle, ymd: string): Period {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const mm = `${y}-${pad2(m)}`;
  if (cycle === "WEEKLY") {
    const dow = new Date(utcMs(ymd)).getUTCDay(); // 0 = อาทิตย์
    const from = addDaysYmd(ymd, -((dow + 6) % 7));
    return { periodKey: `W:${from}`, periodFrom: from, periodTo: addDaysYmd(from, 6) };
  }
  if (cycle === "MONTHLY") return { periodKey: `M:${mm}`, periodFrom: `${mm}-01`, periodTo: `${mm}-${pad2(lastDayOf(y, m))}` };
  return d <= 15 ? { periodKey: `S:${mm}:1`, periodFrom: `${mm}-01`, periodTo: `${mm}-15` } : { periodKey: `S:${mm}:2`, periodFrom: `${mm}-16`, periodTo: `${mm}-${pad2(lastDayOf(y, m))}` };
}
/** periodKey → รอบ + ช่วงวัน · ผิดรูป ⇒ null */
export function parsePeriodKey(key: unknown): { cycle: StatementCycle; periodFrom: string; periodTo: string } | null {
  if (typeof key !== "string") return null;
  let m = /^W:(\d{4}-\d{2}-\d{2})$/.exec(key);
  if (m) {
    const from = m[1]!;
    if (!ymdValid(from) || new Date(utcMs(from)).getUTCDay() !== 1) return null;
    return { cycle: "WEEKLY", periodFrom: from, periodTo: addDaysYmd(from, 6) };
  }
  m = /^S:(\d{4})-(\d{2}):([12])$/.exec(key);
  if (m) {
    if (!ymdValid(`${m[1]}-${m[2]}-01`)) return null;
    const p = periodOf("SEMI_MONTHLY_1_16", `${m[1]}-${m[2]}-${m[3] === "1" ? "01" : "16"}`);
    return { cycle: "SEMI_MONTHLY_1_16", periodFrom: p.periodFrom, periodTo: p.periodTo };
  }
  m = /^M:(\d{4})-(\d{2})$/.exec(key);
  if (m) {
    if (!ymdValid(`${m[1]}-${m[2]}-01`)) return null;
    const p = periodOf("MONTHLY", `${m[1]}-${m[2]}-01`);
    return { cycle: "MONTHLY", periodFrom: p.periodFrom, periodTo: p.periodTo };
  }
  return null;
}
/** 00:00 ท้องถิ่นของวันถัดจาก periodTo */
export function periodEndOf(periodTo: string, tz: string): Date {
  return localMidnight(addDaysYmd(periodTo, 1), tz);
}
/** งวดล่าสุดที่ periodEnd ≤ now = งวดก่อนงวดที่มีวันนี้ */
export function lastClosedPeriod(cycle: StatementCycle, now: Date, tz: string): Period & { periodEnd: Date } {
  const cur = periodOf(cycle, localDateOf(now, tz));
  const p = periodOf(cycle, addDaysYmd(cur.periodFrom, -1));
  return { ...p, periodEnd: periodEndOf(p.periodTo, tz) };
}
/** วันครบกำหนด (OQ S1): periodTo + เทอม · dueAt = 00:00 ท้องถิ่นของวันถัดไป (ค้าง ⇔ dueAt < now) */
export function dueOf(periodTo: string, termDays: number, tz: string): { dueDate: string; dueAt: Date } {
  const dueDate = addDaysYmd(periodTo, termDays);
  return { dueDate, dueAt: localMidnight(addDaysYmd(dueDate, 1), tz) };
}
/** เลขใบ ST-<YY พ.ศ.><MM ของ periodTo>-<code>-<n> */
export function statementCodeOf(periodTo: string, agentCode: string, n: number): string {
  return `ST-${statementPeriodOf(periodTo)}-${agentCode}-${n}`;
}
/** งวดของตัวนับ ST (YY พ.ศ. + MM ของ periodTo) */
export function statementPeriodOf(periodTo: string): string {
  const [y, m] = periodTo.split("-");
  return `${pad2((Number(y) + 543) % 100)}${m}`;
}

// ═══════════════ บรรทัดใบ (§2.2 · CC §I.3 :888) ═══════════════
export type StatementLines = {
  openingSatang: number; salesSatang: number; passThroughSatang: number; commissionSatang: number; commissionVatSatang: number; whtSatang: number;
  cancelledSatang: number; adjustmentSatang: number; otherSatang: number; paidDuringPeriodSatang: number; totalSatang: number; chargeSatang: number;
};
const OTHER_KINDS = ["REFUND_TO_AGENT", "COMMISSION_EARNED", "COMMISSION_PAID", "WHT_WITHHELD"];
/** ผลรวมตามชนิด · total ผ่านสูตร AgentStatement_total_check · chargeSatang (ไม่เก็บ) = total − opening + paidDuring = Σ แถวที่ไม่ใช่ PAYMENT/WALLET_TOPUP
 *  (ยอดของเอกสาร — สถานะ/ยอดจ่ายใช้ charge แบบเดบิต R1″ ที่ตัวอ่านคิดจากแถวจริง ไม่ใช่ช่องนี้) */
export function statementLinesOf(rows: readonly { kind: string; amountSatang: number | bigint }[], openingSatang: number): StatementLines {
  const s = (ks: readonly string[]) => rows.reduce((a, r) => (ks.includes(r.kind) ? a + Number(r.amountSatang) : a), 0);
  const neg = (x: number) => (x === 0 ? 0 : -x); // ไม่คืน −0
  const L: StatementLines = {
    openingSatang, salesSatang: s(["CHARGE"]), passThroughSatang: s(["CHARGE_PASS_THROUGH"]), commissionSatang: neg(s(["COMMISSION_NETTED"])), commissionVatSatang: neg(s(["COMMISSION_VAT"])),
    whtSatang: s(["WHT_GROSSUP"]), cancelledSatang: s(["CANCELLATION", "COMMISSION_CLAWBACK"]), adjustmentSatang: s(["ADJUSTMENT"]), otherSatang: s(OTHER_KINDS),
    paidDuringPeriodSatang: neg(s(["PAYMENT", "WALLET_TOPUP"])), totalSatang: 0, chargeSatang: 0,
  };
  L.totalSatang = L.openingSatang + L.salesSatang + L.passThroughSatang - L.commissionSatang - L.commissionVatSatang + L.whtSatang + L.cancelledSatang + L.adjustmentSatang + L.otherSatang - L.paidDuringPeriodSatang;
  L.chargeSatang = L.totalSatang - L.openingSatang + L.paidDuringPeriodSatang;
  return L;
}

// ═══════════════ ยอดเรียกเก็บ + การกระจาย (§2.4 · R1″ มติรอบ 3 + R1‴ มติรอบ 4 · R6) ═══════════════
/** ชุด CHARGE ของการยืนยัน (เงาของ CHARGE_SET_KINDS ใน agent-ledger-core · ไฟล์นี้ไม่ import) */
export const STATEMENT_CHARGE_SET_KINDS: readonly string[] = ["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP"];
/** แถวยกเลิกที่หักกับชุด CHARGE ของการจองเดียวกันเสมอ (R1‴): CANCELLATION ยอด ≤ 0 */
export const isNettingCancel = (r: { kind: string; amountSatang: number | bigint }) => r.kind === "CANCELLATION" && Number(r.amountSatang) <= 0;
/**
 * ชนิดของแถว (R1‴ · คิดจากสภาพปัจจุบัน):
 *  - เดบิตของที่ผูกตัวเอง = ชุด CHARGE · แถวยอดบวกทุกชนิดนอกชุด (รวม CANCELLATION ยอดบวก)
 *  - CANCELLATION ≤ 0 = ไปอยู่ที่เดียวกับชุด CHARGE ของการจองเดียวกัน (ชุดเปิด ⇒ เดบิตเปิด · ชุดผูกใบที่ออกแล้ว k ⇒ ลด charge_k) ไม่ว่าแถวยกเลิกผูกที่ใด · ไม่มีชุด CHARGE ⇒ เครดิตทั่วไป
 *  - เครดิตทั่วไป (ตัดใบเก่าก่อน) = PAYMENT · WALLET_TOPUP · ยอดลบเดี่ยวชนิดอื่น
 */
export function isDebitRow(r: { kind: string; amountSatang: number | bigint }, chargeSetOpen: boolean): boolean {
  if (STATEMENT_CHARGE_SET_KINDS.includes(r.kind)) return true;
  if (Number(r.amountSatang) > 0) return true;
  return isNettingCancel(r) && chargeSetOpen;
}
/**
 * ยอดเรียกเก็บคงค้างรวม (R1‴ · OA-16): B = max(0, balance − เดบิตเปิดสุทธิ) ≡ max(0, Σ charge ของใบที่ออกแล้ว + Σ เครดิตทั่วไป)
 * openRows = แถวที่ยังไม่ผูกใบหรือผูกใบ DRAFT · boundCancellations (ไม่บังคับ) = แถว CANCELLATION ≤ 0 ที่ผูกใบที่ออกแล้ว — นับเมื่อชุด CHARGE ของการจองนั้นอยู่ใน openRows (m-2: แถวยกเลิกผูกก่อนชุดของมัน)
 */
export function billedSatangOf(balanceSatang: number | bigint, openRows: readonly { kind: string; amountSatang: number | bigint; bookingId: string | null }[],
  boundCancellations: readonly { kind?: string; amountSatang: number | bigint; bookingId: string | null }[] = []): number {
  const openBookings = new Set(openRows.filter((r) => r.bookingId && STATEMENT_CHARGE_SET_KINDS.includes(r.kind)).map((r) => r.bookingId as string));
  const linked = (b: string | null) => b !== null && openBookings.has(b);
  let debit = openRows.reduce((a, r) => (isDebitRow(r, linked(r.bookingId)) ? a + Number(r.amountSatang) : a), 0);
  for (const c of boundCancellations) if (isNettingCancel({ kind: c.kind ?? "CANCELLATION", amountSatang: c.amountSatang }) && linked(c.bookingId)) debit += Number(c.amountSatang);
  return Math.max(0, Number(balanceSatang) - debit);
}
export type StatementStatusCalc = "ISSUED" | "PARTIAL" | "PAID";
/** ยอดที่กระจายไม่ลง (B − Σ max(0, charge)) — R1‴ พิสูจน์ว่าเป็น 0 เสมอ · > 0 ⇒ ผู้เรียกถือเป็น INTEGRITY (F5 · m-6) */
export function allocationLeftoverOf(billedSatang: number, statements: readonly { chargeSatang: number | bigint }[]): number {
  return Math.max(0, Math.max(0, Number(billedSatang)) - statements.reduce((a, s) => a + Math.max(0, Number(s.chargeSatang)), 0));
}
/**
 * กระจาย (เครดิตตัดใบเก่าก่อน ⇒ B ตกที่ใบใหม่สุดย้อนไปเก่า): ใบเรียงเก่า→ใหม่ · alloc = min(คงเหลือ, max(0, charge)) จากใบล่าสุดลงไป · charge 0 ⇒ PAID · ผลลำดับเดิม
 * ยอดเหลือไม่ถูกบวกเข้าใบใด (F5) — ผู้เรียกตรวจ allocationLeftoverOf
 */
export function allocateStatements(billedSatang: number, statements: readonly { id: string; chargeSatang: number | bigint }[]): { id: string; allocSatang: number; paidSatang: number; status: StatementStatusCalc }[] {
  let rem = Math.max(0, Number(billedSatang));
  const alloc = statements.map(() => 0);
  for (let i = statements.length - 1; i >= 0; i--) {
    const a = Math.min(rem, Math.max(0, Number(statements[i]!.chargeSatang)));
    alloc[i] = a;
    rem -= a;
  }
  return statements.map((s, i) => {
    const a = alloc[i]!, c = Math.max(0, Number(s.chargeSatang));
    return { id: s.id, allocSatang: a, paidSatang: Math.max(0, c - a), status: a === 0 ? "PAID" : a < c ? "PARTIAL" : "ISSUED" };
  });
}
/** อายุลูกหนี้: วัน = asOf − dueDate → notDue (≤ 0) · 1–30 · 31–60 · 61–90 · >90 */
export function agingOf(rows: readonly { allocSatang: number | bigint; dueDate: string }[], asOf: string): { notDue: number; d1_30: number; d31_60: number; d61_90: number; d90p: number } {
  const out = { notDue: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90p: 0 };
  for (const r of rows) {
    const a = Number(r.allocSatang);
    if (!a) continue;
    const d = daysBetween(r.dueDate, asOf);
    if (d <= 0) out.notDue += a;
    else if (d <= 30) out.d1_30 += a;
    else if (d <= 60) out.d31_60 += a;
    else if (d <= 90) out.d61_90 += a;
    else out.d90p += a;
  }
  return out;
}
/** หน่วยรับเงินของใบ (§3.3 · CC G.0): หน่วยที่ Σ ยอดบวกมากสุด (เท่ากัน ⇒ id น้อย) · ไม่มี ⇒ fallback */
export function receiveUnitOf(rows: readonly { unitId: string | null; amountSatang: number | bigint }[], fallback: string): string {
  const m = new Map<string, number>();
  for (const r of rows) if (r.unitId && Number(r.amountSatang) > 0) m.set(r.unitId, (m.get(r.unitId) ?? 0) + Number(r.amountSatang));
  let best: [string, number] | null = null;
  for (const [u, v] of m) if (!best || v > best[1] || (v === best[1] && u < best[0])) best = [u, v];
  return best?.[0] ?? fallback;
}
