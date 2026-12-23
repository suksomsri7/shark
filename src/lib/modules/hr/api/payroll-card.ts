// payroll-card.ts — ตัวเลขและบรรทัดบนการ์ดยืนยันของงานเงินเดือน (ใบ HRAPI-7) · อ่านผ่านตัวอ่านที่มีด่านใน payroll-gated.ts เท่านั้น
//   คนต้องเห็นเงินก่อนกด: งวด สาขา จำนวนคน ยอดทุกช่อง วันจ่าย ปีภาษี สมุด/บัญชีที่จะลง คนที่ไม่เข้ารอบ สิ่งที่ต้องระวัง
//   `runBasis` = สถานะ + ยอดสุทธิ + จำนวนคน + ลายนิ้วมือแถว + รุ่นของรอบ ⇒ ค่าชุดเดียวกันถูกส่งให้บริการเทียบใต้ล็อก (`runExpect`)
//   ยอดบนการ์ดมาจากแถวรอบในฐาน ไม่คำนวณใหม่ · ก่อนสร้างรอบยังไม่มียอดสุทธิ ⇒ การ์ดบอกเฉพาะข้อมูลที่จะเข้ารอบ และบอกตรง ๆ ว่ายังไม่คิดภาษี/ประกันสังคม
import type { ApiActor } from "@/lib/api/actor";
import { nothingWritten } from "@/lib/api/respond";
import type { GatedFail } from "../gated-common";
import { H37_TEXT, PAY_YEAR_TEXT, payYearRecalcRefusal, RUN2_TEXT, type RunExpect } from "../payroll";
import { paidOnOk } from "../payroll-journal-rules";
import { payrollHoursFactsAs, payrollRunFactsAs, payrollRunPayAccountsAs, payrollSettingsAs, type PayrollRunFacts } from "../payroll-gated";
import { dayLabel, periodLabel } from "../period-label";
import { hrExpected, hrOpViewer } from "./actor";
import { hrNotFound, hrResultRefusal } from "./http-errors";
import { bahtTh, line, typed, type HrBasis, type HrCardLine, type HrTarget, type HrTargetCtx } from "./op";

export const periodTh = (k: string): string => `${periodLabel(k, "th")} (${k})`;
export const yearTh = (day: string): string => `ปีภาษี ${Number(day.slice(0, 4)) + 543}`;
export const dayTh = (day: string): string => `${dayLabel(day, "th")} (${day})`;
export const todayBkk = (now = new Date()): string => new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
/** บรรทัดที่ไม่ใช่ช่องของ input */
export const info = (th: string): HrCardLine => ({ f: [], th });
/** รายชื่อสั้น ๆ (ผู้เรียกใส่ typed() ให้ชื่อแล้ว) — ตัดแล้วบอกจำนวนที่เหลือเสมอ */
export const some = (names: readonly string[], max = 5): string => `${names.slice(0, max).join(", ")}${names.length > max ? ` และอีก ${names.length - max} คน` : ""}`;
/** ชื่อบัญชีเงินของร้านมักมีเลขบัญชีพิมพ์ไว้ ⇒ เหลือ 4 ตัวท้าย */
export const maskDigits = (s: string): string => s.replace(/\d(?:[\d\- ]{4,}\d)/g, (m) => `•••${m.replace(/\D/g, "").slice(-4)}`);

/** คำปฏิเสธของตัวห่อ → ApiError · มองไม่เห็น = 404 เดียวกับไม่มี (`written: false` = รู้แน่ว่ายังไม่เขียน) */
const HIDDEN = new Set(["NOT_FOUND", "NOT_FOUND_OR_PAY_SCOPE", "OTHER_BRANCH", "BRANCH_UNASSIGNED"]);
export function must<T extends object>(r: T | GatedFail): asserts r is Exclude<T, { ok: false }> {
  if ((r as { ok?: unknown }).ok !== false) return;
  const f = r as GatedFail;
  if (HIDDEN.has(f.code)) throw hrNotFound();
  throw nothingWritten(hrResultRefusal({ ...f, code: f.code === "ALL_BRANCHES_REQUIRED" || f.code === "ACTOR_REQUIRED" ? "FORBIDDEN" : f.code }));
}
/** ปฏิเสธตั้งแต่ตอนเสนอ/ก่อนลงมือ ด้วยรหัสของบริการ — ยังไม่ได้เขียนอะไร */
export const refuse: (code: string, reason: string) => never = (code, reason) => {
  throw nothingWritten(hrResultRefusal({ ok: false, code, reason }));
};
/**
 * ผลปฏิเสธของตัวห่อเขียน → เป้าหมายของข้อเสนอ: มองไม่เห็น = ok:false · หายไปแล้ว = gone (ปล่อยให้ลงมือแล้วล้มครั้งเดียว) · ไม่มีสิทธิ์ = โยน (ใบคงรออยู่)
 */
export function targetOf(r: { ok: true } | GatedFail, label: () => string): HrTarget {
  if (r.ok === false) {
    if (r.code === "NOT_FOUND") return { ok: false, gone: true };
    if (HIDDEN.has(r.code)) return { ok: false };
    must(r);
  }
  return { ok: true, label: label() };
}

// ═════════════ รอบจ่าย ═════════════
export async function runFactsOf(c: Pick<HrTargetCtx, "actor" | "ctx" | "params">): Promise<PayrollRunFacts> {
  const r = await payrollRunFactsAs(c.ctx, await hrOpViewer(c.actor), { runId: c.params.runId ?? "" });
  must(r);
  return r;
}
export const runLabel = (f: Pick<PayrollRunFacts, "periodKey">): string => `รอบจ่ายงวด ${periodTh(f.periodKey)}`;
export async function runTarget(c: HrTargetCtx, more?: (f: PayrollRunFacts) => void): Promise<HrTarget> {
  const r = await payrollRunFactsAs(c.ctx, await hrOpViewer(c.actor), { runId: c.params.runId ?? "" });
  if (r.ok && more) more(r);
  return targetOf(r, () => runLabel(r as PayrollRunFacts));
}
export const RUN_EXPECT = ["netSatang", "count", "digest"] as const;
type RunBasis = Exclude<HrBasis, string> & { status: string; netSatang: number; count: number; digest: string };
/** ตัวเลขที่คนเห็น — เก็บใน payload และเทียบซ้ำ 2 ชั้น (ลายนิ้วมือก่อนลงมือ · ใต้ล็อกแถวรอบในธุรกรรมของบริการ) */
export const runBasis = (f: PayrollRunFacts, extra: Readonly<Record<string, string | number | boolean | null>> = {}): RunBasis => ({ runId: f.runId, status: f.status, engine: f.engine, netSatang: f.netSatang, count: f.count, digest: f.digest, version: f.version, ...extra });
export function runExpect(actor: ApiActor): { expect: RunExpect; seen: RunBasis } {
  const e = hrExpected<RunBasis>(actor);
  return { seen: e, expect: { status: e.status, totalNetSatang: e.netSatang, itemCount: e.count, itemsDigest: e.digest } };
}

const STATUS_TH: Record<string, string> = { DRAFT: "ร่าง", APPROVED: "อนุมัติแล้ว ยังไม่จ่าย", PAID: "จ่ายแล้ว", REVERSED: "กลับรายการแล้ว" };
export const engineTh = (e: 1 | 2): string => (e === 1 ? "เครื่องคิดรุ่นเดิม (1)" : "เครื่องคิดรุ่นใหม่ (2)");
/** บรรทัดเงินของรอบ — ทุกการ์ดของรอบใช้ชุดเดียวกัน */
export function runLines(f: PayrollRunFacts): HrCardLine[] {
  return [
    info(`สถานะ: ${STATUS_TH[f.status] ?? f.status} · ${engineTh(f.engine)}`),
    info(`พนักงาน: ${f.count} คน${f.units.length ? ` — ${f.units.slice(0, 6).map((u) => `${typed(u.name) ?? "สาขาที่ไม่มีชื่อ"} ${u.count}`).join(" · ")}${f.units.length > 6 ? ` · อีก ${f.units.length - 6} สาขา` : ""}` : ""}`),
    info(`รวมจ่ายสุทธิ: ${bahtTh(f.netSatang)}`),
    info(`ยอดก่อนภาษี/ประกันสังคม (ค่าจ้างฐาน + เพิ่ม − หัก): ${bahtTh(f.grossSatang)}`),
    info(`รายการเพิ่ม ${bahtTh(f.addSatang)} · รายการหัก ${bahtTh(f.deductSatang)}`),
    info(`ประกันสังคม: ลูกจ้าง ${bahtTh(f.ssoEmployeeSatang)} · นายจ้างสมทบ ${bahtTh(f.ssoEmployerSatang)}`),
    info(`ภาษีหัก ณ ที่จ่าย: ${bahtTh(f.whtSatang)}`),
    info(`วันจ่ายตามแผน: ${dayTh(f.payDate)} · ${yearTh(f.payDate)}`),
  ];
}
export function runWarnings(f: PayrollRunFacts, who: { person: boolean }): HrCardLine[] {
  return [
    ...(f.negative ? [info(`ระวัง: มี ${f.negative} คนที่ยอดสุทธิติดลบ`)] : []),
    ...(f.partial ? [info(`เข้า/ออกกลางเดือน ${f.partial} คน${f.engine === 1 ? " — รุ่นเดิมคิดเต็มเดือน" : ""}`)] : []),
    ...(who.person && f.ownPay ? [info("รอบนี้มีเงินเดือนของผู้สั่งเองอยู่ด้วย")] : []),
  ];
}
export const isPerson = (actor: ApiActor): boolean => actor.kind !== "apikey";

/** ผู้กดยืนยันอยู่ในรอบนี้เอง (คนละคนกับผู้เสนอ — NOTE 5) */
export async function ownRunTh(c: HrTargetCtx): Promise<string | null> {
  const r = await payrollRunFactsAs(c.ctx, await hrOpViewer(c.actor), { runId: c.params.runId ?? "" });
  return r.ok && r.ownPay ? "รอบนี้มีเงินเดือนของผู้กดยืนยันเองอยู่ด้วย" : null;
}
/** สิ่งที่จะลงบัญชีเมื่ออนุมัติ — รุ่นเดิมลงครั้งเดียวและตัดเงินฝากทันที · รุ่นใหม่ตั้งค้างจ่ายก่อน */
export function approvePostingLine(f: PayrollRunFacts): HrCardLine {
  const { posting: p } = f;
  const book = p.bookId ? `สมุด ${typed(p.bookName) ?? "ที่เชื่อมไว้"}` : "";
  if (f.engine === 1)
    return info(
      p.bookId
        ? `ลงบัญชีทันทีใน${book} วันที่ ${dayTh(f.payDate)}: ค่าใช้จ่ายเงินเดือน ${bahtTh(f.grossSatang + f.ssoEmployerSatang)} · ตัดเงินฝากธนาคาร ${bahtTh(f.netSatang)} · ประกันสังคมค้างนำส่ง ${bahtTh(f.ssoEmployeeSatang + f.ssoEmployerSatang)} · ภาษีค้างนำส่ง ${bahtTh(f.whtSatang)}`
        : "ไม่ลงบัญชี: ไม่มีสมุดที่พร้อมลงเงินเดือน (ยังไม่เปิดระบบบัญชี ปิดการลงไว้ หรือมีหลายสมุดที่ยังไม่ได้เลือก) · รอบที่ไม่ได้ลงบัญชีกลับรายการไม่ได้",
    );
  return info(p.bookId ? `ลงบัญชีใน${book}: ตั้งเงินเดือนค้างจ่าย ${bahtTh(f.netSatang)} พร้อมประกันสังคมและภาษีค้างนำส่ง · ตัดเงินตอนบันทึกจ่าย` : p.link === "OFF" ? "ไม่ลงบัญชี: ปิดการลงบัญชีเงินเดือนไว้ที่หน้าตั้งค่า" : "ไม่ลงบัญชี: ยังไม่ได้เลือกสมุดบัญชีสำหรับเงินเดือน");
}
/** สมุดที่เชื่อมไม่พร้อม — บริการรุ่นใหม่จะปฏิเสธการอนุมัติ ⇒ บอกตั้งแต่ตอนเสนอ */
export function assertPostable(f: PayrollRunFacts): void {
  if (f.engine !== 2) return;
  if (f.posting.link === "MANY") refuse("BOOK_AMBIGUOUS", H37_TEXT.bookAmbiguous);
  if (f.posting.link === "INACTIVE") refuse("BOOK_INACTIVE", H37_TEXT.bookInactive);
  if (f.posting.link === "MISSING") refuse("BOOK_MISSING", H37_TEXT.bookMissing);
}
/** ความพร้อมของชั่วโมงทำงาน (รุ่นใหม่เท่านั้น — รุ่นเดิมไม่ใช้ชั่วโมงทำงาน) */
export async function hoursLines(c: Pick<HrTargetCtx, "actor" | "ctx">, periodKey: string): Promise<HrCardLine[]> {
  const h = await payrollHoursFactsAs(c.ctx, await hrOpViewer(c.actor), { periodKey });
  must(h);
  return [
    info(h.notReady ? `ระวัง: ชั่วโมงทำงานยังไม่พร้อม ${h.notReady} จาก ${h.people} คน` : `ชั่วโมงทำงานพร้อมครบ ${h.people} คน`),
    ...(h.pendingLeaveDays ? [info(`ระวัง: มีใบลารออนุมัติที่กระทบ ${h.pendingLeaveDays} วัน`)] : []),
  ];
}

// ═════════════ จ่าย ═════════════
/** ทางที่รอบนี้จะถูกบันทึกจ่าย — ค่าที่บริการจะใช้จริง (บัญชีเริ่มต้น/วันนี้ถูกแปลงเป็นค่าชัด ๆ ตั้งแต่ตอนเสนอ) */
export type PayPlan = { f: PayrollRunFacts; way: "V1" | "NO_BOOK" | "BOOKED"; paidOn: string | null; accountId: string | null; accountName: string | null; crossYear: boolean; /** HRAPI-78 ▸ รุ่นเดิมเท่านั้น: วันจ่ายไม่ได้อยู่ปีภาษีเดียวกับงวด/แผน (ข้อความอธิบาย) ◂ */ v1YearTh: string | null };
const PAY_FIELDS_V1_TH = "รอบนี้ใช้เครื่องคิดรุ่นเดิม — บันทึกจ่ายได้อย่างเดียว เลือกบัญชีจ่ายหรือวันที่จ่ายไม่ได้ (ลงบัญชีไปแล้วตอนอนุมัติ) · เอาช่องนั้นออกแล้วเสนอใหม่";
const V1_YEAR_TH = `รอบนี้ใช้เครื่องคิดรุ่นเดิม ซึ่งไม่มีขั้นเลือกปีภาษี (คำนวณใหม่ หรือจ่ายตามที่คำนวณไว้) — ใช้ hr_payroll_runs_pay และส่ง ${"acknowledgeOtherTaxYear"}: true เมื่อผู้ใช้รับทราบว่าจ่ายคนละปีภาษี`;
const PAY_ACCOUNT_NO_BOOK_TH = "รอบนี้ไม่ได้ลงบัญชีไว้ จึงไม่มีบัญชีจ่ายให้เลือก — เอาช่องบัญชีออกแล้วเสนอใหม่";
const PAY_DATE_NO_BOOK_TH = "รอบนี้ไม่ได้ลงบัญชีไว้ ระบบจึงไม่บันทึกวันที่จ่ายจริง (เว้นแต่จ่ายช้าข้ามปีภาษี) — เอาช่องวันที่ออกแล้วเสนอใหม่";
/**
 * รุ่นเดิมไม่มีด่าน PAY_YEAR_CHANGED (หน้าจอ = กล่องรับทราบ PAY_YEAR_ACK ของ HOTFIX-1223): ภาษีคงตามที่คำนวณไว้ แม้เงินออกคนละปีภาษี (HRAPI-78 · มติผู้คุม) ⇒ การ์ดเตือนเด่นและต้องส่ง acknowledgeOtherTaxYear
 * เทียบสามปี: งวด · วันจ่ายตามแผน · วันนี้ (= วันที่บันทึกว่าจ่าย) — ต่างกันแม้คู่เดียว = ต้องรับทราบ
 */
function v1YearGap(f: PayrollRunFacts, today: string): string | null {
  const years = [f.periodKey, f.payDate, today].map((d) => d.slice(0, 4));
  if (new Set(years).size === 1) return null;
  return `ระวังข้ามปีภาษี: งวด ${f.periodKey} (ปี ${Number(years[0]) + 543}) · วันจ่ายตามแผน ${dayTh(f.payDate)} (${yearTh(f.payDate)}) · บันทึกจ่ายวันนี้ ${dayTh(today)} (${yearTh(today)}) — เครื่องคิดรุ่นเดิมไม่คำนวณภาษีใหม่ให้ตรงปีที่จ่าย ภาษีคงตามที่คำนวณไว้ ${bahtTh(f.whtSatang)} · ภ.ง.ด.1 ภ.ง.ด.1ก และ 50 ทวิ ยังนับรอบนี้ใน${yearTh(f.payDate)} ตามวันที่วางแผน · ตรวจกับนักบัญชีก่อนยืนยัน`;
}
export const TAX_YEAR_FIELD = "acknowledgeOtherTaxYear";
/** บรรทัดเตือน + การรับทราบ — ยังไม่รับทราบ = ไม่ให้เสนอ พร้อมบอกว่าทำไม */
export function v1YearLines(p: PayPlan, ack: unknown): HrCardLine[] {
  if (p.v1YearTh && ack !== true) refuse("TAX_YEAR_ACK_REQUIRED", `${p.v1YearTh} · ถามผู้ใช้ก่อน ถ้ารับทราบแล้วส่ง ${TAX_YEAR_FIELD}: true`);
  return [
    ...(p.v1YearTh ? [info(p.v1YearTh)] : []),
    ...(ack === undefined ? [] : [line(TAX_YEAR_FIELD, "รับทราบว่าจ่ายคนละปีภาษี", p.v1YearTh ? "รับทราบแล้ว — ผู้กดยืนยันเป็นผู้รับผิดชอบ" : ack === true ? "ส่งมา แต่รอบนี้ไม่ข้ามปีภาษี" : "ไม่")]),
  ];
}
/** เหตุที่สร้างรอบใหม่ไม่ได้แน่ ๆ — ตัวตรวจเดียวกับที่บริการใช้ก่อนกลับรอบเดิม (FIX-1) */
async function assertRecalc(c: Pick<HrTargetCtx, "actor" | "ctx">, f: PayrollRunFacts, paidOn: string): Promise<void> {
  const no = await payYearRecalcRefusal(c.ctx, await hrOpViewer(c.actor), { runId: f.runId, periodKey: f.periodKey, paidOn });
  if (no) refuse(no.code, no.reason);
}
export async function payPlan(c: Pick<HrTargetCtx, "actor" | "ctx" | "params" | "input">, mode: "pay" | "keep" | "recalc" = "pay"): Promise<PayPlan> {
  const recalc = mode === "recalc";
  const f = await runFactsOf(c);
  const asked = typeof c.input.financeAccountId === "string" ? c.input.financeAccountId : null;
  const askedDay = typeof c.input.paidOn === "string" ? c.input.paidOn : null;
  if (f.status === "PAID") refuse("ALREADY_PAID", H37_TEXT.alreadyPaid);
  if (f.status !== "APPROVED") refuse("NOT_APPROVED", "ต้องอนุมัติรอบก่อนจึงจ่ายได้");
  const today = todayBkk();
  if (f.engine === 1) {
    if (mode !== "pay") refuse("ENGINE_V1", V1_YEAR_TH);
    if (asked || askedDay) refuse("PAY_FIELDS", PAY_FIELDS_V1_TH);
    return { f, way: "V1", paidOn: null, accountId: null, accountName: null, crossYear: false, v1YearTh: v1YearGap(f, today) };
  }
  if (!f.finalized) refuse("POSTING", RUN2_TEXT.posting);
  const paidOn = askedDay ?? today;
  if (!paidOnOk(f.periodKey, paidOn, today)) refuse("PAY_DATE", H37_TEXT.payDate);
  const [plannedYear, year] = [f.payDate.slice(0, 4), paidOn.slice(0, 4)];
  if (!f.booked) {
    if (asked) refuse("PAY_FIELDS", PAY_ACCOUNT_NO_BOOK_TH);
    const crossYear = year > plannedYear; // จ่ายก่อนวันตามแผน = วันจ่ายของรอบคงตามแผน (กติกาเดียวกับ markPaidRun)
    if (askedDay && !crossYear) refuse("PAY_FIELDS", PAY_DATE_NO_BOOK_TH);
    if (recalc && crossYear) await assertRecalc(c, f, paidOn);
    return { f, way: "NO_BOOK", paidOn: crossYear ? paidOn : null, accountId: null, accountName: null, crossYear, v1YearTh: null };
  }
  const viewer = await hrOpViewer(c.actor);
  const [accs, set] = [await payrollRunPayAccountsAs(c.ctx, viewer, { runId: f.runId }), await payrollSettingsAs(c.ctx, viewer)];
  must(accs);
  must(set);
  // คำนวณใหม่ (recalc) ไม่มีการจ่าย แต่บริการถามบัญชีก่อนถึงด่านปีภาษี ⇒ ส่งบัญชีที่ใช้ได้ของสมุดไป ไม่ถูกใช้ลงรายการใด
  const id = asked ?? (accs.accounts.some((a) => a.id === set.payFinanceAccountId) || !recalc ? set.payFinanceAccountId : (accs.accounts[0]?.id ?? null));
  const acc = accs.accounts.find((a) => a.id === id);
  if (!acc) refuse("PAY_ACCOUNT", `${H37_TEXT.payAccount}${isPerson(c.actor) && accs.accounts.length ? ` — ที่เลือกได้: ${accs.accounts.slice(0, 8).map((a) => `${typed(maskDigits(a.name))} (id ${a.id})`).join(" · ")}` : ""}`);
  if (recalc && year !== plannedYear) await assertRecalc(c, f, paidOn);
  return { f, way: "BOOKED", paidOn, accountId: acc!.id, accountName: maskDigits(acc!.name), crossYear: year !== plannedYear, v1YearTh: null };
}
export const payBasis = (p: PayPlan): RunBasis => runBasis(p.f, { way: p.way, paidOn: p.paidOn, financeAccountId: p.accountId, crossYear: p.crossYear, v1Year: p.v1YearTh ?? "", todayYear: p.way === "BOOKED" ? "" : todayBkk().slice(0, 4) }); // ไม่มีสมุด/รุ่นเดิม = วันจ่ายไม่ถูกส่งเป็นค่าชัด ⇒ ปีไทยของวันนี้อยู่ใน basis: เสนอ 31 ธ.ค. กด 1 ม.ค. = ต้องเสนอใหม่ (FIX-3)
export const YEAR_TOOLS_TH = "ใช้เครื่องมือ hr_payroll_runs_recalculate_pay_year (คำนวณใหม่ — แนะนำ) หรือ hr_payroll_runs_pay_as_calculated (จ่ายตามเดิม พร้อมเหตุผล)";
export const assertYear = (p: PayPlan, cross: boolean): void => {
  if (cross && !p.crossYear) refuse("SAME_YEAR", "วันจ่ายจริงอยู่ปีภาษีเดียวกับแผน — ใช้การบันทึกจ่ายปกติ (hr_payroll_runs_pay)");
  if (!cross && p.crossYear) refuse("PAY_YEAR_CHANGED", `${PAY_YEAR_TEXT.changed} · ${YEAR_TOOLS_TH}`);
};
export function payLines(p: PayPlan): HrCardLine[] {
  const { f } = p;
  if (p.way === "BOOKED")
    return [
      line("paidOn", "วันที่จ่ายจริง", `${dayTh(p.paidOn!)} · ${yearTh(p.paidOn!)}`),
      line("financeAccountId", "จ่ายจากบัญชี", typed(p.accountName)),
      info(`ลงบัญชีในสมุด ${typed(f.booked?.name) ?? "ของรอบนี้"}: ล้างเงินเดือนค้างจ่ายและตัดเงินออกจากบัญชีนี้ ${bahtTh(f.netSatang)}`),
    ];
  const booked = f.engine === 1 && f.hasEntry;
  return [
    ...(p.paidOn ? [line("paidOn", "วันที่จ่ายจริง", `${dayTh(p.paidOn)} · ${yearTh(p.paidOn)}`)] : []),
    info(booked ? "ไม่มีรายการบัญชีเพิ่ม: รุ่นเดิมตัดเงินฝากในบัญชีไปแล้วตอนอนุมัติ" : "ไม่ลงบัญชี: รอบนี้ไม่ได้ลงบัญชีไว้ตอนอนุมัติ — บันทึกการจ่ายในระบบบัญชีเอง"),
  ];
}
export const NOT_A_TRANSFER = info("ระบบแค่บันทึกว่าจ่ายแล้ว ไม่ได้โอนเงินให้ — โอนเงินจริงที่ธนาคารเอง");

/** ข้อความสรุปหลังสำเร็จ (ยอดของรอบหลังลงมือ) */
export const totalsTh = (f: Pick<PayrollRunFacts, "count" | "netSatang"> | null): string => (f ? ` · ${f.count} คน สุทธิ ${bahtTh(f.netSatang)}` : "");
/** อ่านรอบซ้ำหลังเขียนสำเร็จ — อ่านไม่ได้ = null (งานเสร็จแล้ว ห้ามตอบว่าล้ม) */
export async function factsAfter(actor: ApiActor, runId: string): Promise<PayrollRunFacts | null> {
  try {
    const r = await payrollRunFactsAs({ tenantId: actor.tenantId, systemId: actor.systemId }, await hrOpViewer(actor), { runId });
    return r.ok ? r : null;
  } catch {
    return null;
  }
}
