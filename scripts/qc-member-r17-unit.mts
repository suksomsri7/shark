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
  if (!Object.keys(v).some((x) => ["in", "not", "gt", "gte", "lt", "lte", "contains"].includes(x))) return k in r ? true : hit(r, v); // คีย์ผสมแบบ a_b_c
  return Object.entries(v).every(([o, x]: [string, Any]) => (o === "contains" ? String(r[k] ?? "").includes(x) : o === "in" ? x.includes(r[k]) : o === "not" ? !same(r[k], x) : o === "gt" ? r[k] > x : o === "gte" ? r[k] >= x : o === "lt" ? r[k] < x : o === "lte" ? r[k] <= x : true));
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
/** id ของระบบที่ขอล็อกแล้วล้ม (ฐานตอบช้าเกินกำหนด) */
let stuck = "";
let stuckTimes = 0;
const buckets: Record<string, Any> = {};
const unposted: Any[] = [];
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
  // ค่าตั้งรีวิวเขียนด้วย SQL (`jsonb_set` ทับเฉพาะคีย์เดียวของ member): พารามิเตอร์ = คีย์ · ค่า · ระบบ · ร้าน
  if (k === "$executeRaw") return async (q: Any, ...v: Any[]) => {
    if (!/UPDATE "AppSystem"/.test(q.join("?")) || v.length !== 4) return 0;
    await take(who);
    const got = (T.appSystem ?? []).filter((r) => r.id === v[2] && r.tenantId === v[3]);
    for (const r of got) r.settings.member[v[0]] = JSON.parse(v[1]);
    return got.length;
  };
  if (k === "$queryRaw") return async (q: Any, ...v: Any[]) => {
    const sql = String(q?.raw ? q.join("?") : q?.sql ?? q);
    if (/INTO "ChatRateBucket"/.test(sql)) { const b = (buckets[v[0]] ??= { count: 0, windowStart: new Date() }); b.count++; return [{ ...b }]; } // ตัวนับการค้นเลขบัตร
    if (/"GiftCard"/.test(sql)) return unposted.splice(0); // รายการบัตรที่ยังไม่ลงบัญชี
    if (!/FROM "AppSystem"/.test(sql)) return [];
    if (!/FOR UPDATE/.test(sql) || !who) throw new Error("อ่าน AppSystem ด้วย SQL ต้องล็อกแถวในธุรกรรม");
    if (stuckTimes > 0) { stuckTimes--; throw new Error("lock timeout ของ x@y.co"); }
    if (stuck && v.includes(stuck)) throw new Error("canceling statement due to lock timeout");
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
for (const [k, v] of Object.entries({ DATABASE_URL: "postgresql://none.invalid/none", DIRECT_URL: "postgresql://none.invalid/none", SESSION_SECRET: "x".repeat(40), SHARK_AI_MOCK: "1", RESEND_API_KEY: "re_qc_fake" })) process.env[k] = v;
// ไม่มีทางออกเน็ต: ทุกคำขอเข้าตัวจำลองนี้ (ผู้ให้บริการอีเมลตอบตามที่ข้อสอบสั่ง)
const mails: { to: string; key: string | null; subject: string; text: string; html?: unknown }[] = [];
let mailStatus: (to: string) => number = () => 200;
globalThis.fetch = (async (url: Any, init: Any) => {
  if (String(url) !== "https://api.resend.com/emails") throw new Error(`ข้อสอบนี้ห้ามออกเน็ต: ${url}`);
  const b = JSON.parse(init.body), to = [b.to].flat().join(",");
  mails.push({ to, key: new Headers(init.headers).get("Idempotency-Key"), subject: b.subject, text: b.text, html: b.html });
  const status = mailStatus(to);
  return new Response(JSON.stringify(status === 200 ? { id: "m" } : { message: "ไม่รับ" }), { status });
}) as Any;

const vis = (await import("@/lib/modules/member/visibility")) as Any;
const notif = (await import("@/lib/modules/member/notifications")) as Any;
const reports = (await import("@/lib/modules/member/reports")) as Any;
const privacy = (await import("@/lib/modules/member/privacy")) as Any;
const reviews = (await import("@/lib/modules/member/reviews")) as Any;
const point = (await import("@/lib/modules/point")) as Any;

// ═══ LS ═══
const C = { tenantId: "t", systemId: "sys", actorUserId: "o" };
const BOSS = { userId: "o", role: "OWNER", unitAccess: ["*"], permissions: {} };
const SCHEDULE = { enabled: true, emails: ["a@b.co"], hour: 0, tabs: ["points"], lastSentDate: "2026-12-01" };
const world = () => {
  T = { appSystem: [{ id: "sys", tenantId: "t", type: "MEMBER", name: "s", active: true, updatedAt: new Date(1), settings: { native: { enabled: true }, member: { visibility: { allBranches: false }, reports: { schedule: structuredClone(SCHEDULE) }, review: { on: 1 } } } }], tenant: [{ id: "t", name: "ร้าน", slug: "s" }] };
  cut = null; lockedReads = 0; stuck = ""; stuckTimes = 0; mails.length = 0; mailStatus = () => 200;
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
world();
T.appSystem!.push({ ...structuredClone(T.appSystem![0]), id: "sysb", tenantId: "t2" });
T.tenant!.push({ id: "t2", name: "ร้านสอง", slug: "s2" });
stuck = "sys";
const got: string[] = [];
const round = await reports.runScheduledReports({ now: day, deps: { email: async (q: Any) => { got.push(q.subject); return { ok: true }; } } }).then((x: Any) => x, (e: Any) => `ERR ${e?.message}`);
chk("LS.12", "ร้านแรกล็อกค่าตั้งไม่ได้ (หมดเวลา): นับว่าไม่สำเร็จ ร้านถัดไปยังได้รายงาน และร้านแรกยังไม่ถูกจดว่าส่งแล้ว", round.failed === 1 && round.sent === 1 && got.length === 1 && got[0]!.includes("ร้านสอง") && settings().member.reports.schedule.lastSentDate === "2026-12-01", { round, got });
world();
cut = () => reviews.setReviewSettings(C, BOSS, { rewardPoints: 30 });
await reviews.setReviewSettings(C, BOSS, { askAfterHours: 48 });
await cutting;
chk("LS.13", "ค่าตั้งรีวิวสองช่องพร้อมกัน: อยู่ครบทั้งสอง คีย์อื่นไม่หาย", settings().member.review.askAfterHours === 48 && settings().member.review.rewardPoints === 30 && settings().member.visibility && settings().native?.enabled === true, settings().member.review);
const noShop = await reviews.setReviewSettings({ ...C, tenantId: "x" }, BOSS, { askAfterHours: 5 }).then(() => "เขียนได้", (e: Any) => e.message);
chk("LS.14", "ค่าตั้งรีวิวของร้านอื่น: ไม่พบ ไม่ถูกเขียน", /ไม่พบระบบสมาชิก/.test(noShop) && settings().member.review.askAfterHours === 48, noShop);
const last = () => settings().member.reports.schedule.lastSentDate;
world();
const refusedRound = await reports.runScheduledReports({ now: day, deps: { email: async () => ({ ok: false }) } });
chk("LS.15", "ตัวส่งตอบว่าไม่สำเร็จโดยไม่โยน: นับว่าไม่สำเร็จ และคืนวันเดิมให้ลองใหม่", refusedRound.failed === 1 && refusedRound.sent === 0 && last() === "2026-12-01", { refusedRound, last: last() });
world();
mailStatus = () => 500;
const down = await reports.runScheduledReports({ now: day });
const downLast = last();
mailStatus = () => 200;
const later = await reports.runScheduledReports({ now: new Date(day.getTime() + 36e5) });
chk("LS.16", "ตัวส่งจริง ผู้ให้บริการอีเมลปฏิเสธ: ไม่ถูกจดว่าส่งแล้ว · รอบชั่วโมงถัดไปส่งใหม่และจดวันนี้ · อีเมลเป็นข้อความล้วนเหมือนเดิม", down.failed === 1 && down.sent === 0 && downLast === "2026-12-01" && later.sent === 1 && last() === "2026-12-27" && mails.length === 2 && mails[1]!.html === undefined && mails[1]!.text.includes("ส่งออก CSV"), { down, downLast, later, mails });
world();
settings().member.reports.schedule.emails = ["a@b.co", "bad@b.co", "0812345678@phone.shark.in.th"];
mailStatus = (to) => (to === "bad@b.co" ? 422 : 200);
const half = await reports.runScheduledReports({ now: day });
const halfLast = last();
mailStatus = () => 200;
const rest = await reports.runScheduledReports({ now: new Date(day.getTime() + 36e5) });
const to = mails.map((m) => m.to);
const after = await reports.runScheduledReports({ now: new Date(day.getTime() + 72e5) });
chk("LS.17", "ผู้รับหลายคน คนหนึ่งส่งไม่ออก: รอบถัดไปส่งเฉพาะคนที่ยังไม่ได้ คนที่ได้แล้วไม่ได้ซ้ำ · ที่อยู่จำลองของเบอร์โทรไม่ถูกส่ง", half.failed === 1 && halfLast === "2026-12-01" && rest.sent === 1 && to.join() === "a@b.co,bad@b.co,bad@b.co" && last() === "2026-12-27" && after.sent === 0 && mails.length === 3, { half, halfLast, rest, to, after });
chk("LS.18", "วันใหม่: ทุกคนได้รายงานอีกครั้ง", (await reports.runScheduledReports({ now: new Date(day.getTime() + 864e5) })).sent === 1 && mails.length === 5, mails.map((m) => m.to));
world();
T.appSystem![0]!.settings.member.notifications = { respectConsent: false };
chk("LS.19", "อ่านค่าแจ้งเตือนของระบบร้านอื่น: ได้ค่าเริ่มต้น ไม่ใช่ค่าของร้านนั้น", (await notif.getNotificationSettings({ ...C, tenantId: "x" })).respectConsent === true && (await notif.getNotificationSettings(C)).respectConsent === false);

// ── ลองใหม่ เก็บตก และกุญแจกันซ้ำของอีเมลรายงาน ──
const at = (s: string) => new Date(`${s}:00+07:00`), kept = () => settings().member.reports;
const events = (re: RegExp) => (T.opsEvent ?? []).filter((e) => e.source === "member-reports" && re.test(e.message));
const addressIn = () => /@/.test(JSON.stringify((T.opsEvent ?? []).filter((e) => e.source === "member-reports")));
/** ล็อกค่าตั้งไม่ได้ n ครั้งแรกหลังผู้ให้บริการตอบ (= ตอนคืนวันเดิม) */
const restoreFails = async (times: number) => {
  world(); mailStatus = () => 500;
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: Any, i: Any) => { stuckTimes = times; return (real as Any)(u, i); }) as Any;
  const r = await reports.runScheduledReports({ now: day });
  stuckTimes = 0; globalThis.fetch = real;
  return r;
};
await restoreFails(1);
chk("LS.20", "คืนวันเดิมล้มครั้งแรก: ลองซ้ำแล้วสำเร็จ รอบถัดไปลองส่งใหม่ได้", last() === "2026-12-01" && events(/คืนวัน/).length === 0, { last: last(), ev: T.opsEvent });
await restoreFails(2);
chk("LS.21", "คืนวันเดิมล้มสองครั้ง: มีเหตุการณ์บันทึก ไม่มีที่อยู่อีเมล", last() === "2026-12-27" && events(/คืนวัน/).length === 1 && events(/คืนวัน/)[0].tenantId === "t" && !addressIn(), { last: last(), ev: T.opsEvent });
world(); mailStatus = () => 500;
T.appSystem!.push({ ...structuredClone(T.appSystem![0]), id: "sysb", tenantId: "t2" });
await reports.runScheduledReports({ now: day });
chk("LS.22", "รอบที่มีร้านส่งไม่สำเร็จ: เหตุการณ์สรุปหนึ่งแถวต่อรอบ (ระดับ ERROR) บอกจำนวน ไม่มีที่อยู่อีเมล", events(/ไม่สำเร็จ 2/).length === 1 && events(/ไม่สำเร็จ 2/)[0].level === "ERROR" && !addressIn(), T.opsEvent);
world();
await reports.runScheduledReports({ now: day });
chk("LS.23", "รอบที่สำเร็จ: ไม่มีเหตุการณ์", (T.opsEvent ?? []).length === 0, T.opsEvent);
// ร้านตั้ง 23:00 แล้วล้ม: รอบแรก ๆ ของวันถัดไปส่งของเมื่อวานให้ แล้วถึง 23:00 ส่งของวันนี้ตามปกติ
world(); settings().member.reports.schedule.hour = 23; settings().member.reports.schedule.lastSentDate = "2026-12-26"; mailStatus = () => 500;
await reports.runScheduledReports({ now: at("2026-12-27T23:05") });
mailStatus = () => 200;
const late = await reports.runScheduledReports({ now: at("2026-12-28T00:05") }), lateLast = last();
const idle = await reports.runScheduledReports({ now: at("2026-12-28T01:05") });
const tonight = await reports.runScheduledReports({ now: at("2026-12-28T23:05") });
chk("LS.24", "ตั้งส่ง 23:00 แล้วล้ม: รอบแรกของวันถัดไปส่งรายงานของเมื่อวาน (วันที่ในหัวเรื่อง = เมื่อวาน กุญแจเดิม) แล้ววันนี้ยังส่งตามเวลา", late.sent === 1 && lateLast === "2026-12-27" && mails[0]!.subject === mails[1]!.subject && mails[0]!.key === mails[1]!.key && idle.sent === 0 && tonight.sent === 1 && last() === "2026-12-28" && mails.length === 3 && mails[2]!.subject !== mails[1]!.subject, { late, lateLast, idle, tonight, mails });
world(); settings().member.reports.schedule.hour = 23; settings().member.reports.schedule.lastSentDate = "2026-12-25";
chk("LS.25", "เมื่อวานไม่เคยลองส่ง (เช่นเพิ่งเปิดใช้): ไม่มีการเก็บตก", (await reports.runScheduledReports({ now: at("2026-12-28T00:05") })).sent === 0 && mails.length === 0, mails);
// กุญแจกันซ้ำ
world();
const net = globalThis.fetch;
globalThis.fetch = (async (u: Any, i: Any) => { await (net as Any)(u, i); throw new Error("socket hang up"); }) as Any;
await reports.runScheduledReports({ now: day });
globalThis.fetch = net; T.tenant![0]!.name = "ร้านเปลี่ยนชื่อ";
await reports.runScheduledReports({ now: new Date(day.getTime() + 36e5) });
await reports.runScheduledReports({ now: new Date(day.getTime() + 864e5) });
T.appSystem!.push({ ...structuredClone(T.appSystem![0]), id: "sysb", tenantId: "t2" }); T.appSystem![1]!.settings.member.reports.schedule.lastSentDate = null;
await reports.runScheduledReports({ now: new Date(day.getTime() + 864e5) });
const keys = mails.map((m) => m.key);
chk("LS.26", "ขาดการติดต่อหลังผู้ให้บริการรับไปแล้ว และเนื้อรายงานเปลี่ยน: ลองใหม่ใช้กุญแจเดิม · วันใหม่และระบบอื่นใช้กุญแจใหม่ · กุญแจไม่มีที่อยู่อีเมล", keys.length === 4 && keys[0] === keys[1] && mails[0]!.text !== mails[1]!.text && new Set(keys).size === 3 && keys.every((k) => k && !/@|a%40/.test(k)), mails.map((m) => [m.key, m.subject]));
// ที่อยู่ที่ไม่มีวันรับ: หยุดหลังหกรอบ
world(); settings().member.reports.schedule.emails = ["a@b.co", "bad@b.co"]; settings().member.reports.schedule.hour = 0; mailStatus = (to) => (to === "bad@b.co" ? 422 : 200);
let lost = 0;
for (let h = 0; h < 24; h++) lost += (await reports.runScheduledReports({ now: at(`2026-12-27T${String(h).padStart(2, "0")}:05`) })).failed;
chk("LS.27", "ผู้รับที่ส่งไม่ได้ทั้งวัน: ลองไม่เกินหกรอบ บันทึกเหตุหยุดครั้งเดียว ไม่มีที่อยู่ในเหตุการณ์ · คนที่รับได้ได้ฉบับเดียว", lost === 6 && mails.filter((m) => m.to === "bad@b.co").length === 6 && mails.filter((m) => m.to === "a@b.co").length === 1 && events(/หยุดลอง/).length === 1 && !addressIn(), { lost, n: mails.length, ev: T.opsEvent });
const nextDay = await reports.runScheduledReports({ now: at("2026-12-28T00:05") });
chk("LS.28", "วันถัดไป: เริ่มลองใหม่ และรายชื่อ \"ได้แล้ว\" ของวันก่อนไม่ถูกใช้", nextDay.failed === 1 && mails.filter((m) => m.to === "a@b.co").length === 2 && kept().delivered?.date === "2026-12-28", { nextDay, kept: kept() });
await reports.setReportSchedule(C, BOSS, { emails: ["new@b.co"] });
chk("LS.29", "เอาคนออกจากรายชื่อ: ที่อยู่ของเขาไม่ค้างในรายชื่อ \"ได้แล้ว\"", !JSON.stringify(settings()).includes("a@b.co"), kept());
world(); settings().member.reports.schedule.hour = 0; settings().member.reports.delivered = { date: "2026-12-20", emails: ["old@b.co"] };
await reports.runScheduledReports({ now: day });
chk("LS.30", "ส่งครบแล้ว: รายชื่อ \"ได้แล้ว\" ของวันเก่าถูกล้าง", !JSON.stringify(settings()).includes("old@b.co") && last() === "2026-12-27", kept());
world(); settings().member.reports.schedule.hour = 0; mailStatus = () => 422;
for (let h = 0; h < 8; h++) await reports.runScheduledReports({ now: at(`2026-12-27T0${h}:05`) });
await reports.setReportSchedule(C, BOSS, { emails: ["fixed@b.co"] }); mailStatus = () => 200;
chk("LS.31", "คนแก้รายชื่อหลังระบบหยุดลอง: วันเดียวกันส่งใหม่ได้", (await reports.runScheduledReports({ now: at("2026-12-27T09:05") })).sent === 1 && mails.at(-1)!.to === "fixed@b.co", { mails: mails.length, kept: kept() });
chk("LS.32", "ข้อสอบไม่แก้ค่าตั้งต้นร่วม", SCHEDULE.hour === 0 && SCHEDULE.emails.join() === "a@b.co" && SCHEDULE.lastSentDate === "2026-12-01", SCHEDULE);

// ═══ AS ═══
const V = "V-QRSTU7", V2 = "V-WXYZ23", CODE6 = "KLMNP4", QR = "qr-0123456789abcdef", OLD6 = "RSTUV8", PERSONAL = "PUB10-ZZTOP9", GC1 = "GC-48213377", SC1 = "SC-90215564";
const NOW = Date.now();
T = {
  appSystem: [["sys", "MEMBER"], ["rwd", "REWARD"], ["cpn", "COUPON"], ["pt", "POINT"]].map(([id, type]) => ({ id, tenantId: "t", type, name: id, active: true, settings: {}, createdAt: new Date(1) })),
  appSystemUnit: ["MEMBER:sys", "REWARD:rwd", "COUPON:cpn", "POINT:pt"].map((x) => { const [type, systemId] = x.split(":"); return { tenantId: "t", unitId: "ua", type, systemId }; }),
  businessUnit: [{ id: "ua", tenantId: "t", name: "สาขา ก", status: "ACTIVE", sortOrder: 0 }],
  customer: [{ id: "m1", tenantId: "t", memberSystemId: "sys", homeUnitId: "ua", name: "สมชาย", memberCode: "M1", partyId: "p1", status: "ACTIVE", tier: "MEMBER", tags: [], createdAt: new Date(1), lastActivityAt: null, spent12mSatang: BigInt(0), visits12m: 0, birthDate: null }],
  giftCard: [{ id: "g1", tenantId: "t", systemId: "sys", kind: "GIFT", number: GC1, initialSatang: 100, balanceSatang: 100, status: "ACTIVE", buyerCustomerId: "m1", ownerCustomerId: "m1", recipientContact: null, expiresAt: null, accountingDocId: null, saleId: null, vatTiming: "MONEY_VALUE", saleVatSatang: 0, preRegUseVat: null, createdAt: new Date(NOW) }],
  pointLedger: [{ id: "l1", tenantId: "t", systemId: "pt", customerId: "m1", unitId: "ua", delta: 5, type: "ADJUST", reason: `ชดเชย voucher ${V}`, refType: null, refId: null, createdAt: new Date(NOW) }],
  partyMergeCandidate: [{ id: "pair", tenantId: "t", partyAId: "p1", partyBId: "p2", status: "OPEN", reason: "ชื่อคล้าย", createdAt: new Date(NOW) }],
  voucher: [V, V2].map((code, i) => ({ id: `v${i}`, tenantId: "t", systemId: "sys", customerId: "m1", code, kind: "FIXED", value: 5000, config: {}, origin: "MANUAL", status: "ACTIVE", issuedAt: new Date(NOW), expiresAt: new Date(NOW + 9e8), usedAt: null, template: { name: "ลด 50" } })),
  reward: [{ id: "rw", tenantId: "t", systemId: "rwd", name: "แก้ว", kind: "ITEM" }],
  rewardRedemption: [[CODE6, QR], [OLD6, null]].map(([code, qrCode], i) => ({ id: `r${i}`, tenantId: "t", systemId: "rwd", rewardId: "rw", customerId: "m1", code, qrCode, status: "PENDING", pointsCost: 1, createdAt: new Date(NOW), expiresAt: new Date(NOW + 9e8) })),
  coupon: [["PUB10", false], [PERSONAL, true]].map(([code, perMemberCode], i) => ({ id: `c${i}`, tenantId: "t", systemId: "cpn", code, name: `คูปอง ${i}`, perMemberCode, saveToWallet: true, active: true, type: "FIXED", valueSatang: 100, startAt: null, endAt: null, applicableUnitIds: [], usedCount: 0, createdAt: new Date(NOW) })),
  memberActivity: [
    { id: "a1", tenantId: "t", customerId: "m1", module: "voucher", type: "VOUCHER_ISSUED", summary: `ได้รับ voucher "ลด 50" (${V}) หมดอายุ`, data: { code: V }, refType: "Voucher", refId: "v0", unitId: "ua", actorUserId: null, createdAt: new Date(NOW) },
    { id: "a2", tenantId: "t", customerId: "m1", module: "journey", type: "JOURNEY_RUN", summary: `ออก voucher: สำเร็จ (${V2})`, data: null, refType: null, refId: null, unitId: "ua", actorUserId: null, createdAt: new Date(NOW - 1) },
    { id: "a3", tenantId: "t", customerId: "m1", module: "pos", type: "NOTE", summary: `คืนเป็นเครดิตร้าน ${SC1} จากบัตร ${GC1} (เสื้อ V-NECK รุ่น SC-2000)`, data: null, refType: null, refId: null, unitId: "ua", actorUserId: null, createdAt: new Date(NOW - 2) },
  ],
  automationRule: [{ id: "j1", tenantId: "t", memberSystemId: "sys", scope: "MEMBER_JOURNEY", name: "วันเกิด", enabled: true, event: "x", trigger: {}, actions: [], conditions: null, holdoutPct: 0, createdAt: new Date(1), updatedAt: new Date(1), stats: null }],
  automationRun: [{ id: "run1", tenantId: "t", ruleId: "j1", customerId: "m1", parentRunId: null, stepIndex: null, isMain: true, status: "OK", detail: `ออก voucher: สำเร็จ (${V})`, startedAt: new Date(NOW), createdAt: new Date(NOW), finishedAt: new Date(NOW), payload: { steps: [{ note: V }] } }],
};
T.customer!.push({ ...T.customer![0], id: "m2", memberCode: "M2", partyId: "p2" });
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
const as = async (actor: Any, id: string, params: Any = {}, input: Any = {}) => JSON.stringify(actor === BOT || actor === AUTO ? await op(id).handler({ actor, params, input, requestId: "q", idempotencyKey: null }) : (await runOpAsActor(op(id), actor, { input, params, requestId: "q" })).data);
const KEY = memberApiKeyActor({ tenantId: "t", systemId: "sys", keyId: "k", keyName: "k", scopes: ["member.customer.read", "member.promo.read", "member.promo.manage", "member.loyalty.read", "member.settings.manage", "member.report.view", "member.giftcard.manage"] });
const APP = { ...mt.userActor("t", "sys", { role: "OWNER", unitAccess: ["*"], permissions: {} }, "o"), via: "app" };
const BOT = { ...mt.userActor("t", "sys", { role: "OWNER", unitAccess: ["*"], permissions: {} }, "o"), via: "assistant" };
const AUTO = { ...BOT, via: "mcp-auto" };
const inApp = async (id: string, params: Any = {}, input: Any = {}) => JSON.stringify(await MEMBER_APP_ACCESS.open[id].filter(JSON.parse(await as(APP, id, params, input)), { actor: APP, params, input }));
const SECRETS = [V, V2, CODE6, QR, OLD6, PERSONAL, GC1, SC1];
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
const gl = await as(BOT, "giftcards.list"), gk = await as(KEY, "giftcards.list");
chk("AS.16", "รายการบัตรของขวัญ (ผู้เรียก = AI): ไม่มีเลขบัตรเต็ม แถวและเลขปิดบังยังอยู่ · คีย์ API ของร้านได้เลขเต็มเท่าเดิม", leaks(gl).length === 0 && gl.includes('"g1"') && gl.includes("GC-****3377") && gk.includes(GC1), { gl, gk });
const gq = async (who: Any, q: string) => (await as(who, "giftcards.list", {}, { q })).includes('"g1"');
chk("AS.17", "ค้นบัตรของขวัญทาง AI: ส่วนของเลขไม่ตรงใบใด · เลขครบ (มี/ไม่มี GC-) ค้นได้ · คีย์ API ค้นบางส่วนได้เท่าเดิม", !(await gq(BOT, "GC-4")) && !(await gq(BOT, "4821337")) && !(await gq(BOT, "3377")) && (await gq(BOT, GC1.toLowerCase())) && (await gq(BOT, GC1.slice(3))) && (await gq(KEY, "4821")));
const cmp = await as(BOT, "members.duplicates.compare", { pairId: "pair" }), cmpKey = await as(APP, "members.duplicates.compare", { pairId: "pair" }), led = await as(BOT, "points.ledger", P);
chk("AS.18", "เทียบสมาชิกซ้ำ และสมุดแต้มทาง AI: ไม่มีโค้ดเต็มในไทม์ไลน์/เหตุผล · คนดูในแอปเห็นตามเดิม", leaks(cmp).length === 0 && cmp.includes("ได้รับ voucher") && cmpKey.includes(V) && leaks(led).length === 0 && led.includes("ชดเชย voucher"), { cmp: leaks(cmp), n: cmp.length, led });
const { agentSecretsOf, AGENT_SECRET_OPS, AGENT_CLEARED_OPS } = (await import("@/lib/modules/member/api/agent-secrets")) as Any;
const { CODE_IN_TEXT } = (await import("@/lib/modules/member/bearer-codes")) as Any;
const swap = (t: string) => t.replace(CODE_IN_TEXT, "#");
const REAL = ["V-ABC234", "V-ABCDE23456", "GC-00000000", "SC-12345678", "ใบ(V-QRSTU7)หมด", "เลขGC-48213377แล้ว"], PLAIN = ["V-NECK", "V-NECKS", "V-LINE", "SC-2000", "SC-20", "GC-1234", "V-ABC2345", "V-ABCD10", "GC-123456789", "GC-ABCDEFGH", "SC-20261", "SV-ABC234", "GC-****3377"];
const missed = REAL.filter((t) => swap(t) === t), over = PLAIN.filter((t) => swap(t) !== t);
chk("AS.19", "รูปโค้ดในข้อความ: โค้ดจริง (V- 6/10 ตัว · GC-/SC- 8 หลัก) ถูกปิด · คำธรรมดาไม่ถูกปิด", missed.length === 0 && over.length === 0, { missed, over });
const tl = await ai("member_activity", M);
chk("AS.20", "ไทม์ไลน์ทาง AI ที่มีเลข GC-/SC-: ปิดเลขบัตร คำ V-NECK และ SC-2000 ยังอ่านได้", !tl.includes(GC1) && !tl.includes(SC1) && tl.includes("V-NECK") && tl.includes("SC-2000") && tl.includes("คืนเป็นเครดิตร้าน"), tl);
const auto: [string, Any, string][] = [["wallet.get", P, "v0"], ["vouchers.list", {}, "v0"], ["vouchers.forMember", P, "v0"], ["rewards.redemptions.list", {}, "r0"], ["coupons.list", {}, "c1"], ["giftcards.list", {}, "g1"], ["members.activity", P, "ได้รับ voucher"], ["members.get", P, "ได้รับ voucher"]];
const loose: Any[] = [];
for (const [id, params, must] of auto) { const s = await as(AUTO, id, params); if (leaks(s).length || !s.includes(must)) loose.push([id, leaks(s)]); }
if ((await as(AUTO, "vouchers.list", {}, { q: V.slice(0, 5) })).includes('"v0"')) loose.push("vouchers.list ค้นบางส่วน");
if ((await as(AUTO, "giftcards.list", {}, { q: "4821" })).includes('"g1"')) loose.push("giftcards.list ค้นบางส่วน");
chk("AS.21", "AI ที่ทำทันทีไม่มีคนกด (mcp-auto): ถูกปิดเหมือน AI อื่นทุกคำสั่ง", loose.length === 0, loose);
const readIds: string[] = MEMBER_OPS.filter((o: Any) => o.kind === "read").map((o: Any) => o.id);
const cleared: string[] = (AGENT_CLEARED_OPS ?? []).flatMap((g: Any) => g.ops), hidden: string[] = AGENT_SECRET_OPS ?? [];
const unsorted = readIds.filter((id) => !cleared.includes(id) && !agentSecretsOf(id)), both = cleared.filter((id) => agentSecretsOf(id)), gone = [...cleared, ...hidden].filter((id) => !readIds.includes(id)), dup = cleared.filter((id, i) => cleared.indexOf(id) !== i);
chk("AS.22", `กวาดทะเบียน: คำสั่งอ่านทั้ง ${readIds.length} ตัวอยู่ในตารางตัวปิด หรือในรายชื่อ "ตรวจแล้วไม่คืนรหัส" อย่างใดอย่างหนึ่ง · ไม่มีชื่อค้าง · ทุกกลุ่มมีเหตุผล`, readIds.length > 90 && unsorted.length + both.length + gone.length + dup.length === 0 && (AGENT_CLEARED_OPS ?? []).every((g: Any) => g.why?.length > 5), { unsorted, both, gone, dup });
const quote = JSON.stringify(agentSecretsOf("wallet.quote")?.({ lines: [{ kind: "VOUCHER", ref: "v0", label: V }] }) ?? V);
chk("AS.23", "คิดส่วนลดทาง AI: voucher ที่ไม่มีชื่อ ป้ายไม่ใช่โค้ดเต็ม และยังอ้างด้วยรหัสใบได้", leaks(quote).length === 0 && quote.includes('"v0"'), quote);
const badDoc = ["vouchers.list", "giftcards.list"].filter((id) => { const o = op(id); return !/AI/.test(o.summary) || !/\bid\b/i.test(o.input.shape.q.description) || !/AI/.test(o.input.shape.q.description); });
chk("AS.24", "คำอธิบายช่อง q ของรายการ voucher/บัตร: บอกว่า AI เห็นแบบปิดบังและให้อ้างด้วย id", badDoc.length === 0, badDoc);

// ═══ รอบ 17ค — ข้อความอิสระ โค้ดที่พิมพ์เพี้ยน โค้ดที่ถูกตัดท้าย และคำสั่งที่เคยเคลียร์ผิด ═══
const TYPED = `ให้ ${V} หรือ v-wxyz23 · บัตร ${GC1} gc-4821 3377 · เครดิต ${SC1}`;
const typedLeaks = (s: string) => [...leaks(s), ...["v-wxyz23", "4821 3377"].filter((x) => s.includes(x))];
T.memberTierHistory = [{ id: "h1", tenantId: "t", customerId: "m1", fromTierDefId: null, toTierDefId: null, reason: "MANUAL", evidence: { reason: TYPED, spent: 5 }, byUserId: "o", approvalRequestId: null, createdAt: new Date(NOW) }];
T.memberReview = [{ id: "rv", tenantId: "t", systemId: "sys", customerId: "m1", customer: { id: "m1", name: "ก", memberCode: "M1" }, rating: 1, body: `แย่ ${TYPED}`, photoFileIds: [], status: "REPLIED", replyBody: `ขออภัย ${TYPED}`, hiddenReason: TYPED, refType: "PosSale", refId: "s", createdAt: new Date(NOW), submittedAt: new Date(NOW) }];
const seen = async (id: string, params: Any, must: string, input: Any = {}) => { const s = await as(BOT, id, params, input); return [typedLeaks(s), s.includes(must)] as const; };
const th = await seen("tiers.history", P, '"h1"'), rvl = await seen("reviews.list", {}, '"rv"'), rvg = await seen("reviews.get", { id: "rv" }, "ขออภัย");
chk("AS.25", "ประวัติระดับ และรีวิว (รายการ/รายใบ) ทาง AI: โค้ดในเหตุผล ข้อความลูกค้า คำตอบ และเหตุที่ซ่อน ถูกปิด · คีย์ API เห็นเท่าเดิม", [th, rvl, rvg].every(([l, ok]) => l.length === 0 && ok) && (await as(KEY, "tiers.history", P)).includes(V), { th, rvl, rvg });
unposted.push({ id: "g9", tenantId: "t", systemId: "sys", type: "SELL", giftCardId: "g1", number: GC1, satang: 100, soldAt: new Date(NOW), unitId: "ua", state: "dismissed", saleState: null, note: JSON.stringify({ why: `ลงมือแล้ว ${TYPED}`, reason: "rejected", attempts: 1, at: null }), moved: false });
const pend = await as(BOT, "giftcards.postings.pending", {}, { status: "dismissed" });
chk("AS.26", "รายการบัตรที่ยังไม่ลงบัญชีทาง AI: โค้ดในเหตุผลที่คนพิมพ์ถูกปิด แถวและเลขปิดบังยังอยู่", typedLeaks(pend).length === 0 && pend.includes('"g9"') && pend.includes("ลงมือแล้ว"), pend);
const bare = AGENT_SECRET_OPS.filter((id: string) => id !== "giftcards.list");
const open: string[] = [];
for (const id of [...bare, "giftcards.list"]) { const s = JSON.stringify(await agentSecretsOf(id)({ note: TYPED, items: [{ x: { y: [TYPED] } }], rows: [{ why: TYPED }] }, BOT)); if (typedLeaks(s).length) open.push(id); }
chk("AS.27", `ทุกคำสั่งในตารางตัวปิด (${AGENT_SECRET_OPS.length}): โค้ดในข้อความช่องใดชั้นใดก็ถูกปิด รวมคำสั่งที่มีตัวปิดเฉพาะช่อง`, open.length === 0, open);
chk("AS.28", "รายชื่อเคลียร์ทุกกลุ่มประกาศชัดว่าไม่มีข้อความอิสระ หรือไม่มีรหัส", AGENT_CLEARED_OPS.every((g: Any) => g.clear === "no-free-text" || g.clear === "no-code"), AGENT_CLEARED_OPS.filter((g: Any) => !g.clear).map((g: Any) => g.ops));
const mustHide = ["members.list", "members.search", "members.brief", "members.identities.list", "members.duplicates.list", "segments.list", "segments.get", "segments.members", "consents.get", "privacy.requests.list", "notifications.templates.list", "settings.get", "webhooks.list", "webhooks.deliveries", "reports.promotions", "reports.export", "reviews.summary", "campaigns.list", "campaigns.get", "journeys.get", "vouchers.templates.list"].filter((id) => !agentSecretsOf(id));
chk("AS.29", "คำสั่งที่คืนข้อความที่คนพิมพ์: อยู่ในตารางตัวปิด", mustHide.length === 0, mustHide);
T.customer![0]!.name = `ก ${V}`;
const ml = await ai("member_list", {});
chk("AS.30", "รายชื่อสมาชิกทาง AI: โค้ดที่พิมพ์ไว้ในชื่อถูกปิด รหัสสมาชิกอยู่ครบ", typedLeaks(ml).length === 0 && ml.includes('"M1"'), ml);
T.customer![0]!.name = "สมชาย";
// โค้ดที่ถูกตัดท้าย
const cutAt = (pad: number, code: string) => ({ id: `z${pad}`, tenantId: "t", customerId: "m1", module: "journey", type: "JOURNEY_STEP", summary: `Journey "${"ก".repeat(pad)}" — ออก voucher ให้สมาชิก (${code}) แล้ว`, data: null, refType: null, refId: null, unitId: "ua", actorUserId: null, createdAt: new Date(NOW - pad) });
const activity = T.memberActivity;
T.memberActivity = Array.from({ length: 30 }, (_, i) => cutAt(66 + i, i % 2 ? V : GC1));
/** ตัวอักษรของโค้ดที่เห็นต่อกันจากต้น (คำนำไม่นับ) */
const shows = (s: string) => Math.max(0, ...[V, GC1].flatMap((c) => Array.from({ length: c.length - 3 }, (_, k) => (s.includes(c.slice(0, 4 + k)) ? 4 + k - (c[1] === "-" ? 2 : 3) : 0))));
const cutAi = await ai("member_history", { ...M, take: 100 }), cutApps: string[] = [];
for (const row of T.memberActivity!) { const rows = T.memberActivity; T.memberActivity = [row]; cutApps.push(await inApp("members.get", P)); T.memberActivity = rows; }
const cutApp = cutApps.join();
chk("AS.31", "ชื่อ journey ยาวจนหัวเรื่องถูกตัดกลางโค้ดทุกตำแหน่ง: ไม่มีตัวอักษรของโค้ดหลุด ทั้งทาง AI และทางแอป", shows(cutAi) === 0 && shows(cutApp) === 0 && cutAi.includes("Journey") && cutApp.includes("Journey"), { ai: shows(cutAi), app: shows(cutApp) });
T.memberActivity = [{ ...cutAt(1, V), summary: `ออก voucher (${V.slice(0, 7)}…` }, { ...cutAt(2, V), summary: `คืนบัตร ${GC1.slice(0, 9)}…` }];
const oldCut = [await ai("member_history", M), await inApp("members.get", P)];
chk("AS.32", "ข้อความที่บันทึกแบบถูกตัดกลางโค้ดไว้แล้ว: ส่วนของโค้ดที่เหลือก็ถูกปิด", oldCut.every((s) => !s.includes(V.slice(0, 6)) && !s.includes(GC1.slice(0, 8)) && s.includes("ออก voucher")), oldCut);
T.memberActivity = activity!;
// รูปโค้ดที่คนพิมพ์
const said = (t: string) => agentSecretsOf("points.ledger")({ r: t }, BOT).r as string;
const TYPOS = ["v-qrstu7", "V QRSTU7", "V–QRSTU7", "V—QRSTU7", "V - QRSTU7", "v qrstu7", "gc-48213377", "GC 48213377", "GC–48213377", "GC-4821 3377", "gc 4821-3377", "GC48213377", "GC-1234 5678 บาท", "sc-90215564", "SC 9021 5564", "V-ABCDE23456", "v-abcde23456", "โค้ด PUB10-ZZTOP9", "คูปอง: PUB10-ZZTOP9"];
const WORDS = ["V-NECK", "v-neck เสื้อ", "V NECK", "SC-2000", "sc-2000 ราคา 1500 บาท", "SC-2000 1500 บาท", "SC-2000 1,500 บาท", "GC 1234 5000 บาท", "GC-1234 5,000 บาท", "โทร 0812345678", "โทร 081-234-5678", "SC โทร 0812345678", "SC 0812345678", "ยอด 48213377 บาท", "โค้ด SUMMER2026", "โค้ด SAVE-50", "INV-202612", "รุ่น WH-1000XM", "SONY-WH1000", "MV 234567", "ระดับ V 234567", "V SHIRTS", "2026-12-27", "/app/sys/abc/member"];
const kept17 = TYPOS.filter((t) => said(t) === t), broken = WORDS.filter((t) => said(t) !== t);
chk("AS.33", "โค้ดที่พิมพ์เล็ก ขีดยาว เว้นวรรค ไม่มีขีด และโค้ดคูปองเฉพาะคนหลังคำว่าโค้ด/คูปอง: ถูกปิด · คำธรรมดา เบอร์โทร ยอดเงิน เลขเอกสาร ไม่ถูกปิด", kept17.length === 0 && broken.length === 0, { kept17, broken: broken.map((t) => [t, said(t)]) });
// การ์ดยืนยัน: เครดิตร้านปิดเหมือนบัตร
const card = await mt.runMemberTool(WHO, "member_points_credit", { customerId: "m1", points: 5, reason: `คืนจาก ${SC1} กับ SC 9021 5564 ซื้อ SC-2000 1500 บาท` }).then((x: Any) => JSON.stringify([x.mode, x.summary, x.publicHead]), (e: Any) => `ERR ${e.message}`);
chk("AS.34", "การ์ดยืนยันของ AI: เลขเครดิตร้าน (SC-) ถูกปิดเหมือนเลขบัตร · รุ่นสินค้าและยอดเงินอ่านได้", !card.includes("90215564") && !card.includes("9021 5564") && card.includes("5564") && card.includes("SC-2000 1500 บาท"), card);
// แคมเปญกับโค้ดเฉพาะคน
const cc = (await import("@/lib/modules/member/api/campaign-coupon")) as Any;
const personal = await cc.knownCouponCode("t", "sys", PERSONAL), typedLow = await cc.knownCouponCode("t", "sys", PERSONAL.toLowerCase()), shared = await cc.knownCouponCode("t", "sys", "pub10");
chk("AS.35", "แคมเปญ: โค้ดเฉพาะคนไม่รับ ตอบเหมือนโค้ดที่ไม่มีจริง · โค้ดทั่วไปรับเหมือนเดิม", personal === null && typedLow === null && shared === "PUB10" && (await cc.unknownCouponCode("t", "sys", { couponCode: PERSONAL })) === (await cc.unknownCouponCode("t", "sys", { couponCode: "NOPE" })), { personal, typedLow, shared });
T.appSystem.push({ id: "mk", tenantId: "t", type: "MARKETING", name: "m", active: true, settings: {}, createdAt: new Date(1) });
T.mktCampaign = [PERSONAL, "PUB10"].map((couponCode, i) => ({ id: `cp${i}`, tenantId: "t", systemId: "mk", memberSystemId: "sys", name: `แคมเปญ ${i} ${V}`, status: "DRAFT", segmentJson: { memberSystemId: "sys", definition: { groups: [] } }, channels: ["LINE"], content: { line: `ใช้โค้ด ${couponCode} วันนี้` }, variantB: null, holdoutPct: 0, couponCode, attachVoucherTemplateId: null, scheduledAt: null, sentAt: null, createdAt: new Date(NOW), updatedAt: new Date(NOW) }));
const cps = await as(BOT, "campaigns.list"), cp0 = await as(BOT, "campaigns.get", { id: "cp0" }), cp1 = await as(BOT, "campaigns.get", { id: "cp1" }), cpk = await as(KEY, "campaigns.get", { id: "cp0" });
chk("AS.36", "แคมเปญเก่าที่มีโค้ดเฉพาะคนค้าง ทาง AI: ปิดทั้งช่องคูปอง ชื่อ และข้อความ · โค้ดทั่วไปอ่านได้ · คีย์ API เห็นเท่าเดิม", [cps, cp0].every((s) => leaks(s).length === 0 && s.includes('"cp0"')) && cp1.includes('"couponCode":"PUB10"') && cp1.includes("ใช้โค้ด PUB10 วันนี้") && cpk.includes(PERSONAL), { cps, cp0, cp1 });
// ปลายทาง webhook
const hook = async (url: string) => (await agentSecretsOf("webhooks.list")?.({ items: [{ id: "w", url }] }, BOT))?.items[0].url ?? url;
const h1 = await hook("https://u:pw@ex.co/hook/in?token=abc#k"), h2 = await hook("https://hooks.slack.com/services/T0/B1/abcdefghijklmnopqrstuvwx"), h3 = await hook("https://ex.co/member/hook");
const err1 = JSON.stringify(await agentSecretsOf("webhooks.deliveries")?.({ items: [{ lastError: "fetch https://ex.co/a?key=s3cret failed" }] }, BOT) ?? "s3cret");
chk("AS.37", "ปลายทาง webhook ทาง AI: ไม่มีผู้ใช้/รหัสผ่าน ค่าต่อท้าย และท่อนยาวแบบโทเคน · ชื่อเว็บและทางเดินธรรมดาอ่านได้", h1 === "https://ex.co/hook/in?…" && h2 === "https://hooks.slack.com/services/T0/B1/…" && h3 === "https://ex.co/member/hook" && !err1.includes("s3cret") && err1.includes("ex.co"), { h1, h2, h3, err1 });
// ค้นเลขบัตรทาง AI นับรวมกับการเช็คยอด
for (const k of Object.keys(buckets)) delete buckets[k];
let refused = 0, passed = 0;
for (let i = 0; i < 700 && refused === 0; i++) await as(BOT, "giftcards.list", {}, { q: `GC-${48210000 + i}` }).then(() => passed++, (e: Any) => { if (e.status === 429) refused = i; else throw e; });
const noQ = await as(BOT, "giftcards.list").then(() => true, () => false), byKey = await as(KEY, "giftcards.list", {}, { q: "4821" }).then(() => true, () => false);
const balance = await as(BOT, "giftcards.balance", { number: GC1 }).then(() => 200, (e: Any) => e.status);
chk("AS.38", "ค้นเลขบัตรทาง AI ซ้ำเกินเพดาน: ได้ 429 และใช้ถังเดียวกับการเช็คยอด · เปิดรายการโดยไม่ค้น และคีย์ API ไม่ถูกนับ", refused > 0 && passed > 0 && noQ && byKey && balance === 429, { refused, passed, noQ, byKey, balance });
// ผลหลังคนยืนยันของคำสั่งเขียนที่ออกโค้ด
const after17: Any[] = [];
for (const [id, data] of [
  ["vouchers.issue", { issued: [{ id: "v9", code: V }], count: 1 }], ["rewards.redeem", { redemptionId: "r9", code: CODE6, qrCode: QR, name: `แก้ว ${CODE6}`, status: "PENDING" }],
  ["coupons.issuePerMember", { ok: true, issued: 1, coupons: [{ customerId: "m1", couponId: "c9", code: PERSONAL }], note_th: `ออกโค้ด ${PERSONAL} แล้ว` }],
] as [string, Any][]) after17.push([id, mt.noteOf ? leaks(mt.noteOf(op(id), data)) : ["ไม่มีตัวให้ตรวจ"], mt.noteOf?.(op(id), data)]);
chk("AS.39", "ข้อความผลหลังคนยืนยัน (ออก voucher · แลกรางวัล · ออกโค้ดคูปองรายคน): ไม่มีโค้ด แม้ผลลัพธ์พกโค้ดมาในชื่อ/หมายเหตุ", after17.every(([, l, t]) => l.length === 0 && /เรียบร้อยแล้ว/.test(t)), after17);

console.log(`\nผ่าน ${n - fails.length}/${n}${fails.length ? ` · ตก ${fails.join(" ")}` : ""}`);
process.exit(fails.length ? 1 : 0);
