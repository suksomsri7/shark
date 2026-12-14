// qc-home-sales — หน้าแรก /app ส่งตัวเลขของร้านเฉพาะผู้ดูที่ผ่านกติกาเดิมของตัวเลขนั้น (ตั๋ว HOME-SALES · ข้อสอบก่อนแก้ · รอบ 2 = มติเจ้าของ 7 ธ.ค. 2026)
//   มติ → กติกาที่มีอยู่แล้วในระบบ (ที่มาของค่าที่คาด — ดู ledger/wo-notes/home-sales-oracle.md § pass 2):
//     1 SALES    ยอดขายวันนี้ · 7 วัน · บิลวันนี้ = pos.report.view (reports.ts:28 REPORT_PERMISSION · digest.ts:282) — แคชเชียร์ที่มีแค่ pos.sale.create ไม่ได้
//     2 ขอบเขต   รวมเฉพาะสาขาที่ผู้ดูเข้าได้ (evaluate + unitId · rbac.ts:22,33 · digest.ts:71-73) · เจ้าของ / "*" / ผู้จัดการรายการสาขาว่าง = ทั้งร้าน (member/access.ts:62-66)
//     3 SHOP/APPT ออเดอร์ร้านค้ารอชำระ · นัดหมายวันนี้ = นับเฉพาะสาขาของผู้ดู (rbac.ts:69 filterAccessibleUnitIds · calendar/service.ts:70 · digest.ts:76,234) ไม่มีคีย์
//     4 MEMBER   สมาชิกใหม่ 7 วัน = member.report.view (hasMemberPerm · member/reports/page.tsx:40) — member.customer.read อย่างเดียวไม่ได้
//     5 APPROVAL คำขอรออนุมัติ = จำนวนคำขอที่ผู้ดูคนนี้ตัดสินได้ = listPending(ctx, m).length (approval/service.ts:410 · canDecideStep :238 · หน้า /app/approvals page.tsx:35)
//                ค่าที่คาดของผู้ดูแต่ละคน "เรียกฟังก์ชันนั้นจริง" ในข้อสอบ (A0 ยืนยันว่าตรงกับตัวเลขของชุดข้อมูล)
//     6 R6       เช็กลิสต์ · ตัวเลขระบบที่เปิดใช้ = เหมือนเดิมทุกคน (เทียบกับของเจ้าของ)
//     เดิม STOCK สต็อกใกล้หมด = canReadInventory · LEAVE ใบลารออนุมัติ = hr.leave.read
//   ไม่ผ่านกติกา = ตัวเลข + ชื่อการ์ด + คีย์การ์ด ไม่อยู่ใน HTML และ RSC เลย (HID) · ผ่าน = เห็น · จำกัดสาขา = เห็นเฉพาะยอดสาขาตน (ยอดทั้งร้าน/สาขาอื่นไม่หลุด)
//   CUST = บันทึก layout โดยผู้ดูที่มองไม่เห็นบางการ์ด (ยิง server action จริง แล้วอ่านแถวกลับ) — การ์ดที่มองไม่เห็นต้องยังอยู่ใน layout ที่เก็บ
//   หน้าแบบจำกัดของ hotfix ก่อนหน้า (ไม่มี calendar.event.read) เหมือนเดิม · สมาชิกร้านอื่นไม่ได้อะไรเลย · ไม่มีข้อมูลค้าง
//   บรรทัด ℹ️ = ข้อมูลประกอบ ไม่นับคะแนน (พนักงานที่รายการสาขาว่าง — มติไม่ได้ระบุ)
// ใช้ (เซิร์ฟเวอร์ต้องเปิดผ่าน qc-hf.sh ที่พอร์ต 3274 ในหน่วย iso เดียวกัน — ตัวรัน scripts/qc-home-sales-run.sh):
//   ISO_MEM=10G bash scripts/iso.sh bash scripts/qc-hf.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 bash scripts/qc-home-sales-run.sh
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
const BASE = process.env.HOME_BASE ?? "http://127.0.0.1:3274";
const url = process.env.DATABASE_URL ?? "";
// ORACLE-EDIT (HR HOME-V2 item 2 · controller) 8 Dec: also accept the HR lane wrapper scripts/qc-hr.sh (HR_QC_HOST_MARK = one of the HR lane QC branches, hr-qc-hosts.mjs) beside qc-hf.sh ◂
const { HR_QC_LANES } = (await import("./hr-qc-hosts.mjs" as string)) as { HR_QC_LANES: Record<string, string> };
const HOST_MARK = process.env.HF_QC_HOST_MARK || (Object.values(HR_QC_LANES).includes(process.env.HR_QC_HOST_MARK ?? "") ? process.env.HR_QC_HOST_MARK! : ""); // ORACLE-EDIT (HR HOME-V2 item 2) ◂
if (!HOST_MARK || !url.includes(HOST_MARK)) throw new Error("ต้องรันผ่าน scripts/qc-hf.sh หรือ scripts/qc-hr.sh เท่านั้น"); // ORACLE-EDIT (HR HOME-V2 item 2) ◂
const { prisma } = (await import("@/lib/core/db")) as unknown as { prisma: PrismaClient };
const { randomToken, sha256 } = await import("@/lib/core/hash");
const { listPending } = await import("@/lib/modules/approval/service"); // มติ 5 — ฟังก์ชันเดียวกับหน้า /app/approvals

const tag = `qc-hsales-${Date.now()}`;
// ── ตัวเลขจริงของร้าน (เลือกให้ไม่ซ้ำกันและไม่ซ้ำกับอะไรในหน้า · ทุกตัว 4 หลักขึ้นไป) ──
const A_BIG = 9_876_543, A_SMALL = 1122; // สาขา A: 1 บิลใหญ่ + 1122 บิล ๆ ละ 1 บาท = 9,988,743 สตางค์ · 1123 บิล
const B_BIG = 1_234_511, B_SMALL = 812; //  สาขา B: 1 บิลใหญ่ + 812 บิล ๆ ละ 1 บาท  = 1,315,711 สตางค์ · 813 บิล
const A_SUM = A_BIG + A_SMALL * 100, B_SUM = B_BIG + B_SMALL * 100, ALL_SUM = A_SUM + B_SUM; // 11,304,454
const A_BILLS = A_SMALL + 1, BILLS = A_SMALL + B_SMALL + 2; // 1123 · 1936
const N = { member: 1357, stock: 1468, leave: 1579 };
const SHOP_A = 1691, SHOP_B = 1135, SHOP_ALL = SHOP_A + SHOP_B; // 2826
const APPT_A = 1203, APPT_B = 1402, APPT_ALL = APPT_A + APPT_B; // 2605 (จอแสดงไม่มีจุลภาค)
// คำขออนุมัติ 4 กอง: ขั้นของเจ้าของ · ขั้นของผู้จัดการ · ขั้นที่ระบุตัวพนักงาน X · ขั้นของผู้จัดการที่ผูกสาขา B
const AP = { owner: 1411, mgr: 1523, user: 1307, mgrB: 1205 };
const AP_ALL = AP.owner + AP.mgr + AP.user + AP.mgrB; // 5446
/** ผลรวมทุกแบบของ 4 กอง — ตัวเลขใดที่ไม่ใช่ของผู้ดูเองโผล่ = หลุด */
const AP_SUMS = [...new Set(Array.from({ length: 15 }, (_, i) => Object.values(AP).reduce((s, v, j) => s + ((i + 1) & (1 << j) ? v : 0), 0)))];
{
  const all = [A_SUM, B_SUM, ALL_SUM, A_BIG, B_BIG, A_BILLS, BILLS, ...Object.values(N), SHOP_A, SHOP_B, SHOP_ALL, APPT_A, APPT_B, APPT_ALL, ...AP_SUMS];
  if (new Set(all).size !== all.length) throw new Error("ตัวเลขของชุดข้อมูลซ้ำกัน — ข้อสอบแยกไม่ออก");
}
const baht = (s: number) => (s / 100).toLocaleString("th-TH");
const cnt = (n: number) => n.toLocaleString("th-TH");
/** ตัวเลขนี้อยู่ในข้อความไหม — ทั้งรูปที่จอแสดง (มีจุลภาค) และค่าดิบใน RSC (ไม่ติดกับตัวอักษร/ตัวเลขอื่น) */
const has = (text: string, shown: string, raw: number) => {
  const esc = shown.replace(/[.,]/g, "\\$&");
  return new RegExp(`(?<![0-9,.])${esc}(?![0-9,])`).test(text) || new RegExp(`(?<![0-9A-Za-z.,_-])${raw}(?![0-9A-Za-z_-])`).test(text);
};
const hasN = (t: string, n: number) => has(t, cnt(n), n);
const hasB = (t: string, s: number) => has(t, baht(s), s);

type Scope = "all" | "A";
type Sees = { sales: Scope | null; member: boolean; stock: boolean; leave: boolean; branches: Scope };
type Group = "SALES" | "MEMBER" | "STOCK" | "LEAVE";
/** ชื่อการ์ด + คีย์การ์ดของแต่ละกลุ่ม (src/lib/dashboard/widgets.ts WIDGETS) — การ์ดที่ผู้ดูไม่มีสิทธิ์ ต้องไม่ไปถึงหน้าเลย */
const CARD: Record<Group, { keys: string[]; labels: string[] }> = {
  SALES: { keys: ["salesToday", "sales7d", "billsToday"], labels: ["ยอดขายวันนี้", "ยอดขาย 7 วัน"] }, // ป้าย "บิลวันนี้" ไม่ใช้ตรวจ — เมนูของแอปมีคำนี้อยู่แล้ว (L3 เป็นตัวคุม)
  MEMBER: { keys: ["newCustomers7d"], labels: ["สมาชิกใหม่ 7 วัน"] },
  STOCK: { keys: ["lowStockCount"], labels: ["สต็อกใกล้หมด"] },
  LEAVE: { keys: ["pendingLeaves"], labels: ["ใบลารออนุมัติ"] },
};
// ORACLE-EDIT (HR HOME-V2 item 2 · controller) 8 Dec: V2 ships the whole message catalogue to the client and its th catalogue holds «ใบลารออนุมัติ» (HR texts,
//   not the card) → for this one label judge the card itself: its text node in the HTML (>label<) or its {"label":…} prop in the RSC stream — not the bare word.
//   Every other label and every card key/value check is unchanged ◂
const CARD_ONLY_LABELS = new Set(["ใบลารออนุมัติ"]);
const cardWord = (t: string, w: string) => (CARD_ONLY_LABELS.has(w) ? new RegExp(`>\\s*${w}\\s*<|label\\\\?"\\s*:\\s*\\\\?"${w}\\\\?"`).test(t) : t.includes(w)); // ORACLE-EDIT (HR HOME-V2 item 2) ◂
const ALL_KEYS = ["salesToday", "sales7d", "billsToday", "newCustomers7d", "lowStockCount", "pendingLeaves", "pendingApprovals", "shopOrdersPending"];
const salesLeaks = (t: string, allowed: Scope | null) => {
  const sums = allowed === "all" ? [] : allowed === "A" ? [ALL_SUM, B_SUM, B_BIG] : [ALL_SUM, A_SUM, B_SUM, A_BIG, B_BIG];
  const bills = allowed === "all" ? [] : allowed === "A" ? [BILLS] : [BILLS, A_BILLS];
  return [...sums.filter((s) => hasB(t, s)).map((s) => `ยอด ${baht(s)}`), ...bills.filter((n) => hasN(t, n)).map((n) => `บิล ${n}`)];
};
const leakOf = (t: string, label: string, nums: number[]) => nums.filter((n) => hasN(t, n)).map((n) => `${label} ${n}`);
/** ตัวเลขทุกตัวของร้าน (ใช้กับหน้าแบบจำกัด / ร้านอื่น) */
const anyLeak = (t: string) => [
  ...salesLeaks(t, null),
  ...leakOf(t, "สมาชิก", [N.member]), ...leakOf(t, "สต็อก", [N.stock]), ...leakOf(t, "ใบลา", [N.leave]),
  ...leakOf(t, "คำขอ", AP_SUMS), ...leakOf(t, "ออเดอร์", [SHOP_A, SHOP_B, SHOP_ALL]), ...leakOf(t, "นัด", [APPT_A, APPT_B, APPT_ALL]),
];
const plain = (html: string) => html.replace(/<!-- -->/g, "");
/** ค่าของช่องสถิติ (นัดหมายวันนี้ · ระบบที่เปิดใช้) จาก HTML: ป้าย → ค่าในกล่องถัดไป */
const stat = (html: string, label: string) => new RegExp(`${label}</div><div[^>]*>([^<]*)</div>`).exec(plain(html))?.[1] ?? null;
/** ข้อความของการ์ดเช็กลิสต์เริ่มต้นร้าน (ตัดแท็ก) */
const checklistText = (html: string) => {
  const p = plain(html);
  const from = p.indexOf("เริ่มต้นร้านให้ครบ");
  if (from < 0) return null;
  const rest = p.slice(from);
  const end = rest.search(/ภาพรวมวันนี้|นัดหมายวันนี้/);
  return rest.slice(0, end < 0 ? 4000 : end).replace(/<[^>]*>/g, "|").replace(/\|+/g, "|");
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
type Actor = { cookie: string; userId: string; m: { role: "OWNER" | "MANAGER" | "STAFF"; unitAccess: string[]; permissions: Record<string, boolean>; userId: string } };
async function actor(tenantId: string, role: "OWNER" | "MANAGER" | "STAFF", permissions: Record<string, boolean>, unitAccess: string[] = ["*"], cookieTenant = tenantId): Promise<Actor> {
  const u = await prisma.user.create({ data: { email: `${tag}-${uids.length}@qc.invalid`, name: "QC home sales" } });
  uids.push(u.id);
  await prisma.membership.create({ data: { userId: u.id, tenantId, role, unitAccess, permissions, acceptedAt: new Date() } });
  const token = randomToken(32);
  const exp = new Date(Date.now() + 86_400_000);
  await prisma.session.create({ data: { userId: u.id, tokenHash: sha256(token), idleExpiresAt: exp, expiresAt: exp } });
  return { cookie: `shark_session=${token}; __Host-shark_session=${token}; shark_tenant=${cookieTenant}`, userId: u.id, m: { role, unitAccess, permissions, userId: u.id } };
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

// ── server action บันทึก layout (src/lib/dashboard/actions.ts saveDashboardLayoutAction) — ยิงแบบเดียวกับที่ client ยิง ──
/** id ของ action จาก manifest ของ Next (dev: .next/dev/server · build: .next/server · หรือชี้เองด้วย HOME_ACTION_MANIFEST) */
const actionIds = (): string[] => {
  const out: string[] = [];
  for (const f of [process.env.HOME_ACTION_MANIFEST, ".next/dev/server/server-reference-manifest.json", ".next/server/server-reference-manifest.json"]) {
    if (!f) continue;
    try {
      const j = JSON.parse(readFileSync(f, "utf8")) as { node?: Record<string, { exportedName?: string; filename?: string }> };
      for (const [id, v] of Object.entries(j.node ?? {})) if (v.exportedName === "saveDashboardLayoutAction" && !out.includes(id)) out.push(id);
    } catch { /* ไม่มีไฟล์ = ข้าม */ }
  }
  return out;
};
/** เรียก saveDashboardLayoutAction(keys) ด้วย session ของผู้ดู — คืน status ของ HTTP + ข้อความตอบ */
const saveLayout = async (cookie: string, keys: string[]) => {
  const ids = actionIds();
  if (ids.length === 0) return { status: 0, body: "ไม่พบ id ของ saveDashboardLayoutAction ใน server-reference-manifest" };
  let last = { status: 0, body: "" };
  for (const id of ids) {
    const r = await fetch(`${BASE}/app`, {
      method: "POST",
      headers: { cookie, "Next-Action": id, "Content-Type": "text/plain;charset=UTF-8", Accept: "text/x-component", Origin: BASE },
      body: JSON.stringify([keys]),
      redirect: "manual",
    });
    last = { status: r.status, body: await r.text() };
    if (r.status !== 404) break;
  }
  return last;
};
const storedLayout = async (): Promise<string[]> => {
  const row = await prisma.tenantDashboard.findFirst({ where: { tenantId: tid } });
  return Array.isArray(row?.widgetsJson) ? (row.widgetsJson as string[]) : [];
};
const setLayout = (keys: string[]) => prisma.tenantDashboard.updateMany({ where: { tenantId: tid }, data: { widgetsJson: keys } });

try {
  // ── ร้าน + สาขา A/B (ร้านค้า + จองคิว อย่างละ 2) + ระบบ POS/สมาชิก/คลัง/HR + ตัวเลขของทุกการ์ด ──
  tid = (await prisma.tenant.create({ data: { name: "QC home sales", slug: tag } })).id;
  const mk = (type: "POS" | "MEMBER" | "INVENTORY" | "HR", name: string) => prisma.appSystem.create({ data: { tenantId: tid, type, name } });
  const pos = await mk("POS", "QC ขาย");
  const member = await mk("MEMBER", "QC สมาชิก");
  const inv = await mk("INVENTORY", "QC คลัง");
  const hr = await mk("HR", "QC บุคคล");
  const unit = (type: "SHOP" | "BOOKING", name: string, slug: string) => prisma.businessUnit.create({ data: { tenantId: tid, type, name, slug: `${tag}-${slug}` } });
  const unitA = await unit("SHOP", "QC A", "a");
  const unitB = await unit("SHOP", "QC B", "b");
  const bkA = await unit("BOOKING", "QC จอง A", "ka");
  const bkB = await unit("BOOKING", "QC จอง B", "kb");
  await prisma.appSystemUnit.createMany({ data: [unitA, unitB].map((u) => ({ tenantId: tid, systemId: pos.id, unitId: u.id, type: "POS" as const })) });
  const BR_A = [unitA.id, bkA.id]; // "สาขา A" ของผู้ดูที่ถูกจำกัดสาขา
  const BR_AB = [unitA.id, unitB.id, bkA.id, bkB.id]; // ระบุครบทุกสาขาทีละตัว (ไม่ใช่ "*")
  const sale = (unitId: string, key: string, satang: number) => ({ tenantId: tid, unitId, systemId: pos.id, idempotencyKey: `${tag}-${key}`, status: "PAID" as const, subtotalSatang: satang, grandTotalSatang: satang });
  await prisma.posSale.createMany({ data: [sale(unitA.id, "a", A_BIG), sale(unitB.id, "b", B_BIG)] });
  await many(A_SMALL, (i) => sale(unitA.id, `a${i}`, 100), (data) => prisma.posSale.createMany({ data }));
  await many(B_SMALL, (i) => sale(unitB.id, `b${i}`, 100), (data) => prisma.posSale.createMany({ data }));
  await many(N.member, (i) => ({ tenantId: tid, memberSystemId: member.id, name: `QC ${i}` }), (data) => prisma.customer.createMany({ data }));
  await many(N.stock, (i) => ({ tenantId: tid, systemId: inv.id, sku: `${tag}-${i}`, name: `QC ${i}`, onHand: 1, reorderPoint: 5 }), (data) => prisma.invItem.createMany({ data }));
  const emp = await prisma.hrEmployee.create({ data: { tenantId: tid, systemId: hr.id, name: "QC พนักงาน", unitId: unitA.id } }); // ORACLE-EDIT (HR HOME-V2 item 4, controller ruling 8 Dec)
  const day = new Date("2026-01-05T00:00:00Z");
  await many(N.leave, () => ({ tenantId: tid, systemId: hr.id, employeeId: emp.id, fromDate: day, toDate: day }), (data) => prisma.hrLeave.createMany({ data }));
  // ออเดอร์ร้านค้ารอชำระ: สาขา A 1,691 · สาขา B 1,135
  for (const [u, n] of [[unitA, SHOP_A], [unitB, SHOP_B]] as const)
    await many(n, (i) => ({ tenantId: tid, unitId: u.id, code: `SO-${i}`, customerName: "QC", customerPhone: "0" }), (data) => prisma.shopOrder.createMany({ data }));
  // นัดหมายวันนี้ (เวลาไทย): จอง A 1,203 · จอง B 1,402 — ช่องละ 1 นาทีไม่ซ้อนกัน เริ่มเที่ยงคืนไทยของวันนี้
  const bkk = new Date(Date.now() + 7 * 3_600_000);
  const todayStart = new Date(Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), bkk.getUTCDate()) - 7 * 3_600_000);
  for (const [u, n] of [[bkA, APPT_A], [bkB, APPT_B]] as const) {
    const st = await prisma.bookingStaff.create({ data: { tenantId: tid, unitId: u.id, name: "QC ช่าง" } });
    const sv = await prisma.bookingService.create({ data: { tenantId: tid, unitId: u.id, name: "QC บริการ", durationMin: 1 } });
    await many(n, (i) => ({ tenantId: tid, unitId: u.id, staffId: st.id, serviceId: sv.id, startAt: new Date(todayStart.getTime() + i * 60_000), endAt: new Date(todayStart.getTime() + (i + 1) * 60_000), customerName: "QC", customerPhone: "0" }), (data) => prisma.appointment.createMany({ data }));
  }
  await prisma.tenantDashboard.create({ data: { tenantId: tid, widgetsJson: ALL_KEYS } });
  // ร้านอื่น (ไม่มีข้อมูล) + เจ้าของร้านนั้นที่ชี้ cookie ร้านมาที่ร้านนี้
  tid2 = (await prisma.tenant.create({ data: { name: "QC home sales 2", slug: `${tag}-x` } })).id;

  // ── ผู้ดู: ทุกคนในตารางมี calendar.event.read (ได้หน้าแรกเต็ม) ──
  const CAL = { "calendar.event.read": true };
  const none: Sees = { sales: null, member: false, stock: false, leave: false, branches: "all" };
  const full: Sees = { sales: "all", member: true, stock: true, leave: true, branches: "all" };
  const owner = await actor(tid, "OWNER", {});
  const staffX = await actor(tid, "STAFF", { ...CAL, "approval.request.decide": true });
  const viewers: { name: string; a: Actor; sees: Sees }[] = [
    { name: "owner", a: owner, sees: full },
    { name: "manager", a: await actor(tid, "MANAGER", {}), sees: full },
    { name: "staff+calendar", a: await actor(tid, "STAFF", CAL), sees: none },
    { name: "staff+unrelated", a: await actor(tid, "STAFF", { ...CAL, "crm.contact.read": true, "kanban.report.view": true, "hr.leave.request": true }), sees: none },
    { name: "staff+pos", a: await actor(tid, "STAFF", { ...CAL, "pos.report.view": true, "pos.sale.create": true, "pos.sale.read": true }), sees: { ...none, sales: "all" } },
    { name: "staff+member", a: await actor(tid, "STAFF", { ...CAL, "member.customer.read": true, "member.report.view": true }), sees: { ...none, member: true } },
    { name: "staff+inventory", a: await actor(tid, "STAFF", { ...CAL, "inventory.item.read": true }), sees: { ...none, stock: true } },
    { name: "staff+hr", a: await actor(tid, "STAFF", { ...CAL, "hr.leave.read": true, "hr.leave.decide": true }), sees: { ...none, leave: true } },
    // มติ 1: คีย์ POS ตัวเดียว
    { name: "cashier", a: await actor(tid, "STAFF", { ...CAL, "pos.sale.create": true, "pos.sale.read": true }), sees: none },
    { name: "staff+report", a: await actor(tid, "STAFF", { ...CAL, "pos.report.view": true }), sees: { ...none, sales: "all" } },
    // มติ 4: คีย์สมาชิกตัวเดียว
    { name: "staff+member-read", a: await actor(tid, "STAFF", { ...CAL, "member.customer.read": true }), sees: none },
    { name: "staff+member-report", a: await actor(tid, "STAFF", { ...CAL, "member.report.view": true }), sees: { ...none, member: true } },
    // มติ 2 + 3: จำกัดสาขา A
    { name: "staff+report@A", a: await actor(tid, "STAFF", { ...CAL, "pos.report.view": true }, BR_A), sees: { ...none, sales: "A", branches: "A" } },
    { name: "manager@A", a: await actor(tid, "MANAGER", {}, BR_A), sees: { ...full, sales: "A", branches: "A" } },
    { name: "staff+calendar@A", a: await actor(tid, "STAFF", CAL, BR_A), sees: { ...none, branches: "A" } },
    // มติ 2 + 3: "ทุกสาขา" — ผู้จัดการรายการสาขาว่าง (ผู้จัดการของ qc-home-no-calendar H1) · พนักงานที่ระบุครบทุกสาขา
    { name: "manager[]", a: await actor(tid, "MANAGER", {}, []), sees: full },
    { name: "staff+report@A+B", a: await actor(tid, "STAFF", { ...CAL, "pos.report.view": true }, BR_AB), sees: { ...none, sales: "all" } },
    // มติ 5: พนักงานที่ถูกระบุตัวเป็นผู้อนุมัติ (X) · พนักงานที่มีคีย์ตัดสินแต่ไม่มีคำขอใดรอเขา
    { name: "staff+decide-X", a: staffX, sees: none },
    { name: "staff+decide-none", a: await actor(tid, "STAFF", { ...CAL, "approval.request.decide": true }), sees: none },
  ];
  // คำขออนุมัติ 4 กอง (ผู้ยื่น = เจ้าของ) — ขั้นของเจ้าของ · ขั้นของผู้จัดการ · ขั้นที่ระบุตัว X · ขั้นของผู้จัดการ ผูกสาขา B
  const pol = async (key: string, approverRole: "OWNER" | "MANAGER", approverUserId: string | null, n: number, unitId: string | null) => {
    const p = await prisma.approvalPolicy.create({ data: { tenantId: tid, name: `QC ${key}`, entityType: `QcHomeSales_${key}` } });
    await prisma.approvalStep.create({ data: { tenantId: tid, policyId: p.id, order: 1, approverRole, approverUserId } });
    await many(n, (i) => ({ tenantId: tid, policyId: p.id, entityType: `QcHomeSales_${key}`, entityId: `${i}`, unitId, requestedById: owner.userId, idempotencyKey: `${tag}-${key}-${i}` }), (data) => prisma.approvalRequest.createMany({ data }));
  };
  await pol("owner", "OWNER", null, AP.owner, null);
  await pol("mgr", "MANAGER", null, AP.mgr, null);
  await pol("user", "OWNER", staffX.userId, AP.user, null);
  await pol("mgrB", "MANAGER", null, AP.mgrB, unitB.id);

  // ── A0: ฟังก์ชันของหน้าอนุมัติ (listPending) ให้ตัวเลขตามชุดข้อมูล — ค่าที่คาดของมติ 5 มาจากตรงนี้ ──
  const decidable = new Map<string, number>();
  for (const v of viewers) decidable.set(v.name, (await listPending({ tenantId: tid }, v.a.m)).length);
  const lp = (n: string) => decidable.get(n);
  chk(
    "A0: listPending ของหน้าอนุมัติ: เจ้าของ 5446 · ผู้จัดการ 2728 · ผู้จัดการ@A 1523 · ผู้จัดการ[] 1523 · X 1307 · พนักงานอื่น 0",
    lp("owner") === AP_ALL && lp("manager") === AP.mgr + AP.mgrB && lp("manager@A") === AP.mgr && lp("manager[]") === AP.mgr && lp("staff+decide-X") === AP.user && lp("staff+decide-none") === 0 && lp("staff+calendar") === 0 && lp("cashier") === 0,
    JSON.stringify([...decidable]),
  );

  let ownerChecklist: string | null = null;
  let ownerSystems: string | null = null;
  for (const v of viewers) {
    const h = await get("/app", v.a.cookie);
    const s = v.sees;
    const st = `status ${h.status}`;
    if (v.name === "owner") chk("CW0 owner: the LEAVE card detector (cardWord) sees the real card (positive control of the label-absent checks)", cardWord(h.text, "ใบลารออนุมัติ"), "cardWord ไม่พบการ์ดใบลาในหน้าเจ้าของ"); // ORACLE-EDIT (HR HOME-V2 item 2) ◂ // ORACLE-EDIT (HR HOME-V2 review F2, controller 8 Dec): scored, was info ◂
    chk(`P1 ${v.name}: /app 200 + หน้าแรกเต็ม (รายการตามวัน · ไม่ใช่แบบจำกัด)`, h.status === 200 && h.html.includes("รายการตามวัน") && !h.html.includes("home-limited"), st);

    // มติ 1 + 2 — ยอดขาย
    if (s.sales === "all") chk(`SALES+ ${v.name}: เห็นยอดทั้งร้าน ${baht(ALL_SUM)} + ${BILLS} บิล`, h.status === 200 && h.html.includes(`฿${baht(ALL_SUM)}`) && hasN(h.html, BILLS), `${st} · ไม่พบยอดทั้งร้านในหน้า`);
    else if (s.sales === "A") {
      const found = salesLeaks(h.text, "A");
      chk(`SALES@A ${v.name}: เห็นยอดสาขา A ${baht(A_SUM)} + ${A_BILLS} บิล · ยอดทั้งร้าน/สาขา B ไม่หลุด`, h.status === 200 && h.html.includes(`฿${baht(A_SUM)}`) && hasN(h.html, A_BILLS) && found.length === 0, `${st} · ยอด A ${h.html.includes(`฿${baht(A_SUM)}`) ? "พบ" : "ไม่พบ"} · หลุด: ${found.join(" · ") || "-"}`);
    } else {
      const found = salesLeaks(h.text, null);
      chk(`SALES- ${v.name}: ไม่มี pos.report.view → ไม่มียอดขาย/บิลใน HTML/RSC`, h.status === 200 && found.length === 0, `${st} · หลุด: ${found.join(" · ")}`);
    }
    // มติ 4 · กติกาเดิม — สมาชิก · สต็อก · ใบลา
    for (const [g, on, n] of [["MEMBER", s.member, N.member], ["STOCK", s.stock, N.stock], ["LEAVE", s.leave, N.leave]] as const) {
      if (on) chk(`${g}+ ${v.name}: ผ่านกติกา → ยังเห็นตัวเลข`, h.status === 200 && hasN(h.html, n), `${st} · ไม่พบตัวเลขในหน้า`);
      else chk(`${g}- ${v.name}: ไม่ผ่านกติกา → ไม่มีตัวเลขใน HTML/RSC`, h.status === 200 && !hasN(h.text, n), `${st} · หลุด: ${n}`);
    }
    // มติ 5 — คำขอรออนุมัติ = จำนวนที่ผู้ดูคนนี้ตัดสินได้ (listPending)
    {
      const mine = lp(v.name) ?? -1;
      const found = AP_SUMS.filter((n) => n !== mine && hasN(h.text, n));
      chk(`APPROVAL= ${v.name}: เห็นเฉพาะจำนวนที่ตัวเองตัดสินได้ (${mine}) · ตัวเลขอื่นของร้านไม่หลุด`, h.status === 200 && mine >= 0 && (mine === 0 || hasN(h.html, mine)) && found.length === 0, `${st} · ของตัวเอง ${mine === 0 || hasN(h.html, mine) ? "พบ" : "ไม่พบ"} · หลุด: ${found.join(" · ") || "-"}`);
    }
    // มติ 3 — ออเดอร์ร้านค้ารอชำระ · นัดหมายวันนี้ ตามสาขาของผู้ดู
    {
      const [mine, others] = s.branches === "all" ? [SHOP_ALL, []] : [SHOP_A, [SHOP_ALL, SHOP_B]];
      const found = others.filter((n) => hasN(h.text, n));
      chk(`SHOP${s.branches === "all" ? "+" : "@A"} ${v.name}: ออเดอร์ร้านค้ารอชำระ ${mine}${others.length ? " · ของทั้งร้าน/สาขา B ไม่หลุด" : ""}`, h.status === 200 && hasN(h.html, mine) && found.length === 0, `${st} · ของตัวเอง ${hasN(h.html, mine) ? "พบ" : "ไม่พบ"} · หลุด: ${found.join(" · ") || "-"}`);
      const [am, ao] = s.branches === "all" ? [APPT_ALL, []] : [APPT_A, [APPT_ALL, APPT_B]];
      const got = stat(h.html, "นัดหมายวันนี้");
      const afound = ao.filter((n) => hasN(h.text, n));
      chk(`APPT${s.branches === "all" ? "+" : "@A"} ${v.name}: นัดหมายวันนี้ ${am}${ao.length ? " · ของทั้งร้าน/สาขา B ไม่หลุด" : ""}`, h.status === 200 && got === String(am) && afound.length === 0, `${st} · ช่องแสดง ${got} · หลุด: ${afound.join(" · ") || "-"}`);
    }
    // การ์ดที่ไม่มีสิทธิ์: ชื่อการ์ด + คีย์การ์ด ไม่ไปถึงหน้า (HTML · RSC · props ของตัวปรับแต่ง)
    {
      const hidden = ([["SALES", s.sales === null], ["MEMBER", !s.member], ["STOCK", !s.stock], ["LEAVE", !s.leave]] as const).filter(([, off]) => off).map(([g]) => g);
      if (hidden.length > 0) {
        const found = hidden.flatMap((g) => [...CARD[g].labels, ...CARD[g].keys]).filter((w) => cardWord(h.text, w)); // ORACLE-EDIT (HR HOME-V2 item 2) ◂
        chk(`HID ${v.name}: การ์ดที่ไม่มีสิทธิ์ (${hidden.join(",")}) — ชื่อ/คีย์การ์ดไม่อยู่ใน HTML/RSC`, h.status === 200 && found.length === 0, `${st} · พบ: ${found.join(" · ")}`);
      }
    }
    // มติ 6 — เช็กลิสต์ + ตัวเลขระบบที่เปิดใช้ เหมือนของเจ้าของ
    {
      const cl = checklistText(h.html);
      const sys = stat(h.html, "ระบบที่เปิดใช้");
      if (v.name === "owner") {
        ownerChecklist = cl;
        ownerSystems = sys;
        chk("R6 owner: มีการ์ดเช็กลิสต์ (n/6 เสร็จแล้ว) + ระบบที่เปิดใช้ = 8", !!cl && /\d\|?\/\|?6\|? ?เสร็จแล้ว/.test(cl) && sys === "8", `checklist ${cl?.slice(0, 80)} · ระบบ ${sys}`);
      } else chk(`R6 ${v.name}: เช็กลิสต์ + ระบบที่เปิดใช้ เหมือนของเจ้าของ`, !!cl && cl === ownerChecklist && sys === ownerSystems, `checklist ${cl === ownerChecklist ? "ตรง" : "ต่าง"} · ระบบ ${sys} (เจ้าของ ${ownerSystems})`);
    }
  }

  // ── หน้าแบบจำกัดของ hotfix ก่อนหน้า: ไม่มี calendar.event.read (แม้มีคีย์ขาย) = การ์ดจำกัด ไม่มีตัวเลขใด ──
  for (const [n, p] of Object.entries<Record<string, boolean>>({ "staff-none": {}, "staff-pos-no-calendar": { "pos.report.view": true, "pos.sale.create": true } })) {
    const h = await get("/app", (await actor(tid, "STAFF", p)).cookie);
    const found = anyLeak(h.text);
    const words = (Object.keys(CARD) as Group[]).flatMap((g) => [...CARD[g].labels, ...CARD[g].keys]).filter((w) => cardWord(h.text, w)); // ORACLE-EDIT (HR HOME-V2 item 2) ◂
    chk(`L1 ${n}: /app 200 + การ์ดหน้าแรกแบบจำกัด`, h.status === 200 && h.html.includes("home-limited"), `status ${h.status}`);
    chk(`L2 ${n}: หน้าแบบจำกัดไม่มีตัวเลขร้าน`, h.status === 200 && found.length === 0 && !h.text.includes("ภาพรวมวันนี้"), `status ${h.status} · หลุด: ${found.join(" · ")}`);
    chk(`L3 ${n}: หน้าแบบจำกัดไม่มีชื่อ/คีย์การ์ด (ตัวคุมของ HID — คำเหล่านี้ไม่ได้มาจากเมนู)`, h.status === 200 && words.length === 0, `status ${h.status} · พบ: ${words.join(" · ")}`);
  }

  // ── สมาชิกของร้านอื่น (cookie ร้านชี้มาที่ร้านนี้) ไม่ได้ตัวเลขของร้านนี้ ──
  {
    const h = await get("/app", (await actor(tid2, "OWNER", {}, ["*"], tid)).cookie);
    const found = anyLeak(h.text);
    chk("X1: เจ้าของร้านอื่น: ไม่มีตัวเลขของร้านนี้", h.status < 500 && found.length === 0, `status ${h.status} · หลุด: ${found.join(" · ")}`);
  }

  // ── ข้อมูลประกอบ (ไม่นับคะแนน): พนักงานที่รายการสาขาว่าง — มติ 2/3 ระบุ "รายการว่างของผู้จัดการ" เท่านั้น ──
  for (const [n, p] of Object.entries<Record<string, boolean>>({ "staff+report[] (unitAccess [])": { ...CAL, "pos.report.view": true }, "staff+calendar[] (unitAccess [])": CAL })) {
    const h = await get("/app", (await actor(tid, "STAFF", p, [])).cookie);
    const seen = [[ALL_SUM, "ยอดทั้งร้าน"], [A_SUM, "ยอดสาขา A"], [B_SUM, "ยอดสาขา B"]].filter(([s]) => hasB(h.text, s as number)).map(([, l]) => l);
    info(`${n}: status ${h.status} · ยอดขายที่ได้รับ: ${seen.join(" + ") || "ไม่มี"} · ออเดอร์ร้านค้า ${[SHOP_ALL, SHOP_A, SHOP_B].filter((x) => hasN(h.text, x)).join("/") || "ไม่มี"} · นัดหมายวันนี้ ${stat(h.html, "นัดหมายวันนี้")}`);
  }

  // ── CUST: ตัวปรับแต่ง — ผู้ดูที่ปรับหน้าแรกได้ (dashboard.layout.update) แต่มองไม่เห็นการ์ดยอดขาย/สต็อก/ใบลา ──
  {
    const HIDDEN = ["salesToday", "sales7d", "billsToday", "lowStockCount", "pendingLeaves"];
    // layout ของช่วงนี้ไม่มี pendingApprovals (มติ 5 ไม่ได้บอกว่าการ์ดนี้ "ซ่อน" สำหรับผู้ที่ตัดสินได้ 0 ใบ)
    const L7 = ["salesToday", "sales7d", "billsToday", "newCustomers7d", "lowStockCount", "pendingLeaves", "shopOrdersPending"];
    await setLayout(L7);
    const k = await actor(tid, "STAFF", { ...CAL, "dashboard.layout.update": true, "member.report.view": true });
    const h = await get("/app", k.cookie);
    const hiddenWords = (["SALES", "STOCK", "LEAVE"] as Group[]).flatMap((g) => [...CARD[g].labels, ...CARD[g].keys]).filter((w) => cardWord(h.text, w)); // ORACLE-EDIT (HR HOME-V2 item 2) ◂
    const nums = [...salesLeaks(h.text, null), ...leakOf(h.text, "สต็อก", [N.stock]), ...leakOf(h.text, "ใบลา", [N.leave])];
    chk("CUST1: ผู้ปรับแต่ง (member.report.view): เห็นการ์ดของตัวเอง (สมาชิกใหม่ · ออเดอร์ร้านค้า) + ปุ่มปรับแต่ง", h.status === 200 && hasN(h.html, N.member) && hasN(h.html, SHOP_ALL) && h.html.includes("ปรับแต่ง"), `status ${h.status}`);
    chk("CUST2: ผู้ปรับแต่ง: การ์ดที่ไม่มีสิทธิ์ — ค่า + ชื่อ + คีย์ ไม่อยู่ใน HTML/RSC/props", h.status === 200 && hiddenWords.length === 0 && nums.length === 0, `status ${h.status} · พบ: ${[...hiddenWords, ...nums].join(" · ")}`);
    // บันทึก: สลับลำดับการ์ดที่ตัวเองเห็น
    const r1 = await saveLayout(k.cookie, ["shopOrdersPending", "newCustomers7d"]);
    const s1 = await storedLayout();
    chk("CUST3: ผู้ปรับแต่งบันทึก layout: action ตอบ ok", r1.status === 200 && /"status":"ok"/.test(r1.body), `http ${r1.status} · ${r1.body.slice(0, 160)}`);
    chk("CUST4: หลังบันทึก: การ์ดที่ผู้บันทึกมองไม่เห็น 5 ใบยังอยู่ใน layout ที่เก็บ", HIDDEN.every((x) => s1.includes(x)), `เก็บ ${JSON.stringify(s1)}`);
    chk("CUST5: หลังบันทึก: ลำดับที่บันทึกมีผล (ออเดอร์ร้านค้า ก่อน สมาชิกใหม่) · ไม่มีคีย์ซ้ำ/คีย์แปลก", s1.indexOf("shopOrdersPending") >= 0 && s1.indexOf("shopOrdersPending") < s1.indexOf("newCustomers7d") && new Set(s1).size === s1.length && s1.every((x) => ALL_KEYS.includes(x)), `เก็บ ${JSON.stringify(s1)}`);
    // บันทึก: เอาการ์ดที่ตัวเองเห็นออก 1 ใบ
    const r2 = await saveLayout(k.cookie, ["newCustomers7d"]);
    const s2 = await storedLayout();
    chk("CUST6: เอาการ์ดที่ตัวเองเห็นออก: ออกจริง (ออเดอร์ร้านค้าไม่อยู่ · สมาชิกใหม่อยู่)", r2.status === 200 && !s2.includes("shopOrdersPending") && s2.includes("newCustomers7d"), `http ${r2.status} · เก็บ ${JSON.stringify(s2)}`);
    chk("CUST7: เอาการ์ดออกแล้ว: การ์ดที่มองไม่เห็น 5 ใบยังอยู่", HIDDEN.every((x) => s2.includes(x)), `เก็บ ${JSON.stringify(s2)}`);
    // เจ้าของ (เห็นทุกการ์ด): บันทึกแล้วเก็บตามที่ส่งเป๊ะ — เรียงใหม่ · เอาออก
    const rev = [...ALL_KEYS].reverse();
    const r3 = await saveLayout(owner.cookie, rev);
    const s3 = await storedLayout();
    chk("CUST8: เจ้าของบันทึก 8 ใบเรียงกลับ: เก็บตามที่ส่งเป๊ะ", r3.status === 200 && JSON.stringify(s3) === JSON.stringify(rev), `http ${r3.status} · เก็บ ${JSON.stringify(s3)}`);
    const three = ["billsToday", "pendingApprovals", "salesToday"];
    const r4 = await saveLayout(owner.cookie, three);
    const s4 = await storedLayout();
    chk("CUST9: เจ้าของบันทึกเหลือ 3 ใบ: เก็บ 3 ใบนั้นเป๊ะ (การ์ดที่เอาออกไม่ถูกใส่คืน)", r4.status === 200 && JSON.stringify(s4) === JSON.stringify(three), `http ${r4.status} · เก็บ ${JSON.stringify(s4)}`);
    // ไม่มี dashboard.layout.update: บันทึกไม่ได้ · แถวไม่เปลี่ยน
    const r5 = await saveLayout(viewers.find((v) => v.name === "staff+member")!.a.cookie, ["newCustomers7d"]);
    const s5 = await storedLayout();
    chk("CUST10: ไม่มีสิทธิ์ปรับหน้าแรก: บันทึกไม่ได้ · layout ที่เก็บไม่เปลี่ยน", !/"status":"ok"/.test(r5.body) && JSON.stringify(s5) === JSON.stringify(three), `http ${r5.status} · เก็บ ${JSON.stringify(s5)}`);
    await setLayout(ALL_KEYS);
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
    await d("appointment", () => prisma.appointment.deleteMany(w));
    await d("bookingStaff", () => prisma.bookingStaff.deleteMany(w));
    await d("bookingService", () => prisma.bookingService.deleteMany(w));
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
    const c = (n: string, p: Promise<number>) => p.then((x) => [n, x] as [string, number]);
    const rest: [string, number][] = await Promise.all([
      c("tenant", prisma.tenant.count({ where: { id: { in: ids } } })),
      c("user", prisma.user.count({ where: { id: { in: uids } } })),
      c("posSale", prisma.posSale.count(w)),
      c("customer", prisma.customer.count(w)),
      c("invItem", prisma.invItem.count(w)),
      c("hrLeave", prisma.hrLeave.count(w)),
      c("approvalRequest", prisma.approvalRequest.count(w)),
      c("shopOrder", prisma.shopOrder.count(w)),
      c("appointment", prisma.appointment.count(w)),
      c("tenantDashboard", prisma.tenantDashboard.count(w)),
      c("membership", prisma.membership.count(w)),
    ]);
    for (const [n, x] of rest) if (x > 0) left.push(`${n}=${x}`);
  }
  chk("Z1: ไม่มีข้อมูลค้าง", left.length === 0, left.join(","));
  await prisma.$disconnect();
}
console.log(`JSON_SUMMARY ${JSON.stringify({ total: ok + bad.length, passed: ok, findings: bad })}`);
process.exit(bad.length ? 1 : 0);
