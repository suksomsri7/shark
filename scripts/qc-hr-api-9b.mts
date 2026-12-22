// QC — HRAPI-9b: downloads of files already made (bank file, filing file, 50 Tawi PDF, salary certificate PDF) — REST only, hr.files.read only
//   Oracle = the screen's own route handlers (bankFileGet · filingFileGet · taxCertGet · salaryCertGet): bytes, type, file name and refusals must match.
// Run: bash scripts/iso.sh bash scripts/qc4.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-9b.mts
import { createHash } from "node:crypto";
import { type Any, type Base, type Sev, canon, cleanupFx, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, srt, tagOf } from "./qc-hr-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { ACCT, NID, PAYER, world } from "./qc-hr-api-9-lib.mjs";

const SUITE = "qc-hr-api-9b";
const SLUG_PREFIX = "qc-hr-api9b-";
const CHECKS = `
D1|C|[rest] key with hr.files.read: bytes, content type and file name equal the screen's route handler for CSV, XLSX, KBANK, PND1, PND1A, SSO110, 50 Tawi, salary certificate; sha256 and bytes fields are true; the stored sha256 matches; no field was cut; latest = false on the older of two files, outdated = true once the figures behind a certificate changed
D2|C|[rest] every other scope together (incl. hr.payrun.read, hr.payroll.read/write/pay) without hr.files.read ⇒ 403 scope_missing on all 4 · the 5 other HR bundles ⇒ 403 · hr.files.read alone is enough and reaches nothing else
D3|C|[rest] issuing: hr.files.read needs the owner's consent and an expiry date · expired, revoked and demoted-issuer keys get no file
D4|C|[db] not a tool: MCP tools/list and the assistant's tools never carry a download; calling the op id or a guessed name fails; an owner as person actor (assistant or confirmer) is refused
D5|C|[rest] another HR system, another shop, unknown id, id of another kind ⇒ the same 404 bytes on all 4; key of the other system cannot read this one's files
D6|C|[rest] expired ⇒ 409 code=EXPIRED · bank account or name changed ⇒ CHANGED · run reversed ⇒ STATUS · format off ⇒ FORMAT_OFF · voided certificate ⇒ VOIDED · tampered content ⇒ CERT_CHANGED — no content, not counted, same decision as the screen
D7|C|[db] each download: one op audit row (key, kind, id) + the service's row, count +1 as on the screen; no file name, account, id number, name or base64 in audit or logs; a refused one leaves neither
D8|C|[rest] Cache-Control: no-store on success and refusal of the 4 paths, untouched elsewhere · a malformed % code in the path ⇒ 400 in the normal envelope, with or without a key · over the size cap ⇒ 422 FILE_TOO_LARGE before the service runs, not counted
D9|M|[pure] published API description names the scope and response fields and shows no tool for the 4 ops
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API9B-${id}`, "HRAPI-9", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API9B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1200));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
/** ตัวสร้าง PDF ใส่เวลาสร้าง · รหัสเอกสาร · ป้ายชุดฟอนต์ (สุ่ม 6 ตัว) ใหม่ทุกครั้ง และเขียนก้อนวัตถุสลับลำดับได้ (สตรีมเสร็จไม่พร้อมกัน ⇒ ตารางตำแหน่งท้ายไฟล์ต่างตาม) —
 *  เทียบวัตถุทุกก้อน (เรียงตามเลข) หลังแทนสามอย่างแรกด้วยค่าคงที่: ทุกไบต์ของทุกก้อนต้องตรง */
const still = (b: Buffer) => b.toString("latin1").replace(/D:\d{14}Z?/g, "D:0").replace(/\/ID \[[^\]]*\]/g, "/ID []").replace(/\b[A-Z]{6}\+/g, "AAAAAA+").split(/(?<=endobj\n)/).filter((x) => x.endsWith("endobj\n")).map((x) => x.replace(/^%PDF[^\n]*\n[^\n]*\n/, "")).sort().join("");
const firstDiff = (x: string, y: string) => { let i = 0; while (i < x.length && x[i] === y[i]) i++; return i === x.length && i === y.length ? "" : `@${i} ${JSON.stringify(x.slice(i - 30, i + 30))} / ${JSON.stringify(y.slice(i - 30, i + 30))}`; };

async function db(): Promise<void> {
  const w = await world(P, fx, tag, SUITE);
  const { A, X, W, SA, FAR, rest, tool, TA, V, must, mkKey, bundle } = w;
  const v = V(W.owner);
  const routes = { bank: (await import("@/lib/modules/hr/bank-files/download-route")) as Any, fil: (await import("@/lib/modules/hr/filings/download-route")) as Any, sal: (await import("@/lib/modules/hr/payslip-route")) as Any };
  const PROF = { debitBankCode: "004", debitAccountNo: ACCT.debit, companyNameEn: "QC NINE", formatsEnabled: ["KBANK_PCT"], acknowledgeUntested: true };
  must(await w.BANK.saveBankProfile(SA.ctx, v, PROF), "bank profile");
  const bank = async (req: Any, ctx = SA.ctx, who = v) => must(await w.BANK.generateBankFile(ctx, who, req), "bank file").fileId as string;
  const filing = async (req: Any, ctx = SA.ctx, who = v) => must(await w.FIL.generateFiling(ctx, who, req), "filing").fileId as string;
  const F = {
    csv: await bank({ runId: SA.dec, format: "CSV" }), xlsx: await bank({ runId: SA.dec, format: "XLSX", presetId: "KTB_BUSINESS" }), kbank: await bank({ runId: SA.dec, format: "KBANK_PCT" }),
    pnd1: await filing({ kind: "PND1", period: "2026-11" }), pnd1a: await filing({ kind: "PND1A", period: "2025" }), sso: await filing({ kind: "SSO110", runId: SA.dec }),
    tax: must(await w.FIL.issueTaxCertificate(SA.ctx, v, { employeeId: SA.E.e1, taxYear: 2025, kind: "ANNUAL" }), "cert").certId as string,
    sal: must(await w.SLIP.issueSalaryCertificate(SA.ctx, v, { employeeId: SA.E.e1, purpose: "BANK" }), "sal").certId as string,
  };
  type Kind = "bank" | "fil" | "tax" | "sal";
  const PATH: Record<Kind, (id: string) => string> = { bank: (i) => `/payroll/bank-files/${i}/content`, fil: (i) => `/payroll/filings/${i}/content`, tax: (i) => `/payroll/tax-certs/${i}/pdf`, sal: (i) => `/payroll/salary-certs/${i}/pdf` };
  const ONE: [Kind, string][] = [["bank", F.csv], ["fil", F.pnd1], ["tax", F.tax], ["sal", F.sal]];
  const scr = async (k: Kind, id: string, ctx = SA.ctx, who = v): Promise<Response> => {
    const req = new Request("http://qc.local/file");
    return k === "bank" ? routes.bank.bankFileGet(req, ctx, who, id) : k === "fil" ? routes.fil.filingFileGet(req, ctx, who, id) : k === "tax" ? routes.fil.taxCertGet(req, ctx, who, id) : routes.sal.salaryCertGet(req, ctx, who, id);
  };
  const files = await mkKey("files", ["hr.files.read"]);
  const count = async (k: Kind, id: string) => Number((await P[{ bank: "hrBankFile", fil: "hrFilingFile", tax: "hrTaxCertificate", sal: "hrSalaryCertificate" }[k]].findFirst({ where: { id } })).downloads);
  const get = (k: Kind, id: string, key = files) => rest(key, "GET", PATH[k](id));

  // ── D1 ──
  {
    const bad: string[] = [];
    const all: [string, Kind, string][] = [["csv", "bank", F.csv], ["xlsx", "bank", F.xlsx], ["kbank", "bank", F.kbank], ["pnd1", "fil", F.pnd1], ["pnd1a", "fil", F.pnd1a], ["sso", "fil", F.sso], ["tax", "tax", F.tax], ["sal", "sal", F.sal]];
    let personal = 0;
    for (const [n, k, id] of all) {
      const s = await scr(k, id);
      const want = Buffer.from(await s.arrayBuffer());
      const r = await get(k, id);
      const d = r.body.data ?? {};
      const got = Buffer.from(String(d.contentBase64 ?? ""), "base64");
      const pdf = k === "tax" || k === "sal";
      const name = /filename="([^"]+)"/.exec(s.headers.get("content-disposition") ?? "")?.[1];
      const row = k === "bank" ? await P.hrBankFile.findFirst({ where: { id } }) : k === "fil" ? await P.hrFilingFile.findFirst({ where: { id } }) : null;
      const okBytes = pdf ? got.subarray(0, 5).toString() === "%PDF-" && still(got).length > 5_000 && still(got) === still(want) : got.equals(want) && row.sha256 === d.sha256;
      if (s.status !== 200 || r.st !== 200 || !okBytes || d.contentType !== s.headers.get("content-type") || d.filename !== name || d.sha256 !== sha(got) || d.bytes !== got.length || got.length < 50 || srt(Object.keys(d)) !== srt(["filename", "contentType", "contentBase64", "sha256", "bytes", ...(k === "tax" ? ["outdated"] : k === "sal" ? ["latest", "outdated"] : ["latest"])]) || (k !== "tax" && d.latest !== (n !== "csv" && n !== "xlsx")) || (k !== "bank" && k !== "fil" && d.outdated !== false)) bad.push(`${n}: ${s.status}/${r.code} ${got.length}/${want.length} ${d.contentType} ${d.filename}/${name} ${pdf ? firstDiff(still(got), still(want)) : ""}`);
      const text = got.toString("latin1");
      if ((n === "csv" && text.includes(ACCT.e1)) || (n === "kbank" && text.includes(ACCT.debit)) || (n === "pnd1" && text.includes(NID.e1))) personal++;
    }
    // ความเป็นปัจจุบัน: แบบยื่นซ้ำงวดเดิม ⇒ ใบเก่าไม่ใช่ใบล่าสุด · ยอดของปีเปลี่ยน/รอบต้นทางถูกกลับ/มีใบใหม่กว่า ⇒ ใบรับรองบอก
    const again = await filing({ kind: "PND1", period: "2026-11" });
    const fl = async (k: Kind, id: string) => { const d = (await get(k, id)).body.data ?? {}; return `${d.latest}/${d.outdated}`; };
    const flags = [await fl("fil", F.pnd1), await fl("fil", again)];
    await P.hrFilingFile.deleteMany({ where: { id: again } });
    const it = await P.hrPayrollItem.findFirst({ where: { runId: SA.dec25, employeeId: SA.E.e1 } });
    await P.hrPayrollItem.update({ where: { id: it.id }, data: { whtSatang: it.whtSatang + 100 } });
    flags.push(await fl("tax", F.tax));
    await P.hrPayrollItem.update({ where: { id: it.id }, data: { whtSatang: it.whtSatang } });
    flags.push(await fl("tax", F.tax));
    const sal = await P.hrSalaryCertificate.findFirst({ where: { id: F.sal } });
    const src = sal.contentJson.salary.runId as string;
    const was = (await P.hrPayrollRun.findFirst({ where: { id: src } })).status;
    await P.hrPayrollRun.update({ where: { id: src }, data: { status: "REVERSED" } });
    flags.push(await fl("sal", F.sal));
    await P.hrPayrollRun.update({ where: { id: src }, data: { status: was } });
    const { id: _i, createdAt: _c, updatedAt: _u, ...copy } = sal;
    const newer = await P.hrSalaryCertificate.create({ data: { ...copy, docNo: `${sal.docNo}X`, issuedAt: new Date(sal.issuedAt.getTime() + 1000) } });
    flags.push(await fl("sal", F.sal));
    await P.hrSalaryCertificate.delete({ where: { id: newer.id } });
    flags.push(await fl("sal", F.sal));
    ck("D1", { all: bad.length === 0, flags: canon(flags) === canon(["false/undefined", "true/undefined", "undefined/true", "undefined/false", "true/true", "false/false", "true/false"]), whole: personal === 3 }, `${personal} ${flags} ${bad.join(" | ")}`);
  }
  // ── D2 ──
  {
    const bad: string[] = [];
    const others = [...new Set(["hr-read", "hr-leave", "hr-operate", "hr-admin", "hr-payroll-read", "hr-payroll-manage"].flatMap((b) => bundle(b)))].filter((s) => s !== "hr.files.read");
    const keys = [await mkKey("allbut", others), ...(await Promise.all(["hr-read", "hr-leave", "hr-operate", "hr-admin", "hr-payroll-read"].map((b) => mkKey(b, bundle(b)))))];
    const before = await Promise.all(ONE.map(([k, id]) => count(k, id)));
    for (const k of keys) for (const [kind, id] of ONE) {
      const r = await get(kind, id, k);
      if (r.code !== "403:scope_missing" || r.raw.includes("contentBase64")) bad.push(`${k.scopes.length}/${kind}: ${r.code}`);
    }
    const reach = [await rest(files, "GET", "/payroll/tax-certs?taxYear=2025"), await rest(files, "GET", "/payroll/bank-settings"), await rest(files, "GET", "/employees"), await rest(files, "POST", `/payroll/runs/${SA.dec}/bank-files`, { format: "CSV" })];
    ck("D2", { all: bad.length === 0, wide: ["hr.payrun.read", "hr.payroll.read", "hr.payroll.write", "hr.payroll.pay"].every((s) => others.includes(s)), narrow: reach.every((r) => r.code === "403:scope_missing"), none: canon(before) === canon(await Promise.all(ONE.map(([k, id]) => count(k, id)))) }, `${bad.join(" ")} ${reach.map((r) => r.code)}`);
  }
  // ── D3 ──
  {
    const KEYS = (await import("@/lib/modules/hr/api/keys")) as Any;
    const auth = { user: { id: W.owner.id }, active: { tenantId: TA, role: "OWNER", unitAccess: [], permissions: {} } };
    const iss = (o: Any) => KEYS.issueHrApiKey(auth, { systemId: A, name: `ไฟล์ ${tag}`, scopes: ["hr.files.read"], ...o });
    const [noConsent, noEnd, good] = [await iss({ ttlDays: 30 }), await iss({ ttlDays: 0, payConsent: true }), await iss({ ttlDays: 30, payConsent: true })];
    const g = { id: good.keyId, raw: good.rawKey, scopes: ["hr.files.read"], sys: A, tid: TA };
    w.keyIds.push(good.keyId);
    const r1 = await get("fil", F.pnd1, g);
    await P.apiKey.update({ where: { id: good.keyId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const r2 = await get("fil", F.pnd1, g);
    await P.apiKey.update({ where: { id: good.keyId }, data: { expiresAt: new Date(Date.now() + 1e8), revokedAt: new Date() } });
    const r3 = await get("fil", F.pnd1, g);
    const byCo = await mkKey("co", ["hr.files.read"], A, W.co);
    await w.setMem(W.co, "MANAGER", ["*"], { "hr.payroll.read": true, "hr.payroll.pay": true });
    const r4 = await get("fil", F.pnd1, byCo);
    await w.setMem(W.co, "OWNER", [], {});
    ck("D3", { consent: noConsent.ok === false && noEnd.ok === false && good.ok === true, live: r1.st === 200, expired: r2.st === 401, revoked: r3.st === 401, demoted: r4.code === "403:forbidden", none: ![r2, r3, r4].some((r) => r.raw.includes("contentBase64")) }, [r1, r2, r3, r4].map((r) => r.code).join());
  }
  // ── D4 ──
  {
    const names = ((await w.mcp(w.K.full, "tools/list")).tools ?? []) as Any[];
    const onlyFiles = ((await w.mcp(files, "tools/list")).tools ?? []) as Any[];
    const TOOLS = (await import("@/lib/ai/tools")) as Any;
    // รายชื่อเครื่องมือจริงของผู้ช่วย: ทะเบียนที่ runTool ใช้ + ชุดที่ยื่นให้เจ้าของร้านคนนี้ + ทุกสกิล (มีตัวควบคุมว่าอ่านรายการถูกตัว)
    const SK = (await import("@/lib/ai/skills")) as Any;
    const all = TOOLS.toolRegistry() as Any[];
    const real = [...all.map((t) => String(t.def.name)), ...(SK.SKILLS as Any[]).flatMap((s) => s.tools as string[])];
    const hr = all.map((t) => t.def).filter((d) => /^hr_/.test(d.name));
    const control = real.includes("hr_bank_files_create") && real.includes("hr_tax_certs_list") && real.length > 50 && hr.length > 30;
    const list = JSON.stringify(names) + JSON.stringify(hr);
    const leaky = real.filter((n) => /download|_pdf$|files?_get$|file_content/i.test(n) && /^hr_/.test(n));
    const bad: string[] = [];
    for (const n of ["bankFiles.download", "hr_bank_files_download", "hr_bank_files_get", "hr_filings_download", "hr_tax_certs_download", "hr_tax_certs_pdf", "hr_salary_certs_download"]) {
      const r = await w.mcp(w.K.full, "tools/call", { name: n, arguments: { fileId: F.csv, certId: F.tax, intent: "qc" } });
      const t = await tool(W.owner, n, { fileId: F.csv, certId: F.tax });
      if (!(r.isError || r.error) || typeof t.error !== "string" || JSON.stringify([r, t]).includes("contentBase64")) bad.push(n);
    }
    const ACT = (await import("@/lib/modules/hr/api/actor")) as Any;
    const RUN = (await import("@/lib/api/run")) as Any;
    const person = await ACT.loadHrPerson(TA, W.owner.id);
    const got: string[] = [];
    for (const o of w.REG.HR_OPS.filter((x: Any) => x.action === "hr.files.read")) for (const kind of ["assistant", "user"]) {
      try {
        await RUN.runOpAsActor(o, ACT.hrPersonActor(kind, SA.ctx, person, o), { input: {}, params: { fileId: F.csv, certId: F.tax }, requestId: "qc" });
        got.push(`${kind}/${o.id}`);
      } catch (e) {
        if ((e as Any).status !== 403) got.push(`${o.id}:${errText(e)}`);
      }
    }
    const key = await ACT.hrToolKeyActor(TA, w.K.full.id);
    ck("D4", { control, leaky: leaky.length === 0, list: names.length > 5 && !names.some((t) => /download|pdf|file_get|files_get/i.test(t.name) || /contentBase64|hr\.files\.read/.test(JSON.stringify(t))) && !/contentBase64/.test(list), files: !onlyFiles.some((t) => /^hr_/.test(t.name)), call: bad.length === 0, person: got.length === 0, all4: w.REG.HR_OPS.filter((x: Any) => x.action === "hr.files.read").every((o: Any) => !o.tool && o.hr.channel === "rest"), key: !!key }, `${names.length} real=${real.length} ${leaky} ${bad} ${got}`);
  }
  // ── D5 ──
  {
    const bad: string[] = [];
    const farIds: Record<Kind, string[]> = { bank: [], fil: [], tax: [], sal: [] };
    for (const f of [FAR.x, FAR.y]) {
      const o = V(f.owner);
      farIds.bank.push(await bank({ runId: f.run, format: "CSV" }, f.ctx, o));
      farIds.fil.push(await filing({ kind: "PND1", period: "2025-12" }, f.ctx, o));
      farIds.tax.push(must(await w.FIL.issueTaxCertificate(f.ctx, o, { employeeId: f.E.e1, taxYear: 2025, kind: "ANNUAL" }), "x").certId);
      farIds.sal.push(must(await w.SLIP.issueSalaryCertificate(f.ctx, o, { employeeId: f.E.e1, purpose: "BANK" }), "x").certId);
    }
    const cross: Record<Kind, string> = { bank: F.pnd1, fil: F.csv, tax: F.sal, sal: F.tax };
    for (const [k] of ONE) {
      const rs = [] as string[];
      for (const id of [...farIds[k], "cnope123", cross[k]]) {
        const r = await get(k, id);
        rs.push(canon({ ...r.body, requestId: 0, st: r.st }));
        const s = await scr(k, id);
        if (s.status !== 404) bad.push(`${k} screen ${s.status}`);
      }
      if (new Set(rs).size !== 1 || !rs[0]!.includes('"not_found"')) bad.push(`${k}: ${[...new Set(rs)].join(" / ").slice(0, 300)}`);
    }
    // ไฟล์ใหญ่ของร้าน/ระบบอื่น: ยังเป็น 404 เดียวกัน (ด่านขนาดไม่บอกว่ามีไฟล์)
    for (const id of farIds.bank) {
      await P.hrBankFile.updateMany({ where: { id }, data: { byteLength: 9_000_000 } });
      const r = await get("bank", id);
      if (r.code !== "404:not_found") bad.push(`big far ${r.code}`);
    }
    await P.hrBankFile.updateMany({ where: { id: { in: farIds.bank } }, data: { byteLength: 500 } });
    const kx = await mkKey("sysx", ["hr.files.read"], X);
    const kr = [] as string[];
    for (const [k, id] of ONE) kr.push((await get(k, id, kx)).code);
    const own = await get("fil", farIds.fil[0]!, kx);
    ck("D5", { all: bad.length === 0, other: kr.every((c) => c === "404:not_found"), own: own.st === 200 }, `${bad.slice(0, 3)} ${kr} ${own.code}`);
  }
  // ── D6 D7 ──
  {
    const bad: string[] = [];
    const refusal = async (label: string, k: Kind, id: string, code: string, on: () => Promise<unknown>, off: () => Promise<unknown>) => {
      const n0 = await count(k, id);
      await on();
      const a0 = await P.auditLog.count({ where: { tenantId: TA } });
      const r = await get(k, id);
      const a1 = await P.auditLog.count({ where: { tenantId: TA } });
      const s = await scr(k, id);
      await off();
      if (r.code !== "409:state_conflict" || r.hint !== `code=${code}` || ![409, 410].includes(s.status) || r.raw.includes("contentBase64") || a0 !== a1 || (await count(k, id)) !== n0) bad.push(`${label}: ${r.code} ${r.hint} screen ${s.status} audit ${a0}/${a1}`);
    };
    const upd = (m: string, where: Any, data: Any) => () => P[m].updateMany({ where, data });
    const week = new Date(Date.now() + 6 * 86_400_000);
    const past = new Date(Date.now() - 1000);
    await refusal("bank expired", "bank", F.csv, "EXPIRED", upd("hrBankFile", { id: F.csv }, { expiresAt: past }), upd("hrBankFile", { id: F.csv }, { expiresAt: week }));
    await refusal("filing expired", "fil", F.pnd1, "EXPIRED", upd("hrFilingFile", { id: F.pnd1 }, { expiresAt: past }), upd("hrFilingFile", { id: F.pnd1 }, { expiresAt: week }));
    await refusal("bank changed", "bank", F.csv, "CHANGED", upd("hrEmployee", { id: SA.E.e1 }, { bankAccountNo: "9990001112" }), upd("hrEmployee", { id: SA.E.e1 }, { bankAccountNo: ACCT.e1 }));
    await refusal("filing changed", "fil", F.pnd1, "CHANGED", upd("hrFilingPerson", { employeeId: SA.E.e1 }, { lastName: "เปลี่ยน" }), upd("hrFilingPerson", { employeeId: SA.E.e1 }, { lastName: "หนึ่งดี" }));
    await refusal("bank reversed", "bank", F.csv, "STATUS", upd("hrPayrollRun", { id: SA.dec }, { status: "REVERSED" }), upd("hrPayrollRun", { id: SA.dec }, { status: "APPROVED" }));
    await refusal("sso reversed", "fil", F.sso, "STATUS", upd("hrPayrollRun", { id: SA.dec }, { status: "REVERSED" }), upd("hrPayrollRun", { id: SA.dec }, { status: "APPROVED" }));
    await refusal("format off", "bank", F.kbank, "FORMAT_OFF", upd("hrBankProfile", { systemId: A }, { formatsEnabled: [] }), upd("hrBankProfile", { systemId: A }, { formatsEnabled: ["KBANK_PCT"] }));
    const VOID = { voidedAt: new Date(), voidedById: W.owner.id, voidReason: "qc" };
    const LIVE = { voidedAt: null, voidedById: null, voidReason: null };
    for (const [k, m, id] of [["tax", "hrTaxCertificate", F.tax], ["sal", "hrSalaryCertificate", F.sal]] as [Kind, string, string][]) {
      await refusal(`${k} void`, k, id, "VOIDED", upd(m, { id }, VOID), upd(m, { id }, LIVE));
      const row = await P[m].findFirst({ where: { id } });
      await refusal(`${k} tampered`, k, id, "CERT_CHANGED", upd(m, { id }, { contentJson: { ...row.contentJson, signerName: "ปลอม" } }), upd(m, { id }, { contentJson: row.contentJson }));
    }
    chk("D6", bad.length === 0, "same decision", bad.slice(0, 5).join(" | ") || "11 cases");

    const t0 = new Date(Date.now() - 50);
    await new Promise((r) => setTimeout(r, 60));
    const bad7: string[] = [];
    const target = { bank: "HrBankFile", fil: "HrFilingFile", tax: "HrTaxCertificate", sal: "HrSalaryCertificate" } as const;
    const svc = { bank: "hr.bankfile.download", fil: "hr.filing.download", tax: "hr.taxcert.download", sal: "hr.salarycert.download" } as const;
    for (const [k, id] of ONE) {
      const n0 = await count(k, id);
      const t = new Date();
      const r = await get(k, id);
      const au = (await P.auditLog.findMany({ where: { tenantId: TA, createdAt: { gte: t } } })) as Any[];
      const mine = au.filter((x) => x.action === "hr.api.file.download");
      const m = mine[0];
      if (r.st !== 200 || (await count(k, id)) !== n0 + 1 || mine.length !== 1 || m.actorType !== "API_KEY" || m.targetType !== target[k] || m.targetId !== id || m.after.keyId !== files.id || srt(Object.keys(m.after)) !== srt(["opId", "keyId", "bytes"]) || au.filter((x) => x.action === svc[k]).length !== 1) bad7.push(`${k}: ${r.code} ${JSON.stringify(au.map((x) => [x.action, x.after]))}`);
    }
    const logs = JSON.stringify([await P.auditLog.findMany({ where: { tenantId: TA, createdAt: { gte: t0 } } }), await P.mcpCallLog.findMany({ where: { tenantId: TA } })]);
    const opsLog = JSON.stringify((await P.opsLog?.findMany?.({ where: { createdAt: { gte: t0 } } }).catch(() => [])) ?? []);
    const secrets = [...Object.values(ACCT), ...Object.values(NID), PAYER.taxId, PAYER.ssoAccountNo, `เอกชัย ${tag}`, "EKACHAI", ".csv", ".pdf", "PND1_", "base64"];
    ck("D7", { rows: bad7.length === 0, clean: !secrets.some((s) => logs.includes(s) || (opsLog.includes(s) && /^\d{10,13}$/.test(s))) }, `${bad7.slice(0, 2).join(" | ")} ${secrets.filter((s) => logs.includes(s))}`);
  }
  // ── D8 ──
  {
    const bad: string[] = [];
    for (const [k, id] of ONE) for (const r of [await get(k, id), await get(k, "cnope123"), await get(k, id, w.K.full.scopes.length ? await mkKey(`n${k}`, ["hr.employee.read"]) : files)]) if (r.headers.get("cache-control") !== "no-store" || r.headers.get("x-content-type-options") !== "nosniff") bad.push(`${k}:${r.code}:${r.headers.get("cache-control")}`);
    const RT = (await import("@/app/api/v1/hr/[...path]/route")) as Any;
    const malformed = [];
    for (const [m, path] of [["GET", ["payroll", "bank-files", "%E0%A4%A", "content"]], ["GET", ["employees", "%"]], ["POST", ["payroll", "runs", "%zz", "bank-files"]]] as [string, string[]][]) for (const h of [{ authorization: `Bearer ${files.raw}` }, {}] as Record<string, string>[]) {
      const r = (await RT[m](new Request("http://x/api/v1/hr/x", { method: m, headers: { ...h, "content-type": "application/json" }, ...(m === "GET" ? {} : { body: "{}" }) }), { params: Promise.resolve({ path }) })) as Response;
      const b = await r.json().catch(() => ({}));
      malformed.push(`${r.status}:${b.error?.code}:${!!b.requestId}`);
    }
    const plain = await rest(w.K.full, "GET", "/payroll/bank-settings");
    const M = (await import("@/lib/modules/hr/api/ops/files-download")) as Any;
    const n0 = [await count("bank", F.csv), await count("fil", F.pnd1)];
    await P.hrBankFile.updateMany({ where: { id: F.csv }, data: { byteLength: M.FILE_MAX_BYTES + 1 } });
    await P.hrFilingFile.updateMany({ where: { id: F.pnd1 }, data: { byteLength: M.FILE_MAX_BYTES + 1 } });
    const big = [await get("bank", F.csv), await get("fil", F.pnd1)];
    const edge = [M.FILE_MAX_BYTES, M.FILE_MAX_BYTES + 1].map((n) => { try { M.assertFileSize(n); return "ok"; } catch (e) { return `${(e as Any).status}`; } });
    ck("D8", { malformed: malformed.length === 6 && malformed.every((x) => x === "400:validation:true"), store: bad.length === 0, plain: plain.st === 200 && plain.headers.get("cache-control") === null, big: big.every((r) => r.code === "422:unprocessable" && r.hint === "code=FILE_TOO_LARGE"), edge: canon(edge) === canon(["ok", "422"]), fits: M.FILE_MAX_BYTES * 4 / 3 < 4_500_000, count: canon(n0) === canon([await count("bank", F.csv), await count("fil", F.pnd1)]) }, `${bad.slice(0, 4)} ${big.map((r) => `${r.code} ${r.hint}`)} ${edge} ${malformed}`);
  }
  // ── D9 ──
  {
    const spec = ((await (await ((await import("@/app/api/v1/hr/openapi.json/route")) as Any).GET(new Request("http://x/api/v1/hr/openapi.json"))).json()) as Any).paths as Any;
    const at = Object.entries(spec).filter(([p]) => /\/(content|pdf)$/.test(p) && /payroll/.test(p)).map(([p, o]) => [p, (o as Any).get] as const);
    ck("D9", { four: at.length === 4, scope: at.every(([, g]) => g?.["x-shark-scope"] === "hr.files.read"), noTool: at.every(([, g]) => !g?.["x-shark-tool"]), text: at.every(([, g]) => /contentBase64, sha256, bytes, (latest|outdated)/.test(`${g?.summary} ${g?.description}`)) }, JSON.stringify(at).slice(0, 500));
  }
}

let crashed = "";
try {
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
const ids = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of ids) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
