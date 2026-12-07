// qc-hr-main-merge-lib.mts — helpers of scripts/qc-hr-main-merge.mts (MAIN-MERGE Step B · 4 Dec 2026) · ⚠️ ORACLE-EDIT only
//   static table of the 22 actions the production hotfix guards (ids + refusal as ruled for V2) · the five typeof lines · fixture world of the ten ported guards · fingerprint incl. limiter buckets.
import { type Any, type Fx, type Who, dbDate, addDay } from "./qc-hr-lib.mjs";
import { rd, F, bodyNorm, makeDigest } from "./qc-hr-tenant-v2-lib.mjs";
import { MM_PORT, MM_OURS, mmMarked, mmView, mmLost } from "./qc-hr-main-merge-set.mjs";
import { execFileSync } from "node:child_process";
import { ROOT } from "./qc-hr-tenant-v2-lib.mjs";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const OBJ = "{ tenantId: auth.active.tenantId, systemId }", EMP = ", { employeeId }";
const NOEMP = `return { status: "error", message: "ไม่พบพนักงาน" };`;
/** [file, action, ids after the system (as ruled for V2), refusal of the guard — exact text for the ten ported guards, null = guard of an earlier ticket (PRIV-3 / VIS-5e), only counted/placed] */
export type Guard = readonly [string, string, string, string | null];
export const GUARDS: readonly Guard[] = [
  [F.act, "createEmployeeAction", "", null], [F.act, "updateEmployeeAction", "", null], [F.act, "removeEmployeeAction", "", null], [F.act, "restoreEmployeeAction", "", null],
  [F.act, "clockAction", EMP, `return { ok: false, reason: "ไม่พบพนักงาน" };`], // ruling R2
  [F.act, "saveEmployeeProfileAction", EMP, NOEMP],
  [F.act, "addEmployeeDocAction", EMP, "return;"],
  [F.act, "removeEmployeeDocAction", "", "return;"],
  [F.act, "setPinAction", EMP, NOEMP],
  [F.act, "kioskClockAction", "", `return { status: "error", message: PIN_TEXT.wrong };`], // ruling R3: system only (main: + employeeId)
  [F.act, "requestLeaveAction", ", posted ? { employeeId: posted } : {}", "return leaveRefusalOf(LEAVE_EMPLOYEE_NOT_FOUND);"], // rulings Q2 / R1 (main: always employeeId)
  [F.act, "decideLeaveAction", "", "return;"], // ruling R4
  [F.act, "bulkDecideLeaveAction", "", `return { status: "error", message: "ไม่พบระบบ" };`], // ruling R4
  [F.act, "setWorkScheduleAction", EMP, "return;"],
  [F.pay, "setSalaryProfileAction", EMP, null], [F.pay, "createPayrollRunAction", "", null], [F.pay, "approvePayrollRunAction", "", null], [F.pay, "reverseRunAction", "", null],
  [F.pay, "markPaidAction", "", null], [F.pay, "requestAdjustmentAction", "", null], [F.pay, "decideAdjustmentAction", "", null], [F.pay, "cancelAdjustmentAction", "", null],
];
export const PORTED = GUARDS.filter((g) => g[3] !== null).map((g) => g[1]);
const TS = `typeof systemId !== "string"`, TE = `typeof employeeId !== "string"`;
export const TYPEOF: readonly [string, string, string, string][] = [
  [F.pay, "requestAdjustmentAction", TS, NOEMP], [F.act, "saveEmployeeProfileAction", `${TS} || ${TE}`, NOEMP], [F.act, "setPinAction", `${TS} || ${TE}`, NOEMP],
  [F.act, "kioskClockAction", TS, NOEMP], [F.act, "bulkDecideLeaveAction", TS, `return { status: "error", message: "ไม่พบระบบ" };`],
];
/** T7: exactly one hrTargetOwned per action · first await after the session · ids as ruled · (ported) the ruled refusal */
export function guardProblems(): string[] {
  const bad: string[] = [];
  for (const [file, name, ids, refusal] of GUARDS) {
    const body = bodyNorm(file, name);
    if (!body) { bad.push(`${name}: not found`); continue; }
    const n = body.split("hrTargetOwned(").length - 1;
    if (n !== 1) { bad.push(`${name}: ${n} hrTargetOwned call(s)`); continue; }
    const awaits = [...body.matchAll(/\bawait\s+([A-Za-z_$][\w$.]*)\s*\(/g)].map((x) => x[1]!).filter((a) => a !== "requireTenant");
    if (awaits[0] !== "hrTargetOwned") bad.push(`${name}: first await after the session = ${awaits[0] ?? "none"}`);
    const call = `if (!(await hrTargetOwned(${OBJ}${ids})))`;
    if (!body.includes(call)) bad.push(`${name}: ids differ from "${ids || "system only"}"`);
    else if (refusal !== null && !body.includes(`${call} ${refusal}`)) bad.push(`${name}: refusal is not "${refusal}"`);
    if (name === "kioskClockAction" && !(body.indexOf("canRunKiosk(") < body.indexOf("hrTargetOwned(") && body.indexOf("hrTargetOwned(") < body.indexOf("kioskClock("))) bad.push(`${name}: guard must sit after canRunKiosk and before the PIN verifier`);
    if (name === "setPinAction" && !(body.indexOf("hrTargetOwned(") < body.indexOf("checkRateLimitDb("))) bad.push(`${name}: guard must come before the set-PIN bucket`);
  }
  return bad;
}
export const typeofProblems = () => TYPEOF.filter(([f, n, c, r]) => !bodyNorm(f, n).includes(`const auth = await requireTenant(); if (${c}) ${r}`)).map(([, n]) => n);
/** the two port files = first parent (pinned 222b68013) + marked port lines only; returns [count of port lines, problems] */
export function portProblems(want: number): { count: number; bad: string[] } {
  const bad: string[] = [];
  let count = 0;
  for (const f of MM_PORT) {
    let base: string | null = null;
    try { base = execFileSync("git", ["show", `${MM_OURS}:${f}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }); } catch { /* null */ }
    const now = rd(f);
    count += now.split("\n").filter(mmMarked).length;
    if (base === null) bad.push(`${f.split("/").pop()}: first parent ${MM_OURS} not reachable`);
    else if (mmView(f, now) !== mmView(f, base)) bad.push(`${f.split("/").pop()}: differs from the first parent by more than marked port lines`);
    else if (mmLost(f, base, now).length) bad.push(`${f.split("/").pop()}: a port line of the first parent is gone`);
  }
  if (count !== want) bad.push(`${count} port line(s), want ${want}`);
  return { count, bad };
}
export const _esc = esc;

// ═════════════ fingerprint: every tenant table of both shops + the limiter buckets that name them ═════════════
export async function makeDigestB(P: Any, tenants: Record<string, string>) {
  const d = await makeDigest(P, tenants), ids = Object.values(tenants);
  const dig = async (): Promise<Record<string, string>> => {
    const o = await d.dig();
    const r = (await P.$queryRawUnsafe(`SELECT count(*)::int AS n, coalesce(md5(string_agg("key" || ':' || "count"::text, '|' ORDER BY "key")), '') AS h FROM "ChatRateBucket" WHERE ${ids.map((_, i) => `"key" LIKE $${i + 1}`).join(" OR ")}`, ...ids.map((t) => `%${t}%`))) as Any[];
    o["Buckets:*"] = `${r[0]?.n}/${r[0]?.h}`;
    return o;
  };
  const sweep = () => P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE ${ids.map((_, i) => `"key" LIKE $${i + 1}`).join(" OR ")}`, ...ids.map((t) => `%${t}%`)).catch(() => 0);
  const left = async () => Number(((await P.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "ChatRateBucket" WHERE ${ids.map((_, i) => `"key" LIKE $${i + 1}`).join(" OR ")}`, ...ids.map((t) => `%${t}%`))) as Any[])[0]?.n ?? -1);
  return { dig, diff: d.diff, tables: d.tables, sweep, left };
}

// ═════════════ fixture world of the ten ported guards ═════════════
export type World = Record<string, string>;
/** rows of one shop tagged (tenantId, systemId): e1 (linked to `link` when given) · e2 (profile / doc / leave / schedule target) · e3 (PIN + kiosk) · one doc · two PENDING leaves */
export async function buildWorldMM(P: Any, fx: Fx, o: { tenantId: string; systemId: string; k: string; tag: string; D0: string; link?: Who }): Promise<World> {
  const sc = { tenantId: o.tenantId, systemId: o.systemId };
  const emp = (n: string, x: Record<string, Any> = {}) => fx.mkEmp(o.tenantId, o.systemId, `QCMM ${o.k}${n} ${o.tag}`, { code: `${o.k}${n}`, startDate: "2024-02-01", ...x });
  const e1 = await emp("e1", o.link ? { linkedUserId: o.link.id } : {}), e2 = await emp("e2"), e3 = await emp("e3");
  const id = (r: Any) => r.id as string;
  const doc = id(await P.hrEmployeeDoc.create({ data: { ...sc, employeeId: e2, title: `QCMM ${o.k} doc`, url: "https://example.com/qcmm.pdf" } }));
  const leave = (n: number, reason: string) => P.hrLeave.create({ data: { ...sc, employeeId: e2, type: "PERSONAL", fromDate: dbDate(addDay(o.D0, n)), toDate: dbDate(addDay(o.D0, n)), status: "PENDING", reason, days: 1 } }).then(id);
  const lvDecide = await leave(40, "QCMM decide"), lvBulk = await leave(41, "QCMM bulk");
  return { e1, e2, e3, doc, lvDecide, lvBulk, from: addDay(o.D0, 30), to: addDay(o.D0, 30), from2: addDay(o.D0, 33) };
}
