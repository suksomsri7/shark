// ops/filings-write.ts — แบบยื่นภาษี/ประกันสังคม (ใบ HRAPI-9 · F2 F4): ข้อมูลผู้จ่ายเงินของร้าน · สร้างไฟล์ ภ.ง.ด.1 / ภ.ง.ด.1ก / สปส.1-10 — เสนอให้คนยืนยันเท่านั้น (tier 3)
//   ข้อมูลยื่นรายพนักงาน (F3): แก้ได้เฉพาะชื่อแยกช่อง + รหัสคำนำหน้า ปสส. (มติผู้คุม) — เลขบัตรและที่อยู่แก้ที่หน้าจอเท่านั้น
//   🔴 เลขผู้เสียภาษีของร้าน (เจ้าของกิจการบุคคลธรรมดา = เลขบัตรของเขา) ขึ้นการ์ดของเจ้าของร้านเท่านั้น — ไม่อยู่ใน label/คำตอบ
import { z } from "zod";
import { hrOpViewer } from "../actor";
import { bahtTh, change, defineHrOp, HR_MONTH, line, typed, type HrApiOp, type HrCardLine, type HrTargetCtx } from "../op";
import { ctxOf } from "../read-scope";
import { serializeFilingMade } from "../serialize-statutory";
import { assertDone, byWeight, employeeName, fingerprint, groupedTh, liveFiles, note, OWNER_WRITER, periodTh, PERSONAL_FILE, refuse, runRow, seenDigest, seesNames, STATUTORY_TEST, STATUTORY_WRITER, TH } from "../statutory-card";
import { FIELD_LABEL, FILING_TEXT, fieldLabelOf } from "../../filings/texts";
import type { FilingRequest, PersonDto, PreviewDto, ProfileDto } from "../../filings/service";

// โหลดตอนเรียก: filings/service ลาก self.ts → `@/lib/env` (fitness F10)
const svc = () => import("../../filings/service");
const T = TH.filing;
const WRITE = "hr.payroll.write";
const KIND_TH = { PND1: T.kind_PND1, PND1A: T.kind_PND1A, SSO110: T.kind_SSO110 } as const;

// ═════════════ สร้างไฟล์แบบยื่น (F4) ═════════════
type GenIn = { kind: "PND1" | "PND1A" | "SSO110"; period?: string; runId?: string; slashMode?: "DASH" | "EXCLUDE"; encoding?: "TIS620" | "UTF8"; wageMode?: "CLAMPED" | "ACTUAL" };
const reqOf = (i: GenIn): FilingRequest => ({ kind: i.kind, period: i.period, runId: i.runId, options: { slashMode: i.slashMode, encoding: i.encoding, wageMode: i.wageMode } });
async function quoteOf(c: HrTargetCtx): Promise<{ q: PreviewDto & { digest: string; resolved: Record<string, unknown> }; before: number }> {
  const S = await svc();
  const viewer = await hrOpViewer(c.actor);
  const q = await S.quoteFiling(c.ctx, viewer, reqOf(c.input as GenIn));
  if (!q.ok && q.notIncluded?.length) assertDone({ ...q, reason: `${q.reason} — ${leftTh(q.notIncluded, 160, seesNames(c.actor))}` }); // ไฟล์ว่าง: บอกเลยว่าขาดอะไร (FIX-6: ชื่อคนเฉพาะผู้ที่อ่านรายชื่อได้)
  assertDone(q);
  const files = await S.listFilingFiles(c.ctx, viewer, { kind: q.kind, period: q.period });
  assertDone(files);
  return { q, before: liveFiles(files.items) };
}
const leftTh = (rows: PreviewDto["notIncluded"], max = 300, names = true): string =>
  groupedTh(rows.map((x) => ({ name: x.name, cause: `${(T as Record<string, string>)[`cause_${x.cause}`] ?? x.cause}${x.fields.length ? ` (${x.fields.map((f) => fieldLabelOf(f)).join(", ")})` : ""}` })), max, { names });
/** ลำดับคำเตือน (N10): เรื่องที่ทำให้ยอดขาด/ผิดก่อน */
const WARN_ORDER = ["NOT_PAID", "NOT_FINAL", "V1_RUN", "CERT_SEQ", "SLASH_DASH", "NAME_CUT"];
/** คำเตือนชุดเดียวกับหน้าจอ (filings/ui.tsx warnText) */
const warnTh = (w: { warning: string; fields: string[] }): string =>
  w.warning === "NOT_FINAL" ? `${FILING_TEXT.notFinal} (${w.fields.join(", ")})`
  : w.warning === "NOT_PAID" ? FILING_TEXT.notPaid
  : w.warning === "V1_RUN" ? FILING_TEXT.v1Note
  : w.warning === "SLASH_DASH" ? "เลขที่บ้านที่มี / ถูกเขียนเป็น - ในไฟล์ (12/3 เป็น 12-3)"
  : w.warning === "CERT_SEQ" ? T.warnCertSeq
  : w.warning === "NAME_CUT" ? T.warnNameCut.replace("{fields}", w.fields.map((f) => fieldLabelOf(f)).join(", "))
  : w.warning;

const generate = defineHrOp({
  id: "filings.create",
  method: "POST",
  path: "/payroll/filings",
  kind: "write",
  action: WRITE,
  summary: "Make a statutory filing file from stored payroll figures: PND1 (withholding tax of one month, paid runs by actual pay date; period YYYY-MM), PND1A (withholding tax of a year; period YYYY) or SSO110 (social security of one approved or paid run; runId). It does not submit anything to the authority. Employees with missing data are left out and listed on the card. The file has national ids and expires after 7 days.",
  label: "สร้างไฟล์แบบยื่น",
  tool: { name: "hr_filings_create", skill: "hr_payroll", risk: "DESTRUCTIVE", hint: "Read hr_filings_list first: a file for the period may already exist." },
  test: STATUTORY_TEST,
  input: z
    .object({
      kind: z.enum(["PND1", "PND1A", "SSO110"]),
      period: z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/).optional().describe("PND1: YYYY-MM (month paid). PND1A: YYYY (tax year, Gregorian). Not for SSO110."),
      runId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).optional().describe("SSO110 only: payroll run id."),
      slashMode: z.enum(["DASH", "EXCLUDE"]).optional().describe("PND1 and PND1A: write / in house numbers as - (DASH) or leave that person out (EXCLUDE). Default: the shop's setting."),
      encoding: z.enum(["TIS620", "UTF8"]).optional().describe("SSO110 only. Default: the shop's setting."),
      wageMode: z.enum(["CLAMPED", "ACTUAL"]).optional().describe("SSO110 only: wage up to the ceiling or the actual wage. Default: the shop's setting."),
    })
    .strict()
    .superRefine((v, ctx) => {
      const bad = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
      const sso = v.kind === "SSO110";
      if (sso ? v.period !== undefined : v.runId !== undefined) bad(sso ? "period" : "runId", sso ? "สปส.1-10 เลือกด้วย runId" : "ภ.ง.ด. เลือกด้วย period");
      if (sso && !v.runId) bad("runId", "ต้องระบุรอบเงินเดือน");
      if (v.kind === "PND1" && !HR_MONTH.safeParse(v.period).success) bad("period", "ต้องเป็นเดือนที่จ่าย YYYY-MM");
      if (v.kind === "PND1A" && !/^\d{4}$/.test(v.period ?? "")) bad("period", "ต้องเป็นปีภาษี YYYY");
      if (sso && v.slashMode !== undefined) bad("slashMode", "ใช้กับ ภ.ง.ด. เท่านั้น");
      if (!sso) for (const k of ["encoding", "wageMode"] as const) if (v[k] !== undefined) bad(k, "ใช้กับ สปส.1-10 เท่านั้น");
    }),
  hr: {
    channel: "tool",
    tier: 3,
    ...STATUTORY_WRITER,
    expect: ["lineCount", "totalSatang", "taxSatang", "digest"],
    target: async (c) => {
      const i = c.input as GenIn;
      const run = i.runId ? await runRow(c, i.runId) : null;
      return i.runId && !run ? { ok: false } : { ok: true, label: `${KIND_TH[i.kind]} ${periodTh(run?.periodKey ?? i.period ?? "")}`, covers: ["kind", "period", "runId"] };
    },
    basis: async (c) => {
      const { q, before } = await quoteOf(c);
      return { lineCount: q.lineCount, totalSatang: q.totalSatang, taxSatang: q.taxSatang, leftOut: q.notIncluded.length, filesBefore: before, warnings: fingerprint(q.warnings), digest: q.digest };
    },
    card: async (raw, c) => {
      const i = raw as GenIn;
      const { q, before } = await quoteOf(c);
      const sso = q.kind === "SSO110";
      // N3: ค่าที่ลงไฟล์จริงขึ้นการ์ดเสมอ — ไม่ได้ส่งมา = ค่าตั้งของร้าน
      const opt = (k: "slashMode" | "encoding" | "wageMode", label: string, th: (v: unknown) => string): HrCardLine => (i[k] === undefined ? note(`${label}: ${th(q.resolved[k])} (ค่าตั้งของร้าน)`) : line(k, label, th(i[k])));
      const out: HrCardLine[] = [
        note(sso ? `ในไฟล์ ${q.lineCount} คน ค่าจ้างรวม ${bahtTh(q.totalSatang)} เงินสมทบรวม (ลูกจ้างและนายจ้าง) ${bahtTh(q.taxSatang)}` : `ในไฟล์ ${q.lineCount} รายการ เงินได้รวม ${bahtTh(q.totalSatang)} ภาษีรวม ${bahtTh(q.taxSatang)}`),
        ...(sso ? [opt("encoding", T.encoding, (v) => (v === "UTF8" ? "UTF-8" : "TIS-620")), opt("wageMode", T.wageMode, (v) => (v === "ACTUAL" ? T.wageActual : T.wageClamped))] : [opt("slashMode", T.slashMode, (v) => (v === "EXCLUDE" ? T.slashExclude : T.slashDash))]),
      ];
      if (q.notIncluded.length) out.push(note(`ไม่อยู่ในไฟล์ ${q.notIncluded.length} รายการ: ${leftTh(q.notIncluded)}`));
      // FIX-2: ยอดในไฟล์ไม่รวมคนที่ข้อมูลไม่ครบ — บอกเงินที่ขาดไปตรง ๆ
      const short = q.notIncluded.filter((x) => x.cause === "INCOMPLETE");
      const sum = (f: (x: PreviewDto["notIncluded"][number]) => number) => short.reduce((a, x) => a + f(x), 0);
      if (short.length) out.push(note(`เงินของ ${short.length} คนที่ถูกตัดออกเพราะข้อมูลไม่ครบ (ไม่รวมในยอดข้างบน): ${sso ? "ค่าจ้าง" : "เงินได้"} ${bahtTh(sum((x) => x.amountSatang))} ${sso ? "เงินสมทบ (ลูกจ้างและนายจ้าง)" : "ภาษีที่หักไว้"} ${bahtTh(sum((x) => x.taxSatang))} — ยังต้องยื่นให้ครบ`));
      if (q.warnings.length) out.push(note(`คำเตือน: ${groupedTh(byWeight(q.warnings, (w) => w.warning, WARN_ORDER).map((w) => ({ name: w.employeeId ? w.name : null, cause: warnTh(w) })), 400)}`));
      if (before) out.push(note(`งวดนี้มีไฟล์ที่ยังใช้ได้อยู่แล้ว ${before} ไฟล์`));
      if (q.kind === "PND1") out.push(note(T.pnd1FileNote));
      out.push(note(sso ? `${FILING_TEXT.untestedSso} · ${FILING_TEXT.ssoDue}` : `${T.untestedRd} · ${q.kind === "PND1" ? FILING_TEXT.pnd1Due : FILING_TEXT.pnd1aDue}`), note("ไฟล์มีชื่อ เลขประจำตัวประชาชน และรายได้ของพนักงาน เก็บ 7 วัน · ระบบไม่ได้ยื่นแบบให้"));
      return out;
    },
    doneTh: (d) => {
      const r = d as { lineCount: number; leftOut: number };
      return `สร้างไฟล์แบบยื่นแล้ว ${r.lineCount} รายการ${r.leftOut ? ` · ไม่อยู่ในไฟล์ ${r.leftOut} รายการ` : ""} · ยังไม่ได้ยื่นแบบ · ${PERSONAL_FILE}`;
    },
  },
  async handler({ actor, input }) {
    const r = await (await svc()).generateFiling(ctxOf(actor), await hrOpViewer(actor), reqOf(input), { expectDigest: seenDigest(actor) });
    assertDone(r);
    return serializeFilingMade(r);
  },
});

// ═════════════ ข้อมูลผู้จ่ายเงินของร้าน (F2 · เจ้าของร้าน) ═════════════
const L = FIELD_LABEL.th as Record<string, string>;
const text = (max: number) => z.string().trim().min(1).max(max).nullable().optional();
const digits = (n: number) => z.string().regex(new RegExp(`^\\d{${n}}$`));
const PROFILE_INPUT = z
  .object({
    taxId: digits(13).nullable().optional().describe("The shop's own 13-digit tax id."),
    branchNo: digits(6).optional().describe("6 digits, 000000 = head office."),
    employerName: text(100),
    employerAddress: text(300),
    deptName: text(80),
    rdUserId: z.string().regex(/^[A-Za-z0-9]{1,20}$/).nullable().optional(),
    ssoAccountNo: digits(10).nullable().optional().describe("Employer account at the Social Security Office, 10 digits."),
    ssoBranchNo: digits(6).optional(),
    signerName: text(100),
    certPrefix: z.string().regex(/^[A-Z0-9]{1,8}$/).optional().describe("Prefix of the 50 Tawi certificate number."),
    rdFormFlag: z.union([z.literal(1), z.literal(2)]).optional().describe("1 = storage media, 2 = internet filing."),
    rdSlashMode: z.enum(["DASH", "EXCLUDE"]).optional(),
    ssoEncoding: z.enum(["TIS620", "UTF8"]).optional(),
    ssoWageMode: z.enum(["CLAMPED", "ACTUAL"]).optional(),
    branchType: z.enum(["", "V", "S"]).optional(),
    lto: z.boolean().optional().describe("Large taxpayer office."),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "ต้องส่งอย่างน้อย 1 ช่องที่ต้องการเปลี่ยน" });
type ProfileIn = z.infer<typeof PROFILE_INPUT>;
async function profileNow(c: Pick<HrTargetCtx, "actor" | "ctx">): Promise<ProfileDto> {
  const S = await svc();
  const r = await S.getFilingProfile(c.ctx, await hrOpViewer(c.actor));
  assertDone(r);
  return r.profile ?? S.EMPTY_FILING_PROFILE;
}
const sentOf = <T extends object>(input: T): Partial<T> => Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) as Partial<T>;
/** ข้อความที่คนพิมพ์เอง = «…» */
const human = (v: unknown): string | null => typed(v);
const FIELDS: readonly [keyof ProfileIn, string, ((v: unknown) => string | null)?][] = [
  ["taxId", L.taxId!], ["branchNo", L.branchNo!], ["employerName", L.employerName!, human], ["employerAddress", L.employerAddress!, human], ["deptName", L.deptName!, human], ["rdUserId", L.rdUserId!],
  ["ssoAccountNo", L.ssoAccountNo!], ["ssoBranchNo", L.ssoBranchNo!], ["signerName", L.signerName!, human], ["certPrefix", L.certPrefix!],
  ["rdFormFlag", L.formFlag!, (v) => (v === 1 ? "สื่อบันทึกข้อมูล" : "อินเทอร์เน็ต")],
  ["rdSlashMode", L.slashMode!, (v) => (v === "EXCLUDE" ? T.slashExclude : T.slashDash)],
  ["ssoEncoding", L.encoding!, (v) => (v === "UTF8" ? "UTF-8" : "TIS-620")],
  ["ssoWageMode", L.wageMode!, (v) => (v === "ACTUAL" ? T.wageActual : T.wageClamped)],
  ["branchType", T.branchType, (v) => String(v || T.branchTypeNone)],
  ["lto", T.lto, (v) => (v ? "ใช่" : "ไม่ใช่")],
];

const profile = defineHrOp({
  id: "filingProfile.update",
  method: "PATCH",
  path: "/payroll/filing-profile",
  kind: "write",
  action: WRITE,
  summary: "Change the shop's payer details used in statutory filings, 50 Tawi certificates and salary certificates (owner only): tax id, branch, name, address, signer, social security account and file options. Only the fields sent change. Certificates already issued keep their old content; filing files already made can no longer be downloaded if a value inside them changed.",
  label: "แก้ข้อมูลผู้จ่ายเงินของแบบยื่น",
  tool: { name: "hr_filing_profile_update", skill: "hr_payroll", risk: "DESTRUCTIVE" },
  test: STATUTORY_TEST,
  input: PROFILE_INPUT,
  hr: {
    channel: "tool",
    tier: 3,
    private: true,
    ...OWNER_WRITER,
    expect: ["digest"],
    target: async () => ({ ok: true, label: "แบบยื่นภาษีและประกันสังคมของร้าน" }),
    basis: async (c) => {
      const cur = await profileNow(c);
      // N7: สิ่งที่บริการจะปฏิเสธ (หลักตรวจสอบของเลขภาษี ฯลฯ) บอกตั้งแต่ตอนเสนอ ไม่ใช่หลังยืนยันสองชั้น
      const bad = (await svc()).filingProfileProblems({ ...cur, ...sentOf(c.input) });
      if (bad.length) refuse("PROFILE_INPUT", `ค่าที่ส่งมาใช้ไม่ได้: ${bad.map((f) => fieldLabelOf(f)).join(", ")}${bad.includes("taxId") ? " (เลข 13 หลักไม่ผ่านหลักตรวจสอบ)" : ""}`);
      return { digest: fingerprint(cur) };
    },
    card: async (raw, c) => {
      const cur = await profileNow(c);
      const i = raw as Record<string, unknown>;
      return [
        ...FIELDS.filter(([k]) => i[k] !== undefined).map(([k, label, th]) => change(k, label, th ? th((cur as Record<string, unknown>)[k]) : (cur as Record<string, unknown>)[k], th ? th(i[k]) : i[k])),
        note("หนังสือรับรองที่ออกแล้วไม่เปลี่ยน · ไฟล์แบบยื่นที่สร้างไว้และใช้ค่าที่เปลี่ยนจะดาวน์โหลดไม่ได้ ต้องสร้างใหม่"),
      ];
    },
  },
  async handler({ actor, input }) {
    // N6: เทียบกับที่คนเห็น + เขียนเฉพาะช่องที่ส่ง ในธุรกรรมเดียวของบริการ
    const seen = seenDigest(actor);
    const r = await (await svc()).patchFilingProfile(ctxOf(actor), await hrOpViewer(actor), sentOf(input), (now) => fingerprint(now) === seen);
    assertDone(r);
    return { ok: true };
  },
});

// ═════════════ ชื่อแยกช่องของพนักงานในแบบยื่น (F3 บางส่วน · มติผู้คุม) ═════════════
const PERSON_INPUT = z
  .object({
    title: z.string().trim().min(1).max(100).nullable().optional().describe("Title before the name, e.g. นาย, นางสาว, นาง. null clears it."),
    firstName: z.string().trim().min(1).max(100).nullable().optional(),
    lastName: z.string().trim().min(1).max(80).nullable().optional(),
    ssoPrefix: z.string().regex(/^\d{3}$/).nullable().optional().describe("Title code of the Social Security Office, 3 digits: 003 นาย, 004 นางสาว, 005 นาง. Needed only for other titles."),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "ต้องส่งอย่างน้อย 1 ช่องที่ต้องการเปลี่ยน" });
type PersonIn = z.infer<typeof PERSON_INPUT>;
async function personNow(c: HrTargetCtx): Promise<PersonDto | null> {
  const r = await (await svc()).getFilingPerson(c.ctx, await hrOpViewer(c.actor), { employeeId: c.params.employeeId ?? "" });
  assertDone(r);
  return r.person;
}
const PERSON_FIELDS = [["title", L.title!], ["firstName", L.firstName!], ["lastName", L.lastName!], ["ssoPrefix", L.ssoPrefix!]] as const;
const person = defineHrOp({
  id: "filingPerson.update",
  method: "PATCH",
  path: "/payroll/filing-people/{employeeId}",
  kind: "write",
  action: WRITE,
  summary: "Change the split name of one employee used in statutory filings and 50 Tawi certificates: title, first name, last name and the social security title code. Only the fields sent change. The national id and the address cannot be changed here: use the payroll screen. Certificates already issued keep the old name; filing files already made with the old name can no longer be downloaded.",
  label: "แก้ชื่อพนักงานสำหรับแบบยื่น",
  tool: { name: "hr_filing_person_update", skill: "hr_payroll", hint: "Use it when hr_filings_create or hr_tax_certs_create says first name, last name or title code is missing. Ask the user for the exact name on the id card." },
  test: STATUTORY_TEST,
  input: PERSON_INPUT,
  hr: {
    channel: "tool",
    tier: 3,
    private: true,
    risk: { level: "NORMAL", reason: "ไม่แตะเงินและไม่ออกเอกสาร แก้กลับได้ และมีผลเมื่อสร้างไฟล์/ออกใบ ซึ่งยืนยันสองชั้นอีกครั้ง" },
    ...STATUTORY_WRITER,
    params: { employeeId: { description: "Employee id from hr_employees_list." } },
    expect: ["digest"],
    target: async (c) => {
      const name = await employeeName(c, c.params.employeeId ?? "");
      return name === null ? { ok: false } : { ok: true, label: name };
    },
    basis: async (c) => {
      const cur = await personNow(c);
      const bad = (await svc()).filingPersonProblem(sentOf(c.input as PersonIn));
      if (bad) refuse(bad.code, bad.reason);
      return { digest: fingerprint(cur) };
    },
    card: async (raw, c) => {
      const cur = await personNow(c);
      const i = raw as PersonIn;
      return [
        ...PERSON_FIELDS.filter(([k]) => i[k] !== undefined).map(([k, label]) => change(k, label, typed(cur?.[k]), typed(i[k]))),
        note("ใช้ในแบบ ภ.ง.ด.1 / 1ก / สปส.1-10 และ 50 ทวิ ที่สร้างหลังจากนี้ — ต้องตรงกับบัตรประชาชน"),
        note("ไม่เปลี่ยนชื่อในทะเบียนพนักงาน เลขบัตร หรือที่อยู่ · ไฟล์แบบยื่นที่สร้างไว้ด้วยชื่อเดิมต้องสร้างใหม่"),
      ];
    },
  },
  async handler({ actor, params, input }) {
    const seen = seenDigest(actor);
    const r = await (await svc()).patchFilingPerson(ctxOf(actor), await hrOpViewer(actor), { employeeId: params.employeeId ?? "", set: sentOf(input) }, (now) => fingerprint(now) === seen);
    assertDone(r);
    return { ok: true };
  },
});

export const FILING_WRITE_OPS: HrApiOp[] = [generate, profile, person];
