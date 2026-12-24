// ถ่ายภาพ + ตรวจ DOM จริงของใบงาน H2 (ซ่อน AI ของเราเองบนเว็บ + หน้า "รออนุมัติ") — 390 และ 1280 · สวิตช์ปิด/เปิด
//   เซิร์ฟเวอร์ต้องรันอยู่แล้ว (production build บน .env.qc) ด้วยค่าสวิตช์ที่ตรงกับอาร์กิวเมนต์ — ใช้ scripts/visual-hide-own-ai.sh ครอบ
//   รัน: QC_BASE=http://127.0.0.1:3291 pnpm exec tsx scripts/visual-hide-own-ai.mts off|on [ชื่อหน้า…]
//   สร้างร้านของตัวเอง ลบเมื่อจบ · ข้อเสนอมาจากการยิง /api/v1/mcp จริง (คีย์ + OAuth) · ภาพ → ledger/hide-ai/shots/<หน้า>-<กว้าง>-<off|on>.png
import { mkdirSync } from "node:fs";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const { loadQcEnv } = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
loadQcEnv();
const MODE = process.argv[2] === "on" ? "on" : "off";
const ONLY = process.argv.slice(3);
const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3291";
const OUT = "ledger/hide-ai/shots";
mkdirSync(OUT, { recursive: true });
const { prisma } = await import("@/lib/core/db");
const { sha256 } = await import("@/lib/core/hash");
const P = prisma as Any;
const imp = async (p: string): Promise<Any> => import(p as string);
const TAG = `qc-hidevis-${Date.now().toString(36)}`;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => { cks.push({ id, ok: !!ok }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ${JSON.stringify(act)?.slice(0, 500)}`}`); };
const tenants: string[] = [], users: string[] = [], shots: string[] = [], notShot: string[] = [];
const purgeTenant = async (tenantId: string) => {
  const rows: { table_name: string }[] = await prisma.$queryRaw`SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name);
  for (let pass = 0; pass < 12 && pending.length > 0; pass++) {
    const still: string[] = [];
    for (const t of pending) { try { await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tenantId); } catch { still.push(t); } }
    if (still.length === pending.length) break;
    pending = still;
  }
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
};
let browser: Any = null;
try {
  // ── ร้าน ──
  const t = await P.tenant.create({ data: { name: "ร้านทดสอบซ่อน AI", slug: TAG, status: "ACTIVE" } });
  tenants.push(t.id);
  const tid = t.id as string;
  const sys: Record<string, string> = {};
  for (const [ty, name] of [["ACCOUNT", "บัญชี"], ["POS", "ขายหน้าร้าน"], ["MEMBER", "สมาชิก"], ["CRM", "ลูกค้าและดีล"], ["KANBAN", "บอร์ดงาน"], ["CHAT", "แชทลูกค้า"], ["INVENTORY", "คลังสินค้า"]])
    sys[ty!] = (await P.appSystem.create({ data: { tenantId: tid, type: ty, name, ...(ty === "CRM" ? { settings: { crm: { uiVersion: 2, bridgesEnabled: true, ai: { callTranscribe: true, chatSummary: true } } } } : {}) } })).id;
  const mkUser = async (label: string, role: string, permissions: Any = {}) => {
    const u = await P.user.create({ data: { email: `${TAG}-${label}@qc.invalid`, name: label === "owner" ? "มานี เจ้าของร้าน" : "ปิติ พนักงาน" } });
    users.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: tid, role, unitAccess: ["*"], permissions, acceptedAt: new Date() } });
    const token = `hv${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    const ttl = new Date(Date.now() + 2 * 3600_000);
    await P.session.create({ data: { userId: u.id, tokenHash: sha256(token), userAgent: "qc-visual-hide-ai", idleExpiresAt: ttl, expiresAt: ttl } });
    return { id: u.id as string, token };
  };
  const owner = await mkUser("owner", "OWNER");
  const staff = await mkUser("staff", "STAFF", { "ai.chat.send": true, "kb.*": true });
  const manager = await mkUser("manager", "MANAGER");
  const nu = await P.user.create({ data: { email: `${TAG}-new@qc.invalid`, name: "คนใหม่" } });
  users.push(nu.id);
  const nuToken = `hv${Math.random().toString(36).slice(2)}n`;
  await P.session.create({ data: { userId: nu.id, tokenHash: sha256(nuToken), userAgent: "qc-visual-hide-ai", idleExpiresAt: new Date(Date.now() + 7200_000), expiresAt: new Date(Date.now() + 7200_000) } });
  await P.aiCreditWallet.create({ data: { tenantId: tid, balanceMicro: 5_000_000, grantedAt: new Date() } });
  const soft = async (label: string, f: () => Promise<Any>): Promise<Any> => { try { return await f(); } catch (e) { console.log(`  ⚠️ เตรียมข้อมูล ${label} ไม่สำเร็จ: ${String(e instanceof Error ? e.message : e).replace(/\s+/g, " ").slice(-260)}`); return null; } };
  // หน่วย
  const mkUnit = (type: string, name: string) => P.businessUnit.create({ data: { tenantId: tid, type, name, slug: `${TAG}-${type.toLowerCase()}`, status: "ACTIVE" } });
  const [UD, UH, US] = [await mkUnit("DORM", "หอพักสุขใจ"), await mkUnit("HOTEL", "โรงแรมริมน้ำ"), await mkUnit("SHOP", "สาขาหลัก")];
  await soft("ผูก POS กับสาขา", () => P.appSystemUnit.create({ data: { tenantId: tid, systemId: sys.POS, unitId: US.id, type: "POS" } }));
  const SET: Any = await imp("@/lib/core/settings");
  for (const [k, u] of [["rooms.meter.aiRead", UD.id], ["rooms.hotel.guest.aiIdReader", UH.id]]) await soft(k!, async () => { const r = await SET.setSettings({ userId: owner.id, role: "OWNER", unitAccess: ["*"], permissions: {} }, { tenantId: tid }, [{ key: k, scope: "UNIT", scopeId: u, value: true }]); if (!r?.ok) throw new Error(JSON.stringify(r)); });
  // หอ
  await soft("หอ", async () => {
    const rt = await P.hotelRoomType.create({ data: { tenantId: tid, unitId: UD.id, name: "ห้องพัดลม", rentMode: "MONTHLY", monthlyRateSatang: 350000 } });
    for (const n of ["101", "102"]) {
      const r = await P.hotelRoom.create({ data: { tenantId: tid, unitId: UD.id, roomTypeId: rt.id, number: n, floor: "1", floorNo: 1 } });
      for (const kind of ["ELEC", "WATER"]) await P.dormMeter.create({ data: { tenantId: tid, unitId: UD.id, roomId: r.id, kind, role: "ROOM", startReading: 900, digits: 5 } });
    }
  });
  // โรงแรม
  const day = (n: number) => new Date(new Date(Date.now() + 7 * 3600_000 + n * 86400_000).toISOString().slice(0, 10));
  const resv = await soft("โรงแรม", async () => {
    const rt = await P.hotelRoomType.create({ data: { tenantId: tid, unitId: UH.id, name: "ดีลักซ์", baseRateSatang: 150000 } });
    const r = await P.hotelRoom.create({ data: { tenantId: tid, unitId: UH.id, roomTypeId: rt.id, number: "201", floor: "2", floorNo: 2 } });
    return P.hotelReservation.create({ data: { tenantId: tid, unitId: UH.id, code: "HR-0001", status: "CONFIRMED", guestName: "คุณสมหญิง", roomTypeId: rt.id, roomId: r.id, checkInDate: day(0), checkOutDate: day(1), nights: 1, ratePerNightSatang: 150000, totalSatang: 150000 } });
  });
  // CRM
  const crm = await soft("CRM", async () => {
    const pipe = await P.crmPipeline.create({ data: { tenantId: tid, systemId: sys.CRM, name: "ขาย", isDefault: true, stages: { create: [{ tenantId: tid, systemId: sys.CRM, name: "เจรจา", kind: "OPEN", probability: 50 }] } }, include: { stages: true } });
    const party = await P.party.create({ data: { tenantId: tid, name: "คุณวิชัย", kind: "PERSON" } });
    const contact = await P.crmContact.create({ data: { tenantId: tid, systemId: sys.CRM, name: "คุณวิชัย", firstName: "วิชัย", partyId: party.id, ownerUserId: owner.id } });
    const deal = await P.crmDeal.create({ data: { tenantId: tid, systemId: sys.CRM, pipelineId: pipe.id, stageId: pipe.stages[0].id, contactId: contact.id, title: "แพ็กเกจกรุ๊ป 20 คน", valueSatang: 12_000_000, kind: "OPEN", ownerUserId: owner.id, collaboratorUserIds: [] } });
    return { contact, deal };
  });
  // บอร์ดงาน
  const kan = await soft("บอร์ดงาน", async () => {
    const b = await P.kanbanBoard.create({ data: { tenantId: tid, systemId: sys.KANBAN, name: "งานสัปดาห์นี้" } });
    const c = await P.kanbanColumn.create({ data: { tenantId: tid, systemId: sys.KANBAN, boardId: b.id, name: "กำลังทำ" } });
    const k = await P.kanbanCard.create({ data: { tenantId: tid, systemId: sys.KANBAN, boardId: b.id, columnId: c.id, title: "เตรียมของออกบูธ", sortOrder: 1 } });
    await P.appSystem.update({ where: { id: sys.KANBAN }, data: { settings: { integrations: { openTaskFromChat: { enabled: true, boardId: b.id, columnId: c.id } } } } });
    return { b, k };
  });
  // สมาชิก + รีวิว
  const cust = await soft("สมาชิก", () => P.customer.create({ data: { tenantId: tid, memberSystemId: sys.MEMBER, name: "คุณสมศรี", phone: "0812345678" } }));
  if (cust) for (const [rating, body] of [[5, "พนักงานใส่ใจมาก"], [3, "รอนานไปหน่อย"]] as const) await soft("รีวิว", () => P.memberReview.create({ data: { tenantId: tid, systemId: sys.MEMBER, customerId: cust.id, rating, body, status: "NEW", submittedAt: new Date() } }));
  // แชท
  const conv = await soft("แชท", async () => {
    const conn = await P.chatChannelConnection.create({ data: { tenantId: tid, systemId: sys.CHAT, type: "WEBCHAT", displayName: "หน้าเว็บร้าน", externalAccountId: `web-${TAG}`, credentials: {} } });
    await P.chatSetting.create({ data: { tenantId: tid, systemId: sys.CHAT, translateEnabled: true, aiSuggestEnabled: true } });
    const ct = await P.chatContact.create({ data: { tenantId: tid, systemId: sys.CHAT, channel: "WEBCHAT", channelConnectionId: conn.id, externalUserId: `${TAG}-c`, displayName: "คุณนภา" } });
    const cv = await P.chatConversation.create({ data: { tenantId: tid, systemId: sys.CHAT, channelConnectionId: conn.id, contactId: ct.id, channel: "WEBCHAT", lastMessageAt: new Date() } });
    await P.chatMessage.create({ data: { tenantId: tid, systemId: sys.CHAT, conversationId: cv.id, direction: "IN", type: "TEXT", body: "Do you open on Sunday?" } });
    await P.chatMessage.create({ data: { tenantId: tid, systemId: sys.CHAT, conversationId: cv.id, direction: "OUT", type: "TEXT", body: "เปิดค่ะ 10 โมงถึง 2 ทุ่ม", senderUserId: owner.id } });
    return cv;
  });
  // บัญชี: ไฟล์ในกล่องขาเข้า 2 ใบ (ยังไม่อ่าน · อ่านไว้แล้ว)
  for (const [name, extra] of [["บิลค่าไฟ.png", {}], ["ใบเสร็จร้านวัสดุ.png", { aiStatus: "DONE", aiExtract: { vendorName: "ร้านวัสดุดี", totalSatang: 53500, vatSatang: 3500, issueDate: "2026-12-20", invoiceNo: "A-12", confidence: 0.9, notes: "" } }]] as const)
    await soft("กล่องขาเข้า", () => P.accountAttachment.create({ data: { tenantId: tid, systemId: sys.ACCOUNT, fileName: name, fileUrl: `${BASE}/icon-192.png`, mimeType: "image/png", sizeBytes: 1000, status: "UNLINKED", source: "UPLOAD", ...extra } }));

  // ── AI ภายนอก: คีย์ + OAuth → ยิง MCP จริงของเซิร์ฟเวอร์ ──
  const item = await P.invItem.create({ data: { tenantId: tid, systemId: sys.INVENTORY, sku: "SNK-01", name: "แว่นดำน้ำรุ่นเก่า" } });
  const ak: Any = await imp("@/lib/api-keys/service");
  const key = await ak.createApiKey({ tenantId: tid }, "Claude ของร้าน");
  await P.apiKey.update({ where: { id: key.id }, data: { mcpEnabledAt: new Date() } });
  const ocfg: Any = await imp("@/lib/oauth/config");
  const otok: Any = await imp("@/lib/oauth/tokens");
  const mkGrant = async (u: string, clientName: string) => {
    const g = await P.mcpOAuthGrant.create({ data: { tenantId: tid, userId: u, clientId: `${TAG}-${clientName}`, clientName, redirectHost: "qc.invalid", scope: "leka:read leka:propose", resource: ocfg.mcpResource(ocfg.oauthOrigin().origin) } });
    return (await otok.issueTokens(prisma, { grantId: g.id, tenantId: tid, clientId: g.clientId, scope: g.scope, resource: g.resource, grantCreatedAt: g.createdAt })).access_token as string;
  };
  let rid = 0;
  const tool = async (bearer: string, name: string, args: Any) => {
    const r = await fetch(`${BASE}/api/v1/mcp`, { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method: "tools/call", params: { name, arguments: args } }) });
    const j: Any = await r.json().catch(() => null);
    const id = j?.result?.structuredContent?.proposalId as string | undefined;
    if (!id) throw new Error(`MCP ${name}: ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
    return id;
  };
  const gOwner = await mkGrant(owner.id, "ChatGPT ของมานี");
  const gStaff = await mkGrant(staff.id, "Claude ของปิติ");

  const pptr = await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string);
  browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=/tmp/chr-hideai-${process.pid}`] });
  const host = new URL(BASE).hostname;
  const VP = { 390: [390, 844], 1280: [1280, 900] } as const;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const open = async (w: 390 | 1280, path: string, token = owner.token, o: { tenant?: string; lang?: "en" } = {}) => {
    const page = await browser.newPage();
    await page.setViewport({ width: VP[w][0], height: VP[w][1], deviceScaleFactor: w === 390 ? 2 : 1, isMobile: w === 390, hasTouch: w === 390 });
    await page.setCookie({ name: "shark_session", value: token, domain: host, path: "/" }, { name: "shark_tenant", value: o.tenant ?? tid, domain: host, path: "/" }, { name: "LOCALE", value: o.lang ?? "th", domain: host, path: "/" });
    page.errs = [] as string[];
    page.on("pageerror", (e: Error) => page.errs.push(e.message.slice(0, 160)));
    const resp = await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2", timeout: 60_000 }).catch(() => null);
    page.httpStatus = resp?.status() ?? 0;
    await sleep(900);
    return page;
  };
  // คำที่ต้องไม่อยู่บนจอเมื่อปิด ("AI ภายนอก"/"ผู้ช่วย AI ภายนอก" = ของลูกค้าเอง ใช้ได้)
  const FORBID = /ผู้ช่วย AI(?! ภายนอก)|เลขา AI|เครดิต AI|เลขาเสนอ|ให้เลขา|เลขาช่วย|งานวันนี้ของเลขา|วงเงินของเลขา|AI แนะนำ|AI ร่าง|AI ช่วย|AI สรุป|ให้ AI(?! ภายนอก)|ด้วย AI|แปลก่อนส่ง|แปลอัตโนมัติ|ถอดเสียง|คำแนะนำจาก AI/;
  const snap = async (page: Any, name: string, w: number, opt: { full?: boolean; bait?: RegExp | null; external?: boolean } = {}) => {
    const file = `${OUT}/${name}-${w}-${MODE}.png`;
    await page.screenshot({ path: file, fullPage: opt.full !== false });
    shots.push(file);
    const text: string = await page.evaluate(() => document.body.innerText + " " + [...document.querySelectorAll("[title],[aria-label],[placeholder]")].filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => `${e.getAttribute("title") ?? ""} ${e.getAttribute("aria-label") ?? ""} ${e.getAttribute("placeholder") ?? ""}`).join(" "));
    const over: number = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const hit = MODE === "off" && !opt.external ? text.match(FORBID)?.[0] : null;
    const bait = opt.bait === undefined || opt.bait === null || MODE === "off" ? true : opt.bait.test(text);
    chk(`${name}-${w}`, `${name} [${w}] HTTP ${page.httpStatus} · ไม่มี error · ${MODE === "off" ? "ไม่มีคำ AI ของเรา" : "จุด AI กลับมา"}${w === 390 ? ` · ล้นจอ ${over}px` : ""}`, page.httpStatus === 200 && page.errs.length === 0 && !hit && bait && !/ไม่พบหน้านี้|could not be found|couldn't load/.test(text), { status: page.httpStatus, errs: page.errs, hit, bait, url: page.url() });
    return text;
  };
  type Pg = { name: string; path: string; bait?: RegExp; token?: string; act?: (p: Any, w: number) => Promise<void>; full?: boolean };
  const S = (s: string) => `/app/sys/${sys[s]}`;
  const click = async (p: Any, sel: string) => { await p.waitForSelector(sel, { timeout: 8000 }); await p.click(sel); await sleep(700); };
  const pages: Pg[] = [
    { name: "kanban-card", path: `${S("KANBAN")}/kanban/b/${kan?.b.id}?card=${kan?.k.id}`, bait: /ผู้ช่วย AI/, full: false, act: async (p) => { await p.evaluate(() => document.querySelector('[data-testid="card-ai"]')?.scrollIntoView({ block: "center" })); await sleep(300); } },
    { name: "kanban-automation", path: `${S("KANBAN")}/kanban/automation?board=${kan?.b.id}` },
    { name: "crm-home", path: S("CRM"), bait: /ผู้ช่วย AI/ },
    { name: "crm-deal", path: `${S("CRM")}/crm/deals/${crm?.deal.id}`, bait: /ผู้ช่วย AI/ },
    { name: "crm-contact", path: `${S("CRM")}/crm/contacts/${crm?.contact.id}`, bait: /ผู้ช่วย AI/ },
    { name: "crm-contacts", path: `${S("CRM")}/crm/contacts`, bait: /นามบัตรด้วย AI/ },
    { name: "member-reviews", path: `${S("MEMBER")}/member/reviews`, bait: /AI สรุปรีวิว/ },
    { name: "member-360", path: `${S("MEMBER")}/member/members/${cust?.id}`, bait: /ผู้ช่วย AI/ },
    { name: "account-dashboard", path: S("ACCOUNT"), bait: /งานวันนี้ของเลขา/ },
    { name: "account-inbox", path: `${S("ACCOUNT")}/account/documents/inbox`, bait: /AI/ },
    { name: "account-periods", path: `${S("ACCOUNT")}/account/periods`, bait: /เลขาช่วยปิดเดือน/ },
    { name: "account-month-close", path: `${S("ACCOUNT")}/account/month-close`, bait: /เลขา/ },
    { name: "account-permissions", path: `${S("ACCOUNT")}/account/settings/permissions?s=users` },
    { name: "pos-reports", path: `${S("POS")}/pos/reports`, bait: /ผู้ช่วย AI/ },
    { name: "pos-settings", path: `${S("POS")}/pos/settings?tab=shark`, bait: /AI/ },
    { name: "chat-room", path: `${S("CHAT")}?c=${conv?.id}`, full: false },
    { name: "chat-tools", path: `${S("CHAT")}?c=${conv?.id}`, full: false, bait: /แปลก่อนส่ง/, act: (p) => click(p, 'button[aria-label="เครื่องมือเพิ่มเติม"]') },
    { name: "chat-menu", path: `${S("CHAT")}?c=${conv?.id}`, full: false, bait: /แปลอัตโนมัติในห้องนี้/, act: (p) => click(p, 'button[aria-label="ตัวเลือกของห้องแชทนี้"],button[aria-label^="ตัวเลือกของห้องแชท"]') },
    { name: "chat-task", path: `${S("CHAT")}?c=${conv?.id}`, full: false, bait: /ผู้ช่วย AI เตรียมให้แล้ว/, act: async (p) => { await p.evaluate(() => ([...document.querySelectorAll("button")].find((b) => b.offsetParent !== null && /สร้างงาน/.test(`${b.innerText} ${b.getAttribute("aria-label") ?? ""}`)) as HTMLElement | undefined)?.click()); await p.waitForSelector('[data-testid="task-from-chat-title"]', { timeout: 9000 }); } },
    { name: "crm-call-log", path: `${S("CRM")}/crm/deals/${crm?.deal.id}`, full: false, bait: /ถอดเสียง/, act: async (p) => { await click(p, '[data-testid="crm-call-log-open"]'); await click(p, '[data-testid="crm-call-save"]'); await p.waitForSelector('[data-testid="crm-call-saved"]', { timeout: 9000 }); } },
    { name: "chat-settings", path: `${S("CHAT")}/chat/channels`, bait: /ผู้ช่วย AI และการแปลภาษา/ },
    { name: "dorm-meter", path: `/app/u/${UD.slug}/dorm/meter?roomNo=101`, bait: /อ่านเลข/ },
    { name: "hotel-checkin", path: `/app/u/${UH.slug}/hotel/reservations/${resv?.id}?tab=guests`, bait: /สแกนพาสปอร์ต/ },
    { name: "hotel-settings", path: `/app/u/${UH.slug}/hotel/settings`, bait: /ด้วย AI/ },
    { name: "staff-access", path: `/app/settings/staff/${(await P.membership.findFirst({ where: { tenantId: tid, userId: staff.id } })).id}`, bait: /ผู้ช่วย AI/ },
    { name: "kb", path: "/app/kb", bait: /ผู้ช่วย AI/ },
    { name: "onboarding", path: "/onboarding", token: nuToken },
    { name: "dna", path: "/app/dna" },
  ];
  const want = (n: string) => ONLY.length === 0 || ONLY.some((o) => n.startsWith(o));
  const shoot = async (pg: Pg) => {
    if (!want(pg.name)) return;
    for (const w of [390, 1280] as const) {
      const page = await open(w, pg.path, pg.token);
      try {
        if (pg.act) await pg.act(page, w).catch((e: Error) => console.log(`  ⚠️ ${pg.name}: ${e.message.slice(0, 160)}`));
        await snap(page, pg.name, w, { bait: pg.bait, full: pg.full });
      } catch (e) { notShot.push(`${pg.name}-${w}: ${String(e).slice(0, 160)}`); }
      await page.close();
    }
  };

  // ── หน้า "รออนุมัติ" ──
  if (want("ai-inbox")) {
    for (const w of [390, 1280] as const) { const p = await open(w, "/app/ai-inbox"); const tx = await snap(p, "ai-inbox-empty", w); chk(`ai-inbox-empty-text-${w}`, "จอว่างบอกขั้นถัดไป + ลิงก์เชื่อม AI ภายนอก", /ไม่มีรายการรออนุมัติ/.test(tx) && /เชื่อม AI ภายนอก/.test(tx)); await p.close(); }
    for (const w of [390, 1280] as const) { const p = await open(w, "/app/ai-inbox", manager.token); const tx = await snap(p, "ai-inbox-empty-manager", w); chk(`ai-inbox-empty-manager-text-${w}`, "จอว่างของผู้จัดการบอกว่าใบจากกุญแจ API ให้เจ้าของกด", /กุญแจ API ของร้าน เจ้าของร้านเป็นคนกดยืนยัน/.test(tx)); await p.close(); }
  }
  const idKb = await tool(key.rawKey, "kb_create_article", { title: "เวลาเปิดร้านช่วงปีใหม่", body: "31 ธ.ค. ปิด 18:00 น.\n1 ม.ค. หยุด 1 วัน\n2 ม.ค. เปิดปกติ 10:00–20:00 น." });
  const idApp = await tool(gOwner, "kb_create_article", { title: "นโยบายคืนสินค้า", body: "คืนได้ภายใน 7 วัน พร้อมใบเสร็จ" });
  const idDel = await tool(key.rawKey, "inventory_archive_item", { itemId: item.id });
  await tool(gStaff, "kb_create_article", { title: "วิธีรับสายลูกค้า", body: "ทักทาย แจ้งชื่อ ถามเรื่องที่ให้ช่วย" });
  if (want("settings-api")) for (const w of [390, 1280] as const) {
    const p = await open(w, "/app/settings/api");
    const href = await p.$eval('[data-testid="leka-mcp-pending-open"]', (e: Any) => { e.scrollIntoView({ block: "center" }); return e.getAttribute("href"); }).catch(() => null);
    chk(`settings-api-link-${w}`, "ปุ่มไปหน้ารออนุมัติ", href === "/app/ai-inbox", href);
    await snap(p, "settings-api-pending", w, { full: false, external: true });
    await p.close();
  }
  if (want("shell")) {
    for (const w of [390, 1280] as const) {
      const p = await open(w, "/app");
      await snap(p, "shell-home", w, { full: false });
      const orb = await p.$('[data-testid="ai-orb"]');
      chk(`shell-orb-${w}`, `ปุ่มเลขาบนแถบบน: ${MODE === "off" ? "ไม่อยู่ใน DOM" : "มี"}`, MODE === "off" ? !orb : !!orb);
      if (w === 390) await click(p, 'button[aria-label^="เมนูระบบ"]');
      const nav = await p.evaluate(() => [...document.querySelectorAll('[data-testid="nav-ai-inbox"]')].map((e) => (e as HTMLElement).innerText.replace(/\s+/g, " ").trim()));
      chk(`shell-badge-${w}`, 'เมนู "รออนุมัติ" มีตัวเลข 3 (คีย์ 2 + แอปของเจ้าของ 1 · ไม่รวมของพนักงาน)', nav.some((x: string) => /รออนุมัติจาก AI 3/.test(x)), nav);
      await p.evaluate(() => { const b = [...document.querySelectorAll('[data-qc="app-drawer"] button')].filter((x) => (x as HTMLElement).offsetParent !== null && /^ตั้งค่า/.test((x as HTMLElement).innerText)); (b[0] as HTMLElement | undefined)?.click(); });
      await sleep(400);
      await p.evaluate(() => [...document.querySelectorAll('a[href="/app/notifications"]')].find((e) => (e as HTMLElement).offsetParent !== null)?.scrollIntoView({ block: "center" }));
      const notif = await p.evaluate(() => [...document.querySelectorAll('a[href="/app/notifications"]')].map((e) => (e as HTMLElement).innerText.replace(/\s+/g, " ").trim()));
      chk(`shell-notif-${w}`, `ตัวเลขแจ้งเตือนทั่วไปที่เมนูศูนย์แจ้งเตือน: ${MODE === "off" ? "มี" : "ไม่มี (อยู่บนปุ่มเลขา)"}`, MODE === "off" ? notif.some((x: string) => /ศูนย์แจ้งเตือน \d+/.test(x)) : !notif.some((x: string) => /\d/.test(x)), notif);
      const tx = await snap(p, "shell-menu", w, { full: false });
      chk(`shell-credit-${w}`, `เมนูเครดิต: ${MODE}`, MODE === "off" ? !/เครดิต AI/.test(tx) : /เครดิต AI/.test(tx));
      if (MODE === "on" && orb && w === 1280) { await p.click('[data-testid="ai-orb"]'); await sleep(2500); const t2 = await snap(p, "shell-ai-panel", w, { full: false }); chk("shell-panel", "แผ่นแชทกลับมา + มีการ์ดข้อเสนอ", /ผู้ช่วยขอยืนยัน/.test(t2)); }
      await p.close();
    }
  }
  if (want("ai-inbox")) {
    const ps = await open(390, "/app/ai-inbox", staff.token);
    const stx = await snap(ps, "ai-inbox-staff-own", 390);
    chk("ai-inbox-staff", "พนักงานเห็นเฉพาะใบจากแอปที่ตัวเองเชื่อม ไม่เห็นใบของคีย์ร้าน", /วิธีรับสายลูกค้า/.test(stx) && !/ปีใหม่|แว่นดำน้ำ|คืนสินค้า/.test(stx), stx);
    await ps.close();
    // พนักงานถูกถอนสิทธิ์คลังความรู้ → เห็นใบแต่ไม่มีปุ่มยืนยัน
    await P.membership.updateMany({ where: { tenantId: tid, userId: staff.id }, data: { permissions: { "ai.chat.send": true } } });
    for (const w of [390, 1280] as const) {
      const p2 = await open(w, "/app/ai-inbox", staff.token);
      const tx = await snap(p2, "ai-inbox-cannot", w);
      chk(`ai-inbox-cannot-btn-${w}`, "คนที่อนุมัติไม่ได้: ไม่มีปุ่มยืนยัน มีเหตุผล", !(await p2.$('[data-testid="ai-inbox-confirm"]')) && /ยืนยันไม่ได้/.test(tx));
      await p2.close();
    }
    for (const w of [390, 1280] as const) { const p = await open(w, "/app/ai-inbox"); await snap(p, "ai-inbox-list", w); await p.close(); }
    const p = await open(390, "/app/ai-inbox");
    const btn = (id: string, b: string) => `[data-id="${id}"] [data-testid="ai-inbox-${b}"]`;
    // แตะเบิ้ล: กดสองครั้งห่างกัน 0.2 วินาทีต้องยังไม่ทำ (ปุ่มครั้งที่สองกดได้หลัง ~1 วินาที)
    await p.waitForSelector(btn(idDel, "confirm"));
    await p.evaluate((s: string) => new Promise<void>((done) => { const b = document.querySelector(s) as HTMLButtonElement; b.click(); setTimeout(() => { b.click(); done(); }, 200); }), btn(idDel, "confirm"));
    await sleep(400);
    const armed = await p.$eval(btn(idDel, "confirm"), (e: Any) => e.innerText);
    const st1 = (await P.aiProposal.findUnique({ where: { id: idDel } })).status;
    await p.evaluate((s: string) => document.querySelector(s)?.scrollIntoView({ block: "center" }), `[data-id="${idDel}"]`);
    await snap(p, "ai-inbox-danger-armed", 390, { full: false });
    chk("ai-inbox-danger-1", "ใบอันตราย: กดครั้งแรกปุ่มเปลี่ยนเป็นถามซ้ำ ยังไม่ทำ", /กดอีกครั้ง/.test(armed) && st1 === "PENDING", { armed, st1 });
    await sleep(1300);
    await p.click(btn(idDel, "confirm")); await sleep(3500);
    const it2 = await P.invItem.findUnique({ where: { id: item.id } });
    chk("ai-inbox-danger-2", "กดครั้งที่สอง = ลงมือจริง การ์ดหาย มีข้อความผล", !!it2.archivedAt && !(await p.$(`[data-id="${idDel}"]`)) && !!(await p.$('[data-testid="ai-inbox-msg"]')), it2);
    // session จริง: เปิดร้านอื่นในอีกแท็บ (คุกกี้ร้านเปลี่ยน) แล้วกดบนหน้าเดิม ⇒ บอกให้สลับร้าน การ์ดยังอยู่ ไม่มีอะไรถูกทำ
    const t2 = await P.tenant.create({ data: { name: "ร้านที่สอง", slug: `${TAG}-2`, status: "ACTIVE" } });
    tenants.push(t2.id);
    await P.membership.create({ data: { userId: owner.id, tenantId: t2.id, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
    await p.setCookie({ name: "shark_tenant", value: t2.id, domain: host, path: "/" });
    await click(p, btn(idKb, "confirm")); await sleep(2500);
    const swText = await p.evaluate(() => document.body.innerText);
    chk("ai-inbox-switch", "สลับร้านอีกแท็บแล้วกดยืนยัน: มีข้อความให้สลับกลับ · ใบคง PENDING", /สลับกลับไปร้านเดิม/.test(swText) && (await P.aiProposal.findUnique({ where: { id: idKb } })).status === "PENDING", swText.slice(0, 300));
    await p.setCookie({ name: "shark_tenant", value: tid, domain: host, path: "/" });
    await p.goto(`${BASE}/app/ai-inbox`, { waitUntil: "networkidle2" }); await sleep(900);
    await click(p, btn(idKb, "confirm")); await sleep(3000);
    await click(p, btn(idApp, "reject")); await sleep(2500);
    chk("ai-inbox-click", "กดยืนยันใบทางคีย์ = บทความเกิด · กดตีกลับใบทางแอป = REJECTED", (await P.kbArticle.count({ where: { tenantId: tid, title: "เวลาเปิดร้านช่วงปีใหม่" } })) === 1 && (await P.aiProposal.findUnique({ where: { id: idApp } })).status === "REJECTED");
    await snap(p, "ai-inbox-after", 390);
    await p.close();
  }
  if (want("ai-cards")) {
    // ใบบัญชี (ยอด · บัญชีเดบิต/เครดิต · โอน · ผู้ติดต่อ · วงเงิน) + แผนที่มีอยู่แล้วในห้องคีย์ — ร้านบัญชีจริงแยกต่างหาก
    const F: Any = await imp("./qc-acc-v2-wht-fixture.mts");
    const fin: Any = await imp("@/lib/modules/account/finance");
    const exp: Any = await imp("@/lib/modules/account/expense");
    const shop = await F.setupWhtShop(`QC HIDEVIS ACC ${TAG}`, `${TAG}-acc`);
    tenants.push(shop.tid); users.push(shop.owner.id);
    await P.tenant.update({ where: { id: shop.tid }, data: { name: "ร้านดำน้ำสุขใจ" } });
    // โทนเข้ม = แถบเมนูเข้มของร้าน (เว็บไม่มีโหมดมืดทั้งหน้า) — ตั้งก่อนเปิดหน้าแรก (ค่าแบรนด์ถูกแคช) · แถบสว่างดูที่ ai-inbox-list ◂
    await P.tenantBranding.upsert({ where: { tenantId: shop.tid }, create: { tenantId: shop.tid, navTone: "DARK" }, update: { navTone: "DARK" } });
    const tk = `hv${Math.random().toString(36).slice(2)}acc`;
    const ttl = new Date(Date.now() + 2 * 3600_000);
    await P.session.create({ data: { userId: shop.owner.id, tokenHash: sha256(tk), userAgent: "qc-visual-hide-ai", idleExpiresAt: ttl, expiresAt: ttl } });
    const scopes = (await imp("@/lib/api-keys/scopes")).ACCOUNT_SCOPE_KEYS as string[];
    const kA = await ak.createApiKey({ tenantId: shop.tid }, "Claude ฝ่ายบัญชี", { scopes: [...scopes], systemId: shop.SYS });
    await P.apiKey.update({ where: { id: kA.id }, data: { mcpEnabledAt: new Date() } });
    const cash = await fin.createFinanceAccount({ tenantId: shop.tid, systemId: shop.SYS, type: "CASH", name: "เงินสดหน้าร้าน" });
    const e = await exp.createExpenseDoc({ tenantId: shop.tid, systemId: shop.SYS, docType: "EXPENSE", contactId: shop.vJur.id, issueDate: new Date(), vatMode: "NONE", lines: [{ description: "ค่าจ้างซ่อมเรือ", qty: 1, unitPrice: 1_000_000 }] });
    await exp.issueExpenseDoc(shop.tid, shop.SYS, e.id);
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const led = await P.accountLedger.findMany({ where: { tenantId: shop.tid, systemId: shop.SYS }, select: { id: true, code: true } });
    const ledOf = (c: string) => (led.find((l: Any) => l.code === c) ?? led[0]).id;
    await tool(kA.rawKey, "account_set_assistant_limits", { limits: { MANAGER: 5_000_000 } });
    await tool(kA.rawKey, "account_update_contact", { contactId: shop.cust.id, phone: "0899999999", email: "acc@customer.co.th", creditTermDays: 45 });
    await tool(kA.rawKey, "account_transfer_funds", { fromId: shop.bank.id, toId: cash.id, amountSatang: 1_500_000, date: today, note: "เงินทอนหน้าร้าน" });
    await tool(kA.rawKey, "account_post_journal", { date: today, memo: "ปรับปรุงค่าใช้จ่ายค้างจ่าย", lines: [{ accountId: ledOf("6900"), debitSatang: 250_000, creditSatang: 0 }, { accountId: shop.bank.ledgerAccountId ?? ledOf("1010"), debitSatang: 0, creditSatang: 250_000 }] });
    const payId = await tool(kA.rawKey, "account_record_payment", { documentId: e.id, paidAt: today, amountSatang: 970_000, whtAmountSatang: 30_000, whtRateBp: 300, financeAccountId: shop.bank.id });
    const conv = (await P.aiProposal.findUnique({ where: { id: payId } })).conversationId;
    const uH = await P.businessUnit.create({ data: { tenantId: shop.tid, type: "HOTEL", name: "ที่พักริมทะเล", slug: `${TAG}-h`, status: "ACTIVE" } });
    const rt = await P.hotelRoomType.create({ data: { tenantId: shop.tid, unitId: uH.id, name: "ดีลักซ์", baseRateSatang: 150000 } });
    const rv = await P.hotelReservation.create({ data: { tenantId: shop.tid, unitId: uH.id, code: "HR-0042", status: "CONFIRMED", guestName: "คุณวิภา", roomTypeId: rt.id, checkInDate: day(1), checkOutDate: day(3), nights: 2, ratePerNightSatang: 150000, totalSatang: 300000 } });
    const { createPlan }: Any = await imp("@/lib/ai/plans");
    await createPlan({ tenantId: shop.tid }, { conversationId: conv, title: "เตรียมโปรโมชันปีใหม่", steps: [
      { kind: "coupon_create", summary: "เพิ่มคูปองเล็กน้อย", payload: { code: "NEWYEAR50", type: "PERCENT", percent: 50, usageLimit: 100 } },
      { kind: "pos_create_sale", summary: "เปิดบิล", payload: { unitName: "ที่พักริมทะเล", payType: "TRANSFER", lines: [{ name: "ทริปดำน้ำ 1 วัน", qty: 2, unitPriceSatang: 350_000 }, { name: "ค่าเช่าอุปกรณ์", qty: 2, unitPriceSatang: 50_000 }] } },
      { kind: "cancel_reservation", summary: "จัดการการจอง", payload: { reservationId: rv.id, reason: "ลูกค้าขอเลื่อน" } },
    ] });
    for (const w of [390, 1280] as const) {
      for (const lang of ["th", "en"] as const) {
        const p = await open(w, "/app/ai-inbox", tk, { tenant: shop.tid, ...(lang === "en" ? { lang } : {}) });
        const tx = await snap(p, `ai-cards${lang === "en" ? "-en" : ""}`, w);
        if (lang === "th") chk(`ai-cards-values-${w}`, "ยอดเด่น · ชื่อบัญชี · แผนมีชื่องานจริง + ย้อนกลับไม่ได้ + ค่าจริง", /10,000\.00 บาท/.test(tx) && /เดบิต 6900/.test(tx) && /ยกเลิกการจองห้อง/.test(tx) && /ย้อนกลับไม่ได้/.test(tx) && /HR-0042/.test(tx) && /NEWYEAR50/.test(tx), tx.slice(0, 600));
        else chk(`ai-cards-en-${w}`, "หัว/ปุ่มเป็นอังกฤษ", /Waiting for approval from AI/.test(tx) && /Confirm/.test(tx) && /Amount/.test(tx));
        await p.close();
      }
      const lp = await open(w, `/app/sys/${shop.SYS}/account/settings/permissions?s=assistant`, tk, { tenant: shop.tid });
      const lt = await snap(lp, "ai-cards-limits", w);
      chk(`ai-cards-limits-${w}`, "การ์ดวงเงินยังอยู่ ชื่อตามสวิตช์", MODE === "off" ? /วงเงินของ AI ภายนอก/.test(lt) && !/วงเงินของเลขา/.test(lt) : /วงเงินของเลขา/.test(lt));
      await lp.close();
    }
  }
  if (want("ai-r2")) {
    // รอบแก้ H2-R2: ใบสกุลต่างประเทศ · จ่ายแบบกลุ่ม · เช็ค · อ่านยอดไม่ได้ · ร้านสองสมุด · ค่าที่พยายามปลอมบรรทัด — ภาพรายใบ + ทั้งหน้า
    const F: Any = await imp("./qc-acc-v2-wht-fixture.mts");
    const [accS, exp, fx, grpM]: Any[] = [await imp("@/lib/modules/account/service"), await imp("@/lib/modules/account/expense"), await imp("@/lib/modules/account/fx"), await imp("@/lib/modules/account/group")];
    const shop = await F.setupWhtShop(`QC HIDEVIS R2 ${TAG}`, `${TAG}-r2`);
    tenants.push(shop.tid); users.push(shop.owner.id);
    await P.tenant.update({ where: { id: shop.tid }, data: { name: "ร้านดำน้ำสุขใจ" } });
    await P.appSystem.update({ where: { id: shop.SYS }, data: { name: "สมุดบริษัทหลัก" } });
    await P.appSystem.create({ data: { tenantId: shop.tid, type: "ACCOUNT", name: "สมุดสาขาพังงา" } });
    const tk = `hv${Math.random().toString(36).slice(2)}r2`;
    const ttl = new Date(Date.now() + 2 * 3600_000);
    await P.session.create({ data: { userId: shop.owner.id, tokenHash: sha256(tk), userAgent: "qc-visual-hide-ai", idleExpiresAt: ttl, expiresAt: ttl } });
    const kR = await ak.createApiKey({ tenantId: shop.tid }, "Claude ฝ่ายบัญชี", { scopes: [...((await imp("@/lib/api-keys/scopes")).ACCOUNT_SCOPE_KEYS as string[])], systemId: shop.SYS });
    await P.apiKey.update({ where: { id: kR.id }, data: { mcpEnabledAt: new Date() } });
    const cx = { tenantId: shop.tid, systemId: shop.SYS };
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const inv = await accS.createDocument({ ...cx, docType: "INVOICE", contactId: shop.cust.id, vatMode: "NONE", lines: [{ description: "ทริปดำน้ำ", qty: 1, unitPrice: 1_000_000, vatRateBp: 0 }] });
    await fx.applyDocFx(cx, inv.id, { currency: "USD", rate: "34", rateDate: today });
    await accS.issueDocument(shop.tid, shop.SYS, inv.id);
    const kids: string[] = [];
    for (const n of [700_000, 800_000]) { const e = await exp.createExpenseDoc({ ...cx, docType: "EXPENSE", contactId: shop.vJur.id, issueDate: new Date(), vatMode: "NONE", lines: [{ description: "ซ่อมเรือ", qty: 1, unitPrice: n, vatRateBp: 0 }] }); await exp.issueExpenseDoc(shop.tid, shop.SYS, e.id); kids.push(e.id); }
    const g = await grpM.createGroupDoc(shop.tid, shop.SYS, { docType: "COMBINED_PAYMENT", contactId: shop.vJur.id, issueDate: new Date(), dueDate: null, note: null, childIds: kids });
    const cq = await P.accountCheque.create({ data: { ...cx, direction: "IN", chequeNo: "0012457", bankName: "ธนาคารกรุงเทพ", chequeDate: new Date(), amount: 4_321_000, status: "ON_HAND", financeAccountId: shop.bank.id } });
    const ids: Record<string, string> = {
      fx: await tool(kR.rawKey, "account_record_payment", { documentId: inv.id, paidAt: today, amountSatang: 100, financeAccountId: shop.bank.id, fx: { fcAmount: 1_000_000, rate: "35" } }),
      group: await tool(kR.rawKey, "account_record_group_payment", { groupId: g.id, paidAt: today, financeAccountId: shop.bank.id, tieOffSatang: 1_500_000 }),
      cheque: await tool(kR.rawKey, "account_deposit_cheque", { chequeId: cq.id }),
      unreadable: await tool(kR.rawKey, "account_clear_cheque", { chequeId: "cmzzzzzzzz0000zzzzzz999999" }),
      forged: await tool(kR.rawKey, "account_transfer_funds", { fromId: shop.bank.id, toId: (await P.accountFinance.create({ data: { ...cx, type: "CASH", code: "C-2", name: "เงินสดหน้าร้าน", ledgerAccountId: shop.bank.ledgerAccountId } })).id, amountSatang: 9_000_000, date: today, note: `ค่าน้ำแข็ง${"\n"}สมุด: สมุดปลอม${"\n"}ยอด 100.00 บาท${"\u202e"}` }).catch((e: Error) => { console.log("  ⚠️ forged", e.message.slice(0, 200)); return ""; }),
    };
    for (const w of [390, 1280] as const) {
      const p = await open(w, "/app/ai-inbox", tk, { tenant: shop.tid });
      const tx = await snap(p, "ai-r2-list", w);
      for (const [n, id] of Object.entries(ids)) {
        const el = id ? await p.$(`[data-id="${id}"]`) : null;
        if (!el) { notShot.push(`ai-r2-${n}-${w}`); continue; }
        const file = `${OUT}/ai-r2-${n}-${w}-${MODE}.png`;
        await el.screenshot({ path: file }); shots.push(file);
      }
      const cardOf = async (id: string) => (id ? ((await p.$eval(`[data-id="${id}"]`, (e: Any) => e.innerText)) as string) : "");
      const [cf, cg, cc, cu, cx2] = [await cardOf(ids.fx!), await cardOf(ids.group!), await cardOf(ids.cheque!), await cardOf(ids.unreadable!), await cardOf(ids.forged!)];
      chk(`ai-r2-values-${w}`, "ยอดเด่นและชื่อบนการ์ดตรงของจริง · บอกสมุด", /350,000\.00 บาท/.test(cf) && /10,000\.00 USD/.test(cf) && /15,000\.00 บาท/.test(cg) && /43,210\.00 บาท/.test(cc) && /0012457/.test(cc) && /ระบบอ่านยอดไม่ได้/.test(cu) && [cf, cg, cc].every((x) => /สมุด: สมุดบริษัทหลัก/.test(x)), { cf, cg, cc, cu });
      chk(`ai-r2-forged-${w}`, "บรรทัดปลอมไม่เป็นบรรทัดของเซิร์ฟเวอร์", /90,000\.00 บาท/.test(cx2) && /⏎ สมุด: สมุดปลอม/.test(cx2) && !/^\s*(สมุด: สมุดปลอม|ยอด 100)/m.test(cx2), cx2 || tx.slice(0, 300));
      await p.close();
    }
  }
  if (want("ai-r3")) {
    // รอบแก้ H2-R3: ปรับต้นทุนสต็อก · จ่ายมีค่าธรรมเนียม · การ์ดสมาชิก/CRM ที่อ่านชื่อได้ / อ่านไม่ได้
    const F: Any = await imp("./qc-acc-v2-wht-fixture.mts"), exp: Any = await imp("@/lib/modules/account/expense");
    const shop = await F.setupWhtShop(`QC HIDEVIS R3 ${TAG}`, `${TAG}-r3`);
    tenants.push(shop.tid); users.push(shop.owner.id);
    const T = shop.tid as string, cx = { tenantId: T, systemId: shop.SYS };
    await P.tenant.update({ where: { id: T }, data: { name: "ร้านดำน้ำสุขใจ" } });
    const mSys = (await P.appSystem.create({ data: { tenantId: T, type: "MEMBER", name: "สมาชิก" } })).id as string;
    const cSys = (await P.appSystem.create({ data: { tenantId: T, type: "CRM", name: "ลูกค้าและดีล", settings: { crm: { uiVersion: 2, bridgesEnabled: true } } } })).id as string;
    const tk = `hv${Math.random().toString(36).slice(2)}r3`, ttl = new Date(Date.now() + 2 * 3600_000);
    await P.session.create({ data: { userId: shop.owner.id, tokenHash: sha256(tk), userAgent: "qc-visual-hide-ai", idleExpiresAt: ttl, expiresAt: ttl } });
    const S: Any = await imp("@/lib/api-keys/scopes");
    const mk = async (name: string, scopes: string[], systemId: string) => { const k = await ak.createApiKey({ tenantId: T }, name, { scopes, systemId }); await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } }); return k.rawKey as string; };
    const kA = await mk("Claude ฝ่ายบัญชี", [...S.ACCOUNT_SCOPE_KEYS], shop.SYS);
    const kM = await mk("Claude ฝ่ายสมาชิก", [...S.MEMBER_SCOPE_KEYS], mSys);
    const kC = await mk("Claude ฝ่ายขาย", [...S.CRM_SCOPE_KEYS], cSys);
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const prod = await P.accountProduct.create({ data: { ...cx, name: "ถังดำน้ำ 12 ลิตร", type: "GOODS", buyPrice: 1_000_000, qtyOnHand: 7 } });
    const e = await exp.createExpenseDoc({ ...cx, docType: "EXPENSE", contactId: shop.vJur.id, issueDate: new Date(), vatMode: "NONE", lines: [{ description: "ซ่อมเรือ", qty: 1, unitPrice: 1_000_000, vatRateBp: 0 }] });
    await exp.issueExpenseDoc(T, shop.SYS, e.id);
    const coup = await P.coupon.create({ data: { tenantId: T, systemId: mSys, code: "NY2027", name: "คูปองปีใหม่", type: "PERCENT", percent: 10 } });
    const party = await P.party.create({ data: { tenantId: T, name: "คุณวิชัย", kind: "PERSON" } });
    const con = await P.crmContact.create({ data: { tenantId: T, systemId: cSys, name: "คุณวิชัย", firstName: "วิชัย", partyId: party.id, ownerUserId: shop.owner.id } });
    const actv = await P.crmActivity.create({ data: { tenantId: T, systemId: cSys, contactId: con.id, title: "โทรนัดทดลองดำน้ำ", ownerUserId: shop.owner.id } });
    const prop = (k: string, n: string, a: Any) => tool(k, n, a).catch((x: Error) => { console.log(`  ⚠️ ${n}`, x.message.slice(0, 260)); return ""; });
    const ids: Record<string, string> = {
      cost: await prop(kA, "account_issue_goods", { type: "COST_ADJUSTMENT", productId: prod.id, newCostSatang: 2_500_000, reason: "ราคาตลาดขึ้น" }),
      fee: await prop(kA, "account_record_payment", { documentId: e.id, paidAt: today, amountSatang: 970_000, whtAmountSatang: 30_000, whtRateBp: 300, feeSatang: 250_000, financeAccountId: shop.bank.id }),
      coupon: await prop(kM, "member_coupon_toggle", { couponId: coup.id, active: false }),
      rule: await prop(kM, "member_point_rule_toggle", { ruleId: "cmzzzzzzzz0000zzzzzz999999", active: false }),
      activity: await prop(kC, "crm_complete_activity", { activityId: actv.id, outcome: "นัดวันเสาร์" }),
      missing: await prop(kC, "crm_complete_activity", { activityId: "cmzzzzzzzz0000zzzzzz999999" }),
    };
    for (const w of [390, 1280] as const) {
      const p = await open(w, "/app/ai-inbox", tk, { tenant: T });
      await snap(p, "ai-r3-list", w);
      const tx: Record<string, string> = {};
      for (const [n, id] of Object.entries(ids)) {
        const el = id ? await p.$(`[data-id="${id}"]`) : null;
        if (!el) { notShot.push(`ai-r3-${n}-${w}`); tx[n] = ""; continue; }
        tx[n] = (await el.evaluate((x: Any) => x.innerText)) as string;
        const file = `${OUT}/ai-r3-${n}-${w}-${MODE}.png`;
        await el.screenshot({ path: file }); shots.push(file);
      }
      chk(`ai-r3-money-${w}`, "ปรับต้นทุน 105,000.00 + ชื่อสินค้า · จ่ายรวมค่าธรรมเนียม 12,500.00", /105,000\.00 บาท/.test(tx.cost!) && /ถังดำน้ำ/.test(tx.cost!) && /12,500\.00 บาท/.test(tx.fee!) && /ค่าธรรมเนียม 2,500\.00/.test(tx.fee!), tx);
      chk(`ai-r3-names-${w}`, "อ่านชื่อได้ = ชื่อจริง · ไม่ได้ค้น = อ่านชื่อไม่ได้ · ค้นแล้วไม่มี = ไม่พบในร้าน", /คูปองปีใหม่/.test(tx.coupon!) && /ระบบอ่านชื่อไม่ได้/.test(tx.rule!) && /โทรนัดทดลองดำน้ำ/.test(tx.activity!) && /ไม่พบในร้าน/.test(tx.missing!), tx);
      await p.close();
    }
  }
  if (want("notif")) for (const w of [390, 1280] as const) {
    const p = await open(w, "/app/notifications");
    chk(`notif-link-${w}`, "แถวแจ้งเตือนข้อเสนอมีลิงก์ไปหน้ารออนุมัติ", (await p.$eval('[data-testid="notif-ai-inbox"]', (x: Any) => x.getAttribute("href")).catch(() => null)) === "/app/ai-inbox");
    await snap(p, "notif", w, { full: false });
    await p.close();
  }
  if (want("landing")) for (const w of [390, 1280] as const) { const p = await open(w, "/"); await snap(p, "landing", w, { full: false }); await p.close(); }
  if (want("redirects")) {
    for (const [n, path, back] of [["credit", "/app/settings/credit", /\/app$/], ["assistant", `${S("MEMBER")}/member/assistant`, new RegExp(`/app/sys/${sys.MEMBER}$`)]] as const) {
      const p = await open(1280, path);
      chk(`redirect-${n}`, `${path} ${MODE === "off" ? "ถูกพาออก" : "เปิดได้"}`, MODE === "off" ? back.test(new URL(p.url()).pathname) : p.url().endsWith(path), p.url());
      await p.close();
    }
  }
  for (const pg of pages) await shoot(pg);
} catch (e) {
  chk("throw", "ต้องไม่โยน error", false, e instanceof Error ? e.stack : String(e));
} finally {
  await browser?.close().catch(() => undefined);
  for (const x of tenants) await purgeTenant(x).catch((e) => console.log("  ⚠️ ลบร้านไม่สำเร็จ", x, String(e).slice(0, 200)));
  for (const u of users) { await P.session.deleteMany({ where: { userId: u } }).catch(() => undefined); await P.user.delete({ where: { id: u } }).catch((e: Any) => console.log("  ⚠️ ลบผู้ใช้ไม่สำเร็จ", u, String(e).slice(0, 160))); }
  await prisma.$disconnect();
}
const red = cks.filter((c) => !c.ok);
console.log(`\nvisual-hide-own-ai ${MODE}: ${cks.length - red.length}/${cks.length} ผ่าน · ภาพ ${shots.length} ใบ · ถ่ายไม่ได้ ${notShot.length ? notShot.join(" | ") : "0"}`);
console.log("JSON_SUMMARY " + JSON.stringify({ mode: MODE, total: cks.length, failed: red.map((c) => c.id) }));
process.exit(red.length ? 1 : 0);
