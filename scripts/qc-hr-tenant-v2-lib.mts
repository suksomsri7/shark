// qc-hr-tenant-v2-lib.mts — helpers of scripts/qc-hr-tenant-v2.mts (TENANT-V2 · 3 Dec 2026) · ⚠️ ORACLE-EDIT only
//   static placement table (which action · which ids · which refusal) · Next request scope that also returns the revalidated paths ·
//   two-shop fixture "world" (the same rows for the rightful shop and, tagged with the OTHER shop's system id, for the residue) ·
//   per-tenant table fingerprints · advisory-lock probe. Nothing runs at import time (no DB connection).
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Any, type Fx, type Who, sha, sleep, errText, canon, dbDate, addDay } from "./qc-hr-lib.mjs";
import { tenantTables } from "./qc-hr-h4.3-lib.mjs";

/** the tree this oracle file lives in — the static checks read the same sources the live part imports (`@/…`), whatever the working directory */
export const ROOT = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
export const rd = (p: string) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8") : "");

const H = "src/lib/modules/hr/";
export const F = { act: `${H}actions.ts`, ot: `${H}ot-actions.ts`, life: `${H}lifecycle-actions.ts`, line: `${H}line-actions.ts`, swap: `${H}swap-actions.ts`, pay: `${H}payroll-actions.ts`, target: `${H}hr-target.ts` } as const;
/** blob of hr-target.ts on origin/main (58c828d82) = the V2 copy the hotfix ported byte for byte */
export const MAIN_HR_TARGET_BLOB = "d033fd775909d57ccf5e4874ae3069833b73ac21";
/** sha256 of the comment-stripped, whitespace-collapsed body of saveOtPolicyAction at the ticket base 360810153 (ruling: path and bytes kept) */
export const SAVE_OT_POLICY_SHA = "bea22d825fc0708739cb8fe9a24a56591433247cba5c58f0e7f51ea47391109c";

// ═════════════ static ═════════════
export function fnBody(src: string, name: string): string {
  const i = src.indexOf(`export async function ${name}(`);
  if (i < 0) return "";
  const j = src.indexOf("\nexport ", i + 10);
  return src.slice(i, j < 0 ? undefined : j);
}
const noComments = (s: string) => s.split("\n").map((l) => l.replace(/\s\/\/.*$|^\s*\/\/.*$/, "")).join("\n");
export const bodyNorm = (file: string, name: string) => noComments(fnBody(rd(file), name)).replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const OBJ = "{ tenantId: auth.active.tenantId, systemId }";
const EMP = ", { employeeId }";
/** [brief row, file, action, first argument of the guard, ids text after it, refusal (regex source), texts that must stand BEFORE the guard] */
export type Spec = readonly [number, string, string, string, string, string, readonly string[]];
const lit = (s: string) => esc(s);
const OTNF = lit("return { ok: false, reason: OT_TEXT.notFound };");
const LIFE = (emp: string) => `(?:return )?${lit(`back(profilePath(systemId, ${emp}), { ok: false, reason: LIFE_TEXT.noAccess });`)}`;
export const SPECS: readonly Spec[] = [
  [1, F.act, "cancelLeaveAction", OBJ, "", "return \\{ ok: false, code: cancelCodeOf\\((\\w+)\\), reason: \\1 \\};", ["if (!systemId || !leaveId) return"]],
  // ORACLE-EDIT (controller ruling R1 · 3 Dec 2026): request keeps TODAY's answers — on behalf = noPermRequest · self = noEmp (notFound only for an empty system id)
  [2, F.ot, "requestOtAction", "ctx", ", employeeId ? { employeeId } : {}", lit("return { ok: false, reason: employeeId ? OT_TEXT.noPermRequest : OT_TEXT.noEmp };"), ['const employeeId = field(fd, "employeeId");']],
  [2, F.ot, "decideOtAction", "ctx", "", OTNF, ['if (!can(auth, "hr.payadjust.approve")) return { ok: false, reason: OT_TEXT.notFound };']],
  [2, F.ot, "revokeOtAction", "ctx", "", OTNF, ['if (!can(auth, "hr.payadjust.approve")) return { ok: false, reason: OT_TEXT.notFound };']],
  [2, F.ot, "cancelOtAction", "ctx", "", OTNF, ["if (!ctx) return { ok: false, reason: OT_TEXT.notFound };"]],
  [3, F.life, "offboardEmployeeAction", OBJ, EMP, LIFE("employeeId"), []],
  [3, F.life, "addReviewNoteAction", OBJ, EMP, LIFE("employeeId"), []],
  [3, F.life, "startChecklistAction", OBJ, EMP, LIFE("employeeId"), []],
  [3, F.life, "confirmProbationAction", OBJ, EMP, LIFE("employeeId"), []],
  [3, F.life, "setTaskDoneAction", OBJ, "", LIFE('field(formData, "employeeId")'), []],
  [4, F.line, "adminUnlinkLineAction", OBJ, EMP, lit("return { ok: false, reason: LINE_LINK_TEXT.notFound };"), ["if (!systemId) return { ok: false, reason: LINE_LINK_TEXT.notFound };"]],
  [5, F.swap, "requestSwapAction", "ctx", "", lit("return { ok: false, reason: SWAP_REFUSAL.shiftNotFound };"), ["if (!ctx) return { ok: false, reason: SWAP_REFUSAL.shiftNotFound };"]],
  [5, F.swap, "respondSwapAction", "ctx", "", lit("throw new HrSwapActionError(SWAP_REFUSAL.stale);"), ["if (!ctx) throw new HrSwapActionError(SWAP_REFUSAL.stale);"]],
  [5, F.swap, "cancelSwapAction", "ctx", "", lit("throw new HrSwapActionError(SWAP_REFUSAL.stale);"), ["if (!ctx) throw new HrSwapActionError(SWAP_REFUSAL.stale);"]],
  [5, F.swap, "decideSwapAction", "ctx", "", lit("return { ok: false, reason: SWAP_REFUSAL.stale };"), ["return { ok: false, reason: SWAP_REFUSAL.noPermission };"]],
  [6, F.act, "attachLeaveFileAction", OBJ, "", lit("return { ok: false, reason: LEAVE_TEXT.attachOff };"), ["if (!systemId || !leaveId) return { ok: false, reason: LEAVE_TEXT.attachOff };"]],
  [6, F.act, "leaveAttachmentLinkAction", OBJ, "", lit("return { ok: false, reason: LEAVE_TEXT.linkNo };"), ["if (!systemId || !leaveId) return { ok: false, reason: CANCEL_FORM_INVALID };"]],
];
/** awaits that may stand before the guard: the session itself (no id of the caller's form is read by them) */
const SESSION_AWAITS = new Set(["requireTenant", "requireMembership"]);
/** problems per brief row (1–6): guard present with the exact ids + refusal · first await after the session · placed after the listed validation/permission lines · import */
export function staticRows(): Record<number, string[]> {
  const out: Record<number, string[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (const [row, file, name, first, ids, refusal, before] of SPECS) {
    const bad = out[row]!;
    const body = bodyNorm(file, name);
    if (!body) { bad.push(`${name}: not found`); continue; }
    const re = new RegExp(`if \\(!\\(await hrTargetOwned\\(${esc(first)}${esc(ids)}\\)\\)\\) ${refusal}`);
    const m = re.exec(body);
    if (!m) { bad.push(`${name}: no guard "if (!(await hrTargetOwned(${first}${ids}))) <kept refusal>"`); continue; }
    const awaits = [...body.matchAll(/\bawait\s+([A-Za-z_$][\w$.]*)\s*\(/g)].map((x) => x[1]!).filter((a) => !SESSION_AWAITS.has(a));
    if (awaits[0] !== "hrTargetOwned") bad.push(`${name}: first await after the session = ${awaits[0] ?? "none"}`);
    if (body.split("hrTargetOwned(").length !== 2) bad.push(`${name}: hrTargetOwned called ${body.split("hrTargetOwned(").length - 1}×`);
    for (const b of before) { const i = body.indexOf(b); if (i < 0 || i > m.index) bad.push(`${name}: guard must come after "${b.slice(0, 60)}"`); }
  }
  const rowsOf: Record<string, number[]> = { [F.act]: [1, 6], [F.ot]: [2], [F.life]: [3], [F.line]: [4], [F.swap]: [5] };
  for (const [file, rows] of Object.entries(rowsOf)) {
    const s = rd(file);
    const probs: string[] = [];
    if (!/^import \{ hrTargetOwned \} from "\.\/hr-target";/m.test(s)) probs.push(`${file.slice(H.length)}: no import { hrTargetOwned } from "./hr-target"`);
    if (/export\s*\{[^}]*hrTargetOwned|export\s*\*\s*from\s*["']\.\/hr-target["']/.test(s)) probs.push(`${file.slice(H.length)}: re-exports hr-target`);
    for (const r of rows) out[r]!.push(...probs);
  }
  return out;
}
export function targetFileProblems(): string[] {
  const bad: string[] = [];
  const src = rd(F.target);
  if (!src) return [`${F.target} missing`];
  let blob = "?";
  try { blob = execFileSync("git", ["hash-object", F.target], { cwd: ROOT, encoding: "utf8" }).trim(); } catch { /* ? */ }
  if (blob !== MAIN_HR_TARGET_BLOB) bad.push(`blob ${blob} ≠ main ${MAIN_HR_TARGET_BLOB}`);
  if (/["']use server["']/.test(src)) bad.push('has "use server"');
  return bad;
}
/** the five direct-argument actions (hotfix round 3 · arrive with the main merge): typeof line = first statement after requireTenant */
const TS = `typeof systemId !== "string"`, TE = `typeof employeeId !== "string"`, NOEMP = `return { status: "error", message: "ไม่พบพนักงาน" };`;
export const TYPED: readonly [string, string, string, string][] = [
  [F.pay, "requestAdjustmentAction", TS, NOEMP],
  [F.act, "saveEmployeeProfileAction", `${TS} || ${TE}`, NOEMP],
  [F.act, "setPinAction", `${TS} || ${TE}`, NOEMP],
  [F.act, "kioskClockAction", TS, NOEMP],
  [F.act, "bulkDecideLeaveAction", TS, `return { status: "error", message: "ไม่พบระบบ" };`],
];
export const typedMissing = () => TYPED.filter(([f, n, c, r]) => !bodyNorm(f, n).includes(`const auth = await requireTenant(); if (${c}) ${r}`)).map(([, n]) => n);
export const saveOtPolicySha = () => sha(bodyNorm(F.ot, "saveOtPolicyAction"));

// ═════════════ Next request scope (same technique as qc-hr-priv-3-lib inScope) + the paths the action revalidated ═════════════
const req = createRequire(import.meta.url);
export async function inScopeTags<T>(cookie: string, pathname: string, fn: () => Promise<T>): Promise<{ out?: T; err?: unknown; tags: string[] }> {
  const nw = req("next/dist/server/app-render/work-async-storage.external.js"), nu = req("next/dist/server/app-render/work-unit-async-storage.external.js"), nc = req("next/dist/server/web/spec-extension/cookies.js");
  const rq = new Request(`http://qc.local${pathname}`, { headers: { cookie } }), jar = new nc.RequestCookies(rq.headers);
  const ws: Any = { route: pathname, page: `${pathname}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
  const unit = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: rq.headers, draftMode: undefined, rootParams: {}, url: { pathname, search: "" } };
  const r: { out?: T; err?: unknown } = {};
  try { r.out = await nw.workAsyncStorage.run(ws, () => nu.workUnitAsyncStorage.run(unit, fn)); } catch (e) { r.err = e; }
  return { ...r, tags: (ws.pendingRevalidatedTags as Any[]).map((t) => String(t?.tag ?? t).replace(/^_N_T_/, "")) };
}
/** answer of a call as comparable text: JSON (sorted keys) · redirect = "REDIRECT <url>" · other throw = "THROW <Name: message>" */
export function answerOf(r: { out?: unknown; err?: unknown }): string {
  if (!("err" in r) || r.err === undefined) return String(canon(r.out) ?? "undefined");
  const d = String((r.err as Any)?.digest ?? "");
  if (d.startsWith("NEXT_REDIRECT")) return `REDIRECT ${d.split(";")[2] ?? "?"}`;
  return d ? `CTL ${d.split(";").slice(0, 3).join(";")}` : `THROW ${errText(r.err)}`;
}

// ═════════════ fingerprints ═════════════
export async function makeDigest(P: Any, tenants: Record<string, string>) {
  const tables = (await tenantTables(P)).filter((t) => !/^(Session|ChatRateBucket)$/.test(t));
  const sql = tables.map((t) => `SELECT '${t}' AS t, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM "${t}" x WHERE x."tenantId" = $1`).join(" UNION ALL ");
  const dig = async (): Promise<Record<string, string>> => {
    const o: Record<string, string> = {};
    for (const [n, t] of Object.entries(tenants)) for (const r of (await P.$queryRawUnsafe(sql, t)) as Any[]) o[`${r.t}:${n}`] = r.h;
    return o;
  };
  const diff = (a: Record<string, string>, b: Record<string, string>) => Object.keys(b).filter((k) => a[k] !== b[k]).sort();
  return { dig, diff, tables: tables.length };
}

// ═════════════ advisory-lock probe ═════════════
/** hold `key` in another transaction, start fn, and report whether a session of this database had to wait for an advisory lock before fn settled */
export async function lockProbe<R>(P: Any, key: string, fn: () => Promise<R>, maxMs = 8_000): Promise<{ res: R; waited: boolean; holderErr: string }> {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  let held: () => void = () => {};
  const heldP = new Promise<void>((r) => (held = r));
  let holderErr = "";
  const holder = P.$transaction(async (tx: Any) => {
    await tx.$queryRawUnsafe(`SELECT count(pg_advisory_xact_lock(hashtextextended($1::text, 0)))::int AS n`, key);
    held();
    await gate;
  }, { maxWait: 10_000, timeout: 60_000 }).catch((e: unknown) => ((holderErr = errText(e)), held()));
  await heldP;
  let settled = false;
  const p = fn().finally(() => (settled = true));
  let waited = false;
  for (let i = 0; i < maxMs / 100 && !settled && !waited; i++) {
    await sleep(100);
    const w = (await P.$queryRawUnsafe(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND wait_event = 'advisory'`).catch(() => null)) as Any[] | null;
    waited = Number(w?.[0]?.n ?? 0) > 0;
  }
  release();
  await holder;
  return { res: await p, waited, holderErr };
}

// ═════════════ fixture world ═════════════
export type World = Record<string, string>;
const bkk = (day: string, min: number) => new Date(Date.parse(`${day}T00:00:00+07:00`) + min * 60_000);
/**
 * One shop's rows for every action in scope, all tagged (tenantId, systemId). Called twice with the SAME systemId (shop A's HR system):
 * tenantId = A ⇒ the rightful rows · tenantId = B ⇒ the residue of the pre-hotfix bug (rows of B's own shop carrying A's system id).
 * D0 = today (Bangkok); every date is D0 + n because the services use the real clock (OT window · swap "not in the past").
 */
export async function buildWorld(P: Any, fx: Fx, o: { tenantId: string; systemId: string; k: string; tag: string; D0: string; O: Who; S1: Who; S2: Who }): Promise<World> {
  const sc = { tenantId: o.tenantId, systemId: o.systemId };
  const emp = (n: string, x: Record<string, Any> = {}) => fx.mkEmp(o.tenantId, o.systemId, `QCTV2 ${o.k}${n} ${o.tag}`, { code: `${o.k}${n}`, startDate: "2024-02-01", ...x });
  const e1 = await emp("e1", { linkedUserId: o.S1.id }), e2 = await emp("e2", { linkedUserId: o.S2.id }), e3 = await emp("e3"), e4 = await emp("e4", { status: "PROBATION" }), e5 = await emp("e5");
  for (const e of [e1, e3]) await P.hrSalaryProfile.create({ data: { ...sc, employeeId: e, payType: "MONTHLY", baseSalarySatang: 2_000_000, ssoEligible: true } });
  const day = (n: number) => addDay(o.D0, n);
  const id = (r: Any) => r.id as string;
  const lvCancel = id(await P.hrLeave.create({ data: { ...sc, employeeId: e1, type: "PERSONAL", fromDate: dbDate(day(20)), toDate: dbDate(day(20)), status: "PENDING", reason: "QCTV2", days: 1, filedById: o.S1.id } }));
  const ot = (e: string, n: number, status: string, by: string, x: Record<string, Any> = {}) => P.hrOtRequest.create({ data: { ...sc, employeeId: e, date: dbDate(day(n)), startAt: bkk(day(n), 1080), endAt: bkk(day(n), 1140), minutes: 60, timing: "BEFORE", reason: "QCTV2", status, requestedByUserId: by, ...x } }).then(id);
  const otDecide = await ot(e3, 2, "PENDING", o.S1.id), otRevoke = await ot(e3, 3, "APPROVED", o.S1.id, { decidedById: o.O.id, decidedAt: new Date() }), otCancel = await ot(e3, 4, "PENDING", o.O.id);
  const task = id(await P.hrOnboardingTask.create({ data: { ...sc, employeeId: e3, kind: "ONBOARDING", title: "QCTV2 งานตรวจ", sortOrder: 99, templateKey: "qctv2_task" } }));
  const link = id(await P.hrLineLink.create({ data: { ...sc, employeeId: e2, issuedForUserId: o.S2.id, status: "ACTIVE", connectionId: `qctv2-conn-${o.k}-${o.tag}`, chatContactId: `qctv2-${o.k}-${o.tag}`, expiresAt: new Date(Date.now() + 3_600_000), linkedAt: new Date() } }));
  const sh = id(await P.hrShift.create({ data: { ...sc, name: `QCTV2 ${o.k} เช้า ${o.tag}`, startMin: 480, endMin: 1020, breakMin: 60 } }));
  const entry = (n: number) => P.hrRosterEntry.create({ data: { ...sc, employeeId: e1, date: dbDate(day(n)), shiftId: sh, startMin: 480, endMin: 1020, breakMin: 60, crossesMidnight: false, published: true, publishedAt: new Date() } }).then(id);
  const en5 = await entry(5), en6 = await entry(6), en7 = await entry(7), en8 = await entry(8);
  const swap = (fromEntryId: string, status: string) => P.hrShiftSwapRequest.create({ data: { ...sc, requesterEmployeeId: e1, targetEmployeeId: e2, fromEntryId, status, reason: "QCTV2", requestedByUserId: o.S1.id } }).then(id);
  const swRespond = await swap(en6, "AWAITING_PEER"), swCancel = await swap(en7, "AWAITING_PEER"), swDecide = await swap(en8, "PENDING");
  return { e1, e2, e3, e4, e5, lvCancel, otDecide, otRevoke, otCancel, task, link, sh, en5, en6, en7, en8, swRespond, swCancel, swDecide, otDay: day(1) };
}
