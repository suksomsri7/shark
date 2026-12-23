// qc-hr-api-svc-lib.mts — ชุดข้อมูล + เครื่องเทียบของ qc-hr-api-svc (ใบ HRAPI-SVC) · ไม่มีอะไรรันตอน import
//   วิธีพิสูจน์: ร้านชั่วคราว 1 ร้านมีระบบ HR "คู่แฝด" (A = เรียก server action จริงของหน้าจอ ผ่านคุกกี้ของผู้ใช้ · W = เรียกตัวห่อ xxxAs)
//   ทุกกรณี: เตรียมเป้าหมายเหมือนกันสองฝั่ง → เรียกทั้งคู่ → แถวผลลัพธ์ (ตัด id/เวลา) ต้องเท่ากัน · ปฏิเสธ = แถวไม่เปลี่ยนเลยทั้งสองฝั่ง + ทั้งร้านไม่มีอะไรเปลี่ยนหลังตัวห่อ
import type { Any, Who } from "./qc-hr-lib.mjs";

// ORACLE-EDIT (HR-SCREENFIX-1223): the filing screen now takes only periods within 12 months (B24) — the closed / open fixture periods follow the calendar instead of 2029-01 / 2030-02
const nearP = (n: number) => { const d = new Date(Date.now() + 7 * 3_600_000); const t = d.getUTCFullYear() * 12 + d.getUTCMonth() + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };
export const [CLOSED_P, OPEN_P] = [nearP(3), nearP(6)];
export const fd = (o: Record<string, string | string[] | null | undefined>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) {
    if (v === null || v === undefined) continue;
    if (Array.isArray(v)) for (const x of v) f.append(k, x);
    else f.set(k, v);
  }
  return f;
};

/** Next request scope ในโปรเซส (เทคนิคเดียวกับ qc-hr-h0.3) — ให้ requireTenant() อ่านคุกกี้ได้ */
export async function nextScope(suite: string) {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  (globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
  const work = (await import("next/dist/server/app-render/work-async-storage.external.js" as string)) as Any;
  const unitS = (await import("next/dist/server/app-render/work-unit-async-storage.external.js" as string)) as Any;
  const ck = (await import("next/dist/server/web/spec-extension/cookies.js" as string)) as Any;
  return async function inScope<T>(cookie: string, fn: () => Promise<T>): Promise<T> {
    const req = new Request("http://qc.local/app", { headers: { cookie, "user-agent": suite, "x-forwarded-for": "203.0.113.131" } });
    const jar = new ck.RequestCookies(req.headers);
    const w = { route: "/app", page: "/app/page", forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const u = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: req.headers, draftMode: undefined, rootParams: {}, url: { pathname: "/app", search: "" } };
    return work.workAsyncStorage.run(w, () => unitS.workUnitAsyncStorage.run(u, fn));
  };
}
/** ผลของ action: คืนค่า · redirect · โยน */
export async function settle(p: () => Promise<Any>): Promise<{ kind: "value" | "redirect" | "throw"; value?: Any; err?: string }> {
  try {
    return { kind: "value", value: await p() };
  } catch (e) {
    const digest = String((e as Any)?.digest ?? "");
    if (digest.startsWith("NEXT_REDIRECT")) return { kind: "redirect", err: digest };
    return { kind: "throw", err: `${(e as Any)?.name}: ${(e as Any)?.message}`.slice(0, 160) };
  }
}

const TABLES = ["HrEmployee", "HrEmployeeDoc", "HrWorkSchedule", "HrAttendance", "HrLeave", "HrLeaveBalanceTxn", "HrSalaryProfile", "HrPayAdjustment", "HrPayrollRun", "HrPayrollItem", "HrWorkEntry", "HrReviewNote", "HrOnboardingTask", "OutboxEvent", "AuditLog"];
/** ลายนิ้วมือทุกแถวงานบุคคลของร้าน (รวมประวัติ/เหตุการณ์) */
export async function tenantDigest(P: Any, tenantIds: string[]): Promise<string> {
  const sql = TABLES.map((t) => `SELECT '${t}' AS t, count(*)::int AS n, coalesce(md5(string_agg(md5(x::text), '' ORDER BY x."id")), '') AS h FROM "${t}" x WHERE x."tenantId" = ANY($1)`).join(" UNION ALL ");
  return ((await P.$queryRawUnsafe(sql, tenantIds)) as Any[]).map((r) => `${r.t}:${r.n}:${r.h}`).sort().join("|");
}

const TIME_KEY = /(At|^at)$/;
const DROP = new Set(["id", "createdAt", "updatedAt", "tenantId", "systemId", "partyId"]);
const CUID = /\b(c[a-z0-9]{24}|cf[0-9a-f]{32})\b/g;
/** แถวแบบเทียบข้ามคู่แฝดได้: ตัด id/เวลา · รหัสที่รู้จัก → ป้าย · รหัสอื่น → <id> · เวลาในข้อความ → <t> */
export function norm(v: unknown, labels: Map<string, string>): string {
  const s = (x: string) => x.replace(/\b[0-9a-f]{64}\b/g, "<sha>").replace(/\b[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/g, "<uuid>").replace(CUID, (id) => labels.get(id) ?? "<id>").replace(/\d{4}-\d{2}-\d{2} \d{2}:\d{2} น\./g, "<t>");
  const walk = (x: unknown, key = ""): unknown => {
    if (x instanceof Date) return TIME_KEY.test(key) ? "<t>" : x.toISOString();
    if (typeof x === "bigint") return Number(x);
    if (typeof x === "string") return TIME_KEY.test(key) && /^\d{4}-/.test(x) ? "<t>" : s(x);
    if (Array.isArray(x)) { const y = x.map((z) => walk(z)); return key === "leaveIds" ? y.sort() : y; } // ORACLE-EDIT (HRAPI-24-FIX) ▸ hr.employee.offboard after.leaveIds = a set (lifecycle.ts reads it without orderBy) ◂
    if (x && typeof x === "object") {
      if (typeof (x as Any).toFixed === "function") return String(x);
      return Object.fromEntries(Object.entries(x).filter(([k]) => !DROP.has(k)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, y]) => [s(k), walk(y, k)]));
    }
    return x;
  };
  return JSON.stringify(walk(v));
}
/** สถานะของเป้าหมายหนึ่งฝั่ง: แถวของพนักงานเป้าหมาย + รอบ + ประวัติใหม่ (ไม่อยู่ใน seen) ที่อ้างถึงรหัสเหล่านี้ */
export async function stateOf(P: Any, tenantId: string, systemId: string, employeeId: string | null, runId: string | null, labels: Map<string, string>, seen: Set<string>): Promise<string> {
  const w = { tenantId, systemId };
  const e = employeeId ?? "∅";
  const [emp, docs, sched, att, leave, prof, adj, notes, tasks, run, items, audit] = await Promise.all([
    P.hrEmployee.findFirst({ where: { ...w, id: e } }),
    P.hrEmployeeDoc.findMany({ where: { ...w, employeeId: e }, orderBy: { createdAt: "asc" } }),
    P.hrWorkSchedule.findMany({ where: { ...w, employeeId: e }, orderBy: { weekday: "asc" } }),
    P.hrAttendance.findMany({ where: { ...w, employeeId: e }, orderBy: { at: "asc" } }),
    P.hrLeave.findMany({ where: { ...w, employeeId: e }, orderBy: { fromDate: "asc" } }),
    P.hrSalaryProfile.findMany({ where: { ...w, employeeId: e } }),
    P.hrPayAdjustment.findMany({ where: { ...w, employeeId: e }, orderBy: { createdAt: "asc" } }),
    P.hrReviewNote.findMany({ where: { ...w, employeeId: e }, orderBy: { createdAt: "asc" } }),
    P.hrOnboardingTask.findMany({ where: { ...w, employeeId: e }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] }),
    runId ? P.hrPayrollRun.findFirst({ where: { ...w, id: runId } }) : null,
    runId ? P.hrPayrollItem.findMany({ where: { ...w, runId }, orderBy: [{ netSatang: "asc" }, { grossSatang: "asc" }] }) : [],
    P.auditLog.findMany({ where: { tenantId, id: { notIn: [...seen] } }, orderBy: { createdAt: "asc" }, take: 5000 }),
  ]);
  const ids = [systemId, ...(employeeId ? [employeeId] : []), ...(runId ? [runId] : []), ...[...docs, ...leave, ...prof, ...adj, ...notes, ...tasks].map((r: Any) => r.id as string)];
  // ORACLE-EDIT (HR-SCREENFIX-1223): the screen now writes the history row that the op (not the wrapper) writes on the API path (`hr.api.*`, channel "screen") — compared in qc-hr-screenfix-1223
  const mine = audit.filter((a: Any) => a.after?.channel !== "screen").filter((a: Any) => { const j = JSON.stringify([a.targetId, a.before, a.after]); return ids.some((i) => j.includes(i)); })
    .map((a: Any) => ({ action: a.action, actor: labels.get(a.actorId) ?? a.actorId, type: a.targetType, before: a.before, after: a.after }));
  return norm({ emp, docs, sched, att, leave, prof, adj, notes, tasks, run, items, mine }, labels);
}
/** จุดแรก ๆ ที่สองสถานะต่างกัน (เส้นทาง: ค่า A | ค่า W) */
export function diffState(a: string, b: string): string {
  const out: string[] = [];
  const walk = (x: Any, y: Any, path: string): void => {
    if (JSON.stringify(x) === JSON.stringify(y) || out.length >= 5) return;
    if (x && y && typeof x === "object" && typeof y === "object") { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], `${path}.${k}`); return; }
    out.push(`${path}: ${JSON.stringify(x)?.slice(0, 120)} | ${JSON.stringify(y)?.slice(0, 120)}`);
  };
  walk(JSON.parse(a), JSON.parse(b), "");
  return out.join(" ¦ ");
}

export type Twin = { A: string; W: string };
export type World = {
  T: string; T2: string; uA: string; uB: string; sys: Twin; sys2: Twin; foreignSys: string; foreignEmp: string;
  /** พนักงานคู่แฝด: A บ้าน A · B บ้าน B · L บ้าน B ยืมไป A วันนี้ · N ไม่ระบุสาขา */
  emp: Record<"A" | "B" | "L" | "N", Twin>; emp2: Record<"A" | "B", Twin>;
  who: Record<string, Who>; labels: Map<string, string>;
};
export async function buildWorld(P: Any, fx: Any, M: Any, tag: string): Promise<World> {
  const T = await fx.newTenant("-t1", `QC API SVC ${tag}`);
  const T2 = await fx.newTenant("-t2", `QC API SVC อื่น ${tag}`);
  const uA = await fx.newUnit(T, `สาขาเอ ${tag}`, "a");
  const uB = await fx.newUnit(T, `สาขาบี ${tag}`, "b");
  const mk = async (t: string, n: string) => (await M.sys.createSystem(t, "HR", n)).id as string;
  const sys = { A: await mk(T, "แฝดเอ"), W: await mk(T, "แฝดดับเบิลยู") };
  const sys2 = { A: await mk(T, "รุ่นสองเอ"), W: await mk(T, "รุ่นสองดับเบิลยู") };
  const foreignSys = await mk(T2, "ร้านอื่น");
  const foreignEmp = await fx.mkEmp(T2, foreignSys, "ร้านอื่น หนึ่ง", {});
  const labels = new Map<string, string>([[T, "T"], [uA, "uA"], [uB, "uB"], [sys.A, "SYS"], [sys.W, "SYS"], [sys2.A, "SYS2"], [sys2.W, "SYS2"]]);
  const emp = {} as World["emp"];
  for (const [k, unitId] of [["A", uA], ["B", uB], ["L", uB], ["N", null]] as const) {
    const t = {} as Twin;
    for (const s of ["A", "W"] as const) {
      t[s] = await fx.mkEmp(T, sys[s], `แฝด ${k}`, { unitId, startDate: "2025-01-01", status: "ACTIVE" });
      labels.set(t[s], `E${k}`);
      if (k === "L") await P.hrEmployeeUnit.create({ data: { tenantId: T, systemId: sys[s], employeeId: t[s], unitId: uA, fromDate: new Date("2025-01-01T00:00:00Z"), toDate: null } });
    }
    emp[k] = t;
  }
  const emp2 = {} as World["emp2"];
  for (const [k, unitId] of [["A", uA], ["B", uB]] as const) {
    const t = {} as Twin;
    for (const s of ["A", "W"] as const) { t[s] = await fx.mkEmp(T, sys2[s], `รุ่นสอง ${k}`, { unitId, startDate: "2025-01-01", status: "ACTIVE" }); labels.set(t[s], `F${k}`); }
    emp2[k] = t;
  }
  const u = (tg: string, role: Who["role"], ua: string[], p: Record<string, boolean> = {}) => fx.mkUser(T, tg, `QC ${tg} ${tag}`, role, ua, p) as Promise<Who>;
  const who: Record<string, Who> = {
    owner: await u("owner", "OWNER", ["*"]),
    mgrAll: await u("mgrall", "MANAGER", ["*"]), // ผู้จัดการทุกสาขา ไม่เห็นเงินเดือน (payroll-blind)
    mgrAllPay: await u("mgrallpay", "MANAGER", ["*"], { "hr.payroll.read": true }),
    mgrA: await u("mgra", "MANAGER", [uA]),
    mgrAPay: await u("mgrapay", "MANAGER", [uA], { "hr.payroll.read": true }),
    staff: await u("staff", "STAFF", []), // คีย์ตั้งต่อใบงาน (grant)
    staffA: await u("staffa", "STAFF", [uA]),
    staffNo: await u("staffno", "STAFF", ["*"], { "hr.leave.read": true, "hr.payroll.read": true }), // อ่านได้ ไม่มีคีย์ของงาน
    staffBlind: await u("staffblind", "STAFF", ["*"]), // มีคีย์ของงาน แต่ไม่เห็นเงินเดือน
    filer: await u("filer", "STAFF", ["*"]),
  };
  for (const [k, w] of Object.entries(who)) labels.set(w.id, `U:${k}`);
  return { T, T2, uA, uB, sys, sys2, foreignSys, foreignEmp, emp, emp2, who, labels };
}
/** ตั้งคีย์ของผู้ใช้ (แถว Membership จริง + ค่าที่ส่งเข้าตัวห่อ) */
export async function grant(P: Any, w: Who, permissions: Record<string, boolean>): Promise<void> {
  await P.membership.updateMany({ where: { userId: w.id, tenantId: w.tenantId }, data: { permissions } });
  w.permissions = permissions;
}
/** รหัสประวัติที่มีอยู่แล้วของร้าน (ตัดออกจากสถานะ — เทียบเฉพาะประวัติที่กรณีนี้สร้าง) */
export const auditIds = async (P: Any, tenantId: string): Promise<Set<string>> => new Set(((await P.auditLog.findMany({ where: { tenantId }, select: { id: true } })) as Any[]).map((a) => a.id));

// ═══ รอบ 2 (มติผู้คุม): ค่าที่ไม่ส่ง = คงเดิม · ตัวอ่านที่มีด่าน · สัญญา viewer ═══
export const ROUND2: [string, string][] = [
  ["X.salaryKeep", "setSalaryProfileAs: ไม่ส่ง taxId/คู่สมรส/บุตร/ประกันสังคม = คงค่าเดิม · taxId null = ล้าง · ssoEligible false = ปิดจริงและคงปิดเมื่อบันทึกครั้งถัดไป · true = เปิด · โปรไฟล์ใหม่ไม่ส่งเงินเดือน = BASE_SALARY_REQUIRED"],
  ["X.viewerOfTenant", "assertViewerOfTenant: สมาชิกจริง = ผ่าน · ร้านอื่น / บทบาทไม่ตรง / ยังไม่ยอมรับคำเชิญ = ACTOR_REQUIRED"],
  ["R.gates", "ตัวอ่านเงินเดือน 7 ตัว: ไม่เห็นเงินเดือน (ผู้จัดการ · STAFF) = FORBIDDEN · ระบบร้านอื่น = NOT_FOUND"],
  ["R.profiles", "listSalaryProfilesAs: ทุกสาขา = ทุกคนที่ยังทำงาน · จำกัดสาขา = สาขาประจำเท่านั้น (ยืมตัว/ไม่ระบุสาขาไม่เห็น) · ไม่มี taxId ในผล"],
  ["R.adjustments", "listPayAdjustmentsAs / strandedPayAdjustmentsAs / giveBackPeriodAs = บริการเดิมกรองขอบเขตค่าจ้าง (คนยืมตัวไม่หลุด) · ไม่มีข้อความหมายเหตุ"],
  ["R.exclusions", "payrollRunExclusionsAs: จำกัดสาขาไม่เห็นคนนอกขอบเขต · ไม่มีชื่อ"],
  ["R.runs", "listPayrollRunsAs: ทุกสาขา = ยอดรอบ + itemsDigest ที่ใช้อนุมัติได้จริง · จำกัดสาขา = ผลรวมแถวที่เห็น + excluded ไม่มี digest/ยอดทั้งรอบ"],
  ["R.runAccounts", "payrollRunPayAccountsAs: จำกัดสาขา = ALL_BRANCHES_REQUIRED · รอบไม่พบ = NOT_FOUND · รอบไม่ลงบัญชี = []"],
  ["R.settings", "payrollSettingsAs: ผู้ตั้งค่า HR หรือผู้ดูเงินเดือน · คนอื่น FORBIDDEN · ร้านอื่น NOT_FOUND"],
  ["R.schedule", "getWorkScheduleAs: บ้านหรือยืมตัววันนี้ · สาขาอื่น/ร้านอื่น = NOT_FOUND · ไม่มีคีย์เปิดโปรไฟล์ = FORBIDDEN · ค่าเท่ากับ getSchedule"],
];
export async function round2(x: { P: Any; M: Any; W: World; own: Any; ctxW: { tenantId: string; systemId: string }; guard: (id: string, fn: () => Promise<[boolean, string]>) => Promise<void>; unchanged: (fn: () => Promise<void>) => Promise<boolean>; vOf: (w: Who) => Any; grant: (P: Any, w: Who, p: Record<string, boolean>) => Promise<void> }): Promise<void> {
  const { P, M, W, own, ctxW, guard, unchanged, vOf } = x;
  const [A, B, L, N] = [W.emp.A.W, W.emp.B.W, W.emp.L.W, W.emp.N.W];
  const lim = vOf(W.who.mgrAPay!), blind = vOf(W.who.mgrAll!), xs = { tenantId: W.T, systemId: W.foreignSys };
  await x.grant(P, W.who.filer!, {});
  const nobody = vOf(W.who.filer!);
  await P.hrEmployee.updateMany({ where: { id: { in: [A, B, L, N] } }, data: { active: true, employmentStatus: "ACTIVE", endDate: null } });
  await P.hrEmployee.update({ where: { id: A }, data: { unitId: W.uA } });
  await guard("X.salaryKeep", async () => {
    const read = async () => { const r = await P.hrSalaryProfile.findFirst({ where: { employeeId: A } }); return [r.baseSalarySatang, r.ssoEligible, r.taxId, r.personalDeductionJson?.spouse, r.personalDeductionJson?.children].join("/"); };
    const set = (i: Any) => M.pg.setSalaryProfileAs(ctxW, own, { employeeId: A, ...i });
    const got: string[] = [];
    for (const i of [{ baseSalarySatang: 2_000_000, spouse: true, children: 2, ssoEligible: false, taxId: " 555 ", otHourlyRateSatang: null }, { baseSalarySatang: 2_100_000 }, { children: 1 }, { taxId: null }, { ssoEligible: true }, { ssoEligible: false }, {}]) { const r = await set(i); got.push(r.ok ? await read() : r.code); }
    const want = ["2000000/false/555/true/2", "2100000/false/555/true/2", "2100000/false/555/true/1", "2100000/false//true/1", "2100000/true//true/1", "2100000/false//true/1", "2100000/false//true/1"];
    await P.hrSalaryProfile.deleteMany({ where: { employeeId: N } });
    const fresh = await M.pg.setSalaryProfileAs(ctxW, own, { employeeId: N, ssoEligible: true }), none = await P.hrSalaryProfile.count({ where: { employeeId: N } });
    return [JSON.stringify(got) === JSON.stringify(want) && fresh.code === "BASE_SALARY_REQUIRED" && none === 0, `${got.join(" ")} fresh=${fresh.code}`];
  });
  await guard("X.viewerOfTenant", async () => {
    const f = M.common.assertViewerOfTenant, r: Any[] = [await f(ctxW, own), await f({ tenantId: W.T2 }, own), await f(ctxW, { ...own, role: "MANAGER" }), await f(ctxW, { ...own, userId: "" })];
    await P.membership.updateMany({ where: { userId: W.who.filer!.id }, data: { acceptedAt: null } });
    r.push(await f(ctxW, nobody));
    await P.membership.updateMany({ where: { userId: W.who.filer!.id }, data: { acceptedAt: new Date() } });
    return [r[0] === null && r.slice(1).every((y) => y?.code === "ACTOR_REQUIRED"), JSON.stringify(r)];
  });
  // ข้อมูลร่วมของตัวอ่าน: ทุกคนมีเงินเดือน · รายการค้างของ A และ L (งวด 2029-01 มีรอบแล้ว) · L เริ่มงานในอนาคต = ไม่อยู่ในรอบ
  for (const e of [A, B, L, N]) await M.pay.setSalaryProfile(ctxW, { employeeId: e, baseSalarySatang: 2_000_000, taxId: "9988776655" });
  await P.hrPayAdjustment.deleteMany({ where: { systemId: ctxW.systemId, runId: null } });
  const adj = async (e: string) => (await P.hrPayAdjustment.create({ data: { ...ctxW, employeeId: e, periodKey: CLOSED_P, kind: "DEDUCTION", amountSatang: 700, status: "APPROVED", note: "ความลับในหมายเหตุ" } })).id as string;
  const [aA, aL] = [await adj(A), await adj(L)];
  const run = (await M.pay.createPayrollRun(ctxW, { periodKey: "2040-01", payDate: new Date("2040-01-31T00:00:00Z") })).id as string;
  await P.hrEmployee.update({ where: { id: L }, data: { startDate: new Date("2045-01-01T00:00:00Z") } });
  const ids = (r: Any) => ((r.items ?? []) as Any[]).map((i) => W.labels.get(i.employeeId) ?? "?").sort().join(",");
  await guard("R.gates", async () => {
    const bad: string[] = [];
    const calls: [string, Any][] = [["listSalaryProfilesAs", {}], ["listPayAdjustmentsAs", {}], ["strandedPayAdjustmentsAs", undefined], ["payrollRunExclusionsAs", { periodKey: "2040-01" }], ["listPayrollRunsAs", {}], ["payrollRunPayAccountsAs", { runId: run }], ["giveBackPeriodAs", { adjustmentId: aA }]];
    const same = await unchanged(async () => { for (const [n, i] of calls) for (const [v, cx, want] of [[blind, ctxW, "FORBIDDEN"], [nobody, ctxW, "FORBIDDEN"], [own, xs, "NOT_FOUND"]] as [Any, Any, string][]) { const r = await M.pg[n](cx, v, i); if (r.code !== want) bad.push(`${n}=${r.code}≠${want}`); } });
    return [!bad.length && same, bad.join(",")];
  });
  await guard("R.profiles", async () => {
    const all = await M.pg.listSalaryProfilesAs(ctxW, own), a = await M.pg.listSalaryProfilesAs(ctxW, lim), one = await M.pg.listSalaryProfilesAs(ctxW, lim, { employeeId: L });
    return [ids(all) === "EA,EB,EL,EN" && ids(a) === "EA" && one.ok && one.items.length === 0 && all.items.every((i: Any) => i.hasTaxId === true) && !JSON.stringify(all).includes("9988776655"), `${ids(all)} | ${ids(a)}`];
  });
  await guard("R.adjustments", async () => {
    const [la, ll, sa, sl] = [await M.pg.listPayAdjustmentsAs(ctxW, own, { periodKey: CLOSED_P }), await M.pg.listPayAdjustmentsAs(ctxW, lim, { periodKey: CLOSED_P }), await M.pg.strandedPayAdjustmentsAs(ctxW, own), await M.pg.strandedPayAdjustmentsAs(ctxW, lim)];
    const raw = await M.pay.strandedAdjustments(ctxW), gA = await M.pg.giveBackPeriodAs(ctxW, lim, { adjustmentId: aA }), gL = await M.pg.giveBackPeriodAs(ctxW, lim, { adjustmentId: aL });
    const secret = JSON.stringify([la, sa]).includes("ความลับ");
    return [ids(ll) === "EA" && ids(la) === "EA,EL" && ids(sl) === "EA" && ids(sa) === "EA,EL" && raw.length === 2 && gA.ok && gA.periodKey === (await M.pay.giveBackPeriodOf(ctxW, aA)) && gL.code === "NOT_FOUND" && !secret, `${ids(la)}|${ids(ll)}|${ids(sa)}|${ids(sl)} gb=${JSON.stringify(gA)}/${gL.code}`];
  });
  await guard("R.exclusions", async () => {
    const a = await M.pg.payrollRunExclusionsAs(ctxW, own, { periodKey: "2040-01" }), l = await M.pg.payrollRunExclusionsAs(ctxW, lim, { periodKey: "2040-01" });
    return [ids(a) === "EL" && a.items[0].reason === "STARTS_AFTER" && ids(l) === "" && l.ok && !JSON.stringify(a).includes("แฝด"), `${JSON.stringify(a)} | ${JSON.stringify(l)}`];
  });
  await guard("R.runs", async () => {
    const pick = (r: Any) => r.runs.find((y: Any) => y.runId === run), a = pick(await M.pg.listPayrollRunsAs(ctxW, own)), l = pick(await M.pg.listPayrollRunsAs(ctxW, lim)), db = await P.hrPayrollRun.findUnique({ where: { id: run }, include: { items: true } });
    const mine = db.items.filter((i: Any) => i.employeeId === A), limOk = l.items.length === 1 && l.netSatang === mine[0].netSatang && l.excluded === db.items.length - 1 && l.itemsDigest === undefined && !JSON.stringify(l).includes(String(db.totalNetSatang));
    const ap = await M.pg.approvePayrollRunAs(ctxW, own, { runId: run, expect: { totalNetSatang: a.netSatang, itemCount: a.items.length, totalGrossSatang: a.grossSatang, itemsDigest: a.itemsDigest } });
    return [db.items.length === 4 && a.netSatang === db.totalNetSatang && a.items.length === 4 && a.excluded === 0 && limOk && ap.ok === true, `items=${db.items.length} limited=${JSON.stringify(l).slice(0, 200)} approve=${JSON.stringify(ap)}`];
  });
  await guard("R.runAccounts", async () => {
    const r = [await M.pg.payrollRunPayAccountsAs(ctxW, own, { runId: run }), await M.pg.payrollRunPayAccountsAs(ctxW, lim, { runId: run }), await M.pg.payrollRunPayAccountsAs(ctxW, own, { runId: "nope" })];
    return [r[0].ok && r[0].accounts.length === 0 && r[1].code === "ALL_BRANCHES_REQUIRED" && r[2].code === "NOT_FOUND", JSON.stringify(r)];
  });
  await guard("R.settings", async () => {
    const r = [await M.pg.payrollSettingsAs(ctxW, own), await M.pg.payrollSettingsAs(ctxW, blind), await M.pg.payrollSettingsAs(ctxW, vOf(W.who.staffNo!)), await M.pg.payrollSettingsAs(ctxW, nobody), await M.pg.payrollSettingsAs(xs, own)];
    return [r[0].ok && r[0].engineVersion === 1 && r[1].ok && r[2].ok && r[3].code === "FORBIDDEN" && r[4].code === "NOT_FOUND", JSON.stringify(r).slice(0, 300)];
  });
  await guard("R.schedule", async () => {
    await M.svc.setSchedule(ctxW, L, [{ weekday: 1, dayOff: false, startMin: 480, endMin: 1020, graceMin: 7 }]);
    const m = vOf(W.who.mgrA!), g = (v: Any, cx: Any, e: string) => M.emp.getWorkScheduleAs(cx, v, { employeeId: e }), r = [await g(m, ctxW, L), await g(m, ctxW, B), await g(nobody, ctxW, A), await g(own, ctxW, W.foreignEmp), await g(own, xs, W.foreignEmp)];
    return [r[0].ok && r[0].graceMin === 7 && JSON.stringify(r[0].days) === JSON.stringify([{ weekday: 1, dayOff: false, startMin: 480, endMin: 1020 }]) && r[1].code === "NOT_FOUND" && r[2].code === "FORBIDDEN" && r[3].code === "NOT_FOUND" && r[4].code === "NOT_FOUND", JSON.stringify(r)];
  });
}
