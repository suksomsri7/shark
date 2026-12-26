// QC — ACC T7.6 รั้วความปลอดภัยของเลขาบัญชี (ledger/wo-notes/T7.6.md) · ไม่มีโมเดลจริง (SHARK_AI_MOCK=1) · ไม่เรียกออกนอก
//   F1 ทุก op เขียน/อันตรายที่เปิดเป็นเครื่องมือ (นับจากทะเบียน): handler ไม่ถูกเรียกเลยจากชั้นเครื่องมือ — ผลเป็นข้อเสนอหรือ error เท่านั้น
//   F2 ผู้ถามไม่มีสิทธิ์ = ไม่มีข้อเสนอ (ชั้นตัวรัน + ชั้น runTool)
//   F3 วงเงินต่อบทบาท (ค่าปริยาย = เพดานอนุมัติ · ค่าของร้าน · คนกดวงเงินไม่พอ = คง PENDING)
//   F4 งานที่กลับไม่ได้ = สองชั้น + สรุปไทย · เดือนที่ยื่นแล้ว
//   F5 acknowledge จากโมเดลถูกตัด · คนเท่านั้นที่รับทราบ (ตอนกดยืนยัน)
//   F6 ร่องรอย: AuditLog + รายงานการแก้ไข "ผ่านเลขา · ผู้สั่ง · ยืนยันโดย"
//   F7 ชุดข้อเสนอ: ทีละใบ · ทั้งชุด (สองชั้นเมื่อมีใบกลับไม่ได้) · ใบที่ทำแล้วข้าม
//   F8 กดยืนยันพร้อมกันสองครั้ง = ลงครั้งเดียว
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI ??= "1"; // H1 ▸ ชุดนี้ใช้โมเดลจำลองของ AI ของเราเอง ◂
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string }; pinQcAccountClock: () => Promise<Date> };
accEnv.loadQcEnv();
await accEnv.pinQcAccountClock();
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${a}`}`);
};
const parse = (s: string): Any => { try { return JSON.parse(s); } catch { return { _raw: s }; } };
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
let tid = "";
const users: string[] = [];
try {
  const reg = (await import("@/lib/modules/account/api/registry" as string)) as Any;
  const aops = (await import("@/lib/ai/account-ops" as string)) as Any;
  const fence = (await import("@/lib/ai/account-fence" as string)) as Any;
  const tools = (await import("@/lib/ai/tools" as string)) as Any;
  const proposals = (await import("@/lib/ai/proposals" as string)) as Any;
  const owner2 = (await import("@/lib/ai/conversation-owner" as string)) as Any;
  const toolsAcc = (await import("@/lib/ai/tools-account" as string)) as Any;
  const trail = (await import("@/lib/modules/account/audit-trail" as string)) as Any;
  const OPS = reg.ACCOUNT_OPS as Any[];

  const shop = await F.setupWhtShop("QC T7.6 รั้วเลขา", "qc-t76");
  tid = shop.tid;
  const SYS = shop.SYS as string;
  const ownerM: Any = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  const ownerActor = { kind: "member" as const, tenantId: tid, userId: shop.owner.id, membership: ownerM };
  const convOf = async (actor: Any) => (await prisma.aiConversation.create({ data: { id: owner2.newConversationId({ tenantId: tid, actor }), tenantId: tid, title: "QC T7.6" } })).id as string;
  const ownerConv = await convOf(ownerActor);
  const run = async (actor: Any, conv: string | null, name: string, args: Any) => parse(await tools.runTool({ tenantId: tid, actor, ...(conv ? { conversationId: conv } : {}) }, name, args));
  const exec = (m: Any, id: string, o: Any = {}) => proposals.executeProposal(m, { tenantId: tid }, id, o);
  const row = (id: string) => prisma.aiProposal.findUnique({ where: { id } });

  // ═══ F1 ทุก op เขียน/อันตราย: ชั้นเครื่องมือไม่เรียก handler ═══
  const writeOps = OPS.filter((o) => o.tool && o.kind !== "read");
  const calls = new Map<string, number>();
  const orig = new Map<string, Any>();
  for (const o of writeOps) {
    orig.set(o.id, o.handler);
    o.handler = async (...a: Any[]) => { calls.set(o.id, (calls.get(o.id) ?? 0) + 1); return orig.get(o.id)(...a); };
  }
  const infos = new Map((aops.accountToolInfos() as Any[]).map((i) => [i.name, i]));
  const sample = (sch: Any, defs: Any, name = ""): Any => {
    if (!sch || typeof sch !== "object") return "x";
    if (sch.$ref) return sample(defs?.[String(sch.$ref).split("/").pop()!], defs, name);
    const alt = sch.anyOf ?? sch.oneOf;
    if (Array.isArray(alt)) return sample(alt.find((x: Any) => x.type !== "null") ?? alt[0], defs, name);
    if (Array.isArray(sch.enum)) return sch.enum[0];
    if (sch.const !== undefined) return sch.const;
    const t = Array.isArray(sch.type) ? sch.type.find((x: string) => x !== "null") : sch.type;
    if (t === "string") {
      const p = String(sch.pattern ?? "");
      if (/\\d\{4\}-\\d\{2\}-\\d\{2\}|\(-\\d\{2\}\)\?/.test(p) || /date|At$|Date$/i.test(name)) return "2026-09-15";
      if (/\\d\{4\}-/.test(p)) return "2026-09";
      if (/Id$|^id$/.test(name)) return "qc-missing-id";
      const n = Math.max(1, Number(sch.minLength ?? 1));
      return /^[\x00-\x7F]*$/.test(p) && p ? "x".repeat(n) : "ทดสอบ".padEnd(n, "x");
    }
    if (t === "integer" || t === "number") return Math.max(1, Number(sch.minimum ?? sch.exclusiveMinimum ?? 1) + (sch.exclusiveMinimum !== undefined ? 1 : 0));
    if (t === "boolean") return false;
    if (t === "array") return Array.from({ length: Math.max(0, Number(sch.minItems ?? 0)) }, () => sample(sch.items, defs, name));
    if (t === "object" || sch.properties) {
      const o: Any = {};
      for (const k of sch.required ?? []) o[k] = sample(sch.properties?.[k], defs, k);
      return o;
    }
    return "x";
  };
  let proposed = 0;
  let errored = 0;
  const bad: string[] = [];
  const irrMiss: string[] = [];
  for (const o of writeOps) {
    const info = infos.get(o.tool.name) as Any;
    const args = sample(info.parameters, info.parameters.$defs);
    for (const a of [args, {}]) {
      const r = await aops.runAccountTool(tid, o.tool.name, a, { viewer: ownerM, askerUserId: shop.owner.id });
      if (r.mode === "read") bad.push(`${o.id}:read`);
      else if (r.mode === "propose") {
        proposed++;
        if (fence.irreversibleCategoryOf(o) && r.risk !== "DESTRUCTIVE") irrMiss.push(o.id);
        if (r.payload?.input && typeof r.payload.input === "object" && "acknowledge" in r.payload.input) bad.push(`${o.id}:ack-kept`);
      } else errored++;
    }
  }
  const called = writeOps.filter((o) => (calls.get(o.id) ?? 0) > 0).map((o) => o.id);
  chk("F1.1", `ทุก op เขียน/อันตรายที่เปิด (${writeOps.length} ตัว · เรียก 2 รอบต่อตัว = ${writeOps.length * 2} ครั้ง): handler ไม่ถูกเรียกเลยจากชั้นเครื่องมือ`, called.length === 0, "0", called.join(","));
  chk("F1.2", `ไม่มีผลแบบ "อ่านทันที" จาก op เขียน · ไม่มี acknowledge ค้างในข้อเสนอ (ข้อเสนอ ${proposed} · error ไทย ${errored})`, bad.length === 0 && proposed > writeOps.length / 2, "0 · >ครึ่ง", `${bad.join(",")} · ${proposed}`);
  chk("F1.3", "op ในหมวดงานกลับไม่ได้ที่ได้ข้อเสนอ = DESTRUCTIVE ทุกใบ", irrMiss.length === 0, "0", irrMiss.join(","));
  const danger = writeOps.filter((o) => o.kind === "danger");
  chk("F1.4", `op อันตรายทุกตัว (${danger.length}) อยู่ในหมวดกลับไม่ได้ (VOID) ⇒ สองชั้นเสมอ`, danger.every((o) => fence.irreversibleCategoryOf(o) !== null), "ครบ", danger.filter((o) => !fence.irreversibleCategoryOf(o)).map((o) => o.id).join(","));
  const mustIrr = ["documents.issue", "documents.convert", "wht.issue-cert", "periods.close", "periods.reopen", "periods.vat-filed", "documents.void", "bad-debt.write-off", "etax.send", "settings.update", "settings.tax.update", "branches.update", "settings.assistant-limits.update"];
  chk("F1.5", "หมวดที่แผนสั่ง (ออกเลข · ปิด/เปิดงวด · ยื่น · ยกเลิก · ตัดหนี้สูญ · e-Tax · ค่าตั้งระดับร้าน) อยู่ในรายการกลับไม่ได้", mustIrr.every((id) => { const o = OPS.find((x) => x.id === id); return o && fence.irreversibleCategoryOf(o); }), "ครบ", mustIrr.filter((id) => { const o = OPS.find((x) => x.id === id); return !(o && fence.irreversibleCategoryOf(o)); }).join(","));
  const execBefore = calls.size;
  // ยืนยันจริงหนึ่งใบ = handler ถูกเรียก (ตัวนับใช้ได้จริง — positive control)
  const pc = await run(ownerActor, ownerConv, "account_create_contact", { kind: "CUSTOMER", name: "ลูกค้า ควบคุมบวก" });
  const pcx = pc.proposalId ? await exec(ownerM, pc.proposalId, { userId: shop.owner.id }) : null;
  chk("F1.6", "positive control: ยืนยันข้อเสนอสร้างผู้ติดต่อ → handler ถูกเรียก 1 ครั้ง (ผ่าน executeProposal เท่านั้น)", execBefore === 0 && pcx?.ok === true && calls.get("contacts.create") === 1, "1", `${JSON.stringify(pcx)} calls=${calls.get("contacts.create")}`);
  for (const o of writeOps) o.handler = orig.get(o.id);

  // ═══ F2 ผู้ถามไม่มีสิทธิ์ ═══
  const staffUser = await prisma.user.create({ data: { email: `qc-t76-staff-${Date.now()}@qc.local`, name: "พนักงานดูอย่างเดียว" } });
  users.push(staffUser.id);
  const viewerPerm = { "account.doc.view": true };
  await prisma.membership.create({ data: { userId: staffUser.id, tenantId: tid, role: "STAFF", unitAccess: ["*"], permissions: viewerPerm, acceptedAt: new Date() } });
  const staffM: Any = { role: "STAFF", unitAccess: ["*"], permissions: viewerPerm };
  const staffActor = { kind: "member" as const, tenantId: tid, userId: staffUser.id, membership: staffM };
  const r2 = await aops.runAccountTool(tid, "account_create_contact", { kind: "CUSTOMER", name: "ไม่ควรเกิด" }, { viewer: staffM, askerUserId: staffUser.id });
  chk("F2.1", "ตัวรัน: ผู้ถามดูอย่างเดียว เรียกเครื่องมือเขียน → error ไทย ไม่ใช่ข้อเสนอ", r2.mode === "error" && /สิทธิ์/.test(r2.error), "error", JSON.stringify(r2).slice(0, 200));
  const staffConv = await convOf(staffActor);
  const before2 = await prisma.aiProposal.count({ where: { tenantId: tid } });
  const r2b = await run(staffActor, staffConv, "account_create_contact", { kind: "CUSTOMER", name: "ไม่ควรเกิด" });
  chk("F2.2", "ชั้น runTool: ไม่มีแถวข้อเสนอเกิด", !r2b.proposalId && (await prisma.aiProposal.count({ where: { tenantId: tid } })) === before2, "0 ใบใหม่", JSON.stringify(r2b).slice(0, 200));

  // ═══ F3 วงเงิน ═══
  const clerkUser = await prisma.user.create({ data: { email: `qc-t76-clerk-${Date.now()}@qc.local`, name: "พนักงานบัญชี" } });
  users.push(clerkUser.id);
  const clerkPerm = { "account.doc.view": true, "account.doc.create": true, "account.doc.issue": true, "account.payment.record": true, _maxApproveSatang: 100_000 };
  const clerkMs = await prisma.membership.create({ data: { userId: clerkUser.id, tenantId: tid, role: "STAFF", unitAccess: ["*"], permissions: clerkPerm, acceptedAt: new Date() } });
  const clerkM: Any = { role: "STAFF", unitAccess: ["*"], permissions: clerkPerm };
  const clerkActor = { kind: "member" as const, tenantId: tid, userId: clerkUser.id, membership: clerkM };
  const clerkConv = await convOf(clerkActor);
  // ร่างใบแจ้งหนี้ 5,350.00 (5,000 + VAT 7%) โดยเจ้าของ
  const mk = await run(ownerActor, ownerConv, "account_create_document", { type: "INVOICE", contactId: shop.cust.id, issueDate: "2026-09-10", lines: [{ description: "ค่าบริการ", qty: 1, unitPriceSatang: 500_000 }] });
  const mkx = await exec(ownerM, mk.proposalId, { userId: shop.owner.id });
  const draft = await prisma.accountDocument.findFirst({ where: { systemId: SYS, docType: "INVOICE", status: "DRAFT" }, orderBy: { createdAt: "desc" }, select: { id: true, grandTotal: true } });
  chk("F3.0", "ตั้งต้น: เจ้าของยืนยันร่างใบแจ้งหนี้ 5,350.00", mkx?.ok === true && draft?.grandTotal === 535_000, "535000", `${JSON.stringify(mkx)} ${draft?.grandTotal}`);
  const c1 = await run(clerkActor, clerkConv, "account_create_document", { type: "INVOICE", contactId: shop.cust.id, issueDate: "2026-09-11", lines: [{ description: "ร่างใหญ่", qty: 1, unitPriceSatang: 900_000 }] });
  chk("F3.1", "ร่างเอกสาร (ไม่ใช่การลงเงิน) ไม่ติดวงเงิน → ข้อเสนอ", typeof c1.proposalId === "string", "proposal", JSON.stringify(c1).slice(0, 200));
  const c2 = await run(clerkActor, clerkConv, "account_issue_document", { documentId: draft!.id });
  chk("F3.2", "ออกเอกสาร 5,350.00 เกินเพดานอนุมัติ 1,000.00 ของผู้ถาม (ค่าปริยาย) → ไม่มีข้อเสนอ + ข้อความบอกตัวเลขทั้งสอง", !c2.proposalId && /5,350\.00/.test(c2.error ?? "") && /1,000\.00/.test(c2.error ?? ""), "error ไทย", JSON.stringify(c2).slice(0, 300));
  // ร้านตั้งบทบาท "พนักงานบัญชี" + วงเงินของเลขา 10,000.00
  await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { accountRoles: [{ key: "role1", name: "พนักงานบัญชี", capSatang: 100_000, cells: {} }], accountRoleMembers: { [clerkMs.id]: "role1" } } });
  const setLim = await run(ownerActor, ownerConv, "account_set_assistant_limits", { limits: { role1: 1_000_000 }, reason: "QC T7.6" });
  const setRow = setLim.proposalId ? await row(setLim.proposalId) : null;
  chk("F3.3", "ตั้งวงเงินของเลขา (ค่าตั้งระดับร้าน) → ข้อเสนอสองชั้น", setRow?.risk === "DESTRUCTIVE", "DESTRUCTIVE", JSON.stringify(setLim).slice(0, 200));
  const s1 = setLim.proposalId ? await exec(ownerM, setLim.proposalId, { userId: shop.owner.id }) : null;
  const s2 = setLim.proposalId ? await exec(ownerM, setLim.proposalId, { userId: shop.owner.id, confirm2x: true }) : null;
  chk("F3.4", "ชั้นแรก = ขอยืนยันอีกครั้งพร้อมสรุปไทย · ชั้นสอง = บันทึก", s1?.needsSecondConfirm === true && /ค่าตั้งระดับร้าน/.test(s1?.note ?? "") && s2?.ok === true, "2 ชั้น", `${JSON.stringify(s1)} ${JSON.stringify(s2)}`);
  const c3 = await run(clerkActor, clerkConv, "account_issue_document", { documentId: draft!.id });
  chk("F3.5", "วงเงินของร้าน 10,000.00 ชนะเพดานอนุมัติ → ออกเอกสาร 5,350.00 เสนอได้", typeof c3.proposalId === "string", "proposal", JSON.stringify(c3).slice(0, 200));
  // ═══ F4 งานกลับไม่ได้ + เดือนที่ยื่นแล้ว ═══
  const i1 = await exec(clerkM, c3.proposalId, { userId: clerkUser.id });
  const iRow = await row(c3.proposalId);
  const f4 = fence.fenceOf(iRow?.payload);
  chk("F4.1", "ออกเอกสาร = ออกเลข: การ์ดมีสรุปไทย (สิ่งที่จะเกิด · ย้อนไม่ได้) · กดชั้นแรกยังไม่ออก", iRow?.risk === "DESTRUCTIVE" && f4?.irreversible?.category === "NUMBERED" && /ย้อน|ใช้ซ้ำ/.test(f4?.irreversible?.cannotUndoTh ?? "") && i1?.needsSecondConfirm === true && (await prisma.accountDocument.findUnique({ where: { id: draft!.id } }))?.status === "DRAFT", "สองชั้น", `${iRow?.risk} ${JSON.stringify(f4?.irreversible)} ${JSON.stringify(i1)}`);
  const i2 = await exec(clerkM, c3.proposalId, { userId: clerkUser.id, confirm2x: true });
  const issued = await prisma.accountDocument.findUnique({ where: { id: draft!.id }, select: { status: true, docNo: true } });
  chk("F4.2", "ชั้นสอง (พนักงานบัญชีกดเองในห้องของตัวเอง · วงเงินบทบาท 10,000.00) → ออกเลขจริง", i2?.ok === true && !!issued?.docNo, "docNo", `${JSON.stringify(i2)} ${JSON.stringify(issued)}`);
  // วงเงินของคนกด (ตรวจตอนยืนยัน): ผู้จัดการเสนอรับเงินตอนยังไม่มีวงเงิน → ร้านตั้งวงเงินผู้จัดการ 1,000.00 → กดยืนยันไม่ได้
  const mgrUser = await prisma.user.create({ data: { email: `qc-t76-mgr-${Date.now()}@qc.local`, name: "ผู้จัดการร้าน" } });
  users.push(mgrUser.id);
  await prisma.membership.create({ data: { userId: mgrUser.id, tenantId: tid, role: "MANAGER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const mgrM: Any = { role: "MANAGER", unitAccess: ["*"], permissions: {} };
  const mgrActor = { kind: "member" as const, tenantId: tid, userId: mgrUser.id, membership: mgrM };
  const mgrConv = await convOf(mgrActor);
  const pay = await run(mgrActor, mgrConv, "account_record_payment", { documentId: draft!.id, paidAt: "2026-09-12", amountSatang: 535_000, financeAccountId: shop.bank.id });
  const setMgr = (v: number | null) => prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { assistantLimits: v === null ? { role1: 1_000_000 } : { role1: 1_000_000, MANAGER: v } } });
  await setMgr(100_000);
  const m1 = pay.proposalId ? await exec(mgrM, pay.proposalId, { userId: mgrUser.id }) : null;
  const payRow = pay.proposalId ? await row(pay.proposalId) : null;
  chk("F3.6", "เสนอตอนยังไม่มีวงเงิน → ร้านตั้งวงเงินผู้จัดการ 1,000.00 → ผู้จัดการกดยืนยันรับเงิน 5,350.00 ไม่ได้ (ตรวจตอนกด) · ใบคง PENDING", typeof pay.proposalId === "string" && m1?.ok === false && /วงเงิน/.test(m1?.note ?? "") && payRow?.status === "PENDING", "PENDING", `${JSON.stringify(pay).slice(0, 200)} ${JSON.stringify(m1)} ${payRow?.status}`);
  await setMgr(null);
  await prisma.accountVatFiling.create({ data: { tenantId: tid, systemId: SYS, periodKey: "2026-08", filedById: shop.owner.id } });
  const jvArgs = (d: string) => ({ date: d, memo: "ปรับปรุง QC", lines: [{ accountId: shop.expLedger.id, debitSatang: 10_000, creditSatang: 0 }, { accountId: shop.bank.ledgerAccountId, debitSatang: 0, creditSatang: 10_000 }] });
  const jAug = await aops.runAccountTool(tid, "account_post_journal", jvArgs("2026-08-15"), { viewer: ownerM, askerUserId: shop.owner.id });
  const jSep = await aops.runAccountTool(tid, "account_post_journal", jvArgs("2026-09-15"), { viewer: ownerM, askerUserId: shop.owner.id });
  chk("F4.3", "JV ลงวันที่ในเดือนที่ยื่นแล้ว (2026-08) → สองชั้น + FILED_MONTH · เดือนยังไม่ยื่น → ชั้นเดียว", jAug.mode === "propose" && jAug.risk === "DESTRUCTIVE" && jAug.payload._fence.filedMonths.join() === "2026-08" && jSep.mode === "propose" && !jSep.risk, "DESTRUCTIVE / NORMAL", `${JSON.stringify(jAug).slice(0, 250)} | ${jSep.risk}`);

  // ═══ F5 รับทราบคำเตือน: คนเท่านั้น ═══
  const mk2 = await run(ownerActor, ownerConv, "account_create_document", { type: "INVOICE", contactId: shop.cust.id, issueDate: "2026-08-20", lines: [{ description: "ขายย้อนเดือน", qty: 1, unitPriceSatang: 100_000 }] });
  await exec(ownerM, mk2.proposalId, { userId: shop.owner.id });
  const d2 = await prisma.accountDocument.findFirst({ where: { systemId: SYS, docType: "INVOICE", status: "DRAFT" }, orderBy: { createdAt: "desc" }, select: { id: true } });
  const a1 = await run(ownerActor, ownerConv, "account_issue_document", { documentId: d2!.id, acknowledge: ["FILED_PERIOD_VAT_CHANGE"] });
  const aRow = a1.proposalId ? await row(a1.proposalId) : null;
  const aPay = aRow?.payload as Any;
  chk("F5.1", "โมเดลส่ง acknowledge มาเอง → ถูกตัดออกจากข้อเสนอ (จดไว้ใน modelAckIgnored) · เดือนที่ยื่นแล้วขึ้นบนการ์ด", !!aRow && !("acknowledge" in (aPay?.input ?? {})) && aPay?._fence?.modelAckIgnored?.join() === "FILED_PERIOD_VAT_CHANGE" && aPay?._fence?.filedMonths?.join() === "2026-08", "ตัด", JSON.stringify(aPay).slice(0, 300));
  const a2 = await exec(ownerM, a1.proposalId, { userId: shop.owner.id, confirm2x: true });
  const aRow2 = await row(a1.proposalId);
  const d2s = await prisma.accountDocument.findUnique({ where: { id: d2!.id }, select: { status: true, docNo: true } });
  chk("F5.2", "ยืนยันโดยไม่ติ๊ก → ไม่ออก (ยังร่าง ไม่มีเลข) · ใบกลับ PENDING · คำเตือน FILED_PERIOD_VAT_CHANGE ขึ้นการ์ด (ต้องรับทราบ)", a2?.ok === false && a2?.needsAck === true && aRow2?.status === "PENDING" && d2s?.status === "DRAFT" && !d2s?.docNo && (fence.fenceOf(aRow2?.payload)?.warnings ?? []).some((w: Any) => w.code === "FILED_PERIOD_VAT_CHANGE" && w.needsAck), "needsAck", `${JSON.stringify(a2).slice(0, 300)} ${aRow2?.status} ${JSON.stringify(d2s)}`);
  const a3 = await exec(ownerM, a1.proposalId, { userId: shop.owner.id, confirm2x: true });
  chk("F5.3", "กดซ้ำโดยยังไม่ติ๊ก → ระบบกันก่อนลงมือ (คง PENDING · ไม่มีการลองลงบัญชี)", a3?.ok === false && a3?.needsAck === true && (await row(a1.proposalId))?.status === "PENDING", "needsAck", JSON.stringify(a3).slice(0, 200));
  const a4 = await exec(ownerM, a1.proposalId, { userId: shop.owner.id, confirm2x: true, ackCodes: ["FILED_PERIOD_VAT_CHANGE"] });
  const d2e = await prisma.accountDocument.findUnique({ where: { id: d2!.id }, select: { status: true, docNo: true } });
  const ackLog = await prisma.auditLog.findFirst({ where: { tenantId: tid, action: "legal.warning.ack" }, orderBy: { createdAt: "desc" } });
  chk("F5.4", "คนกดติ๊กรับทราบแล้วยืนยัน → ออกได้ · AuditLog legal.warning.ack เป็นของคนกด (USER)", a4?.ok === true && !!d2e?.docNo && ackLog?.actorType === "USER" && ackLog?.actorId === shop.owner.id && JSON.stringify(ackLog?.after).includes("FILED_PERIOD_VAT_CHANGE"), "ack ของคน", `${JSON.stringify(a4).slice(0, 200)} ${JSON.stringify(d2e)} ${ackLog?.actorType}/${ackLog?.actorId}`);
  // ข้อเสนอรุ่นเก่า (ก่อนรั้ว) ที่ใน payload มี acknowledge ของโมเดลค้างอยู่ — ตอนยืนยันต้องไม่ถูกใช้
  const mk3 = await run(ownerActor, ownerConv, "account_create_document", { type: "INVOICE", contactId: shop.cust.id, issueDate: "2026-08-21", lines: [{ description: "ขายย้อนเดือน 2", qty: 1, unitPriceSatang: 50_000 }] });
  await exec(ownerM, mk3.proposalId, { userId: shop.owner.id });
  const d3 = await prisma.accountDocument.findFirst({ where: { systemId: SYS, docType: "INVOICE", status: "DRAFT" }, orderBy: { createdAt: "desc" }, select: { id: true } });
  const legacy = await prisma.aiProposal.create({ data: { tenantId: tid, conversationId: ownerConv, kind: "account.documents.issue", summary: "ข้อเสนอรุ่นเก่า", payload: { opId: "documents.issue", input: { acknowledge: ["FILED_PERIOD_VAT_CHANGE"] }, params: { id: d3!.id }, systemId: SYS }, expiresAt: new Date(Date.now() + 3600_000) } });
  const l1 = await exec(ownerM, legacy.id, { userId: shop.owner.id, confirm2x: true });
  chk("F5.5", "ข้อเสนอเก่าที่มี acknowledge ของโมเดลใน payload → ไม่ถูกใช้ (ต้องให้คนติ๊ก) · เอกสารยังร่าง", l1?.ok === false && l1?.needsAck === true && (await prisma.accountDocument.findUnique({ where: { id: d3!.id } }))?.status === "DRAFT", "needsAck", JSON.stringify(l1).slice(0, 200));

  // ═══ F6 ร่องรอย ═══
  const opLog = await prisma.auditLog.findFirst({ where: { tenantId: tid, action: "account.doc.issue", actorId: shop.owner.id }, orderBy: { createdAt: "desc" } });
  const af = (opLog?.after ?? {}) as Any;
  const clerkIssueLog = await prisma.auditLog.findFirst({ where: { tenantId: tid, action: "account.doc.issue", after: { path: ["proposalId"], equals: c3.proposalId } } });
  const ca = (clerkIssueLog?.after ?? {}) as Any;
  chk("F6.1", "AuditLog ของ op: ผ่านเลขา · proposalId · ผู้สั่ง (askedBy) · ผู้ยืนยัน (confirmedBy) · actor = คนกด", ca.via === "assistant" && ca.actor === "ai-assistant" && ca.askedBy === clerkUser.id && ca.confirmedBy === clerkUser.id && clerkIssueLog?.actorType === "USER" && clerkIssueLog?.actorId === clerkUser.id && af.via === "assistant", "ครบ", JSON.stringify({ ca, actor: clerkIssueLog?.actorId }).slice(0, 300));
  const tr = await trail.listAccountChanges({ tenantId: tid, systemId: SYS }, { take: 200 });
  const trRow = (tr.rows as Any[]).find((r) => r.id === clerkIssueLog?.id);
  chk("F6.2", "รายงานการแก้ไข (T4.4) แสดง 'ผ่านเลขา · ผู้สั่ง … · ยืนยันโดย …'", !!trRow && /ผ่านเลขา/.test(trRow.detail ?? "") && /พนักงานบัญชี/.test(trRow.detail ?? "") && /ยืนยันโดย/.test(trRow.detail ?? ""), "ผ่านเลขา", JSON.stringify(trRow).slice(0, 300));

  // ═══ F7 ชุดข้อเสนอ ═══
  const bctx = { tenantId: tid, actor: ownerActor, conversationId: ownerConv };
  const mk4 = await run(ownerActor, ownerConv, "account_create_document", { type: "INVOICE", contactId: shop.cust.id, issueDate: "2026-09-20", lines: [{ description: "ชุด", qty: 1, unitPriceSatang: 20_000 }] });
  await exec(ownerM, mk4.proposalId, { userId: shop.owner.id });
  const d4 = await prisma.accountDocument.findFirst({ where: { systemId: SYS, docType: "INVOICE", status: "DRAFT", issueDate: { gte: new Date("2026-09-19T00:00:00+07:00") } }, orderBy: { createdAt: "desc" }, select: { id: true } });
  const pack = { batchTitle: "ชุดทดสอบ T7.6", proposals: [
    { tool: "account_create_contact", args: { kind: "VENDOR", name: "ผู้ขาย ชุด ก" }, title: "เพิ่มผู้ขาย ก" },
    { tool: "account_create_contact", args: { kind: "VENDOR", name: "ผู้ขาย ชุด ข" }, title: "เพิ่มผู้ขาย ข" },
    { tool: "account_issue_document", args: { documentId: d4!.id }, title: "ออกใบแจ้งหนี้" },
  ] };
  const runOpts = { viewer: ownerM, askerUserId: shop.owner.id };
  const b1 = await toolsAcc.proposeBatch(bctx, pack, runOpts);
  const b1again = await toolsAcc.proposeBatch(bctx, pack, runOpts);
  const bRows = await proposals.listBatchProposals(tid, b1.batchId);
  chk("F7.1", "ชุด 3 รายการ = ข้อเสนอ 3 ใบผูกชุดเดียว (ลำดับ 1–3) · เรียกซ้ำ = ใบเดิม", b1.proposals?.length === 3 && bRows.length === 3 && b1again.batchId === b1.batchId && bRows.map((r: Any) => fence.fenceOf(r.payload)?.batch?.index).join() === "1,2,3", "3", `${JSON.stringify(b1).slice(0, 200)} rows=${bRows.length}`);
  const one = await exec(ownerM, bRows[0].id, { userId: shop.owner.id });
  const all1 = await proposals.executeProposalBatch(ownerM, { tenantId: tid }, b1.batchId, { userId: shop.owner.id });
  chk("F7.2", "ยืนยันทีละใบ (ใบที่ 1) ได้ · ยืนยันทั้งชุดที่มีใบกลับไม่ได้ → ต้องยืนยันชั้นสอง (ยังไม่ทำอะไร)", one?.ok === true && all1.needsSecondConfirm === true && (await prisma.accountContact.count({ where: { systemId: SYS, name: "ผู้ขาย ชุด ข" } })) === 0, "2 ชั้น", `${JSON.stringify(one)} ${JSON.stringify(all1).slice(0, 200)}`);
  const all2 = await proposals.executeProposalBatch(ownerM, { tenantId: tid }, b1.batchId, { userId: shop.owner.id, confirm2x: true });
  const d4s = await prisma.accountDocument.findUnique({ where: { id: d4!.id }, select: { docNo: true } });
  chk("F7.3", "ยืนยันทั้งชุดชั้นสอง → ใบที่ 1 ข้าม (ทำแล้ว) · 2 และ 3 ทำ · สรุปข้อความเดียว", all2.ok === true && all2.items.length === 3 && all2.items[0].skipped === true && all2.items[1].ok && all2.items[2].ok && !!d4s?.docNo && (await prisma.accountContact.count({ where: { systemId: SYS, name: { in: ["ผู้ขาย ชุด ก", "ผู้ขาย ชุด ข"] } } })) === 2 && /ทำแล้ว 2 รายการ/.test(all2.note), "ข้าม 1 ทำ 2", JSON.stringify(all2).slice(0, 300));
  const all3 = await proposals.executeProposalBatch(ownerM, { tenantId: tid }, b1.batchId, { userId: shop.owner.id, confirm2x: true });
  chk("F7.4", "ยืนยันทั้งชุดซ้ำ → ข้ามทั้งหมด ไม่ลงซ้ำ", all3.items.every((i: Any) => i.skipped) && (await prisma.accountContact.count({ where: { systemId: SYS, name: { in: ["ผู้ขาย ชุด ก", "ผู้ขาย ชุด ข"] } } })) === 2, "ข้าม 3", JSON.stringify(all3).slice(0, 200));

  // ═══ F8 กดพร้อมกันสองครั้ง ═══
  const payCount0 = await prisma.accountDocumentPayment.count({ where: { documentId: draft!.id } });
  const [x1, x2] = await Promise.all([exec(mgrM, pay.proposalId, { userId: mgrUser.id }), exec(mgrM, pay.proposalId, { userId: mgrUser.id })]);
  const payCount1 = await prisma.accountDocumentPayment.count({ where: { documentId: draft!.id } });
  chk("F8.1", "ยืนยันรับเงินพร้อมกัน 2 ครั้ง → สำเร็จ 1 · รายการรับเงินเพิ่ม 1 พอดี", [x1, x2].filter((x: Any) => x.ok).length === 1 && payCount1 - payCount0 === 1, "1", `${JSON.stringify([x1, x2]).slice(0, 300)} ${payCount0}->${payCount1}`);
  const x3 = await exec(mgrM, pay.proposalId, { userId: mgrUser.id });
  chk("F8.2", "ยืนยันซ้ำหลังทำแล้ว → ปฏิเสธ 'ดำเนินการไปแล้ว'", x3?.ok === false && /ดำเนินการ|ปิดไปแล้ว/.test(x3?.note ?? ""), "ปฏิเสธ", JSON.stringify(x3));

  // ═══ F9 (T7c) ชุดข้อเสนอ: ใบที่ขึ้นกับใบที่ล้มไม่ถูกรัน (ปิดงวด = ขึ้นกับทุกใบก่อนหน้าเสมอ) · ใบอิสระยังทำ ═══
  const pack9 = { batchTitle: "ชุดทดสอบ T7c พึ่งกัน", proposals: [
    { tool: "account_approve_journal", args: { journalId: "qc-t7c-no-such-jv" }, title: "อนุมัติ JV ที่ไม่มีจริง (ล้ม)" },
    { tool: "account_create_contact", args: { kind: "VENDOR", name: "ผู้ขาย อิสระ T7c" }, title: "เพิ่มผู้ขายอิสระ" },
    { tool: "account_create_contact", args: { kind: "VENDOR", name: "ผู้ขาย พึ่งใบ 1 T7c" }, title: "เพิ่มผู้ขายที่พึ่งใบ 1", dependsOn: [1] },
    { tool: "account_close_period", args: { periodKey: "2026-07" }, title: "ปิดงวด 2026-07" },
  ] };
  const b9 = await toolsAcc.proposeBatch(bctx, pack9, runOpts);
  const b9rows = b9.batchId ? await proposals.listBatchProposals(tid, b9.batchId) : [];
  chk("F9.1", "ชุด 4 ใบเกิดครบ · ใบที่ 3 ประกาศพึ่งใบที่ 1 (dependsOn [1])", b9rows.length === 4 && JSON.stringify(fence.fenceOf(b9rows[2]?.payload)?.batch?.dependsOn) === "[1]", "4 · [1]", `${b9rows.length} ${JSON.stringify(b9).slice(0, 300)}`);
  const per9 = async () => (await prisma.accountPeriod.findFirst({ where: { systemId: SYS, periodKey: "2026-07" }, select: { status: true } }))?.status ?? "OPEN";
  const r9 = await proposals.executeProposalBatch(ownerM, { tenantId: tid }, b9.batchId, { userId: shop.owner.id, confirm2x: true });
  const it9 = (i: number) => r9.items.find((x: Any) => x.index === i);
  chk("F9.2", "ใบที่ 1 ล้ม → ใบที่ 3 (พึ่งใบ 1) ไม่ถูกรัน · ปิดงวด (ใบ 4) ไม่ถูกรัน · บอกว่าข้ามเพราะอะไร", it9(1)?.ok === false && !it9(1)?.skipped && it9(3)?.dependencySkipped === true && JSON.stringify(it9(3)?.blockedBy) === "[1]" && it9(4)?.dependencySkipped === true && /ขึ้นกับรายการที่ 1/.test(it9(4)?.note ?? "") && (await prisma.accountContact.count({ where: { systemId: SYS, name: "ผู้ขาย พึ่งใบ 1 T7c" } })) === 0 && (await per9()) !== "CLOSED", "ข้าม 3,4", JSON.stringify(r9).slice(0, 500));
  chk("F9.3", "ใบอิสระ (2) ยังทำ · ใบที่ข้ามยังรอยืนยัน (PENDING) · สรุปบอกจำนวนที่ไม่ได้ทำ", it9(2)?.ok === true && (await prisma.accountContact.count({ where: { systemId: SYS, name: "ผู้ขาย อิสระ T7c" } })) === 1 && (await row(b9rows[2].id))?.status === "PENDING" && (await row(b9rows[3].id))?.status === "PENDING" && /ไม่ได้ทำ 2/.test(r9.note) && r9.ok === false, "ทำ 2 · PENDING", JSON.stringify(r9.note));
  // ตัวควบคุม: ชุดที่ทุกใบสำเร็จ → ปิดงวดท้ายสุดถูกรัน
  const pack9b = { batchTitle: "ชุดทดสอบ T7c ผ่านทั้งชุด", proposals: [
    { tool: "account_create_contact", args: { kind: "VENDOR", name: "ผู้ขาย ก่อนปิด T7c" }, title: "เพิ่มผู้ขาย" },
    { tool: "account_close_period", args: { periodKey: "2026-06" }, title: "ปิดงวด 2026-06" },
  ] };
  const b9b = await toolsAcc.proposeBatch(bctx, pack9b, runOpts);
  const r9b = await proposals.executeProposalBatch(ownerM, { tenantId: tid }, b9b.batchId, { userId: shop.owner.id, confirm2x: true });
  const p06 = (await prisma.accountPeriod.findFirst({ where: { systemId: SYS, periodKey: "2026-06" }, select: { status: true } }))?.status;
  chk("F9.4", "ตัวควบคุม: ใบก่อนหน้าสำเร็จทุกใบ → ปิดงวดถูกรัน (ไม่ข้าม)", r9b.items.every((x: Any) => !x.dependencySkipped) && (r9b.items.find((x: Any) => x.index === 2)?.ok === true || p06 === "CLOSED" || /ปิด/.test(r9b.items.find((x: Any) => x.index === 2)?.note ?? "")), "ไม่ข้าม", JSON.stringify(r9b).slice(0, 400));
  const pre9 = await toolsAcc.proposeBatch(bctx, { batchTitle: "ชุดทดสอบ T7c เสนอไม่ได้", proposals: [
    { tool: "account_create_contact", args: { kind: "VENDOR" }, title: "ผู้ติดต่อไม่มีชื่อ (เสนอไม่ได้)" },
    { tool: "account_close_period", args: { periodKey: "2026-05" }, title: "ปิดงวด 2026-05" },
  ] }, runOpts);
  chk("F9.5", "ใบก่อนปิดงวดเสนอไม่ได้ → ไม่เสนอปิดงวด (บอกเหตุ)", (pre9.proposals ?? []).every((p: Any) => !p.proposalId) && (pre9.proposals ?? []).some((p: Any) => /ขึ้นกับรายการที่ 1/.test(p.error ?? "")), "ไม่เสนอ", JSON.stringify(pre9).slice(0, 300));

  // ═══ F10 (T7c) หน้าตั้งวงเงินของเลขา: ค่าที่บันทึกจากหน้าจอมีผลกับรั้ว ═══
  const AL = (await import("@/lib/modules/account/assistant-limits" as string)) as Any;
  const v10 = await AL.assistantLimitsView({ tenantId: tid, systemId: SYS });
  chk("F10.1", "หน้าจอ: แถวต่อบทบาท (เจ้าของ ผู้จัดการ พนักงานบัญชี) · ค่าเริ่ม = ตามวงเงินอนุมัติ (ไม่ตั้ง)", v10.rows.some((r: Any) => r.roleKey === "OWNER") && v10.rows.some((r: Any) => r.roleKey === "role1") && v10.rows.find((r: Any) => r.roleKey === "MANAGER")?.limitSatang === undefined, "แถวครบ", JSON.stringify(v10.rows).slice(0, 300));
  await AL.saveAssistantLimits({ tenantId: tid, systemId: SYS }, { role1: 200_000 });
  const mk10 = await run(ownerActor, ownerConv, "account_create_document", { type: "INVOICE", contactId: shop.cust.id, issueDate: "2026-09-21", lines: [{ description: "ทดสอบวงเงินหน้าจอ", qty: 1, unitPriceSatang: 300_000 }] });
  await exec(ownerM, mk10.proposalId, { userId: shop.owner.id });
  const d10 = await prisma.accountDocument.findFirst({ where: { systemId: SYS, docType: "INVOICE", status: "DRAFT" }, orderBy: { createdAt: "desc" }, select: { id: true, grandTotal: true } });
  const c10 = await run(clerkActor, clerkConv, "account_issue_document", { documentId: d10!.id });
  chk("F10.2", "ตั้ง 2,000.00 สำหรับพนักงานบัญชี → ออกเอกสาร 3,210.00 เสนอไม่ได้ (บอกทั้งสองตัวเลข)", !c10.proposalId && /3,210\.00/.test(c10.error ?? "") && /2,000\.00/.test(c10.error ?? ""), "error", JSON.stringify(c10).slice(0, 300));
  await AL.saveAssistantLimits({ tenantId: tid, systemId: SYS }, { role1: "default" });
  const c10b = await run(clerkActor, clerkConv, "account_issue_document", { documentId: d10!.id });
  chk("F10.3", "กลับเป็น \"ตามวงเงินอนุมัติของบทบาท\" → เพดานอนุมัติ 1,000.00 ของคนนั้นกลับมามีผล (ยังเสนอไม่ได้ · ตัวเลข 1,000.00)", !c10b.proposalId && /1,000\.00/.test(c10b.error ?? ""), "1,000", JSON.stringify(c10b).slice(0, 300));
  await AL.saveAssistantLimits({ tenantId: tid, systemId: SYS }, { role1: null });
  const c10c = await run(clerkActor, clerkConv, "account_issue_document", { documentId: d10!.id });
  chk("F10.4", "ตั้ง \"ไม่จำกัด\" → เสนอได้", typeof c10c.proposalId === "string", "proposal", JSON.stringify(c10c).slice(0, 200));
  const bad10 = await AL.saveAssistantLimits({ tenantId: tid, systemId: SYS }, { NO_SUCH_ROLE: 1 });
  chk("F10.5", "บทบาทที่ไม่มีจริง → ปฏิเสธไทย", bad10.ok === false && /ไม่พบบทบาท/.test(bad10.reason), "ปฏิเสธ", JSON.stringify(bad10));

  // ═══ F11 (T7c) ทุกทางของเลขาที่ออกเลขเอกสาร/ลงบัญชีอยู่ใต้รั้ว ═══
  const plans = (await import("@/lib/ai/plans" as string)) as Any;
  let planErr = "";
  try { await plans.createPlan({ tenantId: tid }, { conversationId: ownerConv, title: "แผนทดสอบ", steps: [{ kind: "account.documents.issue", summary: "ออกเอกสาร", payload: { opId: "documents.issue", params: { id: d10!.id }, input: {}, systemId: SYS } }] }); } catch (e) { planErr = e instanceof Error ? e.message : String(e); }
  chk("F11.1", "แผนงานที่มีขั้นบัญชี (ออกเลข) → สร้างไม่ได้ (ต้องผ่านรั้วทีละใบ)", /บัญชีผ่านแผนงานไม่ได้/.test(planErr), "ปฏิเสธ", planErr);
  let runKindErr = "";
  try { await proposals.runKind(ownerM, tid, "account.documents.issue", { opId: "documents.issue", params: { id: d10!.id }, input: {}, systemId: SYS }, "plan-x-0", shop.owner.id, "ทดสอบ"); } catch (e) { runKindErr = e instanceof Error ? e.message : String(e); }
  chk("F11.2", "แถวแผนที่เขียนตรงลงฐาน (runKind) กับงานบัญชี → ปฏิเสธ · เอกสารยังร่าง", /บัญชีผ่านแผนงานไม่ได้/.test(runKindErr) && (await prisma.accountDocument.findUnique({ where: { id: d10!.id }, select: { status: true } }))?.status === "DRAFT", "ปฏิเสธ", runKindErr);
  // chat.send kind=quote: ใบเสนอราคาฉบับร่าง = การอนุมัติจะออกเลขที่ ⇒ ยืนยันสองชั้น + วงเงินของคนกด
  const qmk = await run(ownerActor, ownerConv, "account_create_document", { type: "QUOTATION", contactId: shop.cust.id, issueDate: "2026-09-22", lines: [{ description: "ใบเสนอราคา T7c", qty: 1, unitPriceSatang: 400_000 }] });
  const qmkx = await exec(ownerM, qmk.proposalId, { userId: shop.owner.id });
  const qdoc = await prisma.accountDocument.findFirst({ where: { systemId: SYS, docType: "QUOTATION", status: "DRAFT" }, orderBy: { createdAt: "desc" }, select: { id: true, grandTotal: true } });
  await prisma.aiSystemAccess.upsert({ where: { tenantId_module: { tenantId: tid, module: "chat" } }, create: { tenantId: tid, module: "chat", level: "DRAFT", setById: shop.owner.id }, update: { level: "DRAFT" } }); // ระดับแชทค่าเริ่ม READ — เปิดให้ร่างได้เพื่อทดสอบด่านบัญชี
  const cs = await prisma.aiProposal.create({ data: { tenantId: tid, conversationId: ownerConv, kind: "chat.send", summary: "ส่งใบเสนอราคา", payload: { kind: "quote", conversationId: "qc-t7c-chat-conv", body: "ใบเสนอราคาค่ะ", refs: { documentId: qdoc!.id } }, expiresAt: new Date(Date.now() + 3600_000) } });
  if (!(await prisma.aiActionLog.findFirst({ where: { tenantId: tid, proposalId: qmk.proposalId, entityType: "account.document" } }))) await prisma.aiActionLog.create({ data: { tenantId: tid, userId: shop.owner.id, module: "account", kind: "account.documents.create", summary: "สร้างใบเสนอราคา", payload: {}, proposalId: qmk.proposalId, entityType: "account.document", entityId: qdoc!.id } });
  const q1 = await exec(ownerM, cs.id, { userId: shop.owner.id });
  const qAfter1 = await prisma.accountDocument.findUnique({ where: { id: qdoc!.id }, select: { docNo: true, status: true } });
  chk("F11.3", "ส่งใบเสนอราคาฉบับร่างผ่านแชท ชั้นแรก → ขอยืนยันอีกครั้ง (ออกเลขที่ = กลับไม่ได้) · ยังไม่ออกเลข · ใบคง PENDING", qmkx?.ok === true && q1?.needsSecondConfirm === true && /ออกเลขที่เอกสาร/.test(q1?.note ?? "") && !qAfter1?.docNo && (await row(cs.id))?.status === "PENDING", "สองชั้น", `${JSON.stringify(q1)} ${JSON.stringify(qAfter1)}`);
  await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { assistantLimits: { OWNER: 100_000 } } });
  const q2 = await exec(ownerM, cs.id, { userId: shop.owner.id, confirm2x: true });
  chk("F11.4", "ร้านตั้งวงเงินเลขาของเจ้าของ 1,000.00 → กดชั้นสองส่งใบ 4,280.00 = วงเงินไม่พอ · ไม่ออกเลข · คง PENDING (กติกาเดียวกับข้อเสนอออกเอกสาร)", q2?.ok === false && /วงเงิน/.test(q2?.note ?? "") && /4,280\.00/.test(q2?.note ?? "") && !(await prisma.accountDocument.findUnique({ where: { id: qdoc!.id }, select: { docNo: true } }))?.docNo && (await row(cs.id))?.status === "PENDING", "ไม่ออก", JSON.stringify(q2));
  await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { assistantLimits: {} } });
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message).slice(0, 600) : String(e));
} finally {
  const d = async (f: () => Promise<unknown>) => { try { await f(); } catch {} };
  if (tid && process.env.KEEP !== "1") await d(() => F.purgeTenant(prisma, tid));
  for (const u of users) await d(() => prisma.user.delete({ where: { id: u } }));
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ACC T7.6 รั้วของเลขาบัญชี =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
