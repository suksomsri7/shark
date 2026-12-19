// QC HR VIS-5e · lane D (B2 · B11 · opening-balance per-person buttons) — section D-* of qc-hr-vis-5e.mts · ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
//   statics vs the lane-D ticket pin · pure controls of the lane-D judges · function-level checks of the REAL server actions on the lane DB
//   (Next request scope as in qc-hr-h0.1 · fixtures in the qc-hr-lib house style · cleanup in finally · D-Z1 residue 0) · notes ledger/wo-notes/hr-VIS-5e-D-oracle.md
//   🔴 this lib is the FIRST import of qc-hr-vis-5e.mts: AsyncLocalStorage must be on globalThis before any next/* module loads
import { AsyncLocalStorage } from "node:async_hooks";
import { tv2LostAt, tv2Only, tv2IsSrc, tv2View, tv2NowView, tv2DiffView } from "./qc-hr-tenant-v2-set.mjs"; // ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ shared predicate "TENANT-V2 change set" ◂
import { type Any, type Def, rd, errText, fileAt, stripComments, qc4Env, makeFixtures, cleanupFx, residueOf, dbDate, tagOf } from "./qc-hr-lib.mjs";
import { D_ACT, D_PAY, D_OPEN, D_OPEN_UI, D_APPR, D_NAMED, VIS5E_SHARED, dFnsOk, dSharedOk, dTops, hunksPos, hunksTextPos, laneOf, vis5eOk, pinnedBase, TH, EN, flatJ, type HkP, type Hk } from "./qc-hr-vis-5e-lib.mjs";
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;

/** lane-D ticket base = the merge head lane D is cut from (A+B+C merged · 89e1e790d) — kept after the merge into session/hr (pinnedBase) · env QC_VIS5E_D_BASE */
export const VIS5E_D_TICKET_BASE = "89e1e790d68b68502c0ea987fad4d6a5981d08ce";
const dDef = (id: string, g: string, sev: "C" | "M", base: "RED" | "GREEN", t: string): Def => [id, g, sev === "C" ? "CRITICAL" : "MAJOR", base, t];
export const D_DEFS: Def[] = [
 dDef("D-S1", "lane D · §7.8", "M", "GREEN", "[static] [control] lane-D files registered: actions.ts · payroll-actions.ts · payroll-opening-actions.ts = lane D · approvals page shared A+D · payroll-opening-ui shared B+D · every one of the five files unchanged vs BASE or accepted by vis5eOk (marked · named functions only · shared-file rules)"),
 dDef("D-S2", "COMMON §C.6 · hotfix", "C", "GREEN", "[static] [control] vs the lane-D pin: in the three action files ONLY the named functions differ (cancelLeaveAction · reverseRunAction · one + the two new exports) — every other top-level statement byte-identical (dFnsOk) · the guards inside the named functions are still there (requireTenant · cancelLeave(…, { actorUserId: session, hideForeign: true }) · assertHrCan hr.payroll.reverse · assertRunAllBranches · hrTargetOwned · keyGate · ID_RE · saveOpeningYtd(…, hrViewerOf(auth), …)) · shared-file lane-D hunks accepted by dSharedOk"),
 dDef("D-N1", "lane D · neg controls", "C", "GREEN", "[pure] [control] dFnsOk / dSharedOk on the REAL pin sources: a marked change of a named function · new helper · new type · import · the two listed exports accepted; refused: an unmarked hunk · lane-A marker · another export changed (createEmployeeAction · decideLeaveAction · bulkDecideLeaveAction · saveOpeningYtdBulkAction) · hrTarget/keyGate changed · a const changed · a named function deleted · an unlisted new export · a comment-only hunk outside the named functions · shared page: lane D removing another line · lane D + A in one hunk"), // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec F2-3 ◂ requestLeaveAction moved to the accepted cases
 dDef("D-S3", "B2 contract", "M", "RED", "[static] cancelLeaveAction never throws for a refusal (no `throw` in its body) and returns { ok: true } | { ok: false, code, reason } · approvals page: no `action={cancelLeaveAction}` · the binding is a server function that awaits cancelLeaveAction and redirects to /app/approvals with `hrleave=<code>` (no reason text in the URL) · the page reads searchParams.hrleave through the allowlist and renders data-testid=\"hr-leave-cancel-flash\""),
 dDef("D-M1", "B2 messages", "M", "RED", "[static] hr.leave.cancelMsg.<code> in th + en for invalid · notFound · notMine · decided · started · noActor · stale · closedRejected · closedCancelled · paid — th value = the refusal text of today BYTE-IDENTICAL (read from the pin's service/actions/correction-rules) · en = short English without Thai (R3) · failed: th = a sentence the product already has (R5) · no other hr.leave key changed"),
 dDef("D-S4", "D2 contract", "M", "RED", "[static] payroll-opening-actions.ts exports saveOpeningYtdOneAction(employeeId, fd) + zeroOpeningYtdOneAction(employeeId, fd) that call one(fd, false|true, employeeId) · one() takes a third (bound id) parameter · payroll-opening-ui: per-person buttons formAction={saveOpeningYtdOneAction.bind(null, r.employeeId)} / {zeroOpeningYtdOneAction.bind(null, r.employeeId)} without name/value · test ids hr-ytd-save-/zero- kept · «บันทึกทั้งหมด» button line byte-identical to the pin"),
 dDef("D-S5", "B11 contract", "M", "RED", "[static] reverseRunAction keeps the reverseRun result (no bare `await reverseRun(`) and returns { ok: true } | { ok: false, code, reason } — the reason is the service note, the code its ReverseRefusalCode"),
 dDef("D-F1", "B2 · COMMON §C.6", "C", "RED", "[db] cancelLeaveAction (real action, request scope) on 9 refusals — form invalid · no such leave · leave of this shop from another tenant · foreign leave (plain member) · not mine · decided chain · started owner leave · rejected · cancelled: returns { ok: false, code, reason } (no throw) · reason = today's refusal bytes (service / CANCEL_FORM_INVALID) · code = the allowlisted key whose th value is that text · the three outsider cases byte-identical · no leave / approval row changed"),
 dDef("D-F2", "B2 success rows", "C", "GREEN", "[db] [control] own pending leave with a pending chain: after cancelLeaveAction the leave and its request are CANCELLED, exactly one hr.leave.cancel audit, the other 6 leaves unchanged — same stored rows as the base behaviour"),
 dDef("D-F3", "B2 success result", "M", "RED", "[db] the same success call returns exactly { ok: true }"),
 dDef("D-F5", "B11 · PRIV-3 R6", "M", "RED", "[db] reverseRunAction (owner): no such run in our system and a v1 DRAFT run → { ok: false, code, reason } = what reverseRun itself answers · unknown system id → { ok: false, code: NOT_FOUND, reason: the same «not found» note } · another tenant's owner on our run = byte-identical to the unknown system · those two write no reverse audit in either tenant (priv-3b X2) · no run row changed"),
 dDef("D-F6", "B11 · nothing loosened", "C", "GREEN", "[db] [control] reverseRunAction by a plain member / a manager without payroll keys still throws ForbiddenError (no result object) · run row unchanged"),
 dDef("D-F7", "D2 · HF-TENANT R2-1 · G3", "C", "RED", "[db] save/zeroOpeningYtdOneAction with a bound id that is not a string (123 · null · undefined · object · array) or malformed (\"\" · \"a b\" · \"../x\" · 65 chars · \"e;x\"): owner on the real system → /app or today's «ymsg=NO» URL of that system (after the guards) · with a posted system id that is a path / host / query / CR-LF / 300 characters → exactly /app, the posted text in no URL · without a session → the same answer a well-formed bound id gets (the session check comes first) · outside any request scope → no redirect to a /sys/ URL · no row"), // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G3 ◂
 dDef("D-F8", "D2 · scope", "C", "RED", "[db] bound id of another system · of another tenant · an employee the caller may not pay (branch-limited payroll key): byte-identical redirect to today's path (old action with name=one/zero) · no row"),
 dDef("D-F9", "D2 · viewer matrix", "C", "RED", "[db] COMMON §C.2 viewers through the NEW bound actions = today's path byte for byte: owner + payroll-key user (save and zero) → saved and EXACTLY one opening row for that employee with the same values as today's path · manager without payroll · staff with an HR key · plain member · the employee themself → refused, no row · payroll-key employee on own row → OWN, no row · owner of another tenant → today's redirect, no row"),
 dDef("D-F10", "D2 · read-only", "M", "RED", "[db] employee with an issued (not voided) 50 ทวิ for the tax year: bound save + zero refused exactly like today's path (CERT_ISSUED) · no row"),
 dDef("D-F11", "D2 · bulk", "M", "GREEN", "[db] [control] «บันทึกทั้งหมด» (saveOpeningYtdBulkAction, two changed rows) → ymsg=bulk|bulkWarn&yn=2 · two rows — unchanged behaviour"),
 dDef("D-Z1", "residue", "M", "GREEN", "[db] lane-D fixtures removed: no tenant/user/session/HR row/audit/opening/certificate of this run left"),
];

const CANCEL_CODES = ["invalid", "notFound", "notMine", "decided", "started", "noActor", "stale", "closedRejected", "closedCancelled", "paid"] as const;
/** today's refusal texts (bytes) per code — read from the pin sources (service.ts · actions.ts · correction-rules.ts) */
function cancelTexts(pin: string): Record<string, string> {
 const svc = fileAt(pin, "src/lib/modules/hr/service.ts") ?? "", acts = fileAt(pin, D_ACT) ?? "", cor = fileAt(pin, "src/lib/modules/hr/correction-rules.ts") ?? "";
 const c = (src: string, n: string) => new RegExp(`const ${n} = "([^"]*)"`).exec(src)?.[1] ?? `∅${n}`, st = (k: string) => new RegExp(`${k}: "([^"]*)"`).exec(/const LEAVE_STATUS_TH[^\n]*/.exec(svc)?.[0] ?? "")?.[1] ?? `∅${k}`;
 return { invalid: c(acts, "CANCEL_FORM_INVALID"), notFound: c(svc, "CANCEL_NOT_FOUND"), notMine: c(svc, "CANCEL_NOT_MINE"), decided: c(svc, "CANCEL_DECIDED"), started: c(svc, "CANCEL_STARTED"), noActor: c(svc, "CANCEL_NO_ACTOR"), stale: c(svc, "LEAVE_STALE"),
  closedRejected: `ใบลานี้${st("REJECTED")}`, closedCancelled: `ใบลานี้${st("CANCELLED")}`, paid: /\n\s*paid: "([^"]*)"/.exec(cor)?.[1] ?? "∅paid" };
}
const fnOf = (src: string, name: string) => dTops(src).find((t) => t.kind === "fn" && t.name === name)?.text ?? "";
const code = (s: string) => stripComments(s);
const THAI_D = /[ก-ฺเ-๛]/; // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂

// ═════════════ pure controls (D-N1) ═════════════
export function dControls(pin: string): string[] {
 const bad: string[] = [], M = " // HR VIS-5e · D ◂", acts = fileAt(pin, D_ACT) ?? "", open = fileAt(pin, D_OPEN) ?? "";
 const judge = (f: string, a: string, b: string) => { const hs = diffTexts(a, b); return dFnsOk(f, a, b, hs); };
 const cancelNew = acts.replace("  if (!res.ok) throw new HrLeaveRequestError(res.reason);", `  if (!res.ok) return { ok: false, code: "notFound", reason: res.reason };${M}`);
 const acc: [string, true | string][] = [
  ["cancelBody", judge(D_ACT, acts, cancelNew)],
  ["helper+type+import", judge(D_ACT, acts, cancelNew.replace('import { thaiDateKey } from "@/lib/ui/date"; // HR H4.4 ◂', `import { thaiDateKey } from "@/lib/ui/date"; // HR H4.4 ◂\nimport thMsgs from "@/messages/th/common.json";${M}`).replace("// ── อนุมัติ/ปฏิเสธการลา", `type LeaveCancelOut = { ok: true } | { ok: false; code: string; reason: string };${M}\nconst codeOf = (r: string) => r;${M}\n// ── อนุมัติ/ปฏิเสธการลา`))],
  ["requestLeave", judge(D_ACT, acts, cancelNew.replace("    if (!own) throw new HrLeaveRequestError(LEAVE_NO_EMPLOYEE);", `    if (!own) return;${M}`))], // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec F2-3 ◂
  ["openingAdds", judge(D_OPEN, open, open.replace("async function one(fd: FormData, zero: boolean): Promise<void> {", `async function one(fd: FormData, zero: boolean, boundId?: string): Promise<void> {${M}`).replace("/** บันทึกทั้งหมด", `export async function saveOpeningYtdOneAction(employeeId: string, fd: FormData): Promise<void> {${M}\n  await one(fd, false, employeeId);\n}\nexport async function zeroOpeningYtdOneAction(employeeId: string, fd: FormData): Promise<void> {${M}\n  await one(fd, true, employeeId);\n}\n/** บันทึกทั้งหมด`))],
 ];
 const ref: [string, true | string][] = [
  ["unmarked", judge(D_ACT, acts, acts.replace("  if (!res.ok) throw new HrLeaveRequestError(res.reason);", "  if (!res.ok) return { ok: false, reason: res.reason };"))],
  ["laneA", judge(D_ACT, acts, acts.replace("  if (!res.ok) throw new HrLeaveRequestError(res.reason);", "  if (!res.ok) return { ok: false, reason: res.reason }; // HR VIS-5e · A ◂"))],
  ["createEmployee", judge(D_ACT, cancelNew, cancelNew.replace('  if (!systemId || !name) return;\n  if (!(await hrTargetOwned', `  if (!systemId || !name) return;${M}\n  if (!(await hrTargetOwned`))],
  ["decideLeave", judge(D_ACT, acts, cancelNew.replace('  const from = String(formData.get("from") ?? "") === "APPROVED" ? "APPROVED" : "PENDING";', `  const from = "PENDING";${M}`))],
  ["bulkDecideLeave", judge(D_ACT, acts, cancelNew.replace("export async function bulkDecideLeaveAction(", `export async function bulkDecideLeaveAction(/* x */${M}\n  `))], // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec F2-3 ▸ requestLeaveAction is a named function now (accepted list below) — the refused neighbour is another export ◂
  ["hrTarget", judge(D_ACT, acts, cancelNew.replace("  if (!t.ok) throw new HrBranchError(t.reason);\n  return t.unitId ? { unitId: t.unitId } : {};", `  if (!t.ok) return {};${M}\n  return t.unitId ? { unitId: t.unitId } : {};`))],
  ["constChanged", judge(D_ACT, acts, cancelNew.replace('const CANCEL_FORM_INVALID = "', `const CANCEL_FORM_INVALID = "x${M.trim()} `))],
  ["namedGone", judge(D_ACT, acts, acts.replace(/export async function cancelLeaveAction[\s\S]*?\n}\n/, `// gone${M}\n`))],
  ["unlistedExport", judge(D_ACT, acts, cancelNew.replace("// ── อนุมัติ/ปฏิเสธการลา", `export async function cancelLeaveCodeAction(): Promise<string> { return ""; }${M}\n// ── อนุมัติ/ปฏิเสธการลา`))],
  ["commentOutside", judge(D_ACT, acts, cancelNew.replace("// ── อนุมัติ/ปฏิเสธการลา", `//${M}\n// ── อนุมัติ/ปฏิเสธการลา`))],
  ["bulkOpening", judge(D_OPEN, open, open.replace('  if (!rows.length) redirect(back(systemId, year, "ymsg=empty"));', `  if (!rows.length) redirect(back(systemId, year, "ymsg=none"));${M}`))],
  ["keyGate", judge(D_OPEN, open, open.replace("    return true;\n  } catch {", `    return !!auth;${M}\n  } catch {`))],
  ["apprOtherLine", dSharedOk(D_APPR, [{ added: [`x${M}`], removed: ['        <Section title={`คำขอของฉัน (${myRequests.length})`} card>'] }])],
  ["apprTwoLanes", dSharedOk(D_APPR, [{ added: [`action={onCancel} // HR VIS-5e · D ◂ HR VIS-5e · A ◂`], removed: ["                      action={cancelLeaveAction}"] }])],
  ["uiBulkLine", dSharedOk(D_OPEN_UI, [{ added: [`<button type="submit" formAction={x}>${M}`], removed: ['              <button type="submit" formAction={saveOpeningYtdBulkAction} data-testid="hr-ytd-bulk-save" className={btn}>'] }])],
 ];
 const sh: [string, true | string][] = [["apprBinding", dSharedOk(D_APPR, [{ added: [`                      action={cancelLeaveFromApprovals}${M}`], removed: ["                      action={cancelLeaveAction}"] }])],
  ["uiButton", dSharedOk(D_OPEN_UI, [{ added: [`<button type="submit" formAction={saveOpeningYtdOneAction.bind(null, r.employeeId)} data-testid={\`hr-ytd-save-\${r.employeeId}\`} className={btn}>${M}`], removed: ["                    <button type=\"submit\" name=\"one\" value={r.employeeId} formAction={saveOpeningYtdAction} data-testid={`hr-ytd-save-${r.employeeId}`} className={btn}>"] }])],
  ["ownerLaneHunk", dSharedOk(D_APPR, [{ added: ["x // HR VIS-5e · A ◂"], removed: ["anything"] }])]];
 for (const [n, v] of [...acc, ...sh]) if (v !== true) bad.push(`refused:${n}:${String(v).slice(0, 60)}`);
 for (const [n, v] of ref) if (v === true) bad.push(`accepted:${n}`);
 return bad;
}
/** -U0 hunks (with positions) between two texts — git diff --no-index on files under the OS temp dir, removed right after */
function diffTexts(a: string, b: string): HkP[] {
 const fs = require_("node:fs"), os = require_("node:os"), path = require_("node:path"), cp = require_("node:child_process");
 const d = fs.mkdtempSync(path.join(os.tmpdir(), "qc-v5e-d-")), fa = path.join(d, "a.ts"), fb = path.join(d, "b.ts");
 try { fs.writeFileSync(fa, a); fs.writeFileSync(fb, b); let out = ""; try { out = cp.execFileSync("git", ["diff", "--no-index", "-U0", fa, fb], { encoding: "utf8" }); } catch (e) { out = String((e as { stdout?: string }).stdout ?? ""); } return hunksTextPos(out); }
 finally { fs.rmSync(d, { recursive: true, force: true }); }
}
import { createRequire } from "node:module";
const require_ = createRequire(import.meta.url);

// ═════════════ the section ═════════════
type Chk = (id: string, ok: boolean, want: string, got: string) => void;
export async function dRun(x: { BASE: string; chk: Chk; SUITE: string }): Promise<void> {
 const { BASE, chk, SUITE } = x, PIN = pinnedBase(VIS5E_D_TICKET_BASE, BASE, "QC_VIS5E_D_BASE");
 const L = (xs: string[], n = 6) => xs.slice(0, n).join(" | ") || "ok", nm = (f: string) => f.split("/").pop()!;
 const at = (f: string) => fileAt(PIN, f) ?? "";
 // D-S1
 const FILES = [D_ACT, D_PAY, D_OPEN, D_APPR, D_OPEN_UI], s1: string[] = [];
 if (laneOf(D_ACT) !== "D" || laneOf(D_PAY) !== "D" || laneOf(D_OPEN) !== "D") s1.push(`lanes ${laneOf(D_ACT)}/${laneOf(D_PAY)}/${laneOf(D_OPEN)}`);
 if (laneOf(D_APPR) !== "A" || !(VIS5E_SHARED[D_APPR] ?? []).includes("D") || laneOf(D_OPEN_UI) !== "B" || !(VIS5E_SHARED[D_OPEN_UI] ?? []).includes("D")) s1.push("shared files");
 const RET0 = (await import("./qc-hr-retired.mjs" as string)) as Any, retDS1p = RET0.retiredAt("qc-hr-vis-5e", "D-S1.pay"), retDS2p = RET0.retiredAt("qc-hr-vis-5e", "D-S2.pay"); for (const r of [retDS1p, retDS2p]) if (r) console.log(RET0.retiredLine(r)); /* ORACLE-EDIT (TAXOPT · COMMON §H.1) 19 Dec ▸ payroll-actions.ts lane-D file freezes RETIRED once VIS-5e's merge ab48e25f3 is an ancestor · its guards (reverseRunAction) + the other lane-D files keep judging ◂ */
 for (const f of FILES) if (!(retDS1p && f === D_PAY) /* ORACLE-EDIT (TAXOPT · COMMON §H.1) ◂ */ && rd(f) !== (fileAt(BASE, f) ?? "") && !tv2Only(BASE, f) && vis5eOk(BASE, f) !== true) s1.push(`${nm(f)}: ${vis5eOk(BASE, f)}`); /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set) ◂ */
 chk("D-S1", !s1.length, "registered · unchanged or accepted", L(s1));
 // D-S2
 const s2: string[] = [];
 for (const f of Object.keys(D_NAMED)) if (tv2LostAt(PIN, f).length) s2.push(`${nm(f)}: a TENANT-V2 line of the pin was removed`); /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ a set line of the base may not disappear behind the view (tv2LostAt) ◂ */
 const RET = (await import("./qc-hr-retired.mjs" as string)) as Any, retDS2 = RET.retiredAt("qc-hr-vis-5e", "D-S2.acts"); if (retDS2) console.log(RET.retiredLine(retDS2)); /* ORACLE-EDIT (HR WALK-FIX · COMMON §H.1) 8 Dec ▸ D-S2: the lane-D byte freeze of actions.ts (dFnsOk: hunks marked HR VIS-5e · D · non-named top-level statements byte-identical) is RETIRED once VIS-5e's merge ab48e25f3 is an ancestor of HEAD · payroll-actions.ts + payroll-opening-actions.ts (dFnsOk) · the TENANT-V2 pin lines · the guards inside cancelLeaveAction / reverseRunAction / one · the shared approvals + opening-ui pages keep judging ◂ */
 for (const f of Object.keys(D_NAMED)) if (!(retDS2 && f === D_ACT) /* ORACLE-EDIT (HR WALK-FIX · COMMON §H.1) ◂ */ && !(retDS2p && f === D_PAY) /* ORACLE-EDIT (TAXOPT · COMMON §H.1) 19 Dec ◂ */ && tv2NowView(f) !== tv2View(f, at(f))) { const v = dFnsOk(f, tv2View(f, at(f)), tv2NowView(f), tv2IsSrc(f) ? hunksTextPos(tv2DiffView(PIN, f)) : hunksPos(PIN, f)); if (v !== true) s2.push(`${nm(f)}: ${v}`); } /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set) ◂ */
 const nowActs = rd(D_ACT), nowPay = rd(D_PAY), nowOpen = rd(D_OPEN);
 const keep: [string, string, RegExp][] = [[nowActs, "cancelLeaveAction", /requireTenant\(\)/], [nowActs, "cancelLeaveAction", /cancelLeave\(\s*\{\s*tenantId:\s*auth\.active\.tenantId,\s*systemId\s*\},\s*leaveId,\s*\{\s*actorUserId:\s*auth\.active\.userId,\s*hideForeign:\s*true\s*\}\s*\)/],
  [nowPay, "reverseRunAction", /assertHrCan\(auth,\s*"hr\.payroll\.reverse"\)/], [nowPay, "reverseRunAction", /assertRunAllBranches\(auth\)/], [nowPay, "reverseRunAction", /hrTargetOwned\(\{\s*tenantId:\s*auth\.active\.tenantId,\s*systemId\s*\}\)/], [nowPay, "reverseRunAction", /reverseRun\(ctx,\s*runId,\s*reason,\s*\{\s*userId:\s*auth\.active\.userId,\s*isOwner:\s*auth\.active\.role === "OWNER"\s*\}\)/],
  [nowOpen, "one", /requireTenant\(\)/], [nowOpen, "one", /hrTargetOwned\(\{\s*tenantId:\s*auth\.active\.tenantId,\s*systemId\s*\}\)/], [nowOpen, "one", /keyGate\(auth\)/], [nowOpen, "one", /ID_RE\.test\(/], [nowOpen, "one", /saveOpeningYtd\(\{\s*tenantId:\s*auth\.active\.tenantId,\s*systemId\s*\},\s*hrViewerOf\(auth\)/]];
 for (const [src, fn, re] of keep) if (!re.test(code(fnOf(src, fn)))) s2.push(`${fn} lost ${String(re).slice(1, 40)}`);
 for (const f of [D_APPR, D_OPEN_UI]) { const v = dSharedOk(f, hunksPos(PIN, f) as Hk[]); if (v !== true) s2.push(`${nm(f)}: ${v}`); }
 chk("D-S2", !s2.length, "named functions only · guards kept", L(s2));
 // D-N1
 const n1 = dControls(PIN);
 chk("D-N1", !n1.length, "all controls", L(n1));
 // D-S3 · D-M1 (B2)
 const cl = code(fnOf(nowActs, "cancelLeaveAction")), appr = code(rd(D_APPR));
 const binder = dTops(rd(D_APPR)).filter((t) => t.kind === "fn" || t.kind === "other").map((t) => code(t.text)).find((t) => /await\s+cancelLeaveAction\(/.test(t)) ?? (/async\s*\([^)]*\)\s*=>\s*\{[^}]*await\s+cancelLeaveAction\(/.exec(appr)?.[0] ?? "");
 const s3 = { noThrow: !/\bthrow\b/.test(cl) || "throw in cancelLeaveAction", notVoid: !/cancelLeaveAction\(formData: FormData\): Promise<void>/.test(cl) || "returns Promise<void>", okTrue: /return\s*\{\s*ok:\s*true\s*\}/.test(cl) || "no { ok: true }", fail: /ok:\s*false[\s\S]*code[\s\S]*reason|code[\s\S]*reason[\s\S]*ok:\s*false/.test(cl) || "no { ok: false, code, reason }",
  rawBinding: !/action=\{cancelLeaveAction\}/.test(appr) || "action={cancelLeaveAction} still bound", binder: !!binder || "no server function awaiting cancelLeaveAction", redirect: (/redirect\(/.test(binder) && /\/app\/approvals/.test(binder) && /hrleave=/.test(binder)) || "binder does not redirect to /app/approvals?hrleave=",
  noReasonInUrl: !/redirect\([^)]*\.reason/.test(binder) || "reason text in the URL", readsParam: /searchParams/.test(appr) && /hrleave/.test(appr) || "page does not read hrleave", flash: /data-testid="hr-leave-cancel-flash"/.test(appr) || "no hr-leave-cancel-flash" };
 chk("D-S3", Object.values(s3).every((v) => v === true), "contract", Object.entries(s3).filter(([, v]) => v !== true).map(([, v]) => v).join(" · ") || "all");
 const TX = cancelTexts(PIN), th = flatJ(JSON.parse(rd(TH) || "{}")), en = flatJ(JSON.parse(rd(EN) || "{}")), thP = flatJ(JSON.parse(fileAt(PIN, TH) ?? "{}")), enP = flatJ(JSON.parse(fileAt(PIN, EN) ?? "{}"));
 const m1: string[] = [];
 for (const c of CANCEL_CODES) { const k = `hr.leave.cancelMsg.${c}`; if (th[k] !== TX[c]) m1.push(`${c}: th ${th[k] === undefined ? "missing" : "≠ today's text"}`); if (typeof en[k] !== "string" || !String(en[k]).trim()) m1.push(`${c}: en missing`); else if (THAI_D.test(String(en[k])) || String(en[k]).length > 100) m1.push(`${c}: en not short English`); /* ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ruling R3 ◂ */ }
 { const f = th["hr.leave.cancelMsg.failed"], fe = en["hr.leave.cancelMsg.failed"]; if (typeof f !== "string" || !Object.values(thP).includes(f) || !THAI_D.test(f)) m1.push(`failed: th ${f === undefined ? "missing" : "is not a sentence the product already has"}`); if (typeof fe !== "string" || !fe.trim() || THAI_D.test(fe) || fe.length > 100) m1.push("failed: en missing / not short English"); } // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ruling R5 ▸ th = an existing th message value at the pin ◂
 const oldLeave = Object.keys(thP).filter((k) => k.startsWith("hr.leave.")), changed = [...oldLeave.filter((k) => th[k] !== thP[k] || en[k] !== enP[k])];
 if (changed.length) m1.push(`existing hr.leave keys changed: ${changed.slice(0, 3).join(",")}`);
 if (Object.values(TX).some((v) => v.startsWith("∅"))) m1.push(`pin texts unreadable ${Object.entries(TX).filter(([, v]) => v.startsWith("∅")).map(([k]) => k).join(",")}`);
 chk("D-M1", !m1.length, "10 codes · th = today's bytes · en present", L(m1, 12));
 // D-S4 (D2)
 const oneFn = code(fnOf(nowOpen, "one")), sv = code(fnOf(nowOpen, "saveOpeningYtdOneAction")), zv = code(fnOf(nowOpen, "zeroOpeningYtdOneAction")), ui = code(rd(D_OPEN_UI)), uiPin = at(D_OPEN_UI);
 const bulkLine = uiPin.split("\n").find((l) => l.includes('data-testid="hr-ytd-bulk-save"')) ?? "∅";
 const s4 = { saveExport: /^export async function saveOpeningYtdOneAction\(\s*employeeId:\s*\w+,\s*fd:\s*FormData\s*\)/.test(sv) && /\bone\(fd,\s*false,\s*(?:employeeId|typeof employeeId === "string" \? employeeId : (?:""|undefined|null))\)/ /* ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G3 ▸ the bound id may be passed on type-narrowed (the format test lives in one(), after the guards) ◂ */.test(sv) || "saveOpeningYtdOneAction(employeeId, fd) → one(fd, false, employeeId) missing",
  zeroExport: /^export async function zeroOpeningYtdOneAction\(\s*employeeId:\s*\w+,\s*fd:\s*FormData\s*\)/.test(zv) && /\bone\(fd,\s*true,\s*(?:employeeId|typeof employeeId === "string" \? employeeId : (?:""|undefined|null))\)/ /* ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G3 ▸ the bound id may be passed on type-narrowed (the format test lives in one(), after the guards) ◂ */.test(zv) || "zeroOpeningYtdOneAction(employeeId, fd) → one(fd, true, employeeId) missing",
  oneBound: /^async function one\(fd: FormData, zero: boolean, \w+\?: \w+/.test(oneFn) || "one() has no bound-id parameter",
  uiSave: /formAction=\{saveOpeningYtdOneAction\.bind\(null, r\.employeeId\)\}/.test(ui) || "save button not bound", uiZero: /formAction=\{zeroOpeningYtdOneAction\.bind\(null, r\.employeeId\)\}/.test(ui) || "zero button not bound",
  noName: !/<button\b[^>]*\bname="(one|zero)"/.test(ui) || "button still has name=one/zero", ids: (/hr-ytd-save-\$\{r\.employeeId\}/.test(ui) && /hr-ytd-zero-\$\{r\.employeeId\}/.test(ui)) || "test id gone", bulk: rd(D_OPEN_UI).includes(bulkLine) || "bulk button line changed" };
 chk("D-S4", Object.values(s4).every((v) => v === true), "contract", Object.entries(s4).filter(([, v]) => v !== true).map(([, v]) => v).join(" · ") || "all");
 // D-S5 (B11)
 const rv = code(fnOf(nowPay, "reverseRunAction"));
 const s5 = { kept: !/^\s*await reverseRun\(/m.test(rv) || "result of reverseRun discarded", typed: /Promise<\s*\{[^>]*ok/.test(rv.split("\n")[0] ?? "") || "return type has no ok", fail: /ok:\s*false[\s\S]*code[\s\S]*reason/.test(rv) || "no { ok: false, code, reason }" };
 chk("D-S5", Object.values(s5).every((v) => v === true), "contract", Object.entries(s5).filter(([, v]) => v !== true).map(([, v]) => v).join(" · ") || "all");
 try { await dDb(chk, SUITE, TX); } catch (e) { console.log(`🔴 lane-D DB part: ${errText(e)} ${(e as Error)?.stack?.split("\n").slice(1, 3).join(" | ")}`); } // the rest of the suite still runs (unreached D-F* = ❌ not reached)
}

// ═════════════ DB part — real actions in a Next request scope ═════════════
type Res = { kind: "RET" | "REDIRECT" | "THROW"; v?: unknown; url?: string; name?: string; msg?: string };
const show = (r: Res) => (r.kind === "RET" ? `RET ${JSON.stringify(r.v)?.slice(0, 110)}` : r.kind === "REDIRECT" ? `→ ${r.url}` : `THROW ${r.name}: ${String(r.msg).slice(0, 80)}`);
const same = (a: Res, b: Res) => a.kind === b.kind && JSON.stringify(a.v) === JSON.stringify(b.v) && a.url === b.url && a.name === b.name;
async function dDb(chk: Chk, SUITE: string, TX: Record<string, string>): Promise<void> {
 const { P, coreHash } = await qc4Env(SUITE), L = (xs: string[], n = 6) => xs.slice(0, n).join(" | ") || "ok";
 const nextWork = (await import("next/dist/server/app-render/work-async-storage.external.js" as string)) as Any, nextUnit = (await import("next/dist/server/app-render/work-unit-async-storage.external.js" as string)) as Any, nextCookies = (await import("next/dist/server/web/spec-extension/cookies.js" as string)) as Any;
 const inScope = async <T,>(cookie: string, pathname: string, fn: () => Promise<T>): Promise<T> => {
  const req = new Request(`http://qc.local${pathname}`, { headers: { cookie, "user-agent": SUITE, "x-forwarded-for": "203.0.113.125" } }), jar = new nextCookies.RequestCookies(req.headers);
  const ws = { route: pathname, page: `${pathname}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
  const unit = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: req.headers, draftMode: undefined, rootParams: {}, url: { pathname, search: "" } };
  return nextWork.workAsyncStorage.run(ws, () => nextUnit.workUnitAsyncStorage.run(unit, fn));
 };
 const caught = (e: unknown): Res => { const d = String((e as Any)?.digest ?? ""); if (d.startsWith("NEXT_REDIRECT")) return { kind: "REDIRECT", url: d.split(";").slice(2, -2).join(";") }; return { kind: "THROW", name: (e as Any)?.name ?? "Error", msg: errText(e) }; };
 const call = async (fn: unknown, args: unknown[], cookie: string | null, path = "/app"): Promise<Res> => {
  if (typeof fn !== "function") return { kind: "THROW", name: "MISSING", msg: "function absent" };
  try { const v = cookie === null ? await (fn as Any)(...args) : await inScope(cookie, path, () => (fn as Any)(...args)); return { kind: "RET", v }; } catch (e) { return caught(e); }
 };
 const fdOf = (o: Record<string, string | string[]>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x); return f; };
 const SYS = (await import("@/lib/modules/system/service" as string)) as Any, ACT = (await import("@/lib/modules/hr/actions" as string)) as Any, PAYA = (await import("@/lib/modules/hr/payroll-actions" as string)) as Any, OPA = (await import("@/lib/modules/hr/payroll-opening-actions" as string)) as Any;
 const SVC = (await import("@/lib/modules/hr/service" as string)) as Any, PAY = (await import("@/lib/modules/hr/payroll" as string)) as Any;
 const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q"), SLUG = `qc-hr-v5ed-${tag}`, fx = makeFixtures(P, coreHash, SLUG);
 let T = "", T2 = "";
 try {
  T = await fx.newTenant("", "QC V5eD shop"); T2 = await fx.newTenant("-b", "QC V5eD other shop");
  const U1 = await fx.newUnit(T, `QCV5eD สาขาหนึ่ง ${tag}`, "u1"), U2 = await fx.newUnit(T, `QCV5eD สาขาสอง ${tag}`, "u2");
  const S = (await SYS.createSystem(T, "HR", `HR ${tag}`)).id as string, S2 = (await SYS.createSystem(T, "HR", `HR2 ${tag}`)).id as string, SB = (await SYS.createSystem(T2, "HR", `HRB ${tag}`)).id as string;
  for (const u of [U1, U2]) await SYS.linkUnit(T, S, u).catch(() => undefined);
  const PK = { "hr.payroll.read": true, "hr.payroll.create": true, "hr.payroll.approve": true, "hr.payroll.pay": true, "hr.payroll.reverse": true };
  const mk = (k: string, r: "OWNER" | "MANAGER" | "STAFF", ua: string[], p: Record<string, boolean>, t = T) => fx.mkUser(t, k, `QCV5eD ${k} ${tag}`, r, ua, p);
  const W = { owner: await mk("owner", "OWNER", [], {}), pay: await mk("pay", "STAFF", [], PK), payU1: await mk("payu1", "STAFF", [U1], PK), mgr: await mk("mgr", "MANAGER", [], {}), key: await mk("key", "STAFF", [], { "hr.employee.create": true }),
   member: await mk("member", "STAFF", [], {}), self: await mk("self", "STAFF", [], { "hr.leave.request": true }), selfPay: await mk("selfpay", "STAFF", [], PK), other: await mk("other", "OWNER", [], {}, T2) };
  const E: Record<string, string> = {};
  for (let i = 0; i <= 13; i++) E[`e${i}`] = await fx.mkEmp(T, S, `QCV5eD e${i} ${tag}`, { unitId: i === 13 ? U2 : U1, startDate: "2020-01-01", linkedUserId: i === 0 ? W.owner.id : i === 1 ? W.self.id : i === 2 ? W.selfPay.id : null });
  E.eS2 = await fx.mkEmp(T, S2, `QCV5eD eS2 ${tag}`, { startDate: "2020-01-01" }); E.eT2 = await fx.mkEmp(T2, SB, `QCV5eD eT2 ${tag}`, { startDate: "2020-01-01" });
  // ── B2 cancel leave ──
  const pol = (await P.approvalPolicy.create({ data: { tenantId: T, name: `QCV5eD ลา ${tag}`, entityType: "HrLeave", systemId: S } })).id as string;
  const lv = async (emp: string, status: string, chain?: { status: string; by: string }, from = "2030-03-04") => {
   const id = (await P.hrLeave.create({ data: { tenantId: T, systemId: S, employeeId: emp, type: "PERSONAL", fromDate: dbDate(from), toDate: dbDate(from), status } })).id as string;
   if (chain) await P.approvalRequest.create({ data: { tenantId: T, policyId: pol, entityType: "HrLeave", entityId: id, systemId: S, status: chain.status, requestedById: chain.by, idempotencyKey: `approval-HrLeave-${id}` } });
   return id;
  };
  const LV = { l1: await lv(E.e1!, "PENDING"), l2: await lv(E.e1!, "PENDING", { status: "PENDING", by: W.mgr.id }), l3: await lv(E.e1!, "PENDING", { status: "APPROVED", by: W.self.id }), l4: await lv(E.e0!, "APPROVED", undefined, "2020-01-06"),
   l5: await lv(E.e1!, "REJECTED"), l6: await lv(E.e1!, "CANCELLED"), l7: await lv(E.e1!, "PENDING", { status: "PENDING", by: W.self.id }) };
  const snapLeaves = async () => JSON.stringify(await P.hrLeave.findMany({ where: { tenantId: T }, select: { id: true, status: true }, orderBy: { id: "asc" } })) + JSON.stringify(await P.approvalRequest.findMany({ where: { tenantId: T }, select: { entityId: true, status: true }, orderBy: { entityId: "asc" } }));
  const ctx = { tenantId: T, systemId: S }, svc = (c: Any, id: string, actor: string) => SVC.cancelLeave(c, id, { actorUserId: actor, hideForeign: true });
  const cases: [string, Any, Record<string, string>, string | null][] = [ // name · viewer · form · expected reason (null = CANCEL_FORM_INVALID)
   ["invalid", W.self, { systemId: S }, null], ["noSuchLeave", W.self, { systemId: S, leaveId: "qcv5ednosuchleave" }, (await svc(ctx, "qcv5ednosuchleave", W.self.id)).reason],
   ["otherTenant", W.other, { systemId: S, leaveId: LV.l1 }, (await svc({ tenantId: T2, systemId: S }, LV.l1, W.other.id)).reason], ["foreign", W.member, { systemId: S, leaveId: LV.l1 }, (await svc(ctx, LV.l1, W.member.id)).reason],
   ["notMine", W.self, { systemId: S, leaveId: LV.l2 }, (await svc(ctx, LV.l2, W.self.id)).reason], ["decided", W.self, { systemId: S, leaveId: LV.l3 }, (await svc(ctx, LV.l3, W.self.id)).reason],
   ["started", W.owner, { systemId: S, leaveId: LV.l4 }, (await svc(ctx, LV.l4, W.owner.id)).reason], ["rejected", W.self, { systemId: S, leaveId: LV.l5 }, (await svc(ctx, LV.l5, W.self.id)).reason], ["cancelled", W.self, { systemId: S, leaveId: LV.l6 }, (await svc(ctx, LV.l6, W.self.id)).reason]];
  const before = await snapLeaves(), f1: string[] = [], outs: Res[] = [], codeOf = (r: string) => Object.entries(TX).find(([, t]) => t === r)?.[0] ?? "∅";
  for (const [n, w, form, want0] of cases) {
   const want = want0 ?? TX.invalid!, r = await call(ACT.cancelLeaveAction, [fdOf(form)], w.cookie, "/app/approvals"), v = r.v as Any;
   if (r.kind !== "RET" || v?.ok !== false || v?.reason !== want || v?.code !== codeOf(want)) f1.push(`${n}: ${show(r)}${r.kind === "THROW" && String(r.msg).includes(want) ? " (= today's text, thrown)" : ""}`);
   if (["noSuchLeave", "otherTenant", "foreign"].includes(n)) outs.push(r);
  }
  if (outs.length === 3 && !(same(outs[0]!, outs[1]!) && same(outs[1]!, outs[2]!))) f1.push("outsider answers differ");
  if ((await snapLeaves()) !== before) f1.push("rows changed by a refusal");
  if (Object.values(TX).some((t) => t.startsWith("∅"))) f1.push("pin texts unreadable");
  chk("D-F1", !f1.length, "9 × { ok:false, code, reason = today's bytes } · outsiders identical · no row", L(f1, 4));
  const okR = await call(ACT.cancelLeaveAction, [fdOf({ systemId: S, leaveId: LV.l7 })], W.self.cookie, "/app/approvals");
  const l7 = await P.hrLeave.findUnique({ where: { id: LV.l7 }, select: { status: true } }), r7 = await P.approvalRequest.findFirst({ where: { tenantId: T, entityId: LV.l7 }, select: { status: true } }), a7 = await P.auditLog.count({ where: { tenantId: T, action: "hr.leave.cancel", targetId: LV.l7 } });
  const others = JSON.parse((await snapLeaves()).split("][")[0] + "]").filter((x: Any) => x.id !== LV.l7), othersBefore = JSON.parse(before.split("][")[0] + "]").filter((x: Any) => x.id !== LV.l7);
  chk("D-F2", l7?.status === "CANCELLED" && r7?.status === "CANCELLED" && a7 === 1 && JSON.stringify(others) === JSON.stringify(othersBefore) && okR.kind !== "THROW", "leave + request CANCELLED · 1 audit · others unchanged", `leave=${l7?.status} req=${r7?.status} audit=${a7} others=${JSON.stringify(others) === JSON.stringify(othersBefore)} ${show(okR)}`);
  chk("D-F3", okR.kind === "RET" && JSON.stringify(okR.v) === '{"ok":true}', "RET {\"ok\":true}", show(okR));
  // ── B11 reverse ──
  const run = (await P.hrPayrollRun.create({ data: { tenantId: T, systemId: S, periodKey: "2025-01", payDate: new Date("2025-01-31T03:00:00Z") } })).id as string;
  const runSnap = async () => JSON.stringify(await P.hrPayrollRun.findMany({ where: { tenantId: T }, select: { id: true, status: true, journalEntryId: true }, orderBy: { id: "asc" } }));
  const act0 = { userId: W.owner.id, isOwner: true }, sNo = await PAY.reverseRun(ctx, "qcv5ednosuchrun", undefined, act0), sRun = await PAY.reverseRun(ctx, run, undefined, act0), rs0 = await runSnap();
  const exp = (s: Any) => JSON.stringify({ ok: false, code: s.code, reason: s.note });
  const rNo = await call(PAYA.reverseRunAction, [fdOf({ systemId: S, runId: "qcv5ednosuchrun" })], W.owner.cookie, `/app/sys/${S}/hr/payroll`), rRun = await call(PAYA.reverseRunAction, [fdOf({ systemId: S, runId: run })], W.owner.cookie, `/app/sys/${S}/hr/payroll`), rAud0 = await P.auditLog.count({ where: { tenantId: { in: [T, T2] }, action: { startsWith: "hr.payroll.reverse" } } }), rOther = await call(PAYA.reverseRunAction, [fdOf({ systemId: S, runId: run })], W.other.cookie, `/app/sys/${S}/hr/payroll`), rUnk = await call(PAYA.reverseRunAction, [fdOf({ systemId: "qcv5ednosuchsys", runId: run })], W.owner.cookie, "/app/sys/qcv5ednosuchsys/hr/payroll"), rAud1 = await P.auditLog.count({ where: { tenantId: { in: [T, T2] }, action: { startsWith: "hr.payroll.reverse" } } });
  const f5: string[] = [];
  if (!(rNo.kind === "RET" && JSON.stringify(rNo.v) === exp(sNo))) f5.push(`noSuchRun ${show(rNo)} want ${exp(sNo).slice(0, 80)}`);
  if (!(rRun.kind === "RET" && JSON.stringify(rRun.v) === exp(sRun))) f5.push(`v1Draft ${show(rRun)} want ${exp(sRun).slice(0, 80)}`);
  if (!(rUnk.kind === "RET" && JSON.stringify(rUnk.v) === JSON.stringify({ ok: false, code: "NOT_FOUND", reason: sNo.note }))) f5.push(`unknownSystem ${show(rUnk)}`);
  if (!same(rOther, rUnk)) f5.push(`otherTenant ${show(rOther)} ≠ unknownSystem`);
  if (rAud1 !== rAud0) f5.push(`unknown system / other tenant wrote ${rAud1 - rAud0} reverse audit row(s) (priv-3b X2: none)`);
  if ((await runSnap()) !== rs0) f5.push("run row changed");
  chk("D-F5", !f5.length, "{ ok:false, code, reason = reverseRun note } · unknown system + other tenant = { NOT_FOUND, same note } with no audit", L(f5, 3));
  const fb = [await call(PAYA.reverseRunAction, [fdOf({ systemId: S, runId: run })], W.member.cookie), await call(PAYA.reverseRunAction, [fdOf({ systemId: S, runId: run })], W.mgr.cookie)];
  chk("D-F6", fb.every((r) => r.kind === "THROW" && r.name === "ForbiddenError") && (await runSnap()) === rs0, "member + manager: THROW ForbiddenError · run unchanged", fb.map(show).join(" | "));
  // ── D2 opening balances ──
  const Y = "2025", YN = Number(Y), base = { systemId: S, taxYear: Y };
  const fields = (id: string) => ({ [`asof_${id}`]: `${Y}-03-31`, [`months_${id}`]: "3", [`inc_${id}`]: "30,000.00", [`wht_${id}`]: "0", [`sso_${id}`]: "750.00" });
  const rows = async (emp?: string) => (await P.hrPayrollOpeningYtd.findMany({ where: { tenantId: T, ...(emp ? { employeeId: emp } : {}) }, select: { employeeId: true, taxYear: true, asOfDay: true, months: true, incomeSatang: true, whtSatang: true, ssoSatang: true, rev: true, supersededAt: true } })) as Any[];
  const val = (r: Any) => JSON.stringify({ ...r, employeeId: undefined, asOfDay: String(r?.asOfDay?.toISOString?.() ?? r?.asOfDay) });
  const oldCall = (w: Any, zero: boolean, id: string) => call(zero ? OPA.zeroOpeningYtdAction : OPA.saveOpeningYtdAction, [fdOf({ ...base, ...(zero ? {} : fields(id)), [zero ? "zero" : "one"]: id })], w.cookie, `/app/sys/${S}/hr/payroll`);
  const newCall = (w: Any | null, zero: boolean, id: unknown, fdId = typeof id === "string" ? id : "x") => call(zero ? OPA.zeroOpeningYtdOneAction : OPA.saveOpeningYtdOneAction, [id, fdOf({ ...base, ...(zero ? {} : fields(fdId)) })], w === null ? null : w.cookie, `/app/sys/${S}/hr/payroll`);
  // D-F7 — bound id not a string / malformed · // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G3 ▸ ruling G3 (review S3 · hunt N2): no redirect built from an unvalidated system id, none before the session check — a bad bound id ends at /app or is refused by one() after the guards ◂
  const noUrl = await oldCall(W.owner, true, "a b"), n0 = (await rows()).length, f7: string[] = [], EVIL = ["x/../../../../evil", "//evil.example", "x?y=1#z", "qc\r\nevil", "e".repeat(300) + "vil"], BADS = [123, null, undefined, { id: E.e3 }, [E.e3], "", "a b", "../x", "x".repeat(65), "e;x"];
  const raw = (fn: Any, id: unknown, systemId: string, cookie: string | null) => call(fn, [id, fdOf({ systemId, taxYear: Y })], cookie, `/app/sys/${S}/hr/payroll`), leak = (r: Res) => /evil|\/sys\/x|[\r\n]/.test(String(r.url ?? ""));
  for (const z of [false, true]) {
   const fn = z ? OPA.zeroOpeningYtdOneAction : OPA.saveOpeningYtdOneAction, anon = await raw(fn, E.e3, S, ""); // a well-formed bound id without a session = the session check's own answer
   for (const bad of BADS) {
    const tag = `${z ? "zero" : "save"}(${JSON.stringify(bad)?.slice(0, 12)})`;
    const a = await newCall(null, z, bad); if (a.kind === "REDIRECT" && !["/app", "/login"].includes(String(a.url).split("?")[0]!)) f7.push(`${tag} no request scope: ${show(a)} — redirect before the session check`);
    const b = await newCall(W.owner, z, bad); if (!(b.kind === "REDIRECT" && (b.url === "/app" || same(b, noUrl)))) f7.push(`${tag} owner: ${show(b)}`);
    for (const ev of EVIL.slice(0, typeof bad === "number" || bad === "a b" ? EVIL.length : 1)) {
     const c = await raw(fn, bad, ev, W.owner.cookie); if (!(c.kind === "REDIRECT" && c.url === "/app") || leak(c)) f7.push(`${tag} owner + system «${ev.slice(0, 14)}»: ${show(c)}`);
     const d0 = await raw(fn, bad, ev, ""); if (!same(d0, anon) || leak(d0)) f7.push(`${tag} no session + system «${ev.slice(0, 14)}»: ${show(d0)} ≠ ${show(anon)}`);
    }
   }
  }
  if ((await rows()).length !== n0) f7.push("row written");
  chk("D-F7", !f7.length && noUrl.kind === "REDIRECT", `bad bound id: /app or ${show(noUrl)} after the guards · never a URL from the posted system id · no session = the session check's answer · no row`, `${f7.length}: ${L(f7, 4)}`);
  // D-F8 — other system · other tenant · outside the caller's pay scope
  const f8: string[] = [];
  for (const [n, w, id] of [["otherSystem", W.owner, E.eS2!], ["otherTenant", W.owner, E.eT2!], ["branchLimitedPayroll", W.payU1, E.e13!]] as [string, Any, string][]) for (const z of [false, true]) {
   const o = await oldCall(w, z, id), nw = await newCall(w, z, id);
   if (!same(o, nw)) f8.push(`${n}/${z ? "zero" : "save"}: new ${show(nw)} ≠ today ${show(o)}`); else if (o.kind === "REDIRECT" && /ymsg=saved/.test(o.url ?? "")) f8.push(`${n}: today's path SAVED (fixture?)`);
  }
  if ((await rows()).length !== n0) f8.push("row written");
  chk("D-F8", !f8.length, "byte-identical to today's path · no row", L(f8, 3));
  // D-F9 — viewer matrix
  const f9: string[] = [], saved: string[] = [];
  for (const [n, w, oldId, newId] of [["owner", W.owner, E.e3!, E.e4!], ["payroll", W.pay, E.e5!, E.e6!]] as [string, Any, string, string][]) for (const z of [false, true]) {
   const oid = z ? `${oldId}` : oldId, o = await oldCall(w, z, oid), cnt = (await rows(newId)).length, nw = await newCall(w, z, newId), nr = await rows(newId), or = await rows(oid);
   const live = (rs: Any[]) => rs.filter((r) => !r.supersededAt);
   if (!same(o, nw) || !/ymsg=saved/.test(o.url ?? "")) f9.push(`${n}/${z ? "zero" : "save"}: new ${show(nw)} · today ${show(o)}`);
   else if (nr.length !== cnt + 1 || live(nr).length !== 1 || val(live(nr)[0]) !== val(live(or)[0])) f9.push(`${n}/${z ? "zero" : "save"}: rows ${cnt}→${nr.length} live=${live(nr).length} same=${val(live(nr)[0]) === val(live(or)[0])}`);
   else saved.push(`${n}/${z ? "zero" : "save"}`);
   if (!z) { await P.hrPayrollOpeningYtd.deleteMany({ where: { tenantId: T, employeeId: { in: [oldId, newId] } } }); }
  }
  const n9 = (await rows()).length;
  for (const [n, w, id] of [["manager", W.mgr, E.e7!], ["staffKey", W.key, E.e7!], ["member", W.member, E.e7!], ["self", W.self, E.e1!], ["payrollSelfOwn", W.selfPay, E.e2!], ["otherTenantOwner", W.other, E.e7!]] as [string, Any, string][]) for (const z of [false, true]) {
   const o = await oldCall(w, z, id), nw = await newCall(w, z, id);
   if (!same(o, nw)) f9.push(`${n}/${z ? "zero" : "save"}: new ${show(nw)} ≠ today ${show(o)}`); else if (/ymsg=saved/.test(o.url ?? "")) f9.push(`${n}: today's path saved (fixture?)`);
  }
  if ((await rows()).length !== n9) f9.push("refused viewer wrote a row");
  chk("D-F9", !f9.length && saved.length === 4, "owner + payroll save/zero = today + exactly 1 row · 6 refused viewers = today byte for byte", L(f9, 3) + ` · saved ${saved.join(",")}`);
  // D-F10 — issued 50 ทวิ
  await P.hrTaxCertificate.create({ data: { tenantId: T, systemId: S, employeeId: E.e10!, taxYear: YN, kind: "ANNUAL", docSeq: 1, docNo: `QCV5eD-${tag}-1`, formSeq: 1, contentJson: {}, contentSha256: "0".repeat(64), issuedAt: new Date("2026-01-15T03:00:00Z"), issuedById: W.owner.id } });
  const f10: string[] = [], n10 = (await rows()).length;
  for (const z of [false, true]) { const o = await oldCall(W.owner, z, E.e10!), nw = await newCall(W.owner, z, E.e10!); if (!same(o, nw) || !/ymsg=CERT_ISSUED/.test(o.url ?? "")) f10.push(`${z ? "zero" : "save"}: new ${show(nw)} · today ${show(o)}`); }
  if ((await rows()).length !== n10) f10.push("row written");
  chk("D-F10", !f10.length, "CERT_ISSUED like today · no row", L(f10, 2));
  // D-F11 — bulk save unchanged
  const nb = (await rows()).length, ids = [E.e11!, E.e12!];
  const bf = fdOf({ ...base, emp: ids, ...fields(ids[0]!), ...fields(ids[1]!), [`orig_${ids[0]}`]: "||||", [`orig_${ids[1]}`]: "||||" });
  const rb = await call(OPA.saveOpeningYtdBulkAction, [bf], W.owner.cookie, `/app/sys/${S}/hr/payroll`), nb2 = (await rows()).length;
  chk("D-F11", rb.kind === "REDIRECT" && /ymsg=bulk(Warn)?&yn=2/.test(rb.url ?? "") && nb2 === nb + 2, "ymsg=bulk&yn=2 · +2 rows", `${show(rb)} rows ${nb}→${nb2}`);
 } finally {
  for (const t of [T, T2].filter(Boolean)) for (const m of ["hrTaxCertificate", "hrPayrollOpeningYtd"]) await P[m].deleteMany({ where: { tenantId: t } }).catch((e: unknown) => console.log(`  ⚠ cleanup ${m}: ${errText(e).slice(0, 80)}`));
  await cleanupFx(P, fx, SLUG);
  const res = await residueOf(P, fx, SLUG, "qc-hr-v5ed-");
  for (const t of fx.tenants) for (const m of ["hrTaxCertificate", "hrPayrollOpeningYtd", "approvalRequest", "approvalPolicy"]) { const n = await P[m].count({ where: { tenantId: t } }).catch(() => -1); if (n !== 0) res.push(`${m}=${n}`); }
  chk("D-Z1", !res.length, "none", res.join(",") || "none");
 }
}
