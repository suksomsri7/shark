// QC — API บัญชี ACC T7.3 T7.4 T7.6 T7.7 (เลน 1): วงเงินของเลขา · ค่ากฎหมาย/ทะเบียนคำเตือน · ตรวจสมุด · ปิดเดือน
// test id ของ op (ด่าน fitness F13.1): T7B-R1 … T7B-R11
// ข้อสอบเต็มของงาน: qc-account-api-ai-fence · qc-account-api-ai-legal · qc-acc-v2-audit-engine · qc-acc-v2-month-close — ชุดนี้ตรวจรูปคำตอบ REST + สิทธิ์ของคีย์
// 🔴 tenant ใหม่ของตัวเอง · ลบทิ้งใน finally · ไม่มีโมเดลจริง
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-account-api-t7b.mts
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-account-api-t7b");
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${a.slice(0, 500)}`}`);
};
const FORBID = /references\/|\.md\b|\[(?:V2|V|S|U)\]|ถูกกฎหมาย/;
let tid = "";
try {
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const gl: Any = await import("@/lib/modules/account/gl" as string);
  const sys: Any = await import("@/lib/modules/system/service" as string);
  const ak: Any = await import("@/lib/api-keys/service" as string);
  const scopes: Any = await import("@/lib/api-keys/scopes" as string);
  const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
  const stamp = Date.now();
  tid = (await prisma.tenant.create({ data: { name: "QC API T7b", slug: `qc-api-t7b-${stamp}` } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-at7b-${stamp}@qc.local`, name: "เจ้าของ API T7b" } });
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], acceptedAt: new Date() } });
  const SYS = (await sys.createSystem(tid, "ACCOUNT", "บัญชี API T7b")).id;
  await acc.saveSettings(tid, SYS, { orgName: "ร้าน API T7b", vatRegistered: true, vatRateBp: 700, taxId: "0105561000077" });
  await gl.ensureAccounting({ tenantId: tid, systemId: SYS });
  const kR = await ak.createApiKey({ tenantId: tid }, "T7b read", { scopes: scopes.expandBundles(["read-only"]), systemId: SYS });
  const kO = await ak.createApiKey({ tenantId: tid }, "T7b owner", { scopes: [...scopes.expandBundles(["accountant"]), "account.settings.manage", "account.journal.adjust", "account.period.close"], systemId: SYS });
  const call = async (method: string, path: string, key: string, body?: unknown) => {
    const headers: Record<string, string> = { authorization: `Bearer ${key}`, ...(method === "GET" ? {} : { "idempotency-key": `t7b-${Date.now()}-${Math.random().toString(16).slice(2)}` }) };
    let b: string | undefined;
    if (body !== undefined) { b = JSON.stringify(body); headers["content-type"] = "application/json"; }
    const req = new Request(`http://x/api/v1/account${path}`, { method, headers, body: b });
    const res = await route[method]!(req, { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    const text = await res.text();
    let p: Any = null; try { p = JSON.parse(text); } catch { p = { _raw: text }; }
    return { status: res.status, body: p };
  };

  // ═══ T7.6 วงเงินของเลขา ═══
  const r1 = await call("GET", "/settings/assistant-limits", kO.rawKey);
  chk("T7B-R1", "GET /settings/assistant-limits: บทบาทระบบ OWNER/MANAGER · ยังไม่ตั้ง = ใช้เพดานอนุมัติ · หมายเหตุว่าไม่ใช่ข้อกำหนดกฎหมาย", r1.status === 200 && r1.body?.data?.rows?.some((r: Any) => r.roleKey === "OWNER" && r.origin === "APPROVE_CAP") && /ไม่ใช่ข้อกำหนดทางกฎหมาย/.test(r1.body.data.noteTh), "200", `${r1.status} ${JSON.stringify(r1.body).slice(0, 300)}`);
  const r1d = await call("GET", "/settings/assistant-limits", kR.rawKey);
  const r2 = await call("PUT", "/settings/assistant-limits", kO.rawKey, { limits: { MANAGER: 5_000_000 }, reason: "QC" });
  const r2bad = await call("PUT", "/settings/assistant-limits", kO.rawKey, { limits: { NOPE: 1 } });
  const r2row = await prisma.accountSettings.findFirst({ where: { systemId: SYS }, select: { assistantLimits: true } });
  chk("T7B-R2", "PUT /settings/assistant-limits: ตั้ง MANAGER 50,000.00 → เก็บ · บทบาทไม่มีจริง = 422 · คีย์อ่านอย่างเดียวอ่านค่าตั้งไม่ได้ (403)", r2.status === 200 && (r2row?.assistantLimits as Any)?.MANAGER === 5_000_000 && r2bad.status === 422 && r1d.status === 403, "200/422/403", `${r2.status} ${r2bad.status} ${r1d.status} ${JSON.stringify(r2row)}`);

  // ═══ T7.7 ค่ากฎหมาย ═══
  const r3 = await call("GET", "/legal/lookup?table=vat", kR.rawKey);
  const r3q = await call("GET", `/legal/lookup?q=${encodeURIComponent("ภาษีป้าย")}`, kR.rawKey);
  chk("T7B-R3", "GET /legal/lookup?table=vat (คีย์อ่าน) = 7% VERIFIED + อ้างอิง · ?q=ภาษีป้าย = covered:false · ไม่มี path/ป้าย/ถูกกฎหมาย", r3.status === 200 && r3.body?.data?.rows?.[0]?.valueLabel === "7%" && r3.body.data.rows[0].certainty === "VERIFIED" && r3q.body?.data?.covered === false && !FORBID.test(JSON.stringify(r3.body) + JSON.stringify(r3q.body)), "200", `${r3.status} ${JSON.stringify(r3.body).slice(0, 300)}`);
  const r4 = await call("GET", "/legal/warnings?code=DEPOSIT_FORFEIT_VAT", kR.rawKey);
  chk("T7B-R4", "GET /legal/warnings?code=… = 1 รหัส · certainty ตามป้าย · ไม่มี path/ป้ายตัวอักษร", r4.status === 200 && r4.body?.data?.rows?.length === 1 && ["VERIFIED", "SYSTEM_DEFAULT"].includes(r4.body.data.rows[0].certainty) && !FORBID.test(JSON.stringify(r4.body)), "200", `${r4.status} ${JSON.stringify(r4.body).slice(0, 300)}`);

  // ═══ T7.3 ตรวจสมุด (ฝัง JV มือที่ยังไม่อนุมัติ 1 ใบ) ═══
  const L = async (code: string) => (await prisma.accountLedger.findFirst({ where: { systemId: SYS, code }, select: { id: true } }))!.id;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
  const jv = await call("POST", "/journal", kO.rawKey, { date: today, memo: "JV รออนุมัติ (REST)", lines: [{ accountId: await L("6900"), debitSatang: 1_000, creditSatang: 0 }, { accountId: await L("1000"), debitSatang: 0, creditSatang: 1_000 }] });
  const jvId = jv.body?.data?.id ?? jv.body?.data?.entryId;
  const r5 = await call("GET", "/audit/run", kR.rawKey);
  const unap = r5.body?.data?.checks?.find((c: Any) => c.id === "JV_UNAPPROVED");
  chk("T7B-R5", "GET /audit/run (คีย์อ่าน): ทุกเช็กมีสถานะ · JV_UNAPPROVED พบ 1 · ไม่มี path/ป้าย", r5.status === 200 && r5.body.data.checks.length >= 20 && unap?.status === "FOUND" && unap.count === 1 && !FORBID.test(JSON.stringify(r5.body)), "200", `${r5.status} ${jv.status} ${JSON.stringify(unap)} ${JSON.stringify(jv.body).slice(0, 200)}`);
  const r6 = await call("GET", "/audit/findings?check=JV_UNAPPROVED", kR.rawKey);
  const f6 = r6.body?.data?.findings?.[0];
  chk("T7B-R6", "GET /audit/findings?check=…: ข้อค้นพบมีกุญแจ · ลิงก์ · ข้อเสนอแก้ (account_approve_journal)", r6.status === 200 && f6?.key === jvId && f6?.ref?.kind === "entry" && f6?.fix?.tool === "account_approve_journal", "1", `${r6.status} ${JSON.stringify(r6.body).slice(0, 300)}`);
  const r9 = await call("GET", `/audit/fix?check=JV_UNAPPROVED&key=${f6?.key}`, kR.rawKey);
  chk("T7B-R9", "GET /audit/fix: คืนคำสั่งแก้ 1 รายการ (REST ไม่ลงมือ) · ข้อที่ไม่มีอยู่ = รายการว่าง", r9.status === 200 && r9.body?.data?.proposals?.[0]?.tool === "account_approve_journal" && (await call("GET", "/audit/fix?check=JV_UNAPPROVED&key=nope", kR.rawKey)).body?.data?.proposals?.length === 0, "1", `${r9.status} ${JSON.stringify(r9.body).slice(0, 300)}`);
  const r7bad = await call("POST", "/audit/dismiss", kO.rawKey, { check: "JV_UNAPPROVED", key: "nope", reason: "ไม่มีจริง" });
  const r7 = await call("POST", "/audit/dismiss", kO.rawKey, { check: "JV_UNAPPROVED", key: f6?.key, reason: "ผู้จัดการอนุมัติด้วยวาจาแล้ว" });
  const r7ro = await call("POST", "/audit/dismiss", kR.rawKey, { check: "JV_UNAPPROVED", key: f6?.key, reason: "ทดสอบสิทธิ์" });
  const after7 = await call("GET", "/audit/run?check=JV_UNAPPROVED", kR.rawKey);
  chk("T7B-R7", "POST /audit/dismiss: ปิดได้ (ตรวจใหม่ไม่ขึ้น) · ข้อไม่มีจริง = 409 · คีย์อ่าน = 403", r7.status === 200 && r7bad.status === 409 && r7ro.status === 403 && after7.body?.data?.checks?.[0]?.count === 0 && after7.body.data.checks[0].dismissed === 1, "200/409/403", `${r7.status} ${r7bad.status} ${r7ro.status} ${JSON.stringify(after7.body?.data?.checks?.[0])}`);
  const r8 = await call("POST", "/audit/reopen", kO.rawKey, { check: "JV_UNAPPROVED", key: f6?.key });
  const r8again = await call("POST", "/audit/reopen", kO.rawKey, { check: "JV_UNAPPROVED", key: f6?.key });
  chk("T7B-R8", "POST /audit/reopen: เปิดคืน 200 · ซ้ำ = 409", r8.status === 200 && r8again.status === 409, "200/409", `${r8.status} ${r8again.status}`);

  // ═══ T7.4 ปิดเดือน ═══
  const ym = today.slice(0, 7);
  const r10 = await call("GET", `/month-close/${ym}`, kO.rawKey);
  const r10bad = await call("GET", "/month-close/2026-13", kO.rawKey);
  const r10ro = await call("GET", `/month-close/${ym}`, kR.rawKey);
  chk("T7B-R10", "GET /month-close/{period}: 10 ขั้น · ข้อความร่างให้นักบัญชี · งวดผิดรูป = 422 · คีย์อ่านไม่มีสิทธิ์ปิดงวด = 403", r10.status === 200 && r10.body?.data?.steps?.length === 10 && /ไม่ได้ยื่นแบบ/.test(r10.body.data.draftNoticeTh) && r10bad.status === 422 && r10ro.status === 403, "200/422/403", `${r10.status} ${r10bad.status} ${r10ro.status} ${JSON.stringify(r10.body).slice(0, 200)}`);
  const r11 = await call("GET", `/month-close/${ym}/pack`, kO.rawKey);
  const tools11 = (r11.body?.data?.proposals ?? []).map((p: Any) => p.tool);
  chk("T7B-R11", "GET /month-close/{period}/pack: ชุดเรียงขั้น — อนุมัติ JV ก่อน · ปิดงวดท้ายสุด · REST ไม่ลงมือ (งวดยังเปิด)", r11.status === 200 && tools11[tools11.length - 1] === "account_close_period" && tools11.includes("account_approve_journal") && (await prisma.accountPeriod.findFirst({ where: { systemId: SYS, periodKey: ym }, select: { status: true } }))?.status !== "CLOSED", "close last", `${r11.status} ${JSON.stringify(tools11)}`);
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message) : String(e));
} finally {
  if (tid) {
    const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
    try { await F.purgeTenant(prisma, tid); } catch {}
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC API ACC T7b =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
