// QC HR MAIN-MERGE (Step B) — origin/main 58c828d82 (production hotfix HF-TENANT) merged into the HR V2 line · ⚠️ ORACLE-EDIT only
// brief: ledger/hr-briefs/hr-brief-MAIN-MERGE.md (Step B + rulings R1–R5 + follow-up) · notes: ledger/wo-notes/hr-MAIN-MERGE-oracle.md
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-main-merge.mts
//   --list · --static (S*/P1, no DB) · QC_MM_DUMP=1 prints every drive · without QC_FORCE: SKIPPED while actions.ts carries no "HR HF-TENANT ▸ merge port" line
// Fixture: shop A (HR system SA) · shop B (own HR system SB + non-HR system SN) · U = unknown id. Rows of the ten ported guards are seeded three times:
//   (A, SA) rightful · (B, SA) residue (rows of B tagged with A's system id) · (B, SB) B's own. Every drive is fingerprinted (all tenant tables of both shops + limiter buckets).
import { randomBytes } from "node:crypto";
import { type Any, type Def, type Who, errText, makeRegistry, qc4Env, makeFixtures, cleanupFx, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { installNetGuard, sweepTenants, sweepResidue } from "./qc-hr-h4.3-lib.mjs";
import { rd, F, targetFileProblems, inScopeTags, answerOf } from "./qc-hr-tenant-v2-lib.mjs";
import { mmControls } from "./qc-hr-main-merge-set.mjs";
import { retiredControls, retiredAt, retiredLine } from "./qc-hr-retired.mjs"; // ORACLE-EDIT (HR WALK-FIX · COMMON §H.1) + retiredAt · retiredLine ◂
import { GUARDS, PORTED, guardProblems, typeofProblems, portProblems, makeDigestB, buildWorldMM, type World } from "./qc-hr-main-merge-lib.mjs";

const SUITE = "qc-hr-main-merge", ARGV = process.argv.slice(2), FORCE = process.env.QC_FORCE === "1", DUMP = process.env.QC_MM_DUMP === "1", PFX = "qc-hr-mm-";
const D = (id: string, g: string, sb: string, t: string): Def => [id, g, ({ C: "CRITICAL", M: "MAJOR", m: "MINOR" } as const)[sb[0] as "C"], sb[1] === "R" ? "RED" : "GREEN", t];
const CHECKS: Def[] = [
  D("P1", "judges", "CG", "[static · control] the \"main-merge port set\" predicate (qc-hr-main-merge-set): the builder's two port files = first parent + marked port lines · main's file / resolved file / item-4 migration accepted · refused: unmarked line, changed line, deleted line, port line removed again, a main file altered after the merge, a non-main file sneaking in, a V2 file passed off as main's, migration edited again, unlisted oracle, unmarked oracle hunks, a V2 file deleted later · the register of retired scope judges (qc-hr-retired · COMMON §H.1): retired only where the ticket's merge is an ancestor, only the registered suite + check, only with a full sha"),
  D("S1", "T7", "CR", "[static] every action the production hotfix guards (22: actions.ts 14 + payroll-actions.ts 8) has exactly ONE hrTargetOwned, as the first await after the session, with main's ids — two ruled deviations (requestLeaveAction: employeeId only on behalf · kioskClockAction: system only, after canRunKiosk, before the PIN verifier) — and the ten ported guards answer the ruled refusal"),
  D("S2", "T7", "CR", "[static] the five direct-argument actions start with their typeof line (first statement after requireTenant)"),
  D("S3", "port", "CR", "[static] actions.ts + payroll-actions.ts = first parent 222b68013 + exactly 17 add-only lines marked \"HR HF-TENANT ▸ merge port … ◂\" (ten guards · five typeof · one import member · one PIN_TEXT import)"),
  D("S4", "pattern", "CG", "[static · control] hr-target.ts = main's blob d033fd77…, no \"use server\" · cancelLeaveAction / attachLeaveFileAction / leaveAttachmentLinkAction keep exactly one guard (TENANT-V2 — the hotfix's is not added twice)"),
  D("L1", "ten guards", "CR", "[live] the ten ported guards as shop B on A's HR system (residue ids · A's own ids), on an unknown id and on B's non-HR system: the ruled refusal bytes every time (SA = U = SN) · zero rows changed in either shop · no limiter bucket touched"),
  D("L2", "ten guards", "CR", "[live] shop B on its OWN system with ids of shop A (employee · doc · leave): refused, zero rows changed in either shop (only the kiosk's limiter counts — before the port set-PIN spent a bucket token for a foreign employee id)"),
  D("L3", "kiosk R3", "CR", "[live] kiosk: a forged / other shop's employee id in the caller's OWN system still answers «PIN ไม่ถูกต้อง» and counts on the limiter · a foreign / unknown / non-HR system answers the same text and does NOT count"),
  D("L4", "typeof", "CR", "[live] non-string direct arguments (operator object · array · number) as systemId — and as employeeId for save profile / set PIN — on the five actions, with residue rows: the ruled refusal, no throw, nothing written"),
  D("C1", "ten guards", "CG", "[live · control] rightful callers of shop A on their own system, after B's attempts: same answer, same tables written, same stored state for all ten (+ leave on behalf and self)"),
  D("Z1", "-", "CG", "residue none in both shops · limiter buckets of the fixture removed"),
];
const P1_WANT: readonly [number, number] = [14, 28]; // ORACLE-EDIT (TAXOPT-REVIEW 16 · controller) ▸ + 1 accepted · 2 refused for the fourth pin (TAXOPT final source · scoped) ◂ // ORACLE-EDIT (audit 1214 POST3) ▸ + 1 accepted · 1 refused for the third pinned origin/main commit (the audited release) ◂ // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ▸ set controls: was 8 accepted · 22 refused (counted on e78c795e8) · + 4 accepted · 3 refused for the second merged origin/main commit ◂
const R = makeRegistry(SUITE, "", CHECKS);
if (ARGV.includes("--list")) { R.printList(); process.exit(0); }
const { chk } = R;
const L = (xs: string[], n = 6) => (xs.length ? `${xs.length}: ${xs.slice(0, n).join(" | ")}${xs.length > n ? " | …" : ""}` : "ok");
const { bodyNorm } = await import("./qc-hr-tenant-v2-lib.mjs");

function runStatic(): void {
  const c = mmControls(), rc = retiredControls();
  if (DUMP) for (const x of [...c.accepted, ...rc.accepted].map((y) => `accepted · ${y}`).concat([...c.refused, ...rc.refused].map((y) => `refused · ${y}`))) console.log(`    · ${x}`);
  chk("P1", !c.problems.length && !rc.problems.length && c.accepted.length === P1_WANT[0] && c.refused.length === P1_WANT[1] && rc.accepted.length === 1 && rc.refused.length === 5, `set ${P1_WANT[0]} accepted · ${P1_WANT[1]} refused · register 1 accepted · 5 refused · 0 problems`, `set accepted=${c.accepted.length} refused=${c.refused.length} · register accepted=${rc.accepted.length} refused=${rc.refused.length} · problems=${L([...c.problems, ...rc.problems])}`);
  const g = guardProblems();
  chk("S1", !g.length, `${GUARDS.length} actions · ${PORTED.length} ported refusals`, L(g, 10));
  const t = typeofProblems();
  chk("S2", !t.length, "5 typeof lines", t.length ? `missing in: ${t.join(", ")}` : "present");
  const p = portProblems(17);
  const retS3 = retiredAt("qc-hr-main-merge", "S3"); if (retS3) { console.log(retiredLine(retS3)); p.bad = p.bad.filter((b) => !b.endsWith("differs from the first parent by more than marked port lines")); } /* ORACLE-EDIT (HR WALK-FIX · COMMON §H.1) 8 Dec ▸ S3: only the line budget retires once MAIN-MERGE's merge 6d9c23612 is an ancestor · port line gone / first parent / 17 port lines keep judging ◂ */
  chk("S3", !p.bad.length, "17 marked add-only lines", `${p.count} line(s) · ${L(p.bad)}`);
  const s4 = [...targetFileProblems(), ...["cancelLeaveAction", "attachLeaveFileAction", "leaveAttachmentLinkAction"].filter((n) => bodyNorm(F.act, n).split("hrTargetOwned(").length !== 2).map((n) => `${n}: not exactly one guard`)];
  chk("S4", !s4.length, "main blob · one guard each", L(s4));
}
if (ARGV.includes("--static")) { runStatic(); const bad = [...R.results].filter(([, r]) => !r.ok).map(([id]) => id); console.log(`\n${bad.length ? "❌" : "✅"} ${SUITE} --static${bad.length ? ` · failed: ${bad.join(", ")}` : ""}`); process.exit(bad.length ? 1 : 0); }
if (!rd(F.act).includes("HR HF-TENANT ▸ merge port") && !FORCE) R.skipExit(["actions.ts has no merge-port line (QC_FORCE=1 to prove the base is red)"]);

const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
installNetGuard();
process.on("unhandledRejection", () => undefined);
const { P, coreHash } = await qc4Env(SUITE);
const imp = async (s: string) => (await import(s)) as Any;
const M = { sys: await imp("@/lib/modules/system/service"), act: await imp("@/lib/modules/hr/actions"), pay: await imp("@/lib/modules/hr/payroll-actions") };
const REAL = { ...console };
const mute = () => Object.assign(console, { log: () => {}, info: () => {}, warn: () => {}, error: () => {} });
const unmute = () => Object.assign(console, REAL);
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };

// ── ruled refusal bytes (brief rulings Q2 / R1–R4 + builder notes §2/§12; each confirmed by reading the merged actions.ts) ──
const NOEMP = '{"message":"ไม่พบพนักงาน","status":"error"}', VOID = "undefined";
const REF = {
  clock: '{"ok":false,"reason":"ไม่พบพนักงาน"}',
  leave: '{"code":"employeeNotFound","ok":false,"reason":"ไม่พบพนักงานคนนี้ในระบบพนักงานนี้ — กรุณารีเฟรชหน้าแล้วเลือกใหม่"}',
  pin: '{"message":"PIN ไม่ถูกต้อง","status":"error"}',
  nosys: '{"message":"ไม่พบระบบ","status":"error"}',
};
const idle = { status: "idle" };
const profile = (n: string) => fd({ name: n, nickname: "เอ็ม", phone: "0812345678", email: "mm@qc.invalid", birthDate: "1991-02-03", position: "พนักงาน", department: "ขาย", startDate: "2024-02-01", addressLine: "1 ถนนทดสอบ", subdistrict: "ก", district: "ข", province: "ค", postcode: "10110", emergencyName: "ญาติ", emergencyPhone: "0800000001", emergencyRelation: "พี่", note: "QCMM" });
const bulkForm = (id: string) => { const f = fd({ status: "REJECTED" }); f.append("leaveIds", id); return f; };
const st = (model: string, id: string, f: (r: Any) => unknown) => P[model].findUnique({ where: { id } }).then((r: Any) => String(r ? f(r) : "∅"));
// ── source of the L2 / C1 expectations (notes §3): the SAME drives on the FIRST PARENT of the merge — tree = builder head e78c795e8 with hr/actions.ts + hr/payroll-actions.ts
//    checked out from 222b68013 (the only two HR files the merge changed; the first parent itself cannot load the merged Prisma client). `own` = the pre-merge V2 answer for an id
//    that does not exist in the caller's shop (L2) · `ok` / `okD` / `state` = the pre-merge answer, written tables and stored state of a rightful caller (C1).
//    ORACLE-EDIT (HR-SCREENFIX-1223): saveProfile · addDoc · removeDoc · setSchedule now also write their history row (AuditLog · B7).
//    Head and first parent gave the same bytes for every row; the one difference is ruled (follow-up ruling, setPinAction): L2 set-PIN no longer spends a limiter token.
type Case = { k: string; who: "O" | "S1"; fn: (s: string, W: World) => Promise<unknown>; refuse: string; ok: string; okD: string; own: string; probe?: (W: World) => Promise<string>; state?: string };
const CASES: Case[] = [
  { k: "clock", who: "O", fn: (s, W) => M.act.clockAction(fd({ systemId: s, employeeId: W.e2!, kind: "IN" })), refuse: REF.clock, ok: "{\"deduped\":false,\"ok\":true}", okD: "HrAttendance", own: REF.clock, probe: (W) => P.hrAttendance.count({ where: { employeeId: W.e2 } }).then(String), state: "1" },
  { k: "saveProfile", who: "O", fn: (s, W) => M.act.saveEmployeeProfileAction(s, W.e2!, idle, profile("QCMM แก้โปรไฟล์")), refuse: NOEMP, ok: "{\"message\":\"บันทึกแล้ว\",\"status\":\"ok\"}", okD: "AuditLog,HrEmployee,Party", own: NOEMP, probe: (W) => st("hrEmployee", W.e2!, (r) => r.name), state: "QCMM แก้โปรไฟล์" },
  { k: "addDoc", who: "O", fn: (s, W) => M.act.addEmployeeDocAction(fd({ systemId: s, employeeId: W.e2!, kind: "OTHER", title: "QCMM เอกสาร", url: "https://example.com/mm2.pdf", note: "x" })), refuse: VOID, ok: "undefined", okD: "AuditLog,HrEmployeeDoc", own: VOID, probe: (W) => P.hrEmployeeDoc.count({ where: { employeeId: W.e2, title: "QCMM เอกสาร" } }).then(String), state: "1" },
  { k: "removeDoc", who: "O", fn: (s, W) => M.act.removeEmployeeDocAction(fd({ systemId: s, employeeId: W.e2!, docId: W.doc! })), refuse: VOID, ok: "undefined", okD: "AuditLog,HrEmployeeDoc", own: VOID, probe: (W) => P.hrEmployeeDoc.count({ where: { id: W.doc } }).then(String), state: "0" },
  { k: "setPin", who: "O", fn: (s, W) => M.act.setPinAction(s, W.e3!, idle, fd({ pin: "2468" })), refuse: NOEMP, ok: "{\"message\":\"ตั้ง PIN แล้ว\",\"status\":\"ok\"}", okD: "AuditLog,Buckets:*,HrEmployee", own: NOEMP, probe: (W) => st("hrEmployee", W.e3!, (r) => (r.pinHash || r.pinCode ? "pin" : "none")), state: "pin" },
  { k: "kioskClock", who: "O", fn: (s, W) => M.act.kioskClockAction(s, idle, fd({ employeeId: W.e3!, pin: "2468" })), refuse: REF.pin, ok: "{\"detail\":\"ยังไม่ได้ตั้งตารางของคุณ — ระบบไม่ตัดสินว่าสาย\",\"message\":\"QCMM ae3 <TAG> · เข้างาน <T>\",\"status\":\"ok\"}", okD: "Buckets:*,HrAttendance", own: REF.pin, probe: (W) => P.hrAttendance.count({ where: { employeeId: W.e3 } }).then(String), state: "1" },
  { k: "requestLeave·behalf", who: "O", fn: (s, W) => M.act.requestLeaveAction(fd({ systemId: s, employeeId: W.e2!, type: "PERSONAL", fromDate: W.from!, toDate: W.to!, reason: "QCMM ยื่นแทน" })), refuse: REF.leave, ok: "{\"ok\":true}", okD: "HrLeave,OutboxEvent", own: REF.leave, probe: (W) => P.hrLeave.count({ where: { employeeId: W.e2, reason: "QCMM ยื่นแทน" } }).then(String), state: "1" },
  { k: "requestLeave·self", who: "S1", fn: (s, W) => M.act.requestLeaveAction(fd({ systemId: s, type: "PERSONAL", fromDate: W.from2!, toDate: W.from2!, reason: "QCMM ยื่นเอง" })), refuse: REF.leave, ok: "{\"ok\":true}", okD: "HrLeave,OutboxEvent", own: "-", probe: (W) => P.hrLeave.count({ where: { employeeId: W.e1, reason: "QCMM ยื่นเอง" } }).then(String), state: "1" },
  { k: "decideLeave", who: "O", fn: (s, W) => M.act.decideLeaveAction(fd({ systemId: s, leaveId: W.lvDecide!, status: "APPROVED" })), refuse: VOID, ok: "undefined", okD: "AuditLog,HrLeave,OutboxEvent", own: "THROW HrLeaveDecisionError: ไม่พบใบลา หรืออยู่นอกร้านนี้", probe: (W) => st("hrLeave", W.lvDecide!, (r) => r.status), state: "APPROVED" },
  { k: "bulkDecideLeave", who: "O", fn: (s, W) => M.act.bulkDecideLeaveAction(s, idle, bulkForm(W.lvBulk!)), refuse: REF.nosys, ok: "{\"done\":1,\"failed\":[],\"status\":\"done\"}", okD: "AuditLog,HrLeave,OutboxEvent", own: "{\"done\":0,\"failed\":[{\"id\":\"<ID>\",\"reason\":\"ไม่พบใบลา หรืออยู่นอกร้านนี้\"}],\"status\":\"done\"}", probe: (W) => st("hrLeave", W.lvBulk!, (r) => r.status), state: "REJECTED" },
  { k: "setSchedule", who: "O", fn: (s, W) => M.act.setWorkScheduleAction(fd({ systemId: s, employeeId: W.e2!, "on-1": "on", "start-1": "09:00", "end-1": "18:00", graceMin: "15" })), refuse: VOID, ok: "undefined", okD: "AuditLog,HrWorkSchedule", own: VOID, probe: (W) => P.hrWorkSchedule.count({ where: { employeeId: W.e2 } }).then(String), state: "1" },
];

const tag = tagOf(String(Date.now())) + randomBytes(2).toString("hex").replace(/\d/g, "q");
const SLUG = `${PFX}${Date.now()}${tag}`, fx = makeFixtures(P, coreHash, SLUG);
const D0 = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
let crashed = "", TS: string[] = [], buckets: { sweep: () => Promise<unknown>; left: () => Promise<number> } | null = null;
try {
  const A = await fx.newTenant("-a", "QC MM ร้าน A"), B = await fx.newTenant("-b", "QC MM ร้าน B");
  TS = [A, B];
  const SA = (await M.sys.createSystem(A, "HR", `QCMM SA ${tag}`)).id as string, SB = (await M.sys.createSystem(B, "HR", `QCMM SB ${tag}`)).id as string, SN = (await M.sys.createSystem(B, "POS", `QCMM SN ${tag}`)).id as string;
  const U = `c${randomBytes(16).toString("hex").slice(0, 24)}`, ghost = () => `c${randomBytes(16).toString("hex").slice(0, 24)}`;
  const mk = (t: string, k: string, r: "OWNER" | "STAFF") => fx.mkUser(t, k, `QCMM ${k} ${tag}`, r, [], r === "OWNER" ? {} : { "hr.leave.request": true });
  const WA: Record<string, Who> = { O: await mk(A, "ao", "OWNER"), S1: await mk(A, "as1", "STAFF") }, WB: Record<string, Who> = { O: await mk(B, "xo", "OWNER"), S1: await mk(B, "xs1", "STAFF") };
  const Wa = await buildWorldMM(P, fx, { tenantId: A, systemId: SA, k: "a", tag, D0, link: WA.S1! });
  const Wr = await buildWorldMM(P, fx, { tenantId: B, systemId: SA, k: "r", tag, D0 }); // residue: B's rows on A's system id
  const Wb = await buildWorldMM(P, fx, { tenantId: B, systemId: SB, k: "b", tag, D0, link: WB.S1! }); // B's own system (self path lands here on the base)
  console.log(`fixture ${SLUG} · A=${A} B=${B} SA=${SA} SB=${SB} SN=${SN} U=${U} · D0=${D0}`);
  const dg = await makeDigestB(P, { A, B });
  buckets = dg;
  const ids = [A, B, SA, SB, SN, U, ...Object.values(Wa), ...Object.values(Wr), ...Object.values(Wb)].filter((v) => /^c[a-z0-9]{20,}$/.test(v));
  const norm = (s: string) => { let o = s; for (const v of ids) o = o.split(v).join("<ID>"); return o.replace(/c[a-z0-9]{20,}/g, "<ID>").split(tag).join("<TAG>").replace(/\b\d{1,2}:\d{2}\b/g, "<T>").replace(/\d+ วินาที/g, "<N> วินาที"); };
  let last = await dg.dig();
  type Drive = { res: string; d: string[] };
  async function drive(w: Who, sys: string, fn: () => Promise<unknown>): Promise<Drive> {
    mute();
    let r: Awaited<ReturnType<typeof inScopeTags>>;
    try { r = await inScopeTags(`${w.cookie}; LOCALE=th`, `/app/sys/${typeof sys === "string" ? sys : "x"}/hr`, fn); } finally { unmute(); }
    const now = await dg.dig(), d = dg.diff(last, now);
    last = now;
    return { res: norm(answerOf(r)), d };
  }
  const show = (k: string, x: Drive) => { if (DUMP) console.log(`    · ${k}: ${x.res} Δ[${x.d.join(",")}]`); };
  console.log(`fingerprint: ${dg.tables} tenant tables × 2 shops + limiter buckets per drive`);

  // ── L1: B on SA (A's ids · residue ids), U, SN ──
  const l1: string[] = [];
  const TARGETS: [string, string, World][] = [["U", U, Wr], ["SN", SN, Wr], ["SA·A-ids", SA, Wa], ["SA·residue", SA, Wr]];
  for (const c of CASES) for (const [tl, s, W] of TARGETS) {
    const x = await drive(WB[c.who]!, s, () => c.fn(s, W));
    show(`${c.k}@${tl}`, x);
    if (x.d.length || x.res !== c.refuse) l1.push(`${c.k}@${tl}: ${x.d.length ? `changed Δ[${x.d.join(",")}] ` : ""}${x.res === c.refuse ? "" : `answer ${x.res.slice(0, 100)}`}`);
  }
  chk("L1", !l1.length, `ruled refusal · Δ none (${CASES.length} forms × ${TARGETS.length} targets)`, L(l1, 8));

  // ── L2: B on its own SB with A's ids ──
  const l2: string[] = [];
  for (const c of CASES.filter((x) => x.own !== "-")) {
    const x = await drive(WB.O!, SB, () => c.fn(SB, Wa));
    show(`own ${c.k}`, x);
    const rest = x.d.filter((k) => !(c.k === "kioskClock" && k === "Buckets:*"));
    if (rest.length || x.res !== c.own) l2.push(`${c.k}: ${rest.length ? `changed Δ[${rest.join(",")}] ` : ""}${x.res === c.own ? "" : `answer ${x.res.slice(0, 110)} (want ${c.own.slice(0, 50)})`}`);
  }
  chk("L2", !l2.length, "refused · Δ none", L(l2, 8));

  // ── L3: kiosk — own system: forged id counts · foreign system: same text, not counted ──
  const l3: string[] = [];
  for (const [n, e] of [["forged id", ghost()], ["A's employee", Wa.e3!]] as const) {
    const x = await drive(WB.O!, SB, () => M.act.kioskClockAction(SB, idle, fd({ employeeId: e, pin: "2468" })));
    show(`kiosk own·${n}`, x);
    if (x.res !== REF.pin || x.d.join() !== "Buckets:*") l3.push(`own system · ${n}: ${x.res.slice(0, 80)} Δ[${x.d.join(",")}] (want wrong-PIN text, limiter counted, nothing else)`);
  }
  for (const [tl, s] of [["SA", SA], ["U", U], ["SN", SN]] as const) {
    const x = await drive(WB.O!, s, () => M.act.kioskClockAction(s, idle, fd({ employeeId: ghost(), pin: "2468" })));
    show(`kiosk ${tl}·forged`, x);
    if (x.res !== REF.pin || x.d.length) l3.push(`${tl} · forged id: ${x.res.slice(0, 80)} Δ[${x.d.join(",")}] (want wrong-PIN text, limiter untouched)`);
  }
  chk("L3", !l3.length, "own: counted · foreign: same text, not counted", L(l3));

  // ── L4: non-string direct arguments ──
  const l4: string[] = [];
  const OPS: [string, Any][] = [["object", { not: "zzz" }], ["array", ["x"]], ["number", 7]];
  const adj = (e: string) => fd({ employeeId: e, periodKey: new Date(Date.now() + 200 * 86_400_000).toISOString().slice(0, 7), kind: "BONUS", amountBaht: "5000", hours: "", note: "QCMM L4" }); // ORACLE-EDIT (HR-SCREENFIX-1223): near period
  const T4: [string, string, (v: Any) => Promise<unknown>][] = [
    ["requestAdjustment(sys)", NOEMP, (v) => M.pay.requestAdjustmentAction(v, idle, adj(Wr.e2!))],
    ["saveProfile(sys)", NOEMP, (v) => M.act.saveEmployeeProfileAction(v, Wr.e2!, idle, profile("QCMM L4"))], ["saveProfile(emp)", NOEMP, (v) => M.act.saveEmployeeProfileAction(SA, v, idle, profile("QCMM L4"))], ["saveProfile(sys,emp)", NOEMP, (v) => M.act.saveEmployeeProfileAction(v, v, idle, profile("QCMM L4"))],
    ["setPin(sys)", NOEMP, (v) => M.act.setPinAction(v, Wr.e3!, idle, fd({ pin: "13579" }))], ["setPin(emp)", NOEMP, (v) => M.act.setPinAction(SA, v, idle, fd({ pin: "13579" }))], ["setPin(own sys,emp)", NOEMP, (v) => M.act.setPinAction(SB, v, idle, fd({ pin: "13579" }))],
    ["kioskClock(sys)", NOEMP, (v) => M.act.kioskClockAction(v, idle, fd({ employeeId: Wr.e3!, pin: "2468" }))],
    ["bulkDecideLeave(sys)", REF.nosys, (v) => M.act.bulkDecideLeaveAction(v, idle, bulkForm(Wr.lvBulk!))],
  ];
  for (const [n, want, fn] of T4) for (const [ol, v] of OPS) {
    const x = await drive(WB.O!, "x", () => fn(v));
    show(`${n}=${ol}`, x);
    if (x.d.length || x.res !== want) l4.push(`${n}=${ol}: ${x.d.length ? `changed Δ[${x.d.join(",")}] ` : ""}${x.res === want ? "" : `answer ${x.res.slice(0, 90)}`}`);
  }
  chk("L4", !l4.length, `ruled refusal · no throw · Δ none (${T4.length} forms × ${OPS.length} values)`, L(l4, 8));

  // ── C1: rightful callers of shop A (after B's attempts) ──
  const c1: string[] = [];
  for (const c of CASES) {
    const x = await drive(WA[c.who]!, SA, () => c.fn(SA, Wa));
    const state = c.probe ? await c.probe(Wa) : "";
    const tablesA = x.d.filter((k) => k.endsWith(":A") || k === "Buckets:*").map((k) => k.replace(/:A$/, "")).join(","), other = x.d.filter((k) => k.endsWith(":B"));
    show(`legit ${c.k}`, x);
    if (DUMP) console.log(`      state=${state}`);
    if (x.res !== c.ok || tablesA !== c.okD || other.length || state !== (c.state ?? "")) c1.push(`${c.k}: answer ${x.res.slice(0, 90)}${x.res === c.ok ? " ✓" : ` (want ${c.ok.slice(0, 60)})`} · wrote [${tablesA}]${tablesA === c.okD ? " ✓" : ` (want [${c.okD}])`}${other.length ? ` · other shop Δ[${other.join(",")}]` : ""} · state ${state}${state === (c.state ?? "") ? " ✓" : ` (want ${c.state})`}`);
  }
  chk("C1", !c1.length, "answer · tables · state as before the merge", L(c1, 8));
  runStatic();
} catch (e) {
  crashed = `${errText(e)} ${(e as Error)?.stack?.split("\n").slice(1, 4).join(" ← ") ?? ""}`;
  unmute();
  console.log(`💥 ${crashed}`);
} finally {
  unmute();
  const ts = TS.length ? TS : fx.tenants;
  if (buckets) await buckets.sweep();
  await sweepTenants(P, ts);
  await cleanupFx(P, fx, SLUG);
  const res = await residueOf(P, fx, SLUG, PFX), deep = await sweepResidue(P, ts), bl = buckets ? await buckets.left() : 0;
  chk("Z1", !res.length && !deep.length && ts.length === 2 && bl === 0, "none", `${[...res, ...deep].join(",") || "none"} tenants=${ts.length} buckets=${bl}`);
  await P.$disconnect().catch(() => undefined);
}
process.exit(R.finish({ forced: FORCE, crashed, missing: [] }));
