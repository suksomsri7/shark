// QC — CRM ใบ C6 (เก็บงานฝั่งคำสั่ง) · ความยินยอมที่ชนกันจริง · คำขอส่วนลดกำพร้า · seesOthers ของคีย์ที่มีตัวกรอง · คำอธิบาย force
// เกณฑ์: ledger/native-plan/crm/briefs/C6-notes.md · รหัสข้อ `C6-S<n>` = ข้อ n ของใบงาน
//
// "ชนจริง" = ธุรกรรมของอีกฝั่งเปิดค้างไว้ → ยิงคำสั่ง CRM → รอจนฐานบอกว่าคำสั่งนั้น**ติดล็อกของธุรกรรมที่เปิดค้าง** (pg_blocking_pids) → ค่อย commit
// ทุกอย่างอยู่ในร้านชั่วคราว "C6ทดสอบ …" (slug `qc-ncrm6-<rand>`) ที่สร้างเองและลบเมื่อจบ
// ใบ C7 (หมวด 1ข · รหัส `C7K-`): ล็อกความยินยอมผ่าน `lockConsents` ของโมดูลสมาชิก ไม่มีแถวจอง · ขอไม่รับจริงถึงแถวสมาชิกเสมอ · สมาชิกที่ถูกรวมแล้ว — เกณฑ์: briefs/C7-notes.md
// รอบแก้ R1 ของ C7 (หมวด 1ค · รหัส `C7R-`): กดยกเลิกรับจากอีเมลซ้ำหลังถอนที่สมาชิกล้ม · ช่องที่ข้ามเพราะไม่มีสิทธิ์ · รหัสที่ถูกรวม
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-c6
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
delete process.env.OPS_ALERT_EMAIL; // ข้อสอบทำให้เกิดเหตุ ERROR จริง (C7R-1.x) — ห้ามส่งอีเมลเตือนออกไป
import { createHash, createHmac, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 1100) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => { cks.push({ id, ok: !!ok, sev: s }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`); };
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ncrm6-${rand}`;
const TENANTS: string[] = [], USERS: string[] = [], KEY_IDS: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Res = { status: number; data: Any; code?: string; msg?: string; hint?: string; text: string };

/**
 * เปิดธุรกรรมค้าง (`first`) → ยิง `fire` → รอจน `fire` ติดล็อกของธุรกรรมนี้จริง → `then` → commit → คืนผลของ `fire`
 * `blocked` = ฐานยืนยันว่าซ้อนกันจริง (false = ไม่ได้ชน ⇒ ข้อสอบต้องล้ม ไม่ใช่ผ่านเพราะโชค)
 */
async function overlap(first: (tx: Any) => Promise<unknown>, fire: () => Promise<Res>, then: (tx: Any) => Promise<unknown> = async () => undefined): Promise<{ r: Res; blocked: boolean }> {
  let going: Promise<Res> | null = null; let blocked = false;
  await P.$transaction(async (tx: Any) => {
    await first(tx);
    const pid = Number((await tx.$queryRaw`SELECT pg_backend_pid() AS p`)[0].p);
    let settled = false;
    going = fire().finally(() => { settled = true; });
    for (let i = 0; i < 60 && !blocked && !settled; i++) {
      await sleep(60);
      blocked = Number((await P.$queryRaw`SELECT count(*)::int AS n FROM pg_stat_activity WHERE pid <> ${pid}::int AND ${pid}::int = ANY(pg_blocking_pids(pid))`)[0].n) > 0;
    }
    await then(tx);
  }, { timeout: 30_000, maxWait: 20_000 });
  return { r: await going!, blocked };
}

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/crm/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { CRM_OPS } = (await import("@/lib/modules/crm/api/registry" as string)) as { CRM_OPS: Any[] };
  const deals = (await import("@/lib/modules/crm/deals" as string)) as Any;
  const pipes = (await import("@/lib/modules/crm/pipelines" as string)) as Any;
  const contacts = (await import("@/lib/modules/crm/contacts" as string)) as Any;
  const companies = (await import("@/lib/modules/crm/companies" as string)) as Any;
  const consents = (await import("@/lib/modules/crm/consents" as string)) as Any;
  const member = (await import("@/lib/modules/member" as string)) as Any;

  // ═══ ร้าน · คน · ทีม ═══
  const T = (await P.tenant.create({ data: { name: `C6ทดสอบ ${rand}`, slug: TAG } })).id as string; TENANTS.push(T);
  const SYS = (await createSystem(T, "CRM", `งานขาย ${rand}`)).id as string;
  await P.appSystem.update({ where: { id: SYS }, data: { settings: { crm: { uiVersion: 2, bridgesEnabled: false } } } });
  const MEM = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const who = {} as Record<string, { id: string; role: string; permissions: Any; tok: string }>;
  for (const [k, role] of [["owner", "OWNER"], ["mgr", "MANAGER"], ["a", "STAFF"], ["b", "STAFF"], ["c", "STAFF"]] as const) {
    const permissions = role === "STAFF" ? { "crm.contact.read": true, "crm.company.read": true, "crm.deal.read": true, "crm.deal.update": true, "crm.deal.lines": true } : {};
    const u = await P.user.create({ data: { email: `${TAG}-${k}@qc.invalid`, name: `คน${k} ${rand}` } }); USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess: [], acceptedAt: new Date() } });
    who[k] = { id: u.id, role, permissions, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token };
  }
  const team = async (name: string, ks: string[]) => { const t = await P.team.create({ data: { tenantId: T, name: `${name} ${rand}` } }); for (const k of ks) await P.teamMember.create({ data: { tenantId: T, teamId: t.id, userId: who[k]!.id } }); return t.id as string; };
  const [TA, TB, TC] = [await team("ทีมก", ["a", "b"]), await team("ทีมข", ["b"]), await team("ทีมค", ["c"])];
  const act = (n: string) => ({ userId: who[n]!.id, role: who[n]!.role, unitAccess: [], permissions: who[n]!.permissions });
  const cx = (n = "owner") => ({ tenantId: T, systemId: SYS, actorUserId: who[n]!.id });
  const PIPE = await pipes.createPipeline(cx(), act("owner"), { name: `สาย ${rand}`, stages: [{ name: "เริ่ม" }, { name: "ชนะ", kind: "WON" }, { name: "แพ้", kind: "LOST" }], isDefault: true });
  let n = 0;
  const mkContact = async (x: Any = {}) => {
    const r = await contacts.createContact(cx(), act("owner"), { firstName: `ลูกค้า${++n} ${rand}`, phone: `09${String(10_000_000 + ((parseInt(rand, 16) + n * 7919) % 89_999_999))}`, email: `c${n}-${rand}@qc.invalid`, sourceKind: "CRM", force: true });
    await P.crmContact.update({ where: { id: r.contact.id }, data: { ownerUserId: null, teamId: null, lineUserId: `U${rand}${n}`, ...x } });
    return r.contact.id as string;
  };
  const mkDeal = async (contactId: string, x: Any = {}) => { const d = await deals.createDeal(cx(), act("owner"), { pipelineId: PIPE.id, title: `ดีล${++n} ${rand}`, contactId, valueSatang: 100_000 }); await P.crmDeal.update({ where: { id: d.id }, data: { ownerUserId: null, teamId: null, ...x } }); return d.id as string; };

  // ═══ ผู้เรียก (route จริง) ═══
  let seq = 0;
  const cool = () => P.chatRateBucket.deleteMany({ where: { OR: [...USERS, ...KEY_IDS].map((x) => ({ key: { contains: x } })) } });
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, hint: b?.error?.hint, text }; };
  const init = (method: string, headers: Record<string, string>, body: unknown, idem?: string) => { if (method !== "GET") { headers["idempotency-key"] = idem ?? `${TAG}-${++seq}`; headers["content-type"] = "application/json"; } return { method, headers, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) }; };
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const app = async (name: string, method: string, path: string, body?: unknown, idem?: string) => shape(await gw[method](new Request(`http://x/api/mobile/v1/crm${path}`, init(method, { authorization: `Bearer ${who[name]!.tok}`, "x-tenant-id": T, "x-shark-system": SYS }, body, idem)), { params: Promise.resolve({ module: "crm", path: segs(path) }) }));
  const rest = async (raw: string, path: string) => shape(await v1.GET(new Request(`http://x/api/v1/crm${path}`, init("GET", { authorization: `Bearer ${raw}` }, null)), { params: Promise.resolve({ path: segs(path) }) }));
  const brief = (r: Res) => ({ s: r.status, c: r.code, h: r.hint, m: r.msg, d: r.data });

  // ════════════════════════════ 1 ความยินยอม: ลูกค้าถอนแทรกกลาง ════════════════════════════
  {
    const mctx = { tenantId: T, systemId: MEM, actorUserId: null };
    const linked = async () => { const c = await mkContact(); const r = await app("mgr", "POST", `/contacts/${c}/convert`, { member: { systemId: MEM } }); if (r.status !== 200) throw new Error(`fixture: แปลงเป็นสมาชิกไม่ได้ ${cut(brief(r))}`); return { c, cust: (await P.crmContact.findUnique({ where: { id: c } })).memberCustomerId as string }; };
    /** ลูกค้ากดเองจากหน้าสมาชิก — บริการจริงของระบบสมาชิก (คำสั่ง SQL ชุดเดียวกับทางจริง · tx = ค้างไว้ก่อน commit) */
    const self = (cust: string, channel: string, granted: boolean, tx?: Any) => member.setConsent(mctx, { userId: "", role: "CUSTOMER", unitAccess: [], permissions: {}, customerId: cust }, cust, { channel, granted, source: "CUSTOMER_SELF" }, tx);
    const row = (cust: string, channel: string) => P.memberConsent.findUnique({ where: { customerId_channel: { customerId: cust, channel } } }) as Promise<Any>;
    const seen = async (c: string, k: string) => { const x = (await app("mgr", "GET", `/contacts/${c}`)).data?.consent?.channels?.find((y: Any) => y.channel === k); return { granted: x?.granted ?? null, at: x?.at ?? null }; };
    const flag = async (cust: string) => (await P.customer.findUnique({ where: { id: cust } })).marketingConsent as boolean;
    const put = (c: string, channel: string, expected?: Any, idem?: string, granted = true) => app("mgr", "PUT", `/contacts/${c}/consents`, { channel, granted, ...(expected ? { expected } : {}) }, idem);
    const refused = (r: Res) => r.status === 409 && r.code === "state_conflict" && /current: withdrawn/.test(r.hint ?? "");

    const A = await linked(); await self(A.cust, "LINE", true); const eA = await seen(A.c, "LINE");
    const ra = await overlap((tx) => self(A.cust, "LINE", false, tx), () => put(A.c, "LINE", eA, `${TAG}-A`)); const wA = await row(A.cust, "LINE");
    chk("C6-S1.1", "มีแถวอยู่แล้ว: ลูกค้าถอนระหว่างที่พนักงานกดยินยอม (ธุรกรรมซ้อนจริง) = 409 พร้อมค่าปัจจุบัน · การถอนของลูกค้ายังอยู่", ra.blocked && refused(ra.r) && wA.granted === false && wA.source === "CUSTOMER_SELF", { b: ra.blocked, r: brief(ra.r), wA });

    const B = await linked(); const eB = await seen(B.c, "LINE");
    const rb = await overlap((tx) => self(B.cust, "LINE", false, tx), () => put(B.c, "LINE", eB)); const wB = await row(B.cust, "LINE");
    chk("C6-S1.2", "ยังไม่เคยมีแถว (ไม่มีอะไรให้ล็อก): ลูกค้ากดไม่ยินยอมแทรก = 409 · แถวของลูกค้ายังอยู่", eB.granted === null && rb.blocked && refused(rb.r) && wB.granted === false && wB.source === "CUSTOMER_SELF", { eB, b: rb.blocked, r: brief(rb.r), wB });

    const C = await linked(); await self(C.cust, "LINE", false); const eC = await seen(C.c, "LINE"); await sleep(5);
    const rc = await overlap((tx) => self(C.cust, "LINE", false, tx), () => put(C.c, "LINE", eC));
    chk("C6-S1.3", "ลูกค้ายืนยันไม่ยินยอมซ้ำแทรก (ค่าเท่าเดิม เวลาใหม่) = 409 ไม่ถูกทับ", rc.blocked && refused(rc.r) && (await row(C.cust, "LINE")).granted === false, { b: rc.blocked, r: brief(rc.r) });

    // ตัวเทียบ: ไม่ส่ง expected = พฤติกรรมเดิม (คำสั่งหลังสุดชนะ)
    const D = await linked(); await self(D.cust, "LINE", true);
    const rd = await overlap((tx) => self(D.cust, "LINE", false, tx), () => put(D.c, "LINE")); const wD = await row(D.cust, "LINE");
    chk("C6-S1.4", "ตัวเทียบ: ชนแบบเดียวกันแต่ไม่ส่ง expected = บันทึกทับเหมือนเดิม (200)", rd.blocked && rd.r.status === 200 && wD.granted === true && wD.source === "STAFF", { b: rd.blocked, r: brief(rd.r), wD });

    // แถวอื่นของลูกค้าคนเดียวกันถูกเขียนพร้อมกัน = ไม่ใช่การชนของช่องทางนี้
    const E = await linked(); await self(E.cust, "SMS", true); const eE = await seen(E.c, "LINE");
    const re = await overlap(async (tx) => { await self(E.cust, "SMS", false, tx); await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${E.cust} FOR UPDATE`; }, () => put(E.c, "LINE", eE));
    const [wS, wL] = [await row(E.cust, "SMS"), await row(E.cust, "LINE")];
    chk("C6-S1.5", "ลูกค้าถอนอีกช่องทางพร้อมกัน = บันทึกได้ในคำสั่งเดียว · ทั้งสองช่องทางและธงการตลาดรวมถูกต้อง", re.blocked && re.r.status === 200 && wS.granted === false && wL?.granted === true && (await flag(E.cust)) === true, { b: re.blocked, r: brief(re.r), wS, wL, flag: await flag(E.cust) });

    // ธงการตลาดรวม (Customer.marketingConsent) ต้องตามแถวจริง เมื่อสองฝั่งถอนคนละช่องทางพร้อมกัน (C6-review กลาง 1)
    const both = async () => { const x = await linked(); await self(x.cust, "LINE", true); await self(x.cust, "EMAIL", true); return { ...x, e: await seen(x.c, "LINE"), was: await flag(x.cust) }; };
    const rows = async (cust: string) => [(await row(cust, "LINE"))?.granted, (await row(cust, "EMAIL"))?.granted, await flag(cust)];
    const I = await both(); const ri = await overlap((tx) => tx.$queryRaw`SELECT "id" FROM "CrmContact" WHERE "id" = ${I.c} FOR UPDATE`, () => put(I.c, "LINE", I.e, undefined, false), () => self(I.cust, "EMAIL", false)); const zi = await rows(I.cust);
    chk("C6-S1.10", "พนักงานถอน LINE ค้างอยู่ ลูกค้าถอน EMAIL จบก่อน = ถอนครบ ธงการตลาดรวมเป็น false", I.was === true && ri.blocked && ri.r.status === 200 && same(zi, [false, false, false]), { was: I.was, b: ri.blocked, r: brief(ri.r), zi });
    const J = await both(); const rj = await overlap((tx) => self(J.cust, "EMAIL", false, tx), () => put(J.c, "LINE", J.e, undefined, false)); const zj = await rows(J.cust);
    chk("C6-S1.11", "ลูกค้าถอน EMAIL ยังไม่ commit ตอนพนักงานถอน LINE = พนักงานรอ แล้วธงการตลาดรวมเป็น false", J.was === true && rj.blocked && rj.r.status === 200 && same(zj, [false, false, false]), { was: J.was, b: rj.blocked, r: brief(rj.r), zj });
    const K = await linked(); const rk = await put(K.c, "LINE", { granted: true, at: null });
    chk("C6-S1.12", "ยังไม่เคยมีแถวแล้ว expected ไม่ตรง = 409 current: none · ไม่มีแถวใหม่ของช่องทางใดเลย", rk.status === 409 && /current: none/.test(rk.hint ?? "") && (await P.memberConsent.count({ where: { customerId: K.cust } })) === 0, { r: brief(rk), rows: await P.memberConsent.findMany({ where: { customerId: K.cust } }) });
    const L = await linked(); const rl = await overlap((tx) => tx.$queryRaw`SELECT "id" FROM "CrmContact" WHERE "id" = ${L.c} FOR UPDATE`, () => put(L.c, "LINE", { granted: null, at: null }), (tx) => tx.crmContact.update({ where: { id: L.c }, data: { memberCustomerId: null } }));
    chk("C6-S4.3", "ถูกถอดการผูกสมาชิกระหว่างบันทึก = 409 · ไม่มีแถวทั้งสองฝั่ง", rl.blocked && rl.r.status === 409 && /current: none/.test(rl.r.hint ?? "") && (await row(L.cust, "LINE")) === null && (await P.crmContactConsent.count({ where: { contactId: L.c, channel: "LINE" } })) === 0, { b: rl.blocked, r: brief(rl.r) });
    await cool();

    // หลัง 409: รหัสกันกดซ้ำเดิมไม่ติดคำตอบเก่า · อ่านค่าใหม่แล้วกดได้
    const again = await put(A.c, "LINE", eA, `${TAG}-A`); const fresh = await seen(A.c, "LINE"); const ok = await put(A.c, "LINE", fresh);
    const logs = await P.auditLog.count({ where: { tenantId: T, action: "member.privacy.consent", targetId: A.cust, actorId: who.mgr!.id } }); const evs = await P.outboxEvent.count({ where: { tenantId: T, type: "member.consent.changed", payload: { path: ["customerId"], equals: A.cust } } });
    chk("C6-S1.6", "หลังถูกปฏิเสธ: ส่งซ้ำด้วยของเก่า = 409 · อ่านใหม่แล้วกด = สำเร็จ · รอบที่ถูกปฏิเสธไม่ทิ้งแถวบันทึก/เหตุการณ์ของพนักงาน", again.status === 409 && ok.status === 200 && (await row(A.cust, "LINE")).granted === true && logs === 1 && evs === 3, { again: brief(again), ok: brief(ok), logs, evs });

    // ยังไม่ผูกสมาชิก: ล็อกแถวผู้ติดต่อพอ — สองคนยิงพร้อมกันจากค่าที่เห็นเดียวกัน
    const F = await mkContact(); const race = await Promise.all([put(F, "LINE", { granted: null, at: null }), put(F, "LINE", { granted: null, at: null }), put(F, "LINE", { granted: null, at: null })]);
    chk("C6-S1.7", "ลูกค้าที่ยังไม่เป็นสมาชิก: ยิงพร้อมกันสามครั้งจากค่าเดียวกัน = สำเร็จครั้งเดียว แถวเดียว", same(race.map((r) => r.status).sort(), [200, 409, 409]) && (await P.crmContactConsent.count({ where: { contactId: F, channel: "LINE" } })) === 1, race.map(brief));
    // สมาชิก: พนักงานสองคนพร้อมกัน
    const G = await linked(); const eG = await seen(G.c, "LINE"); const rg = await Promise.all([put(G.c, "LINE", eG), put(G.c, "LINE", eG), put(G.c, "LINE", eG)]);
    chk("C6-S1.8", "ลูกค้าที่เป็นสมาชิก: ยิงพร้อมกันสามครั้งจากค่าเดียวกัน = สำเร็จครั้งเดียว", same(rg.map((r) => r.status).sort(), [200, 409, 409]), rg.map(brief));
    await cool();

    // ═══ 4 เพิ่งถูกผูกสมาชิกระหว่างบันทึก ═══
    const H = await linked(); const X = await mkContact(); const body = { granted: null, at: null };
    const rh = await overlap((tx) => tx.$queryRaw`SELECT "id" FROM "CrmContact" WHERE "id" = ${X} FOR UPDATE`, () => put(X, "LINE", body, `${TAG}-X`), async (tx) => { await tx.crmContact.update({ where: { id: H.c }, data: { memberCustomerId: null } }); await tx.crmContact.update({ where: { id: X }, data: { memberCustomerId: H.cust } }); });
    const none = [await P.crmContactConsent.count({ where: { contactId: X, channel: "LINE" } }), await row(H.cust, "LINE")];
    chk("C6-S4.1", "ถูกผูกสมาชิกระหว่างบันทึก = 409 พร้อมค่าปัจจุบัน (none) · ไม่มีแถวทั้งสองฝั่ง", rh.blocked && rh.r.status === 409 && rh.r.code === "state_conflict" && /current: none/.test(rh.r.hint ?? "") && same(none, [0, null]), { b: rh.blocked, r: brief(rh.r), none });
    const rx = await put(X, "LINE", body, `${TAG}-X`);
    chk("C6-S4.2", "รหัสกันกดซ้ำเดิมใช้ลองใหม่ได้ (ไม่ติด 409 เดิม) และบันทึกลงที่สมาชิก", rx.status === 200 && (await row(H.cust, "LINE"))?.granted === true && (await P.crmContactConsent.count({ where: { contactId: X, channel: "LINE" } })) === 0, brief(rx));

    // `ifChanged` (แจ้งสแปม): ครั้งที่สองไม่เขียนซ้ำ — ไม่มีแถว/เหตุการณ์/สมุดตรวจ/ประวัติเพิ่ม
    const trace = async (cust: string) => [await P.auditLog.count({ where: { tenantId: T, action: "member.privacy.consent", targetId: cust } }), await P.outboxEvent.count({ where: { tenantId: T, type: "member.consent.changed", payload: { path: ["customerId"], equals: cust } } }), await P.memberActivity.count({ where: { customerId: cust, type: "CONSENT_REFUSED_AGAIN" } })];
    const quitOnce = (c: string, source: string) => consents.set(cx("mgr"), act("mgr"), c, { channel: "LINE", granted: false, source }, { ifChanged: true }) as Promise<Any>;
    const one = await quitOnce(X, "UNSUBSCRIBE"); const t1 = await trace(H.cust); const two = await quitOnce(X, "UNSUBSCRIBE"); const t2 = await trace(H.cust);
    chk("C6-S1.9", "ตัวเทียบ: ifChanged เดิม — ครั้งแรกบันทึก ครั้งที่สองไม่เขียนซ้ำ (ทุกที่)", one.via === "MEMBER" && !one.unchanged && two.unchanged === true && same(t1, t2) && (await row(H.cust, "LINE")).granted === false, { one, two, t1, t2 });

    // ════════════════════════════ 1ข ใบ C7: ตัวล็อกของระบบสมาชิก · ขอไม่รับจริง · สมาชิกที่ถูกรวม ════════════════════════════
    await cool();
    const PR = (await import("@/lib/modules/member/profile" as string)) as Any; const PV = (await import("@/lib/modules/member/privacy" as string)) as Any; const emails = (await import("@/lib/modules/crm/emails" as string)) as Any;
    const boss = { ...mctx, actorUserId: who.owner!.id };
    const mergeM = (keepId: string, mergeId: string) => PR.mergeMembers(boss, act("owner"), { keepId, mergeId, confirm: "MERGE" });
    const tel = () => `08${String(10_000_000 + ((parseInt(rand, 16) + ++n * 7919) % 89_999_999))}`;
    /** ลูกค้าสมัครเอง (LIFF) — `false` = ไม่ติ๊กช่องนั้นตอนสมัคร */
    const signup = async (rows: Record<string, boolean>, x: Any = {}) => (await PR.createMember(boss, act("owner"), { phone: tel(), name: `สมัคร${n} ${rand}`, source: "LIFF", consents: Object.entries(rows).map(([channel, granted]) => ({ channel, granted, source: "LIFF" })), ...x })).customerId as string;
    const on = async (cust: string, x: Any = {}) => mkContact({ memberCustomerId: cust, ...x });
    const proof = (w: Any) => [w?.granted, w?.source, w?.revokedAt?.getTime() ?? null, w?.byUserId ?? null];
    const optOut = (c: string) => app("mgr", "PUT", `/contacts/${c}/opt-out`, { optOut: true, source: "STAFF" });
    const again7 = (cust: string, channel: string) => P.memberActivity.count({ where: { customerId: cust, type: "CONSENT_REFUSED_AGAIN", data: { path: ["channel"], equals: channel } } });

    // ไม่ติ๊กตอนสมัคร ≠ ถอน: ขอไม่รับผ่าน CRM ต้องประทับเป็นถอนจริง · ลูกค้าถอนเองไว้ก่อน = แถวเดิมไม่ถูกทับ
    const u1 = await signup({ EMAIL: false, SMS: false }); await self(u1, "LINE", true); await self(u1, "LINE", false); const c1 = await on(u1);
    const [b1, l1] = [await row(u1, "EMAIL"), await row(u1, "LINE")]; await sleep(5); const q1 = await optOut(c1); const [b2, l2] = [await row(u1, "EMAIL"), await row(u1, "LINE")];
    chk("C7K-1.1", "ไม่ติ๊กตอนสมัครแล้วขอไม่รับผ่าน CRM = แถวสมาชิกเป็นถอนจริง (เวลาใหม่ · ที่มา STAFF · คนกด)", q1.status === 200 && b1.source === "LIFF" && b2.granted === false && b2.source === "STAFF" && b2.revokedAt > b1.revokedAt && b2.byUserId === who.mgr!.id, { q: brief(q1), b1: proof(b1), b2: proof(b2) });
    chk("C7K-1.2", "ลูกค้าถอนเองไว้ก่อน แล้วพนักงานขอไม่รับซ้ำ = เวลา/ที่มาเดิมไม่ถูกทับ · มีประวัติยืนยันซ้ำหนึ่งแถว", l1.source === "CUSTOMER_SELF" && same(proof(l1), proof(l2)) && (await again7(u1, "LINE")) === 1, { l1: proof(l1), l2: proof(l2), a: await again7(u1, "LINE") });
    const y1 = await signup({ EMAIL: true }); await mergeM(y1, u1);
    chk("C7K-1.3", "รวมสมาชิกคนนั้นกับคนที่ยินยอม = ไม่ยินยอม (การขอไม่รับไม่หาย)", (await row(y1, "EMAIL"))?.granted === false, proof(await row(y1, "EMAIL")));

    // พนักงานที่แก้ลูกค้า CRM ได้แต่ไม่มีสิทธิ์แก้สมาชิก: ไม่เหลืออะไรให้ถอน = บันทึกขอไม่รับได้เหมือนเดิม · ยังมีช่องที่ยินยอม = ไม่บันทึกครึ่งเดียว
    {
      const seller = { ...act("a"), permissions: { ...who.a!.permissions, "crm.contact.update": true } }; const all: Record<string, boolean> = { LINE: false, WHATSAPP: false, EMAIL: false, SMS: false, PHONE: false, PUSH: false };
      const [p1, p2] = [await on(await signup(all), { ownerUserId: who.a!.id }), await on(await signup({ ...all, LINE: true }), { ownerUserId: who.a!.id })];
      const go = (c: string) => contacts.setOptOut(cx("a"), seller, c, { optOut: true }).then(() => "ok", (e: Any) => e?.code); const res = [await go(p1), await go(p2)]; const flags = [(await P.crmContact.findUnique({ where: { id: p1 } })).marketingOptOut, (await P.crmContact.findUnique({ where: { id: p2 } })).marketingOptOut];
      chk("C7K-1.4", "ตัวเทียบ: พนักงานที่ไม่มีสิทธิ์แก้สมาชิก — ทุกช่องไม่ยินยอมอยู่แล้ว = บันทึกได้ · ยังมีช่องที่ยินยอม = ปฏิเสธ ไม่ตั้งธง", same(res, ["ok", "CONFLICT"]) && same(flags, [true, false]), { res, flags });
    }

    // ifChanged: แถว false ที่ไม่ใช่การถอนจริง ห้ามข้าม
    const u2 = await signup({ LINE: false }); const c2 = await on(u2); const s0 = await row(u2, "LINE"); await sleep(5);
    const [i1, i2] = [await quitOnce(c2, "UNSUBSCRIBE"), await quitOnce(c2, "UNSUBSCRIBE")]; const s1 = await row(u2, "LINE");
    chk("C7K-2.1", "ifChanged ถอนกับแถวไม่ติ๊กตอนสมัคร = ไม่ข้าม (ประทับเป็นลูกค้าถอน) · ครั้งที่สองข้าม", !i1.unchanged && i2.unchanged === true && s0.source === "LIFF" && s1.source === "CUSTOMER_SELF" && s1.revokedAt > s0.revokedAt && same((await trace(u2)).slice(2), [0]), { i1, i2, s0: proof(s0), s1: proof(s1) });
    const u3 = await signup({}); const c3 = await on(u3); await put(c3, "LINE", undefined, undefined, false); const s3 = await row(u3, "LINE");
    const st = [await quitOnce(c3, "STAFF"), await quitOnce(c3, "STAFF")];
    chk("C7K-2.2", "ifChanged ถอนกับแถวถอนที่พิสูจน์จากค่าที่คืนไม่ได้ (ที่มา STAFF) = เรียกยืนยันหนึ่งครั้ง ไม่ทับแถว · ครั้งถัดไปข้าม", !st[0].unchanged && st[1].unchanged === true && same(proof(s3), proof(await row(u3, "LINE"))) && (await again7(u3, "LINE")) === 1, { st, a: await again7(u3, "LINE") });
    await self(u3, "SMS", true); const g3 = await consents.set(cx("mgr"), act("mgr"), c3, { channel: "SMS", granted: true }, { ifChanged: true });
    chk("C7K-2.3", "ตัวเทียบ: ifChanged ให้ ที่ยินยอมอยู่แล้ว = ไม่เขียน (ที่มาของลูกค้าคงเดิม)", g3.unchanged === true && (await row(u3, "SMS")).source === "CUSTOMER_SELF", { g3, w: proof(await row(u3, "SMS")) });

    // แจ้งสแปมที่ยิงซ้ำหลังเครื่องดับ (ธงตั้งแล้ว แต่ขั้นถอนยังไม่เกิด) กับแถวไม่ติ๊กตอนสมัคร
    {
      const u = await signup({ EMAIL: false }); const c = await on(u, { emailOptOut: true }); const pid = `${TAG}-prov`; const ev = `${TAG}-svix`; const secret = `whsec_${randomBytes(24).toString("base64")}`; const was = process.env.RESEND_WEBHOOK_SECRET;
      await sleep(5);
      const mail = await P.crmEmailMessage.create({ data: { tenantId: T, systemId: SYS, contactId: c, direction: "OUT", messageId: `${SYS}:<${TAG}@qc.invalid>`, threadKey: TAG, fromAddr: "qc@qc.invalid", subject: "ทดสอบ", status: "SENT", providerId: pid, trackTokenHash: TAG, sentAt: new Date() } });
      await P.crmEmailEvent.create({ data: { tenantId: T, emailId: mail.id, kind: "COMPLAINT", providerEventId: ev, at: new Date() } });
      process.env.RESEND_WEBHOOK_SECRET = secret;
      const hook = async () => { const rawBody = JSON.stringify({ type: "email.complained", data: { email_id: pid } }); const ts = String(Math.floor(Date.now() / 1000)); const sig = createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${ev}.${ts}.${rawBody}`).digest("base64"); return emails.providerWebhook({ rawBody, headers: { "svix-id": ev, "svix-timestamp": ts, "svix-signature": `v1,${sig}` } }); };
      try { const h1 = await hook(); const w1 = await row(u, "EMAIL"); const [h2, h3] = await Promise.all([hook(), hook()]); const w2 = await row(u, "EMAIL");
        chk("C7K-2.4", "แจ้งสแปมยิงซ้ำหลังเครื่องดับ: แถวไม่ติ๊กตอนสมัครกลายเป็นลูกค้าถอนจริง · ยิงซ้ำอีกไม่เขียนเพิ่ม", [h1, h2, h3].every((h) => h.status === 200) && w1.source === "CUSTOMER_SELF" && same(proof(w1), proof(w2)) && same(await trace(u), [1, 1, 0]), { h: [h1, h2, h3], w1: proof(w1), w2: proof(w2), t: await trace(u) });
      } finally { if (was === undefined) delete process.env.RESEND_WEBHOOK_SECRET; else process.env.RESEND_WEBHOOK_SECRET = was; }
    }
    await cool();

    // สมาชิกที่ถูกรวมแล้ว แต่ผู้ติดต่อยังชี้รหัสเก่า
    const old = async (x: Any = {}) => { const [k, m] = [await signup({ LINE: true, EMAIL: true }), await signup({})]; await mergeM(k, m); return { k, m, c: await on(m, x) }; };
    const o1 = await old(); const none1 = { granted: null, at: null };
    const g = [await put(o1.c, "SMS"), await put(o1.c, "SMS", none1)];
    chk("C7K-3.1", "ลูกค้าถูกรวมแล้ว: ให้ = 409 ข้อความไทยบอกให้ไปที่สมาชิกที่เก็บไว้ (ส่ง/ไม่ส่ง expected) · ไม่มีแถวใหม่ทั้งสองรหัส", g.every((r) => r.status === 409 && r.code === "state_conflict" && /ถูกรวม/.test(r.msg ?? "") && !/^current:/.test(r.hint ?? "")) && (await row(o1.k, "SMS")) === null && (await P.memberConsent.count({ where: { customerId: o1.m } })) === 0, g.map(brief));
    const gi = await consents.set(cx("mgr"), act("mgr"), o1.c, { channel: "LINE", granted: true }, { ifChanged: true }).then((r: Any) => r, (e: Any) => e);
    chk("C7K-3.2", "ลูกค้าถูกรวมแล้ว: ifChanged ให้ ไม่ตอบ unchanged จากค่าของคนที่เก็บไว้ = CONFLICT", gi?.code === "CONFLICT" && /ถูกรวม/.test(gi.message), { code: gi?.code, m: gi?.message, u: gi?.unchanged });
    // รหัสเก่ามีแถว "ไม่ยินยอม" ค้าง — เดิมการถอนถูกข้ามและไม่ถึงคนที่เก็บไว้
    await P.memberConsent.create({ data: { tenantId: T, customerId: o1.m, channel: "LINE", granted: false, source: "STAFF", revokedAt: new Date() } });
    const qi = await quitOnce(o1.c, "UNSUBSCRIBE");
    chk("C7K-3.3", "ลูกค้าถูกรวมแล้ว: ifChanged ถอนไม่ถูกข้ามเพราะแถวค้างที่รหัสเก่า = ถอนถึงคนที่เก็บไว้", !qi.unchanged && (await row(o1.k, "LINE")).granted === false && (await row(o1.k, "EMAIL")).granted === true, { qi, k: proof(await row(o1.k, "LINE")) });
    await P.memberConsent.create({ data: { tenantId: T, customerId: o1.m, channel: "EMAIL", granted: true, source: "STAFF", grantedAt: new Date() } });
    const qa = await optOut(o1.c); const all1 = await P.memberConsent.findMany({ where: { customerId: { in: [o1.k, o1.m] } } });
    chk("C7K-3.4", "ลูกค้าถูกรวมแล้ว: ขอไม่รับ = สำเร็จ · ไม่เหลือรหัสใดในสายที่ยังยินยอม · ธงการตลาดรวมเป็น false", qa.status === 200 && all1.length >= 7 && all1.every((w: Any) => w.granted === false && w.revokedAt) && (await flag(o1.k)) === false && (await flag(o1.m)) === false, { q: brief(qa), all1: all1.map((w: Any) => [w.customerId === o1.k ? "k" : "m", w.channel, w.granted]) });

    const o2 = await old(); const r1 = await put(o2.c, "LINE", none1, undefined, false); const mid = [(await row(o2.k, "LINE")).granted, await P.memberConsent.count({ where: { customerId: o2.m } })];
    const r2 = await put(o2.c, "LINE", { granted: /current: granted/.test(r1.hint ?? "") }, undefined, false); const e1 = await seen(o2.c, "EMAIL"); const r3 = await put(o2.c, "EMAIL", e1, undefined, false); const e2 = await seen(o2.c, "EMAIL");
    chk("C7K-3.5", "expected จากรหัสเก่า = 409 พร้อมค่าปัจจุบัน ไม่เขียนอะไร · ส่งซ้ำด้วยค่านั้น = ถอนถึงคนที่เก็บไว้", r1.status === 409 && /^current: granted/.test(r1.hint ?? "") && same(mid, [true, 0]) && r2.status === 200 && (await row(o2.k, "LINE")).granted === false, { r1: brief(r1), mid, r2: brief(r2) });
    chk("C7K-3.6", "จอโหลดใหม่เห็นค่าเดียวกับที่ระบบเทียบ (ค่า + เวลา) แล้วส่งสำเร็จ ไม่วน 409", e1.granted === true && !!e1.at && r3.status === 200 && e2.granted === false && e2.at === r3.data.at && (await row(o2.k, "EMAIL")).granted === false, { e1, r3: brief(r3), e2 });
    const o3 = await old(); const cRow = await P.crmContact.findUnique({ where: { id: o3.c } });
    chk("C7K-3.7", "ลูกค้าถูกรวมแล้ว: จอเห็นว่ายินยอม แต่ตัวตัดสินการส่งยังอ่านรหัสที่ผูก = ไม่ส่ง · ตัวเทียบ: ชี้คนที่เก็บไว้แล้ว = ส่งได้", (await seen(o3.c, "LINE")).granted === true && (await consents.canContact(cRow, "LINE")) === false && (await consents.canContact({ ...cRow, memberCustomerId: o3.k }, "LINE")) === true, await seen(o3.c, "LINE"));
    await cool();

    // แปลง/รวมผู้ติดต่อ: ประทับการขอไม่รับ · สมุดตรวจแยก "ถอนใหม่" กับ "ถอนอยู่แล้ว" · ไม่ส่งช่องที่ไม่เคยตอบ
    const auditOf = async (cust: string, via: string) => ((await P.auditLog.findMany({ where: { tenantId: T, action: "member.privacy.consent", targetId: cust } })) as Any[]).map((x) => x.after).filter((x) => x?.via === via);
    const u5 = await signup({ EMAIL: false }); await self(u5, "LINE", false); const l5 = await row(u5, "LINE"); const phone5 = (await P.customer.findUnique({ where: { id: u5 } })).phone;
    const c5 = await mkContact({ phone: phone5, email: null, marketingOptOut: true }); const v5 = await app("mgr", "POST", `/contacts/${c5}/convert`, { member: { systemId: MEM } }); const a5 = await auditOf(u5, "crm.contact.convert");
    chk("C7K-4.1", "แปลงแล้วผูกสมาชิกเดิม: ช่องไม่ติ๊กถูกประทับเป็นถอนจริง · ช่องที่ลูกค้าถอนเองไม่ถูกทับ และสมุดตรวจไม่บอกว่าเพิ่งถอน", v5.status === 200 && (await P.crmContact.findUnique({ where: { id: c5 } })).memberCustomerId === u5 && (await row(u5, "EMAIL")).source === "STAFF" && same(proof(l5), proof(await row(u5, "LINE"))) && a5.length === 1 && a5[0].revoked.includes("EMAIL") && !a5[0].revoked.includes("LINE") && same(a5[0].alreadyRefused, ["LINE"]), { v: brief(v5), a5 });
    const c6 = await mkContact(); await put(c6, "EMAIL"); await put(c6, "SMS", undefined, undefined, false); const v6 = await app("mgr", "POST", `/contacts/${c6}/convert`, { member: { systemId: MEM } }); const u6 = (await P.crmContact.findUnique({ where: { id: c6 } })).memberCustomerId; const w6 = (await P.memberConsent.findMany({ where: { customerId: u6 }, orderBy: { channel: "asc" } })).map((w: Any) => [w.channel, w.granted]);
    chk("C7K-4.2", "แปลงแล้วสร้างสมาชิกใหม่: คัดลอกเฉพาะช่องที่ลูกค้าเคยตอบ (ไม่มีแถวไม่ยินยอมของช่องที่ไม่เคยถาม)", v6.status === 200 && same(w6, [["EMAIL", true], ["SMS", false]]), { v: brief(v6), w6 });
    const u7 = await signup({ EMAIL: false }); await self(u7, "SMS", false); const s7 = await row(u7, "SMS"); const keep7 = await on(u7); const drop7 = await mkContact(); await put(drop7, "EMAIL", undefined, undefined, false); await put(drop7, "SMS", undefined, undefined, false);
    await contacts.mergeContacts(cx(), act("owner"), { keepId: keep7, mergeId: drop7, confirm: true, reason: "คนเดียวกันในข้อสอบ" }); const a7 = await auditOf(u7, "crm.contact.merge");
    chk("C7K-4.3", "รวมผู้ติดต่อที่ขอไม่รับเข้าคนที่ผูกสมาชิก: กติกาเดียวกัน", (await row(u7, "EMAIL")).source === "STAFF" && same(proof(s7), proof(await row(u7, "SMS"))) && a7.length === 1 && same(a7[0].revoked, ["EMAIL"]) && same(a7[0].alreadyRefused, ["SMS"]), a7);
    await cool();

    // ชนจริง: ลูกค้ารอคิวของคำสั่ง CRM แล้วถอนช่องทางเดียวกัน (CRM ถือคิวแล้วค้างที่แถวลูกค้า)
    const N = await linked(); let late: Promise<Any> | null = null; let queued = false;
    const rn = await overlap((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${N.cust} FOR UPDATE`, () => put(N.c, "LINE", none1), async () => { let done = false; late = self(N.cust, "LINE", false).finally(() => { done = true; }); await sleep(800); queued = !done; });
    await late; const zn = [(await row(N.cust, "LINE")).granted, await flag(N.cust)];
    chk("C7K-5.1", "ลูกค้าเข้าคิวรอคำสั่งของพนักงานแล้วถอนช่องเดียวกัน = ถอนชนะ · ธงการตลาดรวมเป็น false", rn.blocked && queued && rn.r.status === 200 && same(zn, [false, false]), { b: rn.blocked, queued, r: brief(rn.r), zn });

    // รวม/ลบสมาชิกพร้อมกับคำสั่ง CRM: ไม่มีข้อผิดพลาดดิบ · ค่าสุดท้ายถูก
    const bad5: Any[] = []; let okN = 0;
    for (let i = 0; i < 6; i++) {
      const [k, m] = [await signup({ EMAIL: true }), await signup({ LINE: true })]; const c = await on(i % 2 ? m : k); const e = await seen(c, "LINE");
      const [r, mg] = await Promise.all([sleep(i * 60).then(() => put(c, "LINE", e, undefined, false)), mergeM(k, m).then(() => "ok", (x: Any) => String(x?.message))]);
      const end = [(await row(k, "LINE"))?.granted ?? null, await flag(k), (await row(k, "EMAIL"))?.granted]; if (r.status === 200) okN++;
      if (mg !== "ok" || ![200, 409].includes(r.status) || (r.status === 200 && end[0] !== false) || (r.status === 409 && end[0] !== true) || end[1] !== true || end[2] !== true) bad5.push({ i, e, r: brief(r), mg, end });
    }
    chk("C7K-5.2", "ถอนผ่าน CRM พร้อมกับรวมสมาชิก ×6: 200 = คนที่เก็บไว้ถอนแล้ว · 409 = ยังยินยอมเหมือนเดิม · ไม่มีข้อผิดพลาดดิบ", bad5.length === 0 && okN > 0, { okN, bad5 });
    await cool();
    const bad6: Any[] = [];
    for (let i = 0; i < 3; i++) { const u = await signup({ LINE: true }); const c = await on(u); const e = await seen(c, "LINE"); const [r, er] = await Promise.all([put(c, "LINE", e, undefined, false), sleep(i * 50).then(() => PV.eraseMember(boss, u)).then(() => "ok", (x: Any) => String(x?.message))]); if (er !== "ok" || ![200, 404, 409, 422].includes(r.status) || (await row(u, "LINE"))?.granted !== false || (await flag(u)) !== false) bad6.push({ i, r: brief(r), er, w: proof(await row(u, "LINE")) }); }
    chk("C7K-5.3", "ถอนผ่าน CRM พร้อมกับลบข้อมูลสมาชิก ×3: ไม่มีข้อผิดพลาดดิบ · จบที่ไม่ยินยอม", bad6.length === 0, bad6);

    // รอคิวเกินเวลาของธุรกรรม = P2028 จริงจากฐาน → ลองใหม่เอง
    const shortTx = async (id: string, ms: number | null, go: () => Promise<Res>) => { const real = P.$transaction; const codes: string[] = []; let tries = 0;
      P.$transaction = (fn: Any, o: Any) => { if (typeof fn !== "function" || o) return real.call(P, fn, o); let mine = false; const wrapped = (tx: Any) => fn(new Proxy(tx, { get: (t, k) => k !== "crmContact" ? t[k] : new Proxy(t.crmContact, { get: (m, q) => q !== "findFirst" ? m[q] : (a: Any) => { if (a?.where?.id === id && a?.select?.mergedIntoId) { mine = true; tries++; if (ms === null) throw Object.assign(new Error("simulated timeout"), { code: "P2028" }); } return m.findFirst(a); } }) }));
        return real.call(P, wrapped, { timeout: ms ?? 30_000, maxWait: 10_000 }).catch((e: Any) => { if (mine) codes.push(String(e?.code)); throw e; }); };
      try { return { r: await go(), codes, tries }; } finally { P.$transaction = real; } };
    const Q = await linked(); let p: Promise<{ r: Res; codes: string[]; tries: number }> | null = null;
    await P.$transaction(async (tx: Any) => { await member.lockConsents(mctx, Q.cust, tx); p = shortTx(Q.c, 1_500, () => put(Q.c, "LINE", none1)); await sleep(3_500); }, { timeout: 30_000 });
    const pq = await p!;
    chk("C7K-6.1", "รอคิวเกินเวลาของธุรกรรม (P2028 จริง) = ลองใหม่เองแล้วสำเร็จ", pq.codes.includes("P2028") && pq.tries >= 2 && pq.r.status === 200 && (await row(Q.cust, "LINE"))?.granted === true, { ...pq, r: brief(pq.r) });
    const R = await linked(); const pr = await shortTx(R.c, null, () => put(R.c, "LINE", none1));
    chk("C7K-6.2", "P2028 ไม่เลิก = หยุดที่ 4 รอบ ตอบ 409 ภาษาไทยพร้อมค่าปัจจุบัน ไม่ใช่ 500 · ไม่มีแถว", pr.tries === 4 && pr.r.status === 409 && /^current: none/.test(pr.r.hint ?? "") && (await P.memberConsent.count({ where: { customerId: R.cust } })) === 0, { ...pr, r: brief(pr.r) });

    // ════════════════════════════ 1ค รอบแก้ R1 ของใบ C7 ════════════════════════════
    await cool();
    /** ทำให้คำสั่ง `model.op` ในธุรกรรมที่ตรงเงื่อนไขล้มด้วย P2028 ตลอดช่วง `go` · `hits` = ล้มจริงกี่ครั้ง (0 = ข้อสอบไม่ได้ทดสอบอะไร) */
    const breakTx = async <R,>(model: string, op: string, match: (x: Any) => boolean, go: () => Promise<R>): Promise<{ r: R; hits: number }> => {
      const real = P.$transaction; let hits = 0;
      P.$transaction = (fn: Any, o: Any) => typeof fn !== "function" ? real.call(P, fn, o) : real.call(P, (tx: Any) => fn(new Proxy(tx, { get: (t, k) => k !== model ? t[k] : new Proxy(t[model], { get: (d, q) => q !== op ? d[q] : (x: Any) => { if (match(x)) { hits++; throw Object.assign(new Error(`simulated timeout secret-${rand}@qc.invalid`), { code: "P2028" }); } return d[op](x); } }) })), o);
      try { return { r: await go(), hits }; } finally { P.$transaction = real; }
    };
    /** จดหมายขาออกที่ส่งแล้ว + รหัสในลิงก์ยกเลิกรับของมัน (ฐานเก็บแต่ค่าแฮช) — ไม่มีการส่งอีเมลจริง */
    const mailTo = async (contactId: string) => {
      const id = `${TAG}-m${++n}`; const token = `${id}~${randomBytes(24).toString("base64url")}`;
      await P.crmEmailMessage.create({ data: { id, tenantId: T, systemId: SYS, contactId, direction: "OUT", messageId: `${SYS}:<${id}@qc.invalid>`, threadKey: id, fromAddr: "qc@qc.invalid", subject: "ทดสอบ", status: "SENT", trackTokenHash: id, sentAt: new Date(), routing: { unsub: createHash("sha256").update(`crm.email.u:${token}`).digest("hex") } } });
      return token;
    };
    const opsOf = (contactId: string) => P.opsEvent.findMany({ where: { tenantId: T, source: "crm.email.unsubscribe", detail: { contains: contactId } } }) as Promise<Any[]>;
    const grew = (x: number[], y: number[]) => y.map((v, i) => v - x[i]!);
    const optFlags = async (c: string) => { const x = await P.crmContact.findUnique({ where: { id: c } }); return [x.emailOptOut, x.marketingOptOut]; };

    // ก3: ถอนที่สมาชิกล้ม → มีเหตุ ERROR → กดซ้ำแล้วถอนจริง → กดอีกไม่เขียนเพิ่ม
    {
      const u = await signup({ EMAIL: true }); const c = await on(u); const tok = await mailTo(c); const t0 = await trace(u);
      const k1 = await breakTx("memberConsent", "upsert", (x) => x?.where?.customerId_channel?.customerId === u, () => emails.unsubscribe(tok, {}) as Promise<Any>); const [w1, f1, o1x, t1x] = [await row(u, "EMAIL"), await optFlags(c), await opsOf(c), await trace(u)];
      const person = await P.crmContact.findUnique({ where: { id: c } }); const said = JSON.stringify(o1x.map((o) => [o.message, o.detail]));
      chk("C7R-1.1", "กดยกเลิกรับจากอีเมลแล้วถอนที่สมาชิกล้ม: ลูกค้าได้ผลสำเร็จเหมือนเดิม · ธง CRM ตั้งแล้ว · มีเหตุ ERROR หนึ่งแถวที่ไม่มีชื่อ/อีเมล/เบอร์/ข้อความดิบ", k1.hits === 1 && k1.r.ok === true && w1.granted === true && f1[0] === true && same(grew(t0, t1x), [0, 0, 0]) && o1x.length === 1 && o1x[0].level === "ERROR" && /code=P2028/.test(o1x[0].detail) && ![person.name, person.email, person.phone, "secret-"].some((v) => v && said.includes(v)), { k1, w1: proof(w1), f1, ops: o1x.map((o) => [o.level, o.message, o.detail]), d: grew(t0, t1x) });
      const k2 = await emails.unsubscribe(tok, {}) as Any; const [w2, t2x] = [await row(u, "EMAIL"), await trace(u)];
      chk("C7R-1.2", "กดลิงก์เดิมซ้ำ = แถวสมาชิกเป็นลูกค้าถอนจริง ธงการตลาดรวมเป็น false · เหตุการณ์และสมุดตรวจอย่างละหนึ่ง", k2.ok === true && k2.flipped === true && w2.granted === false && w2.source === "CUSTOMER_SELF" && !!w2.revokedAt && (await flag(u)) === false && same(grew(t1x, t2x), [1, 1, 0]), { k2, w2: proof(w2), d: grew(t1x, t2x) });
      const k3 = await emails.unsubscribe(tok, {}) as Any;
      chk("C7R-1.3", "กดอีกครั้งหลังถอนสำเร็จแล้ว = ไม่เขียนแถว/เหตุการณ์/สมุดตรวจ/เหตุเพิ่ม", k3.ok === true && !k3.flipped && same(proof(w2), proof(await row(u, "EMAIL"))) && same(t2x, await trace(u)) && (await opsOf(c)).length === 1, { k3, t: [t2x, await trace(u)] });
    }
    {
      const u = await signup({ EMAIL: true }); const c = await on(u, { emailOptOut: true }); const tok = await mailTo(c); const t0 = await trace(u);
      const q = [await emails.unsubscribe(tok, { rateLimited: true }), await emails.unsubscribe(tok, { rateLimited: true })] as Any[]; const w = await row(u, "EMAIL");
      chk("C7R-1.4", "เต็มเพดานความถี่ + ธง CRM ตั้งแล้ว แต่สมาชิกยังยินยอม = ถอนให้ · ครั้งถัดไปไม่เขียน", q.every((x) => x.ok === true) && w.granted === false && w.source === "CUSTOMER_SELF" && same(grew(t0, await trace(u)), [1, 1, 0]), { q, w: proof(w), d: grew(t0, await trace(u)) });
      const x = await mkContact(); const tx1 = await mailTo(x); const y = [await emails.unsubscribe(tx1, {}), await emails.unsubscribe(tx1, {})] as Any[]; const hist = await P.crmContactConsent.findMany({ where: { contactId: x, channel: "EMAIL" } });
      chk("C7R-1.5", "ตัวเทียบ: ลูกค้าที่ไม่ใช่สมาชิก กดสองครั้ง = ประวัติไม่รับอีเมลแถวเดียว ไม่มีเหตุ ERROR", y[0].flipped === true && !y[1].flipped && hist.length === 1 && hist[0].granted === false && hist[0].source === "UNSUBSCRIBE" && (await optFlags(x))[0] === true && (await opsOf(x)).length === 0, { y, hist });
    }
    await cool();

    // ต2: คนที่เก็บไว้ถอนแล้ว แต่รหัสเก่ายังยินยอม = เพิ่งถอน ไม่ใช่ "ถอนอยู่แล้ว"
    {
      const o = await old(); await self(o.k, "LINE", false); await P.memberConsent.create({ data: { tenantId: T, customerId: o.m, channel: "LINE", granted: true, source: "STAFF", grantedAt: new Date() } });
      const sets = async (cust: string) => ((await P.auditLog.findMany({ where: { tenantId: T, action: "member.privacy.consent", targetId: cust }, orderBy: { createdAt: "asc" } })) as Any[]).map((x) => x.after);
      const kBefore = await row(o.k, "LINE"); const r = await quitOnce(o.c, "STAFF"); const a = await sets(o.m);
      const u = await signup({}); const c = await on(u); await put(c, "LINE", undefined, undefined, false); const r0 = await quitOnce(c, "STAFF"); const a0 = await sets(u);
      chk("C7R-2.1", "ถอนรหัสเก่าที่ยังยินยอม ทั้งที่คนที่เก็บไว้ถอนแล้ว = สมุดตรวจไม่บอกว่าถอนอยู่แล้ว · หลักฐานของคนที่เก็บไว้ไม่ถูกทับ · ตัวเทียบ: ถอนซ้ำจริง = บอก", !r.unchanged && (await row(o.m, "LINE")).granted === false && same(proof(kBefore), proof(await row(o.k, "LINE"))) && a.length === 1 && a[0].granted === false && !("alreadyRefused" in a[0]) && !r0.unchanged && a0.length === 2 && a0[1].alreadyRefused === true, { r, a, r0, a0 });
    }

    // ต5 · ต1 · ผู้กดไม่มีสิทธิ์แก้สมาชิก
    {
      const seller = { ...act("a"), permissions: { ...who.a!.permissions, "crm.contact.update": true, "crm.contact.convert": true, "crm.contact.merge": true } }; const mine = { ownerUserId: who.a!.id };
      const ALL = ["EMAIL", "LINE", "PHONE", "PUSH", "SMS", "WHATSAPP"]; const off = Object.fromEntries(ALL.map((k) => [k, false])) as Record<string, boolean>;
      const quit = (c: string) => contacts.setOptOut(cx("a"), seller, c, { optOut: true }).then(() => "ok", (e: Any) => e?.code ?? String(e?.message)) as Promise<string>;
      const noted = async (id: string, action: string) => ((await P.auditLog.findMany({ where: { tenantId: T, action, targetId: id } })) as Any[]).map((x) => x.after);
      const sorted = (x: Any) => (Array.isArray(x) ? [...x].sort() : x);

      const u = await signup(off); const c = await on(u, mine); const raw = await consents.revokeOnMember(cx("a"), seller, u, ["EMAIL", "LINE"]); const res = await quit(c); const a = await noted(c, "crm.contact.opt_out");
      const full = await on(await signup(off)); const q = await optOut(full); const af = await noted(full, "crm.contact.opt_out");
      chk("C7R-3.1", "ช่องที่ข้ามเพราะผู้กดไม่มีสิทธิ์ = อยู่ใน skipped และในสมุดตรวจของการขอไม่รับ · ตัวเทียบ: ผู้กดที่มีสิทธิ์ไม่มีรายการข้าม", same(raw, { revoked: [], reaffirmed: [], failed: [], skipped: ["EMAIL", "LINE"] }) && res === "ok" && a.length === 1 && same(sorted(a[0].memberConsentSkipped), ALL) && q.status === 200 && af.length === 1 && !("memberConsentSkipped" in af[0]), { raw, res, a, q: brief(q), af });

      const cv = await on(u, { ...mine, emailOptOut: true }); const v = await contacts.convertContact(cx("a"), seller, cv, { idempotencyKey: `${TAG}-cv`, member: { systemId: MEM } }).then((x: Any) => x.customerId, (e: Any) => `${e?.code} ${e?.message}`); const av = await noted(cv, "crm.contact.convert");
      const um = await signup(off); const keep = await on(um, mine); const drop = await mkContact(mine); await put(drop, "SMS", undefined, undefined, false);
      const g = await contacts.mergeContacts(cx("a"), seller, { keepId: keep, mergeId: drop, confirm: true, reason: "คนเดียวกันในข้อสอบ" }).then(() => "ok", (e: Any) => `${e?.code} ${e?.message}`); const ag = await noted(keep, "crm.contact.merge");
      chk("C7R-3.2", "แปลง/รวมผู้ติดต่อโดยผู้กดที่ไม่มีสิทธิ์แก้สมาชิก = ช่องที่ข้ามอยู่ในสมุดตรวจของการแปลง/รวม", v === u && av.length === 1 && same(av[0].memberConsentSkipped, ["EMAIL"]) && same(av[0].memberConsentRevoked, []) && g === "ok" && ag.length === 1 && same(ag[0].memberConsentSkipped, ["SMS"]), { v, av, g, ag });

      // พฤติกรรมวันนี้ (ก2 รอเจ้าของตัดสิน): ช่องที่ไม่เคยมีแถว = สมาชิกปฏิเสธ — ต้องไม่เงียบและไม่บันทึกครึ่งเดียว
      const u0 = await signup({}); const c0 = await on(u0, mine); const r0 = await quit(c0);
      chk("C7R-3.3", "ไม่มีสิทธิ์ + ช่องที่ไม่เคยถาม: ปฏิเสธ (ไม่เงียบ) · ไม่ตั้งธง · ไม่มีแถวสมาชิกและประวัติขอไม่รับ", r0 === "CONFLICT" && same(await optFlags(c0), [false, false]) && (await P.memberConsent.count({ where: { customerId: u0 } })) === 0 && (await P.crmContactConsent.count({ where: { contactId: c0 } })) === 0, { r0, f: await optFlags(c0) });

      // สมาชิกที่ถูกรวม: รหัสเก่ามีแถวไม่ยินยอมค้างครบทุกช่อง แต่คนที่เก็บไว้ยังยินยอม
      const stale = async (x: { m: string }) => { for (const channel of ALL) await P.memberConsent.create({ data: { tenantId: T, customerId: x.m, channel, granted: false, source: "STAFF", revokedAt: new Date() } }); };
      const g1 = await old(mine); await stale(g1); const s1x = await quit(g1.c); const f1 = await optFlags(g1.c);
      const g2 = { k: await signup(off), m: await signup({}) }; await mergeM(g2.k, g2.m); const gc2 = await on(g2.m, mine); const s2x = await quit(gc2); const a2 = await noted(gc2, "crm.contact.opt_out");
      chk("C7R-3.4", "ไม่มีสิทธิ์ + สมาชิกถูกรวม: คนที่เก็บไว้ยังยินยอม = ปฏิเสธ ไม่ตั้งธง แม้รหัสเก่าไม่ยินยอมทุกช่อง · คนที่เก็บไว้ไม่ยินยอมครบ = บันทึกได้และลงช่องที่ข้าม", s1x === "CONFLICT" && same(f1, [false, false]) && (await row(g1.k, "LINE")).granted === true && s2x === "ok" && a2.length === 1 && same(sorted(a2[0].memberConsentSkipped), ALL), { s1x, f1, s2x, a2 });
      const g3 = await old(mine); await stale(g3); const b3 = await breakTx("customer", "findFirst", (x) => x?.where?.id === g3.m, () => quit(g3.c));
      chk("C7R-3.5", "รอคิวเกินเวลาตอนอ่านสถานะ (P2028) = ไม่ใช้ค่าของรหัสเก่าตัดสินข้าม: ปฏิเสธ ไม่ตั้งธง", b3.hits >= 1 && b3.r === "CONFLICT" && same(await optFlags(g3.c), [false, false]) && (await row(g3.k, "LINE")).granted === true, { b3, f: await optFlags(g3.c) });
    }
    await cool();

    // แปลง/รวมผู้ติดต่อที่ยังชี้รหัสสมาชิกที่ถูกรวม: การขอไม่รับต้องถึงคนที่เก็บไว้
    {
      const o = await old({ marketingOptOut: true }); const v = await app("mgr", "POST", `/contacts/${o.c}/convert`, { member: { systemId: MEM } }); const a = await auditOf(o.m, "crm.contact.convert"); const w = [await row(o.k, "LINE"), await row(o.k, "EMAIL")];
      chk("C7R-4.1", "แปลงผู้ติดต่อที่ขอไม่รับและชี้รหัสที่ถูกรวม = ถอนที่คนที่เก็บไว้ · ธงการตลาดรวมเป็น false · ไม่มีรหัสใดในสายยินยอม", v.status === 200 && w.every((x) => x?.granted === false && x.source === "STAFF" && x.revokedAt) && (await flag(o.k)) === false && (await P.memberConsent.count({ where: { customerId: { in: [o.k, o.m] }, granted: true } })) === 0 && a.length === 1 && ["EMAIL", "LINE"].every((k) => a[0].revoked.includes(k)) && !a[0].alreadyRefused, { v: brief(v), w: w.map(proof), a });
      const p2 = await old(); const drop = await mkContact(); await put(drop, "EMAIL", undefined, undefined, false);
      const g = await contacts.mergeContacts(cx(), act("owner"), { keepId: p2.c, mergeId: drop, confirm: true, reason: "คนเดียวกันในข้อสอบ" }).then(() => "ok", (e: Any) => `${e?.code} ${e?.message}`); const ag = await auditOf(p2.m, "crm.contact.merge");
      chk("C7R-4.2", "รวมผู้ติดต่อที่ไม่รับอีเมลเข้าคนที่ชี้รหัสที่ถูกรวม = ถอนเฉพาะอีเมลที่คนที่เก็บไว้ · LINE ยังยินยอม", g === "ok" && (await row(p2.k, "EMAIL")).granted === false && (await row(p2.k, "LINE")).granted === true && ag.length === 1 && same(ag[0].revoked, ["EMAIL"]), { g, k: [proof(await row(p2.k, "EMAIL")), proof(await row(p2.k, "LINE"))], ag });
    }
    await cool();

    const empty = await P.memberConsent.findMany({ where: { tenantId: T, granted: false, revokedAt: null } });
    chk("C7K-7.1", "จบทุกฉากแล้วไม่มีแถว \"ไม่ยินยอม\" ที่ไม่มีเวลา (แถวจอง) เหลือในร้าน", empty.length === 0 && (await P.memberConsent.count({ where: { tenantId: T } })) > 30, empty);
    await P.crmContact.updateMany({ where: { tenantId: T }, data: { archivedAt: new Date() } });
  }

  // ════════════════════════════ 2 คำขอส่วนลดกำพร้า ════════════════════════════
  {
    await cool();
    const p = await P.approvalPolicy.create({ data: { tenantId: T, name: `ส่วนลด ${rand}`, entityType: "crm.discount", active: true } }); await P.approvalStep.create({ data: { tenantId: T, policyId: p.id, order: 1, approverRole: "OWNER" } });
    const c = await mkContact(); const mine = { ownerUserId: who.a!.id, teamId: TA };
    const asks = (id: string) => P.approvalRequest.findMany({ where: { tenantId: T, entityType: "crm.discount", entityId: { startsWith: `${id}:` } } }) as Promise<Any[]>;
    const told = async () => P.outboxEvent.count({ where: { tenantId: T, type: "approval.request.submitted" } });
    const put = (id: string, expected?: string) => app("a", "PUT", `/deals/${id}/lines`, { lines: [{ name: "คอร์ส", qty: 1, unitPriceSatang: 100_000, discountBp: 5_000 }], ...(expected ? { expected } : {}) });
    const lock = (id: string) => (tx: Any) => tx.$queryRaw`SELECT "id" FROM "CrmDeal" WHERE "id" = ${id} FOR UPDATE`;
    const rev = async (id: string) => (await app("a", "GET", `/deals/${id}`)).data?.linesRev as string;

    const d0 = await mkDeal(c, mine); const r0 = await put(d0); const a0 = await asks(d0); const h0 = await P.crmDeal.findUnique({ where: { id: d0 } });
    chk("C6-S2.1", "ตัวเทียบ: ยื่นส่วนลดปกติ = 409 approval_required · คำขอ PENDING ใบเดียวที่ดีลพักรอ · มีเหตุการณ์แจ้งผู้อนุมัติ", r0.status === 409 && r0.code === "approval_required" && a0.length === 1 && a0[0].status === "PENDING" && h0.pendingApprovalRequestId === a0[0].id && a0[0].amountSatang === 50_000 && (await told()) === 1, { r: brief(r0), a0, p: h0?.pendingApprovalRequestId });

    const d1 = await mkDeal(c, mine); const lost = (PIPE.stages as Any[]).find((s) => s.name === "แพ้").id;
    const o1 = await overlap(lock(d1), () => put(d1), (tx) => tx.crmDeal.update({ where: { id: d1 }, data: { kind: "LOST", stageId: lost, closedAt: new Date() } }));
    chk("C6-S2.2", "ดีลถูกปิดระหว่างยื่น (ล้มด้วยเหตุที่ไม่ใช่ expected) = 422 เหตุจริง · ไม่มีคำขอเหลือ", o1.blocked && o1.r.status === 422 && /ปิดแล้ว/.test(o1.r.msg ?? "") && (await asks(d1)).length === 0, { b: o1.blocked, r: brief(o1.r), a: await asks(d1) });

    const d2 = await mkDeal(c, mine); const o2 = await overlap(lock(d2), () => put(d2), (tx) => tx.crmDeal.delete({ where: { id: d2 } }));
    chk("C6-S2.3", "ดีลถูกลบระหว่างยื่น = 404 · ไม่มีคำขอเหลือ", o2.blocked && o2.r.status === 404 && (await asks(d2)).length === 0, { b: o2.blocked, r: brief(o2.r), a: await asks(d2) });

    const d3 = await mkDeal(c, mine); const e3 = await rev(d3); const o3 = await overlap(lock(d3), () => put(d3, e3), (tx) => tx.crmDeal.update({ where: { id: d3 }, data: { valueSatang: 123_400 } }));
    chk("C6-S2.4", "มีคนแก้แทรก (expected ไม่ตรงใต้ล็อก) = 409 state_conflict พร้อมรหัสปัจจุบันถึงผู้เรียก · ไม่มีคำขอเหลือ", o3.blocked && o3.r.status === 409 && o3.r.code === "state_conflict" && (o3.r.hint ?? "").includes(await rev(d3)) && (await asks(d3)).length === 0, { b: o3.blocked, r: brief(o3.r), a: await asks(d3) });

    // ฐานล้มหลังยื่นคำขอแล้ว: ให้คำสั่งพักรายการโยนข้อผิดพลาด (เฉพาะการเขียนที่พารหัสคำขอของดีลนี้)
    const d4 = await mkDeal(c, mine); const real = P.$transaction; let hit = 0; let r4: Res;
    P.$transaction = (fn: Any, o: Any) => typeof fn !== "function" ? real.call(P, fn, o) : real.call(P, (tx: Any) => fn(new Proxy(tx, { get: (t, k) => k === "crmDeal" ? new Proxy(t.crmDeal, { get: (m, q) => q === "update" ? (x: Any) => { if (x?.where?.id === d4 && x?.data?.pendingApprovalRequestId) { hit++; throw new Error("simulated database failure"); } return m.update(x); } : m[q] }) : t[k] })), o);
    try { r4 = await put(d4); } finally { P.$transaction = real; }
    const back = await put(d4);
    chk("C6-S2.5", "ฐานล้มหลังยื่นคำขอ: ไม่สำเร็จ · ไม่มีคำขอเหลือ · ลองใหม่ได้ใบเดียว", hit === 1 && r4.status >= 400 && r4.code !== "approval_required" && back.code === "approval_required" && (await asks(d4)).length === 1, { hit, r4: brief(r4), back: brief(back), a: await asks(d4) });
    chk("C6-S2.6", "ทุกใบที่รออยู่มีดีลพักรอใบนั้นจริง (ไม่มีกำพร้าทั้งร้าน) · แจ้งผู้อนุมัติเท่าจำนวนใบ", await (async () => { const all = await P.approvalRequest.findMany({ where: { tenantId: T, entityType: "crm.discount", status: "PENDING" } }); const held = await P.crmDeal.count({ where: { tenantId: T, pendingApprovalRequestId: { in: all.map((x: Any) => x.id) } } }); return all.length === 2 && held === 2 && (await told()) === 2; })(), await told());

    // ไม่มีสายอนุมัติ = ใช้ทันที
    await P.approvalPolicy.updateMany({ where: { tenantId: T }, data: { active: false } }); const d5 = await mkDeal(c, mine); const r5 = await put(d5);
    chk("C6-S2.7", "ตัวเทียบ: ไม่มีสายอนุมัติ = ตั้งรายการทันที มูลค่าหลังส่วนลด", r5.status === 200 && (await P.crmDeal.findUnique({ where: { id: d5 } })).valueSatang === 50_000 && (await asks(d5)).length === 0, brief(r5));
    await P.crmDeal.deleteMany({ where: { tenantId: T } }); await P.crmContact.updateMany({ where: { tenantId: T }, data: { archivedAt: new Date() } });
  }

  // ════════════════════════════ 3 seesOthers ของคีย์ที่มีตัวกรอง ════════════════════════════
  {
    await cool();
    const mk = async (label: string, extra: string[]) => { const k = await ak.createApiKey({ tenantId: T }, `${TAG} ${label}`, { scopes: [...expandBundles(["crm.readonly"]), ...extra], systemId: SYS, createdById: who.owner!.id }); KEY_IDS.push(k.id); return k.rawKey as string; };
    const own = (k: string) => `crm.filter.owner:${who[k]!.id}`; const tm = (t: string) => `crm.filter.team:${t}`;
    const mkCo = async (x: Any) => { const co = (await companies.createCompany(cx(), act("owner"), { name: `บริษัท${++n} ${rand}` })).company; await P.crmCompany.update({ where: { id: co.id }, data: x }); };
    // ทีม ก = ของ a + b · ทีม ข = ของ b คนเดียว · ทีม ค = ของ c + ไม่มีผู้ดูแล
    for (const x of [{ ownerUserId: who.a!.id, teamId: TA }, { ownerUserId: who.b!.id, teamId: TA }, { ownerUserId: who.b!.id, teamId: TB }, { ownerUserId: who.b!.id, teamId: TB }, { ownerUserId: who.c!.id, teamId: TC }, { ownerUserId: null, teamId: TC }]) { const c = await mkContact(x); await mkDeal(c, x); await mkCo(x); }
    const keys: [string, string[], boolean][] = [["ไม่มีตัวกรอง", [], true], ["เจ้าของ a", [own("a")], false], ["เจ้าของ a+b", [own("a"), own("b")], true], ["ทีม ก (สองคน)", [tm(TA)], true], ["ทีม ข (คนเดียว)", [tm(TB)], false], ["ทีม ค (มีของไม่มีผู้ดูแล)", [tm(TC)], true], ["ทีม ก + เจ้าของ a", [tm(TA), own("a")], false], ["เจ้าของ mgr (ไม่มีของ)", [own("mgr")], false]];
    const bad: Any[] = [];
    for (const [label, extra, want] of keys) {
      const k = await mk(label, extra); const [b, c, co] = [await rest(k, `/deals/board?pipelineId=${PIPE.id}`), await rest(k, "/contacts?take=100"), await rest(k, "/companies?take=100")];
      const owners = (rows: Any[]) => new Set((rows ?? []).map((r: Any) => r.ownerUserId ?? null)).size > 1; // ของจริงในรายการที่คีย์นี้ได้
      const got = [b.data?.viewerCan?.seesOthers, c.data?.seesOthers, co.data?.seesOthers]; const seen = [owners((b.data?.columns ?? []).flatMap((x: Any) => x.cards ?? x.deals ?? x.items ?? [])), owners(c.data?.items), owners(co.data?.items)];
      if (!same(got, [want, want, want]) || !same(seen, [want, want, want])) bad.push({ label, got, seen, st: [b.status, c.status, co.status], card: cut((b.data?.columns ?? [])[0], 300) });
    }
    chk("C6-S3.1", `คีย์ API ${keys.length} แบบ × 3 รายการ: seesOthers ตรงกับจำนวนผู้ดูแลที่เห็นจริงในรายการของคีย์นั้น`, bad.length === 0, bad);
    const P2 = await pipes.createPipeline(cx(), act("owner"), { name: `สายสอง ${rand}`, stages: [{ name: "เริ่ม" }] }); const kT = await mk("ทีม ก สายสอง", [tm(TA)]); const b2 = await rest(kT, `/deals/board?pipelineId=${P2.id}`);
    chk("C6-S3.2", "กระดานคิดตามสายที่เปิด: คีย์ทีม ก บนสายที่ไม่มีดีล = false", b2.status === 200 && b2.data?.viewerCan?.seesOthers === false, brief(b2));
    const ppl = [(await app("mgr", "GET", "/contacts")).data?.seesOthers, (await app("a", "GET", "/contacts")).data?.seesOthers, (await app("c", "GET", "/contacts")).data?.seesOthers];
    chk("C6-S3.3", "ตัวเทียบ: คนในแอปเหมือนเดิม (ผู้จัดการ · มีเพื่อนร่วมทีม · ทีมคนเดียวที่มีของไม่มีผู้ดูแล = true)", same(ppl, [true, true, true]), ppl);
  }

  // ════════════════════════════ 5 คำอธิบาย force ════════════════════════════
  {
    const op = CRM_OPS.find((o) => o.id === "companies.create");
    chk("C6-S5.1", "คำอธิบายที่ผู้เชื่อมต่อและ AI เห็นบอกตรง: force: false = คำเตือนชื่อคล้าย ไม่ใช่ตัวกันซ้ำ", /similar-name warning, not a duplicate guard/.test(op.summary) && /does not guarantee there is no duplicate/.test(op.tool.hint), { s: op.summary, h: op.tool?.hint });
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("c6")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await sleep(4000); // งานปลุกคิวหลังเขียนรันแบบไม่รอ — ให้จบก่อนลบ
  for (const k of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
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
    chk("C6-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native CRM C6 =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
