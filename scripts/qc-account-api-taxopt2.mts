// QC TAXOPT2 งาน 4 — ตั้งค่าภาษีผ่าน REST / ผู้ช่วย AI / MCP (ไม่ต้องเปิดหน้าจอ)
// test id ของทะเบียน op: TAXOPT2-A1 (settings.vat-rounding.update) · giftcards.settings.set = M2.10-S1.1 (ทะเบียนสมาชิก) · giftcards.preRegVat = M2.6-S20.1 (ข้อ REST ของชุดนี้ · เดิมชื่อ TAXOPT2-M3) — ข้อ A1–A7 · M1–M10 ของชุดนี้
//   A วิธีปัด VAT ของสมุด (`settings.vat-rounding.update` · tool `account_set_vat_rounding`) + อ่านใน `settings.get`
//   M ชนิดบัตรกำนัล (`giftcards.settings.set` · tool `member_giftcards_settings_set`) + การเลือกการคิด VAT ของบัตรแลกบริการที่ขายก่อนจด VAT
//     (`giftcards.preRegVat` · tool `member_giftcards_prereg_vat`)
// ใบงาน: ledger/wo-notes/TAXOPT.md §TAXOPT2 · ร้านทิ้ง "QC TAXOPT2 API" (ลบตอนจบ · KEEP=1 เก็บไว้) · ไม่มีโมเดลจริง · ไม่ออกเครือข่าย (เรียก route ในโปรเซส)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC ของเลน> pnpm exec tsx scripts/qc-account-api-taxopt2.mts
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI ??= "1"; // H1 ▸ ชุดนี้ใช้โมเดลจำลองของ AI ของเราเอง ◂
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-account-api-taxopt2");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 900)}`}`);
};
const all = (o: Record<string, unknown>) => Object.values(o).every((v) => v === true);
const KEEP = process.env.KEEP === "1";

const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const { drainAll } = (await import("@/lib/outbox-consumers" as string)) as Any;
async function drain() {
  for (let i = 0; i < 30; i++) if (!(await drainAll()).processed) return;
}
async function purgeTenant(tenantId: string) {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name);
  await prisma.$executeRawUnsafe(`SELECT set_config('shark.ledger_purge', 'on', false)`).catch(() => undefined);
  for (let pass = 0; pass < 12 && pending.length > 0; pass++) {
    const still: string[] = [];
    for (const t of pending) {
      try {
        await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tenantId);
      } catch {
        still.push(t);
      }
    }
    if (still.length === pending.length) break;
    pending = still;
  }
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
}

const TENANT_NAME = "QC TAXOPT2 API";
let tid = "";
try {
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const tag = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-taxopt2-${tag}`, status: "ACTIVE", enabledModules: ["ACCOUNT", "POS", "MEMBER"] } })).id;
  const owner = (await prisma.user.findFirst({ where: { email: "qc-taxopt2@qc.local" } })) ?? (await prisma.user.create({ data: { email: "qc-taxopt2@qc.local", name: "เจ้าของ TAXOPT2" } }));
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const unit = await prisma.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: "สาขา API", slug: `taxopt2-${tag}`, status: "ACTIVE" } });
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี TAXOPT2")).id as string;
  const POS = (await sysSvc.createSystem(tid, "POS", "ขายหน้าร้าน TAXOPT2")).id as string;
  const MSYS = (await sysSvc.createSystem(tid, "MEMBER", "สมาชิก TAXOPT2")).id as string;
  for (const s of [SYS, POS, MSYS]) await sysSvc.linkUnit(tid, s, unit.id);
  await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS, linkedKind: "POS", linkedId: POS } });
  await acc.saveSettings(tid, SYS, { orgPrefix: "บริษัท", orgName: "ภาษีผ่านแชท จำกัด", taxId: "0105566099999", branchCode: "00000", branchName: "สำนักงานใหญ่", address: "9 ถ.ทดสอบ", vatRegistered: false, taxPointBasis: "ON_ISSUE" });
  await gl.ensureAccounting({ tenantId: tid, systemId: SYS });
  const G: Any = await import("@/lib/modules/giftcard" as string);
  const gctx = { tenantId: tid, systemId: MSYS, posSystemId: POS, actorUserId: owner.id };
  const ownerMember = { userId: owner.id, role: "OWNER", unitAccess: ["*"], permissions: {} };
  await G.setSettings(gctx, ownerMember, { enabled: true, accountingLink: true });
  await G.setSettings(gctx, ownerMember, { vatTiming: "SPECIFIED_SERVICE" });
  const cards: Any[] = [];
  for (let i = 0; i < 3; i++) {
    cards.push(await G.sell(gctx, ownerMember, { satang: 107_000, payMethods: [{ type: "CASH", amountSatang: 107_000 }], unitId: unit.id, recipient: { print: true }, idempotencyKey: `t2api-${tag}-${i}` }));
    await drain();
  }
  await G.setSettings(gctx, ownerMember, { vatTiming: "MONEY_VALUE" });
  await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { vatRegistered: true } });

  const ak: Any = await import("@/lib/api-keys/service" as string);
  const scopesMod: Any = await import("@/lib/api-keys/scopes" as string);
  const kAcc = await ak.createApiKey({ tenantId: tid }, "คีย์บัญชีของเจ้าของ", { scopes: [...scopesMod.ACCOUNT_SCOPE_KEYS], systemId: SYS, createdById: owner.id });
  const kAccRead = await ak.createApiKey({ tenantId: tid }, "คีย์บัญชีอ่านอย่างเดียว", { scopes: scopesMod.expandBundles(["read-only"]), systemId: SYS, createdById: owner.id });
  const kMem = await ak.createApiKey({ tenantId: tid }, "คีย์สมาชิกของเจ้าของ", { scopes: [...scopesMod.MEMBER_SCOPE_KEYS], systemId: MSYS, createdById: owner.id });
  const kMemRead = await ak.createApiKey({ tenantId: tid }, "คีย์สมาชิกอ่าน", { scopes: scopesMod.expandBundles(["member-read"]), systemId: MSYS, createdById: owner.id });
  for (const k of [kAcc, kMem]) await prisma.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
  const rl: Any = await import("@/lib/api/rate-limit" as string).catch(() => null);
  const reset = (id: string) => rl?.resetRateLimit?.(`apiv1:${id}`);

  const accRoute: Any = await import("@/app/api/v1/account/[...path]/route" as string);
  const memRoute: Any = await import("@/app/api/v1/member/[...path]/route" as string);
  const accMcp: Any = await import("@/app/api/v1/account/mcp/route" as string);
  const lekaMcp: Any = await import("@/app/api/v1/mcp/route" as string);
  const rest = async (route: Any, base: string, k: Any, method: string, path: string, body?: unknown) => {
    reset(k.id);
    const headers: Record<string, string> = { authorization: `Bearer ${k.rawKey}`, ...(method === "GET" ? {} : { "idempotency-key": `t2-${Date.now()}-${Math.random().toString(16).slice(2)}`, "content-type": "application/json" }) };
    const res: Response = await route[method](new Request(`http://qc.local${base}${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), { params: Promise.resolve({ path: path.split("/").filter(Boolean) }) });
    const text = await res.text();
    let json: Any = null;
    try { json = JSON.parse(text); } catch { json = { _raw: text }; }
    return { status: res.status, json };
  };
  const accRest = (k: Any, m: string, p: string, b?: unknown) => rest(accRoute, "/api/v1/account", k, m, p, b);
  const memRest = (k: Any, m: string, p: string, b?: unknown) => rest(memRoute, "/api/v1/member", k, m, p, b);
  let rid = 0;
  const mcp = async (route: Any, url: string, k: Any, method: string, params: Any = {}) => {
    reset(k.id);
    const res: Response = await route.POST(new Request(url, { method: "POST", headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json", accept: "application/json, text/event-stream", "user-agent": "qc-taxopt2/1.0" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method, params }) }));
    const text = await res.text();
    let json: Any = null;
    try { json = JSON.parse(text); } catch { json = { _raw: text }; }
    return { status: res.status, json };
  };
  const vr = async () => (await prisma.accountSettings.findFirst({ where: { systemId: SYS } }))?.vatRounding ?? "LINE";
  const vrAudits = () => prisma.auditLog.findMany({ where: { tenantId: tid, action: "account.settings.vatRounding" }, orderBy: { createdAt: "asc" } });

  // ═══ A — วิธีปัด VAT ของสมุด ═══
  console.log("\n── A วิธีปัด VAT ผ่าน REST / ผู้ช่วย / MCP ──");
  const g0 = await accRest(kAcc, "GET", "/settings");
  const p1 = await accRest(kAcc, "PATCH", "/settings/vat-rounding", { vatRounding: "DOCUMENT" });
  const au1 = await vrAudits();
  const p2 = await accRest(kAcc, "PATCH", "/settings/vat-rounding", { vatRounding: "DOCUMENT" });
  const g1 = await accRest(kAcc, "GET", "/settings");
  const au2 = await vrAudits();
  chk("TAXOPT2-A1", "REST: GET /settings มี vatRounding (LINE) · PATCH /settings/vat-rounding DOCUMENT ⇒ changed · ซ้ำ ⇒ ไม่เปลี่ยน (idempotent ไม่มี AuditLog เพิ่ม) · GET ⇒ DOCUMENT · คำตอบบอกผลที่ตามมาเป็นไทย", all({
    get0: g0.status === 200 && g0.json?.data?.vatRounding === "LINE",
    set: p1.status === 200 && p1.json?.data?.changed === true && /เอกสารฝั่งขายที่สร้างหลังจากนี้/.test(p1.json?.data?.effect_th ?? ""),
    again: p2.status === 200 && p2.json?.data?.changed === false,
    get1: g1.json?.data?.vatRounding === "DOCUMENT",
    db: (await vr()) === "DOCUMENT",
  }), "round-trip", { g0: g0.json?.data?.vatRounding, p1: p1.json, p2: p2.json?.data, g1: g1.json?.data?.vatRounding });
  chk("TAXOPT2-A2", "AuditLog เดียวกับหน้าจอ (account.settings.vatRounding · before LINE → after DOCUMENT) · ผู้กด = ผู้ออกคีย์ (คนจริงเบื้องหลังคีย์)", au1.length === 1 && au2.length === 1 && au1[0].actorId === owner.id && au1[0].before?.vatRounding === "LINE" && au1[0].after?.vatRounding === "DOCUMENT", 1, au2.map((a: Any) => [a.actorType, a.actorId, a.before, a.after]));
  const pR = await accRest(kAccRead, "PATCH", "/settings/vat-rounding", { vatRounding: "LINE" });
  chk("TAXOPT2-A3", "คีย์ที่ไม่มี account.settings.manage ⇒ 403 · ค่าไม่เปลี่ยน", pR.status === 403 && (await vr()) === "DOCUMENT", 403, { s: pR.status, code: pR.json?.error?.code });

  const tools: Any = await import("@/lib/ai/tools" as string);
  const proposals: Any = await import("@/lib/ai/proposals" as string);
  const owner2: Any = await import("@/lib/ai/conversation-owner" as string);
  const ownerM: Any = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  const aiOwner = { kind: "member" as const, tenantId: tid, userId: owner.id, membership: ownerM };
  const conv = (await prisma.aiConversation.create({ data: { id: owner2.newConversationId({ tenantId: tid, actor: aiOwner }), tenantId: tid, title: "QC TAXOPT2" } })).id as string;
  const runTool = async (name: string, args: Any) => {
    const raw = await tools.runTool({ tenantId: tid, actor: aiOwner, conversationId: conv }, name, args);
    try { return JSON.parse(raw); } catch { return { _raw: raw }; }
  };
  const exec = async (id: string) => {
    let r = await proposals.executeProposal(ownerM, { tenantId: tid }, id, { userId: owner.id });
    if (!r.ok && (r.needsSecondConfirm || r.needsAck)) r = await proposals.executeProposal(ownerM, { tenantId: tid }, id, { userId: owner.id, confirm2x: true, ackCodes: (r.warnings ?? []).map((w: Any) => w.code) });
    return r;
  };
  const t1 = await runTool("account_set_vat_rounding", { vatRounding: "LINE" });
  const row1 = t1.proposalId ? await prisma.aiProposal.findUnique({ where: { id: t1.proposalId } }) : null;
  const before = await vr();
  chk("TAXOPT2-A4", "ผู้ช่วย AI: account_set_vat_rounding ⇒ ข้อเสนอ (ไม่ทำเอง) · การ์ดบอก ก่อน → หลัง (ปัดต่อเอกสาร → ปัดต่อบรรทัด) + ผลที่ตามมาภาษาไทย · ค่ายังเป็น DOCUMENT", all({
    proposal: !!t1.proposalId && row1?.kind === "account.settings.vat-rounding.update",
    card: /ปัดต่อเอกสาร → ปัดต่อบรรทัด/.test(row1?.summary ?? "") && /เอกสารที่ออกแล้วไม่เปลี่ยน/.test(row1?.summary ?? ""),
    notApplied: before === "DOCUMENT",
  }), "proposal", { t1, summary: row1?.summary, before });
  const e1 = row1 ? await exec(row1.id) : { ok: false, note: "no proposal" };
  const au3 = await vrAudits();
  chk("TAXOPT2-A5", "เจ้าของกดยืนยัน ⇒ ค่าเปลี่ยนเป็น LINE · AuditLog เพิ่ม 1 แถว ผู้กด = คนกดยืนยัน", e1.ok === true && (await vr()) === "LINE" && au3.length === 2 && au3[1].actorId === owner.id && au3[1].after?.vatRounding === "LINE", "applied", { e1, n: au3.length });
  const l1 = await mcp(accMcp, "http://qc.local/api/v1/account/mcp", kAcc, "tools/list");
  const tdef = (l1.json?.result?.tools ?? []).find((t: Any) => t.name === "account_set_vat_rounding");
  const c1 = await mcp(accMcp, "http://qc.local/api/v1/account/mcp", kAcc, "tools/call", { name: "account_set_vat_rounding", arguments: { vatRounding: "DOCUMENT" } });
  chk("TAXOPT2-A6", "MCP บัญชี: tools/list มี account_set_vat_rounding (ไม่ใช่ read-only · คำอธิบายบอกว่าเป็นข้อเสนอ) · tools/call ⇒ pendingConfirmation · ค่าไม่เปลี่ยน (ยัง LINE)", all({
    listed: !!tdef && tdef.annotations?.readOnlyHint === false && /proposal/i.test(tdef.description ?? ""),
    pending: c1.json?.result?.structuredContent?.pendingConfirmation === true,
    notApplied: (await vr()) === "LINE",
  }), "proposal only", { tdef: tdef?.annotations, c1: JSON.stringify(c1.json).slice(0, 300) });

  // ═══ M — บัตรกำนัล ═══
  console.log("\n── M ชนิดบัตร (vatTiming) + การเลือกการคิด VAT ของบัตรขายก่อนจด VAT ──");
  const gs0 = await memRest(kMem, "GET", "/giftcards/settings");
  await G.setSettings(gctx, ownerMember, { accountingLink: false });
  const ms1 = await memRest(kMem, "PUT", "/giftcards/settings", { vatTiming: "SPECIFIED_SERVICE" });
  const ms2 = await memRest(kMem, "PUT", "/giftcards/settings", { accountingLink: true, vatTiming: "SPECIFIED_SERVICE" });
  const vtAudit = await prisma.auditLog.findMany({ where: { tenantId: tid, action: "member.giftcard.settings.vatTiming" }, orderBy: { createdAt: "asc" } });
  chk("TAXOPT2-M1", "REST สมาชิก: อ่าน vatTiming · ตั้ง SS ขณะปิดลงบัญชี ⇒ 4xx ข้อความไทยอ่านออก (ต้องเปิดลงบัญชี) · เปิดลงบัญชี + SS ⇒ สำเร็จ · AuditLog API_KEY + byUserId = ผู้ออกคีย์", all({
    get: gs0.status === 200 && gs0.json?.data?.vatTiming === "MONEY_VALUE",
    refused: ms1.status >= 400 && ms1.status < 500 && /ลงบัญชี/.test(ms1.json?.error?.message_th ?? ""),
    ok: ms2.status === 200 && ms2.json?.data?.vatTiming === "SPECIFIED_SERVICE",
    audit: vtAudit.some((a: Any) => a.actorType === "API_KEY" && a.actorId === kMem.id && a.after?.byUserId === owner.id && a.after?.vatTiming === "SPECIFIED_SERVICE"),
  }), "set", { gs0: gs0.json?.data?.vatTiming, ms1: [ms1.status, ms1.json?.error?.message_th], ms2: [ms2.status, ms2.json?.data?.vatTiming] });
  await G.setSettings(gctx, ownerMember, { vatTiming: "MONEY_VALUE" });
  const t2 = await runTool("member_giftcards_settings_set", { vatTiming: "SPECIFIED_SERVICE" });
  const row2 = t2.proposalId ? await prisma.aiProposal.findUnique({ where: { id: t2.proposalId } }) : null;
  const vt0 = (await G.getSettings(gctx)).vatTiming;
  const e2 = row2 ? await exec(row2.id) : { ok: false };
  const vt1 = (await G.getSettings(gctx)).vatTiming;
  const t3 = await runTool("member_giftcards_settings_set", { accountingLink: false, vatTiming: "SPECIFIED_SERVICE" });
  const row3 = t3.proposalId ? await prisma.aiProposal.findUnique({ where: { id: t3.proposalId } }) : null;
  const e3 = row3 ? await exec(row3.id) : { ok: false, note: "" };
  chk("TAXOPT2-M2", "ผู้ช่วย AI: member_giftcards_settings_set ⇒ ข้อเสนอ (การ์ด: บัตรมูลค่าเงิน → บัตรแลกบริการที่ระบุ + มีผลกับบัตรที่ขายหลังจากนี้) · ยังไม่เปลี่ยนจนกด · กดยืนยัน ⇒ SS · ข้อเสนอที่ปิดลงบัญชีพร้อม SS ⇒ การ์ดเตือน + ยืนยันแล้วไม่สำเร็จด้วยข้อความไทยอ่านออก", all({
    card: /บัตรมูลค่าเงิน \(VAT ตอนใช้\) → บัตรแลกบริการที่ระบุ/.test(row2?.summary ?? "") && /บัตรที่ขายหลังจากนี้/.test(row2?.summary ?? ""),
    pending: vt0 === "MONEY_VALUE",
    applied: e2.ok === true && vt1 === "SPECIFIED_SERVICE",
    warn: /จะไม่สำเร็จ/.test(row3?.summary ?? ""),
    refusedReadable: e3.ok === false && /ลงบัญชี/.test(e3.note ?? ""),
  }), "proposal", { s2: row2?.summary, e2, s3: row3?.summary, e3 });
  await G.setSettings(gctx, ownerMember, { vatTiming: "MONEY_VALUE" });

  const pr1 = await memRest(kMem, "POST", "/giftcards/pre-registration-vat", { number: cards[0].number, decision: "NO_VAT", reason: "นักบัญชีแนะนำ (REST)" });
  const prShort = await memRest(kMem, "POST", "/giftcards/pre-registration-vat", { number: cards[1].number, decision: "NO_VAT", reason: "abc" });
  const prRead = await memRest(kMemRead, "POST", "/giftcards/pre-registration-vat", { number: cards[1].number, decision: "NO_VAT", reason: "คีย์อ่านอย่างเดียว" });
  const c0 = await prisma.giftCard.findUnique({ where: { id: cards[0].giftCardId } });
  const pAudit = await prisma.auditLog.findFirst({ where: { tenantId: tid, action: "member.giftcard.preRegUseVat", targetId: cards[0].giftCardId } });
  chk("M2.6-S20.1", "(เดิม TAXOPT2-M3 · test id ของ op giftcards.preRegVat) REST สมาชิก POST /giftcards/pre-registration-vat: เลือก NO_VAT ด้วยหมายเลขบัตร ⇒ บันทึก (ผู้รับผิดชอบ = ผู้ออกคีย์ · AuditLog API_KEY + byUserId) · เหตุผลสั้น ⇒ 422 · คีย์ไม่มีสิทธิ์ดูแลบัตร ⇒ 403", all({
    ok: pr1.status === 200 && pr1.json?.data?.decided === 1 && c0?.preRegUseVat === "NO_VAT" && c0?.preRegDecidedById === owner.id,
    audit: pAudit?.actorType === "API_KEY" && pAudit?.actorId === kMem.id && pAudit?.after?.byUserId === owner.id,
    short: prShort.status === 422,
    forbidden: prRead.status === 403 && (await prisma.giftCard.findUnique({ where: { id: cards[1].giftCardId } }))?.preRegUseVat === null,
  }), "decided", { pr1: [pr1.status, pr1.json], prShort: prShort.status, prRead: prRead.status });
  const t4 = await runTool("member_giftcards_prereg_vat", { allUndecided: true, decision: "CHARGE", reason: "เลือกทั้งหมดผ่านแชท" });
  const row4 = t4.proposalId ? await prisma.aiProposal.findUnique({ where: { id: t4.proposalId } }) : null;
  const undecided0 = await prisma.giftCard.count({ where: { tenantId: tid, preRegUseVat: null, vatTiming: "SPECIFIED_SERVICE", saleVatSatang: 0 } });
  const e4 = row4 ? await exec(row4.id) : { ok: false };
  const undecided1 = await prisma.giftCard.count({ where: { tenantId: tid, preRegUseVat: null, vatTiming: "SPECIFIED_SERVICE", saleVatSatang: 0 } });
  const a4 = await prisma.auditLog.findMany({ where: { tenantId: tid, action: "member.giftcard.preRegUseVat", actorType: "USER" } });
  chk("TAXOPT2-M4", "ผู้ช่วย AI: member_giftcards_prereg_vat (ทุกใบที่ยังไม่เลือก · CHARGE) ⇒ ข้อเสนอ (การ์ดบอกทางเลือก + ยังไม่มีคำวินิจฉัยยืนยัน) · ยังไม่เปลี่ยน · กดยืนยัน ⇒ 2 ใบที่เหลือเป็น CHARGE · AuditLog USER = คนกดยืนยัน · ใบที่เลือกแล้วไม่ถูกทับ", all({
    card: /ทุกใบที่ยังไม่ได้เลือก/.test(row4?.summary ?? "") && /คิด VAT ตอนใช้/.test(row4?.summary ?? "") && /นักบัญชี/.test(row4?.summary ?? ""),
    pending: undecided0 === 2,
    applied: e4.ok === true && undecided1 === 0 && a4.length === 2 && a4.every((a: Any) => a.actorId === owner.id),
    keep: (await prisma.giftCard.findUnique({ where: { id: cards[0].giftCardId } }))?.preRegUseVat === "NO_VAT",
  }), "proposal", { s4: row4?.summary, undecided0, e4, undecided1, n: a4.length });
  const lm = await mcp(lekaMcp, "http://qc.local/api/v1/mcp", kMem, "tools/list");
  const la = await mcp(lekaMcp, "http://qc.local/api/v1/mcp", kAcc, "tools/list");
  const mNames = new Set((lm.json?.result?.tools ?? []).map((t: Any) => t.name));
  const aNames = new Set((la.json?.result?.tools ?? []).map((t: Any) => t.name));
  await prisma.giftCard.update({ where: { id: cards[1].giftCardId }, data: { preRegUseVat: null, preRegDecidedAt: null, preRegDecidedById: null, preRegDecisionReason: null } });
  const mc = await mcp(lekaMcp, "http://qc.local/api/v1/mcp", kMem, "tools/call", { name: "member_giftcards_prereg_vat", arguments: { number: cards[1].number, decision: "NO_VAT", reason: "ผ่าน MCP ภายนอก" } });
  chk("TAXOPT2-M5", "MCP กลาง (Leka): คีย์สมาชิกเห็น member_giftcards_settings_set + member_giftcards_prereg_vat · คีย์บัญชีเห็น account_set_vat_rounding · tools/call ⇒ ข้อเสนอรอยืนยัน · บัตรยังไม่เลือก", all({
    member: mNames.has("member_giftcards_settings_set") && mNames.has("member_giftcards_prereg_vat"),
    account: aNames.has("account_set_vat_rounding"),
    pending: /proposal|ข้อเสนอ/i.test(JSON.stringify(mc.json ?? {})) && !mc.json?.result?.isError,
    notApplied: (await prisma.giftCard.findUnique({ where: { id: cards[1].giftCardId } }))?.preRegUseVat === null,
  }), "listed + proposal", { m: [...mNames].filter((n) => /giftcard/.test(String(n))), a: aNames.has("account_set_vat_rounding"), mc: JSON.stringify(mc.json).slice(0, 400) });

  // ═══ TAXOPT2 REVIEW-FIX — N2 · S6 · N4/S3 · S2(b) · N10 ═══
  console.log("\n── R รอบแก้ตามผู้ตรวจ ──");
  const kNoIssuer = await ak.createApiKey({ tenantId: tid }, "คีย์บัญชีไม่มีผู้ออก", { scopes: [...scopesMod.ACCOUNT_SCOPE_KEYS], systemId: SYS, createdById: owner.id });
  await prisma.apiKey.update({ where: { id: kNoIssuer.id }, data: { createdById: null } });
  const vrBefore = await vr();
  const nAud = (await vrAudits()).length;
  const pN = await accRest(kNoIssuer, "PATCH", "/settings/vat-rounding", { vatRounding: vrBefore === "LINE" ? "DOCUMENT" : "LINE" });
  chk("TAXOPT2-A7", "N2: คีย์ที่ไม่รู้ผู้ออกคีย์ PATCH /settings/vat-rounding ⇒ 403 ข้อความไทย (ต้องมีผู้รับผิดชอบที่เป็นคน) · ค่าไม่เปลี่ยน · ไม่มี AuditLog ผู้กด null", all({
    refused: pN.status === 403 && /ผู้ออกคีย์/.test(pN.json?.error?.message_th ?? ""),
    same: (await vr()) === vrBefore,
    noAudit: (await vrAudits()).length === nAud,
  }), 403, { s: pN.status, e: pN.json?.error, vr: await vr() });

  await G.setSettings(gctx, ownerMember, { vatTiming: "MONEY_VALUE", accountingLink: true, enabled: true, expiryMonths: 24, transferable: true, reloadable: true, denominations: [100_000, 200_000] });
  const t6 = await runTool("member_giftcards_settings_set", { enabled: false, accountingLink: false, expiryMonths: 36, denominations: [50_000], transferable: false, reloadable: false });
  const row6 = t6.proposalId ? await prisma.aiProposal.findUnique({ where: { id: t6.proposalId } }) : null;
  const s6 = String(row6?.summary ?? "");
  const cur6 = await G.getSettings(gctx);
  chk("TAXOPT2-M6", "S6: การ์ดข้อเสนอ member_giftcards_settings_set บอก ก่อน → หลัง ของทุกช่องที่ส่ง (ภาษาไทย) + บรรทัดคำเตือนเมื่อปิดลงบัญชี / ปิดใช้บัตรกำนัล · ยังไม่เปลี่ยนจนกดยืนยัน", all({
    enabled: /เปิดใช้บัตรกำนัล: เปิด → ปิด/.test(s6),
    link: /ลงบัญชีการขายบัตร: เปิด → ปิด/.test(s6),
    expiry: /อายุบัตร: 24 เดือน → 36 เดือน/.test(s6),
    denoms: /มูลค่าบัตรสำเร็จรูป: ฿1,000, ฿2,000 → ฿500/.test(s6),
    transfer: /โอนบัตรให้คนอื่น: ได้ → ไม่ได้/.test(s6),
    reload: /เติมเงินบัตร: ได้ → ไม่ได้/.test(s6),
    warnLink: /คำเตือน: ปิดลงบัญชี/.test(s6),
    warnEnabled: /คำเตือน: ปิดใช้บัตรกำนัล/.test(s6),
    pending: cur6.enabled === true && cur6.accountingLink === true,
  }), "before → after", { s6 });
  const t6b = await runTool("member_giftcards_settings_set", { expiryMonths: 24 });
  const row6b = t6b.proposalId ? await prisma.aiProposal.findUnique({ where: { id: t6b.proposalId } }) : null;
  chk("TAXOPT2-M6b", "S6: ช่องที่ไม่ได้ส่งไม่ขึ้นการ์ด · ค่าเท่าเดิมบอก (เท่าเดิม) · ไม่มีคำเตือนเมื่อไม่ได้ปิดอะไร", /อายุบัตร: 24 เดือน → 24 เดือน \(เท่าเดิม\)/.test(row6b?.summary ?? "") && !/คำเตือน|ลงบัญชีการขายบัตร|เปิดใช้บัตรกำนัล/.test(row6b?.summary ?? ""), "only sent fields", row6b?.summary);

  // N4 / S3: การ์ด "ทุกใบที่ยังไม่เลือก" บอกจำนวน ณ ตอนเสนอ + มีผลกับทุกใบ ณ ตอนกดยืนยัน
  chk("TAXOPT2-M7", "N4: การ์ดข้อเสนอ \"ทุกใบที่ยังไม่ได้เลือก\" (M4) บอกจำนวนตอนเสนอ (2 ใบ) และบอกว่ามีผลกับทุกใบที่ยังไม่เลือก ณ เวลาที่กดยืนยัน", /ตอนนี้ 2 ใบ/.test(row4?.summary ?? "") && /ณ เวลาที่กดยืนยัน/.test(row4?.summary ?? ""), "count on card", row4?.summary);
  const prAll = await memRest(kMem, "POST", "/giftcards/pre-registration-vat", { allUndecided: true, decision: "CHARGE", reason: "เลือกทั้งหมดผ่าน REST" });
  chk("TAXOPT2-M8", "S3: REST allUndecided ⇒ คำตอบบอกจำนวนจากเซิร์ฟเวอร์ (total 1 = ใบที่ยังไม่เลือกจริง · decided 1 · skipped 0)", prAll.status === 200 && prAll.json?.data?.total === 1 && prAll.json?.data?.decided === 1 && prAll.json?.data?.skipped === 0, { total: 1, decided: 1, skipped: 0 }, prAll.json);
  // S2(b): การ์ดข้อเสนอของบัตรหนึ่งใบบอกวันที่ขาย + สมุดที่ขาย + สถานะ VAT ปัจจุบันของสมุด
  await prisma.giftCard.update({ where: { id: cards[2].giftCardId }, data: { preRegUseVat: null, preRegDecidedAt: null, preRegDecidedById: null, preRegDecisionReason: null } });
  const t9 = await runTool("member_giftcards_prereg_vat", { number: cards[2].number, decision: "NO_VAT", reason: "ถามนักบัญชีแล้ว" });
  const row9 = t9.proposalId ? await prisma.aiProposal.findUnique({ where: { id: t9.proposalId } }) : null;
  chk("TAXOPT2-M9", "S2(b): การ์ดข้อเสนอของบัตรหนึ่งใบบอก วันที่ขายบัตร + สมุดที่ขาย + สถานะจด VAT ปัจจุบันของสมุด", /ขายเมื่อ \d/.test(row9?.summary ?? "") && /ภาษีผ่านแชท/.test(row9?.summary ?? "") && /ตอนนี้จด VAT แล้ว/.test(row9?.summary ?? ""), "sale date + book + status", row9?.summary);
  // N10: test id ของ op
  const gops: Any = await import("@/lib/modules/member/api/ops/giftcards" as string);
  chk("TAXOPT2-M10", "N10: giftcards.preRegVat มี test id ของตัวเอง (M2.6-S20.1 = ข้อ REST ของชุดนี้) ไม่ยืม M2.10-S1.1", (gops.GIFTCARDS_OPS as Any[]).find((o) => o.id === "giftcards.preRegVat")?.test === "M2.6-S20.1", "M2.6-S20.1", (gops.GIFTCARDS_OPS as Any[]).find((o) => o.id === "giftcards.preRegVat")?.test);

  // ═══ INTEGRATION 2 — เครื่องมือ TAXOPT2 ทาง OAuth ของ Leka MCP (/api/v1/mcp) ═══
  //   คีย์ API: A6 (/api/v1/account/mcp) + M5 (/api/v1/mcp) ข้างบน · ที่นี่ = โทเคน OAuth ของคน: ขอบเขต (leka:read / leka:propose) · ระบบที่เลือกต่อการเชื่อม · เขียน = ข้อเสนอ
  console.log("\n── O เครื่องมือ TAXOPT2 ทาง OAuth (Leka MCP) ──");
  const ocfg: Any = await import("@/lib/oauth/config" as string);
  if (!ocfg.oauthOrigin().ok) process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3217";
  const oo = ocfg.oauthOrigin();
  const otok: Any = await import("@/lib/oauth/tokens" as string);
  const oskill: Any = await import("@/lib/oauth/skill-choice" as string);
  const choices = await oskill.skillChoicesFor(owner.id, tid);
  const allSkills: string[] = (choices?.skills ?? []).map((x: Any) => x.id);
  const T3 = ["account_set_vat_rounding", "member_giftcards_settings_set", "member_giftcards_prereg_vat"];
  const connectOAuth = async (scope: string, skills: string[] | null) => {
    const g = await prisma.mcpOAuthGrant.create({ data: { tenantId: tid, userId: owner.id, clientId: `lkc_qc_taxopt2_${tag}`, clientName: "QC TAXOPT2", redirectHost: "localhost", scope, resource: ocfg.mcpResource(oo.origin), ...(skills ? { skills } : {}) } });
    const t = await otok.issueTokens(prisma, { grantId: g.id, tenantId: tid, clientId: g.clientId, scope, resource: g.resource, grantCreatedAt: g.createdAt });
    return { rawKey: t.access_token as string, id: `oauth-${g.id}`, grantId: g.id as string };
  };
  const oList = async (k: Any) => new Set<string>(((await mcp(lekaMcp, `${oo.origin}/api/v1/mcp`, k, "tools/list")).json?.result?.tools ?? []).map((t: Any) => t.name));
  const oCall = (k: Any, name: string, args: Any) => mcp(lekaMcp, `${oo.origin}/api/v1/mcp`, k, "tools/call", { name, arguments: args });
  const kFull = await connectOAuth(ocfg.SCOPE_FULL, allSkills);
  const kRead = await connectOAuth(ocfg.SCOPE_READ, allSkills);
  const memberOnly = allSkills.filter((x) => x === "members" || x.startsWith("members_"));
  const accountOnly = allSkills.filter((x) => oskill.isAccountSkill(x));
  const kMemOnly = await connectOAuth(ocfg.SCOPE_FULL, memberOnly);
  const kAccOnly = await connectOAuth(ocfg.SCOPE_FULL, accountOnly);
  const [lFull, lRead, lMem, lAcc] = [await oList(kFull), await oList(kRead), await oList(kMemOnly), await oList(kAccOnly)];
  chk("TAXOPT2-O1", "OAuth (อ่าน + เสนอ · ทุกระบบ): tools/list ของ /api/v1/mcp มีเครื่องมือ TAXOPT2 ครบ 3 ตัว · ขอบเขต leka:read = ไม่มีทั้ง 3 (เป็นเครื่องมือเขียน)", all({
    origin: oo.ok === true,
    skills: memberOnly.length > 0 && accountOnly.length > 0,
    full: T3.every((n) => lFull.has(n)),
    readOnly: lRead.size > 0 && T3.every((n) => !lRead.has(n)),
  }), "listed", { o: oo, allSkills, full: T3.map((n) => lFull.has(n)), read: T3.map((n) => lRead.has(n)), nRead: lRead.size });
  chk("TAXOPT2-O2", "OAuth ระบบที่เลือกต่อการเชื่อม: เลือกเฉพาะสมาชิก = มีเครื่องมือบัตรกำนัล 2 ตัว ไม่มี account_set_vat_rounding · เลือกเฉพาะบัญชี = กลับกัน", all({
    memOnly: lMem.has("member_giftcards_settings_set") && lMem.has("member_giftcards_prereg_vat") && !lMem.has("account_set_vat_rounding"),
    accOnly: lAcc.has("account_set_vat_rounding") && !lAcc.has("member_giftcards_settings_set") && !lAcc.has("member_giftcards_prereg_vat"),
  }), "per-connection systems", { memberOnly, accountOnly, mem: T3.map((n) => lMem.has(n)), acc: T3.map((n) => lAcc.has(n)) });
  const vrO = await vr();
  const gsO = await G.getSettings(gctx);
  await prisma.giftCard.update({ where: { id: cards[2].giftCardId }, data: { preRegUseVat: null, preRegDecidedAt: null, preRegDecidedById: null, preRegDecisionReason: null } });
  const nProp0 = await prisma.aiProposal.count({ where: { tenantId: tid } });
  const rdCalls = [await oCall(kRead, "account_set_vat_rounding", { vatRounding: vrO === "LINE" ? "DOCUMENT" : "LINE" }), await oCall(kRead, "member_giftcards_settings_set", { expiryMonths: 30 }), await oCall(kRead, "member_giftcards_prereg_vat", { number: cards[2].number, decision: "NO_VAT", reason: "ผ่าน OAuth อ่านอย่างเดียว" })];
  const xCalls = [await oCall(kMemOnly, "account_set_vat_rounding", { vatRounding: vrO === "LINE" ? "DOCUMENT" : "LINE" }), await oCall(kAccOnly, "member_giftcards_settings_set", { expiryMonths: 30 })];
  const nProp1 = await prisma.aiProposal.count({ where: { tenantId: tid } });
  const refusedO = (r: Any) => r.json?.result?.isError === true || typeof r.json?.error?.code === "number";
  chk("TAXOPT2-O3", "OAuth: เรียกเขียนด้วยขอบเขต leka:read ⇒ insufficient_scope ทั้ง 3 ตัว · เรียกเครื่องมือของระบบที่การเชื่อมนั้นไม่ได้เลือก ⇒ ปฏิเสธ · ไม่มีข้อเสนอเกิด · ค่าไม่เปลี่ยน", all({
    readScope: rdCalls.every((r) => r.json?.result?.structuredContent?.error?.code === "insufficient_scope"),
    notChosen: xCalls.every((r) => refusedO(r)),
    noProposal: nProp1 === nProp0,
    same: (await vr()) === vrO && (await G.getSettings(gctx)).expiryMonths === gsO.expiryMonths && (await prisma.giftCard.findUnique({ where: { id: cards[2].giftCardId } }))?.preRegUseVat === null,
  }), "refused", { rd: rdCalls.map((r) => r.json?.result?.structuredContent?.error?.code ?? r.json?.error), x: xCalls.map((r) => JSON.stringify(r.json).slice(0, 200)), nProp0, nProp1 });
  const wCalls = [await oCall(kFull, "account_set_vat_rounding", { vatRounding: vrO === "LINE" ? "DOCUMENT" : "LINE" }), await oCall(kFull, "member_giftcards_settings_set", { expiryMonths: 30 }), await oCall(kFull, "member_giftcards_prereg_vat", { number: cards[2].number, decision: "NO_VAT", reason: "ผ่าน OAuth ของเจ้าของ" })];
  const pids = wCalls.map((r) => r.json?.result?.structuredContent?.proposalId as string | undefined);
  const props = await prisma.aiProposal.findMany({ where: { id: { in: pids.filter((x): x is string => !!x) } } });
  const grantFull = await prisma.mcpOAuthGrant.findUnique({ where: { id: kFull.grantId } });
  const stillSame = (await vr()) === vrO && (await G.getSettings(gctx)).expiryMonths === gsO.expiryMonths && (await prisma.giftCard.findUnique({ where: { id: cards[2].giftCardId } }))?.preRegUseVat === null;
  const eO = props.length === 3 ? await exec(props.find((x: Any) => x.kind === "member.giftcards.preRegVat" || /preRegVat/.test(x.kind))?.id ?? props[2]!.id) : { ok: false };
  chk("TAXOPT2-O4", "OAuth (อ่าน + เสนอ): เรียกทั้ง 3 ตัว ⇒ ข้อเสนอ PENDING ในห้องของคนที่เชื่อม (u~<userId>~ · ผูกกับการเชื่อม) · ยังไม่มีอะไรเปลี่ยน · เจ้าของกดยืนยันข้อเสนอการเลือก VAT ⇒ มีผล (ผู้รับผิดชอบ = คนกดยืนยัน)", all({
    three: props.length === 3 && props.every((x: Any) => x.status === "PENDING" && String(x.conversationId).startsWith(`u~${owner.id}~`)),
    room: !!grantFull?.conversationId && props.every((x: Any) => x.conversationId === grantFull.conversationId),
    card: props.some((x: Any) => /ขายเมื่อ \d/.test(x.summary ?? "")) && props.some((x: Any) => /อายุบัตร: \d+ เดือน → 30 เดือน/.test(x.summary ?? "")),
    notApplied: stillSame,
    confirmed: eO.ok === true && (await prisma.giftCard.findUnique({ where: { id: cards[2].giftCardId } }))?.preRegUseVat === "NO_VAT" && (await prisma.giftCard.findUnique({ where: { id: cards[2].giftCardId } }))?.preRegDecidedById === owner.id,
  }), "proposals", { pids, kinds: props.map((x: Any) => [x.kind, x.status, x.summary?.slice(0, 120)]), calls: wCalls.map((r) => JSON.stringify(r.json).slice(0, 220)), eO });
} catch (e) {
  chk("FATAL", "ชุดทดสอบล้มกลางทาง", false, "no throw", e instanceof Error ? `${e.message}\n${e.stack?.split("\n").slice(0, 6).join("\n")}` : String(e));
} finally {
  if (tid && !KEEP) await purgeTenant(tid).catch((e: unknown) => console.log("purge fail", e));
  const bad = cks.filter((c) => !c.ok);
  console.log(`\nสรุป TAXOPT2 API: ผ่าน ${cks.length - bad.length}/${cks.length}${bad.length ? ` · ตก ${bad.map((c) => c.id).join(" ")}` : ""}`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "qc-account-api-taxopt2", passed: cks.length - bad.length, total: cks.length, failed: bad.map((c) => c.id) })}`);
  await prisma.$disconnect();
  process.exit(bad.length ? 1 : 0);
}
