// QC — facade สมาชิกให้ CRM: `searchForLink` (ค้น ปิดบัง ไม่มีจำนวนรวม) · `identityForLink` (ตัวตนเต็ม เฉพาะคนกดเอง + สาขาหลักของสมาชิกอยู่ในสิทธิ์ + ลงบันทึก)
// เกณฑ์/คู่มือ: ledger/native-plan/member/CRM-LINK-FACADE.md
//
// เรียก facade ตรงบนฐาน QC · ร้านชั่วคราว `qc-crmlink-<rand>-*` สร้างเองลบเองเมื่อจบ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-crm-link.mts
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
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, exp: string, act: unknown, s: Sev = "CRITICAL") => {
  cks.push({ id: `CRMLINK-${id}`, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [CRMLINK-${id}] ${n}${ok ? "" : ` — exp ${exp} | act ${cut(act)}`}`);
};

const rand = randomBytes(4).toString("hex");
const TAG = `qc-crmlink-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY = `k${rand}key`;

try {
  const M = (await import("@/lib/modules/member")) as Any;
  const vis = (await import("@/lib/modules/member/visibility")) as Any;
  const priv = (await import("@/lib/modules/member/privacy")) as Any;
  const { memberActorForKey } = (await import("@/lib/modules/member/api/actor")) as Any;
  const { createSystem, linkUnit } = (await import("@/lib/modules/system/service")) as Any;
  const missing = ["searchForLink", "identityForLink"].filter((k) => typeof M[k] !== "function");
  chk("0.1", "facade ส่งออก searchForLink · identityForLink", missing.length === 0, "มี", missing);

  const safe = async (fn: () => Promise<unknown>): Promise<Any> => { try { return await fn(); } catch (e) { return `โยน: ${(e as Error).message.slice(-200)}`; } };
  const search = (ctx: Any, actor: Any, q: string, take?: number) => safe(async () => M.searchForLink(ctx, actor, { q, take }));
  const identity = (ctx: Any, actor: Any, id: string, tx?: Any) => safe(async () => M.identityForLink(ctx, actor, id, tx));
  const ids = (r: Any): string[] => (r?.items ?? []).map((i: Any) => i.id);
  const row = (r: Any, id: string): Any => (r?.items ?? []).find((i: Any) => i.id === id);
  const empty = (r: unknown) => isDeepStrictEqual(r, { items: [] });

  // ═══ ร้านทดสอบ ═══
  const mkUser = async (s: string) => { const u = await P.user.create({ data: { email: `${TAG}-${s}@qc.invalid`, name: `คน ${s} ${rand}` } }); USERS.push(u.id); return u.id as string; };
  const uOwner = await mkUser("owner");
  const mkShop = async (s: string, names: string[]) => {
    const t = (await P.tenant.create({ data: { name: `QC CRMLINK ${s} ${rand}`, slug: `${TAG}-${s}` } })).id as string;
    TENANTS.push(t);
    const units: string[] = [];
    for (const n of names) units.push((await P.businessUnit.create({ data: { tenantId: t, type: "SHOP", name: `สาขา ${n} ${rand}`, slug: `${TAG}-${s}-${n}` } })).id);
    const sys: Record<string, string> = {};
    for (const type of ["MEMBER", "POINT"]) { sys[type] = (await createSystem(t, type, `${type} ${rand}`)).id; for (const u of units) await linkUnit(t, sys[type], u); }
    await P.membership.create({ data: { userId: uOwner, tenantId: t, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
    return { t, units, sys, ctx: { tenantId: t, systemId: sys.MEMBER!, actorUserId: uOwner } };
  };
  const S = await mkShop("a", ["ก", "ข"]);
  const X = await mkShop("x", ["อื่น"]);
  const [UA, UB] = S.units as [string, string];
  const ownerActor = { userId: uOwner, role: "OWNER", unitAccess: [], permissions: {}, agent: false };
  const staff = async (s: string, role: string, keys: string[], unitAccess: string[]) => ({ userId: await mkUser(s), role, unitAccess, permissions: Object.fromEntries(keys.map((k) => [k, true])), agent: false });
  const staffA = await staff("staff-a", "STAFF", ["member.customer.read"], [UA]);
  const mgrA = await staff("mgr-a", "MANAGER", [], [UA]);
  const nobody = await staff("nobody", "STAFF", ["crm.contact.read", "crm.contact.create"], ["*"]);
  const ctx = S.ctx;
  const setAll = (on: boolean) => vis.setSeesAllBranches(ctx, { ...ownerActor }, on);
  const cool = async () => { for (const u of USERS) await P.chatRateBucket.deleteMany({ where: { key: { contains: u } } }); };

  const phone = (i: number) => `08${String(10_000_000 + ((parseInt(rand, 16) + i * 7919) % 89_999_999))}`;
  const mk = async (shop: typeof S, name: string, unit: string | null, i: number, data: Any = {}) => {
    const r = await M.createMember(shop.ctx, ownerActor, { firstName: name, lastName: rand, phone: phone(i), email: `m${i}.${rand}@qc.invalid`, source: "WALK_IN", homeUnitId: unit });
    if (Object.keys(data).length) await P.customer.update({ where: { id: r.customerId }, data });
    return r.customerId as string;
  };
  const near = await mk(S, `ใกล้${rand}`, UA, 1);
  const far = await mk(S, `ไกล${rand}`, UB, 2);
  const visit = await mk(S, `แวะ${rand}`, UB, 3);
  await P.memberActivity.create({ data: { tenantId: S.t, customerId: visit, module: "pos", type: "VISIT", summary: "ซื้อของ", unitId: UA } });
  const homeless = await mk(S, `ไร้สาขา${rand}`, null, 10);
  await P.customer.update({ where: { id: homeless }, data: { homeUnitId: null } });
  await P.memberActivity.create({ data: { tenantId: S.t, customerId: homeless, module: "pos", type: "VISIT", summary: "ซื้อของ", unitId: UA } });
  const susp = await mk(S, `พัก${rand}`, UA, 4, { status: "SUSPENDED" });
  const closed = await mk(S, `ปิด${rand}`, UA, 5, { status: "CLOSED" });
  const merged = await mk(S, `รวม${rand}`, UA, 6, { status: "MERGED", mergedIntoId: near });
  const pointing = await mk(S, `ชี้${rand}`, UA, 7, { mergedIntoId: near }); // สถานะ ACTIVE แต่ชี้ไปคนอื่น (ข้อมูลเพี้ยน)
  const farBare = await mk(S, `เบอร์ล้วน${rand}`, UB, 8, { name: `ลูกค้า${rand} ${phone(8)}` }); // มีเบอร์ปนในชื่อ
  const alien = await mk(X, `ต่างร้าน${rand}`, X.units[0]!, 9);
  await P.pointBalance.create({ data: { tenantId: S.t, systemId: S.sys.POINT, customerId: near, balance: 123 } });
  const live = [near, far, visit, susp, farBare, homeless];
  const before = await P.memberAccessLog.count({ where: { tenantId: S.t } });

  // ═══ 1 ค้น: สิทธิ์ · สถานะ · รูปคำตอบ ═══
  const o = await search(ctx, ownerActor, rand);
  chk("1.1", "เจ้าของค้นเจอทุกสาขา · ไม่มี MERGED · CLOSED · คนที่ชี้ไปคนอื่น · ร้านอื่น", isDeepStrictEqual(ids(o).sort(), [...live].sort()) && ![closed, merged, pointing, alien].some((x) => ids(o).includes(x)), "6 คน", o);
  chk("1.2", "ช่องในคำตอบ = ที่ตกลง · ไม่มี total", isDeepStrictEqual(Object.keys(o ?? {}), ["items"]) && Object.keys(row(o, near) ?? {}).sort().join(" ") === "id linkable memberCode name own partyId phoneMasked points tier", "allowlist", [Object.keys(o ?? {}), row(o, near)]);
  const n0 = row(o, near);
  chk("1.3", "ค่าตรงฐาน: แต้ม · รหัส · Party · เบอร์ปิดบังแม้เป็นสาขาตน", n0?.points === 123 && /^M-/.test(n0.memberCode) && n0.partyId === (await P.customer.findUnique({ where: { id: near } })).partyId && n0.own === true && n0.phoneMasked === `${phone(1).slice(0, 3)}-xxx-${phone(1).slice(-4)}`, "123", n0);
  const no = [await search(ctx, nobody, rand), await search(ctx, null, rand), await search(ctx, { userId: "", role: "CUSTOMER", customerId: near, unitAccess: [], permissions: {}, agent: false }, rand), await search(ctx, ownerActor, "ก"), await search(ctx, ownerActor, "   "), await search(ctx, ownerActor, "ก".repeat(121)), await search(ctx, ownerActor, `ไม่มีใคร${rand}zz`)];
  chk("1.4", "ไม่มีสิทธิ์สมาชิก · ไม่มีผู้เรียก · ลูกค้าเอง · คำค้นสั้น/ว่าง/ยาวเกิน · ไม่เจอ → ว่างรูปเดียวกัน ไม่โยน", no.every(empty), "{items:[]}", no);
  const takes = [await search(ctx, ownerActor, rand, 2), await search(ctx, ownerActor, rand, 0), await search(ctx, ownerActor, rand, -5), await search(ctx, ownerActor, rand, Number.NaN)].map((r) => ids(r).length);
  const many: string[] = [];
  for (let i = 20; i < 29; i++) many.push(await mk(S, `กลุ่ม${rand}`, UA, i));
  const big = [await search(ctx, ownerActor, rand, 500), await search(ctx, ownerActor, rand)].map((r) => ids(r).length);
  await P.customer.deleteMany({ where: { id: { in: many } } });
  chk("1.5", "จำนวนต่อครั้ง: ตามที่ขอ · ไม่เกิน 10 แม้ขอ 500 จาก 15 คน", isDeepStrictEqual(takes.slice(0, 3), [2, 1, 1]) && takes[3]! <= 10 && isDeepStrictEqual(big, [10, 10]), "2 1 1 · 10 10", [takes, big]);
  chk("1.6", "SUSPENDED ค้นเจอแต่ดึงไม่ได้ · ACTIVE สาขาตนดึงได้", row(o, susp)?.own === true && row(o, susp).linkable === false && n0?.linkable === true, "false/true", [row(o, susp), n0]);

  // ═══ 2 ขอบเขตสาขา ═══
  const a1 = await search(ctx, staffA, rand);
  chk("2.1", "พนักงานสาขา ก (สวิตช์ปิด) เห็นสาขาตน + คนที่เคยใช้บริการ · ไม่เห็นสาขา ข", isDeepStrictEqual(ids(a1).sort(), [near, visit, susp, homeless].sort()) && a1.items.every((i: Any) => i.own), "4 คน", a1);
  chk("2.1ก", "linkable แคบกว่า own: คนที่แค่เคยใช้บริการ (สาขาหลัก ข / ไม่มีสาขาหลัก) own=true แต่ดึงไม่ได้ · เจ้าของดึงได้ทั้งคู่", [visit, homeless].every((x) => row(a1, x)?.own === true && row(a1, x).linkable === false && row(o, x)?.linkable === true) && row(a1, near)?.linkable === true, "false/true", [row(a1, visit), row(a1, homeless), row(o, homeless)]);
  chk("2.2", "ค้นเบอร์เต็มของคนสาขา ข ตอนสวิตช์ปิด → ว่างเหมือนไม่มีเบอร์นี้", empty(await search(ctx, staffA, phone(2))) && empty(await search(ctx, staffA, phone(777))), "ว่าง", await search(ctx, staffA, phone(2)));
  await setAll(true);
  const a2 = await search(ctx, staffA, rand);
  const [fr, fb] = [row(a2, far), row(a2, farBare)];
  chk("2.3", "เปิดสวิตช์: เห็นสาขา ข · own=false · linkable=false · เบอร์เหลือแค่ท้าย 4", fr?.own === false && fr.linkable === false && fr.phoneMasked === `xxx-xxx-${phone(2).slice(-4)}` && row(a2, near)?.own === true && row(a2, visit)?.own === true, "ปิดบัง", [fr, row(a2, near)]);
  chk("2.4", "ชื่อที่มีเบอร์ปนของคนสาขา ข ถูกปิด · ไม่มีเบอร์/อีเมลเต็มของใครในคำตอบ", !!fb && !fb.name.includes(phone(8)) && ![1, 2, 3, 4, 8].some((i) => JSON.stringify(a2).includes(phone(i))) && !JSON.stringify(a2).includes("@qc.invalid"), "ปิด", fb);
  await cool();
  const full = await search(ctx, staffA, phone(2));
  const partial = [await search(ctx, staffA, phone(2).slice(0, 8)), await search(ctx, staffA, phone(2).slice(3, 9)), await search(ctx, staffA, `m2.${rand}`)];
  chk("2.5", "เปิดสวิตช์: เบอร์เต็มของคนสาขา ข เจอ (ปิดบัง) · เบอร์/อีเมลบางส่วนไม่เจอ", isDeepStrictEqual(ids(full), [far]) && full.items[0].own === false && partial.every((r) => !ids(r).includes(far)), "เจอ/ไม่เจอ", [full, partial]);
  await cool();
  let hits = 0;
  for (let i = 0; i < 31; i++) await search(ctx, staffA, phone(1000 + i));
  for (const [q, want] of [[phone(2), 0], [phone(1), 1]] as const) hits += ids(await search(ctx, staffA, q)).length === want ? 1 : 0;
  await cool();
  chk("2.6", "ไล่เบอร์เกินเพดานของระบบสมาชิก → เบอร์คนสาขา ข ไม่เจอเฉย ๆ · เบอร์คนสาขาตนยังเจอ", hits === 2, "2", hits);

  // ═══ 3 ตัวตนเต็ม: ได้เมื่อไหร่ ═══
  const logs = () => P.memberAccessLog.findMany({ where: { tenantId: S.t }, orderBy: { createdAt: "asc" } }) as Promise<Any[]>;
  const viewed = () => P.outboxEvent.count({ where: { tenantId: S.t, type: "member.sensitive.viewed" } }) as Promise<number>;
  chk("3.0", "การค้นไม่ลงบันทึกการเข้าถึง (ไม่มีค่าเต็มออก)", (await logs()).length === before, String(before), (await logs()).length, "MAJOR");
  const hr = await P.hrEmployee.create({ data: { tenantId: S.t, systemId: S.sys.MEMBER, name: `พนง ${rand}`, position: "แคชเชียร์", linkedUserId: staffA.userId } });
  const e0 = await viewed();
  const me = await identity(ctx, staffA, near);
  const c0 = await P.customer.findUnique({ where: { id: near } });
  chk("3.1", "สมาชิกสาขาตน → ค่าเต็มครบทุกช่อง", isDeepStrictEqual(me, { id: near, memberCode: c0.memberCode, partyId: c0.partyId, name: c0.name ?? `ใกล้${rand} ${rand}`, firstName: `ใกล้${rand}`, lastName: rand, phone: c0.phone, email: c0.email, status: "ACTIVE" }) && !!c0.phone, "เต็ม", me);
  const l1 = await logs();
  const lg = l1.at(-1);
  chk("3.2", "ลงบันทึกการเข้าถึงหนึ่งแถว: คนดู · ตำแหน่งตอนนั้น · สมาชิกที่ถูกเปิด · จากที่ไหน · event หนึ่งใบไม่มีค่าส่วนบุคคล", l1.length === before + 1 && lg?.userId === staffA.userId && lg.customerId === near && lg.page === "member.crm_link" && lg.hrEmployeeId === hr.id && lg.hrPosition === "แคชเชียร์" && (await viewed()) === e0 + 1 && !JSON.stringify(await P.outboxEvent.findFirst({ where: { tenantId: S.t, type: "member.sensitive.viewed" }, orderBy: { createdAt: "desc" } })).includes(c0.phone), "1", [l1.length - before, lg, (await viewed()) - e0]);
  const seen = (await priv.listAccessLog(ctx, ownerActor, { customerId: near })) as Any[];
  chk("3.3", "เจ้าของเห็นแถวนี้ในหน้าบันทึกการเข้าถึง มีป้ายไทย", seen.length === 1 && seen[0].userId === staffA.userId && seen[0].targetLabel === "ส่งออกข้อมูลของสมาชิก", "1", seen);
  const mid = (await logs()).length;
  const twice = [await identity(ctx, staffA, near), await identity(ctx, ownerActor, homeless), await identity(ctx, ownerActor, far), await identity(ctx, mgrA, near)];
  chk("3.4", "ทุกครั้งที่คืนค่า = หนึ่งแถว (ซ้ำก็ลง) · เจ้าของดึงคนทุกสาขา/ไม่มีสาขาหลักได้ · ผู้จัดการสาขาดึงคนสาขาตนได้", twice.every((r) => r?.status === "ACTIVE" && !!r.phone) && (await logs()).length === mid + 4, "4", [twice, (await logs()).length - mid]);

  // ═══ 4 ตัวตนเต็ม: ปฏิเสธ = null รูปเดียว ไม่ลงบันทึก ═══
  const end = (await logs()).length;
  const keyAdmin = { ...memberActorForKey({ keyId: KEY, scopes: ["member.customer.read", "member.privacy.manage", "member.settings.manage"], createdById: uOwner }), agent: false };
  const { agent: _a, ...noFlag } = ownerActor;
  const deny: [string, Any, string][] = [
    ["สาขาอื่น (สวิตช์เปิด)", staffA, far], ["ผู้จัดการสาขาอื่น", mgrA, far], ["แค่เคยใช้บริการสาขาตน", staffA, visit], ["แค่เคยใช้บริการสาขาตน (ผู้จัดการ)", mgrA, visit], ["ไม่มีสาขาหลัก", staffA, homeless], ["SUSPENDED", ownerActor, susp], ["CLOSED", ownerActor, closed], ["MERGED", ownerActor, merged], ["ชี้ไปคนอื่น", ownerActor, pointing],
    ["ร้านอื่น", ownerActor, alien], ["ไม่มีจริง", ownerActor, `c${rand}ghost`], ["ไม่มีสิทธิ์สมาชิก", nobody, near], ["ไม่มีผู้เรียก", null, near], ["ลูกค้าเอง", { userId: "", role: "CUSTOMER", customerId: near, unitAccess: [], permissions: {}, agent: false }, near],
    ["คีย์ API ผู้ดูแล", keyAdmin, near], ["คีย์ไม่มี apiRole", { ...ownerActor, keyId: KEY }, near], ["AI ในนามเจ้าของ", { ...ownerActor, agent: true }, near], ["ไม่บอกว่าใครกด", noFlag, near], ["ผู้ช่วยของ CRM", { ...ownerActor, noSensitive: true }, near], ["ไม่มีตัวตนคน", { ...ownerActor, userId: "" }, near],
  ];
  const leak: unknown[] = [];
  for (const [n, who, id] of deny) { const r = await identity(ctx, who, id); if (r !== null) leak.push([n, r]); }
  const wrongSys = await identity({ ...ctx, systemId: X.sys.MEMBER }, ownerActor, near);
  chk("4.1", `ปฏิเสธ ${deny.length + 1} แบบ → null เหมือนกันหมด`, leak.length === 0 && wrongSys === null, "null", [leak, wrongSys]);
  chk("4.2", "ปฏิเสธแล้วไม่ลงบันทึก (ไม่มีค่าออก)", (await logs()).length === end, String(end), (await logs()).length, "MAJOR");
  const agentSees = [await search(ctx, keyAdmin, rand), await search(ctx, { ...ownerActor, agent: true }, rand), await search(ctx, noFlag, rand)];
  chk("4.3", "คีย์/AI ค้นได้ตามสิทธิ์ แต่ linkable=false ทุกแถว", agentSees.every((r) => ids(r).length === 6 && r.items.every((i: Any) => i.linkable === false)), "false", agentSees);

  // ═══ 5 นโยบายข้อมูลอ่อนไหวของร้าน ═══
  const sec = await P.memberSection.findFirst({ where: { systemId: ctx.systemId } }) ?? (await P.memberSection.create({ data: { tenantId: S.t, systemId: ctx.systemId, key: "base", label: "ข้อมูล" } }));
  const old = await P.memberField.findFirst({ where: { systemId: ctx.systemId, key: "phone" } });
  const fld = old ?? (await P.memberField.create({ data: { tenantId: S.t, systemId: ctx.systemId, sectionId: sec.id, key: "phone", systemKey: "phone", label: "เบอร์", type: "TEXT", isSystem: true } }));
  const nameHasPhone = await P.customer.update({ where: { id: visit }, data: { name: phone(3) } });
  const open5 = row(await search(ctx, staffA, rand), visit);
  await P.memberField.update({ where: { id: fld.id }, data: { sensitive: true } });
  const s5 = await search(ctx, staffA, rand);
  const r5 = [await identity(ctx, staffA, near), await identity(ctx, mgrA, near), await identity(ctx, ownerActor, near)];
  chk("5.1", "ร้านตั้งเบอร์เป็นข้อมูลอ่อนไหว: พนักงานดึงไม่ได้ (linkable=false) · ผู้จัดการ/เจ้าของดึงได้", r5[0] === null && row(s5, near)?.linkable === false && row(s5, near).own === true && r5[1]?.phone === c0.phone && r5[2]?.phone === c0.phone, "null/เต็ม/เต็ม", [r5, row(s5, near)]);
  chk("5.2", "ชื่อที่เป็นเบอร์ซึ่งคนนี้ดูไม่ได้ → รหัสสมาชิกแทน (เหมือนแอปสมาชิก) · ดูเบอร์ได้ = ชื่อเดิม", open5?.name === phone(3) && row(s5, visit)?.name === nameHasPhone.memberCode, "รหัส", [open5, row(s5, visit)]);
  await P.memberField.update({ where: { id: fld.id }, data: { archivedAt: new Date() } });
  chk("5.3", "เก็บฟิลด์เบอร์ที่อ่อนไหวเข้าคลัง ไม่ใช่การเปิดเบอร์", (await identity(ctx, staffA, near)) === null, "null", await identity(ctx, staffA, near));
  await P.memberField.update({ where: { id: fld.id }, data: { sensitive: false, archivedAt: null } });
  await P.memberSection.update({ where: { id: fld.sectionId }, data: { sensitive: true } });
  chk("5.4", "ทั้งส่วนเป็นข้อมูลอ่อนไหว → พนักงานดึงไม่ได้", (await identity(ctx, staffA, near)) === null, "null", await identity(ctx, staffA, near));
  await P.memberSection.update({ where: { id: fld.sectionId }, data: { sensitive: false } });

  // ═══ 6 ธุรกรรมของผู้เรียก ═══
  const z0 = (await logs()).length;
  const inTx = await safe(() => P.$transaction(async (tx: Any) => { const r = await M.identityForLink(ctx, staffA, near, tx); return [r?.id, await tx.memberAccessLog.count({ where: { tenantId: S.t } })]; }));
  const back = await safe(() => P.$transaction(async (tx: Any) => { await M.identityForLink(ctx, staffA, near, tx); throw new Error("ผู้เรียกล้ม"); }));
  chk("6.1", "บันทึกอยู่ในธุรกรรมของผู้เรียก: สำเร็จ = ลงด้วยกัน · ผู้เรียกล้ม = ย้อนด้วยกัน", isDeepStrictEqual(inTx, [near, z0 + 1]) && String(back).includes("ผู้เรียกล้ม") && (await logs()).length === z0 + 1, "+1", [inTx, back, (await logs()).length - z0]);
  // การลบตาม PDPA ระหว่างที่ CRM กำลังสร้างผู้ติดต่อ: ต้องรอ แล้วหลังลบดึงไม่ได้อีก
  const order: string[] = [];
  const pull = P.$transaction(async (tx: Any) => { const r = await M.identityForLink(ctx, ownerActor, near, tx); order.push(r ? "อ่าน" : "ไม่ได้อ่าน"); await new Promise((ok) => setTimeout(ok, 2_500)); order.push("ผู้ติดต่อเสร็จ"); }, { timeout: 30_000, maxWait: 15_000 }).catch((e: Error) => order.push(`โยน ${e.message.slice(-80)}`));
  await new Promise((ok) => setTimeout(ok, 1_000));
  const wipe = M.eraseMemberById(S.t, near).then((r: Any) => order.push(r.erased ? "ลบ" : "ไม่ลบ"), (e: Error) => order.push(`โยน ${e.message.slice(-80)}`));
  await Promise.all([pull, wipe]);
  chk("6.2", "ลบสมาชิกพร้อมกับดึง → การลบรอธุรกรรมที่สร้างผู้ติดต่อจบก่อน · หลังลบค้นไม่เจอ ดึงไม่ได้", isDeepStrictEqual(order, ["อ่าน", "ผู้ติดต่อเสร็จ", "ลบ"]) && (await identity(ctx, ownerActor, near)) === null && !ids(await search(ctx, ownerActor, "ลูกค้าที่ถูกลบ")).includes(near), "อ่าน → เสร็จ → ลบ", order);
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, "จบ", e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-member-crm-link")).slice(0, 2).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 1500));
  const ids = TENANTS.filter((x) => /^[a-z0-9]+$/i.test(x));
  for (const k of [KEY, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (ids.length > 0) {
    const inList = ids.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select table_name from information_schema.columns where table_schema='public' and column_name='tenantId'`).catch(() => [])) as Any[]).map((r) => r.table_name as string).filter((t) => /^[A-Za-z_]+$/.test(t));
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let pass = 0; pass < 6 && left.length > 0; pass++) {
      for (const id of ids) for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    for (const id of ids) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: ids } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("CLEAN", "เก็บกวาดครบ", left.length === 0 && tn === 0 && us === 0, "0", `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Member CRM link =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
