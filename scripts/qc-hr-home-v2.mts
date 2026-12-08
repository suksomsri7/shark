// QC HR HOME-V2 — the home-page cards from main must give the same number as the V2 lists they summarise · ⚠️ ORACLE-EDIT only (builder never edits this file)
// brief: ledger/hr-briefs/hr-brief-HOME-V2.md (items 1 + 4, Addendum 8 Dec) · findings F1/F2: ledger/wo-notes/hr-MAIN-MERGE-2.md · notes: ledger/wo-notes/hr-HOME-V2-oracle.md
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-home-v2.mts   (--list = registry only)
//   A* (item 1 · F1): card "คำขอรออนุมัติ" = runWidgets pendingApprovals = countPending(viewer) = listPending(viewer).length for every viewer kind ·
//      fixture: a policy with two MANAGER steps + a policy whose two steps name one STAFF user; viewers who decided step 1 of requests now waiting at step 2
//      (LEAVE-3 W6: listPending hides those from a non-OWNER) · OWNER who decided step 1 still sees them (control) · other tenant's requests never count
//   L* (item 4 · F2): card "ใบลารออนุมัติ" = runWidgets pendingLeaves = pendingLeaves(ctx, ∞, leaveListScopeOf(m, userId)).length (the leave approvals list of
//      the HR page · hr/ui.tsx:1076) — branch-limited hr.leave.read holder = only leaves of employees in its branches (home unit, or a borrowing that covers the
//      leave's fromDate) · unrestricted ("*", [] per HR D-1, OWNER) = shop-wide · no hr.leave.read = no card · other tenant's leaves never count
//   Every number is an exact fixture number (not only "card = list"), so a change that moves both sides together is still caught. No date dependence.
// Own tenants qc-hr-hv2-* · residue checked (Z1).
import { type Any, type Def, type Who, errText, makeRegistry, qc4Env, makeFixtures, cleanupFx, residueOf, tagOf, rd } from "./qc-hr-lib.mjs";
import { installNetGuard, sweepTenants, sweepResidue } from "./qc-hr-h4.3-lib.mjs";

const SUITE = "qc-hr-home-v2", ARGV = process.argv.slice(2), FORCE = process.env.QC_FORCE === "1", PFX = "qc-hr-hv2-";
const D = (id: string, g: string, sb: string, t: string): Def => [id, g, ({ C: "CRITICAL", M: "MAJOR", m: "MINOR" } as const)[sb[0] as "C"], sb[1] === "R" ? "RED" : "GREEN", t];
const CHECKS: Def[] = [
  D("A0", "F1", "CG", "[control] listPending (the approvals page) gives the fixture numbers: owner 28 · manager M1 14 · manager M2 16 · manager@A 17 · named staff X 1 · manager[] 17 · HR-key/payroll/plain/self 0 · other shop's owner 8 (on its own shop)"),
  D("A1", "F1", "CR", "manager M1 who decided step 1 of 7 requests now at step 2: home card = countPending = listPending.length = 14"),
  D("A2", "F1", "CR", "manager M2 who decided step 1 of 5 other requests: home card = countPending = listPending.length = 16"),
  D("A3", "F1", "CR", "branch manager (unitAccess [A]) who decided step 1 of 4 requests bound to branch A: home card = countPending = listPending.length = 17"),
  D("A4", "F1", "CR", "STAFF named on both steps of a policy, who decided step 1 of 6 requests: home card = countPending = listPending.length = 1"),
  D("A5", "F1", "CG", "[control] OWNER who decided step 1 of 2 requests still counts them (W6 is non-OWNER only): card = countPending = listPending.length = 28 (other shop's 8 not included)"),
  D("A6", "F1", "CG", "[control] manager with unitAccess [] (decided nothing): card = countPending = listPending.length = 17"),
  D("A7", "F1", "CG", "[control] staff with HR keys (hr.leave.read+decide) · payroll viewer (hr.payroll.read) · plain member · the employee themself: card = countPending = listPending.length = 0"),
  D("A8", "F1", "CG", "[control] other tenant: its owner's card on its own shop = countPending = listPending.length = 8"),
  D("A10", "F1", "CG", "[review F1] named STAFF approver Y decided step 1 of 3 requests whose current step 2 is a MANAGER rule Y cannot decide: not subtracted — card = countPending = listPending.length = 2 (the 2 waiting for Y at step 1)"), // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
  D("A11", "F1", "CG", "[review F1] MANAGER limited to [A] who decided step 1 of 4 branch-B requests he cannot decide at step 2: not subtracted — card = countPending = listPending.length = 26"), // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
  D("A12", "F1", "CR", "[review F1] one request at step 3 carrying two earlier decisions (steps 1 and 2) by named STAFF Z, who is eligible at step 3: subtracted once — card = countPending = listPending.length = 2"), // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
  D("A9", "F1", "CG", "[static · control] countPending stays light: no listPending call and no approvalRequest.findMany / findFirst without a select (no full request rows)"),
  D("L0", "F2", "CG", "[control] the leave approvals list (pendingLeaves + leaveListScopeOf) gives the fixture numbers: owner 16 · \"*\" 16 · [] 16 · manager \"*\" 16 · [A] 7 · [B] 10 · manager [A] 7 · [A,B] 14 · other shop's owner 20"),
  D("L1", "F2", "CR", "STAFF hr.leave.read limited to branch A: card \"ใบลารออนุมัติ\" = list = 7 (home A 4 + borrowed into A over the leave's fromDate 3; not branch B, not unassigned, not the other shop's employee tagged with A's unit id)"),
  D("L2", "F2", "CR", "STAFF hr.leave.read limited to branch B: card = list = 10 (home B 6 + home-B employee's 4 incl. the ones while borrowed out)"),
  D("L3", "F2", "CR", "MANAGER (no payroll key) limited to branch A: card = list = 7"),
  D("L4", "F2", "CR", "STAFF hr.leave.read listing both branches explicitly [A,B]: card = list = 14 (unassigned employee's 2 not counted)"),
  D("L5", "F2", "CG", "[control] OWNER: card = list = 16 (shop-wide · approved leaves and the other shop's 20 not counted)"),
  D("L6", "F2", "CG", "[control] unrestricted hr.leave.read holders — STAFF \"*\" · STAFF [] (HR rule D-1 = all branches) · MANAGER \"*\": card = list = 16"),
  D("L7", "F2", "CG", "[control] no hr.leave.read (plain member · the employee themself with hr.leave.request): no pendingLeaves card at all"),
  D("L8", "F2", "CG", "[control] other tenant: its owner's card on its own shop = list = 20 (incl. its employee carrying this shop's branch-A id)"),
  D("Z1", "-", "CG", "residue none in both shops"),
];
const R = makeRegistry(SUITE, "", CHECKS);
if (ARGV.includes("--list")) { R.printList(); process.exit(0); }
const { chk } = R;

// ── A9 (static): countPending body ──
function countPendingProblems(): string[] {
  const src = rd("src/lib/modules/approval/service.ts");
  const at = src.indexOf("export async function countPending(");
  if (at < 0) return ["countPending not found"];
  const rest = src.slice(at + 10);
  const end = rest.search(/\n(export |\/\/ ── )/);
  const body = rest.slice(0, end < 0 ? rest.length : end);
  const out: string[] = [];
  if (/\blistPending\s*\(/.test(body)) out.push("calls listPending");
  for (const m of body.matchAll(/approvalRequest\s*\.\s*(findMany|findFirst)\s*\(/g)) {
    const seg = body.slice(m.index!, m.index! + 600);
    const close = seg.indexOf("})");
    if (!/\bselect\s*:/.test(seg.slice(0, close < 0 ? 600 : close))) out.push(`approvalRequest.${m[1]} without select`);
  }
  return out;
}

const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
installNetGuard();
process.on("unhandledRejection", () => undefined);
const { P, coreHash } = await qc4Env(SUITE);
const appr = (await import("@/lib/modules/approval/service")) as Any;
const widgets = (await import("@/lib/dashboard/widgets")) as Any;
const hrs = (await import("@/lib/modules/hr/service")) as Any;

const SLUG = `${PFX}${tagOf(new Date().toISOString())}`;
const fx = makeFixtures(P, coreHash, SLUG);
let crashed = "";
const TS: string[] = [];
const mOf = (w: Who) => ({ role: w.role, unitAccess: w.unitAccess, permissions: w.permissions, userId: w.id });
const card = async (w: Who, key: string): Promise<number | null> => {
  const r = (await widgets.runWidgets({ tenantId: w.tenantId }, [key], { userId: w.id, membership: { role: w.role, unitAccess: w.unitAccess, permissions: w.permissions } })) as { key: string; value: number }[];
  const hit = r.find((x) => x.key === key);
  return hit ? hit.value : null;
};
const day = (s: string) => new Date(`${s}T00:00:00Z`);

try {
  // ── shops ──
  const T = await fx.newTenant("", "QC HOME-V2");
  const T2 = await fx.newTenant("-x", "QC HOME-V2 other");
  TS.push(T, T2);
  const uA = await fx.newUnit(T, "QC สาขา A", "a");
  const uB = await fx.newUnit(T, "QC สาขา B", "b");
  const u2 = await fx.newUnit(T2, "QC สาขาร้านอื่น", "x");
  const hr = (await P.appSystem.create({ data: { tenantId: T, type: "HR", name: "QC บุคคล" } })).id as string;
  const hr2 = (await P.appSystem.create({ data: { tenantId: T2, type: "HR", name: "QC บุคคล 2" } })).id as string;

  // ── viewers (COMMON §C.2 matrix + the two finding shapes) ──
  const LR = { "hr.leave.read": true };
  const O = await fx.mkUser(T, "o", "QC เจ้าของ", "OWNER", ["*"], {});
  const M1 = await fx.mkUser(T, "m1", "QC ผจก 1", "MANAGER", ["*"], {});
  const M2 = await fx.mkUser(T, "m2", "QC ผจก 2", "MANAGER", ["*"], {});
  const MA = await fx.mkUser(T, "ma", "QC ผจก A", "MANAGER", [uA], {});
  const M0 = await fx.mkUser(T, "m0", "QC ผจก ว่าง", "MANAGER", [], {});
  const SX = await fx.mkUser(T, "sx", "QC พนักงาน X", "STAFF", ["*"], { "approval.request.decide": true });
  const SH = await fx.mkUser(T, "sh", "QC HR", "STAFF", ["*"], { ...LR, "hr.leave.decide": true });
  const PV = await fx.mkUser(T, "pv", "QC เงินเดือน", "STAFF", ["*"], { "hr.payroll.read": true });
  const PM = await fx.mkUser(T, "pm", "QC สมาชิก", "STAFF", [], {});
  const ES = await fx.mkUser(T, "es", "QC ตัวเอง", "STAFF", [], { "hr.leave.request": true });
  const LA = await fx.mkUser(T, "la", "QC ลา A", "STAFF", [uA], LR);
  const LB = await fx.mkUser(T, "lb", "QC ลา B", "STAFF", [uB], LR);
  const LAB = await fx.mkUser(T, "lab", "QC ลา AB", "STAFF", [uA, uB], LR);
  const LS = await fx.mkUser(T, "ls", "QC ลา ทุกสาขา", "STAFF", ["*"], LR);
  const L0 = await fx.mkUser(T, "l0", "QC ลา ว่าง", "STAFF", [], LR);
  const MS = await fx.mkUser(T, "ms", "QC ผจก ทุกสาขา", "MANAGER", ["*"], {});
  const O2 = await fx.mkUser(T2, "o2", "QC เจ้าของร้านอื่น", "OWNER", ["*"], {});

  // ── item 1 fixture: approval requests ──
  let seq = 0;
  const policy = async (tid: string, name: string, steps: { role: "OWNER" | "MANAGER"; user?: string }[]) => {
    const p = await P.approvalPolicy.create({ data: { tenantId: tid, name: `QC ${name}`, entityType: `QcHomeV2_${name}` } });
    for (const [i, s] of steps.entries()) await P.approvalStep.create({ data: { tenantId: tid, policyId: p.id, order: i + 1, approverRole: s.role, approverUserId: s.user ?? null } });
    return p.id as string;
  };
  /** n PENDING requests of a policy at `step` (unit optional) · if `decidedBy`, each carries an APPROVED decision at step 1 by that user */
  const group = async (tid: string, pid: string, n: number, step: number, unitId: string | null, decidedBy: string | null) => {
    const keys = Array.from({ length: n }, () => `${SLUG}-r${++seq}`);
    await P.approvalRequest.createMany({ data: keys.map((k) => ({ tenantId: tid, policyId: pid, entityType: "QcHomeV2", entityId: k, unitId, currentStepOrder: step, requestedById: O.id, idempotencyKey: k })) });
    if (decidedBy) {
      const rows = (await P.approvalRequest.findMany({ where: { tenantId: tid, idempotencyKey: { in: keys } }, select: { id: true } })) as { id: string }[];
      await P.approvalDecision.createMany({ data: rows.map((r) => ({ tenantId: tid, requestId: r.id, stepOrder: 1, decidedById: decidedBy, decision: "APPROVED" })) });
    }
  };
  const pMM = await policy(T, "mm", [{ role: "MANAGER" }, { role: "MANAGER" }]);
  await group(T, pMM, 7, 2, null, M1.id); // g1: M1 decided step 1
  await group(T, pMM, 5, 2, null, M2.id); // g2: M2 decided step 1
  await group(T, pMM, 3, 1, null, null); //  g3: nobody decided yet
  await group(T, pMM, 4, 2, uA, MA.id); //   g4: bound to branch A · MA decided step 1
  await group(T, pMM, 2, 2, null, O.id); //  g5: OWNER decided step 1
  const pXX = await policy(T, "xx", [{ role: "OWNER", user: SX.id }, { role: "OWNER", user: SX.id }]);
  await group(T, pXX, 6, 2, null, SX.id); // g7: X decided step 1
  await group(T, pXX, 1, 1, null, null); //  g8: waits for X at step 1
  const pO2 = await policy(T2, "o2", [{ role: "OWNER" }]);
  await group(T2, pO2, 8, 1, null, null); // other shop

  // ── item 4 fixture: employees + leaves (fixed dates · no "today") ──
  const eA = await fx.mkEmp(T, hr, "QC พนักงาน A", { unitId: uA, linkedUserId: ES.id });
  const eB = await fx.mkEmp(T, hr, "QC พนักงาน B", { unitId: uB });
  const eN = await fx.mkEmp(T, hr, "QC พนักงาน ไม่ระบุสาขา");
  const eX = await fx.mkEmp(T, hr, "QC พนักงาน ยืมตัว", { unitId: uB });
  await P.hrEmployeeUnit.create({ data: { tenantId: T, systemId: hr, employeeId: eX, unitId: uA, fromDate: day("2026-01-01"), toDate: day("2026-01-31") } });
  const e2 = await fx.mkEmp(T2, hr2, "QC พนักงานร้านอื่น", { unitId: u2 });
  const e2a = await fx.mkEmp(T2, hr2, "QC พนักงานร้านอื่น ป้ายสาขา A", { unitId: uA }); // foreign unit id: tenant scoping must still keep it out of T
  const leaves = async (tid: string, sys: string, emp: string, n: number, from: string, status: "PENDING" | "APPROVED" = "PENDING") =>
    P.hrLeave.createMany({ data: Array.from({ length: n }, () => ({ tenantId: tid, systemId: sys, employeeId: emp, fromDate: day(from), toDate: day(from), status })) });
  await leaves(T, hr, eA, 4, "2026-01-12");
  await leaves(T, hr, eA, 5, "2026-01-13", "APPROVED");
  await leaves(T, hr, eB, 6, "2026-01-12");
  await leaves(T, hr, eN, 2, "2026-01-12");
  await leaves(T, hr, eX, 3, "2026-01-10"); // inside the borrowing into A
  await leaves(T, hr, eX, 1, "2026-03-10"); // outside it
  await leaves(T2, hr2, e2, 9, "2026-01-12");
  await leaves(T2, hr2, e2a, 11, "2026-01-12");

  // ═══ item 1 ═══
  const lp = async (w: Who) => ((await appr.listPending({ tenantId: w.tenantId }, mOf(w))) as unknown[]).length;
  const cp = async (w: Who) => (await appr.countPending({ tenantId: w.tenantId }, mOf(w))) as number;
  const tri = async (w: Who) => ({ list: await lp(w), count: await cp(w), card: await card(w, "pendingApprovals") });
  const S: Record<string, { list: number; count: number; card: number | null }> = {};
  for (const [n, w] of Object.entries({ O, M1, M2, MA, M0, SX, SH, PV, PM, ES, O2 })) S[n] = await tri(w);
  const fmt = (n: string) => `list ${S[n]!.list} · countPending ${S[n]!.count} · card ${S[n]!.card}`;
  const same = (n: string, want: number) => S[n]!.list === want && S[n]!.count === want && S[n]!.card === want;
  const WANT_A: Record<string, number> = { O: 28, M1: 14, M2: 16, MA: 17, SX: 1, M0: 17, SH: 0, PV: 0, PM: 0, ES: 0, O2: 8 };
  {
    const off = Object.entries(WANT_A).filter(([n, v]) => S[n]!.list !== v).map(([n, v]) => `${n} ${S[n]!.list}≠${v}`);
    chk("A0", !off.length, "listPending = fixture numbers", off.join(" · ") || "ok");
  }
  chk("A1", same("M1", 14), "card = countPending = listPending = 14", fmt("M1"));
  chk("A2", same("M2", 16), "card = countPending = listPending = 16", fmt("M2"));
  chk("A3", same("MA", 17), "card = countPending = listPending = 17", fmt("MA"));
  chk("A4", same("SX", 1), "card = countPending = listPending = 1", fmt("SX"));
  chk("A5", same("O", 28), "card = countPending = listPending = 28", fmt("O"));
  chk("A6", same("M0", 17), "card = countPending = listPending = 17", fmt("M0"));
  {
    const off = ["SH", "PV", "PM", "ES"].filter((n) => !same(n, 0)).map((n) => `${n}: ${fmt(n)}`);
    chk("A7", !off.length, "0 · 0 · 0 for each", off.join(" | ") || "ok");
  }
  chk("A8", same("O2", 8), "card = countPending = listPending = 8", fmt("O2"));

  // ── review F1: cases a naive "subtract every earlier decision" gets wrong (created after S, so A0–A8 numbers are unchanged) ── // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
  {
    const MA2 = await fx.mkUser(T, "ma2", "QC ผจก A2", "MANAGER", [uA], {}); // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    const SY = await fx.mkUser(T, "sy", "QC พนักงาน Y", "STAFF", ["*"], { "approval.request.decide": true }); // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    const SZ = await fx.mkUser(T, "sz", "QC พนักงาน Z", "STAFF", ["*"], { "approval.request.decide": true }); // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    const pYM = await policy(T, "ym", [{ role: "OWNER", user: SY.id }, { role: "MANAGER" }]); // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    await group(T, pYM, 3, 2, null, SY.id); // (a) Y decided step 1 · step 2 = MANAGER rule Y cannot decide // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    await group(T, pYM, 2, 1, null, null); //  (a) waiting for Y at step 1 // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    const pBB = await policy(T, "bb", [{ role: "MANAGER" }, { role: "MANAGER" }]); // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    await group(T, pBB, 4, 2, uB, MA2.id); // (b) branch B · MA2 [A] decided step 1 · cannot decide step 2 // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    await group(T, pBB, 2, 1, uA, null); //  (b) branch A at step 1 · MA2 can decide // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    const pZZ = await policy(T, "zz", [{ role: "OWNER", user: SZ.id }, { role: "OWNER", user: SZ.id }, { role: "OWNER", user: SZ.id }]); // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    await group(T, pZZ, 1, 3, null, SZ.id); // (c) Z decided step 1 … // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    const zr = (await P.approvalRequest.findFirst({ where: { tenantId: T, policyId: pZZ, currentStepOrder: 3 }, select: { id: true } })) as { id: string }; // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    await P.approvalDecision.create({ data: { tenantId: T, requestId: zr.id, stepOrder: 2, decidedById: SZ.id, decision: "APPROVED" } }); // (c) … and step 2 // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    await group(T, pZZ, 2, 1, null, null); //  (c) waiting for Z at step 1 // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    for (const [n, w] of Object.entries({ SY, MA2, SZ })) S[n] = await tri(w); // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    chk("A10", same("SY", 2), "card = countPending = listPending = 2", fmt("SY")); // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    chk("A11", same("MA2", 26), "card = countPending = listPending = 26", fmt("MA2")); // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
    chk("A12", same("SZ", 2), "card = countPending = listPending = 2", fmt("SZ")); // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂
  } // ORACLE-EDIT (HR HOME-V2 review F1, controller 8 Dec) ◂

  // ═══ item 4 ═══
  const ctxOf = (w: Who) => ({ tenantId: w.tenantId, systemId: w.tenantId === T ? hr : hr2 });
  const listN = async (w: Who) => ((await hrs.pendingLeaves(ctxOf(w), 100_000, hrs.leaveListScopeOf({ role: w.role, unitAccess: w.unitAccess, permissions: w.permissions }, w.id))) as unknown[]).length;
  const L: Record<string, { list: number; card: number | null }> = {};
  for (const [n, w] of Object.entries({ O, LS, L0, MS, LA, LB, MA, LAB, PM, ES, O2 })) L[n] = { list: await listN(w), card: await card(w, "pendingLeaves") };
  const lf = (n: string) => `list ${L[n]!.list} · card ${L[n]!.card}`;
  const lsame = (n: string, want: number) => L[n]!.list === want && L[n]!.card === want;
  const WANT_L: Record<string, number> = { O: 16, LS: 16, L0: 16, MS: 16, LA: 7, LB: 10, MA: 7, LAB: 14, O2: 20 };
  {
    const off = Object.entries(WANT_L).filter(([n, v]) => L[n]!.list !== v).map(([n, v]) => `${n} ${L[n]!.list}≠${v}`);
    chk("L0", !off.length, "list = fixture numbers", off.join(" · ") || "ok");
  }
  chk("L1", lsame("LA", 7), "card = list = 7", lf("LA"));
  chk("L2", lsame("LB", 10), "card = list = 10", lf("LB"));
  chk("L3", lsame("MA", 7), "card = list = 7", lf("MA"));
  chk("L4", lsame("LAB", 14), "card = list = 14", lf("LAB"));
  chk("L5", lsame("O", 16), "card = list = 16", lf("O"));
  {
    const off = ["LS", "L0", "MS"].filter((n) => !lsame(n, 16)).map((n) => `${n}: ${lf(n)}`);
    chk("L6", !off.length, "16 · 16 for each", off.join(" | ") || "ok");
  }
  chk("L7", L.PM!.card === null && L.ES!.card === null, "no card (null) for both", `plain ${L.PM!.card} · self ${L.ES!.card}`);
  chk("L8", lsame("O2", 20), "card = list = 20", lf("O2"));
  void eN;
} catch (e) {
  crashed = `${errText(e)} ${(e as Error)?.stack?.split("\n").slice(1, 4).join(" ← ") ?? ""}`;
  console.log(`💥 ${crashed}`);
} finally {
  {
    const p = countPendingProblems();
    chk("A9", !p.length, "light (groupBy/count/select only)", p.join(" · ") || "ok");
  }
  const ts = TS.length ? TS : fx.tenants;
  await sweepTenants(P, ts);
  await cleanupFx(P, fx, SLUG);
  const res = await residueOf(P, fx, SLUG, PFX), deep = await sweepResidue(P, ts);
  const extra: string[] = [];
  for (const m of ["approvalRequest", "approvalDecision", "approvalStep", "approvalPolicy", "hrEmployeeUnit"]) {
    const n = await P[m].count({ where: { tenantId: { in: ts.length ? ts : ["∅"] } } }).catch(() => -1);
    if (n !== 0) extra.push(`${m}=${n}`);
  }
  chk("Z1", !res.length && !deep.length && !extra.length && ts.length === 2, "none", [...res, ...deep, ...extra].join(",") || `none (tenants=${ts.length})`);
  await P.$disconnect().catch(() => undefined);
}
process.exit(R.finish({ forced: FORCE, crashed, missing: [] }));
