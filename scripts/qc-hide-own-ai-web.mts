// QC — ใบงาน H2 "ซ่อน AI ของเราเองบนหน้าเว็บ + หน้า รออนุมัติ" (ส่วนสิทธิ์/ลงมือจริงเขียนก่อนสร้าง)
//   HIDEWEB-1  ข้อมูลหน้า "รออนุมัติ" (listExternalApprovals): ข้อเสนอ MCP ทางคีย์ + OAuth · ที่มา · ใครเห็น/ใครกดได้ · ร้านอื่น · ตรงกับกล่องของแอป
//   HIDEWEB-2  ลงมือจริงด้วย action เดิม: ยืนยัน · ตีกลับ · 2 ชั้น · STAFF/ร้านอื่นยิงตรงถูกปฏิเสธ · แผน · ที่มาถูกเพิกถอน
//   HIDEWEB-3  หน้าเซิร์ฟเวอร์: เครดิต/ผู้ช่วยสมาชิก ปิด = ถูกพาออก · เปิด = ใช้ได้ · เมนูสมาชิก
//   HIDEWEB-4  ต้นทาง (static): จุดซ่อนทุกจุดอ่านสวิตช์ · ไม่มีการอ่าน env ฝั่งไคลเอนต์ · ไม่มีคำต้องห้ามในหน้าใหม่ · ภาพ/DOM จริงอยู่ที่ visual-hide-own-ai.mts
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
  const item = await P.invItem?.create({ data: { tenantId: tid, systemId: A.sys.INVENTORY, sku: "QC-1", name: "ของทดสอบ" } }).catch(() => null)
    ?? await (await imp("@/lib/modules/inventory/service")).createItem?.({ tenantId: tid, systemId: A.sys.INVENTORY }, { sku: "QC-1", name: "ของทดสอบ" });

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
    const after = await P[`${"inv"}Item`]?.findUnique?.({ where: { id: item.id } }) ?? await P.item?.findUnique?.({ where: { id: item.id } }) ?? null;
    chk("HIDEWEB-2.7", "รายการอันตราย: แถวบอกว่าต้องยืนยัน 2 ชั้น · กดครั้งแรก = ถามอีกครั้ง คง PENDING · ครั้งที่สองจึงทำ", row?.destructive === true && d1.ok === false && d1.needsSecondConfirm === true && st1 === "PENDING" && d2.ok === true && (await statusOf(idDel)) !== "PENDING" && (!after || !!after.archivedAt), { row, d1, st1, d2, after });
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
    chk("HIDEWEB-2.9", "คีย์ถูกเพิกถอน: แถวไม่มีปุ่มยืนยัน แต่ตีกลับได้", dead?.canApprove === false && dead?.inactive === true && dead?.canReject === true && dc.ok === false && (await act.rejectProposalAction(idDead)).ok === true, { dead, dc });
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
    const kids = () => JSON.stringify(nav.memberNavChildren(A.sys.MEMBER, access.toMemberActor({ user: { id: owner }, active: { ...M[owner], tenantId: tid } })));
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
