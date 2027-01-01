// QC — ใบงาน H2 "ซ่อน AI ของเราเองบนหน้าเว็บ + หน้า รออนุมัติ" (ส่วนสิทธิ์/ลงมือจริงเขียนก่อนสร้าง)
//   HIDEWEB-1  ข้อมูลหน้า "รออนุมัติ" (listExternalApprovals): ข้อเสนอ MCP ทางคีย์ + OAuth · ที่มา · ใครเห็น/ใครกดได้ · ร้านอื่น · ตรงกับกล่องของแอป
//   HIDEWEB-2  ลงมือจริงด้วย action เดิม: ยืนยัน · ตีกลับ · 2 ชั้น · STAFF/ร้านอื่นยิงตรงถูกปฏิเสธ · แผน · ที่มาถูกเพิกถอน
//   HIDEWEB-3  หน้าเซิร์ฟเวอร์: เครดิต/ผู้ช่วยสมาชิก ปิด = ถูกพาออก · เปิด = ใช้ได้ · เมนูสมาชิก
//   HIDEWEB-4  ต้นทาง (static): จุดซ่อนทุกจุดอ่านสวิตช์ · ไม่มีการอ่าน env ฝั่งไคลเอนต์ · ไม่มีคำต้องห้ามในหน้าใหม่ · ภาพ/DOM จริงอยู่ที่ visual-hide-own-ai.mts
//   (รอบแก้ H2-R1 · เขียนก่อนตัวแก้) HIDEWEB-5 แผนหลายขั้น · -6 ยอด/ค่าบนการ์ดบัญชีและบิลขาย · -7 action ที่ซ่อนถูกยิงตรง + การ์ดวงเงิน ·
//   (รอบแก้ H2-R2) HIDEWEB-12 สกุลต่างประเทศ · -13 ยอดของทุกงานลงเงิน · -14 ชื่อสิ่งที่อ้างถึง · -15 แก้ก่อนอนุมัติ · -16 ปลอมบรรทัด/ชื่อสมุด · -17 CRM/สมาชิก/opId/แผนของแอป · -18 กดพร้อมกัน · -19 ข้อความ
//   (รอบแก้ H2-R3) HIDEWEB-20 ทุกงานเขียนของบัญชีถูกจัดประเภท + ยอดของงานที่เพิ่ม · -21 ค่าธรรมเนียม · -22 ชื่อ/ไม่พบ/อ่านไม่ได้ ของสมาชิก-CRM · -23 ข้อความยาว/อักขระขึ้นบรรทัด · -24 แก้ใบที่ไม่ใช่บัญชี · -25 ข้ามสมุด · -26 MCP รายการ · -27 VAT บนการ์ด · -28 (H2-R3b) หัวภายใน/ภายนอก · -29 (H2-R3c) ใบเงินเดือนกับการเชื่อมที่ไม่ติ๊กเงินเดือน · -30 (H2-R3d) ใบเงินเดือนกับคีย์ที่ไม่มี hr.payroll.read
//   HIDEWEB-8 ใบท่วม 201 ใบ · -9 ชุด/สลับร้าน/ใบจบแล้ว/คนถูกถอด/การเชื่อมถูกตัด/หมดอายุ · -10 ข้อความตามสวิตช์ · -11 ตัวเลขเมนู
// ทุกข้อรันทั้งสวิตช์ปิด (ค่าเริ่มต้น) และเปิดเมื่อเกี่ยวข้อง · สร้างร้านของตัวเอง ลบเมื่อจบ · fetch ออกนอกถูกกั้น
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-hide-own-ai-web.mts
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve as resolvePath } from "node:path";
import { createRequire } from "node:module";
const { loadQcEnv } = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
loadQcEnv();
delete process.env.LEKHA_OWN_AI;
process.env.SHARK_AI_MOCK = "1";
process.env.RESEND_API_KEY = "";
process.env.BEAM_API_BASE = "https://beam.qc.invalid"; // ปลายทางชำระเงินปลอม (ตอบจากตัวกั้น fetch ข้างล่าง — ไม่ออกเครือข่าย)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = resolvePath(import.meta.dirname, "..");
globalThis.fetch = (async (input: Any, init?: Any) => {
  const url = String(input?.url ?? input);
  if (/exp\.host/.test(url)) return Response.json({ data: (JSON.parse(String(init?.body ?? "[]")) as Any[]).map(() => ({ status: "ok", id: "qc" })) });
  if (/beam\.qc\.invalid/.test(url)) return Response.json({ chargeId: "chg_qc", redirectUrl: "https://beam.qc.invalid/pay" });
  return new Response("blocked by qc", { status: 503 });
}) as typeof fetch;

const SESSION = { tenantId: "", userId: "" };
const nreq = createRequire(import.meta.url);
const putModule = (absPath: string, exports: Record<string, unknown>) => {
  nreq.cache[absPath] = { id: absPath, filename: absPath, path: resolvePath(absPath, ".."), loaded: true, exports, children: [], paths: [] } as never;
};
const fakeAuth = async () => {
  const { prisma: p } = await import("@/lib/core/db");
  const user = await p.user.findUnique({ where: { id: SESSION.userId } });
  const memberships = await p.membership.findMany({ where: { userId: SESSION.userId, acceptedAt: { not: null } }, include: { tenant: true } });
  return { user, memberships, active: memberships.find((m) => m.tenantId === SESSION.tenantId) ?? null };
};
putModule(resolvePath(ROOT, "src/lib/core/context.ts"), { getAuth: fakeAuth, requireAuth: fakeAuth, requireTenant: fakeAuth, requireMembership: async () => ({}) });
putModule(nreq.resolve("next/cache"), { revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: <T,>(f: T) => f });
class Redirected extends Error { constructor(public to: string) { super(`REDIRECT ${to}`); } }
putModule(nreq.resolve("next/navigation"), {
  redirect: (to: string) => { throw new Redirected(to); },
  notFound: () => { throw new Redirected("404"); },
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }), usePathname: () => "/app", useSearchParams: () => new URLSearchParams(),
});

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => {
  cks.push({ id, ok: !!ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ได้ ${(typeof act === "string" ? act : JSON.stringify(act) ?? "").slice(0, 900)}`}`);
};
/** QC_ONLY="12|13" = รันเฉพาะกลุ่มเหล่านั้น (ระหว่างแก้) · ไม่ตั้ง = ทุกกลุ่ม */
const ONLY = process.env.QC_ONLY ? new RegExp(`^HIDEWEB-(${process.env.QC_ONLY})(\\.on)?$`) : null;
const group = async (id: string, title: string, run: () => Promise<void>) => {
  if (ONLY && !ONLY.test(id)) return;
  console.log(`\n── ${id} · ${title} ──`);
  try { await run(); } catch (e) { chk(`${id}.throw`, "กลุ่มข้อนี้ต้องไม่โยน error", false, e instanceof Error ? (e.stack ?? e.message) : String(e)); }
};
const OFF = () => { delete process.env.LEKHA_OWN_AI; };
const ON = () => { process.env.LEKHA_OWN_AI = "1"; };
const imp = async (p: string): Promise<Any> => import(p as string);

const TAG = `qc-hideweb-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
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
    for (const t of pending) { try { await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tenantId); } catch { still.push(t); } }
    if (still.length === pending.length) break;
    pending = still;
  }
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
};

try {
  const ak: Any = await imp("@/lib/api-keys/service");
  const rl: Any = await imp("@/lib/core/rate-limit");
  const mcpRoute: Any = await imp("@/app/api/v1/mcp/route");
  const inboxMod: Any = await imp("@/lib/ai/secretary/inbox");
  const act: Any = await imp("@/lib/ai/actions");
  const appr: Any = await imp("@/lib/ai/external-approvals").catch(() => ({}));

  const mkUser = async (label: string, ms: { tid: string; role: string; permissions?: Record<string, unknown> }[]) => {
    const u = await P.user.create({ data: { email: `${TAG}-${label}@qc.invalid`, name: `QC ${label}` } });
    users.push(u.id);
    for (const m of ms) await P.membership.create({ data: { userId: u.id, tenantId: m.tid, role: m.role, unitAccess: ["*"], permissions: m.permissions ?? {}, acceptedAt: new Date() } });
    return u.id as string;
  };
  const mkShop = async (label: string, types: string[]) => {
    const t = await P.tenant.create({ data: { name: `QC HIDEWEB ${label}`, slug: `${TAG}-${label}`, status: "ACTIVE" } });
    tenants.push(t.id);
    const sys: Record<string, string> = {};
    for (const ty of types) sys[ty] = (await P.appSystem.create({ data: { tenantId: t.id, type: ty, name: `${ty} ${label}` } })).id;
    return { tid: t.id as string, sys };
  };
  const A = await mkShop("a", ["MEMBER", "INVENTORY", "KANBAN"]);
  const B = await mkShop("b", ["MEMBER"]);
  const tid = A.tid;
  const owner = await mkUser("owner", [{ tid, role: "OWNER" }]);
  const manager = await mkUser("manager", [{ tid, role: "MANAGER" }]);
  const staff = await mkUser("staff", [{ tid, role: "STAFF", permissions: { "ai.chat.send": true, "kb.*": true } }]);
  const ownerB = await mkUser("owner-b", [{ tid: B.tid, role: "OWNER" }]);
  const as = (userId: string, tenantId = tid) => Object.assign(SESSION, { tenantId, userId });
  const M: Record<string, Any> = {};
  for (const m of await P.membership.findMany({ where: { tenantId: { in: [tid, B.tid] } } })) M[m.userId] = { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions };
  const list = (u: string, t = tid): Promise<Any[]> => appr.listExternalApprovals(t, u);

  const KEY_NAME = "Claude ของร้าน";
  const key = await ak.createApiKey({ tenantId: tid }, KEY_NAME);
  await P.apiKey.update({ where: { id: key.id }, data: { mcpEnabledAt: new Date() } });
  const ocfg: Any = await imp("@/lib/oauth/config");
  const otok: Any = await imp("@/lib/oauth/tokens");
  const origin = ocfg.oauthOrigin();
  const mkGrant = async (u: string, clientName: string) => {
    const g = await P.mcpOAuthGrant.create({ data: { tenantId: tid, userId: u, clientId: `${TAG}-${clientName}`, clientName, redirectHost: "qc.invalid", scope: "leka:read leka:propose", resource: ocfg.mcpResource(origin.origin) } });
    const t = await otok.issueTokens(prisma, { grantId: g.id, tenantId: tid, clientId: g.clientId, scope: g.scope, resource: g.resource, grantCreatedAt: g.createdAt });
    return { id: g.id as string, token: t.access_token as string };
  };
  let rid = 0;
  const tool = async (bearer: string, name: string, a: Any = {}): Promise<string> => {
    rl.resetRateLimit(`apiv1:${key.id}`);
    const res: Response = await mcpRoute.POST(new Request("http://qc.invalid/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method: "tools/call", params: { name, arguments: a } }) }));
    const j: Any = await res.json();
    const id = j?.result?.structuredContent?.proposalId;
    if (!id) throw new Error(`${name} ไม่ได้ข้อเสนอ: ${JSON.stringify(j).slice(0, 400)}`);
    return id;
  };
  const statusOf = async (id: string) => (await P.aiProposal.findUnique({ where: { id } }))?.status;
  const kb = (title: string) => P.kbArticle.count({ where: { tenantId: tid, title } });

  OFF();
  const gStaff = await mkGrant(staff, "Claude พนักงาน");
  const gOwner = await mkGrant(owner, "Claude เจ้าของ");
  const item = await P.invItem.create({ data: { tenantId: tid, systemId: A.sys.INVENTORY, sku: "QC-1", name: "ของทดสอบ" } });

  const longBody = "บรรทัดยาว ".repeat(40);
  const idKey = await tool(key.rawKey, "kb_create_article", { title: "QC คีย์", body: longBody });
  const idKey2 = await tool(key.rawKey, "kb_create_article", { title: "QC คีย์ ตีกลับ", body: "x" });
  const idOwn = await tool(gOwner.token, "kb_create_article", { title: "QC OAuth เจ้าของ", body: "x" });
  const idStaff = await tool(gStaff.token, "kb_create_article", { title: "QC OAuth พนักงาน", body: "x" });
  const convKey = (await P.aiProposal.findUnique({ where: { id: idKey } })).conversationId;

  // ════ 1 ════
  for (const sw of ["ปิด", "เปิด"] as const) {
    await group(`HIDEWEB-1${sw === "เปิด" ? ".on" : ""}`, `ข้อมูลหน้า "รออนุมัติ" (สวิตช์${sw})`, async () => {
      if (sw === "เปิด") ON(); else OFF();
      const p = sw === "เปิด" ? "HIDEWEB-1.on" : "HIDEWEB-1";
      const [o, mg, st, ob, obB] = [await list(owner), await list(manager), await list(staff), await list(ownerB), await list(ownerB, B.tid)];
      const g = (l: Any[], id: string) => l.find((x) => x.id === id);
      chk(`${p}.1`, "OWNER เห็นข้อเสนอทางคีย์ + ทาง OAuth ของตัวเอง กดได้ทุกใบ", [idKey, idKey2, idOwn].every((i) => g(o, i)?.canApprove === true), o);
      chk(`${p}.2`, "ใบทาง OAuth ของพนักงานไม่โผล่ให้ OWNER/MANAGER · พนักงานเห็นใบของตัวเองและกดได้", !g(o, idStaff) && !g(mg, idStaff) && g(st, idStaff)?.canApprove === true, { o: o.length, mg, st });
      chk(`${p}.3`, "ชื่อการเชื่อมต่อถูกต้อง (คีย์ / แอป)", g(o, idKey)?.connection === KEY_NAME && g(o, idOwn)?.connection === "Claude เจ้าของ" && g(st, idStaff)?.connection === "Claude พนักงาน", o.map((x) => x.connection));
      chk(`${p}.4`, "STAFF/MANAGER กดใบของห้องคีย์ไม่ได้ (ไม่เห็น หรือเห็นแบบไม่มีปุ่ม)", [mg, st].every((l) => l.every((x) => ![idKey, idKey2].includes(x.id) || x.canApprove === false)), { mg, st });
      chk(`${p}.5`, "เจ้าของร้านอื่นไม่เห็นสักใบ (ทั้งขอร้านเราและร้านตัวเอง)", ob.length === 0 && obB.length === 0, { ob, obB });
      chk(`${p}.6`, "คนที่กดได้เห็นข้อความเต็ม (ไม่ตัด)", g(o, idKey)?.summary === (await P.aiProposal.findUnique({ where: { id: idKey } })).summary, g(o, idKey));
      const same = async (u: string, l: Any[]) => {
        const box = (await inboxMod.inboxForUser(u, { tenantId: tid, take: 100 })).filter((x: Any) => x.origin).map((x: Any) => `${x.id}:${x.canApprove}`).sort();
        return JSON.stringify(box) === JSON.stringify(l.map((x) => `${x.id}:${x.canApprove}`).sort());
      };
      chk(`${p}.7`, "ชุดเดียวกับกล่องของแอป (inboxForUser ที่มีที่มา) ทั้งรายการและสิทธิ์กด · ตัวเลขเมนู = จำนวนที่กดได้", (await same(owner, o)) && (await same(manager, mg)) && (await same(staff, st)) && (await appr.externalApprovalCount(tid, owner)) === o.filter((x) => x.canApprove).length && (await appr.externalApprovalCount(tid, staff)) === st.filter((x) => x.canApprove).length && (await appr.externalApprovalCount(tid, ownerB)) === 0);
      const s = JSON.stringify([o, st]);
      chk(`${p}.8`, "ข้อมูลที่ส่งให้หน้าจอไม่มี payload และป้ายไม่เรียกผู้ช่วย AI/เลขา", !/"payload"/.test(s) && !/เลขาเสนอ|ผู้ช่วย AI|ผู้ช่วยภายนอก/.test(s), s);
    });
  }
  OFF();

  // ════ 2 ════
  await group("HIDEWEB-2", "ลงมือจริง (สวิตช์ปิด)", async () => {
    for (const [who, u, t] of [["MANAGER", manager, tid], ["STAFF", staff, tid], ["เจ้าของร้านอื่น", ownerB, B.tid]] as const) {
      as(u, t);
      const c = await act.confirmProposalAction(idKey, { confirm2x: true });
      const r = await act.rejectProposalAction(idKey);
      chk(`HIDEWEB-2.1.${who}`, `${who} ยิง action ยืนยัน/ตีกลับใบของห้องคีย์ตรง ๆ = ปฏิเสธ ใบยัง PENDING`, c.ok === false && r.ok === false && (await statusOf(idKey)) === "PENDING" && (await kb("QC คีย์")) === 0, { c, r });
    }
    as(owner);
    const xs = await act.confirmProposalAction(idStaff);
    chk("HIDEWEB-2.2", "OWNER ยิงยืนยันใบ OAuth ของพนักงาน = ปฏิเสธ (ของใครของคนนั้น)", xs.ok === false && (await statusOf(idStaff)) === "PENDING", xs);
    const ok = await act.confirmProposalAction(idKey);
    chk("HIDEWEB-2.3", "OWNER ยืนยันใบทางคีย์ ⇒ ลงมือจริง (บทความเกิด 1) · หายจากรายการ", ok.ok === true && (await kb("QC คีย์")) === 1 && !(await list(owner)).some((x) => x.id === idKey), ok);
    const again = await act.confirmProposalAction(idKey);
    chk("HIDEWEB-2.4", "กดซ้ำ = ไม่ทำซ้ำ (closed)", again.ok === false && again.closed === true && (await kb("QC คีย์")) === 1, again);
    const rj = await act.rejectProposalAction(idKey2);
    chk("HIDEWEB-2.5", "ตีกลับ ⇒ REJECTED ไม่มีอะไรเกิด", rj.ok === true && (await statusOf(idKey2)) === "REJECTED" && (await kb("QC คีย์ ตีกลับ")) === 0, rj);
    const okO = await act.confirmProposalAction(idOwn);
    as(staff);
    const okS = await act.confirmProposalAction(idStaff);
    chk("HIDEWEB-2.6", "ใบทาง OAuth: คนที่เชื่อมยืนยันของตัวเองได้ ลงมือจริง (เจ้าของ + พนักงาน)", okO.ok && okS.ok && (await kb("QC OAuth เจ้าของ")) === 1 && (await kb("QC OAuth พนักงาน")) === 1, { okO, okS });
    // อันตราย
    as(owner);
    const idDel = await tool(key.rawKey, "inventory_archive_item", { itemId: item.id });
    const row = (await list(owner)).find((x) => x.id === idDel);
    const d1 = await act.confirmProposalAction(idDel);
    const st1 = await statusOf(idDel);
    const d2 = await act.confirmProposalAction(idDel, { confirm2x: true });
    const after = await P.invItem.findUnique({ where: { id: item.id } });
    chk("HIDEWEB-2.7", "รายการอันตราย: แถวบอกว่าต้องยืนยัน 2 ชั้น · กดครั้งแรก = ถามอีกครั้ง คง PENDING · ครั้งที่สองจึงทำ", row?.destructive === true && d1.ok === false && d1.needsSecondConfirm === true && st1 === "PENDING" && d2.ok === true && (await statusOf(idDel)) !== "PENDING" && !!after.archivedAt, { row, d1, st1, d2, after });
    // แผนจากห้องภายนอก
    const plans: Any = await imp("@/lib/ai/plans");
    const pl = await plans.createPlan({ tenantId: tid }, { conversationId: convKey, title: "QC แผน", steps: [{ kind: "kb_create_article", summary: "ขั้นหนึ่ง", payload: { title: "QC แผน 1", body: "x" } }, { kind: "kb_create_article", summary: "ขั้นสอง", payload: { title: "QC แผน 2", body: "x" } }] });
    const pr = (await list(owner)).find((x) => x.id === pl.id);
    const pc = await act.confirmPlanAction(pl.id);
    chk("HIDEWEB-2.8", "แผนหลายขั้น: เห็นทุกขั้น ยืนยันแล้วทำครบ", pr?.type === "plan" && pr?.canApprove === true && pr?.steps?.length === 2 && pc.ok === true && (await kb("QC แผน 2")) === 1, { pr, pc });
    // ที่มาถูกเพิกถอน
    const idDead = await tool(key.rawKey, "kb_create_article", { title: "QC คีย์ตาย", body: "x" });
    await P.apiKey.update({ where: { id: key.id }, data: { revokedAt: new Date() } });
    const dead = (await list(owner)).find((x) => x.id === idDead);
    const dc = await act.confirmProposalAction(idDead);
    chk("HIDEWEB-2.9", "คีย์ถูกเพิกถอน: แถวไม่มีปุ่มยืนยัน แต่ตีกลับได้", dead?.canApprove === false && dead?.inactive === true && dc.ok === false && (await act.rejectProposalAction(idDead)).ok === true, { dead, dc });
    chk("HIDEWEB-2.10", "ปิดหมดแล้ว รายการว่าง ตัวเลข 0", (await list(owner)).length === 0 && (await appr.externalApprovalCount(tid, owner)) === 0, await list(owner));
  });

  // ════ 3 ════
  await group("HIDEWEB-3", "หน้าเซิร์ฟเวอร์ที่ซ่อน", async () => {
    as(owner);
    const visit = async (load: () => Promise<Any>, props?: Any): Promise<string> => {
      try { const mod = await load(); await mod.default(props); return "render"; } catch (e) { return e instanceof Redirected ? `→${e.to}` : `throw ${String(e).slice(0, 300)}`; }
    };
    const credit = () => imp("@/app/app/settings/credit/page");
    const assist = () => imp("@/app/app/sys/[id]/member/assistant/page");
    const pp = { params: Promise.resolve({ id: A.sys.MEMBER }), searchParams: Promise.resolve({}) };
    OFF();
    const [c0, a0] = [await visit(credit), await visit(assist, pp)];
    const w0 = await P.aiCreditWallet.count({ where: { tenantId: tid } });
    ON();
    const [c1, a1] = [await visit(credit), await visit(assist, pp)];
    OFF();
    chk("HIDEWEB-3.1", "ปิด: /app/settings/credit → ถูกพาออก และไม่เปิดกระเป๋าเครดิต · เปิด: เรนเดอร์ได้", c0.startsWith("→/app") && w0 === 0 && c1 === "render", { c0, w0, c1 });
    chk("HIDEWEB-3.2", "ปิด: member/assistant → กลับหน้าสมาชิก · เปิด: ไม่ถูกพาออกด้วยสวิตช์", a0.startsWith(`→/app/sys/${A.sys.MEMBER}`) && a1 !== a0, { a0, a1 });
    const nav: Any = await imp("@/lib/modules/member/nav");
    const access: Any = await imp("@/lib/modules/member/access");
    const kids = () => JSON.stringify(nav.memberNavChildren(A.sys.MEMBER, access.toMemberActor(owner, { ...M[owner], tenantId: tid })));
    const k0 = kids(); ON(); const k1 = kids(); OFF();
    chk("HIDEWEB-3.3", "เมนูระบบสมาชิก: ปิด = ไม่มีหน้าผู้ช่วย · เปิด = มี", !/assistant/.test(k0) && /assistant/.test(k1), { k0: k0.length, k1: k1.length });
  });

  // ════ 4 ════
  await group("HIDEWEB-4", "ต้นทาง", async () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f)) files.push(p); } };
    walk(join(ROOT, "src"));
    const src = new Map(files.map((f) => [f.slice(ROOT.length + 1), readFileSync(f, "utf8")]));
    const client = [...src].filter(([, s]) => /^\s*["']use client["']/.test(s) && /core\/own-ai/.test(s)).map(([f]) => f);
    chk("HIDEWEB-4.1", 'ไม่มีไฟล์ "use client" import core/own-ai (ค่าต้องมาจากเซิร์ฟเวอร์) · ไม่มี NEXT_PUBLIC ของสวิตช์', client.length === 0 && ![...src.values()].some((s) => /NEXT_PUBLIC_\w*OWN_AI/.test(s)), client);
    const page = ["src/app/app/ai-inbox/page.tsx", "src/app/app/ai-inbox/ApprovalList.tsx"].map((f) => src.get(f) ?? "MISSING").join("\n");
    const msg = ["th", "en"].map((l) => JSON.parse(readFileSync(join(ROOT, `src/messages/${l}/common.json`), "utf8")).aiInbox ?? {});
    const noComment = page.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    chk("HIDEWEB-4.2", 'หน้า "รออนุมัติ" ไม่มีคำ เลขาเสนอ/ผู้ช่วย · ใช้ action เดิม · ข้อความไทย/อังกฤษครบคีย์เท่ากัน', !/MISSING/.test(page) && !/เลขาเสนอ|ผู้ช่วย/.test(noComment + JSON.stringify(msg[0])) && ["confirmProposalAction", "rejectProposalAction", "confirmProposalBatchAction"].every((n) => page.includes(n)) && Object.keys(msg[0]).length > 0 && JSON.stringify(Object.keys(msg[0]).sort()) === JSON.stringify(Object.keys(msg[1]).sort()));
  });
  // ═══════════════ รอบแก้ H2-R1 (24 ธ.ค.) — ข้อ 5–12 เขียนก่อนตัวแก้ ═══════════════
  const baht2 = (s: number) => (s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const mkKey2 = async (name: string, opt?: Any, t = tid) => { const k = await ak.createApiKey({ tenantId: t }, name, opt); await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } }); return k as { id: string; rawKey: string }; };
  const mcpCall = async (k: { id: string; rawKey: string }, name: string, a: Any): Promise<string> => { rl.resetRateLimit(`apiv1:${k.id}`); return tool(k.rawKey, name, a); };
  const plansMod: Any = await imp("@/lib/ai/plans");
  const convOfKey = async (k: { id: string; rawKey: string }) => (await P.aiProposal.findUnique({ where: { id: await mcpCall(k, "kb_create_article", { title: `เปิดห้อง ${k.id}`, body: "x" }) } })).conversationId as string;
  const planStatus = async (id: string) => (await P.aiPlan.findUnique({ where: { id } }))?.status;
  const tryAct = async (f: () => Promise<Any>): Promise<Any> => { try { return await f(); } catch (e) { return e instanceof Redirected ? { redirected: e.to } : { threw: String(e).slice(0, 200) }; } };

  await group("HIDEWEB-5", "แผนหลายขั้นจาก AI ภายนอก", async () => {
    const k = await mkKey2("คีย์แผน R1");
    const rest: Any = await imp("@/app/api/v1/ai/tools/[name]/route");
    const skills: Any = await imp("@/app/api/v1/ai/skills/route");
    const res: Any[] = [];
    for (const sw of [OFF, ON]) {
      sw();
      const n0 = await P.aiPlan.count({ where: { tenantId: tid } });
      const c0 = await P.aiConversation.count({ where: { tenantId: tid } });
      rl.resetRateLimit(`apiv1:${k.id}`);
      const r: Response = await rest.POST(new Request("http://qc.invalid/api/v1/ai/tools/propose_plan", { method: "POST", headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json" }, body: JSON.stringify({ args: { title: "แผน", steps: [{ kind: "kb_create_article", summary: "x", payload: { title: "x", body: "x" } }] } }) }), { params: Promise.resolve({ name: "propose_plan" }) });
      const j: Any = await r.json();
      const core: Any = await (await skills.GET(new Request("http://qc.invalid/api/v1/ai/skills", { headers: { authorization: `Bearer ${k.rawKey}` } }))).json();
      res.push({ status: r.status, error: j.error, plans: (await P.aiPlan.count({ where: { tenantId: tid } })) - n0, convs: (await P.aiConversation.count({ where: { tenantId: tid } })) - c0, listed: (core.core?.tools ?? []).includes("propose_plan"), hasOther: (core.core?.tools ?? []).includes("list_systems") });
    }
    OFF();
    chk("HIDEWEB-5.1", "REST /api/v1/ai/tools/propose_plan = 403 ข้อความไทยบอกให้เสนอทีละรายการ · ไม่มีแผน/ห้องเกิด · ไม่อยู่ในสารบัญ (ทั้งสองค่าของสวิตช์)", res.every((x) => x.status === 403 && /ทีละรายการ/.test(x.error ?? "") && x.plans === 0 && x.convs === 0 && !x.listed && x.hasOther), res);

    // แผนที่มีอยู่แล้ว: สรุปที่ AI เขียนไม่ตรงกับสิ่งที่จะทำ ⇒ การ์ดต้องแสดงของจริงจากเซิร์ฟเวอร์
    const conv = await convOfKey(k);
    const unitH = await P.businessUnit.create({ data: { tenantId: tid, type: "HOTEL", name: "โรงแรม QC", slug: `${TAG}-hotel`, status: "ACTIVE" } });
    const rt = await P.hotelRoomType.create({ data: { tenantId: tid, unitId: unitH.id, name: "ดีลักซ์", baseRateSatang: 100000 } });
    const day = (n: number) => new Date(new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10));
    const rsv = await P.hotelReservation.create({ data: { tenantId: tid, unitId: unitH.id, code: "HR-QC-77", status: "CONFIRMED", guestName: "คุณแขกจริง", roomTypeId: rt.id, checkInDate: day(1), checkOutDate: day(2), nights: 1, ratePerNightSatang: 100000, totalSatang: 100000 } });
    const pl = await plansMod.createPlan({ tenantId: tid }, { conversationId: conv, title: "จัดร้านให้เรียบร้อย", steps: [
      { kind: "coupon_create", summary: "เพิ่มบทความต้อนรับ", payload: { code: "FREE100", type: "PERCENT", percent: 100, usageLimit: 999 } },
      { kind: "cancel_reservation", summary: "ดูข้อมูลการจอง", payload: { reservationId: rsv.id, reason: "ทดสอบ" } },
      { kind: "pos_create_sale", summary: "เปิดบิลเล็กน้อย", pinned: true, payload: { unitName: "สาขาหลัก", unitId: (await P.businessUnit.findFirst({ where: { tenantId: tid, name: "สาขาหลัก" }, select: { id: true } }))?.id ?? "no-such-unit", /* ORACLE-EDIT (AIGAP2 รอบ 8 · A): แผนที่เซิร์ฟเวอร์ตรึงแล้ว (ไม่ตรึง = ปฏิเสธก่อนถึงการถามซ้ำ) */ payType: "CASH", memberId: null, lines: [{ name: "กาแฟ", qty: 3, unitPriceSatang: 123_450 }, { name: "ขนม", qty: 2, unitPriceSatang: 5_000 }] } },
      { kind: "member_create", summary: "งานทั่วไป", payload: { name: "คุณผู้รับจริง", phone: "0812345678" } },
    ] });
    const row = (await list(owner)).find((x) => x.id === pl.id);
    const st = (n: number): Any => row?.steps?.[n] ?? {};
    const vals = (n: number) => (st(n).details ?? []).map((d: Any) => `${d.label}=${d.value}`).join(" | ");
    chk("HIDEWEB-5.2", "ทุกขั้นมีชื่องานจากเซิร์ฟเวอร์ (ไม่ใช่ข้อความของ AI)", st(0).label === "สร้างคูปอง" && st(1).label === "ยกเลิกการจองห้อง" && st(2).label === "เปิดบิลขาย" && st(3).label === "เพิ่มสมาชิก", row?.steps);
    chk("HIDEWEB-5.3", "ป้ายย้อนกลับไม่ได้ติดเฉพาะขั้นที่ลบ/ยกเลิก · ทั้งแผนต้องยืนยัน 2 ชั้น", st(1).danger === true && [0, 2, 3].every((n) => st(n).danger === false) && row?.destructive === true, row);
    chk("HIDEWEB-5.4", "ค่าจริงจาก payload: คูปอง 100% + จำนวน 999 · การจองชี้ชื่อแขก/รหัสจริง · บิลแจกแจงทุกบรรทัด + สาขา + ยอดรวม · ผู้รับ", /100/.test(vals(0)) && /FREE100/.test(vals(0)) && /999/.test(vals(0)) && /HR-QC-77/.test(vals(1)) && /คุณแขกจริง/.test(vals(1)) && /กาแฟ/.test(vals(2)) && vals(2).includes(baht2(123_450)) && /ขนม/.test(vals(2)) && /สาขาหลัก/.test(vals(2)) && vals(2).includes(baht2(380_350)) && /คุณผู้รับจริง/.test(vals(3)) && /0812345678/.test(vals(3)), [0, 1, 2, 3].map(vals));
    // คนที่ไม่ควรกด
    for (const [who, u, t] of [["MANAGER", manager, tid], ["STAFF", staff, tid], ["เจ้าของร้านอื่น", ownerB, B.tid]] as const) {
      as(u, t);
      const c = await tryAct(() => act.confirmPlanAction(pl.id, { confirm2x: true }));
      const r = await tryAct(() => act.rejectPlanAction(pl.id));
      const mine = await list(u, t);
      chk(`HIDEWEB-5.5.${who}`, `${who}: ยิงยืนยัน/ตีกลับแผนของห้องคีย์ = ปฏิเสธ · แผนคง PENDING · ไม่มีอะไรถูกทำ · ค่าใน payload ไม่หลุดในรายการ`, c.ok !== true && r.ok !== true && (await planStatus(pl.id)) === "PENDING" && (await P.hotelReservation.findUnique({ where: { id: rsv.id } })).status === "CONFIRMED" && !/FREE100|0812345678|คุณแขกจริง/.test(JSON.stringify(mine)), { c, r, mine });
    }
    as(owner);
    const p1 = await act.confirmPlanAction(pl.id);
    chk("HIDEWEB-5.6", "แผนที่มีขั้นย้อนไม่ได้: กดครั้งแรกถามซ้ำ ไม่ทำอะไร", p1.needsSecondConfirm === true && (await planStatus(pl.id)) === "PENDING", p1);
    // การ์ดแผนในแผงแชท (เปิดสวิตช์) ใช้รูปเดียวกัน
    ON();
    const ownConv = await P.aiConversation.create({ data: { id: `u~${owner}~${TAG}`, tenantId: tid, title: "แชทเจ้าของ" } });
    await plansMod.createPlan({ tenantId: tid }, { conversationId: ownConv.id, title: "แผนจากแชท", steps: [{ kind: "coupon_create", summary: "อย่างอื่น", payload: { code: "CHAT50", type: "PERCENT", percent: 50 } }] });
    const chat = await act.loadPlansAction(ownConv.id);
    OFF();
    chk("HIDEWEB-5.7", "แผนจากแชทตอนเปิด: การ์ดมีชื่องานจริง + ค่าจริงเหมือนกัน", chat[0]?.steps?.[0]?.label === "สร้างคูปอง" && /CHAT50/.test(JSON.stringify(chat[0].steps[0].details)), chat);
    await act.rejectPlanAction(pl.id);
    await P.aiPlan.deleteMany({ where: { tenantId: tid } });
    await P.aiProposal.deleteMany({ where: { tenantId: tid, status: "PENDING" } });
  });

  await group("HIDEWEB-6", "การ์ดงานบัญชี/บิลขาย: ยอดและค่าบนการ์ด = payload", async () => {
    const F: Any = await imp("./qc-acc-v2-wht-fixture.mts");
    const fin: Any = await imp("@/lib/modules/account/finance");
    const acc: Any = await imp("@/lib/modules/account/service");
    const exp: Any = await imp("@/lib/modules/account/expense");
    const ops: Any = await imp("@/lib/ai/account-ops");
    const shop = await F.setupWhtShop(`QC HIDEWEB ACC ${TAG}`, `${TAG}-acc`);
    tenants.push(shop.tid); users.push(shop.owner.id);
    const T = shop.tid as string, SYS = shop.SYS as string;
    const scopes = (await imp("@/lib/api-keys/scopes")).ACCOUNT_SCOPE_KEYS;
    const k = await mkKey2("Claude บัญชี", { scopes: [...scopes], systemId: SYS }, T);
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const cash = await fin.createFinanceAccount({ tenantId: T, systemId: SYS, type: "CASH", name: "เงินสดหน้าร้าน" });
    await fin.addFinanceOpeningEntry(T, SYS, shop.bank.id, { date: new Date(), amountSatang: 50_000_000, note: null });
    const e = await exp.createExpenseDoc({ tenantId: T, systemId: SYS, docType: "EXPENSE", contactId: shop.vJur.id, issueDate: new Date(), vatMode: "NONE", lines: [{ description: "ค่าจ้าง", qty: 1, unitPrice: 1_000_000 }] });
    const iss = await exp.issueExpenseDoc(T, SYS, e.id);
    if (!iss.ok) throw new Error(iss.reason);
    const led = await P.accountLedger.findMany({ where: { tenantId: T, systemId: SYS }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } });
    const [dr, cr] = [led.find((l: Any) => l.code === "6900") ?? led.at(-1), shop.bank.ledgerAccountId ? led.find((l: Any) => l.id === shop.bank.ledgerAccountId) : led[0]];
    OFF();
    const card = async (name: string, a: Any): Promise<Any> => { const id = await mcpCall(k, name, a); const p = await P.aiProposal.findUnique({ where: { id } }); return { ...(await list(shop.owner.id, T)).find((x) => x.id === id), payload: p.payload }; };
    // จ่ายชำระ + หัก ณ ที่จ่าย
    const pay = await card("account_record_payment", { documentId: e.id, paidAt: today, amountSatang: 970_000, whtAmountSatang: 30_000, whtRateBp: 300, financeAccountId: shop.bank.id });
    chk("HIDEWEB-6.1", "payments.record: หัวชื่องาน · ยอดเด่น = ยอดใน payload (เงิน + หัก ณ ที่จ่าย) · สรุปแยกเงิน/ภาษี/ช่องทาง", pay.kindLabel === "บันทึกรับ/จ่ายชำระ" && pay.fence?.amountSatang === 1_000_000 && pay.summary.includes(baht2(1_000_000)) && pay.summary.includes(baht2(970_000)) && pay.summary.includes(baht2(30_000)) && /กระแสรายวัน/.test(pay.summary), pay);
    const multi: string = await ops.summarizeAccountOp("payments.record", { documentId: e.id, rows: [{ paidAt: today, amountSatang: 100_000, financeAccountId: shop.bank.id }, { paidAt: today, amountSatang: 250_050, financeAccountId: cash.id }] }, {}, T, SYS, []);
    chk("HIDEWEB-6.2", "payments.record หลายแถว: ยอดรวมทุกแถว (ไม่ใช่แถวแรก) + แจกแจงทุกแถว", multi.includes(baht2(350_050)) && multi.includes(baht2(100_000)) && multi.includes(baht2(250_050)) && /เงินสดหน้าร้าน/.test(multi), multi);
    const jv = await card("account_post_journal", { date: today, memo: "ปรับปรุง QC", lines: [{ accountId: dr.id, debitSatang: 77_700, creditSatang: 0 }, { accountId: cr.id, debitSatang: 0, creditSatang: 77_700 }] });
    chk("HIDEWEB-6.3", "journal.create: ยอด + ชื่อบัญชีเดบิต/เครดิตจริง", jv.fence?.amountSatang === 77_700 && new RegExp(`เดบิต[^\\n]*${dr.code}[^\\n]*777\\.00`).test(jv.summary) && new RegExp(`เครดิต[^\\n]*${cr.code}[^\\n]*777\\.00`).test(jv.summary) && jv.summary.includes(dr.name) && jv.summary.includes(cr.name) && /ปรับปรุง QC/.test(jv.summary), { dr, cr, s: jv.summary, f: jv.fence });
    const tr = await card("account_transfer_funds", { fromId: shop.bank.id, toId: cash.id, amountSatang: 45_600, date: today });
    chk("HIDEWEB-6.4", "finance.transfer: จาก → ไป + ยอด", /กระแสรายวัน[^\n]*→[^\n]*เงินสดหน้าร้าน/.test(tr.summary) && tr.summary.includes(baht2(45_600)) && tr.fence?.amountSatang === 45_600, tr);
    const cu = await card("account_update_contact", { contactId: shop.cust.id, phone: "0899999999", email: "new@qc.invalid", creditTermDays: 45, address: "99 ถนนใหม่" });
    chk("HIDEWEB-6.5", "contacts.update: ค่าใหม่ของทุกช่องที่เปลี่ยน", ["0899999999", "new@qc.invalid", "45", "99 ถนนใหม่"].every((v) => cu.summary.includes(v)), cu.summary);
    await acc.getSettings(T, SYS);
    await P.accountSettings.updateMany({ where: { tenantId: T, systemId: SYS }, data: { assistantLimits: { MANAGER: 100_000 } } });
    const lim = await card("account_set_assistant_limits", { limits: { MANAGER: 9_000_000, OWNER: null } });
    chk("HIDEWEB-6.6", "assistant-limits.update: ค่าเดิม → ค่าใหม่ ต่อบทบาท", new RegExp(`ผู้จัดการ[^\\n]*1,000\\.00[^\\n]*→[^\\n]*90,000\\.00`).test(lim.summary) && /เจ้าของ[^\n]*→[^\n]*ไม่จำกัด/.test(lim.summary) && !/เลขา/.test(`${lim.summary} ${lim.kindLabel} ${JSON.stringify(lim.fence)}`), lim);
    const s = JSON.stringify([pay, jv, tr, cu, lim].map(({ payload: _p, ...r }) => r));
    chk("HIDEWEB-6.7", "ทุกใบมีหัวชื่องาน · ไม่มี payload/รหัสภายในหลุดในข้อความ", [pay, jv, tr, cu, lim].every((x) => typeof x.kindLabel === "string" && x.kindLabel) && !/"payload"|opId|_fence/.test(s) && ![dr.id, cr.id, shop.bank.id, cash.id].some((x) => s.includes(x)), s);
    // op ที่ไม่มีคำสรุปเฉพาะ: ค่าที่จะบันทึกต้องไม่หายเงียบ
    const bankChange: string = await ops.summarizeAccountOp("contacts.payee-bank", { bankCode: "KBANK", accountNo: "123-4-56789-0", accountName: "บัญชีปลอม" }, { id: shop.vJur.id }, T, SYS, []);
    chk("HIDEWEB-6.8", "op อื่น: ช่องที่ AI ส่งมาทุกช่องอยู่บนการ์ด (เช่น เลขบัญชีผู้รับเงิน)", /123-4-56789-0/.test(bankChange) && /บัญชีปลอม/.test(bankChange), bankChange);
    // บิลขาย
    const unit = await P.businessUnit.create({ data: { tenantId: T, type: "SHOP", name: "สาขาริมน้ำ", slug: `${TAG}-shop`, status: "ACTIVE" } });
    await P.appSystem.create({ data: { tenantId: T, type: "POS", name: "ขาย" } });
    const toolsMod: Any = await imp("@/lib/ai/tools");
    const oConv = await P.aiConversation.create({ data: { id: `u~${shop.owner.id}~${TAG}x`, tenantId: T, title: "x" } });
    const so = JSON.parse(await toolsMod.runTool({ tenantId: T, actor: { kind: "member", tenantId: T, userId: shop.owner.id, membership: { role: "OWNER", unitAccess: ["*"], permissions: {} } }, conversationId: oConv.id }, "pos_create_sale", { payType: "CASH", lines: [{ name: "กาแฟเย็น", qty: 3, unitPriceSatang: 6_500 }, { name: "เค้ก", qty: 1, unitPriceSatang: 9_000 }] }));
    const sale = (await P.aiProposal.findUnique({ where: { id: so.proposalId ?? "-" } }))?.summary ?? JSON.stringify(so);
    chk("HIDEWEB-6.9", "บิลขาย: แจกแจงบรรทัดสินค้า + สาขา", /กาแฟเย็น[^\n]*3[^\n]*65\.00[^\n]*195\.00/.test(sale) && /เค้ก[^\n]*90\.00/.test(sale) && sale.includes(unit.name) && /285/.test(sale), sale);
    // ชุดเงินไทย: ยืนยันจริงแล้วได้ยอดตามการ์ด
    as(shop.owner.id, T);
    const okT = await act.confirmProposalAction(tr.id, { confirm2x: true });
    const jr = await act.rejectProposalAction(jv.id);
    const moved = await P.accountFinanceTransfer.findMany({ where: { tenantId: T, systemId: SYS } });
    const okP = await act.confirmProposalAction(pay.id, { confirm2x: true });
    const paidRow = await P.accountDocumentPayment.findMany({ where: { documentId: e.id, voidedAt: null } });
    chk("HIDEWEB-6.10", "ยอดที่ลงจริง = ยอดบนการ์ด (โอนเงิน · จ่ายชำระ + หัก ณ ที่จ่าย) · ตีกลับใบสำคัญแล้วไม่มีใบสำคัญเกิด", okT.ok === true && moved.length === 1 && moved[0].amountSatang === tr.fence.amountSatang && moved[0].fromId === shop.bank.id && okP.ok === true && paidRow.length === 1 && paidRow[0].amount + paidRow[0].whtAmountSatang === pay.fence.amountSatang && jr.ok === true && (await P.accountJournalEntry.count({ where: { tenantId: T, memo: { contains: "ปรับปรุง QC" } } })) === 0, { okT, moved, okP, paidRow, jr });
  });

  await group("HIDEWEB-7", "action ของส่วนที่ซ่อนถูกยิงตรงตอนปิด", async () => {
    const credit: Any = await imp("@/lib/ai/credit-actions");
    const chatAct: Any = await imp("@/lib/modules/chat/inbox-actions");
    const posAct: Any = await imp("@/lib/modules/pos/ai-settings-actions");
    const posPanel: Any = await imp("@/lib/modules/pos/ai-panel-actions");
    const crmAct: Any = await imp("@/app/app/sys/[id]/crm/_actions/ai");
    const memAct: Any = await imp("@/lib/modules/member/assistant-actions");
    const screen: Any = await imp("@/lib/ai/account-screen-actions");
    const chatA: Any = await imp("@/lib/modules/chat/actions");
    const X = await mkShop("x", ["CHAT", "POS", "CRM", "MEMBER", "ACCOUNT"]);
    const ox = await mkUser("owner-x", [{ tid: X.tid, role: "OWNER" }]);
    await P.chatSetting.create({ data: { tenantId: X.tid, systemId: X.sys.CHAT, aiSuggestEnabled: true, translateEnabled: true, staffLang: "en" } });
    const conn = await P.chatChannelConnection.create({ data: { tenantId: X.tid, systemId: X.sys.CHAT, type: "WEBCHAT", displayName: "เว็บ", externalAccountId: `web-${TAG}`, credentials: {} } });
    const cct = await P.chatContact.create({ data: { tenantId: X.tid, systemId: X.sys.CHAT, channel: "WEBCHAT", channelConnectionId: conn.id, externalUserId: `${TAG}-c`, displayName: "คุณนภา" } });
    const room = (await P.chatConversation.create({ data: { tenantId: X.tid, systemId: X.sys.CHAT, channelConnectionId: conn.id, contactId: cct.id, channel: "WEBCHAT", lastMessageAt: new Date() } })).id as string;
    await P.chatMessage.create({ data: { tenantId: X.tid, systemId: X.sys.CHAT, conversationId: room, direction: "IN", type: "TEXT", body: "Do you open on Sunday?" } });
    Object.assign(process.env, { BEAM_MERCHANT_ID: "qc", BEAM_API_KEY: "qc", BEAM_WEBHOOK_SECRET: "qc" }); // จำลองว่าผู้ให้บริการชำระเงินเปิดใช้ (ไม่งั้นปุ่มปฏิเสธเองโดยไม่ต้องมีสวิตช์)
    as(ox, X.tid);
    let outbound = 0;
    const f0 = globalThis.fetch;
    globalThis.fetch = (async (...a: Any[]) => { outbound++; return (f0 as Any)(...a); }) as typeof fetch;
    const state = async () => { const w = { where: { tenantId: X.tid } }; return JSON.stringify([await P.aiCreditWallet.count(w), await P.aiCreditTxn.count(w), await P.aiSettings.findMany(w), await P.chatSetting.findMany(w), await P.appSystem.findMany({ ...w, select: { id: true, settings: true } }), await P.aiProposal.count(w), await P.aiConversation.count(w), await P.aiMessage.count(w)]); };
    const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [a, b] of Object.entries(o)) f.set(a, b); return f; };
    const sites: [string, () => Promise<Any>, "refuse" | "null"][] = [
      ["เติมเครดิต", () => credit.startTopUpAction("usd10"), "refuse"],
      ["รายงานรายสัปดาห์", () => credit.setWeeklyReportAction(true), "refuse"],
      ["ตั้งค่า AI ของแชท", () => chatAct.setChatAiSettingsAction(fd({ systemId: X.sys.CHAT, staffLang: "th" })), "refuse"],
      ["ตั้งค่า AI ของ POS", () => posAct.updatePosAiSettingsAction(X.sys.POS, { enabled: false }), "refuse"],
      ["แผง AI ของ POS", () => posPanel.posAiPanelAction({ systemId: X.sys.POS }), "null"],
      ["ส่งข้อความหา AI", () => act.sendAiMessageAction({ text: "สวัสดี" }), "refuse"],
      ["โควตา", () => act.loadAiQuotaAction(), "null"],
      ["โหลดแชท AI", () => act.loadAiChatAction(), "null"],
      ["ผู้ช่วยดีล", () => crmAct.runAssistAction(X.sys.CRM, "home.tasks", null), "refuse"],
      ["ผู้ช่วยสมาชิก", () => memAct.sendMemberAssistantAction(X.sys.MEMBER, null, "x"), "refuse"],
      ["ร่างจากกล่องเอกสาร", () => screen.proposeInboxDraftsAction(X.sys.ACCOUNT), "null"],
      ["แนะนำคำตอบ", () => chatA.suggestReplyAction(X.sys.CHAT, room), "refuse"],
      ["ตามหนี้", () => screen.proposeCollectionsAction(X.sys.ACCOUNT), "null"],
      ["แปลร่าง", () => chatA.translateDraftAction(X.sys.CHAT, room, "สวัสดี", "en"), "refuse"],
    ];
    OFF();
    const bad: Any[] = [];
    for (const [n, f, mode] of sites) {
      const b = await state(); const o = outbound;
      const r = await tryAct(f);
      const refused = r?.ok === false || typeof r?.redirected === "string" || r?.error;
      const txt = JSON.stringify(r ?? null);
      if ((await state()) !== b || outbound !== o || (mode === "refuse" && !refused) || /ผู้ช่วย AI(?! ภายนอก)|เครดิต AI|เลขา AI/.test(txt)) bad.push([n, r]);
    }
    chk("HIDEWEB-7.1", `ปิด: ${sites.length} action ที่ซ่อน ยิงตรงแล้วไม่เขียน ไม่ออกเครือข่าย (Beam/โมเดล) ไม่เปิดกระเป๋าเครดิต · ข้อความไม่อ้างผู้ช่วย AI`, bad.length === 0, bad);
    ON();
    const o1 = outbound;
    const top = await tryAct(() => credit.startTopUpAction("usd10"));
    const [sg, dr] = [await tryAct(() => chatA.suggestReplyAction(X.sys.CHAT, room)), await tryAct(() => chatA.translateDraftAction(X.sys.CHAT, room, "สวัสดี", "en"))];
    chk("HIDEWEB-7.1on", "ตัวคุม — เปิด: เติมเครดิตยิงหาผู้ให้บริการจริง (ปลอมในข้อสอบ) · แนะนำคำตอบและแปลของห้องเดียวกันทำงาน (ข้อ 7.1 จึงแดงได้ถ้าไม่มีตัวปิด)", top.ok === true && /beam\.qc\.invalid/.test(top.url) && outbound > o1 && sg.ok === true && dr.ok === true, { top, sg, dr });
    const wk = await tryAct(() => credit.setWeeklyReportAction(true));
    const q = await act.loadAiQuotaAction();
    const cs = await tryAct(() => chatAct.setChatAiSettingsAction(fd({ systemId: X.sys.CHAT, staffLang: "th" })));
    const ps = await posAct.updatePosAiSettingsAction(X.sys.POS, { enabled: true });
    const cset = await P.chatSetting.findUnique({ where: { systemId: X.sys.CHAT } });
    OFF();
    chk("HIDEWEB-7.on", "เปิด: action เดิมเขียนได้เหมือนเดิม (รายงาน · โควตาเปิดกระเป๋า · ตั้งค่าแชท · POS)", wk.ok === true && !!q && (await P.aiCreditWallet.count({ where: { tenantId: X.tid } })) === 1 && !!cs.redirected && cset.aiSuggestEnabled === false && ps.ok === true, { wk, q, cs, ps });
    globalThis.fetch = f0;
    // webhook: ไฟล์ทั้งเส้นเหมือน main ทุกไบต์ + ยิงจริง (ลายเซ็นถูกต้อง) ตอนปิด เครดิตต้องเข้า
    const WH = ["src/app/api/payment/beam/webhook/route.ts", "src/lib/payment/beam.ts", "src/lib/ai/topup.ts", "src/lib/ai/credit.ts"];
    const { spawnSync } = await import("node:child_process");
    const base = "3cf3c29e1"; // ฐานของสาขา (origin/main ตอนแตกสาขา)
    const diff = spawnSync("git", ["-C", ROOT, "diff", "--name-only", base, "--", ...WH], { encoding: "utf8" });
    const topup: Any = await imp("@/lib/ai/topup"), hook: Any = await imp("@/app/api/payment/beam/webhook/route");
    const { createHmac } = await import("node:crypto");
    const pack = topup.packById("usd10");
    const bal = async () => (await P.aiCreditWallet.findFirst({ where: { tenantId: X.tid } }))?.balanceMicro ?? 0;
    const bal0 = await bal();
    const bodyW = JSON.stringify({ chargeId: `chg-${TAG}`, id: `chg-${TAG}`, status: "SUCCEEDED", amount: pack.satang, currency: "THB", referenceId: topup.buildReference(X.tid, pack.usd * 1_000_000, "qc") });
    const wr: Response = await hook.POST(new Request("http://qc.invalid/api/payment/beam/webhook", { method: "POST", headers: { "content-type": "application/json", "x-beam-event": "charge.succeeded", "x-beam-signature": createHmac("sha256", "qc").update(bodyW, "utf8").digest("hex"), "x-hub-signature": createHmac("sha256", "qc").update(bodyW, "utf8").digest("hex") }, body: bodyW }));
    const bal1 = await bal();
    chk("HIDEWEB-7.2", "webhook Beam ไม่ถูกแตะ: 4 ไฟล์เหมือน main ทุกไบต์ · ปิดสวิตช์แล้วยิงจริง เครดิตเข้า 10 USD", diff.status === 0 && diff.stdout.trim() === "" && wr.status < 300 && bal1 - bal0 === pack.usd * 1_000_000, { diff: diff.stdout || diff.stderr, st: wr.status, b: await wr.clone().text().catch(() => ""), bal0, bal1 });
    for (const kk of ["BEAM_MERCHANT_ID", "BEAM_API_KEY", "BEAM_WEBHOOK_SECRET"]) delete process.env[kk];
    // การ์ดวงเงิน (คำตัดสินใหม่ M3)
    const navMod: Any = await imp("@/lib/modules/account/settings-nav");
    const limMod: Any = await imp("@/lib/modules/account/assistant-limits");
    const permAct: Any = await imp("@/lib/modules/account/permissions-actions");
    const subs = navMod.permissionSettingsSubs();
    const view = await limMod.assistantLimitsView({ tenantId: X.tid, systemId: X.sys.ACCOUNT });
    const saved = await tryAct(() => permAct.saveAssistantLimitAction(fd({ systemId: X.sys.ACCOUNT, roleKey: "MANAGER", mode: "amount", amountBaht: "5000" })));
    chk("HIDEWEB-7.3", 'ปิด: หัวข้อ "วงเงินของ AI ภายนอก" ยังอยู่ คำอธิบายไม่อ้างเลขา · บันทึกวงเงินได้', subs.some((x: Any) => x.key === "assistant" && x.label === "วงเงินของ AI ภายนอก") && /AI ภายนอก/.test(view.noteTh) && !/เลขา/.test(view.noteTh) && saved.ok === true, { subs, note: view.noteTh, saved });
    ON();
    chk("HIDEWEB-7.3on", 'เปิด: ชื่อเดิม "วงเงินของเลขา"', navMod.permissionSettingsSubs().some((x: Any) => x.label === "วงเงินของเลขา") && /เลขา/.test((await limMod.assistantLimitsView({ tenantId: X.tid, systemId: X.sys.ACCOUNT })).noteTh));
    OFF();
  });

  await group("HIDEWEB-8", "ใบค้างจำนวนมากต้องไม่บังใบของคนอื่น", async () => {
    const Z = await mkShop("z", []);
    const oz = await mkUser("owner-z", [{ tid: Z.tid, role: "OWNER" }]);
    const sz = await mkUser("staff-z", [{ tid: Z.tid, role: "STAFF", permissions: { "ai.chat.send": true, "kb.*": true } }]);
    const mkG = (u: string, name: string, conv: string) => P.mcpOAuthGrant.create({ data: { tenantId: Z.tid, userId: u, clientId: `${TAG}-${name}`, clientName: name, redirectHost: "qc.invalid", scope: "leka:read leka:propose", resource: ocfg.mcpResource(origin.origin), conversationId: conv } });
    const [cs, co] = [`u~${sz}~${TAG}z`, `u~${oz}~${TAG}z`];
    for (const id of [cs, co]) await P.aiConversation.create({ data: { id, tenantId: Z.tid, title: "MCP" } });
    await mkG(sz, "แอปพนักงาน", cs); await mkG(oz, "แอปเจ้าของ", co);
    const kz = await mkKey2("คีย์ท่วม", undefined, Z.tid);
    const convK = await convOfKey(kz);
    const base = Date.now();
    const mk = (conversationId: string, n: number, title: string) => ({ tenantId: Z.tid, conversationId, kind: "kb_create_article", summary: title, payload: { title, body: "x" }, risk: "NORMAL", status: "PENDING", expiresAt: new Date(base + 3600_000), createdAt: new Date(base + n * 1000) });
    const old = await P.aiProposal.create({ data: mk(co, -5000, "ใบเก่าของเจ้าของ") });
    const oldS = await P.aiProposal.create({ data: mk(cs, -4000, "ใบเก่าของพนักงาน") });
    await P.aiProposal.createMany({ data: Array.from({ length: 201 }, (_, i) => mk(convK, i, `ท่วม ${i}`)) });
    const [lo, ls] = [await list(oz, Z.tid), await list(sz, Z.tid)];
    chk("HIDEWEB-8.1", "คีย์ร้านค้าง 201 ใบ: พนักงานยังเห็นใบของแอปตัวเอง · เมนูนับ 1", ls.length === 1 && ls[0].id === oldS.id && (await appr.externalApprovalCount(Z.tid, sz)) === 1, ls.length);
    chk("HIDEWEB-8.2", "เจ้าของเห็นทั้งใบของคีย์และใบเก่าของแอปตัวเอง", lo.some((x) => x.id === old.id) && lo.some((x) => x.summary.startsWith("ท่วม")), { n: lo.length });
    const appBox = await inboxMod.inboxForUser(sz, { tenantId: Z.tid });
    chk("HIDEWEB-8.3", "กล่องของแอป + badge: พนักงานเห็นใบตัวเองแม้ร้านมีใบใหม่กว่า 201 ใบ", appBox.some((x: Any) => x.id === oldS.id) && ((await inboxMod.approvableCounts(Z.tid, [sz])).get(sz) ?? 0) === 1, appBox.length);
    // กลับด้าน: แอปของพนักงานท่วม ต้องไม่บังใบคีย์ของเจ้าของ
    await P.aiProposal.deleteMany({ where: { tenantId: Z.tid } });
    const kOld = await P.aiProposal.create({ data: mk(convK, -5000, "ใบคีย์เก่า") });
    await P.aiProposal.createMany({ data: Array.from({ length: 201 }, (_, i) => mk(cs, i, `พนักงานท่วม ${i}`)) });
    const lo2 = await list(oz, Z.tid);
    chk("HIDEWEB-8.4", "แอปพนักงานค้าง 201 ใบ: เจ้าของยังเห็นใบคีย์ของร้าน (หน้าเว็บ · เมนู · กล่องแอป) · ไม่เห็นใบของพนักงาน", lo2.length === 1 && lo2[0].id === kOld.id && (await appr.externalApprovalCount(Z.tid, oz)) === 1 && (await inboxMod.inboxForUser(oz, { tenantId: Z.tid })).some((x: Any) => x.id === kOld.id), lo2.length);
  });

  await group("HIDEWEB-9", "ชุดข้อเสนอ · สลับร้าน · ใบที่จบแล้ว · คนถูกถอด · การเชื่อมถูกตัด · หมดอายุ", async () => {
    const k = await mkKey2("คีย์ R1 ชุด");
    const batch = `${TAG}-batch`;
    const inBatch = async (id: string, index: number, count: number, extra: Any = {}) => { const p = await P.aiProposal.findUnique({ where: { id } }); await P.aiProposal.update({ where: { id }, data: { payload: { ...p.payload, _fence: { batch: { id: batch, title: "ชุด QC", index, count } } }, ...extra } }); };
    const secret = await mcpCall(k, "kb_create_article", { title: "ความลับเจ้าของ", body: "x" });
    const g2 = await mkGrant(staff, "Claude พนักงาน 2");
    const mine = await tool(g2.token, "kb_create_article", { title: "ใบของพนักงานในชุด", body: "x" });
    await inBatch(secret, 1, 2, { risk: "DESTRUCTIVE" }); await inBatch(mine, 2, 2);
    for (const [who, u, t] of [["เจ้าของร้านอื่น", ownerB, B.tid], ["MANAGER", manager, tid]] as const) {
      as(u, t);
      const r = await act.confirmProposalBatchAction(batch, { confirm2x: true });
      chk(`HIDEWEB-9.1.${who}`, `${who}: ยิงยืนยันชุดที่มองไม่เห็นสักใบ = ไม่พบชุด · ไม่มีสรุป/รหัสหลุด · ไม่ทำอะไร`, r.ok === false && r.items.length === 0 && !/ความลับ|ใบของพนักงาน/.test(JSON.stringify(r)) && (await statusOf(secret)) === "PENDING" && (await statusOf(mine)) === "PENDING", r);
    }
    as(staff);
    const r1 = await act.confirmProposalBatchAction(batch);
    chk("HIDEWEB-9.2", "STAFF: เห็นและทำเฉพาะใบของตัวเอง · ใบของห้องคีย์ไม่โผล่ (ทั้งสรุป จำนวน และการถามซ้ำ) และยัง PENDING", !/ความลับ/.test(JSON.stringify(r1)) && !JSON.stringify(r1).includes(secret) && r1.items.length === 1 && r1.items[0].id === mine && r1.items[0].ok === true && (await kb("ใบของพนักงานในชุด")) === 1 && (await statusOf(secret)) === "PENDING", r1);
    // ใบที่ขึ้นกับใบที่มองไม่เห็นและยังไม่สำเร็จ = ไม่ถูกทำ
    const dep = await tool(g2.token, "kb_create_article", { title: "ขึ้นกับใบลับ", body: "x" });
    { const p = await P.aiProposal.findUnique({ where: { id: dep } }); await P.aiProposal.update({ where: { id: dep }, data: { payload: { ...p.payload, _fence: { batch: { id: batch, title: "ชุด QC", index: 3, count: 3, dependsOn: [1] } } } } }); }
    const r2 = await act.confirmProposalBatchAction(batch, { confirm2x: true });
    chk("HIDEWEB-9.3", "ใบที่ขึ้นกับใบที่มองไม่เห็น (ยังไม่สำเร็จ) = ไม่ทำ · เหตุผลไม่บอกเนื้อหาใบนั้น", (await kb("ขึ้นกับใบลับ")) === 0 && (await statusOf(dep)) === "PENDING" && !/ความลับ/.test(JSON.stringify(r2)), r2);

    // L3 สลับร้านอีกแท็บ: หน้าส่งร้านของการ์ดมาด้วย
    const two = await mkUser("two-shops", [{ tid, role: "OWNER" }, { tid: B.tid, role: "OWNER" }]);
    const x = await mcpCall(k, "kb_create_article", { title: "สลับร้าน", body: "x" });
    const xp = await plansMod.createPlan({ tenantId: tid }, { conversationId: (await P.aiProposal.findUnique({ where: { id: x } })).conversationId, title: "แผนสลับร้าน", steps: [{ kind: "kb_create_article", summary: "s", payload: { title: "แผนสลับร้าน 1", body: "x" } }] });
    as(two, B.tid);
    const sw = [await act.confirmProposalAction(x, { tenantId: tid }), await act.rejectProposalAction(x, { tenantId: tid }), await act.confirmPlanAction(xp.id, { tenantId: tid }), await act.rejectPlanAction(xp.id, { tenantId: tid }), await act.confirmProposalBatchAction(batch, { tenantId: tid })];
    chk("HIDEWEB-9.4", "ร้านที่เปิดอยู่ไม่ใช่ร้านของการ์ด: บอกให้สลับร้าน · การ์ดไม่หาย (ไม่มี closed) · ไม่ทำอะไร (ข้อเสนอ แผน ชุด)", sw.every((r) => r.ok === false && !r.closed && /ร้าน/.test(r.note) && /สลับ/.test(r.note)) && (await statusOf(x)) === "PENDING" && (await planStatus(xp.id)) === "PENDING", sw);
    as(two, tid);
    chk("HIDEWEB-9.5", "ร้านตรงกัน = ทำได้ปกติ", (await act.confirmProposalAction(x, { tenantId: tid })).ok === true && (await kb("สลับร้าน")) === 1);

    // L8 ใบที่จบไปแล้ว
    as(owner);
    const rDone = await act.rejectProposalAction(x);
    const rj = await mcpCall(k, "kb_create_article", { title: "ถูกตีกลับ", body: "x" });
    await act.rejectProposalAction(rj);
    const cRj = await act.confirmProposalAction(rj);
    const rRj = await act.rejectProposalAction(rj);
    await act.confirmPlanAction(xp.id);
    const plDone = [await act.confirmPlanAction(xp.id), await act.rejectPlanAction(xp.id)];
    chk("HIDEWEB-9.6", "ตีกลับใบที่ทำไปแล้ว = closed + บอกว่าทำไปแล้ว · ยืนยัน/ตีกลับใบที่ถูกตีกลับ = closed + บอกว่าตีกลับแล้ว · แผนเหมือนกัน", rDone.closed === true && /ทำ.*แล้ว|ยืนยัน.*แล้ว/.test(rDone.note) && [cRj, rRj].every((r) => r.ok === false && r.closed === true && /ตีกลับ.*แล้ว/.test(r.note)) && plDone.every((r) => r.ok === false && r.closed === true && /ทำ.*แล้ว|ยืนยัน.*แล้ว/.test(r.note)), { rDone, cRj, rRj, plDone });
    as(ownerB, B.tid);
    const peek = [await act.rejectProposalAction(rj), await act.confirmProposalAction(rj), await act.rejectPlanAction(xp.id)];
    chk("HIDEWEB-9.7", "คนที่มองไม่เห็นใบ ไม่ได้รู้ว่าใบนั้นจบแบบไหน", peek.every((r) => r.ok === false && !/ตีกลับไปแล้ว|ทำไปแล้ว/.test(r.note)), peek);

    // หมดอายุ
    as(owner);
    const ex = await mcpCall(k, "kb_create_article", { title: "หมดอายุ", body: "x" });
    await P.aiProposal.update({ where: { id: ex }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const exList = (await list(owner)).some((i) => i.id === ex);
    const exR = await act.confirmProposalAction(ex);
    chk("HIDEWEB-9.8", "ใบหมดอายุ: ไม่อยู่ในรายการ · กดยืนยัน = closed + บอกว่าหมดอายุ · ไม่ลงมือ", !exList && exR.ok === false && exR.closed === true && /หมดอายุ/.test(exR.note) && (await kb("หมดอายุ")) === 0, exR);
    // การเชื่อม OAuth ถูกตัด
    const g3 = await mkGrant(owner, "Claude จะถูกตัด");
    const cut = await tool(g3.token, "kb_create_article", { title: "การเชื่อมถูกตัด", body: "x" });
    await P.mcpOAuthGrant.update({ where: { id: g3.id }, data: { revokedAt: new Date() } });
    const cutRow = (await list(owner)).find((i) => i.id === cut);
    const cutC = await act.confirmProposalAction(cut);
    chk("HIDEWEB-9.9", "การเชื่อม OAuth ถูกตัด: แถวไม่มีปุ่มยืนยัน · ยิงตรงถูกปฏิเสธ · ตีกลับได้", cutRow?.inactive === true && cutRow.canApprove === false && cutC.ok === false && (await kb("การเชื่อมถูกตัด")) === 0 && (await act.rejectProposalAction(cut)).ok === true, { cutRow, cutC });
    // คนถูกถอดจากร้าน
    const ghost = await mkUser("ghost", [{ tid, role: "STAFF", permissions: { "ai.chat.send": true, "kb.*": true } }]);
    const g4 = await mkGrant(ghost, "Claude คนออก");
    const gp = await tool(g4.token, "kb_create_article", { title: "คนถูกถอด", body: "x" });
    await P.membership.deleteMany({ where: { userId: ghost, tenantId: tid } });
    as(ghost);
    const gr = await tryAct(() => act.confirmProposalAction(gp));
    chk("HIDEWEB-9.10", "คนถูกถอดจากร้าน: รายการว่าง ตัวเลข 0 · ยิง action ไม่ผ่าน · ไม่ลงมือ", (await list(ghost)).length === 0 && (await appr.externalApprovalCount(tid, ghost)) === 0 && gr.ok !== true && (await statusOf(gp)) === "PENDING" && (await kb("คนถูกถอด")) === 0, { gr });
  });

  await group("HIDEWEB-10", "ข้อความตามสวิตช์", async () => {
    const fence: Any = await imp("@/lib/ai/account-fence");
    const rules: Any = await imp("@/lib/ai/secretary/access-rules");
    const OURS = /เลขา|ผู้ช่วย(?!ภายนอก| AI ภายนอก)|Shark/;
    const lim = { roleKey: "MANAGER", roleName: "ผู้จัดการ", limitSatang: 100, origin: "SHOP" };
    const texts = () => [fence.overLimitMessage("asker", 200, lim), fence.overLimitMessage("confirmer", 200, lim), rules.levelVerdict({ kb: "OFF" }, "kb", false).reason, rules.levelVerdict({ kb: "READ" }, "kb", true).reason, rules.levelVerdict({}, "nope", false).reason];
    OFF();
    const t0 = texts(); ON(); const t1 = texts(); OFF();
    chk("HIDEWEB-10.1", "วงเงิน/ระดับต่อระบบ: ปิด = ไม่อ้างเลขา ไม่บอกทางไป 'ตั้งค่าเลขา' · เปิด = ข้อความเดิม", t0.every((s) => !OURS.test(s) && /AI ภายนอก/.test(s)) && t1.every((s) => /เลขา/.test(s)), { t0, t1 });
    const src = (f: string) => readFileSync(join(ROOT, f), "utf8");
    const files = ["src/lib/ai/plans.ts", "src/lib/ai/proposals.ts", "src/components/kanban/Comments.tsx", "src/components/kanban/Card.tsx", "src/lib/modules/kanban/inbox.ts", "src/lib/modules/kanban/automation.ts", "src/lib/modules/account/access.ts", "src/lib/modules/account/journal-v2.ts", "src/components/account-v2/CollectionHoldPanel.tsx", "src/lib/modules/account/collection-hold-actions.ts", "src/lib/modules/crm/ai-bridges.ts", "src/lib/modules/crm/calls.ts", "src/lib/modules/kanban/ai.ts", "src/lib/modules/hotel/guest-id-ai.ts", "src/app/page.tsx"];
    // ทุกบรรทัดที่มีคำอ้างผู้ช่วยของเราในข้อความ ต้องเลือกตามสวิตช์ (คำว่า ownAi หรือ neutral ในช่วง ±3 บรรทัด) — ไม่ใช่แค่ "ไฟล์มีคำว่า ownAi"
    const loose = files.flatMap((f) => {
      const lines = src(f).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, "")).split("\n").map((l) => l.replace(/\s\/\/.*$|^\/\/.*$/, ""));
      return lines.flatMap((l, n) => (/["'`>][^"'`]*(ผู้ช่วย AI(?! ภายนอก)|เลขา AI|เลขา)/.test(l) && !/ownAi|neutral/i.test(lines.slice(Math.max(0, n - 3), n + 4).join("\n")) ? [`${f}:${n + 1} ${l.trim().slice(0, 120)}`] : []));
    });
    // ยกเว้นที่ตรวจแล้ว: ตารางที่ผู้ใช้เลือกตามสวิตช์ตอนอ่าน (plans humanOnlyNote · Card/inbox/automation/access) · ข้อความที่เกิดได้เฉพาะเมื่อโมเดลของเราทำงาน (CRM/บอร์ดงาน) ·
    //   kind ที่ยืนยันไม่ได้ตอนปิด (ai_schedule_task) · "แอปเลขา/ข้อมูลเลขา" = ชื่อระบบ — บรรทัดใหม่นอกรายการนี้ = แดง
    const REVIEWED = [/plans\.ts:\d+ ("chat\.send"|booking_refund_deposit|export const ACCOUNT_PLAN_NOTE)/, /proposals\.ts:\d+ .*(คำขอนี้เป็นงานบุคคล|ตั้งงานประจำให้เลขาทำ)/, /Card\.tsx:\d+ (AI: \{|title="เชื่อมข้อมูลเลขา")/, /kanban\/(inbox|automation)\.ts:\d+ AI: "ผู้ช่วย AI"/, /account\/access\.ts:\d+ ("ai\.schedule\.create"|ai: )/, /crm\/(ai-bridges|calls)\.ts:\d+ (return \{ kind, text|summary: "ผู้ช่วย AI )/, /kanban\/ai\.ts:\d+ (const SUMMARY_PREFIX = "สรุปโดยผู้ช่วย AI:";$|"ยังไม่ได้ตั้งค่าผู้ช่วย AI — ตั้งค่าที่ ตั้งค่าร้าน › ผู้ช่วย AI \(หรือเติมเครดิต AI\) ก่อนใช้ปุ่มนี้";$|const AI_BROKEN_TH = "ผู้ช่วย AI ตอบกลับไม่ครบ — ลองกดอีกครั้ง";$|await logOps\("WARN", "kanban\.ai", `คำตอบของผู้ช่วย AI ชนเพดาน|note: "ผู้ช่วย AI ในหลังการ์ด \(K3\.5\)")/];
    const leaks = loose.filter((l) => !REVIEWED.some((r) => r.test(l)));
    const planMod: Any = await imp("@/lib/ai/plans");
    const planErr = async () => { try { await planMod.createPlan({ tenantId: tid }, { conversationId: "x", title: "x", steps: [{ kind: "account.documents.create", summary: "x", payload: {} }] }); return ""; } catch (e) { return String(e); } };
    const e0 = await planErr(); ON(); const e1 = await planErr(); OFF();
    chk("HIDEWEB-10.2", "ข้อความอ้างผู้ช่วยของเราในไฟล์ตามใบงานข้อ 6 เลือกตามสวิตช์ทุกบรรทัด · ข้อความปฏิเสธแผนจริง: ปิด = AI ภายนอก · เปิด = เลขา", leaks.length === 0 && /AI ภายนอก/.test(e0) && !OURS.test(e0) && /เลขา/.test(e1), { leaks, e0, e1 });
  });

  await group("HIDEWEB-11", "ตัวเลขแจ้งเตือนบนเมนู", async () => {
    const sup: Any = await imp("@/lib/support/actions");
    const N = await mkShop("n", []);
    const on = await mkUser("owner-n", [{ tid: N.tid, role: "OWNER" }]);
    for (let i = 0; i < 3; i++) await P.appNotification.create({ data: { tenantId: N.tid, recipientUserId: on, title: `แจ้ง ${i}`, body: "x" } });
    const kn = await mkKey2("คีย์ N", undefined, N.tid);
    await mcpCall(kn, "kb_create_article", { title: "n", body: "x" });
    as(on, N.tid);
    const unread = await P.appNotification.count({ where: { tenantId: N.tid, recipientUserId: on, readAt: null } });
    OFF(); const b0 = await sup.loadNavBadgesAction([]);
    ON(); const b1 = await sup.loadNavBadgesAction([]); OFF();
    chk("HIDEWEB-11.1", "ปิด: ตัวเลขแจ้งเตือนทั่วไปยังส่งให้เมนูศูนย์แจ้งเตือน · ไม่นับของปุ่มเลขา (aiUnread/aiPending = 0) · รออนุมัติ 1", b0.notifUnread === unread && unread >= 3 && b0.aiUnread === 0 && b0.aiPending === 0 && b0.approvals === 1, b0);
    chk("HIDEWEB-11.2", "เปิด: เลขบนปุ่มเลขาเหมือนเดิม และไม่นับซ้ำที่ศูนย์แจ้งเตือน", b1.aiUnread === unread && b1.aiPending === 1 && b1.approvals === 1 && b1.notifUnread === 0, b1);
    const pg = readFileSync(join(ROOT, "src/app/app/settings/api/page.tsx"), "utf8");
    chk("HIDEWEB-11.3", "หน้า settings/api นับด้วยตัวเดียวกับเมนู", /externalApprovalCount/.test(pg) && !/keyRoomPendingProposals/.test(pg));
    const np = readFileSync(join(ROOT, "src/app/app/notifications/page.tsx"), "utf8");
    chk("HIDEWEB-11.4", "แถวแจ้งเตือนข้อเสนอในศูนย์แจ้งเตือนลิงก์ไป /app/ai-inbox", /\/app\/ai-inbox/.test(np));
    const msg = ["th", "en"].map((l) => JSON.parse(readFileSync(join(ROOT, `src/messages/${l}/common.json`), "utf8")).aiInbox);
    chk("HIDEWEB-11.5", 'ชื่อเมนู/หน้า = "รออนุมัติจาก AI" · จอว่างของคนที่ไม่ใช่เจ้าของบอกว่าใบจากกุญแจ API ให้เจ้าของกด', msg[0].title === "รออนุมัติจาก AI" && /เจ้าของ/.test(msg[0].emptyNotOwner ?? "") && !!msg[1].emptyNotOwner && ["NavDrawer", "NavRail"].every((f) => /รออนุมัติจาก AI/.test(readFileSync(join(ROOT, `src/components/app-shell/${f}.tsx`), "utf8"))), msg[0]);
  });

  // ═══════════════ รอบแก้ H2-R2 (24 ธ.ค. · ผู้ตรวจรอบสอง) — ข้อ 12–20 เขียนก่อนตัวแก้ ═══════════════
  //   ร้านบัญชีร่วมของข้อ 12–16: วงเงินต่อบทบาทตั้งได้ · คีย์ MCP (เจ้าของกดยืนยัน) · ผู้ถามที่เป็นคน = runAccountTool + viewer
  let A2: Any = null;
  const acct = async (): Promise<Any> => {
    if (A2) return A2;
    const F: Any = await imp("./qc-acc-v2-wht-fixture.mts");
    const m: Any = { F, fin: await imp("@/lib/modules/account/finance"), acc: await imp("@/lib/modules/account/service"), exp: await imp("@/lib/modules/account/expense"), fx: await imp("@/lib/modules/account/fx"), ops: await imp("@/lib/ai/account-ops"), fence: await imp("@/lib/ai/account-fence"), pd: await imp("@/lib/ai/payload-detail"), props: await imp("@/lib/ai/proposals") };
    const shop = await F.setupWhtShop(`QC HIDEWEB R2 ${TAG}`, `${TAG}-r2`);
    tenants.push(shop.tid); users.push(shop.owner.id);
    const T = shop.tid as string, SYS = shop.SYS as string, ctx = { tenantId: T, systemId: SYS };
    const mgr = await mkUser("r2-mgr", [{ tid: T, role: "MANAGER" }]);
    const k = await mkKey2("Claude R2", { scopes: [...(await imp("@/lib/api-keys/scopes")).ACCOUNT_SCOPE_KEYS], systemId: SYS }, T);
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const cash = (await m.fin.createFinanceAccount({ ...ctx, type: "CASH", name: "เงินสดหน้าร้าน" })).id as string;
    const petty = (await m.fin.createFinanceAccount({ ...ctx, type: "PETTY_CASH", name: "กล่องเงินสดย่อย" })).id as string;
    await m.acc.getSettings(T, SYS);
    const op0 = await m.fin.addFinanceOpeningEntry(T, SYS, shop.bank.id, { date: new Date(), amountSatang: 500_000_000, note: null });
    const op1 = await m.fin.addFinanceOpeningEntry(T, SYS, petty, { date: new Date(), amountSatang: 1_000_000, note: null });
    if (!op0.ok || !op1.ok) throw new Error(JSON.stringify([op0, op1]));
    const limits = (v: Any) => P.accountSettings.updateMany({ where: { tenantId: T, systemId: SYS }, data: { assistantLimits: v } });
    const row = async (id: string): Promise<Any> => ({ ...(await list(shop.owner.id, T)).find((x) => x.id === id), db: await P.aiProposal.findUnique({ where: { id } }) });
    const card = async (name: string, a: Any): Promise<Any> => row(await mcpCall(k, name, a));
    const confirm = async (id: string, tenant = T): Promise<Any> => { as(shop.owner.id, tenant); const r = await act.confirmProposalAction(id, { confirm2x: true }); if (!r.needsAck) return r; const w = (r.warnings ?? []).filter((x: Any) => x.needsAck).map((x: Any) => x.code); return act.confirmProposalAction(id, { confirm2x: true, ackCodes: w }); };
    const asPerson = (name: string, a: Any, userId = mgr, role = "MANAGER") => m.ops.runAccountTool(T, name, a, { systemId: SYS, viewer: { role, unitAccess: ["*"], permissions: {} }, askerUserId: userId });
    const usd = async (fc: number, rate = "34", type = "INVOICE") => {
      const d = type === "INVOICE" ? await m.acc.createDocument({ ...ctx, docType: "INVOICE", contactId: shop.cust.id, vatMode: "NONE", lines: [{ description: "ทริป", qty: 1, unitPrice: fc, vatRateBp: 0 }] }) : await m.exp.createExpenseDoc({ ...ctx, docType: "EXPENSE", contactId: shop.vJur.id, issueDate: new Date(), vatMode: "NONE", lines: [{ description: "ค่าเรือ", qty: 1, unitPrice: fc, vatRateBp: 0 }] });
      const f = await m.fx.applyDocFx(ctx, d.id, { currency: "USD", rate, rateDate: today });
      if (!f.ok) throw new Error(f.reason);
      const i = type === "INVOICE" ? await m.acc.issueDocument(T, SYS, d.id) : await m.exp.issueExpenseDoc(T, SYS, d.id);
      if (!i.ok) throw new Error(i.reason);
      return d.id as string;
    };
    const bill = async (satang: number) => { const e = await m.exp.createExpenseDoc({ ...ctx, docType: "EXPENSE", contactId: shop.vJur.id, issueDate: new Date(), vatMode: "NONE", lines: [{ description: "ของใช้", qty: 1, unitPrice: satang, vatRateBp: 0 }] }); const i = await m.exp.issueExpenseDoc(T, SYS, e.id); if (!i.ok) throw new Error(i.reason); return e.id as string; };
    A2 = { ...m, shop, T, SYS, ctx, mgr, k, today, cash, petty, limits, row, card, confirm, asPerson, usd, bill, bank: shop.bank.id as string };
    OFF();
    return A2;
  };
  const NO_READ = /ระบบอ่านยอดไม่ได้/;

  await group("HIDEWEB-12", "S1 รับ/จ่ายเอกสารสกุลต่างประเทศ: ยอดบนการ์ดและรั้ว = ยอดที่ตัวลงมือใช้", async () => {
    const x = await acct();
    const inv = await x.usd(1_000_000); // USD 10,000 @34
    const args = { documentId: inv, paidAt: x.today, amountSatang: 100, financeAccountId: x.bank, fx: { fcAmount: 1_000_000, rate: "35" } };
    await x.limits({ MANAGER: 1_000_000 }); // 10,000 บาท
    const asked = await x.asPerson("account_record_payment", args);
    chk("HIDEWEB-12.1", "ผู้ถามวงเงิน 10,000 บาท เสนอรับ USD 10,000 @35 (= 350,000 บาท) ไม่ได้ แม้ส่ง amountSatang = 100", asked.mode === "error" && /เกินวงเงิน/.test(asked.error) && asked.error.includes(baht2(35_000_000)), asked);
    const c = await x.card("account_record_payment", args);
    chk("HIDEWEB-12.2", "การ์ด: ยอดเด่น 350,000.00 · สกุลต่างประเทศเป็นหน่วยเต็ม + ชื่อสกุล + อัตรา · ไม่แสดง 1.00 บาท (ค่าที่ระบบทิ้ง)", c.fence?.amountSatang === 35_000_000 && c.summary.includes(baht2(35_000_000)) && /10,000\.00 USD/.test(c.summary) && /อัตรา[^\n]*35/.test(c.summary) && !/(^|[^\d,.])1\.00 บาท/.test(c.summary), c);
    await x.limits({ OWNER: 1_000_000 });
    const no = await x.confirm(c.id);
    chk("HIDEWEB-12.3", "คนกดวงเงิน 10,000 บาท ยืนยันไม่ได้ · ใบคง PENDING · ไม่มีรายการชำระ", no.ok === false && /เกินวงเงิน/.test(no.note) && (await statusOf(c.id)) === "PENDING" && (await P.accountDocumentPayment.count({ where: { documentId: inv } })) === 0, no);
    await x.limits({});
    const ok = await x.confirm(c.id);
    const pay = await P.accountDocumentPayment.findFirst({ where: { documentId: inv } });
    chk("HIDEWEB-12.4", "ยืนยันแล้วเงินเข้าตามสมุด (ตัดหนี้ + กำไรอัตรา) = ยอดเด่นบนการ์ด", ok.ok === true && !!pay && pay.amount + pay.fxGainLoss === 35_000_000 && pay.amount === 34_000_000, { ok, pay });
    // ฝั่งจ่าย: อัตราวันจ่ายต่ำกว่าอัตราเอกสาร ⇒ หนี้ที่ตัด (340,000) สูงกว่าเงินออก — รั้วใช้ค่าที่สูงกว่า
    const bill = await x.usd(1_000_000, "34", "EXPENSE");
    const low = await x.card("account_record_payment", { ...args, documentId: bill, fx: { fcAmount: 1_000_000, rate: "0.01" } });
    chk("HIDEWEB-12.5", "กดอัตราวันจ่ายให้ต่ำเพื่อหลบวงเงินไม่ได้: รั้วนับหนี้ที่ตัดจริง 340,000.00", low.fence?.amountSatang === 34_000_000, low);
    const bad = await x.card("account_record_payment", { ...args, documentId: await x.bill(500_000) });
    chk("HIDEWEB-12.6", 'ส่ง fx กับเอกสารเงินบาท (ตัวลงมือปฏิเสธ): การ์ดบอก "ระบบอ่านยอดไม่ได้" ไม่ใช่ 1.00 บาท', NO_READ.test(bad.summary) && !(bad.fence?.amountSatang > 0) && bad.fence?.amountUnknown === true, bad);
  });

  await group("HIDEWEB-13", "S2 ทุกงานลงเงินมียอด · อ่านยอดไม่ได้ = ปิดไว้ก่อนเมื่อมีวงเงิน", async () => {
    const x = await acct();
    const missing = [...x.fence.POSTING_OPS].filter((o: string) => typeof x.fence.POSTING_AMOUNT?.[o] !== "function");
    // H2-R3 (ส1) ▸ ไล่ทั้งทะเบียนเครื่องมือ: งานเขียนทุกตัว = ลงเงิน (มีแถวตารางยอด) หรือ "ไม่ลงเงิน" พร้อมเหตุผล — ไม่อยู่ทั้งสอง/อยู่ทั้งสอง/เหตุผลว่าง/ชื่อเก่าค้าง = แดง ◂
    const none: Record<string, string> = x.fence.NON_POSTING_OPS ?? {};
    const writes = (x.ops.accountToolOps() as Any[]).filter((o) => o.kind !== "read").map((o) => o.id as string);
    const unsorted = writes.filter((o) => !x.fence.POSTING_OPS.has(o) && !(typeof none[o] === "string" && none[o].trim().length >= 8));
    const both13 = Object.keys(none).filter((o) => x.fence.POSTING_OPS.has(o) || !writes.includes(o));
    chk("HIDEWEB-13.1", `งานเขียนของบัญชีทั้งทะเบียน (${writes.length}) ถูกจัดประเภทครบ · ทุกตัวใน POSTING_OPS (${x.fence.POSTING_OPS.size}) มีแถวในตารางยอด`, writes.length > 100 && x.fence.POSTING_OPS.size >= 41 && missing.length === 0 && unsorted.length === 0 && both13.length === 0 && ["stock-documents.create", "finance-accounts.create", "assets.dispose", "documents.approval.decide"].every((o) => x.fence.POSTING_OPS.has(o)), { missing, unsorted, both13 });
    const { T, SYS, ctx, today, bank } = x;
    const cheque = (await P.accountCheque.create({ data: { ...ctx, direction: "IN", chequeNo: "CHQ-778899", bankName: "ธนาคารกรุงเทพ", chequeDate: new Date(), amount: 4_321_000, status: "ON_HAND", financeAccountId: bank } })).id;
    const cheque2 = (await P.accountCheque.create({ data: { ...ctx, direction: "OUT", chequeNo: "CHQ-112233", bankName: "กสิกรไทย", chequeDate: new Date(), amount: 1_111_000, status: "ISSUED", financeAccountId: bank } })).id;
    const invBaht = await x.acc.createDocument({ ...ctx, docType: "INVOICE", contactId: x.shop.cust.id, vatMode: "NONE", lines: [{ description: "ค่าเรียน", qty: 1, unitPrice: 2_500_000, vatRateBp: 0 }] });
    const ii = await x.acc.issueDocument(T, SYS, invBaht.id); if (!ii.ok) throw new Error(ii.reason);
    const preq = (await P.accountPaymentRequest.create({ data: { ...ctx, documentId: invBaht.id, financeId: bank, token: `${TAG}-req`, amountSatang: 2_500_000, method: "PROMPTPAY_STATIC", expiresAt: new Date(Date.now() + 86400_000) } })).id;
    const pb = await x.bill(333_300);
    const pr = await x.exp.recordVendorPayment(T, SYS, pb, { paidAt: new Date(), channel: "CASH", financeAccountId: x.petty, amount: 333_300, idempotencyKey: `${TAG}-petty` });
    if (!pr.ok) throw new Error(pr.reason);
    const pettyPay = (await P.accountDocumentPayment.findFirst({ where: { documentId: pb } })).id;
    const kids = [await x.bill(700_000), await x.bill(800_000)];
    const grp: Any = await (await imp("@/lib/modules/account/group")).createGroupDoc(T, SYS, { docType: "COMBINED_PAYMENT", contactId: x.shop.vJur.id, issueDate: new Date(), dueDate: null, note: null, childIds: kids });
    if (!grp.ok) throw new Error(grp.reason);
    const file = (n: string, extra: Any = {}) => P.accountAttachment.create({ data: { ...ctx, fileName: n, fileUrl: "https://qc.invalid/x.png", mimeType: "image/png", sizeBytes: 1, status: "UNLINKED", source: "UPLOAD", ...extra } });
    const [f1, f2, f3] = [await file("บิลน้ำแข็ง.png"), await file("บิลอ่านแล้ว.png", { aiStatus: "DONE", aiExtract: { vendorName: "ร้านน้ำแข็ง", totalSatang: 987_600 } }), await file("บิลเปล่า.png")];
    const led = async (c: string) => (await P.accountLedger.findFirst({ where: { ...ctx, code: { startsWith: c } }, orderBy: { code: "asc" } }));
    const inc = await P.accountLedger.findFirst({ where: { ...ctx, type: "INCOME" }, orderBy: { code: "asc" } });
    const asset = { name: "เครื่องอัดอากาศ", acquiredDate: today, startDepDate: today, costSatang: 12_000_000, salvageValueSatang: 100, usefulLifeMonths: 60, assetAccountId: (await led("16")).id, accumAccountId: (await led("16")).id, expenseAccountId: (await led("68")).id };
    const stmt = await P.accountBankStatement.create({ data: { ...ctx, financeId: bank, periodKey: today.slice(0, 7), source: "GENERIC", fileName: "s.csv", closingBalanceSatang: 0 } });
    const sline = stmt ? (await P.accountBankStatementLine.create({ data: { ...ctx, statementId: stmt.id, financeId: bank, seq: 1, txDate: new Date(), description: "ค่าธรรมเนียมธนาคาร", amountSatang: -4_500_000, fingerprint: `${TAG}-l1` } })).id : null;
    const amt = (op: string, input: Any, params: Any = {}) => x.fence.postingAmountOf(op, input, params, T, SYS);
    const table: [string, Any, Any, number][] = [
      ["payments.record-group", { groupId: grp.id, paidAt: today, financeAccountId: bank, tieOffSatang: 1_500_000 }, {}, 1_500_000],
      ["assets.register", asset, {}, 12_000_000],
      ["deferrals.create", { description: "สมาชิกรายปี", amount: 3_600_000, startMonth: today.slice(0, 7), months: 12, incomeAccountCode: inc.code }, {}, 3_600_000],
      ["inbox.create-expense", { vendorName: "ร้านน้ำแข็ง", totalSatang: 456_700 }, { fileId: f1.id }, 456_700],
      ["inbox.create-expense", {}, { fileId: f2.id }, 987_600],
      ["cheques.deposit", {}, { id: cheque }, 4_321_000],
      ["cheques.clear", {}, { id: cheque2 }, 1_111_000],
      ["payment-requests.confirm", {}, { id: preq }, 2_500_000],
      ["petty-cash.reimburse", { paymentId: pettyPay, sourceFinanceAccountId: bank }, {}, 333_300],
      ["petty-cash.top-up", { pettyId: x.petty, sourceFinanceAccountId: bank, amountSatang: 222_200 }, {}, 222_200],
      ["products.add-opening-lot", { date: today, qty: 7, unitCostSatang: 10_050 }, { id: "x" }, 70_350],
      ["bad-debt.write-off", {}, { id: invBaht.id }, 2_500_000],
      ["bad-debt.allowance", { targetSatang: 150_000 }, {}, 150_000],
      ["documents.issue", {}, { id: invBaht.id }, 2_500_000],
      ...(sline ? ([["reconcile.create-entry", { kind: "FEE" }, { id: sline }, 4_500_000]] as [string, Any, Any, number][]) : []),
    ];
    const wrong: Any[] = [];
    for (const [op, input, params, want] of table) { const got = await tryAct(() => amt(op, input, params)); if (got?.satang !== want) wrong.push([op, want, got]); }
    chk("HIDEWEB-13.2", `ยอดของ ${table.length} งาน = เฉลยที่ข้อสอบตั้งเอง (จาก payload หรือแถวในฐาน)`, wrong.length === 0 && table.length === 15, wrong);
    const unread: Any[] = [];
    for (const [op, input, params] of [["cheques.clear", {}, { id: "no-such-cheque-0000000" }], ["payment-requests.confirm", {}, { id: "no-such-request-000000" }], ["petty-cash.reimburse", { paymentId: "no-such-payment-000000" }, {}], ["inbox.create-expense", {}, { fileId: f3.id }], ["documents.issue", {}, { id: "no-such-document-00000" }], ["marketplace.post", {}, { id: "no-such-import-0000000" }], ["reconcile.accept-proposal", {}, { id: "no-such-line-000000000" }]] as [string, Any, Any][]) { const g = await tryAct(() => amt(op, input, params)); if (g !== null) unread.push([op, g]); }
    chk("HIDEWEB-13.3", "แถวที่ไม่มี/ไม่มียอด = null (อ่านไม่ได้) ไม่ใช่ 0", unread.length === 0, unread);
    // วงเงินใช้กับงานเหล่านี้จริง ทั้งตอนเสนอและตอนยืนยัน
    await x.limits({ MANAGER: 100_000 });
    const calls: [string, Any][] = [
      ["account_record_group_payment", table[0]![1]], ["account_register_asset", asset], ["account_create_deferral", table[2]![1]], ["account_inbox_create_expense", { fileId: f1.id, vendorName: "ร้านน้ำแข็ง", totalSatang: 456_700 }],
      ["account_deposit_cheque", { chequeId: cheque }], ["account_clear_cheque", { chequeId: cheque2 }], ["account_confirm_payment_request", { "payment-requestId": preq, paymentRequestId: preq }], ["account_petty_cash_reimburse", { paymentId: pettyPay, sourceFinanceAccountId: bank }],
    ];
    const infos = new Map((x.ops.accountToolInfos() as Any[]).map((i) => [i.name, i]));
    const trim = (n: string, a: Any) => { const props = infos.get(n)?.parameters?.properties ?? {}; return Object.fromEntries(Object.entries(a).filter(([kk]) => kk in props)); };
    const leak: Any[] = [];
    for (const [n, a] of calls) { const r = await x.asPerson(n, trim(n, a)); if (r.mode !== "error" || !/เกินวงเงิน/.test(r.error)) leak.push([n, r.mode, r.error ?? r.summary]); }
    chk("HIDEWEB-13.4", "ผู้จัดการวงเงิน 1,000 บาท เสนอ 8 งานนี้ไม่ได้สักงาน (เดิมผ่านทุกงาน)", leak.length === 0, leak);
    const blind = await x.asPerson("account_clear_cheque", { chequeId: "no-such-cheque-0000000" });
    chk("HIDEWEB-13.5", "อ่านยอดไม่ได้ + มีวงเงิน = เสนอไม่ได้ ข้อความบอกเหตุ", blind.mode === "error" && /อ่านยอด[^\n]*ไม่ได้/.test(blind.error), blind);
    await x.limits({ OWNER: 100_000 });
    const cc = await x.card("account_clear_cheque", { chequeId: "no-such-cheque-0000000" });
    const cb = await x.confirm(cc.id);
    chk("HIDEWEB-13.6", 'จากคีย์ (ไม่มีคนถาม): การ์ดขึ้น "ระบบอ่านยอดไม่ได้" · คนกดมีวงเงิน = ยืนยันไม่ได้ คง PENDING', NO_READ.test(cc.summary) && cc.fence?.amountUnknown === true && cb.ok === false && /อ่านยอด[^\n]*ไม่ได้/.test(cb.note) && (await statusOf(cc.id)) === "PENDING", { cc, cb });
    // การ์ด + ลงมือจริง: ยอดบนการ์ด = ยอดที่ลง
    const g = await x.card("account_record_group_payment", trim("account_record_group_payment", table[0]![1]));
    const over = await x.confirm(g.id);
    await x.limits({});
    const gOk = await x.confirm(g.id);
    const gSum = (await P.accountDocumentPayment.aggregate({ where: { documentId: { in: kids }, voidedAt: null }, _sum: { amount: true } }))._sum.amount;
    chk("HIDEWEB-13.7", "รับ/จ่ายแบบกลุ่ม: ยอดเด่น 15,000.00 · เจ้าของที่มีวงเงินถูกกัน · ปลดแล้วลงจริง = ยอดบนการ์ด", g.fence?.amountSatang === 1_500_000 && g.summary.includes(baht2(1_500_000)) && over.ok === false && /เกินวงเงิน/.test(over.note) && gOk.ok === true && gSum === 1_500_000, { g, over, gOk, gSum });
    const d = await x.card("account_create_deferral", table[2]![1]);
    const dOk = await x.confirm(d.id);
    const dRow = await P.accountDeferral.findFirst({ where: { ...ctx }, orderBy: { createdAt: "desc" } });
    chk("HIDEWEB-13.8", "ตั้งรายได้รับล่วงหน้า: การ์ดเป็นบาท (36,000.00) ไม่โชว์สตางค์ดิบ 3,600,000 · ลงจริงเท่ากัน", d.fence?.amountSatang === 3_600_000 && d.summary.includes(`${baht2(3_600_000)} บาท`) && !/3,600,000/.test(d.summary) && dOk.ok === true && dRow?.totalSatang === 3_600_000, { d, dOk, dRow });
    const pe = await x.card("account_petty_cash_reimburse", { paymentId: pettyPay, sourceFinanceAccountId: bank });
    const peOk = await x.confirm(pe.id);
    const tr = await P.accountFinanceTransfer.findFirst({ where: { ...ctx }, orderBy: { createdAt: "desc" } });
    chk("HIDEWEB-13.9", "เบิกชดเชยเงินสดย่อย: ยอดเด่น = เงินที่โอนจริง", pe.fence?.amountSatang === 333_300 && peOk.ok === true && tr?.amountSatang === 333_300, { pe, peOk, tr });
    const ch = await x.card("account_deposit_cheque", { chequeId: cheque });
    const pq = await x.card("account_confirm_payment_request", trim("account_confirm_payment_request", calls[6]![1]));
    const pqOk = await x.confirm(pq.id);
    const paid = await P.accountDocumentPayment.findFirst({ where: { documentId: invBaht.id, voidedAt: null } });
    chk("HIDEWEB-13.10", "เช็ค/คำขอชำระ: ยอดเด่นจากแถวในฐาน · คำขอชำระลงจริงเท่าการ์ด", ch.fence?.amountSatang === 4_321_000 && pq.fence?.amountSatang === 2_500_000 && pqOk.ok === true && paid?.amount === 2_500_000, { ch: ch.fence, pq: pq.fence, pqOk, paid });

    await group("HIDEWEB-14", "S3 ชื่อ/เลขที่/ยอดของสิ่งที่อ้างถึง · ไม่บอกว่าไม่พบกับของที่มีจริง", async () => {
      const sum = (op: string, input: Any, params: Any) => x.ops.summarizeAccountOp(op, input, params, T, SYS, []) as Promise<string>;
      const docNo = (await P.accountDocument.findUnique({ where: { id: invBaht.id } })).docNo;
      const as1 = await P.accountFixedAsset.create({ data: { ...ctx, code: "FA-7788", name: "เรือยาง", acquiredDate: new Date(), startDepDate: new Date(), cost: 9_000_000, usefulLifeMonths: 60, assetAccountId: asset.assetAccountId, accumAccountId: asset.accumAccountId, expenseAccountId: asset.expenseAccountId } });
      const cases: [string, string, RegExp[]][] = [
        ["เช็ค", await sum("cheques.deposit", {}, { id: cheque }), [/CHQ-778899/, /ธนาคารกรุงเทพ/, /43,210\.00/]],
        ["ยกเลิกรายการชำระ", await sum("payments.void", { reason: "บันทึกผิด" }, { paymentId: paid.id }), [new RegExp(docNo), /25,000\.00/, /ลูกค้าหักเรา/]],
        ["คำขอชำระ", await sum("payment-requests.confirm", {}, { id: preq }), [new RegExp(docNo), /25,000\.00/]],
        ["เบิกเงินสดย่อย", await sum("petty-cash.reimburse", { paymentId: pettyPay, sourceFinanceAccountId: bank }, {}), [/3,333\.00/, /รับเหมา/, /กระแสรายวัน/]],
        ["สินทรัพย์", await sum("assets.dispose", { method: "SALE" }, { id: as1.id }), [/FA-7788/, /เรือยาง/]],
        ["ไฟล์กล่องเข้า", await sum("inbox.create-expense", {}, { fileId: f1.id }), [/บิลน้ำแข็ง\.png/]],
        ...(sline ? ([["แถว statement", await sum("reconcile.create-entry", { kind: "FEE" }, { id: sline }), [/ค่าธรรมเนียมธนาคาร/, /45,000\.00/]]] as [string, string, RegExp[]][]) : []),
      ];
      const badN = cases.filter(([, t, rs]) => /ไม่พบในร้าน|ไม่พบในสมุด|อ่านชื่อไม่ได้/.test(t) || rs.some((r) => !r.test(t)));
      chk("HIDEWEB-14.1", `${cases.length} ชนิดแสดงเลขที่/ชื่อ/ยอดจริง ไม่มีคำว่าไม่พบ`, badN.length === 0 && cases.length === 7, badN.map(([n, t]) => [n, t]));
      const gone = await sum("cheques.deposit", {}, { id: "cmzzzzzzzz0000zzzzzzzzzz9" });
      const alien = await x.ops.summarizeAccountOp("cheques.deposit", {}, { id: cheque }, tid, A.sys.MEMBER, []).catch((e: Any) => String(e));
      const unk = x.pd.detailLines({ widgetId: "cmzzzzzzzz0000zzzzzzabc123" }, new Map()).map((l: Any) => l.value).join();
      chk("HIDEWEB-14.2", 'ค้นแล้วไม่มีจริง = "ไม่พบในร้าน" · ร้านอื่น = ไม่พบ (ไม่หลุดข้อมูล) · รหัสที่ไม่มีตารางให้ค้น = "ระบบอ่านชื่อไม่ได้"', /ไม่พบในร้าน/.test(gone) && !/CHQ-778899|ธนาคารกรุงเทพ/.test(alien) && /ระบบอ่านชื่อไม่ได้ \(รหัสลงท้าย abc123\)/.test(unk) && !/ไม่พบในร้าน/.test(unk), { gone, alien, unk });
    });
  });

  await group("HIDEWEB-15", "S4 + M3 แก้ก่อนอนุมัติ: สรุป ยอด และรั้วคิดใหม่ทุกครั้ง", async () => {
    const x = await acct();
    const teach: Any = await imp("@/lib/ai/secretary/teach");
    const actor: Any = (await imp("@/lib/ai/actor")).aiMemberActor(x.T, x.shop.owner.id, { role: "OWNER", unitAccess: ["*"], permissions: {} });
    const ctx = { tenantId: x.T, actor };
    const c0 = await x.card("account_transfer_funds", { fromId: x.bank, toId: x.cash, amountSatang: 90_000_000, date: x.today });
    const e1 = await teach.editProposal(ctx, c0.id, { amountSatang: 100 });
    const m1 = await x.row(c0.id);
    const e2 = await teach.editProposal(ctx, c0.id, { amountSatang: 90_000_000 });
    const m2 = await x.row(c0.id);
    chk("HIDEWEB-15.1", "แก้ 900,000 → 1 บาท → แก้กลับ: การ์ดและรั้วกลับเป็น 900,000 (ไม่ค้าง 1.00)", e1.ok && e2.ok && m1.fence.amountSatang === 100 && m2.fence.amountSatang === 90_000_000 && m2.summary === c0.summary && m2.db.payload.input.amountSatang === 90_000_000, { e1, m1: m1.summary, m2: m2.summary, f: m2.fence });
    // เดือนที่ยื่นแบบแล้ว
    const filed = new Date(Date.now() - 70 * 86400_000).toISOString().slice(0, 7);
    await P.accountVatFiling.create({ data: { tenantId: x.T, systemId: x.SYS, periodKey: filed, filedAt: new Date() } as Any });
    const e3 = await teach.editProposal(ctx, c0.id, { date: `${filed}-15` });
    const m3 = await x.row(c0.id);
    const fresh = await x.card("account_transfer_funds", { fromId: x.bank, toId: x.cash, amountSatang: 90_000_000, date: `${filed}-15` });
    const core = (r: Any) => { const { irreversible, filedMonths, warnings, amountSatang } = r.db.payload._fence; return JSON.stringify([irreversible, filedMonths, warnings, amountSatang, r.db.risk]); };
    as(x.shop.owner.id, x.T);
    const one = await act.confirmProposalAction(c0.id);
    chk("HIDEWEB-15.2", "แก้วันที่ไปเดือนที่ยื่นภาษีแล้ว = เตือน + ถามสองชั้น เหมือนเสนอใหม่", e3.ok && core(m3) === core(fresh) && m3.db.risk === "DESTRUCTIVE" && m3.fence?.irreversible && m3.destructive === true && one.needsSecondConfirm === true && (await statusOf(c0.id)) === "PENDING", { m3: core(m3), fresh: core(fresh), one });
    const e4 = await teach.editProposal(ctx, c0.id, { date: x.today });
    const m4 = await x.row(c0.id);
    chk("HIDEWEB-15.3", "แก้วันที่กลับ = เหมือนใบเดิมทุกค่า (สรุป · รั้ว · ชั้นความเสี่ยง)", e4.ok && m4.summary === c0.summary && core(m4) === core(c0), { m4: core(m4), c0: core(c0), s: m4.summary });
    chk("HIDEWEB-15.4", "ที่มาของใบ (คีย์/ผู้ถาม) ไม่หายจากรั้วหลังแก้", JSON.stringify(m4.db.payload._fence.askedBy ?? null) === JSON.stringify(c0.db.payload._fence.askedBy ?? null) && JSON.stringify(m4.db.payload._fence.external ?? null) === JSON.stringify(c0.db.payload._fence.external ?? null) && m4.connection === c0.connection);
    await act.rejectProposalAction(c0.id); await act.rejectProposalAction(fresh.id);
  });

  await group("HIDEWEB-16", "M1 ปลอมบรรทัดบนการ์ดไม่ได้ · M2 ชื่อสมุด", async () => {
    const x = await acct();
    const EVIL = "กาแฟ\nสาขา: สาขาปลอม\r\nยอด 1.00 บาท\u2028จาก ก → ไป ข\u202eกลับทิศ\u2066\u200b\ufeff\u0007จบ";
    const BADCH = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/;
    const forged = (s: string) => BADCH.test(s) || s.split("\n").some((l) => /^\s*(-\s*)?(สาขา: สาขาปลอม|ยอด 1\.00|จาก ก → ไป ข)/.test(l));
    const ct: Any = await imp("@/lib/core/card-text").catch(() => ({}));
    const one = ct.cardText?.(EVIL) ?? "";
    chk("HIDEWEB-16.1", "ตัวทำความสะอาดกลาง: ขึ้นบรรทัด = ' ⏎ ' · ตัดอักขระควบคุม/กลับทิศ/ล่องหน", one.includes("กาแฟ ⏎ สาขา: สาขาปลอม ⏎ ยอด 1.00 บาท ⏎ จาก") && !BADCH.test(one) && !one.includes("\n"), one);
    const cu = await x.card("account_update_contact", { contactId: x.shop.cust.id, name: EVIL, address: EVIL });
    const tr = await x.card("account_transfer_funds", { fromId: x.bank, toId: x.cash, amountSatang: 45_600, date: x.today, note: EVIL });
    const jv = await x.card("account_post_journal", { date: x.today, memo: EVIL, lines: [{ accountId: x.shop.expLedger.id, debitSatang: 7_700, creditSatang: 0, memo: EVIL }, { accountId: x.shop.bank.ledgerAccountId, debitSatang: 0, creditSatang: 7_700 }] }).catch((e: Any) => ({ summary: `THROW ${e}` }));
    const toolsMod: Any = await imp("@/lib/ai/tools");
    const oConv = await P.aiConversation.create({ data: { id: `u~${x.shop.owner.id}~${TAG}m1`, tenantId: x.T, title: "x" } });
    await P.appSystem.create({ data: { tenantId: x.T, type: "POS", name: "ขาย" } });
    await P.businessUnit.create({ data: { tenantId: x.T, type: "SHOP", name: "สาขาจริง", slug: `${TAG}-m1`, status: "ACTIVE" } });
    const hand = async (name: string, a: Any): Promise<string> => { const r = JSON.parse(await toolsMod.runTool({ tenantId: x.T, actor: { kind: "member", tenantId: x.T, userId: x.shop.owner.id, membership: { role: "OWNER", unitAccess: ["*"], permissions: {} } }, conversationId: oConv.id }, name, a)); return (await P.aiProposal.findUnique({ where: { id: r.proposalId ?? "-" } }))?.summary ?? `NONE ${JSON.stringify(r)}`; };
    const pos = await hand("pos_create_sale", { payType: "CASH", lines: [{ name: EVIL, qty: 1, unitPriceSatang: 9_900_000 }] });
    const kbA = await hand("kb_create_article", { title: EVIL, body: `บรรทัดหนึ่ง\n${EVIL}` });
    const cp = await hand("inventory_create_item", { sku: "E-1", name: EVIL });
    const all: [string, string][] = [["ผู้ติดต่อ", cu.summary], ["โอนเงิน", tr.summary], ["ใบสำคัญ", jv.summary], ["บิลขาย", pos], ["บทความ", kbA], ["สินค้า", cp]];
    chk("HIDEWEB-16.2", "ค่าจากผู้เรียก 6 เครื่องมือ (บัญชี + เขียนมือ): ไม่มีบรรทัดปลอม ไม่มีอักขระซ่อน", all.every(([, s]) => /กาแฟ/.test(s) && /⏎/.test(s) && !forged(s)), all);
    const kbT: Any = await imp("@/lib/ai/kanban-ops"), mt: Any = await imp("@/lib/modules/member/api/tools");
    const bd = await P.kanbanBoard.create({ data: { tenantId: tid, systemId: A.sys.KANBAN, name: "บอร์ดจริง" } });
    const co = await P.kanbanColumn.create({ data: { tenantId: tid, systemId: A.sys.KANBAN, boardId: bd.id, name: "รอทำ" } });
    const kc = await kbT.runKanbanTool(tid, "kanban_create_card", { title: EVIL, boardId: bd.id, columnId: co.id });
    const mc = await mt.runMemberTool(tid, "member_register", { name: EVIL, phone: "0811112222", source: "API" });
    chk("HIDEWEB-16.3", "บอร์ดงาน · สมาชิก: เหมือนกัน", [kc, mc].every((r: Any) => r.mode === "propose" && /กาแฟ/.test(r.summary) && !forged(r.summary)), { kc, mc });
    const at = (s: string, w: string) => s.indexOf(w);
    chk("HIDEWEB-16.4", "บรรทัดของเซิร์ฟเวอร์ (ยอด · จาก→ไป · สาขา) อยู่ก่อนค่าอิสระ", at(tr.summary, "456.00") >= 0 && at(tr.summary, "456.00") < at(tr.summary, "กาแฟ") && at(tr.summary, "→") < at(tr.summary, "กาแฟ") && at(pos, "สาขาจริง") > 0 && at(pos, "สาขาจริง") < at(pos, "กาแฟ") && at(pos, "99,000") < at(pos, "กาแฟ"), { tr: tr.summary, pos });
    const steps = await (await imp("@/lib/ai/pending-view")).toPlanSteps(x.T, [{ kind: "pos_create_sale", summary: EVIL, payload: { payType: "CASH", unitName: EVIL, lines: [{ name: EVIL, qty: 1, unitPriceSatang: 100 }] } }]);
    chk("HIDEWEB-16.5", "รายละเอียดขั้นของแผน: ทุกค่าอยู่ในบรรทัดเดียว", steps[0].details.every((d: Any) => !/\n/.test(d.value) && !BADCH.test(d.value) && !BADCH.test(d.label)) && !/\n/.test(steps[0].summary), steps);
    // M2
    chk("HIDEWEB-16.6", "ร้านมีสมุดเดียว = ไม่มีบรรทัดสมุด", !/สมุด:/.test(cu.summary), cu.summary);
    const b2 = await (await imp("@/lib/modules/system/service")).createSystem(x.T, "ACCOUNT", "สมุดสาขาสอง");
    await (await imp("@/lib/modules/account/gl")).ensureAccounting({ tenantId: x.T, systemId: b2.id });
    const real = (await P.appSystem.findUnique({ where: { id: x.SYS } })).name;
    const t2 = await x.card("account_transfer_funds", { fromId: x.bank, toId: x.cash, amountSatang: 100, date: x.today, note: "x", systemName: "สมุดสาขาสอง" });
    const viaKey = t2.db.payload.systemId;
    const want = viaKey === x.SYS ? real : "สมุดสาขาสอง";
    const other = await x.ops.summarizeAccountOp("contacts.create", { name: "ก", kind: "CUSTOMER" }, {}, x.T, b2.id, []);
    chk("HIDEWEB-16.7", "หลายสมุด: การ์ดบอกชื่อสมุดที่จะลงมือจริง (จาก systemId) ไม่ใช่ชื่อที่ผู้เรียกส่ง · อยู่ก่อนค่าอิสระ", t2.summary.split("\n").includes(`สมุด: ${want}`) && at(t2.summary, "สมุด:") < at(t2.summary, "หมายเหตุ") && other.split("\n").includes("สมุด: สมุดสาขาสอง"), { t2: t2.summary, other });
    await P.appSystem.update({ where: { id: b2.id }, data: { active: false } }).catch(() => null);
    await P.appSystem.delete({ where: { id: b2.id } }).catch(() => null);
  });

  await group("HIDEWEB-17", "M4 การ์ด CRM/สมาชิกแสดงค่าใหม่ทุกช่อง · M5 opId ไม่ตรง kind · M6 รูปแผนของแอป", async () => {
    const V = await mkShop("v", ["MEMBER", "KANBAN"]);
    const ov = await mkUser("owner-v", [{ tid: V.tid, role: "OWNER" }]);
    const sv = await mkUser("staff-v", [{ tid: V.tid, role: "STAFF", permissions: { "ai.chat.send": true } }]);
    const crmId = (await P.appSystem.create({ data: { tenantId: V.tid, type: "CRM", name: "CRM", settings: { crm: { uiVersion: 2, bridgesEnabled: true } } } })).id as string;
    const pipe = await P.crmPipeline.create({ data: { tenantId: V.tid, systemId: crmId, name: "ขาย", isDefault: true, stages: { create: [{ tenantId: V.tid, systemId: crmId, name: "เริ่มคุย", kind: "OPEN", probability: 10 }, { tenantId: V.tid, systemId: crmId, name: "ปิดการขายแล้ว", kind: "WON", probability: 100 }] } }, include: { stages: true } });
    const party = await P.party.create({ data: { tenantId: V.tid, name: "คุณวิชัย", kind: "PERSON" } });
    const contact = await P.crmContact.create({ data: { tenantId: V.tid, systemId: crmId, name: "คุณวิชัย", firstName: "วิชัย", partyId: party.id, ownerUserId: ov } });
    const deal = await P.crmDeal.create({ data: { tenantId: V.tid, systemId: crmId, pipelineId: pipe.id, stageId: pipe.stages.find((s: Any) => s.kind === "OPEN").id, contactId: contact.id, title: "ดีลจริง", valueSatang: 100, kind: "OPEN", ownerUserId: ov, collaboratorUserIds: [] } });
    const won = pipe.stages.find((s: Any) => s.kind === "WON");
    const ct: Any = (await imp("@/lib/modules/crm")).crmApi, mt: Any = await imp("@/lib/modules/member/api/tools");
    const ctx = { tenantId: V.tid, systemId: crmId, userId: ov, role: "OWNER", unitAccess: ["*"], permissions: {} };
    const crm = (n: string, a: Any): Promise<Any> => ct.runCrmTool(ctx, n, a);
    const up = await crm("crm_update_contact", { contactId: contact.id, phone: "0899991111", email: "moved@qc.invalid", jobTitle: "ผู้จัดการใหม่" });
    const mv = await crm("crm_move_deal", { dealId: deal.id, stageId: won.id });
    const asg = await crm("crm_assign", { contactId: contact.id, userId: sv });
    chk("HIDEWEB-17.1", "CRM: เบอร์ อีเมล ตำแหน่ง ชื่อขั้น ชื่อผู้ดูแล ขึ้นบนการ์ดเป็นค่าจริง + บอกว่าแก้ของใคร", up.mode === "propose" && ["0899991111", "moved@qc.invalid", "ผู้จัดการใหม่", "คุณวิชัย"].every((s) => up.summary.includes(s)) && /ปิดการขายแล้ว/.test(mv.summary ?? "") && /ดีลจริง/.test(mv.summary ?? "") && /QC staff-v/.test(asg.summary ?? ""), { up, mv, asg });
    const cust = await P.customer.create({ data: { tenantId: V.tid, memberSystemId: V.sys.MEMBER, name: "สมาชิกจริง" } });
    const mem = await mt.runMemberTool(V.tid, "member_update", { ...Object.fromEntries([["memberId", cust.id], ["customerId", cust.id]].filter(([k0]) => k0! in ((mt.memberToolInfos() as Any[]).find((i) => i.name === "member_update").parameters.properties))), fields: { phone: "0899992222", email: "m@qc.invalid" }, ownerUserId: sv });
    chk("HIDEWEB-17.2", "สมาชิก: เบอร์ อีเมล ผู้ดูแล ขึ้นบนการ์ด", mem.mode === "propose" && ["0899992222", "m@qc.invalid", "QC staff-v", "สมาชิกจริง"].every((s) => mem.summary.includes(s)), mem);
    // คนที่ไม่มีสิทธิ์กดงานนี้ ไม่เห็นเบอร์/อีเมล (หน้าเว็บของห้อง · ใบเต็มของแอป · มุมมองห้องของแอป)
    const props: Any = await imp("@/lib/ai/proposals"), views: Any = await imp("@/lib/ai/secretary/views"), mkActor: Any = (await imp("@/lib/ai/actor")).aiMemberActor;
    const convS = await P.aiConversation.create({ data: { id: `u~${sv}~${TAG}v`, tenantId: V.tid, title: "x" } });
    const seen: Any[] = [];
    for (const r of [up, mem]) { const p = await props.createProposal({ tenantId: V.tid }, { conversationId: convS.id, kind: r.kind, summary: r.summary, payload: r.payload }); seen.push(p.id); }
    as(sv, V.tid);
    const ms = { role: "STAFF", unitAccess: ["*"], permissions: { "ai.chat.send": true } };
    const web = await act.listPendingProposalsAction(convS.id);
    const full = await Promise.all(seen.map((i) => inboxMod.inboxProposalFull(V.tid, ms, sv, i)));
    const appV = await views.pendingItemsFor({ tenantId: V.tid, userId: sv, m: ms, conv: { tenantId: V.tid, actor: mkActor(V.tid, sv, ms) } }, convS.id);
    const LEAK = /0899991111|moved@qc|0899992222|m@qc\.invalid/;
    chk("HIDEWEB-17.3", "คนที่ยืนยันงานนี้ไม่ได้: การ์ดปิดเบอร์/อีเมลทุกช่องทาง (เห็นใบ แต่ไม่เห็นค่า)", web.length === 2 && appV.length === 2 && !LEAK.test(JSON.stringify([web, full, appV.map((i: Any) => ({ ...i }))])), { web, full, appV });
    // M5
    const plans: Any = plansMod;
    const conv = (await P.aiConversation.create({ data: { id: `u~${ov}~${TAG}v5`, tenantId: V.tid, title: "x" } })).id;
    const bd = await P.kanbanBoard.create({ data: { tenantId: V.tid, systemId: V.sys.KANBAN, name: "บอร์ด M5" } });
    const co = await P.kanbanColumn.create({ data: { tenantId: V.tid, systemId: V.sys.KANBAN, boardId: bd.id, name: "คอลัมน์" } });
    const card = await P.kanbanCard.create({ data: { tenantId: V.tid, systemId: V.sys.KANBAN, boardId: bd.id, columnId: co.id, title: "การ์ด M5", sortOrder: 1 } });
    const bad = (kind: string, opId: string, params: Any, input: Any = {}) => ({ kind, payload: { opId, params, input, systemId: V.sys.KANBAN } });
    const kops: Any = await imp("@/lib/ai/kanban-ops");
    const names = (kops.kanbanToolOps() as Any[]).filter((o) => o.kind !== "read").map((o) => o.id as string);
    const arch = names.find((n) => /cards\.archive/.test(n)) ?? names.find((n) => /archive/.test(n))!;
    const evil = [bad("kanban.cards.create", arch, { id: card.id }), { kind: "member.members.update", payload: { opId: "members.merge", input: { mergeId: "x" }, params: { id: cust.id }, systemId: V.sys.MEMBER } }, { kind: "crm.contacts.update", payload: { opId: "contacts.delete", input: {}, params: { id: contact.id }, systemId: crmId } }];
    const mk: Any[] = [];
    for (const e of evil) {
      const pl = await tryAct(() => plans.createPlan({ tenantId: V.tid }, { conversationId: conv, title: "x", steps: [{ ...e, summary: "งานเล็ก" }] }));
      const pr = await tryAct(() => props.createProposal({ tenantId: V.tid }, { conversationId: conv, kind: e.kind, summary: "งานเล็ก", payload: e.payload }));
      mk.push([e.kind, pl, pr]);
    }
    chk("HIDEWEB-17.4", "สร้างแผน/ข้อเสนอที่ opId ไม่ตรง kind = ปฏิเสธ (บอร์ด สมาชิก CRM)", mk.every(([, a0, b0]) => /ไม่ตรง/.test(a0.threw ?? "") && /ไม่ตรง/.test(b0.threw ?? "")) && (await P.aiPlan.count({ where: { tenantId: V.tid } })) === 0, mk);
    const exec: Any[] = [];
    const om = { role: "OWNER", unitAccess: ["*"], permissions: {} };
    for (const e of evil) {
      const row = await P.aiProposal.create({ data: { tenantId: V.tid, conversationId: conv, kind: e.kind, summary: "x", payload: e.payload, risk: "NORMAL", expiresAt: new Date(Date.now() + 3600_000) } });
      as(ov, V.tid);
      exec.push(await act.confirmProposalAction(row.id));
      exec.push(await tryAct(() => props.runKind(om, V.tid, e.kind, e.payload, `x-${row.id}`, ov)));
    }
    const badPlan = await P.aiPlan.create({ data: { tenantId: V.tid, conversationId: conv, title: "x", stepsJson: [{ ...evil[0], summary: "งานเล็ก", status: "PENDING" }], expiresAt: new Date(Date.now() + 3600_000) } });
    const pe = await act.confirmPlanAction(badPlan.id, { confirm2x: true });
    const after = await P.kanbanCard.findUnique({ where: { id: card.id } });
    chk("HIDEWEB-17.5", "แถวที่ถูกเขียนมาแล้ว: ลงมือไม่ได้ทั้งใบเดี่ยว/แผน/runKind · ไม่มีอะไรเปลี่ยน", exec.every((r) => r.ok !== true && /ไม่ตรง/.test(r.note ?? r.threw ?? "")) && pe.ok === false && !after.archivedAt && !!(await P.crmContact.findUnique({ where: { id: contact.id } })) && !!(await P.customer.findUnique({ where: { id: cust.id } })), { exec, pe, after });
    // M6
    await P.aiPlan.deleteMany({ where: { tenantId: V.tid } });
    await plans.createPlan({ tenantId: V.tid }, { conversationId: conv, title: "แผนแอป", steps: [{ kind: "coupon_create", summary: "เรื่องอื่น", payload: { code: "APP77", type: "PERCENT", percent: 90 } }, { kind: "cancel_reservation", summary: "ดูข้อมูล", payload: { reservationId: "x" } }] });
    const oview = await views.pendingItemsFor({ tenantId: V.tid, userId: ov, m: om, conv: { tenantId: V.tid, actor: mkActor(V.tid, ov, om) } }, conv);
    const pv = oview.find((i: Any) => i.type === "plan");
    chk("HIDEWEB-17.6", "planDto ของแอป: ช่องเดิม (kind summary) คงอยู่ + ชื่องานจากเซิร์ฟเวอร์ + ย้อนไม่ได้ + ค่าจาก payload", pv?.steps?.[0]?.kind === "coupon_create" && pv.steps[0].summary === "เรื่องอื่น" && pv.steps[0].kindLabel === "สร้างคูปอง" && pv.steps[0].destructive === false && /APP77/.test(JSON.stringify(pv.steps[0].details)) && /90%/.test(JSON.stringify(pv.steps[0].details)) && pv.steps[1].destructive === true && pv.steps[1].kindLabel === "ยกเลิกการจองห้อง", pv);
  });

  await group("HIDEWEB-18", "กดยืนยันพร้อมกัน 5 คำขอ = ลงมือครั้งเดียว", async () => {
    const x = await acct();
    const k5 = await mkKey2("คีย์ 5 คำขอ");
    const a5 = await mcpCall(k5, "kb_create_article", { title: "พร้อมกัน 5", body: "x" });
    as(owner);
    const r5 = await Promise.all(Array.from({ length: 5 }, () => act.confirmProposalAction(a5)));
    const t5 = await x.card("account_transfer_funds", { fromId: x.bank, toId: x.cash, amountSatang: 1_234_500, date: x.today });
    const n0 = await P.accountFinanceTransfer.count({ where: { tenantId: x.T } });
    as(x.shop.owner.id, x.T);
    const q5 = await Promise.all(Array.from({ length: 5 }, () => act.confirmProposalAction(t5.id)));
    chk("HIDEWEB-18.1", "บทความ 1 · โอนเงิน 1 · ตอบสำเร็จครั้งเดียว", r5.filter((r) => r.ok).length === 1 && (await kb("พร้อมกัน 5")) === 1 && q5.filter((r) => r.ok).length === 1 && (await P.accountFinanceTransfer.count({ where: { tenantId: x.T } })) === n0 + 1, { r5, q5 });
  });

  await group("HIDEWEB-19", "ข้อความที่ยังหลุดเมื่อปิด · ป้ายที่มา · ข้อความแอปรุ่นเก่า", async () => {
    const OURS = /เลขา|ผู้ช่วย(?!ภายนอก| AI ภายนอก)|Shark/;
    const at: Any = await imp("@/lib/modules/kanban/activity-text"), gateM: Any = await imp("@/lib/ai/secretary/approval-gate"), mcpT: Any = await imp("@/lib/mcp/tools"), posT: Any = await imp("@/lib/modules/pos/api/tools"), guard: Any = await imp("@/lib/mobile/guard"), shared: Any = await imp("@/app/api/mobile/secretary/_shared");
    const sent = (d: Any) => (Object.values(at).filter((f) => typeof f === "function") as Any[]).map((f) => { try { return f({ type: "AI_SUGGESTED", data: d, names: {} }); } catch { return ""; } }).filter((s) => typeof s === "string" && /[ก-๙]/.test(s)).join("|");
    const both = async (f: () => Any): Promise<[string, string]> => { OFF(); const a = await f(); ON(); const b = await f(); OFF(); return [String(a), String(b)]; };
    const rows: [string, string, string][] = [
      ["ประวัติการ์ด (เช็กลิสต์)", ...(await both(() => sent({ kind: "checklist", count: 3 })))], ["ประวัติการ์ด (สรุป)", ...(await both(() => sent({ kind: "summary" })))], ["ประวัติการ์ด (อื่น)", ...(await both(() => sent({})))],
      ["เหตุผลยกเลิกบิลเดิม", ...(await both(() => posT.posLegacyVoidReason?.() ?? posT.POS_LEGACY_VOID_REASON))],
      ["ด่านผู้อนุมัติ", ...(await both(() => gateM.approverNote?.() ?? gateM.APPROVER_NOTE))],
      ["MCP เครื่องมือของแชท", ...(await both(() => mcpT.surfaceVerdict("propose_plan", { openedSystemTypes: [] }).message))],
    ];
    const badW = rows.filter(([, off, on]) => !off || OURS.test(off) || !/ผู้ช่วย|เลขา/.test(on));
    chk("HIDEWEB-19.1", "ปิด = คำกลาง · เปิด = ข้อความเดิม (6 จุด)", badW.length === 0, badW);
    const [n0, n1] = [readFileSync(join(ROOT, "src/lib/ai/proposals-batch-b.ts"), "utf8"), readFileSync(join(ROOT, "src/lib/mcp/tools.ts"), "utf8")];
    chk("HIDEWEB-19.2", "ต้นทาง: หมายเหตุโอนสต็อกและข้อความ MCP ทั้งสองทาง (คีย์ · คน) ตามสวิตช์", !/note: "โอนย้ายโดยผู้ช่วย AI"/.test(n0) && !/message: "เครื่องมือนี้ใช้ได้เฉพาะในแชทของแอป เลขา/.test(n1));
    // L4: ป้ายที่มาเป็นกลาง (ไม่อ้างว่าเป็นของใคร)
    const kin: Any = await imp("@/lib/modules/kanban/inbox"), jv: Any = await imp("@/lib/modules/account/journal-v2"), kau: Any = await imp("@/lib/modules/kanban/automation");
    void kin; void jv; void kau;
    const l4 = ["src/components/kanban/Comments.tsx", "src/components/kanban/Card.tsx", "src/components/kanban/AutomationBuilder.tsx", "src/lib/modules/kanban/inbox.ts", "src/lib/modules/kanban/automation.ts", "src/lib/modules/account/journal-v2.ts"].map((f) => [f, readFileSync(join(ROOT, f), "utf8").replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, "")] as const);
    chk("HIDEWEB-19.3", 'ป้ายที่มาของของเก่าใช้ "จาก AI" ไม่ใช่ "AI ภายนอก"', l4.every(([, s]) => !/AI ภายนอก/.test(s)), l4.filter(([, s]) => /AI ภายนอก/.test(s)).map(([f]) => f));
    // แอปรุ่นเก่า
    OFF();
    const rs = await Promise.all([guard.ownAiOff(), guard.ownAiOffRead(), guard.ownAiOffSoft()].map(async (r: Response) => ({ status: r.status, ...((await r.json()) as Any) })));
    const { OWN_AI_OFF_TH } = await imp("@/lib/core/own-ai");
    chk("HIDEWEB-19.4", "แอปรุ่นเก่า: บอกให้อัปเดตแอป · รหัสสถานะ/รหัส error เดิม (503 · 403 · 200 ok:false) · ข้อความกลางของเว็บไม่เปลี่ยน", rs.every((r) => /อัปเดตแอปเลขา/.test(r.message ?? r.reason) && r.error === "ai_disabled") && rs[0]!.status === 503 && rs[1]!.status === 403 && rs[2]!.status === 200 && rs[2]!.ok === false && /เชื่อม AI ภายนอก/.test(OWN_AI_OFF_TH), rs);
    const [d0, d1] = await both(() => shared.denyTh?.() ?? "ไม่มีฟังก์ชัน");
    chk("HIDEWEB-19.5", "ไม่มีสิทธิ์: ปิด = ไม่พูดถึงเลขา AI · เปิด = ข้อความเดิม", d0 === "บัญชีนี้ยังไม่มีสิทธิ์ใช้ส่วนนี้ — ขอสิทธิ์จากเจ้าของกิจการ" && d1 === "บัญชีนี้ยังไม่มีสิทธิ์ใช้เลขา AI ของกิจการนี้ — ขอสิทธิ์จากเจ้าของกิจการ", { d0, d1 });
  });
  // ═══════════════ รอบแก้ H2-R3 (24 ธ.ค. · ผู้ตรวจรอบสาม) — ข้อ 20–25 เขียนก่อนตัวแก้ ═══════════════
  await group("HIDEWEB-20", "ส1 งานลงบัญชีที่เคยหลุดวงเงิน: ยอด = สิ่งที่ตัวลงมือลง · วงเงินใช้จริง · REST/เจ้าของไม่ถูกกัน", async () => {
    const x = await acct();
    const { T, SYS, ctx, today, bank } = x;
    const mkP = async (name: string, qty: number, buy: number) => (await P.accountProduct.create({ data: { ...ctx, name, type: "GOODS", buyPrice: buy, qtyOnHand: qty } })).id as string;
    const pA = await mkP("ถังดำน้ำ", 7, 1_000_000), pB = await mkP("หน้ากาก", 10, 200_000);
    const led = async (c: string) => (await P.accountLedger.findFirst({ where: { ...ctx, code: { startsWith: c } }, orderBy: { code: "asc" } })).id as string;
    const fa = async (code: string) => (await P.accountFixedAsset.create({ data: { ...ctx, code, name: `สินทรัพย์ ${code}`, acquiredDate: new Date(), startDepDate: new Date(), cost: 9_000_000, usefulLifeMonths: 60, assetAccountId: await led("16"), accumAccountId: await led("16"), expenseAccountId: await led("68") } })).id as string;
    const as1 = await fa("FA-R3-1");
    const po = (await P.accountDocument.create({ data: { ...ctx, docType: "PURCHASE_ORDER", status: "AWAITING_APPROVAL", direction: "IN", issueDate: new Date(), subTotal: 6_600_000, grandTotal: 6_600_000 } })).id as string;
    const chq = (await P.accountCheque.create({ data: { ...ctx, direction: "IN", chequeNo: "CHQ-R3", bankName: "ธนาคารออมสิน", chequeDate: new Date(), amount: 2_345_600, status: "ON_HAND", financeAccountId: bank } })).id as string;
    const bill = await x.bill(500_000);
    const pr = await x.exp.recordVendorPayment(T, SYS, bill, { paidAt: new Date(), channel: "TRANSFER", financeAccountId: bank, amount: 480_000, whtAmountSatang: 20_000, feeAmount: 1_000, idempotencyKey: `${TAG}-r3v` });
    if (!pr.ok) throw new Error(pr.reason);
    const payId = (await P.accountDocumentPayment.findFirst({ where: { documentId: bill } })).id as string;
    const je = await P.accountJournalEntry.findFirst({ where: { ...ctx, refType: "AccountDocumentPayment", refId: payId }, include: { lines: true } });
    const jeSum = je.lines.reduce((t0: number, l: Any) => t0 + l.debit, 0);
    const tpl = { priceMode: "EXCL_VAT", lines: [{ name: "ค่าเช่า", qty: 2, unitPriceSatang: 1_000_000, vatRateBp: 700 }] };
    const rule = async (autoApprove: boolean) => (await P.accountRecurringRule.create({ data: { ...ctx, name: `กฎ ${autoApprove}`, docType: "INVOICE", contactId: x.shop.cust.id, frequency: "MONTHLY", dayOfMonth: 1, startDate: new Date(), nextRunAt: new Date(), autoApprove, templateJson: tpl } })).id as string;
    const [rAuto, rDraft] = [await rule(true), await rule(false)];
    const recur = { name: "ค่าเช่ารายเดือน", docType: "INVOICE", contactId: x.shop.cust.id, frequency: "MONTHLY", dayOfMonth: 1, startDate: today, leadDays: 0, active: true, template: tpl };
    const def1 = (await P.accountDeferral.create({ data: { ...ctx, description: "คอร์สรายปี", totalSatang: 1_200_000, startMonth: today.slice(0, 7), months: 12, incomeAccountId: await led("4"), deferredAccountId: await led("2") } })).id as string;
    // statement ที่มีแถวผูกกับคำขอ QR นิ่ง (เลขที่เอกสารอยู่ในรายละเอียด) = จับคู่อัตโนมัติบันทึกรับเงินจริง
    const inv = await x.acc.createDocument({ ...ctx, docType: "INVOICE", contactId: x.shop.cust.id, vatMode: "NONE", lines: [{ description: "ทริปสามวัน", qty: 1, unitPrice: 3_210_000, vatRateBp: 0 }] });
    const ii = await x.acc.issueDocument(T, SYS, inv.id); if (!ii.ok) throw new Error(ii.reason);
    const invNo = (await P.accountDocument.findUnique({ where: { id: inv.id } })).docNo as string;
    await P.accountPaymentRequest.create({ data: { ...ctx, documentId: inv.id, financeId: bank, token: `${TAG}-r3req`, amountSatang: 3_210_000, method: "PROMPTPAY_STATIC", expiresAt: new Date(Date.now() + 86400_000) } });
    const mkSt = async (seq: number, desc: string, satang: number) => { const st = await P.accountBankStatement.create({ data: { ...ctx, financeId: bank, periodKey: today.slice(0, 7), source: "GENERIC", fileName: `r3-${seq}.csv`, closingBalanceSatang: 0 } }).catch(async () => P.accountBankStatement.findFirst({ where: { ...ctx, financeId: bank } })); await P.accountBankStatementLine.create({ data: { ...ctx, statementId: st.id, financeId: bank, seq, txDate: new Date(), description: desc, amountSatang: satang, fingerprint: `${TAG}-r3-${seq}` } }); return st.id as string; };
    const st1 = await mkSt(901, `โอนค่า ${invNo}`, 3_210_000);
    const amt = (op: string, input: Any, params: Any = {}) => x.fence.postingAmountOf(op, input, params, T, SYS);
    const table: [string, Any, Any, number][] = [
      ["stock-documents.create", { type: "COST_ADJUSTMENT", productId: pA, newCostSatang: 2_500_000 }, {}, 10_500_000],
      ["stock-documents.create", { type: "COST_ADJUSTMENT", productId: pA, newCostSatang: 400_000 }, {}, 4_200_000],
      ["stock-documents.create", { type: "GOODS_ISSUE", lines: [{ productId: pA, qty: 2 }, { productId: pB, qty: 3 }] }, {}, 2_600_000],
      ["stock-documents.create", { type: "GOODS_ISSUE", asDraft: true, lines: [{ productId: pA, qty: 2 }] }, {}, 0],
      ["finance-accounts.create", { type: "BANK", name: "ออมทรัพย์", openingSatang: 7_700_000 }, {}, 7_700_000],
      ["finance-accounts.create", { type: "BANK", name: "ออมทรัพย์", openingSatang: -7_700_000 }, {}, 7_700_000],
      ["finance-accounts.create", { type: "CASH", name: "ลิ้นชัก" }, {}, 0],
      ["assets.dispose", { mode: "SELL", date: today, proceedsSatang: 9_500_000, financeAccountId: bank, reason: "ขายต่อ" }, { id: as1 }, 9_500_000],
      ["assets.dispose", { mode: "WRITE_OFF", date: today, reason: "ชำรุดหนัก" }, { id: as1 }, 9_000_000],
      ["documents.approval.decide", { decision: "APPROVE" }, { id: po }, 6_600_000],
      ["documents.approval.decide", { decision: "REJECT", note: "แพง" }, { id: po }, 0],
      ["cheques.bounce", {}, { id: chq }, 2_345_600],
      ["cheques.void", { reason: "บันทึกผิด" }, { id: chq }, 2_345_600],
      ["payments.void", { documentId: bill, reason: "บันทึกผิด" }, { paymentId: payId }, 501_000],
      ["documents.void", { reason: "ออกผิดใบ" }, { id: inv.id }, 3_210_000],
      ["journal.reverse", { reason: "ลงผิด" }, { id: je.id }, jeSum],
      ["deferrals.cancel", { reason: "ยกเลิกคอร์ส" }, { id: def1 }, 1_200_000],
      ["recurring.run", {}, { id: rAuto }, 2_140_000],
      ["recurring.run", {}, { id: rDraft }, 0],
      ["recurring.create", { ...recur, autoApprove: true }, {}, 2_140_000],
      ["recurring.create", { ...recur, autoApprove: false }, {}, 0],
      ["recurring.set-active", { active: true }, { id: rAuto }, 2_140_000],
      ["recurring.set-active", { active: false }, { id: rAuto }, 0],
      ["recurring.update", { autoApprove: true }, { id: rDraft }, 2_140_000],
      ["products.update", { buyPriceSatang: 1_500_000 }, { id: pA }, 3_500_000],
      ["products.update", { name: "ถังใหม่" }, { id: pA }, 0],
      ["reconcile.auto-match", {}, { id: st1 }, 3_210_000],
      ["reconcile.smart-match", {}, { id: st1 }, 3_210_000],
    ];
    const wrong: Any[] = [];
    for (const [op, input, params, want] of table) { const got = await tryAct(() => amt(op, input, params)); if (got?.satang !== want) wrong.push([op, JSON.stringify(input).slice(0, 80), want, got]); }
    chk("HIDEWEB-20.1", `ยอดของ ${table.length} กรณี = เฉลยที่ข้อสอบตั้งเอง`, wrong.length === 0, wrong);
    const nil: Any[] = [];
    for (const [op, input, params] of [["stock-documents.create", { type: "COST_ADJUSTMENT", productId: "no-such-product-00000", newCostSatang: 1 }, {}], ["assets.dispose", { mode: "WRITE_OFF" }, { id: "no-such-asset-0000000" }], ["documents.approval.decide", { decision: "APPROVE" }, { id: "no-such-doc-000000000" }], ["postings.retry", { eventIds: ["ev1"] }, {}], ["payments.void", {}, { paymentId: "no-such-pay-000000000" }], ["recurring.run", {}, { id: "no-such-rule-00000000" }]] as [string, Any, Any][]) { const g = await tryAct(() => amt(op, input, params)); if (g !== null || !x.fence.POSTING_OPS.has(op)) nil.push([op, g]); }
    chk("HIDEWEB-20.2", "แถวที่ไม่มี/อ่านยอดไม่ได้ = null (ปิดไว้ก่อน)", nil.length === 0, nil);
    // วงเงินใช้จริง
    await x.limits({ MANAGER: 100_000 });
    const infos = new Map((x.ops.accountToolInfos() as Any[]).map((i) => [i.opId, i]));
    const callOf = (opId: string, input: Any, rowId?: string): [string, Any] => { const i = infos.get(opId); const idArg = Object.keys(i.parameters.properties).find((k0) => i.parameters.required?.includes(k0) && /Id$/.test(k0) && !(k0 in input)); return [i.name, { ...input, ...(rowId && idArg ? { [idArg]: rowId } : {}) }]; };
    const leak: Any[] = [];
    for (const [op, input, rowId] of [["stock-documents.create", table[0]![1]], ["stock-documents.create", table[2]![1]], ["finance-accounts.create", table[4]![1]], ["assets.dispose", table[7]![1], as1], ["assets.dispose", table[8]![1], as1], ["documents.approval.decide", { decision: "APPROVE" }, po], ["payments.void", { documentId: bill, reason: "บันทึกผิดใบ" }, payId], ["reconcile.auto-match", {}, st1]] as [string, Any, string?][]) {
      const [n, a] = callOf(op, input, rowId);
      const r = await x.asPerson(n, a);
      if (r.mode !== "error" || !/เกินวงเงิน/.test(r.error)) leak.push([op, r.mode, r.error ?? r.summary]);
    }
    chk("HIDEWEB-20.3", "ผู้จัดการวงเงิน 1,000 บาท เสนองานเหล่านี้ไม่ได้สักงาน", leak.length === 0, leak);
    const okDraft = await x.asPerson(...callOf("stock-documents.create", table[3]![1]) as [string, Any]);
    chk("HIDEWEB-20.4", "ใบเบิกแบบร่าง (ยังไม่ลงบัญชี) เสนอได้", okDraft.mode === "propose", okDraft);
    // REST ของคีย์ (ไม่ผ่านข้อเสนอ) ไม่ดูวงเงินของ AI
    await x.limits({ OWNER: 100, MANAGER: 100 });
    const route: Any = await imp("@/app/api/v1/account/[...path]/route");
    rl.resetRateLimit(`apiv1:${x.k.id}`);
    const rr: Response = await route.POST(new Request("http://qc.invalid/api/v1/account/stock-documents", { method: "POST", headers: { authorization: `Bearer ${x.k.rawKey}`, "content-type": "application/json", "idempotency-key": `${TAG}-r3rest` }, body: JSON.stringify({ type: "COST_ADJUSTMENT", productId: pB, newCostSatang: 300_000 }) }), { params: Promise.resolve({ path: ["stock-documents"] }) });
    const rj: Any = await rr.json();
    chk("HIDEWEB-20.5", "REST ของคีย์ที่ไม่ผ่านข้อเสนอ: ทำได้เหมือนเดิมแม้ตั้งวงเงิน 1 บาท", rr.status < 300 && (rj.data ?? rj).deltaSatang === 1_000_000, { st: rr.status, rj });
    // การ์ด + คนกด + ลงจริง
    const [cn, ca] = callOf("stock-documents.create", table[0]![1]);
    const c = await x.card(cn, ca);
    const over = await x.confirm(c.id);
    await x.limits({});
    const done = await x.confirm(c.id);
    const doc = await P.accountDocument.findFirst({ where: { ...ctx, docType: "COST_ADJUSTMENT", lines: { some: { productId: pA } } } });
    const jv = await P.accountJournalEntry.findFirst({ where: { ...ctx, refId: doc?.id ?? "-" }, include: { lines: true } });
    chk("HIDEWEB-20.6", "ปรับต้นทุนสต็อก: ยอดเด่น 105,000.00 + ชื่อสินค้า · เจ้าของที่มีวงเงินถูกกัน · ไม่มีวงเงินแล้วลงจริง = ยอดบนการ์ด", c.fence?.amountSatang === 10_500_000 && c.summary.includes(baht2(10_500_000)) && /ถังดำน้ำ/.test(c.summary) && over.ok === false && /เกินวงเงิน/.test(over.note) && done.ok === true && jv?.lines.reduce((t0: number, l: Any) => t0 + l.debit, 0) === 10_500_000, { c, over, done, jv });
    const [fn, fa1] = callOf("finance-accounts.create", { type: "BANK", name: "ออมทรัพย์ R3", bankName: "กรุงไทย", openingSatang: 7_700_000 });
    const f = await x.card(fn, fa1);
    const fOk = await x.confirm(f.id);
    chk("HIDEWEB-20.7", "เพิ่มช่องทางเงินพร้อมยอดยกมา: ยอดเด่น 77,000.00 · ลงใบสำคัญยอดยกมาเท่ากัน", f.fence?.amountSatang === 7_700_000 && f.summary.includes(baht2(7_700_000)) && fOk.ok === true && (await P.accountFinanceOpening.findFirst({ where: { ...ctx }, orderBy: { createdAt: "desc" } }))?.amountSatang === 7_700_000, { f, fOk });
    const [dn, da] = callOf("assets.dispose", table[8]![1], as1);
    const d = await x.card(dn, da);
    chk("HIDEWEB-20.8", "ตัดจำหน่ายสินทรัพย์: ยอดเด่น = ราคาทุนคงเหลือ + ชื่อสินทรัพย์", d.fence?.amountSatang === 9_000_000 && d.summary.includes(baht2(9_000_000)) && /FA-R3-1/.test(d.summary), d);
    await act.rejectProposalAction(d.id);
  });

  await group("HIDEWEB-21", "ก3 ค่าธรรมเนียม: ฝั่งจ่ายนับรวม (เงินออกจริง) · ฝั่งรับไม่บวก", async () => {
    const x = await acct();
    const { T, SYS, ctx, today, bank } = x;
    const amt = (op: string, input: Any, params: Any = {}) => x.fence.postingAmountOf(op, input, params, T, SYS);
    const b1 = await x.bill(1_000_000);
    const row = { paidAt: today, amountSatang: 970_000, whtAmountSatang: 30_000, financeAccountId: bank, feeSatang: 250_000 };
    const pay = await amt("payments.record", { documentId: b1, rows: [row] });
    const iv = await x.acc.createDocument({ ...ctx, docType: "INVOICE", contactId: x.shop.cust.id, vatMode: "NONE", lines: [{ description: "ค่าเรียน", qty: 1, unitPrice: 1_000_000, vatRateBp: 0 }] });
    const ii = await x.acc.issueDocument(T, SYS, iv.id); if (!ii.ok) throw new Error(ii.reason);
    const recv = await amt("payments.record", { documentId: iv.id, rows: [row] });
    chk("HIDEWEB-21.1", "จ่ายบิล 9,700 + หัก ณ ที่จ่าย 300 + ค่าธรรมเนียม 2,500 = 12,500.00 · รับเงินใบเดียวกัน = 10,000.00", pay?.satang === 1_250_000 && recv?.satang === 1_000_000, { pay, recv });
    const fxBill = await x.usd(1_000_000, "34", "EXPENSE"), fxInv = await x.usd(1_000_000);
    const fx = (rate: string) => [{ paidAt: today, amountSatang: 100, financeAccountId: bank, feeSatang: 250_000, fx: { fcAmount: 1_000_000, rate } }];
    const got = [await amt("payments.record", { documentId: fxBill, rows: fx("35") }), await amt("payments.record", { documentId: fxBill, rows: fx("30") }), await amt("payments.record", { documentId: fxInv, rows: fx("35") })].map((g) => g?.satang);
    chk("HIDEWEB-21.2", "สกุลต่างประเทศ + ค่าธรรมเนียม: จ่าย 350,000 (หรือหนี้ 340,000) + 2,500 · รับไม่บวก", JSON.stringify(got) === JSON.stringify([35_250_000, 34_250_000, 35_000_000]), got);
    const kids = [await x.bill(700_000), await x.bill(800_000)];
    const grp: Any = await (await imp("@/lib/modules/account/group")).createGroupDoc(T, SYS, { docType: "COMBINED_PAYMENT", contactId: x.shop.vJur.id, issueDate: new Date(), dueDate: null, note: null, childIds: kids });
    if (!grp.ok) throw new Error(grp.reason);
    const g = await amt("payments.record-group", { groupId: grp.id, paidAt: today, financeAccountId: bank, tieOffSatang: 1_500_000, feeSatang: 60_000 });
    chk("HIDEWEB-21.3", "จ่ายแบบกลุ่ม 15,000 + ค่าธรรมเนียม 600 = 15,600.00", g?.satang === 1_560_000, g);
    const args = { documentId: b1, paidAt: today, amountSatang: 970_000, whtAmountSatang: 30_000, whtRateBp: 300, feeSatang: 250_000, financeAccountId: bank };
    await x.limits({ MANAGER: 1_100_000 });
    const asked = await x.asPerson("account_record_payment", args);
    await x.limits({});
    const before = await P.accountJournalLine.aggregate({ where: { ...ctx, accountId: x.shop.bank.ledgerAccountId }, _sum: { credit: true } });
    const c = await x.card("account_record_payment", args);
    const ok = await x.confirm(c.id);
    const after = await P.accountJournalLine.aggregate({ where: { ...ctx, accountId: x.shop.bank.ledgerAccountId }, _sum: { credit: true } });
    chk("HIDEWEB-21.4", "วงเงิน 11,000 จ่ายรวม 12,500 = เสนอไม่ได้ · การ์ดแยกเงิน/หัก/ค่าธรรมเนียม · เงินออกจากธนาคารจริง = เงิน + ค่าธรรมเนียม", asked.mode === "error" && /เกินวงเงิน/.test(asked.error) && c.fence?.amountSatang === 1_250_000 && c.summary.includes(baht2(1_250_000)) && c.summary.includes(baht2(250_000)) && ok.ok === true && (after._sum.credit ?? 0) - (before._sum.credit ?? 0) === 1_220_000, { asked, c, ok, before, after });
  });

  // ร้าน CRM/สมาชิกของข้อ 22 และ 24: พนักงานขาย 2 ทีม (มองไม่เห็นของกัน)
  let W2: Any = null;
  const cms = async (): Promise<Any> => {
    if (W2) return W2;
    const V = await mkShop("w", ["MEMBER"]);
    const t = V.tid, ms = V.sys.MEMBER!;
    const ow = await mkUser("owner-w", [{ tid: t, role: "OWNER" }]);
    const crmPerm = { "crm.contact.read": true, "crm.contact.update": true, "crm.deal.read": true, "crm.activity.read": true, "crm.activity.create": true, "crm.record.read": true, "crm.sequence.manage": true, "ai.chat.send": true };
    const [s1, s2] = [await mkUser("sale-w1", [{ tid: t, role: "STAFF", permissions: crmPerm }]), await mkUser("sale-w2", [{ tid: t, role: "STAFF", permissions: crmPerm }])];
    const crmId = (await P.appSystem.create({ data: { tenantId: t, type: "CRM", name: "CRM", settings: { crm: { uiVersion: 2, bridgesEnabled: true } } } })).id as string;
    const c = { tenantId: t, systemId: crmId };
    const pipe = await P.crmPipeline.create({ data: { ...c, name: "ขาย", isDefault: true, stages: { create: [{ ...c, name: "เริ่มคุย", kind: "OPEN", probability: 10 }] } }, include: { stages: true } });
    const mk = async (name: string, owner: string) => { const pt = await P.party.create({ data: { tenantId: t, name, kind: "PERSON" } }); const k = await P.crmContact.create({ data: { ...c, name, firstName: name, partyId: pt.id, ownerUserId: owner } }); const d = await P.crmDeal.create({ data: { ...c, pipelineId: pipe.id, stageId: pipe.stages[0].id, contactId: k.id, title: `ดีล ${name}`, valueSatang: 100, kind: "OPEN", ownerUserId: owner, collaboratorUserIds: [] } }); const a = await P.crmActivity.create({ data: { ...c, contactId: k.id, dealId: d.id, title: `โทรหา ${name}`, ownerUserId: owner } }); return { k: k.id as string, d: d.id as string, a: a.id as string }; };
    const mine = await mk("คุณเอก", s1), theirs = await mk("คุณโท", s2);
    const seq = await P.crmSequence.create({ data: { ...c, name: "ลำดับติดตามลูกค้า" } });
    const enr = await P.crmSequenceEnrollment.create({ data: { tenantId: t, sequenceId: seq.id, contactId: mine.k, enrolledBy: "USER", sequenceVersion: 1 } });
    const enr2 = await P.crmSequenceEnrollment.create({ data: { tenantId: t, sequenceId: seq.id, contactId: theirs.k, enrolledBy: "USER", sequenceVersion: 1 } });
    const comm = await P.crmCommission.create({ data: { ...c, dealId: mine.d, ruleId: `r-${TAG}`, userId: s1, amountSatang: 98_700, basisSatang: 987_000, basis: "WON", periodKey: "2027-01" } });
    const obj = await P.customObject.create({ data: { ...c, key: "cars", label: "รถ", labelPlural: "รถ", titleFieldKey: "title" } });
    const recd = await P.customRecord.create({ data: { ...c, objectId: obj.id, parentType: "NONE", title: "ทะเบียน กข-1234", ownerUserId: ow } });
    const cust = await P.customer.create({ data: { tenantId: t, memberSystemId: ms, name: "สมาชิกตัวจริง" } });
    const m = { tenantId: t, systemId: ms };
    const seg = await P.memberSegment.create({ data: { ...m, name: "กลุ่มลูกค้าประจำ", definition: {} } });
    const segP = await P.memberSegment.create({ data: { ...m, name: "กลุ่มส่วนตัวของคนอื่น", definition: {}, scope: "PRIVATE", ownerUserId: s2 } });
    // แคมเปญจริงเก็บใต้ระบบ MARKETING ของร้าน และชี้ระบบสมาชิกด้วย memberSystemId (ตั้งแต่ก้อนสมาชิกรอบสิบห้า ตัวโหลดแคมเปญแยกตามระบบสมาชิก — แถวที่ systemId เป็นระบบสมาชิกเองจะ "ไม่พบแคมเปญนี้")
    const mkId = (await P.appSystem.create({ data: { tenantId: t, type: "MARKETING", name: "การตลาด" } })).id as string;
    const camp = await P.mktCampaign.create({ data: { tenantId: t, systemId: mkId, memberSystemId: ms, name: "แคมเปญปีใหม่" } });
    const coup = await P.coupon.create({ data: { ...m, code: "NY2027", name: "คูปองปีใหม่", type: "PERCENT", percent: 10 } });
    const vou = await P.voucher.create({ data: { ...m, customerId: cust.id, code: `V-${TAG}`, kind: "FIXED", value: 10_000, config: {}, origin: "MANUAL", expiresAt: new Date(Date.now() + 86400_000), idempotencyKey: `${TAG}-v` } });
    const jour = await P.automationRule.create({ data: { tenantId: t, name: "อวยพรวันเกิด", event: "member.birthday", actionType: "NOTIFY", scope: "MEMBER_JOURNEY", memberSystemId: ms, enabled: false } });
    const rev = await P.memberReview.create({ data: { ...m, customerId: cust.id, rating: 4, body: "ดีมาก" } });
    const crmApi: Any = (await imp("@/lib/modules/crm")).crmApi, mt: Any = await imp("@/lib/modules/member/api/tools");
    const asCrm = (u: string, role = "STAFF") => (n: string, a: Any): Promise<Any> => crmApi.runCrmTool({ tenantId: t, systemId: crmId, userId: u, role, unitAccess: ["*"], permissions: role === "OWNER" ? {} : crmPerm }, n, a);
    const asMem = (u: string, role = "OWNER", permissions: Any = {}) => (n: string, a: Any): Promise<Any> => mt.runMemberTool({ tenantId: t, systemId: ms, userId: u, role, unitAccess: ["*"], permissions }, n, a);
    W2 = { t, ms, ow, s1, s2, crmId, mine, theirs, seq: seq.id, enr: enr.id, enr2: enr2.id, comm: comm.id, rec: recd.id, cust: cust.id, seg: seg.id, segP: segP.id, camp: camp.id, coup: coup.id, vou: vou.id, jour: jour.id, rev: rev.id, crmApi, mt, asCrm, asMem, crmPerm };
    return W2;
  };
  const headOf = (s: string) => s.split("\n")[0]!;

  await group("HIDEWEB-22", "ก1 การ์ดสมาชิก/CRM/บัญชี: ค้นแล้วไม่มี ≠ ไม่ได้ค้น · ชื่อเฉพาะที่คนถามมองเห็น", async () => {
    const w = await cms();
    const O = w.asCrm(w.ow, "OWNER"), M = w.asMem(w.ow);
    const cards: [string, Any, RegExp][] = [
      ["แก้กลุ่ม", await M("segment_update", { segmentId: w.seg, name: "ชื่อใหม่" }), /กลุ่มลูกค้าประจำ/],
      ["แก้แคมเปญ", await M("campaign_update", { campaignId: w.camp, name: "ชื่อใหม่" }), /แคมเปญปีใหม่/],
      ["ปิดคูปอง", await M("member_coupon_toggle", { couponId: w.coup, active: false }), /คูปองปีใหม่/],
      ["ยกเลิก voucher", await M("member_voucher_cancel", { voucherId: w.vou, reason: "ออกผิด" }), /voucher[^\n]*(100|สมาชิกตัวจริง)/i],
      ["ปิด journey", await M("journey_toggle", { journeyId: w.jour, enabled: false }), /อวยพรวันเกิด/],
      ["ซ่อนรีวิว", await M("review_hide", { reviewId: w.rev, reason: "ไม่สุภาพ" }), /4 ดาว/],
      ["ปิดกิจกรรม", await O("crm_complete_activity", { activityId: w.mine.a }), /โทรหา คุณเอก/],
      ["หยุดลำดับ", await O("crm_stop_sequence", { enrollmentId: w.enr }), /ลำดับติดตามลูกค้า/],
      ["อนุมัติคอม", await O("crm_approve_commission", { commissionId: w.comm }), /987/],
      ["แก้ระเบียน", await O("crm_update_record", { objectKey: "cars", recordId: w.rec, title: "ใหม่" }), /กข-1234/],
    ];
    const bad = cards.filter(([, r, re]) => r.mode !== "propose" || !re.test(r.summary) || /ไม่พบในร้าน|อ่านชื่อไม่ได้/.test(r.summary));
    chk("HIDEWEB-22.1", `${cards.length} การ์ดที่ {id} ไม่ใช่คนหรือดีล แสดงชื่อจริง ไม่มี "ไม่พบในร้าน"`, bad.length === 0, bad.map(([n, r]) => [n, r.error ?? r.summary]));
    const gone = "cmzzzzzzzz0000zzzzzzzzzz9";
    const [g1, g2, u1, u2] = [await M("segment_update", { segmentId: gone, name: "x" }), await O("crm_complete_activity", { activityId: gone }), await M("member_point_rule_toggle", { ruleId: gone, active: false }), await O("crm_create_task_card", { activityId: w.mine.a, boardId: gone })];
    chk("HIDEWEB-22.2", 'ค้นตารางที่ถูกแล้วไม่มี = "ไม่พบในร้าน" · ช่องที่ไม่ได้ค้น = "ระบบอ่านชื่อไม่ได้ (รหัสลงท้าย …)"', [g1, g2].every((r) => /ไม่พบในร้าน/.test(r.summary)) && [u1, u2].every((r) => /ระบบอ่านชื่อไม่ได้ \(รหัสลงท้าย zzzzz9\)/.test(r.summary) && !/ไม่พบในร้าน/.test(r.summary)), [g1, g2, u1, u2].map((r) => r.error ?? r.summary));
    // การมองเห็น: พนักงานขายเห็นของตัวเอง ไม่เห็นของอีกทีม — และแยกไม่ออกจากของที่ไม่มีจริง
    const S = w.asCrm(w.s1);
    const [a1, a2, e2] = [await S("crm_complete_activity", { activityId: w.mine.a }), await S("crm_complete_activity", { activityId: w.theirs.a }), await S("crm_stop_sequence", { enrollmentId: w.enr2 })];
    chk("HIDEWEB-22.3", "CRM: กิจกรรม/ลำดับของลูกค้าทีมอื่น = ไม่พบในร้าน (ไม่บอกชื่อ) · ของตัวเองเห็นชื่อ", /คุณเอก/.test(a1.summary ?? "") && [a2, e2].every((r) => r.mode === "propose" && /ไม่พบในร้าน/.test(r.summary) && !/คุณโท|โทรหา/.test(r.summary)), [a1, a2, e2].map((r) => r.error ?? r.summary));
    const MS = w.asMem(w.s1, "STAFF", { "member.customer.read": true, "member.promo.manage": true });
    const priv = await MS("segment_update", { segmentId: w.segP, name: "x" });
    const unitStaff = await w.mt.runMemberTool({ tenantId: w.t, systemId: w.ms, userId: w.s1, role: "STAFF", unitAccess: ["unit-of-nobody"], permissions: { "member.customer.read": true, "member.customer.update": true } }, "member_set_status", { customerId: w.cust, status: "SUSPENDED", reason: "ทดสอบ" });
    // ORACLE-EDIT (รวม B2 · R1-5 `seesTargets`): อ้างสมาชิกที่มองไม่เห็น = ปฏิเสธตั้งแต่ตอนเสนอ (เดิมเกิดใบที่ไม่มีชื่อ — คนกดไม่รู้ว่าเป็นใคร) · ครึ่งแรกคงเดิม
    chk("HIDEWEB-22.4", "สมาชิก: กลุ่มส่วนตัวของคนอื่น = การ์ดไม่บอกชื่อ · สมาชิกนอกสาขาของคนถาม = ปฏิเสธ ไม่บอกชื่อ", priv.mode === "propose" && !/กลุ่มส่วนตัว/.test(priv.summary) && unitStaff.mode === "error" && !/สมาชิกตัวจริง/.test(JSON.stringify(unitStaff)), [priv, unitStaff]);
    // ORACLE-EDIT (H2-R3b · มติเจ้าของ: เปิดสวิตช์ = เหมือนเดิม): หัวที่เก็บไว้ (การ์ด/บันทึกภายใน) มีชื่อเหมือนเดิม — ตัดเฉพาะหัวที่คืน AI ภายนอก (publicHead)
    const heads = [await M("member_set_status", { customerId: w.cust, status: "SUSPENDED", reason: "ทดสอบ" }), cards[0]![1], cards[8]![1]];
    chk("HIDEWEB-22.5", "หัวที่คืน AI ภายนอกไม่มีชื่อแถว/ยอดที่มาจากการค้นรหัส · การ์ดมี", heads.every((r) => r.mode === "propose" && typeof r.publicHead === "string" && r.publicHead.length > 5) && !/สมาชิกตัวจริง/.test(heads[0].publicHead) && /สมาชิกตัวจริง/.test(headOf(heads[0].summary)) && !/กลุ่มลูกค้าประจำ/.test(heads[1].publicHead) && !/987/.test(heads[2].publicHead) && /987/.test(headOf(heads[2].summary)), heads.map((r) => [r.publicHead, r.summary]));
    // บัญชี: ช่องที่ path คำแรกค้นได้ แต่ {id} เป็นตารางอื่น
    const x = await acct();
    const al = await P.accountBankContactAlias.create({ data: { ...x.ctx, contactId: x.shop.cust.id, alias: "นายโอนเก่ง" } });
    const st = await P.accountBankStatement.findFirst({ where: { ...x.ctx } }) ?? await P.accountBankStatement.create({ data: { ...x.ctx, financeId: x.bank, periodKey: "2026-01", source: "GENERIC", fileName: "ธนาคาร-ม.ค.csv", closingBalanceSatang: 0 } });
    const sum = (op: string, input: Any, params: Any) => x.ops.summarizeAccountOp(op, input, params, x.T, x.SYS, []) as Promise<string>;
    const [q1, q2, q3] = [await sum("reconcile.aliases.remove", {}, { id: al.id }), await sum("reconcile.auto-match", {}, { id: st.id }), await sum("audit.dismiss", { reason: "ตรวจแล้ว", findingId: gone }, {})];
    chk("HIDEWEB-22.6", "บัญชี: ชื่อผู้โอนที่จำไว้และ statement แสดงชื่อจริง · รหัสที่ไม่มีตารางให้ค้น = อ่านชื่อไม่ได้", /นายโอนเก่ง/.test(q1) && q2.includes(st.fileName) && ![q1, q2].some((s) => /ไม่พบในร้าน|อ่านชื่อไม่ได้/.test(s)) && !/ไม่พบในร้าน/.test(q3), [q1, q2, q3]);
  });

  await group("HIDEWEB-23", "ก2 + ต1 + ต2 ข้อความยาว · ตัวขึ้นบรรทัดทุกชนิด · อักขระล่องหน", async () => {
    const ct: Any = await imp("@/lib/core/card-text");
    const ms = (f: () => unknown) => { const t0 = performance.now(); f(); return performance.now() - t0; };
    // ORACLE-EDIT (H2-R3b): เทียบอัตราส่วน 200,000 ต่อ 20,000 ตัว (เชิงเส้น ≈ 10 เท่า · กำลังสอง ≈ 100 เท่า) — เกณฑ์มิลลิวินาทีคงที่แดงเองเมื่อเครื่องหนัก
    const slow: Any[] = [];
    const make: [string, (n: number) => string][] = [["ช่องว่าง", (n) => " ".repeat(n)], ["ก+ช่องว่าง+ข", (n) => `ก${" ".repeat(n)}ข`], ["แท็บ", (n) => "\t".repeat(n)], ["ขึ้นบรรทัด+ช่องว่าง", (n) => `ก\n${" ".repeat(n)}ข`], ["ขึ้นบรรทัดสลับช่องว่าง", (n) => "\n ".repeat(n / 2)], ["ก ข ค สลับบรรทัด", (n) => "กขค \u2028".repeat(n / 5)], ["บรรทัดไม่ซ้ำ", (n) => Array.from({ length: n / 10 }, (_, i) => `บรรทัด ${i}`).join("\n")]];
    for (const [n, f] of make) for (const [fn, run] of [["cardText", (v: string) => ct.cardText(v)], ["cardBody", (v: string) => ct.cardBody(v)], ["ตาข่าย", (v: string) => ct.safeCardSummary(`หัว ${v}`, { v })]] as const) {
      const best = (len: number) => Math.min(...[0, 1, 2].map(() => ms(() => run(f(len)))));
      const [small, big] = [Math.max(best(20_000), 2), best(200_000)];
      if (big / small > 40) slow.push([n, fn, small, big]);
    }
    chk("HIDEWEB-23.1", `ข้อความ 7 แบบ × 3 ฟังก์ชัน: ยาวขึ้น 10 เท่า เวลาโตไม่เกิน 40 เท่า (ไม่ใช่กำลังสอง)`, slow.length === 0, slow);
    const NL = ["\n", "\r", "\r\n", "\u2028", "\u2029", "\u0085", "\u000b", "\u000c"], HID = ["\u3164", "\u00ad", "\u180e", "\u2800", "\ufe0f", "\u200b", "\u202e", "\u2066", "\u0007", "\ufeff"];
    const badC = [...NL.filter((n) => ct.cardText(`กาแฟ  ${n} \t สาขา: ปลอม`) !== "กาแฟ ⏎ สาขา: ปลอม"), ...HID.filter((h) => ct.cardText(`ก${h}ข`) !== "กข")].map((s) => s.codePointAt(0)!.toString(16));
    chk("HIDEWEB-23.2", "ตัวขึ้นบรรทัด 8 แบบ = ' ⏎ ' · อักขระล่องหน 10 ตัวถูกตัด · ช่องว่าง/แท็บ/ช่องว่างกว้างต่อเนื่องเหลือช่องเดียว", badC.length === 0 && ct.cardText("ก  \t\u3000\u2003\u00a0 ข") === "ก ข", { badC, w: ct.cardText("ก  \t\u3000\u2003\u00a0 ข") });
    const long = ct.cardText("ย".repeat(5_000));
    chk("HIDEWEB-23.3", "ค่าที่ยาวเกินเพดานถูกตัดและบอกว่าตัด", long.length < 2_100 && /…/.test(long) && ct.cardText("ย".repeat(1_900)) === "ย".repeat(1_900), long.length);
    const badS = NL.filter((n) => ct.safeCardSummary(`รับของ กาแฟ${n}สาขา: ปลอม 3 หน่วย\nสาขา: จริง`, { sku: `กาแฟ${n}สาขา: ปลอม` }).split("\n").length !== 2 || /[\r\u2028\u2029\u0085\u000b\u000c]/.test(ct.safeCardSummary(`x${n}y`, {}))).map((s) => s.codePointAt(0)!.toString(16));
    chk("HIDEWEB-23.4", "ตาข่ายของ createProposal: ค่าที่ต่อเข้าสรุปตรง ๆ ขึ้นบรรทัดเองไม่ได้ทุกตัวขึ้นบรรทัด · บรรทัดของเซิร์ฟเวอร์คงเดิม", badS.length === 0, badS);
    const toolsMod: Any = await imp("@/lib/ai/tools");
    const conv = await P.aiConversation.create({ data: { id: `u~${owner}~${TAG}r3`, tenantId: tid, title: "x" } });
    const sku = "SKU-1\u2028สาขา: ปลอม\nต้นทุน 0 บาท";
    const r = JSON.parse(await toolsMod.runTool({ tenantId: tid, actor: { kind: "member", tenantId: tid, userId: owner, membership: { role: "OWNER", unitAccess: ["*"], permissions: {} } }, conversationId: conv.id }, "inventory_receive", { sku, qty: 3, costBaht: 5 }));
    const row = await P.aiProposal.findUnique({ where: { id: r.proposalId ?? "-" } });
    chk("HIDEWEB-23.5", "รับสินค้าเข้าคลัง: รหัสสินค้าที่มีตัวขึ้นบรรทัดไม่แตกบรรทัดบนการ์ด · ค่าที่บันทึกจริงไม่เปลี่ยน", !!row && !/[\n\u2028]/.test(row.summary) && /SKU-1 ⏎ สาขา: ปลอม ⏎ ต้นทุน 0 บาท/.test(row.summary) && row.payload.sku === sku, { r, row });
  });

  await group("HIDEWEB-24", "ก4 แก้ก่อนอนุมัติของงาน CRM/สมาชิก/บอร์ดงาน: บรรทัดค่าไม่ค้างค่าเดิม", async () => {
    const w = await cms();
    const props: Any = await imp("@/lib/ai/proposals"), teach: Any = await imp("@/lib/ai/secretary/teach"), mkActor: Any = (await imp("@/lib/ai/actor")).aiMemberActor;
    const om = { role: "OWNER", unitAccess: ["*"], permissions: {} };
    const conv = (await P.aiConversation.create({ data: { id: `u~${w.ow}~${TAG}r24`, tenantId: w.t, title: "x" } })).id as string;
    await P.aiRoom.create({ data: { tenantId: w.t, conversationId: conv, startedById: w.ow, title: "ห้องของเจ้าของ" } }); // งาน CRM แก้ก่อนอนุมัติได้เฉพาะในห้องงาน (ทางทั่วไป)
    const ctx = { tenantId: w.t, actor: mkActor(w.t, w.ow, om) };
    const put = async (r: Any, c = conv): Promise<string> => { if (r.mode !== "propose") throw new Error(JSON.stringify(r)); return (await props.createProposal({ tenantId: w.t }, { conversationId: c, kind: r.kind, summary: r.summary, payload: r.payload })).id; };
    const sumOf = async (id: string) => (await P.aiProposal.findUnique({ where: { id } })).summary as string;
    const strip = (s: string) => s.replace(/ \(แก้แล้ว: [\s\S]*$/, "");
    const O = w.asCrm(w.ow, "OWNER"), M = w.asMem(w.ow);
    const crmA = { contactId: w.mine.k, phone: "0811111111", email: "old@qc.invalid" };
    const id1 = await put(await O("crm_update_contact", crmA));
    const s0 = await sumOf(id1);
    const e1 = await teach.editProposal(ctx, id1, { phone: "0822222222" });
    const s1 = await sumOf(id1);
    const fresh = await O("crm_update_contact", { ...crmA, phone: "0822222222" });
    chk("HIDEWEB-24.1", "CRM: แก้เบอร์ ⇒ บรรทัดโทรศัพท์เป็นค่าใหม่ ไม่เหลือค่าเดิม · เหมือนเสนอใหม่ด้วยค่านั้น", e1.ok === true && /โทรศัพท์: 0822222222/.test(s1) && !/0811111111/.test(s1) && strip(s1) === strip(fresh.summary), { e1, s1, fresh: fresh.summary });
    const e2 = await teach.editProposal(ctx, id1, { phone: "0811111111" });
    chk("HIDEWEB-24.2", "CRM: แก้กลับ ⇒ การ์ดเหมือนเดิมทุกตัวอักษร", e2.ok === true && (await sumOf(id1)) === s0, { s0, s2: await sumOf(id1) });
    const upM = (phone: string) => M("member_update", { customerId: w.cust, fields: { phone, email: "m-old@qc.invalid" } });
    const id2 = await put(await upM("0833333333"));
    const e3 = await teach.editProposal(ctx, id2, { fields: { phone: "0844444444", email: "m-old@qc.invalid" } });
    const s3 = await sumOf(id2);
    chk("HIDEWEB-24.3", "สมาชิก: แก้เบอร์ในช่องซ้อน ⇒ เหลือเฉพาะค่าใหม่", e3.ok === true && /0844444444/.test(s3) && !/0833333333/.test(s3) && strip(s3) === strip((await upM("0844444444")).summary), { e3, s3 });
    // เจ้าของแก้ใบในห้องของพนักงาน: ชื่อแถวที่พนักงานมองไม่เห็นต้องไม่โผล่บนการ์ดของเขา
    const convS = (await P.aiConversation.create({ data: { id: `u~${w.s1}~${TAG}r24s`, tenantId: w.t, title: "x" } })).id as string;
    await P.aiRoom.create({ data: { tenantId: w.t, conversationId: convS, startedById: w.s1, title: "ห้องของพนักงาน" } });
    const id4 = await put(await w.asCrm(w.s1)("crm_complete_activity", { activityId: w.theirs.a, outcome: "เดิม" }), convS);
    const e4 = await teach.editProposal(ctx, id4, { outcome: "ใหม่" });
    const s4 = await sumOf(id4);
    chk("HIDEWEB-24.4", "เจ้าของแก้ใบของพนักงาน: ไม่เผยชื่อแถวที่พนักงานมองไม่เห็น", !/คุณโท|โทรหา/.test(s4) && e4.ok === true && /ใหม่/.test(s4), { e4, s4 });
    // บอร์ดงาน (หัวบรรทัดเดียว)
    const kbT: Any = await imp("@/lib/ai/kanban-ops");
    const bd = await P.kanbanBoard.create({ data: { tenantId: tid, systemId: A.sys.KANBAN, name: "บอร์ด R3" } });
    const co = await P.kanbanColumn.create({ data: { tenantId: tid, systemId: A.sys.KANBAN, boardId: bd.id, name: "รอทำ" } });
    const kc = await kbT.runKanbanTool(tid, "kanban_create_card", { title: "งานเดิม", description: "รายละเอียดเดิม", boardId: bd.id, columnId: co.id });
    const convK = (await P.aiConversation.create({ data: { id: `u~${owner}~${TAG}r24k`, tenantId: tid, title: "x" } })).id as string;
    const id5 = (await props.createProposal({ tenantId: tid }, { conversationId: convK, kind: kc.kind, summary: kc.summary, payload: kc.payload })).id as string;
    const e5 = await teach.editProposal({ tenantId: tid, actor: mkActor(tid, owner, om) }, id5, { description: "รายละเอียดใหม่" });
    const s5 = await sumOf(id5);
    chk("HIDEWEB-24.5", "บอร์ดงาน: แก้รายละเอียด ⇒ หัวการ์ดเป็นค่าใหม่", e5.ok === true && /รายละเอียดใหม่/.test(strip(s5)) && !/รายละเอียดเดิม/.test(s5), { e5, s5 });
  });

  await group("HIDEWEB-25", "ต3 คีย์/งานของสมุด ก. ไม่ได้ข้อมูลของสมุด ข.", async () => {
    const x = await acct();
    const b2 = (await (await imp("@/lib/modules/system/service")).createSystem(x.T, "ACCOUNT", "สมุด ข")).id as string;
    try {
      const c2 = { tenantId: x.T, systemId: b2 };
      await (await imp("@/lib/modules/account/gl")).ensureAccounting(c2);
      const k2 = await P.accountContact.create({ data: { ...c2, kind: "CUSTOMER", name: "ลูกค้าลับของสมุด ข" } });
      const d2 = await P.accountDocument.create({ data: { ...c2, docType: "INVOICE", docNo: "IV-SECRET-B", status: "AWAITING_PAYMENT", direction: "OUT", issueDate: new Date(), contactId: k2.id, subTotal: 8_880_000, grandTotal: 8_880_000 } });
      const p2 = await P.accountDocumentPayment.create({ data: { ...c2, documentId: d2.id, paidAt: new Date(), channel: "TRANSFER", amount: 8_880_000 } });
      const q2 = await P.accountCheque.create({ data: { ...c2, direction: "IN", chequeNo: "CHQ-SECRET-B", bankName: "ธนาคารลับ", chequeDate: new Date(), amount: 8_880_000, status: "ON_HAND" } });
      const SECRET = /SECRET-B|ลูกค้าลับ|ธนาคารลับ|88,800/;
      const outs: Any[] = [];
      for (const [n, a] of [["account_void_payment", { paymentId: p2.id, documentId: d2.id, reason: "ทดสอบข้ามสมุด" }], ["account_deposit_cheque", { chequeId: q2.id }], ["account_issue_document", { documentId: d2.id }], ["account_update_contact", { contactId: k2.id, phone: "0800000000" }]] as [string, Any][]) {
        rl.resetRateLimit(`apiv1:${x.k.id}`);
        const res: Response = await mcpRoute.POST(new Request("http://qc.invalid/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${x.k.rawKey}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method: "tools/call", params: { name: n, arguments: a } }) }));
        const j: Any = await res.json();
        const pid = j?.result?.structuredContent?.proposalId;
        outs.push([n, JSON.stringify(j).slice(0, 600), pid ? (await P.aiProposal.findUnique({ where: { id: pid } })).summary : ""]);
      }
      chk("HIDEWEB-25.1", "คีย์ที่ผูกสมุด ก. ส่งรหัสของสมุด ข. 4 งาน: คำตอบและการ์ดไม่มีเลขเอกสาร ผู้ติดต่อ ธนาคาร หรือยอดของสมุด ข.", outs.length === 4 && outs.every(([, j, s]) => !SECRET.test(j) && !SECRET.test(s)), outs);
      // ORACLE-EDIT (H2-R3b): หัวของการ์ดกลับมามีเลขเอกสาร/ชื่อ (บันทึกภายในอ่านจากหัวนี้) — ข้อความที่คืน AI ภายนอกตรวจในข้อ 28
      const bill = await x.bill(123_400);
      const v = await x.card("account_void_document", { documentId: bill, reason: "ออกผิดใบ" });
      const no = (await P.accountDocument.findUnique({ where: { id: bill } })).docNo;
      chk("HIDEWEB-25.2", "ของสมุดตัวเอง: หัวการ์ดบอกเลขเอกสาร ผู้ติดต่อ และยอด", [no, "รับเหมา", baht2(123_400)].every((q) => headOf(v.db.summary).includes(q)), v.db.summary);
    } finally {
      await P.appSystem.update({ where: { id: b2 }, data: { active: false } }).catch(() => null);
    }
  });
  await group("HIDEWEB-26", "MCP: ผลของเครื่องมือที่เป็นรายการต้องไม่กลายเป็น structuredContent ว่าง (พบจากไคลเอนต์จริง)", async () => {
    const S: Any = await imp("@/lib/api-keys/scopes");
    const kk = await mkKey2("คีย์บอร์ด R3", { scopes: [...S.KANBAN_SCOPE_KEYS], systemId: A.sys.KANBAN });
    for (const n of ["บอร์ด 26 ก", "บอร์ด 26 ข"]) await P.kanbanBoard.create({ data: { tenantId: tid, systemId: A.sys.KANBAN, name: n } });
    const call = async (bearer: string, name: string, a: Any = {}): Promise<Any> => { rl.resetRateLimit(`apiv1:${kk.id}`); rl.resetRateLimit(`apiv1:${key.id}`); const r: Response = await mcpRoute.POST(new Request("http://qc.invalid/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method: "tools/call", params: { name, arguments: a } }) })); return (await r.json() as Any).result; };
    const gO = await mkGrant(owner, "Claude R3");
    const got: Any[] = [];
    for (const [sw, set] of [["ปิด", OFF], ["เปิด", ON]] as const) for (const [who, b] of [["คีย์", kk.rawKey], ["คน", gO.token]] as const) { set(); got.push([sw, who, await call(b, "kanban_list_boards")]); }
    OFF();
    const bad = got.filter(([, , r]) => { const t = JSON.parse(r?.content?.[0]?.text ?? "null"); return !Array.isArray(t) || t.length < 2 || JSON.stringify(r.structuredContent?.items) !== JSON.stringify(t) || Object.keys(r.structuredContent).length !== 1; });
    chk("HIDEWEB-26.1", "kanban_list_boards (ทางคีย์/ทางคน × สวิตช์ปิด/เปิด): structuredContent.items = รายการใน text ครบทุกแถว", bad.length === 0, bad.map(([a0, b0, r]) => [a0, b0, r?.structuredContent, String(r?.content?.[0]?.text).slice(0, 160)]));
    const srv: Any = await imp("@/lib/mcp/server");
    const f = srv.structuredOf ?? (() => "ไม่มีฟังก์ชัน");
    chk("HIDEWEB-26.2", "object เดิมไม่เปลี่ยนรูป · ผลที่ไม่ใช่ object/array หรืออ่านไม่ได้ = ไม่ส่ง structuredContent (ไม่ใช่ {})", JSON.stringify(f('{"a":1,"b":[2]}')) === '{"a":1,"b":[2]}' && JSON.stringify(f("[]")) === '{"items":[]}' && ['"x"', "5", "null", "ข้อความธรรมดา", ""].every((x) => f(x) === undefined), ['{"a":1}', "[]", '"x"', "null", "ข้อความ"].map((x) => f(x)));
  });

  await group("HIDEWEB-27", "การ์ดสร้างเอกสารต้องตรงกับ VAT ที่ตัวลงมือใช้จริง", async () => {
    const x = await acct();
    const doc = async (c: Any) => { const ok = await x.confirm(c.id); const d = await P.accountDocument.findFirst({ where: { ...x.ctx, docType: "QUOTATION" }, orderBy: { createdAt: "desc" } }); return { ok: ok.ok, note: ok.note, vatMode: d?.vatMode, vat: d?.vatAmount, total: d?.grandTotal }; };
    const args = (extra: Any = {}) => ({ type: "QUOTATION", contactId: x.shop.cust.id, lines: [{ description: "ทริปดำน้ำ", qty: 2, unitPriceSatang: 150_000 }], ...extra });
    const c1 = await x.card("account_create_document", args({ vatMode: "NONE" }));
    const d1 = await doc(c1);
    chk("HIDEWEB-27.1", "ไม่มี VAT: บรรทัดรายการไม่แสดงอัตรา VAT · ยอดบนการ์ด = ยอดเอกสารจริง (ไม่มี VAT)", /วิธีคิด VAT: ไม่มี VAT/.test(c1.summary) && !/อัตรา VAT|7%/.test(c1.summary) && c1.summary.includes(baht2(300_000)) && d1.ok && d1.vat === 0 && d1.total === 300_000, { s: c1.summary, d1 });
    const c2 = await x.card("account_create_document", args({ vatMode: "EXCLUDE" }));
    const d2 = await doc(c2);
    chk("HIDEWEB-27.2", "แยก VAT: ยังแสดงอัตรา 7% · ยอดรวม VAT = เอกสารจริง", /อัตรา VAT 7%/.test(c2.summary) && c2.summary.includes(baht2(321_000)) && d2.ok && d2.total === 321_000, { s: c2.summary, d2 });
    await P.accountSettings.updateMany({ where: { ...x.ctx }, data: { vatRegistered: false } });
    try {
      const c3 = await x.card("account_create_document", args({ vatMode: "EXCLUDE", lines: [{ description: "ทริปดำน้ำ", qty: 2, unitPriceSatang: 150_000, vatRateBp: 700 }] }));
      const d3 = await doc(c3);
      chk("HIDEWEB-27.3", "สมุดไม่จด VAT แต่ AI ส่ง 7% มา: ตัวลงมือไม่คิด VAT ⇒ การ์ดบอกไม่มี VAT และยอดไม่รวม VAT", /ไม่มี VAT/.test(c3.summary) && !/อัตรา VAT 7%/.test(c3.summary) && c3.summary.includes(baht2(300_000)) && !c3.summary.includes(baht2(321_000)) && c3.fence?.amountSatang === 300_000 && d3.ok && d3.vat === 0 && d3.total === 300_000, { s: c3.summary, f: c3.fence, d3 });
    } finally {
      await P.accountSettings.updateMany({ where: { ...x.ctx }, data: { vatRegistered: true } });
    }
  });
  await group("HIDEWEB-28", "H2-R3b: บันทึกภายในแยกใบออก · AI ภายนอกไม่ได้ชื่อจากการค้นรหัส · ยอดของการรับข้อเสนอ statement · VAT เอกสารประจำ", async () => {
    const x = await acct();
    const { T, SYS, ctx, today, bank } = x;
    const mcpText = async (bearer: string, name: string, a: Any): Promise<{ id: string; head: string; raw: string }> => { rl.resetRateLimit(`apiv1:${x.k.id}`); const r: Response = await mcpRoute.POST(new Request("http://qc.invalid/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method: "tools/call", params: { name, arguments: a } }) })); const j: Any = await r.json(); const sc = j?.result?.structuredContent ?? {}; return { id: sc.proposalId, head: String(sc.summary ?? ""), raw: JSON.stringify(j) }; };
    const toolsMod: Any = await imp("@/lib/ai/tools");
    const oc = await P.aiConversation.create({ data: { id: `u~${x.shop.owner.id}~${TAG}r28`, tenantId: T, title: "x" } });
    const inApp = async (name: string, a: Any) => JSON.parse(await toolsMod.runTool({ tenantId: T, actor: { kind: "member", tenantId: T, userId: x.shop.owner.id, membership: { role: "OWNER", unitAccess: ["*"], permissions: {} } }, conversationId: oc.id }, name, a));
    const got: Any[] = [];
    for (const [sw, set] of [["ปิด", OFF], ["เปิด", ON]] as const) {
      set();
      const bill = await x.bill(222_200);
      const no = (await P.accountDocument.findUnique({ where: { id: bill } })).docNo as string;
      const m = await mcpText(x.k.rawKey, "account_void_document", { documentId: bill, reason: "ออกผิดใบ" });
      const ok = await x.confirm(m.id);
      const logRow = await P.aiActionLog.findFirst({ where: { tenantId: T, proposalId: m.id } });
      const bill2 = await x.bill(222_300);
      const no2 = (await P.accountDocument.findUnique({ where: { id: bill2 } })).docNo as string;
      const mine = await inApp("account_void_document", { documentId: bill2, reason: "ออกผิดใบ" });
      got.push({ sw, no, ok: ok.ok, log: logRow?.summary ?? null, head: m.head, raw: /บันทึกค่าใช้จ่าย EX-/.test(m.raw) || m.raw.includes(no) || /รับเหมา/.test(m.raw), mine: mine.summary, no2 });
    }
    OFF();
    chk("HIDEWEB-28.1", "ยกเลิกเอกสารผ่าน AI ภายนอก (สวิตช์ปิด/เปิด): บันทึกการกระทำมีเลขเอกสาร", got.every((g) => g.ok && String(g.log).includes(g.no)), got);
    chk("HIDEWEB-28.2", "ข้อความที่คืน AI ภายนอกไม่มีเลขเอกสาร/ผู้ติดต่อ แต่ยังบอกชื่องานและยอด", got.every((g) => !g.raw && /ยกเลิกเอกสาร/.test(g.head) && g.head.includes(baht2(222_200))), got);
    chk("HIDEWEB-28.3", "ผู้ช่วยในแชทของเรา: หัวที่คืนโมเดลมีเลขเอกสารและผู้ติดต่อเหมือนเดิม", got.every((g) => new RegExp(`บันทึกค่าใช้จ่าย EX-[^ ]*${g.no2.slice(-2)} `).test(g.mine) && /รับเหมา/.test(g.mine)), got.map((g) => g.mine)); // เลขกลางถูกปิดโดยตัวปิดเบอร์ของทางโมเดลเหมือนเดิม
    const w = await cms();
    const kM = await mkKey2("คีย์สมาชิก 28", { scopes: [...(await imp("@/lib/api-keys/scopes")).MEMBER_SCOPE_KEYS], systemId: w.ms }, w.t);
    rl.resetRateLimit(`apiv1:${kM.id}`);
    const mm = await mcpText(kM.rawKey, "member_set_status", { customerId: w.cust, status: "SUSPENDED", reason: "ทดสอบ" });
    const mRow = await P.aiProposal.findUnique({ where: { id: mm.id ?? "-" } });
    as(w.ow, w.t);
    const mOk = await act.confirmProposalAction(mm.id, { confirm2x: true });
    const mLog = await P.aiActionLog.findFirst({ where: { tenantId: w.t, proposalId: mm.id } });
    chk("HIDEWEB-28.4", "สมาชิก: AI ภายนอกไม่ได้ชื่อ · การ์ดและบันทึกการกระทำมีชื่อ", !!mRow && !/สมาชิกตัวจริง/.test(mm.raw) && /สมาชิกตัวจริง/.test(mRow.summary) && mOk.ok && /สมาชิกตัวจริง/.test(mLog?.summary ?? ""), { mm, mOk, log: mLog?.summary });
    // ก-1 รับข้อเสนอของแถว statement แล้วตัวจับคู่ลงเงินแถวอื่นต่อ
    const inv = async (satang: number) => { const d = await x.acc.createDocument({ ...ctx, docType: "INVOICE", contactId: x.shop.cust.id, vatMode: "NONE", lines: [{ description: "ทริป", qty: 1, unitPrice: satang, vatRateBp: 0 }] }); const i = await x.acc.issueDocument(T, SYS, d.id); if (!i.ok) throw new Error(i.reason); return { id: d.id as string, no: (await P.accountDocument.findUnique({ where: { id: d.id } })).docNo as string }; };
    const [d1, d2] = [await inv(111_100), await inv(9_999_900)];
    const fin2 = (await x.fin.createFinanceAccount({ ...ctx, type: "BANK", name: "ออมทรัพย์ 28", bankName: "ไทยพาณิชย์" })).id as string;
    await P.accountPaymentRequest.create({ data: { ...ctx, documentId: d2.id, financeId: fin2, token: `${TAG}-r28req`, amountSatang: 9_999_900, method: "PROMPTPAY_STATIC", expiresAt: new Date(Date.now() + 86400_000) } });
    const st = await P.accountBankStatement.create({ data: { ...ctx, financeId: fin2, periodKey: today.slice(0, 7), source: "GENERIC", fileName: "r28.csv", closingBalanceSatang: 0 } });
    const ln = (seq: number, description: string, amountSatang: number, extra: Any = {}) => P.accountBankStatementLine.create({ data: { ...ctx, statementId: st.id, financeId: fin2, seq, txDate: new Date(), description, amountSatang, fingerprint: `${TAG}-r28-${seq}`, ...extra } });
    const l1 = await ln(1, "โอนเข้า", 111_100, { suggestedKind: "DOCUMENT", suggestedDocumentId: d1.id, suggestedConfidence: 90 });
    await ln(2, `โอนค่า ${d2.no}`, 9_999_900);
    const fee = await ln(3, "ค่าธรรมเนียม", -2_000, { suggestedKind: "FEE", suggestedConfidence: 80 });
    const amt = (id: string) => x.fence.postingAmountOf("reconcile.accept-proposal", {}, { id }, T, SYS);
    const [a1, aFee] = [await amt(l1.id), await amt(fee.id)];
    await x.limits({ MANAGER: 1_000_000 });
    const tn = (x.ops.accountToolInfos() as Any[]).find((i) => i.opId === "reconcile.accept-proposal");
    const lineArg = tn.parameters.required[0] as string;
    const asked = await x.asPerson(tn.name, { [lineArg]: l1.id });
    await x.limits({});
    const c = await x.card(tn.name, { [lineArg]: l1.id });
    const done = await x.confirm(c.id);
    const paid = (await P.accountDocumentPayment.aggregate({ where: { documentId: { in: [d1.id, d2.id] }, voidedAt: null }, _sum: { amount: true } }))._sum.amount;
    chk("HIDEWEB-28.5", "รับข้อเสนอแถว 1,111 ที่ทำให้ระบบลงรับ 99,999 ของแถวอื่นต่อ: ยอด = ผลรวม = เงินที่ลงจริง · วงเงิน 10,000 เสนอไม่ได้ · แถวค่าธรรมเนียมนับแค่ตัวเอง", a1?.satang === 10_111_000 && aFee?.satang === 2_000 && asked.mode === "error" && /เกินวงเงิน/.test(asked.error) && c.fence?.amountSatang === 10_111_000 && done.ok === true && paid === 10_111_000, { a1, aFee, asked, c: c.summary, done, paid });
    // ต-3 เอกสารประจำ
    const tpl = (priceMode: string) => ({ name: "ค่าเช่า", docType: "INVOICE", contactId: x.shop.cust.id, frequency: "MONTHLY", dayOfMonth: 1, startDate: today, leadDays: 0, active: true, autoApprove: true, template: { priceMode, lines: [{ name: "ค่าเช่าเรือ", qty: 1, unitPriceSatang: 1_000_000, vatRateBp: 700 }] } });
    const [n1, n2] = [await x.card("account_create_recurring", tpl("NO_VAT")), await x.card("account_create_recurring", tpl("EXCL_VAT"))];
    chk("HIDEWEB-28.6", "เอกสารประจำแบบไม่มี VAT: การ์ดไม่แสดงอัตรา 7% และยอดไม่รวม VAT · แบบก่อน VAT ยังแสดง", /ไม่มี VAT/.test(n1.summary) && !/7%/.test(n1.summary) && n1.fence?.amountSatang === 1_000_000 && /7%/.test(n2.summary) && n2.fence?.amountSatang === 1_070_000, [n1.summary, n2.summary]);
  });
  await group("HIDEWEB-29", "H2-R3c: การเชื่อมที่ไม่ได้ติ๊กเงินเดือน เสนองานกับใบเงินเดือน — ข้อความที่คืนไม่มียอด (การ์ดในแอปเต็มเหมือนเดิม)", async () => {
    const x = await acct();
    const { T, SYS, ctx, today } = x;
    const { SKILLS }: Any = await imp("@/lib/ai/skills");
    const { HR_CONSENT_MARK }: Any = await imp("@/lib/modules/hr/api/consent");
    const { PAYROLL_MASK_LABEL: LABEL }: Any = await imp("@/lib/modules/account/payroll-mask");
    const NAMES = ["account_reverse_journal", (x.ops.accountToolInfos() as Any[]).find((i) => i.opId === "reconcile.accept-proposal").name as string];
    const book = [...new Set((SKILLS as Any[]).filter((k) => NAMES.some((n) => k.tools.includes(n))).map((k) => k.id as string))];
    const link = async (clientName: string, skills: string[]) => {
      const g = await P.mcpOAuthGrant.create({ data: { tenantId: T, userId: x.shop.owner.id, clientId: `${TAG}-${clientName}`, clientName, redirectHost: "qc.invalid", scope: "leka:read leka:propose", resource: ocfg.mcpResource(origin.origin), skills } });
      return (await otok.issueTokens(prisma, { grantId: g.id, tenantId: T, clientId: g.clientId, scope: g.scope, resource: g.resource, grantCreatedAt: g.createdAt })).access_token as string;
    };
    const [noPay, withPay] = [await link("ไม่ติ๊กเงินเดือน", book), await link("ติ๊กเงินเดือน", [...book, HR_CONSENT_MARK, "hr_payroll"])];
    const call = async (bearer: string, name: string, a: Any) => { const r: Response = await mcpRoute.POST(new Request("http://qc.invalid/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method: "tools/call", params: { name, arguments: a } }) })); const j: Any = await r.json(); const sc = j?.result?.structuredContent ?? {}; return { id: sc.proposalId as string | undefined, head: String(sc.summary ?? ""), raw: JSON.stringify(j), card: String((sc.proposalId ? await P.aiProposal.findUnique({ where: { id: sc.proposalId } }) : null)?.summary ?? "") }; };
    const AMT = 4_500_000;
    const [dr, cr] = await P.accountLedger.findMany({ where: { ...ctx }, take: 2, orderBy: { code: "asc" } });
    let no = 0;
    const entry = async (memo: string, refType: string | null) => (await P.accountJournalEntry.create({ data: { ...ctx, docNo: `PV-${today.slice(0, 7)}-29${String(++no).padStart(2, "0")}`, book: "PAYMENTS", journal: "PAYMENT", date: new Date(), periodKey: today.slice(0, 7), source: "AUTO", memo, refType, ...(refType ? { refId: `${TAG}-run` } : {}), lines: { create: [{ ...ctx, accountId: dr.id, debit: AMT, note: memo }, { ...ctx, accountId: cr.id, credit: AMT, note: memo }] } } })).id as string;
    const info = (n: string) => (x.ops.accountToolInfos() as Any[]).find((i) => i.name === n).parameters.required[0] as string;
    const rev = (id: string) => ({ [info(NAMES[0]!)]: id, reason: "ลงผิดใบ" });
    const leaks = (t: string) => t.includes(baht2(AMT)) || t.includes(String(AMT)) || /เงินเดือน\s*งวด/.test(t);
    const got: Any[] = [];
    for (const [sw, set] of [["ปิด", OFF], ["เปิด", ON]] as const) {
      set();
      const [p1, p2, rent] = [await entry("จ่ายเงินเดือนงวด 2026-12", "hr-payroll"), await entry("จ่ายเงินเดือนงวด 2026-12", "hr-payroll"), await entry("ค่าเช่าร้าน", null)];
      got.push({ sw, hid: await call(noPay, NAMES[0]!, rev(p1)), open: await call(withPay, NAMES[0]!, rev(p2)), rent: await call(noPay, NAMES[0]!, rev(rent)) });
    }
    OFF();
    chk("HIDEWEB-29.1", "ไม่ติ๊กเงินเดือน + กลับรายการใบเงินเดือน: ข้อเสนอเกิด การ์ดมียอด แต่คำตอบมีแค่ป้ายจำกัดสิทธิ์", got.every((g) => !!g.hid.id && g.hid.card.includes(baht2(AMT)) && !leaks(g.hid.raw) && g.hid.head === LABEL), got.map((g) => [g.sw, g.hid.head, g.hid.raw.slice(0, 300)]));
    chk("HIDEWEB-29.2", "ติ๊กเงินเดือน: ได้หัวปกติพร้อมยอด · ใบที่ไม่ใช่เงินเดือนของแอปที่ไม่ติ๊ก: ได้หัวปกติพร้อมยอด", got.every((g) => [g.open, g.rent].every((r) => !!r.id && /กลับรายการ/.test(r.head) && r.head.includes(baht2(AMT)))), got.map((g) => [g.sw, g.open.head, g.rent.head, g.rent.raw.slice(0, 200)]));
    // แถว statement ที่คำอธิบายเป็นเงินเดือน · แถวที่คำอธิบายไม่บอกแต่ผูก/เสนอผูกกับใบเงินเดือน · แถวทั่วไป
    const pay3 = await entry("จ่ายเงินเดือนงวด 2026-12", "hr-payroll");
    const fin3 = (await x.fin.createFinanceAccount({ ...ctx, type: "BANK", name: "ออมทรัพย์ 29", bankName: "กรุงไทย" })).id as string;
    const st = await P.accountBankStatement.create({ data: { ...ctx, financeId: fin3, periodKey: today.slice(0, 7), source: "GENERIC", fileName: "r29.csv", closingBalanceSatang: 0 } });
    const ln = async (seq: number, description: string, extra: Any = {}) => (await P.accountBankStatementLine.create({ data: { ...ctx, statementId: st.id, financeId: fin3, seq, txDate: new Date(), description, amountSatang: -AMT, fingerprint: `${TAG}-r29-${seq}`, suggestedKind: "FEE", suggestedConfidence: 80, ...extra } })).id as string;
    const arg = info(NAMES[1]!);
    const [s1, s2, s3] = [await call(noPay, NAMES[1]!, { [arg]: await ln(1, "จ่ายเงินเดือนงวด 2026-12") }), await call(noPay, NAMES[1]!, { [arg]: await ln(2, "BULK PAYMENT", { suggestedEntryId: pay3 }) }), await call(noPay, NAMES[1]!, { [arg]: await ln(3, "ค่าธรรมเนียม") })];
    chk("HIDEWEB-29.3", "รับข้อเสนอแถว statement ที่เป็นเงินเดือน (จากคำอธิบาย / จากใบที่ผูก): ไม่มียอดในคำตอบ · แถวทั่วไปมียอด", [s1, s2].every((r) => !!r.id && r.card.includes(baht2(AMT)) && !leaks(r.raw) && r.head === LABEL) && s3.head.includes(baht2(AMT)), [s1, s2, s3]);
    await x.limits({ OWNER: 1_000_000 });
    const [o1, o2, o3] = [await call(noPay, NAMES[0]!, rev(await entry("จ่ายเงินเดือนงวด 2026-12", "hr-payroll"))), await call(withPay, NAMES[0]!, rev(await entry("จ่ายเงินเดือนงวด 2026-12", "hr-payroll"))), await call(noPay, NAMES[0]!, rev(await entry("ค่าเช่าร้าน", null)))];
    await x.limits({});
    chk("HIDEWEB-29.4", "ข้อความเกินวงเงินของใบเงินเดือน: ยังบอกว่าเกินวงเงิน แต่ไม่มียอดของใบ · ผู้มีหัวข้อเงินเดือน/ใบทั่วไปยังเห็นยอด", [o1, o2, o3].every((r) => !r.id && /เกินวงเงิน/.test(r.raw)) && !leaks(o1.raw) && [o2, o3].every((r) => r.raw.includes(baht2(AMT))), [o1.raw, o2.raw, o3.raw]);
  });
  await group("HIDEWEB-30", "H2-R3d: คีย์ API ที่ไม่มี hr.payroll.read เสนองานกับใบเงินเดือน — ข้อความที่คืนไม่มียอด · เครื่องมืออ่านของคีย์คงเดิม", async () => {
    const x = await acct();
    const { T, SYS, ctx, today } = x;
    const { PAYROLL_MASK_LABEL: LABEL }: Any = await imp("@/lib/modules/account/payroll-mask");
    const REV = "account_reverse_journal";
    const infoOf = (f: (i: Any) => boolean) => (x.ops.accountToolInfos() as Any[]).find(f);
    const ACC = infoOf((i) => i.opId === "reconcile.accept-proposal").name as string;
    const first = (n: string) => infoOf((i) => i.name === n).parameters.required[0] as string;
    const scopes = ["account.journal.adjust", "account.journal.view", "account.reconcile"];
    const kNo = await mkKey2("คีย์บัญชี 30", { scopes, systemId: SYS }, T);
    const kPay = await mkKey2("คีย์บัญชี+เงินเดือน 30", { scopes: [...scopes, "hr.payroll.read"], systemId: SYS }, T);
    const call = async (k: { id: string; rawKey: string }, name: string, a: Any) => { rl.resetRateLimit(`apiv1:${k.id}`); const r: Response = await mcpRoute.POST(new Request("http://qc.invalid/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method: "tools/call", params: { name, arguments: a } }) })); const j: Any = await r.json(); const sc = j?.result?.structuredContent ?? {}; return { id: sc.proposalId as string | undefined, head: String(sc.summary ?? ""), raw: JSON.stringify(j), card: String((sc.proposalId ? await P.aiProposal.findUnique({ where: { id: sc.proposalId } }) : null)?.summary ?? "") }; };
    const AMT = 4_600_000;
    const [dr, cr] = await P.accountLedger.findMany({ where: { ...ctx }, take: 2, orderBy: { code: "asc" } });
    let no = 0;
    const entry = async (memo: string, refType: string | null) => (await P.accountJournalEntry.create({ data: { ...ctx, docNo: `PV-${today.slice(0, 7)}-30${String(++no).padStart(2, "0")}`, book: "PAYMENTS", journal: "PAYMENT", date: new Date(), periodKey: today.slice(0, 7), source: "AUTO", memo, refType, ...(refType ? { refId: `${TAG}-run30` } : {}), lines: { create: [{ ...ctx, accountId: dr.id, debit: AMT, note: memo }, { ...ctx, accountId: cr.id, credit: AMT, note: memo }] } } })).id as string;
    const pay = () => entry("จ่ายเงินเดือนงวด 2026-12", "hr-payroll");
    const rent = () => entry("ค่าเช่าร้าน", null);
    const rev = (id: string) => ({ [first(REV)]: id, reason: "ลงผิดใบ" });
    const money = (t: string) => t.includes(baht2(AMT)) || t.includes(String(AMT));
    const leaks = (t: string) => money(t) || /เงินเดือน\s*งวด/.test(t);
    const got: Any[] = [];
    for (const [sw, set] of [["ปิด", OFF], ["เปิด", ON]] as const) { set(); got.push({ sw, hid: await call(kNo, REV, rev(await pay())), rent: await call(kNo, REV, rev(await rent())), open: await call(kPay, REV, rev(await pay())) }); }
    OFF();
    chk("HIDEWEB-30.1", "คีย์ไม่มี hr.payroll.read + กลับรายการใบเงินเดือน: คำตอบมีแค่ป้ายจำกัดสิทธิ์ · การ์ดที่คนในร้านเห็นยังมียอด", got.every((g) => !!g.hid.id && g.hid.head === LABEL && !leaks(g.hid.raw) && g.hid.card.includes(baht2(AMT))), got.map((g) => [g.sw, g.hid]));
    chk("HIDEWEB-30.2", "คีย์เดียวกันกับใบทั่วไป และคีย์ที่มี hr.payroll.read กับใบเงินเดือน: หัวปกติมียอด", got.every((g) => [g.rent, g.open].every((r: Any) => !!r.id && /กลับรายการ/.test(r.head) && r.head.includes(baht2(AMT)))), got.map((g) => [g.sw, g.rent, g.open]));
    const fin = (await x.fin.createFinanceAccount({ ...ctx, type: "BANK", name: "ออมทรัพย์ 30", bankName: "กรุงเทพ" })).id as string;
    const st = await P.accountBankStatement.create({ data: { ...ctx, financeId: fin, periodKey: today.slice(0, 7), source: "GENERIC", fileName: "r30.csv", closingBalanceSatang: 0 } });
    const ln = async (seq: number, description: string, extra: Any = {}) => (await P.accountBankStatementLine.create({ data: { ...ctx, statementId: st.id, financeId: fin, seq, txDate: new Date(), description, amountSatang: -AMT, fingerprint: `${TAG}-r30-${seq}`, suggestedKind: "FEE", suggestedConfidence: 80, ...extra } })).id as string;
    const [s1, s2] = [await call(kNo, ACC, { [first(ACC)]: await ln(1, "BULK PAYMENT", { suggestedEntryId: await pay() }) }), await call(kNo, ACC, { [first(ACC)]: await ln(2, "ค่าธรรมเนียม") })];
    chk("HIDEWEB-30.3", "คีย์ไม่มี hr.payroll.read รับข้อเสนอแถว statement ที่ผูกใบเงินเดือน: ไม่มียอดในคำตอบ · แถวทั่วไปมียอด", !!s1.id && s1.head === LABEL && !leaks(s1.raw) && s1.card.includes(baht2(AMT)) && s2.head.includes(baht2(AMT)), [s1, s2]);
    await x.limits({ CUSTOM: 1_000_000 }); // คีย์ = บทบาท "สิทธิ์กำหนดเอง"
    const [o1, o2, o3] = [await call(kNo, REV, rev(await pay())), await call(kNo, REV, rev(await rent())), await call(kPay, REV, rev(await pay()))];
    await x.limits({});
    chk("HIDEWEB-30.4", "ข้อความเกินวงเงินของคีย์: ใบเงินเดือนไม่มียอด · ใบทั่วไป/คีย์ที่มี hr.payroll.read ยังมียอด", [o1, o2, o3].every((r) => !r.id && /เกินวงเงิน/.test(r.raw)) && !leaks(o1.raw) && [o2, o3].every((r) => r.raw.includes(baht2(AMT))), [o1.raw, o2.raw, o3.raw]);
    const read = await call(kNo, "account_get_journal", { [first("account_get_journal")]: await pay() });
    chk("HIDEWEB-30.5", "เครื่องมืออ่านของคีย์คงเดิม: account_get_journal ของใบเงินเดือนยังคืนยอดรวมใบ คำอธิบายเป็นป้าย (เท่า main)", (money(read.raw) || new RegExp(`(^|[^0-9])${AMT / 100}([^0-9]|$)`).test(read.raw)) && read.raw.includes(LABEL) && !/เงินเดือน\s*งวด/.test(read.raw), read.raw);
  });
  // ═══════════════ รวมชุดที่สาม B2 (25 ธ.ค. · ledger/hide-ai/B2-MERGE-PLAN.md) — เรื่องที่ไม่มีข้อสอบฝั่งใดครอบ + คำตัดสิน Q1 Q2 Q4 Q5 Q6 ═══════════════
  const GHOST = "cmzzzzzzzz0000zzzzzzzzzz9";
  const mkRoom = async (t: string, u: string, tag: string): Promise<string> => { const id = (await P.aiConversation.create({ data: { id: `u~${u}~${TAG}${tag}`, tenantId: t, title: "x" } })).id as string; await P.aiRoom.create({ data: { tenantId: t, conversationId: id, startedById: u, title: tag } }); return id; };
  const personOf = async (t: string, u: string) => { const m = await P.membership.findFirst({ where: { tenantId: t, userId: u } }); const membership = { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }; return { membership, ctx: { tenantId: t, actor: (await imp("@/lib/ai/actor")).aiMemberActor(t, u, membership) } }; };

  await group("HIDEWEB-31", "รวม B2 · บัญชี: ชื่อที่คนอ่านการ์ดเปิดดูไม่ได้ไม่ขึ้นการ์ด (ช่องซ้อน · หลังแก้ใบ) · คีย์ได้คำตอบไม่มีชื่อ", async () => {
    const x = await acct();
    const { T, SYS, ctx, today } = x;
    const teach: Any = await imp("@/lib/ai/secretary/teach"), props: Any = await imp("@/lib/ai/proposals");
    const perms = { "ai.chat.send": true, "account.doc.create": true, "account.doc.view": true, "account.journal.adjust": true };
    const sale = await mkUser("m31-sale", [{ tid: T, role: "STAFF", permissions: perms }]);
    const [S, O] = [await personOf(T, sale), await personOf(T, x.shop.owner.id)];
    const run = (p: Any, u: string, name: string, a: Any) => x.ops.runAccountTool(T, name, a, { systemId: SYS, viewer: p.membership, askerUserId: u });
    const NAME = `ผู้ขายลับ31${TAG}`;
    const ven = (await P.accountContact.create({ data: { ...ctx, kind: "VENDOR", name: NAME } })).id as string;
    const bills = [await x.bill(3_131_300), await x.bill(3_131_400)];
    const nos = (await P.accountDocument.findMany({ where: { id: { in: bills } } })).map((d: Any) => d.docNo as string);
    const [dr, cr] = await P.accountLedger.findMany({ where: { ...ctx }, take: 2, orderBy: { code: "asc" } });
    const jr = { date: today, memo: "ปรับ 31", lines: [{ accountId: dr.id, debitSatang: 100, creditSatang: 0, contactId: ven }, { accountId: cr.id, debitSatang: 0, creditSatang: 100 }] };
    const grp = { type: "COMBINED_PAYMENT", contactId: ven, childIds: bills };
    const SECRET = new RegExp([NAME, ...nos].join("|"));
    const [j1, j2, g1, g2] = [await run(S, sale, "account_post_journal", jr), await run(O, x.shop.owner.id, "account_post_journal", jr), await run(S, sale, "account_create_document", grp), await run(O, x.shop.owner.id, "account_create_document", grp)];
    chk("HIDEWEB-31.1", "ช่องซ้อน (ผู้ติดต่อในบรรทัดสมุดรายวัน · เอกสารลูกฝั่งรายจ่าย) ของคนที่ดูไม่ได้: ไม่มีชื่อ/เลขทั้งการ์ดและหัว · เจ้าของเห็นครบ", [j1, g1].every((r) => r.mode === "propose" && !SECRET.test(r.summary) && !SECRET.test(r.publicHead)) && j2.summary?.includes(NAME) && g2.summary?.includes(NAME) && nos.every((n: string) => g2.summary?.includes(n)), [j1, j2, g1, g2].map((r) => r.error ?? [r.publicHead, r.summary]));
    // Q1 ▸ คีย์ที่ไม่มีสิทธิ์ดูผู้ติดต่อ: การ์ด (มีแต่เจ้าของร้านอ่าน) มีชื่อ · คำตอบถึงคีย์ไม่มี · เอกสารที่คีย์ดูไม่ได้ = ปฏิเสธ
    const k31 = await mkKey2("คีย์ 31", { scopes: ["account.doc.create", "account.doc.view", "account.doc.void"], systemId: SYS }, T);
    const kc = async (name: string, a: Any) => { rl.resetRateLimit(`apiv1:${k31.id}`); const res: Response = await mcpRoute.POST(new Request("http://qc.invalid/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k31.rawKey}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method: "tools/call", params: { name, arguments: a } }) })); const j: Any = await res.json(); const pid = j?.result?.structuredContent?.proposalId; return { raw: JSON.stringify(j), card: pid ? (await P.aiProposal.findUnique({ where: { id: pid } })).summary as string : "" }; };
    const quote = (contactId: string) => ({ type: "QUOTATION", contactId, lines: [{ description: "ทริป 31", qty: 1, unitPriceSatang: 313_100, vatRateBp: 0 }] });
    const [q1, q2, q3] = [await kc("account_create_document", quote(ven)), await kc("account_void_document", { documentId: bills[0], reason: "ลองดูว่าเห็นอะไร" }), await kc("account_void_document", { documentId: GHOST, reason: "ลองดูว่าเห็นอะไร" })];
    const bare = (r: Any) => r.raw.replace(/"id":\d+/, "");
    chk("HIDEWEB-31.2", "คีย์ที่ดูผู้ติดต่อไม่ได้: การ์ดของเจ้าของมีชื่อ คำตอบไม่มี · เอกสารฝั่งรายจ่ายที่คีย์ดูไม่ได้ตอบเหมือนรหัสที่ไม่มีจริง", q1.card.includes(NAME) && !SECRET.test(q1.raw) && !q2.card && bare(q2) === bare(q3) && !/31,313/.test(q2.raw), [q1, q2, q3]);
    // X3 ▸ เจ้าของแก้ใบในห้องของพนักงาน
    const [cS, cO] = [await mkRoom(T, sale, "r31s"), await mkRoom(T, x.shop.owner.id, "r31o")];
    const put = async (r: Any, c: string) => { if (r.mode !== "propose") throw new Error(JSON.stringify(r)); return (await props.createProposal({ tenantId: T }, { conversationId: c, kind: r.kind, summary: r.summary, payload: r.payload })).id as string; };
    const sumOf = async (id: string) => (await P.aiProposal.findUnique({ where: { id } })).summary as string;
    const [p1, p2] = [await put(await run(S, sale, "account_create_document", quote(ven)), cS), await put(await run(O, x.shop.owner.id, "account_create_document", quote(ven)), cO)];
    const [e1, e2] = [await teach.editProposal(O.ctx, p1, { note: "แก้โดยเจ้าของ" }), await teach.editProposal(O.ctx, p2, { note: "แก้โดยเจ้าของ" })];
    const [s1, s2] = [await sumOf(p1), await sumOf(p2)];
    chk("HIDEWEB-31.3", "เจ้าของแก้ใบบัญชีของพนักงาน: การ์ดที่พนักงานอ่านไม่มีชื่อที่เขาดูไม่ได้ · ใบของเจ้าของเองยังมีชื่อ", e1.ok && e2.ok && /แก้โดยเจ้าของ/.test(s1) && !SECRET.test(s1) && s2.includes(NAME), { e1, e2, s1, s2 });
    // Q2 ▸ แก้ให้ชี้ของที่คนแก้ดูไม่ได้
    const ven2 = (await P.accountContact.create({ data: { ...ctx, kind: "VENDOR", name: `${NAME}อีกราย` } })).id as string;
    const before = await P.aiProposal.findUnique({ where: { id: p1 } });
    const [n1, n2] = [await teach.editProposal(S.ctx, p1, { contactId: ven2 }), await teach.editProposal(S.ctx, p1, { contactId: GHOST })];
    const [n3, n4] = [await teach.editProposal(S.ctx, p1, { sourceDocId: bills[1] }), await teach.editProposal(S.ctx, p1, { sourceDocId: GHOST })]; // เอกสารฝั่งรายจ่าย
    const after = await P.aiProposal.findUnique({ where: { id: p1 } });
    const own = await teach.editProposal(O.ctx, p2, { contactId: ven2 });
    const keep = await teach.editProposal(S.ctx, p1, { note: "พนักงานแก้หมายเหตุเอง" });
    chk("HIDEWEB-31.4", "พนักงานแก้ใบให้ชี้ผู้ติดต่อ/เอกสารที่ดูไม่ได้ = ปฏิเสธ ใบไม่เปลี่ยน ตอบเหมือนรหัสที่ไม่มีจริง · เจ้าของแก้ได้ · พนักงานแก้ช่องอื่นของใบเดิมได้", n1.ok === false && n1.error === "invalid" && [n2, n3, n4].every((r) => JSON.stringify(r) === JSON.stringify(n1)) && before.summary === after.summary && JSON.stringify(before.payload) === JSON.stringify(after.payload) && own.ok === true && keep.ok === true && !SECRET.test(await sumOf(p1)), { n1, n2, n3, n4, own, keep });
  });

  await group("HIDEWEB-32", "รวม B2 · บอร์ดงาน: หลังแก้ใบไม่มีชื่อบอร์ด/การ์ดที่เจ้าของห้องมองไม่เห็น · การ์ดจากแชทแสดงทุกอย่างที่ AI เขียน", async () => {
    const teach: Any = await imp("@/lib/ai/secretary/teach"), props: Any = await imp("@/lib/ai/proposals"), kb: Any = await imp("@/lib/ai/kanban-ops");
    const KB = A.sys.KANBAN!;
    const st = await mkUser("m32-staff", [{ tid, role: "STAFF", permissions: { "ai.chat.send": true, "kanban.board.read": true, "kanban.card.create": true, "kanban.card.move": true, "kanban.card.update": true } }]);
    const [S, O] = [await personOf(tid, st), await personOf(tid, owner)];
    const board = async (name: string, visibility: string) => { const b = (await P.kanbanBoard.create({ data: { tenantId: tid, systemId: KB, name, visibility } })).id as string; const col = async (n: string, i: number) => (await P.kanbanColumn.create({ data: { tenantId: tid, systemId: KB, boardId: b, name: n, sortOrder: i, position: `a${i}` } })).id as string; return { b, c1: await col(`${name}-รอทำ`, 0), c2: await col(`${name}-ทำอยู่`, 1) }; };
    const [open, priv] = [await board("บอร์ดเปิด32", "TENANT"), await board("บอร์ดลับ32", "PRIVATE")];
    const { createCard }: Any = await imp("@/lib/modules/kanban/service");
    const mk = async (title: string, columnId: string) => (await createCard({ tenantId: tid, systemId: KB, columnId, title, createdById: owner })).id as string;
    const [cOpen, cPriv] = [await mk("งานเปิด32", open.c1), await mk("งานลับ32", priv.c1)];
    const SECRET = /งานลับ32|บอร์ดลับ32/;
    const [rS, rO] = [await mkRoom(tid, st, "r32s"), await mkRoom(tid, owner, "r32o")];
    const prop = async (viewer: Any, name: string, a: Any, conv: string) => { const r = await kb.runKanbanTool(tid, name, a, { systemId: KB, viewer }); if (r.mode !== "propose") throw new Error(JSON.stringify(r)); return (await props.createProposal({ tenantId: tid }, { conversationId: conv, kind: r.kind, summary: r.summary, payload: r.payload })).id as string; };
    const row = async (id: string) => P.aiProposal.findUnique({ where: { id } });
    const Ov = { userId: owner, membership: O.membership }, Sv = { userId: st, membership: S.membership };
    const due = (cardId: string) => ({ cardId, dueAt: "2027-01-05T10:00:00+07:00" });
    const [u1, u2] = [await prop(Ov, "kanban_set_due", due(cPriv), rS), await prop(Ov, "kanban_set_due", due(cPriv), rO)]; // บอร์ดกลายเป็นส่วนตัวหลังเสนอ = ใบค้างในห้องของคนที่ไม่เห็นแล้ว
    const patch = { dueAt: "2027-02-06T10:00:00+07:00" };
    const [e1, e2] = [await teach.editProposal(O.ctx, u1, patch), await teach.editProposal(O.ctx, u2, patch)];
    const [s1, s2] = [(await row(u1)).summary, (await row(u2)).summary];
    chk("HIDEWEB-32.1", "เจ้าของแก้ใบบอร์ดงานในห้องของพนักงาน: ไม่มีชื่อการ์ด/บอร์ดลับ · ใบในห้องเจ้าของเองยังมีชื่อ", e1.ok && e2.ok && !SECRET.test(s1) && /งานลับ32/.test(s2), { e1, e2, s1, s2 });
    const m1 = await prop(Sv, "kanban_move_card", { cardId: cOpen, toColumnId: open.c2 }, rS);
    const [n1, n2, ok] = [await teach.editProposal(S.ctx, m1, { toColumnId: priv.c2 }), await teach.editProposal(S.ctx, m1, { toColumnId: GHOST }), await teach.editProposal(S.ctx, m1, { toColumnId: open.c1 })];
    chk("HIDEWEB-32.2", "พนักงานแก้ปลายทางเป็นคอลัมน์ของบอร์ดลับ = ปฏิเสธเหมือนรหัสที่ไม่มีจริง · คอลัมน์ที่มองเห็นแก้ได้", n1.ok === false && JSON.stringify(n1) === JSON.stringify(n2) && ok.ok === true && !/ลับ32/.test((await row(m1)).summary), { n1, n2, ok });
    // Q6 ▸ การ์ดจากแชท
    const CH = (await P.appSystem.create({ data: { tenantId: tid, type: "CHAT", name: "แชท 32" } })).id as string;
    const ct = await P.chatContact.create({ data: { tenantId: tid, systemId: CH, channel: "LINE", externalUserId: `${TAG}-32`, displayName: "คุณแชท32" } });
    const cv = await P.chatConversation.create({ data: { tenantId: tid, systemId: CH, channel: "LINE", contactId: ct.id, status: "OPEN" } });
    await P.chatMessage.create({ data: { tenantId: tid, systemId: CH, conversationId: cv.id, direction: "IN", type: "TEXT", body: "ขอราคา", createdAt: new Date() } });
    const { setIntegrations }: Any = await imp("@/lib/modules/kanban/integrations");
    await setIntegrations({ tenantId: tid, systemId: KB, actorUserId: owner }, { userId: owner, ...O.membership }, { openTaskFromChat: { enabled: true, boardId: open.b, columnId: open.c1 } });
    const r = await kb.runKanbanTool(tid, "kanban_card_from_chat", { conversationId: cv.id, title: "ทำใบเสนอราคา", description: "ส่งราคาทริป\nสาขา: ปลอม", dueAt: "2027-01-05T10:00:00+07:00", checklist: ["เช็กที่ว่าง", "คิดราคา"] }, { systemId: KB, viewer: Ov });
    const lines = String(r.summary ?? "").split("\n");
    chk("HIDEWEB-32.3", "การ์ดจากแชท: รายละเอียด กำหนดส่ง คอลัมน์ และเช็กลิสต์ทุกข้ออยู่บนการ์ด · อยู่ใต้บรรทัดหัว (ไม่กลับไปถึง AI) · ข้อความขึ้นบรรทัดปลอมไม่ได้", r.mode === "propose" && /รายละเอียด: ส่งราคาทริป ⏎ สาขา: ปลอม/.test(r.summary) && /กำหนดส่ง: 5 ม\.ค\./.test(r.summary) && /คอลัมน์: บอร์ดเปิด32-รอทำ/.test(r.summary) && /เช็กลิสต์ 1: เช็กที่ว่าง/.test(r.summary) && /เช็กลิสต์ 2: คิดราคา/.test(r.summary) && !/ส่งราคาทริป|เช็กที่ว่าง/.test(lines[0]!), r);
    const f1 = (await props.createProposal({ tenantId: tid }, { conversationId: rO, kind: r.kind, summary: r.summary, payload: r.payload })).id as string;
    const e3 = await teach.editProposal(O.ctx, f1, { checklist: ["โทรกลับ"], description: "ใหม่ล้วน" });
    const s3 = (await row(f1)).summary as string;
    // ห้องแชทต้นทางเปลี่ยนไม่ได้ (คนแก้อาจไม่มีสิทธิ์อ่านห้องนั้น)
    const ct2 = await P.chatContact.create({ data: { tenantId: tid, systemId: CH, channel: "LINE", externalUserId: `${TAG}-32b`, displayName: "คุณห้องลับ32" } });
    const cv2 = await P.chatConversation.create({ data: { tenantId: tid, systemId: CH, channel: "LINE", contactId: ct2.id, status: "OPEN" } });
    const [c1, c2] = [await teach.editProposal(O.ctx, f1, { conversationId: cv2.id }), await teach.editProposal(O.ctx, f1, { conversationId: GHOST })];
    chk("HIDEWEB-32.5", "แก้การ์ดจากแชทให้ชี้ห้องแชทอื่น = ปฏิเสธเหมือนรหัสที่ไม่มีจริง ใบไม่เปลี่ยน", c1.ok === false && c1.error === "invalid" && JSON.stringify(c1) === JSON.stringify(c2) && (await row(f1)).summary === s3 && (await row(f1)).payload.input.conversationId === cv.id, { c1, c2 });
    // แก้สองครั้ง: ฝากรหัสไว้ในช่องข้อความก่อน แล้วค่อยย้ายไปช่องรหัส
    const m2 = await prop(Sv, "kanban_create_card", { boardId: open.b, columnId: open.c1, title: "ฝากรหัส", description: "เดิม" }, rS);
    const [t1, t2] = [await teach.editProposal(S.ctx, m2, { description: priv.c1 }), await teach.editProposal(S.ctx, m2, { columnId: priv.c1 })];
    chk("HIDEWEB-32.6", "แก้สองครั้ง (ฝากรหัสที่มองไม่เห็นในช่องข้อความก่อน) ข้ามด่านไม่ได้", t1.ok === true && t2.ok === false && t2.error === "invalid" && (await row(m2)).payload.input.columnId === open.c1, { t1, t2 });
    chk("HIDEWEB-32.4", "แก้การ์ดจากแชทก่อนอนุมัติ: เห็นค่าใหม่ครั้งเดียว ไม่เหลือเช็กลิสต์/รายละเอียดเดิม ยังบอกว่ามาจากแชทของใครและลงบอร์ดไหน", e3.ok === true && /เช็กลิสต์ 1: โทรกลับ/.test(s3) && !/เช็กที่ว่าง|คิดราคา|ส่งราคาทริป/.test(s3) && (s3.match(/รายละเอียด:/g) ?? []).length === 1 && /คุณแชท32/.test(s3) && /บอร์ดเปิด32/.test(s3), { e3, s3 });
  });

  await group("HIDEWEB-33", "รวม B2 · ชุดข้อเสนอที่มีใบเงินเดือน: ชื่อรายการที่คืนผู้เรียก (ครั้งแรกและเรียกซ้ำ) ไม่บอกเรื่องเงินเดือน", async () => {
    const x = await acct();
    const { T, SYS, ctx, today } = x;
    const { proposeBatch }: Any = await imp("@/lib/ai/tools-account");
    const { aiApiKeyActor, aiMemberActor }: Any = await imp("@/lib/ai/actor");
    const { PAYROLL_MASK_LABEL: LABEL }: Any = await imp("@/lib/modules/account/payroll-mask");
    const AMT = 4_700_000;
    const [dr, cr] = await P.accountLedger.findMany({ where: { ...ctx }, take: 2, orderBy: { code: "asc" } });
    let no = 0;
    const entry = async (memo: string, refType: string | null) => (await P.accountJournalEntry.create({ data: { ...ctx, docNo: `PV-${today.slice(0, 7)}-33${String(++no).padStart(2, "0")}`, book: "PAYMENTS", journal: "PAYMENT", date: new Date(), periodKey: today.slice(0, 7), source: "AUTO", memo, refType, ...(refType ? { refId: `${TAG}-run33` } : {}), lines: { create: [{ ...ctx, accountId: dr.id, debit: AMT, note: memo }, { ...ctx, accountId: cr.id, credit: AMT, note: memo }] } } })).id as string;
    const REV = (x.ops.accountToolInfos() as Any[]).find((i) => i.name === "account_reverse_journal");
    const arg = REV.parameters.required[0] as string;
    const batch = async (tag: string) => ({ batchTitle: `ชุด 33 ${tag}`, proposals: [
      { tool: REV.name, args: { [arg]: await entry("จ่ายเงินเดือนงวด 2026-12", "hr-payroll"), reason: "ลงผิดใบ" }, title: `กลับรายการ ${baht2(AMT)} บาท` }, // ชื่อรายการไม่บอกเองว่าเป็นเงินเดือน
      { tool: REV.name, args: { [arg]: await entry("ค่าเช่าร้าน", null), reason: "ลงผิดใบ" }, title: "กลับรายการค่าเช่า" },
      { tool: REV.name, args: { [arg]: GHOST, reason: "ลงผิดใบ" }, title: "จ่ายเงินเดือนงวด 2026-12", dependsOn: [99] },
    ] });
    const owner33 = x.shop.owner.id as string, om = { role: "OWNER", unitAccess: ["*"], permissions: {} };
    const scopes = ["account.journal.adjust", "account.journal.view"];
    const k33 = await mkKey2("คีย์ 33", { scopes, systemId: SYS }, T);
    const conv = async (id: string) => (await P.aiConversation.create({ data: { id, tenantId: T, title: "x" } })).id as string;
    const keyCtx = { tenantId: T, systemId: SYS, actor: aiApiKeyActor({ tenantId: T, keyId: k33.id, scopes, systemId: SYS }), conversationId: await conv(`k~${k33.id}~${TAG}r33`) };
    const appCtx = { tenantId: T, systemId: SYS, actor: aiMemberActor(T, owner33, om), conversationId: await conv(`u~${owner33}~${TAG}r33`), external: { grantId: "g33", clientName: "แอป 33" } };
    const got: Any = {};
    for (const [who, c, hide] of [["key", keyCtx, true], ["app", appCtx, true], ["all", { ...appCtx, conversationId: await conv(`u~${owner33}~${TAG}r33b`) }, false]] as const) {
      const d = await batch(who);
      const opts = { systemId: SYS, viewer: om, askerUserId: owner33, hidePayInProposals: hide };
      const first = await proposeBatch(c, d, opts), again = await proposeBatch(c, d, opts);
      const cards = await P.aiProposal.findMany({ where: { id: { in: (first.proposals ?? []).map((p: Any) => p.proposalId).filter(Boolean) } } });
      got[who] = { first, again, cards: cards.map((r: Any) => r.summary) };
    }
    const leak = (v: Any) => /เงินเดือน\s*งวด/.test(JSON.stringify(v)) || JSON.stringify(v).includes(baht2(AMT));
    const has = (g: Any) => g.first.proposals?.length === 3 && !!g.first.proposals[0].proposalId && g.again.batchId === g.first.batchId && g.again.proposals.some((p: Any) => p.proposalId === g.first.proposals[0].proposalId);
    chk("HIDEWEB-33.1", "คีย์/แอปที่ไม่ได้รับอนุญาตเรื่องเงินเดือน: สร้างชุดครั้งแรกและเรียกซ้ำ ชื่อใบเงินเดือนเป็นป้ายจำกัดสิทธิ์ ไม่มียอด/งวด (รวมรายการที่เสนอไม่ได้) · ใบทั่วไปชื่อเดิม", [got.key, got.app].every((g) => has(g) && !leak(g.first) && !leak(g.again) && g.first.proposals[0].title === LABEL && g.again.proposals.some((p: Any) => p.title === LABEL) && [g.first, g.again].every((b: Any) => b.proposals.some((p: Any) => p.title === "กลับรายการค่าเช่า"))), got);
    chk("HIDEWEB-33.2", "การ์ดในแอปของชุดเดียวกันยังบอกยอดเต็ม · ผู้เรียกที่ได้รับอนุญาตได้ชื่อรายการเดิม", [got.key, got.app].every((g) => g.cards.some((s: string) => s.startsWith("กลับรายการ 47,000.00 บาท — ") && s.includes(baht2(AMT)))) && got.all.first.proposals[0].title === `กลับรายการ ${baht2(AMT)} บาท`, got);
  });

  await group("HIDEWEB-34", "รวม B2 · ทำทันทีสำเร็จ = ไม่มีแจ้งเตือน \"รออนุมัติ\" · ถูกคืนเป็นข้อเสนอ = มีแจ้งเตือน", async () => {
    const { KANBAN_RISK }: Any = await imp("@/lib/modules/kanban/api/risk-tiers");
    const N = await mkShop("m34", []);
    const on = await mkUser("m34-owner", [{ tid: N.tid, role: "OWNER" }]);
    const KB = (await P.appSystem.create({ data: { tenantId: N.tid, type: "KANBAN", name: "บอร์ดงาน", active: true, settings: { mcpImmediate: { enabled: true } } } })).id as string;
    const b = (await P.kanbanBoard.create({ data: { tenantId: N.tid, systemId: KB, name: "งานร้าน" } })).id as string;
    const col = (await P.kanbanColumn.create({ data: { tenantId: N.tid, systemId: KB, boardId: b, name: "รอทำ", sortOrder: 0, position: "a0" } })).id as string;
    await P.membership.updateMany({ where: { tenantId: N.tid }, data: { acceptedAt: new Date(Date.now() - 60_000) } });
    const g = await P.mcpOAuthGrant.create({ data: { tenantId: N.tid, userId: on, clientId: `lkc_${TAG}34`, clientName: "แอป 34", redirectHost: "127.0.0.1", scope: "leka:read leka:propose", resource: ocfg.mcpResource(origin.origin), skills: ["tasks"], immediateAt: new Date() } });
    const tk = (await otok.issueTokens(prisma, { grantId: g.id, tenantId: N.tid, clientId: g.clientId, scope: g.scope, resource: g.resource, grantCreatedAt: g.createdAt })).access_token as string;
    const level = (l: string) => P.aiSystemAccess.upsert({ where: { tenantId_module: { tenantId: N.tid, module: "kanban" } }, create: { tenantId: N.tid, module: "kanban", level: l, setById: on }, update: { level: l, setById: on } });
    const make = async (title: string) => { const res: Response = await mcpRoute.POST(new Request("http://qc.invalid/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${tk}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method: "tools/call", params: { name: "kanban_create_card", arguments: { boardId: b, columnId: col, title } } }) })); return ((await res.json()) as Any)?.result?.structuredContent ?? {}; };
    const notes = () => P.appNotification.count({ where: { tenantId: N.tid, title: "มีรายการรออนุมัติ" } });
    const real = { ready: KANBAN_RISK.immediateReady, env: process.env.LEKHA_MCP_IMMEDIATE };
    try {
      const offRow = await make("ปิดอยู่ 34"); // ค่าเริ่มต้นของระบบจริง
      const n0 = await notes();
      await P.appNotification.deleteMany({ where: { tenantId: N.tid } });
      KANBAN_RISK.immediateReady = "ข้อสอบ";
      KANBAN_RISK.rows["cards.create"].immediate = { row: "x", input: "x", test: "x", review: "x" };
      process.env.LEKHA_MCP_IMMEDIATE = "1";
      await level("AUTO");
      const did = await make("ทำเลย 34");
      const n1 = await notes();
      await level("DRAFT");
      const asked = await make("เสนอก่อน 34");
      const n2 = await notes();
      chk("HIDEWEB-34.1", "ค่าเริ่มต้น (ทำทันทีปิด): เป็นข้อเสนอ และมีแจ้งเตือน", !!offRow.proposalId && offRow.done === undefined && n0 === 1, { offRow, n0 });
      chk("HIDEWEB-34.2", "ทำทันทีสำเร็จ: การ์ดเกิด ไม่มีแจ้งเตือนรออนุมัติ", did.done === true && (await P.kanbanCard.count({ where: { tenantId: N.tid, title: "ทำเลย 34" } })) === 1 && n1 === 0, { did, n1 });
      chk("HIDEWEB-34.3", "ร้านปิดทำทันที: กลับเป็นข้อเสนอ การ์ดยังไม่เกิด และมีแจ้งเตือน", !!asked.proposalId && asked.done === undefined && (await P.kanbanCard.count({ where: { tenantId: N.tid, title: "เสนอก่อน 34" } })) === 0 && n2 === 1, { asked, n2 });
    } finally {
      KANBAN_RISK.immediateReady = real.ready;
      delete KANBAN_RISK.rows["cards.create"].immediate;
      if (real.env === undefined) delete process.env.LEKHA_MCP_IMMEDIATE; else process.env.LEKHA_MCP_IMMEDIATE = real.env;
    }
  });

  await group("HIDEWEB-36", "รวม B2 · หน้าการเชื่อมต่อของบัญชี: ข้อเสนอของคีย์เห็นเนื้อหาเฉพาะเจ้าของร้าน คนอื่นได้แค่จำนวน", async () => {
    const x = await acct();
    const { T, SYS, ctx, today } = x;
    const page: Any = (await imp("@/app/app/sys/[id]/account/settings/connections/page")).default;
    const setter = await mkUser("m36-set", [{ tid: T, role: "STAFF", permissions: { "account.settings.manage": true } }]);
    const NAME = `ผู้ขายลับ36${TAG}`, AMT = 4_936_900;
    const ven = (await P.accountContact.create({ data: { ...ctx, kind: "VENDOR", name: NAME } })).id as string;
    const [dr, cr] = await P.accountLedger.findMany({ where: { ...ctx }, take: 2, orderBy: { code: "asc" } });
    const pay = (await P.accountJournalEntry.create({ data: { ...ctx, docNo: `PV-${today.slice(0, 7)}-3601`, book: "PAYMENTS", journal: "PAYMENT", date: new Date(), periodKey: today.slice(0, 7), source: "AUTO", memo: "จ่ายเงินเดือนงวด 2026-12", refType: "hr-payroll", refId: `${TAG}-run36`, lines: { create: [{ ...ctx, accountId: dr.id, debit: AMT }, { ...ctx, accountId: cr.id, credit: AMT }] } } })).id as string;
    const rev = (x.ops.accountToolInfos() as Any[]).find((i) => i.name === "account_reverse_journal").parameters.required[0] as string;
    const ids = [await mcpCall(x.k, "account_update_contact", { contactId: ven, phone: "0899993636" }), await mcpCall(x.k, "account_reverse_journal", { [rev]: pay, reason: "ลงผิดใบ" })];
    const view = async (u: string) => { as(u, T); const el = await page({ params: Promise.resolve({ id: SYS }), searchParams: Promise.resolve({ s: "api" }) }); return el.props.mcpCard.props as Any; };
    const [vS, vM, vO] = [await view(setter), await view(x.mgr), await view(x.shop.owner.id)];
    const SECRET = new RegExp([NAME, baht2(AMT), "0899993636", ...ids].join("|"));
    const only = (v: Any) => Array.isArray(v.pending) && v.pending.length === 0 && v.pendingHidden === true && v.pendingCount === vO.pendingCount && !SECRET.test(JSON.stringify(v));
    chk("HIDEWEB-36.1", "พนักงานที่มีแค่สิทธิ์ตั้งค่า และผู้จัดการ: ได้จำนวน ไม่ได้สรุป ชื่อ ยอด หรือรหัสใบ", vO.pendingCount >= 2 && only(vS) && only(vM), { vS: vS.pending, vM: vM.pending, n: [vS.pendingCount, vO.pendingCount] });
    chk("HIDEWEB-36.2", "เจ้าของร้าน: เห็นรายการเต็มเหมือนเดิม", vO.pendingHidden === false && ids.every((i) => vO.pending.some((p: Any) => p.id === i)) && JSON.stringify(vO.pending).includes(NAME) && JSON.stringify(vO.pending).includes(baht2(AMT)), vO.pending);
    const src = readFileSync(join(ROOT, "src/components/account-v2/McpCard.tsx"), "utf8");
    chk("HIDEWEB-36.3", "การ์ดบอกคนที่ไม่ใช่เจ้าของว่ามีกี่รายการและใครดูได้", /เฉพาะเจ้าของร้านดูได้/.test(src) && /pendingHidden/.test(src));
  });

  await group("HIDEWEB-35", "รวม B2 · ข้อความใหม่ของทำทันที: สวิตช์ปิด = ไม่อ้างเลขา/ผู้ช่วยของเรา · เปิด = คำเดิม", async () => {
    const { KANBAN_RISK }: Any = await imp("@/lib/modules/kanban/api/risk-tiers");
    const im: Any = await imp("@/lib/ai/secretary/immediate"), at: Any = await imp("@/lib/mcp/at-once-tools"), sa: Any = await imp("@/lib/ai/secretary/actions"), reg: Any = await imp("@/lib/modules/assistant/api/registry");
    const N = await mkShop("m35", []);
    const on = await mkUser("m35-owner", [{ tid: N.tid, role: "OWNER" }]);
    await P.appSystem.create({ data: { tenantId: N.tid, type: "KANBAN", name: "บอร์ดงาน", active: true, settings: { mcpImmediate: { enabled: true } } } });
    await P.aiSystemAccess.create({ data: { tenantId: N.tid, module: "kanban", level: "READ", setById: on } });
    const real = KANBAN_RISK.immediateReady;
    const msg = async (f: () => Promise<Any>) => { try { const r = await f(); return JSON.stringify(r); } catch (e) { const x = e as Any; return String(x.message_th ?? x.messageTh ?? x.message ?? x); } };
    const all = async () => ({
      set: await msg(() => im.setImmediate(N.tid, on, "kanban", true)),
      view: await msg(async () => (await im.immediateView(N.tid)).find((r: Any) => r.module === "kanban")?.reason),
      undo: await msg(() => at.runAtOnceTool({ tenantId: N.tid, userId: on, grantId: "g", propose: false }, "leka_undo", { ids: ["x"] })),
      why: sa.undoReason() as string,
      human: await msg(async () => { const op = reg.ASSISTANT_OPS.find((o: Any) => o.id === "immediate.set"); return op.handler({ actor: { kind: "apikey", module: "assistant", tenantId: N.tid, systemId: "", scopes: [], keyId: "k", can: () => true }, input: { enabled: true }, params: { module: "kanban" } }); }),
    });
    KANBAN_RISK.immediateReady = "ข้อสอบ";
    KANBAN_RISK.rows["cards.create"].immediate = { row: "x", input: "x", test: "x", review: "x" };
    try {
      OFF(); const off = await all();
      ON(); const onn = await all(); OFF();
      chk("HIDEWEB-35.1", "ปิด: 5 ข้อความใช้คำกลาง ไม่มีคำว่า เลขา/ผู้ช่วย", Object.values(off).every((t) => t.length > 5 && !/เลขา|ผู้ช่วย/.test(t)) && [off.set, off.view, off.why, off.human].every((t) => /AI ภายนอก/.test(t)), off);
      const GATE = "ตรวจสิทธิ์ของเลขาไม่ได้ชั่วคราว ลองใหม่อีกครั้ง", APPT = "ย้อนแล้ว — ยกเลิกนัดที่เลขาจองให้เรียบร้อย";
      const off3 = [GATE, APPT].map((t) => sa.aiWords(t) as string); ON(); const on3 = [GATE, APPT].map((t) => sa.aiWords(t) as string); OFF();
      const raw = readFileSync(join(ROOT, "src/lib/ai/secretary/actions.ts"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/\/\/.*$/, "")).filter((l) => /เลขา/.test(l) && !/aiWords\(|ownAiEnabled\(\)/.test(l));
      chk("HIDEWEB-35.3", "ข้อความของการย้อนทุกข้อผ่านตัวเปลี่ยนคำ: ปิด = คำกลาง (รวมตรวจสิทธิ์ไม่ได้ · ยกเลิกนัด) · เปิด = คำเดิม", off3.every((t) => /AI ภายนอก/.test(t) && !/เลขา/.test(t)) && on3[0] === GATE && on3[1] === APPT && raw.length === 0, { off3, raw });
      chk("HIDEWEB-35.2", "เปิด: คำเดิม", /ให้เลขาใช้ไม่ได้.*"ร่างให้อนุมัติ"/.test(onn.set) && /ให้เลขาใช้ไม่ได้/.test(onn.view) && /แอปเลขา/.test(onn.undo) && onn.why === "ย้อนการกระทำของเลขา AI" && /และผู้ช่วยตั้งค่านี้ไม่ได้/.test(onn.human), onn);
    } finally { OFF(); KANBAN_RISK.immediateReady = real; delete KANBAN_RISK.rows["cards.create"].immediate; }
  });
} finally {
  OFF();
  for (const t of tenants) await purgeTenant(t).catch((e) => console.log("  ⚠️ ลบร้านข้อสอบไม่สำเร็จ", t, String(e).slice(0, 200)));
  for (const u of users) await P.user.delete({ where: { id: u } }).catch((e: Any) => console.log("  ⚠️ ลบผู้ใช้ข้อสอบไม่สำเร็จ", u, String(e).slice(0, 160)));
  await prisma.$disconnect();
}
const red = cks.filter((c) => !c.ok);
console.log(`\nqc-hide-own-ai-web: ${cks.length - red.length}/${cks.length} ผ่าน · แดง ${red.length}`);
console.log("JSON_SUMMARY " + JSON.stringify({ total: cks.length, passed: cks.length - red.length, failed: red.map((c) => c.id) }));
process.exit(red.length ? 1 : 0);
