// QC HR VIS-5e · fix round 2 (3 Dec) — checks F2-* of qc-hr-vis-5e.mts · ORACLE-EDIT (HR VIS-5e · controller) 3 Dec ◂
//   rulings F2-1 (holiday-year field = HrYearField) and F2-3 (requestLeaveAction: refusal = result · leave form only for viewers the action serves) of ledger/hr-briefs/hr-brief-VIS-5e-FIX.md "Fix round 2" ·
//   judged on what the real pages render and the real action answers (Next request scope + lane DB) · judges opened: A_SET_SWAPS (core lib) · D_NAMED (core lib) · contract + candidates: ledger/wo-notes/hr-VIS-5e-FIX2-oracle.md
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { retiredAt, retiredLine } from "./qc-hr-retired.mjs"; // ORACLE-EDIT (HR LEAVE-CAP · oracle pass 2 · COMMON §H.1) 8 Dec ▸ register of retired scope judges ◂
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { type Any, type Def, rd, errText, fileAt, stripComments, qc4Env, makeFixtures, cleanupFx, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { A_SET, A_SET_YEAR_LINE, D_ACT, aSettingsPageOk, dFnsOk, dTops, hunksAt, hunksTextPos, pinnedBase, vis5eOk, flatJ, TH, EN, type HkP } from "./qc-hr-vis-5e-lib.mjs";
import { tv2Only, tv2View, tv2Lost, tv2LostAt } from "./qc-hr-tenant-v2-set.mjs"; // ORACLE-EDIT (HR TENANT-V2 · controller) 4 Dec ▸ shared predicate "TENANT-V2 change set" ◂
import { renderPage, inScope, hostActions, textOfHtml, unent, type Rendered } from "./qc-hr-vis-5-lib.mjs";
import { F3_DEFS, f3Run } from "./qc-hr-vis-5e-fix3-lib.mjs"; // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec ▸ fix round 3 (F3-*) rides on this section ◂

/** head fix round 2 starts from (builder head of the fix round) — env QC_VIS5E_FIX2_BASE */
export const VIS5E_FIX2_BASE = "3608101531686ae1b6a24df8b13a5a427d174f7b";
/** message block of the request-leave result codes (th value = the refusal sentence, byte for byte) */
export const REQ_BLOCK = "hr.leave.requestMsg";
/** existing sentences that may stand for «no permission» (same two as fix-round row 7) */
export const NOPERM_KEYS = ["hr.hub.noAccess"]; // ruling after the round-2 oracle: this sentence, not hr.ytd.err_NO
/** refusal sentences a request can meet today (ruling 3): names in leave-rules.ts LEAVE_TEXT · time-rules.ts TIME_RULE_TEXT · constants of service.ts / actions.ts */
export const REQ_RULES = { leave: ["policyNf", "halfNotAllowed", "hoursNotAllowed", "hoursBad", "halfAndHours", "crossYear", "outOfEmployment", "noStart", "notEligible", "overlap", "zeroDays", "balance"], time: ["badDay", "leaveRange", "halfDayRange", "leaveTooLong"], consts: ["LEAVE_EMPLOYEE_NOT_FOUND", "LEAVE_EMPLOYEE_ENDED", "LEAVE_NO_REQUESTER", "LEAVE_NO_EMPLOYEE"] };
const d = (id: string, g: string, sev: "C" | "M", base: "RED" | "GREEN", t: string): Def => [id, g, sev === "C" ? "CRITICAL" : "MAJOR", base, t];
export const F2_DEFS: Def[] = [
 d("F2-N1", "fix-2 judges", "C", "GREEN", "[pure] [control] dFnsOk on the REAL actions.ts of the fix-2 base: a marked change inside requestLeaveAction (+ a new private helper) accepted · refused: unmarked · lane-A marker · decideLeaveAction · LEAVE_NO_EMPLOYEE text · a new export · [live] actions.ts and the settings page are unchanged or accepted by their judges (the year-swap controls live in A-N3)"),
 d("F2-S1", "F2-3 · freeze", "C", "GREEN", "[static] [control] actions.ts vs the fix-2 base: ONLY requestLeaveAction differs (imports / new private helpers / types allowed) · inside it: first test of hr.leave.request before any form read · leaveOnBehalf from privacy.ts · hrTarget · employeeOfUser(own) · the requestLeave(ctx, {…}) call text identical · no transaction / db client of its own · service.ts · leave.ts · leave-rules.ts · privacy.ts · core/rbac.ts byte-identical"),
 d("F2-S2", "F2-1 · page", "M", "RED", "[static] hr/settings/page.tsx: <HrYearField name=\"year\" defaultValue={String(year)} testId=\"hr-settings-holiday-year\"> · no native year input left · vs the fix-2 base the page differs by exactly that one line (+ the date-fields import line)"),
 d("F2-Y1", "F2-1 · shown / submitted", "M", "RED", "[db] settings page ?tab=holidays&year=2031 as owner: the visible field (test id hr-settings-holiday-year) shows 2574 on th and 2031 on en · the GET form submits exactly one year = 2031 (C.E.) on both · tab=holidays kept · [pure] typing 2575 (th) / 2032 (en) submits 2032"),
 d("F2-M1", "F2-3 · messages", "M", "RED", `[static] ${REQ_BLOCK}.<code> in th + en (same keys): a code for EACH of the ${REQ_RULES.leave.length + REQ_RULES.time.length + REQ_RULES.consts.length} refusal sentences a request can meet today (LEAVE_TEXT ${REQ_RULES.leave.join(" · ")} · TIME_RULE_TEXT ${REQ_RULES.time.join(" · ")} · ${REQ_RULES.consts.join(" · ")}), th = that sentence byte for byte · one code whose th = th of ${NOPERM_KEYS[0]} · code «paid» = th and en of hr.leave.cancelMsg.paid (ruling G2) · code «failed» for a leave refusal with any other text, th = th of hr.leave.cancelMsg.failed · EVERY th value of the block is a sentence the fix-2 base already has · en: the no-permission code = English (no Thai, ≤ 100 characters) · the refusal codes = the Thai sentence itself or English ≤ 100 characters`),
 d("F2-L1", "F2-3a · form matrix", "C", "RED", "[db] leave page, COMMON §C.2 viewers: request form shown to owner · manager · staff with request + decide keys (with the employee picker) and to the linked employee with hr.leave.request (no picker) — as today · NOT shown to a linked employee without the key (payroll officer · leave reader) nor to an on-behalf viewer without the key (hr.employee.create only): there the page prints the existing no-permission sentence (th · en) · unlinked viewers have no form, as today · plain member / other tenant = 404, as today"),
 d("F2-L2", "F2-3b · no permission", "C", "RED", "[db] requestLeaveAction by 5 viewers without hr.leave.request (linked payroll officer · linked leave reader · hr.employee.create holder posting another employee · plain member · member of another tenant) + an empty form + an unknown employee id + the SECOND key test (holder of the keys whose branch list passes the HR scope but not the core unit test, filing for an employee of that branch): returns { ok: false, code, reason } (no throw) · ONE byte-identical answer for all · th of the code = reason = th of hr.hub.noAccess · no key name / unit id in it · nothing written"),
 d("F2-L3", "F2-3b · overlap", "C", "RED", "[db] a second request on dates that already carry a pending leave (own · on behalf): { ok: false, code, reason } — reason = the overlap sentence of leave-rules.ts · th of the code = reason · code ≠ the no-permission code · no new leave / approval request / event"),
 d("F2-L4", "F2-3 · success rows", "C", "GREEN", "[db] [control] success (own · on behalf by the manager), shop with an approval chain: exactly one leave (PENDING · posted employeeId of a plain employee ignored · filedById null / = manager) + exactly one PENDING approval request + one hr.leave.submitted event · the stored leave row equals, column for column, the row the service itself writes for the same input"),
 d("F2-L5", "F2-3 · success result", "M", "RED", "[db] the same success calls return exactly { ok: true }"),
 d("F2-L6", "F2-3 · every leave refusal", "C", "RED", "[db] every refusal that is an HrLeaveRequestError today is RETURNED { ok: false, code, reason } — reason = today's sentence (asked from the service itself for the same input), th of the code = reason, nothing written: not linked to an employee · to-date before from-date · half day over two days · hours on a type without hours · unknown leave type · employee ended · employee not found · outside the employment dates · all days are holidays · paid period of an owner's own leave (code «paid», ruling G2) · G1: an HrBranchError of the target lookup (branch manager: employee on loan with the leave day outside the loan · employee of another branch) = the no-permission result, byte-identical to F2-L2's, no unit id · [control] the same manager files inside the loan · a form without dates neither throws nor writes"),
 d("F2-L7", "F2-3 · on screen", "C", "RED", "[db] the request form of the real leave page, pressed: overlap → redirect to the leave page with a code only (no sentence in the URL) and the page that opens shows the overlap sentence once more in role=alert (th · en text of the code) · the same form pressed by a viewer without the key → the no-permission sentence the same way · a rule refusal (to-date before from-date) the same way · EVERY code of the block is on the page's allowlist (the page prints its th text in role=alert) · an unknown / free-text code shows nothing · success → no alert, one new leave"),
 d("F2-Z1", "residue", "M", "GREEN", "[db] fix-round-2 fixtures removed"),
];
F2_DEFS.push(...F3_DEFS); // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec ◂ fix round 3
type Chk = (id: string, ok: boolean, want: string, got: string) => void;
type Res = { kind: "RET" | "THROW" | "REDIRECT"; v?: unknown; name?: string; msg?: string; url?: string };
const L = (xs: string[], n = 6) => xs.slice(0, n).join(" | ") || "ok";
const j = (p: string | null): Any => { try { return JSON.parse(p ?? "{}"); } catch { return {}; } };
const THAI = /[ก-ฺเ-๛]/;
const fnOf = (src: string, name: string) => dTops(src).find((t) => t.kind === "fn" && t.name === name)?.text ?? "";
const show = (r: Res) => (r.kind === "RET" ? `RET ${JSON.stringify(r.v) ?? "undefined"}` : r.kind === "REDIRECT" ? `REDIRECT ${r.url}` : `THROW ${r.name}: ${r.msg}`).slice(0, 150);
/** -U0 hunks (with positions) between two texts */
function diffT(a: string, b: string): HkP[] {
 const dir = mkdtempSync(join(tmpdir(), "qc-v5e-f2-")), fa = join(dir, "a.ts"), fb = join(dir, "b.ts");
 try { writeFileSync(fa, a); writeFileSync(fb, b); let out = ""; try { out = execFileSync("git", ["diff", "--no-index", "-U0", fa, fb], { encoding: "utf8" }); } catch (e) { out = String((e as { stdout?: string }).stdout ?? ""); } return hunksTextPos(out); } finally { rmSync(dir, { recursive: true, force: true }); }
}
/** pure: what the fix-2 base forbids in actions.ts ([] = only requestLeaveAction differs) */
export function f2ActsDiff(pin: string, now: string): string[] {
 const B = dTops(pin), N = dTops(now), nk = new Map(N.map((t) => [t.key, t])), bk = new Set(B.map((t) => t.key)), bad: string[] = [];
 for (const t of B) { if (t.kind === "import") continue; const n = nk.get(t.key); if (!n) bad.push(`${t.key.slice(0, 40)} gone`); else if (t.key !== "fn:requestLeaveAction" && n.full !== t.full) bad.push(`${t.key.slice(0, 40)} changed`); }
 for (const t of N) if (!bk.has(t.key) && t.kind !== "import" && t.exported && t.kind !== "type") bad.push(`new export ${t.key.slice(0, 40)}`);
 return bad;
}
/** sentences the product already has at `pin`: th message values · string constants / rule texts of the leave sources */
function existing(pin: string): Set<string> {
 const out = new Set<string>(Object.values(flatJ(j(fileAt(pin, TH)))).filter((v): v is string => typeof v === "string"));
 for (const f of ["src/lib/modules/hr/leave-rules.ts", "src/lib/modules/hr/time-rules.ts", "src/lib/modules/hr/service.ts", D_ACT]) for (const m of (fileAt(pin, f) ?? "").matchAll(/(?:^|\n)\s*(?:export )?(?:const \w+ =|\w+:) "([^"\n]*)"[,;]?/g)) out.add(m[1]!);
 return out;
}
const formOf = (html: string) => { const at = html.indexOf('name="toDate"'), s = at < 0 ? -1 : html.lastIndexOf("<form", at); return s < 0 ? "" : html.slice(s, html.indexOf("</form>", at) + 7); };
const alerts = (html: string) => [...html.matchAll(/<(p|div|section|span|li)\b[^>]*\srole="alert"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => textOfHtml(m[2]!));
/** does a (not yet resolved) React element tree hold a field with this name */
const hasField = (n: Any, name: string, depth = 0): boolean => !!n && depth < 60 && (Array.isArray(n) ? n.some((x) => hasField(x, name, depth + 1)) : typeof n === "object" && !!n.props && (n.props.name === name || hasField(n.props.children, name, depth + 1)));

export async function f2Run(x: { BASE: string; chk: Chk; imp: (s: string) => Promise<Any>; SUITE: string }): Promise<void> {
 const { BASE, chk, imp, SUITE } = x, PIN = pinnedBase(VIS5E_FIX2_BASE, BASE, "QC_VIS5E_FIX2_BASE"), at = (f: string) => fileAt(PIN, f) ?? "";
 const thN = flatJ(j(rd(TH))), enN = flatJ(j(rd(EN))), thP = flatJ(j(at(TH))), acts0 = at(D_ACT), actsN = rd(D_ACT), code = (s: string) => stripComments(s);
 const OVERLAP = /\n\s*overlap: "([^"\n]*)"/.exec(at("src/lib/modules/hr/leave-rules.ts"))?.[1] ?? "∅overlap", NOPERM = NOPERM_KEYS.map((k) => String(thP[k] ?? `∅${k}`)), NO_EMP = /const LEAVE_NO_EMPLOYEE = "([^"\n]*)"/.exec(acts0)?.[1] ?? "∅noEmp";
 const txtOf = (f: string, n: string, c = false) => (c ? new RegExp(`const ${n} = "([^"\\n]*)"`) : new RegExp(`\\n\\s*${n}: "((?:[^"\\\\\\n]|\\\\.)*)"`)).exec(at(f))?.[1]?.replace(/\\"/g, '"') ?? `∅${n}`;
 const NEED: [string, string][] = [...REQ_RULES.leave.map((n) => [n, txtOf("src/lib/modules/hr/leave-rules.ts", n)] as [string, string]), ...REQ_RULES.time.map((n) => [n, txtOf("src/lib/modules/hr/time-rules.ts", n)] as [string, string]), ...REQ_RULES.consts.map((n) => [n, txtOf(n === "LEAVE_NO_EMPLOYEE" ? D_ACT : "src/lib/modules/hr/service.ts", n, true)] as [string, string])];
 // F2-N1
 {
  const M = " // HR VIS-5e · D ◂", G = '  assertHrCan(auth, "hr.leave.request");\n  const onBehalf', judge = (b: string, mk = M) => dFnsOk(D_ACT, acts0, b, diffT(acts0, b));
  const inFn = acts0.replace(G, `  if (!leaveKeyOk(auth)) return { ok: false, code: "x", reason: "y" };${M}\n  const onBehalf`), bad: string[] = [];
  const acc: [string, true | string][] = [["body", judge(inFn)], ["body+helper", judge(inFn.replace("// ── อนุมัติ/ปฏิเสธการลา", `function leaveKeyOk(a: unknown): boolean { return !!a; }${M}\n// ── อนุมัติ/ปฏิเสธการลา`))]];
  const ref: [string, true | string][] = [["same", judge(acts0)], ["unmarked", judge(acts0.replace(G, `  if (!auth) return;\n  const onBehalf`))], ["laneA", judge(acts0.replace(G, `  if (!auth) return; // HR VIS-5e · A ◂\n  const onBehalf`))],
   ["decideLeave", judge(inFn.replace('  const from = String(formData.get("from") ?? "") === "APPROVED" ? "APPROVED" : "PENDING";', `  const from = "PENDING";${M}`))], ["noEmpText", judge(inFn.replace('const LEAVE_NO_EMPLOYEE = "', `const LEAVE_NO_EMPLOYEE = /* x */ "`.replace("/* x */", `/*${M.trim()}*/`)))],
   ["newExport", judge(inFn.replace("// ── อนุมัติ/ปฏิเสธการลา", `export async function requestLeaveCodeAction(): Promise<string> { return ""; }${M}\n// ── อนุมัติ/ปฏิเสธการลา`))]];
  for (const [n, v] of acc) if (v !== true) bad.push(`refused:${n}:${String(v).slice(0, 60)}`);
  for (const [n, v] of ref) if (v === true) bad.push(`accepted:${n}`);
  if (inFn === acts0 || !acts0.includes("// ── อนุมัติ/ปฏิเสธการลา")) bad.push("control patch did not apply");
  if (f2ActsDiff(acts0, inFn).length || !f2ActsDiff(acts0, inFn.replace('const CANCEL_FORM_INVALID = "', 'const CANCEL_FORM_INVALID = "x')).length || !f2ActsDiff(acts0, acts0.replace("  return { ok: true }; // HR VIS-5e · D ◂", "  return { ok: true };")).length) bad.push("f2ActsDiff control");
  { const SV = "src/lib/modules/hr/service.ts", sv0 = at(SV), svN = rd(SV), v = (t: string) => tv2View(D_ACT, t), into = (n: string) => actsN.replace(new RegExp(`(export async function ${n}\\([^\\n]*\\n)`), "$1  void 0;\n"); // ORACLE-EDIT (HR TENANT-V2 · controller) 4 Dec ▸ controls of the F2-S1 view: the set alone passes · a non-set change in the three functions the set touches / in service.ts is still refused ◂
   for (const n of ["attachLeaveFileAction", "leaveAttachmentLinkAction", "cancelLeaveAction"]) { const t = into(n); if (t === actsN) bad.push(`tv2 control patch ${n} did not apply`); else if (!f2ActsDiff(v(acts0), v(t)).some((m) => m.includes(n))) bad.push(`accepted: unmarked line in ${n}`); } // ORACLE-EDIT (HR TENANT-V2 · controller) 4 Dec ◂
   const markedSwap = actsN.replace("  const res = await cancelLeave(", "  const res = await cancelLeave( /* HR TENANT-V2 ▸ control ◂ */ "); if (markedSwap === actsN || !f2ActsDiff(v(acts0), v(markedSwap)).length) bad.push("accepted: marked line replacing a line of cancelLeaveAction"); // ORACLE-EDIT (HR TENANT-V2 · controller) 4 Dec ◂
   const svBad: [string, string][] = [["changed CANCEL_NOT_FOUND string", svN.replace("ไม่พบใบลา หรืออยู่นอกร้านนี้", "ไม่พบใบลา")], ["unmarked line", `${svN}\nconst tv2Control = 1;\n`], ["marked line", `${svN}\nconst tv2Control = 1; // HR TENANT-V2 ▸ control ◂\n`], ["deleted line", svN.split("\n").slice(1).join("\n")]]; // ORACLE-EDIT (HR TENANT-V2 · controller) 4 Dec ◂
   for (const [n, t] of svBad) if (t === svN || tv2View(SV, t) === tv2View(SV, sv0)) bad.push(`accepted: service.ts ${n}`); // ORACLE-EDIT (HR TENANT-V2 · controller) 4 Dec ◂
   if (tv2Lost(D_ACT, actsN, v(actsN)).length === 0 && v(actsN) !== actsN) bad.push("accepted: set lines of the pin removed"); } // ORACLE-EDIT (HR TENANT-V2 · controller) 4 Dec ▸ (only meaningful once the pin holds the set — tv2LostAt in F2-S1) ◂
  const retLive = retiredAt("qc-hr-vis-5e", "F2-N1.live"); if (retLive) console.log(retiredLine(retLive)); /* ORACLE-EDIT (HRAPI-SVC) ▸ F2-N1 [live]: actions.ts freeze RETIRED (COMMON §H.1) · settings page + all pure controls stay ◂ */
  const live = [D_ACT, A_SET].filter((f) => !(retLive && f === D_ACT)).map((f) => (rd(f) === (fileAt(BASE, f) ?? "") || tv2Only(BASE, f) ? true : vis5eOk(BASE, f))).filter((v) => v !== true); /* ORACLE-EDIT (HR TENANT-V2 · controller) 4 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set): F2-N1 live — a file whose whole difference from BASE is the set has no VIS-5e hunk to judge (as d-lib D-S1) ◂ */
  chk("F2-N1", !bad.length && !live.length, "all controls", `${L(bad)} live=${live.join(" · ") || "ok"}`);
 }
 // F2-S1
 {
  const retF2a = retiredAt("qc-hr-vis-5e", "F2-S1.acts"); if (retF2a) console.log(retiredLine(retF2a)); /* ORACLE-EDIT (HR WALK-FIX · COMMON §H.1) 8 Dec ▸ F2-S1: the byte freeze of the other top-level statements of actions.ts (f2ActsDiff) is RETIRED once VIS-5e's merge ab48e25f3 is an ancestor of HEAD · the TENANT-V2 pin lines · inside requestLeaveAction (order requireTenant → hr.leave.request → form reads · both hr.leave.request tests · leaveOnBehalf · hrTarget · employeeOfUser · own system · revalidate · call text · no db client) and service.ts · privacy.ts · core/rbac.ts keep judging ◂ */
  const bad = [...(retF2a ? [] : f2ActsDiff(tv2View(D_ACT, acts0), tv2View(D_ACT, actsN))) /* ORACLE-EDIT (HR WALK-FIX · COMMON §H.1) ◂ */, ...[D_ACT, "src/lib/modules/hr/service.ts"].filter((f) => tv2LostAt(PIN, f).length).map((f) => `${f.split("/").pop()}: a TENANT-V2 line of the pin was removed`)], fn = code(fnOf(actsN, "requestLeaveAction")), fn0 = code(fnOf(acts0, "requestLeaveAction")), norm = (s: string) => s.replace(/\s+/g, " "), callOf = (s: string) => norm(/requestLeave\(ctx, \{[\s\S]*?\n\s*\}\)/.exec(s)?.[0] ?? "∅call"); /* ORACLE-EDIT (HR TENANT-V2 · controller) 4 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set): F2-S1 — both texts judged with the set taken out · a set line of the pin may not disappear ◂ */
  const iKey = fn.indexOf('"hr.leave.request"'), iRead = fn.indexOf("formData.get("), iTen = fn.indexOf("requireTenant()");
  if (!fn) bad.push("requestLeaveAction gone");
  if (!(iTen >= 0 && iTen < iKey && iKey < iRead)) bad.push("order: requireTenant → hr.leave.request → form reads");
  if ((fn.match(/"hr\.leave\.request"/g) ?? []).length < 2) bad.push("a hr.leave.request test is gone (shop level + branch of the target)");
  for (const [n, re] of [["leaveOnBehalf", /hrPageAccessOf\(hrViewerOf\(auth\)\)\.leaveOnBehalf/], ["hrTarget", /await hrTarget\(auth, \{ tenantId: auth\.active\.tenantId, systemId \}, employeeId,/], ["employeeOfUser", /employeeOfUser\(auth\.active\.tenantId, auth\.active\.userId\)/], ["own system", /systemId = own\.systemId/], ["revalidate", /revalidate\(systemId\)/]] as const) if (!re.test(fn)) bad.push(`lost ${n}`);
  if (callOf(fn) !== callOf(fn0) || callOf(fn0) === "∅call") bad.push("requestLeave(ctx, {…}) call text changed");
  if (/\$transaction|tenantDb\(|\bprisma\./.test(fn)) bad.push("db client / transaction inside the action");
  const retF2 = retiredAt("qc-hr-vis-5e", "F2-S1"); if (retF2) console.log(retiredLine(retF2)); /* ORACLE-EDIT (HR LEAVE-CAP · oracle pass 2 · COMMON §H.1) 8 Dec ▸ F2-S1: the byte freeze of leave.ts · leave-rules.ts is RETIRED once VIS-5e's merge ab48e25f3 is an ancestor of HEAD · actions.ts (only requestLeaveAction · guards · call text) and service.ts · privacy.ts · core/rbac.ts keep judging ◂ */
  const retSvc = retiredAt("qc-hr-vis-5e", "F2-S1.service"); if (retSvc) console.log(retiredLine(retSvc)); /* ORACLE-EDIT (HRAPI-INT) 22 Dec ▸ F2-S1: the byte freeze of service.ts only ◂ */
  for (const f of ["service.ts", "leave.ts", "leave-rules.ts", "privacy.ts"].filter((n) => !(retSvc && n === "service.ts")).filter((n) => !(retF2 && (n === "leave.ts" || n === "leave-rules.ts"))).map((n) => `src/lib/modules/hr/${n}`).concat("src/lib/core/rbac.ts")) if (tv2View(f, rd(f)) !== tv2View(f, at(f))) bad.push(`${f.split("/").pop()} changed`); /* ORACLE-EDIT (HR TENANT-V2 · controller) 4 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set): F2-S1 byte identity on the view (service.ts: the one ruled export word) ◂ */
  chk("F2-S1", !bad.length, "only requestLeaveAction · guards and call kept", L(bad));
 }
 // F2-S2
 {
  const now = rd(A_SET), c = code(now.replace(/\{\/\*[\s\S]*?\*\/\}/g, "")), bad: string[] = [], hs = diffT(at(A_SET), now), imp1 = (l: string) => /^\s*import\b/.test(l);
  if (!/<HrYearField\b(?=[^>]*\bname="year")(?=[^>]*\btestId="hr-settings-holiday-year")(?=[^>]*\bdefaultValue=\{(?:String\(year\)|`\$\{year\}`|year\.toString\(\))\})[^>]*\/>/.test(c)) bad.push("no <HrYearField name=year defaultValue={String(year)} testId=hr-settings-holiday-year>");
  if (/<input\b[^>]*\bname="year"[^>]*\btype="(number|text)"|<input\b[^>]*\btype="(number|text)"[^>]*\bname="year"/.test(c)) bad.push("native year input left");
  const body = hs.filter((h) => ![...h.added, ...h.removed].every((l) => imp1(l) || !l.trim()));
  if (hs.length) { const v = aSettingsPageOk(hs); if (v !== true) bad.push(`vs fix-2 base: ${v}`); const rest = body.filter((h) => !h.removed.some((l) => l.trim() === A_SET_YEAR_LINE)); /* ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G4 ▸ the ?year= bound line (ruling G4, judged by aSettingsPageOk above) may differ too ◂ */ if (rest.length !== 1 || body.length - rest.length > 1 || !rest[0]!.removed.some((l) => /name="year" type="number"/.test(l))) bad.push(`vs fix-2 base: ${body.length} changed place(s), want the year field (+ the ?year= bound line) only`); }
  chk("F2-S2", !bad.length, "one swap", L(bad));
 }
 // F2-M1
 {
  const keys = Object.keys(thN).filter((k) => k.startsWith(`${REQ_BLOCK}.`)), ek = Object.keys(enN).filter((k) => k.startsWith(`${REQ_BLOCK}.`)), EX = existing(PIN), bad: string[] = [];
  if (keys.length < 2) bad.push(`${REQ_BLOCK}: ${keys.length} th key(s)`);
  if (keys.slice().sort().join() !== ek.slice().sort().join()) bad.push("th / en keys differ");
  for (const [n, t] of NEED) if (t.startsWith("∅")) bad.push(`control: ${t} not found at the fix-2 base`); else if (!keys.some((k) => thN[k] === t)) bad.push(`no code for ${n}`);
  if (thN[`${REQ_BLOCK}.paid`] !== thP["hr.leave.cancelMsg.paid"] || enN[`${REQ_BLOCK}.paid`] !== flatJ(j(at(EN)))["hr.leave.cancelMsg.paid"] || typeof thP["hr.leave.cancelMsg.paid"] !== "string") bad.push("no code «paid» with the th and en of hr.leave.cancelMsg.paid"); // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G2 ◂
  if (thN[`${REQ_BLOCK}.failed`] !== thP["hr.leave.cancelMsg.failed"] || NEED.some(([, t]) => t === thN[`${REQ_BLOCK}.failed`])) bad.push("no code «failed» with the th of hr.leave.cancelMsg.failed");
  if (!keys.some((k) => NOPERM.includes(String(thN[k])))) bad.push(`no code whose th = ${NOPERM_KEYS.join(" | ")}`);
  for (const k of keys) { const t = thN[k], e = enN[k], c = k.slice(REQ_BLOCK.length + 1); if (typeof t !== "string" || !EX.has(t) || !THAI.test(t)) bad.push(`${c}: th is not a sentence the product already has`); if (typeof e !== "string" || !e.trim()) bad.push(`${c}: en missing`); else if (NOPERM.includes(String(t)) ? THAI.test(e) || e.length > 100 : e !== t && (THAI.test(e) || e.length > 100)) bad.push(`${c}: en ${THAI.test(e) ? "has Thai and is not the th sentence" : `${e.length} characters`}`); if (!/^[\w]{1,40}$/.test(c)) bad.push(`${c}: code shape`); }
  if (!EX.has(OVERLAP) || NOPERM.some((t) => !EX.has(t)) || EX.has("ประโยคที่ไม่มีในระบบ qc")) bad.push("control: existing-sentence set");
  chk("F2-M1", !bad.length, "codes with existing sentences", `${bad.length}: ${L(bad, 5)}`);
 }
 try { await f3Run(x); } catch (e) { console.log(`🔴 fix-round-3 part: ${errText(e)} ${(e as Error)?.stack?.split("\n").slice(1, 3).join(" | ")}`); } // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec ◂ fix round 3
 try { await f2Db(chk, imp, SUITE, { thN, enN, OVERLAP, NOPERM, NO_EMP, RANGE: NEED.find(([n]) => n === "leaveRange")?.[1] ?? "∅leaveRange" }); } catch (e) { console.log(`🔴 fix-round-2 DB part: ${errText(e)} ${(e as Error)?.stack?.split("\n").slice(1, 3).join(" | ")}`); }
}

async function f2Db(chk: Chk, imp: (s: string) => Promise<Any>, SUITE: string, K: { thN: Record<string, unknown>; enN: Record<string, unknown>; OVERLAP: string; NOPERM: string[]; NO_EMP: string; RANGE: string }): Promise<void> {
 const { thN, enN, OVERLAP, NOPERM, NO_EMP, RANGE } = K, { P, coreHash } = await qc4Env(SUITE), SYS = (await import("@/lib/modules/system/service" as string)) as Any, APPR = (await import("@/lib/modules/approval/service" as string)) as Any, SVC = (await import("@/lib/modules/hr/service" as string)) as Any;
 const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q"), SLUG = `qc-hr-v5e2-${tag}`, fx = makeFixtures(P, coreHash, SLUG);
 const mute = async <T,>(f: () => Promise<T>): Promise<T> => { const e = console.error; console.error = () => undefined; try { return await f(); } finally { console.error = e; } };
 const caught = (e: unknown): Res => { const g = String((e as Any)?.digest ?? ""); return g.startsWith("NEXT_REDIRECT") ? { kind: "REDIRECT", url: g.split(";").slice(2, -2).join(";") } : { kind: "THROW", name: (e as Any)?.name ?? "Error", msg: (e as Any)?.message ?? String(e) }; };
 const call = async (fn: unknown, w: Any, form: Record<string, string>, path: string): Promise<Res> => { if (typeof fn !== "function") return { kind: "THROW", name: "MISSING", msg: "function absent" }; const fd = new FormData(); for (const [k, v] of Object.entries(form)) fd.append(k, v); try { return { kind: "RET", v: await mute(() => inScope(w.cookie, path, () => (fn as Any)(fd))) }; } catch (e) { return caught(e); } };
 try {
  const T = await fx.newTenant("", "QC V5e2 shop"), T2 = await fx.newTenant("-b", "QC V5e2 other shop"), U1 = await fx.newUnit(T, `QCV5e2 one ${tag}`, "u1");
  const S = (await SYS.createSystem(T, "HR", `HR ${tag}`)).id as string, SB = (await SYS.createSystem(T2, "HR", `HRB ${tag}`)).id as string; await SYS.linkUnit(T, S, U1).catch(() => undefined);
  const PK = { "hr.payroll.read": true, "hr.payroll.create": true, "hr.payroll.approve": true, "hr.payroll.pay": true, "hr.payroll.reverse": true }, REQ = { "hr.leave.request": true };
  const U2 = await fx.newUnit(T, `QCV5e2 two ${tag}`, "u2"); await SYS.linkUnit(T, S, U2).catch(() => undefined);
  const mk = (k: string, r: "OWNER" | "MANAGER" | "STAFF", p: Record<string, boolean>, t = T, ua: string[] = []) => fx.mkUser(t, k, `QCV5e2 ${k} ${tag}`, r, ua, p);
  const W: Record<string, Any> = { owner: await mk("owner", "OWNER", {}), mgr: await mk("mgr", "MANAGER", {}), both: await mk("both", "STAFF", { ...REQ, "hr.leave.decide": true }), self: await mk("self", "STAFF", REQ), paySelf: await mk("payself", "STAFF", PK), reader: await mk("reader", "STAFF", { "hr.leave.read": true }),
   key: await mk("key", "STAFF", { "hr.employee.create": true }), pay: await mk("pay", "STAFF", PK), req2: await mk("req2", "STAFF", REQ), member: await mk("member", "STAFF", {}), t2owner: await mk("t2owner", "OWNER", {}, T2), t2member: await mk("t2member", "STAFF", {}, T2),
   pad: await mk("pad", "STAFF", { ...REQ, "hr.leave.decide": true }, T, [` ${U1}`]) /* HR scope trims the id (branch U1) · core canAccessUnit compares the raw string ⇒ the first key test passes, the second (unit of the target) refuses — the only way to reach it: every other branch mismatch is stopped by hrTarget first */, mgrU1: await mk("mgru1", "MANAGER", {}, T, [U1]) };
  const emp = (n: string, linkedUserId?: string) => fx.mkEmp(T, S, `QCV5e2 ${n} ${tag}`, { unitId: U1, startDate: "2020-01-01", linkedUserId });
  const E = { self: await emp("eSelf", W.self.id), ps: await emp("ePs", W.paySelf.id), rd: await emp("eRd", W.reader.id), x: await emp("eX"), y: await emp("eY"), end: await fx.mkEmp(T, S, `QCV5e2 eEnd ${tag}`, { unitId: U1, startDate: "2020-01-01", active: false }), out: await fx.mkEmp(T, S, `QCV5e2 eOut ${tag}`, { unitId: U1, startDate: "2020-01-01", endDate: "2030-12-31" }), u2: await fx.mkEmp(T, S, `QCV5e2 eU2 ${tag}`, { unitId: U2, startDate: "2020-01-01" }), loan: await fx.mkEmp(T, S, `QCV5e2 eLoan ${tag}`, { unitId: U2, startDate: "2020-01-01" }), own: await fx.mkEmp(T, S, `QCV5e2 eOwner ${tag}`, { unitId: U1, startDate: "2020-01-01", linkedUserId: W.owner.id }) };
  await P.hrEmployeeUnit.create({ data: { tenantId: T, systemId: S, employeeId: E.loan, unitId: U1, fromDate: new Date("2031-05-01T00:00:00Z"), toDate: new Date("2031-05-31T00:00:00Z") } }); await P.hrPayrollRun.create({ data: { tenantId: T, systemId: S, periodKey: "2031-07", payDate: new Date("2031-07-28T03:00:00Z"), status: "APPROVED" } }); // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G1 · G2 fixtures ◂
  await P.hrHoliday.create({ data: { tenantId: T, systemId: S, date: new Date("2031-04-14T00:00:00Z"), name: `QCV5e2 หยุด ${tag}`, kind: "PUBLIC" } }); await fx.mkEmp(T2, SB, `QCV5e2 eT2 ${tag}`, { startDate: "2020-01-01" });
  await APPR.createPolicy({ tenantId: T }, { name: `QCV5e2 ลา ${tag}`, entityType: "HrLeave", systemId: S, steps: [{ order: 1, approverRole: "OWNER" }] });
  const ACT = await imp("@/lib/modules/hr/actions"), LP = await imp("@/app/app/sys/[id]/hr/leave/page"), SP = await imp("@/app/app/sys/[id]/hr/settings/page"), DR = await imp("@/lib/modules/hr/date-fields-rules"), PATH = `/app/sys/${S}/hr/leave`;
  const page = (mod: Any, path: string, w: Any, sp: Record<string, string>, lc: "th" | "en"): Promise<Rendered> => (mod.__err ? Promise.resolve({ html: "", client: [], clientText: "", err: String(mod.__err) }) : mute(() => renderPage(mod, w.cookie, path, { id: S }, sp, lc)));
  const leaves = async (employeeId?: string) => (await P.hrLeave.findMany({ where: { tenantId: T, ...(employeeId ? { employeeId } : {}) }, orderBy: { createdAt: "asc" } })) as Any[];
  const snap = async () => JSON.stringify([await P.hrLeave.findMany({ where: { tenantId: { in: [T, T2] } }, select: { id: true, status: true }, orderBy: { id: "asc" } }), await P.approvalRequest.count({ where: { tenantId: { in: [T, T2] } } }), await P.outboxEvent.count({ where: { tenantId: { in: [T, T2] } } }), await P.auditLog.count({ where: { tenantId: { in: [T, T2] } } })]);
  const D = { own: "2031-03-03", behalf: "2031-03-10", svc: "2031-03-17", press: "2031-03-24", free: "2031-04-07" }, form = (day: string, o: Record<string, string> = {}) => ({ systemId: S, type: "PERSONAL", fromDate: day, toDate: day, reason: "qc เหตุผล", ...o });
  // ── F2-Y1 · holiday year ──
  {
   const bad: string[] = [], WANT = { th: "2574", en: "2031" };
   for (const lc of ["th", "en"] as const) {
    const r = await page(SP, `/app/sys/${S}/hr/settings`, W.owner, { tab: "holidays", year: "2031" }, lc), i = r.html.indexOf('data-testid="hr-settings-holiday-year"'), s = i < 0 ? -1 : r.html.lastIndexOf("<form", i), f = s < 0 ? "" : r.html.slice(s, r.html.indexOf("</form>", i)), inputs = [...f.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]), val = (t: string) => unent(/\svalue="([^"]*)"/.exec(t)?.[1] ?? "∅");
    if (!f) { bad.push(`${lc}: no year form ${r.err.slice(0, 80)}`); continue; }
    const vis = inputs.find((t) => t.includes('data-testid="hr-settings-holiday-year"')) ?? "", named = inputs.filter((t) => /\sname="year"/.test(t));
    if (val(vis) !== WANT[lc]) bad.push(`${lc}: field shows «${val(vis)}», want ${WANT[lc]}`);
    if (named.length !== 1 || val(named[0] ?? "") !== "2031") bad.push(`${lc}: submits year=${named.map(val).join("+") || "∅"}, want 2031`);
    if (!inputs.some((t) => /\sname="tab"/.test(t) && val(t) === "holidays")) bad.push(`${lc}: tab=holidays gone`);
   }
   if (DR.__err || DR.yearFieldValue("2575", "th") !== "2032" || DR.yearFieldValue("2032", "en") !== "2032" || DR.yearFieldText("2031", "th") !== "2574") bad.push(`year rules ${DR.__err ?? "≠ vectors"}`);
   chk("F2-Y1", !bad.length, "th 2574 · en 2031 · submits 2031", L(bad));
  }
  // ── F2-L1 · form matrix ──
  {
   const WANT: Record<string, string> = { owner: "form+picker", mgr: "form+picker", both: "form+picker", self: "form", paySelf: "none+text", reader: "none+text", key: "none+text", pay: "none", req2: "none", member: "404", t2owner: "404" }, bad: string[] = [], got: string[] = [];
   for (const [k, want] of Object.entries(WANT)) for (const lc of (want === "none+text" ? ["th", "en"] : ["th"]) as ("th" | "en")[]) {
    const r = await page(LP, PATH, W[k], {}, lc), f = formOf(r.html), txt = textOfHtml(r.html), said = NOPERM_KEYS.some((q) => txt.includes(String((lc === "en" ? enN : thN)[q] ?? "∅")));
    const is = r.err ? (/NOT_FOUND|404/.test(r.err) ? "404" : `err ${r.err.slice(0, 50)}`) : f ? `form${/<select\b[^>]*\sname="employeeId"/.test(f) ? "+picker" : ""}` : `none${said ? "+text" : ""}`;
    got.push(`${k}/${lc}=${is}`);
    if (want === "none" ? !is.startsWith("none") : is !== want) bad.push(`${k}/${lc}: ${is}, want ${want}`);
   }
   chk("F2-L1", !bad.length, "form ⇔ the action serves the viewer", `${L(bad, 8)} · ${got.join(" ")}`);
  }
  // ── F2-L4 · F2-L5 · success ──
  const R: Record<string, Res> = {};
  {
   const bad: string[] = [], s0 = await snap();
   R.own = await call(ACT.requestLeaveAction, W.self, form(D.own, { employeeId: E.y }), PATH); R.behalf = await call(ACT.requestLeaveAction, W.mgr, form(D.behalf, { employeeId: E.x }), PATH);
   const own = await leaves(E.self), bh = await leaves(E.x), reqs = (await P.approvalRequest.findMany({ where: { tenantId: T, entityType: "HrLeave" } })) as Any[], ev = (await P.outboxEvent.findMany({ where: { tenantId: T, type: "hr.leave.submitted" }, select: { idempotencyKey: true } })) as Any[];
   const rowOk = (l: Any, by: string | null, who: string) => l && l.status === "PENDING" && l.type === "PERSONAL" && l.reason === "qc เหตุผล" && l.filedById === by && reqs.filter((q) => q.entityId === l.id && q.status === "PENDING" && q.requestedById === who).length === 1 && ev.filter((q) => q.idempotencyKey === `hr.leave.submitted#${l.id}`).length === 1;
   if (own.length !== 1 || !rowOk(own[0], null, W.self.id) || String(own[0]?.fromDate?.toISOString?.()).slice(0, 10) !== D.own) bad.push(`own: leaves=${own.length} ${show(R.own)}`);
   if (bh.length !== 1 || !rowOk(bh[0], W.mgr.id, W.mgr.id)) bad.push(`on behalf: leaves=${bh.length} filedById=${bh[0]?.filedById === W.mgr.id ? "manager" : bh[0]?.filedById} ${show(R.behalf)}`);
   if ((await leaves(E.y)).length) bad.push("the posted employeeId of a plain employee was used");
   if (reqs.length !== 2 || ev.length !== 2 || s0 === (await snap())) bad.push(`requests=${reqs.length} events=${ev.length}`);
   // the service's own row for the same input (another day)
   let svcErr = ""; try { await SVC.requestLeave({ tenantId: T, systemId: S }, { employeeId: E.self, actorUserId: W.self.id, type: "PERSONAL", fromDate: D.svc, toDate: D.svc, reason: "qc เหตุผล", policyId: null, halfDay: null, hours: null }); } catch (e) { svcErr = errText(e); }
   const two = await leaves(E.self), strip = (l: Any) => JSON.stringify(Object.fromEntries(Object.entries(l ?? {}).filter(([k]) => !["id", "fromDate", "toDate", "createdAt", "updatedAt"].includes(k)).sort(([a], [b]) => a.localeCompare(b))));
   if (svcErr || two.length !== 2 || strip(two[0]) !== strip(two[1])) bad.push(`row ≠ the service's row ${svcErr} ${two.length === 2 ? `${strip(two[0]).slice(0, 80)} / ${strip(two[1]).slice(0, 80)}` : `leaves=${two.length}`}`);
   chk("F2-L4", !bad.length, "1 leave + 1 request + 1 event each · row = service row", L(bad));
   const ok = (r: Res) => r.kind === "RET" && JSON.stringify(r.v) === '{"ok":true}';
   chk("F2-L5", ok(R.own!) && ok(R.behalf!), "{ ok: true } ×2", `own ${show(R.own!)} · on behalf ${show(R.behalf!)}`);
  }
  // ── F2-L3 · overlap ──
  let overlapCode = "";
  {
   const bad: string[] = [], s0 = await snap(), a = await call(ACT.requestLeaveAction, W.self, form(D.own), PATH), b = await call(ACT.requestLeaveAction, W.mgr, form(D.behalf, { employeeId: E.x }), PATH);
   for (const [n, r] of [["own", a], ["on behalf", b]] as const) { const v = r.v as Any; if (r.kind !== "RET" || v?.ok !== false || v?.reason !== OVERLAP || typeof v?.code !== "string" || thN[`${REQ_BLOCK}.${v.code}`] !== OVERLAP) bad.push(`${n}: ${show(r)}${r.kind === "THROW" && r.msg === OVERLAP ? " (= today's text, thrown)" : ""}`); else overlapCode = v.code; }
   if (a.kind === "RET" && b.kind === "RET" && JSON.stringify(a.v) !== JSON.stringify(b.v)) bad.push("own ≠ on behalf");
   if (s0 !== (await snap())) bad.push("rows changed");
   chk("F2-L3", !bad.length, `{ ok: false, code, reason: «${OVERLAP.slice(0, 30)}…» }`, L(bad));
  }
  // ── F2-L2 · no permission ──
  let noPermCode = "";
  {
   const bad: string[] = [], s0 = await snap(), outs: [string, Res][] = [];
   for (const [n, w, f] of [["payroll officer (linked)", W.paySelf, form(D.free)], ["leave reader (linked)", W.reader, form(D.free)], ["hr.employee.create holder for another", W.key, form(D.free, { employeeId: E.x })], ["plain member", W.member, form(D.free)], ["member of another tenant", W.t2member, form(D.free)], ["empty form", W.paySelf, {}], ["unknown employee id", W.key, form(D.free, { employeeId: "qcv5e2nosuchemployee" })], ["second key test (unit of the target)", W.pad, form(D.free, { employeeId: E.x })]] as [string, Any, Record<string, string>][]) outs.push([n, await call(ACT.requestLeaveAction, w, f, PATH)]);
   const first = outs[0]![1], v = first.v as Any;
   for (const [n, r] of outs) { const q = r.v as Any; if (r.kind !== "RET" || q?.ok !== false || typeof q?.code !== "string" || typeof q?.reason !== "string") bad.push(`${n}: ${show(r)}`); else if (JSON.stringify(q) !== JSON.stringify(v)) bad.push(`${n}: answer differs from the first`); }
   if (first.kind === "RET" && v?.ok === false) { noPermCode = String(v.code); if (!NOPERM.includes(v.reason) || thN[`${REQ_BLOCK}.${v.code}`] !== v.reason) bad.push(`reason «${String(v.reason).slice(0, 50)}» is not ${NOPERM_KEYS.join(" | ")} / th of the code`); if (/hr\.|@|leave\.request/.test(JSON.stringify(v)) || JSON.stringify(outs.map(([, r]) => r)).includes(U1) || Object.keys(v).sort().join() !== "code,ok,reason") bad.push(`answer carries more than a code + sentence: ${JSON.stringify(v).slice(0, 80)}`); if (v.code === overlapCode) bad.push("same code as overlap"); }
   if (s0 !== (await snap())) bad.push("rows changed");
   chk("F2-L2", !bad.length, "{ ok: false, code, reason } — one answer for all", L(bad, 8));
  }
  // ── F2-L6 · every leave refusal is returned ──
  {
   const bad: string[] = [], done: string[] = [], inputOf = (w: Any, f: Record<string, string>, employeeId: string) => ({ employeeId, actorUserId: w.id, type: "PERSONAL", fromDate: f.fromDate, toDate: f.toDate, reason: f.reason || null, policyId: f.policyId || null, halfDay: f.halfDay || null, hours: f.hours || null });
   const CASES: [string, Any, Record<string, string>, string | null][] = [ // name · viewer · form · employee the service is asked about (null = the action's own LEAVE_NO_EMPLOYEE)
    ["not linked", W.req2, form(D.free), null], ["to before from", W.self, { ...form("2031-04-09"), toDate: "2031-04-08" }, E.self], ["half day over two days", W.self, { ...form("2031-04-21"), toDate: "2031-04-22", halfDay: "AM" }, E.self], ["hours on a type without hours", W.self, form("2031-04-21", { hours: "3" }), E.self],
    ["unknown leave type", W.self, form("2031-04-21", { policyId: "qcv5e2nosuchpolicy" }), E.self], ["employee ended", W.mgr, form(D.free, { employeeId: E.end }), E.end], ["employee not found", W.mgr, form(D.free, { employeeId: "qcv5e2nosuchemployee" }), "qcv5e2nosuchemployee"],
    ["outside the employment dates", W.mgr, form(D.free, { employeeId: E.out }), E.out], ["all days are holidays", W.self, form("2031-04-14"), E.self]]; 
   const texts: string[] = [];
   for (const [n, w, f, e] of CASES) { let t = NO_EMP; if (e) try { await SVC.requestLeave({ tenantId: T, systemId: S }, inputOf(w, f, e)); t = "∅ the service accepted it"; } catch (x) { t = (x as Any)?.name === "HrLeaveRequestError" ? String((x as Any).message) : `∅ ${errText(x)}`; } texts.push(t); if (t.startsWith("∅") || t === OVERLAP) bad.push(`premise ${n}: ${t.slice(0, 60)}`); }
   const s0 = await snap();
   for (const [k, [n, w, f]] of CASES.entries()) {
    const text = texts[k]!, r = await call(ACT.requestLeaveAction, w, f, PATH), v = r.v as Any;
    if (text.startsWith("∅")) continue;
    if (r.kind !== "RET" || v?.ok !== false || v?.reason !== text || typeof v?.code !== "string" || thN[`${REQ_BLOCK}.${v.code}`] !== text /* ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G2 ▸ every case has its own code now — «failed» no longer passes ◂ */ || Object.keys(v).sort().join() !== "code,ok,reason") bad.push(`${n}: ${show(r)}${r.kind === "THROW" && r.msg === text ? " (= today's text, thrown)" : ` — today «${text.slice(0, 30)}»`}`); else done.push(v.code);
   }
   if (new Set(texts).size < 8) bad.push(`premise: only ${new Set(texts).size} different sentences`);
   { // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G2 ▸ ruling G2 (review S2): the paid-period refusal (owner's own leave of an unpaid type, payroll of that month APPROVED) carries the code «paid», not «failed» ◂
    const PAID = String(thN["hr.leave.cancelMsg.paid"] ?? "∅paid"), pol = (await P.hrLeavePolicy.create({ data: { tenantId: T, systemId: S, category: "PERSONAL", name: `QCV5e2 ไม่รับค่าจ้าง ${tag}`, paid: false } })).id as string, f = form("2031-07-07", { employeeId: E.own, policyId: pol });
    let t = ""; try { await SVC.requestLeave({ tenantId: T, systemId: S }, inputOf(W.owner, f, E.own)); t = "∅ the service accepted it"; } catch (x) { t = (x as Any)?.name === "HrLeaveRequestError" ? String((x as Any).message) : `∅ ${errText(x)}`; }
    const r = await call(ACT.requestLeaveAction, W.owner, f, PATH), v = r.v as Any;
    if (t !== PAID) bad.push(`premise paid period: ${t.slice(0, 60)}`); else if (r.kind !== "RET" || v?.ok !== false || v?.reason !== PAID || v?.code !== "paid" || thN[`${REQ_BLOCK}.paid`] !== PAID) bad.push(`paid period: ${show(r)} — want code «paid»`); else done.push(v.code);
    await P.hrLeavePolicy.deleteMany({ where: { id: pol } });
   }
   // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G1 ▸ ruling G1 (review S1 · hunt F1): an HrBranchError of the target lookup = the no-permission result, the same bytes as the key refusals (F2-L2), no unit id, nothing written — loan case of scratchpad/hunt-v5e/h4-loan.mts with fixed dates ◂
   const ref = await call(ACT.requestLeaveAction, W.paySelf, form(D.free), PATH), refOk = ref.kind === "RET" && (ref.v as Any)?.ok === false;
   for (const [n, f] of [["on loan · leave after the loan ends", form("2031-06-10", { employeeId: E.loan })], ["on loan · leave before the loan began", form("2031-04-22", { employeeId: E.loan })], ["employee of another branch", form(D.free, { employeeId: E.u2 })]] as [string, Record<string, string>][]) {
    const br = await call(ACT.requestLeaveAction, W.mgrU1, f, PATH);
    if (br.kind !== "RET" || !refOk || JSON.stringify(br.v) !== JSON.stringify(ref.v) || JSON.stringify(br).includes(U2) || JSON.stringify(br).includes(U1)) bad.push(`${n}: ${show(br)}${br.kind === "THROW" && br.name === "HrBranchError" ? " (today: thrown)" : ""} — want the no-permission result ${refOk ? "" : `(itself red: ${show(ref)})`}`);
   }
   const nd = await call(ACT.requestLeaveAction, W.self, { systemId: S }, PATH); if (nd.kind !== "RET") bad.push(`no dates: ${show(nd)}`);
   if (s0 !== (await snap())) bad.push("rows changed");
   { const inL = await call(ACT.requestLeaveAction, W.mgrU1, form("2031-05-12", { employeeId: E.loan }), PATH), n = (await leaves(E.loan)).length; if (inL.kind === "THROW" || n !== 1) bad.push(`control on loan · leave inside the loan: ${show(inL)} leaves=${n}`); } // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G1 ◂ the same manager may file inside the loan (nothing closed)
   chk("F2-L6", !bad.length, `${CASES.length} refusals returned with today's sentence · branch refusals = the no-permission result`, `${bad.length}: ${L(bad, 9)} · codes ${done.join(",") || "-"}`);
  }
  // ── F2-L7 · on screen ──
  {
   const bad: string[] = [], r0 = await page(LP, PATH, W.self, {}, "th"), act = hostActions().find((a) => hasField(a.el, "toDate"))?.fn, hidden = Object.fromEntries([...formOf(r0.html).matchAll(/<input\b[^>]*type="hidden"[^>]*>/g)].map((m) => [/\sname="([^"]*)"/.exec(m[0])?.[1] ?? "", unent(/\svalue="([^"]*)"/.exec(m[0])?.[1] ?? "")]).filter(([k]) => k && k !== "fromDate" && k !== "toDate" && !k.startsWith("$")));
   if (typeof act !== "function" || hidden.systemId !== S) bad.push(`no request form action on the page (${r0.err.slice(0, 60)} systemId=${hidden.systemId})`);
   else {
    const press = (w: Any, day: string) => call(act, w, { ...hidden, type: "PERSONAL", fromDate: day, toDate: day }, PATH), base = async (w: Any, lc: "th" | "en") => alerts((await page(LP, PATH, w, {}, lc)).html).length;
    let pk = "";
    for (const [n, w, day, th, c, to] of [["overlap", W.self, D.own, OVERLAP, overlapCode, ""], ["no permission", W.paySelf, D.free, "", noPermCode, ""], ["to before from", W.self, "2031-04-09", RANGE, Object.keys(thN).find((k) => k.startsWith(`${REQ_BLOCK}.`) && thN[k] === RANGE)?.slice(REQ_BLOCK.length + 1) ?? "", "2031-04-08"]] as [string, Any, string, string, string, string][]) {
     const s0 = await snap(), r = to ? await call(act, w, { ...hidden, type: "PERSONAL", fromDate: day, toDate: to }, PATH) : await press(w, day);
     if (s0 !== (await snap())) bad.push(`${n}: rows changed`);
     if (r.kind !== "REDIRECT") { bad.push(`${n}: ${show(r)}`); continue; }
     const u = new URL(r.url ?? "", "http://x"), sp = Object.fromEntries(u.searchParams.entries());
     if (u.pathname !== PATH || !Object.keys(sp).length || !Object.values(sp).every((q) => /^[\w.-]{1,40}$/.test(q)) || THAI.test(decodeURIComponent(r.url ?? ""))) { bad.push(`${n}: url ${String(r.url).slice(0, 120)}`); continue; }
     if (n === "overlap") pk = Object.keys(sp).find((k) => sp[k] === c) ?? "";
     for (const lc of ["th", "en"] as const) {
      const want = lc === "th" ? (th ? [th] : NOPERM) : c ? [String(enN[`${REQ_BLOCK}.${c}`] ?? "∅")] : ["∅ code unknown (F2-L2/L3 red)"], q = await page(LP, PATH, w, sp, lc), hit = alerts(q.html).filter((t) => want.some((x) => t.includes(x))), n0 = await base(w, lc);
      if (hit.length !== 1 || alerts(q.html).length !== n0 + 1) bad.push(`${n}/${lc}: «${want[0]!.slice(0, 24)}» in role=alert ×${hit.length} (alerts ${alerts(q.html).length}, without the code ${n0}) ${q.err.slice(0, 40)}`);
     }
     for (const junk of ["qcjunk_zz", "ข้อความอิสระ qc"]) { const q = await page(LP, PATH, w, Object.fromEntries(Object.keys(sp).map((k) => [k, junk])), "th"); if (q.err || textOfHtml(q.html).includes(junk) || alerts(q.html).length !== (await base(w, "th"))) bad.push(`${n}: code «${junk}» is shown / raises an alert ${q.err.slice(0, 40)}`); }
    }
    // every code of the block is on the allowlist
    const codes = Object.keys(thN).filter((k) => k.startsWith(`${REQ_BLOCK}.`)).map((k) => k.slice(REQ_BLOCK.length + 1)), off: string[] = [];
    if (!pk) bad.push("allowlist: the parameter that carries the code is unknown (overlap press red)"); else for (const c of codes) { const q = await page(LP, PATH, W.self, { [pk]: c }, "th"); if (alerts(q.html).filter((t) => t.includes(String(thN[`${REQ_BLOCK}.${c}`]))).length !== 1) off.push(c); }
    if (off.length || (pk && codes.length < 2)) bad.push(`allowlist: ${off.length} of ${codes.length} codes not shown (${off.slice(0, 6).join(",")})`);
    const before = (await leaves(E.self)).length, ok = await press(W.self, D.press), after = await leaves(E.self), u = ok.kind === "REDIRECT" ? new URL(ok.url ?? "", "http://x") : null;
    if (ok.kind === "THROW" || (u && u.pathname !== PATH) || after.length !== before + 1) bad.push(`success: ${show(ok)} leaves +${after.length - before}`);
    else { const q = await page(LP, PATH, W.self, u ? Object.fromEntries(u.searchParams.entries()) : {}, "th"); if (q.err || alerts(q.html).length !== (await base(W.self, "th"))) bad.push(`success: an alert on the page that opens ${q.err.slice(0, 40)}`); }
   }
   chk("F2-L7", !bad.length, "code in the URL · one alert · allowlist", `${bad.length}: ${L(bad, 8)}`);
  }
 } finally {
  await cleanupFx(P, fx, SLUG);
  const res = await residueOf(P, fx, SLUG, "qc-hr-v5e2-");
  chk("F2-Z1", !res.length, "none", res.join(",") || "none");
 }
}
