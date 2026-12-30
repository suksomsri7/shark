// QC — ใบ M-dup: `members.duplicates.list` / `.compare` อ่านอย่างเดียวจริง · การสแกนเป็นคำสั่งเขียนแยก `members.duplicates.scan` (MDUP-*)
// วิธีจับการเขียน: ลายนิ้วมือ (xmin + ทุกคอลัมน์) ของทุกแถวใน **ทุกตารางที่มี tenantId** ของร้าน ก่อน/หลังเรียก — เขียนทับด้วยค่าเดิมก็เห็น
//   ไม่นับ: ApiKey (เวลาใช้คีย์ล่าสุด — ประตู REST) · ถังนับอัตรา (ไม่มี tenantId)
// ร้านชั่วคราว `qc-mdup-<rand>-*` สร้างเองลบเอง
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-dup-readonly.mts
process.env.SHARK_AI_MOCK = "1";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
((await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => unknown }).loadQcEnv();
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown, n = 700) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
  cks.push({ id: `MDUP-${id}`, ok: !!ok });
  console.log(`  ${ok ? "✅" : "❌"} [MDUP-${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-mdup-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEYS: string[] = [];
/** id ที่ทะเบียน op อ้าง (`op.test` · fitness F13.7) */
console.log(`op ใหม่ที่ชุดนี้ครอบ: ${["M5.3-S4"].join(" ")}`);

type Res = { status: number; body: Any; text: string };
type Shop = { t: string; units: string[]; sys: string; key: string };
const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string).filter((t) => /^[A-Za-z_]+$/.test(t));

try {
  const rest = (await import("@/app/api/v1/member/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const PR = (await import("@/lib/modules/member/profile" as string)) as Any;
  const { toMemberActor } = (await import("@/lib/modules/member/access" as string)) as Any;
  const { createSystem, linkUnit } = (await import("@/lib/modules/system/service")) as Any;
  const { issueMobileToken } = await import("@/lib/mobile/auth");
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const { runTool } = (await import("@/lib/ai/tools" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;

  let seq = 0;
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const read = async (r: Response): Promise<Res> => {
    const text = await r.text();
    let body: Any = null;
    try { body = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ }
    return { status: r.status, body, text };
  };
  const hd = (method: string, x: Record<string, string>, body?: unknown) => ({ ...x, ...(method === "GET" ? {} : { "idempotency-key": `${TAG}-${++seq}` }), ...(body === undefined ? {} : { "content-type": "application/json" }) });
  const api = async (key: string, sys: string, method: string, path: string, body?: unknown): Promise<Res> =>
    read(await rest[method](new Request(`http://x/api/v1/member${path}`, { method, headers: hd(method, { authorization: `Bearer ${key}`, "x-shark-system": sys }, body), body: body === undefined ? undefined : JSON.stringify(body) }), { params: Promise.resolve({ path: segs(path) }) }));
  const sum = (r: Res) => `${r.status} ${cut(r.text, 260)}`;

  const owner = (await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: `เจ้าของ ${rand}` } })).id as string;
  USERS.push(owner);
  const mkKey = async (t: string, sys: string, bundle: string) => {
    const k = await ak.createApiKey({ tenantId: t }, `QC ${bundle}`, { scopes: expandBundles([bundle]), systemId: sys, createdById: owner });
    KEYS.push(k.id);
    return k.rawKey as string;
  };
  const mkShop = async (s: string): Promise<Shop> => {
    const t = (await P.tenant.create({ data: { name: `QC MDUP ${s} ${rand}`, slug: `${TAG}-${s}` } })).id as string;
    TENANTS.push(t);
    const units: string[] = [];
    for (const n of ["a", "b"]) units.push((await P.businessUnit.create({ data: { tenantId: t, type: "SHOP", name: `สาขา ${n}`, slug: `${TAG}-${s}-${n}` } })).id);
    const sys = (await createSystem(t, "MEMBER", "สมาชิก")).id as string;
    for (const u of units) await linkUnit(t, sys, u);
    await P.membership.create({ data: { userId: owner, tenantId: t, role: "OWNER", permissions: {}, unitAccess: ["*"], acceptedAt: new Date() } });
    return { t, units, sys, key: await mkKey(t, sys, "member-admin") };
  };
  let ph = parseInt(rand, 16) % 80_000_000;
  const NAMES = ["กมลชนก วัฒนานุกูล", "ธีรพัฒน์ ศรีสุวรรณ", "อรอนงค์ ทองประเสริฐ", "ภาคภูมิ แก้วมณี", "วิลาสินี จันทร์เพ็ญ", "ศักดิ์สิทธิ์ บุญเรือง", "Alexander Whitmore", "Beatrice Okonkwo"];
  /** สมาชิก 2 คนชื่อเดียวกัน คนละเบอร์ = คู่ที่น่าจะซ้ำ */
  const mkPair = async (s: Shop, i: number, unit: string): Promise<{ ids: string[]; parties: string[] }> => {
    const ids: string[] = [];
    const parties: string[] = [];
    for (let k = 0; k < 2; k++) {
      const r = await api(s.key, s.sys, "POST", "/members", { name: NAMES[i], phone: `08${String(10_000_000 + (++ph % 89_000_000))}`, source: "WALK_IN", homeUnitId: unit });
      if (r.status !== 200) throw new Error(`สร้างสมาชิก: ${sum(r)}`);
      ids.push(r.body.data.customerId);
      parties.push(r.body.data.partyId);
    }
    return { ids, parties: parties.sort() };
  };
  const cand = (s: Shop) => P.partyMergeCandidate.findMany({ where: { tenantId: s.t }, orderBy: { id: "asc" } }) as Promise<Any[]>;
  const mkCand = async (s: Shop, p: { parties: string[] }, status = "OPEN") => (await P.partyMergeCandidate.create({ data: { tenantId: s.t, partyAId: p.parties[0], partyBId: p.parties[1], reason: "NAME_SIMILAR", status } })).id as string;

  const snap = async (s: Shop): Promise<Map<string, string>> => {
    const out = new Map<string, string>();
    const list = tables.filter((t) => t !== "ApiKey");
    for (let i = 0; i < list.length; i += 60) {
      const q = list.slice(i, i + 60).map((t) => `SELECT '${t}' AS t, count(*)::text || ':' || coalesce(md5(string_agg(md5(x.xmin::text || x::text), '' ORDER BY md5(x.xmin::text || x::text))),'') AS h FROM "${t}" x WHERE x."tenantId" = '${s.t}'`).join(" UNION ALL ");
      for (const r of (await P.$queryRawUnsafe(q)) as Any[]) out.set(r.t, r.h);
    }
    return out;
  };
  const diff = (a: Map<string, string>, b: Map<string, string>) => [...b].filter(([t, h]) => a.get(t) !== h).map(([t, h]) => `${t} ${a.get(t)?.split(":")[0]}→${h.split(":")[0]}`);
  /** รอจนงานเบื้องหลังของการสร้างข้อมูลนิ่ง (ลายนิ้วมือเท่ากัน 2 รอบติด) */
  const settle = async (s: Shop) => {
    let a = await snap(s);
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 700));
      const b = await snap(s);
      if (diff(a, b).length === 0) return b;
      a = b;
    }
    throw new Error("ข้อมูลของร้านทดสอบไม่นิ่ง");
  };
  const tool = async (s: Shop, name: string, args: Any = {}) =>
    JSON.parse(await runTool({ tenantId: s.t, actor: aiMemberActor(s.t, owner, { role: "OWNER", unitAccess: ["*"], permissions: {} }), systemId: s.sys, conversationId: `u~${owner}~qc` }, name, args).catch((e: Error) => JSON.stringify({ error: `โยน ${e.message}` })));

  // ═══ 1. ร้านที่มีคู่ค้างอยู่ 1 คู่ + คู่ที่ยังไม่เคยสแกน 2 คู่ (สาขา ก 1 · สาขา ข 1) ═══
  const S = await mkShop("s");
  const [UA, UB] = S.units as [string, string];
  const known = await mkPair(S, 0, UA);
  const freshA = await mkPair(S, 1, UA);
  const freshB = await mkPair(S, 2, UB);
  const knownId = await mkCand(S, known);
  const kRead = await mkKey(S.t, S.sys, "member-read");
  let base = await settle(S);
  chk("0.1", "ตัวเทียบ: การเขียนจริงเปลี่ยนลายนิ้วมือ (แม้เขียนค่าเดิม)", await (async () => {
    await P.partyMergeCandidate.updateMany({ where: { id: knownId }, data: { status: "OPEN" } });
    const b = await snap(S);
    const d = diff(base, b);
    base = b;
    return d.length === 1 && d[0]!.startsWith("PartyMergeCandidate");
  })());
  const unchanged = async (id: string, what: string) => {
    await new Promise((r) => setTimeout(r, 400));
    const now = await snap(S);
    const d = diff(base, now);
    chk(id, `${what} ไม่เขียนตารางใดของร้านเลย (${tables.length - 1} ตาราง)`, d.length === 0, d.join(" · "));
    base = now;
  };
  const l1 = await api(S.key, S.sys, "GET", "/members/duplicates");
  await unchanged("1.1", "REST members.duplicates.list");
  chk("1.2", "รายการคืนคู่ที่มีอยู่ครบถ้วน (id · สองคน · เหตุผล · คะแนน) และเฉพาะคู่นั้น", l1.status === 200 && l1.body.data.total === 1 && l1.body.data.items[0].id === knownId && [l1.body.data.items[0].a.id, l1.body.data.items[0].b.id].sort().join() === [...known.ids].sort().join() && l1.body.data.items[0].reason === "NAME_SIMILAR" && l1.body.data.items[0].score === 1, sum(l1));
  // คืนสภาพก่อนข้อถัดไป (โค้ดเดิมเติมแถวไปแล้ว) — ให้แต่ละทางถูกจับแยกกัน
  const reset = async () => { await P.partyMergeCandidate.deleteMany({ where: { tenantId: S.t, id: { not: knownId } } }); base = await snap(S); };
  await reset();
  const c1 = await api(S.key, S.sys, "GET", `/members/duplicates/${knownId}`);
  await unchanged("1.3", "REST members.duplicates.compare");
  chk("1.4", "เปรียบเทียบคืนคู่ + โปรไฟล์ทั้งสอง", c1.status === 200 && c1.body.data.pair.id === knownId && known.ids.includes(c1.body.data.a.profile.id) && known.ids.includes(c1.body.data.b.profile.id), sum(c1));
  await reset();
  const c404 = await api(S.key, S.sys, "GET", `/members/duplicates/${"c".repeat(25)}`);
  await unchanged("1.5", "compare รหัสที่ไม่มีจริง");
  chk("1.6", "compare รหัสที่ไม่มีจริง = 404", c404.status === 404, sum(c404));
  await reset();
  const t1 = await tool(S, "member_duplicates");
  await unchanged("1.7", "เครื่องมือ member_duplicates");
  chk("1.8", "เครื่องมือคืนคู่เดิม", !t1.error && JSON.stringify(t1).includes(knownId), t1);
  await reset();
  const t2 = await tool(S, "member_duplicate_compare", { pairId: knownId });
  await unchanged("1.9", "เครื่องมือ member_duplicate_compare");
  chk("1.10", "เครื่องมือเปรียบเทียบคืนทั้งสองคน", !t2.error && known.ids.every((x) => JSON.stringify(t2).includes(x)), t2);
  await reset();
  const many = await Promise.all(Array.from({ length: 5 }, () => api(S.key, S.sys, "GET", "/members/duplicates")).concat(Array.from({ length: 5 }, () => api(S.key, S.sys, "GET", `/members/duplicates/${knownId}`))));
  await unchanged("1.11", "เรียกพร้อมกัน list 5 + compare 5");
  chk("1.12", "เรียกพร้อมกันทุกครั้งตอบ 200", many.every((r) => r.status === 200), many.map((r) => r.status).join());
  await reset();
  // คู่ของโมดูลอื่นในร้านเดียวกัน (แถวใหม่กว่า 201 แถว) ต้องไม่ทำให้ compare หาคู่ที่มีจริงไม่เจอ
  await P.partyMergeCandidate.createMany({ data: Array.from({ length: 201 }, (_, i) => ({ tenantId: S.t, partyAId: `${TAG}-a${i}`, partyBId: `${TAG}-b${i}`, reason: "NAME_SIMILAR" })) });
  const deep = await api(S.key, S.sys, "GET", `/members/duplicates/${knownId}`);
  chk("1.13", "compare หาคู่ตามรหัสตรง ๆ แม้มีคู่ใหม่กว่าเกิน 200 แถว", deep.status === 200, sum(deep));
  await reset();

  // ═══ 2. คำสั่งเขียนแยก: สแกน ═══
  const scan = (k: string, s: Shop) => api(k, s.sys, "POST", "/members/duplicates/scan");
  const noScope = await scan(kRead, S);
  chk("2.1", "คีย์ที่ไม่มีสิทธิ์รวมสมาชิก สแกนไม่ได้ (403) และไม่เขียน", noScope.status === 403 && (await cand(S)).length === 1, sum(noScope));
  const mgrA = toMemberActor("qc-mgr-a", { role: "MANAGER", permissions: {}, unitAccess: [UA] });
  const staff = toMemberActor("qc-staff", { role: "STAFF", permissions: { "member.customer.read": true }, unitAccess: [UA] });
  const ctx = { tenantId: S.t, systemId: S.sys, actorUserId: null };
  const refused = await Promise.resolve().then(() => PR.scanDuplicates(ctx, staff)).then(() => "ผ่าน", (e: Any) => e?.status ?? String(e));
  chk("2.2", "บริการสแกนตรวจสิทธิ์เองอีกชั้น (พนักงานไม่มีคีย์รวม = 403)", refused === 403 && (await cand(S)).length === 1, refused);
  const sA = await Promise.resolve().then(() => PR.scanDuplicates(ctx, mgrA)).catch((e: Any) => ({ err: String(e) }));
  chk("2.3", "ผู้จัดการสาขา ก สแกน: ตัวเลขนับเฉพาะคู่ที่ตัวเองเห็น (ใหม่ 1 · รวม 2) ไม่บอกว่าสาขาอื่นมีคู่ซ้ำ", sA.newPairs === 1 && sA.openPairs === 2 && Object.keys(sA).sort().join() === "newPairs,openPairs", sA);
  const rows = await cand(S);
  const has = (p: { parties: string[] }) => rows.filter((r) => r.partyAId === p.parties[0] && r.partyBId === p.parties[1] && r.status === "OPEN").length === 1;
  chk("2.4", "สแกนบันทึกครบทุกคู่ของร้าน คู่ละแถวเดียว · แถวเดิมไม่ถูกแตะ", rows.length === 3 && has(known) && has(freshA) && has(freshB) && rows.some((r) => r.id === knownId), rows.map((r) => `${r.reason}/${r.status}`).join());
  const l2 = await api(S.key, S.sys, "GET", "/members/duplicates");
  chk("2.5", "หลังสแกน รายการอ่านเห็นคู่ใหม่ครบ 3 คู่", l2.status === 200 && l2.body.data.total === 3, sum(l2));
  const seenA = (await PR.listDuplicates?.(ctx, mgrA)) ?? [];
  chk("2.6", "ผู้จัดการสาขา ก อ่านแล้วไม่เห็นคู่ของสาขา ข", seenA.length === 2 && !seenA.some((p: Any) => freshB.ids.includes(p.a.id)), seenA.length);
  await P.partyMergeCandidate.updateMany({ where: { id: knownId }, data: { status: "DISMISSED" } });
  const again = await scan(S.key, S);
  chk("2.7", "สแกนซ้ำทาง REST: ไม่มีคู่ใหม่ · คู่ที่ตัดสินว่าไม่ใช่คนเดียวกันไม่ถูกปลุก", again.status === 200 && again.body.data.newPairs === 0 && again.body.data.openPairs === 2 && (await cand(S)).length === 3 && (await cand(S)).find((r) => r.id === knownId)?.status === "DISMISSED", sum(again));
  const over = await scan(S.key, S);
  chk("2.8", "เกินเพดานความถี่ของร้าน = 429 rate_limited ข้อความไทย", over.status === 429 && over.body.error.code === "rate_limited" && /[ก-๙]/.test(over.body.error.message_th), sum(over));
  const op = ((await import("@/lib/modules/member/api/registry" as string)) as Any).MEMBER_OPS.find((o: Any) => o.id === "members.duplicates.scan");
  chk("2.9", "คำสั่งสแกนเป็นคำสั่งเขียน สิทธิ์เดียวกับการรวมสมาชิก", op?.kind === "write" && op?.action === "member.customer.merge", op && { kind: op.kind, action: op.action });

  // ═══ 3. สแกนพร้อมกัน (ชนคีย์ซ้ำ) + หน้าเว็บ ═══
  const Y = await mkShop("y");
  for (let i = 0; i < NAMES.length; i++) await mkPair(Y, i, Y.units[0]!);
  await settle(Y);
  const five = await Promise.all(Array.from({ length: 5 }, () => scan(Y.key, Y)));
  chk("3.1", "สแกนพร้อมกัน 5 ครั้ง: ผ่านหรือ 429 เท่านั้น · อย่างน้อย 1 ผ่าน", five.every((r) => [200, 429].includes(r.status)) && five.some((r) => r.status === 200), five.map(sum).join(" | "));
  chk("3.2", `คู่ครบ ${NAMES.length} แถว ไม่ซ้ำ`, (await cand(Y)).length === NAMES.length, (await cand(Y)).length);
  const W = await mkShop("w");
  for (let i = 0; i < NAMES.length; i++) await mkPair(W, i, W.units[0]!);
  await settle(W);
  const wctx = { tenantId: W.t, systemId: W.sys, actorUserId: owner };
  const boss = toMemberActor(owner, { role: "OWNER", permissions: {}, unitAccess: ["*"] });
  const web = await Promise.allSettled(Array.from({ length: 5 }, () => PR.findDuplicates(wctx, boss, { status: "OPEN" })));
  chk("3.3", "ทางของหน้าเว็บ (findDuplicates) ยังสแกนแล้วคืนรายการสดในครั้งเดียว · เปิดพร้อมกัน 5 หน้าไม่ล้ม", web.every((r) => r.status === "fulfilled" && (r as Any).value.length === NAMES.length) && (await cand(W)).length === NAMES.length, web.map((r) => (r.status === "fulfilled" ? (r as Any).value.length : cut(String((r as Any).reason), 160))).join(" | "));
  chk("3.4", "หน้าเว็บและปุ่มสแกนใหม่ยังเรียก findDuplicates", ["src/app/app/sys/[id]/member/members/duplicates/page.tsx", "src/lib/modules/member/duplicates-actions.ts"].every((f) => /await findDuplicates\(ctx, actor, \{ status: "OPEN" \}\)/.test(readFileSync(f, "utf8"))));

  // ═══ 4. ทางเข้าแอป — ยังไม่เปิดทั้งสามคำสั่ง ═══
  const tok = (await issueMobileToken(owner, { userAgent: TAG })).token;
  const app = async (method: string, path: string) => read(await gw[method](new Request(`http://x/api/mobile/v1/member${path}`, { method, headers: hd(method, { authorization: `Bearer ${tok}`, "x-tenant-id": W.t, "x-shark-system": W.sys }) }), { params: Promise.resolve({ module: "member", path: segs(path) }) }));
  const apps = [await app("GET", "/members/duplicates"), await app("GET", `/members/duplicates/${(await cand(W))[0]?.id}`), await app("POST", "/members/duplicates/scan")];
  chk("4.1", "ทางเข้าแอปตอบ 404 ทั้ง list / compare / scan (ยังไม่เปิดในตารางประตู)", apps.every((r) => r.status === 404), apps.map((r) => r.status).join());
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.message.slice(-500)} ${e.stack?.split("\n").filter((l) => l.includes("dup-readonly")).slice(0, 2).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 1500));
  for (const k of [...KEYS, ...USERS, ...TENANTS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  const ids = TENANTS.filter((x) => /^[a-z0-9]+$/i.test(x));
  if (ids.length > 0) {
    const inList = ids.map((x) => `'${x}'`).join(",");
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let pass = 0; pass < 6 && left.length > 0; pass++) {
      for (const id of ids) for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    for (const id of ids) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    chk("CLEAN", "เก็บกวาดครบ", left.length === 0 && (await P.tenant.count({ where: { id: { in: ids } } })) === 0 && (await P.user.count({ where: { id: { in: USERS } } })) === 0, left.join(" "));
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Member M-dup =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
