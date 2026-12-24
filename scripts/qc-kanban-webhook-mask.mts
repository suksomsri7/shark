// QC — ที่อยู่เว็บฮุคของกฎอัตโนมัติบอร์ดงาน (มีรหัสลับใน URL) ต้องไม่ถึงผู้ที่ไม่ใช่ผู้ดูแลบอร์ด และไม่ถึงผู้ช่วย AI ทุกทาง
// เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md "รอบแก้ B2-R1" แถว R1-2
//   ปิดบัง = เหลือ `https://<โดเมน>/…` ทุกช่องของคำตอบ · ผู้ดูแลที่เป็นคน + คีย์ REST ระดับ ADMIN (D18) = คำตอบเดิมทุกไบต์
// ร้าน/คน/คีย์/กฎสร้างเองและลบเมื่อจบ · กฎทุกใบปิดไว้และไม่มีเหตุการณ์ ⇒ ไม่มีการยิงจริง (โดเมนปลอมทั้งหมด)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-kanban-webhook-mask.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "https://qc-leka.invalid";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 700) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-whmask-${rand}`;
const S = (k: string) => `zz${k}${rand}`; // ชิ้นส่วนลับ 1 ชิ้น
const SECRETS = ["path", "query", "user", "pass", "frag", "idn", "up", "port", "sp", "free", "wss"].map(S);
const leaksIn = (t: string) => SECRETS.filter((s) => t.toLowerCase().includes(s) || t.toLowerCase().includes(encodeURIComponent(s)));
const TENANTS: string[] = [], USERS: string[] = [], KEY_IDS: string[] = [];

/** [ที่เก็บ, ที่ต้องเห็นเมื่อปิดบัง] */
const U = {
  plain: [`https://hooks.example.com/services/${S("path")}?token=${S("query")}#${S("frag")}`, "https://hooks.example.com/…"],
  user: [`https://${S("user")}:${S("pass")}@hooks.example.org:8443/in/${S("port")}`, "https://hooks.example.org/…"],
  idn: [`https://ตัวอย่าง.example/${S("idn")}`, `https://${new URL("https://ตัวอย่าง.example").hostname}/…`],
  upper: [`HTTPS://Hooks.Example.NET/${S("up")}`, "https://hooks.example.net/…"],
  space: [` https://pad.example.com/${S("sp")} `, "https://pad.example.com/…"],
  bare: ["https://hooks.example.com", "https://hooks.example.com/…"], // เป็นส่วนหน้าของ plain — ต้องไม่ทำให้ท่อนท้ายของ plain หลุด
} as const;

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const mcpRoute = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const aiTool = (await import("@/app/api/v1/ai/tools/[name]/route" as string)) as Any;
  const { issueTokens } = (await import("@/lib/oauth/tokens" as string)) as Any;
  const { mcpResource } = (await import("@/lib/oauth/config" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as { KANBAN_OPS: Any[] };
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run" as string)) as Any;
  const { userActor } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const { runTool } = (await import("@/lib/ai/tools" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const au = (await import("@/lib/modules/kanban/automation" as string)) as Any;
  const { toActor } = (await import("@/lib/modules/kanban/access" as string)) as Any;

  // ═══ ร้าน · คน · บอร์ด · กฎ ═══
  const T = (await P.tenant.create({ data: { name: `QC WHMASK ${rand}`, slug: TAG } })).id as string; TENANTS.push(T);
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const ALL = { ...Object.fromEntries((expandBundles(["kanban-admin"]) as string[]).map((k) => [k, true])), "ai.chat.send": true };
  const who = {} as Record<string, { id: string; role: string; permissions: Any; tok: string }>;
  const mkPerson = async (name: string, role: string, permissions: Any) => {
    const u = await P.user.create({ data: { email: `${TAG}-${name}@qc.invalid`, name: `คน ${name}` } }); USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess: [], acceptedAt: new Date() } });
    who[name] = { id: u.id, role, permissions, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token };
  };
  await mkPerson("owner", "OWNER", {});
  await mkPerson("adm", "STAFF", ALL);
  await mkPerson("admR", "STAFF", { "kanban.board.read": true }); // ผู้ดูแลบอร์ดที่ไม่ได้รับสิทธิ์ตั้งกฎ
  await mkPerson("ed", "STAFF", ALL);
  await mkPerson("vw", "STAFF", ALL); // ผู้ดูโดยปริยาย (บอร์ดทั้งร้าน)
  await mkPerson("read", "STAFF", { "kanban.board.read": true, "ai.chat.send": true });
  const base = { tenantId: T, systemId: SYS };
  const B = (await P.kanbanBoard.create({ data: { ...base, name: `บอร์ด ${rand}`, visibility: "TENANT" } })).id as string;
  const COL = (await P.kanbanColumn.create({ data: { ...base, boardId: B, name: "รอทำ", position: "a0" } })).id as string;
  await P.kanbanBoardMember.createMany({ data: [["adm", "ADMIN"], ["admR", "ADMIN"], ["ed", "EDITOR"]].map(([n, role]) => ({ tenantId: T, boardId: B, userId: who[n!]!.id, role })) });
  const hook = (url: string) => ({ type: "webhook", params: { url } });
  const mkRule = (name: string, actions: Any[], x: Any = {}) => P.automationRule.create({ data: { ...base, boardId: B, name, kind: "RULE", event: "kanban.card.created", conditions: [{ field: "column", op: "is", value: COL }], actions, actionType: "NOTIFY", actionConfig: {}, enabled: false, ...x } });
  const multi = await mkRule("หลายการกระทำ", [{ type: "move_column", params: { columnId: COL } }, hook(U.plain[0]), { type: "notify", params: { to: "admins", message: `ส่งเข้า ${U.user[0]} แล้ว` } }, hook(U.user[0])]);
  await mkRule(`ยิงไป ${U.plain[0]}`, [hook(U.idn[0]), hook(U.bare[0])]); // ชื่อกฎมี URL ของกฎอีกใบ
  await mkRule("ปุ่ม", [hook(U.upper[0]), hook(U.space[0])], { kind: "CARD_BUTTON", event: "" });
  const free = [`https://docs.example.com/a/${S("free")}?b=c`, "https://docs.example.com/…"], wss = [`wss://u:${S("wss")}@live.example.com/x`, "wss://live.example.com/…"]; // URL ที่ไม่ใช่เว็บฮุคของกฎไหน
  await mkRule(`ไม่มีเว็บฮุค ${wss[0]}`, [{ type: "comment", params: { text: `ดู ${free[0]} แล้วทำต่อ` } }]);

  // ═══ ผู้เรียก ═══
  let seq = 0;
  const cool = () => P.chatRateBucket.deleteMany({ where: { OR: [...USERS, ...KEY_IDS].map((x) => ({ key: { contains: x } })) } });
  type Out = { status: number; data: Any; text: string };
  const out = async (r: Response): Promise<Out> => { const text = await r.text(); let j: Any = null; try { j = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, data: j?.data, text }; };
  const init = (method: string, h: Record<string, string>, body?: unknown) => ({ method, headers: { ...h, "content-type": "application/json", ...(method === "GET" ? {} : { "idempotency-key": `${TAG}-${++seq}` }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const segs = (p: string) => p.split("/").filter(Boolean);
  const rest = async (raw: string, method: string, path: string, body?: unknown) => out(await v1[method](new Request(`http://x/api/v1/kanban${path}`, init(method, { authorization: `Bearer ${raw}` }, body)), { params: Promise.resolve({ path: segs(path) }) }));
  const app = async (n: string, method: string, path: string, body?: unknown) => out(await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, init(method, { authorization: `Bearer ${who[n]!.tok}`, "x-tenant-id": T, "x-shark-system": SYS }, body)), { params: Promise.resolve({ module: "kanban", path: segs(path) }) }));
  const mcp = async (bearer: string, name: string, args: Any): Promise<Out> => {
    const r: Response = await mcpRoute.POST(new Request("http://qc.local/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++seq, method: "tools/call", params: { name, arguments: args } }) }));
    const text = await r.text(); let data: Any = null;
    try { const j = JSON.parse(text); data = j?.result?.isError ? null : JSON.parse(j?.result?.content?.[0]?.text ?? "null"); } catch { /* ข้อความล้วน */ }
    return { status: r.status, data, text };
  };
  const mkKey = async (scopes: string[], mcpOn = false) => { const k = await ak.createApiKey({ tenantId: T }, `${TAG} key`, { scopes, systemId: SYS, createdById: who.owner!.id }); KEY_IDS.push(k.id); if (mcpOn) await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } }); return k.rawKey as string; };
  const oauth = async (n: string) => {
    const g = await P.mcpOAuthGrant.create({ data: { tenantId: T, userId: who[n]!.id, clientId: `lkc_${TAG}`, clientName: TAG, redirectHost: "qc.invalid", scope: "leka:read leka:propose", resource: mcpResource(process.env.LEKA_OAUTH_ORIGIN!) } });
    return (await issueTokens(P, { grantId: g.id, tenantId: T, clientId: g.clientId, scope: g.scope, resource: g.resource, grantCreatedAt: g.createdAt })).access_token as string;
  };
  const opActor = (n: string, via?: "app") => ({ ...userActor(T, SYS, { role: who[n]!.role, unitAccess: [], permissions: who[n]!.permissions }, who[n]!.id), ...(via ? { via } : {}) });
  const runOp = async (n: string, via: "app" | undefined, opId: string, params: Any, input?: unknown): Promise<Out> => {
    const op = KANBAN_OPS.find((o) => o.id === opId)!; const v = validateOpInput(op, input);
    const r = await runOpAsActor(op, opActor(n, via), { input: v.input, params, requestId: TAG }); return { status: 200, data: r.data, text: JSON.stringify(r.data) };
  };

  // ค่าที่คาด: ประกอบเองจากแถวดิบ (ของเดิมทุกไบต์) และฉบับปิดบัง
  const rows = (await P.automationRule.findMany({ where: { tenantId: T, boardId: B }, orderBy: { createdAt: "asc" } })) as Any[];
  const dto = (r: Any, sentence: string, actions: Any) => ({ id: r.id, name: r.name, kind: r.kind, event: r.event || null, enabled: r.enabled, runsThisMonth: 0, sentence, conditions: au.readConditions(r.conditions), actions, scheduleCron: null, dueOffsetDays: null });
  const names = { columns: { [COL]: "รอทำ" } };
  const FULL = rows.map((r) => dto(r, au.describeRule(r, names), au.readActions(r.actions)));
  const swap = (s: string) => [...Object.values(U).filter((u) => u !== U.bare), free, wss].reduce((t, [raw, m]: Any) => t.split(raw).join(m).split(raw.trim()).join(m), s).replace(/https:\/\/hooks\.example\.com(?!\/)/g, U.bare[1]);
  const MASKED = JSON.parse(JSON.stringify(FULL), (_k, v) => (typeof v === "string" ? swap(v) : v)) as Any[];
  chk("WM-0.1", "ข้อสอบพิสูจน์ได้: แถวดิบมีชิ้นส่วนลับครบ · ฉบับปิดบังที่คาดไม่มีเลย", leaksIn(JSON.stringify(FULL)).length === SECRETS.length && leaksIn(JSON.stringify(MASKED)).length === 0, { full: leaksIn(JSON.stringify(FULL)), masked: leaksIn(JSON.stringify(MASKED)) });
  const list = (r: Out) => (Array.isArray(r.data) ? r.data : (r.data?.data ?? r.data?.ผล ?? r.data));
  const isFull = (r: Out) => r.status === 200 && JSON.stringify(r.data) === JSON.stringify(FULL);
  const isMasked = (r: Out) => r.status === 200 && leaksIn(r.text).length === 0 && JSON.stringify(r.data) === JSON.stringify(MASKED);
  // ทางผู้ช่วยตัดช่องที่เป็น null ออก (ของเดิม) ⇒ เทียบทุกช่องที่เหลือ รวม id
  const slim = (d: Any) => (Array.isArray(d) ? d.map((x: Any) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null))) : d);
  const isMaskedAi = (r: Out) => r.status === 200 && leaksIn(r.text).length === 0 && JSON.stringify(slim(list(r))) === JSON.stringify(slim(MASKED));
  const show = (r: Out) => ({ s: r.status, leaks: leaksIn(r.text), t: cut(r.text, 500) });
  const PATH = `/boards/${B}/automation/rules`;

  // ═══ 1 ผู้ช่วย AI ทุกทาง (รวมคนเชื่อมเป็นผู้ดูแล) ═══
  const kMcp: Record<string, string> = { "อ่าน": await mkKey(expandBundles(["kanban-read"]), true), "ผู้ดูแล": await mkKey(expandBundles(["kanban-admin"]), true) };
  let n = 0;
  for (const [k, raw] of Object.entries(kMcp)) { const r = await mcp(raw, "kanban_list_rules", { boardId: B }); chk(`WM-1.${++n}`, `MCP คีย์ (${k}) = ปิดบัง กฎครบ อ่านเงื่อนไข/ชนิดได้`, isMaskedAi(r), show(r)); }
  for (const p of ["owner", "adm", "ed", "read"]) { const r = await mcp(await oauth(p), "kanban_list_rules", { boardId: B }); chk(`WM-1.${++n}`, `MCP OAuth (${p}) = ปิดบัง`, isMaskedAi(r), show(r)); }
  { const r0: Response = await aiTool.POST(new Request("http://x/api/v1/ai/tools/kanban_list_rules", init("POST", { authorization: `Bearer ${kMcp["ผู้ดูแล"]}` }, { args: { boardId: B } })), { params: Promise.resolve({ name: "kanban_list_rules" }) }); const t = await r0.text(); chk(`WM-1.${++n}`, "REST /api/v1/ai/tools (คีย์ผู้ดูแล) = ปิดบัง", r0.status === 200 && t.includes(U.user[1]) && leaksIn(t).length === 0, { s: r0.status, t: cut(t) }); }
  for (const p of ["owner", "vw"]) { const t = (await runTool({ tenantId: T, actor: aiMemberActor(T, who[p]!.id, who[p]!) }, "kanban_list_rules", { boardId: B })) as string; const r = { status: 200, data: JSON.parse(t), text: t }; chk(`WM-1.${++n}`, `แชทผู้ช่วยในแอป (${p}) = ปิดบัง`, isMaskedAi(r), show(r)); }

  // ═══ 2 REST คีย์ — บทบาทตาม D18 ═══
  for (const b of ["kanban-read", "kanban-edit"]) { const r = await rest(await mkKey(expandBundles([b])), "GET", PATH); chk(`WM-2.${b}`, `REST คีย์ ${b} (ไม่ใช่ ADMIN) = ปิดบัง`, isMasked(r), show(r)); }
  { const r = await rest(await mkKey(["kanban.board.read", "kanban.automation.manage"]), "GET", PATH); chk("WM-2.manage", "REST คีย์ที่มี automation.manage แต่ไม่ใช่ ADMIN ของบอร์ด (EDITOR) = ปิดบัง (เท่าบันทึกการทำงานที่คีย์นี้อ่านไม่ได้)", isMasked(r), show(r)); }
  { const r = await rest(await mkKey(["kanban.board.read", "kanban.board.member.manage"]), "GET", PATH); chk("WM-2.noManage", "REST คีย์ ADMIN ของบอร์ดที่ไม่มี automation.manage = ปิดบัง (เท่าบันทึกการทำงาน)", isMasked(r), show(r)); }
  const kAdm = await mkKey(expandBundles(["kanban-admin"]));
  { const r = await rest(kAdm, "GET", PATH); chk("WM-2.kanban-admin", "REST คีย์ผู้ดูแล = เหมือนเดิมทุกไบต์", isFull(r), show(r)); }

  // ═══ 3 คน — ทางแอป + บริการที่หน้าจอเรียก ═══
  for (const p of ["ed", "vw", "read", "admR"]) {
    const g = await app(p, "GET", PATH); chk(`WM-3.gate.${p}`, `ทางเข้าแอป (${p}) = 403 (ด่านหน้าเดิม) ไม่มีรหัสลับ`, g.status === 403 && leaksIn(g.text).length === 0, show(g));
    const o = await runOp(p, "app", "automation.rules.list", { id: B }); chk(`WM-3.op.${p}`, `ตัวคำสั่งเอง (${p}) = ปิดบัง ไม่พึ่งด่านหน้า`, isMasked(o), show(o));
    const s = await au.listRules({ ...base, actorUserId: who[p]!.id }, toActor(who[p]!.id, { role: who[p]!.role, unitAccess: [], permissions: who[p]!.permissions }), B); chk(`WM-3.svc.${p}`, `บริการ listRules (${p}) = ปิดบัง`, JSON.stringify(s) === JSON.stringify(MASKED), cut(s));
  }
  for (const p of ["owner", "adm"]) {
    const g = await app(p, "GET", PATH); chk(`WM-3.gate.${p}`, `ทางเข้าแอป ผู้ดูแล (${p}) = เหมือนเดิมทุกไบต์`, isFull(g), show(g));
    const s = await au.listRules({ ...base, actorUserId: who[p]!.id }, toActor(who[p]!.id, { role: who[p]!.role, unitAccess: [], permissions: who[p]!.permissions }), B); chk(`WM-3.svc.${p}`, `บริการที่หน้าเว็บเรียก ผู้ดูแล (${p}) = เหมือนเดิมทุกไบต์`, JSON.stringify(s) === JSON.stringify(FULL), cut(s));
  }

  // ═══ 4 ผลจากการสร้าง/แก้/ทดลองกฎ ═══
  const same = { name: "หลายการกระทำ" }; const raw = JSON.stringify(multi.actions);
  { const [r, a, p] = [await rest(kAdm, "PATCH", `/automation/rules/${multi.id}`, same), await app("adm", "PATCH", `/automation/rules/${multi.id}`, same), await runOp("owner", undefined, "automation.rules.update", { id: multi.id }, same)];
    chk("WM-4.1", "แก้กฎ: ผู้ดูแล (คีย์ · แอป) ได้ URL เต็มเหมือนเดิม", [r, a].every((x) => x.status === 200 && JSON.stringify(x.data.actions) === raw), [show(r), show(a)]);
    chk("WM-4.2", "แก้กฎ: ผลจากข้อเสนอของผู้ช่วย (คนกดยืนยันเป็นเจ้าของร้าน) = ปิดบัง · ค่าในฐานไม่เปลี่ยน", leaksIn(p.text).length === 0 && p.text.includes(U.user[1]) && JSON.stringify((await P.automationRule.findUnique({ where: { id: multi.id } })).actions) === raw, show(p)); }
  { const body = { name: `ใหม่ ${rand}`, kind: "CARD_BUTTON", actions: [hook(U.plain[0])] };
    const [r, p] = [await rest(kAdm, "POST", PATH, body), await runOp("owner", undefined, "automation.rules.create", { id: B }, body)];
    chk("WM-4.3", "สร้างกฎ: คีย์ผู้ดูแล = URL เต็มเหมือนเดิม · ข้อเสนอของผู้ช่วย = ปิดบัง (ฐานเก็บ URL จริง)", r.status === 200 && r.data.actions[0].params.url === U.plain[0] && p.data.actions[0].params.url === U.plain[1] && leaksIn(p.text).length === 0 && p.data.createdAt instanceof Date && (await P.automationRule.findUnique({ where: { id: p.data.id } })).actions[0].params.url === U.plain[0], [show(r), show(p)]); }
  { await P.kanbanCard.create({ data: { ...base, boardId: B, columnId: COL, title: "การ์ดลองกฎ", position: "a0V", cardNo: 1 } });
    const body = { name: "ลอง", kind: "RULE", event: "kanban.card.created", actions: [hook(U.plain[0])] };
    const [r, p] = [await rest(kAdm, "POST", `${PATH}/dry-run`, body), await runOp("owner", undefined, "automation.rules.dryRun", { id: B }, body)];
    chk("WM-4.4", "ทดลองกฎ: คีย์ผู้ดูแล = URL เต็มเหมือนเดิม · ผู้ช่วย = ปิดบัง", r.data?.matched?.[0]?.actions?.[0] === `ยิงเว็บฮุคไป ${U.plain[0]}` && p.data?.matched?.[0]?.actions?.[0] === `ยิงเว็บฮุคไป ${U.plain[1]}`, [show(r), show(p)]); }

  await cool();
  // วงจรผู้ดูแล: อ่าน → ส่ง actions กลับ → ฐานเท่าเดิม
  for (const [door, get, patch] of [
    ["คีย์", () => rest(kAdm, "GET", PATH), (id: string, b: Any) => rest(kAdm, "PATCH", `/automation/rules/${id}`, b)],
    ["แอป", () => app("adm", "GET", PATH), (id: string, b: Any) => app("adm", "PATCH", `/automation/rules/${id}`, b)],
  ] as const) {
    const raws = async () => JSON.stringify(((await P.automationRule.findMany({ where: { id: { in: rows.map((x) => x.id) } }, orderBy: { createdAt: "asc" } })) as Any[]).map((x) => x.actions));
    const [b0, l] = [await raws(), await get()]; const st: number[] = [];
    for (const x of (l.data as Any[]).filter((y) => rows.some((z) => z.id === y.id))) st.push((await patch(x.id, { actions: x.actions })).status);
    const b1 = await raws();
    chk(`WM-4.5.${door}`, `วงจรผู้ดูแล (${door}): อ่าน → PATCH actions ที่ได้ → ค่าในฐานเท่าเดิมทุกกฎ`, st.length === rows.length && st.every((x) => x === 200) && b0 === b1, { st, same: b0 === b1 });
  }
  { const k = await mkKey(expandBundles(["kanban-edit"])); const r = await rest(k, "PATCH", `/automation/rules/${multi.id}`, { name: "แฮก" }); const row = await P.automationRule.findUnique({ where: { id: multi.id } });
    chk("WM-4.6", "คีย์ kanban-edit แก้กฎ = 403 · กฎไม่เปลี่ยน", r.status === 403 && row.name === multi.name && JSON.stringify(row.actions) === raw && leaksIn(r.text).length === 0, show(r)); }

  await cool();
  // ค่าปิดบังห้ามถูกบันทึกทับของจริง
  { const MSG = "ที่อยู่เว็บฮุคนี้เป็นฉบับปิดบัง ใส่ที่อยู่เต็ม หรือไม่ต้องส่งช่องการกระทำ"; const bad: Any[] = []; const n0 = await P.automationRule.count({ where: { tenantId: T } });
    const seen = (await rest(await mkKey(expandBundles(["kanban-read"])), "GET", PATH)).data as Any[];
    const tries = [["จากรายการที่ปิดบัง", seen.find((x) => x.id === multi.id).actions], ...["https://hooks.example.com/…", " HTTPS://Hooks.Example.com/%E2%80%A6 ", "https://hooks.example.com:8443/%e2%80%a6?x=1", U.idn[1], "https://…"].map((u) => [u, [hook(u)]])] as [string, Any][];
    for (const [why, actions] of tries) for (const [door, r] of [["PATCH", await rest(kAdm, "PATCH", `/automation/rules/${multi.id}`, { actions })], ["แอป", await app("adm", "PATCH", `/automation/rules/${multi.id}`, { actions })], ["POST", await rest(kAdm, "POST", PATH, { name: "x", kind: "CARD_BUTTON", actions })]] as const) if (r.status < 400 || r.status >= 500 || !r.text.includes(MSG)) bad.push([why, door, r.status, cut(r.text, 160)]);
    const row = await P.automationRule.findUnique({ where: { id: multi.id } });
    chk("WM-6.1", "ส่ง URL ฉบับปิดบังกลับ (แก้ · สร้าง · คีย์ · แอป) = ปฏิเสธพร้อมข้อความ · ฐานไม่เปลี่ยน", bad.length === 0 && JSON.stringify(row.actions) === raw && (await P.automationRule.count({ where: { tenantId: T } })) === n0, bad);
    const ok = await rest(kAdm, "POST", PATH, { name: "มีจุดไข่ปลากลาง path", kind: "CARD_BUTTON", actions: [hook("https://hooks.example.com/a…b")] });
    chk("WM-6.2", "URL จริงที่มี … อยู่กลาง path ยังบันทึกได้", ok.status === 200, show(ok)); }

  // ═══ 7 ตัวรันจริงยังยิง URL เต็ม (ตัวส่งปลอม — ไม่ออกเครือข่าย) ═══
  { const B2 = (await P.kanbanBoard.create({ data: { ...base, name: `บอร์ดยิง ${rand}`, visibility: "TENANT" } })).id as string;
    const col2 = (await P.kanbanColumn.create({ data: { ...base, boardId: B2, name: "รอ", position: "a0" } })).id as string;
    const c2 = (await P.kanbanCard.create({ data: { ...base, boardId: B2, columnId: col2, title: "การ์ดยิง", position: "a0V", cardNo: 1 } })).id as string;
    const urls = [U.plain[0], U.user[0], U.idn[0], U.upper[0]]; const mk = (kind: string) => P.automationRule.create({ data: { ...base, boardId: B2, name: kind, kind, event: kind === "RULE" ? "kanban.card.created" : "", conditions: [], actions: urls.map(hook), actionType: "NOTIFY", actionConfig: {}, enabled: true } });
    await mk("RULE"); const btn = await mk("CARD_BUTTON"); const sent: string[] = [];
    const fired = await au.runForKanbanEvent({ tenantId: T, type: "kanban.card.created", payload: { boardId: B2, cardId: c2 } }, { post: async (u: string) => { sent.push(u); } });
    const fails = async () => ((await P.automationRun.findMany({ where: { tenantId: T, boardId: B2, status: "FAILED" } })) as Any[]).map((x) => x.detail);
    chk("WM-7.1", "กฎจากเหตุการณ์: ตัวส่งได้ URL เต็มเท่าที่บันทึกทุกไบต์ ครบทุกการกระทำ", fired === 1 && JSON.stringify(sent) === JSON.stringify(urls), { fired, sent, f: await fails() });
    const hit: string[] = []; const real = globalThis.fetch;
    globalThis.fetch = (async (u: Any, i: Any) => { const x = String(u?.url ?? u); if (!x.toLowerCase().includes("example")) return real(u, i); hit.push(x); return new Response("ok"); }) as Any;
    let err = ""; try { await au.runButton({ ...base, actorUserId: who.owner!.id }, toActor(who.owner!.id, { role: "OWNER", unitAccess: [], permissions: {} }), btn.id, { cardId: c2 }); } catch (e) { err = String(e); } finally { globalThis.fetch = real; }
    chk("WM-7.2", "ปุ่มบนการ์ด: ตัวส่งได้ URL เต็มเท่าที่บันทึกทุกไบต์", err === "" && JSON.stringify(hit) === JSON.stringify(urls), { err, hit });
  }

  // ═══ 5 แถวที่เกิดระหว่างทาง ═══
  { // แชทจริงด้วยโมเดลจำลองที่อ่านรายการกฎแล้วทวนผลเครื่องมือทั้งก้อนลงคำตอบ
    const { sendMessage } = (await import("@/lib/ai/service" as string)) as Any; let step = 0;
    const provider = { chat: async (ms: Any[]) => { const last = ms[ms.length - 1]; const meta = { tokensIn: 1, tokensOut: 1, model: "qc" }; step++;
      if (step === 1) return { text: "", toolCalls: [{ id: "a", name: "load_skill", args: { skills: ["tasks"] } }], ...meta };
      if (step === 2) return { text: "", toolCalls: [{ id: "b", name: "kanban_list_rules", args: { boardId: B } }], ...meta };
      return { text: `ผล: ${last.content}`, ...meta }; } };
    const m = await sendMessage({ tenantId: T, actor: aiMemberActor(T, who.owner!.id, who.owner!) }, { text: "มีกฎอะไรบ้าง" }, { provider });
    const ms = (await P.aiMessage.findMany({ where: { tenantId: T, role: "ASSISTANT" } })) as Any[];
    chk("WM-5.0", "แชทในแอป (เจ้าของร้าน): คำตอบที่บันทึกใน AiMessage มีกฎจริงแต่ URL ปิดบัง", ms.some((x) => x.content.includes(U.user[1])) && leaksIn(JSON.stringify(ms)).length === 0, { m: cut(m, 300), ms: cut(ms, 300) }); }
  const pr = await mcp(await oauth("owner"), "kanban_create_card", { boardId: B, columnId: COL, title: "งานจากผู้ช่วย" });
  const props = (await P.aiProposal.findMany({ where: { tenantId: T } })) as Any[];
  const [msgs, logs, audits] = [await P.aiMessage.findMany({ where: { tenantId: T } }), await P.mcpCallLog.findMany({ where: { tenantId: T } }), await P.auditLog.findMany({ where: { tenantId: T } })] as Any[][];
  const has = { props: props.length, msgs: msgs.length, logs: logs.filter((l) => l.tool === "kanban_list_rules" && l.ok).length, audits: audits.length };
  const trail = JSON.stringify([props, msgs, logs, audits]);
  chk("WM-5.1", "มีแถวจริงทั้ง 4 ตาราง (บันทึก MCP ของการอ่านกฎครบ 6 ครั้ง) · AiProposal/AiMessage/บันทึก MCP/บันทึกตรวจสอบ ไม่มีรหัสลับ", has.props >= 1 && has.msgs >= 2 && has.logs === 6 && has.audits >= 1 && leaksIn(trail).length === 0, { ...has, leaks: leaksIn(trail), pr: cut(pr.text, 300) });
  const tools = KANBAN_OPS.filter((o) => o.id.startsWith("automation.") && o.tool).map((o) => o.id);
  chk("WM-5.2", "คำสั่งกฎที่เปิดเป็นเครื่องมือ AI มีตัวเดียว (อ่านรายการ) — เพิ่มเมื่อไรต้องมาเพิ่มข้อสอบปิดบังที่นี่", tools.join() === "automation.rules.list", tools, "MAJOR");
  await cool();
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("webhook-mask")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 1500));
  for (const k of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("WM-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC kanban webhook mask =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
