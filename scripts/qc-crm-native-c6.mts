// QC — CRM ใบ C6 (เก็บงานฝั่งคำสั่ง) · ความยินยอมที่ชนกันจริง · คำขอส่วนลดกำพร้า · seesOthers ของคีย์ที่มีตัวกรอง · คำอธิบาย force
// เกณฑ์: ledger/native-plan/crm/briefs/C6-notes.md · รหัสข้อ `C6-S<n>` = ข้อ n ของใบงาน
//
// "ชนจริง" = ธุรกรรมของอีกฝั่งเปิดค้างไว้ → ยิงคำสั่ง CRM → รอจนฐานบอกว่าคำสั่งนั้น**ติดล็อกของธุรกรรมที่เปิดค้าง** (pg_blocking_pids) → ค่อย commit
// ทุกอย่างอยู่ในร้านชั่วคราว "C6ทดสอบ …" (slug `qc-ncrm6-<rand>`) ที่สร้างเองและลบเมื่อจบ
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-c6
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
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
    chk("C6-S1.12", "ยังไม่เคยมีแถวแล้ว expected ไม่ตรง = 409 current: none · แถวที่จองไว้ไม่เหลือ", rk.status === 409 && /current: none/.test(rk.hint ?? "") && (await row(K.cust, "LINE")) === null, { r: brief(rk), row: await row(K.cust, "LINE") });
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

    // `ifChanged` (ลูกค้ากดยกเลิกอีเมล/แจ้งสแปม) ไม่ผ่านทางนี้ — ยังทำงานเหมือนเดิม
    const one = await consents.set(cx("mgr"), act("mgr"), X, { channel: "LINE", granted: false }, { ifChanged: true }); const two = await consents.set(cx("mgr"), act("mgr"), X, { channel: "LINE", granted: false }, { ifChanged: true });
    chk("C6-S1.9", "ตัวเทียบ: ifChanged เดิม — ครั้งแรกบันทึก ครั้งที่สองไม่เขียนซ้ำ", one.via === "MEMBER" && !one.unchanged && two.unchanged === true, { one, two });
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
