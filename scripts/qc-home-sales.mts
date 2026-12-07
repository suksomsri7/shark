// qc-home-sales — หน้าแรก /app ส่งตัวเลขของร้านเฉพาะผู้ดูที่ผ่านกติกาเดิมของตัวเลขนั้น (ตั๋ว HOME-SALES · ข้อสอบก่อนแก้)
//   กติกาต่อการ์ด (ที่มีอยู่แล้วในระบบ — ดู ledger/wo-notes/home-sales-oracle.md):
//     SALES   ยอดขายวันนี้ · 7 วัน · บิลวันนี้   = คีย์ POS (pos.report.view / pos.sale.create — ข้อสอบใช้ผู้ดูที่ไม่มีคีย์ pos เลย กับผู้ดูที่มีครบ)
//     MEMBER  สมาชิกใหม่ 7 วัน                  = อ่านโมดูลสมาชิก (canReadMember / member.report.view)
//     STOCK   สต็อกใกล้หมด                      = canReadInventory
//     LEAVE   ใบลารออนุมัติ                     = hr.leave.read
//     APPROVAL คำขอรออนุมัติ                    = approval.request.decide (พนักงานที่ไม่มีคีย์ต้องไม่ได้ · ฝั่ง "ได้" ตรวจแค่เจ้าของ/ผู้จัดการ)
//   ไม่ผ่านกติกา = ตัวเลขนั้นไม่อยู่ใน HTML และ RSC เลย · ผ่าน = ยังเห็นเหมือนเดิม · เจ้าของ/ผู้จัดการ (ทุกสาขา) เห็นครบ ·
//   หน้าแบบจำกัดของ hotfix ก่อนหน้า (ไม่มี calendar.event.read) เหมือนเดิม · สมาชิกร้านอื่นไม่ได้อะไรเลย · ไม่มีข้อมูลค้าง
//   บรรทัด ℹ️ = ข้อมูลประกอบ (เรื่องที่ยังรอคำตัดสิน: ขอบเขตสาขา · ออเดอร์ร้านค้า) ไม่นับคะแนน
// ใช้ (เซิร์ฟเวอร์ต้องเปิดผ่าน qc-hf.sh ที่พอร์ต 3274 ในหน่วย iso เดียวกัน):
//   HOME_BASE=http://127.0.0.1:3274 bash scripts/qc-hf.sh pnpm exec tsx scripts/qc-home-sales.mts
import { PrismaClient } from "@prisma/client";
const BASE = process.env.HOME_BASE ?? "http://127.0.0.1:3274";
const url = process.env.DATABASE_URL ?? "";
if (!process.env.HF_QC_HOST_MARK || !url.includes(process.env.HF_QC_HOST_MARK)) throw new Error("ต้องรันผ่าน scripts/qc-hf.sh เท่านั้น");
const { prisma } = (await import("@/lib/core/db")) as unknown as { prisma: PrismaClient };
const { randomToken, sha256 } = await import("@/lib/core/hash");

const tag = `qc-hsales-${Date.now()}`;
// ── ตัวเลขจริงของร้าน (เลือกให้ไม่ซ้ำกับอะไรในหน้า) ──
const A_BIG = 9_876_543, A_SMALL = 1099; // สาขา A: 1 บิลใหญ่ + 1099 บิล ๆ ละ 1 บาท = 9,986,443 สตางค์ · 1100 บิล
const B_BIG = 1_234_511, B_SMALL = 812; //  สาขา B: 1 บิลใหญ่ + 812 บิล ๆ ละ 1 บาท  = 1,315,711 สตางค์ · 813 บิล
const A_SUM = A_BIG + A_SMALL * 100, B_SUM = B_BIG + B_SMALL * 100, ALL_SUM = A_SUM + B_SUM; // 11,302,154
const BILLS = A_SMALL + B_SMALL + 2; // 1913
const N = { member: 1357, stock: 1468, leave: 1579, approval: 1246, shop: 1135 };
const baht = (s: number) => (s / 100).toLocaleString("th-TH");
const cnt = (n: number) => n.toLocaleString("th-TH");
/** ตัวเลขนี้อยู่ในข้อความไหม — ทั้งรูปที่จอแสดง (มีจุลภาค) และค่าดิบใน RSC (ไม่ติดกับตัวอักษร/ตัวเลขอื่น) */
const has = (text: string, shown: string, raw: number) => {
  const esc = shown.replace(/[.,]/g, "\\$&");
  return new RegExp(`(?<![0-9,.])${esc}(?![0-9,])`).test(text) || new RegExp(`(?<![0-9A-Za-z.,_-])${raw}(?![0-9A-Za-z_-])`).test(text);
};
type Group = "SALES" | "MEMBER" | "STOCK" | "LEAVE" | "APPROVAL";
const GROUPS: Group[] = ["SALES", "MEMBER", "STOCK", "LEAVE", "APPROVAL"];
/** ผู้ดูเห็นตัวเลขของกลุ่มนี้ครบ (รูปที่จอแสดง) */
const shows: Record<Group, (t: string) => boolean> = {
  SALES: (t) => t.includes(`฿${baht(ALL_SUM)}`) && has(t, cnt(BILLS), BILLS),
  MEMBER: (t) => has(t, cnt(N.member), N.member),
  STOCK: (t) => has(t, cnt(N.stock), N.stock),
  LEAVE: (t) => has(t, cnt(N.leave), N.leave),
  APPROVAL: (t) => has(t, cnt(N.approval), N.approval),
};
/** มีตัวเลขของกลุ่มนี้รูปใดรูปหนึ่งหลุดมา (รวมยอดรายสาขา) — คืนรายการที่พบ */
const leaks: Record<Group, (t: string) => string[]> = {
  SALES: (t) => [
    ...[ALL_SUM, A_SUM, B_SUM, A_BIG, B_BIG].filter((s) => has(t, baht(s), s)).map((s) => `ยอด ${baht(s)}`),
    ...(has(t, cnt(BILLS), BILLS) ? [`บิล ${BILLS}`] : []),
  ],
  MEMBER: (t) => (has(t, cnt(N.member), N.member) ? [`สมาชิก ${N.member}`] : []),
  STOCK: (t) => (has(t, cnt(N.stock), N.stock) ? [`สต็อก ${N.stock}`] : []),
  LEAVE: (t) => (has(t, cnt(N.leave), N.leave) ? [`ใบลา ${N.leave}`] : []),
  APPROVAL: (t) => (has(t, cnt(N.approval), N.approval) ? [`คำขอ ${N.approval}`] : []),
};

let ok = 0;
const bad: string[] = [];
const chk = (id: string, pass: boolean, got: unknown) => {
  console.log(`${pass ? "✅" : "❌"} ${id}${pass ? "" : ` — ${String(got)}`}`);
  if (pass) ok++;
  else bad.push(id.split(":")[0]);
};
const info = (line: string) => console.log(`ℹ️ ${line}`);

let tid = "";
let tid2 = "";
const uids: string[] = [];
async function actor(tenantId: string, role: "OWNER" | "MANAGER" | "STAFF", permissions: Record<string, boolean>, unitAccess: string[] = ["*"], cookieTenant = tenantId) {
  const u = await prisma.user.create({ data: { email: `${tag}-${uids.length}@qc.invalid`, name: "QC home sales" } });
  uids.push(u.id);
  await prisma.membership.create({ data: { userId: u.id, tenantId, role, unitAccess, permissions, acceptedAt: new Date() } });
  const token = randomToken(32);
  const exp = new Date(Date.now() + 86_400_000);
  await prisma.session.create({ data: { userId: u.id, tokenHash: sha256(token), idleExpiresAt: exp, expiresAt: exp } });
  return `shark_session=${token}; __Host-shark_session=${token}; shark_tenant=${cookieTenant}`;
}
/** HTML ของหน้า + RSC payload (คำขอแยก header RSC: 1) ต่อกัน — ตัวเลขต้องไม่อยู่ในทั้งสอง */
const get = async (path: string, cookie: string) => {
  const r = await fetch(BASE + path, { headers: { cookie }, redirect: "manual" });
  const html = await r.text();
  const f = await fetch(BASE + path, { headers: { cookie, RSC: "1" }, redirect: "manual" });
  const rsc = await f.text();
  return { status: r.status, html, rscStatus: f.status, text: `${html}\n${rsc}` };
};
const many = async <T,>(n: number, row: (i: number) => T, write: (data: T[]) => Promise<unknown>) => {
  const data = Array.from({ length: n }, (_, i) => row(i));
  for (let i = 0; i < data.length; i += 500) await write(data.slice(i, i + 500));
};

try {
  // ── ร้าน + 2 สาขา + ระบบ POS/สมาชิก/คลัง/HR + ตัวเลขของทุกการ์ด ──
  tid = (await prisma.tenant.create({ data: { name: "QC home sales", slug: tag } })).id;
  const mk = (type: "POS" | "MEMBER" | "INVENTORY" | "HR", name: string) => prisma.appSystem.create({ data: { tenantId: tid, type, name } });
  const pos = await mk("POS", "QC ขาย");
  const member = await mk("MEMBER", "QC สมาชิก");
  const inv = await mk("INVENTORY", "QC คลัง");
  const hr = await mk("HR", "QC บุคคล");
  const unitA = await prisma.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: "QC A", slug: `${tag}-a` } });
  const unitB = await prisma.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: "QC B", slug: `${tag}-b` } });
  const sale = (unitId: string, key: string, satang: number) => ({ tenantId: tid, unitId, systemId: pos.id, idempotencyKey: `${tag}-${key}`, status: "PAID" as const, subtotalSatang: satang, grandTotalSatang: satang });
  await prisma.posSale.createMany({ data: [sale(unitA.id, "a", A_BIG), sale(unitB.id, "b", B_BIG)] });
  await many(A_SMALL, (i) => sale(unitA.id, `a${i}`, 100), (data) => prisma.posSale.createMany({ data }));
  await many(B_SMALL, (i) => sale(unitB.id, `b${i}`, 100), (data) => prisma.posSale.createMany({ data }));
  await many(N.member, (i) => ({ tenantId: tid, memberSystemId: member.id, name: `QC ${i}` }), (data) => prisma.customer.createMany({ data }));
  await many(N.stock, (i) => ({ tenantId: tid, systemId: inv.id, sku: `${tag}-${i}`, name: `QC ${i}`, onHand: 1, reorderPoint: 5 }), (data) => prisma.invItem.createMany({ data }));
  const emp = await prisma.hrEmployee.create({ data: { tenantId: tid, systemId: hr.id, name: "QC พนักงาน" } });
  const day = new Date("2026-01-05T00:00:00Z");
  await many(N.leave, () => ({ tenantId: tid, systemId: hr.id, employeeId: emp.id, fromDate: day, toDate: day }), (data) => prisma.hrLeave.createMany({ data }));
  const owner = await actor(tid, "OWNER", {});
  const policy = await prisma.approvalPolicy.create({ data: { tenantId: tid, name: "QC", entityType: "QcHomeSales" } });
  await prisma.approvalStep.create({ data: { tenantId: tid, policyId: policy.id, order: 1, approverRole: "OWNER" } });
  await many(N.approval, (i) => ({ tenantId: tid, policyId: policy.id, entityType: "QcHomeSales", entityId: `${i}`, requestedById: uids[0], idempotencyKey: `${tag}-${i}` }), (data) => prisma.approvalRequest.createMany({ data }));
  await many(N.shop, (i) => ({ tenantId: tid, unitId: unitB.id, code: `SO-${i}`, customerName: "QC", customerPhone: "0" }), (data) => prisma.shopOrder.createMany({ data }));
  await prisma.tenantDashboard.create({ data: { tenantId: tid, widgetsJson: ["salesToday", "sales7d", "billsToday", "newCustomers7d", "lowStockCount", "pendingLeaves", "pendingApprovals", "shopOrdersPending"] } });
  // ร้านอื่น (ไม่มีข้อมูล) + เจ้าของร้านนั้นที่ชี้ cookie ร้านมาที่ร้านนี้
  tid2 = (await prisma.tenant.create({ data: { name: "QC home sales 2", slug: `${tag}-x` } })).id;

  // ── ผู้ดู: ทุกคนในตารางมี calendar.event.read (ได้หน้าแรกเต็ม) และเข้าได้ทุกสาขา — ต่างกันที่คีย์ของระบบ ──
  const CAL = { "calendar.event.read": true };
  const viewers: { name: string; cookie: string; sees: Group[] }[] = [
    { name: "owner", cookie: owner, sees: GROUPS },
    { name: "manager", cookie: await actor(tid, "MANAGER", {}), sees: GROUPS },
    { name: "staff+calendar", cookie: await actor(tid, "STAFF", CAL), sees: [] },
    { name: "staff+unrelated", cookie: await actor(tid, "STAFF", { ...CAL, "crm.contact.read": true, "kanban.report.view": true, "hr.leave.request": true }), sees: [] },
    { name: "staff+pos", cookie: await actor(tid, "STAFF", { ...CAL, "pos.report.view": true, "pos.sale.create": true, "pos.sale.read": true }), sees: ["SALES"] },
    { name: "staff+member", cookie: await actor(tid, "STAFF", { ...CAL, "member.customer.read": true, "member.report.view": true }), sees: ["MEMBER"] },
    { name: "staff+inventory", cookie: await actor(tid, "STAFF", { ...CAL, "inventory.item.read": true }), sees: ["STOCK"] },
    { name: "staff+hr", cookie: await actor(tid, "STAFF", { ...CAL, "hr.leave.read": true, "hr.leave.decide": true }), sees: ["LEAVE"] },
  ];
  for (const v of viewers) {
    const h = await get("/app", v.cookie);
    chk(`P1 ${v.name}: /app 200 + หน้าแรกเต็ม (รายการตามวัน · ไม่ใช่แบบจำกัด)`, h.status === 200 && h.html.includes("รายการตามวัน") && !h.html.includes("home-limited"), `status ${h.status}`);
    for (const g of GROUPS) {
      if (v.sees.includes(g)) chk(`${g}+ ${v.name}: ผ่านกติกา → ยังเห็นตัวเลข`, h.status === 200 && shows[g](h.html), `status ${h.status} · ไม่พบตัวเลขในหน้า`);
      else {
        const found = leaks[g](h.text);
        chk(`${g}- ${v.name}: ไม่ผ่านกติกา → ไม่มีตัวเลขใน HTML/RSC`, h.status === 200 && found.length === 0, `status ${h.status} · หลุด: ${found.join(" · ")}`);
      }
    }
    info(`${v.name}: RSC status ${h.rscStatus} · ออเดอร์ร้านค้ารอชำระ ${has(h.text, cnt(N.shop), N.shop) ? "เห็น" : "ไม่เห็น"} (${N.shop})`);
  }

  // ── หน้าแบบจำกัดของ hotfix ก่อนหน้า: ไม่มี calendar.event.read (แม้มีคีย์ขาย) = การ์ดจำกัด ไม่มีตัวเลขใด ──
  for (const [n, p] of Object.entries<Record<string, boolean>>({ "staff-none": {},"staff-pos-no-calendar": { "pos.report.view": true, "pos.sale.create": true } })) {
    const h = await get("/app", await actor(tid, "STAFF", p));
    const found = GROUPS.flatMap((g) => leaks[g](h.text));
    chk(`L1 ${n}: /app 200 + การ์ดหน้าแรกแบบจำกัด`, h.status === 200 && h.html.includes("home-limited"), `status ${h.status}`);
    chk(`L2 ${n}: หน้าแบบจำกัดไม่มีตัวเลขร้าน`, h.status === 200 && found.length === 0 && !has(h.text, cnt(N.shop), N.shop) && !h.text.includes("ภาพรวมวันนี้"), `status ${h.status} · หลุด: ${found.join(" · ")}`);
  }

  // ── สมาชิกของร้านอื่น (cookie ร้านชี้มาที่ร้านนี้) ไม่ได้ตัวเลขของร้านนี้ ──
  {
    const h = await get("/app", await actor(tid2, "OWNER", {}, ["*"], tid));
    const found = GROUPS.flatMap((g) => leaks[g](h.text));
    chk("X1 เจ้าของร้านอื่น: ไม่มีตัวเลขของร้านนี้", h.status < 500 && found.length === 0 && !has(h.text, cnt(N.shop), N.shop), `status ${h.status} · หลุด: ${found.join(" · ")}`);
  }

  // ── ข้อมูลประกอบ (ไม่นับคะแนน): ขอบเขตสาขา — รอคำตัดสิน ──
  const posKeys = { ...CAL, "pos.report.view": true, "pos.sale.create": true, "pos.sale.read": true };
  for (const [n, c] of Object.entries({
    "staff+pos สาขา A เท่านั้น": await actor(tid, "STAFF", posKeys, [unitA.id]),
    "manager สาขา A เท่านั้น": await actor(tid, "MANAGER", {}, [unitA.id]),
    "manager ไม่มีสาขา (unitAccess [])": await actor(tid, "MANAGER", {}, []),
  })) {
    const h = await get("/app", c);
    const seen = [ALL_SUM, A_SUM, B_SUM].filter((s) => has(h.text, baht(s), s)).map((s) => (s === ALL_SUM ? "ยอดรวมทุกสาขา" : s === A_SUM ? "ยอดสาขา A" : "ยอดสาขา B"));
    info(`${n}: status ${h.status} · ${h.html.includes("home-limited") ? "หน้าแบบจำกัด" : "หน้าเต็ม"} · ยอดขายที่ได้รับ: ${seen.join(" + ") || "ไม่มี"} · ออเดอร์ร้านค้า (สาขา B) ${has(h.text, cnt(N.shop), N.shop) ? "เห็น" : "ไม่เห็น"}`);
  }
} catch (e) {
  chk("CRASH", false, e instanceof Error ? e.message.slice(0, 400) : e);
} finally {
  const left: string[] = [];
  const d = async (n: string, f: () => Promise<unknown>) => { try { await f(); } catch { left.push(n); } };
  for (const t of [tid, tid2].filter(Boolean)) {
    const w = { where: { tenantId: t } };
    await d("tenantDashboard", () => prisma.tenantDashboard.deleteMany(w));
    await d("shopOrder", () => prisma.shopOrder.deleteMany(w));
    await d("approvalRequest", () => prisma.approvalRequest.deleteMany(w));
    await d("approvalStep", () => prisma.approvalStep.deleteMany(w));
    await d("approvalPolicy", () => prisma.approvalPolicy.deleteMany(w));
    await d("hrLeave", () => prisma.hrLeave.deleteMany(w));
    await d("hrEmployee", () => prisma.hrEmployee.deleteMany(w));
    await d("invItem", () => prisma.invItem.deleteMany(w));
    await d("customer", () => prisma.customer.deleteMany(w));
    await d("posSale", () => prisma.posSale.deleteMany(w));
    await d("appSystemUnit", () => prisma.appSystemUnit.deleteMany(w));
    await d("appSystem", () => prisma.appSystem.deleteMany(w));
    await d("businessUnit", () => prisma.businessUnit.deleteMany(w));
    await d("membership", () => prisma.membership.deleteMany(w));
  }
  await d("session", () => prisma.session.deleteMany({ where: { userId: { in: uids } } }));
  for (const t of [tid, tid2].filter(Boolean)) await d("tenant", () => prisma.tenant.delete({ where: { id: t } }));
  await d("user", () => prisma.user.deleteMany({ where: { id: { in: uids } } }));
  // นับซ้ำจากฐาน: ร้าน/ผู้ใช้/แถวของร้านต้องไม่เหลือ
  const ids = [tid, tid2].filter(Boolean);
  if (ids.length) {
    const w = { where: { tenantId: { in: ids } } };
    const rest: [string, number][] = await Promise.all([
      prisma.tenant.count({ where: { id: { in: ids } } }).then((n) => ["tenant", n] as [string, number]),
      prisma.user.count({ where: { id: { in: uids } } }).then((n) => ["user", n] as [string, number]),
      prisma.posSale.count(w).then((n) => ["posSale", n] as [string, number]),
      prisma.customer.count(w).then((n) => ["customer", n] as [string, number]),
      prisma.invItem.count(w).then((n) => ["invItem", n] as [string, number]),
      prisma.hrLeave.count(w).then((n) => ["hrLeave", n] as [string, number]),
      prisma.approvalRequest.count(w).then((n) => ["approvalRequest", n] as [string, number]),
      prisma.shopOrder.count(w).then((n) => ["shopOrder", n] as [string, number]),
      prisma.membership.count(w).then((n) => ["membership", n] as [string, number]),
    ]);
    for (const [n, c] of rest) if (c > 0) left.push(`${n}=${c}`);
  }
  chk("Z1 ไม่มีข้อมูลค้าง", left.length === 0, left.join(","));
  await prisma.$disconnect();
}
console.log(`JSON_SUMMARY ${JSON.stringify({ total: ok + bad.length, passed: ok, findings: bad })}`);
process.exit(bad.length ? 1 : 0);
