// ops/opening-ytd-write.ts — ยอดยกมาต้นปี (ก่อนใช้ระบบ): บันทึกทีละคน · "ไม่มีรายได้ก่อนใช้ระบบ" · หลายคนพร้อมกัน (ใบ HRAPI-8 · P32 P33)
//   ด่าน = หน้าเงินเดือน: คีย์ hr.payroll.pay + ผู้ดูเงินเดือน + ทุกสาขา (OWNER ผ่าน) · บริการอ่านสมาชิกภาพจากฐานซ้ำ · ผู้ไม่ใช่เจ้าของร้านแก้ยอดของตัวเองไม่ได้
//   ตัวเลขนี้ใช้คิดภาษีทั้งปี + ออกใน ภ.ง.ด.1ก / 50 ทวิ ⇒ ยืนยัน 2 ชั้นทุกตัว · การ์ดบอกเดิม → ใหม่ทุกช่องของทุกคน (ไม่พอหนึ่งการ์ด = ให้แบ่ง ไม่ตัด)
//   เทียบซ้ำใต้ล็อกของบริการ: `expectRev` = รุ่นของแถวที่การ์ดแสดง (append-only — ทุกการแก้ได้รุ่นใหม่ ⇒ รุ่นตรง = ตัวเลขเดิมตรงทุกช่อง)
//   แถวที่ผิดรายงานครบทุกแถวก่อนเสนอ (dryRun ทีละคนด้วยบริการ) · ตอนเขียน = ทั้งหมดหรือไม่มีเลย
import { z } from "zod";
import { nothingWritten } from "@/lib/api/respond";
import { hrExpected, hrOpViewer } from "../actor";
import type { HrViewer } from "../access";
import { dayTh, info, isPerson, refuse } from "../adjust-card";
import { hrForbidden, hrNotFound, hrUnprocessable } from "../http-errors";
import { allBranches, bahtTh, change, defineHrOp, gates, HR_DAY, line, payView, personTh, typed, type HrApiOp, type HrCardLine, type HrTarget, type HrTargetCtx } from "../op";
import { ctxOf } from "../read-scope";
import { serializeOpeningBulk, serializeOpeningSaved } from "../serialize-adjust";
import type { OpeningFail, OpeningRowDto } from "../../payroll-opening";
import { OPENING_TEXT, type OpeningInput } from "../../payroll-opening-rules";
import { annualFilingMadeAs, selfEmployeeIdOf } from "../../adjustment-facts-gated";

// โหลดตอนเรียก: payroll-opening.ts ลาก filings → `@/lib/env` (ทะเบียนนี้ถูกทะเบียน AI โหลดในโหมดไร้ env — fitness F10)
const svc = () => import("../../payroll-opening");
const TEST = "qc-hr-api-8";
const SKILL = "hr_payroll";
const ID = z.string().min(1).max(64);
const YEAR = z.number().int().min(2000).max(2400).describe("Tax year (Gregorian), e.g. 2026.");
const MONEY = z.number().int().min(0).max(2_147_483_647);
const FIGURES = {
  asOfDay: HR_DAY.describe("Last day the figures cover, YYYY-MM-DD, inside the tax year, not after today and before the first payroll pay date in the system."),
  months: z.number().int().min(0).max(12).describe("Number of months already paid in that year."),
  incomeSatang: MONEY.describe("Income paid by this employer in that year before using the system, in satang."),
  whtSatang: MONEY.describe("Tax withheld in that time, in satang."),
  ssoSatang: MONEY.describe("Employee social security contributions in that time, in satang."),
};
const D = { kind: "write", action: "hr.payroll.write", test: TEST } as const;
const HOW_CONFIRMED = "Proposal only: a person confirms it twice in the app.";
const HR = { channel: "tool", tier: 3, personKeys: ["hr.payroll.pay"], personGate: gates(payView, allBranches), params: { employeeId: { description: "Employee id (from hr_employees_list)." } } } as const;
/** คนต่อหนึ่งข้อเสนอ — การ์ดต้องแสดงครบทุกคน */
export const OPENING_PROPOSAL_MAX = 20;

const CODES: Readonly<Record<string, string>> = { NO: "NOT_FOUND", OWN: "SELF_DECISION", REV_CHANGED: "STALE", CERT_ISSUED: "CERT_ISSUED_LOCKED", OVERLAP: "RUN_OVERLAP" };
const openingRefused = (f: OpeningFail): never => refuse(CODES[f.code] ?? f.code, f.reason);
const OWN_EN = "The acting person cannot record their own opening figures. The shop owner or another payroll administrator must do it.";
async function rowsOf(c: HrTargetCtx, taxYear: number): Promise<Map<string, OpeningRowDto>> {
  const r = await (await svc()).listOpeningYtd(c.ctx, await hrOpViewer(c.actor), { taxYear });
  if (!r.ok) return openingRefused(r);
  return new Map(r.rows.map((x) => [x.employeeId, x]));
}
/** แถวของคนนี้ — ไม่อยู่ในรายชื่อของปีนั้น (ไม่มีคนนี้ · ไม่ได้ทำงานในปีนั้น) = ไม่พบ เหมือนหน้าจอที่ไม่มีแถวให้กรอก */
const rowOf = (rows: Map<string, OpeningRowDto>, id: string): OpeningRowDto => rows.get(id) ?? (() => { throw hrNotFound(); })();
const figuresOf = (i: Record<string, unknown>): OpeningInput => ({ asOfDay: String(i.asOfDay), months: Number(i.months), incomeSatang: Number(i.incomeSatang), whtSatang: Number(i.whtSatang), ssoSatang: Number(i.ssoSatang) });
/** "ไม่มีรายได้ก่อนใช้ระบบ": วันที่ยอดถึง = 1 ม.ค. หรือวันเริ่มงานถ้าเริ่มในปีนั้น (payroll-opening-actions.ts rowOf) */
const zeroOf = (taxYear: number, startDay: string | null): OpeningInput => ({ asOfDay: startDay && startDay > `${taxYear}-01-01` ? startDay : `${taxYear}-01-01`, months: 0, incomeSatang: 0, whtSatang: 0, ssoSatang: 0 });
const NONE = "ยังไม่กรอก";
const REV = (r: OpeningRowDto): number => r.opening?.rev ?? 0;
const downstream = (taxYear: number): HrCardLine[] => [
  info(`มีผลกับปีภาษี ${taxYear + 543}: ภาษีหัก ณ ที่จ่ายของรอบที่ยังไม่อนุมัติ (เครื่องคิดรุ่น 2) · ภ.ง.ด.1ก และหนังสือรับรอง 50 ทวิ ทั้งปี · ยอดสะสมในสลิปรายปี`),
  info("รอบที่อนุมัติหรือจ่ายแล้วไม่เปลี่ยน · รอบร่างของปีนี้ต้องคำนวณใหม่ก่อนอนุมัติ"),
];
/** สร้างไฟล์ ภ.ง.ด.1ก ของปีนั้นไปแล้ว — ไฟล์เดิมไม่เปลี่ยนตาม ต้องสร้างและยื่นเพิ่มเติมเอง (HRAPI-78 · N8) */
const filedLines = async (c: HrTargetCtx, taxYear: number): Promise<HrCardLine[]> =>
  (await annualFilingMadeAs(c.ctx, await hrOpViewer(c.actor), taxYear)) ? [info(`ระวัง: สร้างไฟล์ ภ.ง.ด.1ก ปีภาษี ${taxYear + 543} ไปแล้ว — ไฟล์นั้นไม่เปลี่ยนตาม ถ้ายื่นไปแล้วต้องสร้างไฟล์ใหม่และยื่นเพิ่มเติม`)] : [];
const SAME_TH = "เท่ากับยอดที่บันทึกไว้แล้ว — ไม่มีอะไรต้องบันทึก";
/** ค่าเท่าเดิมทุกช่อง = ไม่สร้างรุ่นใหม่ (กติกาเดียวกับหลายคน · N9) */
const assertChanged = (row: OpeningRowDto, next: OpeningInput): void => { if (same(row, next)) throw hrUnprocessable(SAME_TH); };
/** ผู้กดที่ไม่ใช่เจ้าของร้าน แก้ยอดของแถวตัวเองไม่ได้ — ตรวจก่อนจอง ⇒ ข้อเสนอคงอยู่ให้คนอื่นกด */
async function assertNotOwn(c: HrTargetCtx, v: HrViewer, ids: readonly string[]): Promise<void> {
  if (!isPerson(c.actor) || v.role === "OWNER") return;
  if ((await selfEmployeeIdOf(c.ctx, v)).some((id) => ids.includes(id))) throw hrForbidden(OPENING_TEXT.OWN, OWN_EN);
}
async function oneTarget(c: HrTargetCtx): Promise<HrTarget> {
  const id = c.params.employeeId ?? "";
  const taxYear = Number(c.input.taxYear);
  const row = (await rowsOf(c, taxYear)).get(id);
  if (!row) return { ok: false };
  await assertNotOwn(c, await hrOpViewer(c.actor), [id]);
  return { ok: true, label: `${personTh(row)} · ปีภาษี ${taxYear + 543}`, covers: ["taxYear"] };
}
const saveArgs = (employeeId: string, taxYear: number, v: OpeningInput, rev: number) => ({ employeeId, taxYear, asOfDay: v.asOfDay, months: v.months, incomeSatang: v.incomeSatang, whtSatang: v.whtSatang, ssoSatang: v.ssoSatang, expectRev: rev || null });
async function dryOne(c: HrTargetCtx, v: OpeningInput, rev: number): Promise<readonly string[]> {
  const r = await (await svc()).saveOpeningYtd(c.ctx, await hrOpViewer(c.actor), saveArgs(c.params.employeeId ?? "", Number(c.input.taxYear), v, rev), { dryRun: true });
  if (!r.ok) return openingRefused(r);
  return r.warnings;
}
const LABEL = { asOfDay: "ยอดถึงวันที่", months: "จำนวนเดือน", incomeSatang: "เงินได้", whtSatang: "ภาษีหัก ณ ที่จ่าย", ssoSatang: "ประกันสังคมส่วนพนักงาน" } as const;
const th = (k: keyof OpeningInput, v: OpeningInput): string => (k === "asOfDay" ? dayTh(v.asOfDay) : k === "months" ? `${v.months} เดือน` : bahtTh(v[k]));
function oneLines(row: OpeningRowDto, next: OpeningInput, isInput: boolean): HrCardLine[] {
  return (Object.keys(LABEL) as (keyof OpeningInput)[]).map((k) => change(isInput ? k : [], LABEL[k], row.opening ? th(k, row.opening) : NONE, th(k, next)));
}
const warnLine = (w: readonly string[]): HrCardLine[] => (w.includes("SSO_HIGH") ? [info("ระวัง: ประกันสังคมสูงกว่าเพดานตามกฎหมายของจำนวนเดือนนี้ — ตรวจตัวเลขอีกครั้ง")] : []);
const oneBasis = (next: (c: HrTargetCtx, row: OpeningRowDto) => OpeningInput) => async (c: HrTargetCtx) => {
  const row = rowOf(await rowsOf(c, Number(c.input.taxYear)), c.params.employeeId ?? "");
  const o = row.opening;
  return { rev: REV(row), locked: row.locked, was: o ? JSON.stringify([o.asOfDay, o.months, o.incomeSatang, o.whtSatang, o.ssoSatang]) : "", asOfDay: next(c, row).asOfDay };
};
const auditTarget = ({ data }: { data: unknown }): { targetType: string; targetId: string } | null => {
  const id = (data as { employeeId?: unknown } | null)?.employeeId;
  return typeof id === "string" ? { targetType: "HrEmployee", targetId: id } : null;
};
const DONE = "บันทึกยอดยกมาแล้ว — รอบร่างของปีนี้ต้องคำนวณใหม่ก่อนอนุมัติ";

const put = defineHrOp({
  ...D,
  id: "openingYtd.put",
  method: "PUT",
  path: "/payroll/opening-ytd/{employeeId}",
  summary: `Set the opening year-to-date figures of one employee: what this employer already paid and withheld in the tax year before payroll moved to this system. Used for withholding tax of the rest of the year, PND1Kor and the 50 Tawi certificate. Replaces the earlier figures (kept in history). Refused when a certificate of that year was issued or a run was already paid inside the period covered. ${HOW_CONFIRMED}`,
  label: "บันทึกยอดยกมาต้นปี",
  tool: { name: "hr_opening_ytd_update", skill: SKILL, risk: "DESTRUCTIVE", hint: "Never estimate: the figures must come from the shop's own records. For an employee without earlier income use hr_opening_ytd_none." },
  hr: {
    ...HR,
    target: oneTarget,
    card: async (i, c) => {
      const row = rowOf(await rowsOf(c, Number(i.taxYear)), c.params.employeeId ?? "");
      const next = figuresOf(i);
      assertChanged(row, next);
      return [...oneLines(row, next, true), ...warnLine(await dryOne(c, next, REV(row))), ...(await filedLines(c, Number(i.taxYear))), ...downstream(Number(i.taxYear))];
    },
    basis: oneBasis((c) => figuresOf(c.input)),
    expect: ["rev"],
    doneTh: DONE,
  },
  input: z.object({ taxYear: YEAR, ...FIGURES }).strict(),
  auditTarget,
  async handler({ actor, params, input }) {
    const e = hrExpected<{ rev: number }>(actor);
    const id = params.employeeId ?? "";
    const r = await (await svc()).saveOpeningYtd(ctxOf(actor), await hrOpViewer(actor), saveArgs(id, input.taxYear, input, e.rev));
    if (!r.ok) return openingRefused(r);
    return serializeOpeningSaved(id, input.taxYear, r.rev, r.warnings);
  },
});

const none = defineHrOp({
  ...D,
  id: "openingYtd.none",
  method: "POST",
  path: "/payroll/opening-ytd/{employeeId}/none",
  summary: `State that one employee had no income from this employer in the tax year before payroll moved to this system: records zero opening figures. Replaces the earlier figures (kept in history). ${HOW_CONFIRMED}`,
  label: "บันทึกว่าไม่มีรายได้ก่อนใช้ระบบ",
  tool: { name: "hr_opening_ytd_none", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    ...HR,
    target: oneTarget,
    card: async (i, c) => {
      const taxYear = Number(i.taxYear);
      const row = rowOf(await rowsOf(c, taxYear), c.params.employeeId ?? "");
      const next = zeroOf(taxYear, row.startDay);
      assertChanged(row, next);
      await dryOne(c, next, REV(row));
      return [info("บันทึกยอดศูนย์: พนักงานคนนี้ไม่มีรายได้จากร้านนี้ในปีนี้ก่อนใช้ระบบ"), ...oneLines(row, next, false), ...(await filedLines(c, taxYear)), ...downstream(taxYear)];
    },
    basis: oneBasis((c, row) => zeroOf(Number(c.input.taxYear), row.startDay)),
    expect: ["rev", "asOfDay"],
    doneTh: DONE,
  },
  input: z.object({ taxYear: YEAR }).strict(),
  auditTarget,
  async handler({ actor, params, input }) {
    const e = hrExpected<{ rev: number; asOfDay: string }>(actor);
    const id = params.employeeId ?? "";
    const r = await (await svc()).saveOpeningYtd(ctxOf(actor), await hrOpViewer(actor), saveArgs(id, input.taxYear, { asOfDay: e.asOfDay, months: 0, incomeSatang: 0, whtSatang: 0, ssoSatang: 0 }, e.rev));
    if (!r.ok) return openingRefused(r);
    return serializeOpeningSaved(id, input.taxYear, r.rev, r.warnings);
  },
});

// ═════════════ หลายคน (P33) ═════════════
type BulkRow = OpeningInput & { employeeId: string };
const bulkRows = (c: HrTargetCtx): BulkRow[] => (c.input.rows as BulkRow[]) ?? [];
const same = (row: OpeningRowDto, n: OpeningInput): boolean => !!row.opening && (Object.keys(LABEL) as (keyof OpeningInput)[]).every((k) => row.opening![k] === n[k]);
/** ทุกแถวตรวจด้วยบริการ — ผิดกี่แถวบอกครบในครั้งเดียว (แถวที่เท่าเดิมบริการไม่เขียน จึงไม่ตรวจ) */
async function bulkCheck(c: HrTargetCtx, rows: Map<string, OpeningRowDto>): Promise<Set<string>> {
  const taxYear = Number(c.input.taxYear);
  const viewer = await hrOpViewer(c.actor);
  const names = c.actor.kind !== "apikey" || c.actor.can("hr.employee.read");
  const [bad, high, used]: [string[], Set<string>, Set<string>] = [[], new Set(), new Set()];
  for (const [n, r] of bulkRows(c).entries()) {
    const row = rows.get(r.employeeId);
    const at = `แถวที่ ${n + 1}${names && row ? ` (${typed(row.name) ?? "ไม่มีชื่อ"})` : ""}`;
    if (used.has(r.employeeId)) bad.push(`${at}: พนักงานซ้ำกับแถวก่อนหน้า`);
    else if (!row) bad.push(`${at}: ไม่พบพนักงานคนนี้ในรายชื่อของปีนี้`);
    else if (!same(row, r)) {
      const d = await (await svc()).saveOpeningYtd(c.ctx, viewer, saveArgs(r.employeeId, taxYear, r, REV(row)), { dryRun: true });
      if (!d.ok) bad.push(`${at}: ${d.reason}`);
      else if (d.warnings.includes("SSO_HIGH")) high.add(r.employeeId);
    }
    used.add(r.employeeId);
  }
  if (bad.length) throw hrUnprocessable(`ยังไม่ได้เสนอ — แก้ ${bad.length} แถวนี้ก่อน: ${bad.join(" · ")}`);
  return high;
}
const plain = (satang: number): string => bahtTh(satang).replace(/ บาท$/, "");
const figTh = (v: OpeningInput): string => `ถึง ${dayTh(v.asOfDay)} ${v.months} ด. ${plain(v.incomeSatang)} / ${plain(v.whtSatang)} / ${plain(v.ssoSatang)}`;
const putBulk = defineHrOp({
  ...D,
  id: "openingYtd.putBulk",
  method: "PUT",
  path: "/payroll/opening-ytd",
  summary: `Set the opening year-to-date figures of several employees at once, all or nothing, at most ${OPENING_PROPOSAL_MAX} per proposal (fewer when the confirmation card cannot show every row; then split). Rows equal to what is stored are left alone. Every wrong row is reported. ${HOW_CONFIRMED}`,
  label: "บันทึกยอดยกมาต้นปีหลายคน",
  tool: { name: "hr_opening_ytd_bulk_update", skill: SKILL, risk: "DESTRUCTIVE", hint: "The figures must come from the shop's own records, never estimated." },
  hr: {
    ...HR,
    params: undefined,
    target: async (c) => {
      const taxYear = Number(c.input.taxYear);
      const rows = await rowsOf(c, taxYear);
      const changed = bulkRows(c).filter((r) => { const row = rows.get(r.employeeId); return !row || !same(row, r); });
      await assertNotOwn(c, await hrOpViewer(c.actor), changed.map((r) => r.employeeId));
      return { ok: true, label: `${bulkRows(c).length} คน · ปีภาษี ${taxYear + 543}`, covers: ["taxYear"] };
    },
    card: async (i, c) => {
      const rows = await rowsOf(c, Number(i.taxYear));
      const high = await bulkCheck(c, rows);
      const list = bulkRows(c);
      const changed = list.filter((r) => !same(rows.get(r.employeeId)!, r));
      if (!changed.length) throw hrUnprocessable("ทุกแถวเท่ากับยอดที่บันทึกไว้แล้ว — ไม่มีอะไรต้องบันทึก");
      return [
        info("ตัวเลขเรียงเป็น เงินได้ / ภาษีหัก ณ ที่จ่าย / ประกันสังคม (บาท)"),
        ...list.map((r) => {
          const row = rows.get(r.employeeId)!;
          if (same(row, r)) return line("rows", typed(row.name) ?? "ไม่มีชื่อ", `${figTh(r)} (เท่าเดิม ไม่บันทึกซ้ำ)`);
          return line("rows", typed(row.name) ?? "ไม่มีชื่อ", `${row.opening ? `${figTh(row.opening)} → ` : "ใหม่ "}${figTh(r)}${high.has(r.employeeId) ? " (ระวัง ปสส. เกินเพดาน)" : ""}`);
        }),
        ...(await filedLines(c, Number(i.taxYear))),
        ...downstream(Number(i.taxYear)),
      ];
    },
    // รุ่นของทุกแถวในข้อเสนอ เรียงตาม id — บริการเทียบทีละแถวใต้ล็อกเดียวกับการเขียน
    basis: async (c) => {
      const rows = await rowsOf(c, Number(c.input.taxYear));
      return { revs: JSON.stringify(bulkRows(c).map((r) => [r.employeeId, REV(rowOf(rows, r.employeeId))]).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1))), locked: bulkRows(c).filter((r) => rows.get(r.employeeId)?.locked).length };
    },
    expect: ["revs"],
    doneTh: (d) => `บันทึกยอดยกมาแล้ว ${(d as { saved?: unknown[] }).saved?.length ?? 0} คน — รอบร่างของปีนี้ต้องคำนวณใหม่ก่อนอนุมัติ`,
  },
  input: z
    .object({
      taxYear: YEAR,
      rows: z.array(z.object({ employeeId: ID, ...FIGURES }).strict()).min(1).max(OPENING_PROPOSAL_MAX, { message: `เสนอได้ครั้งละไม่เกิน ${OPENING_PROPOSAL_MAX} คน เพื่อให้การ์ดยืนยันแสดงครบทุกแถว — แบ่งเป็นหลายครั้ง` }),
    })
    .strict(),
  async handler({ actor, input }) {
    const revs = new Map(JSON.parse(hrExpected<{ revs: string }>(actor).revs) as [string, number][]);
    const r = await (await svc()).saveOpeningYtdBulk(ctxOf(actor), await hrOpViewer(actor), { taxYear: input.taxYear, rows: input.rows.map((x) => { const { taxYear: _y, ...row } = saveArgs(x.employeeId, input.taxYear, x, revs.get(x.employeeId) ?? 0); return row; }) });
    if (!r.ok) return openingRefused(r);
    if (!r.saved.length) throw nothingWritten(hrUnprocessable("ทุกแถวเท่ากับยอดที่บันทึกไว้แล้ว — ไม่มีอะไรต้องบันทึก"));
    return serializeOpeningBulk(input.taxYear, r);
  },
});

export const OPENING_YTD_WRITE_OPS: HrApiOp[] = [put, none, putBulk];
