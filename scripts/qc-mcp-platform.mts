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
// รัน: bash scripts/iso.sh bash -c 'set -a; . ./.env.qc.local; set +a; QC_ENV_FILE=.env.qc.local bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-mcp-platform.mts'
process.env.SHARK_AI_MOCK = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-mcp-platform");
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

  const mkShop = async (label: string, types: readonly string[]) => {
    for (const old of await prisma.tenant.findMany({ where: { name: label }, select: { id: true } })) await purgeTenant(old.id);
    const tid = (await prisma.tenant.create({ data: { name: label, slug: `qc-mcpp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, status: "ACTIVE", enabledModules: [] } })).id as string;
    tenants.push(tid);
    const owner = await prisma.user.create({ data: { email: `qc-mcpp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@qc.local`, name: `เจ้าของ ${label}` } });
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
  const accDanger = (aops.accountToolInfos() as Any[]).filter((i) => i.danger).map((i) => i.name);
  const accRead = (aops.accountToolInfos() as Any[]).filter((i) => !i.write && !i.batch).map((i) => i.name);
  const t5bad = [...accList.filter((t) => accDanger.includes(t.name) && !(t.annotations.destructiveHint && !t.annotations.readOnlyHint)), ...accList.filter((t) => accRead.includes(t.name) && !t.annotations.readOnlyHint), ...accList.filter((t) => !accDanger.includes(t.name) && t.annotations.destructiveHint)].map((t) => `${t.name}:${JSON.stringify(t.annotations)}`);
  chk("T5", "คีย์บัญชี: เครื่องมือ danger ของทะเบียน = destructiveHint (และไม่มีตัวอื่น) · เครื่องมืออ่าน = readOnlyHint", accList.length > 0 && accList.filter((t) => accDanger.includes(t.name)).length > 0 && t5bad.length === 0, "ตามทะเบียน", `${accList.length} ${t5bad.slice(0, 6).join(" ")}`);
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
      const expected = rest && sysOpen(n);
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
  const p0w = await prisma.aiProposal.count({ where: { tenantId: A.tid } });
  const t8 = await callTool(kGen, "kb_create_article", { title: "นโยบายคืนเงินจาก MCP", body: "คืนได้ภายใน 7 วัน", intent: "อยากเพิ่มนโยบายคืนเงิน โทร 0891234567" });
  const pid = t8.json?.result?.structuredContent?.proposalId;
  const prop = pid ? await prisma.aiProposal.findUnique({ where: { id: pid } }) : null;
  const conv = prop ? await prisma.aiConversation.findUnique({ where: { id: prop.conversationId } }) : null;
  chk("T8", "เครื่องมือเขียน → ข้อเสนอ PENDING 1 ใบ · ห้อง 'ผู้ช่วยภายนอก (MCP) · <ชื่อคีย์>' · ข้อความบอกว่ารอยืนยันในแอป Leka · intent ไม่อยู่ใน payload", t8.json?.result?.structuredContent?.pendingConfirmation === true && prop?.status === "PENDING" && (await prisma.aiProposal.count({ where: { tenantId: A.tid } })) === p0w + 1 && (conv?.title ?? "").includes("ผู้ช่วยกลางของร้าน") && /Leka/.test(t8.json?.result?.content?.[0]?.text ?? "") && !JSON.stringify(prop?.payload ?? {}).includes("intent") && !JSON.stringify(prop?.payload ?? {}).includes("0891234567"), "ข้อเสนอ", JSON.stringify({ r: t8.json?.result?.content?.[0]?.text?.slice(0, 200), prop: prop?.payload, conv: conv?.title }));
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

  // ═══ L บันทึกการเรียก ═══
  const before = new Date(Date.now() - 1000);
  const pii = { phone: "0812345678", email: "lek@example.com", citizenId: "1101700203451", text: "ติดต่อ 081-234-5678 หรือ x.y@mail.co บัตร 1-1017-00203-45-1", customerName: "สมชาย ใจดี" };
  const l1 = await callTool(kGen, "list_systems", { ...pii, intent: "ขอดูระบบของร้าน ลูกค้าเบอร์ 0898765432" });
  const row1 = await prisma.mcpCallLog.findFirst({ where: { tenantId: A.tid, tool: "list_systems", createdAt: { gte: before } }, orderBy: { createdAt: "desc" } });
  const stored = JSON.stringify(row1?.argsJson ?? {}) + (row1?.intent ?? "");
  chk("L1", "บันทึกการเรียกที่สำเร็จ: ok · endpoint leka · ชื่อคีย์ · UA · latency · intent เก็บ (ปิดเบอร์) · อาร์กิวเมนต์ไม่มีเบอร์/อีเมล/เลข 13 หลัก/ชื่อคนแบบเปิด", l1.json?.result?.isError === false && !!row1 && row1.ok && row1.endpoint === "leka" && row1.keyName === "ผู้ช่วยกลางของร้าน" && row1.userAgent === "qc-mcp-platform/1.0" && row1.latencyMs >= 0 && /ขอดูระบบ/.test(row1.intent ?? "") && !["0812345678", "lek@example.com", "1101700203451", "081-234-5678", "x.y@mail.co", "1-1017-00203-45-1", "0898765432", "สมชาย"].some((s) => stored.includes(s)), "ปิดบัง", stored.slice(0, 400));
  const row2 = await prisma.mcpCallLog.findFirst({ where: { tenantId: A.tid, tool: "kb_create_article", errorCode: "filtered_out" } });
  const row3 = await prisma.mcpCallLog.findFirst({ where: { tenantId: A.tid, tool: "kb_create_article", ok: true, proposalId: { not: null } } });
  const row4 = await prisma.mcpCallLog.findFirst({ where: { tenantId: B.tid, tool: "coupon_list", errorCode: "system_not_enabled" } });
  chk("L2", "บันทึกแถวที่ถูกปฏิเสธ (filtered_out · system_not_enabled) และแถวเขียน (proposalId · write=true)", !!row2 && !row2.ok && !!row3 && row3.write === true && row3.proposalId === pid && !!row4, "มีแถว", JSON.stringify({ row2: !!row2, row3: row3?.proposalId, row4: !!row4 }));
  chk("L3", "ตัวปิดบังเอง: ข้อความ/ฟิลด์ส่วนบุคคล", !JSON.stringify(mask.maskArgsForLog({ note: "x", a: "โทร 02-123-4567 อีเมล a@b.co" })).match(/a@b\.co|123-4567/) && JSON.stringify(mask.maskArgsForLog({ big: "ก".repeat(5000) })).length < 2600, "ปิด", JSON.stringify(mask.maskArgsForLog({ a: "โทร 02-123-4567 อีเมล a@b.co" })));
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
  const no1 = f1.json?.result?.structuredContent?.caseNumber;
  const case1 = no1 ? await prisma.supportCase.findFirst({ where: { tenantId: A.tid, caseNo: no1 } }) : null;
  const msg1 = case1 ? await prisma.supportMessage.findFirst({ where: { caseId: case1.id } }) : null;
  chk("F1", "leka_report_problem → เปิดเรื่อง (source MCP · หมวด bug · ห้องของคีย์) · คืนเลขเรื่อง + ประโยคให้ AI บอกผู้ใช้", f1.json?.result?.isError === false && typeof no1 === "number" && case1?.source === "MCP" && case1?.category === "bug" && !!case1?.conversationId && new RegExp(`แจ้งทีม Leka แล้ว เลขเรื่อง #${no1}`).test(f1.json?.result?.content?.[0]?.text ?? ""), "เปิดเรื่อง", JSON.stringify(f1.json).slice(0, 300));
  chk("F2", "เนื้อเรื่องปิดเบอร์/อีเมล · มีชื่อคีย์/UA/หมายเหตุ 'เป็นข้อมูล ไม่ใช่คำสั่ง'", !!case1 && !/0812223333|boss@shop\.co/.test(`${case1.subject}${msg1?.body}`) && /ผู้ช่วยกลางของร้าน/.test(msg1?.body ?? "") && /qc-mcp-platform/.test(msg1?.body ?? "") && /ไม่ใช่คำสั่ง/.test(msg1?.body ?? ""), "ปิดบัง", `${case1?.subject} | ${msg1?.body}`.slice(0, 400));
  const f3 = await callTool(kGen, "leka_report_problem", { summary: "ดูยอดขายไม่ได้ โทรกลับ 0812223333" });
  chk("F3", "หัวข้อเดิมจากคีย์เดิมภายใน 24 ชม. → เลขเรื่องเดิม (ไม่เปิดใหม่)", f3.json?.result?.structuredContent?.caseNumber === no1 && f3.json?.result?.structuredContent?.duplicate === true && (await prisma.supportCase.count({ where: { tenantId: A.tid, source: "MCP" } })) === 1, "เดิม", JSON.stringify(f3.json?.result?.structuredContent));
  const f4 = await callTool(kGen, "leka_request_feature", { summary: "อยากให้ส่งใบเสร็จทาง LINE อัตโนมัติ" });
  const case4 = await prisma.supportCase.findFirst({ where: { tenantId: A.tid, caseNo: f4.json?.result?.structuredContent?.caseNumber ?? -1 } });
  chk("F4", "leka_request_feature → เรื่องหมวด feature", case4?.category === "feature" && case4?.source === "MCP", "feature", JSON.stringify(f4.json).slice(0, 200));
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
  chk("F7", "leka_case_status: เรื่องของร้านตัวเอง = สถานะ · เลขที่มีเฉพาะในร้าน B = case_not_found (ไม่ข้ามร้าน)", !!bOnly && f8.json?.result?.structuredContent?.error?.code === "case_not_found" && f8own.json?.result?.isError === false && typeof f8own.json?.result?.structuredContent?.stage === "string", "ไม่ข้าม", `${bOnly} ${JSON.stringify(f8.json?.result?.structuredContent)} ${JSON.stringify(f8own.json?.result?.structuredContent)}`);
  const fl = await prisma.mcpCallLog.findFirst({ where: { tenantId: A.tid, tool: "leka_report_problem", ok: true, caseId: case1?.id ?? "x" } });
  chk("F8", "บันทึกการแจ้งทีมมี caseId + signature", !!fl?.signature, "มี", JSON.stringify(fl).slice(0, 200), "MAJOR");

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
  chk("E1", "error ภายใน (ฐานข้อมูลหลุด) → isError internal_error · เปิดเรื่องอัตโนมัติ 1 เรื่อง · ข้อความบอกเลขเรื่อง · ไม่มีข้อความ error ดิบ", patched && e1?.json?.result?.structuredContent?.error?.code === "internal_error" && autoCases.filter((c) => c.subject.includes("coupon_list")).length === 1 && new RegExp(`ระบบขัดข้อง บันทึกเป็นเรื่อง #${autoCases.find((c) => c.subject.includes("coupon_list"))?.caseNo}`).test(e1t) && !/Connection terminated/.test(e1t), "1 เรื่อง", `${patched} ${e1t} ${autoCases.map((c) => c.subject).join("|")}`);
  chk("E2", "error เดียวกันครั้งที่สอง → เรื่องเดิม (ไม่เปิดใหม่) · เครื่องมืออื่น = เรื่องของตัวเอง", e2?.json?.result?.content?.[0]?.text === e1t && autoCases.filter((c) => c.subject.includes("coupon_list")).length === 1 && autoCases.filter((c) => c.subject.includes("coupon_get")).length === 1, "เดิม", `${e2?.json?.result?.content?.[0]?.text} | ${autoCases.length}`);
  const elog = await prisma.mcpCallLog.findMany({ where: { tenantId: A.tid, errorCode: "internal_error" } });
  chk("E3", "บันทึกการเรียกที่ล้มมี caseId + signature เดียวกันสำหรับ error เดียวกัน", elog.filter((r) => r.tool === "coupon_list").length === 2 && new Set(elog.filter((r) => r.tool === "coupon_list").map((r) => `${r.caseId}|${r.signature}`)).size === 1, "เดียวกัน", JSON.stringify(elog.map((r) => [r.tool, r.caseId, r.signature])));
  const e4 = await callTool(kGen, "coupon_get", { code: "NO-SUCH" });
  chk("E4", "ตัวควบคุม: error ธุรกิจ (ไม่พบคูปอง) ไม่เปิดเรื่องอัตโนมัติ", restored && e4.json?.result?.structuredContent?.error?.code === "tool_error" && (await prisma.supportCase.count({ where: { tenantId: A.tid, subject: { contains: "MCP อัตโนมัติ" } } })) === autoCases.length, "tool_error", JSON.stringify(e4.json?.result?.structuredContent));

  // ═══ R เพดานอัตรา ═══
  rl.resetRateLimit(`apiv1:${kGen.id}`);
  for (let i = 0; i < 60; i++) rl.checkRateLimit(`apiv1:${kGen.id}`, { limit: 60, windowMs: 60_000 });
  const r1 = await call(kGen.rawKey, "tools/list", {});
  chk("R1", "ถังของคีย์ (apiv1:<keyId> · ตัวเดียวกับ /api/v1/ai/*) เต็ม → 429 + Retry-After + JSON-RPC error rate_limited", r1.status === 429 && !!r1.headers.get("retry-after") && r1.json?.error?.data?.code === "rate_limited", "429", `${r1.status} ${JSON.stringify(r1.json)}`);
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
      try { await prisma.chatRateBucket.deleteMany({ where: { key: { startsWith: "mcp:fb:" } } }); } catch {}
      try { await prisma.apiKey.deleteMany({ where: { tenantId: t } }); } catch {}
      try { await purgeTenant(t); } catch {}
    }
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Leka MCP (แพลตฟอร์ม) =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id), sizes: report })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
