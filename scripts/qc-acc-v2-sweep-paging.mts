// QC — ตัวกวาดบัญชีทั้งแพลตฟอร์มต้องวนครบทุกสมุด (ACC step-1 · 19 พ.ย.)
// บั๊กเดิม: period-sweep.ts `take: 100` ไม่มี orderBy (และ runAccountReminders `take: 200`) → สมุดเล่มที่ 101+ ไม่เคยถูกปิดงวด/เตือน
// วิธีพิสูจน์แบบถูก: ส่งขนาดหน้าเล็ก (pageSize 2–3) แทนการสร้างสมุด 100+ เล่ม · สมุดที่เพิ่งสร้าง (id cuid ใหม่สุด = ท้ายลำดับ) ต้องถูกกวาดถึง
// ⚠️ standalone-typesafe: dynamic import + wide cast
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-sweep-paging");
const { prisma } = await import("@/lib/core/db");
const sys = await import("@/lib/modules/system/service");
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string, s: Sev = "CRITICAL") => { cks.push({ id, ok, sev: s }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${a}`}`); };

const tids: string[] = [];
try {
  const pager = (await import("@/lib/modules/account/period-sweep" as string)) as { accountBookPages: (n?: number) => AsyncGenerator<{ id: string; tenantId: string }[]> };
  const sweep = (await import("@/lib/modules/account/period-sweep" as string)) as { sweepAutoClosePeriods: (now: Date, o?: { pageSize?: number }) => Promise<number> };
  const svc = (await import("@/lib/modules/account/service" as string)) as { runAccountReminders: (now: Date, o?: unknown, s?: { pageSize?: number }) => Promise<{ systems: number }> };

  const books: string[] = [];
  for (let i = 0; i < 3; i++) {
    const t = await prisma.tenant.create({ data: { name: `QC SWEEP ${i}`, slug: `qc-sweep-${Date.now()}-${i}` } });
    tids.push(t.id);
    books.push((await sys.createSystem(t.id, "ACCOUNT", "บัญชี")).id);
  }
  const total = await prisma.appSystem.count({ where: { type: "ACCOUNT" } });

  // SP-1 ตัวแบ่งหน้า: ครบทุกเล่ม · ไม่ซ้ำ · เรียง id · หลายหน้าจริง
  const seen: string[] = [];
  let pages = 0;
  for await (const p of pager.accountBookPages(2)) { pages += 1; seen.push(...p.map((x) => x.id)); }
  const sorted = [...seen].sort();
  chk("SP-1.1", `pageSize 2 คืนสมุดครบ ${total} เล่ม ไม่ซ้ำ`, seen.length === total && new Set(seen).size === total, String(total), `${seen.length}/${new Set(seen).size}`);
  chk("SP-1.2", "เรียง id คงที่ + หลายหน้า", seen.every((v, i) => v === sorted[i]) && pages >= 2, "asc ≥2 หน้า", `${pages} หน้า`);
  chk("SP-1.3", "สมุดใหม่ 3 เล่ม (ท้ายลำดับ) อยู่ในผล", books.every((b) => seen.includes(b)), "3/3", String(books.filter((b) => seen.includes(b)).length));
  chk("SP-1.4", "pageSize ผิด (0) → ใช้ค่าปริยาย ไม่วนไม่จบ", await (async () => { let n = 0; for await (const p of pager.accountBookPages(0)) n += p.length; return n === total; })(), String(total), "?", "MAJOR");

  // SP-2 ปิดงวดอัตโนมัติวนข้ามหน้า: ทุกสมุดใหม่ถูกปิดงวดเดือนก่อน
  const now = new Date("2026-09-05T10:00:00+07:00");
  const n = await sweep.sweepAutoClosePeriods(now, { pageSize: Math.max(2, Math.ceil(total / 4)) });
  const closed = await prisma.accountPeriod.count({ where: { systemId: { in: books }, periodKey: "2026-08", status: "CLOSED" } });
  chk("SP-2.1", "sweep (หลายหน้า) ปิดงวด 2026-08 ของสมุดใหม่ครบ 3 เล่ม", closed === 3 && n >= 3, "3", `${closed} (รวม ${n})`);
  const n2 = await sweep.sweepAutoClosePeriods(now, { pageSize: 2 });
  chk("SP-2.2", "รันซ้ำ → สมุดใหม่ไม่ถูกนับซ้ำ (ปิดแล้วข้ามเงียบ)", (await prisma.appNotification.count({ where: { tenantId: { in: tids }, title: "ปิดงวดบัญชีอัตโนมัติ" } })) === 3, "noti 3", `รอบสอง ${n2}`);

  // SP-3 เตือนงานค้าง: นับระบบครบทุกเล่ม
  const r = await svc.runAccountReminders(now, undefined, { pageSize: Math.max(2, Math.ceil(total / 4)) });
  chk("SP-3.1", `runAccountReminders วนครบ ${total} เล่ม (เดิมเพดาน 200)`, r.systems === total, String(total), String(r.systems));

  // SP-4 ลิงก์ชำระเงินหมดอายุ: ระบายทีละชุดจนหมดในรอบเดียว (เดิมรอบละ 500 แล้วจบ)
  const svc2 = svc as unknown as { expirePaymentRequestsAll: (now: Date, o?: { batchSize?: number }) => Promise<number> };
  const doc = await prisma.accountDocument.create({ data: { tenantId: tids[0]!, systemId: books[0]!, docType: "INVOICE", direction: "OUT", status: "AWAITING_PAYMENT", issueDate: new Date("2026-08-01"), grandTotal: 1000, paidTotal: 0 } });
  for (let i = 0; i < 3; i++) {
    await prisma.accountPaymentRequest.create({ data: { tenantId: tids[0]!, systemId: books[0]!, documentId: doc.id, financeId: "qc-sweep", token: `qc-sweep-${Date.now()}-${i}`, amountSatang: 1000, method: "PROMPTPAY_STATIC", expiresAt: new Date("2026-08-02T00:00:00Z") } });
  }
  await svc2.expirePaymentRequestsAll(new Date("2026-08-03T00:00:00Z"), { batchSize: 1 });
  const left = await prisma.accountPaymentRequest.count({ where: { documentId: doc.id, status: "PENDING" } });
  chk("SP-4.1", "batchSize 1 → ลิงก์หมดอายุ 3 ใบถูกปิดครบในรอบเดียว", left === 0, "0 ค้าง", `${left} ค้าง`);
} catch (e) { chk("CRASH", "จบ", false, "จบ", e instanceof Error ? e.message.slice(0, 200) : String(e)); }
finally {
  const d = async (f: () => Promise<unknown>) => { try { await f(); } catch {} };
  for (const tid of tids) {
    for (const m of ["accountJournalLine", "accountJournalEntry", "accountPeriod", "accountPaymentRequest", "outboxEvent", "accountDocument", "accountContact", "accountLedger", "accountSettings", "appNotification", "outboxEvent", "appSystemUnit", "appSystem"]) await d(() => (prisma as never as Record<string, { deleteMany: (a: unknown) => Promise<unknown> }>)[m].deleteMany({ where: { tenantId: tid } }));
    await d(() => prisma.businessUnit.deleteMany({ where: { tenantId: tid } }));
    await d(() => prisma.tenant.delete({ where: { id: tid } }));
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ตัวกวาดบัญชีแบ่งหน้า =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
