// QC — ACC T7.1/T7.2: เลขาครอบคลุมคำสั่งบัญชีทุกตัว (ทะเบียน `ACCOUNT_OPS` + `api/assistant-coverage.ts`)
//   C1 ทุก op มีสถานะ (tool ของตัวเอง · ผ่านเครื่องมืออื่น · ไม่เปิด + เหตุผล) — ไม่มี "ยังไม่ตัดสิน"
//   C2 op เขียน/อันตรายที่เปิด ต้องเป็นข้อเสนอ (ไม่ทำทันที) · op อ่านไม่เป็นข้อเสนอ · อันตราย = ยืนยันสองชั้น
//   C3 ทุก tool อยู่ในสกิลพอดี 1 สกิล และเป็นสกิลที่ op ประกาศ · ขนาดสกิลย่อยไม่เกินเพดาน
//   C4 ตารางความครอบคลุม (ledger/wo-notes/T7.1-coverage.md) ตรงกับทะเบียน
//   C5 เครื่องมือใหม่ใช้ได้จริง: อ่าน (ชุดข้อมูล seed) · เขียน = ข้อเสนอ → เจ้าของยืนยัน → เกิดผลจริง (ร้านใหม่ ลบตอนจบ)
// MockProvider เสมอ (SHARK_AI_MOCK=1) — ไม่เรียกโมเดลจริง · ไม่มีการเรียกออกนอก
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI ??= "1"; // H1 ▸ ชุดนี้ใช้โมเดลจำลองของ AI ของเราเอง ◂
import { readFileSync } from "node:fs";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string }; QC: { expectedPath: string }; pinQcAccountClock: () => Promise<Date> };
accEnv.loadQcEnv();
await accEnv.pinQcAccountClock();
const { prisma } = await import("@/lib/core/db");
const sys = await import("@/lib/modules/system/service");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${a}`}`);
};
const E = JSON.parse(readFileSync(accEnv.QC.expectedPath, "utf8")) as Any;
const parse = (s: string): Any => { try { return JSON.parse(s); } catch { return { _raw: s }; } };
const qcOwner = (t: string) => ({ kind: "member" as const, tenantId: t, userId: "qc-owner", membership: { role: "OWNER" as const, unitAccess: ["*"], permissions: {} } });
/** เพดานเครื่องมือต่อสกิลย่อยของบัญชี (สกิลหลัก `account` คงชุดเดิมของ T0–T5) — บันทึกใน ledger/wo-notes/T7.md */
// ORACLE-EDIT (ACC T7.9 · 19 พ.ย.): เพดาน 40 → 25 เครื่องมือต่อสกิล (+ ≤8k token สคีมา) — คำขอบัญชีหนึ่งครั้งเคยกิน ~125k token เพราะสกิล account 107 ตัว (ledger/wo-notes/T7.9-token-cost.md)
const AREA_SKILL_MAX = 25;

let tid = "";
try {
  const reg = (await import("@/lib/modules/account/api/registry" as string)) as Any;
  const cov = (await import("@/lib/modules/account/api/assistant-coverage" as string)) as Any;
  const gen = (await import("./gen-account-ai-coverage.mts" as string)) as Any;
  const skills = (await import("@/lib/ai/skills" as string)) as Any;
  const tools = (await import("@/lib/ai/tools" as string)) as Any;
  const aops = (await import("@/lib/ai/account-ops" as string)) as Any;
  const access = (await import("@/lib/ai/tool-access" as string)) as Any;
  const proposals = (await import("@/lib/ai/proposals" as string)) as Any;
  const OPS = reg.ACCOUNT_OPS as Any[];

  // ═══ C1 ═══
  const st = OPS.map((o) => ({ o, s: cov.assistantStatusOf(o) }));
  const undecided = st.filter((x) => x.s.kind === "undecided").map((x) => x.o.id);
  chk("C1.1", `ทุก op (${OPS.length}) มีสถานะของเลขา — ไม่มี "ยังไม่ตัดสิน"`, undecided.length === 0, "0", undecided.join(","));
  const probs = gen.coverageProblems() as string[];
  chk("C1.2", "ทะเบียนสถานะไม่ขัดกัน (ไม่มีทั้ง tool และเหตุผล · ไม่มี id ค้าง · เครื่องมือที่อ้างมีจริง · เหตุผลไม่ว่าง)", probs.length === 0, "0", probs.slice(0, 5).join(" | "));
  const notExp = st.filter((x) => x.s.kind === "not_exposed");
  chk("C1.3", "ทุก op ที่ไม่เปิดมีเหตุผลภาษาไทย", notExp.every((x) => /[ก-๙]/.test(x.s.reasonTh)), "ไทยครบ", notExp.filter((x) => !/[ก-๙]/.test(x.s.reasonTh)).map((x) => x.o.id).join(","));
  const mustOpen = ["reconcile.get", "reconcile.match", "reconcile.confirm", "finance-accounts.create", "petty-cash.top-up", "cheques.create", "journal.get", "periods.checklist", "settings.policy", "settings.policy.update", "import.run", "wht.issue-cert"];
  chk("C1.4", "กลุ่มที่แผนสั่งเปิด (กระทบยอด · การเงินเขียน · GL อ่าน · ปิดงวด · ตั้งค่า · นำเข้า · ภาษีหัก ณ ที่จ่าย) เปิดแล้ว", mustOpen.every((id) => OPS.find((o) => o.id === id)?.tool), "ครบ", mustOpen.filter((id) => !OPS.find((o) => o.id === id)?.tool).join(","));

  // ═══ C2 ═══
  const reg2 = tools.toolRegistry() as Any[];
  const byName = new Map(reg2.map((t) => [t.def.name, t]));
  const tooled = OPS.filter((o) => o.tool);
  const immediateWrites = tooled.filter((o) => o.kind !== "read" && (!byName.get(o.tool.name)?.action || access.toolIsWrite(o.tool.name) !== true));
  chk("C2.1", `op เขียน/อันตรายที่เปิด (${tooled.filter((o) => o.kind !== "read").length}) ทุกตัวเป็นข้อเสนอ — ไม่มีตัวที่ทำทันที`, immediateWrites.length === 0, "0", immediateWrites.map((o) => o.id).join(","));
  const readAsWrite = tooled.filter((o) => o.kind === "read" && byName.get(o.tool.name)?.action);
  chk("C2.2", "op อ่านไม่กลายเป็นข้อเสนอ", readAsWrite.length === 0, "0", readAsWrite.map((o) => o.id).join(","));
  const destr = new Set(aops.accountDestructiveKinds() as string[]);
  const dangerMiss = tooled.filter((o) => o.kind === "danger" && !destr.has(aops.accountKindOf(o.id)));
  chk("C2.3", "op อันตรายทุกตัวที่เปิด = ยืนยันสองชั้น (DESTRUCTIVE)", dangerMiss.length === 0 && [...destr].every((k) => proposals.DESTRUCTIVE_KINDS.has(k)), "ครบ", dangerMiss.map((o) => o.id).join(","));
  const unmapped = tooled.filter((o) => access.toolModuleOf(o.tool.name) !== "account");
  chk("C2.4", "ทุกเครื่องมือบัญชีผูกโมดูล account ในด่านระดับการเข้าถึงของเลขา (ไม่ตก 'ไม่ระบุระบบ')", unmapped.length === 0, "0", unmapped.map((o) => o.tool.name).join(","));
  const badDesc = tooled.filter((o) => { const d = byName.get(o.tool.name)?.def; return !d || !/^[\x00-\x7F]+$/.test(d.description) || d.parameters?.type !== "object" || d.parameters?.additionalProperties !== false; });
  chk("C2.5", "คำอธิบายเครื่องมือเป็นอังกฤษ ASCII + พารามิเตอร์ object strict (ทุกเครื่องมือบัญชี)", badDesc.length === 0, "0", badDesc.map((o) => o.tool.name).join(","), "MAJOR");

  // ═══ C3 ═══
  const owners = (n: string) => (skills.SKILLS as Any[]).filter((s) => s.tools.includes(n)).map((s) => s.id);
  const notOne = tooled.filter((o) => owners(o.tool.name).length !== 1);
  chk("C3.1", "ทุกเครื่องมือบัญชีอยู่ในสกิลพอดี 1 สกิล (ไม่ศูนย์ ไม่สอง)", notOne.length === 0, "0", notOne.map((o) => `${o.tool.name}:${owners(o.tool.name).join("+") || "-"}`).join(","));
  const wrongHome = tooled.filter((o) => owners(o.tool.name)[0] !== (o.tool.skill ?? "account"));
  chk("C3.2", "สกิลที่ถือ = สกิลที่ op ประกาศ (tool.skill · ไม่ระบุ = account)", wrongHome.length === 0, "0", wrongHome.map((o) => o.tool.name).join(","));
  const area = (skills.SKILLS as Any[]).filter((s) => s.id.startsWith("account_"));
  // ORACLE-EDIT T7c: +สกิลย่อย account_daily (งานประจำวันของเลขา T7.5 · 4 เครื่องมือ) ⇒ 5 สกิลย่อย
  // ORACLE-EDIT (ACC T7.9 · 19 พ.ย.): สกิล account เดิม 107 ตัวแบ่งเป็นหมวด ⇒ หมวดย่อย 13 (เดิม 5) ≤25 เครื่องมือ · ทุกหมวดพาแกน account มาเอง (alsoLoads) — ledger/wo-notes/T7.9-token-cost.md
  // ORACLE-EDIT (ACC merge เลน 1 × เลน 2 · 19 พ.ย.): +5 หมวดสำหรับเครื่องมือ T6 ของเลน 2 (advanced/approvals/sending/accountant/marketplace) ⇒ 18 หมวด · เพดาน 25/8k เดิม ไม่ยก — T7.9-token-cost.md §7
  const AREA_IDS = ["account_documents", "account_records", "account_stock", "account_payments", "account_money", "account_reconcile", "account_vat", "account_wht", "account_ledger", "account_close", "account_tax", "account_settings", "account_daily", "account_advanced", "account_approvals", "account_sending", "account_accountant", "account_marketplace"];
  chk("C3.3", `สกิลย่อยของบัญชีมีครบ ${AREA_IDS.length} และไม่เกิน ${AREA_SKILL_MAX} เครื่องมือต่อสกิล · summary อังกฤษ · systems [ACCOUNT] · alsoLoads [account]`, area.length === AREA_IDS.length && AREA_IDS.every((id) => area.some((s) => s.id === id)) && area.every((s) => s.tools.length > 0 && s.tools.length <= AREA_SKILL_MAX && /^[\x00-\x7F]+$/.test(s.summary) && JSON.stringify(s.systems) === JSON.stringify(["ACCOUNT"]) && JSON.stringify(s.alsoLoads) === JSON.stringify(["account"])), `${AREA_IDS.length} สกิล ≤${AREA_SKILL_MAX}`, area.map((s) => `${s.id}:${s.tools.length}`).join(","));
  let regOk = true;
  try { skills.assertSkillRegistryComplete(); } catch { regOk = false; }
  chk("C3.4", "assertSkillRegistryComplete ผ่าน (F10.1)", regOk, "ผ่าน", "โยน");
  chk("C3.5", "ร้านที่ไม่มีบัญชีไม่เห็นสกิลย่อยบัญชี · ร้านมีบัญชีเห็นครบ", !(skills.skillsForTenant(["POS"]) as Any[]).some((s) => s.id.startsWith("account_")) && area.every((a) => (skills.skillsForTenant(["ACCOUNT"]) as Any[]).some((s) => s.id === a.id)), "กรองตามระบบ", "?");
  // ACC T7.9 ▸ เพดานต้นทุน (กันไหลกลับ) + การเลือกหมวด
  const budget = skills.accountSkillBudgetProblems() as string[];
  const core = (skills.SKILLS as Any[]).find((s) => s.id === "account");
  chk("C3.6", `ไม่มีสกิลบัญชีเกินเพดาน (${skills.ACCOUNT_SKILL_BUDGET.maxTools} เครื่องมือ · ${skills.ACCOUNT_SKILL_BUDGET.maxSchemaTokens} token สคีมา · หมวด+แกน ≤ 1.5 เท่า) · แกน ≤ 15 เครื่องมือ`, budget.length === 0 && core.tools.length <= 15, "0", `${budget.join(" | ")} core=${core.tools.length}`);
  const reg3 = new Map((tools.toolRegistry() as Any[]).map((t) => [t.def.name, t.def]));
  const withAck = tooled.filter((o) => (reg3.get(o.tool.name)?.parameters?.properties ?? {}).acknowledge !== undefined).map((o) => o.tool.name);
  chk("C3.7", "สคีมาที่ยื่นโมเดลไม่มีช่อง acknowledge (รั้ว T7.6 ตัดทิ้งเสมอ — คนรับทราบบนการ์ด) · ไม่มี anyOf[X,null]", withAck.length === 0 && !tooled.some((o) => /"anyOf":\[\{"type":"(string|integer|number|boolean)"[^{}]*\},\{"type":"null"\}\]/.test(JSON.stringify(reg3.get(o.tool.name)?.parameters ?? {}))), "0", withAck.slice(0, 5).join(","));
  const exp = skills.expandSkillIds(["account_vat"]) as string[];
  chk("C3.8", "โหลดหมวด = แกนติดมาด้วย (expandSkillIds account_vat → account + account_vat)", JSON.stringify(exp) === JSON.stringify(["account", "account_vat"]), "[account,account_vat]", JSON.stringify(exp));
  const pg = (path: string) => (skills.accountSkillsForPage({ system: "ACCOUNT", path }) as string[]).join("+");
  chk("C3.9", "หน้าบัญชีที่เปิดอยู่ → หมวดที่โหลดให้ (ภาษี→vat · หัก ณ ที่จ่าย→wht · เอกสาร→documents · กล่องขาเข้า→daily · รายงาน→แกน · ระบบอื่น→ไม่โหลด)",
    pg("/app/sys/s1/account/tax") === "account+account_vat" && pg("/app/sys/s1/account/wht") === "account+account_wht" && pg("/app/sys/s1/account/documents") === "account+account_documents" && pg("/app/sys/s1/account/documents/inbox") === "account+account_daily" && pg("/app/sys/s1/account/reports") === "account" && pg("/app/sys/s1/account/expense/d1") === "account+account_documents" && (skills.accountSkillsForPage({ system: "CRM", path: "/app/sys/s1/crm" }) as string[]).length === 0,
    "ตรง", [pg("/app/sys/s1/account/tax"), pg("/app/sys/s1/account/reports"), pg("/app/sys/s1/account/documents/inbox")].join(" "));

  // ACC merge เลน 1 × เลน 2 ▸ หน้าใหม่ของเลน 2 → หมวดใหม่ (ตลาดออนไลน์ต้องชนะกฎ finance/ · รายงานแยกมิติ/FX ต้องชนะกฎ reports/) ◂
  chk("C3.10", "หน้าใหม่ของเลน 2 → หมวด (ตลาดออนไลน์→marketplace · ใบรับสินค้า→approvals · นักบัญชี→accountant · ตั้งค่าขั้นสูง→advanced · รายงาน FX→advanced · รายงานแยกมิติ→approvals · การเงินเดิม→money)",
    pg("/app/sys/s1/account/finance/marketplace") === "account+account_marketplace" && pg("/app/sys/s1/account/goods-receipt/g1") === "account+account_approvals" && pg("/app/sys/s1/account/accountant") === "account+account_accountant" && pg("/app/sys/s1/account/settings/advanced") === "account+account_advanced" && pg("/app/sys/s1/account/reports/fx") === "account+account_advanced" && pg("/app/sys/s1/account/reports/dimensions") === "account+account_approvals" && pg("/app/sys/s1/account/finance") === "account+account_money" && pg("/app/sys/s1/account/settings") === "account+account_settings",
    "ตรง", ["finance/marketplace", "goods-receipt/g1", "accountant", "settings/advanced", "reports/fx", "reports/dimensions", "finance"].map((x) => pg(`/app/sys/s1/account/${x}`)).join(" "));

  // ═══ C4 ═══
  const onDisk = readFileSync(gen.COVERAGE_DOC, "utf8");
  chk("C4.1", "ledger/wo-notes/T7.1-coverage.md ตรงกับทะเบียน (สร้างด้วย gen-account-ai-coverage --write)", onDisk === gen.renderCoverage(), "ตรง", "ไม่ตรง");

  // ═══ C5 อ่าน (seed) ═══
  const seed = { tenantId: E.tenantId as string, actor: qcOwner(E.tenantId as string) };
  for (const [id, name, args] of [
    ["C5.1", "account_reconcile_channels", {}],
    ["C5.2", "account_list_periods", {}],
    ["C5.3", "account_policy", {}],
    ["C5.4", "account_finance_overview", {}],
    ["C5.5", "account_list_cheques", { direction: "IN" }],
    ["C5.6", "account_mappings", {}],
  ] as [string, string, Any][]) {
    const r = parse(await tools.runTool(seed, name, args));
    chk(id, `${name} (อ่าน) → ผลไทย ไม่ error ไม่มี tenantId`, !r.error && !r.proposalId && !/tenantId/.test(JSON.stringify(r)), "ok", JSON.stringify(r).slice(0, 160));
  }

  // ═══ C5 เขียน = ข้อเสนอ (ร้านใหม่) ═══
  const acc = (await import("@/lib/modules/account/service" as string)) as Any;
  const gl = (await import("@/lib/modules/account/gl" as string)) as Any;
  const t = await prisma.tenant.create({ data: { name: "QC T7.1", slug: `qc-t71-${Date.now()}` } });
  tid = t.id;
  const s = await sys.createSystem(tid, "ACCOUNT", "บัญชี T7.1");
  await acc.saveSettings(tid, s.id, { orgName: "ร้าน T7.1", taxId: "0105561000013", vatRegistered: false });
  await gl.ensureAccounting({ tenantId: tid, systemId: s.id });
  const conv = await prisma.aiConversation.create({ data: { tenantId: tid, title: "QC T7.1" } });
  const ctx = { tenantId: tid, actor: qcOwner(tid), conversationId: conv.id };
  const owner: Any = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  const fa = parse(await tools.runTool(ctx, "account_create_finance_account", { type: "BANK", name: "กสิกร ร้าน", bankName: "KBANK", accountNo: "123-4-56789-0" }));
  chk("C5.10", "account_create_finance_account → ข้อเสนอ (ยังไม่มีบัญชีเกิด)", typeof fa.proposalId === "string" && (await prisma.accountFinance.count({ where: { systemId: s.id, name: "กสิกร ร้าน" } })) === 0, "proposal", JSON.stringify(fa).slice(0, 200));
  const ex = fa.proposalId ? await proposals.executeProposal(owner, { tenantId: tid }, fa.proposalId) : null;
  chk("C5.11", "เจ้าของยืนยัน → บัญชีธนาคารเกิดจริง", ex?.ok === true && (await prisma.accountFinance.count({ where: { systemId: s.id, name: "กสิกร ร้าน" } })) === 1, "1", JSON.stringify(ex).slice(0, 200));
  const pol = parse(await tools.runTool(ctx, "account_update_policy", { autoClosePeriods: false }));
  // ORACLE-EDIT (ACC T7.6): ค่าตั้งระดับร้าน = งานที่กลับไม่ได้ ⇒ ยืนยันสองชั้น (ledger/wo-notes/T7.6.md) — เดิมยืนยันชั้นเดียว ◂
  const ex2 = pol.proposalId ? await proposals.executeProposal(owner, { tenantId: tid }, pol.proposalId, { confirm2x: true }) : null;
  const polRow = await prisma.accountSettings.findFirst({ where: { systemId: s.id }, select: { autoClosePeriods: true } });
  chk("C5.12", "account_update_policy → ข้อเสนอ → ยืนยัน → ปิดงวดอัตโนมัติถูกปิด", typeof pol.proposalId === "string" && ex2?.ok === true && polRow?.autoClosePeriods === false, "false", `${JSON.stringify(pol).slice(0, 120)} ${JSON.stringify(ex2).slice(0, 120)}`);
  const ch = parse(await tools.runTool(ctx, "account_reconcile_channels", {}));
  chk("C5.13", "account_reconcile_channels (ร้านใหม่) เห็นบัญชีธนาคารที่เพิ่งเพิ่ม", !ch.error && /กสิกร ร้าน/.test(JSON.stringify(ch)), "เห็น", JSON.stringify(ch).slice(0, 200), "MAJOR");
  const staff: Any = { role: "STAFF", unitAccess: ["*"], permissions: {} };
  const dz = parse(await tools.runTool(ctx, "account_disconnect_system", { kind: "POS", reason: "เลิกใช้ระบบขายหน้าร้าน" }));
  const dzRow = dz.proposalId ? await prisma.aiProposal.findUnique({ where: { id: dz.proposalId } }) : null;
  chk("C5.14", "account_disconnect_system (อันตราย) → ข้อเสนอ risk DESTRUCTIVE", dzRow?.risk === "DESTRUCTIVE", "DESTRUCTIVE", `${dzRow?.risk} ${JSON.stringify(dz).slice(0, 120)}`);
  const denied = pol.proposalId ? await proposals.executeProposal(staff, { tenantId: tid }, (parse(await tools.runTool(ctx, "account_update_policy", { autoClosePeriods: true }))).proposalId) : null;
  chk("C5.15", "พนักงานไม่มีสิทธิ์ตั้งค่า กดยืนยันข้อเสนอตั้งค่าไม่ได้", denied?.ok === false, "ok:false", JSON.stringify(denied).slice(0, 160));
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message).slice(0, 400) : String(e));
} finally {
  const d = async (f: () => Promise<unknown>) => { try { await f(); } catch {} };
  if (tid) {
    const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
    await d(() => F.purgeTenant(prisma, tid));
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ACC T7.1 ความครอบคลุมของเลขา =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
