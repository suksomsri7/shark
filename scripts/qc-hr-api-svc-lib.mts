// qc-hr-api-svc-lib.mts — ชุดข้อมูล + เครื่องเทียบของ qc-hr-api-svc (ใบ HRAPI-SVC) · ไม่มีอะไรรันตอน import
//   วิธีพิสูจน์: ร้านชั่วคราว 1 ร้านมีระบบ HR "คู่แฝด" (A = เรียก server action จริงของหน้าจอ ผ่านคุกกี้ของผู้ใช้ · W = เรียกตัวห่อ xxxAs)
//   ทุกกรณี: เตรียมเป้าหมายเหมือนกันสองฝั่ง → เรียกทั้งคู่ → แถวผลลัพธ์ (ตัด id/เวลา) ต้องเท่ากัน · ปฏิเสธ = แถวไม่เปลี่ยนเลยทั้งสองฝั่ง + ทั้งร้านไม่มีอะไรเปลี่ยนหลังตัวห่อ
import type { Any, Who } from "./qc-hr-lib.mjs";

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

const TABLES = ["HrEmployee", "HrEmployeeDoc", "HrWorkSchedule", "HrAttendance", "HrLeave", "HrLeaveBalanceTxn", "HrSalaryProfile", "HrPayAdjustment", "HrPayrollRun", "HrPayrollItem", "HrWorkEntry", "OutboxEvent", "AuditLog"];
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
    if (Array.isArray(x)) return x.map((y) => walk(y));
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
  const [emp, docs, sched, att, leave, prof, adj, run, items, audit] = await Promise.all([
    P.hrEmployee.findFirst({ where: { ...w, id: e } }),
    P.hrEmployeeDoc.findMany({ where: { ...w, employeeId: e }, orderBy: { createdAt: "asc" } }),
    P.hrWorkSchedule.findMany({ where: { ...w, employeeId: e }, orderBy: { weekday: "asc" } }),
    P.hrAttendance.findMany({ where: { ...w, employeeId: e }, orderBy: { at: "asc" } }),
    P.hrLeave.findMany({ where: { ...w, employeeId: e }, orderBy: { fromDate: "asc" } }),
    P.hrSalaryProfile.findMany({ where: { ...w, employeeId: e } }),
    P.hrPayAdjustment.findMany({ where: { ...w, employeeId: e }, orderBy: { createdAt: "asc" } }),
    runId ? P.hrPayrollRun.findFirst({ where: { ...w, id: runId } }) : null,
    runId ? P.hrPayrollItem.findMany({ where: { ...w, runId }, orderBy: [{ netSatang: "asc" }, { grossSatang: "asc" }] }) : [],
    P.auditLog.findMany({ where: { tenantId, id: { notIn: [...seen] } }, orderBy: { createdAt: "asc" }, take: 5000 }),
  ]);
  const ids = [systemId, ...(employeeId ? [employeeId] : []), ...(runId ? [runId] : []), ...[...docs, ...leave, ...prof, ...adj].map((r: Any) => r.id as string)];
  const mine = audit.filter((a: Any) => { const j = JSON.stringify([a.targetId, a.before, a.after]); return ids.some((i) => j.includes(i)); })
    .map((a: Any) => ({ action: a.action, actor: labels.get(a.actorId) ?? a.actorId, type: a.targetType, before: a.before, after: a.after }));
  return norm({ emp, docs, sched, att, leave, prof, adj, run, items, mine }, labels);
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
