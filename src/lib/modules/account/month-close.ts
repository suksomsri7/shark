// month-close.ts — ACC T7.4 เลขาปิดเดือน: เช็กลิสต์ปิดงวดแบบลำดับขั้น + ชุดข้อเสนอ (ledger/wo-notes/T7.4.md)
//
// 🔴 อ่านอย่างเดียว: ขั้นไหนต้องลงมือ = ข้อเสนอผ่านเครื่องมือเดิมของเลขา (`proposal`) — คนยืนยันทีละใบหรือทั้งชุด (T7.6 batch)
// 🔴 ปิดงวดโดยคนกดยืนยันเท่านั้น (ข้อเสนอ account_close_period = งานกลับไม่ได้ · สองชั้น) · ระบบไม่ยื่นแบบใด ๆ กับหน่วยงานรัฐ —
//    ตัวเลข ภ.พ.30/ภ.ง.ด. ในชุด = ร่างให้นักบัญชีของร้าน
// 🔴 ตัวตัดสิน "ปิดได้ไหม" ยังเป็น period-close.periodChecklist + gl.closePeriod (ที่นี่สะท้อน ไม่ตัดสินแทน)

import { tenantDb } from "@/lib/core/db";
import { periodChecklist, isPeriodKey } from "./period-close";
import { listReconcilableChannels, reconcileBlock } from "./reconcile";
import { previewDepreciation } from "./asset-v2";
import { listDeferrals } from "./deferral";
import { posUnpostedBills } from "./pos-link";
import { pp30 } from "./reports";
import { runAudit } from "./audit-checks";
import { getSettingsLite } from "./service";

export type StepState = "DONE" | "NEEDS_ACTION" | "BLOCKED" | "NOT_APPLICABLE";
export const STEP_STATE_TH: Record<StepState, string> = { DONE: "เรียบร้อย", NEEDS_ACTION: "ต้องทำ", BLOCKED: "ติดขั้นอื่น", NOT_APPLICABLE: "ไม่เกี่ยว" };

export type CloseProposal = { tool: string; args: Record<string, unknown>; title: string };

export type CloseStep = {
  key: "BANK_RECON" | "AUDIT" | "DEPRECIATION" | "DEFERRED_REVENUE" | "RECURRING" | "POS" | "POSTINGS" | "ADJUSTMENTS" | "FX_REVALUE" | "PP30" | "PND" | "SIGNOFF" | "PERIOD_LOCK";
  /** ลำดับขั้น — ขั้นของเลน 2 (FX_REVALUE 7.5 · SIGNOFF 9.5) แทรกเฉพาะสมุดที่ใช้ (มีรายการสกุลต่างประเทศ / มีนักบัญชี) · หน้าจอแสดงเลขตามตำแหน่ง */
  order: number;
  titleTh: string;
  state: StepState;
  stateTh: string;
  /** ทำไม (ไทย) — ไม่เกี่ยว/ติดขั้นไหน/เหลืออะไร */
  whyTh: string;
  blockedBy: string[];
  numbers: Record<string, number>;
  /** ข้อเสนอที่จะทำขั้นนี้ (ว่าง = คนทำบนหน้าจอ / ไม่ต้องทำ) */
  proposals: CloseProposal[];
  href: string | null;
};

export type MonthClose = {
  periodKey: string;
  periodStatus: "OPEN" | "CLOSED";
  steps: CloseStep[];
  summary: { done: number; needsAction: number; blocked: number; notApplicable: number; proposals: number };
  draftNoticeTh: string;
};

export const DRAFT_NOTICE_TH = "ชุดนี้เป็นร่างให้เจ้าของร้าน/นักบัญชีตรวจและอนุมัติ — ระบบไม่ได้ยื่นแบบใด ๆ กับกรมสรรพากรหรือหน่วยงานอื่น · ตัวเลข ภ.พ.30 และ ภ.ง.ด. เป็นร่างให้นักบัญชีของร้านตรวจก่อนยื่นเอง";

const baht = (s: number) => `${(s / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท`;
const monthStart = (pk: string) => new Date(`${pk}-01T00:00:00+07:00`);
const monthEndExcl = (pk: string) => {
  const [y, m] = pk.split("-").map(Number) as [number, number];
  return new Date(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01T00:00:00+07:00`);
};

function step(key: CloseStep["key"], order: number, titleTh: string, state: StepState, whyTh: string, extra: Partial<Pick<CloseStep, "blockedBy" | "numbers" | "proposals" | "href">> = {}): CloseStep {
  return { key, order, titleTh, state, stateTh: STEP_STATE_TH[state], whyTh, blockedBy: extra.blockedBy ?? [], numbers: extra.numbers ?? {}, proposals: extra.proposals ?? [], href: extra.href ?? null };
}

/** สถานะปิดเดือนของงวดหนึ่ง (ทุกขั้น + ตัวเลข + ข้อเสนอที่จะทำ) — อ่านอย่างเดียว · เรียกซ้ำได้ผลเดิมถ้าสมุดไม่เปลี่ยน */
export async function monthCloseStatus(ctx: { tenantId: string; systemId: string }, periodKey: string, opts: { base?: string } = {}): Promise<MonthClose> {
  if (!isPeriodKey(periodKey)) throw new Error("รูปแบบงวดไม่ถูกต้อง (ต้องเป็น YYYY-MM)");
  const base = opts.base ?? null;
  const db = tenantDb(ctx);
  const from = monthStart(periodKey);
  const toExcl = monthEndExcl(periodKey);
  const lastMoment = new Date(toExcl.getTime() - 1);
  const period = await db.accountPeriod.findFirst({ where: { periodKey }, select: { status: true } });
  const closed = period?.status === "CLOSED";
  const steps: CloseStep[] = [];

  // 1) กระทบยอดธนาคาร (ต่อช่องทาง)
  {
    const channels = await listReconcilableChannels(ctx);
    if (channels.length === 0) steps.push(step("BANK_RECON", 1, "กระทบยอดธนาคาร", "NOT_APPLICABLE", "สมุดนี้ไม่มีบัญชีธนาคาร/กระเป๋าเงินที่ต้องกระทบยอด"));
    else {
      const blocks = await Promise.all(channels.map(async (c) => ({ c, b: await reconcileBlock(ctx, c.id, periodKey) })));
      const confirmed = blocks.filter((x) => x.b?.confirmed).length;
      const notImported = blocks.filter((x) => !x.b || x.b.statementBalanceSatang == null).length;
      const readyToConfirm = blocks.filter((x) => x.b && x.b.statementBalanceSatang != null && !x.b.confirmed && x.b.pendingCount === 0 && x.b.differenceSatang === 0);
      const pending = blocks.reduce((s, x) => s + (x.b?.pendingCount ?? 0), 0);
      const state: StepState = confirmed === channels.length ? "DONE" : "NEEDS_ACTION";
      steps.push(
        step("BANK_RECON", 1, "กระทบยอดธนาคาร", state, state === "DONE" ? `ยืนยันครบ ${confirmed}/${channels.length} ช่องทาง` : `ยืนยันแล้ว ${confirmed}/${channels.length} · ยังไม่นำเข้า statement ${notImported} · รายการยังไม่จับคู่ ${pending}`, {
          numbers: { channels: channels.length, confirmed, notImported, pendingLines: pending },
          proposals: readyToConfirm.map((x) => ({ tool: "account_confirm_reconciliation", args: { period: periodKey, financeAccountId: x.c.id }, title: `ยืนยันกระทบยอด ${x.c.name} เดือน ${periodKey}` })),
          href: base ? `${base}/finance/reconcile` : null,
        }),
      );
    }
  }

  // 2) ข้อค้นพบสำคัญจากการตรวจสมุด
  {
    const a = await runAudit(ctx, { asOf: lastMoment, minSeverity: "HIGH" });
    steps.push(step("AUDIT", 2, "ตรวจสมุด (ข้อค้นพบสำคัญมาก)", a.totals.high === 0 ? "DONE" : "NEEDS_ACTION", a.totals.high === 0 ? "ไม่มีข้อค้นพบระดับสำคัญมาก" : `มีข้อค้นพบสำคัญมาก ${a.totals.high} ข้อ — ดูและแก้ที่หน้าตรวจสมุด`, { numbers: { high: a.totals.high, checks: a.totals.checksRun }, href: base ? `${base}/audit` : null }));
  }

  // 3) ค่าเสื่อมราคา
  {
    const p = await previewDepreciation(ctx, periodKey);
    if (p.rows.length === 0) steps.push(step("DEPRECIATION", 3, "คิดค่าเสื่อมราคา", "NOT_APPLICABLE", "ไม่มีสินทรัพย์ที่ต้องคิดค่าเสื่อม"));
    else if (p.postableCount === 0) steps.push(step("DEPRECIATION", 3, "คิดค่าเสื่อมราคา", "DONE", `ลงค่าเสื่อมของงวดแล้ว ${p.alreadyPostedCount} รายการ`, { numbers: { posted: p.alreadyPostedCount } }));
    else steps.push(step("DEPRECIATION", 3, "คิดค่าเสื่อมราคา", "NEEDS_ACTION", `ยังไม่ลง ${p.postableCount} รายการ รวม ${baht(p.totalAmount)}`, { numbers: { postable: p.postableCount, amountSatang: p.totalAmount }, proposals: [{ tool: "account_run_depreciation", args: { period: periodKey }, title: `ลงค่าเสื่อมราคาเดือน ${periodKey} (${baht(p.totalAmount)})` }], href: base ? `${base}/assets` : null }));
  }

  // 4) รับรู้รายได้รับล่วงหน้า
  {
    const ds = (await listDeferrals(ctx)).filter((d) => d.status === "ACTIVE" || d.schedule.some((s) => s.month <= periodKey && s.posted));
    const due = ds.filter((d) => d.status === "ACTIVE").flatMap((d) => d.schedule.filter((s) => s.month <= periodKey && !s.posted));
    if (ds.length === 0) steps.push(step("DEFERRED_REVENUE", 4, "รับรู้รายได้รับล่วงหน้า", "NOT_APPLICABLE", "ไม่มีรายการรายได้รับล่วงหน้า"));
    else if (due.length === 0) steps.push(step("DEFERRED_REVENUE", 4, "รับรู้รายได้รับล่วงหน้า", "DONE", "รับรู้ถึงเดือนนี้ครบแล้ว"));
    else {
      const amt = due.reduce((s, x) => s + x.amountSatang, 0);
      steps.push(step("DEFERRED_REVENUE", 4, "รับรู้รายได้รับล่วงหน้า", "NEEDS_ACTION", `ยังไม่รับรู้ ${due.length} งวด รวม ${baht(amt)}`, { numbers: { dueMonths: due.length, amountSatang: amt }, proposals: [{ tool: "account_recognize_deferrals", args: { upTo: periodKey }, title: `รับรู้รายได้รับล่วงหน้าถึงเดือน ${periodKey} (${baht(amt)})` }], href: base ? `${base}/reports/deferrals` : null }));
    }
  }

  // 5) เอกสารประจำ (ที่ถึงกำหนดในงวดแต่ยังไม่ออก)
  {
    const rules = await db.accountRecurringRule.findMany({ where: { active: true }, select: { id: true, name: true, nextRunAt: true, startDate: true } });
    const due = rules.filter((r) => r.nextRunAt < toExcl && r.startDate < toExcl);
    if (rules.length === 0) steps.push(step("RECURRING", 5, "เอกสารประจำ", "NOT_APPLICABLE", "ไม่มีเอกสารประจำ"));
    else if (due.length === 0) steps.push(step("RECURRING", 5, "เอกสารประจำ", "DONE", "เอกสารประจำของงวดออกครบแล้ว"));
    else steps.push(step("RECURRING", 5, "เอกสารประจำ", "NEEDS_ACTION", `ถึงกำหนดแต่ยังไม่ออก ${due.length} รายการ`, { numbers: { due: due.length }, proposals: due.map((r) => ({ tool: "account_run_recurring_now", args: { recurringId: r.id }, title: `ออกเอกสารประจำ "${r.name}"` })), href: base ? `${base}/recurring` : null }));
  }

  // 6) บิล POS ที่ยังไม่ลงบัญชี
  {
    const link = await db.accountSystemLink.count({ where: { linkedKind: "POS" } });
    if (link === 0) steps.push(step("POS", 6, "บิลขายหน้าร้าน (POS) ลงบัญชีครบ", "NOT_APPLICABLE", "สมุดนี้ไม่ได้เชื่อมกับ POS"));
    else {
      const r = await posUnpostedBills(ctx, { from, to: lastMoment }, lastMoment);
      steps.push(step("POS", 6, "บิลขายหน้าร้าน (POS) ลงบัญชีครบ", r.count === 0 ? "DONE" : "NEEDS_ACTION", r.count === 0 ? "บิลของเดือนลงบัญชีครบ" : `ยังไม่ลงบัญชี ${r.count} บิล รวม ${baht(r.totalSatang)} — ตรวจการเชื่อม POS`, { numbers: { unposted: r.count, amountSatang: r.totalSatang }, href: base ? `${base}/reports/pos-link` : null }));
    }
  }

  // 7) รายการปรับปรุง (บัญชีพัก · ธงต้องตรวจ · JV มือที่ยังไม่อนุมัติ)
  const checklist = await periodChecklist(ctx, periodKey);

  // 6.5) audit 1214 B2 (R3 กลาง 9) ▸ รายการลงบัญชีจากระบบอื่นที่ค้าง/ล้ม (ข้อบังคับ POSTINGS ของเช็กลิสต์ปิดงวด — ที่นี่สะท้อน ไม่ตัดสินแทน) ◂
  {
    //   แสดงเฉพาะสมุดที่เชื่อมระบบอื่นอยู่ หรือมีรายการค้างจริง (แบบเดียวกับขั้น FX ที่แทรกเฉพาะสมุดที่ใช้)
    const it = checklist.items.find((i) => i.key === "POSTINGS");
    const linked = it && it.state === "PASS" ? await db.accountSystemLink.count({ where: { archivedAt: null } }) : 1;
    if (it && linked > 0)
      steps.push(
        step("POSTINGS", 6.5, "รายการจากระบบอื่นลงบัญชีครบ", it.state === "PASS" ? "DONE" : "NEEDS_ACTION", it.detail, {
          numbers: { stuckPostings: it.state === "PASS" ? 0 : Number(it.detail.match(/ยังค้าง (\d+)/)?.[1] ?? 1) },
          href: base ? `${base}/reports/postings` : null,
        }),
      );
  }
  {
    const unapproved = await db.accountJournalEntry.findMany({ where: { source: "MANUAL", OR: [{ refType: null }, { refType: "AccountManualJV" }], status: "POSTED", approvedAt: null, reversalOfId: null, periodKey }, select: { id: true, docNo: true }, orderBy: { docNo: "asc" }, take: 50 });
    const suspense = checklist.items.find((i) => i.key === "SUSPENSE");
    const review = checklist.items.find((i) => i.key === "NEEDS_REVIEW");
    const hard = [suspense, review].filter((i) => i && i.state !== "PASS");
    const state: StepState = hard.length === 0 && unapproved.length === 0 ? "DONE" : "NEEDS_ACTION";
    steps.push(
      step("ADJUSTMENTS", 7, "รายการปรับปรุงสิ้นเดือน", state, state === "DONE" ? "บัญชีพักเป็นศูนย์ · ไม่มีธงต้องตรวจ · JV มืออนุมัติครบ" : [...hard.map((i) => `${i!.label}: ${i!.detail}`), ...(unapproved.length ? [`JV มือยังไม่อนุมัติ ${unapproved.length} ใบ`] : [])].join(" · "), {
        numbers: { unapprovedJv: unapproved.length, suspenseOpen: suspense?.state === "PASS" ? 0 : 1, flagged: review?.state === "PASS" ? 0 : 1 },
        proposals: unapproved.map((e) => ({ tool: "account_approve_journal", args: { journalId: e.id }, title: `อนุมัติ ${e.docNo}` })),
        href: base ? `${base}/journal` : null,
      }),
    );
  }

  // 7.5) ACC merge (เลน 2 T6.5) ▸ ปรับมูลค่ายอดค้างสกุลต่างประเทศสิ้นงวด — เฉพาะสมุดที่มียอดค้างสกุลต่างประเทศ ณ สิ้นเดือน ◂
  //   อัตราปิดต้องมาจากคน (ธนาคาร/ธปท. ณ วันสิ้นงวด) ⇒ ไม่มีข้อเสนออัตโนมัติ · ทำที่หน้า รายงาน › สกุลต่างประเทศ (account_fx_revalue = ข้อเสนอ)
  {
    const { fxOpenItems } = await import("./fx");
    const lastYmd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(lastMoment);
    const open = await fxOpenItems(ctx, lastYmd).catch(() => null);
    if (open && open.items.length > 0) {
      const posted = await db.accountJournalEntry.findFirst({ where: { refType: "FxRevaluation", refId: lastYmd, status: "POSTED", reversalOfId: null }, select: { id: true, docNo: true } });
      const ccy = [...new Set(open.items.map((i) => i.currency))];
      steps.push(
        posted
          ? step("FX_REVALUE", 7.5, "ปรับมูลค่ารายการสกุลต่างประเทศสิ้นงวด", "DONE", `บันทึกปรับมูลค่า ณ ${lastYmd} แล้ว (${posted.docNo})`, { numbers: { openItems: open.items.length } })
          : step("FX_REVALUE", 7.5, "ปรับมูลค่ารายการสกุลต่างประเทศสิ้นงวด", "NEEDS_ACTION", `ยอดค้างสกุลต่างประเทศ ${open.items.length} ใบ (${ccy.join(", ")}) — ใส่อัตราปิด ณ ${lastYmd} ที่หน้ารายงานสกุลต่างประเทศ แล้วให้เลขาเสนอบันทึกปรับมูลค่า (ไม่บังคับปิดงวด)`, { numbers: { openItems: open.items.length }, href: base ? `${base}/reports/fx?asOf=${lastYmd}` : null }),
      );
    }
  }

  // 8) ภ.พ.30 (ร่างให้นักบัญชี)
  {
    const st = await getSettingsLite(ctx.tenantId, ctx.systemId);
    if (!st.vatRegistered) steps.push(step("PP30", 8, "เตรียม ภ.พ.30", "NOT_APPLICABLE", "สมุดนี้ไม่ได้จดทะเบียนภาษีมูลค่าเพิ่ม"));
    else {
      const r = await pp30(ctx, periodKey);
      const filed = await db.accountVatFiling.findFirst({ where: { periodKey, unmarkedAt: null }, select: { filedAt: true } });
      const numbers = { outputVatSatang: r.output.total, inputVatSatang: r.input.total, carryForwardSatang: r.carryForward, netPayableSatang: r.netPayable };
      steps.push(
        filed
          ? step("PP30", 8, "เตรียม ภ.พ.30", "DONE", "ทำเครื่องหมายว่าร้านยื่นแล้ว", { numbers })
          : step("PP30", 8, "เตรียม ภ.พ.30", "NEEDS_ACTION", `ร่างให้นักบัญชี: ภาษีขาย ${baht(r.output.total)} · ภาษีซื้อ ${baht(r.input.total)} · ${r.netPayable >= 0 ? `ต้องชำระ ${baht(r.netPayable)}` : `ชำระเกิน ${baht(-r.netPayable)}`} — ร้าน/นักบัญชียื่นที่กรมสรรพากรเอง แล้วทำเครื่องหมายว่ายื่นแล้ว`, { numbers, href: base ? `${base}/reports/pp30?period=${periodKey}` : null }),
      );
    }
  }

  // 9) ภ.ง.ด.3/53 + 50 ทวิ ที่ค้าง
  {
    const pays = await db.accountDocumentPayment.findMany({ where: { whtAmountSatang: { gt: 0 }, voidedAt: null, paidAt: { gte: from, lt: toExcl }, document: { docType: { in: ["EXPENSE", "PURCHASE", "ASSET_PURCHASE", "PURCHASE_TAX_INVOICE", "DEPOSIT_PAYMENT", "COMBINED_PAYMENT"] } } }, select: { id: true, whtAmountSatang: true, whtCertDocId: true, whtChannel: true, whtIncomeType: true, whtRateBp: true, document: { select: { contact: { select: { name: true } } } } } });
    const normal = pays.filter((p) => !p.whtChannel || p.whtChannel === "NORMAL");
    const missing = normal.filter((p) => !p.whtCertDocId);
    const filed = await db.accountWhtFiling.count({ where: { periodKey, unmarkedAt: null } });
    const total = pays.reduce((s, p) => s + p.whtAmountSatang, 0);
    if (pays.length === 0) steps.push(step("PND", 9, "ภ.ง.ด.3/53 และ 50 ทวิ", "NOT_APPLICABLE", "เดือนนี้ไม่มีการจ่ายที่หักภาษี ณ ที่จ่าย"));
    else if (missing.length > 0)
      steps.push(step("PND", 9, "ภ.ง.ด.3/53 และ 50 ทวิ", "NEEDS_ACTION", `ยังไม่ออก 50 ทวิ ${missing.length} รายการ — ออกก่อนแล้วจึงเตรียม ภ.ง.ด.`, { numbers: { payments: pays.length, missingCerts: missing.length, whtSatang: total }, proposals: missing.map((p) => ({ tool: "account_issue_wht_cert", args: { paymentId: p.id, whtIncomeType: p.whtIncomeType ?? "M40_8", ...(p.whtRateBp ? { whtRateBp: p.whtRateBp } : {}) }, title: `ออก 50 ทวิ ให้ ${p.document.contact?.name ?? "ผู้รับเงิน"} (${baht(p.whtAmountSatang)})` })), href: base ? `${base}/wht` : null }));
    else if (filed > 0) steps.push(step("PND", 9, "ภ.ง.ด.3/53 และ 50 ทวิ", "DONE", "ออก 50 ทวิ ครบและทำเครื่องหมายว่ายื่นแล้ว", { numbers: { payments: pays.length, whtSatang: total } }));
    else steps.push(step("PND", 9, "ภ.ง.ด.3/53 และ 50 ทวิ", "NEEDS_ACTION", `50 ทวิ ครบ · ร่าง ภ.ง.ด. ให้นักบัญชี: ภาษีที่หัก ${baht(total)} — ร้าน/นักบัญชียื่นเอง แล้วทำเครื่องหมายว่ายื่นแล้ว`, { numbers: { payments: pays.length, whtSatang: total }, href: base ? `${base}/wht` : null }));
  }

  // 9.5) ACC merge (เลน 2 T6.4) ▸ นักบัญชี/เจ้าของลงนามงวด — เฉพาะสมุดที่มีนักบัญชี (เคยเชิญ หรือมีการลงนามของงวดนี้) · ไม่บังคับปิดงวด ◂
  {
    const [invites, signs] = await Promise.all([
      db.accountAccountantInvite.count({ where: { revokedAt: null } }),
      db.accountPeriodSignoff.findMany({ where: { periodKey, revokedAt: null }, select: { role: true } }),
    ]);
    if (invites > 0 || signs.length > 0) {
      const acct = signs.some((x) => x.role === "ACCOUNTANT");
      const own = signs.some((x) => x.role === "OWNER");
      steps.push(
        acct && own
          ? step("SIGNOFF", 9.5, "นักบัญชีและเจ้าของลงนามงวด", "DONE", "นักบัญชีและเจ้าของลงนามงวดนี้แล้ว")
          : step("SIGNOFF", 9.5, "นักบัญชีและเจ้าของลงนามงวด", "NEEDS_ACTION", acct ? "นักบัญชีลงนามแล้ว — รอเจ้าของลงนาม" : "รอนักบัญชีตรวจและลงนามงวด (หน้าพื้นที่นักบัญชี)", { numbers: { accountantSigned: acct ? 1 : 0, ownerSigned: own ? 1 : 0 }, href: base ? `${base}/accountant?period=${periodKey}` : null }),
      );
    }
  }

  // 10) ปิดงวด (คนกดยืนยันเท่านั้น · สองชั้น)
  {
    const blocking = checklist.items.filter((i) => i.blocking && i.state !== "PASS");
    const open = steps.filter((s) => s.state === "NEEDS_ACTION").map((s) => s.titleTh);
    if (closed) steps.push(step("PERIOD_LOCK", 10, "ปิดงวด", "DONE", "งวดนี้ปิดแล้ว"));
    else if (blocking.length > 0) steps.push(step("PERIOD_LOCK", 10, "ปิดงวด", "BLOCKED", `ปิดไม่ได้จนกว่า: ${blocking.map((i) => `${i.label} (${i.detail})`).join(" · ")}`, { blockedBy: [...new Set(blocking.map((i) => (i.key === "POSTINGS" ? "POSTINGS" : "ADJUSTMENTS")))] }));
    else
      steps.push(
        step("PERIOD_LOCK", 10, "ปิดงวด", "NEEDS_ACTION", open.length ? `ปิดได้ — แต่ยังมีขั้นที่ควรทำก่อน: ${open.join(" · ")} (ข้อเสนอในชุดเรียงให้ทำก่อนปิด)` : "ทุกขั้นเรียบร้อย — ปิดงวดได้", {
          proposals: [{ tool: "account_close_period", args: { periodKey }, title: `ปิดงวด ${periodKey}` }],
          href: base ? `${base}/periods?p=${periodKey}` : null,
        }),
      );
  }

  return {
    periodKey,
    periodStatus: closed ? "CLOSED" : "OPEN",
    steps,
    summary: {
      done: steps.filter((s) => s.state === "DONE").length,
      needsAction: steps.filter((s) => s.state === "NEEDS_ACTION").length,
      blocked: steps.filter((s) => s.state === "BLOCKED").length,
      notApplicable: steps.filter((s) => s.state === "NOT_APPLICABLE").length,
      proposals: steps.reduce((n, s) => n + s.proposals.length, 0),
    },
    draftNoticeTh: DRAFT_NOTICE_TH,
  };
}

/** ชุดข้อเสนอปิดเดือน (ตามลำดับขั้น · ปิดงวดอยู่ท้ายสุด) — รูป `tool.batch` ของ T7.6 */
export function monthClosePack(mc: MonthClose): { batchTitle: string; proposals: CloseProposal[]; draftNoticeTh: string } {
  return { batchTitle: `ปิดเดือน ${mc.periodKey}`, proposals: [...mc.steps].sort((a, b) => a.order - b.order).flatMap((s) => s.proposals), draftNoticeTh: mc.draftNoticeTh };
}
