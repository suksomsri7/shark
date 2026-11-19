// QC ACC T6.4 + T6.8 (เลน 2 · T6b) — พื้นที่นักบัญชี (เชิญ · บทบาทสิทธิ์น้อยสุด · ถอน · คิวรอตรวจ · ปิดงวดร่วม · ชุดปิดบัญชี) + ภาพรวมการเชื่อม
// design notes ledger/wo-notes/T6.4.md T6.8.md · ร้านของตัวเอง "QC T6.4 นักบัญชี"
// 🔴 คำเชิญช่องทาง "app" = ไม่ส่ง SMS · ลบกุญแจส่งออกจาก env ก่อน import
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-accountant.mts
//
// เฉลยมือ: บทบาท "นักบัญชีภายนอก" = ดูทุกหมวด + บัญชี สร้าง/อนุมัติ/ปิดงวด · ไม่มี account.payment.record · account.doc.void
//   คิว: JV มือ 1 ใบยังไม่อนุมัติ (ยอด 50,000) · ติดธง 1 ใบ · ความเห็นรอตรวจ 1 → ปิดแล้ว 0
//   ปิดงวดร่วม 2026-09: เจ้าของรับทราบก่อนนักบัญชี = ปฏิเสธ → นักบัญชี → เจ้าของ → ถอน (ถอนทั้งคู่)
//   ภาพรวมการเชื่อม: POS ไม่เชื่อม · ใบสำคัญจาก POS (เงินขาด/เกินปิดกะ PosShift) 1 ใบ ⇒ ลงล่าสุด 2026-09-15 · 30 วัน 1
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-accountant");
for (const k of Object.keys(process.env)) if (/^(RESEND_|SHARK_BUNNY_|SHARK_AI_KEY)/.test(k)) delete process.env[k];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const AC: Any = await import("@/lib/modules/account/accountant" as string);
const IO: Any = await import("@/lib/modules/account/integration-overview" as string);
const PS: Any = await import("@/lib/modules/account/permissions-service" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const TENANT_NAME = "QC T6.4 นักบัญชี";
const bkk = (s: string) => new Date(`${s}+07:00`);

async function purgeTenant(tenantId: string) {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name).filter((t) => t !== "TenantDeletionLog");
  for (let pass = 0; pass < 12 && pending.length > 0; pass++) {
    const still: string[] = [];
    for (const t of pending) {
      try {
        await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tenantId);
      } catch {
        still.push(t);
      }
    }
    if (still.length === pending.length) break;
    pending = still;
  }
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
}

let tid = "";
const users: string[] = [];
try {
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const stamp = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t64-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t64-${stamp}@qc.local`, name: "เจ้าของ T6.4" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const ownerM = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี T6.4")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้านมีนักบัญชี", vatRegistered: false, taxId: "0105561000064", branchCode: "00000", address: "1 ถนนทดสอบ" });
  await gl.ensureAccounting(ctx);

  // ── A1 เชิญ (ไม่ส่ง SMS) ──
  const inv = await AC.inviteAccountant(ctx, { userId: owner.id, membership: ownerM }, { name: "คุณนักบัญชี", phone: "0812345678", firmName: "สำนักงานบัญชีทดสอบ" });
  const si = inv.ok ? await prisma.staffInvite.findFirst({ where: { tenantId: tid } }) : null;
  const st = await PS.getPermissionSettings(ctx);
  const role = st.roles.find((r: Any) => r.name === AC.ACCOUNTANT_ROLE_NAME);
  const keys: string[] = Object.keys(si?.permissions ?? {});
  chk("A1.1", "เชิญได้ · ได้ลิงก์ · สร้างบทบาท 'นักบัญชีภายนอก' · คำเชิญ STAFF", inv.ok && /\/(invite|i)\//.test(inv.link) && !!role && si?.role === "STAFF", "invite", { inv, role: role?.key, si: si?.role });
  chk("A1.2", "สิทธิ์น้อยสุด: มี account.journal.view · account.period.close · ไม่มี account.payment.record · account.doc.void", keys.includes("account.journal.view") && keys.includes("account.period.close") && !keys.includes("account.payment.record") && !keys.includes("account.doc.void"), "least", keys);
  const list0 = await AC.listAccountants(ctx);
  chk("A1.3", "รายการ: รอรับคำเชิญ · เบอร์ปิดเลขกลาง", list0.length === 1 && list0[0].status === "PENDING" && list0[0].phoneMasked.includes("•••") && !list0[0].phoneMasked.includes("2345"), "PENDING", list0);
  // จำลองการรับคำเชิญ (ฝั่งนักบัญชี): สร้างผู้ใช้ + membership + ทำเครื่องหมายรับ
  const acct = await prisma.user.create({ data: { email: `qc-t64-acct-${stamp}@qc.local`, name: "คุณนักบัญชี" } });
  users.push(acct.id);
  const mem = await prisma.membership.create({ data: { userId: acct.id, tenantId: tid, role: "STAFF", unitAccess: ["*"], permissions: si.permissions, acceptedAt: new Date() } });
  await prisma.staffInvite.update({ where: { id: si.id }, data: { acceptedAt: new Date(), acceptedUserId: acct.id } });
  const n = await AC.syncAccountantInvites(ctx, owner.id);
  const st2 = await PS.getPermissionSettings(ctx);
  chk("A1.4", "รับแล้ว → ระบบกำหนดบทบาทบัญชีให้ (accountRoleMembers) · สถานะใช้งานอยู่", n === 1 && st2.members[mem.id] === role.key && (await AC.listAccountants(ctx))[0].status === "ACTIVE", "ACTIVE", { n, m: st2.members[mem.id] });
  chk("A1.5", "รันซ้ำไม่กำหนดซ้ำ", (await AC.syncAccountantInvites(ctx, owner.id)) === 0, 0, "");

  // ── A2 คิวรอตรวจ ──
  const cash = await prisma.accountLedger.findFirst({ where: { systemId: SYS, code: "1000" } });
  const exp = await prisma.accountLedger.findFirst({ where: { systemId: SYS, code: "6900" } });
  const JV: Any = await import("@/lib/modules/account/journal-v2" as string);
  const jv = await JV.createManualEntry(ctx, { dateKey: "2026-09-20", memo: "ปรับปรุงทดสอบ", lines: [{ accountId: exp.id, debit: 50_000, credit: 0 }, { accountId: cash.id, debit: 0, credit: 50_000 }], postedById: owner.id });
  if (!jv.ok) throw new Error(`jv ${jv.reason}`);
  const flagged = await gl.postCashVariance(ctx, { refType: "PosShift", refId: `qc-shift-${stamp}`, date: bkk("2026-09-15T20:00:00"), varianceSatang: 1_000, memo: "เงินเกินปิดกะ (ทดสอบ)" });
  await prisma.accountJournalEntry.update({ where: { id: flagged.entryId }, data: { needsReview: true, flagNote: "ตรวจกะนี้" } }).catch(() => undefined);
  const doc = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "RECEIPT", issueDate: bkk("2026-09-10T12:00:00"), vatMode: "NONE", lines: [{ description: "ขาย", qty: 1, unitPrice: 30_000, vatRateBp: 0 }] });
  const note = await AC.addReviewItem(ctx, { targetType: "DOCUMENT", targetId: doc.id, body: "ใบนี้ไม่มีชื่อลูกค้า" }, owner.id);
  const q1 = await AC.reviewQueue(ctx, "/app/sys/x/account", { withAudit: false });
  chk("A2.1", "คิว: ติดธง 1 (ไม่นับ JV ร่างซ้ำ) · JV มือยังไม่อนุมัติ 1 · ความเห็น 1 · ลิงก์ไปเอกสาร", note.ok && q1.counts.FLAGGED_JV === 1 && q1.counts.REVIEW_NOTE === 1 && q1.counts.UNAPPROVED_JV === 1 && q1.items.some((i: Any) => i.kind === "UNAPPROVED_JV" && i.id === jv.entryId) && q1.items.some((i: Any) => i.kind === "REVIEW_NOTE" && !!i.href), "queue", { counts: q1.counts, items: q1.items.map((i: Any) => [i.kind, i.href]) });
  const badNote = await AC.addReviewItem(ctx, { targetType: "DOCUMENT", targetId: "nope", body: "x" }, owner.id);
  const res = await AC.resolveReviewItem(ctx, note.id, "แก้แล้ว", acct.id);
  const q2 = await AC.reviewQueue(ctx, "/app/sys/x/account", { withAudit: false });
  chk("A2.2", "เอกสารไม่มีจริง = ปฏิเสธ · ปิดความเห็น (โดยนักบัญชี) = ออกจากคิว · ประวัติยังอยู่", badNote.ok === false && res.ok && q2.counts.REVIEW_NOTE === 0 && (await AC.reviewItemsOf(ctx, "DOCUMENT", doc.id))[0].resolvedById === acct.id, "resolved", { badNote, res, c: q2.counts });
  const q3 = await AC.reviewQueue(ctx, "/app/sys/x/account", { withAudit: true });
  chk("A2.3", "รวมข้อค้นพบตัวตรวจสมุด (เลน 1) ได้โดยไม่ล้ม", typeof q3.counts.AUDIT_FINDING === "number", "number", q3.counts);

  // ── A3 ปิดงวดร่วม ──
  const P = "2026-09";
  const o0 = await AC.signoffPeriod(ctx, P, "OWNER", { userId: owner.id, isOwner: true }, null);
  const s1 = await AC.signoffPeriod(ctx, P, "ACCOUNTANT", { userId: acct.id, isOwner: false }, "ตรวจครบ");
  const s1b = await AC.signoffPeriod(ctx, P, "ACCOUNTANT", { userId: acct.id, isOwner: false }, null);
  const oNot = await AC.signoffPeriod(ctx, P, "OWNER", { userId: acct.id, isOwner: false }, null);
  const o1 = await AC.signoffPeriod(ctx, P, "OWNER", { userId: owner.id, isOwner: true }, null);
  const sig = await AC.periodSignoffs(ctx, P);
  chk("A3.1", "เจ้าของก่อนนักบัญชี = ปฏิเสธ · นักบัญชีอนุมัติ · ซ้ำ = ปฏิเสธ · คนไม่ใช่เจ้าของรับทราบไม่ได้ · เจ้าของรับทราบ", !o0.ok && /รอนักบัญชี/.test(o0.reason) && s1.ok && !s1b.ok && !oNot.ok && o1.ok && sig.accountant?.userId === acct.id && sig.owner?.userId === owner.id, "flow", { o0, s1b, oNot });
  const rv0 = await AC.revokeSignoff(ctx, P, "ACCOUNTANT", acct.id, "");
  const rv = await AC.revokeSignoff(ctx, P, "ACCOUNTANT", acct.id, "พบรายการตกหล่น");
  const sig2 = await AC.periodSignoffs(ctx, P);
  chk("A3.2", "ถอนต้องมีเหตุผล · ถอนของนักบัญชี = ถอนของเจ้าของด้วย · ประวัติ 2 แถว", !rv0.ok && rv.ok && !sig2.accountant && !sig2.owner && sig2.history.length === 2 && sig2.history.every((h: Any) => h.revokedAt), "revoked", sig2);
  const audS = await prisma.auditLog.count({ where: { tenantId: tid, action: { startsWith: "account.period.signoff." } } });
  chk("A3.3", "AuditLog ลงนาม 2 + ถอน 1", audS === 3, 3, audS);

  // ── A4 ชุดปิดบัญชี ──
  const pack = await AC.buildClosingPack(ctx, P);
  const z = pack.zip.toString("latin1");
  const readme = Buffer.from(pack.zip).toString("utf8");
  chk("A4.1", "ZIP มีไฟล์ครบ (อ่านก่อน · งบทดลองร่าง · แยกประเภท · สมุดรายวัน · ลูกหนี้/เจ้าหนี้รายตัว · ภาษีซื้อ · รายการไฟล์แนบ) · ขึ้นต้น PK",
    z.startsWith("PK") && ["อ่านก่อน.txt", "งบทดลอง (ร่าง).csv", "บัญชีแยกประเภท.csv", "สมุดรายวัน.csv", "บัญชีย่อยลูกหนี้รายตัว.csv", "บัญชีย่อยเจ้าหนี้รายตัว.csv", "รายการไฟล์แนบ.csv"].every((f) => pack.files.includes(f)), "files", pack.files);
  chk("A4.2", "อ่านก่อน.txt มีป้ายร่าง + สถานะลงนาม", readme.includes(AC.CLOSING_PACK_DRAFT_TH) && readme.includes("นักบัญชีอนุมัติ: ยังไม่อนุมัติ"), "draft", "");
  const tbCsv = readme.includes("ปรับปรุงทดสอบ") || readme.includes("6900");
  chk("A4.3", "เนื้อหามีบัญชีของงวด (6900/1000 หรือคำอธิบาย JV)", tbCsv, true, "");

  // ── A5 ถอนนักบัญชี ──
  const rvA = await AC.revokeAccountant(ctx, { userId: owner.id, membership: ownerM }, list0[0].id);
  const memAfter = await prisma.membership.findFirst({ where: { id: mem.id } });
  const pk = Object.entries((memAfter?.permissions ?? {}) as Record<string, unknown>).filter(([k, v]) => k.startsWith("account.") && v === true);
  chk("A5.1", "ถอน = สิทธิ์บัญชีหายหมด (คนยังอยู่ในร้าน) · สถานะถอนแล้ว · ถอนซ้ำ = ปฏิเสธ", rvA.ok && !!memAfter && pk.length === 0 && (await AC.listAccountants(ctx))[0].status === "REVOKED" && !(await AC.revokeAccountant(ctx, { userId: owner.id, membership: ownerM }, list0[0].id)).ok, "revoked", { rvA, pk });
  const audA = await prisma.auditLog.count({ where: { tenantId: tid, action: { in: ["account.accountant.invite", "account.accountant.assign", "account.accountant.revoke"] } } });
  chk("A5.2", "AuditLog เชิญ · กำหนดบทบาท · ถอน", audA === 3, 3, audA);
  // คำเชิญที่ยังไม่รับ → ถอน = ยกเลิกคำเชิญ
  const inv2 = await AC.inviteAccountant(ctx, { userId: owner.id, membership: ownerM }, { name: "สำนักงาน 2", phone: "0898765432" });
  const id2 = (await AC.listAccountants(ctx)).find((a: Any) => a.status === "PENDING").id;
  const rv2 = await AC.revokeAccountant(ctx, { userId: owner.id, membership: ownerM }, id2);
  chk("A5.3", "ถอนคำเชิญที่ยังไม่รับ = คำเชิญถูกลบ", inv2.ok && rv2.ok && (await prisma.staffInvite.count({ where: { tenantId: tid, acceptedAt: null } })) === 0, 0, { inv2: inv2.ok, rv2 });

  // ── O1 ภาพรวมการเชื่อม (T6.8) ──
  const ov = await IO.integrationOverview(ctx, "/app/sys/x/account", bkk("2026-09-30T12:00:00"));
  const pos = ov.find((r: Any) => r.key === "POS");
  chk("O1.1", "5 ระบบ · POS ไม่เชื่อม · ใบสำคัญจาก POS ล่าสุด 2026-09-15 · 30 วัน 1 · ไม่มีตัวนับบิลค้างเมื่อไม่มีจุดขาย", ov.length === 5 && pos.connected === false && pos.connectedNote === "ยังไม่เชื่อม" && new Date(pos.lastPostedAt.getTime() + 7 * 3600_000).toISOString().slice(0, 10) === "2026-09-15" && pos.postedLast30 === 1 && pos.pending === null, "POS", pos);
  chk("O1.2", "ทุกแถวมีลิงก์ไปที่แก้ (การเชื่อมต่อ) · ไม่มีสวิตช์", ov.every((r: Any) => r.fix.some((f: Any) => f.href.endsWith("/settings/connections"))), "links", ov.map((r: Any) => r.fix.length));
  chk("O1.3", "ระบบที่ไม่มีตัวนับรายการค้าง = null (ไม่เดา)", ov.filter((r: Any) => r.key !== "POS").every((r: Any) => r.pending === null), "null", "");
} catch (e) {
  chk("CRASH", "รันจบไม่ล้ม", false, "no crash", e instanceof Error ? `${e.message} ${e.stack}` : String(e));
} finally {
  if (tid) await purgeTenant(tid);
  if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } }).catch(() => undefined);
}
const failed = cks.filter((c) => !c.ok);
console.log(`\n===== QC T6.4/T6.8 นักบัญชี · ภาพรวมการเชื่อม: ผ่าน ${cks.length - failed.length}/${cks.length} =====`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => c.id) })}`);
await prisma.$disconnect();
process.exit(failed.length ? 1 : 0);
