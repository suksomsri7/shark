// QC — รอบ 17 (ไม่ต่อฐาน · ฐานปลอมในหน่วยความจำ)
//   LS = จุดที่เขียน `AppSystem.settings` ของระบบสมาชิก: คนอื่นบันทึกแทรกระหว่างอ่านกับเขียน ค่าของเขาต้องไม่หาย
//   AS = รหัสที่ถือแล้วใช้/รับของได้ (โค้ด voucher · รหัสรับของ) ไม่ออกทางเครื่องมือของ AI · แอป คีย์ API ของร้าน และลูกค้าเองเห็นเท่าเดิม
// รัน: pnpm exec tsx scripts/qc-member-r17-unit.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const fails: string[] = [];
let n = 0;
const chk = (id: string, name: string, ok: unknown, detail: unknown = "") => {
  n++;
  if (!ok) fails.push(id);
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — ${(typeof detail === "string" ? detail : (JSON.stringify(detail) ?? "")).slice(0, 1200)}`}`);
};

// ═══ ฐานปลอม: ตาราง → แถว · แถว AppSystem มีล็อกแบบ FOR UPDATE ═══
let T: Record<string, Any[]> = {};
let ids = 0;
let clock = 1;
const isObj = (v: Any) => v && typeof v === "object" && !(v instanceof Date) && !Array.isArray(v);
const same = (a: Any, b: Any) => (a instanceof Date ? a.getTime() : (a ?? null)) === (b instanceof Date ? b.getTime() : (b ?? null));
const hit = (r: Any, w: Any): boolean => Object.entries(w ?? {}).every(([k, v]: [string, Any]) => {
  if (v === undefined) return true;
  if (k === "AND") return (Array.isArray(v) ? v : [v]).every((x: Any) => hit(r, x));
  if (k === "OR") return v.some((x: Any) => hit(r, x));
  if (!isObj(v)) return same(r[k], v);
  if (Array.isArray(v.path)) return same(v.path.reduce((o: Any, x: string) => o?.[x], r[k]), v.equals);
  if (!Object.keys(v).some((x) => ["in", "not", "gt", "gte", "lt", "lte"].includes(x))) return k in r ? true : hit(r, v); // คีย์ผสมแบบ a_b_c
  return Object.entries(v).every(([o, x]: [string, Any]) => (o === "in" ? x.includes(r[k]) : o === "not" ? !same(r[k], x) : o === "gt" ? r[k] > x : o === "gte" ? r[k] >= x : o === "lt" ? r[k] < x : o === "lte" ? r[k] <= x : true));
});
const copy = (r: Any) => (r ? structuredClone(r) : null);

/** ผู้ถือล็อกแถว AppSystem (ธุรกรรม) · การเขียนของคนอื่นรอจนธุรกรรมนั้นจบ */
let holder: Any = null;
let free: Promise<void> = Promise.resolve();
const take = async (who: Any) => { while (holder && holder !== who) await free; };
/** คำสั่งที่แทรก "ทันทีหลังอ่าน settings ครั้งถัดไป": อ่านแบบไม่ล็อก = แทรกจบก่อนผู้อ่านได้คำตอบ · อ่านแบบล็อก = ต้องรอ */
let cut: (() => Promise<unknown>) | null = null;
let cutting: Promise<unknown> = Promise.resolve();
let lockedReads = 0;
const intrude = async (locked: boolean) => {
  const f = cut;
  if (!f) return;
  cut = null;
  cutting = f();
  cutting.catch(() => undefined);
  if (!locked) await cutting;
};
const table = (m: string, who: Any) => new Proxy({}, { get: (_t, op: string) => async (a: Any = {}) => {
  const rows = (T[m] ??= []);
  const found = () => rows.filter((r) => hit(r, a.where));
  if (op.startsWith("find")) {
    const got = (op === "findMany" ? found().slice(0, a.take ?? 1e9) : found().slice(0, 1)).map(copy);
    if (m === "appSystem" && a.select?.settings) await intrude(false);
    return op === "findMany" ? got : (got[0] ?? null);
  }
  if (op === "count") return found().length;
  if (op === "aggregate") return { _sum: {}, _count: { _all: 0 }, _avg: {} };
  if (op === "groupBy") return [];
  if (m === "appSystem") await take(who);
  const put = (r: Any) => { for (const [k, v] of Object.entries(a.data ?? {})) if (v !== undefined) r[k] = structuredClone(v); r.updatedAt = new Date(++clock); return copy(r); };
  if (op === "create") { const r = { id: `n${++ids}` }; rows.push(r); return put(r); }
  if (op === "update") { const r = found()[0]; if (!r) throw new Error(`ไม่มีแถว ${m}`); return put(r); }
  if (op === "updateMany") { const f = found(); f.forEach(put); return { count: f.length }; }
  if (op === "upsert") { const r = found()[0]; if (r) return copy(r); const c = { id: `n${++ids}`, ...a.create }; rows.push(c); return copy(c); }
  throw new Error(`ฐานปลอมไม่รู้จัก ${m}.${op}`);
} });
const client = (who: Any): Any => new Proxy({}, { get: (_t, k: string) => {
  if (k === "then") return undefined;
  if (k === "$extends") return () => client(who);
  if (k === "$executeRaw") return async () => 0;
  if (k === "$queryRaw") return async (q: Any, ...v: Any[]) => {
    const sql = String(q?.raw ? q.join("?") : q?.sql ?? q);
    if (!/FROM "AppSystem"/.test(sql)) return [];
    if (!/FOR UPDATE/.test(sql) || !who) throw new Error("อ่าน AppSystem ด้วย SQL ต้องล็อกแถวในธุรกรรม");
    while (holder && holder !== who) await free; // ตรวจกับจองในจังหวะเดียว
    if (!holder) { holder = who; free = new Promise((r) => (who.release = () => { holder = null; r(); })); }
    lockedReads++;
    const got = (T.appSystem ?? []).filter((r) => v.includes(r.id) && v.includes(r.tenantId)).map(copy);
    await intrude(true);
    return got;
  };
  if (k === "$transaction") return async (f: Any) => {
    if (typeof f !== "function") return Promise.all(f);
    const me: Any = {};
    try { return await f(client(me)); } finally { me.release?.(); }
  };
  return table(k, who);
} });
(globalThis as Any).prisma = client(null);
for (const [k, v] of Object.entries({ DATABASE_URL: "postgresql://none.invalid/none", DIRECT_URL: "postgresql://none.invalid/none", SESSION_SECRET: "x".repeat(40), SHARK_AI_MOCK: "1" })) process.env[k] = v;

const vis = (await import("@/lib/modules/member/visibility")) as Any;
const notif = (await import("@/lib/modules/member/notifications")) as Any;
const reports = (await import("@/lib/modules/member/reports")) as Any;
const privacy = (await import("@/lib/modules/member/privacy")) as Any;
const point = (await import("@/lib/modules/point")) as Any;

// ═══ LS ═══
const C = { tenantId: "t", systemId: "sys", actorUserId: "o" };
const BOSS = { userId: "o", role: "OWNER", unitAccess: ["*"], permissions: {} };
const SCHEDULE = { enabled: true, emails: ["a@b.co"], hour: 0, tabs: ["points"], lastSentDate: "2026-12-01" };
const world = () => {
  T = { appSystem: [{ id: "sys", tenantId: "t", type: "MEMBER", name: "s", active: true, updatedAt: new Date(1), settings: { native: { enabled: true }, member: { visibility: { allBranches: false }, reports: { schedule: SCHEDULE }, review: { on: 1 } } } }], tenant: [{ id: "t", name: "ร้าน", slug: "s" }] };
  cut = null; lockedReads = 0;
};
const settings = () => T.appSystem![0]!.settings;
const openSwitch = () => vis.setSeesAllBranches(C, BOSS, true);
const day = new Date("2026-12-27T05:00:00Z");
const spots: [string, string, () => Promise<unknown>, (m: Any) => boolean][] = [
  ["LS.1", "เทมเพลตแจ้งเตือน", () => notif.setNotificationSettings(C, BOSS, { quietHours: { from: "20:15" } }), (m) => m.notifications?.quietHours?.from === "20:15"],
  ["LS.2", "ตั้งเวลาส่งรายงาน", () => reports.setReportSchedule(C, BOSS, { hour: 7 }), (m) => m.reports.schedule.hour === 7],
  ["LS.3", "จำนวนปีลบอัตโนมัติ", () => privacy.setAutoEraseYears(C, BOSS, 3), (m) => m.privacy?.autoEraseYears === 3],
  ["LS.4", "ค่าเสริมของแต้ม", () => point.setPointExtras({ tenantId: "t", systemId: "sys" }, { transferFeePoints: 5 }), (m) => m.points?.transferFeePoints === 5],
  ["LS.5", "งานส่งรายงานจดวันที่ส่งแล้ว", () => reports.runScheduledReports({ now: day, deps: { email: async () => ({ ok: true }) } }), (m) => m.reports.schedule.lastSentDate === "2026-12-27"],
];
for (const [id, name, write, mine] of spots) {
  world();
  cut = openSwitch;
  const r = await write().then((x) => x, (e: Any) => `ERR ${e?.message}`);
  await cutting;
  const m = settings().member;
  chk(id, `${name}: มีคนเปิดสวิตช์ "เห็นทุกสาขา" แทรก — สวิตช์ยังเปิด ค่าที่ตั้งถูกบันทึก คีย์อื่นอยู่ครบ`, m.visibility.allBranches === true && mine(m) && m.review?.on === 1 && settings().native?.enabled === true && lockedReads >= 2, { r, m, lockedReads });
}
// งานส่งรายงาน: คนอื่นบันทึกด้วย SQL ที่ไม่ขยับ updatedAt (ค่าตั้งรีวิว) ก็ต้องไม่หาย
world();
cut = async () => { await take({}); settings().member.review = { on: 2 }; };
await reports.runScheduledReports({ now: day, deps: { email: async () => ({ ok: true }) } });
await cutting;
chk("LS.6", "งานส่งรายงานจองวัน: ค่าตั้งรีวิวที่บันทึกแทรกไม่ถูกเขียนทับ", settings().member.review.on === 2 && settings().member.reports.schedule.lastSentDate === "2026-12-27", settings().member);
world();
const failed = await reports.runScheduledReports({ now: day, deps: { email: async () => { cut = openSwitch; throw new Error("ส่งไม่ออก"); } } });
await cutting;
chk("LS.7", "งานส่งรายงานล้ม: คืนวันเดิมให้ลองใหม่ และสวิตช์ที่เปิดแทรกยังเปิด", failed.failed === 1 && settings().member.visibility.allBranches === true && settings().member.reports.schedule.lastSentDate === "2026-12-01", { failed, m: settings().member });
world();
const twice = await Promise.all([1, 2].map(() => reports.runScheduledReports({ now: day, deps: { email: async () => ({ ok: true }) } })));
chk("LS.8", "งานส่งรายงานซ้อนกันสองตัว: ส่งครั้งเดียว", twice[0].sent + twice[1].sent === 1, twice);
world();
cut = () => notif.setTemplate(C, BOSS, "points.expiring", { digestHour: 11 });
const evs = notif.NOTIF_EVENTS.map((e: Any) => e.key) as string[];
if (!evs.includes("points.expiring")) cut = () => notif.setTemplate(C, BOSS, evs[1]!, { digestHour: 11 });
const other = evs.includes("points.expiring") ? "points.expiring" : evs[1]!;
const first = evs.find((k) => k !== other)!;
await notif.setTemplate(C, BOSS, first, { digestHour: 12 });
await cutting;
chk("LS.9", "แก้เทมเพลตสองเรื่องพร้อมกัน: อยู่ครบทั้งสอง", settings().member.notifications.templates[first].digestHour === 12 && settings().member.notifications.templates[other].digestHour === 11, settings().member.notifications?.templates?.[other]);
world();
cut = () => point.setPointExtras({ tenantId: "t", systemId: "sys" }, { requireOtp: false });
await point.setPointExtras({ tenantId: "t", systemId: "sys" }, { transferFeePoints: 5 });
await cutting;
chk("LS.10", "ค่าเสริมของแต้มสองช่องพร้อมกัน: อยู่ครบทั้งสอง", settings().member.points.transferFeePoints === 5 && settings().member.points.requireOtp === false, settings().member.points);
world();
const wrong = await Promise.all([
  notif.setNotificationSettings({ ...C, tenantId: "x" }, BOSS, { respectConsent: false }), reports.setReportSchedule({ ...C, tenantId: "x" }, BOSS, { hour: 7 }),
  privacy.setAutoEraseYears({ ...C, tenantId: "x" }, BOSS, 3), point.setPointExtras({ tenantId: "x", systemId: "sys" }, { requireOtp: false }),
].map((p: Promise<unknown>) => p.then(() => "เขียนได้", (e: Any) => (/ไม่พบระบบสมาชิก/.test(e.message) ? "" : e.message))));
chk("LS.11", "ระบบของร้านอื่น: ไม่พบ ไม่มีอะไรถูกเขียน", wrong.every((x) => x === "") && settings().member.notifications === undefined, wrong);

// ═══ AS ═══
const V = "V-QRSTU7", V2 = "V-WXYZ23", CODE6 = "KLMNP4", QR = "qr-0123456789abcdef", OLD6 = "RSTUV8", PERSONAL = "PUB10-ZZTOP9";
const NOW = Date.now();
T = {
  appSystem: [["sys", "MEMBER"], ["rwd", "REWARD"], ["cpn", "COUPON"], ["pt", "POINT"]].map(([id, type]) => ({ id, tenantId: "t", type, name: id, active: true, settings: {}, createdAt: new Date(1) })),
  appSystemUnit: ["MEMBER:sys", "REWARD:rwd", "COUPON:cpn", "POINT:pt"].map((x) => { const [type, systemId] = x.split(":"); return { tenantId: "t", unitId: "ua", type, systemId }; }),
  businessUnit: [{ id: "ua", tenantId: "t", name: "สาขา ก", status: "ACTIVE", sortOrder: 0 }],
  customer: [{ id: "m1", tenantId: "t", memberSystemId: "sys", homeUnitId: "ua", name: "สมชาย", memberCode: "M1", status: "ACTIVE", tier: "MEMBER", tags: [], createdAt: new Date(1), lastActivityAt: null, spent12mSatang: BigInt(0), visits12m: 0, birthDate: null }],
  voucher: [V, V2].map((code, i) => ({ id: `v${i}`, tenantId: "t", systemId: "sys", customerId: "m1", code, kind: "FIXED", value: 5000, config: {}, origin: "MANUAL", status: "ACTIVE", issuedAt: new Date(NOW), expiresAt: new Date(NOW + 9e8), usedAt: null, template: { name: "ลด 50" } })),
  reward: [{ id: "rw", tenantId: "t", systemId: "rwd", name: "แก้ว", kind: "ITEM" }],
  rewardRedemption: [[CODE6, QR], [OLD6, null]].map(([code, qrCode], i) => ({ id: `r${i}`, tenantId: "t", systemId: "rwd", rewardId: "rw", customerId: "m1", code, qrCode, status: "PENDING", pointsCost: 1, createdAt: new Date(NOW), expiresAt: new Date(NOW + 9e8) })),
  coupon: [["PUB10", false], [PERSONAL, true]].map(([code, perMemberCode], i) => ({ id: `c${i}`, tenantId: "t", systemId: "cpn", code, name: `คูปอง ${i}`, perMemberCode, saveToWallet: true, active: true, type: "FIXED", valueSatang: 100, startAt: null, endAt: null, applicableUnitIds: [], usedCount: 0, createdAt: new Date(NOW) })),
  memberActivity: [
    { id: "a1", tenantId: "t", customerId: "m1", module: "voucher", type: "VOUCHER_ISSUED", summary: `ได้รับ voucher "ลด 50" (${V}) หมดอายุ`, data: { code: V }, refType: "Voucher", refId: "v0", unitId: "ua", actorUserId: null, createdAt: new Date(NOW) },
    { id: "a2", tenantId: "t", customerId: "m1", module: "journey", type: "JOURNEY_RUN", summary: `ออก voucher: สำเร็จ (${V2})`, data: null, refType: null, refId: null, unitId: "ua", actorUserId: null, createdAt: new Date(NOW - 1) },
  ],
  automationRule: [{ id: "j1", tenantId: "t", memberSystemId: "sys", scope: "MEMBER_JOURNEY", name: "วันเกิด", enabled: true, event: "x", trigger: {}, actions: [], conditions: null, holdoutPct: 0, createdAt: new Date(1), updatedAt: new Date(1), stats: null }],
  automationRun: [{ id: "run1", tenantId: "t", ruleId: "j1", customerId: "m1", parentRunId: null, stepIndex: null, isMain: true, status: "OK", detail: `ออก voucher: สำเร็จ (${V})`, startedAt: new Date(NOW), createdAt: new Date(NOW), finishedAt: new Date(NOW), payload: { steps: [{ note: V }] } }],
};
const mt = (await import("@/lib/modules/member/api/tools")) as Any;
const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry")) as Any;
const { runOpAsActor } = (await import("@/lib/api/run")) as Any;
const { memberApiKeyActor } = (await import("@/lib/modules/member/api/actor")) as Any;
const { customerApiActor } = (await import("@/lib/modules/member/api/customer-lane")) as Any;
const { MEMBER_APP_ACCESS } = (await import("@/lib/modules/member/api/app-access")) as Any;
((await import("@/lib/member-api-ports")) as Any).registerMemberApiPorts();
const WHO = { tenantId: "t", systemId: "sys", userId: "o", role: "OWNER", unitAccess: ["*"], permissions: {} };
const ai = async (tool: string, args: Any) => { const o = await mt.runMemberTool(WHO, tool, args); return o.mode === "read" ? JSON.stringify(o.result) : `ERR ${JSON.stringify(o)}`; };
const op = (id: string) => MEMBER_OPS.find((o: Any) => o.id === id);
const as = async (actor: Any, id: string, params: Any = {}, input: Any = {}) => JSON.stringify(actor === BOT ? await op(id).handler({ actor, params, input, requestId: "q", idempotencyKey: null }) : (await runOpAsActor(op(id), actor, { input, params, requestId: "q" })).data);
const KEY = memberApiKeyActor({ tenantId: "t", systemId: "sys", keyId: "k", keyName: "k", scopes: ["member.customer.read", "member.promo.read", "member.promo.manage", "member.loyalty.read", "member.settings.manage", "member.report.view"] });
const APP = { ...mt.userActor("t", "sys", { role: "OWNER", unitAccess: ["*"], permissions: {} }, "o"), via: "app" };
const BOT = { ...mt.userActor("t", "sys", { role: "OWNER", unitAccess: ["*"], permissions: {} }, "o"), via: "assistant" };
const inApp = async (id: string, params: Any = {}, input: Any = {}) => JSON.stringify(await MEMBER_APP_ACCESS.open[id].filter(JSON.parse(await as(APP, id, params, input)), { actor: APP, params, input }));
const SECRETS = [V, V2, CODE6, QR, OLD6, PERSONAL];
const leaks = (s: string) => SECRETS.filter((x) => s.includes(x));
const M = { customerId: "m1" }, P = { id: "m1" };

const w = await ai("member_wallet", M);
chk("AS.1", "กระเป๋าสิทธิ์ทาง AI: โค้ด voucher ปิด · ไม่มีรหัสรับของ · รายการยังอยู่ครบ · โค้ดคูปองทั่วไปของร้านยังเห็น", leaks(w).length === 0 && w.includes("v0") && w.includes('"r0"') && w.includes('"r1"') && w.includes("PUB10") && /V-xx/.test(w), { leaks: leaks(w), w });
for (const [id, tool, args, must] of [
  ["AS.2", "member_vouchers_list", {}, "v0"], ["AS.3", "member_vouchers_of_member", M, "v0"], ["AS.4", "member_activity", M, "ได้รับ voucher"], ["AS.5", "member_history", M, "ได้รับ voucher"],
  ["AS.6", "member_summary", M, "ได้รับ voucher"], ["AS.7", "member_get", M, "ได้รับ voucher"], ["AS.8", "journey_runs", { journeyId: "j1" }, "จบ journey"],
] as [string, string, Any, string][]) {
  const s = await ai(tool, args);
  chk(id, `${tool} ทาง AI: ไม่มีโค้ดเต็ม และข้อมูลยังออก`, leaks(s).length === 0 && s.includes(must) && !s.startsWith("ERR"), { leaks: leaks(s), s });
}
const rl = await as(BOT, "rewards.redemptions.list");
chk("AS.9", "รายการแลกทั้งร้าน (ผู้เรียก = AI ในนามคน): ไม่มีรหัสรับของ ใบยังครบ", leaks(rl).length === 0 && rl.includes('"r0"') && rl.includes('"r1"'), rl);
const cl = await as(BOT, "coupons.list");
chk("AS.10", "รายการคูปอง (ผู้เรียก = AI): โค้ดเฉพาะคนปิด โค้ดทั่วไปเห็น", leaks(cl).length === 0 && cl.includes('"PUB10"') && cl.includes('"c1"'), cl);
const guess = await ai("member_vouchers_list", { q: V.slice(0, 5) }), exact = await ai("member_vouchers_list", { q: V.toLowerCase() }), byName = await ai("member_vouchers_list", { q: "สมชาย" });
chk("AS.11", "ค้น voucher ทาง AI: ไล่เดาโค้ดทีละตัวไม่ได้ · โค้ดเต็มและชื่อยังค้นได้", !guess.includes('"v0"') && exact.includes('"v0"') && !exact.includes('"v1"') && byName.includes('"v1"'), { guess, exact, byName });
const kw = await as(KEY, "wallet.get", P), kl = await as(KEY, "vouchers.list", {}, { q: V.slice(0, 5) }), kr = await as(KEY, "rewards.redemptions.list"), kh = await as(KEY, "members.activity", P);
chk("AS.12", "คีย์ API ของร้าน: เท่าเดิม (โค้ดเต็ม · ค้นบางส่วนของโค้ดได้)", [V, V2, QR, OLD6].every((x) => kw.includes(x)) && kl.includes(V) && kr.includes(CODE6) && kr.includes(QR) && kh.includes(V), { kw, kl, kr, kh });
const mw = await as(customerApiActor({ tenantId: "t", systemId: "sys", customerId: "m1" }), "me.wallet");
chk("AS.13", "ลูกค้าดูกระเป๋าตัวเอง: เห็นรหัสของตัวเองเต็ม", [V, V2, QR, OLD6].every((x) => mw.includes(x)), mw);
const aw = await inApp("wallet.get", P), ar = await inApp("rewards.redemptions.list");
chk("AS.14", "ทางแอป: เท่าเดิม (คนที่ส่งมอบได้เห็นรหัสรับของ · ไม่มีโค้ด voucher)", aw.includes(QR) && aw.includes(OLD6) && !aw.includes(V) && ar.includes(CODE6), { aw, ar });
const web = await as({ ...APP, via: undefined }, "wallet.get", P);
chk("AS.15", "คนกดยืนยันข้อเสนอ (ไม่ใช่ AI อ่าน): ไม่ถูกปิด", web.includes(V), web);

console.log(`\nผ่าน ${n - fails.length}/${n}${fails.length ? ` · ตก ${fails.join(" ")}` : ""}`);
process.exit(fails.length ? 1 : 0);
