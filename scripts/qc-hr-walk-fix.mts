// qc-hr-walk-fix — WALK-FIX (8 ธ.ค. 2026): สองจุดที่การเดินหน้าจอพบ HTTP 500 สำหรับสมาชิกทั่วไป ต้องเป็นการปฏิเสธปกติ
//   [A] clockAction (ลงเวลาแทน): ผู้มีแต่ hr.employee.create / มีแต่ hr.attendance.clock / ไม่มีคีย์ ⇒ { ok:false, ข้อความไทยเดิม } ไม่ throw ไม่มีแถว ·
//       OWNER และ STAFF ที่มีทั้งสองคีย์ ⇒ ok +1 แถวเหมือนเดิม · ปุ่ม «+ ลงเวลาแทน» (board.canClockFor) ตรงกับด่านของ action · ร้านอื่นไม่ถูกแตะ
//   [H] (เมื่อมี HOME_BASE = next dev จาก scripts/qc-hr-walk-fix-run.sh) /app/calendar 200 + การ์ดปฏิเสธ สำหรับผู้ไม่มี calendar.event.read ·
//       หน้าลงเวลา: ปุ่มตามด่าน · POST server action จริงของ clockAction โดยผู้ไม่มีสิทธิ์ ⇒ ไม่ใช่ 500 ไม่มีแถว · ผู้มีสิทธิ์ ⇒ +1 แถว
//       [D3] สมาชิกไม่ผูกพนักงาน /app/me/hr → «กลับหน้าแรก» → /app 200 (เอกสาร + RSC) · ไม่มีการแก้โค้ด (main 1269774f4 แก้แล้ว)
// ใช้: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-hr-walk-fix.mts   (ส่วน A อย่างเดียว)
//      ISO_MEM=10G bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh bash scripts/qc-hr-walk-fix-run.sh   (A + H ผ่านเซิร์ฟเวอร์ :3275)
import { type Any, errText, qc4Env, makeFixtures, cleanupFx, residueOf, tagOf, isThai } from "./qc-hr-lib.mjs";

const SUITE = "qc-hr-walk-fix";
const BASE = process.env.HOME_BASE ?? "";
const REFUSE = "ไม่มีสิทธิ์ลงเวลาแทนผู้อื่น ให้พนักงานลงเวลาด้วย PIN ของตนเอง";
let ok = 0;
const bad: string[] = [];
const chk = (id: string, pass: boolean, want: string, got: unknown) => {
  console.log(`${pass ? "✅" : "❌"} ${id} — want ${want}${pass ? "" : ` · got ${String(got).slice(0, 240)}`}`);
  if (pass) ok++;
  else bad.push(id);
};

const { P, coreHash } = await qc4Env(SUITE);
// ── Next request scope (เทคนิคเดียวกับ qc-hr-hf-tenant / qc-hr-h0.3) ──
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const nextWork = (await import("next/dist/server/app-render/work-async-storage.external.js" as string)) as Any;
const nextWorkUnit = (await import("next/dist/server/app-render/work-unit-async-storage.external.js" as string)) as Any;
const nextCookies = (await import("next/dist/server/web/spec-extension/cookies.js" as string)) as Any;
async function inScope<T>(cookie: string, pathname: string, fn: () => Promise<T>): Promise<T> {
  const req = new Request(`http://qc.local${pathname}`, { headers: { cookie, "user-agent": SUITE } });
  const jar = new nextCookies.RequestCookies(req.headers);
  const ws = { route: pathname, page: `${pathname}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
  const unit = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: req.headers, draftMode: undefined, rootParams: {}, url: { pathname, search: "" } };
  return nextWork.workAsyncStorage.run(ws, () => nextWorkUnit.workUnitAsyncStorage.run(unit, fn));
}
const act = (await import("@/lib/modules/hr/actions")) as Any;
const judge = (await import("@/lib/modules/hr/judge")) as Any;
const sys = (await import("@/lib/modules/system/service")) as Any;

const PFX = "qc-walkfix-";
const tag = tagOf(String(Date.now()));
const SLUG = `${PFX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.append(k, v);
  return f;
};
const vOf = (w: Any) => ({ role: w.role, unitAccess: w.unitAccess, permissions: w.permissions, userId: w.id });

try {
  const A = await fx.newTenant("a", `QC WalkFix A ${tag}`);
  const B = await fx.newTenant("b", `QC WalkFix B ${tag}`);
  const SA = (await sys.createSystem(A, "HR", `HR ${tag}`)).id as string;
  const SB = (await sys.createSystem(B, "HR", `HR B ${tag}`)).id as string;
  const W = {
    owner: await fx.mkUser(A, "owner", `เจ้าของ ${tag}`, "OWNER", ["*"], {}),
    keyAll: await fx.mkUser(A, "keyall", `คีย์พนักงาน ${tag}`, "STAFF", [], { "hr.employee.create": true }),
    both: await fx.mkUser(A, "both", `สองคีย์ ${tag}`, "STAFF", [], { "hr.employee.create": true, "hr.attendance.clock": true }),
    kiosk: await fx.mkUser(A, "kiosk", `ตู้ ${tag}`, "STAFF", [], { "hr.attendance.clock": true }),
    none: await fx.mkUser(A, "none", `ทั่วไป ${tag}`, "STAFF", [], {}),
    payroll: await fx.mkUser(A, "payroll", `เงินเดือน ${tag}`, "STAFF", [], { "hr.payroll.read": true }),
    leaveRead: await fx.mkUser(A, "leaveread", `อ่านลา ${tag}`, "STAFF", [], { "hr.leave.read": true }),
    ownerB: await fx.mkUser(B, "ownerb", `เจ้าของ B ${tag}`, "OWNER", ["*"], {}),
  };
  const E1 = await fx.mkEmp(A, SA, `พนักงานหนึ่ง ${tag}`);
  const E2 = await fx.mkEmp(A, SA, `พนักงานสอง ${tag}`);
  const E3 = await fx.mkEmp(A, SA, `พนักงานสาม ${tag}`);
  const EB = await fx.mkEmp(B, SB, `พนักงานร้านบี ${tag}`);
  await P.hrAttendance.create({ data: { tenantId: B, systemId: SB, employeeId: EB, kind: "IN", note: "qc" } });
  const snapB = async () => JSON.stringify(await P.hrAttendance.findMany({ where: { tenantId: B }, orderBy: { id: "asc" } }));
  const B0 = await snapB();
  const rowsA = () => P.hrAttendance.count({ where: { tenantId: A } });
  const path = `/app/sys/${SA}/hr/attendance`;
  const call = async (w: Any, employeeId: string, kind: string) => {
    const r0 = await rowsA();
    let res: string;
    try {
      res = `R:${JSON.stringify(await inScope(w.cookie, path, () => act.clockAction(fd({ systemId: SA, employeeId, kind }))))}`;
    } catch (e) {
      res = `X:${errText(e)}`;
    }
    return { res, d: (await rowsA()) - r0 };
  };

  console.log("── [A] clockAction + board.canClockFor ──");
  const want = `R:${JSON.stringify({ ok: false, reason: REFUSE })}`;
  for (const n of ["keyAll", "kiosk", "none", "payroll", "leaveRead"] as const) {
    const r = await call(W[n], E1, "IN");
    chk(`A1 ${n}: clockAction ⇒ ข้อความปฏิเสธเดิม (ไม่ throw) · 0 แถว`, r.res === want && r.d === 0 && isThai(REFUSE), `${want} Δ0`, `${r.res} Δ${r.d}`);
  }
  for (const [n, e] of [["owner", E1], ["both", E2]] as const) {
    const r = await call(W[n], e, "IN");
    chk(`A2 ${n}: clockAction ⇒ ok · +1 แถว (เหมือนเดิม)`, /^R:\{"ok":true/.test(r.res) && r.d === 1, "ok Δ1", `${r.res} Δ${r.d}`);
  }
  const note = await P.hrAttendance.findFirst({ where: { tenantId: A, employeeId: E2 }, select: { note: true, source: true } });
  chk("A3 both: แถวที่ลงแทนมี note ลงเวลาแทนโดย <ชื่อ>", !!note && String(note.note).startsWith("ลงเวลาแทนโดย "), "note", JSON.stringify(note));
  const boardOf = async (w: Any) => (await judge.loadAttendanceBoard({ tenantId: A, systemId: SA }, vOf(w), {}))?.canClockFor ?? "null";
  const cf = { owner: await boardOf(W.owner), both: await boardOf(W.both), keyAll: await boardOf(W.keyAll), kiosk: await boardOf(W.kiosk), none: await boardOf(W.none) };
  chk("A4 canClockFor = ด่านของ clockAction (owner/both true · keyAll false · kiosk/none ไม่มีหน้า)", cf.owner === true && cf.both === true && cf.keyAll === false && cf.kiosk === "null" && cf.none === "null", "true,true,false,null,null", JSON.stringify(cf));
  const rOther = await call(W.owner, EB, "IN");
  chk("A5 owner A กับพนักงานร้าน B ⇒ ไม่พบพนักงาน · 0 แถว", rOther.res === `R:${JSON.stringify({ ok: false, reason: "ไม่พบพนักงาน" })}` && rOther.d === 0, "ไม่พบพนักงาน Δ0", `${rOther.res} Δ${rOther.d}`);

  if (BASE) {
    console.log(`── [H] HTTP ${BASE} ──`);
    const get = async (p: string, w: Any) => {
      const r = await fetch(BASE + p, { headers: { cookie: w.cookie }, redirect: "manual" });
      return { status: r.status, html: await r.text() };
    };
    for (const n of ["none", "payroll", "leaveRead", "keyAll"] as const) {
      const k = await get("/app/calendar", W[n]);
      chk(`H1 ${n}: /app/calendar 200 + การ์ดปฏิเสธ`, k.status === 200 && k.html.includes("calendar-denied"), "200 denied", k.status);
    }
    const ko = await get("/app/calendar", W.owner);
    chk("H2 owner: /app/calendar 200 ปฏิทินเต็ม", ko.status === 200 && !ko.html.includes("calendar-denied"), "200", ko.status);
    const pk = await get(path, W.keyAll);
    chk("H3 keyAll: หน้าลงเวลา 200 · ไม่มีปุ่ม «+ ลงเวลาแทน» ไม่มีฟอร์ม action", pk.status === 200 && !pk.html.includes("hr-att-clock-for") && !pk.html.includes("$ACTION_ID_"), "200 no button", `${pk.status} btn=${pk.html.includes("hr-att-clock-for")}`);
    const pb = await get(path, W.both);
    const m = /\$ACTION_ID_([0-9a-f]+)/.exec(pb.html);
    chk("H4 both: หน้าลงเวลา 200 · มีปุ่ม «+ ลงเวลาแทน»", pb.status === 200 && pb.html.includes("hr-att-clock-for") && !!m, "200 button", `${pb.status} btn=${pb.html.includes("hr-att-clock-for")} action=${!!m}`);
    const post = async (w: Any, employeeId: string) => {
      const r0 = await rowsA();
      const body = fd({ [`$ACTION_ID_${m?.[1] ?? "none"}`]: "", systemId: SA, employeeId, kind: "IN" });
      const r = await fetch(BASE + path, { method: "POST", headers: { cookie: w.cookie, origin: BASE }, body, redirect: "manual" });
      await r.text();
      return { status: r.status, d: (await rowsA()) - r0 };
    };
    if (m) {
      for (const n of ["keyAll", "none"] as const) {
        const r = await post(W[n], E3);
        chk(`H5 ${n}: POST server action clockAction ⇒ ไม่ใช่ 500 · 0 แถว`, r.status < 500 && r.d === 0, "<500 Δ0", `${r.status} Δ${r.d}`);
      }
      const r = await post(W.both, E3);
      chk("H6 both: POST server action clockAction ⇒ ไม่ใช่ 500 · +1 แถว", r.status < 500 && r.d === 1, "<500 Δ1", `${r.status} Δ${r.d}`);
    }
    // [D3] เดิน x5-me-unlinked: สมาชิกไม่ผูกพนักงาน (none = STAFF ไม่มีคีย์) /app/me/hr → «กลับหน้าแรก» → /app (เอกสารเต็ม + RSC ของการนำทางฝั่ง client)
    const me = await get("/app/me/hr", W.none);
    chk("H7 none (ไม่ผูกพนักงาน): /app/me/hr 200 + การ์ดว่าง + ปุ่มกลับหน้าแรก", me.status === 200 && me.html.includes("hr-me-empty-home"), "200 hr-me-empty-home", `${me.status} btn=${me.html.includes("hr-me-empty-home")}`);
    const home = await get("/app", W.none);
    const rsc = await fetch(BASE + "/app", { headers: { cookie: W.none.cookie, rsc: "1", "next-url": "/app/me/hr" }, redirect: "manual" });
    const rscBody = await rsc.text();
    chk("H8 none: /app 200 หน้าแรกแบบจำกัด · RSC ของการกดกลับหน้าแรก 200 ไม่มี error digest", home.status === 200 && home.html.includes("home-limited") && rsc.status === 200 && !/"digest"/.test(rscBody), "200 home-limited · rsc 200", `${home.status} limited=${home.html.includes("home-limited")} rsc=${rsc.status} digest=${/"digest"/.test(rscBody)}`);
  } else console.log("ℹ️ ไม่มี HOME_BASE — ข้ามส่วน H (รันผ่าน scripts/qc-hr-walk-fix-run.sh)");
  chk("A6 ร้าน B ไม่ถูกแตะ (แถวลงเวลาเหมือนเดิมทุกไบต์)", (await snapB()) === B0, "same", "changed");
} catch (e) {
  chk("CRASH", false, "-", errText(e));
} finally {
  await cleanupFx(P, fx, SLUG);
  const left = await residueOf(P, fx, SLUG, PFX);
  chk("Z1 ไม่มีข้อมูลค้าง", left.length === 0, "none", left.join(","));
  await P.$disconnect();
}
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: SUITE, total: ok + bad.length, passed: ok, findings: bad })}`);
process.exit(bad.length ? 1 : 0);
