// QC — API บัญชี ACC T7.3 T7.4 T7.6 T7.7 (เลน 1): วงเงินของเลขา · ค่ากฎหมาย/ทะเบียนคำเตือน · ตรวจสมุด · ปิดเดือน
// test id ของ op (ด่าน fitness F13.1): T7B-R1 … T7B-R12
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
