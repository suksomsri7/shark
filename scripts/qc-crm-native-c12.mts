// QC — CRM ใบ C12 · ชื่อผู้ส่งของจดหมายถึงลูกค้า: ชื่อพนักงานที่เป็นรูปอีเมลหรือเบอร์โทร ⇒ ชื่อร้าน · พนักงานชื่อปกติ = เหมือนเดิม
// เกณฑ์: ledger/native-plan/crm/briefs/C12-notes.md
//
// ตัวส่งจำลอง = `sendEmailRich` ตัวจริงของแพลตฟอร์ม + fetch ปลอม ⇒ ตรวจหัว `from` ที่จะถึงผู้ให้บริการจริง โดยไม่มีคำขอออกเครือข่าย
// ทุกอย่างอยู่ในร้านชั่วคราว (slug `qc-ncrm12-<rand>`) ที่สร้างเองและลบเมื่อจบ
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-c12
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 1100) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => { cks.push({ id, ok: !!ok, sev: s }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`); };
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ncrm12-${rand}`;
const TENANTS: string[] = [], USERS: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LOCAL = `zqboss${rand}`, STAFF_MAIL = `${LOCAL}@staff-${rand}.invalid`;
const SHOP = `C12ทดสอบ ${rand}`, SHOP_SET = `ร้านตั้งเอง ${rand}`, NAMED = `สมหญิง ${rand}`, NICK = `นก @สาขา2 ${rand}`;

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { sendEmailRich } = (await import("@/lib/core/email" as string)) as Any;
  const EM = (await import("@/lib/modules/crm/emails" as string)) as Any;
  const contacts = (await import("@/lib/modules/crm/contacts" as string)) as Any;
  const consents = (await import("@/lib/modules/crm/consents" as string)) as Any;

  // ═══ ร้าน · คน · ลูกค้า ═══
  const T = (await P.tenant.create({ data: { name: SHOP, slug: TAG } })).id as string; TENANTS.push(T);
  const S = (await createSystem(T, "CRM", `งานขาย ${rand}`)).id as string;
  const uid = {} as Record<string, string>;
  for (const [k, name] of [["named", NAMED], ["mail", STAFF_MAIL], ["mixed", `บอส ${STAFF_MAIL}`], ["spaced", STAFF_MAIL.replace("@", " @ ")], ["nick", NICK], ["nameless", null], ["phone", "0812345678"]] as const) {
    const u = await P.user.create({ data: { email: `${TAG}-${k}@qc.invalid`, name } }); USERS.push(u.id); uid[k] = u.id;
    await P.membership.create({ data: { userId: u.id, tenantId: T, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
  }
  const act = (k: string) => ({ userId: uid[k], role: "OWNER", unitAccess: ["*"], permissions: {} });
  const cx = (k: string) => ({ tenantId: T, systemId: S, actorUserId: uid[k]! });
  const people: string[] = [];
  const base = { crm: { uiVersion: 2, bridgesEnabled: false } };
  /** ค่าตั้งอีเมลของร้าน (ไม่ระบุ = ร้านไม่ได้ตั้งชื่อ ส่งผ่านโดเมนกลาง) */
  const shop = async (email: Any = {}, name = SHOP) => { const cur = (await P.appSystem.findUnique({ where: { id: S } })).settings?.crm?.email ?? {}; await P.appSystem.update({ where: { id: S }, data: { settings: { crm: { ...base.crm, email: { ...cur, fromMode: "SHARK", fromName: null, fromAddr: null, allowUserOverride: true, ...email } } } } }); await P.tenant.update({ where: { id: T }, data: { name } }); };
  await shop();
  for (let i = 1; i <= 2; i += 1) {
    const c = (await contacts.createContact(cx("named"), act("named"), { firstName: `ลูกค้า${i} ${rand}`, phone: `08${String(10_000_000 + ((parseInt(rand, 16) + i * 7919) % 89_999_999))}`, email: `c${i}-${rand}@qc.invalid`, sourceKind: "CRM", force: true })).contact.id as string;
    await consents.set(cx("named"), act("named"), c, { channel: "EMAIL", granted: true, source: "STAFF" }); people.push(c);
  }
  const own = async (k: string, fromName: string | null) => { await P.crmEmailUserSetting.deleteMany({ where: { systemId: S, userId: uid[k] } }); if (fromName !== null) await P.crmEmailUserSetting.create({ data: { tenantId: T, systemId: S, userId: uid[k], fromName } }); };

  // ═══ ตัวส่งจำลอง ═══
  let outbox: string[] = [];
  const fetchFake = (async (_u: string, init: Any) => { outbox.push(JSON.parse(init.body).from); return new Response(JSON.stringify({ id: `x-${rand}-${randomBytes(3).toString("hex")}` }), { status: 200 }); }) as unknown as typeof fetch;
  const deps = { transport: (m: Any) => sendEmailRich(m, { fetch: fetchFake }) };
  const ADDR = `${TAG}@`;
  /** ชื่อในหัว `from` ที่ถึงผู้ให้บริการ ("ชื่อ <ที่อยู่>" · ไม่มีชื่อ = null) */
  const nameOf = (from: string | undefined) => (from === undefined ? "ไม่ได้ส่ง" : from.includes("<") ? from.slice(0, from.indexOf(" <")) : null);
  const mailRow = (id: string) => P.crmEmailMessage.findUnique({ where: { id } });
  let n = 0;
  const one = async (k: string) => {
    outbox = []; const r = await EM.sendEmail(cx(k), act(k), { contactId: people[0], subject: `เรื่อง ${++n} ${rand}`, bodyHtml: "<p>สวัสดี</p>" }, deps);
    const m = await mailRow(r.emailId); return { status: r.status, sent: outbox.map(nameOf), from: outbox[0], db: m.fromName, routing: m.routing?.fromName ?? null };
  };
  const is = (o: Any, name: string | null) => o.status === "SENT" && o.sent.length === 1 && o.sent[0] === name && o.db === name && o.routing === name;
  const clean = (v: unknown) => !JSON.stringify(v).includes(LOCAL);

  // ═══ 1 เหมือนเดิมทุกกรณีที่ไม่ใช่รูปอีเมล ═══
  {
    const r: Any = { ชื่อปกติ: await one("named"), ชื่อเล่นมีแอท: await one("nick"), ไม่มีชื่อ: await one("nameless") };
    chk("C12-S1.1", "ร้านไม่ตั้งชื่อ: ชื่อปกติ · \"นก @สาขา2\" = ชื่อพนักงาน · ไม่ได้ตั้งชื่อ = ไม่มีชื่อผู้ส่ง (เดิม)", is(r.ชื่อปกติ, NAMED) && is(r.ชื่อเล่นมีแอท, NICK) && is(r.ไม่มีชื่อ, null) && r.ไม่มีชื่อ.from.startsWith(ADDR), r);
    await shop({ fromName: SHOP_SET });
    const s: Any = { ชื่อปกติ: await one("named"), ไม่มีชื่อ: await one("nameless") };
    await own("named", "ฝ่ายขาย"); s.ตั้งเอง = await one("named"); await shop({ fromName: SHOP_SET, allowUserOverride: false }); s.ร้านปิดทับ = await one("named"); await own("named", null);
    chk("C12-S1.2", "ลำดับเดิม: ชื่อผู้ส่งรายคน → ชื่อพนักงาน → ชื่อที่ร้านตั้ง · ร้านปิดการทับ = ไม่ใช้ชื่อรายคน", is(s.ชื่อปกติ, NAMED) && is(s.ไม่มีชื่อ, SHOP_SET) && is(s.ตั้งเอง, "ฝ่ายขาย") && is(s.ร้านปิดทับ, NAMED), s);
  }
  // ═══ 2 ชื่อพนักงานเป็นรูปอีเมล ═══
  {
    await shop({ fromName: SHOP_SET }); const a = [await one("mail"), await one("mixed"), await one("spaced")];
    chk("C12-S2.1", "ชื่อเป็นอีเมล (ล้วน · ปนคำอื่น · เว้นวรรครอบ @) + ร้านตั้งชื่อผู้ส่ง = ชื่อที่ร้านตั้ง ทั้งหัวจดหมายและที่บันทึก", a.every((o) => is(o, SHOP_SET)) && clean(a), a);
    await shop(); const b = [await one("mail"), await one("mixed")];
    chk("C12-S2.2", "ชื่อเป็นอีเมล + ร้านไม่ตั้ง = ชื่อกิจการ", b.every((o) => is(o, SHOP)) && clean(b), b);
    await own("named", STAFF_MAIL); await own("mail", "ฝ่ายขาย"); const c = { รายคนเป็นอีเมล: await one("named"), รายคนปกติ: await one("mail") };
    await shop({ allowUserOverride: false }); const d = { ร้านปิดทับ: await one("named") }; await own("named", null); await own("mail", null);
    chk("C12-S2.3", "ชื่อผู้ส่งรายคนเป็นอีเมล = ชื่อร้าน · รายคนปกติชนะชื่อบัญชีที่เป็นอีเมล · ร้านปิดการทับ = ชื่อพนักงาน", is(c.รายคนเป็นอีเมล, SHOP) && is(c.รายคนปกติ, "ฝ่ายขาย") && is(d.ร้านปิดทับ, NAMED) && clean([c, d]), { c, d });
    await shop({}, `owner-${rand}@shop.invalid`); const e = await one("mail"); await shop({}, `ร้าน\r\n"ก" <x> ${rand}`); const f = await one("mail"); await shop({}, `Cafe@Nimman ${rand}`); const h = await one("mail");
    chk("C12-S2.4", "ชื่อกิจการเป็นอีเมล = ไม่มีชื่อผู้ส่ง (เห็นที่อยู่) · ชื่อกิจการมีขึ้นบรรทัด/วงเล็บมุม = จดหมายยังออก · ชื่อร้านที่มี @ (Cafe@Nimman) = ใช้ได้", is(h, `Cafe@Nimman ${rand}`) && is(e, null) && e.from?.startsWith(ADDR) && f.status === "SENT" && is(f, `ร้าน ก x ${rand}`), { e, f, h });
    await shop({ fromName: `hello@shop-${rand}.invalid` }); const g = await one("mail");
    chk("C12-S2.5", "ชื่อที่ร้านตั้งเองเป็นอีเมล = ไม่แตะ", is(g, `hello@shop-${rand}.invalid`), g);
    await shop(); const all = [a, b, c, d, e, f, g]; chk("C12-S2.6", "ไม่มีคำว่า \"ผู้ใช้\" ในชื่อผู้ส่งถึงลูกค้า", !JSON.stringify(all).includes("ผู้ใช้"), all);
  }
  // ═══ 5 ชื่อพนักงานเป็นเบอร์โทร (C12b) — ใช้พนักงานคนเดียว เปลี่ยนชื่อทีละแบบ ═══
  {
    const rename = async (name: string | null) => { await P.user.update({ where: { id: uid.phone }, data: { name } }); return one("phone"); };
    const each = async (names: string[]) => { const o: Record<string, Any> = {}; for (const x of names) o[x] = await rename(x); return o; };
    const all = (o: Record<string, Any>, want: (k: string) => string) => Object.entries(o).every(([k, v]) => is(v, want(k)));
    const PHONES = ["0812345678", "081-234-5678", "+66 81 234 5678", " (02) 123.4567 ", "๐๘๑-๒๓๔-๕๖๗๘", "＋６６８１２３４５６７８", "1234567"];
    await shop({ fromName: SHOP_SET }); const a = await each(PHONES.slice(0, 3)); await shop(); const b = await each(PHONES);
    chk("C12-S5.1", "ชื่อเป็นเบอร์โทร + ร้านตั้งชื่อผู้ส่ง = ชื่อที่ร้านตั้ง", all(a, () => SHOP_SET), a);
    chk("C12-S5.2", "ชื่อเป็นเบอร์โทร (ติดกัน · ขีด · +66 · วงเล็บ/จุด · เลขไทย · เต็มความกว้าง · 7 หลัก) + ร้านไม่ตั้ง = ชื่อกิจการ", all(b, () => SHOP), b);
    const c = await each(["นก 0812345678", "สาขา 2", "Shop 24", "24", "123456", "0812345678 ฝ่ายขาย", "08123456 + 7"]);
    chk("C12-S5.3", "มีตัวอักษรปน · เลขไม่ถึง 7 หลัก · + กลางข้อความ = ชื่อพนักงานเหมือนเดิม", all(c, (k) => k), c);
    await rename(NAMED); await own("phone", "081-234-5678"); const d1 = await one("phone"); await shop({ fromName: SHOP_SET }); const d2 = await one("phone");
    await rename("0812345678"); await own("phone", "ฝ่ายขาย"); const d3 = await one("phone"); await own("phone", null); await shop();
    chk("C12-S5.4", "ชื่อผู้ส่งรายคนเป็นเบอร์ = ชื่อกิจการ / ชื่อที่ร้านตั้ง (ไม่ถอยไปชื่อบัญชี) · รายคนปกติชนะชื่อบัญชีที่เป็นเบอร์", is(d1, SHOP) && is(d2, SHOP_SET) && is(d3, "ฝ่ายขาย"), { d1, d2, d3 });
    await shop({ fromName: "02-123-4567" }); const e = await one("phone"); await shop();
    chk("C12-S5.5", "ชื่อที่ร้านตั้งเองเป็นเบอร์ = ไม่แตะ", is(e, "02-123-4567"), e);
    const q = await EM.sendEmail(cx("phone"), act("phone"), { contactId: people[0], subject: `ตั้งเวลาเบอร์ ${rand}`, bodyHtml: "<p>ก</p>", scheduledAt: new Date(Date.now() + 3_600_000) }, deps);
    await P.crmEmailMessage.update({ where: { id: q.emailId }, data: { fromName: "0812345678" } }); outbox = []; await EM.runScheduled(new Date(Date.now() + 2 * 3_600_000), { tenantIds: [T], deps });
    chk("C12-S5.6", "ตั้งเวลา: แถวที่เข้าคิวด้วยชื่อเป็นเบอร์ = ออกเป็นชื่อร้าน", q.status === "QUEUED" && outbox.length === 1 && nameOf(outbox[0]) === SHOP, { q, outbox });
  }
  // ═══ 3 ส่งผ่านโดเมนของร้าน ═══
  {
    const D = `mail-${rand}.invalid`; await P.emailDomain.create({ data: { tenantId: T, domain: D, status: "VERIFIED" } });
    const dom = { fromMode: "DOMAIN", fromAddr: `sales@${D}` };
    await shop({ ...dom, fromName: SHOP_SET }); const a = [await one("named"), await one("mail")]; await shop(dom); const b = [await one("named"), await one("mail")]; await shop();
    chk("C12-S3.1", "โดเมนของร้าน: ร้านตั้งชื่อ = ชื่อที่ร้านตั้ง (เดิม) · ร้านไม่ตั้ง = ชื่อพนักงาน หรือชื่อกิจการเมื่อชื่อเป็นอีเมล · ที่อยู่ผู้ส่งเท่าเดิม", a.every((o) => is(o, SHOP_SET)) && is(b[0], NAMED) && is(b[1], SHOP) && [...a, ...b].every((o) => o.from.endsWith(`<sales@${D}>`)) && clean([a, b]), { a, b });
  }
  // ═══ 4 ทุกทางส่ง ═══
  {
    outbox = []; const soon = new Date(Date.now() + 3_600_000);
    const q = await EM.sendEmail(cx("mail"), act("mail"), { contactId: people[0], subject: `ตั้งเวลา ${rand}`, bodyHtml: "<p>ก</p>", scheduledAt: soon }, deps);
    const queuedRow = await mailRow(q.emailId); const none = outbox.length;
    const old = await EM.sendEmail(cx("mail"), act("mail"), { contactId: people[0], subject: `ตั้งเวลาเก่า ${rand}`, bodyHtml: "<p>ก</p>", scheduledAt: soon }, deps);
    await P.crmEmailMessage.update({ where: { id: old.emailId }, data: { fromName: STAFF_MAIL } }); // แถวที่เข้าคิวก่อนใบนี้
    const run = await EM.runScheduled(new Date(Date.now() + 2 * 3_600_000), { tenantIds: [T], deps });
    chk("C12-S4.1", "ตั้งเวลา: แถวที่เข้าคิว + ตอนส่งจริง = ชื่อร้าน · แถวที่เข้าคิวก่อนใบนี้ก็ออกเป็นชื่อร้าน", q.status === "QUEUED" && none === 0 && queuedRow.fromName === SHOP && run.sent === 2 && outbox.length === 2 && outbox.every((x) => nameOf(x) === SHOP), { q, db: queuedRow.fromName, run, outbox });
    outbox = []; const bulk = await EM.sendBulk(cx("mail"), act("mail"), { contactIds: people, subject: `กลุ่ม ${rand}`, bodyHtml: "<p>ก</p>", confirm: true, reason: `ทดสอบ ${rand}` }, deps);
    chk("C12-S4.2", "ส่งกลุ่ม: ทุกฉบับ = ชื่อร้าน", bulk.sent === 2 && outbox.length === 2 && outbox.every((x) => nameOf(x) === SHOP), { bulk, outbox });
    outbox = []; await EM.sendAsSystem({ tenantId: T, systemId: S }, { contactId: people[0], subject: `ระบบ ${rand}`, bodyText: "ก", senderUserId: uid.mail }, deps); await EM.sendAsSystem({ tenantId: T, systemId: S }, { contactId: people[0], subject: `ระบบ2 ${rand}`, bodyText: "ก" }, deps);
    chk("C12-S4.3", "ระบบส่งแทน (ลำดับ/กฎ): มีคนส่งชื่อเป็นอีเมล = ชื่อร้าน · ไม่มีคนส่ง = ไม่มีชื่อ (เดิม)", outbox.length === 2 && nameOf(outbox[0]) === SHOP && nameOf(outbox[1]) === null, outbox);
    outbox = []; const t = await EM.sendTest(cx("mail"), act("mail"), deps);
    chk("C12-S4.4", "จดหมายทดสอบในหน้าตั้งค่า = ชื่อเดียวกับที่ลูกค้าเห็น", t.ok && nameOf(outbox[0]) === SHOP, outbox);
    const view = await EM.resolveRouting(cx("mail"), act("mail")); chk("C12-S4.5", "resolveRouting (ตัวอย่างของหน้าเว็บ) = ชื่อเดียวกับที่ส่งจริง", view.fromName === SHOP, view);
    const left = await P.crmEmailMessage.findMany({ where: { tenantId: T, direction: "OUT", id: { not: old.emailId } }, select: { subject: true, fromName: true, bodyHtml: true, routing: true } });
    chk("C12-S4.6", `ทุกฉบับที่บันทึก (${left.length}): อีเมลพนักงานไม่อยู่ในชื่อ เนื้อความ หรือเส้นทางส่ง`, left.length > 20 && clean(left), left.filter((m: Any) => !clean(m)).slice(0, 3));
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("c12")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await sleep(4000); // งานปลุกคิวหลังเขียนรันแบบไม่รอ — ให้จบก่อนลบ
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
    chk("C12-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native CRM C12 =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
