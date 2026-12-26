// QC — Leka MCP phase 1: ปลายทาง MCP กลาง /api/v1/mcp (src/lib/mcp/*) · ไม่มีโมเดลจริง · ไม่ออกเครือข่าย (เรียก route ในโปรเซส)
//   P  โปรโตคอล: initialize/เจรจารุ่น · ping · หัวรุ่น · notification · batch · GET/DELETE 405 · 401 · คีย์ไม่เปิด MCP · คีย์ถูกเพิกถอน
//   Q  ความเท่ากับประตู REST `/api/v1/ai/tools/<name>`: ทุกเครื่องมือในทะเบียน × คีย์กลาง · คีย์ของโมดูล 5 ใบ · คีย์ผูกระบบไม่มี scope
//      (REST "ผ่านด่าน" = ส่ง body ที่ไม่ใช่ JSON แล้วได้ 400 — ด่านทุกข้อของ route อยู่ก่อนการอ่าน body ⇒ ไม่มีผลข้างเคียง)
//      listed == ผ่าน REST ∩ ระบบที่ร้านเปิด · ไม่ listed ⇒ tools/call ถูกปฏิเสธ · ห้องประชุม (meeting_*) ไม่มีวันเห็น/เรียกได้
//   A  ระดับต่อระบบ OFF/READ · ร้านที่ไม่เปิดระบบ · ?skills= / ?mode=read (ทั้ง list และ call)
//   T  อ่าน = ข้อมูล · เขียน = ข้อเสนอ PENDING 1 ใบในห้องของคีย์ · annotations อ่าน/เขียน/อันตราย · ชื่อ ≤ 64 ไม่ซ้ำ
//   X  ข้ามร้าน (อาร์กิวเมนต์ไม่ใช่อำนาจ)
//   L  บันทึกการเรียก (ok/ปฏิเสธ/ล้ม) · ปิดบังเบอร์/อีเมล/เลข 13 หลัก · intent เก็บแต่ไม่ถึงเครื่องมือ · บันทึกล้มไม่ทำให้คำขอล้ม
//   F  แจ้งทีม Leka: เปิดเรื่อง · เลขเรื่อง · กันซ้ำ · ปิดบัง · เพดาน · leka_case_status ข้ามร้าน
//   E  เก็บปัญหาอัตโนมัติ: error ภายใน → เรื่องเดียว · ครั้งที่สองใช้เรื่องเดิม
//   R  เพดานอัตรา (ถังเดียวกับ REST /api/v1/ai/*) → 429 + Retry-After
//   รอบแก้ MCP (19 ธ.ค.): W ข้อเสนอจากห้องคีย์บนแผงผู้ช่วยเว็บ (A1) · S สวิตช์ MCP ของคนไม่มีสิทธิ์ (A2) · A3/A4 · B1–B9 (ดูรหัสข้อ)
//      เรียก server action จริง (loadAiChatAction · confirmProposalAction · setKeyMcpGeneralAction · loadNavBadgesAction) ด้วย session ปลอม
//      (requireTenant ใน require.cache — แบบ qc-hf-inventory-authz) + next/cache ปลอม
// รัน: bash scripts/iso.sh bash -c 'set -a; . ./.env.qc.local; set +a; QC_ENV_FILE=.env.qc.local bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-mcp-platform.mts'
process.env.SHARK_AI_MOCK = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-mcp-platform");
// ── session ปลอม + next/cache (ต้องมาก่อน import โมดูลที่เรียก requireTenant) ──
const { createRequire } = await import("node:module");
const { resolve: resolvePath } = await import("node:path");
type Sess = { tenantId: string; userId: string; role: "OWNER" | "MANAGER" | "STAFF"; permissions: Record<string, unknown> };
const SESSION: Sess = { tenantId: "", userId: "", role: "OWNER", permissions: {} };
const nreq = createRequire(import.meta.url);
const putModule = (absPath: string, exports: Record<string, unknown>) => {
  nreq.cache[absPath] = { id: absPath, filename: absPath, path: resolvePath(absPath, ".."), loaded: true, exports, children: [], paths: [] } as never;
};
putModule(resolvePath(import.meta.dirname, "..", "src/lib/core/context.ts"), {
  requireTenant: async () => ({
    user: { id: SESSION.userId, email: "qc-mcpp@example.com", name: "QC" },
    memberships: [],
    active: { tenantId: SESSION.tenantId, userId: SESSION.userId, tenant: { id: SESSION.tenantId, name: "QC", status: "ACTIVE" }, role: SESSION.role, unitAccess: ["*"], permissions: SESSION.permissions },
  }),
  requireAuth: async () => ({ user: { id: SESSION.userId }, memberships: [], active: null }),
  requireMembership: async () => ({}),
  getAuth: async () => null,
});
putModule(nreq.resolve("next/cache"), { revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: <T,>(f: T) => f });
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${String(a).slice(0, 600)}`}`);
};
const purgeTenant = async (tenantId: string) => {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name);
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
};
const LIVE_TYPES = ["BOOKING", "MEMBER", "POINT", "REWARD", "COUPON", "MEETING", "ACCOUNT", "KANBAN", "CHAT", "CRM", "INVENTORY"] as const;
const tenants: string[] = [];
const users: string[] = [];
const report: Record<string, unknown> = {};
try {
  const ak: Any = await import("@/lib/api-keys/service" as string);
  const scopesMod: Any = await import("@/lib/api-keys/scopes" as string);
  const rl: Any = await import("@/lib/core/rate-limit" as string);
  const route: Any = await import("@/app/api/v1/mcp/route" as string);
  const restTool: Any = await import("@/app/api/v1/ai/tools/[name]/route" as string);
  const tools: Any = await import("@/lib/ai/tools" as string);
  const skills: Any = await import("@/lib/ai/skills" as string);
  const kt: Any = await import("@/lib/ai/kind-tables" as string);
  const access: Any = await import("@/lib/ai/tool-access" as string);
  const mcpTools: Any = await import("@/lib/mcp/tools" as string);
  const mask: Any = await import("@/lib/mcp/mask" as string);
  const fb: Any = await import("@/lib/mcp/feedback" as string);
  const stage: Any = await import("@/lib/support/stage" as string);
  const aiActions: Any = await import("@/lib/ai/actions" as string);
  const settingsActions: Any = await import("@/app/app/settings/api/actions" as string);
  const supportActions: Any = await import("@/lib/support/actions" as string);
  const asOwner = (shop: Any) => Object.assign(SESSION, { tenantId: shop.tid, userId: shop.owner.id, role: "OWNER", permissions: {} });

  const mkShop = async (label: string, types: readonly string[]) => {
    for (const old of await prisma.tenant.findMany({ where: { name: label }, select: { id: true } })) await purgeTenant(old.id);
    const tid = (await prisma.tenant.create({ data: { name: label, slug: `qc-mcpp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, status: "ACTIVE", enabledModules: [] } })).id as string;
    tenants.push(tid);
    const owner = await prisma.user.create({ data: { email: `qc-mcpp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@qc.local`, name: `เจ้าของ ${label}` } });
    users.push(owner.id);
    await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
    const sys: Record<string, string> = {};
    for (const t of types) sys[t] = (await prisma.appSystem.create({ data: { tenantId: tid, type: t as Any, name: `${t} ${label}` } })).id;
    return { tid, owner, sys };
  };
  const A = await mkShop("QC Leka MCP ร้าน A", LIVE_TYPES);
  const B = await mkShop("QC Leka MCP ร้าน B", ["MEMBER", "KANBAN"]);
  const enable = (id: string, on = true) => prisma.apiKey.update({ where: { id }, data: { mcpEnabledAt: on ? new Date() : null } });

  const kGen = await ak.createApiKey({ tenantId: A.tid }, "ผู้ช่วยกลางของร้าน");
  const scopedKeys: Record<string, Any> = {
    account: await ak.createApiKey({ tenantId: A.tid }, "คีย์บัญชี", { scopes: [...scopesMod.ACCOUNT_SCOPE_KEYS], systemId: A.sys.ACCOUNT }),
    kanban: await ak.createApiKey({ tenantId: A.tid }, "คีย์บอร์ดงาน", { scopes: [...scopesMod.KANBAN_SCOPE_KEYS] }),
    member: await ak.createApiKey({ tenantId: A.tid }, "คีย์สมาชิก", { scopes: [...scopesMod.MEMBER_SCOPE_KEYS] }),
    crm: await ak.createApiKey({ tenantId: A.tid }, "คีย์ CRM", { scopes: [...scopesMod.CRM_SCOPE_KEYS] }),
    pos: await ak.createApiKey({ tenantId: A.tid }, "คีย์ POS", { scopes: [...scopesMod.POS_SCOPE_KEYS] }),
  };
  const kBound = await ak.createApiKey({ tenantId: A.tid }, "คีย์ผูกระบบไม่มีขอบเขต", { systemId: A.sys.KANBAN });
  const kOff = await ak.createApiKey({ tenantId: A.tid }, "คีย์ยังไม่เปิด MCP");
  const kGenB = await ak.createApiKey({ tenantId: B.tid }, "ผู้ช่วยร้าน B");
  for (const k of [kGen, kBound, kGenB, ...Object.values(scopedKeys)]) await enable(k.id);

  let rid = 0;
  const call = async (key: string | null, method: string, params: Any = {}, opt: { headers?: Record<string, string>; httpMethod?: string; raw?: unknown; notify?: boolean; query?: string; keyId?: string } = {}) => {
    if (opt.keyId) rl.resetRateLimit(`apiv1:${opt.keyId}`);
    const body = opt.raw !== undefined ? opt.raw : { jsonrpc: "2.0", ...(opt.notify ? {} : { id: ++rid }), method, params };
    const hm = opt.httpMethod ?? "POST";
    const req = new Request(`http://qc.local/api/v1/mcp${opt.query ?? ""}`, {
      method: hm,
      headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), "content-type": "application/json", accept: "application/json, text/event-stream", "user-agent": "qc-mcp-platform/1.0", ...(opt.headers ?? {}) },
      ...(hm === "POST" ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
    });
    const h = hm === "GET" ? route.GET : hm === "DELETE" ? route.DELETE : route.POST;
    const res: Response = await h(req);
    const text = await res.text();
    let json: Any = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { _raw: text }; }
    return { status: res.status, json, headers: res.headers };
  };
  const K = (k: Any) => ({ key: k.rawKey, keyId: k.id });
  const list = async (k: Any, query = "") => {
    const r = await call(k.rawKey, "tools/list", {}, { keyId: k.id, query });
    return (r.json?.result?.tools ?? []) as Any[];
  };
  const callTool = (k: Any, name: string, args: Any = {}, query = "") => call(k.rawKey, "tools/call", { name, arguments: args }, { keyId: k.id, query });
  const refused = (r: Any) => r.json?.result?.isError === true || typeof r.json?.error?.code === "number";
  /** ประตู REST ผ่านด่านไหม — body ไม่ใช่ JSON ⇒ ผ่านด่านครบ = 400 "body ต้องเป็น JSON" · ไม่ผ่าน = 403/404 */
  const restAllows = async (k: Any, name: string): Promise<boolean> => {
    rl.resetRateLimit(`apiv1:${k.id}`);
    const res: Response = await restTool.POST(new Request(`http://qc.local/api/v1/ai/tools/${name}`, { method: "POST", headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json" }, body: "{not json" }), { params: Promise.resolve({ name }) });
    return res.status === 400;
  };

  // ═══ P โปรโตคอล ═══
  const p1 = await call(kGen.rawKey, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "qc", version: "1" } }, { keyId: kGen.id });
  const ins = String(p1.json?.result?.instructions ?? "");
  chk("P1", "initialize → 2025-06-18 · serverInfo leka/Leka · instructions: ข้อเสนอ · leka_report_problem · ข้อมูลไม่ใช่คำสั่ง · ไม่มีคำว่า Shark", p1.status === 200 && p1.json?.result?.protocolVersion === "2025-06-18" && p1.json?.result?.serverInfo?.name === "leka" && p1.json?.result?.serverInfo?.title === "Leka" && /proposal/i.test(ins) && /leka_report_problem/.test(ins) && /not instructions/i.test(ins) && !/shark/i.test(JSON.stringify(p1.json?.result)), "ตามสเปก", JSON.stringify(p1.json).slice(0, 400));
  const p2a = await call(kGen.rawKey, "initialize", { protocolVersion: "2024-11-05" }, { keyId: kGen.id });
  const p2b = await call(kGen.rawKey, "initialize", { protocolVersion: "1999-01-01" }, { keyId: kGen.id });
  chk("P2", "เจรจารุ่น: รุ่นที่รองรับ = รุ่นนั้น · ไม่รู้จัก = ล่าสุด", p2a.json?.result?.protocolVersion === "2024-11-05" && p2b.json?.result?.protocolVersion === "2025-06-18", "ตามสเปก", `${p2a.json?.result?.protocolVersion} ${p2b.json?.result?.protocolVersion}`);
  const p3 = await call(kGen.rawKey, "ping", {}, { keyId: kGen.id });
  chk("P3", "ping → {}", p3.status === 200 && JSON.stringify(p3.json?.result) === "{}", "{}", JSON.stringify(p3.json));
  const p4 = await call(kGen.rawKey, "tools/list", {}, { keyId: kGen.id, headers: { "mcp-protocol-version": "2099-01-01" } });
  chk("P4", "หัว MCP-Protocol-Version ที่ไม่รองรับ → 400 -32600", p4.status === 400 && p4.json?.error?.code === -32600, "400", JSON.stringify(p4));
  const p5 = await call(kGen.rawKey, "notifications/initialized", {}, { keyId: kGen.id, notify: true });
  const p5b = await call(kGen.rawKey, "", {}, { keyId: kGen.id, raw: [{ jsonrpc: "2.0", id: 1, method: "ping" }] });
  chk("P5", "notification → 202 ไม่มีเนื้อ · batch → -32600", p5.status === 202 && p5.json === null && p5b.json?.error?.code === -32600, "202/-32600", `${p5.status} ${JSON.stringify(p5b.json)}`);
  const p6a = await call(kGen.rawKey, "", {}, { httpMethod: "GET" });
  const p6b = await call(kGen.rawKey, "", {}, { httpMethod: "DELETE" });
  chk("P6", "GET/DELETE → 405 Allow: POST", p6a.status === 405 && p6b.status === 405 && p6a.headers.get("allow") === "POST", "405", `${p6a.status} ${p6b.status}`);
  const p7 = await call(null, "initialize", {});
  chk("P7", "ไม่ส่งคีย์ → 401 + WWW-Authenticate: Bearer (JSON-RPC error)", p7.status === 401 && /Bearer/.test(p7.headers.get("www-authenticate") ?? "") && p7.json?.error?.code === -32001, "401", `${p7.status} ${JSON.stringify(p7.json)}`);
  const p8 = await call(kOff.rawKey, "tools/list", {}, { keyId: kOff.id });
  chk("P8", "คีย์ที่ยังไม่เปิด MCP → 403 mcp_not_enabled (บอกที่เปิดเป็นไทย · ไม่มี Shark)", p8.status === 403 && p8.json?.error?.data?.code === "mcp_not_enabled" && /ตั้งค่า/.test(p8.json?.error?.message ?? "") && !/shark/i.test(p8.json?.error?.message ?? ""), "403", JSON.stringify(p8.json));
  const p9 = await call(kGen.rawKey, "resources/list", {}, { keyId: kGen.id });
  const p9b = await call(kGen.rawKey, "", {}, { keyId: kGen.id, raw: "{bad json" });
  chk("P9", "method ที่ไม่รองรับ → -32601 · JSON ผิด → -32700", p9.json?.error?.code === -32601 && p9b.json?.error?.code === -32700, "-32601/-32700", `${JSON.stringify(p9.json)} ${JSON.stringify(p9b.json)}`);
  const p10 = await call(scopedKeys.account.rawKey, "tools/list", {}, { keyId: scopedKeys.account.id, headers: { "x-leka-system": A.sys.KANBAN } });
  chk("P10", "คีย์ผูกระบบ + หัวระบบอื่น → 403 system_mismatch (กติกาเดียวกับ REST)", p10.status === 403 && p10.json?.error?.data?.code === "system_mismatch", "403", JSON.stringify(p10.json));

  // ═══ B5 ตัวกรอง URL ผิดรูป → 400 ═══
  const badQs = ["?mode=write", "?mode=", "?mode=read&mode=read", "?skills=booking&skills=chat", "?Mode=read", "?Skills=booking", "?skills=booking,nope", "?skills=", "?MODE=read"];
  const b5 = await Promise.all(badQs.map(async (q) => [q, await call(kGen.rawKey, "tools/list", {}, { keyId: kGen.id, query: q })] as const));
  const b5init = await call(kGen.rawKey, "initialize", { protocolVersion: "2025-06-18" }, { keyId: kGen.id, query: "?skills=nope" });
  const b5ok = await call(kGen.rawKey, "tools/list", {}, { keyId: kGen.id, query: "?skills=booking,core&mode=read&other=1" });
  chk("B5", `ตัวกรองผิดรูปทุกแบบ (${badQs.join(" ")}) → 400 JSON-RPC bad_filter พร้อมรายการค่าที่ใช้ได้ · initialize ก็ 400 · รูปถูก (+พารามิเตอร์อื่น) = 200`, b5.every(([, r]) => r.status === 400 && r.json?.error?.data?.code === "bad_filter" && typeof r.json?.error?.message === "string") && /booking/.test(b5.find(([q]) => q === "?skills=booking,nope")?.[1].json?.error?.message ?? "") && /read/.test(b5[0][1].json?.error?.message ?? "") && b5init.status === 400 && b5ok.status === 200 && (b5ok.json?.result?.tools ?? []).length > 3, "400", JSON.stringify(b5.map(([q, r]) => [q, r.status, r.json?.error?.message?.slice(0, 80)])));

  // ═══ B6 หัวระบบสองหัวไม่ตรงกัน ═══
  const b6 = await call(kGen.rawKey, "tools/list", {}, { keyId: kGen.id, headers: { "x-leka-system": A.sys.KANBAN, "x-shark-system": A.sys.MEMBER } });
  const b6same = await call(kGen.rawKey, "tools/list", {}, { keyId: kGen.id, headers: { "x-leka-system": A.sys.KANBAN, "x-shark-system": A.sys.KANBAN } });
  chk("B6", "X-Leka-System ≠ X-Shark-System → 403 system_mismatch · สองหัวค่าเดียวกัน = ผ่าน", b6.status === 403 && b6.json?.error?.data?.code === "system_mismatch" && b6same.status === 200, "403", `${b6.status} ${JSON.stringify(b6.json)} ${b6same.status}`);

  // ═══ T รูปรายการ ═══
  const gl = await list(kGen);
  const names = gl.map((t) => t.name);
  const reg = tools.toolRegistry() as Any[];
  chk("T1", "ทุกชื่อ ≤ 64 ตัว · ตรงรูป ^[a-zA-Z0-9_-]+$ · ไม่ซ้ำ (ทั้งทะเบียนด้วย)", names.every((n: string) => /^[a-zA-Z0-9_-]{1,64}$/.test(n)) && new Set(names).size === names.length && reg.every((t) => mcpTools.TOOL_NAME_RE.test(t.def.name)), "ผ่าน", JSON.stringify(reg.map((t) => t.def.name).filter((n: string) => !mcpTools.TOOL_NAME_RE.test(n))));
  chk("T2", "ทุกเครื่องมือมี name/title/description/inputSchema(object + intent)/annotations ครบ · ไม่มีคำว่า SHARK ในคำอธิบาย", gl.every((t) => t.title && t.description && t.inputSchema?.type === "object" && t.inputSchema?.properties?.intent?.type === "string" && typeof t.annotations?.readOnlyHint === "boolean" && typeof t.annotations?.destructiveHint === "boolean" && typeof t.annotations?.idempotentHint === "boolean" && typeof t.annotations?.openWorldHint === "boolean") && !gl.some((t) => /\bshark\b/i.test(`${t.title} ${t.description}`)), "ครบ", JSON.stringify(gl.find((t) => !t.inputSchema?.properties?.intent || /\bshark\b/i.test(t.description)))?.slice(0, 300));
  const regDef = reg.find((t) => t.def.name === "kb_create_article")?.def;
  chk("T3", "สคีมาภายในของผู้ช่วยในแอปไม่ถูกแตะ (ไม่มี intent ในทะเบียน)", !!regDef && !("intent" in ((regDef.parameters as Any).properties ?? {})), "ไม่มี", JSON.stringify(regDef?.parameters).slice(0, 200));
  const tRead = gl.find((t) => t.name === "list_systems");
  const tWrite = gl.find((t) => t.name === "kb_create_article");
  const tDest = gl.find((t) => t.annotations?.destructiveHint === true);
  const destKind = tDest ? access.HAND_ACTION_KIND[tDest.name] : null;
  chk("T4", "annotations: อ่าน (list_systems) = readOnly+idempotent · เขียน (kb_create_article) = !readOnly !destructive !idempotent + คำอธิบายบอกว่าเป็นข้อเสนอ · อันตราย = kind อยู่ใน DESTRUCTIVE_KINDS", tRead?.annotations?.readOnlyHint === true && tRead?.annotations?.idempotentHint === true && tRead?.annotations?.destructiveHint === false && tWrite?.annotations?.readOnlyHint === false && tWrite?.annotations?.destructiveHint === false && tWrite?.annotations?.idempotentHint === false && /proposal/i.test(tWrite?.description ?? "") && !!tDest && !!destKind && kt.DESTRUCTIVE_KINDS.has(destKind), "ตามทะเบียน", JSON.stringify({ r: tRead?.annotations, w: tWrite?.annotations, d: tDest?.name, destKind }));
  const accList = await list(scopedKeys.account);
  const aops: Any = await import("@/lib/ai/account-ops" as string);
  // รอบแก้ท้าย ▸ "อันตราย" ของบัญชี = op kind danger **หรือ** งานที่ย้อนกลับไม่ได้ตามรั้วบัญชี (irreversibleCategoryOf — การ์ดยืนยันสองชั้น เช่น ออกเลขที่เอกสาร)
  const fenceMod: Any = await import("@/lib/ai/account-fence" as string);
  const accReg: Any = await import("@/lib/modules/account/api/registry" as string);
  const irreversibleTool = (i: Any) => { const op = (accReg.ACCOUNT_OPS as Any[]).find((o) => o.id === i.opId); return !!op && i.write && fenceMod.irreversibleCategoryOf(op) !== null; };
  const accDanger = (aops.accountToolInfos() as Any[]).filter((i) => i.danger || irreversibleTool(i)).map((i) => i.name);
  const accRead = (aops.accountToolInfos() as Any[]).filter((i) => !i.write && !i.batch).map((i) => i.name);
  const t5bad = [...accList.filter((t) => accDanger.includes(t.name) && !(t.annotations.destructiveHint && !t.annotations.readOnlyHint)), ...accList.filter((t) => accRead.includes(t.name) && !t.annotations.readOnlyHint), ...accList.filter((t) => !accDanger.includes(t.name) && t.annotations.destructiveHint)].map((t) => `${t.name}:${JSON.stringify(t.annotations)}`);
  chk("T5", "คีย์บัญชี: เครื่องมือ danger ของทะเบียน + งานที่ย้อนกลับไม่ได้ (เช่น account_issue_document) = destructiveHint (และไม่มีตัวอื่น) · เครื่องมืออ่าน = readOnlyHint", accList.length > 0 && accList.filter((t) => accDanger.includes(t.name)).length > 0 && t5bad.length === 0, "ตามทะเบียน", `${accList.length} ${t5bad.slice(0, 6).join(" ")}`);
  chk("T6", "เครื่องมือแจ้งทีม 3 ตัวอยู่ในรายการ (leka_report_problem · leka_request_feature · leka_case_status)", ["leka_report_problem", "leka_request_feature", "leka_case_status"].every((n) => names.includes(n)), "มี", names.filter((n: string) => n.startsWith("leka_")).join(","));

  // ── ขนาดรายการ (รายงาน) ──
  const sizeOf = (ts: Any[]) => ({ tools: ts.length, approxTokens: mcpTools.listTokens(ts), bytes: Buffer.byteLength(JSON.stringify(ts)) });
  report.general13 = sizeOf(gl);
  for (const [m, k] of Object.entries(scopedKeys)) report[`scoped_${m}`] = sizeOf(await list(k));
  report.bound_noscope = sizeOf(await list(kBound));
  report.general_skills_booking_chat = sizeOf(await list(kGen, "?skills=booking,chat"));
  report.general_mode_read = sizeOf(await list(kGen, "?mode=read"));
  console.log(`  ℹ️ ขนาดรายการ: ${JSON.stringify(report)}`);

  // ═══ Q ความเท่ากับประตู REST ═══
  const openSkills = (types: string[]) => new Set((skills.skillsForTenant(types) as Any[]).map((s) => s.id));
  const openA = openSkills([...LIVE_TYPES]);
  const sysOpen = (n: string) => mcpTools.skillIdOf(n) === "core" || openA.has(mcpTools.skillIdOf(n));
  const parityKeys: [string, Any][] = [["general", kGen], ...Object.entries(scopedKeys).map(([m, k]) => [`scoped:${m}`, k] as [string, Any]), ["bound-noscope", kBound]];
  for (const [label, k] of parityKeys) {
    const listed = new Set((await list(k)).map((t) => t.name).filter((n: string) => !n.startsWith("leka_")));
    const mismatch: string[] = [];
    const leaked: string[] = [];
    let restCount = 0;
    for (const t of reg) {
      const n = t.def.name as string;
      const rest = await restAllows(k, n);
      if (rest) restCount++;
      const expected = rest && sysOpen(n) && !mcpTools.MCP_EXCLUDED_TOOLS.has(n);
      if (listed.has(n) !== expected) mismatch.push(`${n}(rest=${rest},listed=${listed.has(n)})`);
      if (listed.has(n) && !rest) leaked.push(n);
      if (!listed.has(n)) {
        const p0 = await prisma.aiProposal.count({ where: { tenantId: A.tid } });
        const r = await callTool(k, n, {});
        if (!refused(r) || (await prisma.aiProposal.count({ where: { tenantId: A.tid } })) !== p0) leaked.push(`call:${n}`);
      }
    }
    chk(`Q-${label}`, `${label}: รายการ MCP = ผ่านประตู REST ∩ ระบบที่เปิด (ทั้งทะเบียน ${reg.length} ตัว · REST ผ่าน ${restCount} · MCP ${listed.size}) · ตัวที่ไม่อยู่ในรายการเรียกแล้วถูกปฏิเสธ ไม่มีข้อเสนอ`, mismatch.length === 0 && leaked.length === 0, "เท่ากัน", `mismatch=${mismatch.slice(0, 8).join(" ")} leaked=${leaked.slice(0, 8).join(" ")}`);
  }
  const meeting = reg.map((t) => t.def.name as string).filter((n) => n.startsWith("meeting_"));
  let meetingSeen = false;
  for (const [, k] of parityKeys) {
    const l = new Set((await list(k)).map((t) => t.name));
    if (meeting.some((n) => l.has(n))) meetingSeen = true;
    const r = await callTool(k, "meeting_list_channels", {});
    if (!refused(r)) meetingSeen = true;
  }
  chk("Q-meeting", `เครื่องมือห้องประชุม ${meeting.length} ตัว (ของ "คน" เท่านั้น) ไม่อยู่ในรายการของคีย์ใดเลย และเรียกไม่ได้ — ร้านเปิดระบบ MEETING อยู่`, meeting.length > 0 && !meetingSeen, "ไม่เห็น", String(meetingSeen));

  // ═══ A ระดับต่อระบบ · ระบบที่ไม่เปิด · ตัวกรอง URL ═══
  await prisma.aiSystemAccess.createMany({ data: [{ tenantId: A.tid, module: "kb", level: "OFF", setById: A.owner.id }, { tenantId: A.tid, module: "coupon", level: "READ", setById: A.owner.id }] });
  const la = new Set((await list(kGen)).map((t) => t.name));
  const a1call = await callTool(kGen, "kb_list_articles", {});
  const a1w = await callTool(kGen, "coupon_set_active", { code: "X", active: false });
  chk("A1", "ระดับ OFF (kb) = ไม่เห็น/เรียกไม่ได้ · READ (coupon) = อ่านได้ เขียนไม่ได้", !la.has("kb_list_articles") && !la.has("kb_create_article") && la.has("coupon_list") && !la.has("coupon_set_active") && refused(a1call) && refused(a1w), "ตามระดับ", JSON.stringify({ kb: la.has("kb_list_articles"), cl: la.has("coupon_list"), cs: la.has("coupon_set_active"), a1call: a1call.json?.result?.content?.[0]?.text }));
  await prisma.aiSystemAccess.deleteMany({ where: { tenantId: A.tid } });
  const lb = new Set((await list(kGenB)).map((t) => t.name));
  const b1 = await callTool(kGenB, "coupon_list", {});
  chk("A2", "ร้าน B ไม่เปิดระบบคูปอง/นัดหมาย → ไม่เห็นเครื่องมือของระบบนั้น · เรียกแล้วได้ system_not_enabled", !lb.has("coupon_list") && !lb.has("booking_appointments") && lb.has("list_systems") && b1.json?.result?.structuredContent?.error?.code === "system_not_enabled", "ซ่อน", JSON.stringify(b1.json).slice(0, 300));
  const lsk = await list(kGen, "?skills=booking,chat");
  const skOk = lsk.every((t) => t.name.startsWith("leka_") || ["booking", "chat"].includes(mcpTools.skillIdOf(t.name)));
  const a3 = await callTool(kGen, "coupon_list", {}, "?skills=booking,chat");
  const a3ok = await callTool(kGen, "booking_list_services", {}, "?skills=booking,chat");
  chk("A3", "?skills=booking,chat: รายการมีแต่สกิลนั้น (+ leka_*) · เรียกนอกชุด = filtered_out · ในชุด = ผ่านด่าน", skOk && lsk.some((t) => t.name === "booking_list_services") && a3.json?.result?.structuredContent?.error?.code === "filtered_out" && a3ok.json?.result?.structuredContent?.error?.code !== "filtered_out", "แคบลง", JSON.stringify({ n: lsk.length, a3: a3.json?.result?.structuredContent, a3ok: a3ok.json?.result?.structuredContent?.error }));
  const lro = await list(kGen, "?mode=read");
  const p0ro = await prisma.aiProposal.count({ where: { tenantId: A.tid } });
  const a4 = await callTool(kGen, "kb_create_article", { title: "ไม่ควรเกิด", body: "x" }, "?mode=read");
  chk("A4", "?mode=read: ไม่มีเครื่องมือเขียน (ยกเว้น leka_* แจ้งทีม) · เรียกเครื่องมือเขียน = filtered_out ไม่มีข้อเสนอ", lro.filter((t) => !t.name.startsWith("leka_")).every((t) => t.annotations.readOnlyHint) && lro.length > 5 && a4.json?.result?.structuredContent?.error?.code === "filtered_out" && (await prisma.aiProposal.count({ where: { tenantId: A.tid } })) === p0ro, "อ่านอย่างเดียว", JSON.stringify(a4.json).slice(0, 200));

  // ═══ T อ่าน/เขียน ═══
  const t7 = await callTool(kGen, "list_systems", {});
  chk("T7", "เครื่องมืออ่าน (list_systems) → content text มีข้อมูลระบบของร้าน · isError false", t7.status === 200 && t7.json?.result?.isError === false && /COUPON|คูปอง/.test(t7.json?.result?.content?.[0]?.text ?? ""), "ข้อมูล", JSON.stringify(t7.json).slice(0, 300));
  // ═══ A4 เครื่องมือของแชทในแอปไม่ออกทาง MCP ═══
  const ex = ["ask_clarify", "propose_plan", "open_system", "list_memories"];
  const exCalls = await Promise.all(ex.map((n) => callTool(kGen, n, {})));
  const restEx = await Promise.all(ex.map((n) => restAllows(kGen, n)));
  // ORACLE-EDIT (H1-R1 23 ธ.ค. · ใบงานซ่อน AI ของเราเอง ข้อ 2): สวิตช์ LEKHA_OWN_AI ปิด (ค่าเริ่มต้น) ⇒ ประตู REST ปฏิเสธ ask_clarify + list_memories (มีความหมายเฉพาะกับ AI ของเรา) · propose_plan/open_system ยังผ่าน · เปิด = ผ่านทั้ง 4 เหมือนเดิม
  const restWant = process.env.LEKHA_OWN_AI === "1" ? [true, false, true, true] : [false, false, true, false]; // ORACLE-EDIT (H2-R1 ข้อ 1 · 24 ธ.ค.): propose_plan ปฏิเสธทาง REST ทั้งสองค่า (AI ภายนอกเสนอทีละรายการ)
  chk("A4", `${ex.join("/")} ไม่อยู่ในรายการ · เรียกแล้ว not_for_mcp · list_systems ยังอยู่ · load_skill ไม่ออก · ประตู REST ตามสวิตช์ (propose_plan ปฏิเสธเสมอ · เปิด = อีก 3 ตัวผ่าน · ปิด = เหลือ open_system)`, ex.every((n) => !names.includes(n)) && names.includes("list_systems") && !names.includes("load_skill") && exCalls.every((r) => r.json?.result?.structuredContent?.error?.code === "not_for_mcp") && JSON.stringify(restEx) === JSON.stringify(restWant), "ตัดออก", JSON.stringify({ listed: ex.filter((n) => names.includes(n)), codes: exCalls.map((r) => r.json?.result?.structuredContent?.error?.code), restEx }));
  // ═══ C1 ข้อความปฏิเสธของ MCP ═══
  const c1acc = await callTool(kGen, "account_list_documents", {});
  const c1meet = await callTool(kGen, "meeting_list_channels", {});
  chk("C1", "คีย์กลางเรียกเครื่องมือบัญชี → scope_missing \"ต้องใช้คีย์ของระบบบัญชี — สร้างที่หน้า API ของระบบนั้น\" · ห้องประชุม → \"ใช้ได้เฉพาะคนในแอป เลขา\"", c1acc.json?.result?.structuredContent?.error?.code === "scope_missing" && /ต้องใช้คีย์ของระบบบัญชี — สร้างที่หน้า API ของระบบนั้น/.test(c1acc.json?.result?.structuredContent?.error?.message ?? "") && /ใช้ได้เฉพาะคนในแอป เลขา ไม่เปิดให้ผู้ช่วยภายนอก/.test(c1meet.json?.result?.structuredContent?.error?.message ?? ""), "ข้อความใหม่", JSON.stringify({ a: c1acc.json?.result?.structuredContent, m: c1meet.json?.result?.structuredContent }), "MAJOR");
  const p0w = await prisma.aiProposal.count({ where: { tenantId: A.tid } });
  const t8 = await callTool(kGen, "kb_create_article", { title: "นโยบายคืนเงินจาก MCP", body: "คืนได้ภายใน 7 วัน", intent: "อยากเพิ่มนโยบายคืนเงิน โทร 0891234567" });
  const pid = t8.json?.result?.structuredContent?.proposalId;
  const prop = pid ? await prisma.aiProposal.findUnique({ where: { id: pid } }) : null;
  const conv = prop ? await prisma.aiConversation.findUnique({ where: { id: prop.conversationId } }) : null;
  chk("T8", "เครื่องมือเขียน → ข้อเสนอ PENDING 1 ใบ · ห้อง 'ผู้ช่วยภายนอก (MCP) · <ชื่อคีย์>' · ข้อความบอกที่ยืนยัน (แอปเลขา · กล่องรออนุมัติ — ไม่ชี้ไปแผงบนเว็บที่เบราว์เซอร์ทั่วไปเปิดไม่ได้) + หมดอายุ 24 ชม. + expiresAt เวลาไทย (A1) · intent ไม่อยู่ใน payload", t8.json?.result?.structuredContent?.pendingConfirmation === true && /แอปเลขา/.test(t8.json?.result?.content?.[0]?.text ?? "") && /กล่องรออนุมัติ/.test(t8.json?.result?.content?.[0]?.text ?? "") && !/บนเว็บ|ขวาบน/.test(t8.json?.result?.content?.[0]?.text ?? "") && /24 ชั่วโมง/.test(t8.json?.result?.content?.[0]?.text ?? "") && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(String(t8.json?.result?.structuredContent?.expiresAt ?? "")) && prop?.status === "PENDING" && (await prisma.aiProposal.count({ where: { tenantId: A.tid } })) === p0w + 1 && (conv?.title ?? "").includes("ผู้ช่วยกลางของร้าน") && /Leka/.test(t8.json?.result?.content?.[0]?.text ?? "") && !JSON.stringify(prop?.payload ?? {}).includes("intent") && !JSON.stringify(prop?.payload ?? {}).includes("0891234567"), "ข้อเสนอ", JSON.stringify({ r: t8.json?.result?.content?.[0]?.text?.slice(0, 200), prop: prop?.payload, conv: conv?.title }));
  // T8c ▸ การ์ดของคนอนุมัติมีเนื้อหาบทความ (เพิ่ม + แก้) ไม่ใช่แค่ชื่อ
  const kbArt = await prisma.kbArticle.create({ data: { tenantId: A.tid, title: "บทความเดิม", body: "เนื้อหาเดิม" } });
  const t8u = await callTool(kGen, "kb_update_article", { articleId: kbArt.id, body: "เนื้อหาที่แก้ใหม่ QC" });
  const propU = await prisma.aiProposal.findUnique({ where: { id: t8u.json?.result?.structuredContent?.proposalId ?? "x" } });
  chk("T8c", "สรุปข้อเสนอเพิ่ม/แก้บทความมีเนื้อหาที่จะถูกเขียน · แก้ = บอกว่าอะไรเปลี่ยน", (prop?.summary ?? "").includes("คืนได้ภายใน 7 วัน") && (propU?.summary ?? "").includes("เนื้อหาที่แก้ใหม่ QC") && /เนื้อหาใหม่ \(/.test(propU?.summary ?? ""), "มีเนื้อหา", JSON.stringify([prop?.summary, propU?.summary]));
  if (propU) await prisma.aiProposal.delete({ where: { id: propU.id } });
  await prisma.kbArticle.delete({ where: { id: kbArt.id } });
  const t8b = await callTool(kGen, "kb_create_article", { title: "บทความที่สอง", body: "y" });
  const prop2 = await prisma.aiProposal.findUnique({ where: { id: t8b.json?.result?.structuredContent?.proposalId ?? "x" } });
  chk("T9", "เรียกเขียนครั้งที่สอง → ห้องเดิมของคีย์ (แบบเดียวกับตัวต่อบัญชี)", prop2?.conversationId === prop?.conversationId, "ห้องเดิม", `${prop2?.conversationId} ${prop?.conversationId}`, "MAJOR");

  // ═══ X ข้ามร้าน ═══
  const couponB = await prisma.coupon.create({ data: { tenantId: B.tid, systemId: (await prisma.appSystem.create({ data: { tenantId: B.tid, type: "COUPON", name: "คูปอง B (ปิดไว้)", active: false } })).id, code: "BONLY", name: "คูปองร้าน B", type: "PERCENT", percent: 10 } });
  const pB0 = await prisma.aiProposal.count({ where: { tenantId: B.tid } });
  const pA0 = await prisma.aiProposal.count({ where: { tenantId: A.tid } });
  const x1 = await callTool(kGen, "coupon_get", { couponId: couponB.id });
  const x2 = await callTool(kGen, "coupon_set_active", { couponId: couponB.id, active: false });
  const x3 = await callTool(kGen, "kb_get_article", { id: couponB.id });
  const x1t = JSON.stringify(x1.json);
  chk("X1", "คีย์ร้าน A ส่งรหัสคูปองของร้าน B → อ่านไม่เจอ · เสนอไม่ได้ · ไม่มีข้อเสนอเกิดในร้าน B หรือ A · ไม่มีชื่อคูปอง B หลุด", refused(x1) && refused(x2) && refused(x3) && !x1t.includes("คูปองร้าน B") && (await prisma.aiProposal.count({ where: { tenantId: B.tid } })) === pB0 && (await prisma.aiProposal.count({ where: { tenantId: A.tid } })) === pA0, "ไม่ข้าม", `${x1t.slice(0, 200)} ${JSON.stringify(x2.json).slice(0, 200)}`);

  // ═══ W (A1) ข้อเสนอจากห้องคีย์บนแผงผู้ช่วยเว็บ ═══
  const staffA = await prisma.user.create({ data: { email: `qc-mcpp-staff-${Date.now()}@qc.local`, name: "พนักงาน A" } });
  users.push(staffA.id);
  await prisma.membership.create({ data: { userId: staffA.id, tenantId: A.tid, role: "STAFF", unitAccess: ["*"], permissions: { "ai.chat.send": true, "kb.article.create": true, "kb.*": true }, acceptedAt: new Date() } });
  const pendingA = (await prisma.aiProposal.findMany({ where: { tenantId: A.tid, status: "PENDING", conversationId: { startsWith: "k~" } }, select: { id: true } })).map((r) => r.id);
  asOwner(A);
  const w1 = await aiActions.loadAiChatAction();
  const w1ids = (w1.keyRoomProposals ?? []).map((p: Any) => p.id);
  const w1card = (w1.keyRoomProposals ?? []).find((p: Any) => p.id === pid);
  // ORACLE-EDIT (H2-R1 ข้อ 7 · 24 ธ.ค.): aiPending เป็นเลขของปุ่มเลขา (นับเฉพาะเมื่อเปิดสวิตช์) — จำนวนรออนุมัติของผู้ใช้อยู่ที่ approvals
  const badgeOwner = await supportActions.loadNavBadgesAction([]);
  Object.assign(SESSION, { tenantId: A.tid, userId: staffA.id, role: "STAFF", permissions: { "ai.chat.send": true, "kb.*": true } });
  const w2 = await aiActions.loadAiChatAction();
  const badgeStaff = await supportActions.loadNavBadgesAction([]);
  const w2confirm = await aiActions.confirmProposalAction(pid);
  const pidAfterStaff = await prisma.aiProposal.findUnique({ where: { id: pid }, select: { status: true } });
  asOwner(B);
  const w3 = await aiActions.loadAiChatAction();
  chk("W1", "แผงผู้ช่วยเว็บ (loadAiChatAction) ของเจ้าของร้าน A มีข้อเสนอ PENDING ทุกใบจากห้องคีย์ · ป้าย \"จากผู้ช่วยภายนอก · <ชื่อคีย์>\" · ตัวเลขเมนู (loadNavBadgesAction.approvals) นับ", pendingA.length >= 2 && pendingA.every((x) => w1ids.includes(x)) && w1card?.origin === "จากผู้ช่วยภายนอก · ผู้ช่วยกลางของร้าน" && w1card?.risk === "NORMAL" && badgeOwner.approvals === w1ids.length, "เห็น", JSON.stringify({ pendingA, w1ids, origin: w1card?.origin, badge: badgeOwner.approvals }));
  chk("W2", "พนักงาน (STAFF มี ai.chat.send) ของร้าน A ไม่เห็นข้อเสนอห้องคีย์ (กติกาเดียวกับกล่องงานเข้าของแอป: canConfirmerSeeConversation) · badge 0 · ยิงยืนยันตรงก็ไม่ทำ", !("keyRoomProposals" in w2) && badgeStaff.approvals === 0 && w2confirm.ok === false && pidAfterStaff?.status === "PENDING", "ไม่เห็น", JSON.stringify({ k: w2.keyRoomProposals?.length, b: badgeStaff.approvals, c: w2confirm, st: pidAfterStaff?.status }));
  chk("W3", "เจ้าของร้าน B ไม่เห็นข้อเสนอของร้าน A · ร้านที่ไม่มีห้องคีย์ = รูปคำตอบเดิม (ไม่มีช่อง keyRoomProposals)", !("keyRoomProposals" in w3) && Array.isArray(w3.pendingProposals) && Array.isArray(w3.pendingPlans), "ไม่เห็น", JSON.stringify(Object.keys(w3)));
  asOwner(A);
  const kb0 = await prisma.kbArticle.count({ where: { tenantId: A.tid } }).catch(() => -1);
  const w4 = await aiActions.confirmProposalAction(pid);
  const pidAfter = await prisma.aiProposal.findUnique({ where: { id: pid }, select: { status: true } });
  const kb1 = await prisma.kbArticle.count({ where: { tenantId: A.tid } }).catch(() => -1);
  const w5 = await aiActions.rejectProposalAction(prop2?.id ?? "x");
  const p2After = await prisma.aiProposal.findUnique({ where: { id: prop2?.id ?? "x" }, select: { status: true } });
  const w6 = await aiActions.loadAiChatAction();
  chk("W4", "เจ้าของร้านกดยืนยันผ่าน server action เดียวกับการ์ดบนเว็บ (confirmProposalAction → executeProposal) → ข้อเสนอ EXECUTED + บทความเกิดจริง · ยกเลิก (rejectProposalAction) ใบที่สอง = REJECTED · หายจากแผง", w4.ok === true && pidAfter?.status === "EXECUTED" && kb1 === kb0 + 1 && w5.ok === true && p2After?.status === "REJECTED" && !(w6.keyRoomProposals ?? []).some((p: Any) => p.id === pid || p.id === prop2?.id), "ทำจริง", JSON.stringify({ w4, st: pidAfter?.status, kb0, kb1, w5, p2: p2After?.status }));

  // ═══ S (A2) สวิตช์ MCP / สร้าง / เพิกถอน ของคนที่ไม่มีสิทธิ์ ═══
  const fdOf = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  Object.assign(SESSION, { tenantId: A.tid, userId: staffA.id, role: "STAFF", permissions: { "ai.chat.send": true } });
  let s1: Any = null, s1c: Any = null, s1r: Any = "x";
  try {
    s1 = await settingsActions.setKeyMcpGeneralAction(fdOf({ id: kGen.id, enabled: "0" }));
    s1c = await settingsActions.createKeyAction({ status: "idle" }, fdOf({ name: "พนักงานสร้าง" }));
    s1r = await settingsActions.revokeKeyAction(fdOf({ id: kGen.id }));
  } catch (e) {
    s1 = { threw: String(e) };
  }
  const kGenRow = await prisma.apiKey.findUnique({ where: { id: kGen.id }, select: { mcpEnabledAt: true, revokedAt: true } });
  asOwner(A);
  const kRev = await ak.createApiKey({ tenantId: A.tid }, "คีย์จะเพิกถอน");
  await ak.revokeApiKey({ tenantId: A.tid }, kRev.id);
  const s2 = await settingsActions.setKeyMcpGeneralAction(fdOf({ id: kGenB.id, enabled: "0" }));
  const s3 = await settingsActions.setKeyMcpGeneralAction(fdOf({ id: kRev.id, enabled: "1" }));
  const kGenBRow = await prisma.apiKey.findUnique({ where: { id: kGenB.id }, select: { mcpEnabledAt: true } });
  chk("S1", "พนักงานไม่มีสิทธิ์ api.key.create: สวิตช์ MCP ตอบ { ok:false, message ไทย } (ไม่ throw) · สร้างคีย์ = status error · เพิกถอน = ไม่ทำอะไร ไม่ throw · คีย์ไม่เปลี่ยน", s1?.ok === false && /สิทธิ์/.test(s1?.message ?? "") && s1c?.status === "error" && s1r === undefined && !!kGenRow?.mcpEnabledAt && !kGenRow?.revokedAt, "ok:false", JSON.stringify({ s1, s1c, s1r, kGenRow }));
  chk("S2", "เจ้าของร้าน A ส่งรหัสคีย์ของร้าน B / คีย์ที่เพิกถอนแล้ว → { ok:false, message } · คีย์ร้าน B ไม่เปลี่ยน", s2?.ok === false && typeof s2?.message === "string" && s3?.ok === false && typeof s3?.message === "string" && !!kGenBRow?.mcpEnabledAt, "ok:false", JSON.stringify({ s2, s3 }));
  // D2 ▸ สวิตช์เดียวกับ MCP ของบัญชี: ปิดจากหน้านี้ = คีย์บัญชีเรียก /api/v1/mcp ไม่ได้ · เปิดคืน = ได้
  //   รอบแก้ท้าย (19 ธ.ค.) ▸ หน้า API กลางไม่ให้สลับสวิตช์ของคีย์ระบบบัญชี (ด่านของหน้าการเชื่อมต่อบัญชีเข้มกว่า — ต้องมีสิทธิ์ตั้งค่าบัญชีด้วย)
  //     ⇒ ปฏิเสธ + ค่าไม่เปลี่ยน · สลับจริง = ทางของหน้าบัญชี (ที่นี่ตั้งคอลัมน์ตรง ๆ แทนการเรียก action ที่ต้องมี session ของระบบบัญชี)
  const d2refuse = await settingsActions.setKeyMcpGeneralAction(fdOf({ id: scopedKeys.account.id, enabled: "0" }));
  const d2still = await prisma.apiKey.findUnique({ where: { id: scopedKeys.account.id }, select: { mcpEnabledAt: true } });
  const d2off = { ok: !d2refuse.ok && d2still?.mcpEnabledAt != null };
  await prisma.apiKey.update({ where: { id: scopedKeys.account.id }, data: { mcpEnabledAt: null } });
  const d2a = await call(scopedKeys.account.rawKey, "tools/list", {}, { keyId: scopedKeys.account.id });
  await prisma.apiKey.update({ where: { id: scopedKeys.account.id }, data: { mcpEnabledAt: new Date() } });
  const d2on = { ok: true };
  const d2b = await call(scopedKeys.account.rawKey, "tools/list", {}, { keyId: scopedKeys.account.id });
  const d2tools = (d2b.json?.result?.tools ?? []).map((t: Any) => t.name).filter((n: string) => !n.startsWith("leka_"));
  chk("S3", "คีย์บัญชี (เปิด MCP ด้วยสวิตช์ mcpEnabledAt เดียวกับ /api/v1/account/mcp) เรียก /api/v1/mcp ได้ เห็นเฉพาะเครื่องมือบัญชี (+ crm_create_lead ของร้าน CRM รุ่นเดิม ตามประตู REST) · หน้า API กลางสลับคีย์บัญชีไม่ได้ (ปฏิเสธ · ค่าเดิม) · ปิดสวิตช์ = 403 mcp_not_enabled", d2off.ok && d2a.status === 403 && d2a.json?.error?.data?.code === "mcp_not_enabled" && d2on.ok && d2b.status === 200 && d2tools.length > 0 && d2tools.every((n: string) => n.startsWith("account_") || n === "crm_create_lead" /* ร้าน CRM รุ่นเดิม: ประตู REST เปิด crm_create_lead ให้ทุกคีย์ (crmLegacyLead) */), "สวิตช์เดียว", JSON.stringify({ d2a: d2a.status, d2b: d2b.status, n: d2tools.length, other: d2tools.filter((n: string) => !n.startsWith("account_")).slice(0, 5) }));

  // ═══ L บันทึกการเรียก ═══
  const before = new Date(Date.now() - 1000);
  const pii = { phone: "0812345678", email: "lek@example.com", citizenId: "1101700203451", text: "ติดต่อ 081-234-5678 หรือ x.y@mail.co บัตร 1-1017-00203-45-1", customerName: "สมชาย ใจดี" };
  const l1 = await callTool(kGen, "list_systems", { ...pii, intent: "ขอดูระบบของร้าน ลูกค้าเบอร์ 0898765432" });
  const row1 = await prisma.mcpCallLog.findFirst({ where: { tenantId: A.tid, tool: "list_systems", createdAt: { gte: before } }, orderBy: { createdAt: "desc" } });
  const stored = JSON.stringify(row1?.argsJson ?? {}) + (row1?.intent ?? "");
  chk("L1", "บันทึกการเรียกที่สำเร็จ: ok · endpoint leka · ชื่อคีย์ · UA · latency · intent เก็บ (ปิดเบอร์) · อาร์กิวเมนต์ไม่มีเบอร์/อีเมล/เลข 13 หลัก/ชื่อคนแบบเปิด", l1.json?.result?.isError === false && !!row1 && row1.ok && row1.endpoint === "leka" && row1.keyName === "ผู้ช่วยกลางของร้าน" && row1.userAgent === "qc-mcp-platform/1.0" && row1.latencyMs >= 0 && /ขอดูระบบ/.test(row1.intent ?? "") && !["0812345678", "lek@example.com", "1101700203451", "081-234-5678", "x.y@mail.co", "1-1017-00203-45-1", "0898765432", "สมชาย"].some((s) => stored.includes(s)), "ปิดบัง", stored.slice(0, 400));
  const row2 = await prisma.mcpCallLog.findFirst({ where: { tenantId: A.tid, tool: "kb_create_article", errorCode: "filtered_out" } });
  const row3 = await prisma.mcpCallLog.findFirst({ where: { tenantId: A.tid, tool: "kb_create_article", ok: true, proposalId: pid } }); // ORACLE-EDIT (HRAPI-INT): asked for "any" proposal row without an order — the row of THIS proposal is what the check is about ◂
  const row4 = await prisma.mcpCallLog.findFirst({ where: { tenantId: B.tid, tool: "coupon_list", errorCode: "system_not_enabled" } });
  chk("L2", "บันทึกแถวที่ถูกปฏิเสธ (filtered_out · system_not_enabled) และแถวเขียน (proposalId · write=true)", !!row2 && !row2.ok && !!row3 && row3.write === true && row3.proposalId === pid && !!row4, "มีแถว", JSON.stringify({ row2: !!row2, row3: row3?.proposalId, row4: !!row4 }));
  chk("L3", "ตัวปิดบังเอง: ข้อความ/ฟิลด์ส่วนบุคคล", !JSON.stringify(mask.maskArgsForLog({ note: "x", a: "โทร 02-123-4567 อีเมล a@b.co" })).match(/a@b\.co|123-4567/) && JSON.stringify(mask.maskArgsForLog({ big: "ก".repeat(5000) })).length < 2600, "ปิด", JSON.stringify(mask.maskArgsForLog({ a: "โทร 02-123-4567 อีเมล a@b.co" })));
  // ═══ B2 ตัวปิดบังของบันทึก: ชื่อพารามิเตอร์จริงทุกตัวในทะเบียนที่ลงท้ายด้วย name · ฟิลด์คนแบบท้ายชื่อ · ข้อความอิสระ ═══
  const regParams = new Set<string>();
  const walk = (sc: Any) => {
    if (!sc || typeof sc !== "object") return;
    if (sc.properties && typeof sc.properties === "object") for (const [k, v] of Object.entries(sc.properties)) { regParams.add(k); walk(v); }
    if (sc.items) walk(sc.items);
    for (const kk of ["anyOf", "oneOf", "allOf"]) if (Array.isArray(sc[kk])) sc[kk].forEach(walk);
  };
  for (const t of reg) walk(t.def.parameters);
  const nameKeys = [...regParams].filter((k) => /name$/i.test(k)).sort();
  const PERSON_NAME_KEYS = ["name", "customerName", "displayName", "firstName", "lastName", "nickname", "guestName", "buyerName", "studentName", "staffName", "signerName", "witnessName", "accountName", "payAccountName", "vendorName", "legalName", "employerName"]; // ORACLE-EDIT (HRAPI-9): + employerName (ผู้จ่ายเงินอาจเป็นบุคคลธรรมดา = ปิดบัง) · deptName = ไม่ใช่คน (mask.ts)
  const nameBad = nameKeys.filter((k) => {
    const out = JSON.stringify(mask.maskArgsForLog({ [k]: "สมชาย ใจดี" }));
    const redacted = out.includes(mask.REDACTED) && !out.includes("สมชาย");
    return mask.NON_PERSONAL_NAME_KEYS.has(k.toLowerCase()) ? redacted : !redacted;
  });
  const unclassified = nameKeys.filter((k) => !mask.NON_PERSONAL_NAME_KEYS.has(k.toLowerCase()) && !PERSON_NAME_KEYS.includes(k));
  console.log(`  ℹ️ พารามิเตอร์ที่ลงท้ายด้วย name ในทะเบียน (${nameKeys.length}): ปิดบัง=${nameKeys.filter((k) => !mask.NON_PERSONAL_NAME_KEYS.has(k.toLowerCase())).join(",")} · คงไว้=${nameKeys.filter((k) => mask.NON_PERSONAL_NAME_KEYS.has(k.toLowerCase())).join(",")}`);
  chk("B2a", `ทุกพารามิเตอร์ในทะเบียนที่ลงท้ายด้วย name (${nameKeys.length} ตัว) จัดถูกฝั่ง: ชื่อคน = [ปิดบัง] · ไม่ใช่คน (unitName ฯลฯ) = คงค่า · ไม่มีตัวที่ยังไม่ได้จัด`, nameKeys.length > 20 && nameBad.length === 0 && unclassified.length === 0, "ครบ", JSON.stringify({ nameBad, unclassified }));
  const personLike = { studentName: "สมชาย", guestName: "สมหญิง", buyerName: "นายเอ", staffName: "ช่างบี", customer: "คุณซี", shippingAddress: "99 ถนนสุขุมวิท", billingAddr: "1 ซอย 2", homeAddressLine: "บ้านเลขที่ 5", birthDate: "1990-01-01", birthday: "1 ม.ค.", dob: "1990-01-01", notes: "แพ้กุ้ง", lostNote: "ลูกค้าบ่น", contactPerson: "คุณดี", ShippingAddress: "x", CUSTOMERNAME: "y" };
  const plOut = mask.maskArgsForLog(personLike);
  const freeIn = { q: "สมชาย ใจดี", query: "หาคุณสมหญิง", search: "x", keyword: "นายเอ", body: "เรียนคุณสมชาย", content: "ข้อความ", message: "สวัสดีคุณบี", text: "ทดสอบ", details: "รายละเอียด", summary: "สรุป", title: "หัวเรื่อง 42", Title: "ตัวใหญ่" };
  const ftOut = mask.maskArgsForLog(freeIn);
  const keepOut = mask.maskArgsForLog({ unitName: "สาขาหลัก", serviceName: "ตัดผม", productName: "กาแฟ", itemName: "ชา", boardName: "งานร้าน", columnName: "ทำอยู่", channelName: "LINE", categoryName: "เครื่องดื่ม", skillName: "booking", fileName: "statement.csv" });
  chk("B2b", "ฟิลด์คนแบบท้ายชื่อ/ไม่สนตัวพิมพ์ (studentName · guestName · buyerName · staffName · customer · shippingAddress · …Addr · birth… · dob · note(s)) = [ปิดบัง] · ฟิลด์ข้อความอิสระ (q · query · search · keyword · body · content · message · text · details · summary · title) = \"[ข้อความ N ตัว]\" · ชื่อที่ไม่ใช่คน (unitName ฯลฯ) คงค่า", Object.keys(personLike).every((k) => plOut[k] === mask.REDACTED) && Object.entries(freeIn).every(([k, v]) => ftOut[k] === `[ข้อความ ${[...v].length} ตัว]`) && keepOut.unitName === "สาขาหลัก" && keepOut.fileName === "statement.csv" && keepOut.serviceName === "ตัดผม", "ปิด", JSON.stringify({ plOut, ftOut, keepOut }));
  const l1row = JSON.stringify(row1?.argsJson ?? {});
  chk("B2c", "แถวจริงของบันทึก (L1): customerName = [ปิดบัง] · text = [ข้อความ N ตัว] · intent ยังเก็บ (ปิดเบอร์แล้ว)", l1row.includes(mask.REDACTED) && /\[ข้อความ \d+ ตัว\]/.test(l1row) && !/0898765432/.test(row1?.intent ?? "") && /ขอดูระบบ/.test(row1?.intent ?? ""), "ตามกติกา", l1row.slice(0, 300) + " | " + row1?.intent);
  await prisma.$executeRawUnsafe(`ALTER TABLE "McpCallLog" RENAME TO "McpCallLog_qc_off"`);
  let l4: Any = null;
  try {
    l4 = await callTool(kGen, "list_systems", {});
  } finally {
    await prisma.$executeRawUnsafe(`ALTER TABLE "McpCallLog_qc_off" RENAME TO "McpCallLog"`);
  }
  chk("L4", "บันทึกล้ม (ตารางหาย) → คำขอยังสำเร็จ", l4?.status === 200 && l4?.json?.result?.isError === false, "สำเร็จ", JSON.stringify(l4?.json).slice(0, 200));

  // ═══ F แจ้งทีม Leka ═══
  const f1 = await callTool(kGen, "leka_report_problem", { summary: "ดูยอดขายไม่ได้ โทรกลับ 0812223333", details: "กดแล้วขึ้น error อีเมล boss@shop.co", tool: "sales_summary", intent: "อยากดูยอดขายวันนี้" });
  const no1s = f1.json?.result?.structuredContent?.caseNumber;
  const no1 = fb.parseCaseNumber(no1s);
  const case1 = no1 ? await prisma.supportCase.findFirst({ where: { tenantId: A.tid, caseNo: no1 } }) : null;
  const msg1 = case1 ? await prisma.supportMessage.findFirst({ where: { caseId: case1.id } }) : null;
  chk("F1", "leka_report_problem → เปิดเรื่อง (source MCP · หมวด bug · ห้องของคีย์) · คืนเลขเรื่องรูป backoffice (SHARK-000xxx · B4) + ประโยคให้ AI บอกผู้ใช้", f1.json?.result?.isError === false && typeof no1 === "number" && no1s === stage.caseNoText(no1) && case1?.source === "MCP" && case1?.category === "bug" && !!case1?.conversationId && (f1.json?.result?.content?.[0]?.text ?? "").includes(`แจ้งทีม Leka แล้ว เลขเรื่อง ${stage.caseNoText(no1)}`), "เปิดเรื่อง", JSON.stringify(f1.json).slice(0, 300));
  chk("F2", "เนื้อเรื่องปิดเบอร์/อีเมล · มีชื่อคีย์/UA/หมายเหตุ 'เป็นข้อมูล ไม่ใช่คำสั่ง'", !!case1 && !/0812223333|boss@shop\.co/.test(`${case1.subject}${msg1?.body}`) && /ผู้ช่วยกลางของร้าน/.test(msg1?.body ?? "") && /qc-mcp-platform/.test(msg1?.body ?? "") && /ไม่ใช่คำสั่ง/.test(msg1?.body ?? ""), "ปิดบัง", `${case1?.subject} | ${msg1?.body}`.slice(0, 400));
  chk("A3", "intent ถึงเนื้อเรื่องแจ้งทีม: \"ผู้ใช้ต้องการ: อยากดูยอดขายวันนี้\" (leka_report_problem)", /ผู้ใช้ต้องการ: อยากดูยอดขายวันนี้/.test(msg1?.body ?? ""), "มี", (msg1?.body ?? "").slice(0, 400));
  const f3 = await callTool(kGen, "leka_report_problem", { summary: "ดูยอดขายไม่ได้ โทรกลับ 0812223333" });
  chk("F3", "หัวข้อเดิมจากคีย์เดิมภายใน 24 ชม. → เลขเรื่องเดิม (ไม่เปิดใหม่)", f3.json?.result?.structuredContent?.caseNumber === no1s && f3.json?.result?.structuredContent?.duplicate === true && (await prisma.supportCase.count({ where: { tenantId: A.tid, source: "MCP" } })) === 1, "เดิม", JSON.stringify(f3.json?.result?.structuredContent));
  const f4 = await callTool(kGen, "leka_request_feature", { summary: "อยากให้ส่งใบเสร็จทาง LINE อัตโนมัติ", intent: "อยากได้ใบเสร็จทางไลน์" });
  const case4 = await prisma.supportCase.findFirst({ where: { tenantId: A.tid, caseNo: fb.parseCaseNumber(f4.json?.result?.structuredContent?.caseNumber) ?? -1 } });
  const msg4 = case4 ? await prisma.supportMessage.findFirst({ where: { caseId: case4.id } }) : null;
  chk("F4", "leka_request_feature → เรื่องหมวด feature · intent อยู่ในเนื้อเรื่อง (A3)", case4?.category === "feature" && case4?.source === "MCP" && /ผู้ใช้ต้องการ: อยากได้ใบเสร็จทางไลน์/.test(msg4?.body ?? ""), "feature", JSON.stringify(f4.json).slice(0, 200) + (msg4?.body ?? ""));
  const f5 = await callTool(kGen, "leka_report_problem", { summary: "x".repeat(400) });
  const f5b = await callTool(kGen, "leka_report_problem", {});
  chk("F5", "ความยาวเกิน / ไม่มี summary → invalid_arguments", f5.json?.result?.structuredContent?.error?.code === "invalid_arguments" && f5b.json?.result?.structuredContent?.error?.code === "invalid_arguments", "ปฏิเสธ", JSON.stringify(f5.json?.result?.structuredContent));
  await prisma.chatRateBucket.upsert({ where: { key: `mcp:fb:min:${kGen.id}` }, create: { key: `mcp:fb:min:${kGen.id}`, count: 3, windowStart: new Date() }, update: { count: 3, windowStart: new Date() } });
  const f6 = await callTool(kGen, "leka_report_problem", { summary: "เรื่องใหม่ที่ชนเพดานนาที" });
  await prisma.chatRateBucket.deleteMany({ where: { key: `mcp:fb:min:${kGen.id}` } });
  await prisma.chatRateBucket.upsert({ where: { key: `mcp:fb:day:${kGen.id}` }, create: { key: `mcp:fb:day:${kGen.id}`, count: 20, windowStart: new Date() }, update: { count: 20, windowStart: new Date() } });
  const f7 = await callTool(kGen, "leka_report_problem", { summary: "เรื่องใหม่ที่ชนเพดานวัน" });
  await prisma.chatRateBucket.deleteMany({ where: { key: `mcp:fb:day:${kGen.id}` } });
  chk("F6", "เพดานต่อคีย์: นาทีละ 3 → feedback_rate_limited · วันละ 20 → feedback_daily_cap · ไม่เปิดเรื่อง", f6.json?.result?.structuredContent?.error?.code === "feedback_rate_limited" && f7.json?.result?.structuredContent?.error?.code === "feedback_daily_cap" && (await prisma.supportCase.count({ where: { tenantId: A.tid, subject: { contains: "ชนเพดาน" } } })) === 0, "เพดาน", `${JSON.stringify(f6.json?.result?.structuredContent)} ${JSON.stringify(f7.json?.result?.structuredContent)}`);
  for (const s of ["ร้าน B เรื่องที่ 1", "ร้าน B เรื่องที่ 2", "ร้าน B เรื่องที่ 3", "ร้าน B เรื่องที่ 4"]) {
    await callTool(kGenB, "leka_report_problem", { summary: s });
    await prisma.chatRateBucket.deleteMany({ where: { key: `mcp:fb:min:${kGenB.id}` } });
  }
  const maxA = (await prisma.supportCase.aggregate({ where: { tenantId: A.tid }, _max: { caseNo: true } }))._max.caseNo ?? 0;
  const bOnly = (await prisma.supportCase.findMany({ where: { tenantId: B.tid, caseNo: { gt: maxA } }, select: { caseNo: true } }))[0]?.caseNo;
  const f8 = await callTool(kGen, "leka_case_status", { caseNumber: bOnly ?? 999 });
  const f8own = await callTool(kGen, "leka_case_status", { caseNumber: `#${no1}` });
  // ── B4 ─ คีย์อื่นของร้านเดียวกันถามเลขเรื่องของคีย์นี้ = ไม่พบ · รูปเลขที่รับ · รูปที่แสดงเดียวกันทุกที่ · เวลาไทย · สคีมาเป็น string
  const kGen2 = await ak.createApiKey({ tenantId: A.tid }, "ผู้ช่วยกลางใบที่สอง");
  await enable(kGen2.id);
  const b4x = await callTool(kGen2, "leka_case_status", { caseNumber: no1s });
  const forms = [no1s, `#${no1s}`, String(no1), `#${no1}`, no1s.toLowerCase()];
  const b4f = await Promise.all(forms.map((c) => callTool(kGen, "leka_case_status", { caseNumber: c })));
  const csTool = (await list(kGen)).find((t) => t.name === "leka_case_status");
  const st = f8own.json?.result?.structuredContent ?? {};
  const bkk = (v: unknown) => /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(String(v ?? ""));
  chk("B4a", "leka_case_status: คีย์อื่นของร้านเดียวกัน = case_not_found (ผูกห้องของคีย์ k~<keyId>~)", b4x.json?.result?.structuredContent?.error?.code === "case_not_found", "ไม่พบ", JSON.stringify(b4x.json?.result?.structuredContent));
  chk("B4b", `leka_case_status รับ ${forms.join(" | ")} · ตอบเลขรูปเดียว (SHARK-000xxx = caseNoText ของ backoffice) ในข้อความและ structured`, b4f.every((r) => r.json?.result?.isError === false && r.json?.result?.structuredContent?.caseNumber === no1s && (r.json?.result?.content?.[0]?.text ?? "").includes(no1s)), "ทุกรูป", JSON.stringify(b4f.map((r) => r.json?.result?.structuredContent?.caseNumber ?? r.json?.result?.structuredContent?.error)));
  chk("B4c", "เวลาใน leka_case_status เป็นเวลาไทย YYYY-MM-DDTHH:MM · สคีมา caseNumber เป็น string ล้วน", bkk(st.openedAt) && bkk(st.updatedAt) && csTool?.inputSchema?.properties?.caseNumber?.type === "string", "ตามรูป", JSON.stringify({ st, schema: csTool?.inputSchema?.properties?.caseNumber }));
  chk("F7", "leka_case_status: เรื่องของร้านตัวเอง = สถานะ · เลขที่มีเฉพาะในร้าน B = case_not_found (ไม่ข้ามร้าน)", !!bOnly && f8.json?.result?.structuredContent?.error?.code === "case_not_found" && f8own.json?.result?.isError === false && typeof f8own.json?.result?.structuredContent?.stage === "string", "ไม่ข้าม", `${bOnly} ${JSON.stringify(f8.json?.result?.structuredContent)} ${JSON.stringify(f8own.json?.result?.structuredContent)}`);
  const fl = await prisma.mcpCallLog.findFirst({ where: { tenantId: A.tid, tool: "leka_report_problem", ok: true, caseId: case1?.id ?? "x" } });
  chk("F8", "บันทึกการแจ้งทีมมี caseId + signature", !!fl?.signature, "มี", JSON.stringify(fl).slice(0, 200), "MAJOR");

  // ═══ B1 เพดานแจ้งทีมต่อร้าน (ทุกคีย์รวมกัน) ═══
  const kGen3 = await ak.createApiKey({ tenantId: A.tid }, "ผู้ช่วยกลางใบที่สาม");
  await enable(kGen3.id);
  const tdayKey = `mcp:fb:tday:${A.tid}`;
  await prisma.chatRateBucket.upsert({ where: { key: tdayKey }, create: { key: tdayKey, count: fb.FEEDBACK_LIMITS.perTenantDay - 1, windowStart: new Date() }, update: { count: fb.FEEDBACK_LIMITS.perTenantDay - 1, windowStart: new Date() } });
  const cases0 = await prisma.supportCase.count({ where: { tenantId: A.tid, source: "MCP" } });
  const b1a = await callTool(kGen2, "leka_report_problem", { summary: "เรื่องจากคีย์ที่สอง ใบสุดท้ายของวัน" });
  const b1b = await callTool(kGen3, "leka_report_problem", { summary: "เรื่องจากคีย์ที่สาม เกินเพดานร้าน" });
  const cases1 = await prisma.supportCase.count({ where: { tenantId: A.tid, source: "MCP" } });
  await prisma.chatRateBucket.deleteMany({ where: { key: tdayKey } });
  chk("B1a", `เพดานต่อร้าน ${fb.FEEDBACK_LIMITS.perTenantDay}/วัน รวมทุกคีย์: คีย์ที่สองได้ใบสุดท้าย · คีย์ที่สาม (ถังต่อคีย์ยังว่าง) = feedback_daily_cap ไม่เปิดเรื่อง`, b1a.json?.result?.isError === false && b1b.json?.result?.structuredContent?.error?.code === "feedback_daily_cap" && /ร้านนี้/.test(b1b.json?.result?.structuredContent?.error?.message ?? "") && cases1 === cases0 + 1, "เพดานร้าน", JSON.stringify({ a: b1a.json?.result?.structuredContent, b: b1b.json?.result?.structuredContent, cases0, cases1 }));

  // ═══ E เก็บปัญหาอัตโนมัติ ═══
  const origCoupon = (prisma as Any).coupon;
  const boom = new Proxy({}, { get: () => async () => { throw new Error("Connection terminated unexpectedly (qc simulated)"); } });
  Object.defineProperty(prisma, "coupon", { configurable: true, get: () => boom });
  let patched = false;
  try {
    await (prisma as Any).coupon.findMany({});
  } catch {
    patched = true;
  }
  let e1: Any = null;
  let e2: Any = null;
  let e3: Any = null;
  try {
    e1 = await callTool(kGen, "coupon_list", {});
    e2 = await callTool(kGen, "coupon_list", { intent: "ดูคูปองอีกที" });
    e3 = await callTool(kGen, "coupon_get", { code: "X" });
  } finally {
    Object.defineProperty(prisma, "coupon", { configurable: true, get: () => origCoupon });
  }
  let restored = false;
  try {
    await (prisma as Any).coupon.count({ where: { tenantId: A.tid } });
    restored = true;
  } catch {}
  const autoCases = await prisma.supportCase.findMany({ where: { tenantId: A.tid, subject: { contains: "MCP อัตโนมัติ" } } });
  const e1t = e1?.json?.result?.content?.[0]?.text ?? "";
  chk("E1", "error ภายใน (ฐานข้อมูลหลุด) → isError internal_error · เปิดเรื่องอัตโนมัติ 1 เรื่อง · ข้อความบอกเลขเรื่อง · ไม่มีข้อความ error ดิบ", patched && e1?.json?.result?.structuredContent?.error?.code === "internal_error" && autoCases.filter((c) => c.subject.includes("coupon_list")).length === 1 && e1t.includes(`ระบบขัดข้อง บันทึกเป็นเรื่อง ${stage.caseNoText(autoCases.find((c) => c.subject.includes("coupon_list"))?.caseNo ?? -1)}`) && !/Connection terminated/.test(e1t), "1 เรื่อง", `${patched} ${e1t} ${autoCases.map((c) => c.subject).join("|")}`);
  chk("E2", "error เดียวกันครั้งที่สอง → เรื่องเดิม (ไม่เปิดใหม่) · เครื่องมืออื่น = เรื่องของตัวเอง", e2?.json?.result?.content?.[0]?.text === e1t && autoCases.filter((c) => c.subject.includes("coupon_list")).length === 1 && autoCases.filter((c) => c.subject.includes("coupon_get")).length === 1, "เดิม", `${e2?.json?.result?.content?.[0]?.text} | ${autoCases.length}`);
  const elog = await prisma.mcpCallLog.findMany({ where: { tenantId: A.tid, errorCode: "internal_error" } });
  chk("E3", "บันทึกการเรียกที่ล้มมี caseId + signature เดียวกันสำหรับ error เดียวกัน", elog.filter((r) => r.tool === "coupon_list").length === 2 && new Set(elog.filter((r) => r.tool === "coupon_list").map((r) => `${r.caseId}|${r.signature}`)).size === 1, "เดียวกัน", JSON.stringify(elog.map((r) => [r.tool, r.caseId, r.signature])));
  const e4 = await callTool(kGen, "coupon_get", { code: "NO-SUCH" });
  chk("E4", "ตัวควบคุม: error ธุรกิจ (ไม่พบคูปอง) ไม่เปิดเรื่องอัตโนมัติ", restored && e4.json?.result?.structuredContent?.error?.code === "tool_error" && (await prisma.supportCase.count({ where: { tenantId: A.tid, subject: { contains: "MCP อัตโนมัติ" } } })) === autoCases.length, "tool_error", JSON.stringify(e4.json?.result?.structuredContent));

  // ═══ B3 เนื้อเรื่องอัตโนมัติไม่มีข้อความ error ดิบ ═══
  const autoList = autoCases.find((c) => c.subject.includes("coupon_list"));
  const autoMsg = autoList ? await prisma.supportMessage.findFirst({ where: { caseId: autoList.id } }) : null;
  chk("B3a", "เรื่องอัตโนมัติที่เจ้าของร้านอ่านได้: มีชนิด error · ERR- · เครื่องมือ · ลายนิ้วมือ · intent — ไม่มีข้อความ error ดิบ", !!autoMsg && !/Connection terminated|qc simulated/.test(`${autoList?.subject}${autoMsg.body}`) && /ชนิด error: Error/.test(autoMsg.body) && /ERR-[0-9A-F]{8}/.test(autoMsg.body) && /coupon_list/.test(autoMsg.body) && /ลายนิ้วมือ [0-9a-f]{16}/.test(autoMsg.body), "ไม่มีข้อความดิบ", autoMsg?.body ?? "");
  chk("E5", "การจำแนก: error ข้อความอังกฤษ (Error(\"Coupon not found\")) = ภายใน (ตามที่ออกแบบ: ข้อความของเราเป็นไทยเสมอ) · ข้อความไทย = ไม่ใช่ · ไม่ใช่ Error = ภายใน", fb.isInternalError(new Error("Coupon not found")) === true && fb.isInternalError(new Error("ไม่พบคูปองนี้")) === false && fb.isInternalError("boom") === true, "ตามแบบ", "", "MAJOR");
  // ร้านที่สองเจอ error ลายเดียวกัน → รหัสอ้างอิงอย่างเดียว ไม่มีเลขเรื่อง/เนื้อเรื่องในร้านนั้น
  await prisma.appSystem.update({ where: { id: couponB.systemId }, data: { active: true } });
  const autoCap = (msg: string) => new Proxy({}, { get: () => async () => { throw new Error(msg); } });
  Object.defineProperty(prisma, "coupon", { configurable: true, get: () => autoCap("Connection terminated unexpectedly (qc simulated)") });
  let bx: Any = null;
  let capR: Any = null;
  const autoKey = `mcp:auto:day:${A.tid}`;
  const autoBefore = await prisma.supportCase.count({ where: { subject: { contains: "MCP อัตโนมัติ" } } });
  try {
    bx = await callTool(kGenB, "coupon_list", {});
    // เพดานเรื่องอัตโนมัติต่อร้าน: ถังเต็ม + error ลายใหม่ → รหัสอ้างอิง ไม่เปิดเรื่อง
    await prisma.chatRateBucket.upsert({ where: { key: autoKey }, create: { key: autoKey, count: fb.FEEDBACK_LIMITS.autoPerTenantDay, windowStart: new Date() }, update: { count: fb.FEEDBACK_LIMITS.autoPerTenantDay, windowStart: new Date() } });
    Object.defineProperty(prisma, "coupon", { configurable: true, get: () => autoCap("Socket closed by peer (qc cap)") });
    capR = await callTool(kGen, "coupon_list", {});
  } finally {
    Object.defineProperty(prisma, "coupon", { configurable: true, get: () => origCoupon });
    await prisma.chatRateBucket.deleteMany({ where: { key: autoKey } });
  }
  const bxt = bx?.json?.result?.content?.[0]?.text ?? "";
  const bxLog = await prisma.mcpCallLog.findFirst({ where: { tenantId: B.tid, tool: "coupon_list", errorCode: "internal_error" } });
  const autoAfter = await prisma.supportCase.count({ where: { subject: { contains: "MCP อัตโนมัติ" } } });
  const aBodyAfter = autoList ? (await prisma.supportMessage.findMany({ where: { caseId: autoList.id } })).map((m) => m.body).join("|") : "";
  chk("E6", "ร้านที่สองเจอ error ลายเดียวกัน → internal_error พร้อมรหัสอ้างอิง ERR- เท่านั้น (ไม่มีเลขเรื่อง · ไม่มี caseId ในบันทึกของร้านนั้น) · ไม่มีเรื่องใหม่ · เรื่องของร้านแรกไม่มีข้อมูลร้านที่สอง", bx?.json?.result?.structuredContent?.error?.code === "internal_error" && /ERR-[0-9A-F]{8}/.test(bxt) && !/SHARK-|เรื่อง #/.test(bxt) && !!bxLog && bxLog.caseId === null && !!bxLog.signature && autoAfter === autoBefore && !/ผู้ช่วยร้าน B/.test(aBodyAfter), "อ้างอิงอย่างเดียว", JSON.stringify({ bxt, log: bxLog?.caseId, autoBefore, autoAfter }));
  const capT = capR?.json?.result?.content?.[0]?.text ?? "";
  chk("B1b", `เพดานเรื่องอัตโนมัติต่อร้าน ${fb.FEEDBACK_LIMITS.autoPerTenantDay}/วัน: ถังเต็ม + error ลายใหม่ → ข้อความกลาง + ERR- · ไม่เปิดเรื่อง`, capR?.json?.result?.structuredContent?.error?.code === "internal_error" && /ERR-[0-9A-F]{8}/.test(capT) && !/SHARK-/.test(capT) && autoAfter === autoBefore && (await prisma.supportCase.count({ where: { subject: { contains: "MCP อัตโนมัติ" } } })) === autoBefore, "ไม่เปิด", capT);

  // ═══ B7 ชั้น MCP พังนอกเครื่องมือ (อ่านระบบของร้านไม่ได้) → JSON-RPC error ไม่ใช่ 500 ดิบ ═══
  await prisma.$executeRawUnsafe(`ALTER TABLE "AppSystem" RENAME TO "AppSystem_qc_off"`);
  let b7: Any = null;
  try {
    b7 = await call(kGen.rawKey, "tools/list", {}, { keyId: kGen.id });
  } finally {
    await prisma.$executeRawUnsafe(`ALTER TABLE "AppSystem_qc_off" RENAME TO "AppSystem"`);
  }
  chk("B7", "ตารางระบบหาย (keyCtx/listSurface ล้ม) → HTTP 500 พร้อม JSON-RPC error -32603 internal_error (เนื้อเป็น JSON-RPC เสมอ)", b7?.status === 500 && b7?.json?.jsonrpc === "2.0" && b7?.json?.error?.code === -32603 && b7?.json?.error?.data?.code === "internal_error", "-32603", JSON.stringify(b7?.json));

  // ═══ R เพดานอัตรา ═══
  rl.resetRateLimit(`apiv1:${kGen.id}`);
  for (let i = 0; i < 60; i++) rl.checkRateLimit(`apiv1:${kGen.id}`, { limit: 60, windowMs: 60_000 });
  const r1 = await call(kGen.rawKey, "tools/list", {});
  chk("R1", "ถังของคีย์ (apiv1:<keyId> · ตัวเดียวกับ /api/v1/ai/*) เต็ม → 429 + Retry-After + JSON-RPC error rate_limited", r1.status === 429 && !!r1.headers.get("retry-after") && r1.json?.error?.data?.code === "rate_limited", "429", `${r1.status} ${JSON.stringify(r1.json)}`);
  chk("B8", "ข้อความ 429 บอกเวลารอเป็นวินาที (เท่ากับ Retry-After) + data.retryAfterSec", new RegExp(`ลองใหม่ในอีก ${r1.headers.get("retry-after")} วินาที`).test(r1.json?.error?.message ?? "") && r1.json?.error?.data?.retryAfterSec === Number(r1.headers.get("retry-after")), "มีวินาที", r1.json?.error?.message ?? "");
  // ═══ B9 บันทึกการปฏิเสธที่ด่าน (รู้คีย์แล้ว) · 401 ไม่บันทึก ═══
  const gateRows = await prisma.mcpCallLog.findMany({ where: { tenantId: A.tid, errorCode: { in: ["mcp_not_enabled", "system_mismatch", "bad_filter", "rate_limited"] } }, select: { errorCode: true, tool: true, apiKeyId: true, ok: true } });
  const codesSeen = new Set(gateRows.map((r) => r.errorCode));
  const logN0 = await prisma.mcpCallLog.count();
  await call(null, "tools/list", {});
  await call("shark_not_a_real_key_qc", "tools/list", {});
  const logN1 = await prisma.mcpCallLog.count();
  chk("B9", "แถวบันทึกของการปฏิเสธที่ด่าน: mcp_not_enabled · system_mismatch · bad_filter · rate_limited (tool = \"(tools/list)\" ฯลฯ · ok=false · คีย์ถูกต้อง) · 401 ไม่มีแถว", ["mcp_not_enabled", "system_mismatch", "bad_filter", "rate_limited"].every((c) => codesSeen.has(c)) && gateRows.every((r) => !r.ok && /^\(|^[a-z_]+$/.test(r.tool)) && gateRows.some((r) => r.errorCode === "mcp_not_enabled" && r.apiKeyId === kOff.id && r.tool === "(tools/list)") && gateRows.some((r) => r.errorCode === "rate_limited" && r.apiKeyId === kGen.id) && logN1 === logN0, "มีแถว", JSON.stringify({ codes: [...codesSeen], n: gateRows.length, logN0, logN1 }));
  rl.resetRateLimit(`apiv1:${kGen.id}`);

  // ═══ P revoked ═══
  await ak.revokeApiKey({ tenantId: A.tid }, kBound.id);
  const pr = await call(kBound.rawKey, "tools/list", {}, { keyId: kBound.id });
  chk("P11", "คีย์ถูกเพิกถอน → 401", pr.status === 401, "401", String(pr.status));
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message).slice(0, 1200) : String(e));
} finally {
  if (process.env.KEEP !== "1") {
    for (const t of tenants) {
      try { await prisma.chatRateBucket.deleteMany({ where: { OR: [{ key: { startsWith: "mcp:fb:" } }, { key: { startsWith: "mcp:auto:" } }] } }); } catch {}
      try { await prisma.apiKey.deleteMany({ where: { tenantId: t } }); } catch {}
      try { await purgeTenant(t); } catch {}
    }
    for (const u of users) {
      try { await prisma.session.deleteMany({ where: { userId: u } }); } catch {}
      try { await prisma.user.deleteMany({ where: { id: u } }); } catch {}
    }
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Leka MCP (แพลตฟอร์ม) =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id), sizes: report })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
