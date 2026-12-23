// QC — ใบงาน H1 "ซ่อน AI ของเราเองด้วยสวิตช์กลาง" (env LEKHA_OWN_AI · ปริยาย = ปิด) — เขียนก่อนสร้าง
//   HIDEAI-1  สวิตช์: ไม่ตั้ง/ว่าง/0/true ⇒ resolveProvider() = null แม้มี SHARK_AI_MOCK=1 และคีย์ · "1" ⇒ provider เหมือนเดิม · env อ่านที่เดียว
//   HIDEAI-2  ห้องเลขา/แชท AI (แอป+เว็บ): ปิด ⇒ ปฏิเสธ ไม่มีแถวใหม่ ไม่หักเครดิต ไม่เรียกโมเดล · worker ไม่แตะคิว · เปิด ⇒ ใช้ได้เหมือนเดิม
//   HIDEAI-3  ตอบนอกเวลา + แปลอัตโนมัติ: ปิด ⇒ ข้อความลูกค้าเข้าปกติ ไม่มีคำตอบ/ป้าย/event/push/คำแปล · เปิด ⇒ เดิม
//   HIDEAI-4  งานเบื้องหลัง: ปิด ⇒ ไม่มีแถว/ไม่เรียกโมเดล (proactive · dna-review · weekly · งานตั้งเวลา 2 แบบ · สรุปเช้า POS · drip triedAi) ·
//             sweepExpiredProposals เดินต่อ · เปิด ⇒ ส่งเหมือนเดิม
//   HIDEAI-5  MCP ทางคีย์ (สวิตช์ปิด): initialize · tools/list · อ่าน · เขียน ⇒ PENDING · ยืนยันทางเส้นแอป ⇒ ลงมือจริง + ประวัติ · ตีกลับ · McpCallLog · leka_*
//   HIDEAI-6  MCP ทาง OAuth (สวิตช์ปิด): เหมือนข้อ 5 ในนามคน · ด่าน ai.chat.send ของความยินยอม/โทเคนคงเดิม
//   HIDEAI-7  แจ้งเตือนข้อเสนอ: ผู้รับ = คนที่ inboxForUser ให้ canApprove เท่านั้น · STAFF/ร้านอื่นไม่ได้ · รวบ 5 นาทีต่อห้อง · ไม่มี PII · ค่าตั้ง OFF · badge
//   HIDEAI-8  review_summary · kanban_card_from_chat ตอบได้โดยไม่ใช้โมเดล · account_read_bill_image ไม่อยู่ในรายการ + ถูกปฏิเสธทุกประตู
//   HIDEAI-9  GET /api/mobile/me features.ownAi · can.aiSuggest/can.translate = false ชัดเจน · เส้น ai-suggest/translate*/after-hours/ai-settings ปฏิเสธ
//   HIDEAI-10 ถดถอย (เฉพาะเมื่อส่ง --regression): ชุด MCP/OAuth/ข้อเสนอเดิมผ่านเมื่อปิด · ชุด AI เดิมผ่านเมื่อเปิด (typecheck/fitness รันแยก)
// 🔴 ไม่มีเครือข่ายออก: fetch ทั้งโปรเซสถูกแทน (Expo = เก็บ payload + ตอบ ok · ผู้ให้บริการโมเดล = นับ + ตอบปลอม · ที่อื่น = 503)
// 🔴 ไม่รัน cron ทั้งรอบ (ฐาน QC มีร้านที่สำเนามา) — เรียกตัวงานทีละตัว แล้วตรวจเฉพาะแถวของร้านข้อสอบ + ตรวจต้นทางว่า cron เรียกตัวงานเหล่านี้
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-hide-own-ai.mts [HIDEAI-5 HIDEAI-7 …] [--regression]
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve as resolvePath } from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
const { loadQcEnv } = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
loadQcEnv();
delete process.env.LEKHA_OWN_AI;
delete process.env.AI_PROVIDER;
delete process.env.SHARK_AI_MODEL;
process.env.SHARK_AI_MOCK = "1";
process.env.SHARK_AI_KEY = "qc-fake-key"; // ห้ามใช้คีย์จริง — fetch ก็ถูกแทนอยู่แล้ว
process.env.RESEND_API_KEY = "";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = resolvePath(import.meta.dirname, "..");
const args = process.argv.slice(2);
const only = args.filter((a) => /^HIDEAI-\d+$/.test(a));
const REGRESSION = args.includes("--regression");
const want = (id: string) => only.length === 0 || only.includes(id);

// ── เครือข่ายปลอม ──
const net = { model: 0, push: [] as Any[], other: [] as string[] };
globalThis.fetch = (async (input: Any, init?: Any) => {
  const url = String(input?.url ?? input);
  const host = (() => { try { return new URL(url).hostname; } catch { return url; } })();
  if (host === "exp.host") {
    const list = JSON.parse(String(init?.body ?? "[]")) as Any[];
    net.push.push(...list);
    return Response.json({ data: list.map(() => ({ status: "ok", id: "qc" })) });
  }
  if (/openrouter|anthropic/.test(host)) {
    net.model++;
    return Response.json({ choices: [{ message: { content: "ตอบปลอม" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
  }
  net.other.push(host);
  return new Response("blocked by qc", { status: 503 });
}) as typeof fetch;

// ── session ปลอมของ server action ──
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

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => {
  cks.push({ id, ok: !!ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ได้ ${(typeof act === "string" ? act : JSON.stringify(act) ?? "").slice(0, 900)}`}`);
};
/** รันกลุ่มข้อหนึ่ง — throw = ข้อนั้นล้ม (ไม่พาข้ออื่นล้ม) */
const group = async (id: string, title: string, run: () => Promise<void>) => {
  if (!want(id)) return;
  console.log(`\n── ${id} · ${title} ──`);
  try {
    await run();
  } catch (e) {
    chk(`${id}.throw`, "กลุ่มข้อนี้ต้องไม่โยน error", false, e instanceof Error ? (e.stack ?? e.message) : String(e));
  }
};
const setSwitch = (v: string | undefined) => {
  if (v === undefined) delete process.env.LEKHA_OWN_AI;
  else process.env.LEKHA_OWN_AI = v;
};
const OFF = () => setSwitch(undefined);
const ON = () => setSwitch("1");
const imp = async (p: string): Promise<Any> => import(p as string);

const provider: Any = await imp("@/lib/ai/provider");
let mockCalls = 0;
const realMock = provider.MockProvider.prototype.chat;
provider.MockProvider.prototype.chat = async function (...a: unknown[]) {
  mockCalls++;
  return realMock.apply(this, a);
};
const modelCalls = () => mockCalls + net.model;

const TAG = `qc-hideai-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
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

type Who = { id: string; token: string };
try {
  const mauth: Any = await imp("@/lib/mobile/auth");
  const ak: Any = await imp("@/lib/api-keys/service");
  const scopesMod: Any = await imp("@/lib/api-keys/scopes");
  const rl: Any = await imp("@/lib/core/rate-limit");
  const mcpRoute: Any = await imp("@/app/api/v1/mcp/route");
  const inboxMod: Any = await imp("@/lib/ai/secretary/inbox");
  const notifyMod: Any = await imp("@/lib/ai/secretary/notify");
  const cron: Any = await imp("@/lib/platform/cron");
  const M = (p: string): Promise<Any> => imp(`@/app/api/mobile/${p}/route`);

  // ── ร้าน A (ครบระบบ) · ร้าน B (ร้านอื่น) ──
  const mkUser = async (label: string, memberships: { tid: string; role: string; permissions?: Record<string, unknown> }[]): Promise<Who> => {
    const u = await P.user.create({ data: { email: `${TAG}-${label}@qc.invalid`, name: `QC ${label}` } });
    users.push(u.id);
    for (const m of memberships) await P.membership.create({ data: { userId: u.id, tenantId: m.tid, role: m.role, unitAccess: ["*"], permissions: m.permissions ?? {}, acceptedAt: new Date() } });
    await P.pushDevice.create({ data: { userId: u.id, tenantId: memberships[0]!.tid, expoToken: `ExponentPushToken[${TAG}-${label}]`, platform: "ios" } });
    return { id: u.id, token: (await mauth.issueMobileToken(u.id)).token };
  };
  const mkShop = async (label: string, types: string[]) => {
    const t = await P.tenant.create({ data: { name: `QC HIDEAI ${label}`, slug: `${TAG}-${label}`, status: "ACTIVE" } });
    tenants.push(t.id);
    const sys: Record<string, string> = {};
    for (const ty of types) sys[ty] = (await P.appSystem.create({ data: { tenantId: t.id, type: ty, name: `${ty} ${label}` } })).id;
    return { tid: t.id as string, sys };
  };
  const A = await mkShop("a", ["MEMBER", "ACCOUNT", "KANBAN", "CHAT", "INVENTORY", "POS"]);
  const B = await mkShop("b", ["MEMBER"]);
  const tid = A.tid;
  const owner = await mkUser("owner", [{ tid, role: "OWNER" }]);
  const owner2 = await mkUser("owner2", [{ tid, role: "OWNER" }]);
  const manager = await mkUser("manager", [{ tid, role: "MANAGER" }]);
  const staff = await mkUser("staff", [{ tid, role: "STAFF", permissions: { "ai.chat.send": true, "kb.*": true } }]);
  const staffNoAi = await mkUser("staff-noai", [{ tid, role: "STAFF", permissions: { "kb.*": true } }]);
  const ownerB = await mkUser("owner-b", [{ tid: B.tid, role: "OWNER" }]);
  const who = new Map<string, string>([[owner.id, "owner"], [owner2.id, "owner2"], [manager.id, "manager"], [staff.id, "staff"], [staffNoAi.id, "staffNoAi"], [ownerB.id, "ownerB"]]);
  const pushTo = (list: Any[]) => list.map((p) => String(p.to).replace(`ExponentPushToken[${TAG}-`, "").replace("]", "")).sort();

  const req = (w: Who, method: string, body?: unknown, path = "x", t = tid) =>
    new Request(`http://qc.invalid/api/mobile/${path}`, { method, headers: { authorization: `Bearer ${w.token}`, "x-tenant-id": t, "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const pr = (o: Record<string, string>) => ({ params: Promise.resolve(o) });
  const js = async (r: Response): Promise<{ status: number; j: Any }> => {
    const t = await r.text();
    let j: Any = null;
    try { j = JSON.parse(t); } catch { j = { _raw: t }; }
    return { status: r.status, j };
  };
  const resetRate = () => P.$executeRawUnsafe(`delete from "ChatRateBucket" where key like $1 and key not like '%approval-notify%'`, `%${tid}%`);

  // ── ลูกค้าแชท ──
  const conn = await P.chatChannelConnection.create({ data: { tenantId: tid, systemId: A.sys.CHAT, type: "WEBCHAT", displayName: "เว็บ QC", externalAccountId: `web-${TAG}`, credentials: {} } });
  const bkkHour = (new Date().getUTCHours() + 7) % 24;
  const [open, close] = bkkHour >= 12 ? ["01:00", "02:00"] : ["22:00", "23:00"]; // ตอนนี้ = นอกเวลาทำการเสมอ
  await P.chatSetting.create({ data: { tenantId: tid, systemId: A.sys.CHAT, translateEnabled: true, aiSuggestEnabled: true, businessHours: { tz: "Asia/Bangkok", note: "", days: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, open, close })), holidays: [] } } });
  const chat: Any = await imp("@/lib/modules/chat/service");
  const inbound = (ext: string, body: string) => chat.receiveExternalInbound({ connection: conn, externalUserId: `${TAG}-${ext}`, displayName: "คุณลูกค้า", body, clientMessageId: `${ext}-${Math.random().toString(36).slice(2)}` });
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // ── คีย์ + โทเคน OAuth ──
  const mkKey = async (t: string, name: string, opt?: Any) => {
    const k = await ak.createApiKey({ tenantId: t }, name, opt);
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return k as { id: string; rawKey: string };
  };
  const KEY_NAME = "Claude ของร้าน";
  const kGen = await mkKey(tid, KEY_NAME);
  const kAcc = await mkKey(tid, "คีย์บัญชี QC", { scopes: [...scopesMod.ACCOUNT_SCOPE_KEYS], systemId: A.sys.ACCOUNT });
  const kMem = await mkKey(tid, "คีย์สมาชิก QC", { scopes: [...scopesMod.MEMBER_SCOPE_KEYS] });
  const kKan = await mkKey(tid, "คีย์บอร์ด QC", { scopes: [...scopesMod.KANBAN_SCOPE_KEYS] });
  const ocfg: Any = await imp("@/lib/oauth/config");
  const otok: Any = await imp("@/lib/oauth/tokens");
  const origin = ocfg.oauthOrigin();
  const mkGrant = async (u: Who, clientName: string) => {
    const g = await P.mcpOAuthGrant.create({ data: { tenantId: tid, userId: u.id, clientId: `${TAG}-${clientName}`, clientName, redirectHost: "qc.invalid", scope: "leka:read leka:propose", resource: ocfg.mcpResource(origin.origin) } });
    const t = await otok.issueTokens(prisma, { grantId: g.id, tenantId: tid, clientId: g.clientId, scope: g.scope, resource: g.resource, grantCreatedAt: g.createdAt });
    return { grantId: g.id as string, token: t.access_token as string };
  };
  let rid = 0;
  const mcp = async (bearer: string, method: string, params: Any = {}, keyId?: string) => {
    if (keyId) rl.resetRateLimit(`apiv1:${keyId}`);
    const res: Response = await mcpRoute.POST(new Request("http://qc.invalid/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream", "user-agent": "qc-hide-own-ai/1.0" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method, params }) }));
    return js(res);
  };
  const names = async (bearer: string, keyId?: string): Promise<string[]> => ((await mcp(bearer, "tools/list", {}, keyId)).j?.result?.tools ?? []).map((t: Any) => t.name);
  const tool = (bearer: string, name: string, a: Any = {}, keyId?: string) => mcp(bearer, "tools/call", { name, arguments: a }, keyId);
  const pidOf = (r: Any) => r.j?.result?.structuredContent?.proposalId as string | undefined;
  const proposalOf = (id?: string) => (id ? P.aiProposal.findUnique({ where: { id } }) : null);
  /** ข้อความที่ผู้เรียกเห็นเมื่อถูกปิด — ไทย และไม่เรียกว่าเป็นผู้ช่วย AI ของเรา */
  const politeOff = (s: unknown) => typeof s === "string" && /[ก-๙]/.test(s) && !/ผู้ช่วย AI|เลขา AI|เร็ว ๆ นี้|เครดิต/.test(s);

  // ════════════════ HIDEAI-1 ════════════════
  await group("HIDEAI-1", "สวิตช์กลาง", async () => {
    const sw: Any = await imp("@/lib/core/own-ai").catch(() => null);
    const offVals: (string | undefined)[] = [undefined, "", "0", "true", " 1", "on"];
    const bad: string[] = [];
    for (const v of offVals) {
      setSwitch(v);
      for (const [label, env] of [["mock", { SHARK_AI_MOCK: "1" }], ["openrouter", { SHARK_AI_KEY: "k" }], ["anthropic", { AI_PROVIDER: "anthropic", SHARK_ANTHROPIC_KEY: "k" }]] as [string, Record<string, string>][]) {
        const keep = { ...process.env };
        delete process.env.SHARK_AI_MOCK;
        Object.assign(process.env, env);
        for (const tier of [undefined, "fast", "smart"]) if (provider.resolveProvider(tier) !== null) bad.push(`${String(v)}/${label}/${tier}`);
        for (const k of ["SHARK_AI_MOCK", "SHARK_AI_KEY", "AI_PROVIDER", "SHARK_ANTHROPIC_KEY"]) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; }
      }
      if (sw?.ownAiEnabled?.() !== false) bad.push(`ownAiEnabled(${String(v)})`);
    }
    chk("HIDEAI-1.1", 'ไม่ตั้ง/ว่าง/0/true/" 1"/on ⇒ ownAiEnabled()=false และ resolveProvider()=null ทุกแบบ (mock · คีย์ OpenRouter · Anthropic)', bad.length === 0, bad);
    ON();
    const mock = provider.resolveProvider();
    delete process.env.SHARK_AI_MOCK;
    const or = provider.resolveProvider("fast");
    process.env.AI_PROVIDER = "anthropic";
    process.env.SHARK_ANTHROPIC_KEY = "k";
    const an = provider.resolveProvider("smart");
    delete process.env.SHARK_ANTHROPIC_KEY;
    const anNoKey = provider.resolveProvider("smart");
    delete process.env.AI_PROVIDER;
    const keyKeep = process.env.SHARK_AI_KEY;
    delete process.env.SHARK_AI_KEY;
    const none = provider.resolveProvider();
    process.env.SHARK_AI_KEY = keyKeep;
    process.env.SHARK_AI_MOCK = "1";
    chk("HIDEAI-1.2", '"1" ⇒ Mock / OpenRouter / Anthropic / ไม่มีคีย์ = null เหมือนเดิม', sw?.ownAiEnabled?.() === true && mock instanceof provider.MockProvider && or?.constructor?.name === "OpenRouterProvider" && an?.constructor?.name === "AnthropicProvider" && anNoKey === null && none === null, [mock?.constructor?.name, or?.constructor?.name, an?.constructor?.name, anNoKey, none]);
    OFF();
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f)) files.push(p); } };
    walk(join(ROOT, "src"));
    const readers = files.filter((f) => /process\.env(\.LEKHA_OWN_AI|\[["']LEKHA_OWN_AI)|env\.LEKHA_OWN_AI/.test(readFileSync(f, "utf8"))).map((f) => f.slice(ROOT.length + 1));
    chk("HIDEAI-1.3", "env LEKHA_OWN_AI ถูกอ่านที่ไฟล์เดียว (own-ai.ts · ไม่ import อะไร)", readers.length === 1 && readers[0] === "src/lib/core/own-ai.ts" && !/^\s*import /m.test(readFileSync(join(ROOT, readers[0]!), "utf8")), readers);
  });

  // ════════════════ HIDEAI-2 ════════════════
  await group("HIDEAI-2", "ห้องเลขา + แชท AI", async () => {
    const [rooms, send, retry, pageCtx, chatSend, chatWelcome, convs] = await Promise.all([M("secretary/rooms"), M("secretary/rooms/[id]/send"), M("secretary/rooms/[id]/retry"), M("secretary/rooms/[id]/page-context"), M("chat/send"), M("chat/welcome"), M("conversations")]);
    const worker: Any = await imp("@/lib/ai/secretary/worker");
    const roomsLib: Any = await imp("@/lib/ai/secretary/rooms");
    const webAi: Any = await imp("@/lib/ai/actions");
    const secWeb: Any = await imp("@/lib/ai/secretary/server-actions");
    const tenantsLib: Any = await imp("@/lib/mobile/tenants");
    const actorMod: Any = await imp("@/lib/ai/actor");
    const counts = async () => {
      const w = { where: { tenantId: tid } };
      const [conv, msg, job, room, txn, usage, wallet, counter] = await Promise.all([P.aiConversation.count(w), P.aiMessage.count(w), P.aiRoomJob.findMany({ ...w, orderBy: { id: "asc" }, select: { id: true, status: true, attempts: true, error: true, leaseUntil: true } }), P.aiRoom.findMany({ ...w, orderBy: { id: "asc" }, select: { id: true, updatedAt: true, pageContext: true } }), P.aiCreditTxn.count(w), P.aiUsage.count(w), P.aiCreditWallet.findMany(w), P.aiJobCounter.findMany({ ...w, select: { month: true, jobs: true } })]);
      return JSON.stringify({ conv, msg, job, room, txn, usage, wallet, counter });
    };
    ON();
    // ห้องเดิม (สร้างตอนยังเปิด) + งานที่ค้างทุกแบบ
    const made = await js(await rooms.POST(req(owner, "POST", { instruction: "QC งานเดิม" })));
    const roomId = made.j?.roomId as string;
    chk("HIDEAI-2.on1", "เปิด: POST secretary/rooms ⇒ 200 · งานจบ DONE มีคำตอบ (โมเดลจำลองถูกเรียก)", made.status === 200 && (await P.aiRoomJob.findFirst({ where: { roomId } }))?.status === "DONE" && (await P.aiMessage.count({ where: { conversationId: made.j.conversationId, role: "ASSISTANT" } })) === 1 && modelCalls() > 0, made);
    const s1 = await js(await send.POST(req(owner, "POST", { text: "สั่งต่อ QC" }), pr({ id: roomId })));
    chk("HIDEAI-2.on2", "เปิด: rooms/[id]/send ⇒ 200 + งาน DONE", s1.status === 200 && (await P.aiRoomJob.findUnique({ where: { id: s1.j.jobId } }))?.status === "DONE", s1);
    const sse = await (await chatSend.POST(req(owner, "POST", { text: "สวัสดี QC" }))).text();
    chk("HIDEAI-2.on3", "เปิด: chat/send ⇒ SSE มี done", /"type":"done"/.test(sse), sse);
    // เตรียมห้องที่ 2: งาน FAILED (ลองใหม่ได้) · QUEUED ค้าง · RUNNING lease หมดครบ 3 ครั้ง (reaper เคยปิด+push)
    const mkJob = async (status: string, extra: Any = {}) => {
      const r = await roomsLib.startRoom({ tenantId: tid, actor: actorMod.aiMemberActor(tid, owner.id, { role: "OWNER", unitAccess: ["*"], permissions: {} }) }, { instruction: `QC ${status}` });
      await P.aiRoomJob.update({ where: { id: r.jobId }, data: { status, ...extra } });
      return r as { roomId: string; jobId: string; conversationId: string };
    };
    const failed = await mkJob("FAILED", { attempts: 3, error: "QC" });
    const queued = await mkJob("QUEUED", { createdAt: new Date(Date.now() - 3600_000) });
    const running = await mkJob("RUNNING", { attempts: 3, leaseUntil: new Date(Date.now() - 600_000) });
    await P.aiRoom.update({ where: { id: failed.roomId }, data: { pageContext: { v: 1, system: null, systemId: null, systemName: null, path: "/app/qc", title: "หน้า QC", route: null, entity: null, label: "หน้า QC", state: "ASKED", askId: null, refIds: [] } } });

    OFF();
    Object.assign(SESSION, { tenantId: tid, userId: owner.id });
    await resetRate();
    const before = await counts();
    const m0 = modelCalls();
    const push0 = net.push.length;
    const refused: [string, { status: number; j: Any }][] = [
      ["POST secretary/rooms", await js(await rooms.POST(req(owner, "POST", { instruction: "ห้องใหม่", clientMessageId: `${TAG}c1` })))],
      ["POST rooms/[id]/send", await js(await send.POST(req(owner, "POST", { text: "ต่อ", clientMessageId: `${TAG}c2` }), pr({ id: roomId })))],
      ["POST rooms/[id]/retry", await js(await retry.POST(req(owner, "POST", {}), pr({ id: failed.roomId })))],
      ["POST rooms/[id]/page-context", await js(await pageCtx.POST(req(owner, "POST", { answer: "yes" }), pr({ id: failed.roomId })))],
      ["POST chat/send", await js(await chatSend.POST(req(owner, "POST", { text: "สวัสดี" })))],
      ["POST chat/welcome", await js(await chatWelcome.POST(req(staff, "POST", {})))],
      ["POST conversations", await js(await convs.POST(req(owner, "POST", { title: "ใหม่" })))],
    ];
    const badHttp = refused.filter(([, r]) => r.status !== 503 || r.j?.error !== "ai_disabled" || !politeOff(r.j?.message)).map(([n, r]) => [n, r.status, r.j]);
    chk("HIDEAI-2.1", `ปิด: ทุกเส้นสร้าง/ส่ง/ลองใหม่ (${refused.length} เส้น) ⇒ 503 ai_disabled ข้อความไทยที่ไม่อ้างผู้ช่วย AI ของเรา`, badHttp.length === 0, badHttp);
    const web: [string, Any][] = [
      ["sendAiMessageAction", await webAi.sendAiMessageAction({ text: "สวัสดี" })],
      ["secStartRoomAction", await secWeb.secStartRoomAction({ instruction: "ห้องเว็บ", clientMessageId: `${TAG}w1` })],
      ["secSendRoomMessageAction", await secWeb.secSendRoomMessageAction(roomId, "ต่อจากเว็บ")],
    ];
    const lib: [string, Any][] = [
      ["worker.sendRoomMessage", await worker.sendRoomMessage({ tenantId: tid, actor: actorMod.aiMemberActor(tid, owner.id, { role: "OWNER", unitAccess: ["*"], permissions: {} }) }, roomId, { text: "ตรง" })],
      ["worker.retryRoomJob", await worker.retryRoomJob({ tenantId: tid, actor: actorMod.aiMemberActor(tid, owner.id, { role: "OWNER", unitAccess: ["*"], permissions: {} }) }, failed.roomId)],
    ];
    chk("HIDEAI-2.2", "ปิด: action เว็บ 3 ตัว + lib 2 ตัว ⇒ ok:false ข้อความไทย (lib = ai_disabled)", [...web, ...lib].every(([, r]) => r?.ok === false && politeOff(r.message)) && lib.every(([, r]) => r.error === "ai_disabled"), [...web, ...lib]);
    const run = await worker.runRoomJobs({ limit: 50 });
    const tick = await worker.runRoomJobsTick(new Date(), { signal: new AbortController().signal, deadline: Date.now() + 5000 });
    const after = await counts();
    chk("HIDEAI-2.3", "ปิด: worker/ตัวเก็บตกรายนาทีไม่แตะคิว (QUEUED/RUNNING lease หมด/FAILED คงเดิม) · ไม่มีแถวใหม่ในห้อง ข้อความ คิว ตัวนับ เครดิต · ไม่เรียกโมเดล · ไม่ push", before === after && [run, tick].every((r) => r.claimed + r.done + r.failed + r.requeued === 0) && modelCalls() === m0 && net.push.length === push0, { before, after, run, tick, model: modelCalls() - m0, push: net.push.length - push0 });
    // สร้างกิจการจากแอป = สำเร็จ ไม่มีห้องแรก
    const shop = await tenantsLib.createTenantFromApp(owner.id, { name: `QC HIDEAI ใหม่ ${TAG}`, type: "other", systems: [] }).catch((e: Any) => ({ err: String(e) }));
    if (shop?.tenant?.id) tenants.push(shop.tenant.id);
    const opsNew = shop?.tenant?.id ? await P.opsEvent.count({ where: { tenantId: shop.tenant.id, source: "tenant-create" } }) : -1;
    chk("HIDEAI-2.4", "ปิด: สร้างกิจการจากแอปสำเร็จ · room=null · ไม่มีบทสนทนา AI · ไม่มี WARN", !!shop?.tenant?.id && shop.room === null && (await P.aiConversation.count({ where: { tenantId: shop.tenant.id } })) === 0 && opsNew === 0, { shop, opsNew });
    // อ่านประวัติเดิมได้
    const gl = await js(await rooms.GET(req(owner, "GET")));
    chk("HIDEAI-2.5", "ปิด: ข้อมูลเดิมไม่หาย — GET secretary/rooms ยังอ่านห้องเดิมได้", gl.status === 200 && (gl.j.items ?? []).some((x: Any) => x.id === roomId), gl);
    ON();
    await resetRate();
    const re = await js(await retry.POST(req(owner, "POST", {}), pr({ id: failed.roomId })));
    const wk = await worker.runRoomJobs({ jobIds: [queued.jobId, running.jobId], limit: 5 });
    chk("HIDEAI-2.on4", "เปิดกลับ: ลองใหม่ ⇒ DONE · คิวที่ค้างถูกหยิบ · RUNNING ครบ 3 ครั้งถูก reaper ปิด (พฤติกรรมเดิม)", re.status === 200 && (await P.aiRoomJob.findUnique({ where: { id: failed.jobId } }))?.status === "DONE" && (await P.aiRoomJob.findUnique({ where: { id: queued.jobId } }))?.status === "DONE" && (await P.aiRoomJob.findUnique({ where: { id: running.jobId } }))?.status === "FAILED", { re, wk });
    OFF();
  });

  // ════════════════ HIDEAI-3 ════════════════
  await group("HIDEAI-3", "ตอบลูกค้านอกเวลา + แปลอัตโนมัติ", async () => {
    await P.aiSettings.upsert({ where: { tenantId: tid }, create: { tenantId: tid, afterHoursReply: true, afterHoursHandoff: true }, update: { afterHoursReply: true, afterHoursHandoff: true } });
    const state = async (cid: string) => {
      const [c, msgs, ev] = await Promise.all([P.chatConversation.findUnique({ where: { id: cid } }), P.chatMessage.findMany({ where: { conversationId: cid }, orderBy: { createdAt: "asc" } }), P.chatConversationEvent.findMany({ where: { conversationId: cid } })]);
      return { tags: JSON.stringify(c?.tags ?? []), IN: msgs.filter((m: Any) => m.direction === "IN"), OUT: msgs.filter((m: Any) => m.direction === "OUT"), handoff: ev.filter((e: Any) => JSON.stringify(e.meta ?? {}).includes("handoff")).length, unread: c?.staffUnreadCount as number };
    };
    OFF();
    const m0 = modelCalls();
    const p0 = net.push.length;
    const first = await inbound("off", "ราคาเท่าไหร่ครับ"); // ทาง regex: เปิดอยู่ = ติดป้าย "รอคน" + push โดยไม่เรียกโมเดล
    await P.chatConversation.update({ where: { id: first.conversationId }, data: { meta: { autoTranslate: true } } });
    const second = await inbound("off", "What time do you open tomorrow?"); // ทางโมเดล + แปลอัตโนมัติ
    await inbound("off", "ไม่พอใจมากครับ");
    await sleep(2500);
    const off = await state(first.conversationId);
    const pushes = net.push.slice(p0);
    chk("HIDEAI-3.1", "ปิด: ข้อความลูกค้า 3 ข้อความถูกบันทึกครบ + ยังไม่อ่าน 3 (ขาเข้าปกติ)", first.ok && second.ok && off.IN.length === 3 && off.unread === 3, off);
    chk("HIDEAI-3.2", 'ปิด: ไม่มีข้อความตอบ · ไม่มีป้าย "รอคน" · ไม่มี event ส่งต่อคน · ไม่มี push ส่งต่อคน · ไม่เรียกโมเดล', off.OUT.length === 0 && !off.tags.includes("รอคน") && off.handoff === 0 && !pushes.some((p) => p.data?.kind === "chat.handoff" || /รอคนตอบ/.test(p.title)) && modelCalls() === m0, { ...off, pushes, model: modelCalls() - m0 });
    chk("HIDEAI-3.3", "ปิด: แปลอัตโนมัติไม่เขียนอะไร (translatedBody/translatedLang/detectedLang ว่าง)", off.IN.every((m: Any) => m.translatedBody === null && m.translatedLang === null && m.detectedLang === null), off.IN.map((m: Any) => [m.body, m.translatedBody, m.detectedLang]));
    const kept = await P.aiSettings.findUnique({ where: { tenantId: tid } });
    chk("HIDEAI-3.4", "ปิด: ค่าที่ร้านตั้งไว้ยังอยู่ (afterHoursReply=true)", kept?.afterHoursReply === true && kept?.afterHoursHandoff === true, kept);
    const st: Any = await imp("@/lib/modules/chat/service");
    const out = await st.sendReply({ tenantId: tid, systemId: A.sys.CHAT, conversationId: first.conversationId, senderUserId: owner.id, senderName: "QC", body: "เปิด 9 โมงครับ" });
    chk("HIDEAI-3.5", "ปิด: คนในร้านตอบลูกค้าได้ปกติ", out.ok === true && (await state(first.conversationId)).OUT.length === 1, out);
    ON();
    const p1 = net.push.length;
    const a = await inbound("on", "ราคาเท่าไหร่ครับ");
    await P.chatConversation.update({ where: { id: a.conversationId }, data: { meta: { autoTranslate: true } } });
    const m1 = modelCalls();
    const b = await inbound("on2", "มีที่จอดรถไหมครับ");
    await inbound("on", "Do you have parking?");
    let on = await state(a.conversationId);
    for (let i = 0; i < 20 && !on.IN.some((m: Any) => m.translatedBody); i++) { await sleep(500); on = await state(a.conversationId); }
    const on2 = await state(b.conversationId);
    chk("HIDEAI-3.on1", 'เปิด: คำถามเงิน ⇒ ป้าย "รอคน" + event + push ส่งต่อคน (เดิม)', on.tags.includes("รอคน") && on.handoff >= 1 && net.push.slice(p1).some((p) => p.data?.kind === "chat.handoff"), on);
    chk("HIDEAI-3.on2", "เปิด: คำถามทั่วไป ⇒ โมเดลถูกเรียก · มีคำตอบหรือส่งต่อคน (เดิม) · แปลอัตโนมัติเขียนคำแปล", modelCalls() > m1 && (on2.OUT.length > 0 || on2.tags.includes("รอคน")) && on.IN.some((m: Any) => m.translatedBody), { on2, tr: on.IN.map((m: Any) => m.translatedBody) });
    OFF();
  });

  // ════════════════ HIDEAI-4 ════════════════
  await group("HIDEAI-4", "งานเบื้องหลัง", async () => {
    const [pro, dna, ana, sched, drip, brief] = await Promise.all([imp("@/lib/ai/proactive"), imp("@/lib/ai/dna-review"), imp("@/lib/ai/analyst"), imp("@/lib/ai/scheduled"), imp("@/lib/platform/onboarding-drip"), imp("@/lib/modules/pos/ai-brief")]);
    // ร้านของข้อนี้: สต็อกต่ำ (proactive) · DNA เพี้ยน (dna-review) · weekly เปิด · งานตั้งเวลา 2 แบบ · POS เปิดสรุปเช้า · checklist เหลือแต่ triedAi
    const C = await mkShop("c", ["INVENTORY", "POS", "HR"]);
    const oc = await mkUser("owner-c", [{ tid: C.tid, role: "OWNER" }]);
    const unit = await P.businessUnit.create({ data: { tenantId: C.tid, type: "RESTAURANT", name: "สาขา QC", slug: `${TAG}-u` } });
    await P.appSystemUnit.create({ data: { tenantId: C.tid, systemId: C.sys.POS, unitId: unit.id, type: "POS" } }).catch((e: Any) => console.log("  appSystemUnit:", String(e).slice(0, 200)));
    await P.appSystem.update({ where: { id: C.sys.POS }, data: { settings: { pos: { ai: { enabled: true, brief: { enabled: true, hourBkk: 0 } } } } } });
    await P.invItem.create({ data: { tenantId: C.tid, systemId: C.sys.INVENTORY, sku: `${TAG}-low`, name: "QC ของใกล้หมด", onHand: 0, reorderPoint: 5 } });
    await P.paymentProfile.create({ data: { tenantId: C.tid, promptpayId: "0000000000" } }).catch((e: Any) => console.log("  paymentProfile:", String(e).slice(0, 200)));
    await P.dnaProfile.create({ data: { tenantId: C.tid, facts: { industryHint: "OTHER", branchCount: 9, appointment: false, tables: false, rooms: false, walkinQueue: false, sellsGoods: true, membership: true, rewardRedeem: false, staffCount: 0, vatRegistered: true, wantsAccounting: false, usesLineOA: false } } });
    await P.aiSettings.create({ data: { tenantId: C.tid, weeklyReportEnabled: true } });
    await P.aiCreditWallet.create({ data: { tenantId: C.tid, balanceMicro: 5_000_000, grantedAt: new Date() } }).catch((e: Any) => console.log("  wallet:", String(e).slice(0, 200)));
    const legacy = await P.aiScheduledTask.create({ data: { tenantId: C.tid, instruction: "QC สรุปรายวัน", hourBkk: bkkHour } });
    const owned = await P.aiScheduledTask.create({ data: { tenantId: C.tid, instruction: "QC งานของฉัน", hourBkk: bkkHour, ownerUserId: oc.id, frequency: "DAILY" } });
    const expired = await P.aiProposal.create({ data: { tenantId: C.tid, conversationId: `k~qc~${TAG}`, kind: "kb_create_article", summary: "QC", payload: {}, expiresAt: new Date(Date.now() - 60_000) } });
    const now = new Date();
    const monday = new Date(now.getTime() - ((now.getUTCDay() + 6) % 7) * 86_400_000);
    monday.setUTCHours(3, 0, 0, 0); // จันทร์ 10:00 ไทย
    const snap = async () => ({
      notes: (await P.appNotification.findMany({ where: { tenantId: C.tid }, select: { title: true, body: true } })) as { title: string; body: string }[],
      rows: JSON.stringify(await Promise.all([P.aiConversation.count({ where: { tenantId: C.tid } }), P.aiMessage.count({ where: { tenantId: C.tid } }), P.aiRoomJob.count({ where: { tenantId: C.tid } }), P.aiCreditTxn.count({ where: { tenantId: C.tid } }), P.opsEvent.count({ where: { tenantId: C.tid } }), P.aiScheduledTask.findMany({ where: { tenantId: C.tid }, select: { id: true, lastRunDay: true, updatedAt: true }, orderBy: { id: "asc" } })])),
    });
    const runAll = async () => ({
      proactive: await pro.sweepProactiveNudges(now), dna: await dna.sweepDnaReview(now), weekly: await ana.sweepWeeklyAnalysis(monday),
      sched: await sched.runScheduledTasks(now), brief: (await brief.sendPosDailyBriefs({ now, tenantId: C.tid })).sent,
    });
    OFF();
    const s0 = await snap();
    const m0 = modelCalls();
    const p0 = net.push.length;
    const rOff = await runAll();
    const s1 = await snap();
    chk("HIDEAI-4.1", "ปิด: proactive · dna-review · weekly · งานตั้งเวลา (คนตั้ง+แบบเดิม) · สรุปเช้า POS ⇒ คืน 0 · ไม่มีแจ้งเตือน/แถว/ops ใหม่ · lastRunDay ไม่เปลี่ยน · ไม่เรียกโมเดล · ไม่ push", Object.values(rOff).every((v) => v === 0) && JSON.stringify(s0) === JSON.stringify(s1) && modelCalls() === m0 && net.push.length === p0, { rOff, s0, s1, model: modelCalls() - m0, push: net.push.slice(p0) });
    const list = await drip.onboardingChecklist({ tenantId: C.tid });
    for (const it of list) if (!it.done) console.log(`     (checklist ค้าง: ${it.key})`);
    await P.membership.create({ data: { tenantId: C.tid, userId: owner2.id, role: "STAFF", unitAccess: [], permissions: {}, acceptedAt: new Date() } });
    const listOff = await drip.onboardingChecklist({ tenantId: C.tid });
    await drip.sweepOnboardingDrip(now);
    const dripOff = (await snap()).notes.filter((n) => n.title === "ขั้นถัดไปของร้านคุณ");
    chk("HIDEAI-4.2", "ปิด: checklist ไม่มีข้อ triedAi (ไม่นับ) · ครบข้ออื่นแล้ว = ไม่ส่ง drip", !listOff.some((x: Any) => x.key === "triedAi") && listOff.length === 5 && listOff.every((x: Any) => x.done) && dripOff.length === 0, { listOff, dripOff });
    const swept = await cron.sweepExpiredProposals(now);
    chk("HIDEAI-4.3", "ปิด: sweepExpiredProposals ยังเดิน — PENDING เลยเวลา → EXPIRED", swept >= 1 && (await proposalOf(expired.id))?.status === "EXPIRED", swept);
    const src = (f: string) => readFileSync(join(ROOT, f), "utf8");
    const cronSrc = src("src/lib/platform/cron.ts");
    chk("HIDEAI-4.4", "ตัวงานที่ตรวจคือตัวที่ cron จริงเรียก (วัน/ชั่วโมง/นาที)", ["sweepProactiveNudges(now)", "sweepDnaReview(now)", "sweepWeeklyAnalysis(now)", "sweepOnboardingDrip(now)", "sweepExpiredProposals(now)"].every((x) => cronSrc.includes(x)) && /runScheduledTasks\(new Date\(\)/.test(src("src/app/api/cron/hourly/route.ts")) && /sendPosDailyBriefs\(/.test(src("src/app/api/cron/hourly/route.ts")) && /room-jobs-job/.test(src("src/app/api/cron/outbox/route.ts")));
    ON();
    const m1 = modelCalls();
    const rOn = await runAll();
    const s2 = await snap();
    const titles = s2.notes.map((n) => n.title);
    const tasks = await P.aiScheduledTask.findMany({ where: { id: { in: [legacy.id, owned.id] } }, select: { lastRunDay: true } });
    chk("HIDEAI-4.on1", "เปิด: ทั้งห้างานส่งเหมือนเดิม (แจ้งเตือนครบ 5 ชนิด · โมเดลถูกเรียก · งานตั้งเวลา 2 แบบรันแล้ว)", titles.includes("ผู้ช่วยมีเรื่องอยากบอก") && titles.includes("ธุรกิจคุณเปลี่ยนไปจากตอนตั้งค่า") && titles.includes("รายงานธุรกิจประจำสัปดาห์") && titles.includes("งานประจำจากผู้ช่วย AI") && rOn.brief === 1 && modelCalls() > m1 && tasks.every((t: Any) => t.lastRunDay !== null), { rOn, titles, tasks });
    await P.aiConversation.deleteMany({ where: { tenantId: C.tid } });
    const listOn = await drip.onboardingChecklist({ tenantId: C.tid });
    await drip.sweepOnboardingDrip(now);
    chk("HIDEAI-4.on2", "เปิด: checklist 6 ข้อมี triedAi · drip ชวนลองผู้ช่วย AI (เดิม)", listOn.length === 6 && listOn.some((x: Any) => x.key === "triedAi" && !x.done) && (await snap()).notes.some((n) => n.title === "ขั้นถัดไปของร้านคุณ" && /ผู้ช่วย AI/.test(n.body)), listOn);
    OFF();
  });

  // ── เนื้อร่วมของ HIDEAI-5/6: อ่าน · เขียน ⇒ PENDING · ยืนยันทางเส้นแอป · ประวัติ · ตีกลับ ──
  const approveRoute: Any = await M("secretary/proposals/[id]/approve");
  const rejectRoute: Any = await M("secretary/proposals/[id]/reject");
  const logRoute: Any = await M("secretary/log");
  const mcpFlow = async (id: string, bearer: string, confirmer: Who, keyId: string | undefined, roomPrefix: string) => {
    const init = await mcp(bearer, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "qc", version: "1" } }, keyId);
    chk(`${id}.1`, "initialize ⇒ serverInfo leka + instructions", init.status === 200 && init.j?.result?.serverInfo?.name === "leka" && typeof init.j.result.instructions === "string", init);
    const ls = await names(bearer, keyId);
    chk(`${id}.2`, "tools/list มีเครื่องมืออ่าน/เขียนของระบบ + leka_* ครบ · ไม่มี account_read_bill_image", ["list_systems", "kb_list_articles", "kb_create_article", "leka_report_problem", "leka_request_feature", "leka_case_status"].every((n) => ls.includes(n)) && !ls.includes("account_read_bill_image"), ls.length);
    const rd = await tool(bearer, "list_systems", {}, keyId);
    chk(`${id}.3`, "tools/call อ่าน ⇒ ข้อมูลจริงของร้าน", rd.j?.result?.isError === false && /INVENTORY|คลัง/.test(rd.j?.result?.content?.[0]?.text ?? ""), rd);
    const m0 = modelCalls();
    const w = await tool(bearer, "kb_create_article", { title: `QC ${id}`, body: "คืนได้ภายใน 7 วัน" }, keyId);
    const p = await proposalOf(pidOf(w));
    chk(`${id}.4`, "tools/call เขียน ⇒ AiProposal PENDING ในห้องที่ถูกชนิด · หมดอายุ 24 ชม. · ยังไม่มีบทความ", p?.status === "PENDING" && p.tenantId === tid && p.conversationId.startsWith(roomPrefix) && Math.abs(p.expiresAt.getTime() - p.createdAt.getTime() - 24 * 3600_000) < 60_000 && (await P.kbArticle.count({ where: { tenantId: tid, title: `QC ${id}` } })) === 0, { w, p });
    const ib = (await inboxMod.inboxForUser(confirmer.id, { tenantId: tid, take: 100 })).find((x: Any) => x.id === p?.id);
    chk(`${id}.5`, "กล่องรออนุมัติของผู้ยืนยันมีรายการนี้ (canApprove + ที่มา)", ib?.canApprove === true && !!ib.origin?.label, ib);
    const ap = await js(await approveRoute.POST(req(confirmer, "POST", { seenFull: true }), pr({ id: p.id })));
    const log = await P.aiActionLog.findFirst({ where: { tenantId: tid, proposalId: p.id } });
    const hist = await js(await logRoute.GET(req(owner, "GET", undefined, "secretary/log?take=100")));
    chk(`${id}.6`, "ยืนยันทาง secretary/proposals/[id]/approve ⇒ ลงมือจริง (มีบทความ · EXECUTED) + แถวประวัติ (ผู้อนุมัติถูกคน · เจ้าของเห็นใน GET secretary/log)", ap.j?.ok === true && (await proposalOf(p.id))?.status === "EXECUTED" && (await P.kbArticle.count({ where: { tenantId: tid, title: `QC ${id}` } })) === 1 && log?.approverId === confirmer.id && (hist.j?.items ?? []).some((x: Any) => x.id === log?.id), { ap, log, hist: hist.status });
    const w2 = await tool(bearer, "kb_create_article", { title: `QC ${id} ตีกลับ`, body: "x" }, keyId);
    const rj = await js(await rejectRoute.POST(req(confirmer, "POST", { note: "ไม่เอา" }), pr({ id: pidOf(w2)! })));
    chk(`${id}.7`, "ตีกลับได้ (REJECTED · ไม่ลงมือ)", rj.j?.ok === true && (await proposalOf(pidOf(w2)))?.status === "REJECTED" && (await P.kbArticle.count({ where: { tenantId: tid, title: `QC ${id} ตีกลับ` } })) === 0, rj);
    const fb = await tool(bearer, "leka_report_problem", { title: `QC ${id}`, summary: `QC ${id}`, detail: "ทดสอบ", description: "ทดสอบการแจ้งปัญหา", tool: "list_systems" }, keyId);
    const calls = await P.mcpCallLog.findMany({ where: { tenantId: tid, ...(keyId ? { apiKeyId: keyId } : { userId: confirmer.id }) }, select: { tool: true, ok: true, proposalId: true } });
    chk(`${id}.8`, "McpCallLog ครบ (อ่าน · เขียนพร้อม proposalId · แจ้งทีม) · leka_report_problem ตอบ · ไม่เรียกโมเดล", calls.some((c: Any) => c.tool === "list_systems" && c.ok) && calls.some((c: Any) => c.proposalId === p.id) && calls.some((c: Any) => c.tool === "leka_report_problem") && fb.j?.result?.structuredContent !== undefined && modelCalls() === m0, { calls, fb: fb.j });
  };

  // ════════════════ HIDEAI-5 ════════════════
  await group("HIDEAI-5", "MCP ทางคีย์ (สวิตช์ปิด)", async () => {
    OFF();
    await resetRate();
    await mcpFlow("HIDEAI-5", kGen.rawKey, owner, kGen.id, `k~${kGen.id}~`);
    const w = await tool(kGen.rawKey, "kb_create_article", { title: "QC หมดอายุ", body: "x" }, kGen.id);
    await P.aiProposal.update({ where: { id: pidOf(w)! }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await cron.sweepExpiredProposals(new Date());
    const ap = await js(await approveRoute.POST(req(owner, "POST", { seenFull: true }), pr({ id: pidOf(w)! })));
    chk("HIDEAI-5.9", "เลย 24 ชม. ⇒ EXPIRED ยืนยันไม่ได้", ap.j?.ok === false && (await proposalOf(pidOf(w)))?.status === "EXPIRED", ap);
    const w3 = await tool(kGen.rawKey, "kb_create_article", { title: "QC สิทธิ์", body: "x" }, kGen.id);
    const st = await js(await approveRoute.POST(req(staff, "POST", { seenFull: true }), pr({ id: pidOf(w3)! })));
    const ob = await js(await approveRoute.POST(req(ownerB, "POST", { seenFull: true }, "x", B.tid), pr({ id: pidOf(w3)! })));
    chk("HIDEAI-5.10", "STAFF และเจ้าของร้านอื่นยืนยันข้อเสนอของห้องคีย์ไม่ได้ (ยัง PENDING)", st.j?.ok !== true && ob.j?.ok !== true && (await proposalOf(pidOf(w3)))?.status === "PENDING", { st, ob });
    ON();
    const onNames = await names(kGen.rawKey, kGen.id);
    OFF();
    const offNames = await names(kGen.rawKey, kGen.id);
    chk("HIDEAI-5.11", "คีย์กลาง: รายการเครื่องมือสวิตช์ปิด = เปิด ทุกตัว (ไม่มีอะไรหายเกินจำเป็น)", JSON.stringify(onNames) === JSON.stringify(offNames) && offNames.length > 20, { on: onNames.length, off: offNames.length });
  });

  // ════════════════ HIDEAI-6 ════════════════
  await group("HIDEAI-6", "MCP ทาง OAuth (สวิตช์ปิด)", async () => {
    OFF();
    await resetRate();
    chk("HIDEAI-6.0", "origin ของ OAuth ใช้ได้บนฐาน QC", origin.ok === true, origin);
    const g = await mkGrant(staff, "Claude staff");
    await mcpFlow("HIDEAI-6", g.token, staff, undefined, `u~${staff.id}~`);
    const authz: Any = await imp("@/lib/oauth/authorize");
    const g2 = await mkGrant(staffNoAi, "Claude noai");
    const res: Record<string, unknown> = {};
    for (const v of [undefined, "1"]) {
      setSwitch(v);
      const yes = await authz.memberCanConnect(staff.id, tid);
      const no = await authz.memberCanConnect(staffNoAi.id, tid);
      const tk = await mcp(g2.token, "tools/list");
      res[String(v)] = [yes.ok, no.ok, tk.status, tk.j?.error?.data?.code];
    }
    OFF();
    const page = readFileSync(join(ROOT, "src/app/oauth/authorize/page.tsx"), "utf8");
    chk("HIDEAI-6.9", "ด่าน ai.chat.send คงเดิมทั้งสองค่าของสวิตช์: มีสิทธิ์ = เชื่อมได้ · ไม่มี = เชื่อมไม่ได้ + โทเคนเดิม 403 ai_not_allowed · หน้ายินยอมยังตรวจคีย์นี้", JSON.stringify(res.undefined) === JSON.stringify([true, false, 403, "ai_not_allowed"]) && JSON.stringify(res["1"]) === JSON.stringify(res.undefined) && /action: "ai\.chat\.send"/.test(page), res);
  });

  // ════════════════ HIDEAI-7 ════════════════
  await group("HIDEAI-7", "แจ้งเตือนข้อเสนอจาก AI ภายนอก", async () => {
    OFF();
    await resetRate();
    await P.aiProposal.updateMany({ where: { tenantId: tid, status: "PENDING" }, data: { status: "REJECTED" } });
    // กลุ่ม 5/6 สร้างข้อเสนอผ่าน MCP ไปแล้ว (แจ้งเตือน + หน้าต่าง 5 นาทีของห้องเดิม) — เริ่มข้อนี้จากสภาพว่าง
    await P.appNotification.deleteMany({ where: { tenantId: tid } });
    await P.$executeRawUnsafe(`delete from "ChatRateBucket" where key like 'approval-notify:%' and (key like $1 or key like $2)`, `%${kGen.id}%`, `%${staff.id}%`);
    const clearWindow = (conv: string) => P.$executeRawUnsafe(`update "ChatRateBucket" set "windowStart" = "windowStart" - interval '6 minutes' where key like $1`, `%${conv}%`);
    const notes = () => P.appNotification.findMany({ where: { tenantId: { in: [tid, B.tid] }, title: { contains: "รออนุมัติ" } }, orderBy: { createdAt: "asc" } });
    const label = (id: string | null) => (id ? (who.get(id) ?? id) : "ทั้งร้าน");
    await P.aiNotifyPref.create({ data: { userId: owner2.id, tenantId: tid, kind: "approval", mode: "ALL" } });
    // คีย์ชื่อมีเบอร์/อีเมล + เนื้อข้อเสนอมีชื่อคน/ยอดเงิน (คลังความรู้ไม่รับเบอร์อยู่แล้ว)
    const kPii = await mkKey(tid, "Claude 0812345678 a@b.co");
    const p0 = net.push.length;
    const w1 = await tool(kPii.rawKey, "kb_create_article", { title: "ลดหนี้คุณสมชาย ยอด 5,000 บาท", body: "คุณสมชาย ค้าง 5,000 บาท" }, kPii.id);
    const conv = ((await proposalOf(pidOf(w1)))?.conversationId ?? "-") as string;
    const can: string[] = [];
    for (const u of [owner, owner2, manager, staff, staffNoAi, ownerB]) if ((await inboxMod.inboxForUser(u.id, { tenantId: tid, take: 100 })).some((i: Any) => i.id === pidOf(w1) && i.canApprove)) can.push(who.get(u.id)!);
    const push1 = net.push.slice(p0);
    const n1 = await notes();
    chk("HIDEAI-7.0", "ข้อเสนอเกิดจริง", !!pidOf(w1), w1);
    chk("HIDEAI-7.1", "คีย์: push + แจ้งในแอปถึง 'คนที่ inboxForUser ให้ canApprove' ชุดเดียวกันพอดี (มี OWNER ทั้งสองคน) · STAFF/ร้านอื่นไม่ได้", can.includes("owner") && can.includes("owner2") && !can.includes("staff") && !can.includes("ownerB") && JSON.stringify(pushTo(push1)) === JSON.stringify([...can].sort()) && JSON.stringify(n1.map((n: Any) => label(n.recipientUserId)).sort()) === JSON.stringify([...can].sort()) && n1.every((n: Any) => n.tenantId === tid), { can, push: pushTo(push1), notes: n1.map((n: Any) => label(n.recipientUserId)) });
    const text = push1.map((p) => `${p.title}\n${p.body}`).join("\n") + n1.map((n: Any) => `${n.title}\n${n.body}`).join("\n");
    chk("HIDEAI-7.2", 'ข้อความ "AI ภายนอก <ชื่อ> ส่งรายการรออนุมัติ 1 รายการ" · ไม่มีเบอร์/อีเมล/ยอดเงิน/ชื่อเรื่อง · ลิงก์ /secretary/inbox + tenantId ของร้าน', push1.every((p) => /^AI ภายนอก .+ ส่งรายการรออนุมัติ 1 รายการ$/.test(p.body) && p.data?.link === "/secretary/inbox" && p.data?.tenantId === tid) && push1.length > 0 && !/0812345678|678|@|5,000|สมชาย|ลดหนี้/.test(text) && !/ผู้ช่วย|Shark/i.test(text), { text, data: push1.map((p) => p.data) });
    for (let i = 0; i < 2; i++) await tool(kPii.rawKey, "kb_create_article", { title: `ต่อ ${i}`, body: "x" }, kPii.id);
    const n2 = await notes();
    chk("HIDEAI-7.3", "รวบ: อีก 2 รายการใน 5 นาที ⇒ ไม่มี push ใบใหม่ · แจ้งในแอปใบเดิมบอกยอดล่าสุด 3 รายการ (ไม่เพิ่มใบ)", net.push.length === p0 + push1.length && n2.length === n1.length && n2.every((n: Any) => / 3 รายการ$/.test(n.body)), { push: net.push.length - p0, n2: n2.map((n: Any) => n.body) });
    await clearWindow(conv);
    const p2 = net.push.length;
    await P.aiNotifyPref.updateMany({ where: { userId: owner2.id, kind: "approval" }, data: { mode: "OFF" } });
    await tool(kPii.rawKey, "kb_create_article", { title: "หลัง 5 นาที", body: "x" }, kPii.id);
    const push2 = net.push.slice(p2);
    chk("HIDEAI-7.4", "พ้น 5 นาที ⇒ push ใหม่ (4 รายการ) · คนที่ตั้งชนิด approval = OFF ไม่ได้รับ", push2.length > 0 && pushTo(push2).includes("owner") && !pushTo(push2).includes("owner2") && push2.every((p) => / 4 รายการ$/.test(p.body)), push2);
    // ห้องอื่นไม่ถูกรวบด้วยกัน + คำขออ่าน/คำขอที่ถูกปฏิเสธไม่แจ้ง
    const p3 = net.push.length;
    await tool(kGen.rawKey, "list_systems", {}, kGen.id);
    await tool(kGen.rawKey, "account_read_bill_image", { fileId: "x" }, kGen.id);
    const silent = net.push.length === p3;
    await tool(kGen.rawKey, "kb_create_article", { title: "คีย์อีกใบ", body: "x" }, kGen.id);
    chk("HIDEAI-7.5", "อ่าน/ถูกปฏิเสธ = ไม่แจ้ง · อีกห้อง (คีย์อีกใบ) แจ้งแยก", silent && net.push.length > p3 && net.push.slice(p3).every((p) => p.body.includes(KEY_NAME)), { silent, got: net.push.slice(p3) });
    // OAuth: เฉพาะคนที่เชื่อม
    const g = await mkGrant(staff, "ChatGPT ของพนักงาน");
    const p4 = net.push.length;
    const w5 = await tool(g.token, "kb_create_article", { title: "จาก OAuth", body: "x" });
    const push4 = net.push.slice(p4);
    chk("HIDEAI-7.6", "OAuth: ถึงคนที่เชื่อมคนเดียว (เจ้าของร้าน/ผู้จัดการไม่ได้รับ)", !!pidOf(w5) && JSON.stringify(pushTo(push4)) === JSON.stringify(["staff"]) && push4[0].body.includes("ChatGPT ของพนักงาน"), { push4, w5 });
    // OAuth ที่คนเชื่อมอนุมัติเองไม่ได้แล้ว = ไม่แจ้งใครเลย
    const notify: Any = await imp("@/lib/ai/external-proposal-notify").catch(() => null);
    await P.membership.updateMany({ where: { tenantId: tid, userId: staff.id }, data: { permissions: { "ai.chat.send": true } } });
    const p5 = net.push.length;
    const n5 = (await notes()).length;
    await clearWindow((await proposalOf(pidOf(w5)))!.conversationId);
    await notify?.notifyExternalProposals?.({ tenantId: tid, conversationId: (await proposalOf(pidOf(w5)))!.conversationId, proposalIds: [pidOf(w5)] });
    // ข้ามร้าน: เรียกด้วย tenant ผิด = ไม่แจ้ง
    await notify?.notifyExternalProposals?.({ tenantId: B.tid, conversationId: conv, proposalIds: [pidOf(w1)] });
    // ห้องปกติของคนในร้าน = ไม่ใช่ข้อเสนอจาก AI ภายนอก
    const plain = await P.aiConversation.create({ data: { id: `u~${owner.id}~${TAG}plain`, tenantId: tid, title: "ห้องปกติ" } });
    const pp = await P.aiProposal.create({ data: { tenantId: tid, conversationId: plain.id, kind: "kb_create_article", summary: "x", payload: {}, expiresAt: new Date(Date.now() + 3600_000) } });
    await notify?.notifyExternalProposals?.({ tenantId: tid, conversationId: plain.id, proposalIds: [pp.id] });
    chk("HIDEAI-7.7", "คนเชื่อมที่ถูกลดสิทธิ์จนอนุมัติไม่ได้ · tenant ไม่ตรงกับข้อเสนอ · ห้องที่ไม่ใช่ของ AI ภายนอก ⇒ ไม่แจ้งใคร", typeof notify?.notifyExternalProposals === "function" && net.push.length === p5 && (await notes()).length === n5, { fn: typeof notify?.notifyExternalProposals, push: net.push.slice(p5) });
    await P.membership.updateMany({ where: { tenantId: tid, userId: staff.id }, data: { permissions: { "ai.chat.send": true, "kb.*": true } } });
    // badge
    const badge = await M("secretary/badge");
    const appr = async (u: Who) => (await inboxMod.inboxForUser(u.id, { tenantId: tid, take: 100 })).filter((i: Any) => i.canApprove).length as number;
    const conv0 = await P.aiConversation.create({ data: { id: `u~${owner.id}~${TAG}unread`, tenantId: tid, title: "ห้องไม่อ่าน" } });
    await P.aiRoom.create({ data: { conversationId: conv0.id, tenantId: tid, startedById: owner.id, title: "ห้องไม่อ่าน" } });
    await P.aiMessage.create({ data: { tenantId: tid, conversationId: conv0.id, role: "ASSISTANT", content: "ตอบแล้ว" } });
    const unreadRooms = await P.aiRoom.count({ where: { tenantId: tid, startedById: owner.id, conversation: { lastReadAt: null, messages: { some: { role: "ASSISTANT" } } } } });
    const offN = await notifyMod.badgeTotalFor(owner.id, tid);
    const http = await js(await badge.GET(req(owner, "GET")));
    ON();
    const onN = await notifyMod.badgeTotalFor(owner.id, tid);
    OFF();
    const nOwner = await appr(owner);
    await P.aiProposal.updateMany({ where: { tenantId: tid, status: "PENDING" }, data: { status: "REJECTED" } });
    const offZero = await notifyMod.badgeTotalFor(owner.id, tid);
    chk("HIDEAI-7.8", "badge ไอคอน: รวมรออนุมัติที่คนนั้นกดได้ · สวิตช์ปิดไม่นับห้องเลขา · เปิดนับห้องเลขาด้วย", nOwner > 0 && unreadRooms > 0 && offN - offZero === nOwner && onN - offN === unreadRooms && http.j?.badge === offN, { nOwner, unreadRooms, offN, onN, offZero, http });
    chk("HIDEAI-7.9", "push แจ้งข้อเสนอแนบ badge ที่รวมรออนุมัติแล้ว", push2.filter((p) => pushTo([p])[0] === "owner").every((p) => typeof p.badge === "number" && p.badge >= 4), push2.map((p) => p.badge));
  });

  // ════════════════ HIDEAI-8 ════════════════
  await group("HIDEAI-8", "เครื่องมือ MCP ที่เคยเรียกโมเดล", async () => {
    await resetRate();
    const cust = await P.customer.create({ data: { tenantId: tid, memberSystemId: A.sys.MEMBER, name: "QC ลูกค้า" } });
    await P.memberReview.createMany({ data: [5, 2].map((rating) => ({ tenantId: tid, systemId: A.sys.MEMBER, customerId: cust.id, rating, body: rating > 3 ? "บริการดีมาก" : "รอนานไปหน่อย", status: "NEW", submittedAt: new Date() })) });
    const board = await P.kanbanBoard.create({ data: { tenantId: tid, systemId: A.sys.KANBAN, name: "บอร์ด QC" } });
    const col = await P.kanbanColumn.create({ data: { tenantId: tid, systemId: A.sys.KANBAN, boardId: board.id, name: "รอทำ" } });
    await P.appSystem.update({ where: { id: A.sys.KANBAN }, data: { settings: { integrations: { openTaskFromChat: { enabled: true, boardId: board.id, columnId: col.id } } } } });
    OFF();
    const c = await inbound("task", "อยากจองคอร์สดำน้ำ 2 คน ปลายเดือนนี้ครับ");
    const m0 = modelCalls();
    const t0 = await P.aiCreditTxn.count({ where: { tenantId: tid } });
    const rs = await tool(kMem.rawKey, "review_summary", {}, kMem.id);
    chk("HIDEAI-8.1", "review_summary ⇒ สรุปจากข้อมูลจริง (strengths/frequent/trend ไทย)", rs.j?.result?.isError === false && /บริการดีมาก/.test(rs.j.result.content[0].text) && /รอนาน/.test(rs.j.result.content[0].text) && /รีวิว/.test(rs.j.result.content[0].text), rs);
    // เครื่องมือนี้อ่านแชทลูกค้าด้วย ⇒ คีย์ของบอร์ดงานเรียกไม่ได้อยู่แล้ว (EXTRA_MODULE_TOOL_NEEDS ใน tool-access.ts — กติกาเดิม) · ทางที่ใช้ได้ = OAuth ในนามคน
    const kanKey = await tool(kKan.rawKey, "kanban_card_from_chat", { conversationId: c.conversationId }, kKan.id);
    ON();
    const kanKeyOn = await tool(kKan.rawKey, "kanban_card_from_chat", { conversationId: c.conversationId }, kKan.id);
    OFF();
    chk("HIDEAI-8.2k", "คีย์ของบอร์ดงานเรียก kanban_card_from_chat ⇒ คำตอบเดียวกันทั้งสองค่าของสวิตช์ (กติกาคีย์เดิม ไม่เกี่ยวกับสวิตช์)", JSON.stringify(kanKey.j?.result) === JSON.stringify(kanKeyOn.j?.result) && kanKey.j?.result?.structuredContent?.error?.code === "not_allowed", { kanKey, kanKeyOn });
    const gKan = await mkGrant(owner, "Claude kanban");
    const kc = await tool(gKan.token, "kanban_card_from_chat", { conversationId: c.conversationId });
    const kp = await proposalOf(pidOf(kc));
    const ap = kp ? await js(await approveRoute.POST(req(owner, "POST", { seenFull: true }), pr({ id: kp.id }))) : null;
    const card = await P.kanbanCard.findFirst({ where: { tenantId: tid, boardId: board.id } });
    chk("HIDEAI-8.2", "kanban_card_from_chat ⇒ ข้อเสนอพร้อมชื่อการ์ดจากตัวร่างที่ไม่ใช้โมเดล · ยืนยันแล้วเกิดการ์ดจริง", kp?.status === "PENDING" && String(kp?.payload?.title ?? kp?.payload?.input?.title ?? "").length > 0 && ap?.j?.ok === true && !!card, { kc, ap, card: !!card });
    chk("HIDEAI-8.3", "ทั้งสองตัวไม่เรียกโมเดล ไม่หักเครดิต", modelCalls() === m0 && (await P.aiCreditTxn.count({ where: { tenantId: tid } })) === t0, modelCalls() - m0);
    // อ่านรูปบิล: ทุกประตู
    const file = await P.accountAttachment.create({ data: { tenantId: tid, systemId: A.sys.ACCOUNT, fileName: "bill.jpg", fileUrl: "https://qc.invalid/bill.jpg", mimeType: "image/jpeg", sizeBytes: 10 } });
    const pdf = await P.accountAttachment.create({ data: { tenantId: tid, systemId: A.sys.ACCOUNT, fileName: "bill.pdf", fileUrl: "https://qc.invalid/bill.pdf", mimeType: "application/pdf", sizeBytes: 10 } });
    const accMcp: Any = await imp("@/app/api/v1/account/mcp/route");
    const rest: Any = await imp("@/app/api/v1/ai/tools/[name]/route");
    const skillsList: Any = await imp("@/app/api/v1/ai/skills/[id]/route");
    const grant = await mkGrant(owner, "Claude owner");
    const accCall = async (method: string, params: Any = {}) => {
      rl.resetRateLimit(`apiv1:${kAcc.id}`);
      return js(await accMcp.POST(new Request("http://qc.invalid/api/v1/account/mcp", { method: "POST", headers: { authorization: `Bearer ${kAcc.rawKey}`, "x-shark-system": A.sys.ACCOUNT, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method, params }) })));
    };
    const BILL = "account_read_bill_image";
    const doors = async () => {
      rl.resetRateLimit(`apiv1:${kAcc.id}`);
      const restRes = await js(await rest.POST(new Request(`http://qc.invalid/api/v1/ai/tools/${BILL}`, { method: "POST", headers: { authorization: `Bearer ${kAcc.rawKey}`, "content-type": "application/json" }, body: JSON.stringify({ args: { fileId: file.id } }) }), pr({ name: BILL })));
      rl.resetRateLimit(`apiv1:${kAcc.id}`);
      const sk = await js(await skillsList.GET(new Request("http://qc.invalid/api/v1/ai/skills/account_daily", { headers: { authorization: `Bearer ${kAcc.rawKey}` } }), pr({ id: "account_daily" })));
      return {
        listed: { key: (await names(kAcc.rawKey, kAcc.id)).includes(BILL), oauth: (await names(grant.token)).includes(BILL), account: ((await accCall("tools/list")).j?.result?.tools ?? []).some((t: Any) => t.name === BILL), skill: JSON.stringify(sk.j).includes(BILL) },
        others: { key: (await names(kAcc.rawKey, kAcc.id)).length, oauth: (await names(grant.token)).length },
        key: await tool(kAcc.rawKey, BILL, { fileId: file.id }, kAcc.id),
        oauth: await tool(grant.token, BILL, { fileId: file.id }),
        account: await accCall("tools/call", { name: BILL, arguments: { fileId: file.id } }),
        rest: restRes,
      };
    };
    const n0 = await P.aiProposal.count({ where: { tenantId: tid } });
    const off = await doors();
    const n1 = await P.aiProposal.count({ where: { tenantId: tid } });
    const msgOf = (r: Any) => String(r.j?.result?.content?.[0]?.text ?? r.j?.error?.message ?? r.j?.error ?? "");
    chk("HIDEAI-8.4", "ปิด: account_read_bill_image ไม่อยู่ในรายการทุกประตู (MCP คีย์ · OAuth · MCP บัญชี · สกิล REST)", Object.values(off.listed).every((v) => v === false), off.listed);
    chk("HIDEAI-8.5", "ปิด: เรียกแล้วปฏิเสธสุภาพเป็นไทย (คีย์ · OAuth · MCP บัญชี = isError · REST = 403) · ไม่มีข้อเสนอเกิด", [off.key, off.oauth, off.account].every((r) => r.j?.result?.isError === true && politeOff(msgOf(r))) && off.rest.status === 403 && politeOff(msgOf(off.rest)) && n0 === n1, { key: msgOf(off.key), oauth: msgOf(off.oauth), account: msgOf(off.account), rest: off.rest, n: n1 - n0 });
    const ib: Any = await imp("@/lib/modules/account/inbox-ai");
    const bills = [await ib.readBill({ tenantId: tid, systemId: A.sys.ACCOUNT }, file.id, { force: true }), await ib.readBill({ tenantId: tid, systemId: A.sys.ACCOUNT }, pdf.id, { force: true })];
    const files = await P.accountAttachment.findMany({ where: { id: { in: [file.id, pdf.id] } }, select: { aiStatus: true, aiReadAt: true } });
    chk("HIDEAI-8.6", "ปิด: readBill ⇒ SKIPPED ไม่เขียนสถานะลงไฟล์ (รูปและ PDF) — op REST inbox.read จึงตอบ 503 เดิม", bills.every((b) => b.status === "SKIPPED") && files.every((f: Any) => f.aiStatus === null && f.aiReadAt === null), { bills, files });
    ON();
    const on = await doors();
    chk("HIDEAI-8.on1", "เปิด: เครื่องมือกลับมาทุกประตู + เสนอได้ (PENDING) · จำนวนเครื่องมือต่างกันแค่ตัวนี้ตัวเดียว", Object.values(on.listed).every(Boolean) && !!pidOf(on.key) && !!pidOf(on.oauth) && on.rest.status === 200 && on.others.key - off.others.key === 1 && on.others.oauth - off.others.oauth === 1, { listed: on.listed, key: msgOf(on.key), rest: on.rest.status, on: on.others, off: off.others });
    OFF();
  });

  // ════════════════ HIDEAI-9 ════════════════
  await group("HIDEAI-9", "ค่าสวิตช์ให้หน้าจอ + เส้น AI ของแชทลูกค้า", async () => {
    const [me, detail, sug, trd, trm, ah, ais] = await Promise.all([M("me"), M("inbox/conversations/[id]"), M("inbox/conversations/[id]/ai-suggest"), M("inbox/conversations/[id]/translate-draft"), M("inbox/conversations/[id]/messages/[mid]/translate"), M("secretary/after-hours"), M("inbox/ai-settings")]);
    await resetRate();
    OFF();
    const c = await inbound("nine", "Hello, do you have a table for two?");
    const msg = await P.chatMessage.findFirst({ where: { conversationId: c.conversationId } });
    await P.aiSettings.upsert({ where: { tenantId: tid }, create: { tenantId: tid, afterHoursReply: true }, update: { afterHoursReply: true } });
    const shape: Any[] = [];
    for (const v of [undefined, "0", "1"]) {
      setSwitch(v);
      const m = await js(await me.GET(new Request("http://qc.invalid/api/mobile/me", { headers: { authorization: `Bearer ${owner.token}` } })));
      const d = await js(await detail.GET(req(owner, "GET", undefined, `inbox/conversations/${c.conversationId}?systemId=${A.sys.CHAT}`), pr({ id: c.conversationId })));
      shape.push({ v: String(v), own: m.j?.features?.ownAi, meOk: m.status === 200 && Array.isArray(m.j.memberships) && m.j.user?.id === owner.id, can: d.j?.conversation?.can });
    }
    OFF();
    chk("HIDEAI-9.1", "GET me: features.ownAi ตรงสวิตช์ (false/false/true) · ช่องเดิมครบ", shape.every((s, i) => s.meOk && s.own === (i === 2)), shape);
    chk("HIDEAI-9.2", "can.aiSuggest / can.translate = false (ไม่ใช่ undefined) เมื่อปิด · true เมื่อเปิด (ร้านเปิดทั้งสองค่า) · can อื่นไม่เปลี่ยน", shape.slice(0, 2).every((s) => s.can?.aiSuggest === false && s.can?.translate === false && s.can?.reply === true) && shape[2].can?.aiSuggest === true && shape[2].can?.translate === true && shape[2].can?.reply === true, shape);
    const m0 = modelCalls();
    const keep = JSON.stringify([await P.aiSettings.findUnique({ where: { tenantId: tid } }), await P.chatSetting.findUnique({ where: { systemId: A.sys.CHAT } }), await P.chatMessage.findUnique({ where: { id: msg.id } }), await P.aiCreditTxn.count({ where: { tenantId: tid } })]);
    const r = {
      sug: await js(await sug.POST(req(owner, "POST", { systemId: A.sys.CHAT }), pr({ id: c.conversationId }))),
      trd: await js(await trd.POST(req(owner, "POST", { systemId: A.sys.CHAT, body: "สวัสดี", targetLang: "en" }), pr({ id: c.conversationId }))),
      trm: await js(await trm.POST(req(owner, "POST", { systemId: A.sys.CHAT }), pr({ id: c.conversationId, mid: msg.id }))),
      ah: await js(await ah.PUT(req(owner, "PUT", { reply: false }))),
      ais: await js(await ais.PUT(req(owner, "PUT", { systemId: A.sys.CHAT, aiSuggestEnabled: false, translateEnabled: false, staffLang: "en" }))),
    };
    const after = JSON.stringify([await P.aiSettings.findUnique({ where: { tenantId: tid } }), await P.chatSetting.findUnique({ where: { systemId: A.sys.CHAT } }), await P.chatMessage.findUnique({ where: { id: msg.id } }), await P.aiCreditTxn.count({ where: { tenantId: tid } })]);
    const no = (x: Any) => x.j?.ok !== true && x.j?.error === "ai_disabled" && politeOff(x.j?.message ?? x.j?.reason);
    chk("HIDEAI-9.3", "ปิด: ai-suggest · translate-draft · messages/translate · after-hours PUT · ai-settings PUT ⇒ ปฏิเสธ (ai_disabled + ไทย) · ค่าตั้ง/ข้อความ/เครดิตไม่เปลี่ยน · ไม่เรียกโมเดล", Object.values(r).every(no) && keep === after && modelCalls() === m0, { r, same: keep === after });
    ON();
    await resetRate();
    const on = { trd: await js(await trd.POST(req(owner, "POST", { systemId: A.sys.CHAT, body: "สวัสดี", targetLang: "en" }), pr({ id: c.conversationId }))), ah: await js(await ah.PUT(req(owner, "PUT", { reply: false }))), ais: await js(await ais.PUT(req(owner, "PUT", { systemId: A.sys.CHAT, aiSuggestEnabled: true, translateEnabled: true, staffLang: "th" }))) };
    chk("HIDEAI-9.on1", "เปิด: แปลร่างได้ · ตั้งค่า after-hours/ai-settings ได้เหมือนเดิม", on.trd.j?.ok === true && on.ah.status === 200 && on.ah.j?.reply === false && on.ais.status === 200, on);
    OFF();
  });
} finally {
  OFF();
  for (const t of tenants) await purgeTenant(t).catch((e) => console.log("  ⚠️ ลบร้านข้อสอบไม่สำเร็จ", t, String(e).slice(0, 200)));
  await P.authToken.deleteMany({ where: { email: { startsWith: TAG } } }).catch(() => undefined);
  for (const u of users) {
    await P.pushDevice.deleteMany({ where: { userId: u } }).catch(() => undefined);
    await P.aiNotifyPref.deleteMany({ where: { userId: u } }).catch(() => undefined);
    await P.user.delete({ where: { id: u } }).catch((e: Any) => console.log("  ⚠️ ลบผู้ใช้ข้อสอบไม่สำเร็จ", u, String(e).slice(0, 160)));
  }
  await prisma.$disconnect();
}

// ════════════════ HIDEAI-10 ════════════════
if (REGRESSION) {
  console.log("\n── HIDEAI-10 · ถดถอย ──");
  const run = (file: string, sw: string | undefined) => {
    const env: NodeJS.ProcessEnv = { ...process.env, QC_ENV_FILE: ".env.qc" };
    delete env.LEKHA_OWN_AI;
    if (sw !== undefined) env.LEKHA_OWN_AI = sw;
    const r = spawnSync("pnpm", ["exec", "tsx", `scripts/${file}`], { cwd: ROOT, encoding: "utf8", env, timeout: 1_200_000, maxBuffer: 256 * 1024 * 1024 });
    const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
    const reds = out.split("\n").filter((l) => /❌/.test(l)).map((l) => l.trim().slice(0, 300));
    chk(`HIDEAI-10.${file.replace(/^qc-|\.mts$/g, "")}${sw === undefined ? "" : "@1"}`, `${file} (สวิตช์${sw === undefined ? "ปิด" : "เปิด"}) ผ่าน`, r.status === 0 && reds.length === 0, `exit ${r.status} · ${reds.slice(0, 6).join(" | ")} · ${out.trim().split("\n").slice(-3).join(" / ")}`);
  };
  for (const f of ["qc-mcp-platform.mts", "qc-mcp-oauth.mts", "qc-account-api-mcp.mts", "qc-mobile-inbox-mcp.mts", "qc-ai-proposals.mts"]) run(f, undefined); // qc-mobile-cards-server รันไม่ได้บนฐานนี้ (ชุดนั้นล็อกไว้กับ Postgres ในเครื่องเท่านั้น)
  for (const f of ["qc-ai.mts", "qc-mobile-chat.mts", "qc-ai-schedule.mts", "qc-chat-translate.mts"]) run(f, "1");
}

const red = cks.filter((c) => !c.ok);
console.log(`\nqc-hide-own-ai: ${cks.length - red.length}/${cks.length} ผ่าน · แดง ${red.length}${only.length ? ` (เฉพาะ ${only.join(" ")})` : ""}`);
if (net.other.length) console.log(`  (เครือข่ายอื่นที่ถูกกั้น: ${[...new Set(net.other)].join(", ")})`);
console.log("JSON_SUMMARY " + JSON.stringify({ total: cks.length, passed: cks.length - red.length, failed: red.map((c) => c.id) }));
process.exit(red.length ? 1 : 0);
