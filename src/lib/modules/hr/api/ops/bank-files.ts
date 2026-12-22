// ops/bank-files.ts — ไฟล์โอนเงินเดือน (ใบ HRAPI-9 · B2–B5): บัญชีต้นทาง · ชุดคอลัมน์ · สร้างไฟล์ — เสนอให้คนยืนยันเท่านั้น (tier 3) · ดาวน์โหลดอยู่ที่ files-download.ts
//   บริการ bank-files/service.ts อ่าน Membership จริงและตัดสินสิทธิ์/สถานะเอง · ที่นี่เพิ่มสิ่งที่หน้าจอบังคับไว้ใน action: ติ๊กรับทราบ "ยังไม่ทดสอบกับธนาคารจริง"
//   🔴 เลขบัญชีต้นทางขึ้นการ์ดของเจ้าของร้านเท่านั้น (เป็นค่าที่กำลังแก้) — ไม่อยู่ใน label (ข้อความที่คืนคีย์) คำตอบ ผลหลังทำ หรือบันทึก MCP
import { z } from "zod";
import { auditPayRead, hrExpected, hrOpViewer } from "../actor";
import { bahtTh, change, defineHrOp, HR_DAY, line, type HrApiOp, type HrCardLine, type HrTargetCtx } from "../op";
import { ctxOf } from "../read-scope";
import { serializeBankMade, serializeBankSettings } from "../serialize-statutory";
import { assertDone, assertSeen, dayTh, fingerprint, groupedTh, note, OWNER_WRITER, periodTh, PERSONAL_FILE, refuse, runRow, seenDigest, STATUTORY_TEST, STATUTORY_WRITER, TH } from "../statutory-card";
import { BANK_TEXT } from "../../bank-files/codes";
import { AMOUNT_STYLES, columnProblem, CSV_ENCODINGS, DATE_STYLES, GENERIC_CONST_MAX, GENERIC_FIELDS, GENERIC_HEADER_MAX, GENERIC_MAX_COLUMNS } from "../../bank-files/generic";
import { deleteBankPreset, generateBankFile, getBankProfile, listBankFiles, listBankPresets, quoteBankFile, saveBankPreset, saveBankProfile, type BankFileRequest, type BankPresetDto, type BankQuote } from "../../bank-files/service";

const T = TH.bank;
/** scope ของคีย์: ไฟล์โอน/บัญชีต้นทาง = สิทธิ์ฝั่งจ่ายเงิน (hr-payroll-manage — ยินยอม + มีวันหมดอายุ) */
const PAY = "hr.payroll.pay";
const ID = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const FIXED = ["KBANK_PCT", "KTB_IPAY"] as const;
const isFixed = (f: unknown): boolean => (FIXED as readonly unknown[]).includes(f);

// ═════════════ สร้างไฟล์โอน (B5) ═════════════
type GenIn = { format: "CSV" | "XLSX" | "KBANK_PCT" | "KTB_IPAY"; presetId?: string; effectiveDate?: string; encoding?: "TIS620" | "ASCII"; ktbMode?: "STANDARD" | "DIRECT"; ktbDateEra?: "CE" | "BE"; ktbReceivingBranch?: "SPACES" | "ZEROS"; acknowledgeUntested?: boolean };
const reqOf = (runId: string, i: GenIn): BankFileRequest => ({
  runId,
  format: i.format,
  presetId: i.presetId,
  options: { effectiveDate: i.effectiveDate, encoding: i.encoding, ktbMode: i.ktbMode, ktbDateEra: i.ktbDateEra, ktbReceivingBranch: i.ktbReceivingBranch },
});
/** ด่านเดียวกับช่องติ๊ก `ack` ของปุ่ม "สร้างไฟล์และดาวน์โหลด" (generateBankFileAction) — บริการไม่ตรวจให้ */
function assertAck(i: GenIn): void {
  if (isFixed(i.format) && i.acknowledgeUntested !== true) refuse("ACK_UNTESTED", `${T.ackNeeded} — ${BANK_TEXT.untestedLong}`);
}
async function quoteOf(c: HrTargetCtx): Promise<{ q: BankQuote; before: number }> {
  const i = c.input as GenIn;
  assertAck(i);
  const viewer = await hrOpViewer(c.actor);
  const runId = c.params.runId ?? "";
  const q = await quoteBankFile(c.ctx, viewer, reqOf(runId, i));
  assertDone(q);
  const files = await listBankFiles(c.ctx, viewer, { runId });
  assertDone(files);
  return { q, before: files.items.length };
}
const formatTh = (i: GenIn, presets: readonly BankPresetDto[]): string => {
  if (i.format === "KBANK_PCT") return T.fmtKbank;
  if (i.format === "KTB_IPAY") return T.fmtKtb;
  const kind = i.format === "CSV" ? "CSV" : "Excel";
  if (!i.presetId || i.presetId === "GENERIC") return T.fmtGeneric.replace("{kind}", kind);
  if (i.presetId === "KTB_BUSINESS") return T.fmtKtbBiz.replace("{kind}", kind);
  return T.fmtPreset.replace("{kind}", kind).replace("{name}", presets.find((p) => p.id === i.presetId)?.name ?? "ชุดที่ไม่พบ");
};

const generate = defineHrOp({
  id: "bankFiles.create",
  method: "POST",
  path: "/payroll/runs/{runId}/bank-files",
  kind: "write",
  action: PAY,
  summary: "Make a bank transfer file for one approved or paid payroll run. The file lists employees' bank accounts and net pay; employees without usable bank details are left out. It does not move money and does not mark the run paid. Formats: CSV or XLSX (any bank; optional presetId GENERIC, KTB_BUSINESS or a shop preset), KBANK_PCT, KTB_IPAY (only when the owner enabled them; not tested with a real bank, so acknowledgeUntested true is required). Making a file twice makes two files. The file expires after 7 days.",
  label: "สร้างไฟล์โอนเงินเดือน",
  tool: { name: "hr_bank_files_create", skill: "hr_payroll", risk: "DESTRUCTIVE", hint: "Read hr_bank_files_list first: a file may already exist. For KBANK_PCT or KTB_IPAY show the user the untested-format warning and set acknowledgeUntested only after they accept it." },
  test: STATUTORY_TEST,
  input: z
    .object({
      format: z.enum(["CSV", "XLSX", ...FIXED]),
      presetId: ID.optional().describe("CSV or XLSX only: GENERIC (default), KTB_BUSINESS or a preset id from hr_bank_settings_get."),
      effectiveDate: HR_DAY.optional().describe("Transfer date YYYY-MM-DD. Default: the pay date of the run."),
      encoding: z.enum(["TIS620", "ASCII"]).optional().describe("Bank formats only. Default TIS620."),
      ktbMode: z.enum(["STANDARD", "DIRECT"]).optional().describe("KTB_IPAY only: STANDARD = accounts at other banks (default), DIRECT = Krungthai accounts."),
      ktbDateEra: z.enum(["CE", "BE"]).optional().describe("KTB_IPAY only. Default CE."),
      ktbReceivingBranch: z.enum(["SPACES", "ZEROS"]).optional().describe("KTB_IPAY only. Default SPACES."),
      acknowledgeUntested: z.boolean().optional().describe("Required true for KBANK_PCT and KTB_IPAY: the user accepts that the format is not tested with a real bank and will check the file at the bank before approving the transfer."),
    })
    .strict()
    .superRefine((v, ctx) => {
      const no = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
      if (isFixed(v.format) && v.presetId !== undefined) no("presetId", "ใช้กับ CSV/XLSX เท่านั้น");
      if (!isFixed(v.format) && v.encoding !== undefined) no("encoding", "ใช้กับรูปแบบของธนาคารเท่านั้น (ไฟล์ CSV ตั้งในชุดคอลัมน์)");
      if (v.format !== "KTB_IPAY") for (const k of ["ktbMode", "ktbDateEra", "ktbReceivingBranch"] as const) if (v[k] !== undefined) no(k, "ใช้กับ KTB_IPAY เท่านั้น");
    }),
  hr: {
    channel: "tool",
    tier: 3,
    ...STATUTORY_WRITER,
    params: { runId: { description: "Payroll run id (runId from hr_payroll_runs_list). The run must be approved or paid." } },
    expect: ["itemCount", "totalSatang", "digest"],
    target: async (c) => {
      const r = await runRow(c, c.params.runId ?? "");
      return r ? { ok: true, label: `งวด ${periodTh(r.periodKey)}` } : { ok: false };
    },
    basis: async (c) => {
      const { q, before } = await quoteOf(c);
      return { runStatus: q.runStatus, itemCount: q.itemCount, totalSatang: q.totalSatang, leftOut: q.notIncluded.length, filesBefore: before, digest: q.digest };
    },
    card: async (raw, c) => {
      const i = raw as GenIn;
      const { q, before } = await quoteOf(c);
      const presets = i.presetId ? await listBankPresets(c.ctx, await hrOpViewer(c.actor)) : null;
      const opt = (k: keyof GenIn, label: string, th: Record<string, string>): HrCardLine[] => (i[k] === undefined ? [] : [line(k, label, th[String(i[k])])]);
      const out: HrCardLine[] = [
        line(["format", "presetId"], T.format, formatTh(i, presets?.ok ? presets.items : [])),
        note(`สถานะรอบ: ${q.runStatus === "PAID" ? T.statusPaid : T.statusApproved}`),
        note(`อยู่ในไฟล์ ${q.itemCount} คน รวม ${bahtTh(q.totalSatang)} จากยอดสุทธิของรอบ ${bahtTh(q.runNetSatang)}`),
        line("effectiveDate", T.effective, dayTh(q.effectiveDate)),
        ...opt("encoding", "การเข้ารหัส", { TIS620: T.encTis, ASCII: T.encAscii }),
        ...opt("ktbMode", T.ktbMode, { STANDARD: T.ktbStd, DIRECT: T.ktbDirect }),
        ...opt("ktbDateEra", T.ktbEra, { CE: T.eraCe, BE: T.eraBe }),
        ...opt("ktbReceivingBranch", T.ktbBranch, { SPACES: T.branchSpaces, ZEROS: T.branchZeros }),
      ];
      const left = q.notIncluded.map((x) => ({ name: x.name, cause: (BANK_TEXT.reasons as Record<string, string>)[x.cause] ?? x.cause }));
      if (left.length) out.push(note(`ไม่อยู่ในไฟล์ ${left.length} คน ต้องจ่ายทางอื่น: ${groupedTh(left, 320)}`));
      const warn = q.warnings.map((w) => ({ name: w.employeeId ? w.name : null, cause: (BANK_TEXT.warnings as Record<string, string>)[w.warning] ?? w.warning }));
      if (warn.length) out.push(note(`${T.warnings}: ${groupedTh(warn, 260)}`));
      if (before) out.push(note(`รอบนี้มีไฟล์โอนที่สร้างไว้แล้ว ${before} ไฟล์ — ระวังอัปโหลดซ้ำ จะโอนเงินสองครั้ง`));
      if (isFixed(i.format)) out.push(line("acknowledgeUntested", "ผู้กดยืนยันรับทราบ", BANK_TEXT.untestedLong));
      else if (i.acknowledgeUntested !== undefined) out.push(line("acknowledgeUntested", "รับทราบเรื่องรูปแบบที่ยังไม่ทดสอบ", i.acknowledgeUntested));
      out.push(note(BANK_TEXT.legal), note("ไฟล์มีชื่อและเลขบัญชีของพนักงาน เก็บ 7 วัน · การสร้างไฟล์ไม่ได้โอนเงินและไม่ได้เปลี่ยนรอบเป็น จ่ายแล้ว"));
      return out;
    },
    doneTh: (d) => {
      const r = d as { itemCount: number; leftOut: number };
      return `สร้างไฟล์โอนแล้ว ${r.itemCount} คน${r.leftOut ? ` · ไม่อยู่ในไฟล์ ${r.leftOut} คน ต้องจ่ายทางอื่น` : ""} · ${PERSONAL_FILE}`;
    },
  },
  async handler({ actor, params, input }) {
    assertAck(input);
    const r = await generateBankFile(ctxOf(actor), await hrOpViewer(actor), reqOf(params.runId ?? "", input), { expectDigest: seenDigest(actor) });
    assertDone(r);
    return serializeBankMade(r);
  },
});

// ═════════════ บัญชีต้นทาง + รูปแบบที่เปิด (B2 · เจ้าของร้าน) ═════════════
const ASCII = /^[\x20-\x7e]*$/;
const PROFILE_INPUT = z
  .object({
    debitBankCode: z.enum(["002", "004", "006", "014"]).optional().describe("Bank of the shop's payer account: 002 Bangkok, 004 KBank, 006 Krungthai, 014 SCB."),
    debitAccountNo: z.string().regex(/^\d{10}$/).optional().describe("The shop's own payer account, 10 digits."),
    debitBranchCode: z.string().regex(/^\d{4}$/).nullable().optional().describe("4 digits, needed for KTB_IPAY. null clears it."),
    companyNameEn: z.string().trim().min(1).max(50).regex(ASCII).nullable().optional(),
    ktbCompanyId: z.string().trim().min(1).max(16).regex(ASCII).nullable().optional(),
    formatsEnabled: z.array(z.enum(FIXED)).max(2).optional().describe("The full list of bank formats that stay enabled. [] turns both off."),
    acknowledgeUntested: z.boolean().optional().describe("Required true when a format is newly enabled: the user accepts it is not tested with a real bank."),
  })
  .strict()
  .refine((v) => Object.entries(v).some(([k, x]) => k !== "acknowledgeUntested" && x !== undefined), { message: "ต้องส่งอย่างน้อย 1 ช่องที่ต้องการเปลี่ยน" });
type ProfileIn = z.infer<typeof PROFILE_INPUT>;
type ProfileFull = { debitBankCode: string | null; debitAccountNo: string | null; debitBranchCode: string | null; companyNameEn: string | null; ktbCompanyId: string | null; formatsEnabled: string[] };
async function profileNow(c: Pick<HrTargetCtx, "actor" | "ctx">): Promise<ProfileFull> {
  const r = await getBankProfile(c.ctx, await hrOpViewer(c.actor));
  assertDone(r);
  const p = r.profile;
  return { debitBankCode: p?.debitBankCode ?? null, debitAccountNo: p?.debitAccountNo ?? null, debitBranchCode: p?.debitBranchCode ?? null, companyNameEn: p?.companyNameEn ?? null, ktbCompanyId: p?.ktbCompanyId ?? null, formatsEnabled: [...(p?.formatsEnabled ?? [])] };
}
/** ค่าที่จะบันทึก = ค่าเดิม + ช่องที่ส่งมา (บริการเขียนทับทั้งแถว) · ตรวจสิ่งที่บริการจะปฏิเสธ ก่อนสร้างข้อเสนอ */
function profileNext(cur: ProfileFull, i: ProfileIn): ProfileFull {
  const sent = Object.fromEntries(Object.entries(i).filter(([k, v]) => v !== undefined && k !== "acknowledgeUntested"));
  const next = { ...cur, ...sent } as ProfileFull;
  if (!next.debitBankCode || !next.debitAccountNo) refuse("PROFILE_INPUT", "ร้านยังไม่เคยตั้งบัญชีต้นทาง — ต้องส่งธนาคาร (debitBankCode) และเลขบัญชี 10 หลัก (debitAccountNo) มาด้วย");
  if (next.formatsEnabled.some((f) => !cur.formatsEnabled.includes(f)) && i.acknowledgeUntested !== true) refuse("ACK_UNTESTED", BANK_TEXT.ackUntested);
  return next;
}
const bankTh = (code: unknown): string | null => (code ? ((T as Record<string, string>)[`bank${String(code)}`] ?? String(code)) : null);
const fmtsTh = (f: unknown): string => [...(f as string[])].sort().map((x) => (x === "KBANK_PCT" ? "KBank PCT" : "Krungthai iPay")).join(" + ") || "ปิดทั้งหมด";

const profile = defineHrOp({
  id: "bankProfile.update",
  method: "PATCH",
  path: "/payroll/bank-settings/payer-account",
  kind: "write",
  action: PAY,
  summary: "Change the shop's own payer bank account and the bank file formats that are enabled (owner only). Only the fields sent change. The confirmation card shows the account number to the owner; it is never returned to an API key.",
  label: "แก้บัญชีต้นทางของไฟล์โอนเงินเดือน",
  tool: { name: "hr_bank_profile_update", skill: "hr_payroll", risk: "DESTRUCTIVE" },
  test: STATUTORY_TEST,
  input: PROFILE_INPUT,
  hr: {
    channel: "tool",
    tier: 3,
    ...OWNER_WRITER,
    expect: ["digest"],
    target: async () => ({ ok: true, label: "บัญชีของร้านที่ใช้จ่ายเงินเดือน" }),
    basis: async (c) => {
      const cur = await profileNow(c);
      profileNext(cur, c.input as ProfileIn);
      return { digest: fingerprint(cur) };
    },
    card: async (raw, c) => {
      const i = raw as ProfileIn;
      const cur = await profileNow(c);
      const f = (k: keyof ProfileFull, label: string, th: (v: unknown) => unknown = (v) => v): HrCardLine[] => (i[k] === undefined ? [] : [change(k, label, th(cur[k]), th(i[k]))]);
      const added = (i.formatsEnabled ?? []).filter((x) => !cur.formatsEnabled.includes(x));
      return [
        ...f("debitBankCode", T.debitBank, bankTh),
        ...f("debitAccountNo", "เลขบัญชีต้นทาง"),
        ...f("debitBranchCode", T.debitBranch),
        ...f("companyNameEn", "ชื่อบริษัทภาษาอังกฤษ"),
        ...f("ktbCompanyId", "รหัสบริษัท Krungthai iPay"),
        ...f("formatsEnabled", T.formats, fmtsTh),
        ...(i.acknowledgeUntested === undefined ? [] : [added.length ? line("acknowledgeUntested", "ผู้กดยืนยันรับทราบ", BANK_TEXT.untestedLong) : line("acknowledgeUntested", "รับทราบเรื่องรูปแบบที่ยังไม่ทดสอบ", i.acknowledgeUntested)]),
        note("ไฟล์โอนที่สร้างไว้แล้วในรูปแบบของธนาคารจะดาวน์โหลดไม่ได้ถ้าค่าที่ใช้ในไฟล์เปลี่ยน — ต้องสร้างใหม่"),
      ];
    },
  },
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const cur = await profileNow({ actor, ctx });
    assertSeen(actor, fingerprint(cur));
    const r = await saveBankProfile(ctx, await hrOpViewer(actor), { ...profileNext(cur, input), acknowledgeUntested: input.acknowledgeUntested === true });
    assertDone(r);
    return { ok: true };
  },
});

// ═════════════ ชุดคอลัมน์ของร้าน (B3 B4) ═════════════
const FIELD_TH: Record<string, string> = { seq: T.fSeq, employeeCode: T.fEmployeeCode, employeeName: T.fEmployeeName, payeeName: T.fPayeeName, bankName: T.fBankName, bankCode: T.fBankCode, accountNo: T.fAccountNo, amount: T.fAmount, effectiveDate: T.fEffectiveDate, paymentRef: T.fPaymentRef, blank: T.fBlank };
const AMOUNT_TH: Record<string, string> = { BAHT_2DP: "ทศนิยม 2 ตำแหน่ง (15000.00)", SATANG: "หน่วยย่อย ไม่มีจุดทศนิยม (1500000)" };
const DATE_TH: Record<string, string> = { ISO_CE: T.dateIso, DMY_CE: T.dateDmyCe, DMY_BE: T.dateDmyBe };
const ENC_TH: Record<string, string> = { UTF8_BOM: T.encUtf8, TIS620: T.encTis620 };
const COLUMN = z.object({ field: z.enum([...GENERIC_FIELDS, "const"]), header: z.string().max(GENERIC_HEADER_MAX), value: z.string().min(1).max(GENERIC_CONST_MAX).optional().describe("Only for field const: the fixed text.") }).strict();
type Column = z.infer<typeof COLUMN>;
const tuple = (c: Column): [string, string] => [c.field === "const" ? `const:${c.value ?? ""}` : c.field, c.header];
const PRESET_INPUT = z
  .object({
    name: z.string().trim().min(1).max(60),
    kind: z.enum(["CSV", "XLSX"]),
    columns: z.array(COLUMN).min(1).max(GENERIC_MAX_COLUMNS).describe("Columns of the file from left to right."),
    includeHeader: z.boolean(),
    includeSummary: z.boolean().describe("Add a last row with the number of people and the total."),
    amountStyle: z.enum(AMOUNT_STYLES),
    dateStyle: z.enum(DATE_STYLES),
    encoding: z.enum(CSV_ENCODINGS).default("UTF8_BOM").describe("Used for CSV."),
  })
  .strict()
  .superRefine((v, ctx) => v.columns.forEach((c, n) => {
    if ((c.field === "const") !== (c.value !== undefined)) ctx.addIssue({ code: "custom", path: ["columns", n, "value"], message: "ใส่ value เฉพาะเมื่อ field = const" });
    else if (columnProblem(tuple(c), v.encoding)) ctx.addIssue({ code: "custom", path: ["columns", n], message: BANK_TEXT.presetColumns });
  }));
type PresetIn = z.infer<typeof PRESET_INPUT>;
async function presetsNow(c: Pick<HrTargetCtx, "actor" | "ctx">): Promise<BankPresetDto[]> {
  const r = await listBankPresets(c.ctx, await hrOpViewer(c.actor));
  assertDone(r);
  return r.items;
}
const colTh = (c: Column, n: number): string => `${n + 1}. ${c.field === "const" ? `${T.fConst} ${c.value}` : FIELD_TH[c.field]}${c.header ? ` (${c.header})` : ""}`;
const PRESET_NORMAL = { level: "NORMAL", reason: "แม่แบบคอลัมน์ของไฟล์ ไม่แตะเงิน ไม่เปลี่ยนไฟล์ที่สร้างแล้ว และสร้างใหม่ได้เสมอ" } as const;

const presetCreate = defineHrOp({
  id: "bankPresets.create",
  method: "POST",
  path: "/payroll/bank-settings/presets",
  kind: "write",
  action: PAY,
  summary: "Save a column preset for CSV or XLSX salary transfer files, to match the template of the shop's bank. The name must be new in this HR system. There is no edit: delete it and create it again.",
  label: "บันทึกชุดคอลัมน์ไฟล์โอนเงินเดือน",
  tool: { name: "hr_bank_presets_create", skill: "hr_payroll" },
  test: STATUTORY_TEST,
  input: PRESET_INPUT,
  hr: {
    channel: "tool",
    tier: 3,
    risk: PRESET_NORMAL,
    ...STATUTORY_WRITER,
    expect: ["nameFree"],
    target: async (c) => ({ ok: true, label: String(c.input.name), covers: ["name"] }),
    basis: async (c) => {
      if ((await presetsNow(c)).some((p) => p.name === c.input.name)) refuse("DUPLICATE_NAME", BANK_TEXT.presetName);
      return { nameFree: true };
    },
    card: (raw) => {
      const i = raw as PresetIn;
      return [
        line("kind", T.presetKind, i.kind === "CSV" ? T.kindCsv : T.kindXlsx),
        line("columns", `คอลัมน์ ${i.columns.length} ช่อง`, i.columns.map(colTh).join(" · ")),
        line("includeHeader", T.includeHeader, i.includeHeader),
        line("includeSummary", T.includeSummary, i.includeSummary),
        line("amountStyle", T.amountStyle, AMOUNT_TH[i.amountStyle]),
        line("dateStyle", T.dateStyle, DATE_TH[i.dateStyle]),
        line("encoding", T.csvEncoding, ENC_TH[i.encoding]),
      ];
    },
  },
  async handler({ actor, input }) {
    hrExpected(actor); // ชื่อว่างตอนกด (basis) · บริการตรวจชื่อซ้ำอีกครั้งด้วย unique ของตาราง
    const r = await saveBankPreset(ctxOf(actor), await hrOpViewer(actor), { ...input, columns: input.columns.map(tuple) });
    assertDone(r);
    return { presetId: r.id };
  },
});

const presetDelete = defineHrOp({
  id: "bankPresets.delete",
  method: "DELETE",
  path: "/payroll/bank-settings/presets/{presetId}",
  kind: "write",
  action: PAY,
  summary: "Delete a column preset of the shop. Files already made with it are not affected. The built-in presets GENERIC and KTB_BUSINESS cannot be deleted.",
  label: "ลบชุดคอลัมน์ไฟล์โอนเงินเดือน",
  tool: { name: "hr_bank_presets_delete", skill: "hr_payroll" },
  test: STATUTORY_TEST,
  input: z.object({}).strict(),
  hr: {
    channel: "tool",
    tier: 3,
    risk: PRESET_NORMAL,
    ...STATUTORY_WRITER,
    params: { presetId: { description: "presetId from hr_bank_settings_get." } },
    expect: ["digest"],
    target: async (c) => {
      const p = (await presetsNow(c)).find((x) => x.id === c.params.presetId);
      return p ? { ok: true, label: p.name } : { ok: false, gone: true };
    },
    basis: async (c) => ({ digest: fingerprint((await presetsNow(c)).find((x) => x.id === c.params.presetId) ?? null) }),
    card: async (_i, c) => {
      const p = (await presetsNow(c)).find((x) => x.id === c.params.presetId);
      return p ? [note(`${p.kind === "CSV" ? "CSV" : "Excel"} ${T.presetCols.replace("{n}", String(p.columns.length))}: ${p.columns.map(([, h]) => h).filter(Boolean).join(" · ")}`), note("ไฟล์โอนที่สร้างไว้แล้วยังดาวน์โหลดได้ตามเดิม")] : [];
    },
  },
  async handler({ actor, params }) {
    const ctx = ctxOf(actor);
    assertSeen(actor, fingerprint((await presetsNow({ actor, ctx })).find((x) => x.id === params.presetId) ?? null));
    const r = await deleteBankPreset(ctx, await hrOpViewer(actor), { id: params.presetId ?? "" });
    assertDone(r);
    return { ok: true };
  },
});

// ═════════════ อ่านค่าตั้ง (รหัสชุดคอลัมน์ + รูปแบบที่เปิด — ไม่มีตัวอ่านอื่นคืน presetId) ═════════════
const settings = defineHrOp({
  id: "bankSettings.get",
  method: "GET",
  path: "/payroll/bank-settings",
  kind: "read",
  action: "hr.payrun.read",
  summary: "Settings of the salary transfer file: whether the shop's payer account is set (no account number), which bank formats are enabled, and the column presets with their ids. Audited.",
  label: "ค่าตั้งไฟล์โอนเงินเดือน",
  tool: { name: "hr_bank_settings_get", skill: "hr_payroll" },
  test: STATUTORY_TEST,
  input: z.object({}).strict(),
  hr: STATUTORY_WRITER,
  async handler({ actor }) {
    const ctx = ctxOf(actor);
    const viewer = await hrOpViewer(actor);
    const [p, presets] = [await getBankProfile(ctx, viewer), await listBankPresets(ctx, viewer)];
    assertDone(p);
    assertDone(presets);
    await auditPayRead(actor, "hr.api.bank_settings.read", "AppSystem", ctx.systemId, { count: presets.items.length });
    return serializeBankSettings(p.profile, presets.items);
  },
});

export const BANK_FILE_OPS: HrApiOp[] = [settings, generate, profile, presetCreate, presetDelete];
