// QC — ชื่อพนักงานที่ออกถึง AI ภายนอก (MCP) · คีย์ API · ประตูแอป ต้องไม่เป็นอีเมลของเขา (ห้องฐาน · core/staff-name.ts)
//
// พนักงาน 4 คน: ไม่มีชื่อ (null) · ชื่อว่าง · ตั้งชื่อเป็นอีเมล · มีชื่อ — ทุกคำตอบต้องไม่มีส่วนใดของอีเมล และคนมีชื่อต้องยังแสดงชื่อ (ตัวคุมบวก)
// 🔴 เรียก execute ของเครื่องมือตรง (ก่อนตัวปิดบังรวมของ runTool ที่เปลี่ยนอีเมลเป็น `z***@โดเมน`) ⇒ พิสูจน์ที่ต้นทาง · ข้อ 2.9–2.10 เรียกทางจริง (REST คีย์ · MCP)
// ร้านทดสอบ slug `qc-sname-<rand>` สร้างเองและลบเมื่อจบ
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-staff-name
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 700) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => { cks.push({ id, ok: !!ok, sev: s }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`); };
const section = async (id: string, fn: () => Promise<void>) => { try { await fn(); } catch (e) { chk(`${id}.CRASH`, "ไม่ล้มกลางหัวข้อ", false, e instanceof Error ? `${e.name}: …${e.message.slice(-500)}` : String(e)); } };
const rand = randomBytes(4).toString("hex");
const TAG = `qc-sname-${rand}`;
const TENANTS: string[] = [], USERS: string[] = [], KEY_IDS: string[] = [];
const NAMELESS = "ผู้ใช้";
/** ส่วนหน้า @ และโดเมนไม่ซ้ำกับชื่อ/slug ใดในร้าน ⇒ เจอในคำตอบ = มาจากอีเมลพนักงาน (รวมรูปปิดบัง `z***@โดเมน`) */
const DOMAIN = `sm-${rand}.invalid`;
const mailOf = (k: string) => `zq${k}${rand}@${DOMAIN}`;
const NAMED = `สมหญิง ${rand}`;
const PEOPLE = { nn: null, blank: "  ", mail: mailOf("mail"), named: NAMED } as const;
type Who = keyof typeof PEOPLE;
const WHO = Object.keys(PEOPLE) as Who[];
const leaks = (v: unknown) => { const t = typeof v === "string" ? v : (JSON.stringify(v) ?? ""); return [...WHO.map((k) => `zq${k}${rand}`), DOMAIN].filter((x) => t.includes(x)); };

try {
  // ════════════════════════════ 1 ของกลาง ════════════════════════════
  await section("1", async () => {
    const core = (await import("@/lib/core/staff-name" as string).catch(() => ({}))) as Any;
    const crm = (await import("@/lib/modules/crm/staff-name" as string)) as Any;
    const f = core.shownStaffName as ((n: unknown, w?: string) => string) | undefined;
    const bad = [null, undefined, "", "   ", "boss@shop.co", "นก boss@shop.co", "<boss@shop.co>", "a@b"], good = ["สมหญิง", "นก @สาขา2", "@boss", "Anna B."];
    chk("SN-1.1", "ไม่มีชื่อ · ว่าง · รูปอีเมล = \"ผู้ใช้\" · ชื่อปกติ (รวมชื่อเล่นที่มี @) คงเดิม", !!f && bad.every((x) => f(x) === NAMELESS) && good.every((x) => f(x) === x), f ? [...bad, ...good].map((x) => f(x)) : "ไม่มีไฟล์ core/staff-name.ts");
    chk("SN-1.2", "จอที่มีคำของตัวเองส่งคำแทนได้ โดยกติกา \"ถือว่าไม่มีชื่อ\" ตัวเดียวกัน", !!f && bad.every((x) => f(x, "คนในร้าน") === "คนในร้าน") && f("สมหญิง", "คนในร้าน") === "สมหญิง");
    chk("SN-1.3", "CRM ใช้ตัวเดียวกับของกลาง (ไม่มีกติกาชุดที่สอง) และชื่อส่งออกเดิมครบ", !!f && crm.shownStaffName === f && typeof crm.withoutStaffEmail === "function" && typeof crm.withStaffLabels === "function");
    let src = ""; try { src = readFileSync("src/lib/core/staff-name.ts", "utf8"); } catch { /* ยังไม่มีไฟล์ */ }
    chk("SN-1.4", "ของกลางไม่ import อะไรเลย (ใช้ได้ทุกชั้น)", src.length > 0 && !/^\s*import\b|\bimport\(|\brequire\(|\bfrom\s+"/m.test(src));
  });

  // ═══ ร้าน · คน · ระบบ ═══
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { aiMemberActor, aiApiKeyActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const { toolRegistry } = (await import("@/lib/ai/tools" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { newConversationId } = (await import("@/lib/ai/conversation-owner" as string)) as Any;
  const T = (await P.tenant.create({ data: { name: `ร้านชื่อคน ${rand}`, slug: TAG } })).id as string; TENANTS.push(T);
  const mkUser = async (email: string, name: string | null, role: string) => {
    const u = await P.user.create({ data: { email, name } }); USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions: {}, unitAccess: ["*"], acceptedAt: new Date(Date.now() - 60_000) } });
    return u.id as string;
  };
  const BOSS = await mkUser(`${TAG}@qc.invalid`, `เจ้าของ ${rand}`, "OWNER");
  const uid = {} as Record<Who, string>;
  for (const k of WHO) uid[k] = await mkUser(mailOf(k), PEOPLE[k], "MANAGER");
  const TWIN = await mkUser(`${TAG}-t@qc.invalid`, `${NAMED} สอง`, "MANAGER");
  const [KB, CHAT, MEET] = [(await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string, (await createSystem(T, "CHAT", `แชท ${rand}`)).id as string, (await createSystem(T, "MEETING", `ทีม ${rand}`)).id as string];
  const board = await P.kanbanBoard.create({ data: { tenantId: T, systemId: KB, name: `บอร์ด ${rand}`, visibility: "TENANT" } });
  const col = await P.kanbanColumn.create({ data: { tenantId: T, systemId: KB, boardId: board.id, name: "ต้องทำ", sortOrder: 0, position: "a0" } });
  const { createCard } = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const card = {} as Record<Who, string>;
  for (const k of WHO) {
    const c = await createCard({ tenantId: T, systemId: KB, columnId: col.id, title: `งานของ${k} ${rand}`, createdById: BOSS });
    await P.kanbanCard.update({ where: { id: c.id }, data: { assigneeUserId: uid[k] } });
    card[k] = c.id as string;
  }
  const owner = aiMemberActor(T, BOSS, { role: "OWNER", unitAccess: ["*"], permissions: {} });
  const outside = aiApiKeyActor({ tenantId: T, keyId: `k-${rand}`, scopes: [], systemId: null });
  const conv = await P.aiConversation.create({ data: { id: newConversationId({ tenantId: T, actor: owner }), tenantId: T, title: "ข้อสอบ" } });
  const tools = new Map((toolRegistry() as Any[]).map((t) => [t.def.name as string, t]));
  /** ผลดิบของเครื่องมือ (ก่อนตัวปิดบังรวม) */
  const raw = async (name: string, args: Any, actor: Any = owner) => { const s = (await tools.get(name)!.execute({ tenantId: T, actor, ...(actor === owner ? { conversationId: conv.id } : {}) }, args)) as string; return { s, d: JSON.parse(s) as Any }; };

  // ════════════════════════════ 2 kanban_my_tasks ════════════════════════════
  await section("2", async () => {
    const my = (assignee: string, actor: Any = outside) => raw("kanban_my_tasks", { assignee }, actor);
    const full = {} as Record<Who, Any>;
    for (const k of WHO) full[k] = await my(mailOf(k));
    chk("SN-2.1", "อีเมลตรงทั้งตัว = เจอคนนั้นและงานของเขา", WHO.every((k) => JSON.stringify(full[k].d.งานของฉัน ?? "").includes(`งานของ${k} ${rand}`)), WHO.map((k) => full[k].s.slice(0, 160)));
    chk("SN-2.2", "ชื่อผู้รับงาน: ไม่มีชื่อ/ชื่อว่าง/ชื่อเป็นอีเมล = \"ผู้ใช้\" · มีชื่อ = ชื่อเดิม", WHO.every((k) => full[k].d.ผู้รับงาน === (k === "named" ? NAMED : NAMELESS) && leaks(full[k].s).length === 0), WHO.map((k) => full[k].d.ผู้รับงาน));
    chk("SN-2.3", "อีเมลตัวพิมพ์ต่าง = เจอ", (await my(mailOf("nn").toUpperCase())).d.ผู้รับงาน === NAMELESS);
    // ไล่เดาอีเมล: ทุกท่อนที่ไม่ใช่อีเมลทั้งตัว + ตัวอักษรพิเศษของ LIKE — คำตอบต้องเหมือนคนที่ไม่มีอยู่จริง
    const parts = WHO.flatMap((k) => [`zq${k}`, `zq${k}${rand}`, `zq${k}${rand}@`, mailOf(k).slice(0, -1), mailOf(k).slice(1), mailOf(k).replace("zq", "z_"), mailOf(k).replace("zq", "%")]).concat(DOMAIN, `@${DOMAIN}`, "@", "%", "%@%", ".invalid");
    const found: Any[] = []; for (const p of parts) { const r = await my(p); if (typeof r.d.error !== "string" || !r.d.error.startsWith("ไม่พบพนักงาน")) found.push({ p, s: r.s.slice(0, 120) }); }
    chk("SN-2.4", `อีเมลบางส่วน/ตัวอักษรพิเศษ ${parts.length} แบบ = ไม่เจอใคร (รวมคนที่ตั้งชื่อเป็นอีเมล)`, found.length === 0, found);
    const one = await my(`หญิง ${rand} ส`), many = await my(`หญิง ${rand}`);
    chk("SN-2.5", "ตัวคุมบวก: ค้นด้วยชื่อบางส่วนยังเจอคนเดียว", one.d.ผู้รับงาน === `${NAMED} สอง`, one.s);
    const opts = (many.d.ตัวเลือก ?? []) as Any[];
    chk("SN-2.6", "หลายคน: บอกชื่อครบ + รหัสของแต่ละคน", typeof many.d.error === "string" && opts.length === 2 && [NAMED, `${NAMED} สอง`].every((n) => opts.some((o) => o.ชื่อ === n)) && opts.every((o) => [uid.named, TWIN].includes(o.userId)), many.s);
    // สองคนที่ชื่อมีรูปอีเมลและตรงกันทั้งตัว + อีเมลจริงของคนที่สาม ⇒ หลายคนที่แสดงเป็น "ผู้ใช้" เหมือนกัน
    await P.user.update({ where: { id: uid.blank }, data: { name: PEOPLE.mail } });
    const same = await my(PEOPLE.mail);
    const so = (same.d.ตัวเลือก ?? []) as Any[];
    const picked: string[] = []; for (const o of so) picked.push((await my(o.userId)).s);
    await P.user.update({ where: { id: uid.blank }, data: { name: PEOPLE.blank } });
    chk("SN-2.7", "หลายคนที่ไม่มีชื่อ: ไม่มีอีเมลในข้อความ · แยกคนได้ด้วยรหัส และส่งรหัสกลับมาแล้วได้คนนั้นจริง", leaks(same.s).length === 0 && so.length === 2 && so.every((o) => o.ชื่อ === NAMELESS) && ["mail", "blank"].every((k) => picked.some((s) => s.includes(`งานของ${k} ${rand}`))) && picked.every((s) => leaks(s).length === 0), { s: same.s, picked });
    // op ตัวเดียวกันผ่านตัวรันของบอร์ดงาน (อะแดปเตอร์ my-tasks)
    const { runKanbanTool } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
    // คนในร้านอ่านได้เฉพาะงานของตัวเองที่นี่ ⇒ ผู้ถาม = คนที่ถูกค้น
    const op = async (userId: string, assignee: string) => (await runKanbanTool(T, "kanban_my_tasks", { assignee }, { systemId: KB, viewer: { userId, membership: { role: "MANAGER", unitAccess: ["*"], permissions: {} } } })) as Any;
    const [a, b, c] = [await op(uid.nn, `zqnn${rand}`), await op(uid.nn, mailOf("nn")), await op(TWIN, `หญิง ${rand} ส`)];
    chk("SN-2.8", "ตัวรันของบอร์ดงานใช้ตัวค้นเดียวกัน: อีเมลบางส่วน = ไม่พบ · เต็ม/ชื่อบางส่วน = อ่านได้", a.mode === "error" && String(a.error).includes("ไม่พบพนักงาน") && b.mode === "read" && c.mode === "read" && leaks([b, c]).length === 0, [a, b.mode, b.error, c.mode, c.error, leaks([b, c])]);

    // ทางจริง: REST คีย์ API + MCP
    const key = await ak.createApiKey({ tenantId: T, actorUserId: BOSS }, `${TAG} คีย์`, { scopes: ["kanban.board.read"], systemId: KB }); KEY_IDS.push(key.id);
    await P.apiKey.update({ where: { id: key.id }, data: { mcpEnabledAt: new Date() } });
    const rest = (await import("@/app/api/v1/ai/tools/[name]/route" as string)) as Any;
    const mcp = (await import("@/app/api/v1/mcp/route" as string)) as Any;
    const auth = { authorization: `Bearer ${key.rawKey}`, "content-type": "application/json", accept: "application/json, text/event-stream" };
    const viaRest = async (args: Any) => { const r = (await rest.POST(new Request("http://x/api/v1/ai/tools/kanban_my_tasks", { method: "POST", headers: auth, body: JSON.stringify({ args }) }), { params: Promise.resolve({ name: "kanban_my_tasks" }) })) as Response; return `${r.status} ${await r.text()}`; };
    const viaMcp = async (args: Any) => { const r = (await mcp.POST(new Request("http://localhost/api/v1/mcp", { method: "POST", headers: auth, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "kanban_my_tasks", arguments: args } }) }))) as Response; return `${r.status} ${await r.text()}`; };
    for (const [id, name, run] of [["SN-2.9", "REST คีย์ API", viaRest], ["SN-2.10", "MCP", viaMcp]] as const) {
      const o = [await run({ assignee: mailOf("nn") }), await run({ assignee: mailOf("mail") }), await run({ assignee: mailOf("named") }), await run({ assignee: `zqnn${rand}` })];
      const noEcho = o.slice(0, 3).every((s) => leaks(s).length === 0);
      chk(id, `${name}: ไม่มีส่วนใดของอีเมล (รวมรูปปิดบัง) · คนมีชื่อเห็นชื่อ · อีเมลบางส่วนไม่เจอ`, o.every((s) => s.startsWith("200")) && noEcho && o[0]!.includes(NAMELESS) && o[2]!.includes(NAMED) && o[3]!.includes("ไม่พบพนักงาน"), o.map((s) => s.slice(0, 260)));
    }
  });

  // ════════════════════════════ 3 การ์ดยืนยันของ AI ════════════════════════════
  await section("3", async () => {
    const { idNamesOf } = (await import("@/lib/api/payload-detail" as string)) as Any;
    const { toPlanSteps } = (await import("@/lib/ai/pending-view" as string)) as Any;
    const names = await idNamesOf(T, { userIds: WHO.map((k) => uid[k]) });
    chk("SN-3.1", "ชื่อของรหัสพนักงาน: ไม่มีชื่อ/ชื่อเป็นอีเมล = \"ผู้ใช้\" · มีชื่อ = ชื่อเดิม", WHO.every((k) => names.get(uid[k]) === (k === "named" ? NAMED : NAMELESS)), WHO.map((k) => names.get(uid[k])));
    const steps = await toPlanSteps(T, WHO.map((k) => ({ kind: "kanban.cards.assignees.set", summary: "มอบหมาย", payload: { opId: "cards.assignees.set", systemId: KB, params: { id: card[k] }, input: { userIds: [uid[k]] } } })));
    chk("SN-3.2", "การ์ดแผนที่คนกดยืนยันอ่าน: ไม่มีอีเมล · คนมีชื่อเห็นชื่อ", leaks(steps).length === 0 && JSON.stringify(steps[3]).includes(NAMED) && JSON.stringify(steps[0]).includes(NAMELESS), steps);
  });

  // ════════════════════════════ 4 แชทลูกค้า · แชททีม (รายชื่อมาจาก listStaff ที่ใช้อีเมลแทนชื่อ) ════════════════════════════
  await section("4", async () => {
    const cid = {} as Record<Who, string>;
    for (const k of WHO) {
      const ct = await P.chatContact.create({ data: { tenantId: T, systemId: CHAT, channel: "WEBCHAT", externalUserId: `e-${k}-${rand}`, displayName: `ลูกค้า${k}` } });
      const cv = await P.chatConversation.create({ data: { tenantId: T, systemId: CHAT, channel: "WEBCHAT", contactId: ct.id, lastMessageAt: new Date(), assigneeUserId: uid[k] } });
      await P.chatMessage.create({ data: { tenantId: T, systemId: CHAT, conversationId: cv.id, direction: "OUT", type: "TEXT", body: "สวัสดี", senderUserId: uid[k] } });
      cid[k] = cv.id as string;
    }
    const list = await raw("chat_list_conversations", {}, outside);
    const who = Object.fromEntries((list.d.ห้องแชท as Any[]).map((r) => [r.conversationId, r.ผู้ดูแล]));
    chk("SN-4.1", "รายการห้องแชท: ผู้ดูแล", leaks(list.s).length === 0 && WHO.every((k) => who[cid[k]] === (k === "named" ? NAMED : NAMELESS)), who);
    const th = {} as Record<Who, Any>; for (const k of WHO) th[k] = await raw("chat_get_thread", { conversationId: cid[k] }, outside);
    chk("SN-4.2", "อ่านห้องแชท: ผู้ดูแล + ผู้ส่งแต่ละข้อความ", WHO.every((k) => leaks(th[k].s).length === 0 && th[k].d.ผู้ดูแล === (k === "named" ? NAMED : NAMELESS) && th[k].d.ข้อความ[0].จาก === (k === "named" ? NAMED : NAMELESS)), WHO.map((k) => [th[k].d.ผู้ดูแล, th[k].d.ข้อความ?.[0]?.จาก]));
    const last = () => P.aiProposal.findFirst({ where: { tenantId: T }, orderBy: { createdAt: "desc" } });
    const seen: Any[] = [];
    for (const [from, to] of [["nn", "mail"], ["mail", "named"], ["named", "nn"]] as [Who, Who][]) { const o = await raw("chat_assign_conversation", { conversationId: cid[from], assignee: uid[to] }); const row = await last(); seen.push({ from, to, ok: !!o.d.proposalId, back: leaks(o.s), card: leaks([row.summary, row.payload]), s: row.summary as string }); }
    chk("SN-4.3", "ข้อเสนอเปลี่ยนผู้ดูแลห้อง: คำตอบ · การ์ด · ข้อมูลที่เก็บ ไม่มีอีเมล · คนมีชื่อเห็นชื่อ", seen.every((x) => x.ok && x.back.length === 0 && x.card.length === 0) && seen[1].s.includes(NAMED) && seen[2].s.includes(NAMED), seen);
    const exact = await raw("chat_assign_conversation", { conversationId: cid.nn, assignee: NAMED }), generic = await raw("chat_assign_conversation", { conversationId: cid.named, assignee: NAMELESS });
    chk("SN-4.4", "ตัวคุมบวก: มอบหมายด้วยชื่อเต็มยังได้ · คำว่า \"ผู้ใช้\" ไม่ใช่ชื่อของใคร", !!exact.d.proposalId && !generic.d.proposalId && typeof generic.d.error === "string", [exact.s, generic.s]);

    const ch = await P.meetingChannel.create({ data: { tenantId: T, systemId: MEET, name: `ห้อง${rand}`, kind: "PRIVATE", createdByUserId: BOSS } });
    for (const u of [BOSS, uid.nn, uid.mail, uid.named]) await P.meetingChannelMember.create({ data: { tenantId: T, systemId: MEET, channelId: ch.id, userId: u, isAdmin: u === BOSS } });
    for (const k of ["nn", "mail", "named"] as Who[]) await P.meetingMessage.create({ data: { tenantId: T, systemId: MEET, channelId: ch.id, authorUserId: uid[k], body: "งาน" } });
    const [mem, msg] = [await raw("meeting_channel_members", { channelId: ch.id }), await raw("meeting_channel_messages", { channelId: ch.id })];
    chk("SN-4.5", "แชททีม: รายชื่อห้อง + ผู้เขียน", [mem, msg].every((r) => leaks(r.s).length === 0 && r.s.includes(NAMED) && r.s.includes(NAMELESS)), [mem.s, msg.s]);
    const inv = await raw("meeting_invite_member", { channelId: ch.id, member: uid.blank }), row = await last(), again = await raw("meeting_invite_member", { channelId: ch.id, member: uid.mail });
    chk("SN-4.6", "เชิญเข้าห้องทีม: ข้อเสนอและคำตอบ \"อยู่ในห้องแล้ว\" ไม่มีอีเมล", !!inv.d.proposalId && leaks([inv.s, row.summary, row.payload]).length === 0 && typeof again.d.error === "string" && leaks(again.s).length === 0, [inv.s, row.summary, again.s]);
  });

  // ════════════════════════════ 5 ประตูแอป: สวิตช์ทำทันที · บันทึกสิ่งที่ AI ทำ ════════════════════════════
  await section("5", async () => {
    const { immediateView } = (await import("@/lib/ai/secretary/immediate" as string)) as Any;
    const { listAtOnce } = (await import("@/lib/ai/immediate-log" as string)) as Any;
    await P.aiSystemAccess.create({ data: { tenantId: T, module: "kanban", level: "AUTO", setById: BOSS } });
    const by = {} as Record<Who, string | null>;
    for (const k of WHO) { await P.aiSystemAccess.updateMany({ where: { tenantId: T, module: "kanban" }, data: { setById: uid[k] } }); by[k] = ((await immediateView(T)) as Any[]).find((r) => r.module === "kanban")?.setBy ?? null; }
    chk("SN-5.1", "จอสวิตช์ทำทันที: คนที่เปิดไว้ — ชื่อเป็นอีเมล = คำแทนเดิมของจอ · มีชื่อ = ชื่อ", by.named === NAMED && (["nn", "blank", "mail"] as Who[]).every((k) => by[k] === "เจ้าของร้าน"), by);
    const pid = {} as Record<Who, string>;
    for (const k of WHO) {
      const g = await P.mcpOAuthGrant.create({ data: { tenantId: T, userId: uid[k], clientId: `lkc_${TAG}`, clientName: "QC", redirectHost: "127.0.0.1", scope: "leka:read", resource: "x" } });
      pid[k] = (await P.aiProposal.create({ data: { tenantId: T, conversationId: `x-${k}`, kind: "kanban.cards.create", summary: "ใบ", payload: {}, status: "EXECUTED", resultNote: "ทำแล้ว", autoGrantId: g.id, executedAt: new Date(), expiresAt: new Date(Date.now() + 86_400_000) } })).id;
      await P.aiActionLog.create({ data: { tenantId: T, userId: uid[k], module: "kanban", kind: "kanban.cards.create", summary: "ใบ", payload: {}, proposalId: pid[k], undoneAt: new Date(), undoneById: uid[k] } });
    }
    const rows = (await listAtOnce({ tenantId: T, userId: BOSS }, { take: 50 })).items as Any[];
    const at = (k: Who) => rows.find((r) => r.id === pid[k]);
    chk("SN-5.2", "บันทึกสิ่งที่ AI ทำทันที: เจ้าของการเชื่อม · คนย้อน", leaks(rows).length === 0 && at("named").by.name === NAMED && at("named").undoneBy === NAMED && (["nn", "blank", "mail"] as Who[]).every((k) => at(k).by.name === "คนในร้าน" && at(k).undoneBy === "คนในร้าน"), WHO.map((k) => [at(k)?.by, at(k)?.undoneBy]));
  });

  // ════════════════════════════ 6 บันทึกปิดงานในห้องแชท (อ่านต่อได้ทาง chat_get_thread · แอป) ════════════════════════════
  await section("6", async () => {
    const { cardCompleted } = (await import("@/lib/platform/kanban-outbound" as string)) as Any;
    const ct = await P.chatContact.create({ data: { tenantId: T, systemId: CHAT, channel: "WEBCHAT", externalUserId: `e-out-${rand}`, displayName: "ลูกค้าปิดงาน" } });
    const cv = await P.chatConversation.create({ data: { tenantId: T, systemId: CHAT, channel: "WEBCHAT", contactId: ct.id, lastMessageAt: new Date() } });
    const notes = {} as Record<string, string>;
    for (const [k, actorUserId] of [...WHO.map((k) => [k, uid[k]] as const), ["auto", null] as const]) {
      const id = card[k === "auto" ? "nn" : (k as Who)];
      if (k !== "auto") await P.kanbanCardLink.create({ data: { tenantId: T, systemId: KB, cardId: id, linkType: "CHAT_CONVERSATION", linkId: cv.id } });
      await cardCompleted({ id: `e${k}`, tenantId: T, type: "kanban.card.completed", payload: { cardId: id, completedAt: `2030-01-01T00:00:0${notes ? Object.keys(notes).length : 0}.000Z`, actorUserId }, systemId: KB, unitId: null });
      notes[k] = ((await P.chatMessage.findFirst({ where: { tenantId: T, conversationId: cv.id }, orderBy: { createdAt: "desc" } }))?.body ?? "") as string;
    }
    chk("SN-6.1", "ปิดแล้วโดย: ไม่มีชื่อ/ชื่อเป็นอีเมล = \"ผู้ใช้\" · มีชื่อ = ชื่อ · ไม่มีคนกด = ระบบอัตโนมัติ", leaks(notes).length === 0 && notes.named!.includes(`ปิดแล้วโดย ${NAMED}`) && (["nn", "blank", "mail"]).every((k) => notes[k]!.includes(`ปิดแล้วโดย ${NAMELESS} `)) && notes.auto!.includes("ระบบอัตโนมัติ"), notes);
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 3000)); // งานหลังตอบ (แจ้งเตือน) รันแบบไม่รอ
  for (const k of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) {
      for (const id of TENANTS) for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("SN-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ชื่อพนักงาน =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
