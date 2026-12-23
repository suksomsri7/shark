// qc-hr-api-connect-lib.mts — the real way an outside app gets in (HRAPI-FINAL-FIX): DCR route → decideAuthorization → token route → POST /api/v1/mcp with the access token.
//   Every connection is made by a client of its own unless `client` names an earlier one: the same client + person + shop asked again with less HR consent cuts the earlier connection (F4).
import { createHash, randomBytes } from "node:crypto";
import { type Any } from "./qc-hr-lib.mjs";
import { J, type openDoors } from "./qc-hr-api-fix-lib.mjs";

export type G = { id: string; token: string; refresh: string; userId: string; skills: string[]; clientId: string };
type World = { TA: string; sA: string; mem: (w: Any) => Promise<Any> };

/** a client like the one DCR made, under another id (the public registration route is limited per address) · another app = another name; `sameApp` = the same app registered again (new id, same name and callback host — HRAPI-INT-3 X6) */
export async function twinClient(P: Any, clientId: string, n: number, sameApp = false): Promise<string> {
  const { id: _i, createdAt: _c, ...c } = (await P.mcpOAuthClient.findUnique({ where: { clientId } })) as Any;
  const id = `${clientId}q${n}`;
  await P.mcpOAuthClient.create({ data: { ...c, clientId: id, name: sameApp ? c.name : `Claude app ${n}`, metadata: c.metadata ?? undefined } });
  return id;
}

export async function openConnections(D: Awaited<ReturnType<typeof openDoors>>, W: World, ip: string) {
  const { P, imp } = D;
  const [AUTHZ, TOK, DCR, CFG, TOOLS, AIA] = [await imp("@/lib/oauth/authorize"), await imp("@/app/api/oauth/token/route"), await imp("@/app/api/oauth/register/route"), await imp("@/lib/oauth/config"), await imp("@/lib/ai/tools"), await imp("@/lib/ai/actor")];
  const CB = "https://claude.ai/api/mcp/auth_callback";
  const post = (url: string, body: Any, type: string) => new Request(url, { method: "POST", headers: { "content-type": type, "x-forwarded-for": ip }, body });
  const first = J(await (await DCR.POST(post("http://x/api/oauth/register", JSON.stringify({ client_name: "Claude", redirect_uris: [CB] }), "application/json"))).text()).client_id as string;
  const clients = [first];
  const origin = CFG.oauthOrigin().origin as string;
  const token = async (f: Record<string, string>) => { const r: Response = await TOK.POST(post("http://x/api/oauth/token", new URLSearchParams(f).toString(), "application/x-www-form-urlencoded")); return { st: r.status, body: J(await r.text()) }; };
  const connect = async (who: Any, skills: string[] | null, o: { readOnly?: boolean; client?: string; tenantId?: string } = {}): Promise<G> => {
    const clientId = o.client ?? (await twinClient(P, first, clients.length));
    if (!clients.includes(clientId)) clients.push(clientId);
    const verifier = randomBytes(32).toString("base64url");
    const tenantId = o.tenantId ?? W.TA;
    const r = await AUTHZ.decideAuthorization({ response_type: "code", client_id: clientId, redirect_uri: CB, state: "s", code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" }, { userId: who.id, tenantId, allow: true, readOnly: o.readOnly === true, skills, ip });
    if (!r.url) throw new Error(`connect: ${JSON.stringify(r)}`);
    const t = (await token({ grant_type: "authorization_code", code: new URL(r.url).searchParams.get("code")!, client_id: clientId, redirect_uri: CB, code_verifier: verifier })).body;
    const g = await P.mcpOAuthGrant.findFirst({ where: { tenantId, userId: who.id, clientId }, orderBy: { createdAt: "desc" } });
    return { id: g.id, token: t.access_token, refresh: t.refresh_token, userId: who.id, skills: g.skills, clientId };
  };
  let n = 0;
  const rpc = async (bearer: string, method: string, params: Any = {}) => {
    const r: Response = await D.MCP.POST(new Request(`${origin}/api/v1/mcp`, { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }) }));
    return { st: r.status, body: J(await r.text()) };
  };
  const list = async (g: { token: string }): Promise<Any[]> => (await rpc(g.token, "tools/list")).body?.result?.tools ?? [];
  const call = async (bearer: string, name: string, args: Any = {}) => {
    const r = await rpc(bearer, "tools/call", { name, arguments: args });
    const s = r.body?.result?.structuredContent;
    return { st: r.st, err: (s?.error?.code ?? r.body?.error?.data?.code) as string | undefined, msg: s?.error?.message as string | undefined, s, text: JSON.stringify(r.body?.result ?? r.body) };
  };
  /** the code behind the MCP door, called as the MCP server calls it for a connection (the second guard) */
  const inside = async (g: { id: string; userId: string }, name: string, args: Any = {}, conversationId?: string, external?: Any) =>
    J(await TOOLS.runTool({ tenantId: W.TA, actor: AIA.aiMemberActor(W.TA, g.userId, await W.mem({ id: g.userId })), ...(conversationId ? { conversationId } : {}), external: external ?? { grantId: g.id, clientName: "Claude", channel: "mcp" } }, name, args));
  const grant = (id: string) => P.mcpOAuthGrant.findUnique({ where: { id } }) as Promise<Any>;
  const refresh = (g: G) => token({ grant_type: "refresh_token", refresh_token: g.refresh, client_id: g.clientId });
  const relabel = (g: { id: string }, skills: string[] | null) => P.$executeRawUnsafe(`UPDATE "McpOAuthGrant" SET "skills" = $1::jsonb WHERE "id" = $2`, skills === null ? null : JSON.stringify(skills), g.id);
  /** call before D.close(); the names of what could not be removed */
  const sweep = async (extra: string[] = []): Promise<string[]> => {
    for (const t of D.fx.tenants) for (const x of [...extra, "SupportMessage", "SupportCase", "AiTrainingSample", "AiLesson", "AiMemory", "ApprovalDecision", "ApprovalRequest", "ApprovalStep", "ApprovalPolicy", "McpOAuthToken", "McpOAuthCode", "McpOAuthGrant", "McpCallLog"]) await D.fx.rawRows(`DELETE FROM "${x}" WHERE "tenantId" = $1`, t).catch(() => null);
    await P.mcpOAuthClient.deleteMany({ where: { clientId: { in: clients } } });
    await P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1 OR "key" LIKE $2`, `oauth:%${ip}%`, `oauth:%${first}%`);
    const left = await P.mcpOAuthClient.count({ where: { clientId: { in: clients } } });
    return left ? [`McpOAuthClient=${left}`] : [];
  };
  return { connect, rpc, list, call, inside, grant, refresh, relabel, sweep, clients };
}
/** what the database refuses for one connection only (a row trigger) — the caller drops it in `finally` */
export async function blockRevoke(P: Any, grantId: string, tag: string): Promise<() => Promise<void>> {
  const f = `qc_block_${tag}_${Math.random().toString(36).slice(2, 8)}`.toLowerCase();
  await P.$executeRawUnsafe(`CREATE FUNCTION "${f}"() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'qc: revoke refused'; END $$ LANGUAGE plpgsql`);
  await P.$executeRawUnsafe(`CREATE TRIGGER "${f}" BEFORE UPDATE ON "McpOAuthGrant" FOR EACH ROW WHEN (OLD."id" = '${grantId.replace(/[^a-z0-9]/gi, "")}') EXECUTE FUNCTION "${f}"()`);
  return async () => { await P.$executeRawUnsafe(`DROP TRIGGER IF EXISTS "${f}" ON "McpOAuthGrant"`); await P.$executeRawUnsafe(`DROP FUNCTION IF EXISTS "${f}"()`); };
}
