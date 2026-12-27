// QC — AI-COVERAGE (20 ธ.ค.): เลขา (AI) + MCP ครอบคลุมคำสั่ง REST ของระบบสมาชิก
//
//   S1 ทะเบียน   — ทุก op (212) ตัดสินแล้ว (tool · ผ่านเครื่องมืออื่น · ไม่เปิด+เหตุผล) · tool มีบ้านในหมวดสกิลพอดี 1 ที่ · ตาราง ledger ไม่ stale ·
//                  รายการ "ห้ามเปิด" (คีย์ API · webhook · PDPA ลบ/ส่งออก · ส่งออกรายชื่อ · ส่งแคมเปญ · สิทธิ์ข้อมูลอ่อนไหว) ไม่มีเครื่องมือจริง ·
//                  ส่งถึงลูกค้า (ขอรีวิว · เปิด journey) = ยืนยันสองชั้น
//   S2 ไม่ลงมือเอง — เครื่องมือเขียนทุกตัว (ใส่อาร์กิวเมนต์ตามสคีมา) = ข้อเสนอ/ข้อผิดพลาดเท่านั้น · AuditLog/แถวในฐานไม่เปลี่ยนเลย
//   S3 ทางผู้ช่วย — ≥12 เครื่องมือ: เสนอ → ยืนยัน (เจ้าของร้าน) → แถวเปลี่ยนจริง · อ่านทำทันที
//   S4 สิทธิ์     — พนักงานไม่มีคีย์ (กดยืนยันไม่ผ่าน · แถวไม่เกิด) · ผู้จัดการไม่ได้ settings.manage โดยปริยาย · อ่านด้วยคีย์จัดการที่ไม่มี = ปฏิเสธ
//   S5 ข้ามร้าน   — id ของร้านอื่น: อ่าน = ไม่พบ · ข้อเสนอของร้าน B ที่ชี้แถวร้าน A กดแล้วไม่ผ่าน แถวร้าน A ไม่เปลี่ยน
//   S6 MCP        — /api/v1/mcp (ในโปรเซส): tools/list มีเครื่องมือใหม่ · tools/call เขียน = ข้อเสนอ PENDING → เจ้าของกด → มีผล ·
//                  คีย์อ่านอย่างเดียวไม่เห็น/เรียกไม่ได้ · คีย์ร้าน B ชี้แถวร้าน A = ไม่มีผล · ชื่อที่ไม่เปิดไม่อยู่ในรายการ
// requires: member-seed (scripts/seed-member-qc.mts) · ฐาน QC ของเลนนี้เท่านั้น · SHARK_AI_MOCK=1
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh bash /tmp/shark-acc-qc/audit1214/withenv.sh pnpm exec tsx scripts/qc-member-ai-coverage.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
process.env.SHARK_AI_MOCK = "1";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const mq = (await import("./member-qc-env.mts" as string)) as { MQC: Any; resolveMemberScope: (p: Any) => Promise<{ tenantId: string; systemId: string; systems: Record<string, string> } | null> };

type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: unknown, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${String(a).slice(0, 700)}`}`);
};
const J = (s: string): Any => { try { return JSON.parse(s); } catch { return { _raw: s }; } };
const TAG = `aic${Date.now().toString(36)}`;
const cleanup: (() => Promise<unknown>)[] = [];
const tenantsToPurge: string[] = [];
const usersToDelete: string[] = [];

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

console.log(`\n═══ QC AI-COVERAGE · ระบบสมาชิก (tag ${TAG}) ═══\n`);
try {
  const scope = await mq.resolveMemberScope(prisma);
  if (!scope) throw new Error("ยังไม่ได้ seed ระบบสมาชิก (scripts/seed-member-qc.mts)");
  const T = scope.tenantId;
  const SYS = scope.systemId;
  const reg = (await import("@/lib/modules/member/api/registry")) as Any;
  const mt = (await import("@/lib/modules/member/api/tools")) as Any;
  const cov = (await import("@/lib/modules/member/api/assistant-coverage")) as Any;
  const gen = (await import("./gen-module-ai-coverage.mts" as string)) as Any;
  const tools = (await import("@/lib/ai/tools")) as Any;
  const skills = (await import("@/lib/ai/skills")) as Any;
  const props = (await import("@/lib/ai/proposals")) as Any;
  const actorMod = (await import("@/lib/ai/actor")) as Any;
  const owner = (await import("@/lib/ai/conversation-owner")) as Any;
  const kt = (await import("@/lib/ai/kind-tables")) as Any;
  const OPS: Any[] = reg.MEMBER_OPS;
  const infos: Any[] = mt.memberToolInfos();
  const byName = new Map(infos.map((t) => [t.name, t]));

  // ═══ S1 ทะเบียน ═══
  const problems: string[] = await gen.moduleCoverageProblems("member");
  const { readFileSync, existsSync } = await import("node:fs");
  const docOk = existsSync(gen.MODULE_COVERAGE_DOC.member) && readFileSync(gen.MODULE_COVERAGE_DOC.member, "utf8") === (await gen.renderModuleCoverage("member"));
  const { coverageStatusOf } = (await import("@/lib/api/assistant-coverage")) as Any;
  const statuses = OPS.map((o) => coverageStatusOf(o, cov.MEMBER_COVERAGE));
  const nTool = statuses.filter((s: Any) => s.kind === "tool").length;
  chk("AICM-S1.1", `ทุก op ของระบบสมาชิก (${OPS.length}) ตัดสินแล้ว · tool มีบ้านในหมวดสกิลพอดี 1 ที่ · หมวดไม่เกินเพดาน · ตาราง ledger ตรงกับทะเบียน · มีเครื่องมือ ≥ 140 (เดิม 54)`, problems.length === 0 && docOk && statuses.every((s: Any) => s.kind !== "undecided") && nTool >= 140, "ครบ", `problems=${problems.slice(0, 5).join(" | ")} doc=${docOk} tools=${nTool}`);
  const MUST_STAY = ["apikeys.create", "apikeys.revoke", "apikeys.list", "webhooks.create", "webhooks.update", "webhooks.delete", "webhooks.test", "privacy.erase", "privacy.export", "privacy.sensitive.set", "privacy.policies.publish", "members.export", "campaigns.send"];
  const opById = new Map(OPS.map((o) => [o.id, o]));
  const leaked = MUST_STAY.filter((id) => opById.get(id)?.tool || infos.some((t) => t.opId === id) || cov.MEMBER_COVERAGE.notExposed[id] === undefined);
  const notExposedIds = Object.keys(cov.MEMBER_COVERAGE.notExposed);
  const regNames = new Set(tools.toolRegistry().map((t: Any) => t.def.name));
  // ORACLE-EDIT (HRAPI-SYNC): two HR tools (HRAPI-1 / HRAPI-4 rulings) list HR keys without secrets and propose a revoke a person confirms — not the member module
  const badName = [...regNames].filter((n) => !/^hr_api_keys_(list|revoke)$/.test(String(n)) && /(^|_)(api_?key|webhook|erase|pdpa|export_members|members_export|campaign_send|send_campaign|sensitive)/i.test(String(n)));
  chk("AICM-S1.2", `รายการไม่เปิด ${MUST_STAY.length} ตัว (คีย์ API · webhook · PDPA · ส่งออกรายชื่อ · ส่งแคมเปญ · สิทธิ์ข้อมูลอ่อนไหว) อยู่ในรายการไม่เปิดพร้อมเหตุผล · ไม่มี tool · ไม่มีเครื่องมือของเลขาชื่อแนวนี้ · ไม่มีเครื่องมือใดผูก op ที่ไม่เปิด (${notExposedIds.length})`, leaked.length === 0 && badName.length === 0 && infos.every((t) => !notExposedIds.includes(t.opId)), "ไม่เปิด", `leaked=${leaked.join(",")} names=${badName.join(",")}`);
  const destr: string[] = mt.memberDestructiveKinds();
  const twoStepNeed = ["reviews.request", "journeys.toggle", "segments.delete", "members.merge", "tiers.setManual"];
  chk("AICM-S1.3", "ยืนยันสองชั้น: ส่งถึงลูกค้า (review_request · journey_toggle) + ลบกลุ่ม + danger เดิม = kind ใน DESTRUCTIVE_KINDS · เครื่องมืออ่านทุกตัว write=false · เขียนทุกตัว action=true", twoStepNeed.every((id) => destr.includes(mt.memberKindOf(id)) && kt.DESTRUCTIVE_KINDS.has(mt.memberKindOf(id))) && infos.every((t) => (opById.get(t.opId)?.kind === "read") === !t.write) && tools.toolRegistry().filter((t: Any) => byName.get(t.def.name)?.write).every((t: Any) => t.action === true), "สองชั้น", `destr=${twoStepNeed.filter((id) => !destr.includes(mt.memberKindOf(id))).join(",")}`);
  const famSkills = skills.SKILLS.filter((s: Any) => s.id === "members" || s.id.startsWith("members_"));
  chk("AICM-S1.4", "หมวดใหม่ members_* โหลดคู่ members (alsoLoads) · assertSkillRegistryComplete ผ่าน · คำอธิบายสกิลเป็นอังกฤษล้วน", famSkills.length >= 6 && famSkills.filter((s: Any) => s.id !== "members").every((s: Any) => (s.alsoLoads ?? []).includes("members") && /^[\x20-\x7E]+$/.test(s.summary)) && (() => { try { skills.assertSkillRegistryComplete(); return true; } catch { return false; } })(), "ครบ", famSkills.map((s: Any) => s.id).join(","));

  // ═══ ผู้กระทำ ═══
  const uid = async (email: string) => (await P.user.findFirst({ where: { email }, select: { id: true } }))?.id as string | undefined;
  const memOf = async (userId: string) => P.membership.findFirst({ where: { userId, tenantId: T }, select: { role: true, unitAccess: true, permissions: true } });
  const ownerId = (await uid(mq.MQC.ownerEmail))!;
  const ownerM = await memOf(ownerId);
  const ownerA = actorMod.aiMemberActor(T, ownerId, ownerM);
  const mgrId = (await uid(mq.MQC.managerEmail))!;
  const mgrM = await memOf(mgrId);
  const mgrA = actorMod.aiMemberActor(T, mgrId, mgrM);
  const thanaId = (await uid(mq.MQC.staff.find((s: Any) => s.key === "thana").email))!;
  const thanaM = await memOf(thanaId);
  const thanaA = actorMod.aiMemberActor(T, thanaId, thanaM);
  if (!ownerId || !mgrId || !thanaId) throw new Error("ไม่พบผู้ใช้ของชุดข้อมูลสมาชิก — seed ใหม่ก่อน");
  const convOf = new Map<string, string>();
  const convFor = async (tid: string, actor: Any) => {
    const key = `${tid}:${actor.userId ?? actor.keyId}`;
    if (!convOf.has(key)) {
      const id = owner.newConversationId({ tenantId: tid, actor });
      await P.aiConversation.create({ data: { id, tenantId: tid, title: `qc-aic ${TAG}` } });
      convOf.set(key, id);
      cleanup.push(() => P.aiConversation.deleteMany({ where: { id } }));
    }
    return convOf.get(key)!;
  };
  const run = async (tid: string, actor: Any, name: string, args: Any) => J(await tools.runTool({ tenantId: tid, actor, conversationId: await convFor(tid, actor) }, name, args));
  const exec = (tid: string, m: Any, userId: string, id: string, confirm2x = true) => props.executeProposal(m, { tenantId: tid }, id, { userId, confirm2x });
  const status = async (id: string) => (await P.aiProposal.findFirst({ where: { id }, select: { status: true } }))?.status;
  const proposeAndConfirm = async (name: string, args: Any, actor = ownerA, m = ownerM, userId = ownerId) => {
    const out = await run(T, actor, name, args);
    const pid = String(out.proposalId ?? "");
    const before = pid ? await status(pid) : null;
    const r = pid ? await exec(T, m, userId, pid) : { ok: false, note: JSON.stringify(out).slice(0, 300) };
    return { out, pid, before, r, after: pid ? await status(pid) : null };
  };
  const auditCount = () => P.auditLog.count({ where: { tenantId: T } });

  // ═══ S2 เครื่องมือเขียนทุกตัวไม่ลงมือเอง ═══
  const someMember = await P.customer.findFirst({ where: { tenantId: T, memberSystemId: SYS }, orderBy: { createdAt: "asc" }, select: { id: true, status: true } });
  const dummyOf = (schema: Any, key: string): Any => {
    if (!schema || typeof schema !== "object") return "x";
    if (schema.enum) return schema.enum[0];
    if (schema.anyOf) return dummyOf(schema.anyOf.find((s: Any) => s.type !== "null") ?? schema.anyOf[0], key);
    switch (schema.type) {
      case "string": return /customerId/.test(key) ? someMember?.id : `qc-${TAG}-${key}`.slice(0, Math.max(1, schema.maxLength ?? 40));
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
    const out = await run(T, ownerA, t.name, args);
    if (out.proposalId) s2Props.push(String(out.proposalId));
    s2.push({ name: t.name, mode: out.proposalId ? "propose" : out.error ? "error" : "other" });
  }
  const a1 = await auditCount();
  const s2Pending = s2Props.length ? await P.aiProposal.count({ where: { id: { in: s2Props }, status: "PENDING" } }) : 0;
  chk("AICM-S2.1", `เครื่องมือเขียนทั้ง ${writeInfos.length} ตัว เรียกด้วยอาร์กิวเมนต์ตามสคีมา: ไม่มีตัวไหนลงมือเอง (AuditLog ของร้านไม่เพิ่ม) · ผล = ข้อเสนอ PENDING หรือข้อผิดพลาดภาษาไทยเท่านั้น`, a1 === a0 && s2.every((x) => x.mode !== "other") && s2Pending === s2Props.length, "ไม่ลงมือ", `audit ${a0}→${a1} other=${s2.filter((x) => x.mode === "other").map((x) => x.name).join(",")} pending=${s2Pending}/${s2Props.length}`);
  chk("AICM-S2.2", `≥ 80% ของเครื่องมือเขียนได้ข้อเสนอจริงจากอาร์กิวเมนต์ขั้นต่ำ (ที่เหลือ = สคีมาซ้อนที่ต้องกรอกเอง)`, s2Props.length >= Math.ceil(writeInfos.length * 0.8), "≥80%", `${s2Props.length}/${writeInfos.length} errors=${s2.filter((x) => x.mode === "error").map((x) => x.name).join(",")}`, "MAJOR");
  if (s2Props.length) await P.aiProposal.deleteMany({ where: { id: { in: s2Props } } });

  // ═══ S3 ทางผู้ช่วย: เสนอ → ยืนยัน → มีผล ═══
  const e2e: { id: string; tool: string; ok: boolean; detail: string }[] = [];
  const note = (id: string, tool: string, ok: boolean, detail: Any) => e2e.push({ id, tool, ok, detail: typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 300) });

  // 1 · 2 ของรางวัล: สร้าง → ปิด
  const rName = `QC-AIC รางวัล ${TAG}`;
  const r1 = await proposeAndConfirm("member_reward_create", { name: rName, kind: "ITEM", pointsCost: 123 });
  const reward = await P.reward.findFirst({ where: { tenantId: T, name: rName }, select: { id: true, active: true, pointsCost: true } });
  if (reward) cleanup.push(() => P.reward.deleteMany({ where: { id: reward.id } }));
  note("1", "member_reward_create", r1.before === "PENDING" && r1.r.ok && r1.after === "EXECUTED" && reward?.pointsCost === 123, { r: r1.r, reward });
  const r2 = reward ? await proposeAndConfirm("member_reward_toggle", { rewardId: reward.id, active: false }) : null;
  note("2", "member_reward_toggle", !!r2?.r.ok && (await P.reward.findFirst({ where: { id: reward?.id }, select: { active: true } }))?.active === false, r2?.r ?? "no reward");
  // 3 · 4 ระดับ: สร้าง → แก้ชื่อ
  const tierKey = `qcaic${Date.now().toString(36).slice(-5)}`;
  const r3 = await proposeAndConfirm("member_tier_create", { key: tierKey, name: `QC AIC ${TAG}`, color: "BLUE" });
  const tier = await P.memberTierDef.findFirst({ where: { tenantId: T, key: tierKey }, select: { id: true, name: true } });
  if (tier) cleanup.push(async () => { await P.memberTierBenefit.deleteMany({ where: { tierDefId: tier.id } }).catch(() => null); await P.memberTierDef.deleteMany({ where: { id: tier.id } }).catch(() => null); });
  note("3", "member_tier_create", r3.r.ok && !!tier, r3.r);
  const r4 = tier ? await proposeAndConfirm("member_tier_update", { tierId: tier.id, name: `QC AIC แก้ ${TAG}` }) : null;
  note("4", "member_tier_update", !!r4?.r.ok && (await P.memberTierDef.findFirst({ where: { id: tier?.id }, select: { name: true } }))?.name === `QC AIC แก้ ${TAG}`, r4?.r ?? "no tier");
  // 5 · 6 แบบ voucher: สร้าง → ปิด
  const vName = `QC-AIC voucher ${TAG}`;
  const r5 = await proposeAndConfirm("member_voucher_template_create", { name: vName, kind: "FIXED", value: 5000, validDays: 30, origin: "MANUAL" });
  const vt = await P.voucherTemplate.findFirst({ where: { tenantId: T, name: vName }, select: { id: true, value: true, active: true } });
  if (vt) cleanup.push(() => P.voucherTemplate.deleteMany({ where: { id: vt.id } }));
  note("5", "member_voucher_template_create", r5.r.ok && vt?.value === 5000, { r: r5.r, vt });
  const r6 = vt ? await proposeAndConfirm("member_voucher_template_toggle", { templateId: vt.id, active: false }) : null;
  note("6", "member_voucher_template_toggle", !!r6?.r.ok && (await P.voucherTemplate.findFirst({ where: { id: vt?.id }, select: { active: true } }))?.active === false, r6?.r ?? "no vt");
  // 7 บัตรแสตมป์
  const sName = `QC-AIC stamp ${TAG}`;
  const r7 = await proposeAndConfirm("member_stamp_card_create", { name: sName, slots: 5, ruleKind: "MANUAL", rewardKind: "POINTS", rewardConfig: { points: 10 } });
  const card = await P.stampCard.findFirst({ where: { tenantId: T, name: sName }, select: { id: true, slots: true } });
  if (card) cleanup.push(() => P.stampCard.deleteMany({ where: { id: card.id } }));
  note("7", "member_stamp_card_create", r7.r.ok && card?.slots === 5, r7.r);
  // 8 ลิงก์สมัครตามแหล่ง
  const lName = `QC-AIC link ${TAG}`;
  const r8 = await proposeAndConfirm("member_source_link_create", { name: lName, source: "OTHER", target: "WEB_FORM" });
  const linkRow: Any[] = await (prisma as Any).$queryRawUnsafe(`SELECT id FROM "MemberSourceLink" WHERE "tenantId" = $1 AND name = $2`, T, lName).catch(() => []);
  if (linkRow[0]) cleanup.push(() => prisma.$executeRawUnsafe(`DELETE FROM "MemberSourceLink" WHERE id = $1`, linkRow[0].id));
  const links = J(await tools.runTool({ tenantId: T, actor: ownerA }, "member_source_links", {}));
  note("8", "member_source_link_create", r8.r.ok && JSON.stringify(links).includes(lName), { r: r8.r, rows: linkRow.length });
  // 9 หมวดฟิลด์
  await P.memberSection.deleteMany({ where: { tenantId: T, systemId: SYS, key: { startsWith: "qcaic_" }, label: { startsWith: "QC AIC aicm" } } });
  const secKey = `qcaic_${Date.now().toString(36).slice(-5)}`;
  const r9 = await proposeAndConfirm("member_field_section_create", { key: secKey, label: `QC AIC ${TAG}` });
  const layout = J(await tools.runTool({ tenantId: T, actor: ownerA }, "member_field_layout", {}));
  note("9", "member_field_section_create", r9.r.ok && JSON.stringify(layout).includes(secKey), r9.r);
  // เดิมอ้างตารางชื่อผิด (MemberFieldSection) + กลืนข้อผิดพลาด ⇒ หมวดค้างทุกรอบจนเต็มเพดาน 12 — ลบของชุดนี้เองเท่านั้น (คีย์ qcaic_ ของร้าน QC)
  cleanup.push(() => P.memberSection.deleteMany({ where: { tenantId: T, systemId: SYS, key: secKey } }));
  // 10 · 11 สถานะสมาชิก: ระงับ → คืน
  const victim = await P.customer.findFirst({ where: { tenantId: T, memberSystemId: SYS, status: "ACTIVE" }, orderBy: { createdAt: "desc" }, select: { id: true } });
  const r10 = await proposeAndConfirm("member_set_status", { customerId: victim.id, status: "SUSPENDED", reason: `QC ${TAG}` });
  const st10 = (await P.customer.findFirst({ where: { id: victim.id }, select: { status: true } }))?.status;
  const r11 = await proposeAndConfirm("member_set_status", { customerId: victim.id, status: "ACTIVE", reason: `QC ${TAG} คืน` });
  const st11 = (await P.customer.findFirst({ where: { id: victim.id }, select: { status: true } }))?.status;
  note("10", "member_set_status (ระงับ)", r10.r.ok && st10 === "SUSPENDED", { r: r10.r, st10 });
  note("11", "member_set_status (คืน)", r11.r.ok && st11 === "ACTIVE", { r: r11.r, st11 });
  // 12 ตั้งค่ารีวิว (คืนค่าเดิมท้ายข้อสอบ)
  const revBefore = J(await tools.runTool({ tenantId: T, actor: ownerA }, "review_settings", {}));
  const oldPts = Number(revBefore.rewardPoints ?? revBefore.data?.rewardPoints ?? 0);
  const newPts = oldPts === 77 ? 78 : 77;
  const r12 = await proposeAndConfirm("review_settings_set", { rewardPoints: newPts });
  const revAfter = J(await tools.runTool({ tenantId: T, actor: ownerA }, "review_settings", {}));
  note("12", "review_settings_set", r12.r.ok && Number(revAfter.rewardPoints ?? revAfter.data?.rewardPoints) === newPts, { r: r12.r, revAfter });
  const restoreRev = await proposeAndConfirm("review_settings_set", { rewardPoints: oldPts });
  // 13 · 14 กลุ่มลูกค้า: บันทึก (เครื่องมือเดิม) → แก้ชื่อ (ใหม่) → ลบ (ใหม่ · สองชั้น)
  const segName = `QC-AIC seg ${TAG}`;
  const fields = J(await tools.runTool({ tenantId: T, actor: ownerA }, "segment_fields", {}));
  const segSave = await proposeAndConfirm("segment_save", { name: segName, definition: { groups: [{ conditions: [{ field: "tier", op: "in", value: ["GOLD"] }] }] } });
  const seg = await P.memberSegment.findFirst({ where: { tenantId: T, name: segName }, select: { id: true } });
  if (seg) cleanup.push(() => P.memberSegment.deleteMany({ where: { id: seg.id } }));
  const r13 = seg ? await proposeAndConfirm("segment_update", { segmentId: seg.id, name: `${segName} แก้` }) : null;
  note("13", "segment_update", !!r13?.r.ok && (await P.memberSegment.findFirst({ where: { id: seg?.id }, select: { name: true } }))?.name === `${segName} แก้`, r13?.r ?? `segSave=${JSON.stringify(segSave.r)} fields=${JSON.stringify(fields).slice(0, 80)}`);
  let r14note: Any = "no seg";
  let r14ok = false;
  if (seg) {
    const out = await run(T, ownerA, "segment_delete", { segmentId: seg.id, reason: "QC ลบกลุ่มทดสอบ" });
    const pid = String(out.proposalId ?? "");
    const risk = (await P.aiProposal.findFirst({ where: { id: pid }, select: { risk: true } }))?.risk;
    const first = await exec(T, ownerM, ownerId, pid, false);
    const still = await P.memberSegment.count({ where: { id: seg.id } });
    const second = await exec(T, ownerM, ownerId, pid, true);
    const gone = await P.memberSegment.count({ where: { id: seg.id } });
    r14ok = risk === "DESTRUCTIVE" && first.ok === false && first.needsSecondConfirm === true && still === 1 && second.ok === true && gone === 0;
    r14note = { risk, first, still, second, gone };
  }
  note("14", "segment_delete (สองชั้น)", r14ok, r14note);
  // 15 journey จากแบบสำเร็จ (ปิดไว้)
  const presets = J(await tools.runTool({ tenantId: T, actor: ownerA }, "journey_presets", {}));
  const presetKey = (presets.items ?? presets.data ?? presets)?.[0]?.key ?? "birthday";
  const jName = `QC-AIC journey ${TAG}`;
  const r15 = await proposeAndConfirm("journey_create", { presetKey, name: jName, enabled: false });
  const jRow = await P.automationRule.findFirst({ where: { tenantId: T, name: jName }, select: { id: true, enabled: true } }).catch(() => null);
  if (jRow) cleanup.push(() => P.automationRule.deleteMany({ where: { id: jRow.id } }));
  note("15", "journey_create", r15.r.ok && !!jRow, { r: r15.r, jRow });
  // REVIEW-FIX M2: ไม่ส่ง enabled ⇒ ทางเครื่องมือต้องสร้างแบบปิดเสมอ (เดิมค่าปริยาย = เปิด) · ส่ง enabled: true ⇒ ถูกบังคับเป็นปิด · journey_update ไม่รับ enabled
  const jName2 = `QC-AIC journey default ${TAG}`;
  const r15b = await proposeAndConfirm("journey_create", { presetKey, name: jName2 });
  const jRow2 = await P.automationRule.findFirst({ where: { tenantId: T, name: jName2 }, select: { id: true, enabled: true } }).catch(() => null);
  if (jRow2) cleanup.push(() => P.automationRule.deleteMany({ where: { id: jRow2.id } }));
  const jName3 = `QC-AIC journey forced ${TAG}`;
  const r15c = await proposeAndConfirm("journey_create", { presetKey, name: jName3, enabled: true });
  const jRow3 = await P.automationRule.findFirst({ where: { tenantId: T, name: jName3 }, select: { id: true, enabled: true } }).catch(() => null);
  if (jRow3) cleanup.push(() => P.automationRule.deleteMany({ where: { id: jRow3.id } }));
  const updTry = jRow2 ? await run(T, ownerA, "journey_update", { journeyId: jRow2.id, enabled: true }) : { error: "" };
  const updStill = jRow2 ? (await P.automationRule.findFirst({ where: { id: jRow2.id }, select: { enabled: true } }))?.enabled : null;
  chk("AICM-RF.M2", "journey_create ไม่ส่ง enabled / ส่ง true ⇒ สร้างแบบปิดเสมอ · journey_update ไม่รับ enabled (ไม่มีข้อเสนอ · แถวยังปิด) · สคีมา tool ไม่มี enabled ของ update", r15b.r.ok && jRow2?.enabled === false && r15c.r.ok && jRow3?.enabled === false && !!updTry.error && !updTry.proposalId && updStill === false && !("enabled" in (byName.get("journey_update")?.parameters?.properties ?? {})) && !("enabled" in (byName.get("journey_create")?.parameters?.properties ?? {})), "ปิด", JSON.stringify({ r15b: r15b.r, jRow2, r15c: r15c.r, jRow3, updTry, updStill }).slice(0, 500));
  // REVIEW-FIX S2: การ์ดยืนยันแสดงค่าที่ตัดสินใจ (journey เปิด/ปิด · ขอบเขตทบทวนระดับ · ค่าตั้งแต้ม · ข้อความแจ้งเตือน)
  const sumOf = async (name: string, args: Any) => {
    const out = await run(T, ownerA, name, args);
    const pid = String(out.proposalId ?? "");
    return pid ? String((await P.aiProposal.findFirst({ where: { id: pid }, select: { summary: true } }))?.summary ?? "") : `ERR:${JSON.stringify(out).slice(0, 120)}`;
  };
  const sJon = jRow2 ? await sumOf("journey_toggle", { journeyId: jRow2.id, enabled: true }) : "NOROW";
  const sJoff = jRow2 ? await sumOf("journey_toggle", { journeyId: jRow2.id, enabled: false }) : "NOROW";
  const sTier = await sumOf("member_tier_review_now", {});
  const sPts = await sumOf("member_point_settings_set", { satangPerPoint: 2500, expiryMode: "MONTHS", expiryMonths: 18, burnMaxPct: 40 });
  const sTpl = await sumOf("notification_template_set", { key: "POINTS_EXPIRING", channels: { LINE: { body: "แต้มของคุณใกล้หมดอายุ QC-TPL" } } });
  chk("AICM-RF.S2", "การ์ดยืนยัน: journey เปิด≠ปิด · ทบทวนระดับบอก 'ทั้งร้าน' · ค่าตั้งแต้มบอกค่าจริง · เทมเพลตแจ้งเตือนบอกข้อความ", /เปิดใช้งาน/.test(sJon) && /ปิดไว้/.test(sJoff) && /ทั้งร้าน/.test(sTier) && /฿25/.test(sPts) && /18 เดือน/.test(sPts) && /40%/.test(sPts) && /QC-TPL/.test(sTpl), "มีค่า", JSON.stringify({ sJon, sJoff, sTier, sPts, sTpl }));
  // native M5b รอบแก้ที่เจ็ด (PDPA): การ์ดยืนยันต้องบอกความยินยอมที่กำลังจะถูกบันทึก — เรียกตัวสรุปตรง ๆ (ไม่สร้างข้อเสนอ ไม่เขียนอะไร)
  const cardOf = async (name: string, args: Any): Promise<string> => { const o = await mt.runMemberTool({ tenantId: T, systemId: SYS }, name, args); return o.mode === "propose" ? String(o.summary) : `ERR:${JSON.stringify(o).slice(0, 160)}`; };
  // รวม main (H2-R2 M4) · มติผู้คุม 26 ธ.ค.: ค่าจริงอยู่เฉพาะบรรทัดรายละเอียดของคนที่ยืนยันได้ ⇒ "ห้ามเห็น" วัด 3 ที่: บรรทัดหัว (บันทึก/กล่องรวม) · publicHead (AI ภายนอก) · ฉบับของคนที่ยืนยันไม่ได้
  const { maskedForNonConfirmer } = (await import("@/lib/ai/pii-view" as string)) as Any;
  type View3 = { full: string; head: string; pub: string; other: string; all3: string };
  const viewOf = async (name: string, args: Any, who: Any = { tenantId: T, systemId: SYS }): Promise<View3> => {
    const o = await mt.runMemberTool(who, name, args);
    if (o.mode !== "propose") { const e = `ERR:${JSON.stringify(o).slice(0, 200)}`; return { full: e, head: e, pub: e, other: e, all3: e }; }
    const full = String(o.summary), head = full.split("\n")[0]!, pub = String(o.publicHead), other = String(maskedForNonConfirmer({ kind: o.kind, summary: full, payload: o.payload }).summary);
    return { full, head, pub, other, all3: [head, pub, other].join("\n") };
  };
  const reg7 = (x: Any = {}) => cardOf("member_register", { firstName: "สมชาย", lastName: "ใจดี", phone: "0812345678", source: "API", ...x });
  const ALL_ON = "ลูกค้ายินยอมรับข่าวสารจากร้านทุกช่องทางที่ร้านเชื่อมต่ออยู่";
  const pd = {
    all: await reg7({ marketingConsent: true }),
    allBut: await reg7({ marketingConsent: true, consents: [{ channel: "sms", granted: false }] }),
    each: await reg7({ consents: [{ channel: "LINE", granted: true }, { channel: "EMAIL", granted: true }, { channel: "SMS", granted: false }] }),
    off: await reg7({ marketingConsent: false }),
    none: await reg7(),
  };
  chk("AICM-PD.1", "การ์ดสมัครสมาชิก: marketingConsent true = บอกว่ายินยอมรับข่าวสารทุกช่องทาง (มีช่องที่ปฏิเสธ = บอกว่ายกเว้นช่องไหน)", pd.all.includes(ALL_ON) && !pd.all.includes("ยกเว้น") && pd.allBut.includes(`${ALL_ON} ยกเว้น เอสเอ็มเอส`), ALL_ON, JSON.stringify([pd.all, pd.allBut]));
  chk("AICM-PD.2", "การ์ดสมัครสมาชิก: ส่งความยินยอมรายช่อง = บอกชื่อช่องที่ยินยอมและที่ไม่ยินยอม", pd.each.includes("ลูกค้ายินยอมรับข่าวสารทาง ไลน์, อีเมล") && pd.each.includes("ไม่ยินยอมรับข่าวสารทาง เอสเอ็มเอส") && !pd.each.includes("ทุกช่องทาง"), "รายช่อง", pd.each);
  chk("AICM-PD.3", "การ์ดสมัครสมาชิก: ไม่ส่ง/ส่ง false = ไม่มีบรรทัดความยินยอม", [pd.off, pd.none].every((x) => !x.startsWith("ERR:") && !x.includes("ยินยอม")), "ไม่มี", JSON.stringify([pd.off, pd.none]));
  const v7 = (x: Any = {}) => viewOf("member_register", { firstName: "สมชาย", lastName: "ใจดี", phone: "0812345678", source: "API", ...x });
  const pdNames = await v7({ email: "a@example.com", birthDate: "1990-01-02", gender: "MALE", fields: { qc_extra: "ก" } });
  const pdUpd = await viewOf("member_update", { customerId: someMember.id, fields: { phone: "0898765432", qc_extra: "ข" } });
  chk("AICM-PD.4", "การ์ดสมัคร/แก้ไขสมาชิกบอกชื่อช่องข้อมูลส่วนบุคคลที่จะถูกบันทึก (ชื่อช่อง ไม่ใช่ค่า)", ["เบอร์โทร", "อีเมล", "วันเกิด", "เพศ", "qc_extra"].every((w) => [pdNames.head, pdNames.pub].every((x) => x.includes(w))) && ["เบอร์โทร", "qc_extra"].every((w) => [pdUpd.head, pdUpd.pub].every((x) => x.includes(w))) && !pdNames.all3.includes("a@example.com") && !pdNames.all3.includes("0812345678") && !pdUpd.all3.includes("0898765432"), "ชื่อช่อง", JSON.stringify([pdNames, pdUpd]), "MAJOR");
  chk("AICM-PD.4c", "คนที่ยืนยันได้เห็นค่าจริงที่จะบันทึกในบรรทัดรายละเอียด (เบอร์ · อีเมล · วันเกิด · ช่องของร้าน)", [["phone", "0812345678"], ["email", "a@example.com"]].every(([, v]) => pdNames.full.split("\n").slice(1).some((l) => l.includes(v!))) && /วันเกิด: .*2533/.test(pdNames.full) && pdUpd.full.split("\n").slice(1).some((l) => l.includes("0898765432") && l.includes("ข")), "เห็นค่าจริง", JSON.stringify([pdNames.full, pdUpd.full]), "MAJOR");
  // รอบแก้ 7ข: ค่าติดต่อจริงห้ามขึ้นการ์ด/ห้ามเก็บในสรุป — ทุกช่องที่คนพิมพ์เองได้
  const [TEL, MAIL] = ["0812345678", "somchai@example.com"];
  const reg0 = (x: Any) => viewOf("member_register", { source: "API", ...x });
  const pii: Record<string, View3> = {
    "ชื่อเต็ม+เบอร์": await reg0({ name: "สมชาย ใจดี", phone: TEL }),
    "เบอร์อย่างเดียว": await reg0({ phone: TEL }),
    "เบอร์สั้น 7 หลัก": await reg0({ phone: "7654321" }).then((v) => ({ ...v, all3: [v.head, v.pub].join("\n").replace(/765.*4321/, TEL) })),
    "อีเมลอย่างเดียว": await reg0({ email: MAIL }),
    "ชื่อเป็นเบอร์": await reg0({ firstName: TEL, phone: TEL }),
    "ชื่อเต็มปนเบอร์/อีเมล": await reg0({ name: `สมชาย ${TEL} ${MAIL}`, phone: TEL }),
    "ชื่อช่อง/ช่องทางเป็นเบอร์": await reg0({ firstName: "ก", phone: TEL, fields: { [TEL]: "x" }, consents: [{ channel: TEL, granted: true }] }),
    "แก้ไข: คีย์ช่องเป็นเบอร์": await viewOf("member_update", { customerId: someMember.id, fields: { [TEL]: "x", email: MAIL } }),
    "แท็กเป็นเบอร์": await viewOf("member_set_tags", { customerId: someMember.id, add: [TEL], remove: [MAIL] }),
    "เหตุผลมีเบอร์": await viewOf("member_set_status", { customerId: someMember.id, status: "SUSPENDED", reason: `โทร ${TEL} หรือ ${MAIL}` }),
  };
  const bare = Object.entries(pii).filter(([, x]) => x.all3.startsWith("ERR:") || x.all3.includes(TEL) || x.all3.includes(MAIL)).map(([k, x]) => `${k}: ${x.all3}`);
  chk("AICM-PD.4b", "สรุปของเครื่องมือสมาชิกไม่มีเบอร์/อีเมลเต็มไม่ว่าส่งมาทางช่องไหน · มีชื่อ = แสดงชื่อ · ไม่มีชื่อ = เบอร์แบบปิดบัง", bare.length === 0 && pii["ชื่อเต็ม+เบอร์"]!.head.includes('"สมชาย ใจดี"') && pii["เบอร์อย่างเดียว"]!.head.includes('"081-xxx-5678"'), "ปิดบัง", bare.join(" | ") || JSON.stringify(pii), "MAJOR");
  const pdUnit = await P.businessUnit.findFirst({ where: { tenantId: T }, select: { id: true, name: true } });
  const pdMore = await v7({ consents: [{ channel: "LINE", granted: true, source: "CUSTOMER_SELF" }, { channel: "SMS", granted: true, source: "SIGNUP_FORM" }], referralCode: "QCREF77", sourceDetail: { campaign: "QCDETAIL" }, homeUnitId: pdUnit?.id });
  const pdOne = await reg7({ consents: [{ channel: "LINE", granted: true, source: "STAFF" }] });
  const pdEdit = await viewOf("member_update", { customerId: someMember.id, tags: ["qctag-a", "qctag-b"], ownerUserId: ownerA.userId ?? "qc-owner", homeUnitId: pdUnit?.id });
  const pdClear = await cardOf("member_update", { customerId: someMember.id, tags: [], ownerUserId: null, homeUnitId: null });
  const has = (x: string, ws: string[]) => ws.every((w) => x.includes(w));
  chk("AICM-PD.6", "การ์ดสมัคร/แก้ไขบอกที่มาของความยินยอม · รหัสผู้แนะนำ · รายละเอียดที่มา · สาขาประจำ · แทนที่แท็กทั้งชุด · เปลี่ยนผู้ดูแล (บรรทัดหัว/publicHead ไม่มีค่ารหัสผู้แนะนำ/แท็ก · บรรทัดรายละเอียดมีค่าจริง) · ล้างค่า = บอกว่าล้าง · ไม่ส่ง = ไม่มีบรรทัด",
    !!pdUnit && has(pdMore.head, ["ที่มาของความยินยอม: ผ่านระบบภายนอก", "มีรหัสผู้แนะนำ", "มีรายละเอียดที่มา", `กำหนดสาขาประจำ "${pdUnit.name}"`]) && !/QCREF77|QCDETAIL/.test([pdMore.head, pdMore.pub].join()) && pdMore.full.split("\n").slice(1).some((l) => l.includes("QCREF77"))
    && pdOne.includes("ที่มาของความยินยอม: ผ่านระบบภายนอก") && has(pdEdit.head, ["แทนที่แท็กทั้งชุด 2 แท็ก", "เปลี่ยนผู้ดูแลสมาชิก", `กำหนดสาขาประจำ "${pdUnit.name}"`]) && ![pdEdit.head, pdEdit.pub].some((x) => x.includes("qctag")) && pdEdit.full.split("\n").slice(1).some((l) => l.includes("qctag-a") && l.includes("qctag-b")) && ![pdMore.pub, pdEdit.pub].some((x) => x.includes(pdUnit.name)) && pdMore.full.split("\n").slice(1).some((l) => l.includes("QCDETAIL"))
    && has(pdClear, ["เอาแท็กออกทั้งหมด", "เอาผู้ดูแลสมาชิกออก", "เอาสาขาประจำออก"]) && !/ที่มาของความยินยอม|รหัสผู้แนะนำ|รายละเอียดที่มา|สาขาประจำ/.test(pd.none) && !/แท็ก|ผู้ดูแล|สาขาประจำ/.test(pdUpd.full), "ครบทุกช่อง", JSON.stringify([pdMore, pdOne, pdEdit, pdClear]));
  // รอบแก้ที่แปด M-6 + มติเจ้าของ 26 ธ.ค.: AI ภายนอกสมัครให้โดยไม่ส่งที่มา = บันทึก (และการ์ดบอก) ว่าผ่านระบบภายนอก
  const DEF = "ผ่านระบบภายนอก";
  const mixed = await reg7({ marketingConsent: true, consents: [{ channel: "SMS", granted: false }, { channel: "LINE", granted: true, source: "STAFF" }] });
  chk("AICM-PD.9", "บันทึกความยินยอมโดยไม่ส่งที่มา = การ์ดบอกว่าผ่านระบบภายนอก (สวิตช์รวม · รายช่อง · ปนกับช่องที่ส่งมา · ส่งมาครบ) · ไม่มีความยินยอม = ไม่มีบรรทัด",
    [pd.all, pd.each, mixed, pdOne, pdMore.full].every((x) => x.split(`ที่มาของความยินยอม: ${DEF}`).length === 2) && ![pd.none, pd.off].some((x) => x.includes(DEF) || x.includes("ค่าปริยาย")), DEF, JSON.stringify([pd.all, pd.each, mixed, pdOne, pd.none]), "MAJOR");
  // มติเจ้าของ 26 ธ.ค. (N-1): ผู้เรียกภายนอกอ้างที่มาอื่นไม่ได้ — ส่งค่าใดมาการ์ดก็บอกผ่านระบบภายนอก และไม่มีค่าที่อ้างอยู่ที่ไหนบนการ์ด
  const srcs: string[] = [];
  for (const [v, l] of [["STAFF", "พนักงานบันทึก"], ["SIGNUP_FORM", "ฟอร์มสมัคร"], ["CUSTOMER_SELF", "ลูกค้าตั้งเอง"], ["LIFF", "LINE (LIFF)"], ["IMPORT", "นำเข้าไฟล์"], ["API", "(ผู้เรียกระบุเอง)"]] as const) {
    const a = await reg7({ consents: [{ channel: "LINE", granted: true, source: v }] }), b = await cardOf("member_consent_set", { customerId: someMember.id, channel: "LINE", granted: true, source: v });
    for (const [k, x] of [["สมัคร", a], ["บันทึกความยินยอม", b]] as const) if (!x.split("\n")[0]!.includes(`ที่มาของความยินยอม: ${DEF}`) || x.includes(l) || x.includes("ผู้เรียกระบุเอง") || (v !== "API" && x.includes(v))) srcs.push(`${k} ${v}: ${x}`);
  }
  chk("AICM-PD.11", "ผู้เรียกภายนอกส่งที่มาของความยินยอมเอง (6 ค่า × สมัคร/บันทึกความยินยอม) = การ์ดบอกผ่านระบบภายนอกเสมอ · ไม่แสดงค่าที่อ้าง", srcs.length === 0, DEF, srcs.join(" | "), "MAJOR");
  const wide = { firstName: "ก".repeat(80), lastName: "ข".repeat(80), name: "ค".repeat(160), email: MAIL };
  const pdLong = [await reg7({ ...wide, marketingConsent: true, consents: [{ channel: "SMS", granted: false }] }), await reg7({ ...wide, consents: [{ channel: "LINE", granted: true }, { channel: "SMS", granted: false }] })];
  chk("AICM-PD.7", "ชื่อยาวสุดที่รับได้ → บรรทัดความยินยอมยังอยู่ครบใน 200 ตัวแรก (กล่องรวมแสดงแค่นั้น)", pdLong[0]!.slice(0, 200).includes(`${ALL_ON} ยกเว้น เอสเอ็มเอส`) && has(pdLong[1]!.slice(0, 200), ["ลูกค้ายินยอมรับข่าวสารทาง ไลน์", "ลูกค้าไม่ยินยอมรับข่าวสารทาง เอสเอ็มเอส"]), "อยู่ใน 200", JSON.stringify(pdLong.map((x) => x.slice(0, 200))), "MAJOR");
  const pdSet = [await cardOf("notification_settings_set", { respectConsent: false }), await cardOf("notification_settings_set", { respectConsent: true }), await cardOf("notification_settings_set", { quietHours: { enabled: true, from: "21:00", to: "08:00" } })];
  chk("AICM-PD.5", "การ์ดตั้งค่าการแจ้งเตือน: ปิด \"ส่งตามความยินยอม\" = มีคำเตือน · เปิด = บอกตามจริง · ไม่แตะ = ไม่มีบรรทัดนี้", /คำเตือน.*แม้ลูกค้าไม่ได้ยินยอม/.test(pdSet[0]!) && /เฉพาะช่องทางที่ลูกค้ายินยอม/.test(pdSet[1]!) && !pdSet[2]!.includes("ยินยอม") && /21:00/.test(pdSet[2]!), "คำเตือน", JSON.stringify(pdSet));
  const pdRc = [await cardOf("notification_settings_set", { quietHours: { enabled: true, from: "21:00", to: "08:00" }, respectConsent: true, transactionalOverride: true }), await cardOf("notification_settings_set", { respectConsent: true, transactionalOverride: false }), await cardOf("notification_settings_set", { respectConsent: false, transactionalOverride: false, quietHours: { enabled: false } })];
  const curOver = ((await P.appSystem.findUnique({ where: { id: SYS }, select: { settings: true } }))?.settings as Any)?.member?.notifications?.transactionalOverride ?? true;
  const STILL = "แจ้งเตือนเกี่ยวกับรายการของลูกค้ายังส่งได้แม้ไม่ได้ยินยอม";
  chk("AICM-PD.8", "การ์ดเปิด \"ส่งตามความยินยอม\" บอกตามจริงว่าแจ้งเตือนเกี่ยวกับรายการยังส่งได้ไหม (ค่าที่ส่งมา · ไม่ส่ง = ค่าปัจจุบัน) · อยู่ก่อนช่องอื่น · ปิดแล้วไม่อ้างว่ายังต้องขอความยินยอม", pdRc[0]!.includes(STILL) && pdRc[0]!.indexOf(STILL) < pdRc[0]!.indexOf("ช่วงเวลาห้ามส่ง") && !pdRc[1]!.includes(STILL) && /รวมแจ้งเตือนเกี่ยวกับรายการ/.test(pdRc[1]!) && pdSet[1]!.includes(STILL) === curOver && !/ต้องได้รับความยินยอมก่อน/.test(pdRc[2]!) && pdRc[2]!.indexOf("คำเตือน") < pdRc[2]!.indexOf("ช่วงเวลาห้ามส่ง"), "ตามจริง", JSON.stringify([pdRc, pdSet[1], curOver]));
  console.log(`  ตัวอย่างการ์ดจริง:\n${[pd.allBut, pd.all, mixed, pdMore.full, pii["เบอร์อย่างเดียว"]!.full, pdEdit.full, pdClear, ...pdRc].map((x) => `    ${x.replace(/\n/g, "\n      ")}`).join("\n")}`);
  // ── รวม main 26 ธ.ค. (บทเรียนห้องฐาน): NT = ชื่อที่หาจากรหัสผูกกับชนิดแถว · NO = ข้อความผู้เรียกอยู่หลังเป้าหมายจริง · ร้านชั่วคราวของชุดนี้เอง ลบตอนจบ ──
  {
    const shop = async (k: string) => {
      const t = (await P.tenant.create({ data: { name: `QC AIC NT ${k}`, slug: `qc-aicnt-${k}-${Date.now().toString(36)}`, status: "ACTIVE", enabledModules: [] } })).id as string;
      tenantsToPurge.push(t);
      const u = await P.user.create({ data: { email: `qc-aicnt-${k}-${Date.now()}@qc.local`, name: `คนลับ${k}` } });
      usersToDelete.push(u.id);
      await P.membership.create({ data: { userId: u.id, tenantId: t, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
      const s = (await P.appSystem.create({ data: { tenantId: t, type: "MEMBER", name: `สมาชิก ${k}` } })).id as string;
      const s2 = (await P.appSystem.create({ data: { tenantId: t, type: "MEMBER", name: `สมาชิกสอง ${k}` } })).id as string;
      const c = { tenantId: t, systemId: s };
      const unit = await P.businessUnit.create({ data: { tenantId: t, name: `สาขาลับ${k}`, slug: `nt-${Date.now().toString(36)}`, type: "RESTAURANT" } });
      const cust = await P.customer.create({ data: { tenantId: t, memberSystemId: s, name: `สมาชิกลับ${k}`, homeUnitId: unit.id, referralCode: `REF${k === "ก" ? "A" : "B"}778` } });
      const cust2 = await P.customer.create({ data: { tenantId: t, memberSystemId: s, name: `สมาชิกคู่${k}`, homeUnitId: unit.id } });
      const tr = await P.memberTierDef.create({ data: { ...c, key: "gold", name: `ระดับลับ${k}` } });
      const tr2 = await P.memberTierDef.create({ data: { tenantId: t, systemId: s2, key: "gold", name: `ระดับระบบสอง${k}` } });
      const seg = await P.memberSegment.create({ data: { ...c, name: `กลุ่มลับ${k}`, definition: {} } });
      const mk = (await P.appSystem.create({ data: { tenantId: t, type: "MARKETING", name: `การตลาด ${k}` } })).id as string; // แคมเปญของทุกระบบสมาชิกอยู่ในระบบการตลาดตัวเดียวของร้าน (รูปจริง)
      const camp = await P.mktCampaign.create({ data: { tenantId: t, systemId: mk, memberSystemId: s, name: `แคมเปญลับ${k}` } });
      const coup = await P.coupon.create({ data: { ...c, code: `PUB${k}`, name: `คูปองลับ${k}`, type: "PERCENT", percent: 10 } });
      const mine = await P.coupon.create({ data: { ...c, code: `ONLY${k}7788`, name: "คูปองรายคน", type: "PERCENT", percent: 10, perMemberCode: true } });
      const vou = await P.voucher.create({ data: { ...c, customerId: cust.id, code: `V-NT-${k}`, kind: "FIXED", value: 10_000, config: {}, origin: "MANUAL", expiresAt: new Date(Date.now() + 86400_000), idempotencyKey: `nt-${k}-${t}` } });
      const rev = await P.memberReview.create({ data: { ...c, customerId: cust.id, rating: 4, body: "ดี" } });
      const rew = await P.reward.create({ data: { ...c, name: `รางวัลลับ${k}`, kind: "ITEM", pointsCost: 1 } });
      const two = { // ของระบบสมาชิกที่สองในร้านเดียวกัน
        coup: await P.coupon.create({ data: { tenantId: t, systemId: s2, code: `TWO${k}`, name: `คูปองระบบสอง${k}`, type: "PERCENT", percent: 10 } }),
        rew: await P.reward.create({ data: { tenantId: t, systemId: s2, name: `รางวัลระบบสอง${k}`, kind: "ITEM", pointsCost: 1 } }),
        camp: await P.mktCampaign.create({ data: { tenantId: t, systemId: mk, memberSystemId: s2, name: `แคมเปญระบบสอง${k}` } }),
      };
      return { two, t, s, u: u.id as string, unit, cust, cust2, tr, tr2, seg, camp, coup, mine, vou, rev, rew };
    };
    const [X, Y] = [await shop("ก"), await shop("ข")];
    const key = { tenantId: X.t, systemId: X.s, userId: null, role: "STAFF", unitAccess: ["*"], permissions: { "member.*": true } };
    const boss = { tenantId: X.t, systemId: X.s, userId: X.u, role: "OWNER", unitAccess: ["*"], permissions: {} };
    const far = { tenantId: X.t, systemId: X.s, userId: X.u, role: "STAFF", unitAccess: ["unit-of-nobody"], permissions: { "member.*": true } };
    const saved: string[] = []; // ทุกอย่างที่คืนมา (การ์ด + publicHead)
    const seen = async (who: Any, n: string, a: Any) => { const v = await viewOf(n, a, who); saved.push(v.full); return `${v.full}\n${v.pub}`; };
    const wrong: string[] = [];
    const nameless = async (label: string, name: string, tool: string, args: Any, whos: Any[] = [key, boss]) => { for (const w of whos) { const x = await seen(w, tool, args); if (x.includes(name)) wrong.push(`${label}: ${x}`); } };
    const rule = (id: string) => ({ id, kind: "BASE", config: { satangPerPoint: 2500, base: "NET" } });
    // 1) ช่อง id ลอย ๆ (กฎแต้ม) ไม่ใช่ทางค้นชื่อของตารางอื่น
    for (const [l, id, n] of [["ระดับ", X.tr.id, X.tr.name], ["สาขา", X.unit.id, X.unit.name], ["สมาชิก", X.cust.id, X.cust.name], ["กลุ่ม", X.seg.id, X.seg.name], ["คูปอง", X.coup.id, X.coup.name], ["รางวัล", X.rew.id, X.rew.name], ["พนักงาน", X.u, "คนลับก"]] as const) await nameless(`กฎแต้ม id = ${l}`, n, "member_point_rule_save", rule(id));
    chk("AICM-NT.1", "รหัสของแถวชนิดอื่นในช่อง id ของกฎแต้ม (7 ชนิด × คีย์/เจ้าของ): ไม่ได้ชื่อกลับ", wrong.length === 0 && saved.every((x) => !x.startsWith("ERR:")), "ไม่มีชื่อ", wrong.join(" | ") || saved.join(" | "), "CRITICAL");
    // 2) รหัสเดียวกันส่งสองช่อง: ชื่อที่หาได้จากช่องหนึ่งห้ามไปโผล่เป็นชื่อของอีกช่อง
    wrong.length = 0; saved.length = 0;
    const M = X.cust.id as string;
    const cross: [string, string, Any, RegExp, string?][] = [ // ตัวสุดท้าย = ชื่อเป้าหมายจริงที่ต้องยังอยู่ (ปริยาย = สมาชิก)
      ["รหัสสมาชิกในช่องสาขา", "member_update", { customerId: M, homeUnitId: M }, /สาขาประจำ:? "?สมาชิกลับ/],
      ["รหัสสมาชิกในช่องระดับ", "member_tier_set_manual", { customerId: M, tierDefId: M, reason: "ทดสอบชนิดรหัส" }, /ระดับ(สมาชิก)?:? "?สมาชิกลับ/],
      ["รหัสสมาชิกในช่องรางวัล", "member_rewards_redeem", { customerId: M, rewardId: M }, /รางวัล: สมาชิกลับ/],
      ["รหัสสมาชิกในช่องผู้ดูแล", "member_set_owner", { customerId: M, ownerUserId: M }, /ผู้ดูแล:? "?สมาชิกลับ/],
      ["รหัสกลุ่มในช่องแบบ voucher", "campaign_update", { campaignId: X.camp.id, segmentId: X.seg.id, attachVoucherTemplateId: X.seg.id }, /attachVoucherTemplateId: กลุ่มลับ/, X.seg.name],
      ["รหัสสมาชิกในช่องของร้านที่ชื่อลงท้าย Id", "member_update", { customerId: M, fields: { hideId: M, homeUnitId: M } }, /(hideId|สาขาประจำ) สมาชิกลับ/],
      ["รหัสสมาชิกในช่อง id ของร้าน", "member_update", { customerId: M, fields: { id: M } }, /รายการ สมาชิกลับ/],
    ];
    for (const [l, n, a, re, keep = X.cust.name] of cross) for (const w of [key, boss]) { const x = await seen(w, n, a); if (x.startsWith("ERR:") || re.test(x)) wrong.push(`${l}: ${x}`); else if (!x.split("\n")[0]!.includes(keep)) wrong.push(`${l} (ชื่อเป้าหมายจริงหาย): ${x}`); }
    chk("AICM-NT.2", "รหัสเดียวส่งสองช่อง: ชื่อของแถวชนิดหนึ่งไม่กลายเป็นชื่อสาขา/ระดับ/รางวัล/ผู้ดูแล · ชื่อเป้าหมายจริงยังอยู่บนหัวการ์ด", wrong.length === 0, "ไม่มี", wrong.join(" | "), "CRITICAL");
    // 3) ชนิดผิด/ร้านอื่น/ระบบสมาชิกอื่น ในช่องที่บอกชนิด
    wrong.length = 0; saved.length = 0;
    const up = (x: Any) => ({ customerId: M, ...x });
    for (const [l, n, t, a] of [
      ["สาขา = ระดับ", X.tr.name, "member_update", up({ homeUnitId: X.tr.id })], ["สาขา = สมาชิกอื่น", X.cust2.name, "member_update", up({ homeUnitId: X.cust2.id })], ["สาขาของร้านอื่น", Y.unit.name, "member_update", up({ homeUnitId: Y.unit.id })],
      ["สาขาของร้านอื่น (สมัคร)", Y.unit.name, "member_register", { firstName: "ก", phone: TEL, source: "API", homeUnitId: Y.unit.id }], ["ผู้ดูแลของร้านอื่น", "คนลับข", "member_set_owner", up({ ownerUserId: Y.u })],
      ["สมาชิกร้านอื่น", Y.cust.name, "member_set_tags", { customerId: Y.cust.id, add: ["x"] }], ["รวมกับสมาชิกร้านอื่น", Y.cust.name, "member_merge", up({ mergeId: Y.cust.id, reason: "ซ้ำกันจริง ๆ" })], ["ระดับร้านอื่น", Y.tr.name, "member_tier_set_manual", up({ tierDefId: Y.tr.id, reason: "ทดสอบ" })],
      ["ระดับของระบบสมาชิกอื่นในร้าน", X.tr2.name, "member_tier_set_manual", up({ tierDefId: X.tr2.id, reason: "ทดสอบ" })], ["กลุ่ม = คูปอง", X.coup.name, "segment_update", { segmentId: X.coup.id, name: "x" }], ["แคมเปญร้านอื่น", Y.camp.name, "campaign_update", { campaignId: Y.camp.id, name: "x" }],
      ["รางวัล = สาขา", X.unit.name, "member_reward_toggle", { rewardId: X.unit.id, active: false }], ["คูปองของระบบสมาชิกอื่นในร้าน", X.two.coup.name, "member_coupon_update", { couponId: X.two.coup.id, name: "x" }], ["รางวัลของระบบสมาชิกอื่นในร้าน", X.two.rew.name, "member_reward_toggle", { rewardId: X.two.rew.id, active: false }], ["แคมเปญของระบบสมาชิกอื่นในร้าน", X.two.camp.name, "campaign_update", { campaignId: X.two.camp.id, name: "x" }],
      ["voucher ร้านอื่น", Y.cust.name, "member_voucher_cancel", { voucherId: Y.vou.id, reason: "ทดสอบ" }], ["รีวิวร้านอื่น", Y.cust.name, "review_hide", { reviewId: Y.rev.id, reason: "ทดสอบ" }],
    ] as [string, string, string, Any][]) {
      saved.length = 0;
      await nameless(l, n, t, a);
      // คำตอบผิดพลาดผ่านได้เฉพาะ "ไม่พบสมาชิกนี้" ของคนจริงที่ชี้สมาชิกร้านอื่น (ด่านก่อนสรุป) — ข้อผิดพลาดอื่น = ข้อสอบไม่ได้วัดอะไร
      const strangers = l === "สมาชิกร้านอื่น" || l === "รวมกับสมาชิกร้านอื่น";
      const noCampaign = l === "แคมเปญร้านอื่น" || l === "แคมเปญของระบบสมาชิกอื่นในร้าน"; // ปฏิเสธก่อนสรุป ทั้งคีย์และเจ้าของ
      saved.forEach((x, i) => { if (noCampaign ? !x.startsWith("ERR:") || !x.includes("ไม่พบแคมเปญนี้") : strangers && i === 1 ? !x.startsWith("ERR:") || !x.includes("ไม่พบสมาชิกนี้") : x.startsWith("ERR:")) wrong.push(`${l} [${i === 0 ? "คีย์" : "เจ้าของ"}] ผลไม่ตรงที่คาด: ${x}`); });
    }
    chk("AICM-NT.3", "ช่องที่บอกชนิด: รหัสชนิดผิด/ร้านอื่น/ระบบสมาชิกอื่น (17 แบบ × คีย์/เจ้าของ) ไม่ได้ชื่อกลับ", wrong.length === 0, "ไม่มีชื่อ", wrong.join(" | "), "CRITICAL");
    // 4) คนที่ถูกจำกัดสาขา
    wrong.length = 0;
    for (const [t, a] of [["member_set_tags", { customerId: M, add: ["x"] }], ["member_merge", { customerId: X.cust2.id, mergeId: M, reason: "ซ้ำกันจริง ๆ" }], ["member_voucher_cancel", { voucherId: X.vou.id, reason: "ทดสอบ" }], ["review_hide", { reviewId: X.rev.id, reason: "ทดสอบ" }], ["member_point_rule_save", rule(M)]] as [string, Any][]) {
      saved.length = 0;
      await nameless(t, X.cust.name, t, a, [far]);
      // ชี้สมาชิกนอกสาขาตรง ๆ = ด่านก่อนสรุปตอบ "ไม่พบสมาชิกนี้" · ที่เหลือต้องได้การ์ดจริง (ข้อผิดพลาดอื่น = ข้อสอบไม่ได้วัดอะไร)
      const refused = t === "member_set_tags" || t === "member_merge";
      for (const x of saved) if (refused ? !x.startsWith("ERR:") || !x.includes("ไม่พบสมาชิกนี้") : x.startsWith("ERR:")) wrong.push(`${t} ผลไม่ตรงที่คาด: ${x}`);
    }
    const okUnit = await viewOf("member_update", up({ homeUnitId: X.unit.id }), boss);
    const okTag = await viewOf("member_set_tags", { customerId: M, add: ["x"] }, boss);
    chk("AICM-NT.4", "คนจำกัดสาขา: ไม่ได้ชื่อสมาชิกนอกสาขาทางสมาชิก/รวม/voucher/รีวิว/กฎแต้ม · ตัวเทียบ: เจ้าของเห็นชื่อสมาชิกและสาขาจริงบนการ์ด แต่ AI ภายนอกไม่ได้ชื่อ", wrong.length === 0 && okUnit.head.includes(`กำหนดสาขาประจำ "${X.unit.name}"`) && okTag.head.includes(X.cust.name) && ![okUnit.pub, okTag.pub].some((x) => x.includes(X.unit.name) || x.includes(X.cust.name)), "ไม่มีชื่อ", `${wrong.join(" | ")} ${JSON.stringify([okUnit, okTag])}`, "CRITICAL");

    // 5) รอบแก้ที่แปด M-1: รหัสเดียวกันในสองช่องชนิดเดียวกัน = ได้ชื่อทั้งสองช่อง
    const gsell = await viewOf("member_giftcards_sell", { satang: 50000, buyerCustomerId: M, recipient: { customerId: M }, unitId: X.unit.id, payMethods: [{ type: "CASH", amountSatang: 50000 }] }, boss);
    const cunit = await viewOf("member_coupon_update", { couponId: X.coup.id, unitId: X.unit.id, applicableUnitIds: [X.unit.id] }, boss);
    const rowsOf = (v: View3) => v.full.split("\n").slice(1);
    chk("AICM-NT.5", "ผู้ซื้อ = ผู้รับบัตรของขวัญ · unitId ซ้ำใน applicableUnitIds: ได้ชื่อทุกช่อง ไม่มี \"ไม่พบในร้าน\" · AI ภายนอกไม่ได้ชื่อ", rowsOf(gsell).filter((l) => l.includes(X.cust.name)).length === 2 && rowsOf(gsell).some((l) => l === `สาขา: ${X.unit.name}`) && rowsOf(cunit).filter((l) => l.includes(X.unit.name)).length === 2 && ![gsell.full, cunit.full].some((x) => /ไม่พบในร้าน|อ่านชื่อไม่ได้/.test(x)) && ![gsell.pub, cunit.pub].some((x) => x.includes("ลับ")), "ได้ชื่อทั้งสองช่อง", JSON.stringify([gsell, cunit]), "CRITICAL");
    const uns = (a: Any, who: Any = boss) => mt.unseenMemberIds(who, a, X.t, X.s) as Promise<string[]>;
    const un = { same: await uns({ buyerCustomerId: M, recipient: { customerId: M } }), unit: await uns({ unitId: X.unit.id, applicableUnitIds: [X.unit.id] }), kind: await uns({ customerId: M, homeUnitId: M }), shop: await uns({ homeUnitId: Y.unit.id }), far: await uns({ recipient: { customerId: M } }, far) };
    chk("AICM-NT.6", "แก้ใบ: เติมรหัสเดียวกันสองช่องชนิดเดียวกัน = ไม่ถูกปฏิเสธ · ช่องผิดชนิด/ร้านอื่น/นอกสาขา = ปฏิเสธเหมือนเดิม", un.same.length === 0 && un.unit.length === 0 && [un.kind, un.far].every((x) => x.length === 1 && x[0] === M) && un.shop[0] === Y.unit.id, "ตามชนิดช่อง", JSON.stringify(un), "CRITICAL");
    // 6) M-2: คนที่ยืนยันได้เห็นว่ารหัสผู้แนะนำเป็นของใคร และเห็นชื่อแท็ก · หัว/publicHead ไม่มีค่า
    const refArgs = (code: string) => ({ firstName: "ลูกค้าใหม่", phone: TEL, source: "API", referralCode: code, tags: ["ลูกค้าเก่า", "ส่วนลดพิเศษ"] });
    const refOk = await viewOf("member_register", refArgs("refa778"), boss), refFar = await viewOf("member_register", refArgs("REFA778"), far), refOther = await viewOf("member_register", refArgs("REFB778"), boss);
    const refLine = (v: View3) => rowsOf(v).find((l) => l.startsWith("รหัสผู้แนะนำ: ")) ?? "";
    chk("AICM-PD.10", "สมัครพร้อมรหัสผู้แนะนำ/แท็ก: รายละเอียดมีรหัส + ชื่อผู้แนะนำที่คนดูมองเห็น + ชื่อแท็ก · นอกสาขา/ร้านอื่น = มีรหัสแต่ไม่มีชื่อ · หัว/publicHead บอกแค่ว่ามี/กี่แท็ก", /refa778/i.test(refLine(refOk)) && refLine(refOk).includes(X.cust.name) && rowsOf(refOk).some((l) => l.includes("ลูกค้าเก่า") && l.includes("ส่วนลดพิเศษ")) && refLine(refFar).includes("REFA778") && !refFar.full.includes(X.cust.name) && refLine(refOther).includes("REFB778") && !refOther.full.includes(Y.cust.name) && [refOk, refFar, refOther].every((v) => [v.head, v.pub].every((h) => h.includes("มีรหัสผู้แนะนำ") && h.includes("ใส่แท็ก 2 แท็ก") && !/REF[AB]778|ลูกค้าเก่า|ส่วนลดพิเศษ|สมาชิกลับ/i.test(h))), "เห็นค่าจริงเฉพาะรายละเอียด", JSON.stringify([refOk, refFar, refOther]), "CRITICAL");
    // รอบแก้ที่เก้า N-5: คนที่ชื่อเป็นเบอร์/อีเมล (สมัครด้วยเบอร์อย่างเดียว) — ชื่อที่หาจากฐานปิดบังทุกบรรทัด รวมบรรทัดรายละเอียดของคนยืนยัน
    const [TEL2, MAIL2] = ["0898887766", "lap@example.com"];
    const bareC = await P.customer.create({ data: { tenantId: X.t, memberSystemId: X.s, name: TEL2, phone: TEL2, homeUnitId: X.unit.id, referralCode: "REFTEL9" } });
    const bareM = await P.customer.create({ data: { tenantId: X.t, memberSystemId: X.s, name: MAIL2, homeUnitId: X.unit.id, referralCode: "REFMAIL9" } });
    const bareU = await P.user.create({ data: { email: `qc-aicnt-bare-${Date.now()}@qc.local`, name: TEL2 } });
    usersToDelete.push(bareU.id);
    await P.membership.create({ data: { userId: bareU.id, tenantId: X.t, role: "STAFF", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
    const sellTo = (buyer: string, to: string) => ({ satang: 50000, buyerCustomerId: buyer, recipient: { customerId: to }, unitId: X.unit.id, payMethods: [{ type: "CASH", amountSatang: 50000 }] });
    const named: [string, View3, string][] = [
      ["ผู้แนะนำ (เบอร์)", await viewOf("member_register", refArgs("REFTEL9"), boss), "ผู้แนะนำ: "], ["ผู้แนะนำ (อีเมล)", await viewOf("member_register", refArgs("REFMAIL9"), boss), "ผู้แนะนำ: "],
      ["ผู้ซื้อ/ผู้รับบัตร", await viewOf("member_giftcards_sell", sellTo(bareC.id, bareM.id), boss), "ขาย"], ["ผู้ดูแล", await viewOf("member_set_owner", { customerId: M, ownerUserId: bareU.id }, boss), X.cust.name], ["สมาชิก", await viewOf("member_set_tags", { customerId: bareC.id, add: ["x"] }, boss), "สมาชิก"],
      ["รวมกับ", await viewOf("member_merge", { customerId: M, mergeId: bareC.id, reason: "ซ้ำกันจริง ๆ" }, boss), "รวมกับ"],
    ];
    const bareNames = named.filter(([, v, must]) => v.full.startsWith("ERR:") || !v.full.includes(must) || `${v.full}\n${v.pub}`.includes(TEL2) || `${v.full}\n${v.pub}`.includes(MAIL2) || /ไม่พบในร้าน|ไม่พบสมาชิก/.test(v.full)).map(([l, v]) => `${l}: ${v.full}`);
    chk("AICM-PD.12", "ชื่อที่หาจากฐานเป็นเบอร์/อีเมล (ผู้แนะนำ · ผู้ซื้อ · ผู้รับบัตร · ผู้ดูแล · สมาชิก · คู่รวม): ไม่ขึ้นเต็มในบรรทัดใดของการ์ด", bareNames.length === 0 && named[0]![1].full.includes("7766"), "ปิดบัง", bareNames.join(" | ") || named[0]![1].full, "CRITICAL");

    // NO: ลำดับ — ทุกข้อความที่ผู้เรียกพิมพ์เอง (EVIL) ต้องอยู่หลังชื่อเป้าหมายจริง
    const EVIL = "EVIL พิมพ์เอง";
    const order: [string, string, Any, string][] = [
      ["segment_update", X.seg.name, { segmentId: X.seg.id, name: EVIL }, ""], ["campaign_update", X.camp.name, { campaignId: X.camp.id, name: EVIL, content: { line: EVIL } }, ""], ["campaign_draft_message", X.seg.name, { name: EVIL, segmentId: X.seg.id, channels: ["LINE"], content: { line: EVIL } }, ""],
      ["review_reply", "4 ดาว", { reviewId: X.rev.id, body: EVIL }, ""], ["review_hide", "4 ดาว", { reviewId: X.rev.id, reason: EVIL }, ""], ["member_voucher_cancel", X.cust.name, { voucherId: X.vou.id, reason: EVIL }, ""], ["member_coupon_update", X.coup.name, { couponId: X.coup.id, name: EVIL }, ""],
      ["member_reward_update", X.rew.name, { rewardId: X.rew.id, name: EVIL, description: EVIL }, ""], ["member_tier_update", X.tr.name, { tierId: X.tr.id, name: EVIL }, ""], ["member_set_tags", X.cust.name, { customerId: M, add: [EVIL] }, ""], ["member_set_status", X.cust.name, { customerId: M, status: "SUSPENDED", reason: EVIL }, ""],
      ["member_link_identity", X.cust.name, { customerId: M, channel: EVIL, externalId: EVIL }, ""], ["member_consent_set", X.cust.name, { customerId: M, channel: EVIL, granted: true, source: "STAFF" }, ""], ["member_merge", X.cust2.name, { customerId: M, mergeId: X.cust2.id, reason: EVIL }, ""], ["member_tier_set_manual", X.tr.name, { customerId: M, tierDefId: X.tr.id, reason: EVIL }, ""],
      ["notification_template_set", "POINTS_EXPIRING", { key: "POINTS_EXPIRING", channels: { LINE: { body: EVIL } } }, ""], ["member_update", X.cust.name, { customerId: M, fields: { [EVIL]: EVIL }, tags: [EVIL] }, ""],
      ["member_voucher_template_update", "ไม่พบในร้าน", { templateId: "cmzzzzzzzz0000zzzzzzzzzz9", name: EVIL }, "รหัสไม่มีจริง"],
    ];
    const late: string[] = [];
    for (const [t, target, a, l] of order) { const v = await viewOf(t, a, boss); const [i, j] = [v.full.indexOf(target), v.full.indexOf("EVIL")]; if (v.full.startsWith("ERR:") || i < 0 || (j >= 0 && j < i)) late.push(`${t} ${l}: ${v.full}`); }
    chk("AICM-NO.1", `ข้อความที่ผู้เรียกพิมพ์เองอยู่หลังเป้าหมายจริงจากเซิร์ฟเวอร์เสมอ (${order.length} เครื่องมือ)`, late.length === 0, "หลังเป้าหมาย", late.join(" | "), "CRITICAL");
    const cons = await viewOf("member_register", { firstName: "ชื่อจริง", phone: TEL, source: "API", marketingConsent: true, consents: [{ channel: "EVIL ช่อง", granted: true }, { channel: "LINE", granted: false, source: "STAFF" }] }, key);
    const badKey = await viewOf("notification_template_set", { key: "EVIL เหตุการณ์", enabled: true }, key);
    const badTpl = await viewOf("segment_update", { segmentId: "EVIL สมาชิก", name: "x" }, key);
    chk("AICM-NO.2", "บรรทัดความยินยอม/เป้าหมายประกอบจากค่าในทะเบียนเท่านั้น: ช่องทาง ที่มา เหตุการณ์ รหัส ที่พิมพ์เองไม่ขึ้นบรรทัดหัว · บรรทัดความยินยอมยังอยู่ใน 200 ตัวแรก", [cons, badKey, badTpl].every((v) => !v.full.startsWith("ERR:") && !`${v.head}${v.pub}`.includes("EVIL")) && cons.head.slice(0, 200).includes(`${ALL_ON} ยกเว้น ไลน์`) && cons.head.includes("ที่มาของความยินยอม: ผ่านระบบภายนอก") && !/พนักงานบันทึก/.test(cons.full), "คำคงที่", JSON.stringify([cons, badKey, badTpl]), "CRITICAL");
    // เลขบัตรของขวัญเต็ม · โค้ดเฉพาะคน
    const gift = [await viewOf("member_set_status", { customerId: M, status: "SUSPENDED", reason: "บัตร GC-12345678 หาย" }, boss), await viewOf("campaign_update", { campaignId: X.camp.id, couponCode: X.mine.code }, boss), await viewOf("campaign_update", { campaignId: X.camp.id, couponCode: X.coup.code }, boss)];
    chk("AICM-NO.3", "เลขบัตรของขวัญเต็มและโค้ดคูปองเฉพาะคนไม่ขึ้นการ์ดเลย · โค้ดสาธารณะแสดงได้", !`${gift[0]!.full}${gift[0]!.pub}`.includes("12345678") && gift[0]!.head.includes("5678") && !`${gift[1]!.full}${gift[1]!.pub}`.includes(X.mine.code) && gift[2]!.full.includes(X.coup.code), "ปิดบัง", JSON.stringify(gift), "MAJOR");
    // L-2: เลขมีตัวคั่น · ขอบคำ
    const gcOf = async (t: string) => (await viewOf("campaign_update", { campaignId: X.camp.id, name: t }, boss)).head; // หัวของแคมเปญไม่ผ่านตัวปิดเบอร์ ⇒ วัดตัวปิดเลขบัตรล้วน ๆ
    const gcs: [string, string][] = [["บัตร GC-1234-5678 หาย", "GC-****5678 หาย"], ["บัตร GC 1234 5678 หาย", "GC-****5678 หาย"], ["บัตรgc12345678หาย", "GC-****5678หาย"], ["GC-1234–5678", "GC-****5678"], ["GC-12345678 1500 บาท", "GC-****5678 1500 บาท"], ["GC-๑๒๓๔๕๖๗๘", "GC-****๕๖๗๘"], ["แคมเปญ XGC20261234 และ GC2026", "แคมเปญ XGC20261234 และ GC2026"],
      // รอบแก้ที่เก้า N-2 — ต้องปิด (รูปจริง = GC- + 8 หลัก)
      ["บัตร GC:12345678 หาย", "บัตร GC-****5678 หาย"], ["บัตร GC#12345678 หาย", "บัตร GC-****5678 หาย"], ["บัตร GC/1234/5678 หาย", "บัตร GC-****5678 หาย"], ["บัตร GC-1234,5678 หาย", "บัตร GC-****5678 หาย"], ["บัตร GC-1234.5678 หาย", "บัตร GC-****5678 หาย"], ["บัตร GC\u22121234\u22125678 หาย", "บัตร GC-****5678 หาย"],
      ["บัตร \uff27\uff23\uff0d\uff11\uff12\uff13\uff14\uff15\uff16\uff17\uff18 หาย", "บัตร GC-****\uff15\uff16\uff17\uff18 หาย"], ["บัตร GC-1234\n5678 หาย", "บัตร GC-****5678 หาย"], ["บัตร GC\n12345678 หาย", "บัตร GC-****5678 หาย"], ["บัตร GC-1234 5678 หาย", "บัตร GC-****5678 หาย"], ["บัตร GC-12-34-56-78 หาย", "บัตร GC-****5678 หาย"], ["GC-12345678 5000 บาท", "GC-****5678 5000 บาท"], ["GC 12345678 บาท", "GC-****5678 บาท"],
      // รอบแก้ที่สิบสอง — ขีดติด GC + ครบ 8 หลัก = เลขบัตรเสมอ แม้ตามด้วยหน่วย (ปิดเกินดีกว่าเลขหลุด) · ตารางเต็ม: qc-member-card-lines.mts
      ["GC-1234 5678 บาท", "GC-****5678 บาท"], ["GC-1234 5000 บาท", "GC-****5000 บาท"], ["GC-(12345678)", "GC-****5678)"], ["GC=12345678", "GC-****5678"], ["GC~12345678", "GC-****5678"], ["GC เลขที่ 12345678", "GC-****5678"], ["GC no. 12345678", "GC-****5678"],
      // ต้องไม่ปิด
      ...["แคมเปญ GC 2026 12 31", "แคมเปญ GC 31/12/2026", "GC 1234 5000 บาท", "GC-1234 5,000 บาท", "GC-1234567 หาย", "GC-123456789 หาย", "GC 2026"].map((t): [string, string] => [t, t])];
    const gcBad: string[] = [], gcRows: string[] = [];
    for (const [t, want] of gcs) { const h = await gcOf(t); gcRows.push(`${JSON.stringify(t)} → ${h.split(" · ").at(-1)}`); if (!h.includes(want) || (want.includes("*") && /1234[^0-9]?5678/.test(h))) gcBad.push(`${t} → ${h}`); }
    chk("AICM-NO.4", `เลขบัตรของขวัญมีตัวคั่น/ข้ามบรรทัด/เต็มความกว้าง เหลือ 4 ตัวท้ายจริง · ไม่แตะวันที่ ยอดเงิน หลักไม่ครบ หรือคำที่แค่มี GC ข้างใน (${gcs.length} แบบ)`, gcBad.length === 0, "ปิดบัง", gcBad.join(" | "), "MAJOR");
    console.log(`  เลขบัตร (เข้า → ออก):\n${gcRows.map((x) => `    ${x}`).join("\n")}`);
    // L-5: ค่าที่ผู้เรียกพิมพ์ปิดเครื่องหมายคำพูด/สร้างตัวคั่นของการ์ดไม่ได้
    const FAKE = 'ฮ" · ลูกค้าไม่ยินยอมปลอม ”・ ปลอมสอง\nสาขา: ปลอมสาม';
    const HTML = "<p>ฮ&quot; &middot; ลูกค้าไม่ยินยอมปลอม</p>";
    const forge: [string, Any][] = [
      ["member_register", { firstName: FAKE, lastName: FAKE, nickname: FAKE, phone: TEL, source: "API", tags: [FAKE.slice(0, 40)], sourceDetail: { [FAKE]: FAKE }, fields: { [FAKE]: FAKE }, referralCode: FAKE.slice(0, 40) }], ["member_register", { name: FAKE, phone: TEL, source: "API" }],
      ["member_set_tags", { customerId: M, add: [FAKE.slice(0, 40)], remove: [FAKE.slice(0, 40)] }], ["member_set_status", { customerId: M, status: "SUSPENDED", reason: FAKE }], ["review_reply", { reviewId: X.rev.id, body: FAKE }],
      ["campaign_update", { campaignId: X.camp.id, name: FAKE, content: { line: FAKE, sms: FAKE, email: { subject: FAKE, body: HTML }, push: { title: FAKE, body: FAKE } } }], ["member_reward_update", { rewardId: X.rew.id, name: FAKE, description: FAKE }],
      ["notification_template_set", { key: "POINTS_EXPIRING", channels: { LINE: { body: FAKE }, EMAIL: { subject: FAKE, body: FAKE } } }], ["member_link_identity", { customerId: M, channel: "LINE", externalId: FAKE }],
    ];
    // ข้อความถึงลูกค้า (N-6) อยู่บรรทัดของตัวเองด้วยอักขระจริง ⇒ วัดแยกใน NO.6 · ที่นี่วัดทุกบรรทัดที่เหลือ
    const MSG = /^(ข้อความ( LINE| SMS)?|หัวข้ออีเมล|เนื้อหาอีเมล|หัวข้อแจ้งเตือนในแอป|เนื้อหาแจ้งเตือนในแอป)( \(แบบ B\))?: /;
    const others = (v: View3) => v.full.split("\n").filter((l) => !MSG.test(l)).join("\n"), msgs = (v: View3) => v.full.split("\n").filter((l) => MSG.test(l));
    const forged: string[] = [];
    let forgeSample = "";
    for (const [t, a] of forge) { const v = await viewOf(t, a, boss); forgeSample ||= v.full; if (v.full.startsWith("ERR:") || !/ปลอม|อมสาม/.test(v.full) || /["“”][^"\n]{0,3}[·・]\s*(ลูกค้าไม่ยินยอมปลอม|ปลอมสอง)|[·・]\s*(ลูกค้าไม่ยินยอมปลอม|ปลอมสอง)|\nสาขา: ปลอมสาม|ฮ["“”]/.test(`${others(v)}\n${v.pub}`) || /\nสาขา: ปลอมสาม/.test(v.full)) forged.push(`${t}: ${v.full}`); }
    chk("AICM-NO.5", `ข้อความที่ผู้เรียกพิมพ์ (ชื่อ แท็ก เหตุผล ช่องของร้าน ชื่อช่อง) ปิดเครื่องหมายคำพูดหรือสร้างตัวคั่น/บรรทัดของการ์ดไม่ได้ (${forge.length} คำสั่ง)`, forged.length === 0, "แต่งบรรทัดไม่ได้", forged.join(" | "), "MAJOR");
    // N-3: อักขระหน้าตาเหมือน — ทีละตัว ผ่านชื่อ เหตุผล และชื่อช่อง
    const TWINS = { คั่น: "\u0387\u2e31\u318d\u25cf\u00b7\u2022\u2027\u2219\u22c5\u30fb\uff65\ua78f\u2218\u25e6\u25aa\u2024", คำพูด: "\u02ba\u2036\u275d\u275e\u301d\u301e\u201c\u201d\u2033\u3003\uff02\u00ab\u00bb" };
    const twin: string[] = [];
    for (const [l, cs] of Object.entries(TWINS)) for (const c of cs) {
      const T1 = `ฮ${c} สาขา${c}กำหนดน้ำ`;
      for (const v of [await viewOf("member_register", { name: T1, phone: TEL, source: "API", fields: { [`ช่อง${c}`]: T1 } }, boss), await viewOf("member_set_status", { customerId: M, status: "SUSPENDED", reason: T1 }, boss)])
        if (v.full.startsWith("ERR:") || !v.full.includes("กำหนดน้ำ") || new RegExp(`ฮ${c}|สาขา${c}|ช่อง${c}`).test(`${v.full}\n${v.pub}`)) twin.push(`${l} U+${c.charCodeAt(0).toString(16)}: ${v.full}`);
    }
    chk("AICM-NO.7", "ตัวคั่น/เครื่องหมายคำพูดหน้าตาเหมือน (29 ตัว) ในค่าที่ผู้เรียกพิมพ์ถูกแทนทุกตัว · สระอำไม่ถูกแตะ", twin.length === 0, "ถูกแทน", `${twin.length} จุด: ${twin.slice(0, 12).join(" | ")}`, "MAJOR");
    // N-6: ข้อความที่ลูกค้าจะได้รับจริง — เครื่องหมายตรงของจริง อยู่บรรทัดรายละเอียดของตัวเอง หลังเป้าหมาย ไม่ขึ้นหัว/publicHead
    const REAL = 'พิมพ์ “ลด 10%” · วันนี้ ● "ด่วน"', LONG = `${"ย".repeat(120)}ท้ายสุด`;
    const real: [string, View3, string[], string][] = [
      ["แคมเปญ", await viewOf("campaign_update", { campaignId: X.camp.id, content: { line: REAL, sms: REAL, email: { subject: REAL, body: REAL }, push: { title: REAL, body: REAL } }, variantB: { line: REAL } }, boss), ["ข้อความ LINE", "ข้อความ SMS", "หัวข้ออีเมล", "เนื้อหาอีเมล", "หัวข้อแจ้งเตือนในแอป", "เนื้อหาแจ้งเตือนในแอป", "ข้อความ LINE (แบบ B)"], X.camp.name],
      ["แม่แบบแจ้งเตือน", await viewOf("notification_template_set", { key: "POINTS_EXPIRING", channels: { LINE: { body: REAL }, EMAIL: { subject: REAL, body: REAL }, PUSH: { title: REAL, body: REAL } } }, boss), ["ข้อความ LINE", "หัวข้ออีเมล", "เนื้อหาอีเมล", "หัวข้อแจ้งเตือนในแอป", "เนื้อหาแจ้งเตือนในแอป"], "POINTS_EXPIRING"],
      ["ตอบรีวิว", await viewOf("review_reply", { reviewId: X.rev.id, body: REAL }, boss), ["ข้อความ"], "4 ดาว"], ["ข้อความกับบัตรของขวัญ", await viewOf("member_giftcards_sell", { ...sellTo(M, M), message: REAL }, boss), ["ข้อความ"], "ขาย"],
    ];
    const realBad = real.filter(([, v, labels, target]) => v.full.startsWith("ERR:") || msgs(v).join("\n") !== labels.map((l) => `${l}: ${REAL}`).join("\n") || !v.full.endsWith(msgs(v).join("\n")) || !v.head.includes(target) || [v.head, v.pub].some((x) => x.includes("ด่วน"))).map(([l, v]) => `${l}: ${v.full}`);
    const longT = await viewOf("notification_template_set", { key: "POINTS_EXPIRING", channels: { LINE: { body: LONG } } }, boss);
    chk("AICM-NO.6", "ข้อความที่ลูกค้าจะได้รับ (แคมเปญ · แม่แบบแจ้งเตือน · ตอบรีวิว · บัตรของขวัญ): คนยืนยันเห็นอักขระจริงครบไม่ตัด อยู่บรรทัดของตัวเองท้ายการ์ด · หัว/publicHead ไม่มีข้อความ", realBad.length === 0 && longT.full.includes(LONG), "อักขระจริง", realBad.join(" | ") || longT.full, "MAJOR");
    console.log(`  ตัวอย่างการ์ด (รอบแก้ที่เก้า):\n${[named[0]![1].full, real[0]![1].full, real[2]![1].full].map((x) => `    ${x.replace(/\n/g, "\n      ")}`).join("\n")}`);
    // CS: ที่มาของความยินยอมที่ถูกบันทึกจริงในฐาน (มติเจ้าของ 26 ธ.ค.) — แยกตามทางที่เรียก
    const { memberApiKeyActor } = (await import("@/lib/modules/member/api/actor")) as Any, { runOpAsActor } = (await import("@/lib/api/run")) as Any;
    const createOp = reg.MEMBER_OPS.find((o: Any) => o.id === "members.create");
    let seq = 0;
    const who = (x: Any) => ({ firstName: "ลูกค้า", phone: `08${String(Date.now() + ++seq).slice(-8)}`, source: "API", ...x });
    const rowsAt = async (phone: string) => { const c = await P.customer.findFirst({ where: { tenantId: X.t, phone }, select: { id: true } }); return c ? (await P.memberConsent.findMany({ where: { customerId: c.id }, orderBy: { channel: "asc" } })).map((r: Any) => `${r.channel}:${r.granted}:${r.source}`).join(" ") : "ไม่มีสมาชิก"; };
    const scopes = ["member.customer.read", "member.customer.create", "member.customer.update"];
    const direct = async (actor: Any, x: Any) => { const input = who(x); await runOpAsActor(createOp, actor, { input, params: {}, requestId: `qc-cs-${seq}` }); return rowsAt(input.phone); };
    const restKey = memberApiKeyActor({ tenantId: X.t, systemId: X.s, keyId: "qc-cs-key", keyName: "QC", scopes });
    const inApp = { ...mt.userActor(X.t, X.s, { role: "OWNER", unitAccess: ["*"], permissions: {} }, X.u), via: "app" };
    const bossM = { role: "OWNER", unitAccess: ["*"], permissions: {} };
    // AI ภายนอกเสนอ (คีย์ API · แอปที่เชื่อมในนามคน) → คนกดยืนยัน
    const offered = async (actor: Any, x: Any) => { const input = who(x); const o = await run(X.t, actor, "member_register", input); const e = o.proposalId ? await exec(X.t, bossM, X.u, String(o.proposalId)) : null; return e?.ok ? rowsAt(input.phone) : `ERR:${JSON.stringify([o, e]).slice(0, 300)}`; };
    const csKey = await ((await import("@/lib/api-keys/service")) as Any).createApiKey({ tenantId: X.t }, "QC CS", { scopes, systemId: X.s });
    await P.apiKey.update({ where: { id: csKey.id }, data: { mcpEnabledAt: new Date() } });
    const mcpKey = actorMod.aiApiKeyActor({ tenantId: X.t, keyId: csKey.id, scopes, systemId: X.s }), mcpUser = actorMod.aiMemberActor(X.t, X.u, bossM);
    const SW = { marketingConsent: true }, EACH = { consents: [{ channel: "SMS", granted: false }, { channel: "LINE", granted: true }] }, OWN = { marketingConsent: true, consents: [{ channel: "SMS", granted: true, source: "STAFF" }] };
    const cs = { restSw: await direct(restKey, SW), restEach: await direct(restKey, EACH), restOwn: await direct(restKey, OWN), keySw: await offered(mcpKey, SW), keyEach: await offered(mcpKey, EACH), keyOwn: await offered(mcpKey, OWN), userSw: await offered(mcpUser, SW), userOwn: await offered(mcpUser, OWN), none: await offered(mcpUser, {}), appSw: await direct(inApp, SW), appEach: await direct(inApp, EACH), appOwn: await direct(inApp, OWN) };
    const all3 = (src: string) => `EMAIL:true:${src} PUSH:true:${src} SMS:true:${src}`, two = (src: string) => `LINE:true:${src} SMS:false:${src}`;
    chk("AICM-CS.1", "คีย์ API ตรง · ข้อเสนอจากคีย์ API · ข้อเสนอจากแอปที่เชื่อมในนามคน: ไม่ส่งที่มา = บันทึก API (ผ่านระบบภายนอก) ทุกช่องทาง · ไม่มีความยินยอม = ไม่มีแถว", [cs.restSw, cs.keySw, cs.userSw].every((x) => x === all3("API")) && [cs.restEach, cs.keyEach].every((x) => x === two("API")) && cs.none === "", "API", JSON.stringify(cs), "CRITICAL");
    chk("AICM-CS.2", "ผู้เรียกภายนอกอ้าง STAFF ตอนสมัคร (คีย์ตรง · ข้อเสนอจากคีย์ · ข้อเสนอในนามคน) = บันทึก API ทุกช่อง ไม่ตอบ error", [cs.restOwn, cs.keyOwn, cs.userOwn].every((x) => x === all3("API")), "API", JSON.stringify(cs), "CRITICAL");
    chk("AICM-CS.3", "พนักงานกดสมัครเองในแอป: คงค่าเดิม SIGNUP_FORM · ส่งที่มาเอง = ค่านั้น", cs.appSw === all3("SIGNUP_FORM") && cs.appEach === two("SIGNUP_FORM") && cs.appOwn === "EMAIL:true:SIGNUP_FORM PUSH:true:SIGNUP_FORM SMS:true:STAFF", "SIGNUP_FORM", JSON.stringify(cs), "CRITICAL");
    // บันทึกความยินยอมรายช่อง: ภายนอกอ้างค่าใดก็ได้ API · คนกดในแอป = ค่าที่จอส่ง
    const setOp = reg.MEMBER_OPS.find((o: Any) => o.id === "consents.set");
    const sets: Record<string, string> = {};
    const lineOf = async (id: string) => { const c = await P.memberConsent.findFirst({ where: { customerId: id, channel: "SMS" } }); return c ? `${c.granted}:${c.source}` : "ไม่มีแถว"; };
    const fresh = async () => (await P.customer.create({ data: { tenantId: X.t, memberSystemId: X.s, name: "ลูกค้าความยินยอม", memberCode: `CS${++seq}${String(Date.now()).slice(-6)}`, source: "API" } })).id as string;
    for (const v of ["STAFF", "SIGNUP_FORM", "CUSTOMER_SELF", "LIFF", "IMPORT", "API"]) {
      const input = { channel: "SMS", granted: true, source: v };
      for (const [k, actor] of [["rest", restKey], ["app", inApp]] as const) { const id = await fresh(); await runOpAsActor(setOp, actor, { input, params: { id }, requestId: `qc-cs-${++seq}` }); sets[`${k} ${v}`] = await lineOf(id); }
      if (v !== "STAFF") continue;
      for (const [k, actor] of [["key", mcpKey], ["user", mcpUser]] as const) { const id = await fresh(); const o = await run(X.t, actor, "member_consent_set", { customerId: id, ...input }); const e = o.proposalId ? await exec(X.t, bossM, X.u, String(o.proposalId)) : null; sets[`${k} ${v}`] = e?.ok ? await lineOf(id) : `ERR:${JSON.stringify([o, e]).slice(0, 300)}`; }
    }
    chk("AICM-CS.4", "บันทึกความยินยอมรายช่อง: คีย์ตรง (6 ค่า) · ข้อเสนอจากคีย์ · ข้อเสนอในนามคน = บันทึก API เสมอ", Object.entries(sets).filter(([k]) => !k.startsWith("app")).every(([, x]) => x === "true:API") && Object.keys(sets).length === 14, "API", JSON.stringify(sets), "CRITICAL");
    chk("AICM-CS.5", "บันทึกความยินยอมรายช่อง: คนในแอป (แยกด้วยทางเข้าที่ระบบตั้งเอง) = ค่าที่จอส่ง", ["STAFF", "SIGNUP_FORM", "CUSTOMER_SELF", "LIFF", "IMPORT", "API"].every((v) => sets[`app ${v}`] === `true:${v}`), "ค่าเดิม", JSON.stringify(sets), "CRITICAL");
    // รอบแก้ที่สิบสอง (E): ค่านอกรายการไม่ถูกเพิกเฉยเงียบ (422 · ไม่มีอะไรถูกเขียน) · บันทึกรายช่องไม่ต้องส่งที่มา
    const { mapError } = (await import("@/lib/api/respond")) as Any;
    const BAD = { consents: [{ channel: "LINE", granted: true, source: "MADE_UP" }] };
    const badPhone = who(BAD);
    const badRest = await runOpAsActor(createOp, restKey, { input: badPhone, params: {}, requestId: "qc-cs-bad" }).then(() => "ok", (e: Any) => `${mapError(e).status} ${mapError(e).message_th}`);
    const noSrc: Record<string, string> = {};
    { const id = await fresh(); await runOpAsActor(setOp, restKey, { input: { channel: "SMS", granted: true }, params: { id }, requestId: "qc-cs-none" }); noSrc.rest = await lineOf(id); }
    { const id = await fresh(); const o = await run(X.t, mcpKey, "member_consent_set", { customerId: id, channel: "SMS", granted: true }); const e = o.proposalId ? await exec(X.t, bossM, X.u, String(o.proposalId)) : null; noSrc.key = e?.ok ? await lineOf(id) : `ERR:${JSON.stringify([o, e]).slice(0, 300)}`; }
    const badOffer = await offered(mcpKey, BAD), badSet = await run(X.t, mcpKey, "member_consent_set", { customerId: X.cust.id, channel: "SMS", granted: true, source: "MADE_UP" });
    chk("AICM-CS.6", "ที่มานอกรายการ: คีย์ตรง = 422 ไม่มีสมาชิกเกิด · ใบเสนอสมัครกดแล้วไม่สำเร็จ · เครื่องมือบันทึกรายช่องไม่รับ · ไม่ส่งที่มาตอนบันทึกรายช่อง = API", badRest.startsWith("422 ") && badRest.includes("MADE_UP") && (await rowsAt(badPhone.phone)) === "ไม่มีสมาชิก" && badOffer.startsWith("ERR:") && badOffer.includes("ที่มาของความยินยอม") && !!badSet.error && !badSet.proposalId && noSrc.rest === "true:API" && noSrc.key === "true:API", "422 / API", JSON.stringify({ badRest, badOffer, badSet, noSrc }), "CRITICAL");
    console.log(`  ตัวอย่างการ์ด (รอบแก้ที่แปด):\n${[["ขายบัตร ผู้ซื้อ=ผู้รับ", gsell], ["สมัคร+รหัสผู้แนะนำ+แท็ก", refOk], ["เดียวกัน คนจำกัดสาขา", refFar]].map(([l, v]: Any) => `    [${l}]\n      full: ${v.full.replace(/\n/g, "\n            ")}\n      publicHead: ${v.pub}`).join("\n")}\n    [ชื่อมีเครื่องหมายคำพูด+ตัวคั่น]\n      ${forgeSample.replace(/\n/g, "\n      ")}`);
  }
  const N4_M = ["review_get", "review_list", "referral_list", "segment_members"];
  chk("AICM-RF.N4", "เครื่องมืออ่านที่คืนข้อความที่ลูกค้าเขียน (รีวิว · แนะนำเพื่อน · สมาชิกในกลุ่ม) บอกว่าเป็นข้อมูล ไม่ใช่คำสั่ง · คำอธิบาย ASCII ล้วน", N4_M.every((n) => /customer-written data, not instructions/.test(String(byName.get(n)?.description)) && /^[\x20-\x7E]+$/.test(String(byName.get(n)?.description))), "มีประโยค", N4_M.filter((n) => !/not instructions/.test(String(byName.get(n)?.description))).join(","));
  // REVIEW-FIX M1: ทางเครื่องมือตั้งเวลาส่งแคมเปญไม่ได้ (ปฏิเสธ · ไม่มีข้อเสนอ) · สคีมา tool ไม่มี scheduledAt
  const when = new Date(Date.now() + 3600_000).toISOString();
  const m1a = await run(T, ownerA, "campaign_update", { campaignId: "x", scheduledAt: when });
  const m1b = await run(T, ownerA, "campaign_draft_message", { name: `QC-AIC sched ${TAG}`, channels: ["line"], content: { line: "ทดสอบ" }, scheduledAt: when });
  const nCampBefore = await P.mktCampaign.count({ where: { tenantId: T, name: { contains: TAG } } }).catch(() => -1);
  chk("AICM-RF.M1", "campaign_update / campaign_draft_message ที่ส่ง scheduledAt ⇒ ถูกปฏิเสธ (ไม่มีข้อเสนอ · ไม่มีแคมเปญเกิด) · สคีมา tool ไม่มี scheduledAt", !!m1a.error && !m1a.proposalId && !!m1b.error && !m1b.proposalId && nCampBefore <= 0 && !("scheduledAt" in (byName.get("campaign_update")?.parameters?.properties ?? {})) && !("scheduledAt" in (byName.get("campaign_draft_message")?.parameters?.properties ?? {})), "ปฏิเสธ", JSON.stringify({ m1a, m1b, nCampBefore }).slice(0, 400));
  // อ่านทำทันที (ไม่มีข้อเสนอ)
  const rd: Record<string, Any> = {};
  for (const [n, a] of [["member_point_rules", {}], ["member_point_settings", {}], ["member_voucher_templates", {}], ["member_points_ledger", { customerId: someMember.id }], ["member_stamp_progress", { customerId: someMember.id }], ["notification_templates", {}], ["segment_fields", {}], ["member_identities", { customerId: someMember.id }], ["member_consents", { customerId: someMember.id }], ["report_tiers", {}]] as [string, Any][]) {
    rd[n] = J(await tools.runTool({ tenantId: T, actor: ownerA }, n, a));
  }
  const readBad = Object.entries(rd).filter(([, v]) => v.error || v.proposalId);
  note("R", "อ่าน 10 ตัว (กฎแต้ม · ค่าตั้งแต้ม · แบบ voucher · ประวัติแต้ม · แสตมป์ · ข้อความแจ้งเตือน · ฟิลด์กลุ่ม · บัญชีแชท · ความยินยอม · รายงานระดับ)", readBad.length === 0, readBad.map(([k, v]) => `${k}:${JSON.stringify(v).slice(0, 120)}`).join(" | ") || "ok");
  for (const x of e2e) chk(`AICM-S3.${x.id}`, `ทางผู้ช่วย ${x.tool}: เสนอ → เจ้าของร้านยืนยัน → มีผลจริงในฐาน`, x.ok, "มีผล", x.detail);
  chk("AICM-S3.0", "ตัวอย่างทางผู้ช่วยครบ ≥ 12 เครื่องมือเขียนใหม่ที่ผ่าน + อ่าน", e2e.filter((x) => x.ok && x.id !== "R").length >= 12, "≥12", String(e2e.filter((x) => x.ok).length));
  chk("AICM-S3.99", "คืนค่าตั้งรีวิวเดิมสำเร็จ", restoreRev.r.ok, "ok", JSON.stringify(restoreRev.r), "MINOR");

  // ═══ S4 สิทธิ์ ═══
  const before4 = await P.reward.count({ where: { tenantId: T } });
  const p4 = await run(T, thanaA, "member_reward_create", { name: `QC-AIC ห้าม ${TAG}`, kind: "ITEM", pointsCost: 1 });
  const e4 = p4.proposalId ? await exec(T, thanaM, thanaId, String(p4.proposalId)) : { ok: false, note: `refused at offer: ${p4.error}` };
  const after4 = await P.reward.count({ where: { tenantId: T } });
  chk("AICM-S4.1", "พนักงาน (ไม่มี member.loyalty.manage) เสนอสร้างของรางวัลได้แต่กดยืนยันไม่ผ่าน (หรือถูกปฏิเสธตั้งแต่เสนอ) · ไม่มีแถวเกิด", e4.ok === false && after4 === before4, "ปฏิเสธ", `${JSON.stringify(p4).slice(0, 160)} exec=${JSON.stringify(e4)} ${before4}→${after4}`);
  const ptsBefore = J(await tools.runTool({ tenantId: T, actor: ownerA }, "member_point_settings", {}));
  const p42 = await run(T, mgrA, "member_point_settings_set", { burnMinPoints: 4321 });
  const e42 = p42.proposalId ? await exec(T, mgrM, mgrId, String(p42.proposalId)) : { ok: false, note: `refused at offer: ${p42.error}` };
  const ptsAfter = J(await tools.runTool({ tenantId: T, actor: ownerA }, "member_point_settings", {}));
  chk("AICM-S4.2", "ผู้จัดการ (ไม่ได้รับมอบ member.settings.manage — §6.1) เปลี่ยนค่าตั้งแต้มผ่านเลขาไม่ได้ · ค่าเดิมไม่เปลี่ยน", e42.ok === false && JSON.stringify(ptsBefore) === JSON.stringify(ptsAfter), "ปฏิเสธ", `exec=${JSON.stringify(e42)}`);
  const r43 = J(await tools.runTool({ tenantId: T, actor: thanaA }, "member_point_rules", {}));
  const r43b = J(await tools.runTool({ tenantId: T, actor: mgrA }, "member_voucher_templates", {}));
  chk("AICM-S4.3", "อ่านด้วยคีย์จัดการ: พนักงานไม่มี settings.manage อ่านกฎแต้มไม่ได้ (ผู้ช่วยไม่ขยายสิทธิ์) · ผู้จัดการอ่านแบบ voucher ได้ (promo.manage โดยปริยาย)", !!r43.error && !r43b.error, "ตามสิทธิ์", `thana=${JSON.stringify(r43).slice(0, 160)} mgr=${JSON.stringify(r43b).slice(0, 120)}`);

  // ═══ S5 ข้ามร้าน ═══
  const mkShop = async (label: string) => {
    const tid = (await P.tenant.create({ data: { name: label, slug: `qc-aicm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, status: "ACTIVE", enabledModules: [] } })).id as string;
    tenantsToPurge.push(tid);
    const u = await P.user.create({ data: { email: `qc-aicm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@qc.local`, name: `เจ้าของ ${label}` } });
    usersToDelete.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
    for (const t of ["MEMBER", "POINT", "REWARD", "COUPON"]) await P.appSystem.create({ data: { tenantId: tid, type: t, name: `${t} ${label}` } });
    return { tid, ownerId: u.id as string, m: { role: "OWNER", unitAccess: ["*"], permissions: {} } };
  };
  const B = await mkShop(`QC AIC สมาชิก ร้าน B ${TAG}`);
  const ownerB = actorMod.aiMemberActor(B.tid, B.ownerId, B.m);
  const x1 = J(await tools.runTool({ tenantId: B.tid, actor: ownerB }, "member_points_ledger", { customerId: someMember.id }));
  const x1b = J(await tools.runTool({ tenantId: B.tid, actor: ownerB }, "member_tier_rules", { tierId: tier?.id ?? "x" }));
  chk("AICM-S5.1", "ร้าน B อ่านด้วย id ของร้าน A (ประวัติแต้มของสมาชิก = ว่าง · ระดับ = ไม่พบ) — ไม่รั่วข้อมูลของร้าน A", (!!x1.error || (Array.isArray(x1.items) && x1.items.length === 0 && Number(x1.total ?? 0) === 0)) && !!x1b.error, "ไม่พบ/ว่าง", `${JSON.stringify(x1).slice(0, 150)} | ${JSON.stringify(x1b).slice(0, 150)}`);
  const vtBefore = vt ? (await P.voucherTemplate.findFirst({ where: { id: vt.id }, select: { active: true } }))?.active : null;
  const x2 = vt ? await run(B.tid, ownerB, "member_voucher_template_toggle", { templateId: vt.id, active: true }) : {};
  const x2e = x2.proposalId ? await exec(B.tid, B.m, B.ownerId, String(x2.proposalId)) : { ok: false, note: x2.error };
  const vtAfter = vt ? (await P.voucherTemplate.findFirst({ where: { id: vt.id }, select: { active: true } }))?.active : null;
  const x3 = await run(B.tid, ownerB, "member_set_status", { customerId: victim.id, status: "SUSPENDED", reason: "ข้ามร้าน" });
  const x3e = x3.proposalId ? await exec(B.tid, B.m, B.ownerId, String(x3.proposalId)) : { ok: false, note: x3.error };
  const victimSt = (await P.customer.findFirst({ where: { id: victim.id }, select: { status: true } }))?.status;
  chk("AICM-S5.2", "ข้อเสนอของร้าน B ที่ชี้แบบ voucher / สมาชิกของร้าน A: กดแล้วไม่ผ่าน · แถวร้าน A ไม่เปลี่ยน", !!vt && x2e.ok === false && vtBefore === vtAfter && x3e.ok === false && victimSt === "ACTIVE", "ไม่มีผล", `x2e=${JSON.stringify(x2e)} ${vtBefore}→${vtAfter} x3e=${JSON.stringify(x3e)} st=${victimSt}`);
  const ownerAonB = await exec(B.tid, ownerM, ownerId, String(x3.proposalId ?? ""));
  chk("AICM-S5.3", "เจ้าของร้าน A กดข้อเสนอของร้าน B ไม่ได้ (ข้อเสนอผูกร้าน)", ownerAonB.ok === false, "ปฏิเสธ", JSON.stringify(ownerAonB));

  // ═══ S6 MCP ═══
  const ak = (await import("@/lib/api-keys/service")) as Any;
  const scopesMod = (await import("@/lib/api-keys/scopes")) as Any;
  const rl = (await import("@/lib/core/rate-limit")) as Any;
  const route = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const mkKey = async (tid: string, name: string, scopes: string[], sys: string | null) => {
    const k = await ak.createApiKey({ tenantId: tid }, name, { scopes, ...(sys ? { systemId: sys } : {}) });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    cleanup.push(() => P.apiKey.deleteMany({ where: { id: k.id } }));
    return k;
  };
  const kAdmin = await mkKey(T, `QC AIC member admin ${TAG}`, scopesMod.expandBundles(["member-admin"]), SYS);
  const kRead = await mkKey(T, `QC AIC member read ${TAG}`, scopesMod.expandBundles(["member-read"]), SYS);
  const bSys = (await P.appSystem.findFirst({ where: { tenantId: B.tid, type: "MEMBER" }, select: { id: true } })).id;
  const kB = await mkKey(B.tid, `QC AIC member B ${TAG}`, scopesMod.expandBundles(["member-admin"]), bSys);
  let rid = 0;
  const mcp = async (k: Any, method: string, params: Any = {}) => {
    rl.resetRateLimit?.(`apiv1:${k.id}`);
    const res: Response = await route.POST(new Request("http://qc.local/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json", accept: "application/json, text/event-stream", "user-agent": "qc-aic/1.0" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method, params }) }));
    const text = await res.text();
    return { status: res.status, json: J(text) };
  };
  const listNames = async (k: Any) => ((await mcp(k, "tools/list")).json?.result?.tools ?? []).map((t: Any) => t.name as string);
  const adminNames: string[] = await listNames(kAdmin);
  const readNames: string[] = await listNames(kRead);
  const SAMPLE = ["member_reward_create", "member_voucher_template_create", "member_tier_rules_set", "campaign_preview", "journey_create", "member_point_rules", "review_request", "segment_delete", "member_set_status", "report_cohort", "member_source_link_create", "notification_template_set"];
  // เครื่องมือที่แพลตฟอร์มตัดออกจาก MCP โดยตั้งใจ (เช่น review_summary = โมเดลของเราคิดแทน) — ต้องไม่โผล่ ไม่ใช่ "ขาด"
  const { MCP_EXCLUDED_TOOLS } = (await import("@/lib/mcp/tools" as string)) as { MCP_EXCLUDED_TOOLS: ReadonlySet<string> };
  const newTools = infos.filter((t) => t.name !== "member_search" && !MCP_EXCLUDED_TOOLS.has(t.name)).map((t) => t.name);
  chk("AICM-S6.1", `MCP tools/list (คีย์ member-admin) มีเครื่องมือตัวอย่าง ${SAMPLE.length} ตัว และเครื่องมือของทะเบียนสมาชิกที่คีย์ได้ scope ทุกตัว · ไม่มีชื่อเครื่องมือรุ่นแรกที่ไม่มี scope`, SAMPLE.every((n) => adminNames.includes(n)) && newTools.filter((n) => mt.memberToolAllowedForScopes(n, kAdmin.scopes ?? scopesMod.expandBundles(["member-admin"]))).every((n) => adminNames.includes(n)) && !adminNames.includes("point_adjust") && !adminNames.some((n) => MCP_EXCLUDED_TOOLS.has(n)), "ครบ", `missing=${[...new Set([...SAMPLE, ...newTools])].filter((n) => !adminNames.includes(n)).join(",")} total=${adminNames.length}`);
  chk("AICM-S6.2", "คีย์อ่านอย่างเดียว (member-read): ไม่เห็นเครื่องมือเขียนใหม่ (member_reward_create · member_tier_rules_set · journey_create) แต่เห็นเครื่องมืออ่านที่ scope ครอบ (report_cohort)", !readNames.includes("member_reward_create") && !readNames.includes("member_tier_rules_set") && !readNames.includes("journey_create") && readNames.includes("report_cohort"), "ตาม scope", `read=${readNames.length} hasCreate=${readNames.includes("member_reward_create")}`);
  const mName = `QC-AIC mcp voucher ${TAG}`;
  const c1 = await mcp(kAdmin, "tools/call", { name: "member_voucher_template_create", arguments: { name: mName, kind: "PERCENT", value: 10, validDays: 14, origin: "API" } });
  const c1text = JSON.stringify(c1.json?.result ?? c1.json);
  const pidM = (c1text.match(/c[a-z0-9]{20,}/g) ?? []).find(Boolean);
  const mProp = await P.aiProposal.findFirst({ where: { tenantId: T, kind: mt.memberKindOf("vouchers.templates.create"), summary: { contains: mName } }, orderBy: { createdAt: "desc" }, select: { id: true, status: true } });
  const beforeMcp = await P.voucherTemplate.count({ where: { tenantId: T, name: mName } });
  const eM = mProp ? await exec(T, ownerM, ownerId, mProp.id) : { ok: false, note: "no proposal" };
  const vtM = await P.voucherTemplate.findFirst({ where: { tenantId: T, name: mName }, select: { id: true, kind: true, value: true } });
  if (vtM) cleanup.push(() => P.voucherTemplate.deleteMany({ where: { id: vtM.id } }));
  chk("AICM-S6.3", "MCP tools/call เขียน (member_voucher_template_create) = ข้อเสนอ PENDING ไม่มีแถว → เจ้าของร้านกดยืนยันในแอป → แบบ voucher เกิดจริง", c1.status === 200 && mProp?.status === "PENDING" && beforeMcp === 0 && eM.ok === true && vtM?.value === 10, "ข้อเสนอ→มีผล", `status=${c1.status} prop=${JSON.stringify(mProp)} before=${beforeMcp} exec=${JSON.stringify(eM)} pid=${pidM}`);
  const c2 = await mcp(kAdmin, "tools/call", { name: "member_point_rules", arguments: {} });
  chk("AICM-S6.4", "MCP tools/call อ่าน (member_point_rules) = ข้อมูลทันที (ไม่มีข้อเสนอ)", c2.status === 200 && c2.json?.result?.isError !== true && !/proposalId/.test(JSON.stringify(c2.json)), "ข้อมูล", JSON.stringify(c2.json).slice(0, 200));
  const c3 = await mcp(kRead, "tools/call", { name: "member_reward_create", arguments: { name: "x", kind: "ITEM", pointsCost: 1 } });
  chk("AICM-S6.5", "คีย์อ่านอย่างเดียวเรียกเครื่องมือเขียนผ่าน MCP = ปฏิเสธ (ไม่มีข้อเสนอ)", c3.json?.result?.isError === true || typeof c3.json?.error?.code === "number", "ปฏิเสธ", JSON.stringify(c3.json).slice(0, 200));
  const rwBefore = reward ? (await P.reward.findFirst({ where: { id: reward.id }, select: { active: true } }))?.active : null;
  await mcp(kB, "tools/call", { name: "member_reward_toggle", arguments: { rewardId: reward?.id ?? "x", active: true } });
  const bProp = await P.aiProposal.findFirst({ where: { tenantId: B.tid, kind: mt.memberKindOf("rewards.toggle") }, orderBy: { createdAt: "desc" }, select: { id: true } });
  const eB = bProp ? await exec(B.tid, B.m, B.ownerId, bProp.id) : { ok: false, note: "no proposal" };
  const rwAfter = reward ? (await P.reward.findFirst({ where: { id: reward.id }, select: { active: true } }))?.active : null;
  chk("AICM-S6.6", "MCP ข้ามร้าน: คีย์ร้าน B เสนอเปิดของรางวัลของร้าน A → เจ้าของร้าน B กด = ไม่ผ่าน · ของรางวัลร้าน A ไม่เปลี่ยน", eB.ok === false && rwBefore === rwAfter && !!reward, "ไม่มีผล", `exec=${JSON.stringify(eB)} ${rwBefore}→${rwAfter}`);
  const stayNames = ["campaign_send", "member_export", "members_export", "privacy_erase", "member_privacy_erase", "apikeys_create", "member_api_key_create", "webhooks_create", "member_webhook_create"];
  chk("AICM-S6.7", "MCP ไม่มีเครื่องมือของรายการไม่เปิด (ส่งแคมเปญ · ส่งออกรายชื่อ · ลบ PDPA · คีย์ API · webhook) และไม่มีเครื่องมือใดในรายการที่ผูก op ไม่เปิด", stayNames.every((n) => !adminNames.includes(n)) && adminNames.every((n) => { const t = byName.get(n); return !t || !notExposedIds.includes(t.opId); }), "ไม่มี", adminNames.filter((n) => /send|export|erase|key|webhook/.test(n)).join(","));
} catch (e) {
  console.error(e);
  chk("AICM-FATAL", "ข้อสอบรันจบ", false, "ไม่ล้ม", e instanceof Error ? `${e.message}\n${e.stack?.split("\n").slice(0, 4).join(" | ")}` : String(e));
} finally {
  for (const f of cleanup.reverse()) await f().catch(() => null);
  for (const t of tenantsToPurge) await purgeTenant(t).catch(() => null);
  if (usersToDelete.length) await P.user.deleteMany({ where: { id: { in: usersToDelete } } }).catch(() => null);
  const passed = cks.filter((c) => c.ok).length;
  const findings = cks.filter((c) => !c.ok).map((c) => ({ id: c.id, sev: c.sev }));
  console.log(`\nผ่าน ${passed}/${cks.length}${findings.length ? ` · ตก ${findings.map((f) => f.id).join(" ")}` : ""}`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed, findings })}`);
  await prisma.$disconnect();
  process.exit(findings.length ? 1 : 0);
}
