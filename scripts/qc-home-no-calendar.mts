// qc-home-no-calendar — /app และ /app/calendar ต้องไม่ 500 สำหรับผู้ไม่มีสิทธิ์ calendar.event.read (hotfix 2 ธ.ค. 2026)
//   เปิดหน้าจริงผ่านเซิร์ฟเวอร์ (HOME_BASE) ด้วย session จริง 4 แบบ · ตรวจว่าการแก้ไม่เปิดตัวเลขร้านให้คนที่เดิมเข้าไม่ได้
// ใช้: เปิดเซิร์ฟเวอร์ด้วย qc-hf.sh แล้ว HOME_BASE=http://127.0.0.1:3274 bash scripts/qc-hf.sh pnpm exec tsx scripts/qc-home-no-calendar.mts
import { PrismaClient } from "@prisma/client";
const BASE = process.env.HOME_BASE ?? "http://127.0.0.1:3274";
const url = process.env.DATABASE_URL ?? "";
// ORACLE-EDIT (HR HOME-V2 item 2 · controller) 8 Dec: also accept the HR lane wrapper scripts/qc-hr.sh (HR_QC_HOST_MARK = one of the HR lane QC branches, hr-qc-hosts.mjs) beside qc-hf.sh ◂
const { HR_QC_LANES } = (await import("./hr-qc-hosts.mjs" as string)) as { HR_QC_LANES: Record<string, string> };
const HOST_MARK = process.env.HF_QC_HOST_MARK || (Object.values(HR_QC_LANES).includes(process.env.HR_QC_HOST_MARK ?? "") ? process.env.HR_QC_HOST_MARK! : ""); // ORACLE-EDIT (HR HOME-V2 item 2) ◂
if (!HOST_MARK || !url.includes(HOST_MARK)) throw new Error("ต้องรันผ่าน scripts/qc-hf.sh หรือ scripts/qc-hr.sh เท่านั้น"); // ORACLE-EDIT (HR HOME-V2 item 2) ◂
const { prisma } = (await import("@/lib/core/db")) as unknown as { prisma: PrismaClient };
const { randomToken, sha256 } = await import("@/lib/core/hash");
const sys = await import("@/lib/modules/system/service");

const tag = `qc-home-${Date.now()}`;
const SALE = "98,765.43"; // ยอดขายที่ต้องไม่หลุดถึงผู้ไม่มีสิทธิ์
let ok = 0;
const bad: string[] = [];
const chk = (id: string, pass: boolean, got: unknown) => {
  console.log(`${pass ? "✅" : "❌"} ${id}${pass ? "" : ` — ${String(got)}`}`);
  if (pass) ok++;
  else bad.push(id);
};
let tid = "";
const uids: string[] = [];
async function actor(role: "OWNER" | "MANAGER" | "STAFF", permissions: Record<string, boolean>) {
  const u = await prisma.user.create({ data: { email: `${tag}-${uids.length}@qc.invalid`, name: "QC home" } });
  uids.push(u.id);
  await prisma.membership.create({ data: { userId: u.id, tenantId: tid, role, unitAccess: role === "OWNER" ? ["*"] : [], permissions, acceptedAt: new Date() } });
  const token = randomToken(32);
  const exp = new Date(Date.now() + 86_400_000);
  await prisma.session.create({ data: { userId: u.id, tokenHash: sha256(token), idleExpiresAt: exp, expiresAt: exp } });
  return `shark_session=${token}; __Host-shark_session=${token}; shark_tenant=${tid}`;
}
const get = async (path: string, cookie: string) => {
  const r = await fetch(BASE + path, { headers: { cookie }, redirect: "manual" });
  return { status: r.status, html: await r.text() };
};
try {
  tid = (await prisma.tenant.create({ data: { name: "QC home", slug: tag } })).id;
  const pos = await sys.createSystem(tid, "POS", "QC ขาย");
  const unit = await prisma.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: "QC", slug: `${tag}-u` } });
  await prisma.posSale.create({ data: { tenantId: tid, unitId: unit.id, systemId: pos.id, idempotencyKey: tag, status: "PAID", subtotalSatang: 9_876_543, grandTotalSatang: 9_876_543 } });
  const full = { owner: await actor("OWNER", {}), manager: await actor("MANAGER", {}), "staff+calendar": await actor("STAFF", { "calendar.event.read": true }) };
  const none = { "staff-none": await actor("STAFF", {}), "staff-hr": await actor("STAFF", { "hr.leave.request": true }) };
  for (const [n, c] of Object.entries(full)) {
    const h = await get("/app", c);
    chk(`H1 ${n}: /app 200 + หน้าเดิมครบ (ยอดขาย · รายการตามวัน)`, h.status === 200 && (n === "staff+calendar" || h.html.includes(SALE)) /* ORACLE-EDIT (HOME-SALES · owner ruling 1, 7 Dec 2026): staff holding only calendar.event.read no longer gets the sales figure — judged by qc-home-sales */ && h.html.includes("รายการตามวัน") && !h.html.includes("home-limited"), h.status);
    const k = await get("/app/calendar", c);
    chk(`C1 ${n}: /app/calendar 200 ไม่ใช่การ์ดปฏิเสธ`, k.status === 200 && !k.html.includes("calendar-denied"), k.status);
  }
  for (const [n, c] of Object.entries(none)) {
    const h = await get("/app", c);
    chk(`H2 ${n}: /app 200 + การ์ดหน้าแรกแบบจำกัด`, h.status === 200 && h.html.includes("home-limited"), h.status);
    chk(`H3 ${n}: ไม่มีตัวเลขร้านใน HTML/RSC`, h.status === 200 && !h.html.includes(SALE) && !h.html.includes("9876543") && !h.html.includes("salesToday") && !h.html.includes("ภาพรวมวันนี้"), h.status);
    const k = await get("/app/calendar", c);
    chk(`C2 ${n}: /app/calendar 200 + การ์ดปฏิเสธ`, k.status === 200 && k.html.includes("calendar-denied"), k.status);
  }
} catch (e) {
  chk("CRASH", false, e instanceof Error ? e.message.slice(0, 300) : e);
} finally {
  const left: string[] = [];
  const d = async (n: string, f: () => Promise<unknown>) => { try { await f(); } catch { left.push(n); } };
  if (tid) {
    const w = { where: { tenantId: tid } };
    await d("posSale", () => prisma.posSale.deleteMany(w));
    await d("appSystemUnit", () => prisma.appSystemUnit.deleteMany(w));
    await d("appSystem", () => prisma.appSystem.deleteMany(w));
    await d("businessUnit", () => prisma.businessUnit.deleteMany(w));
    await d("membership", () => prisma.membership.deleteMany(w));
    await d("session", () => prisma.session.deleteMany({ where: { userId: { in: uids } } }));
    await d("tenant", () => prisma.tenant.delete({ where: { id: tid } }));
    await d("user", () => prisma.user.deleteMany({ where: { id: { in: uids } } }));
  }
  chk("Z1 ไม่มีข้อมูลค้าง", left.length === 0, left.join(","));
  await prisma.$disconnect();
}
console.log(`JSON_SUMMARY ${JSON.stringify({ total: ok + bad.length, passed: ok, findings: bad })}`);
process.exit(bad.length ? 1 : 0);
