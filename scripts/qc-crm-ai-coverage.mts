// QC — AI-COVERAGE (20 ธ.ค.): เลขา (AI) + MCP ครอบคลุมคำสั่ง REST ของ CRM + op ใหม่ (ออกใบแจ้งหนี้จากดีล · ไปป์ไลน์/ขั้น · แก้กิจกรรม)
//
//   S1 ทะเบียน   — ทุก op ตัดสินแล้ว · ตาราง ledger ไม่ stale · รายการไม่เปิด (ส่งออก · ส่งหลายคน · ถอนพอร์ทัล · กุญแจรับเมล · ทีม/การมองเห็น · ตั้งค่ารวม) ไม่มีเครื่องมือ ·
//                  ถึงลูกค้า/เงิน = ยืนยันสองชั้น · op ใหม่ 7 ตัวอยู่ในทะเบียน (test id C6.0-S1..S7 — "C6.0" = AI-COVERAGE · รูปแบบที่ C1.10-S0.2 บังคับ)
//   S2 ไม่ลงมือเอง — เครื่องมือเขียนทุกตัว = ข้อเสนอ/ข้อผิดพลาด · AuditLog ไม่เพิ่ม
//   S3 ทางผู้ช่วย — ≥10 เครื่องมือ: เสนอ → ยืนยัน → มีผล (รวม op ใหม่) · อ่านทำทันที
//   S4 สิทธิ์     — พนักงานไม่มี crm.settings.manage เพิ่มขั้นไม่ได้ · ออกใบแจ้งหนี้ต้องมีสิทธิ์บัญชีด้วย · อ่านด้วยคีย์จัดการที่ไม่มี = ปฏิเสธ
//   S5 ข้ามร้าน   — id ของร้าน A จากร้าน B: อ่าน = ไม่พบ · ข้อเสนอกดแล้วไม่ผ่าน แถวไม่เปลี่ยน
//   S6 MCP        — เครื่องมือเขียนใหม่อยู่ในรายการ · เครื่องมืออ่าน CRM ไม่ยื่นให้คีย์ (อ่านด้วยสิทธิ์ของคนเท่านั้น — กติกาเดิม) · เขียน = ข้อเสนอ → เจ้าของกด → มีผล ·
//                  คีย์อ่านอย่างเดียวไม่เห็นเครื่องมือเขียน · ข้ามร้านไม่มีผล
//   S8 native C2a — เครื่องมือของคำสั่งใหม่ 8 ตัว: อ่านตามสิทธิ์ · การ์ดบอกค่าที่ตัดสินใจ · ยืนยันแล้วมีผล · danger 3 ตัวไม่มีเครื่องมือ
//   S7 REST       — op ใหม่ผ่าน /api/v1/crm (ในโปรเซส): ไปกลับ · สิทธิ์ · กันซ้ำ (Idempotency-Key + ใบแจ้งหนี้ใบเดียว) · audit
// ไม่พึ่ง seed: สร้างร้านทดสอบของตัวเองในฐาน QC ของเลนนี้แล้วลบทิ้งท้ายข้อสอบ · SHARK_AI_MOCK=1
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh bash /tmp/shark-acc-qc/audit1214/withenv.sh pnpm exec tsx scripts/qc-crm-ai-coverage.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
process.env.SHARK_AI_MOCK = "1";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;

type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: unknown, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${String(a).slice(0, 700)}`}`);
};
const J = (s: string): Any => { try { return JSON.parse(s); } catch { return { _raw: s }; } };
const TAG = `aicc${Date.now().toString(36)}`;
const tenants: string[] = [];
const users: string[] = [];
const purgeTenant = async (tenantId: string) => {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name);
  for (let pass = 0; pass < 12 && pending.length > 0; pass++) {
    const still: string[] = [];
    for (const t of pending) {
      try { await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tenantId); } catch { still.push(t); }
    }
    if (still.length === pending.length) break;
    pending = still;
  }
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
};

console.log(`\n═══ QC AI-COVERAGE · CRM (tag ${TAG}) ═══\n`);
try {
  const reg = (await import("@/lib/modules/crm/api/registry")) as Any;
  const ct = (await import("@/lib/modules/crm/api/tools")) as Any;
  const cov = (await import("@/lib/modules/crm/api/assistant-coverage")) as Any;
  const gen = (await import("./gen-module-ai-coverage.mts" as string)) as Any;
  const tools = (await import("@/lib/ai/tools")) as Any;
  const skills = (await import("@/lib/ai/skills")) as Any;
  const props = (await import("@/lib/ai/proposals")) as Any;
  const actorMod = (await import("@/lib/ai/actor")) as Any;
  const owner = (await import("@/lib/ai/conversation-owner")) as Any;
  const kt = (await import("@/lib/ai/kind-tables")) as Any;
  const { coverageStatusOf } = (await import("@/lib/api/assistant-coverage")) as Any;
  const OPS: Any[] = reg.CRM_OPS;
  const infos: Any[] = ct.crmToolInfos();
  const byName = new Map(infos.map((t) => [t.name, t]));
  const opById = new Map(OPS.map((o) => [o.id, o]));

  // ═══ S1 ═══
  const problems: string[] = await gen.moduleCoverageProblems("crm");
  const { readFileSync, existsSync } = await import("node:fs");
  const docOk = existsSync(gen.MODULE_COVERAGE_DOC.crm) && readFileSync(gen.MODULE_COVERAGE_DOC.crm, "utf8") === (await gen.renderModuleCoverage("crm"));
  const statuses = OPS.map((o) => coverageStatusOf(o, cov.CRM_COVERAGE));
  const nTool = statuses.filter((s: Any) => s.kind === "tool").length;
  const NEW_OPS = { "deals.invoice": "C6.0-S1", "pipelines.create": "C6.0-S2", "pipelines.update": "C6.0-S3", "stages.add": "C6.0-S4", "stages.update": "C6.0-S5", "stages.reorder": "C6.0-S6", "activities.update": "C6.0-S7" } as Record<string, string>;
  chk("AICC-S1.1", `ทุก op ของ CRM (${OPS.length}) ตัดสินแล้ว · tool มีบ้านในหมวดสกิลพอดี 1 ที่ · หมวดไม่เกินเพดาน · ตาราง ledger ตรง · มีเครื่องมือ ≥ 90 (เดิม 32 · danger ไม่เปิดตามกติกา C2.11) · op ใหม่ 7 ตัวพร้อม test id + tool`, problems.length === 0 && docOk && statuses.every((s: Any) => s.kind !== "undecided") && nTool >= 90 && Object.entries(NEW_OPS).every(([id, t]) => opById.get(id)?.test === t && !!opById.get(id)?.tool), "ครบ", `problems=${problems.slice(0, 5).join(" | ")} doc=${docOk} tools=${nTool}`);
  const MUST_STAY = ["contacts.export", "records.export", "reports.export.start", "emails.sendBulk", "sequences.bulkEnroll", "portal.revoke", "emails.inbound.rotate", "teams.create", "teams.members.set", "settings.set"];
  const notExposedIds = Object.keys(cov.CRM_COVERAGE.notExposed);
  const leaked = MUST_STAY.filter((id) => opById.get(id)?.tool || infos.some((t) => t.opId === id) || !notExposedIds.includes(id));
  const screenOnly = ["pipelines.archive", "stages.delete"].filter((id) => opById.has(id));
  chk("AICC-S1.2", `รายการไม่เปิด ${MUST_STAY.length} ตัวอยู่ในรายการพร้อมเหตุผลและไม่มีเครื่องมือ · ลบขั้น/เก็บไปป์ไลน์ไม่มี op (คงอยู่บนจอ) · ไม่มีเครื่องมือใดผูก op ที่ไม่เปิด`, leaked.length === 0 && screenOnly.length === 0 && infos.every((t) => !notExposedIds.includes(t.opId)), "ไม่เปิด", `leaked=${leaked.join(",")} screenOnly=${screenOnly.join(",")}`);
  const destr: string[] = ct.crmDestructiveKinds();
  const twoStep = ["commissions.approve", "emails.schedule", "portal.invite"];
  const dangerWithTool = OPS.filter((o) => o.kind === "danger" && o.tool).map((o) => o.id);
  chk("AICC-S1.3", "ยืนยันสองชั้น: ถึงลูกค้า (ตั้งเวลาอีเมล · เชิญพอร์ทัล) · เงิน (อนุมัติคอมมิชชัน) = DESTRUCTIVE_KINDS · ออกใบแจ้งหนี้/ไปป์ไลน์ = ชั้นเดียว · op danger ของ CRM ไม่มีเครื่องมือ (กติกา C2.11-X9.1)", dangerWithTool.length === 0 && twoStep.every((id) => destr.includes(ct.crmKindOf(id)) && kt.DESTRUCTIVE_KINDS.has(ct.crmKindOf(id))) && !destr.includes(ct.crmKindOf("deals.invoice")) && !destr.includes(ct.crmKindOf("stages.add")), "ตามกติกา", `${twoStep.filter((id) => !destr.includes(ct.crmKindOf(id))).join(",")} dangerWithTool=${dangerWithTool.join(",")}`);
  const fam = skills.SKILLS.filter((s: Any) => s.id === "crm" || s.id.startsWith("crm_"));
  chk("AICC-S1.4", "หมวด crm_* โหลดคู่ crm · assertSkillRegistryComplete ผ่าน · คำอธิบายอังกฤษล้วน", fam.length >= 5 && fam.filter((s: Any) => s.id !== "crm").every((s: Any) => (s.alsoLoads ?? []).includes("crm") && /^[\x20-\x7E]+$/.test(s.summary)) && (() => { try { skills.assertSkillRegistryComplete(); return true; } catch { return false; } })(), "ครบ", fam.map((s: Any) => s.id).join(","));

  // ═══ ร้านทดสอบ ═══
  const sysSvc = (await import("@/lib/modules/system/service")) as Any;
  const STAFF_DEFAULT = ["crm.contact.read", "crm.contact.create", "crm.contact.update", "crm.company.read", "crm.company.create", "crm.company.update", "crm.deal.read", "crm.deal.create", "crm.deal.update", "crm.deal.move", "crm.deal.lines", "crm.deal.quote", "crm.activity.read", "crm.activity.create", "crm.activity.complete", "crm.activity.delete", "crm.report.view"];
  const perms = (keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, true]));
  const mkUser = async (tid: string, sfx: string, role: string, p: Record<string, unknown>) => {
    const u = await P.user.create({ data: { email: `qc-${TAG}-${sfx}@qc.invalid`, name: `QC ${sfx}` } });
    users.push(u.id);
    const m = { role, unitAccess: ["*"], permissions: p };
    await P.membership.create({ data: { userId: u.id, tenantId: tid, ...m, acceptedAt: new Date() } });
    return { id: u.id as string, m, actor: actorMod.aiMemberActor(tid, u.id, m) };
  };
  const setCrm = (sysId: string, obj: Record<string, unknown>) =>
    P.$executeRawUnsafe(`UPDATE "AppSystem" SET "settings" = jsonb_set(CASE WHEN jsonb_typeof("settings") = 'object' THEN "settings" ELSE '{}'::jsonb END, '{crm}', (CASE WHEN jsonb_typeof("settings"->'crm') = 'object' THEN "settings"->'crm' ELSE '{}'::jsonb END) || $1::jsonb, true) WHERE "id" = $2`, JSON.stringify(obj), sysId);
  const STD = [{ name: "ใหม่", kind: "OPEN", probability: 10 }, { name: "เจรจา", kind: "OPEN", probability: 50 }, { name: "ชนะ", kind: "WON", probability: 100 }, { name: "แพ้", kind: "LOST", probability: 0 }];
  const mkShop = async (label: string) => {
    const tid = (await P.tenant.create({ data: { name: `${label} ${TAG}`, slug: `qc-${TAG}-${label.toLowerCase().replace(/[^a-z]/g, "")}-${Math.random().toString(36).slice(2, 6)}` } })).id as string;
    tenants.push(tid);
    const crm = (await sysSvc.createSystem(tid, "CRM", `CRM ${label}`)).id as string;
    await setCrm(crm, { uiVersion: 2 });
    const pipe = await P.crmPipeline.create({ data: { tenantId: tid, systemId: crm, name: `ขาย ${label}`, isDefault: true, stages: { create: STD.map((s, i) => ({ tenantId: tid, systemId: crm, sortOrder: i, ...s })) } }, include: { stages: true } });
    const st = [...pipe.stages].sort((a: Any, b: Any) => a.sortOrder - b.sortOrder);
    return { tid, crm, pipe: pipe.id as string, stages: st.map((s: Any) => s.id as string) };
  };
  const A = await mkShop("A");
  const B = await mkShop("B");
  const acc = (await sysSvc.createSystem(A.tid, "ACCOUNT", `บัญชี A ${TAG}`)).id as string;
  await P.accountSystemLink.create({ data: { tenantId: A.tid, systemId: acc, linkedKind: "CRM", linkedId: A.crm, enabled: true } });
  const ownerA = await mkUser(A.tid, "owner", "OWNER", {});
  const rep = await mkUser(A.tid, "rep", "STAFF", perms(STAFF_DEFAULT));
  const reader = await mkUser(A.tid, "reader", "STAFF", perms(["crm.contact.read", "crm.company.read", "crm.deal.read", "crm.activity.read"]));
  const ownerB = await mkUser(B.tid, "ownerb", "OWNER", {});
  const party = async (tid: string, name: string, kind: string) => (await P.party.create({ data: { tenantId: tid, name, kind } })).id as string;
  const company = (await P.crmCompany.create({ data: { tenantId: A.tid, systemId: A.crm, name: `บริษัทเอไอ ${TAG}`, partyId: await party(A.tid, `บริษัทเอไอ ${TAG}`, "COMPANY"), ownerUserId: ownerA.id } })).id as string;
  const mkContact = async (tid: string, sys: string, name: string, own: string) => (await P.crmContact.create({ data: { tenantId: tid, systemId: sys, name, firstName: name, partyId: await party(tid, name, "PERSON"), ownerUserId: own, email: `${TAG}-${Math.random().toString(36).slice(2, 6)}@example.com` } })).id as string;
  const contact = await mkContact(A.tid, A.crm, `คุณทดสอบ ${TAG}`, ownerA.id);
  const contact2 = await mkContact(A.tid, A.crm, `คุณสอง ${TAG}`, ownerA.id);
  const deal = (await P.crmDeal.create({ data: { tenantId: A.tid, systemId: A.crm, pipelineId: A.pipe, stageId: A.stages[2], contactId: contact, companyId: null, title: `ดีลออกใบแจ้งหนี้ ${TAG}`, valueSatang: 1_234_500, kind: "WON", ownerUserId: ownerA.id, collaboratorUserIds: [], closedAt: new Date() } })).id as string;
  const deal3 = async () => (await P.crmDeal.create({ data: { tenantId: A.tid, systemId: A.crm, pipelineId: A.pipe, stageId: A.stages[2], contactId: contact2, title: `ดีลของพนักงาน ${TAG}`, valueSatang: 300_000, kind: "WON", ownerUserId: rep.id, collaboratorUserIds: [], closedAt: new Date() } })).id as string;
  const deal2 = (await P.crmDeal.create({ data: { tenantId: A.tid, systemId: A.crm, pipelineId: A.pipe, stageId: A.stages[2], contactId: contact2, title: `ดีลสอง ${TAG}`, valueSatang: 500_000, kind: "WON", ownerUserId: ownerA.id, collaboratorUserIds: [], closedAt: new Date() } })).id as string;
  const mkAct = async (title: string, own: string) => (await P.crmActivity.create({ data: { tenantId: A.tid, systemId: A.crm, type: "TASK", title, contactId: contact, dueAt: new Date(Date.now() + 86_400_000), ownerUserId: own } })).id as string;
  const act1 = await mkAct(`งานแก้ ${TAG}`, ownerA.id);
  const act2 = await mkAct(`งานปิด ${TAG}`, ownerA.id);
  const act3 = await mkAct(`งานเลื่อน ${TAG}`, ownerA.id);
  const act4 = await mkAct(`งานลบ ${TAG}`, ownerA.id);
  const contactB = await mkContact(B.tid, B.crm, `คุณร้านบี ${TAG}`, ownerB.id);
  void contactB;

  const convOf = new Map<string, string>();
  const convFor = async (tid: string, actor: Any) => {
    const key = `${tid}:${actor.userId}`;
    if (!convOf.has(key)) {
      const id = owner.newConversationId({ tenantId: tid, actor });
      await P.aiConversation.create({ data: { id, tenantId: tid, title: `qc ${TAG}` } });
      convOf.set(key, id);
    }
    return convOf.get(key)!;
  };
  const run = async (tid: string, who: Any, name: string, args: Any) => J(await tools.runTool({ tenantId: tid, actor: who.actor, conversationId: await convFor(tid, who.actor) }, name, args));
  const read = async (tid: string, who: Any, name: string, args: Any) => J(await tools.runTool({ tenantId: tid, actor: who.actor }, name, args));
  const exec = (tid: string, who: Any, id: string, confirm2x = true) => props.executeProposal(who.m, { tenantId: tid }, id, { userId: who.id, confirm2x });
  const pc = async (name: string, args: Any, who = ownerA, tid = A.tid) => {
    const out = await run(tid, who, name, args);
    const pid = String(out.proposalId ?? "");
    const pend = pid ? (await P.aiProposal.findFirst({ where: { id: pid }, select: { status: true } }))?.status : null;
    const r = pid ? await exec(tid, who, pid) : { ok: false, note: JSON.stringify(out).slice(0, 300) };
    return { out, pid, pend, r };
  };
  const auditCount = () => P.auditLog.count({ where: { tenantId: A.tid } });

  // ═══ S2 ═══
  const dummyOf = (schema: Any, key: string): Any => {
    if (!schema || typeof schema !== "object") return "x";
    if (schema.enum) return schema.enum[0];
    if (schema.anyOf) return dummyOf(schema.anyOf.find((s: Any) => s.type !== "null") ?? schema.anyOf[0], key);
    switch (schema.type) {
      case "string": return key === "contactId" ? contact : key === "dealId" ? deal : key === "activityId" ? act1 : key === "stageId" ? A.stages[0] : key === "pipelineId" ? A.pipe : key === "companyId" ? company : schema.pattern || schema.format ? "2027-01-15" : `qc-${key}`.slice(0, Math.max(1, schema.maxLength ?? 40));
      case "integer": case "number": return Math.max(schema.minimum ?? 1, 1);
      case "boolean": return false;
      case "array": return Array.from({ length: schema.minItems ?? 0 }, () => dummyOf(schema.items, key));
      case "object": return Object.fromEntries((schema.required ?? []).map((k: string) => [k, dummyOf(schema.properties?.[k], k)]));
      default: return "x";
    }
  };
  const writeInfos = infos.filter((t) => t.write);
  const a0 = await auditCount();
  const s2: { name: string; mode: string }[] = [];
  const s2Props: string[] = [];
  for (const t of writeInfos) {
    const args = Object.fromEntries((t.parameters.required ?? []).map((k: string) => [k, dummyOf(t.parameters.properties[k], k)]));
    const out = await run(A.tid, ownerA, t.name, args);
    if (out.proposalId) s2Props.push(String(out.proposalId));
    s2.push({ name: t.name, mode: out.proposalId ? "propose" : out.error ? "error" : "other" });
  }
  const a1 = await auditCount();
  const pend2 = s2Props.length ? await P.aiProposal.count({ where: { id: { in: s2Props }, status: "PENDING" } }) : 0;
  chk("AICC-S2.1", `เครื่องมือเขียนทั้ง ${writeInfos.length} ตัวของ CRM: ไม่มีตัวไหนลงมือเอง (AuditLog ไม่เพิ่ม) · ผล = ข้อเสนอ PENDING หรือข้อผิดพลาดเท่านั้น`, a1 === a0 && s2.every((x) => x.mode !== "other") && pend2 === s2Props.length, "ไม่ลงมือ", `audit ${a0}→${a1} other=${s2.filter((x) => x.mode === "other").map((x) => x.name).join(",")}`);
  chk("AICC-S2.2", "≥ 80% ของเครื่องมือเขียนได้ข้อเสนอจริงจากอาร์กิวเมนต์ขั้นต่ำ", s2Props.length >= Math.ceil(writeInfos.length * 0.8), "≥80%", `${s2Props.length}/${writeInfos.length} errors=${s2.filter((x) => x.mode === "error").map((x) => x.name).join(",")}`, "MAJOR");
  if (s2Props.length) await P.aiProposal.deleteMany({ where: { id: { in: s2Props } } });

  // ═══ S3 ═══
  const e2e: { id: string; tool: string; ok: boolean; d: string }[] = [];
  const note = (id: string, tool: string, ok: boolean, d: Any) => e2e.push({ id, tool, ok, d: typeof d === "string" ? d : JSON.stringify(d).slice(0, 300) });
  const c1 = await pc("crm_update_contact", { contactId: contact, jobTitle: `ผู้จัดการ ${TAG}` });
  note("1", "crm_update_contact", c1.pend === "PENDING" && c1.r.ok && (await P.crmContact.findFirst({ where: { id: contact }, select: { jobTitle: true } }))?.jobTitle === `ผู้จัดการ ${TAG}`, c1.r);
  const c2 = await pc("crm_set_lead_status", { contactId: contact, leadStatus: "QUALIFIED" });
  note("2", "crm_set_lead_status", c2.r.ok && (await P.crmContact.findFirst({ where: { id: contact }, select: { leadStatus: true } }))?.leadStatus === "QUALIFIED", c2.r);
  const c3 = await pc("crm_set_contact_tags", { contactId: contact, add: ["vip-aic"] });
  note("3", "crm_set_contact_tags", c3.r.ok && JSON.stringify((await P.crmContact.findFirst({ where: { id: contact }, select: { tags: true } }))?.tags ?? []).includes("vip-aic"), c3.r);
  const c4 = await pc("crm_company_add_contact", { companyId: company, contactId: contact2 });
  note("4", "crm_company_add_contact", c4.r.ok && (await P.crmCompanyContact.count({ where: { companyId: company, contactId: contact2 } })) === 1, c4.r);
  const c5 = await pc("crm_update_company", { companyId: company, industry: "TOURISM" }).catch(async () => pc("crm_update_company", { companyId: company, name: `บริษัทเอไอ แก้ ${TAG}` }));
  const co = await P.crmCompany.findFirst({ where: { id: company }, select: { name: true, industry: true } });
  note("5", "crm_update_company", c5.r.ok, { r: c5.r, co });
  const c6 = await pc("crm_update_activity", { activityId: act1, title: `งานแก้แล้ว ${TAG}`, body: "รายละเอียดใหม่" });
  const a6 = await P.crmActivity.findFirst({ where: { id: act1 }, select: { title: true, body: true } });
  note("6", "crm_update_activity (op ใหม่)", c6.r.ok && a6?.title === `งานแก้แล้ว ${TAG}` && a6?.body === "รายละเอียดใหม่", { r: c6.r, a6 });
  const c7 = await pc("crm_complete_activity", { activityId: act2 });
  note("7", "crm_complete_activity", c7.r.ok && !!(await P.crmActivity.findFirst({ where: { id: act2 }, select: { doneAt: true } }))?.doneAt, c7.r);
  const newDue = new Date(Date.now() + 3 * 86_400_000).toISOString();
  const c8 = await pc("crm_reschedule_activity", { activityId: act3, dueAt: newDue });
  const due8 = (await P.crmActivity.findFirst({ where: { id: act3 }, select: { dueAt: true } }))?.dueAt;
  note("8", "crm_reschedule_activity", c8.r.ok && !!due8 && Math.abs(new Date(due8).getTime() - new Date(newDue).getTime()) < 60_000, { r: c8.r, due8 });
  const pName = `ไปป์ไลน์ใหม่ ${TAG}`;
  const c9 = await pc("crm_create_pipeline", { name: pName, stages: [{ name: "ติดต่อแรก", probability: 10 }, { name: "นัดดูงาน", probability: 40 }] });
  const pipe9 = await P.crmPipeline.findFirst({ where: { tenantId: A.tid, name: pName }, include: { stages: true } });
  note("9", "crm_create_pipeline (op ใหม่)", c9.r.ok && !!pipe9 && pipe9.stages.length >= 2, { r: c9.r, n: pipe9?.stages.length });
  const c10 = await pc("crm_add_stage", { pipelineId: A.pipe, name: `นัดดูงาน ${TAG}`, probability: 30 });
  const stage10 = await P.crmStage.findFirst({ where: { pipelineId: A.pipe, name: `นัดดูงาน ${TAG}` }, select: { id: true, probability: true } });
  note("10", "crm_add_stage (op ใหม่)", c10.r.ok && stage10?.probability === 30, { r: c10.r, stage10 });
  const c11 = stage10 ? await pc("crm_update_stage", { stageId: stage10.id, name: `นัดดูงานหน้างาน ${TAG}`, probability: 35 }) : null;
  const st11 = stage10 ? await P.crmStage.findFirst({ where: { id: stage10.id }, select: { name: true, probability: true } }) : null;
  note("11", "crm_update_stage (op ใหม่)", !!c11?.r.ok && st11?.probability === 35 && st11?.name === `นัดดูงานหน้างาน ${TAG}`, { r: c11?.r, st11 });
  const order = await P.crmStage.findMany({ where: { pipelineId: A.pipe }, orderBy: { sortOrder: "asc" }, select: { id: true, kind: true } });
  const openIds = order.filter((s: Any) => s.kind === "OPEN").map((s: Any) => s.id);
  const tailIds = order.filter((s: Any) => s.kind !== "OPEN").map((s: Any) => s.id);
  const want = [...[...openIds].reverse(), ...tailIds];
  const c12 = await pc("crm_reorder_stages", { pipelineId: A.pipe, stageIds: want });
  const order2 = (await P.crmStage.findMany({ where: { pipelineId: A.pipe }, orderBy: { sortOrder: "asc" }, select: { id: true } })).map((s: Any) => s.id);
  note("12", "crm_reorder_stages (op ใหม่)", c12.r.ok && JSON.stringify(order2.slice(0, openIds.length)) === JSON.stringify([...openIds].reverse()), { r: c12.r, order2, want });
  const c13 = pipe9 ? await pc("crm_update_pipeline", { pipelineId: pipe9.id, name: `${pName} แก้` }) : null;
  note("13", "crm_update_pipeline (op ใหม่)", !!c13?.r.ok && (await P.crmPipeline.findFirst({ where: { id: pipe9?.id }, select: { name: true } }))?.name === `${pName} แก้`, c13?.r ?? "no pipe");
  const c14 = await pc("crm_issue_invoice", { dealId: deal });
  const d14 = await P.crmDeal.findFirst({ where: { id: deal }, select: { invoiceDocId: true } });
  const doc14 = d14?.invoiceDocId ? await P.accountDocument.findFirst({ where: { id: d14.invoiceDocId }, select: { docType: true, systemId: true } }).catch(() => null) : null;
  const c14b = await pc("crm_issue_invoice", { dealId: deal });
  const invCount = await P.accountDocument.count({ where: { tenantId: A.tid, docType: "INVOICE", refId: deal } }).catch(async () => P.accountDocument.count({ where: { tenantId: A.tid, docType: "INVOICE" } }));
  note("14", "crm_issue_invoice (op ใหม่ · ซ้ำ = ใบเดิม)", c14.r.ok && doc14?.docType === "INVOICE" && doc14?.systemId === acc && c14b.r.ok && invCount === 1, { r: c14.r, r2: c14b.r, doc14, invCount });
  const c15 = await pc("crm_save_email_template", { name: `แม่แบบ ${TAG}`, subject: "สวัสดี {{firstName}}", body: "ข้อความทดสอบ" });
  note("15", "crm_save_email_template", c15.r.ok, c15.r);
  // ข้อเสนอที่ส่งถึงลูกค้า = สองชั้น (ตั้งเวลาอีเมล) — กดชั้นเดียวไม่มีผล
  const out16 = await run(A.tid, ownerA, "crm_schedule_email", { contactId: contact, subject: `QC ${TAG}`, body: "ทดสอบ", scheduledAt: new Date(Date.now() + 7 * 86_400_000).toISOString() });
  const pid16 = String(out16.proposalId ?? "");
  const risk16 = (await P.aiProposal.findFirst({ where: { id: pid16 }, select: { risk: true } }))?.risk;
  const f16 = await exec(A.tid, ownerA, pid16, false);
  const st16 = (await P.aiProposal.findFirst({ where: { id: pid16 }, select: { status: true } }))?.status;
  note("16", "crm_schedule_email (สองชั้น · ชั้นแรกไม่มีผล)", risk16 === "DESTRUCTIVE" && f16.ok === false && f16.needsSecondConfirm === true && st16 === "PENDING", { risk16, f16, st16 });
  void act4;
  // อ่าน
  const rds: Record<string, Any> = {};
  for (const [n, a] of [["crm_pipelines", {}], ["crm_list_activities", {}], ["crm_list_deals", {}], ["crm_activity_get", { activityId: act1 }], ["crm_contact_duplicates", {}], ["crm_email_templates", {}], ["crm_objects", {}], ["crm_quotas", {}], ["crm_sequences", {}], ["crm_calendar", { from: new Date().toISOString().slice(0, 10), to: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10) }]] as [string, Any][]) rds[n] = await read(A.tid, ownerA, n, a);
  const rbad = Object.entries(rds).filter(([, v]) => v.error || v.proposalId);
  note("R", "อ่าน 10 ตัว (ไปป์ไลน์ · กิจกรรม · ดีล · กิจกรรมรายตัว · คนซ้ำ · แม่แบบ · วัตถุ · โควตา · ลำดับติดตาม · ปฏิทิน)", rbad.length === 0 && JSON.stringify(rds.crm_pipelines).includes(A.pipe), rbad.map(([k, v]) => `${k}:${JSON.stringify(v).slice(0, 120)}`).join(" | ") || "ok");
  for (const x of e2e) chk(`AICC-S3.${x.id}`, `ทางผู้ช่วย ${x.tool}: เสนอ → ยืนยัน → มีผลจริง`, x.ok, "มีผล", x.d);
  chk("AICC-S3.0", "ตัวอย่างทางผู้ช่วยผ่าน ≥ 10 เครื่องมือเขียน", e2e.filter((x) => x.ok && x.id !== "R").length >= 10, "≥10", String(e2e.filter((x) => x.ok).length));

  // ═══ S4 สิทธิ์ ═══
  const before41 = await P.crmStage.count({ where: { pipelineId: A.pipe } });
  const p41 = await run(A.tid, rep, "crm_add_stage", { pipelineId: A.pipe, name: `ห้ามเพิ่ม ${TAG}` });
  const e41 = p41.proposalId ? await exec(A.tid, rep, String(p41.proposalId)) : { ok: false, note: p41.error };
  chk("AICC-S4.1", "พนักงานขาย (ไม่มี crm.settings.manage) เสนอเพิ่มขั้นแล้วกดยืนยันไม่ผ่าน (หรือถูกปฏิเสธตั้งแต่เสนอ) · ไม่มีขั้นเกิด", e41.ok === false && (await P.crmStage.count({ where: { pipelineId: A.pipe } })) === before41, "ปฏิเสธ", JSON.stringify(e41));
  const dealRep = await deal3();
  const p42 = await run(A.tid, rep, "crm_issue_invoice", { dealId: dealRep });
  const e42 = p42.proposalId ? await exec(A.tid, rep, String(p42.proposalId)) : { ok: false, note: p42.error };
  const d42 = await P.crmDeal.findFirst({ where: { id: dealRep }, select: { invoiceDocId: true } });
  chk("AICC-S4.2", "ออกใบแจ้งหนี้จากดีล: พนักงานที่มี crm.deal.quote แต่ไม่มีสิทธิ์สร้างเอกสารบัญชี = ไม่ผ่าน (ด่านฝั่งบัญชี) · ไม่มีใบเกิด", e42.ok === false && !d42?.invoiceDocId && /บัญชี|account/.test(String(e42.note)), "ปฏิเสธ", `${JSON.stringify(e42)} inv=${d42?.invoiceDocId}`);
  const r43 = await read(A.tid, reader, "crm_quota_board", {});
  const r43b = await read(A.tid, reader, "crm_list_deals", {});
  chk("AICC-S4.3", "อ่านด้วยคีย์จัดการ: ผู้อ่านอย่างเดียวขอตารางโควตา (crm.quota.manage) = ปฏิเสธ · รายการดีลอ่านได้", !!r43.error && !r43b.error, "ตามสิทธิ์", `${JSON.stringify(r43).slice(0, 150)} | ${JSON.stringify(r43b).slice(0, 80)}`);
  const p44 = await run(A.tid, rep, "crm_update_activity", { activityId: act3, title: "ไม่ใช่เจ้าของ" });
  const e44 = p44.proposalId ? await exec(A.tid, rep, String(p44.proposalId)) : { ok: false, note: p44.error };
  chk("AICC-S4.4", "แก้กิจกรรมของคนอื่น (พนักงานไม่ใช่เจ้าของงาน) = ไม่ผ่าน (assertEditor เท่าหน้าจอ) · ชื่อเดิมคงอยู่", e44.ok === false && (await P.crmActivity.findFirst({ where: { id: act3 }, select: { title: true } }))?.title === `งานเลื่อน ${TAG}`, "ปฏิเสธ", JSON.stringify(e44));

  // ═══ S5 ข้ามร้าน ═══
  const x1 = await read(B.tid, ownerB, "crm_activity_get", { activityId: act1 });
  const x1b = await read(B.tid, ownerB, "crm_record_get", { objectKey: "x", recordId: "x" });
  chk("AICC-S5.1", "ร้าน B อ่านกิจกรรมของร้าน A ด้วย id = ไม่พบ", !!x1.error && !JSON.stringify(x1).includes(TAG), "ไม่พบ", `${JSON.stringify(x1).slice(0, 160)} ${JSON.stringify(x1b).slice(0, 60)}`);
  const stg = stage10?.id ?? A.stages[0];
  const before5 = await P.crmStage.findFirst({ where: { id: stg }, select: { name: true } });
  const x2 = await run(B.tid, ownerB, "crm_update_stage", { stageId: stg, name: "ร้านบีแก้" });
  const x2e = x2.proposalId ? await exec(B.tid, ownerB, String(x2.proposalId)) : { ok: false, note: x2.error };
  const x3 = await run(B.tid, ownerB, "crm_issue_invoice", { dealId: deal2 });
  const x3e = x3.proposalId ? await exec(B.tid, ownerB, String(x3.proposalId)) : { ok: false, note: x3.error };
  chk("AICC-S5.2", "ร้าน B เสนอแก้ขั้น/ออกใบแจ้งหนี้ด้วย id ของร้าน A → กดไม่ผ่าน · ขั้นและดีลร้าน A ไม่เปลี่ยน", x2e.ok === false && x3e.ok === false && (await P.crmStage.findFirst({ where: { id: stg }, select: { name: true } }))?.name === before5?.name && !(await P.crmDeal.findFirst({ where: { id: deal2 }, select: { invoiceDocId: true } }))?.invoiceDocId, "ไม่มีผล", `${JSON.stringify(x2e)} ${JSON.stringify(x3e)}`);

  // ═══ S6 MCP ═══
  const ak = (await import("@/lib/api-keys/service")) as Any;
  const scopesMod = (await import("@/lib/api-keys/scopes")) as Any;
  const rl = (await import("@/lib/core/rate-limit")) as Any;
  const route = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const bundle = (id: string) => scopesMod.expandBundles([id]) as string[];
  const mkKey = async (tid: string, name: string, scopes: string[], sys: string | null, createdById?: string) => {
    const k = await ak.createApiKey({ tenantId: tid }, name, { scopes, ...(sys ? { systemId: sys } : {}), ...(createdById ? { createdById } : {}) });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return k;
  };
  const kAdmin = await mkKey(A.tid, `QC AIC crm admin ${TAG}`, bundle("crm.admin"), A.crm);
  const kRead = await mkKey(A.tid, `QC AIC crm read ${TAG}`, bundle("crm.readonly"), A.crm);
  const kB = await mkKey(B.tid, `QC AIC crm B ${TAG}`, bundle("crm.admin"), B.crm);
  let rid = 0;
  const mcp = async (k: Any, method: string, params: Any = {}) => {
    rl.resetRateLimit?.(`apiv1:${k.id}`);
    const res: Response = await route.POST(new Request("http://qc.local/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method, params }) }));
    return { status: res.status, json: J(await res.text()) };
  };
  const names = async (k: Any) => ((await mcp(k, "tools/list")).json?.result?.tools ?? []).map((t: Any) => t.name as string);
  const adminN: string[] = await names(kAdmin);
  const readN: string[] = await names(kRead);
  const SAMPLE = ["crm_add_stage", "crm_update_stage", "crm_reorder_stages", "crm_create_pipeline", "crm_issue_invoice", "crm_update_activity", "crm_complete_activity", "crm_update_contact", "crm_set_quota", "crm_save_email_template"];
  const crmReads = infos.filter((t) => !t.write).map((t) => t.name);
  chk("AICC-S6.1", `MCP tools/list (คีย์ crm.admin): มีเครื่องมือเขียนตัวอย่าง ${SAMPLE.length} ตัว · ไม่มีเครื่องมืออ่านของ CRM (อ่านด้วยสิทธิ์ของคนเท่านั้น — กติกา DENY_KEY_CRM_READ เดิม)`, SAMPLE.every((n) => adminN.includes(n)) && crmReads.every((n) => !adminN.includes(n)), "ครบ", `missing=${SAMPLE.filter((n) => !adminN.includes(n)).join(",")} reads=${crmReads.filter((n) => adminN.includes(n)).join(",")}`);
  chk("AICC-S6.2", "คีย์ crm.readonly: ไม่เห็นเครื่องมือเขียนใหม่ (crm_add_stage · crm_issue_invoice · crm_update_contact)", !readN.includes("crm_add_stage") && !readN.includes("crm_issue_invoice") && !readN.includes("crm_update_contact"), "ไม่เห็น", readN.filter((n) => n.startsWith("crm_")).join(","));
  const mStage = `ขั้นจาก MCP ${TAG}`;
  const m1 = await mcp(kAdmin, "tools/call", { name: "crm_add_stage", arguments: { pipelineId: A.pipe, name: mStage, probability: 20 } });
  const mp = await P.aiProposal.findFirst({ where: { tenantId: A.tid, kind: ct.crmKindOf("stages.add"), status: "PENDING" }, orderBy: { createdAt: "desc" }, select: { id: true, status: true } });
  const beforeM = await P.crmStage.count({ where: { pipelineId: A.pipe, name: mStage } });
  const eM = mp ? await exec(A.tid, ownerA, mp.id) : { ok: false, note: "no proposal" };
  const afterM = await P.crmStage.count({ where: { pipelineId: A.pipe, name: mStage } });
  chk("AICC-S6.3", "MCP tools/call crm_add_stage = ข้อเสนอ PENDING (ยังไม่มีขั้น) → เจ้าของร้านกดยืนยัน → ขั้นเกิดจริง", m1.status === 200 && mp?.status === "PENDING" && beforeM === 0 && eM.ok && afterM === 1, "ข้อเสนอ→มีผล", `status=${m1.status} ${JSON.stringify(m1.json).slice(0, 200)} exec=${JSON.stringify(eM)}`);
  const m2 = await mcp(kRead, "tools/call", { name: "crm_add_stage", arguments: { pipelineId: A.pipe, name: "x" } });
  chk("AICC-S6.4", "คีย์ crm.readonly เรียก crm_add_stage ผ่าน MCP = ปฏิเสธ", m2.json?.result?.isError === true || typeof m2.json?.error?.code === "number", "ปฏิเสธ", JSON.stringify(m2.json).slice(0, 200));
  const actBefore = (await P.crmActivity.findFirst({ where: { id: act3 }, select: { title: true } }))?.title;
  await mcp(kB, "tools/call", { name: "crm_update_activity", arguments: { activityId: act3, title: "ร้านบีผ่าน MCP" } });
  const bp = await P.aiProposal.findFirst({ where: { tenantId: B.tid, kind: ct.crmKindOf("activities.update") }, orderBy: { createdAt: "desc" }, select: { id: true } });
  const eB = bp ? await exec(B.tid, ownerB, bp.id) : { ok: false, note: "no proposal" };
  chk("AICC-S6.5", "MCP ข้ามร้าน: คีย์ร้าน B เสนอแก้กิจกรรมของร้าน A → เจ้าของร้าน B กด = ไม่ผ่าน · กิจกรรมร้าน A ไม่เปลี่ยน", eB.ok === false && (await P.crmActivity.findFirst({ where: { id: act3 }, select: { title: true } }))?.title === actBefore, "ไม่มีผล", JSON.stringify(eB));
  chk("AICC-S6.6", "MCP ไม่มีเครื่องมือของรายการไม่เปิด (ส่งออก · ส่งหลายคน · ถอนพอร์ทัล · ทีม · ตั้งค่ารวม)", adminN.every((n) => { const t = byName.get(n); return !t || !notExposedIds.includes(t.opId); }) && !adminN.some((n) => /export|bulk|revoke|team_|crm_settings/.test(n)), "ไม่มี", adminN.filter((n) => /export|bulk|revoke|team|settings/.test(n)).join(","));

  // ═══ REVIEW-FIX S2: การ์ดยืนยันต้องแสดงค่าที่ตัดสินใจ ═══
  const sumOf = async (name: string, args: Any) => {
    const out = await run(A.tid, ownerA, name, args);
    const pid = String(out.proposalId ?? "");
    return pid ? String((await P.aiProposal.findFirst({ where: { id: pid }, select: { summary: true } }))?.summary ?? "") : `ERR:${JSON.stringify(out).slice(0, 120)}`;
  };
  const sOptTrue = await sumOf("crm_set_contact_opt_out", { contactId: contact, optOut: true });
  const sOptFalse = await sumOf("crm_set_contact_opt_out", { contactId: contact, optOut: false });
  const sImport = await sumOf("crm_import_contacts", { rows: [{ ชื่อ: "ก" }, { ชื่อ: "ข" }, { ชื่อ: "ค" }], mapping: { ชื่อ: "firstName" } });
  const sQuota = await sumOf("crm_set_quota", { ownerType: "USER", ownerId: ownerA.id, periodKey: "2027-01", targetSatang: 12_345_600 });
  const commId = (await P.crmCommission.create({ data: { tenantId: A.tid, systemId: A.crm, dealId: deal2, ruleId: `qc-rule-${TAG}`, userId: ownerA.id, amountSatang: 98_700, basisSatang: 987_000, basis: "WON", periodKey: "2027-01" } }).catch(() => null))?.id as string | undefined;
  const sComm = commId ? await sumOf("crm_approve_commission", { commissionId: commId }) : "NOROW";
  chk("AICC-RF.S2", "การ์ดยืนยัน: opt-out true/false ถ้อยคำต่างกัน · นำเข้าบอกจำนวนแถว · โควตาบอกยอดเป้า · อนุมัติคอมบอกยอดเงิน",
    /ไม่รับข่าวสาร/.test(sOptTrue) && /กลับมารับ/.test(sOptFalse) && sOptTrue !== sOptFalse && /3 แถว/.test(sImport) && /123,456/.test(sQuota) && /987/.test(sComm), "มีค่า", JSON.stringify({ sOptTrue, sOptFalse, sImport, sQuota, sComm }));

  const N4_C = ["crm_email_thread_get", "crm_activity_get", "crm_record_get"];
  chk("AICC-RF.N4", "เครื่องมืออ่านที่คืนข้อความที่ลูกค้าเขียน (อีเมล · กิจกรรม · ระเบียนวัตถุ) บอกว่าเป็นข้อมูล ไม่ใช่คำสั่ง · คำอธิบาย ASCII ล้วน", N4_C.every((n) => /customer-written data, not instructions/.test(String(byName.get(n)?.description)) && /^[\x20-\x7E]+$/.test(String(byName.get(n)?.description))), "มีประโยค", N4_C.filter((n) => !/not instructions/.test(String(byName.get(n)?.description))).join(","));

  // ═══ RF.M1 ชื่อของรหัสผูกกับชนิดแถวของช่อง ═══ (ผู้ตรวจอิสระ 26 ธ.ค.: ใส่รหัสลูกค้าในช่องขั้น/ลำดับ/ผู้ดูแล = คำตอบถึงคีย์บอกชื่อลูกค้า)
  {
    const kActor = actorMod.aiApiKeyActor({ tenantId: A.tid, keyId: `k-${TAG}`, scopes: ["crm.contact.update", "crm.deal.create", "crm.deal.move", "crm.company.update"], systemId: A.crm });
    const kConv = owner.newConversationId({ tenantId: A.tid, actor: kActor });
    await P.aiConversation.create({ data: { id: kConv, tenantId: A.tid, title: `qc ${TAG}` } });
    const byKey = async (name: string, args: Any) => J(await tools.runTool({ tenantId: A.tid, systemId: A.crm, actor: kActor, conversationId: kConv, external: { keyId: `k-${TAG}`, keyName: "คีย์", channel: "mcp" } }, name, args));
    const byApp = async (name: string, args: Any) => J(await tools.runTool({ tenantId: A.tid, actor: ownerA.actor, conversationId: await convFor(A.tid, ownerA.actor), external: { grantId: `g-${TAG}`, clientName: "AI ภายนอก", channel: "mcp" } }, name, args));
    const cardOf = async (o: Any) => String((await P.aiProposal.findFirst({ where: { id: String(o.proposalId ?? "") }, select: { summary: true } }))?.summary ?? "");
    const person = await mkContact(A.tid, A.crm, `คุณลับ ${TAG} 081 234 5678`, ownerA.id);
    const obj = await P.customObject.create({ data: { tenantId: A.tid, systemId: A.crm, key: "carsm1", label: "รถ", labelPlural: "รถ", titleFieldKey: "title" } });
    const record = (await P.customRecord.create({ data: { tenantId: A.tid, systemId: A.crm, objectId: obj.id, parentType: "NONE", title: `ทะเบียนลับ ${TAG}`, ownerUserId: ownerA.id } })).id as string;
    const seq = (await P.crmSequence.create({ data: { tenantId: A.tid, systemId: A.crm, name: `ลำดับจริง ${TAG}` } })).id as string;
    const rows: [string, string, string][] = [["contactId", person, "คุณลับ"], ["dealId", deal, "ดีลออกใบแจ้งหนี้"], ["companyId", company, "บริษัทเอไอ"], ["recordId", record, "ทะเบียนลับ"]];
    const leaks = (t: string) => [...rows.map((r) => r[2]), "5678"].some((x) => t.includes(x));
    /** บรรทัดของช่องขั้น/ลำดับ/ผู้ดูแล (ไม่ใช่บรรทัดของช่องที่ชี้แถวนั้นจริง) */
    const roleLines = (card: string) => card.split("\n").filter((l, i) => i === 0 || /^(ไปขั้น|ลำดับติดตาม|ผู้ดูแล): /.test(l)).join("\n");

    const bad: Any[] = [];
    for (const field of ["stageId", "sequenceId", "userId"]) {
      for (const [k, id] of rows) {
        const card = (await ct.summarizeCrmPayload(A.tid, [], { opId: "deals.create", input: { title: "ใหม่", [field]: id, [k]: id }, params: {}, systemId: A.crm })) as string;
        if (leaks(roleLines(card)) || !roleLines(card).includes('"ที่เลือก"')) bad.push({ field, k, card });
      }
    }
    chk("AICC-RF.M1a", "ตาราง 3 ช่อง (ขั้น · ลำดับ · ผู้ดูแล) × 4 ชนิดแถว (ลูกค้า ดีล บริษัท ระเบียน): บรรทัดหัวใช้คำกลาง ไม่มีชื่อของแถวชนิดอื่น", bad.length === 0, "ที่เลือก", JSON.stringify(bad));

    const calls: [string, Any][] = [
      ...rows.map(([k, id]): [string, Any] => ["crm_create_deal", { pipelineId: A.pipe, contactId: contact, title: "ใหม่", stageId: id, fields: { [k]: id } }]),
      ["crm_create_deal", { pipelineId: A.pipe, contactId: person, title: "ใหม่", stageId: person }],
      ["crm_move_deal", { dealId: deal, stageId: deal }],
      ["crm_assign", { contactId: person, userId: person }],
      ["crm_set_company_owner", { companyId: company, userId: company }],
    ];
    const told: Any[] = [];
    for (const [name, args] of calls) for (const [via, call] of [["key", byKey], ["oauth", byApp]] as const) {
      const o = await call(name, args);
      const card = await cardOf(o);
      if (!o.proposalId || leaks(JSON.stringify(o)) || leaks(roleLines(card))) told.push({ name, via, field: Object.keys(args), o, card });
    }
    chk("AICC-RF.M1b", `เครื่องมือจริง ${calls.length} รูปแบบ × คีย์ API และ AI ที่คนเชื่อม: คำตอบไม่มีชื่อลูกค้า/ดีล/บริษัท/ระเบียน หรือเลขท้ายเบอร์`, told.length === 0, "ไม่มีชื่อ", JSON.stringify(told));

    const good = [await byKey("crm_move_deal", { dealId: deal, stageId: A.stages[1] }), await byKey("crm_assign", { contactId: person, userId: rep.id })];
    const cards = await Promise.all(good.map(cardOf));
    const seqCard = (await ct.summarizeCrmPayload(A.tid, [], { opId: "deals.create", input: { title: "ใหม่", sequenceId: seq }, params: {}, systemId: A.crm })) as string;
    chk("AICC-RF.M1c", "ตัวเทียบ: รหัสขั้น/ผู้ดูแล/ลำดับจริง = การ์ดของคนบอกชื่อ และบอกว่าเป็นดีล/ลูกค้าตัวไหน", /ไปขั้น "เจรจา"/.test(cards[0]!) && cards[0]!.includes("ดีลออกใบแจ้งหนี้") && /ผู้ดูแล "QC rep"/.test(cards[1]!) && cards[1]!.includes("คุณลับ") && seqCard.includes(`"ลำดับจริง ${TAG}"`), "มีชื่อ", JSON.stringify({ cards, seqCard }));
    const unseen = [await ct.unseenCrmIds({ userId: ownerA.id, ...ownerA.m }, { stageId: person, contactId: person }, A.tid, A.crm), await ct.unseenCrmIds({ userId: ownerA.id, ...ownerA.m }, { stageId: A.stages[1], contactId: person }, A.tid, A.crm)];
    chk("AICC-RF.M1d", "แก้ใบ: รหัสลูกค้าในช่องขั้น = นับเป็นรหัสที่ไม่มีจริง · รหัสขั้นจริง = ผ่าน", unseen[0].includes(person) && unseen[1].length === 0, "ปฏิเสธ", JSON.stringify(unseen), "MAJOR");
  }

  // ═══ S7 REST ของ op ใหม่ ═══
  const crmFacade = (await import("@/lib/modules/crm")) as Any;
  const rest = async (k: Any, method: string, path: string, body?: Any, idem?: string) => {
    rl.resetRateLimit?.(`apiv1:${k.id}`);
    const res: Response = await crmFacade.crmApi.dispatch(method, new Request(`http://qc.local/api/v1/crm/${path}`, { method, headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json", ...(method !== "GET" ? { "idempotency-key": idem ?? `aic-${Math.random().toString(36).slice(2)}` } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), { path: path.split("/") });
    const j = J(await res.text());
    return { status: res.status, body: j?.data ?? j };
  };
  const kRest = await mkKey(A.tid, `QC AIC crm rest ${TAG}`, bundle("crm.admin"), A.crm, ownerA.id);
  // REVIEW-FIX S1: คีย์ CRM ล้วน (ไม่มี account.*) — สิทธิ์บัญชีตัดสินจาก Membership สดของ "ผู้ออกคีย์"
  const kRestAcc = kRest; // ผู้ออก = เจ้าของร้าน A (มี account.doc.create) · คีย์ crm.admin ล้วน
  const kNoIssuer = await mkKey(A.tid, `QC AIC crm no-issuer ${TAG}`, bundle("crm.admin"), A.crm);
  const kOutsider = await mkKey(A.tid, `QC AIC crm outsider-issuer ${TAG}`, bundle("crm.admin"), A.crm, ownerB.id);
  const staffA = await mkUser(A.tid, "staffnoacc", "STAFF", {});
  const kStaffIssuer = await mkKey(A.tid, `QC AIC crm staff-issuer ${TAG}`, bundle("crm.admin"), A.crm, staffA.id);
  const s71 = await rest(kRest, "POST", `pipelines/${A.pipe}/stages`, { name: `ขั้น REST ${TAG}`, probability: 15 });
  const s71id = s71.body?.stageId;
  const s72 = s71id ? await rest(kRest, "PATCH", `stages/${s71id}`, { probability: 25 }) : { status: 0, body: null };
  const s73 = await rest(kRest, "POST", "pipelines", { name: `ไปป์ไลน์ REST ${TAG}`, stages: [{ name: "เริ่ม" }] });
  const s74 = s73.body?.pipelineId ? await rest(kRest, "PATCH", `pipelines/${s73.body.pipelineId}`, { name: `ไปป์ไลน์ REST แก้ ${TAG}` }) : { status: 0, body: null };
  const allStages = (await P.crmStage.findMany({ where: { pipelineId: A.pipe }, orderBy: { sortOrder: "asc" }, select: { id: true } })).map((s: Any) => s.id);
  const s75 = await rest(kRest, "PUT", `pipelines/${A.pipe}/stage-order`, { stageIds: allStages });
  const s76 = await rest(kRest, "PATCH", `activities/${act1}`, { title: `แก้ผ่าน REST ${TAG}` });
  const audit7 = await P.auditLog.count({ where: { tenantId: A.tid, action: { in: ["crm.activity.update", "crm.stage.create", "crm.stage.update", "crm.pipeline.create", "crm.pipeline.update", "crm.stage.reorder"] } } }).catch(() => -1);
  const auditApi = await P.auditLog.count({ where: { tenantId: A.tid, actorType: "API_KEY" } });
  chk("AICC-S7.1", "REST ไปกลับ: POST /pipelines/{id}/stages · PATCH /stages/{id} · POST /pipelines · PATCH /pipelines/{id} · PUT /pipelines/{id}/stage-order · PATCH /activities/{id} = 200 และมีผล · มีแถว audit (ผู้กระทำ API_KEY)", s71.status === 200 && !!s71id && s72.status === 200 && (await P.crmStage.findFirst({ where: { id: s71id }, select: { probability: true } }))?.probability === 25 && s73.status === 200 && s74.status === 200 && s75.status === 200 && s76.status === 200 && auditApi > 0, "200", JSON.stringify({ s71: s71.status, s72: s72.status, s73: s73.status, s74: s74.status, s75: [s75.status, JSON.stringify(s75.body).slice(0, 100)], s76: [s76.status, JSON.stringify(s76.body).slice(0, 100)], audit7, auditApi }));
  const s77 = await rest(kNoIssuer, "POST", `deals/${deal2}/invoice`, {});
  const s77b = await rest(kOutsider, "POST", `deals/${deal2}/invoice`, {});
  const s77c = await rest(kStaffIssuer, "POST", `deals/${deal2}/invoice`, {});
  const s77d = await rest(kRest, "POST", `deals/${deal2}/invoice`, {});
  const noKeyHasAcc = ![kRest, kNoIssuer, kOutsider, kStaffIssuer].some((k: Any) => (k.scopes ?? []).some((x: string) => x.startsWith("account.")));
  const idem = `aic-inv-${TAG}`;
  // s77d (ผู้ออก = เจ้าของ) = ครั้งแรกที่ออกจริง ⇒ ใช้ผลนั้นเป็น s78 · ส่งซ้ำด้วยคีย์กันซ้ำของตัวเองต้องได้ใบเดิม
  const s78 = s77d;
  const s78b = await rest(kRestAcc, "POST", `deals/${deal2}/invoice`, {}, idem);
  const s78b2 = await rest(kRestAcc, "POST", `deals/${deal2}/invoice`, {}, idem);
  const s78c = await rest(kRestAcc, "POST", `deals/${deal2}/invoice`, {});
  const inv2 = await P.accountDocument.count({ where: { tenantId: A.tid, docType: "INVOICE" } });
  const auditInv = await P.auditLog.count({ where: { tenantId: A.tid, action: "crm.deal.invoice", targetId: deal2 } });
  chk("AICC-S7.2", "REST POST /deals/{id}/invoice (คีย์ CRM ล้วน ไม่มี account.*): คีย์ไม่ระบุผู้ออก / ผู้ออกไม่ได้อยู่ในร้าน / ผู้ออกเป็นพนักงานไม่มีสิทธิ์บัญชี = 403 · ผู้ออกเป็นเจ้าของร้าน = 200 created true · ส่งซ้ำ Idempotency-Key เดิม = ผลเดิม · ส่งใหม่ = created false ใบเดิม · ใบแจ้งหนี้ทั้งร้าน 2 ใบ (ดีลละใบ) · audit crm.deal.invoice 1 แถว", noKeyHasAcc && s77.status === 403 && /ผู้ออกคีย์/.test(JSON.stringify(s77.body)) && s77b.status === 403 && s77c.status === 403 && s78.status === 200 && s78.body?.created === true && s78b.status === 200 && s78b2.status === 200 && s78b.body?.documentId === s78.body?.documentId && s78b2.body?.documentId === s78b.body?.documentId && s78c.status === 200 && s78c.body?.created === false && s78c.body?.documentId === s78.body?.documentId && inv2 === 2 && auditInv === 1, "ตามสัญญา", JSON.stringify({ s77: [s77.status, JSON.stringify(s77.body).slice(0, 120)], s77b: s77b.status, s77c: s77c.status, s78: [s78.status, s78.body], s78b: s78b.body, s78c: s78c.body, inv2, auditInv }));
  const kReadRest = await mkKey(A.tid, `QC AIC crm ro rest ${TAG}`, bundle("crm.readonly"), A.crm, ownerA.id);
  const s79 = await rest(kReadRest, "POST", `pipelines/${A.pipe}/stages`, { name: "ห้าม" });
  const s79b = await rest(kB, "PATCH", `stages/${s71id ?? "x"}`, { name: "ร้านบี" });
  chk("AICC-S7.3", "REST สิทธิ์: คีย์อ่านอย่างเดียวเพิ่มขั้น = 403 · คีย์ร้าน B แก้ขั้นของร้าน A = 404", s79.status === 403 && s79b.status === 404, "403/404", `${s79.status} ${s79b.status}`);
  // ═══ S8 native C2a — เครื่องมือของคำสั่งใหม่ 8 ตัว (ลงทะเบียนตอนรวมกับ session ฐาน) ═══
  {
    const NEW = { "deals.lostReasons.list": "crm_lost_reasons", "deals.stageFields.list": "crm_stage_fields", "deals.owners.list": "crm_owners", "activities.calls.prompt": "crm_call_options", "activities.calls.log": "crm_log_call", "deals.pipeline.set": "crm_set_deal_pipeline", "contacts.consents.set": "crm_set_contact_consent", "companies.setParent": "crm_set_company_parent" } as Record<string, string>;
    const { tierOf } = (await import("@/lib/api/risk")) as Any;
    const DANGER = ["deals.reopen", "contacts.restore", "companies.restore"];
    chk("AICC-S8.1", "คำสั่งใหม่ 8 ตัวมีเครื่องมือตามชื่อที่ตกลง · อ่าน = ทำทันที เขียน = ข้อเสนอ · danger 3 ตัว = ชั้น 4 และไม่มีเครื่องมือ", Object.entries(NEW).every(([id, n]) => byName.get(n)?.opId === id && byName.get(n)?.write === (opById.get(id)?.kind !== "read") && !!opById.get(id)?.risk) && DANGER.every((id) => tierOf(opById.get(id)) === 4 && !opById.get(id)?.tool), "ครบ", Object.entries(NEW).filter(([id, n]) => byName.get(n)?.opId !== id).map(([id]) => id).join());
    const own = await read(A.tid, ownerA, "crm_owners", {});
    const opt = await read(A.tid, rep, "crm_call_options", { contactId: (await mkContact(A.tid, A.crm, `คุณของพนักงาน ${TAG}`, rep.id)) });
    const hidden = await read(A.tid, rep, "crm_call_options", { contactId: contactB });
    const noKey = await read(A.tid, reader, "crm_call_options", { contactId: contact });
    const [lr, sf] = [await read(A.tid, ownerA, "crm_lost_reasons", {}), await read(A.tid, ownerA, "crm_stage_fields", {})];
    chk("AICC-S8.2", "อ่าน 4 ตัวตอบทันที · รายชื่อผู้ดูแลไม่มีอีเมล · ลูกค้าร้านอื่น = ไม่พบ · คนที่ไม่มีสิทธิ์บันทึกกิจกรรม = ปฏิเสธ", Array.isArray(own.items) && own.items.length >= 1 && !JSON.stringify(own).includes("@") && Array.isArray(opt.outcomes) && opt.outcomes.length > 0 && !!hidden.error && !!noKey.error && Array.isArray(lr.items) && Array.isArray(sf.items), "ตามสิทธิ์", JSON.stringify({ own, opt, hidden, noKey, lr, sf }));
    const call = await pc("crm_log_call", { contactId: contact, direction: "OUT", outcome: opt.outcomes?.[0], durationSec: 65, body: `คุยเรื่องราคา ${TAG}`, nextTask: { title: `โทรกลับ ${TAG}`, dueAt: "2027-01-15T10:00:00+07:00" } });
    const act8 = await P.crmActivity.findFirst({ where: { tenantId: A.tid, type: "CALL", contactId: contact, body: `คุยเรื่องราคา ${TAG}` }, select: { ownerUserId: true, durationSec: true } });
    const sum = async (pid: string) => String((await P.aiProposal.findFirst({ where: { id: pid }, select: { summary: true } }))?.summary ?? "");
    const callSum = await sum(call.pid);
    chk("AICC-S8.3", "บันทึกสาย: รอยืนยันก่อน · การ์ดบอกทิศทาง ผล ระยะเวลา โน้ต งานถัดไป · ยืนยันแล้วมีแถว", call.pend === "PENDING" && call.r.ok && act8?.ownerUserId === ownerA.id && act8?.durationSec === 65 && ["สายออก", opt.outcomes?.[0], "65", `คุยเรื่องราคา ${TAG}`, `โทรกลับ ${TAG}`, "2570"].every((x) => callSum.includes(String(x))), "มีผล", JSON.stringify({ r: call.r, act8, callSum }));
    const con = await run(A.tid, ownerA, "crm_set_contact_consent", { contactId: contact, channel: "EMAIL", granted: false });
    const conSum = await sum(String(con.proposalId ?? ""));
    const once = await Promise.resolve(exec(A.tid, ownerA, String(con.proposalId), false)).catch((e: Any) => ({ ok: false, note: String(e) }));
    const n0 = await P.crmContactConsent.count({ where: { tenantId: A.tid, contactId: contact } });
    const twice = await exec(A.tid, ownerA, String(con.proposalId));
    const rowC = await P.crmContactConsent.findFirst({ where: { tenantId: A.tid, contactId: contact, channel: "EMAIL" }, orderBy: { createdAt: "desc" } });
    chk("AICC-S8.4", "ความยินยอม: การ์ดบอกช่องทาง + ถอน/ให้ · ยืนยันชั้นเดียวไม่มีผล · ครบสองชั้นจึงบันทึก ที่มา = API (มติ 26 ธ.ค. ข้อ 16 · เดิม STAFF)", conSum.includes("EMAIL") && conSum.includes("ถอน") && !once.ok && n0 === 0 && twice.ok && rowC?.granted === false && rowC?.source === "API", "มีผล", JSON.stringify({ conSum, once, n0, twice, rowC }));
    const p2 = await P.crmPipeline.create({ data: { tenantId: A.tid, systemId: A.crm, name: `สายสอง ${TAG}`, stages: { create: STD.map((x, i) => ({ tenantId: A.tid, systemId: A.crm, sortOrder: i, ...x })) } } });
    const dOpen = (await P.crmDeal.create({ data: { tenantId: A.tid, systemId: A.crm, pipelineId: A.pipe, stageId: A.stages[0], contactId: contact, title: `ดีลย้ายสาย ${TAG}`, valueSatang: 100_000, kind: "OPEN", ownerUserId: rep.id, collaboratorUserIds: [] } })).id as string;
    const prop = await run(A.tid, rep, "crm_set_deal_pipeline", { dealId: dOpen, pipelineId: p2.id });
    const byRep = await Promise.resolve(exec(A.tid, rep, String(prop.proposalId))).catch((e: Any) => ({ ok: false, note: String(e) }));
    const still = (await P.crmDeal.findFirst({ where: { id: dOpen }, select: { pipelineId: true } }))?.pipelineId === A.pipe;
    const mv = await pc("crm_set_deal_pipeline", { dealId: dOpen, pipelineId: p2.id });
    const co2 = (await P.crmCompany.create({ data: { tenantId: A.tid, systemId: A.crm, name: `บริษัทแม่ ${TAG}`, partyId: await party(A.tid, `บริษัทแม่ ${TAG}`, "COMPANY"), ownerUserId: ownerA.id } })).id as string;
    const par = await pc("crm_set_company_parent", { companyId: company, parentCompanyId: co2 });
    chk("AICC-S8.5", "ย้ายสายงาน: พนักงานที่ไม่มีสิทธิ์เสนอไม่ได้ แถวไม่เปลี่ยน · เจ้าของได้ · ตั้งบริษัทแม่มีผล", !!prop.error && !prop.proposalId && !byRep.ok && still && mv.r.ok && (await P.crmDeal.findFirst({ where: { id: dOpen }, select: { pipelineId: true } }))?.pipelineId === p2.id && par.r.ok && (await P.crmCompany.findFirst({ where: { id: company }, select: { parentCompanyId: true } }))?.parentCompanyId === co2, "มีผล", JSON.stringify({ byRep, still, mv: mv.r, par: par.r }));
    // S1/S2 (ผู้ตรวจอิสระ) ▸ การ์ดบอกว่าเป็นใคร · ผู้เสนอมองไม่เห็นเป้าหมาย = ไม่พบ ไม่มีใบค้าง
    const NONE = "cqcdoesnotexist000000000";
    const pendingOf = () => P.aiProposal.count({ where: { tenantId: A.tid, status: "PENDING" } });
    const p0 = await pendingOf();
    const seen = await read(A.tid, rep, "crm_contact_360", { contactId: contact });
    const ask = (id: string, who = rep) => run(A.tid, who, "crm_set_contact_consent", { contactId: id, channel: "EMAIL", granted: true });
    const miss = [await ask(contact), await ask(NONE), await ask(contactB), await ask(contactB, ownerA)];
    chk("AICC-S8.6", "ความยินยอม: ลูกค้าในร้านที่พนักงานมองไม่เห็น · รหัสไม่มีจริง · ลูกค้าร้านอื่น = ไม่พบ ข้อความเดียวกัน ไม่มีใบค้าง · ตัวเทียบ: พนักงานเปิดลูกค้าคนนั้นไม่ได้จริง", !!seen.error && miss.every((r) => !!r.error && !r.proposalId && r.error === miss[1]!.error) && /ไม่พบ/.test(String(miss[1]!.error)) && (await pendingOf()) === p0, "ไม่พบ", JSON.stringify({ seen: !!seen.error, miss }));
    const NAME = `คุณการ์ด ${TAG}`;
    const cName = await mkContact(A.tid, A.crm, `${NAME} 081 234 5678`, rep.id);
    const mail = (await P.crmContact.findFirst({ where: { id: cName }, select: { email: true } }))?.email as string;
    const ok6 = await ask(cName);
    const card = await sum(String(ok6.proposalId ?? ""));
    const done6 = ok6.proposalId ? await exec(A.tid, rep, String(ok6.proposalId)) : { ok: false };
    const note6 = JSON.stringify([done6, (await P.aiProposal.findFirst({ where: { id: String(ok6.proposalId ?? "") } }))?.resultNote ?? ""]);
    chk("AICC-S8.7", "การ์ดความยินยอมมีชื่อลูกค้า ไม่มีเบอร์/อีเมล/รหัสดิบ · ข้อความหลังทำสำเร็จมีชื่อ", card.includes(NAME) && !/081 ?234|5678 \d/.test(card) && !card.includes(mail) && !card.includes(cName) && done6.ok && note6.includes(NAME), "มีชื่อ", JSON.stringify({ card, note6 }));
    const asKey = (id: string) => ct.runCrmTool({ tenantId: A.tid, systemId: A.crm, userId: null, role: "STAFF", unitAccess: ["*"], permissions: { "crm.contact.update": true } }, "crm_set_contact_consent", { contactId: id, channel: "EMAIL", granted: true }) as Promise<Any>;
    // ORACLE-EDIT (รวมกับซ่อน AI): ช่อง `reply` กลายเป็น `publicHead` ของสัญญา H2-R3b (คำตอบถึง AI ภายนอกทุกราย ไม่ใช่เฉพาะคีย์)
    const [k1, k2, k3] = [await asKey(cName), await asKey(NONE), await asKey(contactB)];
    chk("AICC-S8.8", "คีย์ API (ไม่รู้ว่าใครถาม): การ์ดของคนอนุมัติมีชื่อ แต่คำตอบถึงคีย์ไม่มีชื่อ · ไม่มีจริง/ร้านอื่น = ไม่พบ", k1.mode === "propose" && k1.summary.includes(NAME) && typeof k1.publicHead === "string" && k1.publicHead.length > 5 && !k1.publicHead.includes(NAME) && k2.mode === "error" && k3.mode === "error" && k2.error === k3.error, "ตามนี้", JSON.stringify([k1, k2, k3]));
    const hiddenDeal = deal2;
    const coHidden = company;
    const blind = [
      // พนักงานปกติถูกกันตั้งแต่สิทธิ์ (S8.5) — คนนี้มีคีย์ย้ายสายงาน แต่มองไม่เห็นดีล
      await ct.runCrmTool({ tenantId: A.tid, systemId: A.crm, userId: rep.id, role: "STAFF", unitAccess: ["*"], permissions: { ...rep.m.permissions, "crm.deal.reassign": true } }, "crm_set_deal_pipeline", { dealId: hiddenDeal, pipelineId: p2.id }) as Any,
      await run(A.tid, rep, "crm_log_call", { contactId: contact, direction: "OUT", outcome: opt.outcomes?.[0] }),
      await run(A.tid, rep, "crm_log_call", { contactId: cName, dealId: hiddenDeal, direction: "OUT", outcome: opt.outcomes?.[0] }),
      await run(A.tid, rep, "crm_set_company_parent", { companyId: coHidden, parentCompanyId: null }),
      await run(A.tid, ownerA, "crm_set_deal_pipeline", { dealId: dOpen, pipelineId: B.pipe }),
      await run(A.tid, ownerA, "crm_set_company_parent", { companyId: company, parentCompanyId: NONE }),
    ];
    const cards = [mv.pid, call.pid, par.pid].map((x) => String(x));
    const [cMv, cCall, cPar] = [await sum(cards[0]!), await sum(cards[1]!), await sum(cards[2]!)];
    chk("AICC-S8.9", "ย้ายสายงาน · บันทึกสาย · บริษัทแม่: เป้าหมายที่มองไม่เห็น/ร้านอื่น = ไม่พบ · การ์ดมีชื่อดีล+สายงาน ชื่อลูกค้า ชื่อบริษัททั้งสอง", blind.every((r) => !r.proposalId && /ไม่พบ/.test(String(r.error))) && cMv.includes(`ดีลย้ายสาย ${TAG}`) && cMv.includes(`สายสอง ${TAG}`) && cCall.includes("คุณทดสอบ") && cPar.includes("บริษัทเอไอ") && cPar.includes(`บริษัทแม่ ${TAG}`), "มีชื่อ", JSON.stringify({ blind, cMv, cCall, cPar }));
    // รวมกับซ่อน AI (H2-R3b): AI ภายนอกที่ "คน" เชื่อมไว้ — คนนั้นมองเห็นเป้าหมาย แต่คำตอบถึง AI ไม่มีชื่อแถว · การ์ดของคนมี
    const outside = async (name: string, args: Any, who = ownerA) => J(await tools.runTool({ tenantId: A.tid, actor: who.actor, conversationId: await convFor(A.tid, who.actor), external: { grantId: `g-${TAG}`, clientName: "AI ภายนอก", channel: "mcp" } }, name, args));
    const ext: [Any, string[]][] = [
      [await outside("crm_set_contact_consent", { contactId: cName, channel: "LINE", granted: true }, rep), [NAME]],
      [await outside("crm_log_call", { contactId: contact, dealId: dOpen, companyId: company, direction: "IN", outcome: opt.outcomes?.[0] }), ["คุณทดสอบ", `ดีลย้ายสาย ${TAG}`, "บริษัทเอไอ"]],
      [await outside("crm_set_deal_pipeline", { dealId: dOpen, pipelineId: A.pipe }), [`ดีลย้ายสาย ${TAG}`, "ขาย A"]],
      [await outside("crm_set_company_parent", { companyId: company, parentCompanyId: null }), ["บริษัทเอไอ"]],
    ];
    const extCards = await Promise.all(ext.map(([o]) => sum(String(o.proposalId ?? ""))));
    chk("AICC-S8.10", "AI ภายนอกที่คนเชื่อม: คำตอบของเครื่องมือเขียนใหม่ทั้ง 4 ไม่มีชื่อลูกค้า/ดีล/บริษัท/สายงาน · การ์ดของคนมีครบ ไม่มีรหัสดิบ/(ล้างค่า)", ext.every(([o, names], i) => !!o.proposalId && String(o.summary).length > 5 && names.every((n) => !JSON.stringify(o).includes(n) && extCards[i]!.includes(n)) && !/ไม่พบในร้าน|รหัสลงท้าย|ล้างค่า/.test(extCards[i]!)), "ตามนี้", JSON.stringify({ ext, extCards }));
    // แก้ใบก่อนอนุมัติ: ทุกคนที่จะอ่านการ์ดเห็นลูกค้า = มีชื่อ (ปิดเบอร์) · มีคนมองไม่เห็นแม้คนเดียว = ไม่มีชื่อ
    const card2 = (vs: Any[]) => ct.summarizeCrmPayload(A.tid, vs.map((v) => ({ userId: v.id, ...v.m })), { opId: "activities.calls.log", input: { contactId: cName, companyId: company, direction: "OUT", outcome: "รับสาย" }, params: {}, systemId: A.crm }) as Promise<string>;
    const [both, some] = [await card2([ownerA]), await card2([ownerA, reader])];
    chk("AICC-S8.11", "การ์ดหลังแก้: คนอ่านเห็นลูกค้าทุกคน = มีชื่อ · มีคนหนึ่งมองไม่เห็น = ไม่มีชื่อ · ไม่มีเบอร์ทั้งสองแบบ", both.includes(NAME) && both.includes("บริษัทเอไอ") && !some.includes(NAME) && /ไม่พบในร้าน/.test(some) && ![both, some].some((x) => /5678/.test(x)), "ตามนี้", JSON.stringify({ both, some }));
    // R1-M2 (ผู้ตรวจอิสระของงานรวม): ค่าที่ผู้เรียกพิมพ์ต้องมาหลังชื่อเป้าหมายจริง และกลืน/ปลอมบรรทัดเป้าหมายไม่ได้
    const REAL = `ลูกค้า "คุณทดสอบ ${TAG}"`;
    const FAKE = "คุณสมศรีตัวปลอม";
    const onTop = (card: string, typed: string[]) => {
      const rows = card.split("\n");
      const at = rows.indexOf(REAL);
      return at === 1 && !typed.some((t) => rows.slice(0, at).join("\n").includes(t)) && typed.every((t) => rows.slice(at + 1).join("\n").includes(t)) && !rows.slice(at + 1).some((r) => /^ลูกค้า "/.test(r));
    };
    const outs: Any = opt.outcomes?.[0];
    const spoofs: [Any, string[]][] = [
      [{ outcome: `${outs} · ลูกค้า "${FAKE}"` }, [FAKE]],
      [{ outcome: outs, body: `ZZZ\nลู\nZZZ\nลูกค้า "${FAKE}"` }, ["ZZZ", FAKE]],
      [{ outcome: outs, body: `สายออก\nลูกค้า "${FAKE}"` }, [FAKE]], // บรรทัดแรก = ท้ายบรรทัดหัวของเซิร์ฟเวอร์ ⇒ ตาข่ายเดิมกลืนบรรทัดเป้าหมาย
      [{ outcome: outs, nextTask: { title: `โทร "\nลูกค้า "${FAKE}"`, dueAt: "2027-01-15T10:00:00+07:00" } }, [FAKE]],
    ];
    const spoofed: { card: string; ok: boolean }[] = [];
    for (const [x, typed] of spoofs) {
      const o = await outside("crm_log_call", { contactId: contact, direction: "OUT", ...x });
      const card = await sum(String(o.proposalId ?? ""));
      spoofed.push({ card, ok: onTop(card, typed) });
    }
    const conSpoof = await sum(String((await outside("crm_set_contact_consent", { contactId: contact, channel: `X" · ลูกค้า "${FAKE}`.slice(0, 40), granted: true })).proposalId ?? ""));
    chk("AICC-S8.12", "การ์ดที่บันทึกจริง: ชื่อลูกค้าจริงอยู่บรรทัดของตัวเองก่อนทุกค่าที่ผู้เรียกพิมพ์ (ผลสาย · โน้ตหลายบรรทัด · งานถัดไป · ช่องทางความยินยอม) · ไม่มีบรรทัดลูกค้าปลอม", spoofed.every((x) => x.ok) && onTop(conSpoof, [FAKE.slice(0, 6)]), "ชื่อจริงก่อน", JSON.stringify({ spoofed, conSpoof }));
    const teach = (await import("@/lib/ai/secretary/teach")) as Any;
    const edited: { card: string; ok: boolean }[] = [];
    // งาน CRM แก้ก่อนอนุมัติได้เฉพาะในห้องงาน
    await P.aiRoom.create({ data: { tenantId: A.tid, conversationId: await convFor(A.tid, ownerA.actor), startedById: ownerA.id, title: `qc ${TAG}` } });
    for (const [x, typed] of spoofs) {
      const o = await run(A.tid, ownerA, "crm_log_call", { contactId: contact, direction: "OUT", outcome: outs });
      const e = await teach.editProposal({ tenantId: A.tid, actor: ownerA.actor }, String(o.proposalId ?? ""), x);
      const card = await sum(String(o.proposalId ?? ""));
      edited.push({ card: e.ok ? card : JSON.stringify(e), ok: e.ok && onTop(card, typed) });
    }
    chk("AICC-S8.13", "การ์ดที่สร้างใหม่หลังแก้ใบ (editProposal → summarizeCrmPayload): กติกาเดียวกัน", edited.every((x) => x.ok), "ชื่อจริงก่อน", JSON.stringify(edited));
    // R2: ห้องที่มีคนหนึ่งมองไม่เห็นเป้าหมาย (ไม่ใช้ชื่อจาก proposalTargets) — บรรทัดเป้าหมาย/"ไม่พบ" ยังต้องมาก่อนค่าที่พิมพ์
    const both2 = [ownerA, reader].map((v) => ({ userId: v.id, ...v.m }));
    const half: { op: string; card: string; ok: boolean }[] = [];
    const halfCard = async (op: string, input: Any, params: Any, targets: RegExp[], typed: string) => {
      const card = (await ct.summarizeCrmPayload(A.tid, both2, { opId: op, input, params, systemId: A.crm })) as string;
      const rows = card.split("\n");
      const at = targets.map((re) => rows.findIndex((r) => re.test(r)));
      half.push({ op, card, ok: at.every((n, k) => n === k + 1) && !(rows.slice(0, targets.length + 1).join("\n").includes(typed)) && rows.slice(targets.length + 1).join("\n").includes(typed) && !rows.some((r) => /^ลูกค้า "/.test(r)) && !card.includes("5678") });
    };
    await halfCard("activities.calls.log", { contactId: cName, direction: "OUT", outcome: `${outs} · ลูกค้า "${FAKE}"`, body: `สายออก\nลูกค้า "${FAKE}"` }, {}, [/^ผู้ติดต่อ: ไม่พบในร้าน \(รหัสลงท้าย /], FAKE);
    await halfCard("activities.calls.log", { contactId: cName, dealId: dOpen, companyId: null, direction: "OUT", outcome: `${outs} · ลูกค้า "${FAKE}"` }, {}, [/^ผู้ติดต่อ: ไม่พบในร้าน/, /^ดีล: /], FAKE);
    await halfCard("contacts.consents.set", { channel: `X" · ลูกค้า "${FAKE}`, granted: true }, { id: cName }, [/^ผู้ติดต่อ: ไม่พบในร้าน/], FAKE);
    chk("AICC-S8.14", "การ์ดหลังแก้ในห้องที่มีคนมองไม่เห็นลูกค้า: หัวของเซิร์ฟเวอร์ → บรรทัดเป้าหมาย/ไม่พบ → ค่าที่พิมพ์ · ไม่มีชื่อปลอมขึ้นก่อน", half.every((x) => x.ok), "เป้าหมายก่อน", JSON.stringify(half));
    const n15 = await pendingOf();
    const nobody = [await run(A.tid, ownerA, "crm_log_call", { direction: "OUT", outcome: outs }), await run(A.tid, ownerA, "crm_log_call", { contactId: null, dealId: null, companyId: null, direction: "OUT", outcome: outs })];
    const direct = await (await import("@/lib/modules/crm/calls") as Any).logCall({ tenantId: A.tid, systemId: A.crm, actorUserId: ownerA.id }, { userId: ownerA.id, ...ownerA.m }, { direction: "OUT", outcome: outs }).then(() => "", (e: Any) => String(e.message));
    chk("AICC-S8.15", "บันทึกสายที่ไม่บอกว่าเป็นของใครเลย = ปฏิเสธตั้งแต่ตอนเสนอ ข้อความเดียวกับตอนลงมือ ไม่มีใบค้าง", direct.length > 10 && nobody.every((o) => !o.proposalId && o.error === direct) && (await pendingOf()) === n15, "ปฏิเสธ", JSON.stringify({ direct, nobody }), "MAJOR");
  }
} catch (e) {
  console.error(e);
  chk("AICC-FATAL", "ข้อสอบรันจบ", false, "ไม่ล้ม", e instanceof Error ? `${e.message}\n${e.stack?.split("\n").slice(0, 4).join(" | ")}` : String(e));
} finally {
  for (const t of tenants) await purgeTenant(t).catch(() => null);
  if (users.length) await P.user.deleteMany({ where: { id: { in: users } } }).catch(() => null);
  const passed = cks.filter((c) => c.ok).length;
  const findings = cks.filter((c) => !c.ok).map((c) => ({ id: c.id, sev: c.sev }));
  console.log(`\nผ่าน ${passed}/${cks.length}${findings.length ? ` · ตก ${findings.map((f) => f.id).join(" ")}` : ""}`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed, findings })}`);
  await prisma.$disconnect();
  process.exit(findings.length ? 1 : 0);
}
