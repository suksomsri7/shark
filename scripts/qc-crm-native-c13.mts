// QC — CRM ใบ C13/CM-1 · ก้อน `member` ของคำสั่ง contacts.get (แต้ม · สีระดับ · สถานะ · ชื่อตามนโยบายปิดบัง · สมาชิกหาย)
// เกณฑ์: ledger/native-plan/crm/briefs/C13-CM1-notes.md · รหัสข้อ `C13-S<n>`
//
// ทุกอย่างอยู่ในร้านชั่วคราว "C13ทดสอบ …" (slug `qc-ncrm13-<rand>`) ที่สร้างเองและลบเมื่อจบ · ไม่นับแถวนอกร้านนี้
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-c13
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
const TAG = `qc-ncrm13-${rand}`;
const TENANTS: string[] = [], USERS: string[] = [], KEY_IDS: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Res = { status: number; data: Any; code?: string; text: string };

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/crm/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const contacts = (await import("@/lib/modules/crm/contacts" as string)) as Any;
  const { runCrmTool } = (await import("@/lib/modules/crm/api/tools" as string)) as Any;

  // ═══ ร้าน · สาขา · ระบบ ═══
  const T = (await P.tenant.create({ data: { name: `C13ทดสอบ ${rand}`, slug: TAG } })).id as string; TENANTS.push(T);
  const unit = async (k: string) => (await P.businessUnit.create({ data: { tenantId: T, type: "SHOP", name: `สาขา ${k}`, slug: `${TAG}-${k}` } })).id as string;
  const [UA, UB] = [await unit("a"), await unit("b")];
  const SYS = (await createSystem(T, "CRM", `งานขาย ${rand}`)).id as string;
  await P.appSystem.update({ where: { id: SYS }, data: { settings: { crm: { uiVersion: 2, bridgesEnabled: false } } } });
  const MEM = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const PT = (await createSystem(T, "POINT", `แต้ม ${rand}`)).id as string;
  for (const [systemId, type] of [[MEM, "MEMBER"], [PT, "POINT"]] as const) await P.appSystemUnit.upsert({ where: { tenantId_unitId_type: { tenantId: T, unitId: UA, type } }, create: { tenantId: T, unitId: UA, systemId, type }, update: { systemId } });
  /** สวิตช์ "เห็นสมาชิกทุกสาขา" ของระบบสมาชิก (`member/visibility.ts`) */
  const allBranches = async (on: boolean) => { const s = (await P.appSystem.findUnique({ where: { id: MEM } })).settings ?? {}; await P.appSystem.update({ where: { id: MEM }, data: { settings: { ...s, member: { ...(s.member ?? {}), visibility: { allBranches: on } } } } }); };

  // ═══ คน ═══ see = อ่านสมาชิกได้ทุกสาขา · blind = ใช้ CRM ได้แต่ไม่มีคีย์สมาชิกเลย · br = อ่านสมาชิกได้ จำกัดสาขา ก
  const who = {} as Record<string, { id: string; role: string; permissions: Any; unitAccess: string[]; tok: string }>;
  for (const [k, role, perms, unitAccess] of [["owner", "OWNER", {}, []], ["see", "STAFF", { "member.customer.read": true }, []], ["blind", "STAFF", {}, []], ["br", "STAFF", { "member.customer.read": true }, [UA]]] as [string, string, Any, string[]][]) {
    const permissions = role === "STAFF" ? { "crm.contact.read": true, ...perms } : {};
    const u = await P.user.create({ data: { email: `${TAG}-${k}@qc.invalid`, name: `คน${k} ${rand}` } }); USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess, acceptedAt: new Date() } });
    who[k] = { id: u.id, role, permissions, unitAccess, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token };
  }
  // พนักงานเห็นผู้ติดต่อระดับ TEAM โดยปริยาย (`CRM_VIS_DEFAULT`) — ไม่มีผู้ดูแลและไม่มีทีม = 404 ⇒ ทุกคนอยู่ทีมเดียวกัน และผู้ติดต่อทุกรายเป็นของทีมนี้
  const TEAM = (await P.team.create({ data: { tenantId: T, name: `ทีมขาย ${rand}` } })).id as string;
  for (const k of ["see", "blind", "br"]) await P.teamMember.create({ data: { tenantId: T, teamId: TEAM, userId: who[k]!.id } });

  // ═══ สมาชิก · ผู้ติดต่อ ═══
  const PHONE_NAME = "0812345678";
  const tier = await P.memberTierDef.create({ data: { tenantId: T, systemId: MEM, key: `${TAG}-gold`, name: `ทอง${rand}`, color: "AMBER" } });
  let n = 0;
  const mkMember = async (x: Any = {}) => (await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: `สมาชิก${++n} ${rand}`, memberCode: `${TAG}-m${n}`, phone: `08${String(10_000_000 + ((parseInt(rand, 16) + n * 7919) % 89_999_999))}`, homeUnitId: UA, ...x } })) as Any;
  /** SQL ดิบ = `updatedAt` ไม่ขยับ ⇒ เทียบคำตอบก่อน/หลังผูกได้ทั้งก้อน */
  const link = (contactId: string, customerId: string | null) => P.$executeRaw`UPDATE "CrmContact" SET "memberCustomerId" = ${customerId} WHERE "id" = ${contactId} AND "tenantId" = ${T}`;
  const mkContact = async (customerId: string | null) => {
    const r = await contacts.createContact({ tenantId: T, systemId: SYS, actorUserId: who.owner!.id }, { userId: who.owner!.id, role: "OWNER", unitAccess: [], permissions: {} }, { firstName: `ลูกค้า${++n} ${rand}`, email: `c${n}-${rand}@qc.invalid`, sourceKind: "CRM", force: true });
    await P.crmContact.update({ where: { id: r.contact.id }, data: { ownerUserId: null, teamId: TEAM } });
    if (customerId) await link(r.contact.id, customerId);
    return r.contact.id as string;
  };

  // ═══ ผู้เรียก (route จริง) ═══
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, data: b?.data, code: b?.error?.code, text }; };
  const app = async (name: string, id: string) => shape(await gw.GET(new Request(`http://x/api/mobile/v1/crm/contacts/${id}`, { headers: { authorization: `Bearer ${who[name]!.tok}`, "x-tenant-id": T, "x-shark-system": SYS } }), { params: Promise.resolve({ module: "crm", path: ["contacts", id] }) }));
  const rest = async (raw: string, id: string) => shape(await v1.GET(new Request(`http://x/api/v1/crm/contacts/${id}`, { headers: { authorization: `Bearer ${raw}` } }), { params: Promise.resolve({ path: ["contacts", id] }) }));
  const ai = (name: string, id: string) => runCrmTool({ tenantId: T, systemId: SYS, userId: who[name]!.id, role: who[name]!.role, unitAccess: who[name]!.unitAccess, permissions: who[name]!.permissions }, "crm_contact_360", { contactId: id }) as Promise<Any>;
  const mem = (r: Res) => ({ s: r.status, c: r.code, link: r.data?.contact?.memberCustomerId, member: r.data?.member });
  const NONE = { memberCode: null, name: null, tierName: null, tierColor: null, points: null, status: null, phoneMasked: null, missing: true };

  const M = await mkMember({ tierDefId: tier.id });
  await P.pointBalance.create({ data: { tenantId: T, systemId: PT, customerId: M.id, balance: 1250 } });
  // ความยินยอมจริงของสมาชิก — ไม่มีแถวนี้ การเทียบ "ผูกกับไม่ผูก" ในส่วนที่ 3 จะผ่านโดยไม่ได้พิสูจน์อะไร
  const CONSENT_AT = new Date("2026-05-01T03:00:00.000Z");
  await P.memberConsent.create({ data: { tenantId: T, customerId: M.id, channel: "LINE", granted: true, source: "CUSTOMER_SELF", grantedAt: CONSENT_AT } });
  await P.memberConsent.create({ data: { tenantId: T, customerId: M.id, channel: "EMAIL", granted: false, source: "CUSTOMER_SELF", revokedAt: CONSENT_AT } });
  const C = await mkContact(M.id);
  const free = await mkContact(null);

  // ════════════════════════════ 1 มีสิทธิ์อ่านสมาชิก ════════════════════════════
  {
    for (const k of ["owner", "see", "br"]) {
      const r = await app(k, C); const m = r.data?.member;
      chk(`C13-S1.${k}`, `${k}: ก้อนสมาชิกครบ (แต้ม 1250 · สี AMBER · ACTIVE · ชื่อ · ระดับ · รหัส) และไม่มีช่อง missing`,
        r.status === 200 && r.data.contact.memberCustomerId === M.id && typeof m?.phoneMasked === "string" && !r.text.includes(M.phone)
          && same({ ...m, phoneMasked: "" }, { customerId: M.id, systemId: MEM, memberCode: M.memberCode, name: M.name, tierName: tier.name, tierColor: "AMBER", points: 1250, status: "ACTIVE", phoneMasked: "" }), mem(r));
    }
    const p = await mkMember({ status: "SUSPENDED" }); const r = await app("see", await mkContact(p.id)); const m = r.data?.member;
    chk("C13-S1.4", "ไม่มีระดับ/ไม่มีแต้ม/ถูกระงับ: ระดับและสี = null · แต้ม = 0 · status SUSPENDED · ไม่ใช่ missing", r.status === 200 && m?.customerId === p.id && m.tierName === null && m.tierColor === null && m.points === 0 && m.status === "SUSPENDED" && !("missing" in m), mem(r));
  }

  // ════════════════════════════ 2 ชื่อตามนโยบายปิดบัง (สมาชิกสาขาอื่น) ════════════════════════════
  {
    const X = await mkMember({ name: PHONE_NAME, homeUnitId: UB }); const c = await mkContact(X.id);
    const off = await app("br", c);
    chk("C13-S2.1", "สวิตช์เห็นทุกสาขาปิด: สมาชิกสาขาอื่น = member null และไม่มีรหัสสมาชิกในคำตอบ", off.status === 200 && off.data.member === null && off.data.contact.memberCustomerId === null && !off.text.includes(X.id) && !off.text.includes(X.memberCode) && !off.text.includes(PHONE_NAME), mem(off));
    await allBranches(true); const [on, all] = [await app("br", c), await app("see", c)]; await allBranches(false);
    chk("C13-S2.2", "สวิตช์เปิด: คนสาขาอื่นเห็นสมาชิก แต่ชื่อที่เป็นเบอร์ถูกปิด · เบอร์เต็มไม่อยู่ที่ใดในคำตอบ", on.status === 200 && on.data.member?.customerId === X.id && on.data.member.name && on.data.member.name !== PHONE_NAME && !on.text.includes(PHONE_NAME), mem(on));
    chk("C13-S2.3", "ตัวเทียบ: คนที่ดูแลทุกสาขาเห็นชื่อเดิม", all.status === 200 && all.data.member?.name === PHONE_NAME, mem(all));
  }

  // ════════════════════════════ 3 ไม่มีสิทธิ์อ่านสมาชิก = เหมือนไม่ผูก ════════════════════════════
  /**
   * 🔴 ข้อยกเว้นสามช่องที่ระบบเดิมจงใจคงไว้ให้คนที่ไม่เห็นสมาชิก (คำถามเจ้าของ Q4 ใน `consents.current`) — ไม่ใช่ของใบนี้ และยังต่างจากไม่ผูกจริง:
   *   1) `consent.memberLinked` 2) `viewerCan.setConsents` (ล็อกการแก้ความยินยอม) 3) `consent.channels[].granted` (ค่าของฝั่งสมาชิก · ใช้ตัดสินการส่ง)
   * ตัดออกก่อนเทียบเฉพาะสามช่องนี้ ที่เหลือ (รวมที่มา/เวลาของความยินยอม) ต้องเท่ากันทั้งก้อนทุกไบต์ · ช่องที่ 3 มีข้อ C13-S3.granted คุมว่าต่างจริงแค่ไหน
   */
  const bare = (d: Any) => { const x = structuredClone(d); delete x.consent?.memberLinked; delete x.viewerCan?.setConsents; for (const ch of x.consent?.channels ?? []) delete ch.granted; return x; };
  const leaks = (text: string, m: Any) => [m.id, m.memberCode, m.name, MEM, tier.name].filter((s) => text.includes(s));
  const gone = await mkMember(); const shut = await mkMember({ status: "CLOSED" }); const merged = await mkMember({ status: "MERGED" });
  await P.customer.delete({ where: { id: gone.id } });
  {
    for (const [label, m] of [["ใช้งานอยู่", M], ["ถูกลบไปแล้ว", gone], ["ปิดแล้ว", shut]] as [string, Any][]) {
      const c = await mkContact(m.id); const a = await app("blind", c); await link(c, null); const b = await app("blind", c);
      chk(`C13-S3.${label}`, `ไม่มีสิทธิ์อ่านสมาชิก (สมาชิก${label}): ผูกกับไม่ผูกได้คำตอบเดียวกันทุกไบต์ นอกจากสามช่องที่ประกาศยกเว้น (Q4) · member null`, a.status === 200 && b.status === 200 && a.data.member === null && a.data.contact.memberCustomerId === null && same(JSON.stringify(bare(a.data)), JSON.stringify(bare(b.data))) && leaks(a.text, m).length === 0, { a: mem(a), b: mem(b), leaks: leaks(a.text, m) });
    }
    const [r, full] = [await app("blind", C), await app("see", C)]; const ch = (x: Res, k: string) => x.data?.consent?.channels?.find((y: Any) => y.channel === k);
    chk("C13-S3.granted", "ข้อยกเว้นที่สามเป็นของจริง: คนไม่มีสิทธิ์เห็นแค่ granted ของช่องทาง ไม่เห็นที่มา/เวลา · ตัวเทียบ: คนมีสิทธิ์เห็นที่มาและเวลา",
      r.status === 200 && ch(r, "LINE")?.granted === true && ch(r, "EMAIL")?.granted === false && r.data.consent.channels.every((y: Any) => y.source === null && y.at === null) && !r.text.includes(CONSENT_AT.toISOString())
        && ch(full, "LINE")?.source === "CUSTOMER_SELF" && ch(full, "LINE").at === CONSENT_AT.toISOString(), { blind: r.data?.consent, see: full.data?.consent });
    const key = async (b: string) => { const k = await ak.createApiKey({ tenantId: T }, `${TAG} ${b}`, { scopes: expandBundles([b]), systemId: SYS, createdById: who.owner!.id }); KEY_IDS.push(k.id); return k.rawKey as string; };
    for (const b of ["crm.readonly", "crm.admin"]) { const r = await rest(await key(b), C); chk(`C13-S3.${b}`, `คีย์ API ${b} (ไม่มีสิทธิ์ระบบสมาชิก): member null ไม่มีแต้ม/ระดับรั่ว`, r.status === 200 && r.data.member === null && r.data.contact.memberCustomerId === null && leaks(r.text, M).length === 0, mem(r)); }
    // คีย์ที่เจ้าของเลือก scope สมาชิกให้เอง = ได้ครบ (ไม่ใช่ทาง AI)
    const both = await ak.createApiKey({ tenantId: T }, `${TAG} both`, { scopes: ["crm.contact.read", "member.customer.read"], systemId: SYS, createdById: who.owner!.id }); KEY_IDS.push(both.id);
    const [kr, kg, mine] = [await rest(both.rawKey, C), await rest(both.rawKey, await mkContact(gone.id)), await app("see", C)];
    chk("C13-S3.คีย์สมาชิก", "คีย์ API crm.contact.read + member.customer.read: ได้ทุกช่องเท่าคนในแอป (แต้ม · สี · สถานะ) และได้ธง missing เมื่อสมาชิกถูกลบ", kr.status === 200 && kr.data.member?.points === 1250 && kr.data.member.tierColor === "AMBER" && kr.data.member.status === "ACTIVE" && same(kr.data.member, mine.data?.member) && same(kg.data?.member, { customerId: gone.id, systemId: null, ...NONE }), { kr: mem(kr), kg: mem(kg) });
  }

  // ════════════════════════════ 4 ผู้ช่วย/AI ภายนอก = สิทธิ์ของคนที่ถาม · ไม่เกินก้อนเดิมก่อน C13 (มติเจ้าของ 1 ม.ค. 2570) ════════════════════════════
  {
    const OLD_KEYS = ["customerId", "memberCode", "name", "phoneMasked", "systemId", "tierName"]; const keysOf = (m: Any) => Object.keys(m ?? {}).sort();
    const noNew = (x: Any) => !/"(points|tierColor|missing)":/.test(JSON.stringify(x));
    /** หกช่องเดิมพร้อมค่าที่รู้ล่วงหน้า · เบอร์ปิดบัง = ค่าเดียวกับที่คนเดียวกันเห็นในแอป · ช่อง null ไม่มีในคำตอบของเครื่องมือ */
    const six = (seen: Res, x: Any, tierName?: string) => ({ customerId: x.id, systemId: MEM, memberCode: x.memberCode, name: x.name, ...(tierName ? { tierName } : {}), phoneMasked: seen.data?.member?.phoneMasked });
    const [a, b, human] = [await ai("see", C), await ai("blind", C), await app("see", C)]; const m = a.result?.member;
    chk("C13-S4.1", "เครื่องมือ crm_contact_360: คนถามอ่านสมาชิกได้ = ก้อนแบบเดิมหกช่องค่าถูกทุกช่อง ไม่มีแต้ม/สีระดับ/สถานะ/missing", a.mode === "read" && same(m, six(human, M, tier.name)) && typeof m.phoneMasked === "string" && noNew(a.result), a.error ?? m);
    chk("C13-S4.2", "เครื่องมือ crm_contact_360: คนถามอ่านสมาชิกไม่ได้ = ไม่มีก้อน member (คำตอบของเครื่องมือตัดช่อง null ทิ้ง — `trimResult`)", b.mode === "read" && typeof b.result.contact?.id === "string" && !("member" in b.result) && leaks(JSON.stringify(b), M).length === 0, b.error ?? b.result?.member);
    chk("C13-S4.3", "ตัวเทียบ: คนเดียวกันเปิดเองในแอปยังได้ครบ (แต้ม · สี · สถานะ)", human.status === 200 && human.data.member?.points === 1250 && human.data.member.tierColor === "AMBER" && human.data.member.status === "ACTIVE", mem(human));
    for (const [label, x] of [["ถูกลบ", gone], ["ปิด", shut], ["รวมไปแล้ว", merged]] as [string, Any][]) {
      const r = await ai("see", await mkContact(x.id)); const res = r.result ?? {};
      chk(`C13-S4.${label}`, `เครื่องมือ crm_contact_360 × สมาชิก${label}: ไม่มีก้อน member และไม่มีรหัสสมาชิกที่ใดในคำตอบ (ไม่ใบ้สถานะ)`, r.mode === "read" && typeof res.contact?.id === "string" && !("member" in res) && !("memberCustomerId" in res.contact) && !JSON.stringify(res).includes(x.id) && noNew(res), r.error ?? { m: res.member, link: res.contact?.memberCustomerId });
    }
    const held = await mkMember({ status: "SUSPENDED" }); const hc = await mkContact(held.id); const [ha, hp] = [await ai("see", hc), await app("see", hc)];
    chk("C13-S4.ระงับ", "เครื่องมือ crm_contact_360 × สมาชิกถูกระงับ: หกช่องเดิม (ไม่มีระดับ = ตัดช่องนั้น) ไม่บอกสถานะ · ตัวเทียบ: ในแอปเห็น SUSPENDED", ha.mode === "read" && same(ha.result.member, six(hp, held)) && noNew(ha.result) && !JSON.stringify(ha.result).includes("SUSPENDED") && hp.data?.member?.status === "SUSPENDED", { ai: ha.error ?? ha.result?.member, app: mem(hp) });
    // ผู้กระทำแบบ "ทำแทน" ที่ไม่ผ่าน runCrmTool: เรียก op ตรงด้วยสิทธิ์ของคนเดียวกัน ต่างกันแค่ช่องทาง
    const { CRM_OPS } = (await import("@/lib/modules/crm/api/registry" as string)) as { CRM_OPS: Any[] }; const { userActor } = (await import("@/lib/modules/crm/api/tools" as string)) as Any;
    const op = CRM_OPS.find((o) => o.id === "contacts.get"); const w = who.see!;
    const asVia = async (via: string) => (await op.handler({ actor: { ...userActor(T, SYS, { tenantId: T, systemId: SYS, userId: w.id, role: w.role, unitAccess: w.unitAccess, permissions: w.permissions }), via }, params: { id: C }, input: {} })).member;
    const [v1m, v2m, v3m] = [await asVia("assistant"), await asVia("mcp-auto"), await asVia("app")];
    chk("C13-S4.4", "op ตรง: via assistant / mcp-auto = หกช่องเดิม · via app = ครบ", same(keysOf(v1m), OLD_KEYS) && same(keysOf(v2m), OLD_KEYS) && v3m?.points === 1250 && v3m.status === "ACTIVE", { v1m, v2m, v3m });
  }

  // ════════════════════════════ 5 ผูกไว้แต่ไม่มีสมาชิกแล้ว · ไม่ผูก ════════════════════════════
  {
    for (const [label, m, systemId] of [["ถูกลบ", gone, null], ["ปิด", shut, MEM], ["รวมไปแล้ว", merged, MEM]] as [string, Any, string | null][]) {
      const r = await app("see", await mkContact(m.id));
      chk(`C13-S5.${label}`, `สมาชิก${label}: missing true · ช่องอื่น null · systemId ${systemId ? "ของระบบสมาชิก" : "null (ไม่เหลือแถวให้รู้)"}`, r.status === 200 && same(r.data.member, { customerId: m.id, systemId, ...NONE }), mem(r));
    }
    const br = await app("br", await mkContact(gone.id));
    chk("C13-S5.br", "พนักงานจำกัดสาขา × สมาชิกที่แถวถูกลบ (ไม่เหลืออะไรให้ตรวจสาขา): member null ไม่ใช่ missing · ไม่มีรหัสสมาชิกในคำตอบ", br.status === 200 && br.data.member === null && br.data.contact.memberCustomerId === null && !br.text.includes(gone.id), mem(br));
    const o = await app("owner", free);
    chk("C13-S5.4", "ผู้ติดต่อที่ไม่ผูกสมาชิก: member null แม้เป็นเจ้าของร้าน", o.status === 200 && o.data.member === null && o.data.contact.memberCustomerId === null, mem(o));
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("c13")).slice(0, 3).join(" ")}` : String(e));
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
    chk("C13-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native CRM C13 =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
