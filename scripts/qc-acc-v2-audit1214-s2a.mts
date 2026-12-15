// QC audit 1214 สายแก้ S2-A — สิทธิ์ · ความเท่ากันของทางเข้า (หน้าจอ/REST/AI) · การอนุมัติ · ข้อมูลรั่ว
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC> pnpm exec tsx scripts/qc-acc-v2-audit1214-s2a.mts
//   ร้านทิ้ง (setupWhtShop) ลบตอนจบ · KEEP=1 = เก็บไว้
//   H1  op สิทธิ์ผู้ใช้ของ REST ทำในนาม "คนจริงเบื้องหลัง" (ผู้ออกคีย์) ไม่ใช่เจ้าของร้าน — ยกสิทธิ์ตัวเองผ่านคีย์ไม่ได้
//   H2  ยกเลิกเอกสารทั่วไป (REST/บริการ) ปฏิเสธ 50 ทวิ · การชำระยังชี้ใบเดิม · ข้อความชี้ทางที่ถูก
//   M1  เครื่องมือ AI ที่เรียกด้วยคีย์ใช้ scope ของคีย์ (ไม่ใช่ชุดอ่านเต็มของผู้ช่วย)
//   M2  REST สร้าง/แก้เอกสาร + แม่แบบเอกสารประจำ ปฏิเสธบัญชี/สินค้าของสมุดอื่น (ด่านในชั้น service)
//   A1  (S4-M1) แก้ร่างหลังอนุมัติ = การอนุมัติเดิมไม่นับ (ยอดเท่าเดิม)
//   A2  (S4-M2) เอกสารที่สร้างผ่าน REST บันทึกผู้สร้าง = ผู้ออกคีย์
//   A3  (S4-M3 · R2 กลาง 5) เพดานอนุมัติรายคนใช้กับ ออกเอกสารชนิดที่มีเพดาน · REST อนุมัติ PO · ขั้นสุดท้ายของสาย
//   A4  (S4-M4) บัญชีที่มีรายการแล้วเปลี่ยนรหัส/หมวดไม่ได้
//   L1  วงเงินเลขาต่อบทบาทไม่แทนเพดานของคน (ใช้ค่าที่ต่ำกว่า)
//   P   ความเท่ากันของทางเข้า (REST ↔ หน้าจอ) · R3 กลาง 8
//   L   ข้อต่ำ (ลิงก์สาธารณะ · กลุ่มผู้ติดต่อ · MIME · คีย์ผิด · ไฟล์แนบ JV · วันล็อก) · R3 กลาง 14/15 · มติข้อ 12 · แถบเมนู · บอร์ดงาน · รายชื่อผู้ติดต่อ
//   S   ด่านของ server action ที่ต้องมี session (อ่านโค้ด)
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
const { host } = accEnv.loadQcEnv();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;

let passed = 0;
const findings: string[] = [];
const chk = (id: string, name: string, ok: boolean, detail: unknown = "") => {
  if (ok) {
    passed++;
    console.log(`  ✅ [${id}] ${name}`);
  } else {
    const d = typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 500);
    findings.push(`[${id}] ${name} — ${d}`);
    console.log(`  ❌ [${id}] ${name} — ${d}`);
  }
};
console.log(`\n===== QC audit 1214 S2-A =====\n🗄️  DB QC: ${host}\n`);
const ONLY = (process.env.S2A_ONLY ?? "").split(",").filter(Boolean);
const on = (sec: string) => ONLY.length === 0 || ONLY.includes(sec);

let tid = "";
let prismaRef: Any = null;
try {
  const shop = await F.setupWhtShop("QC audit1214 s2a", "qc-a1214s2a");
  const { prisma, SYS, ctx, owner, bank, cust, vJur, expLedger, day, payVendor } = shop;
  tid = shop.tid;
  prismaRef = prisma;
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const exp: Any = await import("@/lib/modules/account/expense" as string);
  const ak: Any = await import("@/lib/api-keys/service" as string);
  const PM: Any = await import("@/lib/modules/account/permissions-matrix" as string);
  const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
  const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
  const SC: Any = await import("@/lib/api-keys/scopes" as string);
  const ALL_ACCOUNT = ([...PM.ACCOUNT_PERMISSION_KEYS] as string[]).filter((k) => SC.isApiScope(k));
  const ownerKey = await ak.createApiKey({ tenantId: tid }, "S2A owner key", { scopes: ALL_ACCOUNT, systemId: SYS, createdById: owner.id });
  const idem = () => ({ "idempotency-key": `s2a-${Date.now()}-${Math.random().toString(16).slice(2)}` });
  const call = async (method: string, path: string, key: string, body?: unknown) => {
    const headers: Record<string, string> = { authorization: `Bearer ${key}`, ...(method === "GET" ? {} : idem()) };
    let b: string | undefined;
    if (body !== undefined) {
      b = JSON.stringify(body);
      headers["content-type"] = "application/json";
    }
    const req = new Request(`http://x/api/v1/account${path}`, { method, headers, body: b });
    const segs = path.split("?")[0]!.split("/").filter(Boolean);
    const res = await route[method]!(req, { params: Promise.resolve({ path: segs }) });
    const text = await res.text();
    let parsed: Any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { _raw: text };
    }
    return { status: res.status as number, body: parsed };
  };
  const stamp = Date.now().toString(36);
  const mkStaff = async (tag: string, permissions: Record<string, unknown>) => {
    const u = await prisma.user.create({ data: { email: `s2a-${tag}-${stamp}@qc.local`, name: `พนักงาน ${tag}` } });
    const m = await prisma.membership.create({ data: { userId: u.id, tenantId: tid, role: "STAFF", unitAccess: ["*"], acceptedAt: new Date(), permissions } });
    return { id: u.id as string, mid: m.id as string };
  };
  const permsOf = async (mid: string) => ((await prisma.membership.findUnique({ where: { id: mid }, select: { permissions: true } }))?.permissions ?? {}) as Record<string, unknown>;

  // ═══ H1 ═══
  if (on("H1")) {
    console.log("H1 op สิทธิ์ผู้ใช้ของ REST ทำในนามผู้ออกคีย์:");
    const sPerms = { "settings.staff.write": true, "account.settings.manage": true, "account.doc.view": true, [PM.APPROVE_CAP_KEY]: 5_000_000 };
    const S = await mkStaff("h1s", sPerms);
    const T = await mkStaff("h1t", { "account.doc.view": true, [PM.APPROVE_CAP_KEY]: 1_000_000 });
    const kS = await ak.createApiKey({ tenantId: tid }, "H1 staff key", { scopes: ["account.settings.manage", "account.doc.view"], systemId: SYS, createdById: S.id });
    const selfCap = await call("PUT", `/settings/permissions/caps/${S.mid}`, kS.rawKey, { capSatang: null });
    const sAfter = await permsOf(S.mid);
    chk("H1.1", "พนักงาน (เพดาน ฿50,000) ใช้คีย์ของตัวเองปลดเพดานตัวเอง ⇒ ปฏิเสธ · เพดานยังเดิม", selfCap.status >= 400 && sAfter[PM.APPROVE_CAP_KEY] === 5_000_000, { status: selfCap.status, body: selfCap.body?.error, cap: sAfter[PM.APPROVE_CAP_KEY] });
    const raiseT = await call("PUT", `/settings/permissions/caps/${T.mid}`, kS.rawKey, { capSatang: 90_000_000 });
    const tAfter = await permsOf(T.mid);
    chk("H1.2", "พนักงานให้เพดานคนอื่นสูงกว่าของตัวเอง (฿900,000 > ฿50,000) ⇒ ปฏิเสธ (ด่านยกระดับสิทธิ์ของผู้ออกคีย์)", raiseT.status >= 400 && tAfter[PM.APPROVE_CAP_KEY] === 1_000_000, { status: raiseT.status, body: raiseT.body?.error, cap: tAfter[PM.APPROVE_CAP_KEY] });
    const lowerT = await call("PUT", `/settings/permissions/caps/${T.mid}`, kS.rawKey, { capSatang: 500_000 });
    chk("H1.3", "positive control: ลดเพดานของคนอื่น (ไม่ใช่การยกระดับ) ⇒ 200", lowerT.status === 200 && (await permsOf(T.mid))[PM.APPROVE_CAP_KEY] === 500_000, { status: lowerT.status, body: lowerT.body?.error });
    const ownerRaise = await call("PUT", `/settings/permissions/caps/${T.mid}`, ownerKey.rawKey, { capSatang: 90_000_000 });
    chk("H1.4", "positive control: คีย์ที่เจ้าของร้านออก ⇒ ยกเพดานได้ (200)", ownerRaise.status === 200 && (await permsOf(T.mid))[PM.APPROVE_CAP_KEY] === 90_000_000, { status: ownerRaise.status, body: ownerRaise.body?.error });
    const legacy = await ak.createApiKey({ tenantId: tid }, "H1 legacy key", { scopes: ALL_ACCOUNT, systemId: SYS });
    const legacyCall = await call("PUT", `/settings/permissions/caps/${T.mid}`, legacy.rawKey, { capSatang: 100 });
    chk("H1.5", "คีย์รุ่นเดิมที่ไม่รู้ผู้ออก ⇒ แก้สิทธิ์ผู้ใช้ไม่ได้ (403) · ไม่ทำในนามเจ้าของร้าน", legacyCall.status === 403 && (await permsOf(T.mid))[PM.APPROVE_CAP_KEY] === 90_000_000, { status: legacyCall.status, body: legacyCall.body?.error });
    const PS: Any = await import("@/lib/modules/account/permissions-service" as string);
    const role = await PS.addRole(ctx, `บทบาท H1 ${stamp}`, { accounting: { view: true, create: true } }, null);
    const assignSelf = await call("POST", "/settings/permissions/assign", kS.rawKey, { membershipId: S.mid, roleKey: role.key });
    const sAfter2 = await permsOf(S.mid);
    chk("H1.6", "พนักงานมอบบทบาทที่มีสิทธิ์ลงบัญชีมือให้ตัวเอง ⇒ ปฏิเสธ · ไม่มี account.journal.adjust", assignSelf.status >= 400 && sAfter2["account.journal.adjust"] !== true, { status: assignSelf.status, body: assignSelf.body?.error, perms: sAfter2 });
  }

  // ═══ H2 ═══
  if (on("H2")) {
    console.log("\nH2 ยกเลิกเอกสารทั่วไปกับ 50 ทวิ:");
    const p = await payVendor({ vendorId: vJur.id, ym, d: 3, base: 1_000_000, wht: 30_000, rateBp: 300, incomeType: "M40_8", key: `h2-${stamp}` });
    chk("H2.0", "ฟิกซ์เจอร์: จ่ายพร้อมหัก ณ ที่จ่ายได้ 50 ทวิ", !!p.certId, p);
    const v = await call("POST", `/documents/${p.certId}/void`, ownerKey.rawKey, { confirm: true, reason: "ทดสอบยกเลิก 50 ทวิ" });
    const cert = await prisma.accountDocument.findUnique({ where: { id: p.certId }, select: { status: true } });
    const pay = await prisma.accountDocumentPayment.findUnique({ where: { id: p.paymentId }, select: { whtCertDocId: true } });
    chk("H2.1", "REST documents.void บน 50 ทวิ ⇒ ปฏิเสธ · ใบยัง ISSUED · การชำระยังชี้ใบเดิม", v.status >= 400 && v.status < 500 && cert?.status === "ISSUED" && pay?.whtCertDocId === p.certId, { status: v.status, err: v.body?.error, cert, pay });
    chk("H2.2", "ข้อความชี้ทางที่ถูก (ออกใบแทน / ยกเลิกการจ่าย)", /ออกใบแทน/.test(v.body?.error?.message_th ?? "") && /ยกเลิกการจ่าย/.test(v.body?.error?.message_th ?? ""), v.body?.error);
    const sv = await acc.voidDocument(tid, SYS, p.certId, "ทดสอบผ่านบริการ");
    const ev = await exp.voidExpenseDoc(tid, SYS, p.certId, "ทดสอบผ่านบริการฝั่งจ่าย");
    chk("H2.3", "บริการ voidDocument + voidExpenseDoc ปฏิเสธ 50 ทวิ (ทางหน้าจอ/AI ใช้ตัวเดียวกัน)", !sv.ok && !ev.ok && /50 ทวิ/.test(sv.reason ?? "") && /50 ทวิ/.test(ev.reason ?? ""), { sv, ev });
    const vp = await exp.voidVendorPayment(tid, SYS, p.docId, p.paymentId, "จ่ายผิด ยกเลิกทั้งรายการ").catch((e: unknown) => ({ ok: false, reason: String(e) }));
    if (vp !== undefined) {
      const cert2 = await prisma.accountDocument.findUnique({ where: { id: p.certId }, select: { status: true } });
      const pay2 = await prisma.accountDocumentPayment.findUnique({ where: { id: p.paymentId }, select: { whtCertDocId: true } });
      chk("H2.4", "positive control: ยกเลิกการจ่าย ⇒ 50 ทวิ ยกเลิกตาม + ล้างลิงก์ของการชำระ", vp?.ok === true && cert2?.status === "VOIDED" && pay2?.whtCertDocId === null, { vp, cert2, pay2 });
    }
  }

  // ═══ M1 ═══
  if (on("M1")) {
    console.log("\nM1 เครื่องมือ AI ด้วยคีย์ = scope ของคีย์:");
    const tools: Any = await import("@/lib/ai/tools-account" as string);
    const aiActor: Any = await import("@/lib/ai/actor" as string);
    const dash = tools.accountTools().find((t: Any) => t.def.name === "account_dashboard");
    const kView = await ak.createApiKey({ tenantId: tid }, "M1 view key", { scopes: ["account.doc.view"], systemId: SYS, createdById: owner.id });
    const actor = aiActor.aiApiKeyActor({ tenantId: tid, keyId: kView.id, scopes: ["account.doc.view"], systemId: SYS });
    const out = String(await dash.execute({ tenantId: tid, actor, systemId: SYS }, {}));
    chk("M1.1", "คีย์ที่มีแค่ doc.view เรียก account_dashboard ⇒ เงินคงเหลือ/รายได้จากสมุดถูกซ่อน (hidden cash/income)", /"ไม่มีสิทธิ์ดู":\[[^\]]*เงินคงเหลือ[^\]]*รายได้/.test(out), out.slice(0, 300));
    const actorFull = aiActor.aiApiKeyActor({ tenantId: tid, keyId: ownerKey.id, scopes: ALL_ACCOUNT, systemId: SYS });
    const outFull = String(await dash.execute({ tenantId: tid, actor: actorFull, systemId: SYS }, {}));
    chk("M1.2", "positive control: คีย์ที่มี finance.manage + report.view ⇒ ไม่ซ่อน", !/เงินคงเหลือ/.test((/"ไม่มีสิทธิ์ดู":\[[^\]]*\]/.exec(outFull) ?? [""])[0]), outFull.slice(0, 300));
  }

  // ═══ M2 ═══
  if (on("M2")) {
    console.log("\nM2 อ้างอิงของสมุดอื่น:");
    const sysSvc: Any = await import("@/lib/modules/system/service" as string);
    const gl: Any = await import("@/lib/modules/account/gl" as string);
    const SYS2 = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชีเล่มสอง S2A")).id as string;
    await gl.ensureAccounting({ tenantId: tid, systemId: SYS2 });
    const foreignLedger = (await prisma.accountLedger.findFirstOrThrow({ where: { systemId: SYS2, code: "6900" }, select: { id: true } })).id as string;
    const before = await prisma.accountDocument.count({ where: { systemId: SYS } });
    const r1 = await call("POST", "/documents", ownerKey.rawKey, { type: "EXPENSE", contactId: vJur.id, vatMode: "NONE", lines: [{ description: "ค่าใช้จ่าย", qty: 1, unitPriceSatang: 10_000, vatRateBp: 0, accountId: foreignLedger }] });
    const after = await prisma.accountDocument.count({ where: { systemId: SYS } });
    chk("M2.1", "REST สร้างค่าใช้จ่ายที่บรรทัดชี้ผังบัญชีของสมุดอื่น ⇒ 4xx · ไม่มีเอกสารเกิด", r1.status >= 400 && r1.status < 500 && after === before, { status: r1.status, err: r1.body?.error });
    const ok1 = await call("POST", "/documents", ownerKey.rawKey, { type: "EXPENSE", contactId: vJur.id, vatMode: "NONE", lines: [{ description: "ค่าใช้จ่าย", qty: 1, unitPriceSatang: 10_000, vatRateBp: 0, accountId: expLedger.id }] });
    chk("M2.2", "positive control: ผังบัญชีของสมุดนี้ ⇒ 200", ok1.status === 200, { status: ok1.status, err: ok1.body?.error });
    if (ok1.status === 200) {
      const up = await call("PATCH", `/documents/${ok1.body.data.id}`, ownerKey.rawKey, { lines: [{ description: "แก้", qty: 1, unitPriceSatang: 10_000, vatRateBp: 0, accountId: foreignLedger }] });
      const line = await prisma.accountDocumentLine.findFirst({ where: { documentId: ok1.body.data.id }, select: { accountId: true } });
      chk("M2.3", "REST แก้ร่างให้บรรทัดชี้ผังบัญชีของสมุดอื่น ⇒ 4xx · บรรทัดยังเป็นบัญชีเดิม", up.status >= 400 && up.status < 500 && line?.accountId === expLedger.id, { status: up.status, err: up.body?.error, line });
    }
    const inv = await call("POST", "/documents", ownerKey.rawKey, { type: "INVOICE", contactId: cust.id, vatMode: "NONE", lines: [{ description: "ขาย", qty: 1, unitPriceSatang: 10_000, vatRateBp: 0, accountId: foreignLedger }] });
    chk("M2.4", "REST สร้างใบแจ้งหนี้ที่บรรทัดชี้ผังบัญชีของสมุดอื่น ⇒ 4xx", inv.status >= 400 && inv.status < 500, { status: inv.status, err: inv.body?.error });
    const rr = await acc.createRecurringRule(tid, SYS, { name: "S2A recurring", docType: "EXPENSE", contactId: vJur.id, template: { priceMode: "NO_VAT", lines: [{ name: "x", description: "ค่าเช่า", qty: 1, unitName: null, unitPriceSatang: 10_000, vatRateBp: 0, discountSatang: 0, productId: null, accountId: foreignLedger }], note: "", tags: [], dueDays: null }, frequency: "MONTHLY", dayOfMonth: 1, weekday: null, startDate: day(ym, 1), endDate: null, leadDays: 0, autoApprove: false, active: true }, owner.id);
    chk("M2.5", "แม่แบบเอกสารประจำที่ชี้ผังบัญชีของสมุดอื่น ⇒ ปฏิเสธ", rr.ok === false && /ระบบบัญชีนี้/.test(rr.reason ?? ""), rr);
  }

  // ═══ A1 + A2 + A3 ═══
  if (on("A")) {
    console.log("\nA1 การอนุมัติผูกกับเนื้อหา:");
    const AP: Any = await import("@/lib/modules/account/approval-chain" as string);
    const mgrU = await prisma.user.create({ data: { email: `s2a-mgr-${stamp}@qc.local`, name: "ผู้จัดการ" } });
    await prisma.membership.create({ data: { userId: mgrU.id, tenantId: tid, role: "MANAGER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
    const clerk = await mkStaff("clerk", {});
    const sv = await AP.saveApprovalConfig({ role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} }, ctx, { enabled: true, rules: [{ id: "QT", docTypes: ["QUOTATION"], minSatang: 0, steps: [{ roleKey: "MANAGER" }] }] });
    chk("A1.0", "ฟิกซ์เจอร์: เปิดสายอนุมัติใบเสนอราคา 1 ขั้น (ผู้จัดการ)", sv.ok, sv);
    const qt = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "QUOTATION", contactId: cust.id, vatMode: "NONE", lines: [{ description: "งานเดิม", qty: 1, unitPrice: 500_000, vatRateBp: 0 }], createdById: clerk.id });
    const ok = await AP.decideApproval(ctx, qt.id, { userId: mgrU.id }, "APPROVE");
    const st1 = await AP.chainState(ctx, { id: qt.id, docType: "QUOTATION", grandTotal: 500_000 });
    chk("A1.1", "ผู้จัดการอนุมัติ ⇒ ครบสาย", ok.ok && st1.complete, { ok, st1: st1.complete });
    const cust2 = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "ลูกค้าคนอื่น A1", taxId: F.thaiTaxId("010556177771"), branchCode: "00000", address: "x" });
    const up = await acc.updateDocument(tid, SYS, qt.id, { contactId: cust2.id, lines: [{ description: "งานอื่นทั้งหมด", qty: 1, unitPrice: 500_000, vatRateBp: 0 }] });
    const st2 = await AP.chainState(ctx, { id: qt.id, docType: "QUOTATION", grandTotal: 500_000 });
    chk("A1.2", "แก้ผู้ติดต่อ+บรรทัด ยอดเท่าเดิม ⇒ การอนุมัติเดิมไม่นับ (รอขั้นที่ 1)", up.ok && !st2.complete && st2.nextStep === 1, { up, complete: st2.complete, next: st2.nextStep });
    const iss = await acc.issueDocument(tid, SYS, qt.id);
    chk("A1.3", "ออกเอกสารหลังแก้ ⇒ ปฏิเสธ (สายไม่ครบ)", !iss.ok, iss);
    const ok2 = await AP.decideApproval(ctx, qt.id, { userId: mgrU.id }, "APPROVE");
    const st3 = await AP.chainState(ctx, { id: qt.id, docType: "QUOTATION", grandTotal: 500_000 });
    chk("A1.4", "positive control: อนุมัติเนื้อหาใหม่ ⇒ ครบ · ไม่แก้อะไร ⇒ ยังครบ", ok2.ok && st3.complete, { ok2, c: st3.complete });

    console.log("\nA2 ผู้สร้างเอกสารผ่าน REST:");
    const U = await mkStaff("a2", Object.fromEntries(ALL_ACCOUNT.map((k) => [k, true])));
    const kU = await ak.createApiKey({ tenantId: tid }, "A2 key", { scopes: ["account.doc.view", "account.doc.create"], systemId: SYS, createdById: U.id });
    const c = await call("POST", "/documents", kU.rawKey, { type: "QUOTATION", contactId: cust.id, vatMode: "NONE", lines: [{ description: "ผ่าน REST", qty: 1, unitPriceSatang: 10_000, vatRateBp: 0 }] });
    const row = c.status === 200 ? await prisma.accountDocument.findUnique({ where: { id: c.body.data.id }, select: { createdById: true, source: true } }) : null;
    chk("A2.1", "REST สร้างเอกสาร ⇒ createdById = ผู้ออกคีย์ · source API", row?.createdById === U.id && row?.source === "API", { status: c.status, row, err: c.body?.error });
    if (row) {
      const self = await AP.decideApproval(ctx, c.body.data.id, { userId: U.id }, "APPROVE");
      chk("A2.2", "ผู้ออกคีย์อนุมัติเอกสารที่คีย์ตัวเองสร้าง ⇒ ปฏิเสธ (กติกาห้ามอนุมัติของตัวเอง)", !self.ok && /ของตัวเอง/.test(self.reason ?? ""), self);
    }

    console.log("\nA3 เพดานอนุมัติรายคน:");
    const capped = await mkStaff("cap", { "account.doc.issue": true, "account.expense.view": true, "account.expense.create": true, "account.expense.issue": true, "account.expense.approve": true, "account.doc.view": true, "account.doc.approve": true, [PM.APPROVE_CAP_KEY]: 100_000 });
    const kC = await ak.createApiKey({ tenantId: tid }, "A3 key", { scopes: ["account.doc.issue", "account.expense.view", "account.expense.create", "account.expense.issue", "account.expense.approve", "account.doc.view", "account.doc.approve"], systemId: SYS, createdById: capped.id });
    const big = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vJur.id, vatMode: "NONE", lines: [{ description: "ค่าใช้จ่ายใหญ่", qty: 1, unitPrice: 500_000, vatRateBp: 0, accountId: expLedger.id }], createdById: owner.id });
    const issBig = await call("POST", `/documents/${big.id}/issue`, kC.rawKey, {});
    const bigRow = await prisma.accountDocument.findUnique({ where: { id: big.id }, select: { status: true } });
    chk("A3.1", "คีย์ของพนักงานเพดาน ฿1,000 ออกค่าใช้จ่าย ฿5,000 ⇒ 403 · ยังเป็นร่าง", issBig.status === 403 && bigRow?.status === "DRAFT", { status: issBig.status, err: issBig.body?.error, bigRow });
    const small = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vJur.id, vatMode: "NONE", lines: [{ description: "ค่าใช้จ่ายเล็ก", qty: 1, unitPrice: 50_000, vatRateBp: 0, accountId: expLedger.id }], createdById: owner.id });
    const issSmall = await call("POST", `/documents/${small.id}/issue`, kC.rawKey, {});
    chk("A3.2", "positive control: ค่าใช้จ่าย ฿500 (ในเพดาน) ⇒ 200", issSmall.status === 200, { status: issSmall.status, err: issSmall.body?.error });
    const po = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vJur.id, vatMode: "NONE", lines: [{ description: "PO ใหญ่", qty: 1, unitPrice: 500_000, vatRateBp: 0 }], createdById: owner.id });
    const poId = po.id ?? po.docId;
    await exp.submitForApproval(tid, SYS, poId);
    const apPo = await call("POST", `/documents/${poId}/approve`, kC.rawKey, {});
    const poRow = await prisma.accountDocument.findUnique({ where: { id: poId }, select: { status: true } });
    chk("A3.3", "REST อนุมัติ PO ฿5,000 ด้วยคีย์ของพนักงานเพดาน ฿1,000 ⇒ ปฏิเสธ · ยังรออนุมัติ", apPo.status >= 400 && poRow?.status === "AWAITING_APPROVAL", { status: apPo.status, err: apPo.body?.error, poRow });
    const sv2 = await AP.saveApprovalConfig({ role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} }, ctx, { enabled: true, rules: [{ id: "EXP", docTypes: ["EXPENSE"], minSatang: 0, steps: [{ userId: capped.id }] }] });
    const big2 = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vJur.id, vatMode: "NONE", lines: [{ description: "ค่าใช้จ่ายสายอนุมัติ", qty: 1, unitPrice: 500_000, vatRateBp: 0, accountId: expLedger.id }], createdById: owner.id });
    const dec = await AP.decideApproval(ctx, big2.id, { userId: capped.id }, "APPROVE");
    chk("A3.4", "ขั้นสุดท้ายของสายอนุมัติโดยคนที่เพดานต่ำกว่ายอด ⇒ ปฏิเสธ", sv2.ok && !dec.ok && /เพดาน/.test(dec.reason ?? ""), { sv2: sv2.ok, dec });
  }

  // ═══ A4 ═══
  if (on("A4")) {
    console.log("\nA4 เปลี่ยนรหัส/หมวดบัญชีที่มีรายการ:");
    const coa: Any = await import("@/lib/modules/account/coa" as string);
    const mk = await coa.createLedgerV2?.(ctx, { code: "6981", name: "ค่าใช้จ่ายทดสอบ A4", groupPrefix: "6" });
    const ledId = mk?.id as string;
    const fresh = await coa.updateLedgerV2(ctx, ledId, { code: "6982", name: "ค่าใช้จ่ายทดสอบ A4", groupPrefix: "6" });
    chk("A4.1", "positive control: บัญชีที่ยังไม่มีรายการ เปลี่ยนรหัสได้", mk?.ok && fresh.ok, { mk, fresh });
    const gl: Any = await import("@/lib/modules/account/gl" as string);
    const cashL = (await prisma.accountLedger.findFirstOrThrow({ where: { systemId: SYS, code: "1000" }, select: { id: true } })).id;
    await gl.postManualJV(ctx, { date: new Date(), memo: "A4 ลงรายการ", lines: [{ accountId: ledId, debit: 1000, credit: 0 }, { accountId: cashL, debit: 0, credit: 1000 }] });
    const rc = await coa.updateLedgerV2(ctx, ledId, { code: "6983", name: "ค่าใช้จ่ายทดสอบ A4", groupPrefix: "6" });
    const rt = await coa.updateLedgerV2(ctx, ledId, { code: "6982", name: "ค่าใช้จ่ายทดสอบ A4", groupPrefix: "4" });
    const rn = await coa.updateLedgerV2(ctx, ledId, { code: "6982", name: "ชื่อใหม่ A4", groupPrefix: "6" });
    const now = await prisma.accountLedger.findUnique({ where: { id: ledId }, select: { code: true, type: true, name: true } });
    chk("A4.2", "มีรายการแล้ว: เปลี่ยนรหัส ⇒ ปฏิเสธ", !rc.ok && /มีรายการ/.test(rc.fields?.code ?? ""), rc);
    chk("A4.3", "มีรายการแล้ว: เปลี่ยนหมวด (ค่าใช้จ่าย→รายได้) ⇒ ปฏิเสธ", !rt.ok && now?.type === "EXPENSE", { rt, now });
    chk("A4.4", "positive control: แก้ชื่ออย่างเดียวได้", rn.ok && now?.name === "ชื่อใหม่ A4" && now?.code === "6982", { rn, now });
  }

  // ═══ L1 ═══
  if (on("L1")) {
    console.log("\nL1 วงเงินเลขา vs เพดานของคน:");
    const fence: Any = await import("@/lib/ai/account-fence" as string);
    await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { assistantLimits: { CUSTOM: 10_000_000 } } });
    const lim = await fence.assistantLimitFor(tid, SYS, { role: "STAFF", unitAccess: ["*"], permissions: { [PM.APPROVE_CAP_KEY]: 200_000 } }, null);
    chk("L1.1", "ร้านตั้งวงเงินบทบาท ฿100,000 แต่คนนั้นเพดาน ฿2,000 ⇒ ใช้ ฿2,000", lim.limitSatang === 200_000, lim);
    const lim2 = await fence.assistantLimitFor(tid, SYS, { role: "STAFF", unitAccess: ["*"], permissions: {} }, null);
    chk("L1.2", "positive control: ไม่มีเพดานของคน ⇒ ใช้วงเงินของบทบาท", lim2.limitSatang === 10_000_000, lim2);
  }

  // ═══ P — ความเท่ากัน REST ↔ หน้าจอ (R2 กลาง 3 4 6 7 8 10 · R3 กลาง 8 · ของค้างรอบ 2 · ตาราง) ═══
  if (on("P")) {
    console.log("\nP ความเท่ากันของทางเข้า:");
    const key = async (tag: string, scopes: string[], by = owner.id) => (await ak.createApiKey({ tenantId: tid }, `P ${tag}`, { scopes, systemId: SYS, createdById: by })).rawKey as string;
    const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "NONE", lines: [{ description: "P ใบแจ้งหนี้", qty: 1, unitPrice: 100_000, vatRateBp: 0 }], createdById: owner.id });
    await acc.issueDocument(tid, SYS, inv.id);
    const kView = await key("view", ["account.doc.view"]);
    const r3 = await call("POST", `/documents/${inv.id}/remind`, kView, {});
    chk("P3", "documents.remind ด้วยคีย์ doc.view อย่างเดียว ⇒ 403 (ส่งอีเมล = payment.record)", r3.status === 403, { status: r3.status, err: r3.body?.error });
    const kIssue = await key("issue", ["account.doc.view", "account.doc.issue"]);
    const r4 = await call("POST", `/documents/${inv.id}/replace-tax-invoice`, kIssue, { reason: "ทดสอบสิทธิ์ใบแทน" });
    chk("P4", "documents.replace-tax-invoice ด้วยคีย์ที่ไม่มี doc.void ⇒ 403", r4.status === 403, { status: r4.status, err: r4.body?.error });
    const kRec = await key("rec", ["account.reconcile", "account.finance.manage"]);
    const r6 = await call("POST", `/reconcile/${ym}/reopen`, kRec, { financeId: bank.id, reason: "ทดสอบเปิดกลับ" });
    chk("P6", "reconcile.reopen ด้วยคีย์กระทบยอด (ไม่มี period.reopen) ⇒ 403", r6.status === 403, { status: r6.status, err: r6.body?.error });
    const kExpView = await key("expview", ["account.expense.view"]);
    const r7 = await call("GET", "/payment-files", kExpView);
    chk("P7", "payment-files.list ด้วยคีย์ expense.view อย่างเดียว ⇒ 403 (เลขบัญชีผู้ขาย)", r7.status === 403, { status: r7.status });
    const w0 = await call("POST", "/webhooks", ownerKey.rawKey, { url: "https://example.invalid/hook", events: [] });
    const w1 = await call("POST", "/webhooks", ownerKey.rawKey, { url: "https://example.invalid/hook", events: ["account.document.issued", "hr.payroll.paid"] });
    const w2 = await call("POST", "/webhooks", ownerKey.rawKey, { url: "https://example.invalid/hook", events: ["account.document.issued"] });
    chk("P8.1", "webhooks.create: ทุกเหตุการณ์ (ว่าง) / มีเหตุการณ์ระบบอื่น ⇒ 422 · บัญชีล้วน ⇒ 200", w0.status === 422 && w1.status === 422 && w2.status === 200, { w0: w0.status, w1: w1.status, w2: w2.status, e: w2.body?.error });
    const wh: Any = await import("@/lib/webhooks/service" as string);
    const other = await wh.createEndpoint({ tenantId: tid }, { url: "https://example.invalid/crm", events: ["crm.deal.won"] });
    const list = await call("GET", "/webhooks", ownerKey.rawKey);
    const patchOther = await call("PATCH", `/webhooks/${other.id}`, ownerKey.rawKey, { active: false });
    chk("P8.2", "ปลายทางของระบบอื่น: ไม่อยู่ในรายการ REST บัญชี · แก้ = 404", !(list.body?.data ?? []).some((x: Any) => x.id === other.id) && patchOther.status === 404, { inList: (list.body?.data ?? []).map((x: Any) => x.id), patch: patchOther.status });
    const kCheque = await key("cheque", ["account.cheque.manage", "account.doc.view"]);
    const r10 = await call("POST", "/cheques", kCheque, { direction: "IN", chequeNo: "P10-001", bankName: "กสิกรไทย", chequeDate: `${ym}-05`, amountSatang: 100_000, documentId: inv.id });
    chk("P10", "cheques.create ผูกเอกสารด้วยคีย์ที่ไม่มี payment.record ⇒ 403", r10.status === 403, { status: r10.status, err: r10.body?.error });
    const kGrp = await key("grp", ["account.doc.view", "account.doc.create"]);
    const inv2 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "NONE", lines: [{ description: "P ใบที่ 2", qty: 1, unitPrice: 50_000, vatRateBp: 0 }], createdById: owner.id });
    await acc.issueDocument(tid, SYS, inv2.id);
    const rg = await call("POST", "/documents", kGrp, { type: "BILLING_NOTE", contactId: cust.id, childIds: [inv.id, inv2.id] });
    chk("P11", "สร้างใบวางบิล (สร้าง = ออกทันที) ด้วยคีย์ที่ไม่มี doc.issue ⇒ 403", rg.status === 403, { status: rg.status, err: rg.body?.error });
    const kExp = await key("exponly", ["account.expense.view", "account.expense.create"]);
    const ex = await call("POST", "/documents", kExp, { type: "EXPENSE", contactId: vJur.id, vatMode: "NONE", lines: [{ description: "ฝั่งจ่ายล้วน", qty: 1, unitPriceSatang: 10_000, vatRateBp: 0, accountId: expLedger.id }] });
    const exGet = ex.status === 200 ? await call("GET", `/documents/${ex.body.data.id}`, kExp) : { status: 0 };
    const revGet = await call("GET", `/documents/${inv.id}`, kExp);
    const exPatch = ex.status === 200 ? await call("PATCH", `/documents/${ex.body.data.id}`, kExp, { note: "แก้ด้วยคีย์ฝั่งจ่าย" }) : { status: 0 };
    chk("P12", "คีย์ฝั่งรายจ่ายล้วน: สร้าง/อ่าน/แก้เอกสารฝั่งจ่ายผ่าน op ทั่วไปได้ (200) · เอกสารฝั่งรายรับ = 404", ex.status === 200 && exGet.status === 200 && exPatch.status === 200 && revGet.status === 404, { ex: ex.status, exErr: ex.body?.error, get: exGet.status, patch: exPatch.status, rev: revGet.status });
    // ของค้างรอบ 2 — ด่านฝั่งของการนำเข้า (หน้า/action/REST ใช้ assertImportSide ตัวเดียวกัน)
    const kImp = await key("import", ["account.import", "account.doc.view"]);
    const csv = "docNo,date,contact,amount\nX-1,2026-09-01,ผู้ขาย,100\n";
    const ie = await call("POST", "/import/preview", kImp, { kind: "documents_expense", text: csv });
    const ir = await call("POST", "/import/preview", kImp, { kind: "documents_revenue", text: csv });
    chk("P-IMP", "นำเข้าเอกสารฝั่งจ่ายด้วยคีย์ที่ดูฝั่งจ่ายไม่ได้ ⇒ 403 · ฝั่งรายรับไม่ถูกด่านฝั่งปฏิเสธ (positive control)", ie.status === 403 && ir.status !== 403, { ie: ie.status, ir: ir.status, irErr: ir.body?.error?.code });
    // R3 กลาง 8 — รับข้อเสนอที่จะบันทึกรับเงิน ต้องมี payment.record
    const bm: Any = await import("@/lib/modules/account/bank-match" as string);
    const st = await prisma.accountBankStatement.create({ data: { tenantId: tid, systemId: SYS, financeId: bank.id, periodKey: ym, source: "GENERIC", fileName: "p.csv", closingBalanceSatang: 0 } });
    const ln = await prisma.accountBankStatementLine.create({ data: { statementId: st.id, tenantId: tid, systemId: SYS, financeId: bank.id, seq: 1, txDate: day(ym, 6), description: "โอนจากลูกค้า", amountSatang: 50_000, fingerprint: `p-${stamp}`, suggestedKind: "DOCUMENT", suggestedDocumentId: inv2.id } });
    const noPay = await bm.acceptProposal(ctx, ln.id, owner.id, (a: string) => a === "account.reconcile");
    const paid0 = await prisma.accountDocumentPayment.count({ where: { documentId: inv2.id, voidedAt: null } });
    chk("R3-8", "รับข้อเสนอที่บันทึกรับเงินด้วยสิทธิ์กระทบยอดอย่างเดียว ⇒ ปฏิเสธ · ไม่มีการรับเงินเกิด", !noPay.ok && /บันทึกรับ\/จ่ายเงิน/.test(noPay.reason ?? "") && paid0 === 0, { noPay, paid0 });
    const yesPay = await bm.acceptProposal(ctx, ln.id, owner.id, () => true);
    chk("R3-8b", "positive control: มี payment.record ⇒ รับข้อเสนอได้", yesPay.ok === true, yesPay);
  }

  // ═══ L — ต่ำ ═══
  if (on("L")) {
    console.log("\nL ข้อต่ำ:");
    const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "NONE", lines: [{ description: "L ใบแจ้งหนี้", qty: 1, unitPrice: 100_000, vatRateBp: 0 }], createdById: owner.id });
    await acc.issueDocument(tid, SYS, inv.id);
    const l1 = await acc.ensurePublicTaxInvoiceLink(tid, SYS, inv.id);
    const rv = await call("POST", `/documents/${inv.id}/public-link/revoke`, ownerKey.rawKey, { rotate: true });
    const after = await prisma.accountDocument.findUnique({ where: { id: inv.id }, select: { publicToken: true } });
    chk("L-PL", "เพิกถอน/หมุนลิงก์สาธารณะ: token เดิมใช้ไม่ได้ · ได้ลิงก์ใหม่", l1.ok && rv.status === 200 && after?.publicToken && after.publicToken !== l1.token && (await prisma.accountDocument.count({ where: { publicToken: l1.token } })) === 0, { rv: rv.status, err: rv.body?.error });
    const sysSvc: Any = await import("@/lib/modules/system/service" as string);
    const SYS3 = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชีเล่มสาม S2A")).id as string;
    const foreign = await acc.createContact({ tenantId: tid, systemId: SYS3, kind: "CUSTOMER", legalType: "PERSON", name: "คนของเล่มอื่น" });
    const cl: Any = await import("@/lib/modules/account/contacts-list" as string);
    const grp = await prisma.accountContactGroup.create({ data: { tenantId: tid, systemId: SYS, name: `กลุ่ม L ${stamp}` } });
    const add = await cl.addContactsToGroup(ctx, grp.id, [foreign.id, cust.id]);
    const mem = await prisma.accountContactGroupMember.findMany({ where: { groupId: grp.id }, select: { contactId: true } });
    chk("L-GRP", "เพิ่มสมาชิกกลุ่ม: ผู้ติดต่อของสมุดอื่นถูกตัดทิ้ง · ของสมุดนี้เข้าได้", add.added === 1 && mem.length === 1 && mem[0].contactId === cust.id, { add, mem });
    const pa: Any = await import("@/lib/modules/account/print-assets" as string);
    const gif = await pa.saveSignatureImage(ctx, "stamp", { data: new Uint8Array(Buffer.from("GIF89a-not-a-png-at-all")), contentType: "image/png", filename: "x.png" }, owner.id);
    chk("L-MIME", "อัปโหลดตราประทับที่ประกาศเป็น PNG แต่ไบต์ไม่ใช่ PNG ⇒ ปฏิเสธ", gif.ok === false, gif);
    const badReq = async (ip: string) => {
      const req = new Request("http://x/api/v1/account/ping", { headers: { authorization: "Bearer shark_bad_key_for_test", "x-real-ip": ip } });
      return (await route.GET(req, { params: Promise.resolve({ path: ["ping"] }) })).status as number;
    };
    const ip = `198.51.100.${(Date.now() % 200) + 1}`;
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) codes.push(await badReq(ip));
    chk("L-RL", "คีย์ผิด 31 ครั้ง/นาทีจาก IP เดียว ⇒ 30 ครั้งแรก 401 · ครั้งที่ 31 = 429", codes.slice(0, 30).every((c) => c === 401) && codes[30] === 429, codes.slice(-3));
    const jv: Any = await import("@/lib/modules/account/journal-v2" as string);
    const att = await prisma.accountAttachment.create({ data: { tenantId: tid, systemId: SYS, documentId: inv.id, fileName: "ของเอกสาร.pdf", fileUrl: "local://x", mimeType: "application/pdf", sizeBytes: 10 } }).catch((e: unknown) => ({ id: "", err: String(e) }));
    if (att.id) {
      const cashL = (await prisma.accountLedger.findFirstOrThrow({ where: { systemId: SYS, code: "1000" }, select: { id: true } })).id;
      const r = await jv.createManualEntry(ctx, { date: `${ym}-10`, memo: "L ยึดไฟล์แนบ", lines: [{ accountId: expLedger.id, debit: 1000, credit: 0 }, { accountId: cashL, debit: 0, credit: 1000 }], attachmentIds: [att.id], postedById: owner.id });
      const a2 = await prisma.accountAttachment.findUnique({ where: { id: att.id }, select: { refType: true, documentId: true } });
      chk("L-JVATT", "JV มือยึดไฟล์แนบของเอกสารอื่นไม่ได้ (ไฟล์ยังผูกเอกสารเดิม)", r.ok && a2?.refType == null && a2?.documentId === inv.id, { r: r.ok ? "ok" : r, a2 });
    } else chk("L-JVATT", "ฟิกซ์เจอร์ไฟล์แนบ", false, att);
    const pol: Any = await import("@/lib/modules/account/policy" as string);
    await pol.savePolicy(ctx, { lockBeforeDate: day(ym, 1) });
    const kSet = await ak.createApiKey({ tenantId: tid }, "L settings", { scopes: ["account.settings.manage"], systemId: SYS, createdById: owner.id });
    const clr = await call("PATCH", "/settings/policy", kSet.rawKey, { lockBeforeDate: null });
    const polAfter = await pol.getPolicy(ctx);
    chk("L-LOCK", "ล้างวันล็อกด้วยคีย์ settings.manage (ไม่มี period.reopen) ⇒ 403 · วันล็อกยังอยู่", clr.status === 403 && !!polAfter.lockBeforeDate, { status: clr.status, lock: polAfter.lockBeforeDate });
    await pol.savePolicy(ctx, { lockBeforeDate: null });
    // R3 กลาง 14 — คีย์ PII ชุดเดียว
    const pk: Any = await import("@/lib/ai/pii-keys" as string);
    const sec: Any = await import("@/lib/ai/secretary/actions" as string);
    const keysOk = ["taxId", "accountNo", "promptpayId", "bankAccountNumber", "เลขผู้เสียภาษี", "เลขที่บัญชี"].every((k) => pk.isPiiKey(k) && sec.isPiiKey(k)) && !pk.isPiiKey("docNo") && !pk.isPiiKey("id");
    chk("R3-14a", "ตัวปิดบังผล AI และเลขาใช้รายการคีย์ PII ชุดเดียว (เลขภาษี · เลขบัญชี · พร้อมเพย์ · คีย์ไทย)", keysOk, null);
    const tools: Any = await import("@/lib/ai/tools" as string);
    const aiActor: Any = await import("@/lib/ai/actor" as string);
    const ownerAi = aiActor.aiMemberActor(tid, owner.id, { role: "OWNER", unitAccess: ["*"], permissions: {} });
    const outC = String(await tools.runTool({ tenantId: tid, actor: ownerAi, systemId: SYS }, "account_get_contact", { id: vJur.id }));
    const rawTax = (await prisma.accountContact.findUnique({ where: { id: vJur.id }, select: { taxId: true } }))?.taxId ?? "";
    chk("R3-14b", "ผลเครื่องมือ account_get_contact ที่ส่งโมเดล: เลขผู้เสียภาษีถูกปิด (เหลือ 2 ตัวท้าย)", rawTax.length === 13 && !outC.includes(rawTax) && outC.includes(rawTax.slice(-2)), outC.slice(0, 300));
    // R3 กลาง 15 — financial_summary ไม่นับร่าง
    const draft = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vJur.id, issueDate: new Date(), vatMode: "NONE", lines: [{ description: "ร่าง 777", qty: 1, unitPrice: 77_700_00, vatRateBp: 0, accountId: expLedger.id }], createdById: owner.id });
    const fs = String(await tools.runTool({ tenantId: tid, actor: ownerAi, systemId: SYS }, "financial_summary", {}));
    chk("R3-15", "financial_summary ไม่นับค่าใช้จ่ายร่าง (777,000)", !!draft.id && !/777000|777,000/.test(fs), fs.slice(0, 300));
    // มติข้อ 12 + ของค้างรอบ 2
    const dh: Any = await import("@/lib/modules/account/dashboard-home" as string);
    chk("V12", "การ์ดเงินสดหน้าหลัก = finance.manage หรือ report.view", dh.dashHomeVisibility((a: string) => a === "account.report.view").cash === true && dh.dashHomeVisibility((a: string) => a === "account.doc.view").cash === false, null);
    const na: Any = await import("@/lib/modules/account/nav-access" as string);
    const salesAuth = { user: { id: "x" }, active: { role: "STAFF", unitAccess: ["*"], permissions: { "account.doc.view": true, "account.doc.create": true } } };
    const groups = na.accountNavFor(salesAuth, "/b", true).groups.map((g: Any) => g.key);
    chk("NAV", "แถบบัญชีของผู้ที่ดูฝั่งจ่ายไม่ได้: ไม่มีแท็บ \"รายจ่าย\" · เอกสารประจำยังอยู่ในแท็บรายรับ", !groups.includes("expense") && groups.includes("revenue"), groups);
    const lr: Any = await import("@/lib/modules/kanban/link-resolvers" as string);
    const spec = (lr.LINK_TYPES ?? lr.LINK_RESOLVERS ?? lr.default)?.ACCOUNT_DOC;
    if (spec) {
      const kActor = { userId: "x", role: "STAFF", unitAccess: ["*"], permissions: { "account.doc.view": true } };
      chk("KANBAN", "การ์ดบอร์ดงาน: เอกสารฝั่งจ่ายซ่อนจากผู้ที่มีแค่ doc.view · ฝั่งรายรับเห็น", spec.canView(kActor, { title: "x", accountExpenseSide: true }) === false && spec.canView(kActor, { title: "x", accountExpenseSide: false }) === true, null);
    }
    const sb = await cl.loadContactsSidebar(ctx);
    await exp.issueExpenseDoc(tid, SYS, (await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vJur.id, vatMode: "NONE", lines: [{ description: "ค้างจ่าย", qty: 1, unitPrice: 30_000, vatRateBp: 0, accountId: expLedger.id }], createdById: owner.id })).id);
    const pageNo = await cl.listContactsPage(ctx, { q: "รับเหมา", group: "all", page: 1, pageSize: 20 }, sb, undefined, { revenue: true, expense: false });
    const pageYes = await cl.listContactsPage(ctx, { q: "รับเหมา", group: "all", page: 1, pageSize: 20 }, sb);
    const rowNo = pageNo.rows.find((r: Any) => r.id === vJur.id);
    const rowYes = pageYes.rows.find((r: Any) => r.id === vJur.id);
    chk("CONTACTS", "รายชื่อผู้ติดต่อ: ผู้ที่ดูฝั่งจ่ายไม่ได้ไม่เห็นยอดค้างจ่าย/เอกสารล่าสุดฝั่งจ่าย (positive control: ผู้ดูได้เห็น)", rowNo?.payableSatang === 0 && (rowNo?.lastDoc == null || !["EXPENSE", "PURCHASE"].includes(rowNo.lastDoc.docType)) && (rowYes?.payableSatang ?? 0) > 0, { rowNo: rowNo && { p: rowNo.payableSatang, d: rowNo.lastDoc?.docType }, rowYes: rowYes?.payableSatang });
  }

  // ═══ S — โครงสร้าง (server action ที่ต้องมี session) ═══
  if (on("S")) {
    console.log("\nS ด่านของ server action (อ่านโค้ด):");
    const { readFileSync } = await import("node:fs");
    const src = (p: string) => readFileSync(p, "utf8");
    const cheque = src("src/app/app/sys/[id]/account/cheque/actions.ts");
    chk("S10", "หน้าจอเช็ค: ฝาก/ผ่าน/เด้ง/ยกเลิก ตรวจคีย์เฉพาะขั้น · ผูกเอกสาร = payment.record", /assertAccountCan\(auth, action\)/.test(cheque) && /documentId"\)\) assertAccountCan\(auth, "account\.payment\.record"\)/.test(cheque), null);
    const asset = src("src/app/app/sys/[id]/account/assets/actions.ts");
    chk("S9", "หน้าจอจำหน่ายสินทรัพย์: asset.dispose (+ asset.writeoff เมื่อตัดจำหน่าย)", /assertAccountCan\(auth, "account\.asset\.dispose"\)/.test(asset) && /WRITE_OFF"\) assertAccountCan\(auth, "account\.asset\.writeoff"\)/.test(asset), null);
    const books = src("src/app/app/sys/[id]/account/export/books/route.ts");
    chk("S20", "ZIP สมุด: journal.view + doc.view + expense.view (+ document.manage เมื่อมีไฟล์แนบ) · เพดาน · log เฉพาะ ?download=1", ["account.journal.view", "account.doc.view", "account.expense.view", "account.document.manage"].every((k) => books.includes(`"${k}"`)) && /checkRateLimitDb/.test(books) && /download"\) === "1"\) await logTenantDeletion/.test(books), null);
    const cp = src("src/app/app/sys/[id]/account/accountant/closing-pack/route.ts");
    chk("S20b", "ชุดปิดบัญชี: ต้องมี tax.view ด้วย", /account\.tax\.view/.test(cp), null);
    const t6 = src("src/lib/modules/account/t6-actions.ts");
    chk("S-R4L2", "ตัดสินการอนุมัติบนหน้าจอ = doc.approve (ตามฝั่ง)", /assertAccountCanDocId\(auth, "account\.doc\.approve"/.test(t6), null);
    const up = src("src/app/app/sys/[id]/account/settings/advanced/upload/route.ts");
    chk("S-ORIGIN", "อัปโหลดรูปตรวจ Origin", /headers\.get\("origin"\)/.test(up), null);
  }
} catch (e) {
  findings.push(`CRASH ${e instanceof Error ? e.stack : String(e)}`);
  console.log("💥", e);
} finally {
  if (prismaRef) await F.keepOrPurge(prismaRef, tid, process.env.KEEP === "1");
}
console.log(`\nผ่าน ${passed} · ตก ${findings.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: passed + findings.length, passed, findings })}`);
process.exit(findings.length ? 1 : 0);
