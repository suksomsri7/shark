// ACC T6.13 ▸ ส่งออกงบตามผังสำหรับกรอก DBD e-Filing — ตัวโหลดจากสมุด (ส่วนคำนวณล้วนอยู่ dbd-export-shared.ts) · design note ledger/wo-notes/T6.13.md
//   งวด: งบฐานะ ณ สิ้นเดือน `asOf` · งบกำไรขาดทุน ต้นปีบัญชี → `asOf` · งวดก่อน = ช่วงเดียวกันของปีบัญชีก่อน (T5.8)
//   ไม่สร้าง XBRL · ไม่ยื่น · ระบบไม่ส่งอะไรออกไปที่ DBD
import { resolveBookSettings, setSettings, type SettingsActor } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS, DBD_MAP_ROW_SCHEMA } from "@/lib/core/settings/defs/account";
import { legalWarning, type LegalWarning } from "@/lib/core/settings/legal/warnings";
import { balanceSheet, fiscalYearStartKey, profitLoss, type GlCtx } from "./reports";
import { equityStatement } from "./equity-statement";
import { fiscalYearEndMonth, getPolicy } from "./policy";
import { loadBookLegal } from "./legal-values";
import { statementDraft } from "./fiscal-rules";
import { buildDbdExport, dbdSheets, defaultDbdMapping, itemLineKeys, VIRTUAL_RE_CODE, type DbdAcct, type DbdExport, type DbdForm, type DbdMapRow, type DbdPeriodInput, type DbdSheet } from "./dbd-export-shared";

function rowsOf(raw: unknown): DbdMapRow[] {
  return Array.isArray(raw) ? raw.map((x) => DBD_MAP_ROW_SCHEMA.safeParse(x)).filter((p) => p.success).map((p) => p.data as DbdMapRow) : [];
}

export async function loadDbdMapping(ctx: GlCtx): Promise<DbdMapRow[]> {
  const r = await resolveBookSettings({ tenantId: ctx.tenantId }, [ACCOUNT_SETTING_KEYS.dbdLineMapping], ctx.systemId);
  return rowsOf(r[ACCOUNT_SETTING_KEYS.dbdLineMapping]?.value);
}

/** บันทึกแถวจับคู่ของร้าน (ทั้งรายการ — แทนของเดิม) · บรรทัดต้องมีในแบบนั้น · ช่วงต้อง from ≤ to · ห้ามแถวซ้ำ */
export async function saveDbdMapping(actor: SettingsActor, ctx: GlCtx, list: unknown[]): Promise<{ ok: true; rows: DbdMapRow[] } | { ok: false; reason: string }> {
  const parsed = list.map((x) => DBD_MAP_ROW_SCHEMA.safeParse(x));
  const bad = parsed.findIndex((p) => !p.success);
  if (bad >= 0) return { ok: false, reason: `แถวที่ ${bad + 1}: ${parsed[bad]!.error!.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง"}` };
  const rows = parsed.map((p) => p.data as DbdMapRow);
  for (const [i, r] of rows.entries()) {
    if (!itemLineKeys(r.form).includes(r.line)) return { ok: false, reason: `แถวที่ ${i + 1}: ไม่มีบรรทัด ${r.line} ในแบบ ${r.form}` };
    if (r.to !== null && r.to < r.from) return { ok: false, reason: `แถวที่ ${i + 1}: รหัสสิ้นสุดน้อยกว่ารหัสเริ่ม` };
  }
  const keys = rows.map((r) => `${r.form}|${r.from}|${r.to ?? ""}`);
  if (new Set(keys).size !== keys.length) return { ok: false, reason: "มีแถวช่วงรหัสเดียวกันซ้ำในแบบเดียวกัน" };
  const res = await setSettings(actor, { tenantId: ctx.tenantId }, [{ key: ACCOUNT_SETTING_KEYS.dbdLineMapping, scope: "ACCOUNT_BOOK", scopeId: ctx.systemId, value: rows }]);
  if (!res.ok) return { ok: false, reason: "บันทึกไม่สำเร็จ" };
  return { ok: true, rows: await loadDbdMapping(ctx) };
}

const shiftKey = (key: string, n: number) => {
  const [y, m] = key.split("-").map(Number);
  const i = y! * 12 + (m! - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};

async function period(ctx: GlCtx, asOf: string, fyEnd: number): Promise<DbdPeriodInput> {
  const from = fiscalYearStartKey(asOf, fyEnd);
  const [bs, pl] = await Promise.all([balanceSheet(ctx, asOf, { fiscalYearEndMonth: fyEnd }), profitLoss(ctx, from, asOf)]);
  const bsAcc: DbdAcct[] = [
    ...bs.assets.rows.map((r) => ({ code: r.code, name: r.name, type: "ASSET" as const, amount: r.amount })),
    ...bs.liabilities.rows.map((r) => ({ code: r.code, name: r.name, type: "LIABILITY" as const, amount: r.amount })),
    ...bs.equity.rows.map((r) => ({ code: r.code, name: r.name, type: "EQUITY" as const, amount: r.amount })),
  ];
  const re = bs.retainedEarnings + bs.currentPeriodProfit;
  if (re !== 0) bsAcc.push({ code: VIRTUAL_RE_CODE, name: "กำไร (ขาดทุน) สะสม + กำไรปีนี้ (คำนวณจากสมุด)", type: "VIRTUAL", amount: re });
  const plAcc: DbdAcct[] = [
    ...pl.income.rows.map((r) => ({ code: r.code, name: r.name, type: "INCOME" as const, amount: r.amount })),
    ...pl.cogs.rows.map((r) => ({ code: r.code, name: r.name, type: "COGS" as const, amount: r.amount })),
    ...pl.expense.rows.map((r) => ({ code: r.code, name: r.name, type: "EXPENSE" as const, amount: r.amount })),
  ];
  return {
    label: `${from} ถึง ${asOf}`,
    bs: bsAcc,
    pl: plAcc,
    tb: { assets: bs.assets.total, liabilities: bs.liabilities.total, equity: bs.totalEquity, netProfit: pl.netProfit, balanced: bs.balanced, currentPeriodProfit: bs.currentPeriodProfit },
  };
}

export type DbdExportResult = DbdExport & {
  asOf: string;
  entityKind: string;
  formChosen: "ENTITY" | "REQUEST" | "DEFAULT";
  equity: { reconciled: boolean; profitMatches: boolean; closing: number; headers: string[]; rows: (string | number)[][] } | null;
  shopRows: DbdMapRow[];
  defaultRows: DbdMapRow[];
  draft: true;
  draftLabelTh: string;
  warnings: LegalWarning[];
};

/** แบบตามประเภทผู้ประกอบการ: บริษัทจำกัด = แบบ 2 · ห้างหุ้นส่วนจดทะเบียน = แบบ 1 · อื่น ๆ = ตามที่ขอ (ไม่ขอ = แบบ 2) */
export function formFor(entityKind: string, requested?: DbdForm | null): { form: DbdForm; chosen: DbdExportResult["formChosen"] } {
  if (requested) return { form: requested, chosen: "REQUEST" };
  if (entityKind === "COMPANY") return { form: "2", chosen: "ENTITY" };
  if (entityKind === "JURISTIC_PARTNERSHIP") return { form: "1", chosen: "ENTITY" };
  return { form: "2", chosen: "DEFAULT" };
}

export async function dbdExport(ctx: GlCtx, asOf: string, opts: { form?: DbdForm | null; compare?: boolean } = {}): Promise<DbdExportResult> {
  const [policy, legal, shopRows] = await Promise.all([getPolicy(ctx), loadBookLegal(ctx), loadDbdMapping(ctx)]);
  const fyEnd = fiscalYearEndMonth(policy.fiscalYearStartMonth);
  const { form, chosen } = formFor(legal.entityKind, opts.form);
  const compare = opts.compare !== false;
  const [cur, pri, eqs] = await Promise.all([
    period(ctx, asOf, fyEnd),
    compare ? period(ctx, shiftKey(asOf, -12), fyEnd) : Promise.resolve(null),
    equityStatement(ctx, asOf, { fiscalYearStartMonth: policy.fiscalYearStartMonth, compare }),
  ]);
  const x = buildDbdExport({ form, shopRows, current: cur, prior: pri });
  // งบการเปลี่ยนแปลงส่วนของเจ้าของ (รูปแบบ SHARK · T5.8) — ตรวจ: ปลายงวด = ส่วนของเจ้าของในงบฐานะ · กำไรของงวด = กำไรสุทธิในงบกำไรขาดทุน
  const profitOf = (b: typeof eqs.current) => b.rows.filter((r) => r.kind === "PROFIT").reduce((s, r) => s + r.total, 0);
  const eqCols = eqs.columns;
  const headers = ["งวด", "รายการ", ...eqCols.map((c) => (c.code ? `${c.code} ${c.name}` : c.name)), "รวม (บาท)"];
  const rows: (string | number)[][] = [];
  for (const b of [eqs.prior, eqs.current]) if (b) for (const r of b.rows) rows.push([b.label, r.label, ...eqCols.map((c) => (r.amounts[c.key] ?? 0) / 100), r.total / 100]);
  const profitMatches = profitOf(eqs.current) === cur.tb.netProfit && (!eqs.prior || !pri || profitOf(eqs.prior) === pri.tb.netProfit);
  const reconciled = eqs.current.reconciled && (!eqs.prior || eqs.prior.reconciled);
  x.checks.push(
    { id: "C.EQ", labelTh: `${cur.label}: ยอดปลายงวดของงบการเปลี่ยนแปลงส่วนของเจ้าของ = ส่วนของเจ้าของในงบฐานะ`, expected: eqs.current.bsTotalEquity, actual: eqs.current.closingTotal, ok: eqs.current.reconciled },
    { id: "C.EQNP", labelTh: `${cur.label}: กำไรของงวดในงบการเปลี่ยนแปลงส่วนของเจ้าของ = กำไรสุทธิในงบกำไรขาดทุน`, expected: cur.tb.netProfit, actual: profitOf(eqs.current), ok: profitOf(eqs.current) === cur.tb.netProfit },
  );
  if (eqs.prior && pri) {
    x.checks.push(
      { id: "P.EQ", labelTh: `${pri.label}: ยอดปลายงวดของงบการเปลี่ยนแปลงส่วนของเจ้าของ = ส่วนของเจ้าของในงบฐานะ`, expected: eqs.prior.bsTotalEquity, actual: eqs.prior.closingTotal, ok: eqs.prior.reconciled },
      { id: "P.EQNP", labelTh: `${pri.label}: กำไรของงวดในงบการเปลี่ยนแปลงส่วนของเจ้าของ = กำไรสุทธิในงบกำไรขาดทุน`, expected: pri.tb.netProfit, actual: profitOf(eqs.prior), ok: profitOf(eqs.prior) === pri.tb.netProfit },
    );
  }
  x.ok = x.checks.every((c) => c.ok);
  const d = statementDraft();
  const warnings: LegalWarning[] = [legalWarning("DBD_EXPORT_NOT_FILING", { form: x.formLabelTh }), d.warning];
  if (chosen !== "ENTITY") warnings.push(legalWarning("DBD_EXPORT_ENTITY_UNCONFIRMED", { form: x.formLabelTh }));
  return {
    ...x,
    asOf,
    entityKind: legal.entityKind,
    formChosen: chosen,
    equity: { reconciled, profitMatches, closing: eqs.current.closingTotal, headers, rows },
    shopRows,
    defaultRows: defaultDbdMapping(form),
    draft: true,
    draftLabelTh: d.labelTh,
    warnings,
  };
}

export function dbdExportSheets(r: DbdExportResult): DbdSheet[] {
  return dbdSheets(r, r.draftLabelTh, r.equity ? { headers: r.equity.headers, rows: r.equity.rows } : null);
}
