// QC — Leka MCP phase 2: OAuth 2.1 ให้ "คน" เชื่อมผู้ช่วยภายนอก (src/lib/oauth/* · /api/v1/mcp ทางโทเคน) · เรียก route/server action ในโปรเซส · ไม่ออกเครือข่าย
//   M  เมทาดาทา (RFC 8414 · RFC 9728) · issuer = origin ตามแบบ แม้หัว Host/X-Forwarded-Host ปลอม · origin ที่ไม่ปลอดภัย = ปิด
//   H  หัว 401 (resource_metadata · invalid_token) · คีย์ API ยังได้ 401 แบบเดิม + resource_metadata
//   D  DCR: ลงทะเบียน · ตรวจค่า · เพดานต่อ IP
//   C  CIMD: ดึงด้วย fetch ปลอม · SSRF (IP ภายใน/ลิงก์โลคอล/loopback/http/redirect) · client_id ไม่ตรง · ใหญ่เกิน · มี secret
//   U  กติกา redirect_uri (ตรงตัว · loopback ไม่สนพอร์ต) · กลับหน้าอนุญาตหลังล็อกอิน (ไม่มี open redirect)
//   A  ตรวจคำขออนุญาต (แสดงบนหน้า vs ส่งกลับแอป) · ความยินยอม อนุญาต/ไม่อนุญาต ผ่าน server action เดียวกับหน้า
//   T  แลกโทเคน: สำเร็จ + ความล้มทุกแบบ (verifier ผิด · รหัสซ้ำ ⇒ เพิกถอน · หมดอายุ · ลูกข่ายผิด · redirect ผิด · resource ผิด)
//   R  หมุน refresh · ใช้ซ้ำ ⇒ เพิกถอนทั้งครอบครัว · RV ปลายทางเพิกถอน (RFC 7009)
//   P  ใช้โทเคนกับ /api/v1/mcp: initialize · tools/list = ที่แอปยื่นให้คนนั้น (เจ้าของ · พนักงานสิทธิ์น้อย · สมาชิกห้องประชุม) − ข้อยกเว้น ·
//      อ่าน · เขียน = ข้อเสนอในห้องของคนนั้น เห็นบนแผงเว็บ + ยืนยันได้ · leka:read · ห้องประชุม · ข้ามร้าน · ถอดสมาชิก/ลดสิทธิ์/ตัดการเชื่อม/หมดอายุ
//   L  บันทึกการเรียกมี grant/user/client · ไม่มีค่าโทเคน/รหัส/verifier ที่ใดเลย · F แจ้งทีมต่อการเชื่อม · RL เพดานปลายทางโทเคน
// รัน: bash scripts/iso.sh bash -c "set -a; . ./.env.qc.local; set +a; SHARK_AI_MOCK=1 bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-mcp-oauth.mts"
process.env.SHARK_AI_MOCK = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-mcp-oauth");
import { createHash, randomBytes } from "node:crypto";
const { createRequire } = await import("node:module");
const { resolve: resolvePath } = await import("node:path");
type Sess = { tenantId: string; userId: string };
const SESSION: Sess = { tenantId: "", userId: "" };
const nreq = createRequire(import.meta.url);
const putModule = (absPath: string, exports: Record<string, unknown>) => {
  nreq.cache[absPath] = { id: absPath, filename: absPath, path: resolvePath(absPath, ".."), loaded: true, exports, children: [], paths: [] } as never;
};
// session ปลอม: โหลดสมาชิกภาพจริงจากฐานของผู้ใช้ใน SESSION (แบบ getAuth จริง แต่ไม่มีคุกกี้)
const fakeAuth = async () => {
  const { prisma: p } = await import("@/lib/core/db");
  const user = await p.user.findUnique({ where: { id: SESSION.userId } });
  const memberships = await p.membership.findMany({ where: { userId: SESSION.userId, acceptedAt: { not: null } }, include: { tenant: true }, orderBy: { createdAt: "asc" } });
  const active = memberships.find((m) => m.tenantId === SESSION.tenantId) ?? memberships[0] ?? null;
  return { user, memberships, active };
};
putModule(resolvePath(import.meta.dirname, "..", "src/lib/core/context.ts"), {
  getAuth: fakeAuth,
  requireAuth: fakeAuth,
  requireTenant: fakeAuth,
  requireMembership: async (tid: string) => (await fakeAuth()).memberships.find((m) => m.tenantId === tid),
});
putModule(nreq.resolve("next/cache"), { revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: <T,>(f: T) => f });
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${String(a).slice(0, 700)}`}`);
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
const tenants: string[] = [];
const users: string[] = [];
const clientIds: string[] = [];
const RUN = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const ipOf = (n: number) => `198.51.100.${n}`; // TEST-NET-2 — ถังเพดานแยกต่อรอบ (ล้างท้ายรอบ)
const secrets: string[] = []; // ค่าโทเคน/รหัส/verifier ทุกตัวที่เห็น — ต้องไม่ปรากฏในฐาน
try {
  const cfg: Any = await import("@/lib/oauth/config" as string);
  const clients: Any = await import("@/lib/oauth/clients" as string);
  const redirect: Any = await import("@/lib/oauth/redirect" as string);
  const authz: Any = await import("@/lib/oauth/authorize" as string);
  const returnTo: Any = await import("@/lib/oauth/return-to" as string);
  const asRoute: Any = await import("@/app/.well-known/oauth-authorization-server/route" as string);
  const prmRoot: Any = await import("@/app/.well-known/oauth-protected-resource/route" as string);
  const prmPath: Any = await import("@/app/.well-known/oauth-protected-resource/[...rest]/route" as string);
  const regRoute: Any = await import("@/app/api/oauth/register/route" as string);
  const tokRoute: Any = await import("@/app/api/oauth/token/route" as string);
  const revRoute: Any = await import("@/app/api/oauth/revoke/route" as string);
  const mcpRoute: Any = await import("@/app/api/v1/mcp/route" as string);
  const consent: Any = await import("@/app/oauth/authorize/actions" as string);
  const settingsActions: Any = await import("@/app/app/settings/api/actions" as string);
  const aiActions: Any = await import("@/lib/ai/actions" as string);
  const skills: Any = await import("@/lib/ai/skills" as string);
  const access: Any = await import("@/lib/ai/tool-access" as string);
  const actorMod: Any = await import("@/lib/ai/actor" as string);
  const secAccess: Any = await import("@/lib/ai/secretary/access" as string);
  const tools: Any = await import("@/lib/ai/tools" as string);
  const mcpTools: Any = await import("@/lib/mcp/tools" as string);
  const ak: Any = await import("@/lib/api-keys/service" as string);
  const rl: Any = await import("@/lib/core/rate-limit" as string);

  const o = cfg.oauthOrigin();
  chk("M0", "origin ตามแบบจาก APP_URL ของ .env.qc.local (loopback http)", o.ok === true && /^http:\/\/127\.0\.0\.1:\d+$/.test(o.origin), "ok", JSON.stringify(o));
  const ORIGIN: string = o.origin;
  const RESOURCE = `${ORIGIN}/api/v1/mcp`;

  // ── ร้าน/คน ──
  const mkUser = async (label: string) => {
    const u = await prisma.user.create({ data: { email: `qc-oauth-${RUN}-${label}@qc.local`, name: `QC ${label}` } });
    users.push(u.id);
    return u;
  };
  const mkShop = async (label: string, types: string[]) => {
    const tid = (await prisma.tenant.create({ data: { name: `QC OAuth ${label} ${RUN}`, slug: `qc-oauth-${RUN}-${label.toLowerCase()}`, status: "ACTIVE", enabledModules: [] } })).id as string;
    tenants.push(tid);
    const sys: Record<string, string> = {};
    for (const t of types) sys[t] = (await prisma.appSystem.create({ data: { tenantId: tid, type: t as Any, name: `${t} ${label}` } })).id;
    return { tid, sys };
  };
  const member = (userId: string, tenantId: string, role: "OWNER" | "STAFF", permissions: Record<string, unknown> = {}) =>
    prisma.membership.create({ data: { userId, tenantId, role, unitAccess: ["*"], permissions: permissions as never, acceptedAt: new Date() } });
  const A = await mkShop("A", ["BOOKING", "MEMBER", "COUPON", "MEETING", "KANBAN", "CHAT", "INVENTORY", "ACCOUNT"]);
  const B = await mkShop("B", ["MEMBER", "KANBAN", "CRM"]);
  const owner = await mkUser("owner");
  const staffFew = await mkUser("staff-few");
  const staffMeet = await mkUser("staff-meet");
  const staffNoAi = await mkUser("staff-noai");
  const outsider = await mkUser("outsider");
  await member(owner.id, A.tid, "OWNER");
  await member(owner.id, B.tid, "OWNER");
  await member(staffFew.id, A.tid, "STAFF", { "ai.chat.send": true });
  await member(staffMeet.id, A.tid, "STAFF", { "ai.chat.send": true, "kb.*": true });
  await member(staffNoAi.id, A.tid, "STAFF", {});
  await member(outsider.id, B.tid, "OWNER");
  // ห้องประชุม: ค่าเริ่มต้นของระดับเลขา = OFF ⇒ ร้าน A เปิดให้อ่าน (READ) เพื่อทดสอบเครื่องมือของคน
  await prisma.aiSystemAccess.create({ data: { tenantId: A.tid, module: "meeting", level: "READ", setById: owner.id } });
  const as = (u: { id: string }, tid: string) => Object.assign(SESSION, { userId: u.id, tenantId: tid });

  // ── ตัวช่วย HTTP ──
  const form = (o2: Record<string, string>) => new URLSearchParams(o2).toString();
  const post = async (h: (r: Request) => Promise<Response>, url: string, body: string, headers: Record<string, string>) => {
    const res = await h(new Request(url, { method: "POST", headers, body }));
    const text = await res.text();
    let json: Any = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { _raw: text }; }
    return { status: res.status, json, headers: res.headers };
  };
  const register = (meta: Any, ip = ipOf(1), ct = "application/json") => post(regRoute.POST, `${ORIGIN}/api/oauth/register`, typeof meta === "string" ? meta : JSON.stringify(meta), { "content-type": ct, "x-forwarded-for": ip });
  const token = (params: Record<string, string>, ip = ipOf(2), extra: Record<string, string> = {}) => post(tokRoute.POST, `${ORIGIN}/api/oauth/token`, form(params), { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": ip, ...extra });
  const revoke = (params: Record<string, string>) => post(revRoute.POST, `${ORIGIN}/api/oauth/revoke`, form(params), { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": ipOf(3) });
  let rid = 0;
  const mcp = async (bearer: string | null, method: string, params: Any = {}, query = "") => {
    const res: Response = await mcpRoute.POST(
      new Request(`${ORIGIN}/api/v1/mcp${query}`, {
        method: "POST",
        headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), "content-type": "application/json", accept: "application/json, text/event-stream", "user-agent": "qc-mcp-oauth/1.0" },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method, params }),
      }),
    );
    const text = await res.text();
    let json: Any = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { _raw: text }; }
    return { status: res.status, json, headers: res.headers };
  };
  const callTool = (tok: string, name: string, args: Any = {}, query = "") => mcp(tok, "tools/call", { name, arguments: args }, query);
  const listNames = async (tok: string, query = ""): Promise<string[]> => ((await mcp(tok, "tools/list", {}, query)).json?.result?.tools ?? []).map((t: Any) => t.name as string);
  const refused = (r: Any) => r.json?.result?.isError === true || typeof r.json?.error?.code === "number";
  const errCode = (r: Any) => r.json?.result?.structuredContent?.error?.code;
  const pkce = () => {
    const verifier = randomBytes(32).toString("base64url");
    secrets.push(verifier);
    return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
  };
  const redirectOf = (e: unknown): string | null => {
    const d = (e as { digest?: string })?.digest;
    const m = typeof d === "string" ? /^NEXT_REDIRECT;[^;]*;(.+);\d+;?/.exec(d) : null;
    return m ? m[1]! : null;
  };
  const fdOf = (o2: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(o2)) fd.set(k, v);
    return fd;
  };
  /** กดบนหน้าความยินยอม (server action เดียวกับหน้า) → URL ที่ถูกพาไป หรือ { error } */
  const decide = async (u: { id: string }, tid: string, params: Record<string, string>, decision: "allow" | "deny", extra: Record<string, string> = {}) => {
    as(u, tid);
    try {
      const r = await consent.decideAuthorizeAction({ error: null }, fdOf({ ...params, decision, tenantId: tid, ...extra }));
      return { url: null as string | null, error: r?.error ?? null };
    } catch (e) {
      const url = redirectOf(e);
      if (!url) throw e;
      return { url, error: null };
    }
  };

  // ═══ M เมทาดาทา ═══
  const forged = new Request(`${ORIGIN}/.well-known/oauth-authorization-server`, { headers: { host: "evil.example", "x-forwarded-host": "evil.example", "x-forwarded-proto": "https" } });
  const asRes: Response = await asRoute.GET(forged);
  const asJ: Any = await asRes.json();
  chk("M1", "RFC 8414: issuer/endpoint ครบ · PKCE S256 · CIMD + none · DCR · revocation · scopes · issuer = origin ตามแบบแม้หัว Host/X-Forwarded-Host ปลอม",
    asRes.status === 200 && asJ.issuer === ORIGIN && asJ.authorization_endpoint === `${ORIGIN}/oauth/authorize` && asJ.token_endpoint === `${ORIGIN}/api/oauth/token` && asJ.registration_endpoint === `${ORIGIN}/api/oauth/register` && asJ.revocation_endpoint === `${ORIGIN}/api/oauth/revoke` &&
    JSON.stringify(asJ.code_challenge_methods_supported) === '["S256"]' && asJ.client_id_metadata_document_supported === true && JSON.stringify(asJ.token_endpoint_auth_methods_supported) === '["none"]' && JSON.stringify(asJ.response_types_supported) === '["code"]' &&
    JSON.stringify(asJ.scopes_supported) === '["leka:read","leka:propose"]' && !JSON.stringify(asJ).includes("evil.example"), "ตามสเปก", JSON.stringify(asJ));
  const prmA: Response = await prmPath.GET(forged, { params: Promise.resolve({ rest: ["api", "v1", "mcp"] }) });
  const prmJ: Any = await prmA.json();
  const prmR: Any = await (await prmRoot.GET(forged)).json();
  const prm404: Response = await prmPath.GET(forged, { params: Promise.resolve({ rest: ["api", "v1", "other"] }) });
  chk("M2", "RFC 9728: resource = <origin>/api/v1/mcp · authorization_servers = [issuer] · แบบต่อ path และที่ราก · path อื่น 404 · ไม่ตามหัวปลอม",
    prmA.status === 200 && prmJ.resource === RESOURCE && JSON.stringify(prmJ.authorization_servers) === JSON.stringify([ORIGIN]) && JSON.stringify(prmJ.bearer_methods_supported) === '["header"]' && prmR.resource === RESOURCE && prm404.status === 404 && !JSON.stringify(prmJ).includes("evil"), "ตามสเปก", JSON.stringify({ prmJ, prmR, s404: prm404.status }));
  const env0 = { APP_URL: process.env.APP_URL, LEKA: process.env.LEKA_OAUTH_ORIGIN, APP_ENV: process.env.APP_ENV };
  process.env.APP_URL = "http://shop.example.com";
  const bad1 = cfg.oauthOrigin();
  const asOff: Response = await asRoute.GET(forged);
  process.env.APP_URL = "https://Leka.Example";
  const good1 = cfg.oauthOrigin();
  process.env.APP_ENV = "production";
  process.env.APP_URL = "http://127.0.0.1:3000";
  const bad2 = cfg.oauthOrigin();
  process.env.LEKA_OAUTH_ORIGIN = "https://leka.plus";
  const good2 = cfg.oauthOrigin();
  process.env.APP_URL = env0.APP_URL;
  process.env.APP_ENV = env0.APP_ENV;
  if (env0.LEKA === undefined) delete process.env.LEKA_OAUTH_ORIGIN;
  else process.env.LEKA_OAUTH_ORIGIN = env0.LEKA;
  chk("M3", "origin ไม่ปลอดภัย (http สาธารณะ · http บน production) = ปิด OAuth (เมทาดาทา 503) · https ตัวพิมพ์ใหญ่ = ทำเป็นตัวเล็ก · LEKA_OAUTH_ORIGIN ทับ APP_URL",
    !bad1.ok && asOff.status === 503 && good1.ok && good1.origin === "https://leka.example" && !bad2.ok && good2.ok && good2.origin === "https://leka.plus" && cfg.oauthOrigin().origin === ORIGIN, "ตามกติกา", JSON.stringify({ bad1, s: asOff.status, good1, bad2, good2 }));

  // ═══ H หัว 401 ═══
  const h1 = await mcp(null, "initialize", { protocolVersion: "2025-06-18" });
  const h1w = h1.headers.get("www-authenticate") ?? "";
  const h2 = await mcp("leka_at_notarealtoken0000000000000000000000000", "tools/list");
  const h2w = h2.headers.get("www-authenticate") ?? "";
  chk("H1", "ไม่มีโทเคน → 401 + WWW-Authenticate: Bearer realm=\"leka\", resource_metadata=\"<origin>/.well-known/oauth-protected-resource/api/v1/mcp\", scope=… (JSON-RPC error)",
    h1.status === 401 && h1w.startsWith('Bearer realm="leka", ') && h1w.includes(`resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/api/v1/mcp"`) && h1w.includes('scope="leka:read leka:propose"') && h1.json?.error?.code === -32001, "401", `${h1.status} ${h1w}`);
  chk("H2", "โทเคน OAuth ปลอม → 401 + error=\"invalid_token\" + resource_metadata", h2.status === 401 && /error="invalid_token"/.test(h2w) && h2w.includes("resource_metadata="), "401", `${h2.status} ${h2w}`);

  // ═══ U กติกา redirect + กลับหลังล็อกอิน ═══
  const reg2 = ["http://127.0.0.1/callback", "http://localhost/callback", "https://claude.ai/api/mcp/auth_callback"];
  chk("U1", "redirect: https ตรงตัว · loopback ไม่สนพอร์ต (127.0.0.1 และ localhost) · ชื่อโฮสต์/path/query ต้องตรง · https ไม่ยอมพอร์ต/ตัวท้ายต่าง",
    redirect.redirectMatches("https://claude.ai/api/mcp/auth_callback", reg2) && redirect.redirectMatches("http://127.0.0.1:53111/callback", reg2) && redirect.redirectMatches("http://localhost:3118/callback", reg2) &&
    !redirect.redirectMatches("http://127.0.0.1:53111/other", reg2) && !redirect.redirectMatches("http://127.0.0.2:5/callback", ["http://127.0.0.1/callback"]) && !redirect.redirectMatches("http://localhost:1/callback", ["http://127.0.0.1/callback"]) &&
    !redirect.redirectMatches("https://claude.ai/api/mcp/auth_callback/", reg2) && !redirect.redirectMatches("https://claude.ai:444/api/mcp/auth_callback", reg2) && !redirect.redirectMatches("https://claude.ai/api/mcp/auth_callback?x=1", reg2) && !redirect.redirectMatches("http://127.0.0.1:5/callback?x=1", reg2), "ตามกติกา", "");
  const okRet = returnTo.safeReturnPath("/oauth/authorize?client_id=x&state=y");
  const badRets = ["//evil.com/oauth/authorize?", "https://evil.com/oauth/authorize?x", "/oauth/authorize/../../app?x", "/oauth/authorizex?x", "/oauth/authorize?\\@evil", "/\\evil.com", "/oauth/authorize?a=1\nb", "/app"];
  chk("U2", "กลับหน้าอนุญาตหลังล็อกอิน: รับเฉพาะ /oauth/authorize?… · ทาง // · scheme · .. · \\ · ขึ้นบรรทัด = ไม่รับ (ไม่มี open redirect)", okRet === "/oauth/authorize?client_id=x&state=y" && badRets.every((b) => returnTo.safeReturnPath(b) === null), "null", JSON.stringify(badRets.map((b) => [b, returnTo.safeReturnPath(b)])));

  const { proxy } = await import("@/proxy");
  const { NextRequest } = await import("next/server");
  const px = proxy(new NextRequest(`${ORIGIN}/oauth/authorize?client_id=x`));
  const pxOther = proxy(new NextRequest(`${ORIGIN}/login`));
  chk("U3", "หน้าอนุญาต /oauth/* ฝัง iframe ไม่ได้ (CSP frame-ancestors 'none' + X-Frame-Options DENY) + Cache-Control no-store · หน้าอื่นไม่ถูกแตะ",
    px.headers.get("content-security-policy") === "frame-ancestors 'none'" && px.headers.get("x-frame-options") === "DENY" && px.headers.get("cache-control") === "no-store" && !pxOther.headers.get("content-security-policy"), "กัน", JSON.stringify([...px.headers.entries()]));

  // ═══ D DCR ═══
  const CLAUDE_CB = "https://claude.ai/api/mcp/auth_callback";
  const d1 = await register({ client_name: "Claude", redirect_uris: [CLAUDE_CB], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "client_secret_post" });
  const cid: string = d1.json?.client_id;
  if (cid) clientIds.push(cid);
  chk("D1", "DCR → 201 client_id (lkc_) · public client (token_endpoint_auth_method none แม้ขอ secret) · ไม่มี client_secret · no-store · CORS *",
    d1.status === 201 && /^lkc_/.test(cid ?? "") && d1.json?.token_endpoint_auth_method === "none" && !("client_secret" in (d1.json ?? {})) && JSON.stringify(d1.json?.redirect_uris) === JSON.stringify([CLAUDE_CB]) && d1.headers.get("cache-control") === "no-store" && d1.headers.get("access-control-allow-origin") === "*", "201", JSON.stringify(d1));
  const badMetas: [string, Any, string?][] = [
    ["ไม่มี redirect", { client_name: "x" }],
    ["http สาธารณะ", { redirect_uris: ["http://evil.example/cb"] }],
    ["fragment", { redirect_uris: ["https://ok.example/cb#x"] }],
    ["scheme แปลก", { redirect_uris: ["javascript:alert(1)"] }],
    ["custom scheme", { redirect_uris: ["myapp://cb"] }],
    ["client_credentials", { redirect_uris: [CLAUDE_CB], grant_types: ["client_credentials"] }],
    ["implicit", { redirect_uris: [CLAUDE_CB], response_types: ["token"] }],
    ["array body", [1]],
    ["ไม่ใช่ JSON", "client_name=x", "application/x-www-form-urlencoded"],
  ];
  const d2 = await Promise.all(badMetas.map(async ([n, m, ct]) => [n, await register(m, ipOf(4), ct)] as const));
  chk("D2", `DCR ค่าผิด → 400 invalid_redirect_uri / invalid_client_metadata (${badMetas.map((b) => b[0]).join(" · ")})`, d2.every(([, r]) => r.status === 400 && /^invalid_(redirect_uri|client_metadata)$/.test(r.json?.error ?? "")), "400", JSON.stringify(d2.map(([n, r]) => [n, r.status, r.json?.error])));
  const d3: number[] = [];
  for (let i = 0; i < cfg.LIMITS.registerPerIpPerMin + 1; i++) {
    const r = await register({ client_name: `flood ${i}`, redirect_uris: ["https://flood.example/cb"] }, ipOf(5));
    if (r.json?.client_id) clientIds.push(r.json.client_id);
    d3.push(r.status);
  }
  chk("D3", `เพดาน DCR ต่อ IP: ${cfg.LIMITS.registerPerIpPerMin} ครั้ง/นาทีผ่าน · ครั้งถัดไป 429 + Retry-After (ต่อวัน ${cfg.LIMITS.registerPerIpPerDay} · ทั้งระบบ ${cfg.LIMITS.registerGlobalPerDay}/วัน)`, d3.slice(0, -1).every((s) => s === 201) && d3.at(-1) === 429, "429", JSON.stringify(d3));
  const old = await prisma.mcpOAuthClient.create({ data: { clientId: `lkc_qcold_${RUN}`, kind: "dcr", name: "เก่าไม่เคยใช้", redirectUris: ["https://old.example/cb"], createdAt: new Date(Date.now() - 8 * 24 * 3600_000) } });
  clientIds.push(old.clientId);
  await register({ client_name: "trigger cleanup", redirect_uris: ["https://ok.example/cb"] }, ipOf(6)).then((r) => r.json?.client_id && clientIds.push(r.json.client_id));
  chk("D4", "ลูกข่าย DCR ที่ไม่เคยใช้เกิน 7 วันถูกลบตอนมีการลงทะเบียนใหม่", (await prisma.mcpOAuthClient.count({ where: { clientId: old.clientId } })) === 0, "ลบ", "ยังอยู่", "MAJOR");

  // ═══ C CIMD ═══
  const CC_URL = "https://claude.ai/oauth/claude-code-client-metadata";
  const ccDoc = { client_id: CC_URL, client_name: "Claude Code", client_uri: "https://claude.ai", redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], application_type: "native", token_endpoint_auth_method: "none" };
  const fetched: string[] = [];
  const stubFetch = (body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) =>
    (async (u: string) => {
      fetched.push(String(u));
      return new Response(typeof body === "string" ? body : JSON.stringify(body), { status: init.status ?? 200, headers: { "content-type": "application/json", ...(init.headers ?? {}) } });
    }) as unknown as typeof fetch;
  const publicDns = async () => "160.79.104.10";
  await prisma.mcpOAuthClient.deleteMany({ where: { clientId: CC_URL } });
  const c1 = await clients.resolveClient(CC_URL, { fetch: stubFetch(ccDoc, { headers: { "cache-control": "max-age=60" } }), lookup: publicDns });
  const c1row = await prisma.mcpOAuthClient.findUnique({ where: { clientId: CC_URL } });
  clientIds.push(CC_URL);
  const c1again = await clients.resolveClient(CC_URL, { fetch: stubFetch({ broken: true }), lookup: publicDns });
  chk("C1", "CIMD (เอกสารจริงของ Claude Code ผ่าน fetch ปลอม) → ลูกข่าย cimd · loopback 2 ตัว · แคช ≥ 5 นาที (max-age=60 ถูกยกขึ้นเป็นขั้นต่ำ) · ครั้งที่สองใช้แคช ไม่ดึงซ้ำ",
    c1.ok && c1.client.kind === "cimd" && c1.client.name === "Claude Code" && c1.client.redirectUris.length === 2 && !!c1row?.cacheUntil && c1row.cacheUntil.getTime() - Date.now() > 4 * 60_000 && c1again.ok && fetched.length === 1, "ok", JSON.stringify({ c1, fetched }));
  const ssrf: [string, string, Any][] = [
    ["IP ภายใน 10/8", "https://cimd.example/a.json", { lookup: async () => "10.0.0.5" }],
    ["metadata ของคลาวด์", "https://cimd.example/b.json", { lookup: async () => "169.254.169.254" }],
    ["loopback", "https://cimd.example/c.json", { lookup: async () => "127.0.0.1" }],
    ["IPv6 ภายใน", "https://cimd.example/d.json", { lookup: async () => "fd00::1" }],
    ["DNS ไม่ตอบ", "https://cimd.example/e.json", { lookup: async () => null }],
    ["IP ตรง ๆ", "https://10.1.2.3/client.json", {}],
    ["http", "http://cimd.example/f.json", {}],
    ["ไม่มี path", "https://cimd.example/", {}],
    ["มี ..", "https://cimd.example/a/../b.json", {}],
    ["มี fragment", "https://cimd.example/a.json#x", {}],
  ];
  const ssrfRes = await Promise.all(ssrf.map(async ([n, url, deps]) => {
    const before = fetched.length;
    const r = await clients.resolveClient(url, { fetch: stubFetch({ ...ccDoc, client_id: url }), ...deps });
    return [n, r.ok, fetched.length - before] as const;
  }));
  chk("C2", `CIMD กัน SSRF: ${ssrf.map((s) => s[0]).join(" · ")} → ปฏิเสธ และไม่มีการดึงเลย`, ssrfRes.every(([, ok, n]) => !ok && n === 0), "ปฏิเสธ", JSON.stringify(ssrfRes));
  const cimdBad: [string, string, Any][] = [
    ["client_id ไม่ตรง", "https://cimd.example/m1.json", stubFetch({ ...ccDoc, client_id: "https://cimd.example/other.json" })],
    ["redirect 302", "https://cimd.example/m2.json", stubFetch("", { status: 302, headers: { location: "http://169.254.169.254/" } })],
    ["ใหญ่เกิน", "https://cimd.example/m3.json", stubFetch({ ...ccDoc, client_id: "https://cimd.example/m3.json", pad: "x".repeat(20_000) })],
    ["มี client_secret", "https://cimd.example/m4.json", stubFetch({ ...ccDoc, client_id: "https://cimd.example/m4.json", client_secret: "s" })],
    ["ไม่ใช่ JSON", "https://cimd.example/m5.json", stubFetch("<html>")],
    ["redirect http สาธารณะ", "https://cimd.example/m6.json", stubFetch({ ...ccDoc, client_id: "https://cimd.example/m6.json", redirect_uris: ["http://evil.example/cb"] })],
    ["private_key_jwt", "https://cimd.example/m7.json", stubFetch({ ...ccDoc, client_id: "https://cimd.example/m7.json", token_endpoint_auth_method: "private_key_jwt" })],
  ];
  const cbad = await Promise.all(cimdBad.map(async ([n, url, f]) => [n, (await clients.resolveClient(url, { fetch: f, lookup: publicDns })).ok] as const));
  chk("C3", `CIMD เอกสารใช้ไม่ได้ (${cimdBad.map((b) => b[0]).join(" · ")}) → ปฏิเสธ · ไม่บันทึกลูกข่าย`, cbad.every(([, ok]) => !ok) && (await prisma.mcpOAuthClient.count({ where: { clientId: { startsWith: "https://cimd.example/" } } })) === 0, "ปฏิเสธ", JSON.stringify(cbad));
  const ccPk = pkce();
  const ccChk = await authz.checkAuthorizeRequest({ response_type: "code", client_id: CC_URL, redirect_uri: "http://127.0.0.1:41234/callback", code_challenge: ccPk.challenge, code_challenge_method: "S256", resource: RESOURCE, state: "s1" });
  chk("C4", "คำขออนุญาตของ Claude Code (CIMD · loopback พอร์ตสุ่ม) ผ่าน · หน้าแสดง \"Claude Code\" ที่ระบบรู้จัก + คำเตือน loopback", ccChk.ok && ccChk.req.knownAs === "Claude Code" && ccChk.req.loopback === true && ccChk.req.redirectHost === "127.0.0.1:41234", "ok", JSON.stringify(ccChk).slice(0, 400));

  // ═══ A ตรวจคำขออนุญาต ═══
  const pk = pkce();
  const base = { response_type: "code", client_id: cid, redirect_uri: CLAUDE_CB, code_challenge: pk.challenge, code_challenge_method: "S256", resource: RESOURCE, state: "st-123", scope: "leka:read leka:propose" };
  const a0 = await authz.checkAuthorizeRequest(base);
  chk("A0", "คำขอถูกต้อง (Claude · claude.ai) → ok · ระบบรู้จัก (โฮสต์ redirect) · ไม่ใช่ loopback", a0.ok && a0.req.knownAs === "Claude" && !a0.req.loopback && a0.req.redirectHost === "claude.ai" && a0.req.resource === RESOURCE, "ok", JSON.stringify(a0).slice(0, 300));
  const disp = async (p: Any) => authz.checkAuthorizeRequest(p);
  const dCases: [string, Any][] = [
    ["client ไม่รู้จัก", { ...base, client_id: "lkc_nope" }],
    ["ไม่มี client", { ...base, client_id: undefined }],
    ["redirect ไม่ได้ลงทะเบียน", { ...base, redirect_uri: "https://evil.example/cb" }],
    ["redirect ต่อท้าย", { ...base, redirect_uri: `${CLAUDE_CB}/x` }],
    ["ไม่มี redirect", { ...base, redirect_uri: undefined }],
    ["พารามิเตอร์ซ้ำ", { duplicate: "redirect_uri" }],
  ];
  const dRes = await Promise.all(dCases.map(async ([n, p]) => [n, await disp(p)] as const));
  chk("A1", `client/redirect ผิด (${dCases.map((c) => c[0]).join(" · ")}) → แสดงบนหน้า (kind display) ไม่ redirect`, dRes.every(([, r]) => !r.ok && r.kind === "display" && !("url" in r)), "display", JSON.stringify(dRes.map(([n, r]) => [n, r.kind])));
  const rCases: [string, Any, string][] = [
    ["response_type=token", { ...base, response_type: "token" }, "unsupported_response_type"],
    ["ไม่มี response_type", { ...base, response_type: undefined }, "unsupported_response_type"],
    ["ไม่มี PKCE", { ...base, code_challenge: undefined }, "invalid_request"],
    ["PKCE plain", { ...base, code_challenge_method: "plain" }, "invalid_request"],
    ["PKCE ไม่ระบุ method", { ...base, code_challenge_method: undefined }, "invalid_request"],
    ["challenge ผิดรูป", { ...base, code_challenge: "short" }, "invalid_request"],
    ["ไม่มี resource", { ...base, resource: undefined }, "invalid_target"],
    ["resource ของคนอื่น", { ...base, resource: "https://evil.example/api/v1/mcp" }, "invalid_target"],
    ["resource path อื่น", { ...base, resource: `${ORIGIN}/api/v1/other` }, "invalid_target"],
    ["resource มี fragment", { ...base, resource: `${RESOURCE}#x` }, "invalid_target"],
    ["prompt=none", { ...base, prompt: "none" }, "consent_required"],
  ];
  const rRes = await Promise.all(rCases.map(async ([n, p, code]) => {
    const r = await disp(p);
    const u = !r.ok && r.kind === "redirect" ? new URL(r.url) : null;
    return [n, !!u && `${u.origin}${u.pathname}` === CLAUDE_CB && u.searchParams.get("error") === code && u.searchParams.get("state") === "st-123" && u.searchParams.get("iss") === ORIGIN && !u.searchParams.has("code"), r] as const;
  }));
  chk("A2", `ข้ออื่นผิด (${rCases.map((c) => c[0]).join(" · ")}) → ส่งกลับ redirect_uri ที่ลงทะเบียนพร้อม error ที่ถูก + state + iss · ไม่มี code`, rRes.every(([, ok]) => ok), "redirect error", JSON.stringify(rRes.filter(([, ok]) => !ok).map(([n, , r]) => [n, r])));
  const a3 = await disp({ ...base, resource: `${RESOURCE}?mode=read` });
  const a3b = await disp({ ...base, resource: `${ORIGIN.toUpperCase().replace("HTTP", "http")}/api/v1/mcp/` });
  chk("A3", "resource แบบที่ผู้ใช้วาง (มี ?mode=read · ตัวพิมพ์ใหญ่ที่โฮสต์ · / ท้าย) → ยอม และผูกกับ resource ตามแบบ", a3.ok && a3.req.resource === RESOURCE && a3b.ok && a3b.req.resource === RESOURCE, "ok", JSON.stringify({ a3, a3b }).slice(0, 300), "MAJOR");
  // ปลอมชื่อ: DCR ตั้งชื่อ Claude แต่ redirect เป็นของคนอื่น
  const imp = await register({ client_name: "Claude", redirect_uris: ["https://evil.example/cb"] }, ipOf(7));
  clientIds.push(imp.json?.client_id);
  const impChk = await disp({ ...base, client_id: imp.json?.client_id, redirect_uri: "https://evil.example/cb" });
  chk("A4", "DCR อ้างชื่อ \"Claude\" แต่ redirect เป็นโฮสต์อื่น → ไม่ถือว่ารู้จัก · ธงปลอมชื่อ · หน้าแสดงโฮสต์ปลายทาง", impChk.ok && impChk.req.knownAs === null && impChk.req.impersonationRisk === true && impChk.req.redirectHost === "evil.example", "เตือน", JSON.stringify(impChk).slice(0, 300));

  // ความยินยอม (server action ของหน้า)
  const p0 = Object.fromEntries(Object.entries(base).filter(([, v]) => v !== undefined)) as Record<string, string>;
  const deny = await decide(owner, A.tid, p0, "deny");
  const du = deny.url ? new URL(deny.url) : null;
  chk("A5", "ไม่อนุญาต → กลับแอปด้วย error=access_denied + state + iss · ไม่มีรหัสเกิดในฐาน", !!du && du.searchParams.get("error") === "access_denied" && du.searchParams.get("state") === "st-123" && du.searchParams.get("iss") === ORIGIN && !du.searchParams.has("code") && (await prisma.mcpOAuthCode.count({ where: { tenantId: A.tid } })) === 0, "access_denied", JSON.stringify(deny));
  const noAi = await decide(staffNoAi, A.tid, p0, "allow");
  const notMember = await decide(outsider, A.tid, p0, "allow");
  const badRedirect = await decide(owner, A.tid, { ...p0, redirect_uri: "https://evil.example/cb" }, "allow");
  const tampered = await decide(owner, A.tid, { ...p0, code_challenge_method: "plain" }, "allow");
  chk("A6", "อนุญาตไม่ได้: คนที่ไม่มีสิทธิ์ใช้ผู้ช่วย (ai.chat.send) · ไม่ได้อยู่ร้านที่เลือก → ข้อความบนหน้า · redirect ปลอมในฟอร์ม = ข้อความ (ไม่ redirect) · แก้ฟอร์มเป็น PKCE plain = ส่ง error กลับ ไม่ออกรหัส",
    !noAi.url && /สิทธิ์/.test(noAi.error ?? "") && !notMember.url && !!notMember.error && !badRedirect.url && !!badRedirect.error && !!tampered.url && new URL(tampered.url).searchParams.get("error") === "invalid_request" && (await prisma.mcpOAuthCode.count({ where: { tenantId: A.tid } })) === 0,
    "ไม่ออกรหัส", JSON.stringify({ noAi, notMember, badRedirect, tampered }));

  /** ขั้นตอนเต็ม: อนุญาตบนหน้า → รหัส */
  const getCode = async (u: { id: string }, tid: string, opts: { readOnly?: boolean; clientId?: string; redirectUri?: string; scope?: string } = {}) => {
    const k = pkce();
    const params: Record<string, string> = { ...p0, client_id: opts.clientId ?? cid, redirect_uri: opts.redirectUri ?? CLAUDE_CB, code_challenge: k.challenge, ...(opts.scope !== undefined ? { scope: opts.scope } : {}) };
    const r = await decide(u, tid, params, "allow", opts.readOnly ? { readOnly: "1" } : {});
    const url = r.url ? new URL(r.url) : null;
    const code = url?.searchParams.get("code") ?? "";
    if (code) secrets.push(code);
    return { code, verifier: k.verifier, url, redirectUri: params.redirect_uri!, clientId: params.client_id! };
  };
  const exchange = async (g: { code: string; verifier: string; redirectUri: string; clientId: string }, over: Record<string, string> = {}) =>
    token({ grant_type: "authorization_code", code: g.code, redirect_uri: g.redirectUri, code_verifier: g.verifier, client_id: g.clientId, resource: RESOURCE, ...over });
  const connect = async (u: { id: string }, tid: string, opts: { readOnly?: boolean } = {}) => {
    const g = await getCode(u, tid, opts);
    const t = await exchange(g);
    if (t.json?.access_token) secrets.push(t.json.access_token, t.json.refresh_token);
    return t.json as { access_token: string; refresh_token: string; scope: string };
  };

  const g1 = await getCode(owner, A.tid);
  chk("A7", "อนุญาต → กลับแอปด้วย code (leka_ac_) + state + iss · รหัสในฐานเป็น hash · อายุ ≤ 5 นาที",
    !!g1.url && `${g1.url.origin}${g1.url.pathname}` === CLAUDE_CB && /^leka_ac_/.test(g1.code) && g1.url.searchParams.get("state") === "st-123" && g1.url.searchParams.get("iss") === ORIGIN &&
    !!(await prisma.mcpOAuthCode.findFirst({ where: { codeHash: createHash("sha256").update(g1.code).digest("hex"), expiresAt: { lte: new Date(Date.now() + 5 * 60_000) } } })), "code", g1.url?.toString() ?? "");

  // ═══ T แลกโทเคน ═══
  const t1 = await exchange(g1);
  const tj = t1.json ?? {};
  secrets.push(tj.access_token, tj.refresh_token);
  const tokRows = await prisma.mcpOAuthToken.findMany({ where: { tenantId: A.tid } });
  chk("T1", "แลกรหัส → access (leka_at_ · 1 ชม.) + refresh (leka_rt_) + scope · Cache-Control no-store · CORS * · ฐานเก็บ sha256 เท่านั้น · มีการเชื่อม 1 แถว",
    t1.status === 200 && /^leka_at_[A-Za-z0-9_-]{43}$/.test(tj.access_token ?? "") && /^leka_rt_[A-Za-z0-9_-]{43}$/.test(tj.refresh_token ?? "") && tj.token_type === "Bearer" && tj.expires_in === 3600 && tj.scope === "leka:read leka:propose" &&
    t1.headers.get("cache-control") === "no-store" && t1.headers.get("access-control-allow-origin") === "*" && tokRows.length === 2 && tokRows.every((r) => /^[0-9a-f]{64}$/.test(r.tokenHash)) &&
    (await prisma.mcpOAuthGrant.count({ where: { tenantId: A.tid, userId: owner.id } })) === 1, "โทเคน", JSON.stringify({ s: t1.status, tj: { ...tj, access_token: !!tj.access_token, refresh_token: !!tj.refresh_token } }));
  const ownerTok: string = tj.access_token;
  const ownerRefresh: string = tj.refresh_token;
  const fails: [string, () => Promise<Any>, string][] = [];
  const gA = await getCode(owner, A.tid);
  fails.push(["verifier ผิด", () => exchange(gA, { code_verifier: pkce().verifier }), "invalid_grant"]);
  const gB = await getCode(owner, A.tid);
  fails.push(["ไม่มี verifier", () => exchange(gB, { code_verifier: "" }), "invalid_request"]);
  const gC = await getCode(owner, A.tid);
  fails.push(["redirect_uri ไม่ตรง", () => exchange(gC, { redirect_uri: `${CLAUDE_CB}?x=1` }), "invalid_grant"]);
  const other = await register({ client_name: "อีกแอป", redirect_uris: [CLAUDE_CB] }, ipOf(8));
  clientIds.push(other.json?.client_id);
  const gD = await getCode(owner, A.tid);
  fails.push(["ลูกข่ายอื่น", () => exchange(gD, { client_id: other.json?.client_id }), "invalid_grant"]);
  const gE = await getCode(owner, A.tid);
  fails.push(["resource อื่น", () => exchange(gE, { resource: "https://evil.example/api/v1/mcp" }), "invalid_target"]);
  const gF = await getCode(owner, A.tid);
  await prisma.mcpOAuthCode.updateMany({ where: { codeHash: createHash("sha256").update(gF.code).digest("hex") }, data: { expiresAt: new Date(Date.now() - 1000) } });
  fails.push(["รหัสหมดอายุ", () => exchange(gF), "invalid_grant"]);
  fails.push(["ไม่มี client_id", () => token({ grant_type: "authorization_code", code: "x", redirect_uri: CLAUDE_CB, code_verifier: pk.verifier }), "invalid_client"]);
  fails.push(["client_id ไม่รู้จัก", () => exchange({ ...gA, clientId: "lkc_nope" }), "invalid_client"]);
  fails.push(["grant password", () => token({ grant_type: "password", username: "a", password: "b", client_id: cid }), "unsupported_grant_type"]);
  fails.push(["grant client_credentials", () => token({ grant_type: "client_credentials", client_id: cid }), "unsupported_grant_type"]);
  fails.push(["รหัสปลอม", () => exchange({ ...gA, code: "leka_ac_fake" }), "invalid_grant"]);
  const fRes: [string, number, string, boolean][] = [];
  for (const [n, f, code] of fails) {
    const r = await f();
    fRes.push([n, r.status, r.json?.error, r.json?.error === code && !r.json?.access_token]);
  }
  chk("T2", `แลกรหัสล้มทุกแบบ (${fails.map((f) => f[0]).join(" · ")}) → error ที่ถูก ไม่มีโทเคน`, fRes.every((x) => x[3]), "error", JSON.stringify(fRes));
  const gAAgain = await exchange(gA); // รหัสที่ถูกใช้ (verifier ผิด) ไปแล้วใช้อีกด้วย verifier ถูก
  chk("T3", "รหัสที่ถูกลองด้วย verifier ผิดแล้ว ใช้ไม่ได้อีก แม้ verifier ถูก (ใช้ครั้งเดียว)", gAAgain.json?.error === "invalid_grant", "invalid_grant", JSON.stringify(gAAgain.json));
  // รหัสซ้ำหลังแลกสำเร็จ ⇒ เพิกถอนการเชื่อมที่เกิดจากรหัสนั้น
  const gR = await getCode(owner, A.tid);
  const tR = await exchange(gR);
  secrets.push(tR.json?.access_token, tR.json?.refresh_token);
  const before = await mcp(tR.json?.access_token, "ping");
  const reuse = await exchange(gR);
  const after = await mcp(tR.json?.access_token, "ping");
  chk("T4", "แลกรหัสเดิมซ้ำหลังสำเร็จ → invalid_grant + เพิกถอนการเชื่อมที่ได้จากรหัสนั้น (โทเคนที่ออกไปแล้ว 401)", before.status === 200 && reuse.json?.error === "invalid_grant" && after.status === 401, "เพิกถอน", JSON.stringify({ b: before.status, r: reuse.json, a: after.status }));
  const jsonTok = await post(tokRoute.POST, `${ORIGIN}/api/oauth/token`, "{bad", { "content-type": "application/json", "x-forwarded-for": ipOf(2) });
  const dupTok = await post(tokRoute.POST, `${ORIGIN}/api/oauth/token`, "grant_type=authorization_code&code=a&code=b", { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": ipOf(2) });
  chk("T5", "ปลายทางโทเคน: JSON ผิดรูป / พารามิเตอร์ซ้ำ → 400 invalid_request", jsonTok.status === 400 && jsonTok.json?.error === "invalid_request" && dupTok.status === 400 && dupTok.json?.error === "invalid_request", "400", JSON.stringify({ jsonTok, dupTok }), "MAJOR");

  // ═══ R หมุน refresh ═══
  const r1 = await token({ grant_type: "refresh_token", refresh_token: ownerRefresh, client_id: cid });
  secrets.push(r1.json?.access_token, r1.json?.refresh_token);
  const oldRow = await prisma.mcpOAuthToken.findUnique({ where: { tokenHash: createHash("sha256").update(ownerRefresh).digest("hex") } });
  const r1use = await mcp(r1.json?.access_token, "ping");
  chk("R1", "refresh → access + refresh ใหม่ (หมุน) · ใบเก่าถูกตั้ง usedAt · access ใหม่ใช้ได้", r1.status === 200 && !!r1.json?.access_token && r1.json?.refresh_token !== ownerRefresh && !!oldRow?.usedAt && r1use.status === 200, "หมุน", JSON.stringify({ s: r1.status, e: r1.json?.error, used: oldRow?.usedAt, u: r1use.status }));
  const r1wrong = await token({ grant_type: "refresh_token", refresh_token: r1.json?.refresh_token, client_id: other.json?.client_id });
  const r1wide = await (async () => {
    const ro = await connect(owner, A.tid, { readOnly: true });
    return token({ grant_type: "refresh_token", refresh_token: ro.refresh_token, client_id: cid, scope: "leka:read leka:propose" });
  })();
  chk("R2", "refresh ด้วยลูกข่ายอื่น → invalid_grant · ขอขอบเขตกว้างกว่าเดิม → invalid_scope", r1wrong.json?.error === "invalid_grant" && r1wide.json?.error === "invalid_scope", "ปฏิเสธ", JSON.stringify({ r1wrong: r1wrong.json, r1wide: r1wide.json }));
  const reuseOld = await token({ grant_type: "refresh_token", refresh_token: ownerRefresh, client_id: cid });
  const famAccess = await mcp(r1.json?.access_token, "ping");
  const famRefresh = await token({ grant_type: "refresh_token", refresh_token: r1.json?.refresh_token, client_id: cid });
  const famGrant = await prisma.mcpOAuthGrant.findFirst({ where: { id: oldRow?.grantId ?? "x" } });
  chk("R3", "ใช้ refresh ที่หมุนไปแล้วซ้ำ → invalid_grant + เพิกถอนทั้งครอบครัว (access ล่าสุด 401 · refresh ล่าสุดใช้ไม่ได้ · การเชื่อม revokeReason refresh_reuse)",
    reuseOld.json?.error === "invalid_grant" && famAccess.status === 401 && famRefresh.json?.error === "invalid_grant" && !!famGrant?.revokedAt && famGrant?.revokeReason === "refresh_reuse", "เพิกถอน", JSON.stringify({ reuseOld: reuseOld.json, fa: famAccess.status, fr: famRefresh.json, g: famGrant?.revokeReason }));
  // ═══ RV ปลายทางเพิกถอน ═══
  const rv = await connect(owner, A.tid);
  const rvOk = await mcp(rv.access_token, "ping");
  const rvWrong = await revoke({ token: rv.refresh_token, client_id: other.json?.client_id });
  const rvStill = await mcp(rv.access_token, "ping");
  const rvRes = await revoke({ token: rv.refresh_token, client_id: cid });
  const rvAfter = await mcp(rv.access_token, "ping");
  const rvUnknown = await revoke({ token: "whatever", client_id: cid });
  chk("RV1", "RFC 7009: ลูกข่ายอื่นเพิกถอนไม่ได้ (ตอบ 200 แต่ไม่มีผล) · ลูกข่ายเจ้าของเพิกถอน refresh = ตัดการเชื่อม (access 401) · โทเคนที่ไม่รู้จัก = 200",
    rvOk.status === 200 && rvWrong.status === 200 && rvStill.status === 200 && rvRes.status === 200 && rvAfter.status === 401 && rvUnknown.status === 200, "ตามสเปก", JSON.stringify([rvOk.status, rvWrong.status, rvStill.status, rvRes.status, rvAfter.status, rvUnknown.status]));

  // ═══ P ใช้โทเคนกับ /api/v1/mcp ═══
  const tokOwner = (await connect(owner, A.tid)).access_token;
  const tokFew = (await connect(staffFew, A.tid)).access_token;
  const tokMeet = (await connect(staffMeet, A.tid)).access_token;
  const init = await mcp(tokOwner, "initialize", { protocolVersion: "2025-06-18" });
  const ins = String(init.json?.result?.instructions ?? "");
  chk("P1", "initialize ด้วยโทเคน → serverInfo leka · คำแนะนำบอกว่าทำในนามคนคนหนึ่ง + ข้อเสนอให้คนที่เชื่อมยืนยัน · ไม่มี Shark", init.status === 200 && init.json?.result?.serverInfo?.name === "leka" && /one person of the shop/.test(ins) && /connected person confirms/.test(ins) && !/shark/i.test(ins), "ok", JSON.stringify(init.json).slice(0, 300));
  const reg = new Set((tools.toolRegistry() as Any[]).map((t) => t.def.name as string));
  const writesNowAll = Object.entries(access.HAND_TOOL_ACCESS as Record<string, Any>).filter(([, r]) => r.writesNow).map(([n]) => n);
  const expectedFor = async (u: { id: string }, tid: string, propose = true) => {
    const m = await prisma.membership.findUnique({ where: { userId_tenantId: { userId: u.id, tenantId: tid } } });
    const actor = actorMod.aiMemberActor(tid, u.id, m!);
    const acc = await secAccess.getAccess(tid);
    const types = (await prisma.appSystem.findMany({ where: { tenantId: tid, active: true }, select: { type: true } })).map((s) => s.type);
    // ชุดที่แผงผู้ช่วยในแอปยื่น (ห้องเลขา): แกนกลาง + สกิลที่เห็น (มีเครื่องมือให้คนนี้อย่างน้อย 1) — service.sendMessage
    const visible = skills.skillsForTenant(types).filter((s: Any) => access.toolsOfferedTo(actor, s.tools, acc).length > 0);
    const offered = new Set<string>([...access.toolsOfferedTo(actor, skills.CORE_TOOLS, acc), ...visible.flatMap((s: Any) => access.toolsOfferedTo(actor, s.tools, acc))]);
    return [...offered].filter((n) => reg.has(n) && !mcpTools.MCP_EXCLUDED_TOOLS.has(n) && !writesNowAll.includes(n) && (propose || mcpTools.annotationsOf(n).readOnlyHint)).sort();
  };
  const FB = ["leka_case_status", "leka_report_problem", "leka_request_feature"];
  const cmp = async (label: string, tok: string, u: { id: string }, tid: string) => {
    const listed: string[] = (await listNames(tok)).sort();
    const exp = [...(await expectedFor(u, tid)), ...FB].sort();
    const extra = listed.filter((n) => !exp.includes(n));
    const missing = exp.filter((n) => !listed.includes(n));
    return { label, ok: extra.length === 0 && missing.length === 0 && listed.length > 3, n: listed.length, extra, missing, listed };
  };
  const eqs = [await cmp("เจ้าของ", tokOwner, owner, A.tid), await cmp("พนักงานสิทธิ์น้อย", tokFew, staffFew, A.tid), await cmp("สมาชิกห้องประชุม", tokMeet, staffMeet, A.tid)];
  chk("P2", "tools/list = ชุดที่แผงผู้ช่วยในแอปยื่นให้คนนั้น (toolsOfferedTo · สกิลที่ร้านเปิด · ระดับต่อระบบ) − ข้อยกเว้น MCP − เครื่องมือเขียนทันที + leka_* — เจ้าของ · พนักงานสิทธิ์น้อย · สมาชิกห้องประชุม",
    eqs.every((e) => e.ok) && eqs[0]!.n > eqs[1]!.n, "เท่ากัน", JSON.stringify(eqs.map((e) => ({ l: e.label, n: e.n, extra: e.extra, missing: e.missing }))));
  for (const e of eqs) console.log(`     ขนาดรายการ ${e.label}: ${e.n} เครื่องมือ`);
  const ownerFull = (await mcp(tokOwner, "tools/list")).json?.result?.tools ?? [];
  console.log(`     ≈ token ของ tools/list เจ้าของ: ${mcpTools.listTokens(ownerFull)}`);
  const ownerList = eqs[0]!.listed;
  const fewList = eqs[1]!.listed;
  chk("P3", "เครื่องมือเขียนทันที (ความจำ · คลังความรู้อัตโนมัติ · เปิดเคส · ปฏิทินเพิ่ม/แก้/ยกเลิก) ไม่อยู่ในรายการของใคร · เรียกแล้ว not_for_mcp · ไม่มีอะไรถูกเขียน · ข้อยกเว้นของแอปก็ไม่อยู่ · เครื่องมือของคน (ปฏิทินอ่าน · ห้องประชุม · บัญชี) ของเจ้าของอยู่",
    writesNowAll.length >= 7 && writesNowAll.every((n) => !ownerList.includes(n) && !fewList.includes(n)) && ["ask_clarify", "propose_plan", "open_system", "list_memories"].every((n) => !ownerList.includes(n)) &&
    ownerList.includes("calendar_list") && ownerList.includes("meeting_list_channels") && ownerList.some((n) => n.startsWith("account_")) && !fewList.some((n) => n.startsWith("account_")), "ตัด", JSON.stringify({ writesNowAll, owner: ownerList.length }));
  const mem0 = await prisma.aiMemory.count({ where: { tenantId: A.tid } });
  const cal0 = await prisma.calItem.count({ where: { tenantId: A.tid } }).catch(() => 0);
  const sc0 = await prisma.supportCase.count({ where: { tenantId: A.tid } });
  const wn = await Promise.all([
    callTool(tokOwner, "remember_fact", { fact: "ร้านปิดวันจันทร์" }),
    callTool(tokOwner, "calendar_add", { title: "ประชุม", startAt: "2027-01-05T10:00" }),
    callTool(tokOwner, "support_open_case", { subject: "x", body: "y" }),
    callTool(tokOwner, "kb_auto_save", { title: "x", body: "y" }),
  ]);
  chk("P3b", "เรียกเครื่องมือเขียนทันทีตรง ๆ → not_for_mcp ทุกตัว · ความจำ/ปฏิทิน/เคสไม่เพิ่ม", wn.every((r) => errCode(r) === "not_for_mcp") && (await prisma.aiMemory.count({ where: { tenantId: A.tid } })) === mem0 && ((await prisma.calItem.count({ where: { tenantId: A.tid } }).catch(() => 0)) === cal0) && (await prisma.supportCase.count({ where: { tenantId: A.tid } })) === sc0, "ปฏิเสธ", JSON.stringify(wn.map(errCode)));
  const rd = await callTool(tokOwner, "list_systems", {});
  chk("P4", "เครื่องมืออ่าน (list_systems) → ข้อมูลของร้าน A · isError false", rd.status === 200 && rd.json?.result?.isError === false && /MEETING|ประชุม|BOOKING|นัด/.test(rd.json?.result?.content?.[0]?.text ?? ""), "ข้อมูล", JSON.stringify(rd.json).slice(0, 300));
  // เขียน = ข้อเสนอในห้องของคนนั้น
  const kbW = await callTool(tokOwner, "kb_create_article", { title: `นโยบายจาก Claude ${RUN}`, body: "คืนได้ใน 7 วัน", intent: "เพิ่มนโยบาย" });
  const pidW: string = kbW.json?.result?.structuredContent?.proposalId;
  const propW = pidW ? await prisma.aiProposal.findUnique({ where: { id: pidW } }) : null;
  const grantOwner = await prisma.mcpOAuthGrant.findFirst({ where: { tenantId: A.tid, userId: owner.id, revokedAt: null, conversationId: { not: null } }, orderBy: { createdAt: "desc" } });
  const convW = propW ? await prisma.aiConversation.findUnique({ where: { id: propW.conversationId } }) : null;
  chk("P5", "เครื่องมือเขียน → ข้อเสนอ PENDING ในห้องของคนนั้น (u~<userId>~ · \"ผู้ช่วยภายนอก · <ชื่อแอป>\" · ผูกกับการเชื่อม) · ข้อความบอกว่าคุณกดยืนยันเอง",
    propW?.status === "PENDING" && propW.conversationId.startsWith(`u~${owner.id}~`) && convW?.title === "ผู้ช่วยภายนอก · Claude" && grantOwner?.conversationId === propW.conversationId && /คุณ \(บัญชีที่เชื่อมไว้\)/.test(kbW.json?.result?.content?.[0]?.text ?? ""), "ข้อเสนอ", JSON.stringify({ r: kbW.json?.result?.content?.[0]?.text?.slice(0, 160), conv: propW?.conversationId, title: convW?.title }));
  as(owner, A.tid);
  const panel = await aiActions.loadAiChatAction();
  // ห้องของแอปอาจเป็น "ห้องล่าสุด" ของผู้ใช้ (รายการหลัก) หรือห้องอื่น (keyRoomProposals) — ทั้งสองที่ต้องมีป้ายที่มา
  const card = [...(panel.keyRoomProposals ?? []), ...(panel.pendingProposals ?? [])].find((p: Any) => p.id === pidW);
  as(staffMeet, A.tid);
  const panelStaff = await aiActions.loadAiChatAction();
  const staffConfirm = await aiActions.confirmProposalAction(pidW);
  const stillPending = (await prisma.aiProposal.findUnique({ where: { id: pidW } }))?.status;
  const { inboxForUser } = await import("@/lib/ai/secretary/inbox");
  const inboxOwner = await inboxForUser(owner.id, { tenantId: A.tid });
  const inboxStaff = await inboxForUser(staffMeet.id, { tenantId: A.tid });
  as(owner, A.tid);
  const kb0 = await prisma.kbArticle.count({ where: { tenantId: A.tid } });
  const conf = await aiActions.confirmProposalAction(pidW);
  const kb1 = await prisma.kbArticle.count({ where: { tenantId: A.tid } });
  chk("P6", "ข้อเสนอโผล่บนแผงผู้ช่วยเว็บของคนนั้น (ป้าย \"จากผู้ช่วยภายนอก · Claude\") + กล่องงานเข้าในแอป (origin) · คนอื่นในร้านไม่เห็น ยืนยันแทนไม่ได้ · คนนั้นยืนยันผ่าน confirmProposalAction → EXECUTED + บทความเกิดจริง",
    card?.origin === "จากผู้ช่วยภายนอก · Claude" && ![...(panelStaff.keyRoomProposals ?? []), ...(panelStaff.pendingProposals ?? [])].some((p: Any) => p.id === pidW) && staffConfirm.ok === false && stillPending === "PENDING" &&
    inboxOwner.some((i: Any) => i.id === pidW && i.origin === "จากผู้ช่วยภายนอก · Claude" && i.canApprove) && !inboxStaff.some((i: Any) => i.id === pidW) && conf.ok === true && kb1 === kb0 + 1 && (await prisma.aiProposal.findUnique({ where: { id: pidW } }))?.status === "EXECUTED",
    "ยืนยันได้", JSON.stringify({ origin: card?.origin, staff: staffConfirm, st: stillPending, inboxOwner: inboxOwner.map((i: Any) => [i.id === pidW, i.origin]), conf, kb0, kb1 }));
  // leka:read
  const ro = await connect(owner, A.tid, { readOnly: true });
  const roList = await listNames(ro.access_token);
  const roW = await callTool(ro.access_token, "kb_create_article", { title: "x", body: "y" });
  const roR = await callTool(ro.access_token, "kb_list_articles", {});
  const expRead = [...(await expectedFor(owner, A.tid, false)), ...FB].sort();
  chk("P7", "ขอบเขต leka:read (ติ๊กอ่านอย่างเดียว) → scope ในโทเคน = leka:read · รายการ = ชุดอ่านของคนนั้นพอดี · เรียกเขียน = insufficient_scope ไม่มีข้อเสนอ · อ่านได้",
    ro.scope === "leka:read" && JSON.stringify(roList.sort()) === JSON.stringify(expRead) && !roList.includes("kb_create_article") && errCode(roW) === "insufficient_scope" && !refused(roR), "อ่านอย่างเดียว", JSON.stringify({ scope: ro.scope, n: roList.length, w: errCode(roW) }));
  const KB_SKILL = mcpTools.skillIdOf("kb_list_articles");
  const filt = await listNames(tokOwner, `?skills=${KB_SKILL}&mode=read`);
  const filtBad = await mcp(tokOwner, "tools/list", {}, "?mode=write");
  chk("P8", "?skills= / ?mode=read ยังใช้ได้กับโทเคน · ตัวกรองผิด = 400", filt.length > 0 && filt.every((n: string) => FB.includes(n) || (mcpTools.skillIdOf(n) === KB_SKILL && mcpTools.annotationsOf(n).readOnlyHint)) && filtBad.status === 400, "กรอง", JSON.stringify({ filt, s: filtBad.status }), "MAJOR");
  // ห้องประชุม
  const ch = await prisma.meetingChannel.create({ data: { tenantId: A.tid, systemId: A.sys.MEETING!, name: `ห้องลับ ${RUN}`, kind: "PRIVATE", createdByUserId: staffMeet.id } });
  await prisma.meetingChannelMember.create({ data: { tenantId: A.tid, systemId: A.sys.MEETING!, channelId: ch.id, userId: staffMeet.id } });
  const mMem = await callTool(tokMeet, "meeting_channel_messages", { channelId: ch.id });
  const mList = await callTool(tokMeet, "meeting_list_channels", {});
  const mNon = await callTool(tokFew, "meeting_channel_messages", { channelId: ch.id });
  const mNonList = await callTool(tokFew, "meeting_list_channels", {});
  await prisma.aiSystemAccess.updateMany({ where: { tenantId: A.tid, module: "meeting" }, data: { level: "OFF" } });
  const mOffList = await listNames(tokMeet);
  const mOff = await callTool(tokMeet, "meeting_channel_messages", { channelId: ch.id });
  await prisma.aiSystemAccess.updateMany({ where: { tenantId: A.tid, module: "meeting" }, data: { level: "READ" } });
  chk("P9", "ห้องประชุม: สมาชิกห้องอ่านข้อความห้องส่วนตัวได้ + เห็นห้องในรายการ · คนที่ไม่ใช่สมาชิกอ่านไม่ได้ + ไม่เห็นห้อง · ระดับ Meeting OFF = ไม่อยู่ในรายการ + เรียกไม่ได้",
    !refused(mMem) && (mList.json?.result?.content?.[0]?.text ?? "").includes(ch.name) && refused(mNon) && !(mNonList.json?.result?.content?.[0]?.text ?? "").includes(ch.name) && !mOffList.some((n: string) => n.startsWith("meeting_")) && refused(mOff), "ตามสิทธิ์คน",
    JSON.stringify({ mem: mMem.json?.result?.content?.[0]?.text?.slice(0, 100), non: mNon.json?.result?.content?.[0]?.text?.slice(0, 100), off: errCode(mOff) }));
  // ข้ามร้าน
  const artB = await prisma.kbArticle.create({ data: { tenantId: B.tid, title: `ลับของร้าน B ${RUN}`, body: "ข้อมูลร้าน B" } });
  const xb = await callTool(tokOwner, "kb_get_article", { articleId: artB.id });
  const xs = await callTool(tokOwner, "list_systems", {});
  const tokOwnerB = (await connect(owner, B.tid)).access_token;
  const xbB = await callTool(tokOwnerB, "kb_get_article", { articleId: artB.id });
  chk("P10", "ข้ามร้าน: โทเคนร้าน A (คนเดียวกันเป็นเจ้าของทั้ง A และ B) อ่านบทความร้าน B ไม่ได้ · list_systems ไม่มีระบบของ B · โทเคนร้าน B อ่านได้",
    refused(xb) && !JSON.stringify(xb.json).includes("ลับของร้าน B") && !JSON.stringify(xs.json).includes("CRM B") && !refused(xbB) && JSON.stringify(xbB.json).includes("ลับของร้าน B"), "ไม่ข้าม", JSON.stringify({ xb: xb.json?.result?.content?.[0]?.text?.slice(0, 100), xbB: xbB.json?.result?.content?.[0]?.text?.slice(0, 80) }));
  // ถอดสมาชิก / ลดสิทธิ์ / ตัดการเชื่อม / หมดอายุ
  const tokFew2 = (await connect(staffFew, A.tid)).access_token;
  await prisma.membership.update({ where: { userId_tenantId: { userId: staffFew.id, tenantId: A.tid } }, data: { permissions: {} } });
  const demoted = await mcp(tokFew2, "tools/list");
  await prisma.membership.update({ where: { userId_tenantId: { userId: staffFew.id, tenantId: A.tid } }, data: { permissions: { "ai.chat.send": true } } });
  const restored = await mcp(tokFew2, "tools/list");
  await prisma.membership.delete({ where: { userId_tenantId: { userId: staffFew.id, tenantId: A.tid } } });
  const removed = await mcp(tokFew2, "tools/list");
  chk("P11", "ลดสิทธิ์ (ถอด ai.chat.send) → คำขอถัดไป 403 · คืนสิทธิ์ = ใช้ได้ · ถอดออกจากร้าน → 401 + invalid_token", demoted.status === 403 && restored.status === 200 && removed.status === 401 && /invalid_token/.test(removed.headers.get("www-authenticate") ?? ""), "ทันที", JSON.stringify([demoted.status, restored.status, removed.status]));
  const staffGrant = { id: (await prisma.mcpOAuthToken.findUnique({ where: { tokenHash: createHash("sha256").update(tokMeet).digest("hex") } }))!.grantId };
  as(owner, A.tid);
  const ownerSees = await (await import("@/lib/oauth/grants")).listConnections(A.tid, { userId: owner.id, role: "OWNER" });
  const staffSees = await (await import("@/lib/oauth/grants")).listConnections(A.tid, { userId: staffMeet.id, role: "STAFF" });
  const ownerGrantId = (await prisma.mcpOAuthToken.findUnique({ where: { tokenHash: createHash("sha256").update(tokOwner).digest("hex") } }))!.grantId;
  as(staffMeet, A.tid);
  await settingsActions.revokeConnectionAction(fdOf({ id: ownerGrantId }));
  const ownerStill = await mcp(tokOwner, "ping");
  await settingsActions.revokeConnectionAction(fdOf({ id: staffGrant!.id }));
  const staffAfter = await mcp(tokMeet, "ping");
  chk("P12", "รายการการเชื่อมต่อ: พนักงานเห็นของตัวเองเท่านั้น · เจ้าของเห็นของทุกคน · พนักงานกดตัดของเจ้าของไม่ได้ · ตัดของตัวเองผ่าน action ของหน้า → โทเคน 401 ทันที",
    staffSees.every((c: Any) => c.mine) && staffSees.length >= 1 && ownerSees.some((c: Any) => !c.mine) && ownerStill.status === 200 && staffAfter.status === 401, "ตามสิทธิ์", JSON.stringify({ staff: staffSees.length, owner: ownerSees.length, ownerStill: ownerStill.status, staffAfter: staffAfter.status }));
  as(owner, A.tid);
  await settingsActions.revokeConnectionAction(fdOf({ id: ownerGrantId }));
  const ownerAfter = await mcp(tokOwner, "ping");
  const audit = await prisma.auditLog.findMany({ where: { tenantId: A.tid, action: { startsWith: "mcp.oauth." } } });
  chk("P13", "เจ้าของตัดการเชื่อมของตัวเอง → 401 · บันทึก audit mcp.oauth.connect / mcp.oauth.revoke", ownerAfter.status === 401 && audit.some((a) => a.action === "mcp.oauth.connect") && audit.some((a) => a.action === "mcp.oauth.revoke"), "401", JSON.stringify({ s: ownerAfter.status, a: audit.map((x) => x.action) }));
  const ex = await connect(owner, A.tid);
  await prisma.mcpOAuthToken.updateMany({ where: { tokenHash: createHash("sha256").update(ex.access_token).digest("hex") }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const exR = await mcp(ex.access_token, "tools/list");
  chk("P14", "access หมดอายุ → 401 + WWW-Authenticate invalid_token + resource_metadata (ลูกข่ายรีเฟรช)", exR.status === 401 && /error="invalid_token"/.test(exR.headers.get("www-authenticate") ?? "") && (exR.headers.get("www-authenticate") ?? "").includes("resource_metadata="), "401", `${exR.status} ${exR.headers.get("www-authenticate")}`);
  const exRef = await token({ grant_type: "refresh_token", refresh_token: ex.refresh_token, client_id: cid });
  secrets.push(exRef.json?.access_token, exRef.json?.refresh_token);
  const tokLive: string = exRef.json?.access_token;
  // audience: โทเคนของ origin เดิม ใช้ไม่ได้เมื่อ origin เปลี่ยน
  process.env.LEKA_OAUTH_ORIGIN = "https://leka.plus";
  const aud = await mcp(tokLive, "ping");
  delete process.env.LEKA_OAUTH_ORIGIN;
  const audBack = await mcp(tokLive, "ping");
  chk("P15", "audience: โทเคนออกให้ <origin เดิม>/api/v1/mcp — เมื่อ origin ตามแบบเปลี่ยน (ย้ายโดเมน) = 401 · กลับมา = ใช้ได้", aud.status === 401 && audBack.status === 200, "401", `${aud.status} ${audBack.status}`);

  // ═══ F แจ้งทีมต่อการเชื่อม ═══
  const f1 = await callTool(tokLive, "leka_report_problem", { summary: `ทดสอบแจ้งปัญหา ${RUN} 1`, details: "โทร 0891234567" });
  const caseNo = f1.json?.result?.structuredContent?.caseNumber;
  const liveGrant = await prisma.mcpOAuthGrant.findFirst({ where: { tenantId: A.tid, userId: owner.id, revokedAt: null }, orderBy: { createdAt: "desc" } });
  const caseRow = await prisma.supportCase.findFirst({ where: { tenantId: A.tid, source: "MCP" }, orderBy: { createdAt: "desc" } });
  const caseMsgs = caseRow ? (await prisma.supportMessage.findMany({ where: { caseId: caseRow.id }, select: { body: true } })).map((m) => m.body).join("\n") : "";
  const f2 = await callTool(tokLive, "leka_case_status", { caseNumber: caseNo });
  const tokOther = (await connect(owner, A.tid)).access_token;
  const f3 = await callTool(tokOther, "leka_case_status", { caseNumber: caseNo });
  const caps: string[] = [];
  for (let i = 2; i <= 4; i++) caps.push(errCode(await callTool(tokLive, "leka_report_problem", { summary: `ทดสอบแจ้งปัญหา ${RUN} ${i}` })) ?? "ok");
  const otherGrantOk = await callTool(tokOther, "leka_request_feature", { summary: `ขอฟีเจอร์ ${RUN}` });
  chk("F1", "แจ้งทีมผ่านโทเคน: เปิดเรื่อง (ห้องของการเชื่อม · ปิดบังเบอร์) · สถานะเรื่องดูได้จากการเชื่อมเดิมเท่านั้น · เพดานต่อการเชื่อม (นาทีละ 3) · การเชื่อมอื่นมีถังของตัวเอง",
    !!caseNo && caseRow?.conversationId === liveGrant?.conversationId && caseMsgs.includes("ทดสอบแจ้งปัญหา") && !caseMsgs.includes("0891234567") && !refused(f2) && errCode(f3) === "case_not_found" && caps[0] === "ok" && caps[1] === "ok" && caps[2] === "feedback_rate_limited" && !refused(otherGrantOk),
    "ต่อการเชื่อม", JSON.stringify({ caseNo, conv: [caseRow?.conversationId, liveGrant?.conversationId], f3: errCode(f3), caps }));

  // ═══ L บันทึก + ไม่มีค่าลับ ═══
  const logs = await prisma.mcpCallLog.findMany({ where: { tenantId: A.tid } });
  const oauthLogs = logs.filter((l) => l.oauthGrantId);
  const blob = JSON.stringify([
    logs,
    await prisma.auditLog.findMany({ where: { tenantId: A.tid } }),
    await prisma.mcpOAuthToken.findMany({ where: { tenantId: A.tid } }),
    await prisma.mcpOAuthCode.findMany({ where: { tenantId: A.tid } }),
    await prisma.mcpOAuthGrant.findMany({ where: { tenantId: A.tid } }),
    await prisma.supportCase.findMany({ where: { tenantId: A.tid } }),
    await prisma.aiProposal.findMany({ where: { tenantId: A.tid } }),
  ]);
  const leaked = secrets.filter((s) => s && blob.includes(s));
  chk("L1", "บันทึกการเรียกทางโทเคน: apiKeyId null · oauthGrantId/oauthClientId/userId ครบ · keyName = ชื่อแอป · มีทั้ง ok และถูกปฏิเสธ", oauthLogs.length > 10 && oauthLogs.every((l) => l.apiKeyId === null && !!l.oauthClientId && !!l.userId && l.keyName.length > 0) && oauthLogs.some((l) => l.ok) && oauthLogs.some((l) => l.errorCode === "not_for_mcp"), "ครบ", JSON.stringify(oauthLogs.slice(0, 2)));
  chk("L2", `ไม่มีค่าโทเคน/รหัส/verifier (${secrets.filter(Boolean).length} ค่า) ในบันทึก · audit · ตารางโทเคน/รหัส/การเชื่อม · เรื่องแจ้งทีม · ข้อเสนอ`, leaked.length === 0 && !/leka_(at|rt|ac)_[A-Za-z0-9_-]{20,}/.test(blob), "ไม่มี", `${leaked.length} หลุด`);

  // ═══ RL ปลายทางโทเคน ═══
  const rlCl = await register({ client_name: "RL ip", redirect_uris: [CLAUDE_CB] }, ipOf(10));
  clientIds.push(rlCl.json?.client_id);
  const rlStat: number[] = [];
  for (let i = 0; i < cfg.LIMITS.tokenPerIpPerMin + 1; i++) rlStat.push((await token({ grant_type: "refresh_token", refresh_token: "leka_rt_x", client_id: `lkc_unknown_${i}` }, ipOf(9))).status);
  chk("RL1", `เพดานปลายทางโทเคนต่อ IP (${cfg.LIMITS.tokenPerIpPerMin}/นาที) → 429 slow_down + Retry-After`, rlStat.slice(0, -1).every((s) => s === 401) && rlStat.at(-1) === 429, "429", JSON.stringify([rlStat.slice(0, 2), rlStat.slice(-3)]));
  const rlc: number[] = [];
  for (let i = 0; i < cfg.LIMITS.tokenPerDcrClientPerMin + 1; i++) rlc.push((await token({ grant_type: "refresh_token", refresh_token: "leka_rt_x", client_id: rlCl.json?.client_id }, `203.0.113.${i % 250}`)).status);
  chk("RL2", `เพดานปลายทางโทเคนต่อลูกข่าย DCR (${cfg.LIMITS.tokenPerDcrClientPerMin}/นาที แม้เปลี่ยน IP · CIMD ${cfg.LIMITS.tokenPerCimdClientPerMin}/นาที เพราะใช้ร่วมทุกผู้ใช้) → 429`, rlc.at(-1) === 429 && rlc.slice(0, -1).every((s) => s === 400), "429", JSON.stringify([rlc.slice(0, 2), rlc.slice(-3)]));

  // ═══ K ทางคีย์ API ยังเดิม ═══
  const kGen = await ak.createApiKey({ tenantId: A.tid }, "คีย์ QC OAuth");
  await prisma.apiKey.update({ where: { id: kGen.id }, data: { mcpEnabledAt: new Date() } });
  rl.resetRateLimit(`apiv1:${kGen.id}`);
  const k1 = await mcp(kGen.rawKey, "tools/list");
  const k1names = (k1.json?.result?.tools ?? []).map((t: Any) => t.name);
  chk("K1", "คีย์ API (shark_…) ยังใช้ได้ทางเดิม · ไม่เห็นเครื่องมือของคน (ห้องประชุม/ปฏิทิน)", k1.status === 200 && k1names.length > 3 && !k1names.some((n: string) => n.startsWith("meeting_") || n.startsWith("calendar_")), "เดิม", JSON.stringify({ s: k1.status, n: k1names.length }));
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message).slice(0, 1500) : String(e));
} finally {
  if (process.env.KEEP !== "1") {
    try { await prisma.chatRateBucket.deleteMany({ where: { OR: [{ key: { startsWith: "oauth:" } }, { key: { startsWith: "mcp:fb:" } }, { key: { startsWith: "mcp:auto:" } }] } }); } catch {}
    try { await prisma.mcpOAuthClient.deleteMany({ where: { OR: [{ clientId: { in: clientIds.filter(Boolean) } }, { clientId: { startsWith: "https://cimd.example/" } }] } }); } catch {}
    for (const t of tenants) {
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
console.log(`\n===== QC Leka MCP OAuth =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
