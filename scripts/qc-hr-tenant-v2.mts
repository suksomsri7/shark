// QC HR TENANT-V2 — system guard (hrTargetOwned) on the V2 HR actions the HF-TENANT hotfix did not cover · ⚠️ ORACLE-EDIT only (builder never edits this file)
// brief: ledger/hr-briefs/hr-brief-TENANT-V2.md · notes: ledger/wo-notes/hr-TENANT-V2-oracle.md · house style of scripts/qc-hr-hf-tenant.mts (main) + qc-hr-priv-3b.mts
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-tenant-v2.mts
//   --list · --static (S*/M1 only, no DB) · QC_TV2_DUMP=1 prints every drive · without QC_FORCE: SKIPPED (exit 0) while ot-actions.ts has no hrTargetOwned
// Fixture: shop A (owner of HR system SA) and shop B (its own HR system SB + a non-HR system SN). The SAME set of rows is seeded twice on SA:
//   tenant A = the rightful rows (C1–C6 drive them) · tenant B = residue of the pre-hotfix bug (rows of B's own shop tagged with A's system id).
//   B's users then drive every action on SA (residue ids · A's ids), on an unknown id U and on SN: each must answer the kept refusal, write nothing
//   in either shop and take no advisory lock. Own tenants qc-hr-tv2-* · residue checked (Z1).
import { randomBytes } from "node:crypto";
import { type Any, type Def, type Who, errText, makeRegistry, qc4Env, makeFixtures, cleanupFx, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { installNetGuard, sweepTenants, sweepResidue } from "./qc-hr-h4.3-lib.mjs";
import { tv2Controls } from "./qc-hr-tenant-v2-set.mjs"; // ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ◂
import { rd, F, SPECS, staticRows, targetFileProblems, typedMissing, saveOtPolicySha, SAVE_OT_POLICY_SHA, inScopeTags, answerOf, makeDigest, lockProbe, buildWorld, type World } from "./qc-hr-tenant-v2-lib.mjs";

const SUITE = "qc-hr-tenant-v2", ARGV = process.argv.slice(2), FORCE = process.env.QC_FORCE === "1", DUMP = process.env.QC_TV2_DUMP === "1", PFX = "qc-hr-tv2-";
const D = (id: string, g: string, sb: string, t: string): Def => [id, g, ({ C: "CRITICAL", M: "MAJOR", m: "MINOR" } as const)[sb[0] as "C"], sb[1] === "R" ? "RED" : "GREEN", t];
const ROW = ["", "T1 cancelLeave", "T2 OT request/decide/revoke/cancel", "T3 lifecycle offboard/note/checklist/task/probation", "T4 adminUnlinkLine", "T5 swap request/respond/cancel/decide", "T6 leave attachment stubs"];
const CHECKS: Def[] = [
  D("S0", "pattern", "CG", "[static · control] hr-target.ts is main's blob byte for byte (d033fd77…) and has no \"use server\""),
  ...[1, 2, 3, 4, 5, 6].map((n) => D(`S${n}`, `T${n}`, "CR", `[static] ${ROW[n]}: guard "if (!(await hrTargetOwned(<session tenant + form system><ids>))) <kept refusal>" · first await after the session · after the action's own validation / permission line · import from ./hr-target, no re-export`)),
  D("S7", "T2", "MG", "[static · control] saveOtPolicyAction keeps its path and bytes (body sha = ticket base · ruling)"),
  ...[1, 2, 3, 4, 5].map((n) => D(`L${n}`, `T${n}`, "CR", `[live] ${ROW[n]} as shop B on A's HR system (residue rows · A's own ids), on an unknown id and on B's non-HR system: the kept refusal bytes every time · zero rows written or changed in either shop`)),
  D("L6", "T6", "MG", "[live · control] T6 stubs: same answer bytes for own / other shop's / unknown / non-HR system and for empty ids · nothing written (they refuse everyone today — the guard changes no byte)"),
  D("K1", "T1 T3 T5", "CR", "[live] no advisory lock before the guard: with the key of one of A's rows held elsewhere, B's call on A's system (cancel leave · offboard · start checklist · swap respond/cancel/decide) answers without waiting"),
  ...[1, 2, 3, 4, 5, 6].map((n) => D(`C${n}`, `T${n}`, "CG", `[live · control] ${ROW[n]}: the rightful caller of shop A on its own system — same answer, same tables written, same stored state as on the ticket base (after B's attempts)`)),
  D("P1", "older judges", "CG", "[static · control] the shared \"TENANT-V2 change set\" predicate (qc-hr-tenant-v2-set, used by the 21 older file/hunk judges): the builder's six files are accepted · an unmarked added line, a marked line replacing a line, a deleted line, a set line of the base removed again (each of the six files), a changed CANCEL_NOT_FOUND string, a marked line in service.ts, a marked hunk outside the set, an unlisted oracle file and unmarked oracle hunks are all refused"), // ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ◂
  D("M1", "out of scope", "CR", "[static · reminder — RED UNTIL THE MAIN MERGE] the five direct-argument actions (saveEmployeeProfile · setPin · kioskClock · bulkDecideLeave · requestAdjustment) start with their typeof line (hr-MAIN-MERGE-hf-resolution.patch)"),
  D("Z1", "-", "CG", "residue none in both shops"),
];
const R = makeRegistry(SUITE, "", CHECKS);
if (ARGV.includes("--list")) { R.printList(); process.exit(0); }
const { chk } = R;
const L = (xs: string[], n = 6) => (xs.length ? `${xs.length}: ${xs.slice(0, n).join(" | ")}${xs.length > n ? " | …" : ""}` : "ok");

function runStatic(): void {
  const t = targetFileProblems();
  chk("S0", !t.length, "main blob, no use server", L(t));
  const rows = staticRows();
  for (const n of [1, 2, 3, 4, 5, 6]) chk(`S${n}`, !rows[n]!.length, `${SPECS.filter((s) => s[0] === n).length} guarded action(s)`, L(rows[n]!, 8));
  const s7 = saveOtPolicySha();
  chk("S7", s7 === SAVE_OT_POLICY_SHA, SAVE_OT_POLICY_SHA.slice(0, 16), s7.slice(0, 16));
  { const c = tv2Controls(); chk("P1", !c.problems.length && c.accepted.length === 6 && c.refused.length >= 32, "6 accepted · ≥32 controls refused · 0 problems", `accepted=${c.accepted.length} refused=${c.refused.length} problems=${L(c.problems)}`); } // ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ◂
  const m = typedMissing();
  chk("M1", !m.length, "5 typeof lines (arrive with the main merge — expected RED before it)", m.length ? `missing in: ${m.join(", ")}` : "present");
}
if (ARGV.includes("--static")) { runStatic(); const bad = [...R.results].filter(([, r]) => !r.ok).map(([id]) => id); console.log(`\n${bad.length ? "❌" : "✅"} ${SUITE} --static${bad.length ? ` · failed: ${bad.join(", ")}` : ""}`); process.exit(bad.length ? 1 : 0); }
if (!rd(F.ot).includes("hrTargetOwned") && !FORCE) R.skipExit(["ot-actions.ts has no hrTargetOwned yet (QC_FORCE=1 to prove the base is red)"]);

const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
installNetGuard();
process.on("unhandledRejection", () => undefined);
const { P, coreHash } = await qc4Env(SUITE);
const imp = async (s: string) => (await import(s)) as Any;
const M = { sys: await imp("@/lib/modules/system/service"), act: await imp("@/lib/modules/hr/actions"), ot: await imp("@/lib/modules/hr/ot-actions"), life: await imp("@/lib/modules/hr/lifecycle-actions"), line: await imp("@/lib/modules/hr/line-actions"), swap: await imp("@/lib/modules/hr/swap-actions") };
const REAL = { ...console };
const mute = () => Object.assign(console, { log: () => {}, info: () => {}, warn: () => {}, error: () => {} });
const unmute = () => Object.assign(console, REAL);
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };

// ── kept refusal bytes (read from the code at the ticket base — notes §"Kept refusals") ──
const J = (reason: string, extra = "") => `{${extra}"ok":false,"reason":"${reason}"}`;
const REF = {
  cancel: J("ไม่พบใบลา หรืออยู่นอกร้านนี้", '"code":"notFound",'),
  ot: J("ไม่พบคำขอ OT นี้ หรือคุณไม่มีสิทธิ์ดำเนินการ"),
  otBehalf: J("คุณไม่มีสิทธิ์ยื่นคำขอ OT แทนพนักงานคนนี้"), otSelf: J("บัญชีของคุณยังไม่ได้ผูกกับพนักงาน — ติดต่อผู้จัดการ"), // ORACLE-EDIT (controller ruling R1): requestOtAction keeps today's answers
  life: "REDIRECT /app/sys/<ID>/hr/employees/<ID>?life=l.noAccess#hr-life",
  line: J("ไม่พบพนักงานนี้ หรือคุณไม่มีสิทธิ์จัดการการผูก LINE ของพนักงานคนนี้"),
  swapNf: J("ไม่พบกะนี้ — กรุณารีเฟรช"),
  swapStale: J("สถานะคำขอเปลี่ยนไปแล้ว กรุณาเปิดดูใหม่"),
  swapThrow: "THROW HrSwapActionError: สถานะคำขอเปลี่ยนไปแล้ว กรุณาเปิดดูใหม่",
  attach: J("ระบบยังไม่รับไฟล์แนบใบลา — ส่งเอกสาร (เช่น ใบรับรองแพทย์) ให้หัวหน้าโดยตรง"),
  link: J("ไม่พบไฟล์แนบ หรือคุณไม่มีสิทธิ์เปิด"),
  linkEmpty: J("ข้อมูลใบลาไม่ครบ กรุณาเปิดหน้าใหม่แล้วลองอีกครั้ง"),
};
const OK = '{"ok":true}', LIFE_OK = "REDIRECT /app/sys/<ID>/hr/employees/<ID>?life=ok#hr-life";

// ── the actions in scope: who presses · the complete form · kept refusal · what the rightful caller gets (answer | tables written | stored state) ──
const st = (model: string, id: string, f: (r: Any) => unknown) => P[model].findUnique({ where: { id } }).then((r: Any) => String(r ? f(r) : "∅"));
const cnt = (model: string, where: Any) => P[model].findMany({ where, select: { status: true }, take: 50 }).then((r: Any[]) => `${r.length}:${[...new Set(r.map((x) => x.status))].join("/")}`);
type Case = { row: number; k: string; who: "O" | "S1" | "S2"; fn: (s: string, W: World) => Promise<unknown>; refuse: string; ok: string; okD: string; probe?: (W: World) => Promise<string>; state?: string };
const ot = (s: string, W: World, x: Record<string, string>) => fd({ systemId: s, date: W.otDay!, start: "18:00", end: "19:00", reason: "QCTV2 ปิดร้าน", ...x });
const lf = (s: string, employeeId: string, x: Record<string, string> = {}) => fd({ systemId: s, employeeId, ...x });
const CASES: Case[] = [
  { row: 1, k: "cancelLeave", who: "S1", fn: (s, W) => M.act.cancelLeaveAction(fd({ systemId: s, leaveId: W.lvCancel! })), refuse: REF.cancel, ok: OK, okD: "AuditLog,HrLeave", probe: (W) => st("hrLeave", W.lvCancel!, (r) => r.status), state: "CANCELLED" },
  { row: 2, k: "requestOt·behalf", who: "O", fn: (s, W) => M.ot.requestOtAction(null, ot(s, W, { employeeId: W.e3! })), refuse: REF.otBehalf, ok: '{"ok":true,"warnWeek":false}', okD: "AuditLog,HrOtRequest", probe: (W) => cnt("hrOtRequest", { employeeId: W.e3, reason: "QCTV2 ปิดร้าน" }), state: "1:PENDING" },
  { row: 2, k: "requestOt·self", who: "S1", fn: (s, W) => M.ot.requestOtAction(null, ot(s, W, {})), refuse: REF.otSelf, ok: '{"ok":true,"warnWeek":false}', okD: "AuditLog,HrOtRequest", probe: (W) => cnt("hrOtRequest", { employeeId: W.e1, reason: "QCTV2 ปิดร้าน" }), state: "1:PENDING" },
  { row: 2, k: "decideOt", who: "O", fn: (s, W) => M.ot.decideOtAction(null, fd({ systemId: s, id: W.otDecide!, decision: "REJECTED" })), refuse: REF.ot, ok: OK, okD: "AuditLog,HrOtRequest,OutboxEvent", probe: (W) => st("hrOtRequest", W.otDecide!, (r) => r.status), state: "REJECTED" },
  { row: 2, k: "revokeOt", who: "O", fn: (s, W) => M.ot.revokeOtAction(null, fd({ systemId: s, id: W.otRevoke!, reason: "QCTV2 ยกเลิกเพราะปิดร้านเร็ว" })), refuse: REF.ot, ok: OK, okD: "AuditLog,HrOtRequest,OutboxEvent", probe: (W) => st("hrOtRequest", W.otRevoke!, (r) => r.status), state: "CANCELLED" },
  { row: 2, k: "cancelOt", who: "O", fn: (s, W) => M.ot.cancelOtAction(null, fd({ systemId: s, id: W.otCancel! })), refuse: REF.ot, ok: OK, okD: "AuditLog,HrOtRequest", probe: (W) => st("hrOtRequest", W.otCancel!, (r) => r.status), state: "CANCELLED" },
  { row: 3, k: "addReviewNote", who: "O", fn: (s, W) => M.life.addReviewNoteAction(lf(s, W.e3!, { kind: "NOTE", title: "QCTV2 บันทึก", body: "QCTV2 รายละเอียด", visibleToEmployee: "no" })), refuse: REF.life, ok: LIFE_OK, okD: "AuditLog,HrReviewNote", probe: (W) => P.hrReviewNote.count({ where: { employeeId: W.e3 } }).then(String), state: "1" },
  { row: 3, k: "startChecklist", who: "O", fn: (s, W) => M.life.startChecklistAction(lf(s, W.e3!, { kind: "ONBOARDING" })), refuse: REF.life, ok: LIFE_OK, okD: "AuditLog,HrOnboardingTask,OutboxEvent", probe: (W) => P.hrOnboardingTask.count({ where: { employeeId: W.e3, kind: "ONBOARDING" } }).then(String), state: "8" },
  { row: 3, k: "setTaskDone", who: "O", fn: (s, W) => M.life.setTaskDoneAction(lf(s, W.e3!, { taskId: W.task!, done: "1" })), refuse: REF.life, ok: LIFE_OK, okD: "AuditLog,HrOnboardingTask", probe: (W) => st("hrOnboardingTask", W.task!, (r) => (r.doneAt ? "done" : "open")), state: "done" },
  { row: 3, k: "confirmProbation", who: "O", fn: (s, W) => M.life.confirmProbationAction(lf(s, W.e4!)), refuse: REF.life, ok: LIFE_OK, okD: "AuditLog,HrEmployee", probe: (W) => st("hrEmployee", W.e4!, (r) => r.employmentStatus), state: "ACTIVE" },
  { row: 3, k: "offboardEmployee", who: "O", fn: (s, W) => M.life.offboardEmployeeAction(lf(s, W.e5!, { endDate: "", reason: "RESIGNED", note: "QCTV2", revokeAccess: "on" })), refuse: REF.life, ok: LIFE_OK, okD: "AuditLog,HrEmployee,HrOnboardingTask,OutboxEvent", probe: (W) => st("hrEmployee", W.e5!, (r) => `${r.employmentStatus}:${r.active}`), state: "ENDED:false" },
  { row: 4, k: "adminUnlinkLine", who: "O", fn: (s, W) => M.line.adminUnlinkLineAction(lf(s, W.e2!)), refuse: REF.line, ok: OK, okD: "AppNotification,AuditLog,HrLineLink", probe: (W) => st("hrLineLink", W.link!, (r) => r.status), state: "ENDED" },
  { row: 5, k: "requestSwap", who: "S1", fn: (s, W) => M.swap.requestSwapAction(fd({ systemId: s, fromEntryId: W.en5!, targetEmployeeId: W.e2!, toEntryId: "", reason: "QCTV2 ขอสลับ" })), refuse: REF.swapNf, ok: '{"id":"<ID>","ok":true}', okD: "AuditLog,HrShiftSwapRequest,OutboxEvent", probe: (W) => cnt("hrShiftSwapRequest", { fromEntryId: W.en5 }), state: "1:AWAITING_PEER" },
  { row: 5, k: "respondSwap", who: "S2", fn: (s, W) => M.swap.respondSwapAction(fd({ systemId: s, swapId: W.swRespond!, accept: "0" })), refuse: REF.swapThrow, ok: "undefined", okD: "AuditLog,HrShiftSwapRequest", probe: (W) => st("hrShiftSwapRequest", W.swRespond!, (r) => r.status), state: "REJECTED" },
  { row: 5, k: "cancelSwap", who: "S1", fn: (s, W) => M.swap.cancelSwapAction(fd({ systemId: s, swapId: W.swCancel! })), refuse: REF.swapThrow, ok: "undefined", okD: "AuditLog,HrShiftSwapRequest", probe: (W) => st("hrShiftSwapRequest", W.swCancel!, (r) => r.status), state: "CANCELLED" },
  { row: 5, k: "decideSwap", who: "O", fn: (s, W) => M.swap.decideSwapAction(fd({ systemId: s, swapId: W.swDecide!, decision: "REJECTED" })), refuse: REF.swapStale, ok: '{"ok":true,"status":"REJECTED","warnings":[]}', okD: "AuditLog,HrShiftSwapRequest", probe: (W) => st("hrShiftSwapRequest", W.swDecide!, (r) => r.status), state: "REJECTED" },
  { row: 6, k: "attachLeaveFile", who: "O", fn: (s, W) => M.act.attachLeaveFileAction(fd({ systemId: s, leaveId: W.lvCancel!, fileId: "qctv2-file" })), refuse: REF.attach, ok: REF.attach, okD: "" },
  { row: 6, k: "leaveAttachmentLink", who: "O", fn: (s, W) => M.act.leaveAttachmentLinkAction(fd({ systemId: s, leaveId: W.lvCancel! })), refuse: REF.link, ok: REF.link, okD: "" },
];

const tag = tagOf(String(Date.now())) + randomBytes(2).toString("hex").replace(/\d/g, "q");
const SLUG = `${PFX}${Date.now()}${tag}`, fx = makeFixtures(P, coreHash, SLUG);
const D0 = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
let crashed = "";
let TS: string[] = [];
try {
  // ── fixture ──
  const A = await fx.newTenant("-a", "QC TV2 ร้าน A"), B = await fx.newTenant("-b", "QC TV2 ร้าน B");
  TS = [A, B];
  const SA = (await M.sys.createSystem(A, "HR", `QCTV2 SA ${tag}`)).id as string, SB = (await M.sys.createSystem(B, "HR", `QCTV2 SB ${tag}`)).id as string, SN = (await M.sys.createSystem(B, "POS", `QCTV2 SN ${tag}`)).id as string;
  const U = `c${randomBytes(16).toString("hex").slice(0, 24)}`;
  const LEAVE = { "hr.leave.request": true };
  const mk = (t: string, k: string, r: "OWNER" | "STAFF") => fx.mkUser(t, k, `QCTV2 ${k} ${tag}`, r, [], r === "OWNER" ? {} : LEAVE);
  const WA: Record<string, Who> = { O: await mk(A, "ao", "OWNER"), S1: await mk(A, "as1", "STAFF"), S2: await mk(A, "as2", "STAFF") };
  const WB: Record<string, Who> = { O: await mk(B, "xo", "OWNER"), S1: await mk(B, "xs1", "STAFF"), S2: await mk(B, "xs2", "STAFF") };
  const Wa = await buildWorld(P, fx, { tenantId: A, systemId: SA, k: "a", tag, D0, O: WA.O!, S1: WA.S1!, S2: WA.S2! });
  const Wb = await buildWorld(P, fx, { tenantId: B, systemId: SA, k: "b", tag, D0, O: WB.O!, S1: WB.S1!, S2: WB.S2! }); // residue: B's rows on A's system id
  const cross = (await P.$queryRawUnsafe(`SELECT (SELECT count(*) FROM "HrEmployee" WHERE "systemId" = $1 AND "tenantId" = $2)::int AS e, (SELECT count(*) FROM "HrOtRequest" WHERE "systemId" = $1 AND "tenantId" = $2)::int AS o`, SA, B)) as Any[];
  if (!(cross[0]?.e === 5 && cross[0]?.o === 3)) throw new Error(`residue fixture not in place: ${JSON.stringify(cross[0])}`);
  console.log(`fixture ${SLUG} · A=${A} B=${B} SA=${SA} SB=${SB} SN=${SN} U=${U} · D0=${D0} · residue on SA: ${cross[0].e} employees, ${cross[0].o} OT requests of B`);

  const { dig, diff, tables } = await makeDigest(P, { A, B });
  const ids = [A, B, SA, SB, SN, U, ...Object.values(Wa), ...Object.values(Wb)].filter((v) => /^c[a-z0-9]{20,}$/.test(v));
  const norm = (s: string) => { let o = s; for (const v of ids) o = o.split(v).join("<ID>"); return o.replace(/c[a-z0-9]{20,}/g, "<ID>"); };
  let last = await dig();
  type Drive = { res: string; d: string[]; rev: string[] };
  async function drive(w: Who, sys: string, fn: () => Promise<unknown>): Promise<Drive> {
    mute();
    let r: Awaited<ReturnType<typeof inScopeTags>>;
    try { r = await inScopeTags(`${w.cookie}; LOCALE=th`, `/app/sys/${sys}/hr`, fn); } finally { unmute(); }
    const now = await dig(), d = diff(last, now);
    last = now;
    return { res: norm(answerOf(r)), d, rev: r.tags };
  }
  const show = (k: string, x: Drive) => { if (DUMP) console.log(`    · ${k}: ${x.res} Δ[${x.d.join(",")}] rev[${x.rev.map(norm).join(",")}]`); };
  console.log(`fingerprint: ${tables} tenant tables × 2 shops per drive`);

  // ── L1–L6: shop B on SA (A's ids · residue ids), U, SN ──
  const fails: Record<number, string[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  const revForeign: string[] = [];
  const TARGETS: [string, string, World][] = [["U", U, Wb], ["SN", SN, Wb], ["SA·A-ids", SA, Wa], ["SA·residue", SA, Wb]];
  let drives = 0;
  for (const c of CASES) {
    for (const [tl, s, W] of TARGETS) {
      const x = await drive(WB[c.who]!, s, () => c.fn(s, W));
      drives++;
      show(`${c.k}@${tl}`, x);
      if (x.d.length || x.res !== c.refuse) fails[c.row]!.push(`${c.k}@${tl}: ${x.d.length ? `wrote Δ[${x.d.join(",")}] ` : ""}${x.res === c.refuse ? "" : `answer ${x.res.slice(0, 110)}`}`);
      if (x.res === c.refuse && x.rev.some((p) => p.includes(s))) revForeign.push(`${c.k}@${tl}`);
    }
  }
  // T6 extra: empty ids (attach "also refuses empty systemId/leaveId")
  for (const [k, fn, want] of [["attach·empty", () => M.act.attachLeaveFileAction(fd({ systemId: "", leaveId: "" })), REF.attach], ["attach·noLeave", () => M.act.attachLeaveFileAction(fd({ systemId: SA, leaveId: "" })), REF.attach], ["link·empty", () => M.act.leaveAttachmentLinkAction(fd({ systemId: "", leaveId: "" })), REF.linkEmpty]] as const) {
    for (const w of [WA.O!, WB.O!]) { const x = await drive(w, SA, fn); drives++; show(k, x); if (x.d.length || x.res !== want) fails[6]!.push(`${k}: Δ[${x.d.join(",")}] ${x.res.slice(0, 90)}`); }
  }
  for (const n of [1, 2, 3, 4, 5, 6]) chk(`L${n}`, !fails[n]!.length && drives > 0, `kept refusal · Δ none (${CASES.filter((c) => c.row === n).length} action form(s) × ${TARGETS.length} targets)`, L(fails[n]!));
  console.log(`INFO revalidatePath of the driven system's own path on a refused call (not a check — notes §Rulings R2): ${revForeign.length ? revForeign.join(", ") : "none"}`);

  // ── K1: no advisory lock before the guard (keys of A's rows · B calls on SA with A's ids) ──
  const k1: string[] = [];
  const byK = (k: string) => CASES.find((c) => c.k === k)!;
  for (const [k, key] of [["cancelLeave", `hr-leave:${Wa.lvCancel}`], ["offboardEmployee", `hr:emp:${Wa.e5}`], ["startChecklist", `hr:emp:${Wa.e3}`], ["respondSwap", `hr-swap:${Wa.swRespond}`], ["cancelSwap", `hr-swap:${Wa.swCancel}`], ["decideSwap", `hr-swap:${Wa.swDecide}`]] as const) {
    const c = byK(k);
    const p = await lockProbe(P, key, () => drive(WB[c.who]!, SA, () => c.fn(SA, Wa)));
    if (DUMP) console.log(`    · lock ${k}: waited=${p.waited} ${p.res.res.slice(0, 80)} ${p.holderErr}`);
    if (p.waited || p.holderErr || p.res.d.length || p.res.res !== c.refuse) k1.push(`${k}: ${p.waited ? "waited for the lock" : "no wait"}${p.holderErr ? ` holder ${p.holderErr}` : ""}${p.res.d.length ? ` Δ[${p.res.d.join(",")}]` : ""}${p.res.res === c.refuse ? "" : ` answer ${p.res.res.slice(0, 80)}`}`);
  }
  chk("K1", !k1.length, "6 calls answer without waiting", L(k1));

  // ── C1–C6: the rightful caller of shop A (after B's attempts) ──
  const cf: Record<number, string[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (const c of CASES) {
    const x = await drive(WA[c.who]!, SA, () => c.fn(SA, Wa));
    const state = c.probe ? await c.probe(Wa) : "";
    const tablesA = x.d.filter((k) => k.endsWith(":A")).map((k) => k.slice(0, -2)).join(","), other = x.d.filter((k) => !k.endsWith(":A"));
    show(`legit ${c.k}`, x);
    if (DUMP) console.log(`      state=${state}`);
    if (x.res !== c.ok || tablesA !== c.okD || other.length || state !== (c.state ?? "")) cf[c.row]!.push(`${c.k}: answer ${x.res.slice(0, 90)}${x.res === c.ok ? " ✓" : ` (want ${c.ok.slice(0, 60)})`} · wrote [${tablesA}]${tablesA === c.okD ? " ✓" : ` (want [${c.okD}])`}${other.length ? ` · other shop Δ[${other.join(",")}]` : ""} · state ${state}${state === (c.state ?? "") ? " ✓" : ` (want ${c.state})`}`);
  }
  for (const n of [1, 2, 3, 4, 5, 6]) chk(`C${n}`, !cf[n]!.length, "answer · tables · state as on the base", L(cf[n]!));
  runStatic();
} catch (e) {
  crashed = `${errText(e)} ${(e as Error)?.stack?.split("\n").slice(1, 4).join(" ← ") ?? ""}`;
  unmute();
  console.log(`💥 ${crashed}`);
} finally {
  unmute();
  const ts = TS.length ? TS : fx.tenants;
  await sweepTenants(P, ts);
  await cleanupFx(P, fx, SLUG);
  const res = await residueOf(P, fx, SLUG, PFX), deep = await sweepResidue(P, ts);
  chk("Z1", !res.length && !deep.length && ts.length === 2, "none", [...res, ...deep].join(",") || `none (tenants=${ts.length})`);
  await P.$disconnect().catch(() => undefined);
}
process.exit(R.finish({ forced: FORCE, crashed, missing: [] }));
