// ops/payroll-settings-write.ts — ค่าตั้งเงินเดือน: รุ่นเครื่องคิด + เพดานหัก · สมุดบัญชี · บัญชีจ่าย · เปิด/ปิดการลงบัญชี · กฎหักสาย/ขาด (ใบ HRAPI-7 · P35–P39)
//   🔴 เจ้าของร้านเท่านั้น (บริการตรวจเอง — สมุด/บัญชี/การลงบัญชี/กฎหัก อ่าน Membership จากฐานซ้ำ) · tier 3 · เสนอให้คนยืนยัน 2 ชั้น
//   การ์ด = เดิม → ใหม่ + สิ่งที่เกิดกับรอบที่ค้างอยู่ (รอบที่สร้างแล้วคงรุ่น/สมุดของตัวเองเสมอ)
import { z } from "zod";
import { nothingWritten } from "@/lib/api/respond";
import type { ApiActor } from "@/lib/api/actor";
import { tenantDb } from "@/lib/core/db";
import { hrOpViewer } from "../actor";
import { hrResultRefusal } from "../http-errors";
import { change, defineHrOp, gates, ownerOnly, payView, typed, type HrApiOp, type HrCardLine, type HrTargetCtx } from "../op";
import { info, maskDigits, must, refuse } from "../payroll-card";
import { ctxOf } from "../read-scope";
import { serializeAttendancePay, serializeBookState, serializeEngine } from "../serialize-payroll-write";
import { changeLines, onOff, type Field } from "./settings-shared";
import { getAttendancePayPolicy, saveAttendancePayPolicy } from "../../attendance-pay";
import { ATT_TEXT, type AttendancePayPolicy } from "../../attendance-pay-rules";
import { LAW_MSG, lawDayOf, loadLawSet } from "../../law";
import { getPayrollEngine, H37_TEXT, RUN2_TEXT, RUN2_WARN, setPayrollBook, setPayrollEngine, setPayrollPayAccount, setPayrollPosting } from "../../payroll";
import { payrollSettingsAs } from "../../payroll-gated";

const TEST = "qc-hr-api-7";
const ID = z.string().min(1).max(64);
/** หน้าตั้งค่า HR (canManageHrSettings) + เจ้าของร้านเท่านั้น — เจ้าของร้านเห็นเงินเดือนเสมอ */
const OWNER = { channel: "tool", tier: 3, personKeys: ["hr.employee.create"], personGate: gates(payView, ownerOnly) } as const;
const BASE = { kind: "write", action: "hr.payroll.write", test: TEST, auditTarget: ({ systemId }: { systemId: string }) => ({ targetType: "AppSystem", targetId: systemId }) } as const;
const TOOL = { skill: "hr_payroll", risk: "DESTRUCTIVE" } as const;
const WIDE = async () => ({ ok: true as const, label: "ใช้ทั้งระบบงานบุคคลนี้" });
const pct = (bp: number): string => `${bp / 100}%`;
type Refused = { ok: false; code?: string; reason: string };
/** บริการค่าตั้งปฏิเสธ = ไม่ได้เขียน (ธุรกรรมเดียว) เว้น FAILED ที่ไม่รู้ */
function saved<T extends { ok: true }>(r: T | Refused): asserts r is T {
  if (r.ok) return;
  const code = r.code === "BOOK_OWNER" || r.code === "ENGINE_OWNER" ? "FORBIDDEN" : (r.code ?? "REFUSED");
  const e = hrResultRefusal({ ok: false, code, reason: r.reason });
  throw code === "FAILED" ? e : nothingWritten(e);
}
async function booksOf(c: Pick<HrTargetCtx, "actor" | "ctx">) {
  const a = await payrollSettingsAs(c.ctx, await hrOpViewer(c.actor));
  must(a);
  return a;
}
type Books = Awaited<ReturnType<typeof booksOf>>;
const NO_BOOK = "ไม่ลงบัญชี";
const bookTh = (a: Books, id: string | null): string => (id === null ? NO_BOOK : (typed(a.books.find((b) => b.id === id)?.name) ?? "สมุดที่ปิดอยู่หรือไม่พบ"));
const linkedTh = (a: Books): string => (a.link === "MANY" ? "เชื่อมไว้หลายสมุด" : `${bookTh(a, a.linkedBookId)}${a.link === "OFF" ? " (ปิดการลงไว้)" : ""}`);
const bookBasis = async (c: HrTargetCtx) => {
  const a = await booksOf(c);
  return { link: a.link, bookId: a.linkedBookId, payFinanceAccountId: a.payFinanceAccountId };
};
const accountName = (a: Books, id: string | null): string => (id === null ? "ยังไม่ตั้ง" : (typed(maskDigits(a.payAccounts.find((x) => x.id === id)?.name ?? "")) ?? "บัญชีเดิมที่ใช้ไม่ได้แล้ว"));
/** รอบที่ยังไม่จบ (ร่าง/รอจ่าย) — ให้เจ้าของเห็นว่าค่าตั้งใหม่กระทบอะไร */
async function openRuns(c: HrTargetCtx) {
  const rows = await tenantDb(c.ctx).hrPayrollRun.findMany({ where: { systemId: c.ctx.systemId, status: { in: ["DRAFT", "APPROVED"] } }, select: { periodKey: true, status: true, engineVersion: true, inputDigest: true }, orderBy: { periodKey: "asc" }, take: 24 });
  const v2 = (r: { engineVersion: number; inputDigest: string | null }) => r.engineVersion === 2 && !!r.inputDigest;
  return { drafts: rows.filter((r) => r.status === "DRAFT"), draftsV2: rows.filter((r) => r.status === "DRAFT" && v2(r)), unpaid: rows.filter((r) => r.status === "APPROVED") };
}
const periods = (rows: { periodKey: string }[]): string => rows.map((r) => r.periodKey).join(", ");
type BookState = ReturnType<typeof serializeBookState>;
/** อ่านค่าหลังบันทึก — บันทึกไปแล้ว ⇒ อ่านไม่ได้ก็ห้ามตอบว่าล้ม: ตอบจากค่าก่อนบันทึก + ช่องที่เพิ่งเขียน (FIX-6 · แบบเดียวกับ factsAfter) */
async function refreshed(actor: ApiActor, before: BookState, wrote: Partial<BookState>): Promise<BookState> {
  try {
    return serializeBookState(await booksOf({ actor, ctx: ctxOf(actor) }));
  } catch {
    return { ...before, ...wrote };
  }
}
const stateOf = async (actor: ApiActor): Promise<BookState> => serializeBookState(await booksOf({ actor, ctx: ctxOf(actor) }));

// ═════════════ P35 รุ่นเครื่องคิด + เพดานหัก ═════════════
const engine = defineHrOp({
  id: "payrollSettings.engine",
  method: "PUT",
  path: "/payroll/settings/engine",
  ...BASE,
  summary: "Set the payroll engine of the shop (1 = monthly salary only, 2 = from work hours and the law tables) and the caps on damage deductions in basis points (1000 = 10%). Applies to runs created afterwards; existing runs keep their engine. Shop owner only. Going back to engine 1 is refused while an engine 2 draft exists.",
  label: "ตั้งรุ่นเครื่องคิดเงินเดือน",
  tool: { ...TOOL, name: "hr_payroll_settings_engine_update" },
  hr: {
    ...OWNER,
    target: WIDE,
    card: async (i, c) => {
      const now = await getPayrollEngine(c.ctx);
      const o = await openRuns(c);
      const to = i.engineVersion as 1 | 2;
      if (to === 1 && o.draftsV2.length) refuse("ENGINE_DRAFT_LOCKED", RUN2_TEXT.engineDraft);
      if (to === 2) {
        const law = await loadLawSet(lawDayOf(new Date()));
        if (!law.ok) refuse(law.code, LAW_MSG[law.code]);
      }
      const [cat, total] = [(i.catCapBp as number | undefined) ?? now.catCapBp, (i.totalCapBp as number | undefined) ?? now.totalCapBp];
      const v = (n: number) => (n === 2 ? "รุ่นใหม่ (2)" : "รุ่นเดิม (1)");
      const out: HrCardLine[] = [
        change("engineVersion", "เครื่องคิดเงินเดือน", v(now.engineVersion), v(to)),
        change(i.catCapBp === undefined ? [] : "catCapBp", "เพดานหักค่าเสียหายต่อประเภท (ของค่าจ้างงวด)", pct(now.catCapBp), pct(cat)),
        change(i.totalCapBp === undefined ? [] : "totalCapBp", "เพดานหักรวม (ของค่าจ้างงวด)", pct(now.totalCapBp), pct(total)),
      ];
      if (to !== now.engineVersion)
        out.push(
          info(
            to === 2
              ? "รอบใหม่จะคิดจากชั่วโมงทำงานและตารางกฎหมาย · คนสร้างรอบอนุมัติเองไม่ได้ (เว้นเจ้าของร้าน) · ลงบัญชีเฉพาะเมื่อเลือกสมุดไว้ แบบตั้งค้างจ่ายแล้วค่อยจ่าย"
              : "รอบใหม่จะคิดเงินเดือนเต็มเดือน ไม่ใช้ชั่วโมงทำงาน · ลงบัญชีครั้งเดียวตอนอนุมัติ",
          ),
          info(o.drafts.length ? `รอบร่างที่ค้างอยู่ (งวด ${periods(o.drafts)}) ยังใช้รุ่นเดิมของมัน — ลบแล้วสร้างใหม่ถ้าต้องการรุ่นที่ตั้งใหม่` : "ไม่มีรอบร่างค้างอยู่ · รอบที่อนุมัติหรือจ่ายแล้วไม่เปลี่ยน"),
        );
      const late = o.unpaid.filter((r) => r.engineVersion === 2 && !!r.inputDigest);
      if (to === 1 && late.length) out.push(info(`ระวัง: รอบรุ่น 2 ที่อนุมัติแล้วยังไม่จ่าย (งวด ${periods(late)}) ยังจ่ายได้ แต่ถ้าจ่ายข้ามปีภาษีจะเลือกคำนวณภาษีใหม่ไม่ได้จนกว่าจะกลับมาใช้รุ่น 2`));
      if (cat > 1000 || total > 2000) out.push(info(`ระวัง: ${RUN2_WARN.capRaised}`));
      return out;
    },
    basis: async (c) => ({ ...(await getPayrollEngine(c.ctx)), ...(await (async () => { const o = await openRuns(c); return { drafts: periods(o.drafts), unpaid: periods(o.unpaid) }; })()) }),
    doneTh: (d) => {
      const r = d as ReturnType<typeof serializeEngine>;
      return `บันทึกแล้ว: เครื่องคิดเงินเดือน${r.engineVersion === 2 ? "รุ่นใหม่ (2)" : "รุ่นเดิม (1)"} · เพดานหัก ${pct(r.catCapBp)} ต่อประเภท ${pct(r.totalCapBp)} รวม${r.warnings.length ? ` · ${r.warnings.join(" · ")}` : ""}`;
    },
  },
  input: z
    .object({
      engineVersion: z.union([z.literal(1), z.literal(2)]).describe("1 or 2."),
      catCapBp: z.number().int().min(0).max(10_000).optional().describe("Cap per kind of deduction, basis points of the wage of the period (1000 = 10%). Omit = keep."),
      totalCapBp: z.number().int().min(0).max(10_000).optional().describe("Cap of all deductions together, basis points (2000 = 20%). Omit = keep."),
    })
    .strict(),
  async handler({ actor, input }) {
    const r = await setPayrollEngine(ctxOf(actor), await hrOpViewer(actor), input);
    saved(r);
    return serializeEngine(r.engine, r.warnings);
  },
});

// ═════════════ P36 สมุดบัญชีที่ลงเงินเดือน ═════════════
const book = defineHrOp({
  id: "payrollSettings.book",
  method: "PUT",
  path: "/payroll/settings/book",
  ...BASE,
  summary: "Choose the accounting book payroll is posted to, or null to stop posting. Turns posting on for that book and prepares its payroll accounts. Runs approved earlier are not posted afterwards and keep their own book. Changing the book clears the default pay account. Shop owner only.",
  label: "เลือกสมุดบัญชีที่ลงเงินเดือน",
  tool: { ...TOOL, name: "hr_payroll_settings_book_update" },
  hr: {
    ...OWNER,
    target: WIDE,
    card: async (i, c) => {
      const a = await booksOf(c);
      const id = i.bookId as string | null;
      if (id !== null && !a.books.some((b) => b.id === id)) refuse("BOOK_NOT_FOUND_IN_SHOP", "ไม่พบสมุดบัญชีนี้ในร้าน");
      const o = await openRuns(c);
      return [
        change("bookId", "สมุดบัญชีที่ลงเงินเดือน", linkedTh(a), bookTh(a, id), id !== null && a.link === "ONE" ? [a.linkedBookId, id] : undefined),
        info(id === null ? "รอบที่อนุมัติหลังจากนี้จะไม่ถูกลงบัญชี" : "รอบที่อนุมัติหลังจากนี้จะลงบัญชีในสมุดนี้ และเปิดการลงบัญชีให้"),
        ...((a.link === "ONE" ? a.linkedBookId : null) !== id && a.payFinanceAccountId ? [info(`บัญชีจ่ายเริ่มต้น (${accountName(a, a.payFinanceAccountId)}) จะถูกล้าง ต้องเลือกใหม่`)] : []),
        ...(o.unpaid.length ? [info(`รอบที่อนุมัติแล้วยังไม่จ่าย (งวด ${periods(o.unpaid)}) จ่ายและกลับรายการในสมุดเดิมของมัน`)] : []),
        info("รอบที่อนุมัติก่อนหน้านี้ไม่ถูกลงบัญชีย้อนหลัง"),
      ];
    },
    basis: bookBasis,
    doneTh: (d) => ((d as { bookId: string | null }).bookId ? "เลือกสมุดบัญชีที่ลงเงินเดือนแล้ว — ตั้งบัญชีจ่ายเริ่มต้นต่อได้" : "ยกเลิกการลงบัญชีเงินเดือนแล้ว"),
  },
  input: z.object({ bookId: ID.nullable().describe("Accounting system id of this shop, null = do not post payroll.") }).strict(),
  async handler({ actor, input }) {
    const was = await stateOf(actor);
    saved(await setPayrollBook(ctxOf(actor), await hrOpViewer(actor), { accountSystemId: input.bookId }));
    return refreshed(actor, was, { bookId: input.bookId, link: input.bookId ? "ONE" : "NONE", ...(was.bookId === input.bookId ? {} : { payFinanceAccountId: null }) });
  },
});

// ═════════════ P37 บัญชีจ่ายเริ่มต้น ═════════════
const payAccount = defineHrOp({
  id: "payrollSettings.payAccount",
  method: "PUT",
  path: "/payroll/settings/pay-account",
  ...BASE,
  summary: "Choose the default money account salaries are paid from (an account of the linked book that is allowed for payments), or null to clear it. Used when a payment does not name an account. Shop owner only.",
  label: "ตั้งบัญชีจ่ายเงินเดือนเริ่มต้น",
  tool: { ...TOOL, name: "hr_payroll_settings_pay_account_update" },
  hr: {
    ...OWNER,
    target: WIDE,
    card: async (i, c) => {
      const a = await booksOf(c);
      const id = i.financeAccountId as string | null;
      if (id !== null && !a.payAccounts.some((x) => x.id === id)) refuse("PAY_ACCOUNT", H37_TEXT.payAccount);
      return [change("financeAccountId", "บัญชีเงินที่ใช้จ่ายเงินเดือน", accountName(a, a.payFinanceAccountId), accountName(a, id), id !== null && a.payFinanceAccountId ? [a.payFinanceAccountId, id] : undefined), info(`สมุดบัญชี: ${linkedTh(a)}`), info("ใช้กับการบันทึกจ่ายครั้งต่อไปที่ไม่ได้ระบุบัญชี")];
    },
    basis: bookBasis,
    doneTh: (d) => ((d as { payFinanceAccountId: string | null }).payFinanceAccountId ? "ตั้งบัญชีจ่ายเงินเดือนแล้ว" : "ล้างบัญชีจ่ายเงินเดือนเริ่มต้นแล้ว"),
  },
  input: z.object({ financeAccountId: ID.nullable().describe("Money account id of the linked book, null = clear.") }).strict(),
  async handler({ actor, input }) {
    const was = await stateOf(actor);
    saved(await setPayrollPayAccount(ctxOf(actor), await hrOpViewer(actor), { financeAccountId: input.financeAccountId }));
    return refreshed(actor, was, { payFinanceAccountId: input.financeAccountId });
  },
});

// ═════════════ P38 เปิด/ปิดการลงบัญชี ═════════════
const posting = defineHrOp({
  id: "payrollSettings.posting",
  method: "PUT",
  path: "/payroll/settings/posting",
  ...BASE,
  summary: "Switch posting of payroll to the linked accounting book on or off without removing the link. While off, approved runs are not posted, and they are not posted later when it is switched on. Shop owner only.",
  label: "เปิดหรือปิดการลงบัญชีเงินเดือน",
  tool: { ...TOOL, name: "hr_payroll_settings_posting_update" },
  hr: {
    ...OWNER,
    target: WIDE,
    card: async (i, c) => {
      const a = await booksOf(c);
      if (a.link !== "ONE" && a.link !== "OFF") refuse("NO_LINK", "ยังไม่มีสมุดบัญชีที่พร้อมลงเงินเดือน — เลือกสมุดบัญชีก่อน");
      const o = await openRuns(c);
      return [
        change("on", `ลงบัญชีเงินเดือนในสมุด ${bookTh(a, a.linkedBookId)}`, onOff(a.link === "ONE"), onOff(i.on)),
        info(i.on === true ? "รอบที่อนุมัติหลังจากนี้จะลงบัญชี · รอบที่อนุมัติระหว่างปิดไม่ถูกลงย้อนหลัง" : "รอบที่อนุมัติหลังจากนี้จะไม่ลงบัญชี"),
        ...(o.drafts.length ? [info(`รอบร่างที่ค้างอยู่ (งวด ${periods(o.drafts)}) ใช้ค่านี้ตอนอนุมัติ`)] : []),
      ];
    },
    basis: bookBasis,
    doneTh: (d) => ((d as { link: string }).link === "ONE" ? "เปิดการลงบัญชีเงินเดือนแล้ว" : "ปิดการลงบัญชีเงินเดือนแล้ว"),
  },
  input: z.object({ on: z.boolean().describe("true = post, false = do not post.") }).strict(),
  async handler({ actor, input }) {
    const was = await stateOf(actor);
    saved(await setPayrollPosting(ctxOf(actor), await hrOpViewer(actor), { on: input.on }));
    return refreshed(actor, was, { link: input.on ? "ONE" : "OFF" });
  },
});

// ═════════════ P39 กฎหักสาย/ขาด ═════════════
const minutesOf = (v: number): string => `${v} นาที`;
const yes = (v: unknown): string => (v === true ? "หัก" : "ไม่หัก");
const ATT_FIELDS: readonly Field[] = [
  ["enabled", "ใช้กฎหักสาย/ขาด", onOff],
  ["late", "มาสาย", yes],
  ["earlyOut", "ออกก่อนเวลา", yes],
  ["absent", "ขาดงาน", yes],
  ["freeMin", "นาทีที่ไม่หักต่อวัน", minutesOf],
  ["stepMin", "ปัดนาทีลงทีละ", minutesOf],
];
/** ปิดกฎ = ถอนรายการหักของกฎที่ยังรออนุมัติ — กี่รายการ */
const toWithdraw = async (c: HrTargetCtx, cur: AttendancePayPolicy, next: AttendancePayPolicy): Promise<number> =>
  cur.enabled && !next.enabled ? tenantDb(c.ctx).hrPayAdjustment.count({ where: { systemId: c.ctx.systemId, sourceType: { in: ["LATE_RULE", "ABSENT_RULE"] }, status: "PENDING", runId: null } }) : 0;
const attendancePay = defineHrOp({
  id: "payrollSettings.attendancePay",
  method: "PATCH",
  path: "/payroll/settings/attendance-pay",
  ...BASE,
  summary: "Change the shop's rule that turns late, early leave and absence minutes into pay deductions (pro rata only, no fines). Fields not sent stay as they are. Switching it off withdraws every deduction of the rule that still waits for approval. Shop owner only.",
  label: "แก้กฎหักสาย/ขาดงาน",
  tool: { ...TOOL, name: "hr_payroll_settings_attendance_pay_update" },
  hr: {
    ...OWNER,
    target: WIDE,
    card: async (i, c) => {
      const cur = await getAttendancePayPolicy(c.ctx);
      const next: AttendancePayPolicy = { ...cur, ...(i as Partial<AttendancePayPolicy>) };
      const waiting = await toWithdraw(c, cur, next);
      return [
        ...changeLines(c, ATT_FIELDS, cur),
        ...(cur.enabled && !next.enabled ? [info(`ปิดกฎ: รายการหักที่ยังรออนุมัติ ${waiting} รายการจะถูกถอนทันที · รายการที่อนุมัติแล้วคงอยู่`)] : []),
        ...(!cur.enabled && next.enabled ? [info("เปิดกฎ: มีผลตั้งแต่งวดปัจจุบันที่ยังไม่อนุมัติ · รายการหักเกิดเมื่อสั่งคำนวณ และต้องอนุมัติทีละรายการ")] : []),
        info("หักตามเวลาที่ไม่ได้ทำงานจริงเท่านั้น ไม่มีค่าปรับ (ม.76 พ.ร.บ.คุ้มครองแรงงาน) · รายการที่คำนวณไว้แล้วของงวดที่ยังไม่อนุมัติอาจต้องคำนวณใหม่"),
      ];
    },
    // จำนวนรายการที่จะถูกถอนอยู่บนการ์ด ⇒ ต้องอยู่ใน basis (NOTE 12)
    basis: async (c) => { const cur = await getAttendancePayPolicy(c.ctx); return { ...cur, waiting: await toWithdraw(c, cur, { ...cur, ...(c.input as Partial<AttendancePayPolicy>) }) }; },
    doneTh: (d) => `บันทึกกฎหักสาย/ขาดแล้ว: ${onOff((d as { enabled: boolean }).enabled)}อยู่`,
  },
  input: z
    .object({
      enabled: z.boolean().optional(),
      late: z.boolean().optional().describe("Deduct minutes late."),
      earlyOut: z.boolean().optional().describe("Deduct minutes left early."),
      absent: z.boolean().optional().describe("Deduct absent days."),
      freeMin: z.number().int().min(0).max(60).optional().describe("Minutes per day not deducted (0 to 60)."),
      stepMin: z.union([z.literal(1), z.literal(5), z.literal(10), z.literal(15)]).optional().describe("Round minutes down to this step."),
    })
    .strict()
    .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "ต้องส่งอย่างน้อย 1 ช่องที่ต้องการเปลี่ยน" }),
  async handler({ actor, input }) {
    const was = await getAttendancePayPolicy(ctxOf(actor));
    const r = await saveAttendancePayPolicy(ctxOf(actor), await hrOpViewer(actor), input);
    saved(r.ok ? r : { ok: false, code: r.reason === ATT_TEXT.policyNo ? "FORBIDDEN" : r.reason === ATT_TEXT.failed ? "FAILED" : "INVALID_INPUT", reason: r.reason });
    const now = await getAttendancePayPolicy(ctxOf(actor)).catch(() => ({ ...was, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) }) as AttendancePayPolicy); // บันทึกแล้ว อ่านซ้ำไม่ได้ ≠ ล้ม
    return serializeAttendancePay(now);
  },
});

export const PAYROLL_SETTINGS_WRITE_OPS: HrApiOp[] = [engine, book, payAccount, posting, attendancePay];
