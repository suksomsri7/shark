// ร้านชั่วคราวของการทดสอบสด D-E5 (ฐาน QC เท่านั้น) — รันด้วย tsx จากรากทรี: seed | snap <ชื่อ> | diff <ชื่อ> | sql <คำสั่งย่อย> | clean
//   ctx.json อยู่ใน LIVE_TMP (มี token — ไม่พิมพ์ ไม่เข้า git) · OUTBOX GUARD: การหาแถวคิวของโปรเซสนี้เห็นเฉพาะร้านตัวเอง และการปลุกคิวถูกกันด้วย drain-hold.mjs ชุดเดียวกับเซิร์ฟเวอร์
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
const TMP = process.env.LIVE_TMP ?? "/tmp/crm-e5live", WT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const at = (p) => import(join(WT, p));
await import(join(TMP, "drain-hold.mjs"));
(await at("scripts/acc-v2-env.mts")).loadQcEnv();
const { prisma: P } = await at("src/lib/core/db.ts");
const CF = join(TMP, "ctx.json"), [cmd, ...args] = process.argv.slice(2);
const ctx = existsSync(CF) ? JSON.parse(readFileSync(CF, "utf8")) : null;
let T = ctx?.tenantId ?? "none";
const D = P.outboxEvent, realFind = D.findMany;
D.findMany = (a) => realFind.call(D, { ...(a ?? {}), where: { AND: [a?.where ?? {}, { tenantId: T }] } });
if (!(await D.findMany({ where: { status: "PENDING" }, select: { tenantId: true }, take: 20 })).every((r) => r.tenantId === T)) throw new Error("OUTBOX GUARD ไม่ทำงาน — หยุด");
const save = (c) => writeFileSync(CF, JSON.stringify(c), { mode: 0o600 });
const DAY = 86_400_000;

const others = () => P.$queryRaw`SELECT "id","type","status"::text AS "status","attempts","availableAt" FROM "OutboxEvent" WHERE "tenantId" <> ${T} AND "status" = 'PENDING'`;
const CMD = {
  async seed() {
    if (ctx) throw new Error("มี ctx.json ค้างอยู่ — clean ก่อน");
    const rand = randomBytes(4).toString("hex"), slug = `qc-e5live-${rand}`;
    const c = { slug, users: {}, tokens: {}, startedAt: new Date().toISOString() };
    const t = await P.tenant.create({ data: { name: `E5ทดสอบ ร้าน ${rand}`, slug } }); T = c.tenantId = t.id; save(c);
    const { createSystem } = await at("src/lib/modules/system/service.ts"), { issueMobileToken } = await at("src/lib/mobile/auth.ts"), { CRM_ROLE_DEFAULTS } = await at("src/lib/modules/crm/access.ts");
    const sys = await createSystem(T, "CRM", "งานขาย"); c.systemId = sys.id; await P.appSystem.update({ where: { id: sys.id }, data: { settings: { crm: { uiVersion: 2, bridgesEnabled: false } } } });
    c.memberSystemId = (await createSystem(T, "MEMBER", "สมาชิก")).id; save(c);
    const can = (...k) => Object.fromEntries([...CRM_ROLE_DEFAULTS.STAFF, ...k].map((x) => [x, true]));
    for (const [k, role, permissions, name] of [["owner", "OWNER", {}, "เจ้าของทดสอบ"], ["mgr", "MANAGER", {}, "ผู้จัดการทดสอบ"], ["staff", "STAFF", can(), "แอนทดสอบ"], ["del", "STAFF", can("crm.contact.delete"), "บีทดสอบ"]]) {
      const u = await P.user.create({ data: { email: `${slug}-${k}@qc.invalid`, name } }); c.users[k] = { id: u.id, name }; save(c);
      await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess: ["*"], acceptedAt: new Date() } });
      c.tokens[k] = (await issueMobileToken(u.id, { userAgent: slug })).token; save(c);
    }
    console.log(JSON.stringify({ slug, users: Object.keys(c.users) }));
  },
  async snap(n) { const r = await others(); writeFileSync(join(TMP, `snap-${n}.json`), JSON.stringify({ at: new Date(), r })); console.log(JSON.stringify(sum(r))); },
  async diff(n) {
    const { at: t0, r: a } = JSON.parse(readFileSync(join(TMP, `snap-${n}.json`), "utf8"));
    const ids = a.map((x) => x.id), now = ids.length ? await P.$queryRaw`SELECT "id","type","status"::text AS "status","attempts","availableAt" FROM "OutboxEvent" WHERE "id" = ANY(${ids}::text[])` : [];
    const by = new Map(now.map((x) => [x.id, x])), ch = {};
    for (const x of a) { const y = by.get(x.id); const k = !y ? "แถวหาย (ร้านถูกลบ)" : y.status !== x.status ? `PENDING→${y.status}` : y.attempts !== x.attempts ? "attempts เพิ่ม" : new Date(y.availableAt).getTime() !== new Date(x.availableAt).getTime() ? "ถูกจอง (availableAt เลื่อน)" : null; if (k) { ch[k] ??= {}; ch[k][x.type] = (ch[k][x.type] ?? 0) + 1; } }
    const own = await P.$queryRaw`SELECT "type","status"::text AS "status","attempts", count(*)::int AS "n", bool_or("availableAt" > "createdAt" + interval '1 second') AS "leased" FROM "OutboxEvent" WHERE "tenantId" = ${T} GROUP BY 1,2,3 ORDER BY 1`;
    const fresh = await P.$queryRaw`SELECT "status"::text AS "status", count(*)::int AS "n", coalesce(sum("attempts"),0)::int AS "attempts" FROM "OutboxEvent" WHERE "tenantId" <> ${T} AND "createdAt" > ${new Date(t0)} GROUP BY 1`;
    console.log(JSON.stringify({ จาก: t0, ถึง: new Date(), ก่อน: sum(a), หลังแถวชุดเดิม: sum(now.filter((x) => x.status === "PENDING")), เปลี่ยน: ch, แถวใหม่ของร้านอื่น: fresh, ร้านตัวเอง: own }));
  },
  /** งานย่อยที่ตั้งตรงในฐานเฉพาะร้านนี้ */
  async sql(what, a, b) {
    const own = { id: a, tenantId: T };
    const out = await ({
      member: async () => { const c = await P.crmContact.findFirstOrThrow({ where: own }); const m = await P.customer.create({ data: { tenantId: T, memberSystemId: ctx.memberSystemId, name: c.name } }); await P.crmContact.updateMany({ where: own, data: { memberCustomerId: m.id } }); return "ok"; },
      approvalOn: async () => (await P.approvalPolicy.create({ data: { tenantId: T, name: "member.erase", entityType: "member.erase", active: true, steps: { create: [{ tenantId: T, order: 1, approverRole: "OWNER" }] } } })).id,
      approvalOff: async () => (await P.approvalPolicy.updateMany({ where: { tenantId: T }, data: { active: false } })).count,
      owner: async () => (await P.crmContact.updateMany({ where: own, data: { ownerUserId: ctx.users[b].id } })).count,
      merged: async () => (await P.crmContact.updateMany({ where: own, data: { mergedIntoId: b === "none" ? null : b } })).count,
      perm: async () => { const m = await P.membership.findFirstOrThrow({ where: { tenantId: T, userId: ctx.users[a].id } }); await P.membership.update({ where: { id: m.id }, data: { permissions: { ...m.permissions, "crm.contact.delete": b === "on" } } }); return b; },
      fill: async () => { const ids = []; for (let i = 0; i < Number(a); i++) { const name = `E5เติม ${String(i + 1).padStart(2, "0")}`; const party = await P.party.create({ data: { tenantId: T, name, kind: "PERSON" } }); ids.push((await P.crmContact.create({ data: { tenantId: T, systemId: ctx.systemId, name, firstName: name, partyId: party.id, ownerUserId: ctx.users.mgr.id } })).id); } return ids; },
      notices: async () => P.appNotification.groupBy({ by: ["title"], where: { tenantId: T }, _count: true }),
      pushes: async () => P.pushDevice.count({ where: { userId: { in: Object.values(ctx.users).map((u) => u.id) } } }),
    })[what]();
    console.log(JSON.stringify(out));
  },
  async clean() {
    if (!ctx) return console.log("ไม่มีร้าน");
    if (!ctx.slug.startsWith("qc-e5live-") || (await P.tenant.findUnique({ where: { id: T } }))?.slug?.startsWith("qc-e5live-") === false) throw new Error("ไม่ใช่ร้านของเรา — หยุด");
    const us = Object.values(ctx.users).map((u) => u.id), del = async (f) => { try { await f(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
    const rate = () => Promise.all(us.map((k) => P.chatRateBucket.count({ where: { key: { contains: k } } }))).then((x) => x.reduce((a, b) => a + b, 0));
    for (const k of us) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
    const tables = (await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)).map((r) => r.table_name);
    const dirty = async () => (await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" = '${T}')`).join(" UNION ALL "))).map((r) => r.t);
    let left = await dirty(); const first = left;
    for (let i = 0; i < 8 && left.length; i++) { for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${T}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${T}'`)])); left = await dirty(); }
    await del(() => P.tenant.delete({ where: { id: T } })); for (const id of us) await del(() => P.user.delete({ where: { id } }));
    const again = { ตารางที่เคยมีแถว: first.length, ตารางที่เหลือ: (await dirty()).length, ตารางที่ตรวจ: tables.length, ร้าน: await P.tenant.count({ where: { id: T } }), ผู้ใช้: await P.user.count({ where: { id: { in: us } } }), session: await P.session.count({ where: { userId: { in: us } } }), ถังนับคำขอ: await rate(), ร้านที่ขึ้นต้นด้วยชื่อนี้: await P.tenant.count({ where: { slug: { startsWith: "qc-e5live-" } } }), ผู้ใช้ที่ขึ้นต้นด้วยชื่อนี้: await P.user.count({ where: { email: { startsWith: "qc-e5live-" } } }) };
    console.log(JSON.stringify(again));
    if (!again.ตารางที่เหลือ && !again.ร้าน && !again.ผู้ใช้ && !again.session) { const { renameSync } = await import("node:fs"); renameSync(CF, join(TMP, "ctx-cleaned.json")); writeFileSync(join(TMP, "ctx-cleaned.json"), "{}"); } else process.exitCode = 1;
  },
};
const sum = (r) => ({ ค้าง: r.length, ถึงเวลาแล้ว: r.filter((x) => new Date(x.availableAt) <= new Date()).length, attemptsรวม: r.reduce((a, x) => a + x.attempts, 0) });
try { await CMD[cmd](...args); } finally { await P.$disconnect(); }
process.exit(process.exitCode ?? 0);
