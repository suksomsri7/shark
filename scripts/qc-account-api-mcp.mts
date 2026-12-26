// QC — ACC T6.12 ตัวต่อ MCP ของบัญชี (ledger/wo-notes/T6.12.md) · ไม่มีโมเดลจริง · ไม่ออกเครือข่าย (เรียก route ในโปรเซส)
//   M1 เปิดต่อคีย์ · M2 initialize/เจรจารุ่น/หัวรุ่น/notification/batch/GET · M3 tools/list ตาม scope · M4 อ่าน
//   M5 เขียน = ข้อเสนอเท่านั้น · M6 เครื่องมือที่คีย์ไม่มีสิทธิ์ · M7 acknowledge ที่ลูกข่ายส่งถูกตัด
//   M8 ยืนยันในร้าน → ร่องรอย "ผ่านผู้ช่วยภายนอก <ชื่อคีย์>" · M9 คีย์ถูกเพิกถอน · M10 ชนเพดานอัตรา (ถังเดียวกับ REST) · M11 method/tool ที่ไม่รู้จัก
//   test id ของหน้าเอกสาร: "T6.12-MCP"
process.env.SHARK_AI_MOCK = "1";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string }; pinQcAccountClock: () => Promise<Date> };
accEnv.loadQcEnv();
await accEnv.pinQcAccountClock();
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${String(a).slice(0, 400)}`}`);
};
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
let tid = "";
try {
  const ak: Any = await import("@/lib/api-keys/service" as string);
  const scopesMod: Any = await import("@/lib/api-keys/scopes" as string);
  const route: Any = await import("@/app/api/v1/account/mcp/route" as string);
  const mcp: Any = await import("@/lib/modules/account/api/mcp" as string);
  const aops: Any = await import("@/lib/ai/account-ops" as string);
  const proposals: Any = await import("@/lib/ai/proposals" as string);
  const trail: Any = await import("@/lib/modules/account/audit-trail" as string);
  const shop = await F.setupWhtShop("QC T6.12 MCP", "qc-t612");
  tid = shop.tid;
  const SYS = shop.SYS as string;
  const ownerM: Any = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  const kFull = await ak.createApiKey({ tenantId: tid }, "แอปผู้ช่วยของร้าน", { scopes: scopesMod.expandBundles(["accountant"]), systemId: SYS });
  const kRead = await ak.createApiKey({ tenantId: tid }, "ผู้ช่วยอ่านอย่างเดียว", { scopes: scopesMod.expandBundles(["read-only"]), systemId: SYS });
  let rid = 0;
  const call = async (key: string, method: string, params: Any = {}, opt: { headers?: Record<string, string>; httpMethod?: string; raw?: unknown; notify?: boolean } = {}) => {
    const body = opt.raw !== undefined ? opt.raw : { jsonrpc: "2.0", ...(opt.notify ? {} : { id: ++rid }), method, params };
    const req = new Request("http://qc.local/api/v1/account/mcp", { method: opt.httpMethod ?? "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json", accept: "application/json, text/event-stream", ...(opt.headers ?? {}) }, ...(opt.httpMethod && opt.httpMethod !== "POST" ? {} : { body: JSON.stringify(body) }) });
    const h = opt.httpMethod === "GET" ? route.GET : opt.httpMethod === "DELETE" ? route.DELETE : route.POST;
    const res: Response = await h(req);
    const text = await res.text();
    let json: Any = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { _raw: text }; }
    return { status: res.status, json, headers: res.headers };
  };
  const enable = (id: string, on: boolean) => prisma.apiKey.update({ where: { id }, data: { mcpEnabledAt: on ? new Date() : null } });

  // ═══ M1 ═══
  const m1 = await call(kFull.rawKey, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "qc", version: "1" } });
  chk("M1.1", "คีย์ที่ยังไม่เปิด MCP → 403 mcp_not_enabled (บอกที่เปิดเป็นไทย)", m1.status === 403 && m1.json?.error?.data?.code === "mcp_not_enabled" && /การเชื่อมต่อ/.test(m1.json?.error?.message ?? ""), "403", JSON.stringify(m1));
  const noKey = await (async () => { const r: Response = await route.POST(new Request("http://qc.local/api/v1/account/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) })); return { status: r.status, h: r.headers.get("www-authenticate") }; })();
  chk("M1.2", "ไม่ส่งคีย์ → 401 + WWW-Authenticate: Bearer", noKey.status === 401 && /Bearer/.test(noKey.h ?? ""), "401", JSON.stringify(noKey));
  await enable(kFull.id, true);
  await enable(kRead.id, true);

  // ═══ M2 ═══
  const m2 = await call(kFull.rawKey, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "qc", version: "1" } });
  chk("M2.1", "initialize → รุ่น 2025-06-18 · capabilities.tools · serverInfo · instructions บอกว่าเขียน = ข้อเสนอ", m2.status === 200 && m2.json?.jsonrpc === "2.0" && m2.json?.result?.protocolVersion === "2025-06-18" && !!m2.json?.result?.capabilities?.tools && m2.json?.result?.serverInfo?.name === "shark-account" && /proposal/i.test(m2.json?.result?.instructions ?? ""), "2025-06-18", JSON.stringify(m2.json).slice(0, 300));
  const m2b = await call(kFull.rawKey, "initialize", { protocolVersion: "2024-11-05" });
  const m2c = await call(kFull.rawKey, "initialize", { protocolVersion: "1999-01-01" });
  chk("M2.2", "เจรจารุ่น: ขอรุ่นที่รองรับ (2024-11-05) = ได้รุ่นนั้น · รุ่นที่ไม่รู้จัก = รุ่นล่าสุด", m2b.json?.result?.protocolVersion === "2024-11-05" && m2c.json?.result?.protocolVersion === "2025-06-18", "ตามสเปก", `${m2b.json?.result?.protocolVersion} ${m2c.json?.result?.protocolVersion}`);
  const m2d = await call(kFull.rawKey, "tools/list", {}, { headers: { "mcp-protocol-version": "2099-01-01" } });
  chk("M2.3", "หัว MCP-Protocol-Version ที่ไม่รองรับ → 400", m2d.status === 400 && m2d.json?.error?.code === -32600, "400", JSON.stringify(m2d));
  const m2e = await call(kFull.rawKey, "notifications/initialized", {}, { notify: true });
  chk("M2.4", "notification (ไม่มี id) → 202 ไม่มีเนื้อ", m2e.status === 202 && m2e.json === null, "202", JSON.stringify(m2e));
  const m2f = await call(kFull.rawKey, "", {}, { raw: [{ jsonrpc: "2.0", id: 1, method: "ping" }] });
  chk("M2.5", "JSON-RPC batch → ปฏิเสธ (-32600 · 2025-06-18 ไม่มี batch)", m2f.json?.error?.code === -32600, "-32600", JSON.stringify(m2f.json));
  const m2g = await call(kFull.rawKey, "", {}, { httpMethod: "GET" });
  chk("M2.6", "GET (สตรีม SSE) → 405 Allow: POST (เซิร์ฟเวอร์ไม่มีสตรีม/ session)", m2g.status === 405 && m2g.headers.get("allow") === "POST", "405", String(m2g.status));
  const m2h = await call(kFull.rawKey, "ping");
  chk("M2.7", "ping → {}", m2h.status === 200 && JSON.stringify(m2h.json?.result) === "{}", "{}", JSON.stringify(m2h.json));

  // ═══ M3 tools/list ═══
  const lFull = await call(kFull.rawKey, "tools/list");
  const lRead = await call(kRead.rawKey, "tools/list");
  const namesFull = new Set((lFull.json?.result?.tools ?? []).map((t: Any) => t.name));
  const namesRead = new Set((lRead.json?.result?.tools ?? []).map((t: Any) => t.name));
  const infos = aops.accountToolInfos() as Any[];
  const expRead = infos.filter((t) => aops.accountToolAllowedForScopes(t.name, scopesMod.expandBundles(["read-only"])));
  chk("M3.1", `tools/list ตาม scope: อ่านอย่างเดียวเห็น ${expRead.length} ตัว (ไม่มีเครื่องมือเขียนเอกสาร) · เต็มรูปเห็นมากกว่า + มีเครื่องมือสร้างเอกสาร`, namesRead.size === expRead.length && !namesRead.has("account_create_document") && namesFull.has("account_create_document") && namesFull.size > namesRead.size, `${expRead.length}`, `${namesRead.size}/${namesFull.size}`);
  const tCreate = (lFull.json?.result?.tools ?? []).find((t: Any) => t.name === "account_create_document");
  const tDash = (lFull.json?.result?.tools ?? []).find((t: Any) => t.name === "account_dashboard");
  chk("M3.2", "รูปของเครื่องมือตามสเปก: name/title/description/inputSchema(type object) · annotations readOnlyHint (อ่าน=true · เขียน=false) · คำอธิบายเครื่องมือเขียนบอกว่าเป็นข้อเสนอ", tCreate?.inputSchema?.type === "object" && tCreate?.annotations?.readOnlyHint === false && /proposal/i.test(tCreate?.description ?? "") && tDash?.annotations?.readOnlyHint === true && typeof tDash?.title === "string", "ตามสเปก", JSON.stringify({ tCreate: tCreate?.annotations, tDash: tDash?.annotations }));
  chk("M3.3", "ทุกเครื่องมือมาจากทะเบียน (ชื่อตรง accountToolInfos)", [...namesFull].every((n) => infos.some((i) => i.name === n)), "ตรง", "");

  // ═══ M4 อ่าน ═══
  const p0 = await prisma.aiProposal.count({ where: { tenantId: tid } });
  const r4 = await call(kRead.rawKey, "tools/call", { name: "account_dashboard", arguments: {} });
  chk("M4.1", "tools/call อ่าน (แดชบอร์ด) → content text ไทย · isError false · ไม่มีข้อเสนอ", r4.status === 200 && r4.json?.result?.isError === false && r4.json?.result?.content?.[0]?.type === "text" && /[ก-๙]/.test(r4.json?.result?.content?.[0]?.text ?? "") && (await prisma.aiProposal.count({ where: { tenantId: tid } })) === p0, "อ่าน", JSON.stringify(r4.json).slice(0, 300));

  // ═══ M5 เขียน = ข้อเสนอ ═══
  const c0 = await prisma.accountContact.count({ where: { systemId: SYS, name: "ลูกค้าจาก MCP" } });
  const r5 = await call(kFull.rawKey, "tools/call", { name: "account_create_contact", arguments: { kind: "CUSTOMER", name: "ลูกค้าจาก MCP" } });
  const prop5 = typeof r5.json?.result?.structuredContent?.proposalId === "string" ? await prisma.aiProposal.findUnique({ where: { id: r5.json.result.structuredContent.proposalId } }) : null;
  const f5 = (prop5?.payload as Any)?._fence;
  chk("M5.1", "tools/call เขียน → ข้อเสนอ (PENDING) · ผู้ติดต่อยังไม่เกิด · บอกว่ารอคนยืนยันใน SHARK", r5.json?.result?.structuredContent?.pendingConfirmation === true && prop5?.status === "PENDING" && (await prisma.accountContact.count({ where: { systemId: SYS, name: "ลูกค้าจาก MCP" } })) === c0 && /ยืนยัน/.test(r5.json?.result?.content?.[0]?.text ?? ""), "ข้อเสนอ", JSON.stringify(r5.json).slice(0, 300));
  chk("M5.2", "ข้อเสนอติดร่องรอยผู้ช่วยภายนอก (ชื่อคีย์ · ช่องทาง mcp) · อยู่ในห้องของคีย์", f5?.external?.keyName === "แอปผู้ช่วยของร้าน" && f5?.external?.channel === "mcp" && f5?.external?.keyId === kFull.id, "external", JSON.stringify(f5?.external));
  const r5b = await call(kFull.rawKey, "tools/call", { name: "account_create_contact", arguments: { kind: "VENDOR", name: "ผู้ขายจาก MCP" } });
  chk("M5.3", "เรียกครั้งที่สอง → ห้องเดียวกันของคีย์ (ไม่เปิดห้องใหม่ทุกครั้ง)", (await prisma.aiProposal.findUnique({ where: { id: r5b.json?.result?.structuredContent?.proposalId } }))?.conversationId === prop5?.conversationId, "ห้องเดิม", "");
  const pend = (await mcp.pendingExternalProposals({ userId: shop.owner.id, membership: ownerM }, tid, SYS)).items; // ผู้ดูบังคับส่ง: รายการเต็มเฉพาะเจ้าของร้าน
  chk("M5.4", "รายการข้อเสนอจากผู้ช่วยภายนอก (หน้าตั้งค่า) เห็น 2 ใบพร้อมชื่อคีย์", pend.length === 2 && pend.every((p: Any) => p.keyName === "แอปผู้ช่วยของร้าน"), "2", JSON.stringify(pend));

  // ═══ M6 เครื่องมือที่คีย์ไม่มีสิทธิ์ ═══
  const p6 = await prisma.aiProposal.count({ where: { tenantId: tid } });
  const r6 = await call(kRead.rawKey, "tools/call", { name: "account_create_contact", arguments: { kind: "CUSTOMER", name: "ไม่ควรเกิด" } });
  chk("M6.1", "คีย์อ่านอย่างเดียวเรียกเครื่องมือเขียน → isError (ไม่มีสิทธิ์) · ไม่มีข้อเสนอ", r6.status === 200 && r6.json?.result?.isError === true && /สิทธิ์/.test(r6.json?.result?.content?.[0]?.text ?? "") && (await prisma.aiProposal.count({ where: { tenantId: tid } })) === p6, "isError", JSON.stringify(r6.json));

  // ═══ M7 acknowledge จากลูกข่ายถูกตัด ═══
  const mkDoc = await aops.runAccountTool(tid, "account_create_document", { type: "INVOICE", contactId: shop.cust.id, issueDate: "2026-09-20", lines: [{ description: "ค่าบริการ", qty: 1, unitPriceSatang: 100_000 }] }, { viewer: ownerM, askerUserId: shop.owner.id });
  const out: Any = {};
  await aops.dispatchAccountKind(ownerM, tid, "qc-t612-mk", mkDoc.kind, mkDoc.payload, shop.owner.id, out);
  const r7 = await call(kFull.rawKey, "tools/call", { name: "account_issue_document", arguments: { documentId: out.entity.id, acknowledge: ["TAX_INVOICE_BUYER_ADDRESS_MISSING", "FILED_PERIOD_VAT_CHANGE"] } });
  const prop7 = await prisma.aiProposal.findUnique({ where: { id: r7.json?.result?.structuredContent?.proposalId ?? "x" } });
  const pl7 = prop7?.payload as Any;
  chk("M7.1", "acknowledge ที่ลูกข่ายส่งมา → ไม่อยู่ใน input ของข้อเสนอ (จดใน modelAckIgnored) · ออกเลข = สองชั้น", !!prop7 && !("acknowledge" in (pl7?.input ?? {})) && (pl7?._fence?.modelAckIgnored ?? []).includes("FILED_PERIOD_VAT_CHANGE") && prop7.risk === "DESTRUCTIVE", "ตัด", JSON.stringify(pl7).slice(0, 300));

  // ═══ M8 ยืนยันในร้าน → ร่องรอย ═══
  const e8 = await proposals.executeProposal(ownerM, { tenantId: tid }, prop5!.id, { userId: shop.owner.id });
  const log8 = await prisma.auditLog.findFirst({ where: { tenantId: tid, after: { path: ["proposalId"], equals: prop5!.id } } });
  const a8 = (log8?.after ?? {}) as Any;
  chk("M8.1", "เจ้าของยืนยันใน SHARK → ผู้ติดต่อเกิด · AuditLog: via external-assistant · externalKey = ชื่อคีย์ · ผู้ยืนยัน = เจ้าของ", e8?.ok === true && (await prisma.accountContact.count({ where: { systemId: SYS, name: "ลูกค้าจาก MCP" } })) === c0 + 1 && a8.via === "external-assistant" && a8.externalKey === "แอปผู้ช่วยของร้าน" && a8.confirmedBy === shop.owner.id && log8?.actorId === shop.owner.id, "ร่องรอย", `${JSON.stringify(e8)} ${JSON.stringify(a8)}`);
  const tr = await trail.listAccountChanges({ tenantId: tid, systemId: SYS }, { take: 200 });
  const trRow = (tr.rows as Any[]).find((r) => r.id === log8?.id);
  chk("M8.2", "รายงานการแก้ไขแสดง 'ผ่านผู้ช่วยภายนอก แอปผู้ช่วยของร้าน · ยืนยันโดย …'", !!trRow && /ผ่านผู้ช่วยภายนอก แอปผู้ช่วยของร้าน/.test(trRow.detail ?? "") && /ยืนยันโดย/.test(trRow.detail ?? ""), "แสดง", JSON.stringify(trRow).slice(0, 300), "MAJOR");

  // ═══ M9 คีย์ถูกเพิกถอน / ปิด MCP ═══
  await enable(kRead.id, false);
  const r9a = await call(kRead.rawKey, "tools/list");
  chk("M9.1", "เจ้าของปิด MCP ของคีย์ → 403 (REST ยังใช้ได้ตามเดิม)", r9a.status === 403, "403", String(r9a.status));
  await ak.revokeApiKey({ tenantId: tid }, kRead.id);
  const r9b = await call(kRead.rawKey, "tools/list");
  chk("M9.2", "คีย์ถูกเพิกถอน → 401", r9b.status === 401, "401", String(r9b.status));

  // ═══ M10 เพดานอัตรา = ถังเดียวกับ REST ═══
  await prisma.chatRateBucket.upsert({ where: { key: `acct:api:write:${kFull.id}` }, create: { key: `acct:api:write:${kFull.id}`, count: 60, windowStart: new Date() }, update: { count: 60, windowStart: new Date() } });
  const r10 = await call(kFull.rawKey, "tools/call", { name: "account_create_contact", arguments: { kind: "CUSTOMER", name: "เกินเพดาน" } });
  chk("M10.1", "ถังเขียนของคีย์เต็ม (60/นาที) → 429 + Retry-After · ไม่มีข้อเสนอ", r10.status === 429 && !!r10.headers.get("retry-after") && !(await prisma.aiProposal.findFirst({ where: { tenantId: tid, summary: { contains: "เกินเพดาน" } } })), "429", `${r10.status} ${JSON.stringify(r10.json)}`);
  const r10b = await call(kFull.rawKey, "tools/call", { name: "account_dashboard", arguments: {} });
  chk("M10.2", "ตัวควบคุม: ถังอ่านยังว่าง → อ่านได้", r10b.status === 200 && r10b.json?.result?.isError === false, "200", String(r10b.status));

  // ═══ M11 ═══
  const r11a = await call(kFull.rawKey, "resources/list");
  const r11b = await call(kFull.rawKey, "tools/call", { name: "no_such_tool", arguments: {} });
  chk("M11.1", "method ที่ไม่รองรับ → -32601 · เครื่องมือที่ไม่รู้จัก → -32602", r11a.json?.error?.code === -32601 && r11b.json?.error?.code === -32602, "-32601/-32602", `${JSON.stringify(r11a.json)} ${JSON.stringify(r11b.json)}`);
  const r11c = await call(kFull.rawKey, "", {}, { raw: "{bad json" as unknown as Any });
  chk("M11.2", "JSON ผิด → -32700 (หรือ Invalid Request)", [-32700, -32600].includes(r11c.json?.error?.code), "-32700", JSON.stringify(r11c.json));
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message).slice(0, 800) : String(e));
} finally {
  if (tid && process.env.KEEP !== "1") {
    try { await prisma.chatRateBucket.deleteMany({ where: { key: { startsWith: "acct:api:" }, updatedAt: { gte: new Date(Date.now() - 3600_000) } } }); } catch {}
    try { await prisma.apiKey.deleteMany({ where: { tenantId: tid } }); } catch {}
    try { await F.purgeTenant(prisma, tid); } catch {}
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ACC T6.12 ตัวต่อ MCP =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
