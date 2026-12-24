// QC — ใบงาน H2 "ซ่อน AI ของเราเองบนหน้าเว็บ + หน้า รออนุมัติ" (ส่วนสิทธิ์/ลงมือจริงเขียนก่อนสร้าง)
//   HIDEWEB-1  ข้อมูลหน้า "รออนุมัติ" (listExternalApprovals): ข้อเสนอ MCP ทางคีย์ + OAuth · ที่มา · ใครเห็น/ใครกดได้ · ร้านอื่น · ตรงกับกล่องของแอป
//   HIDEWEB-2  ลงมือจริงด้วย action เดิม: ยืนยัน · ตีกลับ · 2 ชั้น · STAFF/ร้านอื่นยิงตรงถูกปฏิเสธ · แผน · ที่มาถูกเพิกถอน
//   HIDEWEB-3  หน้าเซิร์ฟเวอร์: เครดิต/ผู้ช่วยสมาชิก ปิด = ถูกพาออก · เปิด = ใช้ได้ · เมนูสมาชิก
//   HIDEWEB-4  ต้นทาง (static): จุดซ่อนทุกจุดอ่านสวิตช์ · ไม่มีการอ่าน env ฝั่งไคลเอนต์ · ไม่มีคำต้องห้ามในหน้าใหม่ · ภาพ/DOM จริงอยู่ที่ visual-hide-own-ai.mts
//   (รอบแก้ H2-R1 · เขียนก่อนตัวแก้) HIDEWEB-5 แผนหลายขั้น · -6 ยอด/ค่าบนการ์ดบัญชีและบิลขาย · -7 action ที่ซ่อนถูกยิงตรง + การ์ดวงเงิน ·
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
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = resolvePath(import.meta.dirname, "..");
globalThis.fetch = (async (input: Any, init?: Any) => {
  const url = String(input?.url ?? input);
  if (/exp\.host/.test(url)) return Response.json({ data: (JSON.parse(String(init?.body ?? "[]")) as Any[]).map(() => ({ status: "ok", id: "qc" })) });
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
const group = async (id: string, title: string, run: () => Promise<void>) => {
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
      { kind: "pos_create_sale", summary: "เปิดบิลเล็กน้อย", payload: { unitName: "สาขาหลัก", payType: "CASH", memberId: null, lines: [{ name: "กาแฟ", qty: 3, unitPriceSatang: 123_450 }, { name: "ขนม", qty: 2, unitPriceSatang: 5_000 }] } },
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
    const multi: string = await ops.summarizeAccountOp("payments.record", { documentId: e.id, rows: [{ paidAt: today, amountSatang: 100_000, financeAccountId: shop.bank.id }, { paidAt: today, amountSatang: 250_050, financeAccountId: cash.id }] }, {}, T, SYS);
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
    const bankChange: string = await ops.summarizeAccountOp("contacts.payee-bank", { bankCode: "KBANK", accountNo: "123-4-56789-0", accountName: "บัญชีปลอม" }, { id: shop.vJur.id }, T, SYS);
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
    chk("HIDEWEB-6.10", "ตีกลับใบบัญชีได้ · ใบโอนตอบผลชัด (สำเร็จ หรือเหตุผลจากระบบบัญชี)", jr.ok === true && typeof okT.note === "string" && okT.note.length > 0, { okT, jr });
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
      ["แนะนำคำตอบ", () => chatA.suggestReplyAction(X.sys.CHAT, "no-room"), "refuse"],
      ["ตามหนี้", () => screen.proposeCollectionsAction(X.sys.ACCOUNT), "null"],
      ["แปลร่าง", () => chatA.translateDraftAction(X.sys.CHAT, "no-room", "สวัสดี", "en"), "null"],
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
    const wk = await tryAct(() => credit.setWeeklyReportAction(true));
    const q = await act.loadAiQuotaAction();
    const cs = await tryAct(() => chatAct.setChatAiSettingsAction(fd({ systemId: X.sys.CHAT, staffLang: "th" })));
    const ps = await posAct.updatePosAiSettingsAction(X.sys.POS, { enabled: true });
    const cset = await P.chatSetting.findUnique({ where: { systemId: X.sys.CHAT } });
    OFF();
    chk("HIDEWEB-7.on", "เปิด: action เดิมเขียนได้เหมือนเดิม (รายงาน · โควตาเปิดกระเป๋า · ตั้งค่าแชท · POS)", wk.ok === true && !!q && (await P.aiCreditWallet.count({ where: { tenantId: X.tid } })) === 1 && !!cs.redirected && cset.aiSuggestEnabled === false && ps.ok === true, { wk, q, cs, ps });
    globalThis.fetch = f0;
    chk("HIDEWEB-7.2", "webhook Beam ไม่ถูกแตะ (รายการค้างยังลงเครดิต) — ไม่มีการอ่านสวิตช์ในทางนั้น", !/own-ai|ownAi/.test(readFileSync(join(ROOT, "src/lib/ai/topup.ts"), "utf8")) && !/own-ai|ownAi/.test(readFileSync(join(ROOT, "src/lib/ai/credit.ts"), "utf8")));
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
    const miss = files.filter((f) => !/ownAi/i.test(src(f)));
    chk("HIDEWEB-10.2", "ไฟล์ตามใบงานข้อ 6 อ่านสวิตช์", miss.length === 0, miss);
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
