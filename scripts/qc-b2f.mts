// QC — B2f คำสั่งของจอ "ให้ AI ทำทันที" ผ่านทางเข้าแอป `/api/mobile/v1/assistant/*` · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md (B2f) + คำสั่งผู้คุม 24 ธ.ค.
// ยิง handler ของ route จริงด้วย session ของคน · ร้านชั่วคราวของตัวเอง ลบเมื่อจบ
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
type Any = import("./qc-immediate-lib.mjs").Any;
const { P, makeRunner, openShop, CMDS } = await import("./qc-immediate-lib.mjs");
const { chk, section, end } = makeRunner("B2F", "qc-b2f");

let q: Awaited<ReturnType<typeof openShop>> | null = null;
try {
  q = await openShop("qc-b2f");
  const { rand, TAG, T, TENANTS, OWNER, WORK, EDIT, SYS, board, connect, S, isDone, create, setLevel, allow, ready, mkUser } = q;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const tok = async (w: { userId: string }) => (await issueMobileToken(w.userId)).token as string;
  let seq = 0;
  const hit = async (bearer: string, method: string, path: string, body?: unknown, o: { tenant?: string | null; sys?: string; idem?: string | null } = {}) => {
    const h: Record<string, string> = { authorization: `Bearer ${bearer}` };
    if (o.tenant !== null) h["x-tenant-id"] = o.tenant ?? T;
    if (o.sys) h["x-shark-system"] = o.sys;
    if (method !== "GET" && o.idem !== null) h["idempotency-key"] = o.idem ?? `${TAG}-${++seq}`;
    if (body !== undefined) h["content-type"] = "application/json";
    const url = new URL(`http://qc.local/api/mobile/v1/assistant/${path}`);
    const res = (await gw[method](new Request(url, { method, headers: h, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({ module: "assistant", path: url.pathname.split("/").slice(5) }) })) as Response;
    const text = await res.text();
    let json: Any = null; try { json = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ }
    return { status: res.status, data: json?.data, code: json?.error?.code as string | undefined, th: json?.error?.message_th as string | undefined, text };
  };
  const level = async (tenantId = T) => (await P.aiSystemAccess.findUnique({ where: { tenantId_module: { tenantId, module: "kanban" } } }))?.level as string | undefined;
  const on = async (id: string) => !!(await P.mcpOAuthGrant.findUnique({ where: { id } })).immediateAt;
  const MANAGER = await mkUser("mgr", "MANAGER", EDIT);
  const PEER = await mkUser("peer", "STAFF", EDIT);
  const NOAI = await mkUser("noai", "STAFF", { "kanban.board.read": true });
  const NONAME = await mkUser("noname", "STAFF", EDIT, T, null);
  const [boss, staff, mgr, peer, noai] = await Promise.all([OWNER, WORK, MANAGER, PEER, NOAI].map(tok));
  const T2 = (await P.tenant.create({ data: { name: `QC ${TAG} 2`, slug: `${TAG}-2`, status: "ACTIVE" } })).id as string;
  TENANTS.push(T2);
  const BOSS2 = await mkUser("boss2", "OWNER", {}, T2);
  const SYS2 = (await P.appSystem.create({ data: { tenantId: T2, type: "KANBAN", name: "บอร์ดร้านสอง", active: true } })).id as string; // ไม่อยู่ในรายชื่อ
  const boss2 = await tok(BOSS2);
  const B = await board("งาน", "TENANT", [WORK, PEER]);
  await P.aiSystemAccess.create({ data: { tenantId: T, module: "kanban", level: "DRAFT", setById: OWNER.userId } });
  await P.aiSystemAccess.create({ data: { tenantId: T2, module: "kanban", level: "DRAFT", setById: BOSS2.userId } });
  ready(true);

  await section("1", async () => {
    const [g, s] = [await hit(boss, "GET", "immediate"), await hit(staff, "GET", "immediate")];
    const row = (g.data?.items as Any[])?.find((x) => x.module === "kanban");
    chk("1.1", "อ่านสวิตช์ชั้นร้านโดยไม่ส่งหัวระบบ: เจ้าของเปลี่ยนได้ พนักงานเห็นแต่เปลี่ยนไม่ได้", g.status === 200 && g.data.canChange === true && row?.enabled === false && row.ready === true && row.commands.length === 2 && s.status === 200 && s.data.canChange === false && g.data.paused === false, [g, s]);
    const r = await hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: CMDS });
    const back = await hit(boss, "PUT", "immediate/kanban", { enabled: false });
    const l1 = await level();
    const again = await hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: CMDS });
    chk("1.2", "เจ้าของร้านเปิด ปิด และเปิดใหม่ได้ มีผลทันที", r.status === 200 && r.data.enabled === true && back.status === 200 && l1 === "DRAFT" && again.status === 200 && (await level()) === "AUTO", [r, back, l1, again]);
    const audits = (await P.auditLog.findMany({ where: { tenantId: T, action: { in: ["ai.immediate.system.set", "assistant.api.immediate.set"] } } })) as Any[];
    chk("1.3", "ทุกการเปลี่ยนมีร่องรอยว่าใครกดจากแอป", audits.filter((a) => a.action === "ai.immediate.system.set").length === 3 && audits.every((a) => a.actorId === OWNER.userId) && audits.some((a) => a.after?.via === "app"), audits.length);
  });

  await section("2", async () => {
    const before = await level();
    const bad: Any[] = [];
    for (const [name, t] of [["STAFF", staff], ["MANAGER", mgr], ["STAFF ไม่มีสิทธิ์ผู้ช่วย", noai]] as const) for (const enabled of [true, false]) {
      const r = await hit(t, "PUT", "immediate/kanban", { enabled });
      if (r.status !== 403 || (await level()) !== before) bad.push([name, enabled, r]);
    }
    chk("2.1", "ชั้นร้าน: STAFF / MANAGER / คนไม่มีสิทธิ์ผู้ช่วย เปิดหรือปิดไม่ได้", bad.length === 0, bad);
    await P.membership.update({ where: { id: OWNER.membershipId }, data: { role: "MANAGER" } });
    const down = await hit(boss, "PUT", "immediate/kanban", { enabled: false });
    await P.membership.update({ where: { id: OWNER.membershipId }, data: { role: "OWNER" } });
    chk("2.2", "เจ้าของที่เพิ่งถูกลดบทบาท (session เดิม) = 403", down.status === 403 && (await level()) === before, down);
    const odd: Any[] = [];
    for (const [p, b] of [["immediate/hr", { enabled: true, commands: CMDS }], ["immediate/__proto__", { enabled: true, commands: CMDS }], ["immediate/kanban", { enabled: "true" }], ["immediate/kanban", { enabled: true, setById: "x" }], ["immediate/kanban", {}]] as const) { const r = await hit(boss, "PUT", p, b); if (r.status !== 422) odd.push([p, r]); }
    chk("2.3", "ระบบที่ไม่รองรับ ค่าผิดชนิด หรือมีช่องเกิน = 422", odd.length === 0, odd);
  });

  await section("3", async () => {
    const mine = await connect(WORK, { immediateAt: null, clientName: "ธนาคารของฉัน", redirectHost: "claude.ai" });
    const peers = await connect(PEER, { immediateAt: null, clientName: "Claude", redirectHost: "evil.example" });
    const nn = await connect(NONAME, { immediateAt: null });
    const ro = await connect(WORK, { immediateAt: null, scope: "leka:read" });
    const own = await hit(staff, "GET", "connections");
    const all = await hit(boss, "GET", "connections");
    const m = await hit(mgr, "GET", "connections");
    const [a, b] = [(all.data?.items as Any[])?.find((x) => x.id === mine.id), (all.data?.items as Any[])?.find((x) => x.id === peers.id)];
    chk("3.1", "รายการการเชื่อม: พนักงานเห็นของตัวเอง เจ้าของเห็นทั้งร้าน ผู้จัดการเห็นแค่ของตัวเอง", own.data?.items?.length === 2 && own.data.items.every((x: Any) => x.mine) && all.data?.items?.length === 4 && m.data?.items?.length === 0, [own, all, m]);
    chk("3.2", "แต่ละรายการพอให้จอแสดงตามจริง: ชื่อผู้ให้บริการจากตารางเมื่อรู้จัก · ไม่รู้จัก = ชื่อที่อ้าง + โฮสต์ + ป้าย · คนที่เชื่อม · สวิตช์ · ใครเปิด/ปิดได้ · ไม่มีอีเมล", a?.appName === "Claude" && a.known === true && !all.text.includes("ธนาคาร") && b?.known === false && b.redirectHost === "evil.example" && b.userLabel === "คน peer" && b.immediate === false && b.canTurnOn === false && b.canTurnOff === true && !all.text.includes("@") && all.data.items.find((x: Any) => x.id === nn.id)?.userLabel === "คนในร้าน" && all.data.items.find((x: Any) => x.id === ro.id)?.readOnly === true && all.data.shopOn === true, all);
    const r1 = await hit(staff, "PUT", `connections/${mine.id}/immediate`, { enabled: true, commands: CMDS });
    const isOn = await on(mine.id);
    const r2 = await hit(boss, "PUT", `connections/${mine.id}/immediate`, { enabled: false });
    const isOff = !(await on(mine.id));
    chk("3.3", "คนที่เชื่อมเปิดของตัวเองได้ · เจ้าของร้านปิดของคนอื่นได้ทันที", r1.status === 200 && isOn && r2.status === 200 && isOff, [r1, r2]);
    const tries = [
      ["เจ้าของเปิดของพนักงาน", await hit(boss, "PUT", `connections/${peers.id}/immediate`, { enabled: true, commands: CMDS }), 403],
      ["เพื่อนเปิดของคนอื่น", await hit(staff, "PUT", `connections/${peers.id}/immediate`, { enabled: true, commands: CMDS }), 404],
      ["ผู้จัดการเปิดของคนอื่น", await hit(mgr, "PUT", `connections/${peers.id}/immediate`, { enabled: true, commands: CMDS }), 404],
      ["เปิดของแบบอ่านอย่างเดียว", await hit(staff, "PUT", `connections/${ro.id}/immediate`, { enabled: true, commands: CMDS }), 409],
      ["รหัสมั่ว", await hit(staff, "PUT", `connections/ไม่มี/immediate`, { enabled: true, commands: CMDS }), 404],
      ["เจ้าของร้านอื่น", await hit(boss2, "PUT", `connections/${peers.id}/immediate`, { enabled: true, commands: CMDS }, { tenant: T2 }), 404],
    ] as const;
    await P.mcpOAuthGrant.update({ where: { id: peers.id }, data: { immediateAt: new Date() } });
    const off = [await hit(staff, "PUT", `connections/${peers.id}/immediate`, { enabled: false }), await hit(boss2, "PUT", `connections/${peers.id}/immediate`, { enabled: false }, { tenant: T2 })];
    chk("3.4", "ชั้นการเชื่อม: เปิดหรือปิดของคนอื่น ของร้านอื่น หรือของที่อ่านอย่างเดียวไม่ได้ (คนนอกได้คำตอบเหมือนไม่มีจริง)", tries.every(([, r, s]) => r.status === s) && !(await on(ro.id)) && off.every((r) => r.status === 404) && (await on(peers.id)), [tries, off]);
  });

  await section("4", async () => {
    const lv = await level();
    const cross = [await hit(boss, "GET", "immediate", undefined, { tenant: T2 }), await hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: CMDS }, { tenant: T2 }), await hit(boss, "GET", "connections", undefined, { tenant: T2 }), await hit(boss, "GET", "actions", undefined, { tenant: T2 }), await hit(boss, "GET", "immediate", undefined, { tenant: null })];
    chk("4.1", "ข้ามร้าน/ไม่บอกร้าน: 403 ทุกคำสั่ง", cross.every((r) => r.status === 403) && (await level(T2)) === "DRAFT", cross);
    const listed = await hit(boss2, "PUT", "immediate/kanban", { enabled: true, commands: CMDS }, { tenant: T2 });
    const view = await hit(boss2, "GET", "immediate", undefined, { tenant: T2 });
    const v = view.data?.items?.find((x: Any) => x.module === "kanban");
    chk("4.2", "ร้านนอกรายชื่อของแพลตฟอร์ม: เจ้าของเปิดไม่ได้ และจอบอกเหตุ", listed.status === 409 && !!listed.th && (await level(T2)) === "DRAFT" && v?.ready === false && v.enabled === false && !!v.reason, [listed, v]);
    // ส่งหัวระบบมาก็ไม่มีผล ไม่ใช่ทางลัดเข้าร้านอื่น
    const h = await hit(boss, "GET", "immediate", undefined, { sys: SYS2 });
    chk("4.3", "หัวระบบของร้านอื่นที่ติดมาไม่เปลี่ยนคำตอบ", h.status === 200 && h.data.items.find((x: Any) => x.module === "kanban")?.enabled === true, h);
    // ตัวตนที่ไม่ใช่คน
    const { createHash } = await import("node:crypto");
    const raw = `sk_live_${rand}${rand}${rand}${rand}`;
    await P.apiKey.create({ data: { tenantId: T, name: "คีย์", prefix: raw.slice(0, 12), keyHash: createHash("sha256").update(raw).digest("hex"), scopesJson: ["*"], createdById: OWNER.userId } });
    const ai = await connect(OWNER);
    const fake: Any[] = [];
    for (const t of [raw, ai.tk, "x"]) for (const [m, p, b] of [["GET", "immediate"], ["PUT", "immediate/kanban", { enabled: false }], ["PUT", `connections/${ai.id}/immediate`, { enabled: true, commands: CMDS }], ["GET", "actions"], ["POST", "actions/undo", { ids: ["x"] }]] as [string, string, unknown?][]) { const r = await hit(t, m, p, b); if (r.status !== 401) fake.push([t.slice(0, 8), p, r]); }
    const { existsSync } = await import("node:fs");
    chk("4.4", "คีย์ API และโทเคนของแอป AI เข้าทางนี้ไม่ได้ · ไม่มีทาง REST ของโมดูลนี้", fake.length === 0 && (await level()) === lv && !existsSync("src/app/api/v1/assistant"), fake);
    const { ASSISTANT_OPS } = (await import("@/lib/modules/assistant/api/registry" as string)) as Any;
    const { runOpAsActor } = (await import("@/lib/api/run" as string)) as Any;
    const leak: Any[] = [];
    for (const op of ASSISTANT_OPS as Any[]) for (const x of [{ via: "assistant" }, { via: "mcp-auto" }, { via: undefined }, { kind: "apikey", keyId: "k", via: undefined }, { kind: "assistant", via: undefined }]) {
      const actor = { kind: "user", module: "assistant", tenantId: T, systemId: "", userId: OWNER.userId, keyName: "x", scopes: ["*"], membership: { role: "OWNER", unitAccess: ["*"], permissions: {} }, can: () => true, ...x };
      const r = await runOpAsActor(op, actor, { params: { module: "kanban", id: ai.id }, input: { enabled: false, ids: ["x"] }, requestId: "x" }).then(() => "ผ่าน", (e: Any) => e.status);
      if (r !== 403) leak.push([op.id, x, r]);
    }
    chk("4.5", "ผู้ช่วย ตัวทำทันที คนยืนยันข้อเสนอ และคีย์ เรียกคำสั่งชุดนี้ไม่ได้แม้ข้ามประตู (ทุกคำสั่ง)", leak.length === 0 && (await level()) === lv, leak);
    const { APP_MODULES, loadAppModule } = (await import("@/lib/api/app-modules" as string)) as Any;
    const free: string[] = [];
    for (const n of APP_MODULES) if ((await loadAppModule(n)).cfg.systemType === null) free.push(n);
    const need = await gw.GET(new Request("http://qc.local/api/mobile/v1/kanban/boards", { headers: { authorization: `Bearer ${boss}`, "x-tenant-id": T } }), { params: Promise.resolve({ module: "kanban", path: ["boards"] }) });
    chk("4.6", "ไม่บังคับหัวระบบเฉพาะโมดูลนี้ · โมดูลอื่นยังบังคับเหมือนเดิม", free.join() === "assistant" && need.status === 400, [free, need.status]);
  });

  await section("5", async () => {
    await allow(true); await setLevel("AUTO");
    const g = await connect(WORK);
    const g2 = await connect(PEER);
    const [a, b, c] = [await create(g.tk, B, `งานหนึ่ง ${rand}`), await create(g.tk, B, `งานสอง ${rand}`), await create(g2.tk, B, `งานเพื่อน ${rand}`)];
    const mine = await hit(staff, "GET", "actions?take=1");
    const next = await hit(staff, "GET", `actions?take=5&cursor=${mine.data?.nextCursor}`);
    const all = await hit(boss, "GET", "actions?state=done");
    chk("5.1", "รายการ AI ทำไปแล้ว: แบ่งหน้าผ่าน query ได้ พนักงานเห็นของตัวเอง เจ้าของเห็นทั้งร้าน พร้อมคำเตือนก่อนย้อน", [a, b, c].every(isDone) && mine.status === 200 && mine.data.items.length === 1 && next.data.items.length === 1 && all.data.items.length === 3 && !!all.data.undoWarning, [mine, next, all]);
    const sum = await hit(boss, "GET", "actions/summary");
    const wrong = await hit(boss, "GET", "actions/summary?day=2026-02-30");
    chk("5.2", "สรุปของวัน · วันที่ไม่มีจริง = 422", sum.status === 200 && sum.data.done === 3 && wrong.status === 422, [sum, wrong]);
    const steal = await hit(peer, "POST", "actions/undo", { ids: [S(a).actionId] });
    const x2 = await hit(boss2, "POST", "actions/undo", { ids: [S(a).actionId] }, { tenant: T2 });
    chk("5.3", "ย้อนงานของคนอื่นหรือของร้านอื่น = ไม่พบ ไม่มีอะไรเปลี่ยน", steal.data?.undone === 0 && x2.data?.undone === 0 && (await P.kanbanCard.findUnique({ where: { id: S(a).entity.id } })).status === "ACTIVE", [steal, x2]);
    await allow(false); await setLevel("OFF"); delete process.env.LEKHA_MCP_IMMEDIATE;
    const nokey = await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId] }, { idem: null });
    const idem = `${TAG}-ย้ำ`.replace(/[^\x20-\x7e]/g, "x");
    const u1 = await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId] }, { idem });
    const u2 = await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId] }, { idem });
    const n = await P.kanbanActivity.count({ where: { cardId: S(a).entity.id, type: "CARD_ARCHIVED" } });
    chk("5.4", "ปุ่มย้อนใช้ได้แม้ปิดทุกชั้นแล้ว · ต้องมีคีย์กันซ้ำ · กดซ้ำด้วยคีย์เดิมได้คำตอบเดิม ทำครั้งเดียว", nokey.status >= 400 && nokey.status < 500 && u1.status === 200 && u1.data.undone === 1 && !!u1.data.warning && u2.status === 200 && u2.data.undone === 1 && n === 1, [nokey, u1, u2, n]);
    const paused = await hit(boss, "GET", "immediate");
    const boss3 = await hit(boss, "POST", "actions/undo", { ids: [S(c).actionId] });
    chk("5.5", "แพลตฟอร์มหยุดชั่วคราว: จอรู้ (`paused`) · เจ้าของย้อนงานของการเชื่อมพนักงานได้", paused.data?.paused === true && boss3.data?.undone === 1, [paused, boss3]);
    process.env.LEKHA_MCP_IMMEDIATE = "1";
    void SYS;
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-")).slice(0, 2).join(" ")}` : String(e));
} finally {
  if (q) { const c = await q.cleanup(); chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", c.ok, c.left); }
  await P.$disconnect();
}
end("QC B2f (คำสั่งของจอผ่านทางเข้าแอป)");
