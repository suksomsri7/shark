// QC — CRM ใบ ง-E1+E2 · ระยะรอ 7 วันก่อนลบข้อมูลส่วนบุคคลของผู้ติดต่อ (ชั้นบริการ)
// เกณฑ์: ledger/native-plan/crm/briefs/D-erase-wait-design.md ("ข้อสอบขั้นต่ำ") + D-E1E2-notes.md · รหัสข้อ: D1-T เวลา · D1-R ขอ/ยกเลิก/รายการ ·
//   D1-E ลบจริง · D1-M สมาชิก · D1-X ชนกัน · D1-H กั้นระหว่างรอ
//
// เวลา = ฉีด `now` เข้าตัวขอ/ตัวรัน (ไม่รอเวลาจริง) · ตัวรันทุกครั้งจำกัด `tenantIds` = ร้านของชุดนี้ ⇒ ไม่แตะคำขอของร้านอื่นในฐานร่วม
// "ชนจริง" = ธุรกรรมของข้อสอบถือล็อกแถวผู้ติดต่อไว้ → ยิงสองทางตามลำดับจนฐานยืนยันว่ารอล็อก → ปล่อย
// ทุกอย่างอยู่ในร้านชั่วคราว (slug `qc-ncrmd1-<rand>-*`) ที่สร้างเองและลบเมื่อจบ
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-d1
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
delete process.env.OPS_ALERT_EMAIL; // ข้อ "ใหญ่เกิน" ลง OpsEvent ERROR — ห้ามมีอีเมลออกจริง
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 1100) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => { cks.push({ id, ok: !!ok, sev: s }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`); };
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ncrmd1-${rand}`;
const TENANTS: string[] = [], USERS: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const DAY = 86_400_000;
type Res = { ok: boolean; v: Any; code?: string; msg?: string };
const call = async (fn: () => Promise<unknown>): Promise<Res> => { try { return { ok: true, v: await fn() }; } catch (e) { const x = e as Any; return { ok: false, v: null, code: x?.code ?? x?.name, msg: String(x?.message ?? e).slice(0, 300) }; } };
const refused = (r: Res, ...codes: string[]) => !r.ok && codes.includes(r.code ?? "");

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const shared = (await import("@/lib/modules/crm/privacy-shared" as string)) as Any;
  const CRM = (await import("@/lib/modules/crm" as string)) as Any;
  const member = (await import("@/lib/modules/member" as string)) as Any;
  const { eraseWait: W, privacy: PRIV, consents, contacts, sequences, companies, portal } = CRM;

  // ════════════════════════════ T การนับเวลา (ล้วน ๆ ไม่แตะฐาน) ════════════════════════════
  {
    const th = (s: string) => new Date(`${s}+07:00`);
    const rows: [string, string, string][] = [
      ["2027-01-01T15:00:00", "2027-01-08", "2027-01-09"], ["2027-01-01T23:59:59.999", "2027-01-08", "2027-01-09"], ["2027-01-02T00:01:00", "2027-01-09", "2027-01-10"],
      ["2027-01-02T00:00:00", "2027-01-09", "2027-01-10"], ["2026-12-28T06:30:00", "2027-01-04", "2027-01-05"], ["2027-02-24T23:59:00", "2027-03-03", "2027-03-04"], ["2028-02-24T00:01:00", "2028-03-02", "2028-03-03"],
    ];
    const bad = rows.filter(([at, until, on]) => { const d = shared.eraseDueAt(th(at)) as Date; return d.getTime() !== th(`${on}T00:00:00`).getTime() || !same(shared.eraseDays(d), { cancelUntil: until, eraseOn: on }); });
    chk("D1-T1", "ยกเลิกได้ถึงสิ้นวันที่ 7 ถัดไป (เวลาไทย) · ลบหลังเที่ยงคืนนั้น — ตัวอย่างในแบบ · 23:59/00:01 · ข้ามเดือน/ปี/ก.พ. 28–29 วัน", bad.length === 0, bad.map((b) => [b, shared.eraseDueAt(th(b[0]))]));
    let min = Infinity, max = 0;
    for (let t = Date.UTC(2026, 11, 1); t < Date.UTC(2028, 3, 1); t += 17 * 60_000 + 13) { const w = (shared.eraseDueAt(new Date(t)) as Date).getTime() - t; min = Math.min(min, w); max = Math.max(max, w); }
    chk("D1-T2", "กวาดทุก ~17 นาทีตลอด 16 เดือน: ไม่เคยน้อยกว่า 168 ชม. และไม่เกิน 192 ชม.", min >= 168 * 3_600_000 && max <= 192 * 3_600_000, { minH: min / 3_600_000, maxH: max / 3_600_000 });
  }

  // ═══ ร้าน · คน ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `ง1ทดสอบ ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const mkSys = async (t: string, crm: Any) => { const id = (await createSystem(t, "CRM", `งานขาย ${rand}`)).id as string; await P.appSystem.update({ where: { id }, data: { settings: { crm } } }); return id; };
  const T = await mkTenant("a"); const TB = await mkTenant("b");
  const SYS = await mkSys(T, { uiVersion: 2, bridgesEnabled: false, portal: { enabled: true, loginMethods: ["EMAIL_OTP"], showDeals: false, allowIssue: false, issueBoardId: null } });
  const SYS2 = await mkSys(T, { uiVersion: 1, bridgesEnabled: false }); const SYSB = await mkSys(TB, { uiVersion: 2, bridgesEnabled: false });
  const MEM = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const who = {} as Record<string, { id: string; role: string; permissions: Any }>;
  const mkUser = async (k: string, t: string, role: string, permissions: Any) => { const u = await P.user.create({ data: { email: `${TAG}-${k}@qc.invalid`, name: `คน${k} ${rand}` } }); USERS.push(u.id); await P.membership.create({ data: { userId: u.id, tenantId: t, role, permissions, unitAccess: ["*"], acceptedAt: new Date() } }); who[k] = { id: u.id, role, permissions }; };
  const DEL = { "crm.contact.read": true, "crm.contact.delete": true };
  await mkUser("owner", T, "OWNER", {}); await mkUser("mgr", T, "MANAGER", {}); await mkUser("mgrp", T, "MANAGER", { "member.privacy.manage": true });
  await mkUser("sale", T, "STAFF", { "crm.contact.read": true }); await mkUser("del", T, "STAFF", DEL); await mkUser("delm", T, "STAFF", { ...DEL, "member.customer.delete": true });
  await mkUser("delp", T, "STAFF", { ...DEL, "member.customer.delete": true, "member.privacy.manage": true }); await mkUser("gone", T, "MANAGER", {}); await mkUser("ownerb", TB, "OWNER", {});
  const act = (k: string) => ({ userId: who[k]!.id, role: who[k]!.role, unitAccess: ["*"], permissions: who[k]!.permissions });
  const cx = (k = "owner", systemId = SYS, tenantId = T) => ({ tenantId, systemId, actorUserId: who[k]!.id });
  const deps = { del: async () => undefined };
  const WHY = `ลูกค้าขอลบทางโทรศัพท์ ${TAG}`;
  let n = 0;
  const mk = async (x: Any = {}) => {
    n += 1; const name = `ลูกค้าเลขที่${n} ${rand}`; const phone = `08${String(10_000_000 + ((parseInt(rand, 16) + n * 7919) % 89_999_999))}`; const email = `d${n}-${rand}@qc.invalid`;
    const partyId = (await P.party.create({ data: { tenantId: x.tenantId ?? T, name, kind: "PERSON", phone, email } })).id;
    return (await P.crmContact.create({ data: { tenantId: T, systemId: SYS, name, firstName: name, phone, email, partyId, lineUserId: `U${rand}${n}`, ownerUserId: who.sale!.id, lastActivityAt: new Date(), ...x } })) as Any;
  };
  const mkMember = async () => { n += 1; const name = `สมาชิกเลขที่${n} ${rand}`; const phone = `09${String(10_000_000 + ((parseInt(rand, 16) + n * 7919) % 89_999_999))}`; return (await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name, phone } })) as Any; };
  const ask = (k: string, contactId: string, at?: Date, c = cx(k)) => call(() => W.requestContactErase(c, act(k), { contactId, confirm: true, reason: WHY, via: "QC" }, at ? { now: at } : undefined));
  const undo = (k: string, contactId: string) => call(() => W.cancelContactErase(cx(k), act(k), { contactId, reason: "ลูกค้าเปลี่ยนใจไม่ลบแล้ว" }));
  const run = (now: Date, x: Any = {}) => W.runDueErasures({ now, tenantIds: [T], deps, ...x }) as Promise<Any>;
  const jobsOf = (contactId: string) => P.crmImportJob.findMany({ where: { tenantId: T, kind: "CONTACT_ERASE", options: { path: ["contactId"], equals: contactId } }, orderBy: { createdAt: "asc" } }) as Promise<Any[]>;
  const erasedRows = (contactId: string) => P.auditLog.findMany({ where: { tenantId: T, action: "crm.contact.erase", targetId: contactId } }) as Promise<Any[]>;
  const contactOf = (id: string) => P.crmContact.findUnique({ where: { id } }) as Promise<Any>;
  const custOf = (id: string) => P.customer.findUnique({ where: { id } }) as Promise<Any>;
  const isGone = async (c: Any) => { const r = await contactOf(c.id); return r.name === shared.CRM_ERASED_NAME && r.phone === null && r.email === null && (await erasedRows(c.id)).length === 1; };
  const intact = async (c: Any) => { const r = await contactOf(c.id); return r.name === c.name && r.phone === c.phone && r.email === c.email && r.archivedAt === null && (await erasedRows(c.id)).length === 0; };
  const dueOf = (r: Res) => new Date(r.v.eraseAfter);
  const late = (r: Res) => new Date(dueOf(r).getTime() + 3.67 * 3_600_000); // รอบ 03:40 ไทย

  // ════════════════════════════ R ขอ · ยกเลิก · รายการ ════════════════════════════
  {
    const c = await mk(); const cust = await mkMember(); await P.crmContact.update({ where: { id: c.id }, data: { memberCustomerId: cust.id } });
    const activity = await P.crmActivity.create({ data: { tenantId: T, systemId: SYS, type: "NOTE", title: `คุยกับ ${c.name}`, body: `โทร ${c.phone}`, contactId: c.id, ownerUserId: who.sale!.id } });
    const mail = await P.crmEmailMessage.create({ data: { tenantId: T, systemId: SYS, contactId: c.id, direction: "OUT", status: "SENT", fromAddr: "shop@qc.invalid", toAddrs: [c.email], subject: `เรียน ${c.name}`, bodyText: "เนื้อจดหมาย", messageId: `<${rand}@qc>`, threadKey: `${TAG}-th`, trackTokenHash: `${TAG}-tok` } });
    const consent = await P.crmContactConsent.create({ data: { tenantId: T, systemId: SYS, contactId: c.id, channel: "EMAIL", granted: true, source: "STAFF", note: c.name } });
    const snap = async () => JSON.stringify([await contactOf(c.id), await custOf(cust.id), await P.party.findUnique({ where: { id: c.partyId } }), await P.crmActivity.findUnique({ where: { id: activity.id } }), await P.crmEmailMessage.findUnique({ where: { id: mail.id } }), await P.crmContactConsent.findUnique({ where: { id: consent.id } }), await P.memberPrivacyRequest.count({ where: { tenantId: T, customerId: cust.id } })]);
    const before = await snap();

    const noConfirm = await call(() => W.requestContactErase(cx(), act("owner"), { contactId: c.id, reason: WHY })); const short = await call(() => W.requestContactErase(cx(), act("owner"), { contactId: c.id, confirm: true, reason: "ลบ" }));
    chk("D1-R1", "ไม่ยืนยัน/เหตุผลสั้น = ปฏิเสธ ไม่มีคำขอ", refused(noConfirm, "CONFIRM_REQUIRED") && refused(short, "VALIDATION") && (await jobsOf(c.id)).length === 0, { noConfirm, short });

    const many = await Promise.all(Array.from({ length: 10 }, () => ask("owner", c.id)));
    const jobs = await jobsOf(c.id); const reqAudit = await P.auditLog.findMany({ where: { tenantId: T, action: "crm.contact.erase_requested", targetId: c.id } });
    chk("D1-R2", "ขอพร้อมกัน 10 ทาง = คำขอเดียว วันเดียว หลักฐานเดียว", many.every((r) => r.ok) && jobs.length === 1 && reqAudit.length === 1 && many.filter((r) => r.v.already === false).length === 1 && new Set(many.map((r) => `${r.v.requestId}|${r.v.eraseAfter}`)).size === 1, { jobs: jobs.length, audits: reqAudit.length, r: many.map((x) => x.v ?? x.code) });
    const r0 = many.find((r) => r.v?.already === false)!;
    chk("D1-R3", "รูปแถว: QUEUED · ผู้ขอ · กำหนดลบ · สิทธิ์/สมาชิกที่จดไว้ · หลักฐานเป็นชื่อผู้ขอ", jobs[0]?.status === "QUEUED" && jobs[0]?.createdById === who.owner!.id && same(Object.keys(jobs[0]?.options ?? {}).sort(), ["contactId", "dueAt", "memberAllowed", "memberCustomerIds", "reason", "source", "via"]) && jobs[0].options.memberAllowed === true && same(jobs[0].options.memberCustomerIds, [cust.id]) && reqAudit[0]?.actorId === who.owner!.id && r0.v.memberWillErase === true, jobs[0]);
    const notes = (await P.appNotification.findMany({ where: { tenantId: T, title: "มีคำขอลบข้อมูลลูกค้า" } })) as Any[];
    chk("D1-R4", "แจ้งในแอปถึงเจ้าของร้านและผู้ดูแลคนละใบ ไม่มีชื่อ/เบอร์/อีเมลลูกค้า", same(notes.map((x) => x.recipientUserId).sort(), [who.owner!.id, who.sale!.id].sort()) && notes.every((x) => ![c.name, c.phone, c.email].some((s) => `${x.title}${x.body}`.includes(s))), notes);

    const again = await ask("mgr", c.id, new Date(Date.now() + 3 * DAY));
    chk("D1-R5", "ขอซ้ำภายหลังโดยอีกคน = คำขอเดิม วันเดิม (ไม่นับใหม่)", again.ok && again.v.already === true && again.v.requestId === r0.v.requestId && again.v.eraseAfter === r0.v.eraseAfter, again);

    const s1 = await run(new Date(dueOf(r0).getTime() - 1000));
    chk("D1-E1", "ก่อนครบกำหนด 1 วินาที: ตัวรันไม่จองและไม่แตะแถวใด — ผู้ติดต่อ · สมาชิกที่ผูก · Party · กิจกรรม · จดหมาย · ความยินยอม เท่าเดิมทุกไบต์", s1.claimed === 0 && (await snap()) === before && (await jobsOf(c.id))[0].status === "QUEUED", { s1, same: (await snap()) === before });
    const list = await call(() => W.listEraseRequests(cx(), act("owner"), {}));
    const item = list.v?.items?.find((x: Any) => x.contactId === c.id);
    chk("D1-R6", "รายการ: มีคำขอนี้พร้อมชื่อผู้ขอและวัน · ไม่มีเหตุผลที่พิมพ์", item?.state === "WAITING" && item.contactName === c.name && item.requestedById === who.owner!.id && item.requestedByName === `คนowner ${rand}` && item.overdue === false && !JSON.stringify(list.v).includes(WHY), list);
    const s2 = await run(dueOf(r0)); const [j2] = await jobsOf(c.id);
    chk("D1-E2", "ครบกำหนดพอดี: ลบ · คำขอ DONE ในคราวเดียว · เหตุผลหายจากแถวคำขอ · สมาชิกที่จดไว้ถูกลบ", s2.erased === 1 && (await isGone(c)) && j2.status === "DONE" && j2.leaseUntil === null && j2.options.reason === undefined && j2.result?.closedBy === "DUE" && (await custOf(cust.id)).status === "CLOSED", { s2, j2, cust: (await custOf(cust.id)).status });
    const [ea] = await erasedRows(c.id);
    chk("D1-E3", "หลักฐานการลบเป็นชื่อผู้ขอ พร้อมเหตุผลที่ให้ไว้ตอนขอ", ea?.actorId === who.owner!.id && ea?.actorType === "USER" && ea?.after?.reason === WHY && ea?.after?.source === "REQUEST", ea);
    const [afterErase, reAsk, rerun] = [await undo("owner", c.id), await ask("owner", c.id), await run(late(r0))];
    chk("D1-R7", "ลบไปแล้ว: ยกเลิก/ขอใหม่ได้คำตอบว่าลบไปแล้ว · ตัวรันรอบถัดไปไม่ทำอะไร", refused(afterErase, "CONFLICT") && /ลบไปแล้ว/.test(afterErase.msg ?? "") && refused(reAsk, "CONFLICT") && rerun.claimed === 0 && (await erasedRows(c.id)).length === 1, { afterErase, reAsk, rerun });
  }
  {
    const c = await mk(); const at = new Date(Date.now() - 2 * DAY); const r1 = await ask("mgr", c.id, at);
    const noWhy = await call(() => W.cancelContactErase(cx("mgr"), act("mgr"), { contactId: c.id, reason: "" })); const x = await undo("mgr", c.id); const [j] = await jobsOf(c.id);
    const ca = await P.auditLog.findMany({ where: { tenantId: T, action: "crm.contact.erase_cancelled", targetId: c.id } });
    chk("D1-R8", "ยกเลิก: ต้องมีเหตุผล · แถว CANCELLED + ผู้ยกเลิก · หลักฐานหนึ่งแถว · ผู้ติดต่อเหมือนเดิม", refused(noWhy, "VALIDATION") && x.ok && j.status === "CANCELLED" && j.result?.cancelledById === who.mgr!.id && ca.length === 1 && ca[0].after?.reason && (await intact(c)), { noWhy, x, j });
    const s = await run(late(r1)); const x2 = await undo("mgr", c.id);
    chk("D1-R9", "ยกเลิกแล้วถึงวันเดิม = ไม่ลบ · ยกเลิกซ้ำ = บอกว่าไม่มีคำขอ", s.claimed === 0 && (await intact(c)) && refused(x2, "CONFLICT"), { s, x2 });
    const r2 = await ask("mgr", c.id);
    chk("D1-R10", "ขอใหม่หลังยกเลิก = แถวใหม่ นับ 7 วันใหม่", r2.ok && r2.v.already === false && r2.v.requestId !== r1.v.requestId && dueOf(r2).getTime() > dueOf(r1).getTime() && (await jobsOf(c.id)).length === 2, { r1: r1.v, r2: r2.v });
    const now = await PRIV.eraseContact(cx(), act("owner"), { contactId: c.id, confirm: true, reason: WHY }, deps); const js = await jobsOf(c.id);
    chk("D1-E4", "ลบทันทีจากทางเดิมระหว่างรอ: ลบเหมือนเดิม · คำขอค้างปิดเป็น DONE · คำขอที่เคยยกเลิกยัง CANCELLED · ไม่เหลือเหตุผลที่พิมพ์", now.erased === true && (await isGone(c)) && same(js.map((q) => q.status), ["CANCELLED", "DONE"]) && js[1].result?.closedBy === "REQUEST" && js.every((q) => q.options.reason === undefined), js);
  }
  {
    const c = await mk({ ownerUserId: who.owner!.id }); const mine = await mk(); const cB = (await P.crmContact.create({ data: { tenantId: TB, systemId: SYSB, name: `ร้านบี ${rand}` } })) as Any;
    const api = { ...act("owner"), role: "STAFF", userId: "", apiRole: "admin", permissions: { "crm.contact.read": true, "crm.contact.delete": true }, keyId: `k${rand}` };
    const got = {
      otherShop: await ask("ownerb", c.id, undefined, cx("ownerb", SYSB, TB)), otherShopCtx: await ask("owner", cB.id), otherSystem: await ask("owner", c.id, undefined, cx("owner", SYS2)), wrongSystem: await ask("ownerb", c.id, undefined, { tenantId: TB, systemId: SYS, actorUserId: who.ownerb!.id }),
      hidden: await ask("del", c.id), noKey: await call(() => W.requestContactErase(cx("sale"), act("sale"), { contactId: mine.id, confirm: true, reason: WHY })), api: await call(() => W.requestContactErase({ ...cx(), actorUserId: null }, api, { contactId: c.id, confirm: true, reason: WHY })),
    };
    chk("D1-R11", "ร้านอื่น · ระบบอื่น · มองไม่เห็น = ไม่พบ · เห็นแต่ไม่มีคีย์ลบ / คีย์ API = ไม่มีสิทธิ์ · ไม่มีคำขอเกิด", refused(got.otherShop, "NOT_FOUND") && refused(got.otherShopCtx, "NOT_FOUND") && refused(got.otherSystem, "NOT_FOUND") && refused(got.wrongSystem, "NOT_FOUND") && refused(got.hidden, "NOT_FOUND") && refused(got.noKey, "FORBIDDEN") && refused(got.api, "FORBIDDEN") && (await jobsOf(c.id)).length === 0, got);
    await ask("owner", c.id); const seenBy = async (k: string) => call(() => W.listEraseRequests(cx(k), act(k), { contactId: c.id }));
    const [lo, ld, ls, cd] = [await seenBy("owner"), await seenBy("del"), await seenBy("sale"), await undo("del", c.id)]; const la = await call(() => W.cancelContactErase({ ...cx(), actorUserId: null }, api, { contactId: c.id, reason: "ยกเลิกจากโปรแกรม" }));
    chk("D1-R12", "รายการ/ยกเลิกตามการมองเห็น: เจ้าของเห็น · พนักงานที่มองไม่เห็นคนนี้ได้รายการว่างและยกเลิกไม่ได้ · ไม่มีคีย์ = ไม่มีสิทธิ์ · คีย์ API ยกเลิกไม่ได้", lo.v?.items?.length === 1 && ld.ok && ld.v.items.length === 0 && refused(ls, "FORBIDDEN") && refused(cd, "NOT_FOUND") && refused(la, "FORBIDDEN") && (await jobsOf(c.id))[0].status === "QUEUED", { lo, ld, ls, cd, la });
    await undo("owner", c.id);
  }
  {
    const cs = [await mk(), await mk(), await mk()]; for (let i = 0; i < 3; i++) await ask("owner", cs[i]!.id, new Date(Date.now() - i * DAY));
    const p1 = await W.listEraseRequests(cx(), act("owner"), { take: 2 }); const p2 = await W.listEraseRequests(cx(), act("owner"), { take: 2, cursor: p1.nextCursor });
    chk("D1-R13", "รายการเรียงใกล้ลบก่อนและแบ่งหน้าไม่ซ้ำไม่ขาด", same([...p1.items, ...p2.items].map((x: Any) => x.contactId), [cs[2]!.id, cs[1]!.id, cs[0]!.id]) && p2.nextCursor === null, { p1, p2 }, "MAJOR");
    for (const c of cs) await undo("owner", c.id);
  }

  // ════════════════════════════ M สมาชิกที่ผูก ════════════════════════════
  const linked = async () => { const cust = await mkMember(); return { c: await mk({ memberCustomerId: cust.id, phone: cust.phone }), cust }; };
  {
    const got: Any[] = [];
    for (const [k, will] of [["owner", true], ["mgr", false], ["mgrp", true], ["delm", false], ["delp", true]] as const) {
      const L = await linked(); if (who[k]!.role === "STAFF") await P.crmContact.update({ where: { id: L.c.id }, data: { ownerUserId: who[k]!.id } });
      const t0 = new Date(); const r = await ask(k, L.c.id); const s = await run(late(r)); const cust = await custOf(L.cust.id);
      const warns = (await P.opsEvent.findMany({ where: { tenantId: T, level: "WARN", createdAt: { gte: t0 } } })) as Any[];
      got.push({ k, will, dto: r.v?.memberWillErase, erased: s.erased, contact: await isGone({ id: L.c.id }), member: cust.status, warn: warns.some((w) => String(w.detail).includes(L.cust.id)), leak: warns.some((w) => `${w.message}${w.detail}`.includes(L.cust.phone)) });
    }
    chk("D1-M1", "ลบสมาชิกตามได้เฉพาะสิทธิ์ชุดเดียวกับหน้าสมาชิก (privacy.manage + customer.delete): เจ้าของ/ผู้จัดการที่ได้สิทธิ์/พนักงานที่ได้ครบ = ลบด้วย · ผู้จัดการปริยาย/พนักงานที่มีแค่ customer.delete = ลบเฉพาะผู้ติดต่อ + WARN", got.every((g) => g.dto === g.will && g.erased === 1 && g.contact && g.member === (g.will ? "CLOSED" : "ACTIVE") && g.warn === !g.will && !g.leak), got);

    const A = await linked(); const other = await mkMember(); const t1 = new Date(); const ra = await ask("owner", A.c.id); await P.crmContact.update({ where: { id: A.c.id }, data: { memberCustomerId: other.id } }); const sa = await run(late(ra));
    const w = (await P.opsEvent.findMany({ where: { tenantId: T, level: "WARN", createdAt: { gte: t1 } } })) as Any[];
    chk("D1-M2", "สมาชิกที่ผูกเปลี่ยนคนระหว่างรอ: ลบผู้ติดต่อ · ไม่ลบสมาชิกทั้งคนเก่าและคนใหม่ · WARN", sa.erased === 1 && (await isGone(A.c)) && (await custOf(A.cust.id)).status === "ACTIVE" && (await custOf(other.id)).status === "ACTIVE" && w.some((q) => String(q.detail).includes(other.id)), { sa, w });

    const G = await linked(); const rg = await ask("gone", G.c.id); await P.membership.deleteMany({ where: { tenantId: T, userId: who.gone!.id } }); const sg = await run(late(rg)); const [eg] = await erasedRows(G.c.id);
    chk("D1-M3", "ผู้ขอออกจากร้านก่อนครบกำหนด: ยังลบ · หลักฐานเป็นชื่อผู้ขอ", sg.erased === 1 && (await isGone(G.c)) && eg?.actorId === who.gone!.id, { sg, eg });

    const X = await linked(); const rx = await ask("mgr", X.c.id); await member.eraseMemberById(T, X.cust.id, { actorUserId: null }); await PRIV.onMemberErased({ tenantId: T, payload: { customerId: X.cust.id } }); const [jx] = await jobsOf(X.c.id); const sx = await run(late(rx));
    chk("D1-M4", "สมาชิกถูกลบจากหน้าสมาชิกกลางทาง: ผู้ติดต่อถูกลบทันที · คำขอปิดเป็น DONE ไม่ค้าง · ถึงกำหนดไม่มีอะไรให้ทำ", (await isGone(X.c)) && jx.status === "DONE" && jx.result?.closedBy === "MEMBER" && sx.claimed === 0, { jx, sx });

    const pol = await P.approvalPolicy.create({ data: { tenantId: T, name: `member.erase ${TAG}`, entityType: "member.erase", active: true, steps: { create: [{ tenantId: T, order: 1, approverRole: "OWNER" }] } } });
    const B = await linked(); const rb = await ask("owner", B.c.id); const early = await P.memberPrivacyRequest.count({ where: { tenantId: T, customerId: B.cust.id } }); await run(late(rb)); const mreq = await P.memberPrivacyRequest.findMany({ where: { tenantId: T, customerId: B.cust.id } });
    chk("D1-M5", "ร้านมีสายอนุมัติลบสมาชิก: ระหว่างรอไม่มีคำขอฝั่งสมาชิก · ครบกำหนดแล้วจึงยื่น (รออนุมัติ) · ผู้ติดต่อลบแล้ว", early === 0 && mreq.length === 1 && mreq[0].status === "PENDING" && (await custOf(B.cust.id)).status === "ACTIVE" && (await isGone(B.c)), { early, mreq });
    await P.approvalPolicy.update({ where: { id: pol.id }, data: { active: false } });
  }

  // ════════════════════════════ E ตัวรัน · อายุเก็บ · ล้ม ════════════════════════════
  {
    const c = await mk(); const r = await ask("owner", c.id); const [j] = await jobsOf(c.id); const at = late(r);
    await P.crmImportJob.update({ where: { id: j.id }, data: { status: "RUNNING", leaseUntil: new Date(at.getTime() + 10 * 60_000) } }); const held = await run(at);
    await P.crmImportJob.update({ where: { id: j.id }, data: { leaseUntil: new Date(at.getTime() - 1000) } }); const taken = await run(at);
    chk("D1-E5", "ตัวรันตายหลังจอง: ใบจองยังไม่หมด = ไม่หยิบซ้ำ · หมดแล้ว = ทำต่อจนลบ", held.claimed === 0 && taken.erased === 1 && (await isGone(c)), { held, taken });

    const b = await mk(); const rb = await ask("owner", b.id); const broken = { ...deps, get batch(): number { throw new Error("ฐานสะดุดชั่วคราว (จำลอง)"); } }; const s1 = await W.runDueErasures({ now: late(rb), tenantIds: [T], deps: broken }); const [jb] = await jobsOf(b.id); const s2 = await run(new Date(late(rb).getTime() + DAY)); const [jb2] = await jobsOf(b.id);
    chk("D1-E6", "ขัดข้องชั่วคราว: กลับไปรอ (ไม่ลบครึ่ง · นับครั้ง) แล้วรอบถัดไปลบสำเร็จ", s1.retried === 1 && s1.erased === 0 && jb.status === "QUEUED" && jb.leaseUntil === null && jb.result?.attempts === 1 && s2.erased === 1 && jb2.status === "DONE" && jb2.result?.attempts === 2 && (await isGone(b)), { s1, jb, s2, jb2 });

    const big = await mk(); const rBig = await ask("owner", big.id); const t0 = new Date(); const s3 = await run(late(rBig), { deps: { ...deps, txTimeoutMs: 1 } }); const [jBig] = await jobsOf(big.id); const lst = await W.listEraseRequests(cx(), act("owner"), { contactId: big.id }); const ops = await P.opsEvent.findMany({ where: { tenantId: T, createdAt: { gte: t0 } } });
    chk("D1-E7", "ใหญ่เกินธุรกรรมเดียว: FAILED มองเห็นในรายการ · ไม่มีอะไรถูกลบ · OpsEvent (ล้ม + ต้องให้ทีมงานตรวจ) · รอบหน้าไม่ลองวนเอง", s3.failed === 1 && jBig.status === "FAILED" && jBig.error === "TOO_LARGE" && lst.items[0]?.state === "FAILED" && (await intact(big)) && ops.some((o: Any) => o.level === "ERROR") && ops.some((o: Any) => o.level === "WARN" && String(o.detail).includes(jBig.id)) && (await run(late(rBig))).claimed === 0, { s3, jBig, lst, ops: ops.map((o: Any) => o.message) });
    const cf = await undo("owner", big.id); const nf = await ask("owner", big.id); await undo("owner", big.id);
    chk("D1-E8", "คำขอที่ล้มถาวรยกเลิกได้ และขอใหม่ได้", cf.ok && nf.ok && nf.v.already === false, { cf, nf });

    const od = await mk(); const rod = await ask("owner", od.id, new Date(Date.now() - 20 * DAY)); const t2 = new Date(); await P.crmImportJob.update({ where: { id: rod.v.requestId }, data: { status: "RUNNING", leaseUntil: new Date(Date.now() + DAY) } }); const s4 = await run(new Date()); const ol = await W.listEraseRequests(cx(), act("owner"), { contactId: od.id });
    chk("D1-E9", "เลยกำหนดเกิน 48 ชม.: รายการติดธง + OpsEvent WARN (id ล้วน) · ยังยกเลิกได้", s4.overdue >= 1 && ol.items[0]?.overdue === true && (await P.opsEvent.count({ where: { tenantId: T, level: "WARN", createdAt: { gte: t2 }, detail: { contains: rod.v.requestId } } })) === 1 && (await undo("owner", od.id)).ok && (await intact(od)), { s4, ol });
  }
  {
    const LONG = new Date(Date.now() - 800 * DAY); const old = { createdAt: LONG, lastActivityAt: LONG, lifecycleStage: "LEAD" };
    const warn = (id: string) => P.auditLog.create({ data: { tenantId: T, actorType: "SYSTEM", actorId: null, action: "crm.retention.warned", targetType: "CrmContact", targetId: id, after: { systemId: SYS }, createdAt: new Date(Date.now() - 31 * DAY) } });
    const [waiting, ctrl, due, v1] = [await mk(old), await mk(old), await mk(), await mk({ systemId: SYS2 })]; await warn(waiting.id); await warn(ctrl.id);
    await ask("owner", waiting.id); await ask("owner", due.id, new Date(Date.now() - 9 * DAY)); await ask("owner", v1.id, new Date(Date.now() - 9 * DAY), cx("owner", SYS2));
    await PRIV.retentionLeads(new Date(), { tenantIds: [T], deps });
    chk("D1-E10", "งานอายุเก็บ: lead ที่เตือนครบแต่รอลบอยู่ = ไม่ลบก่อนครบ 7 วัน · ตัวเทียบ (ไม่มีคำขอ) = ลบตามเดิม", (await intact(waiting)) && (await isGone(ctrl)) && (await jobsOf(waiting.id))[0].status === "QUEUED");
    chk("D1-E11", "งานรายวันเดิม (retentionLeads) ลบคำขอที่ครบกำหนดจริง — รวมระบบที่ยังใช้หน้าจอรุ่นเดิม", (await isGone(due)) && (await isGone(v1)), { due: await jobsOf(due.id), v1: await jobsOf(v1.id) });
    await PRIV.retentionLeads(new Date(Date.now() + 60 * DAY), { tenantIds: [T], deps });
    chk("D1-E12", "ทางงานรายวัน: ส่งเวลาในอนาคตมาก็ไม่ลบก่อนกำหนดจริง", (await intact(waiting)) && (await jobsOf(waiting.id))[0].status === "QUEUED");
    const race = await PRIV.eraseContact({ tenantId: T, systemId: SYS, actorUserId: null }, null, { contactId: waiting.id, confirm: true, reason: "lead ครบอายุเก็บ (ชนกับคำขอ)", source: "RETENTION" }, deps);
    chk("D1-E13", "งานอายุเก็บเลือกแถวไปก่อนแล้วคำขอเข้ามา: ตรวจใต้ล็อก = ไม่ลบ", race.erased === false && (await intact(waiting)), race);
    await undo("owner", waiting.id);
  }

  // ════════════════════════════ X ชนกันจริง ════════════════════════════
  /** ถือล็อกแถวผู้ติดต่อ → ยิง a จนฐานบอกว่ารอเรา → ยิง b → ปล่อย */
  const collide = async (contactId: string, a: () => Promise<Any>, b: () => Promise<Any>) => {
    let pa: Promise<Any> | null = null, pb: Promise<Any> | null = null, blocked = false;
    await P.$transaction(async (tx: Any) => {
      await tx.$queryRaw`SELECT "id" FROM "CrmContact" WHERE "id" = ${contactId} FOR UPDATE`;
      const pid = Number((await tx.$queryRaw`SELECT pg_backend_pid() AS p`)[0].p);
      pa = a();
      for (let i = 0; i < 80 && !blocked; i++) { await sleep(60); blocked = Number((await P.$queryRaw`SELECT count(*)::int AS n FROM pg_stat_activity WHERE pid <> ${pid}::int AND ${pid}::int = ANY(pg_blocking_pids(pid))`)[0].n) > 0; }
      pb = b(); await sleep(700);
    }, { timeout: 30_000, maxWait: 20_000 });
    return { a: await pa!, b: await pb!, blocked };
  };
  {
    const got: Any[] = [];
    for (let i = 0; i < 10; i++) {
      const c = await mk(); const r = await ask("owner", c.id); const fire = () => run(late(r)); const stop = () => undo("owner", c.id); const cancelFirst = i % 2 === 0;
      const o = await collide(c.id, cancelFirst ? stop : fire, cancelFirst ? fire : stop); const [x, s] = cancelFirst ? [o.a, o.b] : [o.b, o.a];
      const [j] = await jobsOf(c.id); const gone = await isGone(c); const kept = await intact(c);
      const ca = await P.auditLog.count({ where: { tenantId: T, action: "crm.contact.erase_cancelled", targetId: c.id } });
      got.push({ i, blocked: o.blocked, end: gone ? "ERASED" : kept ? "KEPT" : "HALF", cancel: x.ok ? "ok" : x.code, run: s.erased, job: j.status, ok: o.blocked && (gone ? !x.ok && x.code === "CONFLICT" && s.erased === 1 && j.status === "DONE" && ca === 0 : kept && x.ok && s.erased === 0 && j.status === "CANCELLED" && ca === 1) });
    }
    chk("D1-X1", "ยกเลิกชนตัวลบ 10 คู่ (สลับใครถึงก่อน): จบแบบเดียวเสมอ คำตอบ/สถานะ/หลักฐานตรงกัน ไม่มีลบครึ่ง", got.every((g) => g.ok), got);
    chk("D1-X2", "ตัวควบคุมของข้อบน: เห็นทั้งสองตอนจบ (ยกเลิกชนะ และลบชนะ)", new Set(got.map((g) => g.end)).size === 2, got.map((g) => g.end), "MAJOR");

    const cs = [await mk(), await mk(), await mk()]; let at = new Date(); for (const c of cs) at = late(await ask("owner", c.id));
    const two = await Promise.all([run(at), run(at)]); const ev = await P.outboxEvent.groupBy({ by: ["idempotencyKey"], where: { tenantId: T, type: "crm.contact.erased", idempotencyKey: { in: cs.map((c) => `crm.contact.erased#${c.id}`) } }, _count: true });
    chk("D1-X3", "สองตัวรันพร้อมกัน: ลบคนละครั้งเดียว หลักฐาน/event ครั้งเดียว", two[0].erased + two[1].erased === 3 && (await Promise.all(cs.map(isGone))).every(Boolean) && ev.length === 3 && ev.every((e: Any) => e._count === 1), { two, ev });

    const [k, m] = [await mk(), await mk()]; const o = await collide(k.id, () => ask("owner", k.id), () => call(() => contacts.mergeContacts(cx(), act("owner"), { keepId: m.id, mergeId: k.id, confirm: true, reason: WHY })));
    const merged = (await contactOf(k.id)).mergedIntoId !== null; const open = (await jobsOf(k.id)).some((q) => q.status === "QUEUED");
    chk("D1-X4", "ขอลบชนการรวม: ไม่มีทางได้ทั้งสองอย่าง (คำขอค้างบนคนที่ถูกรวมไปแล้ว)", o.blocked && !(merged && open) && (o.a.ok !== o.b.ok), { o, merged, open });
    await undo("owner", k.id);
  }

  // ════════════════════════════ H กั้นระหว่างรอ ════════════════════════════
  {
    const c = await mk(); await P.crmContactConsent.create({ data: { tenantId: T, systemId: SYS, contactId: c.id, channel: "EMAIL", granted: true, source: "STAFF" } });
    const can = async (x?: Any) => consents.canContact(await contactOf(c.id), "EMAIL", x);
    const q0 = await can(); await ask("owner", c.id); const [q1, q2, flag] = [await can(), await can({ transactional: true }), await contactOf(c.id)]; await undo("owner", c.id); const q3 = await can();
    chk("D1-H1", "ข่าวสารหยุดทันทีที่ขอลบ · ใบเสนอราคา/ตอบเธรดลูกค้ายังได้ · ไม่ตั้งธงขอไม่รับ · ยกเลิกแล้วกลับมาเอง", q0 === true && q1 === false && q2 === true && !flag.marketingOptOut && !flag.emailOptOut && q3 === true, { q0, q1, q2, q3 });

    const seq = await sequences.createSequence(cx(), act("owner"), { name: `ติดตาม ${rand}`, businessDaysOnly: false, sendWindow: null, steps: [{ kind: "EMAIL", subject: "สวัสดี", body: "ขั้นแรก" }, { kind: "WAIT", waitDays: 1 }, { kind: "EMAIL", subject: "ตามต่อ", body: "ขั้นสอง" }] });
    const sent: Any[] = []; const sd = { email: async (q: Any) => { sent.push(q.contactId); return { ok: true }; } }; const tick = (at: Date) => sequences.runDue(at, { deps: sd, tenantIds: [T] });
    const en = await sequences.enroll(cx(), act("owner"), { sequenceId: seq.id, contactId: c.id }); const enr = () => P.crmSequenceEnrollment.findUnique({ where: { id: en.id } }) as Promise<Any>;
    await ask("owner", c.id); const now = new Date(Date.now() + 60_000); const d1 = await tick(now); const e1 = await enr(); const d2 = await tick(new Date(e1.nextAt.getTime() + 1000)); const e2 = await enr();
    const moved = e1.nextAt.getTime() - now.getTime();
    chk("D1-H2", "ลำดับติดตามระหว่างรอ: ไม่ส่ง · ขั้นเดิม · ยัง ACTIVE · เลื่อนไปราวหนึ่งวัน (ทุกวัน) · ไม่มีบันทึกว่าข้ามขั้น", d1.deferred === 1 && d2.deferred === 1 && sent.length === 0 && [e1, e2].every((e) => e.status === "ACTIVE" && e.stepIndex === 0 && e.leaseUntil === null && !(e.stats?.log?.length)) && moved > 23 * 3_600_000 && moved <= 25 * 3_600_000, { d1, d2, e1, e2, sent });
    await undo("owner", c.id); await tick(new Date(e2.nextAt.getTime() + 1000)); const e3 = await enr();
    chk("D1-H3", "ยกเลิกคำขอแล้วลำดับเดินต่อเองจากขั้นเดิม", sent.length === 1 && e3.stepIndex >= 1 && e3.status === "ACTIVE", { sent, e3 });

    const w = await mk(); const plain = await mk(); await ask("owner", w.id);
    const one = await call(() => sequences.enroll(cx(), act("owner"), { sequenceId: seq.id, contactId: w.id })); const bulk = await call(() => sequences.bulkEnroll(cx(), act("owner"), { sequenceId: seq.id, contactIds: [w.id, plain.id], confirm: true, reason: WHY }));
    chk("D1-H4", "ใส่ลำดับ: คนเดียว = ปฏิเสธพร้อมทางแก้ · เป็นกลุ่ม = ข้ามคนนี้บอกเหตุผล คนอื่นเข้าได้", refused(one, "VALIDATION") && /รอลบ/.test(one.msg ?? "") && bulk.v?.enrolled === 1 && bulk.v?.conflicts === 0 && bulk.v?.skipped?.length === 1 && /รอลบ/.test(bulk.v.skipped[0].reason) && (await P.crmSequenceEnrollment.count({ where: { contactId: w.id } })) === 0, { one, bulk });
    const merge = (keepId: string, mergeId: string) => call(() => contacts.mergeContacts(cx(), act("owner"), { keepId, mergeId, confirm: true, reason: WHY }));
    const [m1, m2] = [await merge(plain.id, w.id), await merge(w.id, plain.id)];
    chk("D1-H5", "รวมผู้ติดต่อ: ปฏิเสธไม่ว่าฝั่งไหนรอลบ · ไม่มีอะไรย้าย", refused(m1, "VALIDATION") && refused(m2, "VALIDATION") && /รอลบ/.test(m1.msg ?? "") && (await intact(w)) && (await contactOf(plain.id)).mergedIntoId === null, { m1, m2 });
    const conv = () => call(() => contacts.convertContact(cx(), act("owner"), w.id, { idempotencyKey: `${TAG}-${++n}`, member: { systemId: MEM }, company: { new: { name: `บริษัทแปลง ${rand}` } } })); const cv = await conv();
    chk("D1-H6", "แปลงเป็นลูกค้า: ปฏิเสธ · ไม่มีสมาชิก/บริษัทค้าง", refused(cv, "VALIDATION") && /รอลบ/.test(cv.msg ?? "") && (await P.crmCompany.count({ where: { tenantId: T, name: `บริษัทแปลง ${rand}` } })) === 0 && (await P.customer.count({ where: { tenantId: T, phone: w.phone } })) === 0 && (await contactOf(w.id)).convertedAt === null, cv);
    const co = (await companies.createCompany(cx(), act("owner"), { name: `บริษัทเชิญ ${rand}` })).company; await companies.addContact(cx(), act("owner"), co.id, { contactId: w.id }); await P.crmContact.update({ where: { id: w.id }, data: { email: null } }); // ไม่มีอีเมล = ตัวเทียบไม่ส่งจดหมายจริง
    const inv = () => call(() => portal.invite(cx(), act("owner"), { companyId: co.id, contactId: w.id })); const i1 = await inv(); const acc = await P.crmPortalAccess.count({ where: { contactId: w.id } });
    chk("D1-H7", "เชิญเข้าพอร์ทัล: ปฏิเสธ ไม่มีสิทธิ์เกิด", refused(i1, "VALIDATION") && /รอลบ/.test(i1.msg ?? "") && acc === 0, { i1, acc });
    await undo("owner", w.id); const [i2, cv2, e4] = [await inv(), await conv(), await call(() => sequences.enroll(cx(), act("owner"), { sequenceId: seq.id, contactId: w.id }))]; const m3 = await merge(w.id, plain.id);
    chk("D1-H8", "ตัวควบคุม: ยกเลิกคำขอแล้วเชิญ/แปลง/ใส่ลำดับ/รวม ทำได้ตามปกติ", i2.ok && i2.v.emailed === false && cv2.ok && e4.ok && m3.ok, { i2: i2.msg, cv2: cv2.msg, e4: e4.msg, m3: m3.msg });
    const late1 = await ask("owner", plain.id); const keep = await ask("owner", w.id); const sEnd = await run(late(keep));
    chk("D1-R14", "คนที่ถูกรวมไปแล้ว: ขอที่ตัวเขาไม่ได้ (ชี้ไปคนที่เก็บไว้) · ขอที่คนที่เก็บไว้ = ลบทั้งสองคน", refused(late1, "VALIDATION") && sEnd.erased === 1 && (await isGone(w)) && (await isGone(plain)), { late1, sEnd });
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("d1")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await sleep(4000); // งานปลุกคิวหลังเขียนรันแบบไม่รอ — ให้จบก่อนลบ
  for (const k of USERS) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) {
      for (const id of TENANTS) for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("D1-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native CRM D1 =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
