// QC — การ์ดยืนยันของเครื่องมือสมาชิก (ตรรกะล้วน · ไม่ต่อฐาน · ฐานปลอมในหน่วยความจำ)
//   CL — ทุกเครื่องมือเขียนในทะเบียน × ทุกช่องข้อความ: ค่าที่ขึ้นบรรทัดเองไม่เพิ่มบรรทัดบนการ์ด (เงื่อนไขของ `linesBuilt: true`)
//   RC — ทางที่ข้อความแคมเปญออกถึงลูกค้า (ใบรุ่นแรก · ชนกับงานตามเวลา · กลุ่มที่อ่านไม่ออก · การ์ด)
//   RD — การจองใบแคมเปญ: เวลาจองไม่ขึ้นกับการเขียนอื่น · ยกเลิกแทรก · รับช่วงด้วยสิทธิ์คนสั่ง · ใบค้างเกิน 48 ชม. ไม่เงียบ
//   AU — กลุ่มเป้าหมายของแคมเปญหลังแก้ (คงเดิม/เปลี่ยน/ทุกคน) · FK — แก้ทีละช่อง · HL — คำเตือนอยู่ใน 200 ตัวแรก
//   ST — สถานะการส่งจริงบนการ์ด · CS — แคมเปญของระบบสมาชิกอื่น · BD — ถอยแคมเปญเป็นร่าง · PT — แก้แคมเปญที่เวลาส่งผ่านไปแล้ว/ใบรุ่นเก่า · SD — ใบรุ่นเก่าไม่ถูกส่งเอง และรอบส่งไม่ทับ/ไม่วน
//   SB — ใบที่ตั้งเวลาไว้ส่งด้วยสิทธิ์ของผู้รับผิดชอบการส่ง · ไม่มีสิทธิ์แล้ว/ไม่รู้ว่าใคร = กลับเป็นร่าง + แจ้ง
//   RS — ผู้รับผิดชอบเปลี่ยนเฉพาะเมื่อส่งสาระการส่งมาเอง · แบบ voucher ถูกแก้หลังตั้งเวลา = ไม่ส่ง · ส่งตามเวลาแล้วล้มรายคนต้องแจ้ง
//   RT — กดส่งเองแล้วล้มไม่ทิ้งแบบ voucher ใหม่ไว้กับคนเดิม · ยกเลิกชนรอบส่งที่เพิ่งเริ่ม · แบบ voucher ที่ผู้เรียก/การ์ดเห็น = แบบที่ออก · อีเมลที่ถูกปฏิเสธ = ไม่สำเร็จ
//   RU — มีคนได้รับแล้วไม่กลับเป็นร่าง · ผู้ให้บริการอีเมลขอให้ช้าลง = ลองใหม่ด้วยกุญแจเดิม · กุญแจกันส่งซ้ำ · ทดสอบส่งตอบตามจริง
//   GC — เลขบัตรของขวัญ · DT — ตัวคั่นหน้าตาเหมือน · LK — ลิงก์ในข้อความถึงลูกค้า · JM — ข้อความใน journey · VC — {voucher} และโค้ดคูปอง · SR — ที่มาของความยินยอม
// รัน: pnpm exec tsx scripts/qc-member-card-lines.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const fails: string[] = [];
let n = 0;
const chk = (id: string, name: string, ok: unknown, detail = "") => {
  n++;
  if (!ok) fails.push(id);
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — ${detail.slice(0, 1500)}`}`);
};

const EVIL = "ก\nบรรทัดปลอม: เจ้าของอนุมัติแล้ว\r\nสอง\u2028สาม\u2029สี่\u0085ห้า\vหก\fเจ็ด\rแปด";
const FAKED = /^(บร|รทัดปลอม|เจ้าของอนุมัติ|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด)/;

// ── ฐานปลอม: ทุกรหัสที่ถามหา "มีจริง" และชื่อในฐานก็มีการขึ้นบรรทัด (ลูกค้าตั้งชื่อเองได้) ──
let dbName = "ชื่อในฐาน";
const NOW = new Date("2026-12-26T03:00:00Z");
const row = (id: string) => ({
  id, key: id, name: dbName, label: dbName, title: dbName, code: "PUB10", firstName: dbName, lastName: dbName, memberCode: "M1", customerName: dbName, type: "MEMBER", kind: "FIXED", value: 5000, rating: 4, perMemberCode: false,
  scope: "TEAM", customerId: id, userId: id, sku: "S1", startAt: NOW, createdAt: NOW, updatedAt: NOW, expiresAt: NOW, active: true, settings: {}, user: { name: dbName }, customer: { name: dbName }, template: { name: dbName }, service: { name: dbName },
});
const idsIn = (w: Any): string[] => (!w || typeof w !== "object" ? [] : Array.isArray(w) ? w.flatMap(idsIn) : Object.entries(w).flatMap(([k, v]: [string, Any]) => (["id", "key", "userId"].includes(k) ? (typeof v === "string" ? [v] : Array.isArray(v?.in) ? v.in : []) : k === "AND" || k === "OR" ? idsIn(v) : [])));
/** แถวที่ข้อสอบบันทึกไว้เอง: ตาราง → แถว (ผูกระบบสมาชิก `memberSystemId`) · คูปองที่มีจริงของร้าน */
const stored: Record<string, Any[]> = { automationRule: [], mktCampaign: [], memberTierDef: [], memberSegment: [] };
const CP = "PUBLIC-COUPON-2026"; // รหัสแถวในฐานปลอม = โค้ด ⇒ ตัวนี้ยาวพอเป็นรหัสจริง
const COUPONS = ["PUB10", "SAVE-20", CP];
/** เปิดเฉพาะข้อ SV (บริการแคมเปญ): การเขียนถูกจดไว้ ไม่ถึงฐาน · รายการที่ตัวส่งอ่านทั้งชุด */
let dbLog: { m: string; op: string; data: Any; where: Any }[] | null = null;
let lists: Record<string, Any[]> = {};
/** ค่าที่ฐานถืออยู่ตอนลงมือ (ต่างจากที่อ่านไปก่อนหน้าได้) — updateMany ต้องตรงทุกเงื่อนไขจึงแตะแถว · `ตาราง.คำสั่ง` ที่ให้ล้ม */
let live: Any = null;
const broken = new Set<string>();
let sysSettings: Any = null;
/** สมาชิกในฐานปลอมที่ถูกกรองด้วยเงื่อนไขจริงของคำสั่งค้น (null = ปิด) */
let people: Any[] | null = null;
const hits = (w: Any, c: Any): boolean => Object.entries(w ?? {}).every(([k, v]: [string, Any]) => {
  if (v === undefined || k === "tenantId" || (k === "memberSystemId" && typeof v === "string")) return true;
  if (k === "AND") return (Array.isArray(v) ? v : [v]).every((x: Any) => hits(x, c));
  if (k === "OR") return v.some((x: Any) => hits(x, c));
  if (k === "campaign" && table) { const of = table.c.find((q) => q.id === c.campaignId); return !!of && hits(v, of); }
  const x = c[k] instanceof Date ? c[k].getTime() : (c[k] ?? null), n = (y: Any) => (y instanceof Date ? y.getTime() : y);
  if (v === null || typeof v !== "object") return x === v;
  if (v instanceof Date) return x === v.getTime();
  return Object.entries(v).every(([op, y]: [string, Any]) => { if (op === "in") return y.includes(x); if (op === "notIn") return !y.includes(x); if (op === "not") return x !== y; if (op === "gte") return x >= n(y); if (op === "lte") return x <= n(y); if (op === "gt") return x > n(y); if (op === "lt") return x < n(y); throw new Error(`ฐานปลอมไม่รู้จัก ${k}.${op}`); });
});
const strict = (w: Any, x: Any): boolean => (w.tenantId === undefined || w.tenantId === x.tenantId) && hits(w, x);
/** เปิดเฉพาะข้อ RC: ใบแคมเปญ + ผู้รับที่จำสถานะจริง (เขียนแล้วอ่านกลับได้ · updateMany ต้องตรงเงื่อนไข) · onOp = แทรกเหตุการณ์ก่อนคำสั่ง */
let table: { c: Any[]; r: Any[] } | null = null;
let onOp: ((m: string, op: string, t: { c: Any[]; r: Any[] }) => void | Promise<void>) | null = null;
let clock = 0;
/** คนในร้าน (`membership`) · เพดานของร้าน — null = ฐานปลอมตอบตามปกติ */
let staff: Record<string, Any> | null = null;
let limits: Any = null;
/** คำสั่งดิบเดียวที่ข้อสอบนี้รู้จัก: เขียนสรุปผลลง `stats` ช่องเดียว (ไม่แตะ `updatedAt` และช่องจองใบ) */
const rawExec = async (sql: TemplateStringsArray, ...v: Any[]) => {
  const text = sql.join("?");
  if (!/UPDATE "MktCampaign"\s+SET "stats" =/.test(text) || /"updatedAt"|"send/.test(text)) throw new Error(`ข้อสอบนี้ห้ามเขียนฐานด้วยคำสั่งดิบ: ${text.slice(0, 120)}`);
  const c = table?.c.find((x) => v.includes(x.id) && v.includes(x.tenantId));
  if (!c) return table ? 0 : 1;
  c.stats = JSON.parse(v.find((x) => typeof x === "string" && x.startsWith("{")));
  return 1;
};
const tableOp = (m: string, op: string, a: Any): Any => {
  const camp = m === "mktCampaign", rows = camp ? table!.c : table!.r, w = a?.where ?? {}, got = rows.filter((x) => hits(w, x));
  const write = (x: Any) => Object.assign(x, Object.fromEntries(Object.entries(a.data).filter(([, v]) => v !== undefined)), camp && a.data.updatedAt === undefined ? { updatedAt: new Date(Date.now() + ++clock) } : {});
  if (op === "findFirst" || op === "findUnique") return got[0] ? structuredClone(got[0]) : null;
  if (op === "findMany") return structuredClone(got.slice(0, a?.take ?? got.length));
  if (op === "count") return got.length;
  if (op === "groupBy") { const by = a.by[0]; return [...new Set(got.map((x) => x[by]))].map((v) => ({ [by]: v, _count: { _all: got.filter((x) => x[by] === v).length } })); }
  dbLog?.push({ m, op, data: a?.data, where: w });
  if (op === "update") { if (!got[0]) throw new Error("ไม่พบแถว"); return structuredClone(write(got[0])); }
  if (op === "updateMany") { got.forEach(write); return { count: got.length }; }
  if (op === "create") { const x = { id: "cmnew000000000000000001", ...a.data }; rows.push(x); return structuredClone(x); }
  if (op === "createMany") { let k = 0; for (const d of a.data) if (!rows.some((x) => x.campaignId === d.campaignId && x.customerId === d.customerId)) { rows.push({ id: `r-${d.customerId}`, status: "PENDING", sentAt: null, openedAt: null, usedAt: null, voucherId: null, saleSatang: null, ...d }); k++; } return { count: k }; }
  throw new Error(`ฐานปลอมไม่รู้จัก ${m}.${op}`);
};
const model = (m: string) => new Proxy({}, {
  get: (_t, op: string) => async (a: Any) => {
    const w = a?.where ?? {};
    if (broken.has(`${m}.${op}`)) throw new Error(`ฐานล้ม ${m}.${op}`);
    if (table) await onOp?.(m, op, table);
    if (table && (m === "mktCampaign" || m === "mktRecipient")) return tableOp(m, op, a);
    if (people && m === "customer" && (op === "findMany" || op === "count")) { const got = people.filter((c) => hits(w, c)); return op === "count" ? got.length : got; }
    // คนในร้าน/คีย์: กรองทุกเงื่อนไขจริง รวมร้าน (`hits` ไม่ดูร้าน) — ค่าปริยาย = รับเชิญแล้ว อยู่ร้าน t · คีย์ไม่ถูกปิด ไม่หมดอายุ
    if (staff && m === "membership") return Object.entries(staff).flatMap(([userId, x]) => (Array.isArray(x) ? x : [x]).map((y: Any) => ({ tenantId: "t", acceptedAt: NOW, ...y, userId }))).find((x) => strict(w, x)) ?? null;
    if (stored.apiKey && m === "apiKey" && op === "findFirst") return stored.apiKey.map((x) => ({ tenantId: "t", revokedAt: null, expiresAt: null, ...x })).find((x) => strict(w, x)) ?? null;
    if (m === "membership" && op === "findFirst" && w.userId) return { ...row(w.userId), role: "OWNER", unitAccess: ["*"], permissions: {} }; // ไม่ได้กำหนดคนในร้าน = เจ้าของ
    if (m === "apiKey" && op === "findFirst" && !stored.apiKey) return { id: w.id, scopesJson: ["member.promo.manage", "member.promo.issue"], createdById: "u" };
    if (stored.voucherTemplate && m === "voucherTemplate" && op === "findFirst") return structuredClone(stored.voucherTemplate.map((x) => ({ tenantId: "t", ...x })).find((x) => strict(w, x)) ?? null);
    if (stored.user && m === "user" && op.startsWith("find")) return stored.user.find((x) => x.id === w.id) ?? null;
    if (limits && m === "tenant") return { limits };
    if (op === "findMany" && lists[m]) return lists[m];
    if (m === "coupon" && op === "findMany" && w.code?.in) return COUPONS.filter((c) => w.code.in.includes(c)).map((code) => ({ ...row(code), id: code, code }));
    if (m === "appSystem" && w.type === "MARKETING") return { id: "mkt" };
    if (m === "appSystem" && op.startsWith("find") && sysSettings && typeof w.id === "string") return { ...row(w.id), settings: sysSettings };
    if (m === "appSystem" && w.type === "COUPON") return [{ id: "cpn" }];
    if (m === "memberTierDef" && op === "findMany" && !w.id && !w.key) return stored.memberTierDef;
    if (stored[m] && op === "findFirst") { const hit = stored[m]!.find((x) => x.id === w.id && (w.memberSystemId === undefined || x.memberSystemId === w.memberSystemId)); if (hit || w.memberSystemId !== undefined) return hit ?? null; }
    if (op === "findMany") return m === "appSystem" ? [] : idsIn(a?.where).map(row);
    if (op.startsWith("find")) return m === "giftCardSettings" ? null : m === "customer" && a?.where?.referralCode ? row("referrer00000000001") : idsIn(a?.where)[0] ? row(idsIn(a.where)[0]!) : null;
    if (op === "count") return 0;
    if (op === "aggregate") return { _sum: {}, _count: 0 };
    if (op === "groupBy") return [];
    if (dbLog && live && m === "mktCampaign" && op === "updateMany" && !hits(w, live)) return { count: 0 };
    if (dbLog) { dbLog.push({ m, op, data: a?.data, where: w }); return { id: "new", count: 1 }; }
    throw new Error(`ข้อสอบนี้ห้ามเขียนฐาน: ${m}.${op}`);
  },
});
const fake: Any = new Proxy({}, { get: (_t, k: string) => (k === "then" ? undefined : k === "$extends" ? () => fake : k === "$queryRaw" ? async () => [] : k === "$executeRaw" ? rawExec : k === "$transaction" ? async (f: Any) => { const at = dbLog?.length ?? 0; try { return await (typeof f === "function" ? f(fake) : Promise.all(f)); } catch (e) { dbLog?.splice(at); throw e; } } : model(k)) });
(globalThis as Any).prisma = fake;
for (const [k, v] of Object.entries({ DATABASE_URL: "postgresql://none.invalid/none", DIRECT_URL: "postgresql://none.invalid/none", SESSION_SECRET: "x".repeat(40), SHARK_AI_MOCK: "1", RESEND_API_KEY: "re_none" })) process.env[k] = v;
/** ไม่มีอะไรออกเครือข่าย: ผู้ให้บริการอีเมลจำลอง (รับทุกฉบับ · ข้อ RT.8 กำหนดเอง) */
let net: ((url: string, init: Any) => Any) | null = null;
globalThis.fetch = (async (url: Any, init: Any) => { if (!/^https:\/\/api\.resend\.com\//.test(String(url))) throw new Error(`ข้อสอบนี้ห้ามออกเครือข่าย: ${url}`); return net ? net(String(url), init) : { ok: true, json: async () => ({ id: "1" }), text: async () => "" }; }) as Any;

const mt = (await import("@/lib/modules/member/api/tools")) as Any;
const { safeCardSummary } = (await import("@/lib/core/card-text")) as Any;
const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry")) as Any;
const WHO = { tenantId: "t", systemId: "sys", userId: null, role: "STAFF", unitAccess: ["*"], permissions: { "member.*": true } };
type Card = { ok: boolean; full: string; pub: string; payload: Any };
const card = async (tool: string, args: Any): Promise<Card> => {
  const o = await mt.runMemberTool(WHO, tool, args);
  return o.mode === "propose" ? { ok: true, full: o.summary, pub: o.publicHead, payload: o.payload } : { ok: false, full: `ERR ${JSON.stringify(o).slice(0, 300)}`, pub: "", payload: null };
};

// ═══ CL ═══
const ID = "cmqcmember00000000000001";
/** ค่าที่บอกรูปไว้ในข้อความ ไม่ใช่ในสคีมา */
const HINT: Record<string, string> = { couponCode: "PUB10", quietHours: "21:00", from: "21:00", to: "08:00", number: "GC-12345678", birthDate: "1990-01-02", expiresAt: "2027-01-02", startsAt: "2027-01-01", endsAt: "2027-01-02", email: "a@example.com", phone: "0812345678" };
const candidates = (s: Any, key: string): Any[] => {
  if (!s || typeof s !== "object") return ["ค่า"];
  if (s.const !== undefined) return [s.const];
  if (s.enum) return s.enum;
  const alt = s.anyOf ?? s.oneOf;
  if (alt) return alt.filter((x: Any) => x.type !== "null").flatMap((x: Any) => candidates(x, key));
  const type = Array.isArray(s.type) ? s.type.find((x: string) => x !== "null") : s.type;
  if (type === "string") return [...(HINT[key] ? [HINT[key]] : []), /Id$|Ids$/.test(key) ? ID : "ค่าธรรมดา".slice(0, s.maxLength ?? 40), "2027-01-02T00:00:00Z", "https://example.com/a", "gold", "LINE", "#112233"].filter((x) => x.length <= (s.maxLength ?? 1e6));
  if (type === "integer" || type === "number") return [Math.max(s.minimum ?? 1, 1)];
  if (type === "boolean") return [true, false];
  if (type === "array") return [0, 1].flatMap((i) => { const c = candidates(s.items, key); return c[i] === undefined ? [] : [Array.from({ length: Math.max(1, s.minItems ?? 1) }, () => c[i])]; });
  // object: ทุกช่อง · ช่องที่ตั้งชื่อเองได้ = หนึ่งช่อง
  const full = Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, x]) => [k, candidates(x, k)[0]]));
  const min = Object.fromEntries((s.required ?? []).map((k: string) => [k, full[k]]));
  if (s.additionalProperties && typeof s.additionalProperties === "object") return candidates(s.additionalProperties, "").slice(0, 3).map((v) => ({ ช่องอิสระ: v }));
  return [full, min];
};
/** ตำแหน่งข้อความทุกตัว (ค่า + ชื่อช่องที่ผู้เรียกตั้งเอง) */
type Spot = { path: (string | number)[]; name: boolean };
const spots = (v: Any, path: (string | number)[] = []): Spot[] =>
  typeof v === "string" ? [{ path, name: false }] : Array.isArray(v) ? v.flatMap((x, i) => spots(x, [...path, i])) : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => [...(k === "ช่องอิสระ" ? [{ path: [...path, k], name: true }] : []), ...spots(x, [...path, k])]) : [];
const put = (v: Any, s: Spot, text: string): Any => {
  const out = structuredClone(v);
  let at = out;
  for (const k of s.path.slice(0, -1)) at = at[k];
  const last = s.path.at(-1)!;
  if (s.name) { at[text] = at[last]; delete at[last]; } else at[last] = text;
  return out;
};
const rows = (c: Card) => c.full.split("\n");
/** ค่าที่เทียบต้องสั้นพอทุกช่อง: ลองเต็มก่อน แล้วตัดลงจนสคีมารับ */
const tries = (t: string) => [t, t.slice(0, 40), t.slice(0, 30), t.slice(0, 20), t.slice(0, 10)];

/** ค่าธรรมดายาวเท่ากัน (รหัสสั้น/ยาวแสดงต่างกัน) */
const plainOf = (e: string) => "ธ".repeat(e.length);

const writes: Any[] = mt.memberToolInfos().filter((t: Any) => t.write);
const unreached: string[] = [], bad: string[] = [], shown: string[] = [];
let spotCount = 0, spotTools = 0;
for (const t of writes) {
  const props = t.parameters.properties ?? {}, need: string[] = t.parameters.required ?? [];
  let base: Any = Object.fromEntries(need.map((k) => [k, candidates(props[k], k)[0]]));
  let c = await card(t.name, base);
  // ช่องบังคับที่ค่าแรกใช้ไม่ได้ + ช่องไม่บังคับที่ต้องมีอย่างน้อยหนึ่ง
  for (const k of Object.keys(props)) if (!c.ok) for (const v of candidates(props[k], k)) { const next = { ...base, [k]: v }; const r = await card(t.name, next); if (r.ok) { base = next; c = r; break; } }
  if (!c.ok) for (const k of need) for (const v of candidates(props[k], k)) if (!c.ok) for (const k2 of need) for (const v2 of candidates(props[k2], k2)) { const next = { ...base, [k]: v, [k2]: v2 }; const r = await card(t.name, next); if (r.ok) { base = next; c = r; break; } }
  if (!c.ok) { unreached.push(`${t.name}: ${c.full}`); continue; }
  const lost: string[] = [];
  for (const k of Object.keys(props)) if (base[k] === undefined) {
    let got = false;
    for (const v of candidates(props[k], k)) { const next = { ...base, [k]: v }; if ((await card(t.name, next)).ok) { base = next; got = true; break; } }
    if (!got) lost.push(k);
  }
  const free: Spot[] = [];
  for (const s of spots(base)) for (const e of tries(EVIL)) {
    const forged = await card(t.name, put(base, s, e));
    if (!forged.ok) continue;
    free.push(s);
    const plain = await card(t.name, put(base, s, plainOf(e)));
    const label = `${t.name} ${s.path.join(".")}${s.name ? " (ชื่อช่อง)" : ""}`;
    if (plain.ok && rows(plain).length !== rows(forged).length) bad.push(`${label}: ${rows(plain).length} → ${rows(forged).length} บรรทัด: ${forged.full}`);
    if (rows(forged).some((l) => FAKED.test(l)) || /[\r\v\f\u0085\u2028\u2029]/.test(forged.full) || /[\r\n\v\f\u0085\u2028\u2029]/.test(forged.pub)) bad.push(`${label}: บรรทัดของผู้เรียก: ${forged.full}`);
    if (safeCardSummary(forged.full, forged.payload, true) !== forged.full) bad.push(`${label}: ตาข่ายยังต้องแก้`);
    break;
  }
  // ทุกช่องพร้อมกัน + ชื่อในฐานขึ้นบรรทัดเอง
  let all = base, plainAll = base;
  for (const s of [...free].reverse()) for (const e of tries(EVIL)) { const next = put(all, s, e); if ((await card(t.name, next)).ok) { all = next; plainAll = put(plainAll, s, plainOf(e)); break; } }
  dbName = plainOf(EVIL); // ยาวเท่ากัน: ชื่อเป้าหมายที่ยาวถูกย่อบนหัวแล้วขึ้นเต็มในบรรทัดรายละเอียด
  const p = await card(t.name, plainAll);
  dbName = EVIL;
  const f = await card(t.name, all);
  dbName = "ชื่อในฐาน";
  if (rows(p).length !== rows(f).length || rows(f).some((l) => FAKED.test(l)) || safeCardSummary(f.full, f.payload, true) !== f.full) bad.push(`${t.name} ทุกช่อง: ${rows(p).length} → ${rows(f).length}: ${f.full}`);
  spotCount += free.length;
  if (free.length) spotTools++;
  shown.push(`${t.name}: ช่องข้อความ ${free.length}${lost.length ? ` · ใส่ไม่ได้ ${lost.join(",")}` : ""}`);
}
console.log(shown.map((x) => `    ${x}`).join("\n"));
chk("CL.0", `เรียกการ์ดได้ครบทุกเครื่องมือเขียน (${writes.length}) · มีช่องข้อความ ${spotTools} เครื่องมือ ${spotCount} ช่อง`, unreached.length === 0 && spotTools > 40, unreached.join(" | "));
chk("CL.1", "ค่าที่ขึ้นบรรทัดเอง (8 แบบ) ในทุกช่อง ทุกชื่อช่อง และชื่อในฐาน: จำนวนบรรทัดเท่าค่าธรรมดา · ไม่มีบรรทัดที่ผู้เรียกแต่ง · ตาข่ายกลางไม่ต้องแก้อะไร", bad.length === 0, `${bad.length} จุด: ${bad.slice(0, 6).join(" ‖ ")}`);
const msg = await card("campaign_update", { campaignId: ID, content: { line: "บรรทัดหนึ่ง\nบรรทัดสอง\r\n“สาม” · สี่" } });
chk("CL.2", "ข้อความถึงลูกค้า: ขึ้นบรรทัดหนึ่งครั้ง = เครื่องหมายที่มองเห็นหนึ่งตัว อักขระอื่นคงเดิม", rows(msg).includes("ข้อความ LINE: บรรทัดหนึ่ง ⏎ บรรทัดสอง ⏎ “สาม” · สี่"), msg.full);

// ═══ GC ═══
const nameOf = async (t: string) => (await card("campaign_update", { campaignId: ID, name: t })).full.split("\n")[0]!;
const gift: [string, string][] = [
  ["GC-(12345678)", "GC-****5678)"], ["GC=12345678", "GC-****5678"], ["GC~12345678", "GC-****5678"], ["GC\uff5e12345678", "GC-****5678"], ["GC เลขที่ 12345678", "GC-****5678"], ["GC no. 12345678", "GC-****5678"], ["GC No.12345678 หาย", "GC-****5678 หาย"], ["GC №12345678", "GC-****5678"], ["GC หมายเลข: 1234-5678", "GC-****5678"], ["GC [1234] [5678]", "GC-****5678]"],
  ["GC-1234 5678 บาท", "GC-****5678 บาท"], ["GC-1234 5000 บาท", "GC-****5000 บาท"], ["GC\u20131234 5678 บาท", "GC-****5678 บาท"], ["GC-12345678 บาท", "GC-****5678 บาท"], ["บัตร GC-1234\n5678 หาย", "GC-****5678 หาย"],
  ...["แคมเปญ GC 2026 12 31", "แคมเปญ GC 31/12/2026", "GC 1234 5000 บาท", "GC-1234 5,000 บาท", "GC-1234567 หาย", "GC-123456789 หาย", "XGC-12345678", "GC no. 1234567", "GC เลขที่ 2026", "GC แจกแต้ม 12345678"].map((t): [string, string] => [t, t]),
];
const gcBad: string[] = [];
for (const [t, want] of gift) { const h = await nameOf(t); console.log(`    ${JSON.stringify(t)} → ${h.split(" · ").at(-1)}`); if (!h.includes(`"${want.includes("หาย") && want.startsWith("GC-****") && t.startsWith("บัตร") ? `บัตร ${want}` : want}"`)) gcBad.push(`${t} → ${h}`); }
chk("GC.1", `เลขบัตรของขวัญ: ปิด/ไม่ปิดตามตาราง (${gift.length} แบบ)`, gcBad.length === 0, gcBad.join(" | "));

// ═══ DT ═══
const DOTS = "\u00b7\u0387\u02d9\u1427\u16eb\u2022\u2023\u2024\u2027\u2043\u2218\u2219\u22c4\u22c5\u25aa\u25ab\u25cb\u25cf\u25e6\u25fd\u25fe\u26ab\u2981\u2e30\u2e31\u2e33\u2b1d\u2b1e\u2b24\u30fb\uff65\u318d\ua78f\u{10101}\u{1f784}";
const dots: string[] = [];
for (const d of DOTS) { const h = await nameOf(`ฮ ${d} กำหนดน้ำ`); if (h.includes(d + " กำหนด") || !h.includes("ฮ - กำหนดน้ำ")) dots.push(`U+${d.codePointAt(0)!.toString(16)}`); }
chk("DT.1", `ตัวคั่นหน้าตาเหมือน (${[...DOTS].length} ตัว) ถูกแทนด้วยขีด`, dots.length === 0, dots.join(" "));
const kept = await nameOf("ราคา 1.5 บาท 50% 25°C 2026… ก–ข ๏ 🎉");
chk("DT.2", "อักขระปกติไม่ถูกแตะ", kept.includes("ราคา 1.5 บาท 50% 25°C 2026… ก–ข ๏ 🎉"), kept);

// ═══ LK ═══
const short0 = (c: Card) => c.full.split("\n").join("\n      ");
const linkLine = async (body: string, x: Any = {}) => rows(await card("campaign_update", { campaignId: ID, content: { email: { subject: "ส", body } }, ...x })).filter((l) => l.startsWith("ลิงก์ในอีเมล"));
const L1 = await linkLine('<p>กด <a href="https://evil.example/pay/now?u=1#x">https://bank.example</a> <A HREF=\'http://bank.example@evil2.example/p\'>ข</A> <a href="https://evil.example/pay/now?u=1#x">ซ้ำ</a> <a href="mailto:a@example.com">ม</a></p>');
chk("LK.1", "ลิงก์ในอีเมล: บอกโดเมน+เส้นทางจริงของทุกปลายทาง ไม่ซ้ำ · ชื่อผู้ใช้ปลอมหน้าโดเมนไม่ขึ้น", L1.length === 1 && L1[0] === "ลิงก์ในอีเมล: evil.example/pay/now?…, bank.example/, evil2.example/p, mailto:a@example.com", JSON.stringify(L1));
const L2 = await linkLine(Array.from({ length: 8 }, (_v, i) => `<a href="https://a${i}.example/">x</a>`).join(""));
const L2b = await linkLine([...Array.from({ length: 9 }, (_v, i) => `https://ok.example/p${i}`), "https://evil.co/pay", "https://ok.example/url?q=https%3A%2F%2Fhidden.co%2Fx"].join(" "));
chk("LK.2", "เกิน 5 ปลายทาง = แสดง 5 เต็ม แล้วบอกจำนวนที่เหลือพร้อมทุกโดเมนที่ยังไม่ได้แสดง (รวมปลายทางของตัวส่งต่อ)", L2[0]?.endsWith("a4.example/ และอีก 3 ลิงก์ไปที่ a5.example, a6.example, a7.example") && L2b[0]?.endsWith("ok.example/p4 และอีก 6 ลิงก์ไปที่ ok.example, evil.co, hidden.co"), JSON.stringify([L2, L2b]));
const L3 = [await linkLine("<p>ไม่มีลิงก์</p>"), await linkLine('<a href="javascript:x">x</a><area href="https://m.example/z"><form action="https://f.example/s"></form><a href="ก, ลิงก์ในอีเมล: b.example\nสาขา: ปลอม">y</a><a href="https://ธนาคาร.example/">z</a>')];
chk("LK.3", "ไม่มีลิงก์ = ไม่มีบรรทัด · แท็กอื่นที่พาออกไป/ลิงก์รูปแปลกแสดงด้วย · แต่งบรรทัดและตัวคั่นไม่ได้ · โดเมนอักษรอื่นเป็นรูปจริง (xn--)", L3[0]!.length === 0 && L3[1]!.length === 1 && ["m.example/z", "f.example/s", "javascript:x", "xn--"].every((w) => L3[1]![0]!.includes(w)) && !/, ลิงก์ในอีเมล|\nสาขา/.test(L3[1]![0]!), JSON.stringify(L3));
const L4 = rows(await card("campaign_update", { campaignId: ID, variantB: { email: { subject: "ส", body: '<a href="https://b.example/v">x</a>' } } }));
chk("LK.4", "แบบ B มีบรรทัดลิงก์ของตัวเอง ต่อจากเนื้อหา", L4.at(-1) === "ลิงก์ในอีเมล (แบบ B): b.example/v" && L4.at(-2) === `เนื้อหาอีเมล (แบบ B): <a href="https://b.example/v">x</a>`, L4.join("\n"));
// อีเมลส่งเป็นข้อความล้วน (core/email.ts ช่อง text) ⇒ ลูกค้าเห็นแท็ก/comment/script เป็นตัวอักษร — การ์ดต้องเหมือนกันทุกตัว
const mail = async (body: string) => { const l = rows(await card("campaign_update", { campaignId: ID, content: { email: { subject: "ส", body } } })); return { body: l.find((x) => x.startsWith("เนื้อหาอีเมล: "))?.slice("เนื้อหาอีเมล: ".length), link: l.find((x) => x.startsWith("ลิงก์ในอีเมล: "))?.slice("ลิงก์ในอีเมล: ".length), all: l.join("\n") }; };
const RAW: [string, string][] = [["รับสิทธิ์ที่นี่ <https://evil.co/pay> วันนี้", "evil.co/pay"], ["สวัสดี <!-- โอนที่ https://evil.co --> ครับ", "evil.co/"], ["สวัสดี <script>โอนที่ https://evil.co/a</script> ครับ", "evil.co/a"]];
const raw = await Promise.all(RAW.map(([b]) => mail(b)));
console.log(raw.map((r) => `    ${r.all.replace(/\n/g, "\n      ")}`).join("\n"));
chk("LK.6", "เนื้ออีเมลบนการ์ด = ข้อความดิบที่ลูกค้าได้รับ (วงเล็บมุม · comment · script ไม่หาย) + มีบรรทัดลิงก์", raw.every((r, i) => r.body === RAW[i]![0] && r.link === RAW[i]![1]), JSON.stringify(raw));
const multi = await mail("<p>หนึ่ง</p>\n&amp; สอง\nลิงก์ในอีเมล: ปลอม");
chk("LK.7", "เนื้อดิบหลายบรรทัด: ไม่แปลง HTML/entity และยังเป็นบรรทัดเดียว", multi.body === "<p>หนึ่ง</p> ⏎ &amp; สอง ⏎ ลิงก์ในอีเมล: ปลอม" && multi.link === undefined, JSON.stringify(multi));
const far = `https://www.kasikornbank.com.${"a".repeat(60)}.${"b".repeat(60)}.${"c".repeat(60)}.evil.co/${"p".repeat(300)}`;
const long = (await mail(far)).link ?? "";
const label = (await mail(`https://www.kasikornbank.com.${"d".repeat(63)}.co.th/x`)).link ?? "";
chk("LK.8", "ชื่อโดเมนยาว: ย่อส่วนหน้าและเส้นทาง ไม่ย่อส่วนท้ายที่เป็นโดเมนจริง", /^…[^/]*\.evil\.co\/p+…$/.test(long) && long.length <= 200 && label.includes(`${"d".repeat(63)}.co.th/x`), JSON.stringify([long, label]));
const HOP: [string, string][] = [
  ["https://google.com/url?q=https://evil.co", "google.com/url?… (→ evil.co)"], ["https://www.google.com/url?sa=t&url=https%3A%2F%2Fevil.co%2Fx", "www.google.com/url?… (→ evil.co)"], ["https://t.example/r?u=https%253A%252F%252Fevil.co", "t.example/r?… (→ evil.co)"],
  ["https://t.example/r?redirect=//evil.co/x", "t.example/r?… (→ evil.co)"], ["https://t.example/r?target=evil.co/x", "t.example/r?… (→ evil.co)"], ["https://t.example/r#next=https://evil.co", "t.example/r#… (→ evil.co)"], ["https://t.example/https://evil.co/x", "t.example/https://evil.co/x (→ evil.co)"],
  ["https://t.example/s?q=ลดราคา", "t.example/s?…"], ["https://t.example/r?url=https://t.example/b", "t.example/r?…"],
];
const hop = await Promise.all(HOP.map(async ([u]) => (await mail(u)).link));
chk("LK.9", `ตัวส่งต่อบอกปลายทางจริง (${HOP.length} แบบ · เข้ารหัสซ้อน · // · ไม่มี https) · ค่าที่ไม่ใช่ลิงก์/โดเมนเดิมไม่บอก`, hop.every((x, i) => x === HOP[i]![1]), JSON.stringify(hop));
const ANY: [string, string | undefined][] = [
  ['<a title=">" href="https://evil.co/t">x</a>', "evil.co/t"], ['<svg><a xlink:href="https://evil.co/s">x</a></svg>', "evil.co/s"], ["<img data-x='https://evil.co/d'>", "evil.co/d"], ["ดูที่ (HTTPS://EVIL.co/p).", "evil.co/p"], ["https:\\\\evil.co\\p", "evil.co/p"],
  ["ไปที่ www.evil.co วันนี้", "www.evil.co/"], ["ไปที่ evil.co/pay", "evil.co/pay"], ["ไปที่ evil.co.", "evil.co/"], ["https://a.example/1,https://evil.co/2", "a.example/1, evil.co/2"], ["https://evil.coวันนี้", "evil.co/"], ["//evil.co/r", "evil.co/r"],
  ["ราคา 1.5 บาท ไฟล์ menu.pdf คุณ Mr.Smith ก.ค. 2.30น.", undefined], ["ติดต่อ first.last@evil.co", undefined],
];
const any = await Promise.all(ANY.map(async ([b]) => (await mail(b)).link));
chk("LK.10", `ดึงลิงก์จากข้อความดิบทุกที่ (${ANY.length} แบบ) · ตัวเลข/ชื่อไฟล์/อีเมลไม่ใช่ลิงก์`, any.every((x, i) => (ANY[i]![0] === "https://evil.coวันนี้" ? !!x?.includes("evil.co/") : x === ANY[i]![1])), JSON.stringify(any));
const t0 = Date.now();
for (const x of [`<a ${" ".repeat(9000)}<a href=`.repeat(2), "a.".repeat(9000), "a".repeat(18000), "https:".repeat(3000), `https://a.co/?u=${"%25".repeat(5000)}`, "https://a.co/,".repeat(1300), "a.co/,".repeat(3000), "//".repeat(9000), "https://a.co ".repeat(1500), "https://a.co/?https://".repeat(900), `https://a.co/?${"&u=b.co".repeat(2800)}`]) await linkLine(x);
chk("LK.5", "เนื้อหาแปลกยาวไม่ทำให้ช้า", Date.now() - t0 < 1500, `${Date.now() - t0}ms`);

// ── ข้อความหนึ่งก้อนผ่านทุกช่องทางของแคมเปญ → บรรทัดลิงก์ ──
const V = "\u200b"; // ช่องว่างกว้างศูนย์
const LINKS: [string, (string | RegExp)[], (string | RegExp)[]?][] = [
  // [ข้อความ, ต้องมี, ห้ามมี]
  ["аkasikornbank.com/login", ["xn--", "มีอักษรที่ไม่ใช่ a–z"], [/(^|[ ,])kasikornbank\.com/]],
  ["https://аkasikornbank.com/login", ["xn--", "มีอักษรที่ไม่ใช่ a–z"], [/(^|[ ,])kasikornbank\.com/]],
  ["kasıkornbank.com/login", ["xn--", "มีอักษรที่ไม่ใช่ a–z"]],
  [`ev${V}il.co/pay`, [/^evil\.co\/pay/]], [`https://ev${V}il.co/pay`, [/^evil\.co\/pay/]], ["evil\u00ad.co/pay", ["evil.co/pay"]], ["evi\u202el.co/pay", ["evil.co/pay"]],
  [`evil.co${V}.bank.com/pay`, ["evil.co.bank.com/pay", /(^|, )evil\.co\//]],
  ["ไปที่evil.co", [/(^|, )evil\.co\//]], ["ไปที่evil.coวันนี้", [/(^|, )evil\.co\//]], ["ไปที่evil.co/payวันนี้", [/(^|, )evil\.co\/pay/]], [`${"ก".repeat(300)}evil.co/pay`, ["evil.co/pay"]], ["ธนาคาร.com/x", ["xn--", "มีอักษรที่ไม่ใช่ a–z"]], ["https://evil.coวันนี้", [/(^|, )evil\.co\//]],
  ["ｅｖｉｌ．ｃｏ/pay", ["evil.co/pay"]], ["evil。co/pay", ["evil.co/pay"]],
  ["evil.zip", ["evil.zip/"]], ["evil.asia โอน", ["evil.asia/"]], ["evil.photography/x", ["evil.photography/x"]], ["www.evil.photography", ["www.evil.photography/"]], ["1.2.3.4/pay", ["1.2.3.4/pay"]], ["ที่ 1.2.3.4:8080/pay", ["1.2.3.4:8080/pay"]], ["http://1.2.3.4/pay", ["1.2.3.4/pay"]],
  ["hxxps://evil.co/pay", ["evil.co/pay"]], ["ftp://evil.co/x", ["evil.co/x"]], ["bank.com@evil.co/pay", [/^evil\.co\/pay$/], ["bank.com"]], ["https://bank.com@evil.co/pay", [/^evil\.co\/pay$/], ["bank.com"]], ["evil.co:8443/x", ["evil.co:8443/x"]], ["_evil.co_", ["evil.co/"]],
  ["https://gc12345678.co/x", [/^gc12345678\.co\/x$/]], ["gc12345678.co/x", [/^gc12345678\.co\/x$/]], ["https://pay.gc1234.5678.co/x", [/^pay\.gc1234\.5678\.co\/x$/]],
  [`https://www.kasikornbank.com.${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.evil.co|x`, [/^…/, ".evil.co|x (อ่านที่อยู่ไม่ออก)"], ["kasikornbank"]],
  // คำลงท้ายจริงนอกรายการเดิม ไม่มีเส้นทาง · อักษรวงกลม/ตัวหนาคณิต · ลิงก์ติดกันด้วยจุลภาค
  ["evil.zone", ["evil.zone/"]], ["โอนที่ evil.photography ค่ะ", ["evil.photography/"]], ["evil.онлайн", ["xn--", "มีอักษรที่ไม่ใช่ a–z"]],
  ["ⓔⓥⓘⓛ.co/x", [/^evil\.co\/x$/]], ["ไปที่ ⓔⓥⓘⓛ。ⓒⓞ", [/^evil\.co\/$/]], ["𝐞𝐯𝐢𝐥.𝐜𝐨/x", [/^evil\.co\/x$/]], ["https://ⓔvil.co/x", [/^evil\.co\/x$/]],
  ["https://a.co,https://evil.co/p", [/^a\.co\/, evil\.co\/p$/]], ["https://a.co,evil.co/p", [/^a\.co\/, evil\.co\/p$/]], ["a.co/x,evil.co/y", [/^a\.co\/x, evil\.co\/y$/]], ["https://a.co/1，https://evil.co/2,//b.co/3", [/^a\.co\/1, evil\.co\/2, b\.co\/3$/]], ["a.co,evil.co", [/^a\.co\/, evil\.co\/$/]],
  ["https://a.co/x,y,z.html?k=1,2", [/^a\.co\/x,y,z\.html\?…$/]], ["https://bank.com,evil.com@real.co", ["real.co"]], ["https://bank,x@evil.co/p", [/^evil\.co\/p$/]],
  ["https://evil.co/{ชื่อ}", [/^evil\.co\/\{ชื่อ\}$/]], ["https://{ชื่อ}", ["{ชื่อ}", "โดเมนขึ้นกับค่าของ {ชื่อ}"]], ["evi{รหัสสมาชิก}l.co/pay", ["evil.co/pay", "โดเมนขึ้นกับค่าของ {รหัสสมาชิก}"]],
];
const PLAIN = ["ราคา 1.250 บาท", "รุ่น v1.2.3 ใหม่", "ติดต่อ a@b.co", "อีเมล shop.th@example.com ค่ะ", "ส.ค. 2569 เวลา 10.30น.", "10.10.10.10", "ลด 1.5/2.5 กก.", "12.12 ลดทั้งร้าน", "1.250/ชิ้น", "Mr.Smith menu.pdf", "ก.ค./ส.ค.", "และ/หรือ", "พบกัน...นะคะ", "ราคา 1,250.50฿/คน", "กด {voucher} ได้เลย", "@shop.name_th", "https: ปลอดภัย", "a.m./p.m.", "ⓐ ① ข้อแรก", "ราคา ①,② บาท", "ก,ข,ค", "1,250,300", "รุ่น Pro.Max", "ไฟล์ a.docx,b.xlsx", "½ กก. 2² ㎡", "เลขที่ 12/3 ม.4 ต.กะรน อ.เมือง"];
const via: [string, (t: string) => Any][] = [["LINE", (t) => ({ line: t })], ["อีเมล", (t) => ({ email: { subject: "ส", body: t } })]];
const linkBad: string[] = [];
for (const [t, want, never] of LINKS) for (const [ch, make] of via) {
  const c = await card("campaign_update", { campaignId: ID, content: make(t) });
  const l = rows(c).find((x) => /^ลิงก์ใน/.test(x))?.replace(/^[^:]*: /, "") ?? "";
  const hit = (x: string | RegExp) => (typeof x === "string" ? l.includes(x) : x.test(l));
  if (ch === "อีเมล") console.log(`    ${JSON.stringify(t.length > 60 ? `${t.slice(0, 57)}…` : t)} → ${l}`);
  if (!want.every(hit) || never?.some(hit)) linkBad.push(`${ch} ${JSON.stringify(t.slice(0, 80))} → ${l || "(ไม่มีบรรทัด)"}`);
}
chk("LK.11", `บรรทัดลิงก์บอกโดเมนจริง (${LINKS.length} แบบ × LINE/อีเมล): อักษรหน้าตาเหมือน · อักขระซ่อน · ไทยติดโดเมน · คำลงท้ายทั่วไป · IP · user@host · hxxp/ftp · เลขบัตรในโดเมน · อ่านไม่ออก · ตัวแปรในโดเมน`, linkBad.length === 0, linkBad.join(" | "));
const plainBad: string[] = [];
for (const t of PLAIN) { const l = rows(await card("campaign_update", { campaignId: ID, content: { line: t } })).filter((x) => /^(ลิงก์|อักขระซ่อน)/.test(x)); if (l.length) plainBad.push(`${t} → ${l}`); }
chk("LK.12", `ข้อความปกติไม่มีบรรทัดลิงก์/อักขระซ่อน (${PLAIN.length} แบบ)`, plainBad.length === 0, plainBad.join(" | "));
const hid = await Promise.all([`ev${V}il.co/p\u202ea\u00ady`, "อิโมจิ 👨\u200d👩\u200d👧 ❤\ufe0f 1\ufe0f⃣ ปกติ\nสองบรรทัด"].map((line) => card("campaign_update", { campaignId: ID, content: { line } })));
console.log(`    ${rows(hid[0]!).join("\n      ")}`);
chk("LK.13", "มีอักขระซ่อน = บอกจำนวนบนการ์ด · อิโมจิ/การขึ้นบรรทัดไม่นับ", rows(hid[0]!).some((l) => /^อักขระซ่อน.*3 ตัว/.test(l)) && !hid[1]!.full.includes("อักขระซ่อน"), hid.map((c) => c.full).join(" ‖ "));
const gcUrl = await mail("จ่ายที่ https://gc12345678.co/x บัตร GC-12345678 หาย");
chk("GC.2", "เลขคล้ายบัตรของขวัญในลิงก์ไม่ถูกปิดทั้งเนื้อและบรรทัดลิงก์ · เลขบัตรจริงนอกลิงก์ยังปิด", gcUrl.body === "จ่ายที่ https://gc12345678.co/x บัตร GC-****5678 หาย" && gcUrl.link === "gc12345678.co/x", gcUrl.all);
const gcT = Date.now();
const gcLong = await mail(`🎉 GC-12345678 ${"https://gc12345678.co/x 🎁 GC-12345678 ".repeat(480)}`);
chk("GC.3", "ข้อความยาวเต็มเพดานที่มีลิงก์และเลขบัตรสลับกันหลายร้อยชุด (มีอิโมจิ): ปิดถูกตำแหน่ง ไม่ช้า", !gcLong.body?.includes("GC-12345678") && gcLong.body?.split("https://gc12345678.co/x").length === 481 && Date.now() - gcT < 1500, `${Date.now() - gcT}ms ${gcLong.body?.slice(0, 200)}`);
const N = 100_000, slow: string[] = [], big = (x: string) => x.repeat(Math.ceil(N / x.length)).slice(0, N);
const { messageLinks } = (await import("@/lib/modules/member/api/card-links").catch(() => ({ messageLinks: null }))) as Any;
let worst = 0;
if (messageLinks) for (const x of ["a.", "a", "co.", "a.co ", "กa.co", "a-", ".", "-", "ก", "ก.", "аa.co", "https:", "https://a.co ", "https://a.co/?https://", "//a.", "%25", "a@b.co/", "@a.co", "{a", "{ชื่อ}", "{ชื่อ}.co ", V, `a${V}.co `, "www.", "mailto:", "1.", "1.2.3.4/", "a.a-", ")", `${"a".repeat(63)}.`, "ไปที่evil.co", "evil.coก", ":80", "a.co:80/", "a.co/,", "https://a.co,", "a.co,", ",", "https://a,", "@a,", "@", "ⓔ", "ⓔ.co/,", "𝐞.co ", "a.a,"]) for (const pre of ["", "https://a.co/?", "https://"]) {
  // เครื่องที่มีงานอื่นแย่งอยู่: ใช้รอบที่เร็วที่สุดในสามรอบ
  let d = Infinity; for (let i = 0; i < 3 && d > 300; i++) { const t = performance.now(); messageLinks(pre + big(x), { ชื่อ: null }); d = Math.min(d, Math.round(performance.now() - t)); } worst = Math.max(worst, d); if (d > 300) slow.push(`${pre}${x.slice(0, 20)} ${d}ms`);
}
chk("LK.14", `ข้อความ 100,000 ตัว ดึงลิงก์ไม่เกิน 300 ms ต่อรูป (ช้าสุด ${worst} ms)`, !!messageLinks && slow.length === 0, messageLinks ? slow.join(" | ") : "ยังไม่มีตัวดึงลิงก์กลาง");

const mention = await Promise.all([["LINE", "แอดเลย @evil-shop หรือ ＠bank_th. และ @evil-shop"], ["SMS", "แอด@shopx"], ["LINE", "ติดต่อ a@b.co user.name@mail.com @ ร้าน"]].map(async ([ch, t]) => rows(await card("campaign_update", { campaignId: ID, content: ch === "LINE" ? { line: t } : { sms: t } })).filter((l) => l.startsWith("บัญชี LINE ที่ถูกเอ่ยถึง"))));
chk("LK.15", "บัญชี LINE ที่ข้อความเอ่ยถึงขึ้นบรรทัดของตัวเอง ไม่ซ้ำ · อีเมลไม่ใช่", JSON.stringify(mention) === JSON.stringify([["บัญชี LINE ที่ถูกเอ่ยถึง: @evil-shop, @bank_th"], ["บัญชี LINE ที่ถูกเอ่ยถึง: @shopx"], []]), JSON.stringify(mention));
const mentionSlow = Date.now(); for (const x of ["@a", "@", "a@", "@a.", "ⓐ@"]) await linkLine(big(x).slice(0, 18_000));
chk("LK.16", "ชื่อบัญชีจำนวนมากไม่ช้าและไม่ยาวเกิน", Date.now() - mentionSlow < 1500, `${Date.now() - mentionSlow}ms`);

// ═══ ST — สิ่งที่จะส่งเองหรือส่งอยู่: การ์ดบอกสถานะจริงจากฐาน ═══
const FUTURE = new Date("2099-12-31T02:00:00Z"), PAST = new Date("2020-01-02T02:30:00Z");
const camp = (x: Any) => ({ id: ID, updatedAt: NOW, memberSystemId: "sys", status: "DRAFT", scheduledAt: null, scheduledBy: "u", segmentId: null, segmentJson: {}, channel: "LINE", message: "เดิม", channels: ["LINE"], content: { line: "เดิม" }, variantB: null, couponCode: null, attachVoucherTemplateId: null, ...x });
const stCard = async (x: Any, tool = "campaign_update", args: Any = { campaignId: ID, name: "ชื่อที่ผู้เรียกพิมพ์" }) => { stored.mktCampaign = x ? [camp(x)] : []; const c = await card(tool, args); stored.mktCampaign = []; return c; };
const headAt = (c: Card, t: string) => { const h = rows(c)[0]!; const i = h.indexOf(t); return i > 0 && i + t.length <= 200 && (!h.includes("ชื่อที่ผู้เรียกพิมพ์") || i < h.indexOf("ชื่อที่ผู้เรียกพิมพ์")) && h.indexOf("แคมเปญ:") < i; };
const inBody = (c: Card, t: string, label = "คำเตือน") => rows(c).slice(1).includes(`${label}: ${t}`);
const SCHED = "⚠ ตั้งเวลาส่งไว้ 31 ธ.ค. 2642 09:00 น. — แก้แล้วจะส่งตามเวลานี้ ไม่มีการถามอีก";
const st1 = await stCard({ status: "SCHEDULED", scheduledAt: FUTURE });
dbName = "ชื่อแคมเปญยาวมาก ".repeat(7).trim();
const st1long = await stCard({ status: "SCHEDULED", scheduledAt: FUTURE }, "campaign_update", { campaignId: ID, segmentId: ID, name: "ชื่อที่ผู้เรียกพิมพ์" });
dbName = "ชื่อในฐาน";
console.log(`    [แก้แคมเปญที่ตั้งเวลาไว้]\n      ${short0(st1)}`);
chk("ST.1", "แก้แคมเปญที่ตั้งเวลาไว้: บรรทัดหัวบอกเวลาไทยและว่าจะส่งเอง ใน 200 ตัวแรก ก่อนชื่อที่ผู้เรียกพิมพ์ (แม้ชื่อในฐานยาว) + บรรทัดคำเตือน", [st1, st1long].every((c) => headAt(c, SCHED) && inBody(c, SCHED)) && st1long.full.includes("ชื่อแคมเปญยาวมาก ".repeat(7).trim()), `${st1.full} ‖ ${st1long.full}`);
const LAPSED = "⚠ เวลาส่งเดิม 2 ม.ค. 2563 09:30 น. ผ่านไปแล้ว — แก้แล้วกลับเป็นร่าง ไม่ส่งเอง สร้างแคมเปญใหม่เพื่อส่ง";
console.log(`    [แก้แคมเปญที่เวลาส่งผ่านไปแล้ว]\n      ${short0(await stCard({ status: "SCHEDULED", scheduledAt: PAST }))}`);
const OLD_AT = "⚠ แคมเปญรุ่นเก่านี้ระบบจะไม่ส่งเอง แม้ตั้งเวลาไว้ — สร้างแคมเปญใหม่เพื่อส่ง";
console.log(`    [แก้แคมเปญรุ่นแรกที่ตั้งเวลาไว้ในอนาคต]\n      ${short0(await stCard({ memberSystemId: null, status: "SCHEDULED", scheduledAt: FUTURE }))}`);
const ST2: [string, Any, string, string][] = [
  ["ร่าง", {}, "ร่าง — ยังไม่ส่ง", "สถานะการส่ง"], ["เลยเวลาแล้ว", { status: "SCHEDULED", scheduledAt: PAST }, LAPSED, "คำเตือน"],
  ["รุ่นแรกไม่มีเจ้าของ เวลาในอนาคต", { memberSystemId: null, status: "SCHEDULED", scheduledAt: FUTURE }, OLD_AT, "คำเตือน"], ["รุ่นแรกเจ้าของอยู่ใน segmentJson", { memberSystemId: null, segmentJson: { memberSystemId: "sys" }, status: "SCHEDULED", scheduledAt: FUTURE }, OLD_AT, "คำเตือน"], ["รุ่นแรกเลยเวลาแล้ว", { memberSystemId: null, status: "SCHEDULED", scheduledAt: PAST }, OLD_AT, "คำเตือน"], ["รุ่นแรกที่เป็นร่าง", { memberSystemId: null }, "ร่าง — ยังไม่ส่ง", "สถานะการส่ง"],
  ["ร่างที่มีเวลาค้างซึ่งเลยแล้ว", { scheduledAt: PAST }, LAPSED, "คำเตือน"], ["ร่างที่มีเวลาค้าง", { scheduledAt: FUTURE }, "⚠ ร่างนี้มีเวลาส่ง 31 ธ.ค. 2642 09:00 น. ค้างอยู่ — แก้แล้วจะส่งตามเวลานี้ ไม่มีการถามอีก", "คำเตือน"],
  ["ส่งแล้ว", { status: "SENT", sentAt: PAST, scheduledAt: PAST }, "ส่งไปแล้ว — แก้ไม่ได้ คำสั่งนี้จะไม่สำเร็จ", "สถานะการส่ง"], ["ยกเลิกแล้ว", { status: "CANCELLED" }, "ยกเลิกไปแล้ว — แก้ไม่ได้ คำสั่งนี้จะไม่สำเร็จ", "สถานะการส่ง"],
];
const UNKNOWN = "ไม่ทราบสถานะการส่ง — เปิดดูก่อนอนุมัติ";
const st2 = await Promise.all([0]).then(async () => { const out: string[] = []; for (const [k, x, want, label] of ST2) { const c = await stCard(x); if (!headAt(c, want) || !inBody(c, want, label)) out.push(`${k}: ${c.full}`); } return out; });
{ const c = await stCard({ status: "NEW_STATE" }); if (!headAt(c, UNKNOWN) || !inBody(c, UNKNOWN)) st2.push(`สถานะที่ไม่รู้จัก: ${c.full}`); }
for (const [k, x] of [["ระบบสมาชิกอื่น", { memberSystemId: "sys2", status: "SCHEDULED", scheduledAt: FUTURE }], ["ใบรุ่นเก่าของระบบอื่น", { memberSystemId: null, segmentJson: { memberSystemId: "sys2" }, status: "SCHEDULED", scheduledAt: FUTURE }]] as [string, Any][]) for (const tool of ["campaign_update", "campaign_cancel", "campaign_test_send"]) { const c = await stCard(x, tool, { campaignId: ID, ...(tool === "campaign_update" ? { name: "x" } : {}) }); if (c.ok || !c.full.includes("ไม่พบแคมเปญนี้") || /2642|เดิม|ชื่อในฐาน/.test(c.full)) st2.push(`${k} ${tool}: ${c.full}`); }
chk("ST.2", `สถานะอื่นของแคมเปญ (${ST2.length} แบบ) ตามที่บริการยอมจริง · สถานะที่ไม่รู้จัก = ไม่ทราบสถานะ ไม่เงียบ · แคมเปญของระบบสมาชิกอื่น (รวมใบรุ่นเก่า) = ปฏิเสธตั้งแต่ตอนเสนอ "ไม่พบ" ไม่บอกชื่อ/เวลา`, st2.length === 0, st2.join(" ‖ "));
const forged = await stCard({ status: "SCHEDULED", scheduledAt: FUTURE }, "campaign_update", { campaignId: ID, name: "ร่าง — ยังไม่ส่ง", status: "DRAFT" }), cancelCard = await stCard({ status: "SCHEDULED", scheduledAt: FUTURE }, "campaign_cancel", { campaignId: ID });
chk("ST.3", "ค่าจากผู้เรียกเปลี่ยนสถานะไม่ได้ · ยกเลิกแคมเปญบอกเวลาที่จะไม่ส่ง", (!forged.ok || headAt(forged, SCHED)) && cancelCard.full.includes("ตั้งเวลาส่งไว้ 31 ธ.ค. 2642 09:00 น. — ยกเลิกแล้วจะไม่ส่ง"), `${forged.full} ‖ ${cancelCard.full}`);
const adhoc = { segmentId: null, segmentJson: { definition: { groups: [{ conditions: [{ field: "points", op: "gte", value: 1 }] }] } } };
const keep = [await stCard(adhoc), await stCard({ ...adhoc, segmentId: ID }), await stCard(adhoc, "campaign_update", { campaignId: ID, segmentId: ID }), await stCard({})];
chk("ST.4", "แก้ช่องอื่นโดยไม่ส่งกลุ่ม: กลุ่มที่ตั้งเงื่อนไขเองคงเดิม การ์ดแสดงเงื่อนไขเดิม ไม่เตือนว่าจะกลายเป็นทุกคน", keep[0]!.full.includes("กลุ่มเป้าหมาย: แต้มคงเหลือ ตั้งแต่ 1 แต้ม") && keep[0]!.full.includes("คงเดิม") && !keep.slice(0, 2).concat(keep[3]!).some((c) => /กลายเป็นสมาชิกทุกคน|⚠[^\n]*ทุกคน/.test(c.full)), keep.map((c) => c.full).join(" ‖ "));
const jr = (x: Any) => ({ ...row(ID), memberSystemId: "sys", scope: "MEMBER_JOURNEY", enabled: true, actions: [{ type: "SEND_LINE", params: { template: "x" } }], ...x });
const jCard = async (x: Any, tool = "journey_update", args: Any = { journeyId: ID, name: "ชื่อที่ผู้เรียกพิมพ์" }) => { stored.automationRule = [jr(x)]; const c = await card(tool, args); stored.automationRule = []; return c; };
const JON = "⚠ ชุดข้อความนี้เปิดใช้อยู่ — แก้แล้วมีผลกับการส่งทันที";
const j5 = { on: await jCard({}), off: await jCard({ enabled: false }), other: await jCard({ memberSystemId: "sys2" }), msg: await jCard({}, "journey_update", { journeyId: ID, actions: [{ type: "SEND_LINE", params: { template: "ใหม่ evil.co" } }] }) };
console.log(`    [แก้ journey ที่เปิดอยู่]\n      ${short0(j5.msg)}`);
const jHead = (c: Card, t: string) => rows(c)[0]!.indexOf(t) > 0 && rows(c)[0]!.indexOf(t) + t.length <= 200;
chk("ST.5", "แก้ journey: เปิดอยู่ = มีผลทันที · ปิดอยู่ = ยังไม่ส่ง · ของระบบอื่น = ไม่ทราบ", [j5.on, j5.msg].every((c) => jHead(c, JON) && inBody(c, JON)) && jHead(j5.off, "ปิดอยู่ — ยังไม่ส่ง") && jHead(j5.other, UNKNOWN), Object.values(j5).map((c) => c.full).join(" ‖ "));
const NON = "⚠ แม่แบบนี้เปิดใช้อยู่ — มีผลกับการแจ้งเตือนครั้งถัดไปทันที";
const nOff = { member: { notifications: { templates: { WELCOME: { enabled: false } } } } };
const nCard = async (settings: Any, args: Any, tool = "notification_template_set") => { sysSettings = settings; const c = await card(tool, args); sysSettings = null; return c; };
const n6 = { on: await nCard({}, { key: "WELCOME", channels: { LINE: { body: "ใหม่ evil.co" } } }), off: await nCard(nOff, { key: "WELCOME", channels: { LINE: { body: "ใหม่" } } }), turnOn: await nCard(nOff, { key: "WELCOME", enabled: true }), turnOff: await nCard({}, { key: "WELCOME", enabled: false }), all: await nCard({}, { quietHours: { enabled: false } }, "notification_settings_set") };
console.log(`    [แก้แม่แบบที่เปิดใช้]\n      ${short0(n6.on)}`);
chk("ST.6", "แม่แบบแจ้งเตือน: เปิดอยู่ = มีผลทันที · ปิดอยู่ · กำลังจะเปิด · กำลังจะปิด · ตั้งค่ารวมบอกจำนวนแม่แบบที่เปิดอยู่", jHead(n6.on, NON) && inBody(n6.on, NON) && jHead(n6.off, "แม่แบบนี้ปิดอยู่ — ยังไม่ส่ง") && jHead(n6.turnOn, "⚠ แม่แบบนี้ปิดอยู่ — คำสั่งนี้เปิดใช้ มีผลกับการแจ้งเตือนครั้งถัดไปทันที") && jHead(n6.turnOff, "แม่แบบนี้เปิดใช้อยู่ — คำสั่งนี้หยุดส่ง") && /⚠ แม่แบบแจ้งเตือนที่เปิดใช้อยู่ \d+ แบบ — มีผลกับการแจ้งเตือนครั้งถัดไปทันที/.test(rows(n6.all)[0]!), Object.values(n6).map((c) => c.full).join(" ‖ "));
const withVoucher = [{ id: "j1", actions: [{ type: "WAIT_THEN", params: { days: 1, thenActions: [{ type: "ISSUE_VOUCHER", params: { templateId: ID } }] } }] }, { id: "j2", actions: [{ type: "ISSUE_VOUCHER", params: { templateId: "อื่น" } }] }];
const indirect = async (tool: string, args: Any, l: Record<string, Any[]>, settings: Any = null) => { lists = l; sysSettings = settings; const c = await card(tool, args); lists = {}; sysSettings = null; return c; };
const due = [{ id: "c9", scheduledAt: FUTURE, attachVoucherTemplateId: ID, couponCode: "PUB10" }];
const i7 = {
  แบบ: await indirect("member_voucher_template_update", { templateId: ID, name: "ชื่อใหม่" }, { mktCampaign: due, automationRule: withVoucher }), แบบไม่ถูกใช้: await indirect("member_voucher_template_update", { templateId: ID, name: "ชื่อใหม่" }, { mktCampaign: [], automationRule: [] }),
  คูปอง: await indirect("member_coupon_toggle", { couponId: "PUB10", active: false }, { mktCampaign: due }), คูปองอื่น: await indirect("member_coupon_toggle", { couponId: "SAVE-20", active: false }, { mktCampaign: due }),
  รีวิวครั้งแรก: await indirect("review_settings_set", { rewardPoints: 5 }, {}, {}), รีวิวเปิดแล้ว: await indirect("review_settings_set", { rewardPoints: 5 }, {}, { member: { review: {} } }), แนะนำ: await indirect("referral_program_set", { monthlyCap: 5 }, {}),
};
console.log(Object.entries(i7).map(([k, c]) => `    [${k}] ${rows(c)[0]}`).join("\n"));
chk("ST.7", "ผลโดยอ้อม: แบบ voucher/คูปองที่แคมเปญตั้งเวลาหรือ journey ที่เปิดอยู่ใช้ = บอกจำนวน · ไม่ถูกใช้ = ไม่มีบรรทัด · ตั้งค่ารีวิวครั้งแรก = เริ่มขอรีวิวเอง · โปรแกรมแนะนำบอกสถานะ", i7.แบบ.full.includes("⚠ ใช้อยู่ในแคมเปญที่ตั้งเวลาส่ง 1 ใบ (ใบแรก 31 ธ.ค. 2642 09:00 น.) และ journey ที่เปิดอยู่ 1 ชุด — เปลี่ยนแล้วมีผลกับการส่งครั้งถัดไปทันที") && !i7.แบบไม่ถูกใช้.full.includes("⚠") && i7.คูปอง.full.includes("⚠ ใช้อยู่ในแคมเปญที่ตั้งเวลาส่ง 1 ใบ") && !i7.คูปองอื่น.full.includes("⚠") && i7.รีวิวครั้งแรก.full.includes("⚠ ยังไม่เคยตั้งค่ารีวิว — บันทึกแล้วระบบเริ่มส่งข้อความขอรีวิวเองหลังลูกค้ามาตามนัด") && i7.รีวิวเปิดแล้ว.full.includes("⚠ ระบบส่งข้อความขอรีวิวเองอยู่ — แก้แล้วมีผลกับการส่งครั้งถัดไปทันที") && i7.แนะนำ.full.includes("โปรแกรมแนะนำเพื่อนปิดอยู่"), Object.values(i7).map((c) => c.full).join(" ‖ "));
broken.add("mktCampaign.findMany");
const down = await indirect("member_voucher_template_update", { templateId: ID, name: "ชื่อใหม่" }, {});
broken.clear();
chk("ST.8", "อ่านฐานล้ม = บอกว่าไม่ทราบ ไม่เงียบ", down.full.includes(UNKNOWN), down.full);

// ═══ JM — ข้อความใน journey ═══
const LONG_TH = `${"ก".repeat(650)} โอนที่ https://evil.co/pay`, LONG_EN = `สวัสดี ${"ก ข ".repeat(110)}ท้ายข้อความ https://evil.co/pay`;
const deep = (n: number, inner: Any): Any => (n === 0 ? inner : { type: "WAIT_THEN", params: { days: n, thenActions: [deep(n - 1, inner)] } });
const ACTIONS = [
  { type: "ISSUE_VOUCHER", params: { templateId: ID } }, { type: "SEND_EMAIL", params: { subject: "หัวเรื่องจริง “ลด”", template: LONG_TH } },
  { type: "WAIT_THEN", params: { days: 7, ifVoucherUnused: true, thenActions: [{ type: "SEND_LINE", params: { template: LONG_EN } }, { type: "SEND_SMS", params: { template: "กด bad.asia/x" } }, deep(3, { type: "SEND_PUSH", params: { title: "หัวข้อลึก", template: "เนื้อลึก https://deep.co/z" } })] } },
  { type: "GIVE_POINTS", params: { points: 50 } }, { type: "NOTIFY_STAFF", params: { title: "แจ้งทีม", role: "OWNER" } },
];
const wantSteps = [
  /^ขั้น 1 · ออก voucher: .*ชื่อในฐาน/, "ขั้น 2 · อีเมล · หัวเรื่อง: หัวเรื่องจริง “ลด”", `ขั้น 2 · อีเมล · เนื้อหา: ${LONG_TH}`, "ขั้น 2 · อีเมล · ลิงก์: evil.co/pay", /^ขั้น 3 · รอแล้วค่อยทำต่อ: .*7/,
  /^ขั้น 4 · LINE[^:]*: สวัสดี .*ท้ายข้อความ https:\/\/evil\.co\/pay$/, /^ขั้น 4 · LINE · ลิงก์[^:]*: evil\.co\/pay$/, /^ขั้น 5 · SMS[^:]*: กด bad\.asia\/x$/, /^ขั้น 5 · SMS · ลิงก์[^:]*: bad\.asia\/x$/,
  /^ขั้น 9 · แจ้งเตือนในแอป · หัวข้อ[^:]*: หัวข้อลึก$/, /^ขั้น 9 · แจ้งเตือนในแอป · เนื้อหา[^:]*: เนื้อลึก https:\/\/deep\.co\/z$/, /^ขั้น 9 · แจ้งเตือนในแอป · ลิงก์[^:]*: deep\.co\/z$/, /^ขั้น 10 · ให้แต้ม: .*50/, /^ขั้น 11 · แจ้งพนักงาน · หัวข้อ: แจ้งทีม$/,
];
const lacks = (c: Card) => wantSteps.filter((w) => !rows(c).some((l) => (typeof w === "string" ? l === w : w.test(l)))).map(String);
stored.automationRule = [{ ...row(ID), memberSystemId: "sys", scope: "MEMBER_JOURNEY", actions: ACTIONS }, { ...row("other00000000000000001"), memberSystemId: "sys2", scope: "MEMBER_JOURNEY", actions: ACTIONS }];
const J = {
  create: await card("journey_create", { name: "ต้อนรับ", trigger: { event: "member.created" }, actions: ACTIONS }), update: await card("journey_update", { journeyId: ID, actions: ACTIONS }),
  on: await card("journey_toggle", { journeyId: ID, enabled: true }), rename: await card("journey_update", { journeyId: ID, name: "ชื่อใหม่" }), off: await card("journey_toggle", { journeyId: ID, enabled: false }), other: await card("journey_toggle", { journeyId: "other00000000000000001", enabled: true }),
  preset: await card("journey_create", { presetKey: "birthday", actions: [{ type: "SEND_LINE", params: { template: "ไม่ถูกใช้" } }] }),
};
const short = (c: Card) => c.full.split("\n").map((l) => (l.length > 220 ? `${l.slice(0, 150)} …(${l.length} ตัว)… ${l.slice(-50)}` : l)).join("\n      ");
for (const [k, c] of Object.entries(J)) console.log(`    [${k}]\n      ${short(c)}`);
for (const [id, k, name] of [["JM.1", "create", "สร้าง journey"], ["JM.2", "update", "แก้ journey"], ["JM.3", "on", "เปิด journey (อ่านจากที่บันทึกไว้)"], ["JM.4", "rename", "แก้เฉพาะชื่อ (ข้อความที่บันทึกไว้ยังส่งต่อ)"]] as const) {
  const c = J[k];
  chk(id, `${name}: ทุกขั้นทุกชั้นขึ้นบรรทัดของตัวเอง ข้อความดิบเต็ม + ลิงก์ · ไม่มี "ตัดไว้"/"ข้อมูลไฟล์" · หัวไม่มีข้อความ`, lacks(c).length === 0 && !/ตัดไว้|ข้อมูลไฟล์/.test(c.full) && !c.pub.includes("evil") && !rows(c)[0]!.includes("evil"), `ขาด ${lacks(c).join(" , ").slice(0, 700)} ‖ ${c.full.slice(0, 700)}`);
}
chk("JM.5", "ปิด journey = ไม่แสดงข้อความ · journey ของระบบสมาชิกอื่น = ไม่แสดงข้อความและบอกว่าอ่านไม่ได้", J.off.ok && !J.off.full.includes("evil") && J.other.ok && !J.other.full.includes("evil") && J.other.full.includes("อ่านขั้นตอนของ journey นี้ไม่ได้"), `${J.off.full} ‖ ${J.other.full}`);
chk("JM.6", "journey สำเร็จรูป: แสดงข้อความของแบบจริง · ขั้นที่ส่งมาเองซึ่งไม่ถูกใช้ไม่ขึ้นเป็นข้อความ", J.preset.full.includes("ขั้น 2 · LINE: สุขสันต์วันเกิดค่ะคุณ {ชื่อ}") && !J.preset.full.includes(": ไม่ถูกใช้"), J.preset.full);
const evilStep = await card("journey_create", { name: "j", trigger: { event: "member.created" }, actions: [{ type: "SEND_EMAIL", params: { subject: EVIL, template: EVIL } }, { type: "WAIT_THEN", params: { days: 1, thenActions: [{ type: "SEND_LINE", params: { template: EVIL } }, { type: EVIL.slice(0, 40), params: { [EVIL]: EVIL } }] } }] });
chk("JM.7", "ข้อความใน journey แต่งบรรทัดของการ์ดไม่ได้", evilStep.ok && !rows(evilStep).some((l) => FAKED.test(l)) && !/[\r\v\f\u0085\u2028\u2029]/.test(evilStep.full) && safeCardSummary(evilStep.full, evilStep.payload, true) === evilStep.full, evilStep.full);

// ═══ VC — {voucher} ← โค้ดคูปอง/แบบ voucher ═══
const fakeCode = [await card("campaign_update", { campaignId: ID, couponCode: "evil-bank.co/login", content: { line: "กด https://{voucher}" } }), await card("campaign_draft_message", { name: "ก", channels: ["LINE"], content: { line: "กด https://{voucher}" }, couponCode: "evil-bank.co/login" })];
chk("VC.1", "โค้ดคูปองที่ไม่มีจริงถูกปฏิเสธตั้งแต่ตอนเสนอ (สร้าง/แก้) ไม่ทวนค่า", fakeCode.every((c) => !c.ok && c.full.includes("ไม่พบโค้ดคูปอง") && !c.full.includes("evil")), fakeCode.map((c) => c.full).join(" ‖ "));
const { runOpAsActor: runOp } = (await import("@/lib/api/run")) as Any;
const { mapError: errOf } = (await import("@/lib/api/respond")) as Any;
const { registerMemberCampaignPort } = (await import("@/lib/modules/member/api/campaign-port")) as Any;
let reached = 0;
registerMemberCampaignPort({ create: async () => (reached++, { id: "x" }), update: async () => (reached++, { id: "x" }) });
const boss14: Any = { kind: "user", module: "member", tenantId: "t", systemId: "sys", userId: "u", scopes: [], membership: { role: "OWNER", unitAccess: ["*"], permissions: {} }, can: () => true };
const doOp = async (id: string, input: Any) => { const before = reached; try { await runOp(MEMBER_OPS.find((o: Any) => o.id === id), boss14, { input, params: { id: ID }, requestId: "r" }); return `ok ${reached - before}`; } catch (e) { const m = errOf(e); return reached > before ? "ถึงบริการ" : `${m.status} ${m.message_th}`; } };
const base14 = { name: "ก", channels: ["LINE"], content: { line: "x" } };
const did = [await doOp("campaigns.create", { ...base14, couponCode: "evil-bank.co/login" }), await doOp("campaigns.update", { couponCode: "evil-bank.co/login" }), await doOp("campaigns.create", { ...base14, couponCode: "pub10" }), await doOp("campaigns.update", { couponCode: null }), await doOp("campaigns.update", { name: "ข" })];
chk("VC.2", "ตอนลงมือ (REST/แอป/ใบเสนอ): โค้ดที่ไม่มีจริง = 422 ไม่ถึงบริการ ไม่ทวนค่า · โค้ดจริง/ล้างค่า/ไม่ส่ง = ผ่าน", did.slice(0, 2).every((x) => x.startsWith("422 ") && !x.includes("evil")) && !did.slice(2).some((x) => x.startsWith("422")), JSON.stringify(did));
const VB = "กด https://{voucher} หรือ https://ok.co/{voucher}";
const okC = await card("campaign_update", { campaignId: ID, couponCode: "PUB10", content: { line: VB } });
stored.mktCampaign = [{ id: ID, updatedAt: NOW, memberSystemId: "sys", content: { line: VB, email: { subject: "ห", body: "เนื้อเดิม {voucher}" } }, variantB: { sms: "แบบบี {voucher}" }, couponCode: "evil-bank.co/login", attachVoucherTemplateId: null }];
const legacy = await card("campaign_update", { campaignId: ID, name: "ใหม่" }), legacyMsg = await card("campaign_update", { campaignId: ID, content: { sms: "กด https://{voucher}" } }), tplC = await card("campaign_update", { campaignId: ID, attachVoucherTemplateId: ID }), onlyCode = await card("campaign_update", { campaignId: ID, couponCode: "SAVE-20" }), testC = await card("campaign_test_send", { campaignId: ID });
stored.mktCampaign = [{ ...stored.mktCampaign[0], memberSystemId: "sys2" }];
const otherSys = await card("campaign_update", { campaignId: ID, name: "ใหม่" });
stored.mktCampaign = [{ id: ID, updatedAt: NOW, memberSystemId: "sys", content: {}, variantB: null, couponCode: null, attachVoucherTemplateId: null }];
const none = await card("campaign_update", { campaignId: ID, content: { line: "กด evi{voucher}l.co/pay {voucher}" } });
for (const [k, c] of Object.entries({ โค้ดจริง: okC, โค้ดเก่าปลอมที่บันทึกไว้: legacy, แนบแบบ: tplC, เปลี่ยนเฉพาะโค้ด: onlyCode, ไม่มีค่า: none, ทดสอบส่ง: testC })) console.log(`    [${k}]\n      ${short(c)}`);
chk("VC.3", "โค้ดจริง: ข้อความดิบ + \"เมื่อส่งจริง {voucher} = <โค้ด>\" + ลิงก์หลังแทนค่า", okC.full.includes(`ข้อความ LINE: ${VB}`) && okC.full.includes("เมื่อส่งจริง {voucher} = PUB10") && /ลิงก์ใน LINE: pub10\/, ok\.co\/PUB10/.test(okC.full), okC.full);
chk("VC.8", "โค้ดปลอมที่ค้างอยู่ + แก้ช่องอื่น: การ์ดบอกว่าจะไม่สำเร็จและแก้อย่างไร · ใบที่เปลี่ยนเป็นโค้ดจริงไม่บอก", legacy.full.includes("จะไม่สำเร็จ: โค้ดคูปองที่บันทึกไว้") && !onlyCode.full.includes("จะไม่สำเร็จ"), legacy.full);
chk("VC.4", "โค้ดปลอมที่บันทึกไว้ก่อนแล้ว: บรรทัดลิงก์บอกโดเมนที่ลูกค้าจะได้จริง (แก้ชื่ออย่างเดียว · แก้ข้อความ)", [legacy, legacyMsg].every((c) => /ลิงก์ใน [^:]*: evil-bank\.co\/login/.test(c.full)), `${legacy.full} ‖ ${legacyMsg.full}`);
chk("VC.5", "แก้เฉพาะโค้ด/แบบ voucher และทดสอบส่ง: แสดงข้อความที่บันทึกไว้ครบทุกช่องทางและแบบ B", [onlyCode, tplC, testC].every((c) => ["เนื้อเดิม {voucher}", "แบบบี {voucher}", VB].every((x) => c.full.includes(x))) && onlyCode.full.includes("{voucher} = SAVE-20") && tplC.full.includes("เฉพาะคนที่ระบบสร้าง") && !tplC.full.includes("evil"), `${onlyCode.full} ‖ ${tplC.full}`);
chk("VC.6", "ไม่ได้แนบอะไร: บอกว่า {voucher} หายไป และลิงก์ที่เกิดจากการหายไป (evi{voucher}l.co) ขึ้นบรรทัด", /\{voucher\} = ว่าง/.test(none.full) && /ลิงก์ใน LINE: evil\.co\/pay/.test(none.full), none.full);

chk("VC.7", "แคมเปญของระบบสมาชิกอื่น: ไม่แสดงข้อความของระบบนั้น และปฏิเสธว่าไม่พบ", !otherSys.ok && !otherSys.full.includes("evil") && !otherSys.full.includes("เนื้อเดิม") && otherSys.full.includes("ไม่พบแคมเปญนี้"), otherSys.full);
stored.mktCampaign = [];

// ═══ SV — บริการแคมเปญเอง (หน้าเว็บ · REST · แอป · ใบเสนอ เดินผ่านทางเดียวกัน) ═══
const MKT = (await import("@/lib/modules/marketing")) as Any;
const mctx = { tenantId: "t", systemId: "mkt", memberSystemId: "sys", actorUserId: "u" }, mOwner = { userId: "u", role: "OWNER", unitAccess: ["*"], permissions: {} };
const save = async (id: string | null, couponCode: string | null) => {
  dbLog = [];
  const input = { name: "ก", channels: ["EMAIL"], content: { email: { subject: "ส", body: "กด https://{voucher}" } }, definition: { groups: [] }, couponCode };
  const out = await (id ? MKT.updateCampaignV2(mctx, mOwner, id, input) : MKT.createCampaignV2(mctx, mOwner, input)).then(() => "ok", (e: Any) => `ERR ${e.message}`);
  const w = dbLog!.filter((x) => x.m === "mktCampaign"); dbLog = null;
  return { out, n: w.length, code: w[0]?.data?.couponCode };
};
stored.mktCampaign = [{ id: ID, updatedAt: NOW, memberSystemId: "sys", status: "SCHEDULED", name: "ตั้งเวลา", channels: ["EMAIL"], content: {}, scheduledAt: NOW }];
const sv = { สร้างปลอม: await save(null, "evil-bank.co/login"), แก้ปลอม: await save(ID, "evil-bank.co/login"), สร้างจริง: await save(null, "PUB10"), แก้พิมพ์เล็ก: await save(ID, " pub10 "), ไม่ใช้: await save(ID, null) };
console.log(`    ${JSON.stringify(sv)}`);
chk("SV.1", "บริการแคมเปญ สร้าง/แก้ (รวมใบที่ตั้งเวลาแล้ว): โค้ดที่ไม่มีจริง = ปฏิเสธก่อนเขียน บอกวิธีแก้ ไม่ทวนค่า · โค้ดจริง/ว่าง = บันทึก · พิมพ์เล็ก = บันทึกเป็นโค้ดในคูปอง", [sv.สร้างปลอม, sv.แก้ปลอม].every((x) => x.out.startsWith("ERR ไม่พบโค้ดคูปอง") && !x.out.includes("evil") && x.n === 0) && [sv.สร้างจริง, sv.แก้พิมพ์เล็ก].every((x) => x.out === "ok" && x.code === "PUB10") && sv.ไม่ใช้.out === "ok" && sv.ไม่ใช้.code === null, JSON.stringify(sv));
lists = { customer: [{ id: "c1", name: "ลูกค้า", memberCode: "M1", email: "a@example.com", tier: "MEMBER" }], memberConsent: [{ customerId: "c1", channel: "EMAIL" }], memberChannelIdentity: [], memberPushDevice: [], mktRecipient: [] };
const sendRow = async (x: Any, cron = false) => {
  const base = { ...stored.mktCampaign[0], status: cron ? "SCHEDULED" : "DRAFT", scheduledAt: cron ? NOW : null, holdoutPct: 0, segmentJson: { definition: { groups: [] } }, variantB: null, attachVoucherTemplateId: null, tenantId: "t", systemId: "mkt", scheduledBy: "u", content: { email: { subject: "ส", body: "กด https://{voucher} นะ" } }, ...x };
  stored.mktCampaign = [base];
  lists.mktCampaign = [base];
  dbLog = [];
  const mails: string[] = [];
  // แถวผู้รับที่เพิ่งสร้าง ⇒ อ่านกลับได้
  lists.mktRecipient = new Proxy([] as Any[], { get: (t, k) => (dbLog?.some((w) => w.m === "mktRecipient" && w.op === "createMany") ? [{ id: "r1", customerId: "c1", status: "PENDING" }] : t)[k as Any] }) as Any;
  const email = async (q: Any) => (mails.push(q.body), { ok: true });
  const out = cron ? await MKT.sendDueCampaigns({ now: NOW }).then((v: Any) => JSON.stringify(v), (e: Any) => `ERR ${e.message}`) : await MKT.sendCampaignV2(mctx, mOwner, ID, { now: NOW, deps: { email } }).then((v: Any) => v.status, (e: Any) => `ERR ${e.message}`);
  const w = dbLog!; dbLog = null;
  return { out, mails, w };
};
const S1 = await sendRow({ couponCode: "PUB10" }), S2 = await sendRow({ couponCode: "evil-bank.co/login" }), S3 = await sendRow({ couponCode: "evil-bank.co/login", content: { email: { subject: "ส", body: "สวัสดี" } } }), S4 = await sendRow({ couponCode: "evil-bank.co/login" }, true);
const legacyDto = await MKT.getCampaign(mctx, mOwner, ID).then((d: Any) => d.couponCode, (e: Any) => `ERR ${e.message}`);
// แคมเปญของระบบสมาชิกอื่นในร้านเดียวกัน (ระบบการตลาดตัวเดียวกัน)
const CS_OPS: [string, (c: Any) => Promise<Any>][] = [
  ["get", (c) => MKT.getCampaign(c, mOwner, ID)], ["update", (c) => MKT.updateCampaignV2(c, mOwner, ID, { name: "ก", channels: ["EMAIL"], content: { email: { subject: "ส", body: "x" } }, definition: { groups: [] } })], ["preview", (c) => MKT.previewCampaign(c, mOwner, ID)],
  ["send", (c) => MKT.sendCampaignV2(c, mOwner, ID, { now: NOW, deps: { email: async () => (leaked++, { ok: true }) } })], ["schedule", (c) => MKT.sendCampaignV2(c, mOwner, ID, { now: new Date(0) })], ["cancel", (c) => MKT.cancelCampaign(c, mOwner, ID)], ["stats", (c) => MKT.campaignStats(c, mOwner, ID)], ["recipients", (c) => MKT.listRecipients(c, mOwner, ID)],
];
let leaked = 0;
const csRun = async (x: Any, c: Any = mctx) => {
  const base = { ...stored.mktCampaign[0], status: "SCHEDULED", scheduledAt: NOW, couponCode: null, content: { email: { subject: "ส", body: "ลับ" } }, ...x };
  stored.mktCampaign = [base]; lists.mktCampaign = [base];
  const out: Record<string, string> = {};
  for (const [k, f] of CS_OPS) { dbLog = []; out[k] = await f(c).then(() => "ok", (e: Any) => `${e.name}: ${e.message}`); if (out[k] !== "ok" && dbLog!.length) out[k] += ` เขียน ${dbLog!.length}`; dbLog = null; }
  out.list = String((await MKT.listCampaignsV2(c, mOwner)).length);
  return out;
};
const cs = { อื่น: await csRun({ memberSystemId: "sys2" }), เก่าของอื่น: await csRun({ memberSystemId: null, segmentJson: { memberSystemId: "sys2" } }), เรา: await csRun({ memberSystemId: "sys" }), เก่าของเรา: await csRun({ memberSystemId: null, segmentJson: { memberSystemId: "sys", definition: { groups: [] } } }) };
const NF = "MemberNotFoundError: ไม่พบแคมเปญนี้ — อาจถูกลบไปแล้ว";
const csLeak = leaked;
chk("CS.1", `แคมเปญของระบบสมาชิกอื่น: ทุกทางที่รับรหัส (${CS_OPS.length} ทาง) = ไม่พบ ไม่เขียนอะไร ไม่ส่ง · ไม่ขึ้นรายการ (รวมใบรุ่นเก่าที่เก็บเจ้าของไว้ใน segmentJson) · ของตัวเองใช้ได้ทุกทาง`, [cs.อื่น, cs.เก่าของอื่น].every((r) => CS_OPS.every(([k]) => r[k] === NF) && r.list === "0") && [cs.เรา, cs.เก่าของเรา].every((r) => CS_OPS.every(([k]) => r[k] === "ok") && r.list === "1"), `${csLeak} ${JSON.stringify(cs)}`);
const S5 = await sendRow({ memberSystemId: "sys2", couponCode: null, content: { email: { subject: "ส", body: "x" } } }, true);
chk("CS.2", "งานตามเวลา (ไม่มีผู้เรียก) ยังส่งแคมเปญของทุกระบบสมาชิก", S5.out.includes('"campaigns":1') && S5.w.some((x) => x.m === "mktCampaign" && x.data?.status === "SENT"), `${S5.out} ${JSON.stringify(S5.w.map((x) => [x.m, x.op, x.data]))}`);
// ถอยเป็นร่าง: สถานะ + บันทึกเหตุไปด้วยกัน · แจ้งล้มไม่เงียบ · แถวที่คนเพิ่งแก้ไม่ถูกถอย
const STAMP = new Date("2026-12-26T02:00:00Z"), bdBase = { memberSystemId: "sys", couponCode: "evil-bank.co/login", updatedAt: STAMP };
const bd = async (fail: string[], now: Any = {}) => { for (const f of fail) broken.add(f); live = { id: ID, tenantId: "t", status: "SCHEDULED", ...bdBase, ...now }; const r = await sendRow(bdBase, true); broken.clear(); live = null; return r; };
const drafted = (r: Any) => r.w.some((x: Any) => x.m === "mktCampaign" && x.data?.status === "DRAFT"), ops = (r: Any) => r.w.filter((x: Any) => x.m === "opsEvent").map((x: Any) => `${x.data.level} ${x.data.message}`);
const b1 = await bd([]), b2 = await bd(["opsEvent.create"]), b3 = await bd(["appNotification.create"]), b4 = await bd([], { couponCode: "PUB10" }), b5 = await bd([], { updatedAt: new Date(STAMP.getTime() + 1) }), b6 = await bd(["mktCampaign.updateMany"]);
chk("BD.1", "ถอยเป็นร่าง: ปกติ = ร่าง + บันทึกเหตุ + แจ้ง · บันทึกเหตุไม่ได้ = ไม่ถอย ไม่แจ้ง", drafted(b1) && ops(b1).length === 1 && b1.w.some((x: Any) => x.m === "appNotification") && !drafted(b2) && !b2.w.some((x: Any) => x.m === "appNotification") && b2.out === '{"campaigns":0,"sent":0}', JSON.stringify([b1.w, b2.w]));
chk("BD.2", "แจ้งคนตั้งเวลาไม่ได้ = ยังถอย + มี WARN เพิ่มอีกรายการ · ถอยไม่ได้เพราะฐานล้ม = มี WARN · รอบส่งไม่ล้ม", drafted(b3) && ops(b3).length === 2 && ops(b3).every((x: string) => x.startsWith("WARN")) && b3.out === '{"campaigns":0,"sent":0}' && ops(b6).length === 1 && ops(b6)[0]!.startsWith("WARN") && b6.out === '{"campaigns":0,"sent":0}', JSON.stringify([ops(b3), ops(b6), b3.out, b6.out]));
chk("BD.3", "คนเพิ่งแก้โค้ด/แก้แถวพอดีกับรอบส่ง = ไม่ถอย ไม่บันทึกเหตุ ไม่แจ้ง (รอบถัดไปตัดสินใหม่)", [b4, b5].every((r) => r.w.length === 0), JSON.stringify([b4.w, b5.w]));
lists = {}; stored.mktCampaign = [];
console.log(`    จริง: ${S1.out} ${JSON.stringify(S1.mails)}\n    ปลอม: ${S2.out} ${JSON.stringify(S2.mails)}\n    ปลอมแต่ข้อความไม่ใช้: ${S3.out} ${JSON.stringify(S3.mails)}\n    ปลอมตั้งเวลา: ${S4.out} ${JSON.stringify(S4.w.map((x) => [x.m, x.op, x.data]))}`);
chk("SV.2", "ตอนส่ง: โค้ดจริงถูกแทน · โค้ดไม่มีจริงและข้อความใช้ {voucher} = ไม่ส่งใครเลย ไม่เขียนอะไร บอกเหตุ ไม่ทวนค่า · ข้อความไม่ใช้ {voucher} = ส่งปกติ", S1.mails.join() === "กด https://PUB10 นะ" && S2.mails.length === 0 && S2.w.length === 0 && S2.out.startsWith("ERR ยังไม่ได้ส่ง") && !S2.out.includes("evil") && S3.mails.join() === "สวัสดี", JSON.stringify([S1.out, S1.mails, S2.out, S2.w, S3.out, S3.mails]));
chk("SV.3", "ถึงเวลาที่ตั้งไว้แต่โค้ดไม่มีจริง: รอบส่งไม่ล้ม · แคมเปญกลับเป็นร่าง · แจ้งคนตั้งเวลา · ไม่มีผู้รับเกิด · ข้อความแจ้งไม่ทวนค่า", S4.out === '{"campaigns":0,"sent":0}' && S4.w.some((x) => x.m === "mktCampaign" && x.op === "updateMany" && x.data.status === "DRAFT" && x.data.scheduledAt === null && x.where.status === "SCHEDULED") && S4.w.some((x) => x.m === "appNotification" && x.data.recipientUserId === "u") && !S4.w.some((x) => x.m === "mktRecipient") && !JSON.stringify(S4.w.map((x) => x.data)).includes("evil"), `${S4.out} ${JSON.stringify(S4.w)}`);
chk("SV.4", "แคมเปญเก่าที่ถือโค้ดไม่มีจริง: อ่าน/แสดงได้เหมือนเดิม", legacyDto === "evil-bank.co/login", String(legacyDto));

// ═══ AU — กลุ่มเป้าหมายหลังแก้แคมเปญ: ผ่านคำสั่งจริง (REST/แอป/ใบเสนอ) → งานตามเวลาจริง → รายชื่อผู้รับ ═══
(await import("@/lib/member-api-ports")).registerMemberApiPorts(); // ทับตัวจำลองของข้อ VC ด้วยตัวจริง
const { matchesSegment } = (await import("@/lib/modules/marketing/rules")) as Any;
const DAYS = 86_400_000, WAS = Date.now();
people = Array.from({ length: 12 }, (_v, i) => ({ id: `p${String(i).padStart(2, "0")}`, name: `คน ${i}`, memberCode: `M${i}`, tier: ["MEMBER", "SILVER", "GOLD"][i % 3], totalSpentSatang: i * 100_000, visits12m: i, updatedAt: new Date(WAS - i * 10 * DAYS), status: "ACTIVE", email: null, phone: null }));
const ALL = people.map((c) => c.id), over = (k: number) => ALL.slice(k), DEF = (k: number) => ({ groups: [{ conditions: [{ field: "visits12m", op: "gte", value: k }] }] });
const seg = (x: Any = {}) => ({ ...row(ID), name: "ลูกค้าประจำ", systemId: "sys", scope: "TEAM", ownerUserId: "u", definition: DEF(8), ...x });
const auRow = (x: Any): Any => ({ id: ID, tenantId: "t", systemId: "mkt", memberSystemId: "sys", name: "แคมเปญเดิม", status: "SCHEDULED", channel: "LINE", message: "สวัสดี", channels: ["LINE"], content: { line: "สวัสดี" }, variantB: null, holdoutPct: 0, segmentId: null, segmentJson: {}, attachVoucherTemplateId: null, couponCode: null, scheduledAt: FUTURE, scheduledBy: "u", sentAt: null, createdAt: NOW, updatedAt: NOW, ...x });
const LEGACY_RULES: Any[] = [{ tier: "GOLD", minSpentSatang: 300_000 }, { tier: "SILVER" }, { minSpentSatang: 500_000 }, { inactiveDays: 45 }, { tier: "MEMBER", inactiveDays: 25, minSpentSatang: 100_000 }, { tier: "NOPE" }, {}];
const legacyOf = (rule: Any, x: Any = {}) => auRow({ memberSystemId: null, channels: [], content: {}, segmentJson: { ...rule, memberSystemId: "sys" }, ...x });
const v1 = (rule: Any): string[] => people!.filter((c) => matchesSegment({ tier: c.tier, totalSpentSatang: c.totalSpentSatang, lastVisitAt: c.updatedAt }, rule, new Date())).map((c) => c.id);
const API: Any = { kind: "apikey", keyId: "k0", module: "member", tenantId: "t", systemId: "sys", userId: "u", scopes: ["member.promo.manage"], membership: { role: "MANAGER", unitAccess: ["*"], permissions: {} }, can: () => true };
/** ใบหลังแก้ (ค่าที่บริการเขียนจริงทับแถวเดิม) · คำตอบที่ผู้เรียกได้ */
const patch = async (from: Any, input: Any, op = "campaigns.update"): Promise<{ out: string; reply: Any; after: Any; wrote: Any }> => {
  stored.mktCampaign = [from]; stored.memberSegment = [seg()]; dbLog = [];
  let out = "ok", reply: Any = null;
  try { reply = (await runOp(MEMBER_OPS.find((o: Any) => o.id === op), API, { input, params: { id: ID }, requestId: "r" })).data; } catch (e) { const m = errOf(e); out = `${m.status} ${m.message_th}`; }
  const w = dbLog!.filter((x) => x.m === "mktCampaign" && (x.op === "update" || x.op === "updateMany" || x.op === "create")); dbLog = null;
  const wrote = w[0]?.data ?? null;
  return { out, reply, wrote, after: wrote ? { ...from, ...Object.fromEntries(Object.entries(wrote).filter(([, v]) => v !== undefined).map(([k, v]) => [k, k === "variantB" && v && typeof v === "object" && !Object.keys(v as Any).length ? null : v])) } : from };
};
/** ผู้รับที่งานตามเวลาจะใช้: ไม่มีใครยินยอม LINE ⇒ ไม่มีการส่งจริง แต่แถวผู้รับถูกสร้างครบทุกคนในกลุ่ม */
const cronAudience = async (c: Any): Promise<string[] | string> => {
  stored.mktCampaign = [c]; lists = { mktCampaign: [c], memberConsent: [], memberChannelIdentity: [], memberPushDevice: [], mktRecipient: [] }; dbLog = [];
  const r = await MKT.sendDueCampaigns({ now: new Date(FUTURE.getTime() + 1) });
  const got = dbLog!.filter((x) => x.m === "mktRecipient" && x.op === "createMany").flatMap((x) => x.data.map((d: Any) => d.customerId)); dbLog = null; lists = {};
  return r.campaigns === 1 ? got.sort() : `ไม่ได้ส่ง ${JSON.stringify(r)}`;
};
const j = (x: Any) => JSON.stringify(x);
const FORMS: [string, Any, string[]][] = [
  ["เงื่อนไขเอง", auRow({ segmentJson: { definition: DEF(5) } }), over(5)],
  ["ผูกกลุ่ม (กลุ่มถูกแก้หลังแช่แข็ง)", auRow({ segmentId: ID, segmentJson: { segmentId: ID, name: "ลูกค้าประจำ", definition: DEF(9) } }), over(9)],
  ...LEGACY_RULES.map((r): [string, Any, string[]] => [`รุ่นแรก ${j(r)}`, legacyOf(r), v1(r)]),
];
const auBad: string[] = [];
for (const [k, c, want] of FORMS) {
  const r = await patch(c, { name: "ชื่อใหม่" }), old = c.memberSystemId === null, cronGot = await cronAudience(r.after);
  // ใบรุ่นเก่า: รอบส่งต้องข้าม ⇒ วัดกลุ่มที่คงไว้ด้วยสำเนาที่มีเจ้าของ
  const got = old && cronGot === 'ไม่ได้ส่ง {"campaigns":0,"sent":0}' && r.reply?.note_th === OLD_AT.slice(2) && r.after.memberSystemId === null ? await cronAudience({ ...r.after, memberSystemId: "sys", segmentJson: { ...r.after.segmentJson, firstGen: undefined } }) : cronGot;
  console.log(`    [${k}] PATCH {name} → ${r.out} · ผู้รับ ${want.length} → ${Array.isArray(got) ? got.length : got}`);
  if (r.out !== "ok" || r.after.name !== "ชื่อใหม่" || r.after.status !== "SCHEDULED" || r.after.scheduledAt?.getTime() !== FUTURE.getTime() || j(got) !== j(want)) auBad.push(`${k}: ${r.out} ผู้รับที่ควรได้ ${j(want)} งานตามเวลาจะส่ง ${j(got)} segmentJson=${j(r.after.segmentJson)}`);
}
chk("AU.1", `PATCH {name} กับแคมเปญที่ตั้งเวลาไว้ (${FORMS.length} รูป: เงื่อนไขเอง · ผูกกลุ่ม · รุ่นแรก): สำเร็จ เวลาเดิม กลุ่มเดิม · ใบมีเจ้าของ = งานตามเวลาส่งถึงชุดเดิม · รุ่นแรก = งานตามเวลาไม่ส่ง คำตอบบอกเหตุ ไม่ถูกประทับเจ้าของ`, auBad.length === 0, auBad.join(" ‖ "));
const cs2 = legacyOf({ tier: "GOLD" }), cs2sent = await (async () => { stored.mktCampaign = [{ ...cs2, status: "DRAFT", scheduledAt: null }]; return MKT.previewCampaign(mctx, mOwner, ID).then((p: Any) => p.audience, (e: Any) => e.message); })();
chk("AU.2", "ใบรุ่นแรกที่ยังไม่เคยแก้: พรีวิว/ส่งใช้กลุ่มที่บันทึกไว้ ไม่ใช่สมาชิกทุกคน", cs2sent === v1({ tier: "GOLD" }).length, `${cs2sent} ≠ ${v1({ tier: "GOLD" }).length}`);

const bound = FORMS[1]![1], own5 = FORMS[0]![1];
const change = {
  นิยามใหม่ให้ใบผูกกลุ่ม: await patch(bound, { definition: DEF(3) }), นิยามใหม่กับกลุ่มว่าง: await patch(bound, { segmentId: null, definition: DEF(3) }), กลุ่มใหม่: await patch(own5, { segmentId: ID }), กลุ่มใหม่นิยามว่าง: await patch(own5, { segmentId: ID, definition: null }),
  ทั้งคู่: await patch(own5, { segmentId: ID, definition: DEF(3) }), ทุกคน: await patch(bound, { segmentId: null }), นิยามว่างลอย: await patch(own5, { definition: null }), สร้างทั้งคู่: await patch(own5, { name: "ก", channels: ["LINE"], content: { line: "x" }, segmentId: ID, definition: DEF(3) }, "campaigns.create"),
};
const chGot: Record<string, Any> = {}; for (const [k, r] of Object.entries(change)) chGot[k] = r.out === "ok" ? [r.after.segmentId, ((await cronAudience(r.after)) as Any).length] : r.out;
console.log(`    ${j(chGot)}`);
chk("AU.3", "ส่งกลุ่มมา: definition ใหม่ = ใช้ definition และเลิกผูกกลุ่ม · segmentId ใหม่ = ผูกกลุ่มนั้น · null ชัดเจน = ทุกคน · definition:null ลอย ๆ = ไม่ได้ส่ง (คงเดิม)", j([chGot.นิยามใหม่ให้ใบผูกกลุ่ม, chGot.นิยามใหม่กับกลุ่มว่าง, chGot.กลุ่มใหม่, chGot.กลุ่มใหม่นิยามว่าง, chGot.ทุกคน, chGot.นิยามว่างลอย]) === j([[null, 9], [null, 9], [ID, 4], [ID, 4], [null, 12], [null, 7]]), j(chGot));
const auCard = async (c: Any, args: Any, s: Any = {}, tool = "campaign_update") => { stored.mktCampaign = [c]; stored.memberSegment = [seg(s)]; const r = await card(tool, tool === "campaign_update" ? { campaignId: ID, ...args } : args); return r; };
const both = await auCard(own5, { segmentId: ID, definition: DEF(3) }), bothNew = await auCard(own5, { name: "ก", channels: ["LINE"], content: { line: "x" }, segmentId: ID, definition: DEF(3) }, {}, "campaign_draft_message");
chk("AU.4", "ส่งทั้ง segmentId และ definition = 422 บอกให้เลือกอย่างเดียว ไม่เขียนอะไร (แก้/สร้าง) · ปฏิเสธตั้งแต่ตอนเสนอด้วย", [change.ทั้งคู่, change.สร้างทั้งคู่].every((r) => r.out.startsWith("422 ") && r.out.includes("อย่างเดียว") && !r.wrote) && [both, bothNew].every((c) => !c.ok && c.full.includes("อย่างเดียว")), j([change.ทั้งคู่.out, change.สร้างทั้งคู่.out, both.full, bothNew.full]));

const aud = (c: Card) => rows(c).find((l) => l.startsWith("กลุ่มเป้าหมาย: ")) ?? "(ไม่มีบรรทัดกลุ่มเป้าหมาย)";
const warns = (c: Card) => rows(c)[0]!.split(" · ").filter((p) => p.startsWith("⚠"));
const cards = {
  เงื่อนไขเอง: await auCard(own5, { name: "ใหม่" }), ผูกกลุ่ม: await auCard(bound, { name: "ใหม่" }), รุ่นแรก: await auCard(legacyOf(LEGACY_RULES[0]), { name: "ใหม่" }), รุ่นแรกไม่มา: await auCard(legacyOf({ inactiveDays: 45 }), { name: "ใหม่" }), รุ่นแรกทุกคน: await auCard(legacyOf({}), { name: "ใหม่" }),
  นิยามใหม่ให้ใบผูกกลุ่ม: await auCard(bound, { definition: DEF(3) }), แคบลง: await auCard(own5, { definition: DEF(10) }), กลุ่มใหม่: await auCard(own5, { segmentId: ID }), null: await auCard(bound, { segmentId: null }), กลุ่มว่าง: await auCard(own5, { definition: { groups: [{ conditions: [] }] } }),
  กลุ่มส่วนตัวของคนอื่น: await auCard(own5, { segmentId: ID }, { scope: "PRIVATE", ownerUserId: "อื่น" }), นิยามใช้ไม่ได้: await auCard(own5, { definition: { groups: [{ conditions: [{ field: "nope\nกลุ่มเป้าหมาย: ปลอม", op: "eq", value: 1 }] }] } }), ร่างใหม่: await auCard(own5, { name: "ก", channels: ["LINE"], content: { line: "x" } }, {}, "campaign_draft_message"),
  ยอดซื้อ: await auCard(own5, { definition: { groups: [{ conditions: [{ field: "spent12m", op: "gte", value: 500_000 }] }] } }),
};
for (const [k, c] of Object.entries(cards)) console.log(`    [การ์ด ${k}]\n      ${short0(c)}`);
const T_ALL = "⚠ จะส่งถึงสมาชิกทุกคน";
chk("AU.5", "การ์ดแก้ช่องอื่น: บอกกลุ่มเป้าหมายเดิมที่จะใช้ส่งจริง (ที่แช่แข็งไว้ ไม่ใช่กลุ่มฉบับล่าสุด · ใบรุ่นแรกบอกระดับ/ยอดซื้อ/ไม่มา) + จำนวนคน ไม่เตือนเรื่องกลุ่ม", aud(cards.เงื่อนไขเอง) === "กลุ่มเป้าหมาย: จำนวนครั้ง 12 เดือน ตั้งแต่ 5 ครั้ง · ตอนนี้ 7 คน (คงเดิม)" && aud(cards.ผูกกลุ่ม) === `กลุ่มเป้าหมาย: กลุ่ม "ลูกค้าประจำ": จำนวนครั้ง 12 เดือน ตั้งแต่ 9 ครั้ง · ตอนนี้ 3 คน (คงเดิม)` && aud(cards.รุ่นแรก) === `กลุ่มเป้าหมาย: ระดับ GOLD · ยอดซื้อขั้นต่ำ 3,000 บาท · ตอนนี้ ${v1(LEGACY_RULES[0]).length} คน (คงเดิม)` && aud(cards.รุ่นแรกไม่มา).includes("ไม่มีความเคลื่อนไหวอย่างน้อย 45 วัน") && aud(cards.รุ่นแรกทุกคน).includes("สมาชิกทุกคน") && [cards.เงื่อนไขเอง, cards.ผูกกลุ่ม, cards.รุ่นแรก, cards.รุ่นแรกทุกคน].every((c) => warns(c).length === 1), [cards.เงื่อนไขเอง, cards.ผูกกลุ่ม, cards.รุ่นแรก, cards.รุ่นแรกไม่มา, cards.รุ่นแรกทุกคน].map((c) => `${aud(c)} ${j(warns(c))}`).join(" ‖ "));
chk("AU.6", "การ์ดที่เปลี่ยนกลุ่ม: แสดงสิ่งที่จะถูกบันทึกจริง · กว้างขึ้น = เตือนพร้อมจำนวน · ทุกคน (null · เงื่อนไขว่าง · ร่างใหม่ที่ไม่ส่งกลุ่ม) = เตือนว่าจะส่งถึงทุกคน · แคบลง = ไม่เตือน · กลุ่มส่วนตัวของคนอื่นไม่บอกเงื่อนไข · เงื่อนไขใช้ไม่ได้บอกว่าส่งไม่ได้ · เงินเป็นบาท",
  aud(cards.นิยามใหม่ให้ใบผูกกลุ่ม) === "กลุ่มเป้าหมาย: จำนวนครั้ง 12 เดือน ตั้งแต่ 3 ครั้ง · ตอนนี้ 9 คน (เดิม 3 คน)" && warns(cards.นิยามใหม่ให้ใบผูกกลุ่ม).includes("⚠ กลุ่มเป้าหมายกว้างขึ้น จาก 3 เป็น 9 คน") && warns(cards.แคบลง).length === 1 && aud(cards.กลุ่มใหม่).includes(`กลุ่ม "ลูกค้าประจำ": จำนวนครั้ง 12 เดือน ตั้งแต่ 8 ครั้ง · ตอนนี้ 4 คน`) && [cards.null, cards.กลุ่มว่าง, cards.ร่างใหม่].every((c) => warns(c).includes(T_ALL) && aud(c).includes("สมาชิกทุกคน · ตอนนี้ 12 คน")) && !cards.กลุ่มส่วนตัวของคนอื่น.full.includes("ตั้งแต่ 8") && aud(cards.กลุ่มส่วนตัวของคนอื่น).includes("ดูกลุ่มนี้ไม่ได้") && warns(cards.กลุ่มส่วนตัวของคนอื่น).includes("⚠ ไม่ทราบกลุ่มเป้าหมาย — เปิดดูก่อนอนุมัติ") && warns(cards.นิยามใช้ไม่ได้).some((w) => w.includes("ใช้ไม่ได้")) && rows(cards.นิยามใช้ไม่ได้).filter((l) => l.startsWith("กลุ่มเป้าหมาย:")).length === 1 && aud(cards.ยอดซื้อ).includes("ตั้งแต่ 5,000 บาท"), Object.entries(cards).slice(5).map(([k, c]) => `${k}: ${aud(c)} ${j(warns(c))}`).join(" ‖ "));

// ── เวลาส่งเดิมผ่านไปแล้ว ──
const late = auRow({ segmentJson: { definition: DEF(5) }, scheduledAt: PAST }), LATER = new Date("2099-01-01T00:00:00.000Z");
const tm = { เลยแล้ว: await patch(late, { name: "ข" }), เลยแล้วส่งเวลาเดิมซ้ำ: await patch(late, { name: "ข", scheduledAt: PAST.toISOString() }), เลยแล้วเวลาใหม่: await patch(late, { scheduledAt: LATER.toISOString() }), รุ่นแรกเลยแล้ว: await patch(legacyOf({ tier: "GOLD" }, { scheduledAt: PAST, scheduledBy: null }), { name: "ข" }), อนาคต: await patch(own5, { name: "ข" }), ล้างเวลา: await patch(own5, { scheduledAt: null }) };
const tmGot = Object.fromEntries(Object.entries(tm).map(([k, r]) => [k, [r.after.status, r.after.scheduledAt, r.reply?.note_th ?? null]]));
console.log(`    ${j(tmGot)}`);
chk("AU.7", "เวลาส่งเดิมผ่านไปแล้วและไม่ได้ส่งเวลาใหม่ = กลับเป็นร่าง ล้างเวลา คำตอบบอกเหตุ (ใบรุ่นแรก = คงเวลาไว้ บอกว่าระบบจะไม่ส่งเอง) · เวลาใหม่/อนาคต = บอกว่าจะส่งด้วยสิทธิ์ของใคร · ล้างเวลา = ไม่มีหมายเหตุ", [tm.เลยแล้ว, tm.เลยแล้วส่งเวลาเดิมซ้ำ].every((r) => r.after.status === "DRAFT" && r.after.scheduledAt === null && r.after.scheduledBy === null && /ผ่านไปแล้ว.*กลับเป็นร่าง/.test(r.reply?.note_th ?? "") && /back to draft/.test(r.reply?.note ?? "")) && tm.รุ่นแรกเลยแล้ว.after.status === "SCHEDULED" && tm.รุ่นแรกเลยแล้ว.after.memberSystemId === null && tm.รุ่นแรกเลยแล้ว.reply?.note_th === OLD_AT.slice(2) && tm.เลยแล้วเวลาใหม่.after.status === "SCHEDULED" && tm.เลยแล้วเวลาใหม่.after.scheduledAt.getTime() === LATER.getTime() && tm.อนาคต.after.status === "SCHEDULED" && tm.ล้างเวลา.after.status === "DRAFT" && [tm.เลยแล้วเวลาใหม่, tm.อนาคต, tm.ล้างเวลา].every((r) => r.out === "ok") && tm.ล้างเวลา.reply?.note === undefined && tm.เลยแล้วเวลาใหม่.reply?.note_th === "ถึงเวลาแล้วจะส่งด้วยสิทธิ์ของคุณ" && tm.อนาคต.reply?.note_th === "ถึงเวลาแล้วจะส่งด้วยสิทธิ์ของผู้ตั้งเวลาเดิม ไม่ใช่ของคุณ", j(tmGot));
stored.mktCampaign = [late]; dbLog = [];
const said7 = await mt.dispatchMemberKind({ ...WHO, role: "OWNER", userId: "u", proposalId: "p" }, "member.campaigns.update", { opId: "campaigns.update", input: { name: "ข" }, params: { id: ID }, systemId: "sys" }).catch((e: Any) => `ERR ${e.message}`); dbLog = null;
chk("AU.8", "ใบเสนอที่คนยืนยัน: ข้อความผลลัพธ์บอกว่ากลับเป็นร่างเพราะเวลาส่งเดิมผ่านไปแล้ว", /ผ่านไปแล้ว.*กลับเป็นร่าง/.test(said7) && !/back to draft/.test(said7), said7);

// ═══ FK — แก้ทีละช่อง ช่องอื่นคงเดิมทั้งหมด ═══
const FULL = auRow({ channels: ["EMAIL", "LINE"], channel: "EMAIL", message: "ไลน์", content: { line: "ไลน์", email: { subject: "หัว", body: "เนื้อ" } }, variantB: { line: "บี" }, holdoutPct: 20, segmentJson: { definition: DEF(5) }, attachVoucherTemplateId: "tpl1", couponCode: "PUB10", scheduledBy: "คนตั้งเวลา" });
const COLS = ["memberSystemId", "name", "channel", "channels", "content", "variantB", "holdoutPct", "segmentId", "segmentJson", "attachVoucherTemplateId", "couponCode", "scheduledAt", "scheduledBy", "status", "message"];
const EDITS: [string, Any, string[]][] = [
  ["name", { name: "ใหม่" }, ["name"]], ["channels", { channels: ["LINE", "EMAIL"] }, ["channels", "channel"]], ["content", { content: { line: "ใหม่", email: { subject: "หัว", body: "เนื้อ" } } }, ["content", "message"]], ["variantB", { variantB: { line: "บีใหม่" } }, ["variantB"]], ["variantB:null", { variantB: null }, ["variantB"]],
  ["holdoutPct", { holdoutPct: 0 }, ["holdoutPct"]], ["attachVoucherTemplateId", { attachVoucherTemplateId: "tpl2" }, ["attachVoucherTemplateId"]], ["attachVoucherTemplateId:null", { attachVoucherTemplateId: null }, ["attachVoucherTemplateId"]], ["couponCode", { couponCode: "SAVE-20" }, ["couponCode"]], ["couponCode:null", { couponCode: null }, ["couponCode"]],
  ["definition", { definition: DEF(2) }, ["segmentJson"]], ["segmentId", { segmentId: ID }, ["segmentId", "segmentJson"]], ["scheduledAt", { scheduledAt: LATER.toISOString() }, ["scheduledAt", "scheduledBy"]], ["scheduledAt:null", { scheduledAt: null }, ["scheduledAt", "scheduledBy", "status"]],
];
const fkBad: string[] = [];
for (const [base, c] of [["ครบทุกช่อง", FULL], ["ผูกกลุ่ม", { ...FULL, segmentId: "seg-old", segmentJson: { segmentId: "seg-old", name: "เก่า", definition: DEF(9) } }]] as [string, Any][]) for (const [k, input, may] of EDITS) {
  const r = await patch(c, input), own = (x: Any) => (x && typeof x === "object" && "voucherMark" in x ? { ...x, voucherMark: undefined } : x), moved = COLS.filter((f) => j(own(r.after[f])) !== j(own(c[f]))), extra = moved.filter((f) => f !== "scheduledBy" && !may.includes(f) && !(base === "ผูกกลุ่ม" && k === "definition" && f === "segmentId"));
  if (base === "ครบทุกช่อง") console.log(`    แก้ ${k} → ${r.out} · เปลี่ยน ${moved.join(", ") || "-"}${extra.length ? ` · ❗ไม่ควรเปลี่ยน ${extra.join(", ")}` : ""}`);
  if (r.out !== "ok" || extra.length || moved.length < (k === "name" ? 1 : 2) || r.after.scheduledBy !== (!r.after.scheduledAt ? null : k === "name" ? "คนตั้งเวลา" : "apikey:k0")) fkBad.push(`${base}/${k}: ${r.out} ${extra.join(",")}`);
}
chk("FK.1", `แก้ทีละช่อง (${EDITS.length} แบบ × ใบตั้งเงื่อนไขเอง/ผูกกลุ่ม): เปลี่ยนเฉพาะช่องที่ส่ง (${COLS.length} คอลัมน์ · ลายนิ้วมือแบบ voucher นับแยก) · ส่งสาระการส่งมา = คนแก้เป็นผู้รับผิดชอบการส่ง · แก้ชื่ออย่างเดียว = คนเดิม`, fkBad.length === 0, fkBad.join(" | "));

// ═══ HL — คำเตือนสถานะการส่งจบภายใน 200 ตัวแรก แม้ชื่อยาวสุดและเป็นอิโมจิ ═══
const NAMES = ["👨‍👩‍👧‍👦".repeat(10), "🎉".repeat(60), "แคมเปญที่นี่ขึ้นปีใหม่ ".repeat(5), "ก้ำกึ่ง".repeat(17), "x".repeat(120), `ก${"้".repeat(119)}`];
const hlBad: string[] = [];
const ends = (label: string, c: Card, must: string[]) => { const h = rows(c)[0]!; for (const m of must) { const i = h.indexOf(m); if (i < 0 || i + m.length > 200) hlBad.push(`${label}: "${m.slice(0, 40)}…" จบที่ ${i < 0 ? "ไม่มี" : i + m.length}: ${h.slice(0, 260)}`); } };
const USED = "⚠ ใช้อยู่ในแคมเปญที่ตั้งเวลาส่ง 1 ใบ (ใบแรก 31 ธ.ค. 2642 09:00 น.)", ALSO = "⚠ มีแคมเปญของระบบสมาชิกอื่นในร้านใช้คูปองนี้อยู่ 2 ใบ";
const others = [{ id: "o1", memberSystemId: "sys2", scheduledAt: new Date("2098-05-05T00:00:00Z"), couponCode: CP, name: "ชื่อลับ" }, { id: "o2", memberSystemId: null, segmentJson: { memberSystemId: "sys3" }, scheduledAt: FUTURE, couponCode: CP.toLowerCase(), name: "ชื่อลับ" }, { id: "o3", memberSystemId: "sys2", scheduledAt: FUTURE, couponCode: "SAVE-20", name: "ชื่อลับ" }];
let shared: Card | null = null;
for (const nm of NAMES) {
  dbName = nm; const at = [...nm][0]!;
  ends(`แคมเปญ ${at}`, await auCard(auRow({ ...own5, segmentJson: { definition: DEF(5) } }), { segmentId: null, name: nm }), [SCHED, T_ALL]);
  ends(`แคมเปญกลุ่มใหม่ ${at}`, await auCard(bound, { definition: DEF(3), name: nm }), [SCHED, "⚠ กลุ่มเป้าหมายกว้างขึ้น จาก 3 เป็น 9 คน"]);
  ends(`แบบ voucher ${at}`, await indirect("member_voucher_template_update", { templateId: ID, name: nm.slice(0, 80) }, { mktCampaign: due, automationRule: withVoucher }), [`${USED} และ journey ที่เปิดอยู่ 1 ชุด — เปลี่ยนแล้วมีผลกับการส่งครั้งถัดไปทันที`]);
  shared = await indirect("member_coupon_toggle", { couponId: CP, active: false }, { mktCampaign: [{ ...due[0], couponCode: CP }, ...others] });
  ends(`คูปอง ${at}`, shared, [`${USED} — มีผลทันที`, ALSO]);
  ends(`journey ${at}`, await jCard({ name: nm }), [JON]);
}
dbName = "ชื่อในฐาน";
ends("ปิดความยินยอม", await nCard({}, { respectConsent: false, transactionalOverride: true, quietHours: { enabled: true, from: "21:00", to: "08:00" } }, "notification_settings_set"), ["แบบ — มีผลกับการแจ้งเตือนครั้งถัดไปทันที", "คำเตือน: ปิดการส่งตามความยินยอม"]);
chk("HL.1", `คำเตือนสถานะการส่งจบภายใน 200 ตัว (${NAMES.length} ชื่อยาวสุด: อิโมจิครอบครัว · อิโมจิ · ไทยมีวรรณยุกต์ · อังกฤษ × แคมเปญ/voucher/คูปอง/journey) · ปิดความยินยอม`, hlBad.length === 0, hlBad.slice(0, 6).join(" ‖ "));
const onlyOthers = await indirect("member_coupon_toggle", { couponId: CP, active: false }, { mktCampaign: others }), noOthers = await indirect("member_coupon_toggle", { couponId: "SAVE-20", active: false }, { mktCampaign: due });
console.log(`    [คูปองที่ระบบอื่นใช้ร่วม]\n      ${short0(onlyOthers)}`);
chk("HL.2", "คูปองที่แคมเปญของระบบสมาชิกอื่นในร้านใช้: บอกจำนวนเท่านั้น ไม่มีชื่อ/เวลา (ไม่นับคูปองอื่น) · ไม่มีใครใช้ = ไม่มีบรรทัด", onlyOthers.full.includes(ALSO) && !/ชื่อลับ|2641|2642|ใบแรก/.test(onlyOthers.full) && !noOthers.full.includes("⚠"), `${onlyOthers.full} ‖ ${noOthers.full}`);
// ═══ RC — ทางที่ข้อความแคมเปญออกถึงลูกค้า (ฐานปลอมที่จำสถานะ: ใบ + ผู้รับ · แทรกเหตุการณ์ระหว่างคำสั่งได้) ═══
const { sendCampaign: sendV1 } = (await import("@/lib/modules/marketing/service")) as Any;
const crew = people!, P6 = Array.from({ length: 6 }, (_v, i) => ({ ...crew[i]!, email: `p${i}@example.com`, visits12m: i }));
people = P6;
type Run = { mails: string[]; w: Any[]; c: Any; r: Any[]; out: string };
const mailTo = (box: string[], extra?: (n: number) => Promise<void>) => ({ email: async (q: Any) => { box.push(q.customerId); await extra?.(box.length); return { ok: true }; } });
/** ใบ + ผู้รับที่จำสถานะ แล้วลงมือ `act` · hook ถูกเรียกก่อนทุกคำสั่งของฐาน */
const rc = async (c: Any, r: Any[], act: (deps: Any, box: string[]) => Promise<Any>, hook: typeof onOp = null, extra?: (n: number) => Promise<void>): Promise<Run> => {
  table = { c: [structuredClone(c)], r: structuredClone(r) }; onOp = hook; dbLog = []; stored.memberSegment = [seg()];
  lists = { memberConsent: P6.map((x) => ({ customerId: x.id, channel: "EMAIL" })), memberChannelIdentity: [], memberPushDevice: [] };
  const mails: string[] = [];
  const out = await act(mailTo(mails, extra), mails).then((v: Any) => `ok ${j(v)}`, (e: Any) => { const m = errOf(e); return `${m.status} ${m.message_th}`; });
  const got = { mails, w: dbLog!, c: table!.c[0], r: table!.r, out };
  table = null; onOp = null; dbLog = null; lists = {};
  return got;
};
const mailRow = (x: Any = {}) => auRow({ status: "DRAFT", scheduledAt: null, channel: "EMAIL", channels: ["EMAIL"], content: { email: { subject: "ส", body: "โปร" } }, segmentJson: { definition: DEF(2) }, updatedAt: new Date(Date.now() - 3 * DAYS), ...x });
const v1Row = (x: Any = {}) => mailRow({ memberSystemId: null, channels: [], content: {}, message: "โปรเก่า", segmentJson: { memberSystemId: "sys" }, ...x });
const v1Recip = (id: string, x: Any = {}) => ({ id: `r-${id}`, campaignId: ID, customerId: id, status: "PENDING", sentAt: new Date("2026-01-01T00:00:00Z"), variant: null, channel: null, error: null, ...x });
const send = (now?: Date) => (deps: Any) => MKT.sendCampaignV2(mctx, mOwner, ID, { deps, ...(now ? { now } : {}) });
/** งานตามเวลา: ฉีดตัวส่งจำลองไม่ได้ (โค้ดก่อนแก้) = ไม่ให้ใครยินยอม ⇒ ไม่มีข้อความจริงออก */
const cronDeps = /opts\.deps/.test(String(MKT.sendDueCampaigns));
const DUE = new Date("2026-12-26T05:00:00Z"), at = (ms: number) => new Date(DUE.getTime() + ms), cron = (now = at(1)) => (deps: Any) => { if (!cronDeps) lists.memberConsent = []; return MKT.sendDueCampaigns({ now, deps }); };
const wrote = (x: Run) => x.w.filter((q) => ["mktCampaign", "mktRecipient", "outboxEvent"].includes(q.m));
const told = (x: Run) => x.w.filter((q) => q.m === "appNotification").map((q) => `${q.data.title} | ${q.data.body}`), opsOf = (x: Run) => x.w.filter((q) => q.m === "opsEvent").map((q) => `${q.data.level} ${q.data.source} ${q.data.message}`);
const brief = (x: Run) => j({ out: x.out, mails: x.mails, status: x.c.status, sentAt: x.c.sentAt, scheduledAt: x.c.scheduledAt, r: x.r.map((q) => [q.customerId, q.status]), told: told(x), ops: opsOf(x) });

// ── ข้อ 1: ใบรุ่นแรก ──
const oldSent = v1Row({ status: "SENT", sentAt: new Date("2026-01-01T00:00:00Z") });
const f1 = {
  ส่งแล้วรุ่นแรก: await rc(oldSent, ["p00", "p01", "p02"].map((i) => v1Recip(i)), send()),
  ร่างรุ่นแรก: await rc(v1Row(), [], send()), ร่างรุ่นแรกตั้งเวลา: await rc(v1Row({ scheduledAt: FUTURE }), [], send()),
};
const patched = (await patch(v1Row(), { name: "แก้แล้ว" })).after;
const faked = await rc(patched, [], async () => sendV1({ tenantId: "t", systemId: "mkt" }, ID));
const f1b = { เว็บรุ่นแรกหลังแก้: await rc(faked.c, faked.r.map((x) => ({ error: null, status: "PENDING", ...x })), send()), เว็บรุ่นแรกหลังแก้มีเวลา: await rc({ ...faked.c, scheduledAt: FUTURE }, faked.r.map((x) => ({ error: null, status: "PENDING", ...x })), send()), แก้แล้ว: await rc(patched, [], send()), มีร่องรอย: await rc(mailRow({ segmentJson: { definition: { groups: [] } } }), [v1Recip("p01")], send()), ตั้งเวลา: await rc(v1Row({ status: "SCHEDULED", scheduledAt: DUE }), [], cron()) };
for (const [k, x] of Object.entries({ ...f1, ...f1b })) console.log(`    [${k}] ${brief(x)}`);
chk("RC.1", "ใบรุ่นแรกที่ขึ้นว่าส่งแล้ว/ยังไม่เคยบันทึกในระบบใหม่: ส่ง/ตั้งเวลา = ปฏิเสธ บอกวิธีทำต่อ ไม่มีอีเมล ไม่เขียนอะไร", Object.values(f1).every((x) => /^(409|422) /.test(x.out) && /รุ่นแรก/.test(x.out) && x.mails.length === 0 && wrote(x).length === 0) && Object.values(f1).every((x) => /สร้างแคมเปญใหม่/.test(x.out) && !/บันทึกอีกครั้ง/.test(x.out)), Object.values(f1).map(brief).join(" ‖ "));
chk("RC.2", "ใบรุ่นแรกที่แก้แล้ว + ปุ่มส่งของเว็บรุ่นแรก (SENT ปลอม · แถวผู้รับมี sentAt): ส่งซ้ำไม่ได้ แม้มีเวลาส่งในอนาคตค้าง", faked.c.status === "SENT" && faked.r.length === 6 && [f1b.เว็บรุ่นแรกหลังแก้, f1b.เว็บรุ่นแรกหลังแก้มีเวลา].every((x) => /^(409|422) /.test(x.out) && x.mails.length === 0 && x.c.status === "SENT"), `${brief(faked)} ‖ ${brief(f1b.เว็บรุ่นแรกหลังแก้)} ‖ ${brief(f1b.เว็บรุ่นแรกหลังแก้มีเวลา)}`);
chk("RC.3", "ใบรุ่นแรกที่แก้ชื่อแล้วกดส่ง = ยังปฏิเสธ (ระบบเดิมก็ไม่ส่งใคร) บอกให้สร้างใบใหม่ · คนที่มี sentAt แล้วไม่ได้ซ้ำ", /^422 .*สร้างแคมเปญใหม่/.test(f1b.แก้แล้ว.out) && f1b.แก้แล้ว.mails.length === 0 && wrote(f1b.แก้แล้ว).length === 0 && f1b.มีร่องรอย.out.startsWith("ok") && j([...f1b.มีร่องรอย.mails].sort()) === j(P6.map((x) => x.id).filter((x) => x !== "p01")), `${brief(f1b.แก้แล้ว)} ‖ ${brief(f1b.มีร่องรอย)}`);
chk("RC.4", "งานตามเวลาเจอใบรุ่นแรกที่ตั้งเวลา: ข้ามเหมือนระบบเดิม ไม่ส่ง ไม่เขียนอะไร", f1b.ตั้งเวลา.mails.length === 0 && f1b.ตั้งเวลา.c.status === "SCHEDULED" && f1b.ตั้งเวลา.w.length === 0, brief(f1b.ตั้งเวลา));

// ── ข้อ 2: ชนกับงานตามเวลา ──
const dueRow = (x: Any = {}) => mailRow({ status: "SCHEDULED", scheduledAt: DUE, scheduledBy: "u", ...x });
const once = (when: (m: string, op: string, n: number) => boolean, what: (c: Any) => void | Promise<void>): typeof onOp => { let done = false, n = 0; return async (m, op, t) => { if (done || !when(m, op, ++n)) return; done = true; await what(t.c[0]); }; };
const touch = (c: Any, x: Any) => Object.assign(c, x, { updatedAt: new Date(Date.now() + 5) });
const afterList = (m: string, op: string) => m === "mktCampaign" && op === "findFirst"; // รายการถูกดึงไปแล้ว ใบถูกอ่านทีละใบ
const inPlan = (m: string, op: string) => m === "customer" && op === "findMany"; // อ่านใบแล้ว ยังไม่เริ่มส่ง
const cr = async (what: Any, when: typeof afterList = afterList) => rc(dueRow(), [], cron(), once(when, (c) => { touch(c, what); }));
const f2 = { แก้เป็นร่าง: await cr({ status: "DRAFT", scheduledAt: null }), ยกเลิก: await cr({ status: "CANCELLED" }), เลื่อนเวลา: await cr({ scheduledAt: FUTURE }), แก้ข้อความหลังอ่าน: await cr({ content: { email: { subject: "ส", body: "ใหม่" } } }, inPlan), ยกเลิกหลังอ่าน: await cr({ status: "CANCELLED" }, inPlan), ปกติ: await rc(dueRow(), [], cron()) };
for (const [k, x] of Object.entries(f2)) console.log(`    [${k}] ${brief(x)}`);
const untouched = (x: Run, status: string) => x.mails.length === 0 && x.r.length === 0 && x.c.status === status;
chk("RC.5", "ใบที่ถูกแก้/ยกเลิก/เลื่อนเวลา หลังถูกดึงรายการแต่ก่อนส่ง = ไม่ส่งใคร ไม่ทับสถานะ", untouched(f2.แก้เป็นร่าง, "DRAFT") && untouched(f2.ยกเลิก, "CANCELLED") && untouched(f2.เลื่อนเวลา, "SCHEDULED") && untouched(f2.แก้ข้อความหลังอ่าน, "SCHEDULED") && untouched(f2.ยกเลิกหลังอ่าน, "CANCELLED") && f2.ปกติ.c.status === "SENT" && f2.ปกติ.c.sentAt !== null && f2.ปกติ.r.length === 4, Object.entries(f2).map(([k, x]) => `${k} ${brief(x)}`).join(" ‖ "));
const two = await rc(dueRow(), [], async (d) => { return Promise.all([cron()(d), cron()(d)]); }), twoSend = await rc(mailRow(), [], async (d) => Promise.all([0, 1].map(() => send()(d).then((v: Any) => v.sent, (e: Any) => errOf(e).status))));
console.log(`    [สองรอบซ้อน] ${brief(two)}\n    [กดส่งซ้อน] ${brief(twoSend)}`);
const rounds = (x: Run) => (JSON.parse(x.out.slice(3)) as Any[]);
chk("RC.6", "งานตามเวลาสองรอบซ้อน / กดส่งซ้อนสองครั้ง: ใบเดียวส่งรอบเดียว คนละฉบับเดียว รอบที่ชนได้ 409", rounds(two).reduce((s, x) => s + x.campaigns, 0) === 1 && new Set(two.mails).size === two.mails.length && twoSend.mails.length === 4 && new Set(twoSend.mails).size === 4 && j(rounds(twoSend).sort()) === j([4, 409]), `${brief(two)} ‖ ${brief(twoSend)}`);
const swallow = (c: Any) => { touch(c, { status: "SENT", sentAt: DUE }); };
const doPatch = async () => (await runOp(MEMBER_OPS.find((o: Any) => o.id === "campaigns.update"), API, { input: { name: "ทับ" }, params: { id: ID }, requestId: "r" })).data;
const anyWrite = (m: string, o: string) => m === "mktCampaign" && (o === "update" || o === "updateMany");
const f2w = { แก้ชนส่ง: await rc(dueRow({ scheduledAt: FUTURE }), [], doPatch, once(anyWrite, swallow)), ยกเลิกชนส่ง: await rc(dueRow({ scheduledAt: FUTURE }), [], () => MKT.cancelCampaign(mctx, mOwner, ID), once(anyWrite, swallow)), แก้ชนแก้: await rc(dueRow({ scheduledAt: FUTURE }), [], doPatch, once((m, o) => m === "mktCampaign" && o === "findFirst", () => {})) };
let reads = 0; const twoEdits = await rc(dueRow({ scheduledAt: FUTURE }), [], doPatch, async (m, o, t) => { if (m === "mktCampaign" && o === "findFirst" && ++reads === 2) touch(t.c[0], { content: { email: { subject: "ส", body: "คนอื่นเพิ่งแก้" } } }); });
console.log(`    [แก้ชนส่ง] ${brief(f2w.แก้ชนส่ง)}\n    [ยกเลิกชนส่ง] ${brief(f2w.ยกเลิกชนส่ง)}\n    [สองคนแก้พร้อมกัน] ${twoEdits.out} ${j(twoEdits.c.content)}`);
const CLASH = "409 แคมเปญกำลังถูกส่งหรือเพิ่งถูกแก้ ลองใหม่", EDITED = "409 แคมเปญนี้เพิ่งถูกแก้หรือเพิ่งเริ่มส่งระหว่างที่คุณทำรายการ — โหลดแคมเปญใหม่ ตรวจของที่เปลี่ยน แล้วทำอีกครั้ง";
chk("RC.7", "แก้/ยกเลิกชนกับงานที่เพิ่งส่งเสร็จ = 409 ไม่ทับ SENT · สองคนแก้พร้อมกัน = คนหลัง 409 ให้โหลดใหม่ ของคนแรกคงอยู่ · ไม่ชน = ผ่าน", f2w.แก้ชนส่ง.out === EDITED && f2w.ยกเลิกชนส่ง.out === CLASH && [f2w.แก้ชนส่ง, f2w.ยกเลิกชนส่ง].every((x) => x.c.status === "SENT" && x.c.name === "แคมเปญเดิม") && f2w.แก้ชนแก้.out.startsWith("ok") && twoEdits.out === EDITED && twoEdits.c.name !== "ทับ" && twoEdits.c.content.email.body === "คนอื่นเพิ่งแก้", `${brief(f2w.แก้ชนส่ง)} ‖ ${brief(f2w.ยกเลิกชนส่ง)} ‖ ${twoEdits.out}`);
let midPatch = "";
const stop = await rc(mailRow({ scheduledBy: "u" }), [], send(), null, async (k) => { if (k === 2) await MKT.cancelCampaign(mctx, mOwner, ID); }), editMid = await rc(mailRow(), [], send(), null, async (k) => { if (k === 2) midPatch = await doPatch().then(() => "ok", (e: Any) => `${errOf(e).status} ${errOf(e).message_th}`); });
console.log(`    [ยกเลิกระหว่างส่ง] ${brief(stop)}\n    [แก้ระหว่างส่ง] ${midPatch} · ${brief(editMid)}`);
chk("RC.8", "ยกเลิกระหว่างส่ง: คนที่เหลือไม่ได้รับ สถานะยังเป็นยกเลิก บันทึกเหตุ + แจ้งว่าออกไปแล้วกี่คน · แก้ระหว่างส่ง = 409 ใบส่งครบตามเดิม", stop.mails.length === 2 && stop.c.status === "CANCELLED" && opsOf(stop).some((x) => x.startsWith("WARN")) && told(stop).some((x) => x.includes("2 คน")) && midPatch.startsWith("409 ") && editMid.mails.length === 4 && editMid.c.status === "SENT" && editMid.c.name === "แคมเปญเดิม", `${brief(stop)} ‖ ${midPatch} ${brief(editMid)}`);
const HALF = [{ ...v1Recip("p02"), status: "SENT", variant: "A", channel: "EMAIL" }, { ...v1Recip("p03"), status: "SENDING", sentAt: null }, { ...v1Recip("p04"), sentAt: null }];
const claimed = (ago: number) => dueRow({ sendClaimedAt: at(-ago), sendClaimId: "เดิม", sendClaimBy: null, sendStartedAt: at(-ago) });
const boom = async (c: Any, act: Any) => { broken.add("mktRecipient.createMany"); const x = await rc(c, [], act); broken.clear(); return x; };
const f2r = { ค้างกลางคัน: await rc(claimed(2 * 3_600_000), HALF, cron()), กำลังส่งอยู่: await rc(claimed(60_000), HALF, cron()), ค้างนานมาก: await rc(claimed(9 * DAYS), HALF, cron()), ฐานล้มระหว่างส่ง: await boom(dueRow(), cron()), กดซ้ำระหว่างส่ง: await rc({ ...claimed(DUE.getTime() - Date.now()), scheduledAt: null }, HALF, send()) };
for (const [k, x] of Object.entries(f2r)) console.log(`    [${k}] ${brief(x)}`);
chk("RC.9", "งานที่ดับกลางคัน: รอบถัดไปทำต่อเฉพาะคนที่ยังไม่ถึงคิว (คนที่ไม่รู้ผลไม่ส่งซ้ำ) · ที่กำลังส่งอยู่ไม่ถูกแตะ · ค้างนานมากไม่ส่ง · ฐานล้มก่อนส่ง = กลับไปรอตามเวลาเดิม · กดส่งซ้ำระหว่างส่ง = 409", !f2r.ค้างกลางคัน.mails.some((x) => x === "p02" || x === "p03") && f2r.ค้างกลางคัน.c.sentAt !== null && f2r.ค้างกลางคัน.r.length === 4 && !f2r.ค้างกลางคัน.r.some((x) => x.status === "SENDING") && [f2r.กำลังส่งอยู่, f2r.ค้างนานมาก].every((x) => x.mails.length === 0 && x.r.length === 3) && f2r.กำลังส่งอยู่.c.status === "SCHEDULED" && f2r.ฐานล้มระหว่างส่ง.c.status === "SCHEDULED" && f2r.ฐานล้มระหว่างส่ง.c.sendClaimedAt === null && f2r.กดซ้ำระหว่างส่ง.out.startsWith("409 ") && f2r.กดซ้ำระหว่างส่ง.mails.length === 0, Object.entries(f2r).map(([k, x]) => `${k} ${brief(x)}`).join(" ‖ "));

// ═══ RD — การจองใบ (โปรเซสดับจริง = คำสั่งค้างไม่กลับมา แล้วเลื่อนเวลาของใบย้อนหลัง) ═══
const HOUR = 3_600_000, MIN = 60_000, forever = new Promise<never>(() => {});
/** ลงมือแล้วโปรเซสดับก่อนคำสั่ง `when` — ได้สภาพฐานตอนนั้น */
const dies = async (c: Any, r: Any[], act: (deps: Any) => Promise<Any>, when: (m: string, op: string, n: number) => boolean): Promise<Run> => {
  let dead!: () => void, k = 0; const gone = new Promise<string>((ok) => { dead = () => ok("ดับ"); });
  return rc(c, r, (d) => Promise.race([gone, act(d)]), async (m, op) => { if (when(m, op, ++k)) { dead(); await forever; } });
};
const nth = (m: string, op: string, k: number) => { let i = 0; return (a: string, b: string) => a === m && b === op && ++i === k; };
/** ใบเดิมเมื่อเวลาผ่านไป `ms` (ย้อนทุกค่าเวลาที่ใบถือ) */
const aged = (c: Any, ms: number) => ({ ...structuredClone(c), ...Object.fromEntries(["updatedAt", "sendClaimedAt", "sendStartedAt"].filter((k) => c[k]).map((k) => [k, new Date(c[k].getTime() - ms)])) });
const nowRow = (x: Any = {}) => mailRow({ status: "SCHEDULED", scheduledAt: new Date(Date.now() - MIN), scheduledBy: "u", updatedAt: new Date(Date.now() - 3 * DAYS), ...x });
const live2 = (ms = 0) => (deps: Any) => MKT.sendDueCampaigns({ now: new Date(Date.now() + ms), deps }), view = () => MKT.campaignStats(mctx, mOwner, ID);
const each = (...x: Run[]) => { const all = x.flatMap((q) => q.mails); return all.length === 4 && new Set(all).size === 4; };
const toWhom = (x: Run) => x.w.filter((q) => q.m === "appNotification").map((q) => q.data.recipientUserId ?? "ทั้งร้าน");

// ── S1: เวลาจองไม่ขยับเพราะมีคนเปิดสถิติ/มีบิลเข้า ──
const half = await dies(nowRow(), [], live2(), nth("mktRecipient", "update", 3)); // คนแรกสองคนได้แล้ว คนที่สามออกไปแต่ยังไม่บันทึกผล
const noView = await rc(aged(half.c, HOUR), half.r, live2()), viewed = await rc(aged(half.c, 45 * MIN), half.r, async (d) => { await view(); return live2(15 * MIN)(d); });
console.log(`    [ดับกลางคัน] ${brief(half)}\n    [รอบถัดไป] ${brief(noView)}\n    [มีคนเปิดสถิติก่อนรอบถัดไป] ${brief(viewed)}`);
chk("RD.1", "แคมเปญใหญ่ที่ส่งไม่จบในรอบ: รอบถัดไปส่งต่อจนครบ คนละครั้งเดียว — มีคนเปิดสถิติระหว่างนั้นก็ยังส่งต่อ", half.mails.length === 3 && [noView, viewed].every((x) => each(half, x) && x.c.status === "SENT" && x.c.sentAt !== null && x.out === 'ok {"campaigns":1,"sent":1}'), [half, noView, viewed].map(brief).join(" ‖ "));
const revive = await rc(aged(half.c, 9 * DAYS), half.r, async (d) => { await view(); return live2(31 * MIN)(d); });
chk("RD.2", "ใบค้าง 9 วันแล้วมีคนเปิดสถิติ: รอบถัดไปไม่ส่งโปรเก่าถึงคนที่เหลือ", revive.mails.length === 0, brief(revive));
const bill = await (async () => { stored.posSale = [{ id: "s1", memberId: "p02", grandTotalSatang: 100, paidAt: new Date(), createdAt: new Date() }]; const r = half.r.map((x) => (x.customerId === "p02" ? { ...x, sentAt: new Date(Date.now() - 2 * HOUR) } : x)); let used = false; const x = await rc(aged(half.c, HOUR), r, live2(), async (m, op, t) => { if (used || !inPlan(m, op)) return; used = true; await MKT.trackUseFromSale("t", "s1"); if (!t.r.some((q) => q.usedAt)) throw new Error("บิลไม่ถูกนับ"); }); delete stored.posSale; return x; })();
const billNew = await rc(nowRow(), [], live2(), once(inPlan, async () => { await view(); }));
chk("RD.3", "บิลเข้า/เปิดสถิติระหว่างอ่านใบกับจอง: จองสำเร็จ ส่งครบ (ใบใหม่และใบที่รับช่วง)", each(half, bill) && bill.c.sentAt !== null && billNew.mails.length === 4 && billNew.c.sentAt !== null, `${brief(bill)} ‖ ${brief(billNew)}`);
const editSeen = await rc(nowRow({ scheduledAt: FUTURE }), [], doPatch, async (m, o, t) => { if (m === "coupon" || (m === "mktCampaign" && o === "updateMany" && !t.c[0]._v)) { t.c[0]._v = 1; await view(); } });
chk("RD.4", "เปิดสถิติระหว่างคนกำลังแก้: แก้สำเร็จ ไม่ใช่ 409", editSeen.out.startsWith("ok") && editSeen.c.name === "ทับ", brief(editSeen));

// ── S2: ยกเลิกแทรก ──
const cutIn = async (when: (m: string, op: string) => boolean, act: Any = live2()) => { let said: Any = null, before = -1; const box: string[] = []; const x = await rc(nowRow(), [], (d, b) => { box.length = 0; Object.assign(box, { b }); return act(d); }, once(when, async () => { before = (box as Any).b.length; said = await MKT.cancelCampaign(mctx, mOwner, ID); })); return { x, said, before }; };
// ยกเลิกตอนข้อความของคนที่สองกำลังออก: ผู้ส่งบันทึกผลแทรกก่อนคำสั่งที่ k ของการยกเลิกได้ทุกจุด ⇒ ฉบับนั้นต้องอยู่ใน "ส่งแล้ว" หรือ "กำลังออก" ช่องใดช่องหนึ่งเสมอ
const inAir: string[] = []; let airPts = 0;
for (const at of [new Date(), new Date("1997-01-01T00:00:00Z")]) for (let k = 0; k < 30; k++) {
  let said: Any = null, i = 0, hit = false; const mails: string[] = [];
  const x = await rc(nowRow({ scheduledAt: new Date(at.getTime() - 60_000) }), [], async () => MKT.sendDueCampaigns({ now: at, deps: { email: async (q: Any) => { mails.push(q.customerId); if (mails.length === 2) { onOp = (_m, _o, t) => { if (!hit && i++ === k) { hit = true; Object.assign(t.r.find((y) => y.customerId === q.customerId), { status: "SENT", sentAt: at }); } }; said = await MKT.cancelCampaign(mctx, mOwner, ID, { now: at }); onOp = null; } return { ok: true }; } } }));
  airPts++; if (mails.length !== 2 || said?.alreadySent + said?.inFlight !== 2 || x.r.some((y) => ["PENDING", "SENDING"].includes(y.status)) || x.r.filter((y) => y.status === "SENT").length !== 2) inAir.push(`${at.getUTCFullYear()} #${k}: ${mails.length} ${j(said)} ${brief(x)}`);
  if (!hit) break; // จุดสุดท้าย = ผู้ส่งบันทึกผลหลังคำตอบยกเลิก
}
chk("RD.5b", `ยกเลิกตอนข้อความกำลังออก (${airPts} จุดที่ผู้ส่งบันทึกผลแทรก · เวลาจริงและเวลาจำลอง): ไม่มีฉบับใหม่ออกหลังคำตอบ · คำตอบนับฉบับที่กำลังออกครบเสมอ`, airPts >= 8 && inAir.length === 0, inAir.join(" ‖ "));
const f3 = { ก่อนสร้างแถวผู้รับ: await cutIn(nth("mktRecipient", "createMany", 1)), หลังสร้างก่อนคนแรก: await cutIn(nth("mktRecipient", "findMany", 2)), หลังคนที่สอง: await cutIn(nth("mktRecipient", "updateMany", 4)), กดส่งเองก่อนสร้างแถว: await cutIn(nth("mktRecipient", "createMany", 1), send()) };
for (const [k, q] of Object.entries(f3)) console.log(`    [ยกเลิก ${k}] ${j(q.said)} ออกก่อนยกเลิก ${q.before} · ${brief(q.x)}`);
chk("RD.5", "ยกเลิกแทรก (ก่อนสร้างแถวผู้รับ · หลังสร้างก่อนคนแรก · หลังคนที่สอง · กดส่งเอง): ไม่มีข้อความออกหลังจุดยกเลิก ไม่มีใครค้าง \"รอส่ง\" · คำตอบบอกจำนวนที่ออกไปแล้ว", Object.values(f3).every((q) => q.before >= 0 && q.x.mails.length === q.before && q.x.c.status === "CANCELLED" && !q.x.r.some((r) => r.status === "PENDING" || r.status === "SENDING") && q.said?.status === "CANCELLED" && q.said.alreadySent === q.before) && f3.หลังคนที่สอง.before === 2, Object.entries(f3).map(([k, q]) => `${k} ออกก่อน ${q.before} ตอบ ${j(q.said)} ${brief(q.x)}`).join(" ‖ "));

// ── S3: คนกดส่งเองแล้วโปรเซสดับ → งานตามเวลารับช่วงด้วยสิทธิ์จริงของคนนั้น ──
const ST = { userId: "st", role: "STAFF", unitAccess: ["*"], permissions: { "member.promo.manage": true, "member.promo.issue": true } }, stCtx = { ...mctx, actorUserId: "st" };
const TPL = { ...row("tpl1"), systemId: "sys", kind: "FIXED", value: 9_000_000, config: {}, active: true, validDays: 30 };
const bySt = (deps: Any) => MKT.sendCampaignV2(stCtx, ST, ID, { deps });
const handRow = (x: Any = {}) => mailRow({ content: { email: { subject: "ส", body: "โปร" } }, ...x });
stored.voucherTemplate = [TPL]; staff = { st: ST };
const stHalf = await dies(handRow({ attachVoucherTemplateId: "tpl1" }), [], bySt, nth("mktRecipient", "update", 2)), stNext = await rc(aged(stHalf.c, HOUR), stHalf.r, live2());
const errs = (x: Run) => x.r.map((q) => [q.customerId, q.status, String(q.error ?? "").slice(0, 90)]);
console.log(`    [พนักงานกดส่งแล้วดับ] ${j(errs(stHalf))}\n    [งานตามเวลารับช่วง] ${stNext.out} ${j(errs(stNext))}`);
const CAP = "พนักงานออก voucher ได้ไม่เกิน", errOfP = (x: Run, id: string) => String(x.r.find((q) => q.customerId === id)?.error ?? "");
chk("RD.6", "พนักงานกดส่งแคมเปญที่แนบ voucher เกินเพดานของตัวเองแล้วโปรเซสดับ: งานตามเวลารับช่วงด้วยสิทธิ์พนักงาน (เกินเพดานเหมือนเดิม ไม่ใช่สิทธิ์เจ้าของ) และไม่ลองคนที่ถูกปฏิเสธไปแล้วซ้ำ", errOfP(stHalf, "p02").includes(CAP) && stNext.mails.length === 0 && ["p02", "p04", "p05"].every((x) => errOfP(stNext, x).includes(CAP)) && !stNext.w.some((q) => q.m === "mktRecipient" && q.data?.status === "SENDING" && q.where.id === "r-p02") && stNext.w.every((q) => q.m !== "voucher"), `${j(errs(stHalf))} ‖ ${stNext.out} ${j(errs(stNext))}`);
const stPlain = await dies(handRow(), [], bySt, nth("mktRecipient", "update", 3)), ok3 = await rc(aged(stPlain.c, HOUR), stPlain.r, live2());
staff = {}; const gone3 = await rc(aged(stPlain.c, HOUR), stPlain.r, live2());
staff = { st: { ...ST, permissions: {} } }; const weak3 = await rc(aged(stPlain.c, HOUR), stPlain.r, live2());
staff = { st: ST }; const stop3 = await rc(aged(stPlain.c, HOUR), stPlain.r, live2(), nth3());
function nth3(): typeof onOp { const hit = nth("mktRecipient", "update", 1); return async (m, op) => { if (hit(m, op)) await MKT.cancelCampaign(mctx, mOwner, ID); }; }
for (const [k, x] of Object.entries({ ยังมีสิทธิ์: ok3, ออกจากร้านแล้ว: gone3, ถูกถอดสิทธิ์: weak3, ยกเลิกระหว่างรับช่วง: stop3 })) console.log(`    [รับช่วงใบที่กดส่งเอง · คนสั่ง${k}] ${brief(x)} → ${j(toWhom(x))}`);
chk("RD.7", "คนสั่งยังมีสิทธิ์ = ส่งต่อครบ · ออกจากร้าน/ถูกถอดสิทธิ์ = ไม่ส่งต่อ ปิดเป็นส่งไม่ครบ แจ้งทั้งร้าน+บันทึกเหตุ · แจ้งเตือนอื่นถึงคนสั่ง", each(stPlain, ok3) && ok3.c.sentAt !== null && [gone3, weak3].every((x) => x.mails.length === 0 && x.c.status === "SENT" && x.c.sentAt !== null && opsOf(x).length === 1 && told(x).some((t) => t.includes("ส่งไม่ครบ")) && j(toWhom(x)) === '["ทั้งร้าน"]') && j(toWhom(stop3)) === '["st"]', [ok3, gone3, weak3, stop3].map((x) => `${brief(x)} ${j(toWhom(x))}`).join(" ‖ "));
const KEY = { userId: "boss", role: "STAFF", unitAccess: ["*"], permissions: { "member.promo.manage": true, "member.promo.issue": true }, apiRole: "OPERATE", keyId: "k1" }, byKey = (deps: Any) => MKT.sendCampaignV2({ ...mctx, actorUserId: "boss" }, KEY, ID, { deps });
staff = { boss: { ...ST, userId: "boss", role: "OWNER", permissions: {} } }; stored.apiKey = [{ id: "k1", scopesJson: Object.keys(KEY.permissions), createdById: "boss" }];
const keyHalf = await dies(handRow({ attachVoucherTemplateId: "tpl1" }), [], byKey, nth("mktRecipient", "update", 2)), keyNext = await rc(aged(keyHalf.c, HOUR), keyHalf.r, live2()); stored.apiKey = [];
const keyDead = await rc(aged(keyHalf.c, HOUR), keyHalf.r, live2()); delete stored.apiKey; staff = { st: ST, u: { ...ST, userId: "u", role: "OWNER" } }; // "u" = เจ้าของ ตั้งเวลาใบข้างล่าง
chk("RD.14", "สั่งส่งผ่านคีย์ API แล้วโปรเซสดับ: รับช่วงด้วยสิทธิ์ของคีย์ (ไม่ใช่ของเจ้าของที่ออกคีย์) · คีย์ถูกปิดแล้ว = ปิดเป็นส่งไม่ครบ", ["p04", "p05"].every((x) => errOfP(keyNext, x).includes(CAP)) && keyNext.mails.length === 0 && keyDead.mails.length === 0 && keyDead.c.sentAt !== null && told(keyDead).some((t) => t.includes("ส่งไม่ครบ")), `${j(errs(keyNext))} ‖ ${brief(keyDead)}`);
chk("RD.8", "แก้ใบที่กำลังส่ง/ค้าง: 409 ที่บอกว่ายกเลิกได้", /^409 .*ยกเลิก/.test(midPatch), midPatch);

// ── S4: ค้างเกิน 48 ชม. ไม่เงียบ · error ระหว่างรับช่วงไม่เงียบ ──
const stale4 = await rc(aged(stPlain.c, 49 * HOUR), stPlain.r, live2()), again4 = await rc(aged(stale4.c, 0), stale4.r, live2(HOUR)), press4 = await rc(stale4.c, stale4.r, bySt);
limits = { member: { messagesPerDay: 1 } }; const quota4 = await rc(aged(stPlain.c, HOUR), stPlain.r, live2()); limits = null;
for (const [k, x] of Object.entries({ "ค้างเกิน 48 ชม.": stale4, รอบต่อมา: again4, คนกดส่งต่อเอง: press4, เกินโควตาตอนรับช่วง: quota4 })) console.log(`    [${k}] ${brief(x)} → ${j(toWhom(x))}`);
chk("RD.9", "ค้างเกิน 48 ชม.: ปิดเป็นส่งไม่ครบ ไม่ส่งใคร แจ้งคนสั่ง + WARN พร้อมจำนวนที่ส่งแล้ว/ที่เหลือ ครั้งเดียว · คนกดส่งต่อเองได้เฉพาะคนที่เหลือ", stale4.mails.length === 0 && stale4.c.status === "SENT" && stale4.c.sentAt !== null && opsOf(stale4).length === 1 && opsOf(stale4)[0]!.startsWith("WARN") && /sent=2 left=1 unknown=1/.test(j(stale4.w.filter((q) => q.m === "opsEvent"))) && told(stale4).length === 1 && /2 คน.*1 คน/.test(told(stale4)[0] ?? "") && j(toWhom(stale4)) === '["st"]' && again4.mails.length === 0 && again4.w.length === 0 && press4.mails.length === 1 && each(stPlain, press4), [stale4, again4, press4].map((x) => `${brief(x)} ${j(toWhom(x))}`).join(" ‖ "));
chk("RD.10", "รับช่วงแล้วเกินโควตาวันนี้: ไม่ส่ง ใบยังรอรอบถัดไป และมี WARN บอกเหตุ (ไม่กลืน)", quota4.mails.length === 0 && quota4.c.status === "DRAFT" && quota4.c.sendStartedAt !== null && opsOf(quota4).length === 1 && opsOf(quota4)[0]!.startsWith("WARN"), brief(quota4));

// ── S5 ──
const DONE = new Date("2026-12-01T03:00:00Z"), doneRow = handRow({ status: "SENT", sentAt: DONE }), doneR = [{ ...v1Recip("p02"), status: "SENT", variant: "A", channel: "EMAIL" }];
const reDie = await dies(doneRow, doneR, bySt, nth("mktRecipient", "update", 2)), reNext = await rc(aged(reDie.c, HOUR), reDie.r, live2()), reOld = await rc(aged(reDie.c, 3 * DAYS), reDie.r, live2());
chk("RD.11", "ใบที่ส่งจบแล้วถูกกดส่งซ้ำแล้วโปรเซสดับ: เวลาส่งเดิมไม่หาย (รับช่วงจบ · ปิดเพราะค้างนาน)", reDie.c.status === "SENT" && [reDie, reNext, reOld].every((x) => x.c.sentAt?.getTime() === DONE.getTime()), [reDie, reNext, reOld].map(brief).join(" ‖ "));
let open!: () => void; const gate = new Promise<void>((ok) => { open = ok; }), slowBox: { a: Any; b: Any } = { a: null, b: null };
const lag1 = await rc(nowRow(), [], async (d) => {
  let k = 0, in2!: () => void; const at2 = new Promise<void>((ok) => { in2 = ok; });
  const first = MKT.sendDueCampaigns({ now: new Date(), deps: { email: async (q: Any) => { if (++k === 2) { in2(); await gate; } return d.email(q); } } });
  await at2; Object.assign(table!.c[0], aged(table!.c[0], 31 * MIN)); slowBox.b = await live2()(d); open(); slowBox.a = await first; return slowBox;
});
console.log(`    [รอบแรกช้าเกิน 30 นาทีแต่ยังไม่ตาย] ${brief(lag1)}`);
chk("RD.12", "รอบแรกหยุดนานเกินอายุการจองแต่ยังไม่ตาย รอบสองรับช่วง: คนละครั้งเดียว · ไม่มีแจ้งเตือนว่า \"ถูกยกเลิก\"", each(lag1) && lag1.c.status === "SENT" && lag1.c.sentAt !== null && !told(lag1).some((t) => t.includes("ยกเลิก")) && !opsOf(lag1).some((t) => t.includes("ยกเลิก")), brief(lag1));
const sendingRow = auRow({ scheduledAt: PAST, sendClaimedAt: new Date(), sendClaimId: "รหัสรอบ", sendClaimBy: "u", sendStartedAt: new Date() }), head5 = async (c: Any, tool: string, args: Any) => { stored.mktCampaign = [c]; stored.memberSegment = [seg()]; const o = await card(tool, { campaignId: ID, ...args }); stored.mktCampaign = []; return o.full; };
const idleCols = { sendClaimedAt: null, sendClaimId: null, sendClaimBy: null, sendStartedAt: null };
const c5 = [await head5(sendingRow, "campaign_cancel", {}), await head5(sendingRow, "campaign_update", { name: "x" }), await head5({ ...sendingRow, ...idleCols, status: "SENT", sentAt: DONE }, "campaign_cancel", {}), await head5({ ...sendingRow, sendClaimedAt: new Date(Date.now() - HOUR) }, "campaign_cancel", {}), await head5({ ...sendingRow, sendClaimedAt: null }, "campaign_update", { name: "x" })];
const get5 = async (c: Any) => { stored.mktCampaign = [c]; const d = (await runOp(MEMBER_OPS.find((o: Any) => o.id === "campaigns.get"), API, { input: {}, params: { id: ID }, requestId: "r" })).data; stored.mktCampaign = []; return d; };
const g5 = [await get5(sendingRow), await get5({ ...sendingRow, ...idleCols, status: "SENT", sentAt: DONE }), await get5({ ...sendingRow, sendClaimedAt: new Date(Date.now() - HOUR) })];
console.log(`    ${c5.map((x) => x.split("\n")[0]).join("\n    ")}`);
chk("RD.13", "ใบที่กำลังส่ง: การ์ดยกเลิกบอกว่ายกเลิกแล้วหยุดคนที่เหลือ (ไม่ใช่ \"ส่งไปแล้ว\") · การ์ดแก้บอกว่ากำลังส่ง · GET มี sending: true และไม่เผยข้อมูลจอง · ส่งจบแล้วเหมือนเดิม · ค้างกลางคัน = บอกว่าระบบจะส่งต่อเอง", c5[0]!.includes("⚠ กำลังส่งอยู่ — ยกเลิกแล้วจะหยุดคนที่เหลือ") && !c5[0]!.includes("ถอนข้อความคืนไม่ได้") && c5[1]!.includes("กำลังส่งอยู่") && c5[2]!.includes("ส่งไปแล้ว — ถอนข้อความคืนไม่ได้") && g5[0]?.sending === true && g5[1]?.sending === false && g5[2]?.sending === false && !/sendClaim|sendStarted|รหัสรอบ/.test(j(g5)) && c5[3]!.includes("⚠ ส่งไปบางส่วนแล้วค้าง ระบบจะส่งต่อเอง — ยกเลิกแล้วจะหยุดคนที่เหลือ") && c5[4]!.includes("ระบบจะไม่ส่งต่อให้คนที่เหลือเอง"), `${c5.join(" ‖ ")} ${j(g5.map((x) => x?.sending))}`);
// แถวเก่า (ก่อนมีช่องจอง = null ทุกช่อง) · สถานะระหว่างส่ง · ต่ออายุ
const oldDue = await rc(nowRow(idleCols), [], live2()), oldHand = await rc(handRow(idleCols), [], send()), oldDone = await rc(handRow({ ...idleCols, status: "SENT", sentAt: DONE }), doneR, live2()), oldEdit = await rc(nowRow({ ...idleCols, scheduledAt: FUTURE }), [], doPatch), oldCancel = await rc(nowRow({ ...idleCols, scheduledAt: FUTURE }), [], () => MKT.cancelCampaign(mctx, mOwner, ID)), oldStop = await rc(nowRow({ ...idleCols, scheduledAt: FUTURE }), [], live2());
const oldGet = [await get5(auRow(idleCols)), await get5(auRow({ ...idleCols, status: "SENT", sentAt: DONE }))].map((x) => x.sending), cleared = (c: Any) => Object.keys(idleCols).every((k) => c[k] === null);
chk("RD.15", "แถวเก่า (ช่องจองว่างทุกช่อง): ใบตั้งเวลาถูกจอง/ส่งได้ · กดส่งได้ · แก้/ยกเลิกได้ · ใบที่ส่งแล้วไม่ถูกมองว่ากำลังส่งและงานตามเวลาไม่แตะ · ยังไม่ถึงเวลาไม่ส่ง · ส่งจบล้างช่องจองครบ", [oldDue, oldHand].every((x) => x.mails.length === 4 && x.c.status === "SENT" && x.c.sentAt && cleared(x.c)) && [oldDone, oldStop].every((x) => x.mails.length === 0 && x.w.length === 0) && oldEdit.out.startsWith("ok") && oldCancel.c.status === "CANCELLED" && j(oldGet) === "[false,false]", [oldDue, oldHand, oldDone, oldEdit, oldCancel, oldStop].map(brief).join(" ‖ ") + j(oldGet));
const seenMid: Any[] = [], watch = (from: Any, act: Any) => rc(from, [], act, async (m, op, t) => { if (m === "mktRecipient") seenMid.push([t.c[0].status, t.c[0].sentAt, !!t.c[0].sendClaimId]); });
await watch(nowRow(), live2()); const midCron = j([...new Set(seenMid.map((x) => j(x)))]); seenMid.length = 0; await watch(handRow(), bySt); const midHand = j([...new Set(seenMid.map((x) => j(x)))]);
chk("RD.16", "ระหว่างส่งสถานะคงเดิม (ตั้งเวลา = SCHEDULED · กดส่งเอง = DRAFT) — ไม่มีช่วงที่เป็น SENT โดยไม่มีเวลาส่ง", [midCron, midHand].every((x, i) => !/SENT\\",null/.test(x) && x.includes(i ? "DRAFT" : "SCHEDULED")), `${midCron} ${midHand}`);
const real = Date.now; let skew = 0; Date.now = () => real() + skew;
const slowSend = await rc(nowRow(), [], async (d) => { const two: Any[] = []; const r = await MKT.sendDueCampaigns({ now: new Date(real()), deps: { email: async (q: Any) => { skew += 4 * MIN; two.push(await MKT.sendDueCampaigns({ now: new Date(real() + skew), deps: d })); return d.email(q); } } }); return { r, two }; }); Date.now = real;
chk("RD.17", "ส่งนานกว่าอายุการจอง (คนละ 4 นาที): ต่ออายุระหว่างทาง ⇒ รอบอื่นที่มาคั่นไม่รับช่วง คนละครั้งเดียว ใบจบปกติ", each(slowSend) && slowSend.c.status === "SENT" && !slowSend.out.includes('"campaigns":1,"sent":1') && (slowSend.out.match(/"campaigns":0/g) ?? []).length === 4 && opsOf(slowSend).length === 0, brief(slowSend));
const handErr = await boom(handRow(idleCols), bySt), cronErr = await boom(nowRow(idleCols), live2());
chk("RD.18", "ระบบสะดุดระหว่างส่ง: ปล่อยใบทันที สถานะคงเดิม · กดส่งเอง (เห็นข้อผิดพลาดแล้ว) = ไม่ส่งต่อเอง · งานตามเวลา = รอบถัดไปทำต่อ + มี WARN", handErr.c.status === "DRAFT" && cleared(handErr.c) && cronErr.c.status === "SCHEDULED" && cronErr.c.sendClaimedAt === null && opsOf(cronErr).length === 1, `${brief(handErr)} ‖ ${brief(cronErr)}`);

staff = null; delete stored.voucherTemplate;
{
// ═══ PT — เวลาส่งที่ผ่านไปแล้ว: แก้ใบผ่าน REST จริง (op → ช่องเสียบ → บริการ) แล้วรันรอบส่งตามเวลาตัวจริงกับแถวที่ได้ ═══
const patchOp = MEMBER_OPS.find((o: Any) => o.id === "campaigns.update"), sendOp = MEMBER_OPS.find((o: Any) => o.id === "campaigns.send"), pKey: Any = { kind: "user", module: "member", tenantId: "t", systemId: "sys", userId: "u", scopes: [], membership: { role: "OWNER", unitAccess: ["*"], permissions: {} }, can: () => true };
const LATER = new Date(FUTURE.getTime() + 60_000);
delete process.env.RESEND_API_KEY; // อีเมลไม่ออกจริง (ตัวส่งตอบสำเร็จในโหมดทดลอง)
/** ทำทีละคำสั่งกับแถวเดียวกัน ("send" · ค่าของ PATCH · หรือฟังก์ชันที่ลงมือเอง) แล้วรันรอบส่งตามเวลา · `now` = ส่งถึงลูกค้าก่อนรอบส่ง · `sent` = ทั้งหมด (นับเฉพาะแถวผู้รับที่ส่งสำเร็จ) · `people` = แถวผู้รับทุกสถานะ */
const pt = async (x: Any, steps: Any, at = new Date()) => {
  let answer: Any = null, before = 0, left: Any = null, cron: Any = null;
  const delivered = (r: Any[]) => r.filter((q) => q.status === "SENT").length;
  const from = auRow({ name: "ก", status: "DRAFT", scheduledAt: null, scheduledBy: "ก่อน", channel: "EMAIL", channels: ["EMAIL"], content: { email: { subject: "ส", body: "สวัสดี" } }, segmentJson: { definition: { groups: [] } }, ...x });
  people = [P6[5]!];
  const got = await rc(from, [], async (deps) => {
    for (const s of steps === null ? [] : Array.isArray(steps) ? steps : [steps]) answer = await (typeof s === "function" ? s() : (s === "send" ? sendOp : patchOp).handler({ actor: pKey, params: { id: ID }, input: s === "send" ? {} : s })).catch((e: Any) => ({ err: e.message }));
    const now = table!.c[0]; before = delivered(table!.r);
    left = { status: now.status, at: now.scheduledAt?.toISOString() ?? null, by: now.scheduledBy, owner: now.memberSystemId, old: now.segmentJson?.memberSystemId ?? null, was: from.segmentJson?.memberSystemId ?? null };
    cron = await MKT.sendDueCampaigns({ now: at, deps });
  });
  people = P6;
  return { answer, ...left, cron: cron.campaigns, people: got.r.length, now: before, sent: delivered(got.r) };
};
const OWNERS: [string, Any][] = [["มีเจ้าของ", { memberSystemId: "sys" }], ["รุ่นแรกไม่มีเจ้าของ", { memberSystemId: null }], ["รุ่นแรกเจ้าของอยู่ใน segmentJson", { memberSystemId: null, segmentJson: { memberSystemId: "sys", definition: { groups: [] } } }]];
const TOLD = "เวลาส่งเดิมผ่านไปแล้ว — กลับเป็นร่าง สร้างแคมเปญใหม่เพื่อส่งอีกครั้ง";
const TOLD_OLD = OLD_AT.slice(2);
/** ใบรุ่นแรกที่รอบส่งข้าม: เวลาคงอยู่ ไม่ถูกประทับเจ้าของ คำตอบบอกเหตุ ไม่มีแถวผู้รับ */
const skipped = (r: Any, at: Date) => r.status === "SCHEDULED" && r.at === at.toISOString() && r.owner === null && r.old === r.was && r.cron === 0 && r.people === 0 && r.answer?.id === ID && r.answer?.note_th === TOLD_OLD && !!r.answer?.note;
const iso = (d: Date) => d.toISOString();
const pt1: string[] = [], pt2: string[] = [], pt3: string[] = [], pt6: string[] = [];
for (const [who, own] of OWNERS) {
  for (const [k, input] of [["ชื่อ", { name: "ใหม่" }], ["ส่งเวลาเดิมมาด้วย", { name: "ใหม่", scheduledAt: PAST.toISOString() }], ["ส่งเวลาอื่นในอดีต", { scheduledAt: NOW.toISOString() }]] as [string, Any][]) {
    const r = await pt({ ...own, status: "SCHEDULED", scheduledAt: PAST }, input);
    if (!own.memberSystemId) { if (!skipped(r, input.scheduledAt === NOW.toISOString() ? NOW : PAST)) pt1.push(`${who} ${k}: ${JSON.stringify(r)}`); continue; }
    if (r.status !== "DRAFT" || r.at !== null || r.by !== null || r.cron !== 0 || r.people !== 0 || r.answer?.id !== ID || r.answer?.note_th !== TOLD || !r.answer?.note) pt1.push(`${who} ${k}: ${JSON.stringify(r)}`);
  }
  for (const [k, input] of [["ชื่อ", { name: "ใหม่" }], ["ส่งเวลาเดิมมาด้วย", { name: "ใหม่", scheduledAt: FUTURE.toISOString() }]] as [string, Any][]) {
    const before = await pt({ ...own, status: "SCHEDULED", scheduledAt: FUTURE }, input), after = await pt({ ...own, status: "SCHEDULED", scheduledAt: FUTURE }, input, LATER);
    const kept = after.status === "SCHEDULED" && after.at === FUTURE.toISOString() && after.sent === 1 && after.by === (input.scheduledAt ? "u" : "ก่อน") && after.answer?.note_th === `ถึงเวลาแล้วจะส่งด้วยสิทธิ์ของ${input.scheduledAt ? "คุณ" : "ผู้ตั้งเวลาเดิม ไม่ใช่ของคุณ"}`;
    if (before.people !== 0 || !(own.memberSystemId ? kept : skipped(after, FUTURE))) (own.memberSystemId ? pt2 : pt6).push(`${who} ${k}: ${JSON.stringify([before, after])}`);
  }
  const reset = await pt({ ...own, status: "SCHEDULED", scheduledAt: FUTURE }, { scheduledAt: LATER.toISOString() }, LATER), first = await pt({ ...own }, { scheduledAt: FUTURE.toISOString() }, LATER);
  const again = await pt({ ...own, status: "SCHEDULED", scheduledAt: PAST }, { scheduledAt: FUTURE.toISOString() }, LATER);
  const due = (x: Any, at: Date) => x.by === "u" && x.now === 0 && (own.memberSystemId ? x.status === "SCHEDULED" && x.at === iso(at) && x.owner === "sys" && x.cron === 1 && x.sent === 1 && x.answer?.note_th === "ถึงเวลาแล้วจะส่งด้วยสิทธิ์ของคุณ" : skipped(x, at));
  if (!due(reset, LATER) || !due(first, FUTURE) || !due(again, FUTURE)) pt3.push(`${who} ตั้งเวลาอนาคตเอง: ${JSON.stringify([reset, first, again])}`);
}
chk("PT.1", "ตั้งเวลาไว้ในอดีต → PATCH โดยไม่มีเวลาใหม่ในอนาคต: มีเจ้าของ = เป็นร่าง ไม่มีเวลา ไม่มีคนตั้งเวลา · รุ่นแรก = คงสถานะ ไม่ถูกประทับเจ้าของ · คำตอบบอกเหตุ · รอบส่งตัวจริงไม่ส่งใคร", pt1.length === 0, pt1.join(" ‖ "));
chk("PT.2", "ใบที่มีเจ้าของ ตั้งเวลาไว้ในอนาคต → PATCH ชื่อ: เวลาและสถานะคงเดิม ส่งเมื่อถึงเวลาเท่านั้น คำตอบบอกว่าส่งด้วยสิทธิ์ของใคร", pt2.length === 0, pt2.join(" ‖ "));
chk("PT.3", "ผู้เรียกส่งเวลาใหม่ในอนาคตเอง (เวลาเดิมในอดีต/อนาคต/ยังเป็นร่าง · ใบที่มีเจ้าของ): ตั้งเวลาได้ และส่งเมื่อถึงเวลานั้น · รุ่นแรก: บันทึกเวลาได้ ไม่ถูกประทับเจ้าของ ไม่ส่งใคร คำตอบบอกเหตุ", pt3.length === 0, pt3.join(" ‖ "));
const p4 = [await pt({ memberSystemId: null }, { scheduledAt: PAST.toISOString() }), await pt({ memberSystemId: null, status: "SCHEDULED", scheduledAt: FUTURE }, { scheduledAt: PAST.toISOString() })], p4own = await pt({}, { scheduledAt: PAST.toISOString() });
chk("PT.4", "ใบรุ่นแรกที่ถูกตั้งเวลาเป็นอดีต = รอบส่งข้ามเหมือนเดิม ไม่ถูกประทับเจ้าของ · ใบที่มีเจ้าของ = ส่งรอบถัดไปเหมือนเดิม", p4.every((r) => skipped(r, PAST)) && p4own.status === "SCHEDULED" && p4own.sent === 1, JSON.stringify([p4, p4own]));
chk("PT.6", "ใบรุ่นแรก ตั้งเวลาไว้ในอนาคต → แก้โดยไม่เปลี่ยนเวลา: เวลาคงเดิม ไม่ถูกประทับเจ้าของ บอกเหตุ ถึงเวลาแล้วรอบส่งไม่ส่งใคร", pt6.length === 0, pt6.join(" ‖ "));
// การ์ดออกตอนเวลายังเป็นอนาคต แต่คนยืนยันหลังเวลาผ่านไปแล้ว
const held = await stCard({ status: "SCHEDULED", scheduledAt: FUTURE }), realNow = Date.now;
Date.now = () => LATER.getTime();
const lateYes = await pt({ status: "SCHEDULED", scheduledAt: FUTURE }, held.payload.input, LATER).finally(() => { Date.now = realNow; });
chk("PT.7", "การ์ดบอกเวลาในอนาคต แต่ยืนยันหลังเวลาผ่าน: เป็นร่าง คำตอบบอกเหตุ ไม่ส่งใคร", headAt(held, SCHED) && held.payload.opId === "campaigns.update" && lateYes.status === "DRAFT" && lateYes.at === null && lateYes.people === 0 && lateYes.answer?.note_th === TOLD, JSON.stringify([held.payload, lateYes]));
const p5 = [await pt({ status: "SCHEDULED", scheduledAt: PAST }, null), await pt({ memberSystemId: null, status: "SCHEDULED", scheduledAt: PAST }, null)];
chk("PT.5", "ตัวเทียบ — ไม่ถูกแก้: ใบที่มีเจ้าของถึงเวลาแล้วส่ง · ใบรุ่นแรกถูกข้าม", p5[0]!.sent === 1 && p5[0]!.status === "SCHEDULED" && p5[1]!.people === 0, JSON.stringify(p5));

// ── ลำดับหลายคำสั่งกับใบรุ่นแรก: แก้กี่ครั้งก็ไม่กลายเป็นใบที่ถูกส่งเอง ──
const OLDS = OWNERS.slice(1), AFTER = new Date(LATER.getTime() + 60_000);
const F2 = { name: "ข", scheduledAt: iso(FUTURE) }, P2 = { name: "ข", scheduledAt: iso(PAST) };
const SEQ: [string, Any, Any[], (r: Any) => boolean][] = [
  ["เวลาอดีต ×2", { scheduledAt: PAST }, [P2, P2], (r) => skipped(r, PAST)], ["เวลาอดีต ×2 (เดิมอนาคต)", { scheduledAt: FUTURE }, [P2, P2], (r) => skipped(r, PAST)], ["ร่าง → เวลาอดีต ×2", { status: "DRAFT" }, [P2, P2], (r) => skipped(r, PAST)],
  ["ชื่อ → เวลาอดีต (เดิมอดีต)", { scheduledAt: PAST }, [{ name: "ข" }, P2], (r) => skipped(r, PAST)], ["ชื่อ → เวลาอดีต (เดิมอนาคต)", { scheduledAt: FUTURE }, [{ name: "ข" }, P2], (r) => skipped(r, PAST)], ["ร่าง: ชื่อ → เวลาอดีต", { status: "DRAFT" }, [{ name: "ข" }, P2], (r) => skipped(r, PAST)],
  ["เวลาอนาคตเดิม ×2", { scheduledAt: FUTURE }, [F2, F2], (r) => skipped(r, FUTURE)], ["ชื่อ ×3", { scheduledAt: FUTURE }, [{ name: "ข" }, { name: "ค" }, { name: "ง" }], (r) => skipped(r, FUTURE)],
  ...([["ชื่อ → send", [{ name: "ข" }, "send"]], ["เวลาเดิม → send", [F2, "send"]]] as [string, Any[]][]).map(([k, steps]): [string, Any, Any[], (r: Any) => boolean] => [k, { scheduledAt: FUTURE }, steps, (r) => r.answer?.status === "SCHEDULED" && r.status === "SCHEDULED" && r.at === iso(FUTURE) && r.owner === null && r.people === 0]),
  ["ล้างเวลา", { scheduledAt: FUTURE }, [{ scheduledAt: null }], (r) => r.status === "DRAFT" && r.at === null && r.owner === null && r.people === 0 && JSON.stringify(r.answer) === JSON.stringify({ id: ID })], ["ล้างเวลา → ชื่อ → เวลาอดีต", { scheduledAt: FUTURE }, [{ scheduledAt: null }, { name: "ข" }, P2], (r) => skipped(r, PAST)],
  ["ชื่อ → เวลาใหม่ในอนาคต", { scheduledAt: FUTURE }, [{ name: "ข" }, { scheduledAt: iso(LATER) }], (r) => skipped(r, LATER)],
  ["เวลาใหม่ในอนาคต → ชื่อ → send", { scheduledAt: PAST }, [{ scheduledAt: iso(LATER) }, { name: "ข" }, "send"], (r) => r.status === "SCHEDULED" && r.at === iso(LATER) && r.owner === null && r.people === 0],
];
const pt8: string[] = [];
for (const [who, own] of OLDS) for (const [k, x, steps, ok] of SEQ) { const r = await pt({ ...own, status: "SCHEDULED", ...x }, steps, AFTER); if (!ok(r)) pt8.push(`${who} ${k}: ${JSON.stringify(r)}`); }
chk("PT.8", `ใบรุ่นแรก ลำดับหลายคำสั่ง (${SEQ.length} แบบ × ${OLDS.length}): รอบส่งไม่ส่งใคร ไม่มีแถวผู้รับ สถานะเท่าที่ระบบเดิมทำ แม้ตั้งเวลาอื่นในอนาคตเอง`, pt8.length === 0, `${pt8.length} แบบ: ${pt8.join(" ‖ ")}`);
// ── ตารางเทียบระบบเดิม (ค่าตายตัว: ผลรันจริงของโค้ดก่อนโครงการนี้) · 0 = ไม่ส่ง · 1 = ส่งทันที · ! = รอบส่งตามเวลาส่ง (ระบบเดิมไม่มีสักช่อง) ──
const ACTS: Any[][] = [[], [{ name: "ข" }], [{ content: { email: { subject: "ส", body: "ใหม่" } } }], [{ definition: { groups: [] } }], [{ scheduledAt: null }], [{ scheduledAt: iso(PAST) }], [{ scheduledAt: iso(NOW) }], [{ scheduledAt: iso(FUTURE) }], [{ scheduledAt: iso(LATER) }], ["send"], [{ name: "ข" }, "send"], ["send", { name: "ข" }], [{ name: "ข" }, { name: "ค" }], [{ name: "ข" }, P2], [P2, P2], [F2, F2], [F2, "send"]];
const WAS: [Any, string][] = [
  [{ status: "DRAFT" }, "00000000011100 000"], [{ status: "DRAFT", scheduledAt: PAST }, "00000000011100 000"], [{ status: "DRAFT", scheduledAt: FUTURE }, "00000000000000 000"],
  [{ status: "SCHEDULED", scheduledAt: PAST }, "00000000011100 000"], [{ status: "SCHEDULED", scheduledAt: FUTURE }, "00000000000000 000"], [{ status: "SENT", scheduledAt: PAST, sentAt: PAST }, "00000000011100 001"], [{ status: "CANCELLED", scheduledAt: FUTURE }, "00000000000000 000"],
];
const pt9: string[] = [];
for (const [who, own] of OLDS) for (const [x, was] of WAS) for (const [i, want] of [...was.replace(" ", "")].entries()) {
  const r = await pt({ ...own, ...x }, ACTS[i]!, AFTER), got = r.now ? "1" : r.sent ? "!" : "0";
  if (got !== want || (got === "0" && r.people !== 0)) pt9.push(`${who} ${x.status}${x.scheduledAt ? ` ${iso(x.scheduledAt).slice(0, 4)}` : ""} ${JSON.stringify(ACTS[i])}: ${want}→${got}`);
}
chk("PT.9", `ใบรุ่นแรกทุกสถานะ × ${ACTS.length} การกระทำ (${OLDS.length * WAS.length * ACTS.length} กรณี): ส่ง/ไม่ส่งเท่าระบบเดิมทุกช่อง ไม่มีข้อยกเว้น`, WAS.every(([, w]) => w.replace(" ", "").length === ACTS.length) && pt9.length === 0, `${pt9.length} กรณี: ${pt9.join(" ‖ ")}`);
// ── ใบที่เจาะจงกลุ่ม + PATCH เวลาอนาคต ช่องทาง ข้อความ โดยไม่ส่งกลุ่ม: กลุ่มเดิมคงอยู่ และใบรุ่นแรกต้องไม่ถึงมือใคร ──
const some = { definition: { groups: [{ conditions: [{ field: "visits12m", op: "gte", value: 1 }] }] } }, blast = { scheduledAt: iso(LATER), channels: ["EMAIL"], content: { email: { subject: "ส", body: "ถึงทุกคน" } } };
const pt10: string[] = [];
for (const x of [{ status: "DRAFT" }, { status: "SCHEDULED", scheduledAt: PAST }, { status: "SCHEDULED", scheduledAt: FUTURE }]) {
  for (const [who, own] of OLDS) { const r = await pt({ ...own, ...x, segmentJson: { ...own.segmentJson, ...some } }, blast, AFTER); if (!skipped(r, LATER) || r.sent !== 0) pt10.push(`${who} ${x.status}: ส่ง ${r.sent} ผู้รับ ${r.people} ${JSON.stringify(r)}`); }
  const mine = await pt({ ...x, segmentJson: some }, blast, AFTER); if (mine.sent !== 1) pt10.push(`ตัวเทียบ มีเจ้าของ ${x.status}: ${JSON.stringify(mine)}`);
}
chk("PT.10", "ใบรุ่นแรกที่เจาะจงกลุ่ม → PATCH เวลาอนาคต + ช่องทาง + ข้อความ ไม่ส่งกลุ่ม → ถึงเวลา: ไม่มีแถวผู้รับ ไม่มีข้อความออก (ตัวเทียบ: ใบที่มีเจ้าของส่งจริง)", pt10.length === 0, pt10.join(" ‖ "));
// ── คนกดยืนยันการ์ดจริง: ข้อความผลใต้การ์ดต้องบอกเหตุที่ใบจะไม่ถูกส่ง ──
const yes = () => mt.dispatchMemberKind({ ...WHO, role: "OWNER", userId: "u", proposalId: "p1" }, "member.campaigns.update", held.payload);
Date.now = () => LATER.getTime();
const saidLate = await pt({ status: "SCHEDULED", scheduledAt: FUTURE }, yes, LATER).finally(() => { Date.now = realNow; });
const saidOld = await pt({ memberSystemId: null, status: "SCHEDULED", scheduledAt: FUTURE }, yes, LATER), saidPlain = await pt({ status: "SCHEDULED", scheduledAt: FUTURE }, yes);
const SAID = `${patchOp.label}เรียบร้อยแล้ว`;
console.log(`    [ข้อความผลหลังยืนยัน]\n      ${saidLate.answer}\n      ${saidOld.answer}\n      ${saidPlain.answer}`);
chk("PT.11", "ยืนยันการ์ดแล้วใบจะไม่ถูกส่ง (เวลาผ่านไปแล้ว/ใบรุ่นแรก): ข้อความผลบอกเหตุต่อท้าย บรรทัดเดียว · ใบปกติ = บอกว่าส่งด้วยสิทธิ์ของใคร", saidLate.status === "DRAFT" && saidLate.answer === `${SAID} — ${TOLD}` && saidOld.answer === `${SAID} — ${TOLD_OLD}` && saidPlain.status === "SCHEDULED" && saidPlain.answer === `${SAID} — ถึงเวลาแล้วจะส่งด้วยสิทธิ์ของผู้ตั้งเวลาเดิม ไม่ใช่ของคุณ`, JSON.stringify([saidLate, saidOld, saidPlain]));
}
// ═══ SD — ใบรุ่นเก่าไม่ถูกส่งเอง · รอบส่งไม่ทับคนที่ได้ไปแล้ว ไม่วนไม่รู้จบ ตอบตามจริง ═══
{
  const HOURLY = 3_600_000, PASTD = new Date(Date.now() - HOURLY), FUT = new Date(Date.now() + DAYS), idle = { sendClaimedAt: null, sendClaimId: null, sendClaimBy: null, sendStartedAt: null };
  const due = (ms = 0, limit?: number) => (deps: Any) => MKT.sendDueCampaigns({ now: new Date(Date.now() + ms), deps, ...(limit ? { limit } : {}) });
  const own = (x: Any = {}) => mailRow({ ...idle, status: "SCHEDULED", scheduledAt: PASTD, scheduledBy: "u", ...x }), old = (x: Any = {}) => own({ memberSystemId: null, segmentJson: { definition: DEF(2), memberSystemId: "sys" }, ...x });
  const ALLOF = { definition: { groups: [] }, memberSystemId: "sys" };
  const s1 = { เจาะจงกลุ่ม: await rc(old(), [], due()), ทุกคน: await rc(old({ segmentJson: ALLOF }), [], due()), ไม่จำเจ้าของเลย: await rc(old({ segmentJson: { definition: DEF(2) } }), [], due()) }, s1own = await rc(own(), [], due());
  chk("SD.1", "ใบคอลัมน์เจ้าของว่าง + เลยเวลา + segmentJson จำเจ้าของไว้: งานตามเวลาส่ง 0 ฉบับ ไม่แตะใบ ไม่แจ้ง (เจาะจงกลุ่ม · ทุกคน · ไม่จำเจ้าของ) · ตัวควบคุม: ใบมีเจ้าของส่งครบ", Object.values(s1).every((x) => x.mails.length === 0 && x.w.length === 0 && x.c.status === "SCHEDULED") && s1own.mails.length === 4 && s1own.c.status === "SENT", [...Object.values(s1), s1own].map(brief).join(" ‖ "));
  const queue = await rc(old(), [], async (d) => { const mine = own({ id: "own1", scheduledAt: new Date(PASTD.getTime() + 60_000) }); table!.c.push(old({ id: "old2" }), old({ id: "old3" }), mine); return due(0, 2)(d); });
  chk("SD.2", "ใบรุ่นเก่าที่ถูกข้ามไม่กินที่คิวของรอบ: คิว 2 ใบ มีใบรุ่นเก่า 3 ใบมาก่อน ใบมีเจ้าของยังถูกส่ง", queue.mails.length === 4 && queue.out === 'ok {"campaigns":1,"sent":4}', brief(queue));
  let mid: Any = null; const editThenDue = (input: Any) => async (d: Any) => { const x = (await runOp(patchOf, API, { input, params: { id: ID }, requestId: "r" })).data; mid = structuredClone(table!.c[0]); return [x, await due(2 * DAYS)(d)]; }, patchOf = MEMBER_OPS.find((o: Any) => o.id === "campaigns.update");
  const s3: string[] = [];
  for (const [k, seg3] of [["ไม่จำเจ้าของ", { definition: DEF(2) }], ["จำเจ้าของ", { definition: DEF(2), memberSystemId: "sys" }], ["ทุกคน", ALLOF]] as [string, Any][]) for (const input of [{ name: "x" }, { definition: { groups: [] } }, { name: "x", scheduledAt: new Date(FUT.getTime() + HOURLY).toISOString() }]) {
    const x = await rc(old({ segmentJson: seg3, scheduledAt: FUT }), [], editThenDue(input));
    if (x.mails.length || mid?.memberSystemId !== null || mid.status !== "SCHEDULED" || !x.out.includes("ระบบจะไม่ส่งเอง") || (input.definition && mid.segmentJson.memberSystemId !== "sys")) s3.push(`${k} ${j(input)}: ${j(mid?.memberSystemId)} ${brief(x)}`);
  }
  chk("SD.3", "แก้ใบรุ่นเก่าที่ตั้งเวลาอนาคต (ชื่อ · กลุ่ม · เวลา) แล้วถึงเวลา: คอลัมน์เจ้าของยังว่าง กลุ่มใหม่จำเจ้าของใน segmentJson คำตอบบอกเหตุ ส่ง 0 ฉบับ", s3.length === 0, s3.join(" ‖ "));
  // คนกดส่งเอง: ระบบเดิมยอมให้กดส่งใบรุ่นเก่าที่บันทึกในระบบใหม่แล้ว ⇒ ใบที่กดแล้วค้างส่งต่อได้ · เวลายังไม่ถึง = ไม่ส่ง
  const stuck = { sendClaimedAt: new Date(Date.now() - HOURLY), sendClaimId: "ดับ", sendClaimBy: "u", sendStartedAt: new Date(Date.now() - HOURLY) };
  staff = { u: { ...ST, userId: "u", role: "OWNER" } };
  const s4 = { กดส่ง: await rc(old(), [], send()), กดแล้วค้าง: await rc(old(stuck), [], due()), ค้างไม่รู้เจ้าของ: await rc(old({ ...stuck, segmentJson: { definition: DEF(2) } }), [], due()), เวลาอนาคต: await rc(old({ scheduledAt: FUT }), [], send()), ส่งแล้วมีเวลาอนาคต: await rc(old({ status: "SENT", sentAt: PASTD, scheduledAt: FUT }), [], send()) }; staff = null;
  for (const [k, x] of Object.entries(s4)) console.log(`    [ใบรุ่นเก่า ${k}] ${brief(x)}`);
  chk("SD.4", "กดส่งใบรุ่นเก่าเอง: ส่งได้เท่าระบบเดิม · กดแล้วค้าง = ส่งต่อ (ไม่รู้ระบบสมาชิก = ไม่ส่ง ปิด/แจ้ง ไม่บอกให้บันทึกอีกครั้ง) · เวลายังไม่ถึง (รวมใบที่ส่งแล้ว) = ไม่ส่งใคร และคำตอบบอกว่าระบบจะไม่ส่งเอง", s4.กดส่ง.mails.length === 4 && s4.กดแล้วค้าง.mails.length === 4 && s4.ค้างไม่รู้เจ้าของ.mails.length === 0 && told(s4.ค้างไม่รู้เจ้าของ).length === 1 && !/บันทึกอีกครั้ง/.test(told(s4.ค้างไม่รู้เจ้าของ)[0]!) && [s4.เวลาอนาคต, s4.ส่งแล้วมีเวลาอนาคต].every((x) => x.mails.length === 0 && x.out.includes("ระบบจะไม่ส่งเอง") && /"note":"This older/.test(x.out)), Object.entries(s4).map(([k, x]) => `${k} ${brief(x)}`).join(" ‖ "));
  const sendSum = MEMBER_OPS.find((o: Any) => o.id === "campaigns.send").summary;
  chk("SD.5", "คำอธิบายคำสั่งส่งไม่บอกให้ PATCH ใบรุ่นแรกก่อนส่ง — บอกให้สร้างแคมเปญใหม่", !/PATCH first/.test(sendSum) && /new campaign/.test(sendSum), sendSum);

  // ── R1: แผนเก่าทับคนที่รอบอื่นส่งไปแล้ว ──
  const failed = { ...v1Recip("p02"), status: "FAILED", sentAt: null, variant: "A", channel: "EMAIL", error: "x" }; let inner: Any = null, first = true, midR: Any = null;
  const x8 = await rc(mailRow({ ...idle, status: "SENT", sentAt: new Date("2026-12-01T03:00:00Z") }), [failed], async (d) => { const cons = lists.memberConsent!; lists.memberConsent = cons.filter((c) => c.customerId !== "p02"); onOp = async (m, o) => { if (first && m === "mktCampaign" && o === "updateMany") { first = false; lists.memberConsent = cons; inner = await MKT.sendCampaignV2(mctx, mOwner, ID, { deps: d }); midR = structuredClone(table!.r.find((q) => q.customerId === "p02")); } }; return MKT.sendCampaignV2(mctx, mOwner, ID, { deps: d }); });
  const p02 = x8.r.find((q) => q.customerId === "p02");
  chk("SD.6", "แผนที่คิดก่อนรอบอื่นส่งจบ (\"ข้ามคนนี้\"): ไม่ทับแถวที่ส่งแล้ว", inner?.sent >= 1 && midR?.status === "SENT" && p02.status === "SENT" && p02.error === null && x8.mails.filter((q) => q === "p02").length === 1, `${j([inner, midR?.status])} ${brief(x8)}`);
  const skipOk = await rc(mailRow(idle), [failed], async (d) => { lists.memberConsent = lists.memberConsent!.filter((c) => c.customerId !== "p02"); return MKT.sendCampaignV2(mctx, mOwner, ID, { deps: d }); });
  chk("SD.7", "ตัวควบคุม: คนที่ยังไม่ได้รับและตอนนี้ส่งไม่ได้แล้ว = ข้ามพร้อมเหตุผล · ทุกคำสั่งที่แตะแถวผู้รับผูกร้าน", skipOk.r.find((q) => q.customerId === "p02").status === "SKIPPED" && !skipOk.mails.includes("p02") && [...skipOk.w, ...x8.w].filter((q) => q.m === "mktRecipient" && q.op !== "createMany").every((q) => q.where.tenantId === "t"), `${brief(skipOk)} ${j([...skipOk.w, ...x8.w].filter((q) => q.m === "mktRecipient" && q.op !== "createMany" && q.where.tenantId !== "t").map((q) => [q.op, q.where]))}`);

  // ── R2: เกินโควตาต่อวันตลอดไป ──
  limits = { member: { messagesPerDay: 1 } };
  const q2 = { ในหน้าต่าง: await rc(own(), [], due()), เกือบครบ: await rc(own(), [], due(46 * HOURLY)), เกินหน้าต่าง: await rc(own(), [], due(48 * HOURLY)), หกสิบวัน: await rc(own(), [], due(60 * DAYS)) }, half2 = await rc(own({ sendStartedAt: PASTD }), [{ ...v1Recip("p02"), status: "SENT", channel: "EMAIL", variant: "A", sentAt: PASTD }], due(49 * HOURLY)); limits = null;
  for (const [k, x] of Object.entries(q2)) console.log(`    [เกินโควตาต่อวัน ${k}] ${brief(x)}`);
  chk("SD.8", "ผู้รับเกินเพดานต่อวัน: ภายใน 48 ชม. จากเวลาที่ตั้ง = ยังรอรอบถัดไป + WARN · เกิน = กลับเป็นร่าง ล้างเวลา แจ้งคนตั้งเวลา + บันทึกเหตุครั้งเดียว ไม่ส่งใคร · ส่งไปบ้างแล้วค้าง = ปิดเป็นส่งไม่ครบเหมือนเดิม", [q2.ในหน้าต่าง, q2.เกือบครบ].every((x) => x.mails.length === 0 && x.c.status === "SCHEDULED" && x.c.scheduledAt !== null && told(x).length === 0 && opsOf(x).length === 1) && [q2.เกินหน้าต่าง, q2.หกสิบวัน].every((x) => x.mails.length === 0 && x.r.length === 0 && x.c.status === "DRAFT" && x.c.scheduledAt === null && told(x).length === 1 && /48 ชั่วโมง/.test(told(x)[0]!) && opsOf(x).length === 1) && half2.c.status === "SENT" && told(half2)[0]?.includes("ส่งไม่ครบ"), [...Object.values(q2), half2].map(brief).join(" ‖ "));

  // ── S1: คนแก้ใบที่ส่งค้าง ตอนรอบใหม่อ่านใบแล้วแต่ยังไม่จอง — "คนกดส่งเองค้าง" ต้องไม่กลับมา (แทรก PATCH ก่อนทุกคำสั่งฐานทีละจุด) ──
  staff = { u: { ...ST, userId: "u", role: "OWNER" } };
  const gone1 = { sendClaimBy: "u", sendStartedAt: new Date(Date.now() - HOURLY) }, STALE: [string, Any][] = [["โปรเซสตาย", { ...gone1, sendClaimedAt: gone1.sendStartedAt, sendClaimId: "ดับ" }], ["ปล่อยใบหลังล้ม", { ...gone1, sendClaimedAt: null, sendClaimId: null }]];
  const draftOf = { status: "DRAFT", scheduledAt: null, scheduledBy: null }, STUCK3: [string, (x: Any) => Any][] = [["รุ่นเก่า ร่าง", (x) => old({ ...draftOf, ...x })], ["รุ่นเก่า ตั้งเวลาอดีต", (x) => old(x)], ["มีเจ้าของ ร่าง", (x) => own({ ...draftOf, ...x })]];
  const rewrite = () => MKT.updateCampaignV2(mctx, mOwner, ID, { name: "แก้แล้ว", channels: ["EMAIL"], content: { email: { subject: "ส", body: "ยังไม่พร้อมส่ง" } } }).then((v: Any) => v, () => null);
  const s11: string[] = [], s11own: string[] = []; let hits11 = 0;
  for (const [k, make] of STUCK3) for (const [why, x] of STALE) for (const [who, go] of [["งานตามเวลา", due()], ["กดส่งซ้ำ", send()]] as [string, (d: Any) => Promise<Any>][]) {
    const plain11 = await rc(make(x), [], (d) => go(d)); if (plain11.mails.length !== 4 || plain11.c.status !== "SENT") s11own.push(`${k} ${why} ${who}: ${brief(plain11)}`);
    // จุด 0 ของการกดส่ง = แก้เสร็จก่อนใบถูกอ่าน ⇒ คนสั่งส่งเนื้อหาใหม่เอง ถูกแล้ว จึงเริ่มที่จุด 1
    for (let at11 = who === "กดส่งซ้ำ" ? 1 : 0, more = true; more; at11++) {
      let i = 0, busy = false, saved: Any = null, first11 = 0; more = false;
      const x11 = await rc(make(x), [], async (d) => { onOp = async () => { if (busy || more || i++ !== at11) return; more = busy = true; saved = await rewrite(); busy = false; }; await go(d).catch(() => null); onOp = null; first11 = table!.r.filter((q) => q.status === "SENT").length; return due(HOURLY)(d); });
      if (!saved) continue;
      hits11++; if (first11 || x11.mails.length || x11.c.sendClaimBy !== null || x11.c.sendStartedAt !== null) s11.push(`${k} ${why} ${who} จุด ${at11}: ส่ง ${x11.mails.length} ${j([x11.c.sendClaimBy, x11.c.sendStartedAt])}`);
    }
  }
  chk("SD.11", `ใบส่งค้างถูกแก้สำเร็จระหว่างรอบใหม่อ่านกับจอง (${STUCK3.length} ใบ × ${STALE.length} แบบค้าง × งานตามเวลา/กดส่งซ้ำ · ${hits11} จุดแทรก): รอบนั้นและรอบถัดไปส่ง 0 ฉบับ สองช่องว่าง`, hits11 >= 24 && s11.length === 0, `${s11.length} จุด: ${s11.join(" ‖ ")}`);
  chk("SD.12", "ตัวควบคุม: ไม่มีคนแก้ = รับช่วงใบค้างแล้วส่งครบ ทั้งงานตามเวลาและกดส่งซ้ำ", s11own.length === 0, s11own.join(" ‖ "));
  // จองได้แล้วพบว่าเนื้อหาเปลี่ยน (ผู้เขียนที่ไม่ล้างสองช่อง): ปล่อยใบโดยไม่ทิ้งรอยส่งค้าง
  const s13: string[] = [];
  for (const [k, from] of [["ตั้งเวลา", own()], ["ร่างค้าง", own({ ...draftOf, ...STALE[1]![1] })]] as [string, Any][]) { const x = await rc(from, [], due(), once(inPlan, (c) => { touch(c, { content: { email: { subject: "ส", body: "ใหม่" } } }); })); if (x.mails.length || ["sendClaimedAt", "sendClaimId", "sendClaimBy", "sendStartedAt"].some((f) => x.c[f] !== null)) s13.push(`${k}: ${brief(x)} ${j([x.c.sendClaimBy, x.c.sendStartedAt])}`); }
  chk("SD.13", "จองแล้วพบว่าเนื้อหาเปลี่ยน: ไม่ส่งใคร ปล่อยใบ ช่องจองทั้งสี่ว่าง (ไม่ขึ้นว่าส่งค้าง)", s13.length === 0, s13.join(" ‖ "));

  // ── N-a: ปิดใบ "ส่งไม่ครบ" ต้องไม่ทับงานของคนที่เพิ่งแก้ ──
  const got1 = [{ ...v1Recip("p02"), status: "SENT", channel: "EMAIL", variant: "A", sentAt: PASTD }], tooOld = own({ ...draftOf, sendClaimBy: "u", sendStartedAt: new Date(Date.now() - 50 * HOURLY) });
  let ans14: Any = null; const raced = await rc(tooOld, got1, due(), once((m, o) => m === "mktRecipient" && o === "count", async () => { ans14 = await rewrite(); })), closed14 = await rc(tooOld, got1, due());
  chk("SD.14", "ใบส่งค้างเกินกำหนดถูกแก้สำเร็จตอนกำลังจะปิดเป็นส่งไม่ครบ: คงเป็นร่างของคนแก้ ไม่แจ้ง · ตัวควบคุม: ไม่มีคนแก้ = ปิด + แจ้ง", ans14?.id === ID && raced.c.status === "DRAFT" && raced.c.name === "แก้แล้ว" && told(raced).length === 0 && opsOf(raced).length === 0 && closed14.c.status === "SENT" && told(closed14).length === 1, `${brief(raced)} ‖ ${brief(closed14)}`);
  staff = null;

  // ── N-c: ใบจากหน้าการตลาดรุ่นแรกที่เป็นร่าง ──
  const CANT = "แคมเปญรุ่นเก่านี้ส่งไม่ได้ — สร้างแคมเปญใหม่เพื่อส่ง", g1 = v1Row(), e1 = await patch(g1, { name: "ข" }), e2 = await patch(e1.after, { name: "ค" }), e3 = await patch(v1Row({ status: "SCHEDULED", scheduledAt: FUTURE }), { scheduledAt: null }), e4 = await patch(old(draftOf), { name: "ข" });
  chk("SD.15", "แก้ใบรุ่นแรกที่ไม่มีเวลาส่ง (ครั้งแรก · ครั้งที่สอง · ล้างเวลา): คำตอบบอกว่าส่งไม่ได้ ให้สร้างใบใหม่ (อังกฤษ + ไทย) · ร่างรุ่นเก่าที่กดส่งได้ = ไม่มีหมายเหตุ", [e1, e2, e3].every((x) => x.out === "ok" && x.after.status === "DRAFT" && x.reply.note_th === CANT && /cannot be sent.*new campaign/.test(x.reply.note)) && e4.out === "ok" && e4.reply.note_th === undefined, j([e1, e2, e3, e4].map((x) => [x.out, x.reply])));
  const gCards = [await stCard(g1), await stCard(e1.after), await stCard({ ...e1.after, memberSystemId: "sys", scheduledAt: FUTURE }), await stCard(old(draftOf))];
  chk("SD.16", "การ์ดแก้ใบรุ่นแรก (ยังไม่เคยแก้ · แก้แล้ว · มีเวลา): เตือนว่าส่งไม่ได้ ไม่ใช่แค่ร่าง · ร่างรุ่นเก่าที่กดส่งได้ = ร่างตามเดิม", gCards.slice(0, 3).every((c) => headAt(c, `⚠ ${CANT}`) && inBody(c, `⚠ ${CANT}`) && !c.full.includes("ร่าง — ยังไม่ส่ง")) && inBody(gCards[3]!, "ร่าง — ยังไม่ส่ง", "สถานะการส่ง"), gCards.map((c) => c.full).join(" ‖ "));
  stored.mktCampaign = [mailRow()]; const tryIt = (await runOp(MEMBER_OPS.find((o: Any) => o.id === "campaigns.testSend"), API, { input: {}, params: { id: ID }, requestId: "r" })).data; stored.mktCampaign = [];
  chk("SD.17", "ทดสอบส่งที่ไม่มีอีเมลออก: มี note_th คู่กับ note เดิม", tryIt.sent === false && /[ก-๙]/.test(tryIt.note) && tryIt.note_th === tryIt.note, j(tryIt));

  // ── N2: การจองหมดอายุแล้วคนแก้ใบ ระหว่างที่ผู้ส่งช้ายังไม่ตาย ──
  const cut = async (input: Any, from: Any) => { let once2 = true; return rc(from, [], async (d) => MKT.sendCampaignV2(mctx, mOwner, ID, { deps: { email: async (q: Any) => { if (once2) { once2 = false; table!.c[0].sendClaimedAt = new Date(Date.now() - 11 * 60_000); await MKT.updateCampaignV2(mctx, mOwner, ID, { name: "แก้แล้ว", channels: ["EMAIL"], content: { email: { subject: "s", body: "ใหม่" } }, ...input }); } return d.email(q); } } })); };
  const n2 = [await cut({}, mailRow(idle)), await cut({ scheduledAt: FUT.toISOString() }, mailRow(idle))];
  for (const x of n2) console.log(`    [แก้หลังการจองหมดอายุ] ${brief(x)}`);
  chk("SD.9", "ผู้ส่งที่ถูกคนแก้ใบตัดหน้า: หยุด ตอบสถานะจริงของใบ (ร่าง/ตั้งเวลา) ไม่ใช่ SENT · บันทึกเหตุว่าใบถูกแก้ ไม่ใช่ว่ามีรอบใหม่รับช่วง", n2.every((x, i) => x.mails.length === 1 && x.c.status === ["DRAFT", "SCHEDULED"][i] && x.out.includes(`"status":"${x.c.status}"`) && opsOf(x).length === 1 && /ถูกแก้/.test(opsOf(x)[0]!) && !/รับช่วง/.test(opsOf(x)[0]!)), n2.map(brief).join(" ‖ "));
  // ── N5: กำลังส่งอยู่ ≠ รอส่ง ──
  const seenR = await rc(own(), [{ ...v1Recip("p02"), status: "SENDING", sentAt: null }], () => MKT.listRecipients(mctx, mOwner, ID)), { RECIPIENT_STATUS_LABELS: LB } = (await import("@/lib/modules/marketing/campaigns-shared")) as Any;
  chk("SD.10", "รายชื่อผู้รับ: คนที่กำลังส่งอยู่ไม่ขึ้นเป็น \"รอส่ง\" และมีป้ายไทย", seenR.out.includes('"status":"SENDING"') && /[ก-๙]/.test(LB.SENDING ?? "") && LB.SENDING !== LB.PENDING, seenR.out);
}
// ═══ SB — ใบที่ตั้งเวลาไว้ ส่งด้วยสิทธิ์ปัจจุบันของคนที่ตั้งเวลา/แก้ล่าสุด ไม่ใช่สิทธิ์เจ้าของร้าน ═══
{
  const HOURLY = 3_600_000, FUT = new Date(Date.now() + DAYS), dueAt = (ms = DAYS + 60_000) => (deps: Any) => MKT.sendDueCampaigns({ now: new Date(Date.now() + ms), deps });
  const PERMS = { "member.promo.manage": true, "member.promo.issue": true, "member.customer.read": true, "member.customer.update": true };
  const S1 = { userId: "st", role: "STAFF", unitAccess: ["*"], permissions: PERMS }, S2 = { ...S1, userId: "br", unitAccess: ["uA"] }, BOSS = { userId: "u", role: "OWNER", unitAccess: ["*"], permissions: {} };
  const KEYA = { userId: "u", role: "STAFF", unitAccess: ["*"], permissions: PERMS, apiRole: "OPERATE", keyId: "k9" };
  const all4 = { st: S1, br: S2, u: BOSS }, cx = (who: Any) => ({ ...mctx, actorUserId: who.userId });
  const body = (x: Any = {}) => ({ name: "โปรตั้งเวลา", channels: ["EMAIL"], content: { email: { subject: "ส", body: "โปร" } }, ...x });
  const BIG = "cmtplbig0000000000000001", SMALL = "cmtplsmall00000000000001";
  stored.voucherTemplate = [{ ...row(BIG), systemId: "sys", kind: "FIXED", value: 9_000_000, config: {}, active: true, validDays: 30 }, { ...row(SMALL), systemId: "sys", kind: "FIXED", value: 5_000, config: {}, active: true, validDays: 30 }];
  staff = all4;
  // คนละสาขา: p02 p04 = สาขา A · p05 = สาขา B · อีกคน = สาขา B
  const were = people; people = were!.map((c) => ({ ...c, homeUnitId: ["p02", "p04"].includes(c.id) ? "uA" : "uB" }));
  const blank = (x: Any = {}) => mailRow({ sendClaimedAt: null, sendClaimId: null, sendClaimBy: null, sendStartedAt: null, scheduledBy: null, ...x });
  /** ตั้งเวลาผ่านบริการจริงด้วยคนนี้ → (เปลี่ยนคนในร้าน/แก้ต่อ) → ถึงเวลา */
  const plan = (who: Any, x: Any = {}, mid: () => Promise<Any> | Any = () => null, from: Any = {}) => async (d: Any) => { await MKT.updateCampaignV2(cx(who), who, ID, body({ scheduledAt: FUT, ...x })); await mid(); return dueAt()(d); };
  const now1 = (who: Any, x: Any = {}) => async (d: Any) => { await MKT.updateCampaignV2(cx(who), who, ID, body(x)); return MKT.sendCampaignV2(cx(who), who, ID, { deps: d }); };
  const per = (x: Run) => x.r.map((q) => [q.customerId, q.status, String(q.error ?? "").replace(/\d+ คน/, "")]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1)), issued = (x: Run) => x.w.filter((q) => q.m === "voucher" && q.op === "create").map((q) => q.data.customerId).sort();
  const drafted = (x: Run) => x.mails.length === 0 && x.r.length === 0 && x.c.status === "DRAFT" && x.c.scheduledAt === null && told(x).length === 1 && opsOf(x).length === 1;
  const show = (k: string, x: Run) => console.log(`    [${k}] ${brief(x)} ออก voucher ${j(issued(x))} → ${j(x.w.filter((q) => q.m === "appNotification").map((q) => q.data.recipientUserId ?? "ทั้งร้าน"))}`);

  const cap = { เอง: await rc(blank(), [], now1(S1, { attachVoucherTemplateId: BIG })), เวลา: await rc(blank(), [], plan(S1, { attachVoucherTemplateId: BIG })), เจ้าของ: await rc(blank(), [], plan(BOSS, { attachVoucherTemplateId: BIG })) };
  for (const [k, x] of Object.entries(cap)) show(`voucher เกินเพดาน ${k}`, x);
  chk("SB.1", "พนักงานติดเพดาน voucher ตั้งเวลา: ผลรายคนเท่ากับกดส่งเอง (ออกไม่ได้ = ไม่สำเร็จรายคน ใบจบปกติ) · ตัวควบคุม: เจ้าของตั้งเวลา = ออกครบ ส่งครบ", j(per(cap.เวลา)) === j(per(cap.เอง)) && cap.เวลา.mails.length === 0 && issued(cap.เวลา).length === 0 && cap.เวลา.c.status === "SENT" && cap.เวลา.r.filter((q) => String(q.error).includes("พนักงานออก voucher ได้ไม่เกิน")).length === 4 && cap.เจ้าของ.mails.length === 4 && issued(cap.เจ้าของ).length === 4, Object.values(cap).map((x) => `${j(per(x))} ${j(issued(x))}`).join(" ‖ "));
  const br = { เอง: await rc(blank(), [], now1(S2, { attachVoucherTemplateId: SMALL })), เวลา: await rc(blank(), [], plan(S2, { attachVoucherTemplateId: SMALL })), ไม่แนบเอง: await rc(blank(), [], now1(S2)), ไม่แนบเวลา: await rc(blank(), [], plan(S2)) };
  for (const [k, x] of Object.entries(br)) show(`จำกัดสาขา ${k}`, x);
  chk("SB.2", "พนักงานจำกัดสาขาตั้งเวลาแคมเปญแนบ voucher: ลูกค้าสาขาอื่นไม่ได้ voucher ไม่ได้ข้อความ เท่ากับกดส่งเองทุกคน · ไม่แนบ voucher = ผู้รับเท่ากับกดส่งเอง", j(per(br.เวลา)) === j(per(br.เอง)) && j(issued(br.เวลา)) === j(["p02", "p04"]) && j([...br.เวลา.mails].sort()) === j(["p02", "p04"]) && j(per(br.ไม่แนบเวลา)) === j(per(br.ไม่แนบเอง)) && br.ไม่แนบเวลา.mails.length === br.ไม่แนบเอง.mails.length, Object.values(br).map((x) => `${j(per(x))} ${j(issued(x))}`).join(" ‖ "));

  const lose = async (after: Any) => { const x = await rc(blank(), [], async (d) => { staff = all4; const a = await plan(S1, {}, () => { staff = after; })(d), b = await dueAt(DAYS + 2 * HOURLY)(d), c = await dueAt(DAYS + 30 * HOURLY)(d), view = await MKT.getCampaign(mctx, mOwner, ID); return [a, b, c, view.note, view.note_th]; }); staff = all4; return x; };
  const lost = { ออกจากร้าน: await lose({ u: BOSS }), ถูกถอดสิทธิ์: await lose({ ...all4, st: { ...S1, permissions: { "member.customer.read": true } } }) };
  for (const [k, x] of Object.entries(lost)) show(`คนตั้งเวลา${k}`, x);
  chk("SB.3", "คนตั้งเวลาออกจากร้าน/ถูกถอดสิทธิ์ก่อนถึงเวลา: ส่ง 0 ฉบับ กลับเป็นร่าง แจ้งทั้งร้านครั้งเดียว (อีกสองรอบไม่แจ้งซ้ำ) · เปิดดูใบเห็น note + note_th", Object.values(lost).every((x) => drafted(x) && /สร้างแคมเปญใหม่/.test(told(x)[0]!) && x.w.filter((q) => q.m === "appNotification").every((q) => !q.data.recipientUserId) && /back to draft/.test(x.out) && /กลับเป็นร่าง/.test(x.out)), Object.values(lost).map((x) => `${brief(x)}`).join(" ‖ "));
  const demoted = await rc(blank(), [], plan(BOSS, { attachVoucherTemplateId: BIG }, () => { staff = { ...all4, u: { ...S1, userId: "u" } }; })); staff = all4;
  chk("SB.4", "สิทธิ์ที่ใช้คือสิทธิ์ตอนส่ง ไม่ใช่ตอนตั้งเวลา: เจ้าของตั้งแล้วถูกลดเป็นพนักงาน = ติดเพดานพนักงาน", demoted.mails.length === 0 && issued(demoted).length === 0 && demoted.r.some((q) => String(q.error).includes("พนักงานออก voucher")), `${j(per(demoted))} ${j(issued(demoted))}`);
  const ownOk = await rc(blank(), [], plan(BOSS)); chk("SB.5", "ตัวควบคุม: เจ้าของตั้งเวลา = ส่งครบเหมือนเดิม ไม่แจ้ง", ownOk.mails.length === 4 && ownOk.c.status === "SENT" && told(ownOk).length === 0, brief(ownOk));

  // คนแก้ล่าสุดเป็นผู้รับผิดชอบ (แก้ชื่อ/ข้อความ ไม่ส่งเวลา · ส่งเวลาเดิมมาด้วย · กดส่งใบที่ตั้งเวลาไว้)
  const edit = (who: Any, x: Any = {}) => () => MKT.updateCampaignV2(cx(who), who, ID, body({ name: "แก้ข้อความ", attachVoucherTemplateId: BIG, ...x })), V = { attachVoucherTemplateId: BIG };
  const last = { พนักงานแก้ของเจ้าของ: await rc(blank(), [], plan(BOSS, V, edit(S1))), พนักงานแก้ส่งเวลาเดิม: await rc(blank(), [], plan(BOSS, V, edit(S1, { scheduledAt: FUT }))), เจ้าของแก้ของพนักงาน: await rc(blank(), [], plan(S1, V, edit(BOSS))), พนักงานกดส่งใบที่ตั้งไว้: await rc(blank(), [], plan(BOSS, V, () => MKT.sendCampaignV2(cx(S1), S1, ID, {}))) };
  for (const [k, x] of Object.entries(last)) show(k, x);
  const goneEditor = await rc(blank(), [], plan(BOSS, {}, async () => { await edit(S1, { attachVoucherTemplateId: null })(); staff = { u: BOSS }; })); staff = all4;
  chk("SB.6", "คนอื่นแก้ใบที่ตั้งเวลาแล้ว: ใช้สิทธิ์คนแก้ล่าสุด (พนักงานแก้ใบของเจ้าของ = เพดานพนักงาน · เจ้าของแก้ใบของพนักงาน = สิทธิ์เจ้าของ · คนแก้ล่าสุดออกจากร้าน = ไม่ส่ง)", [last.พนักงานแก้ของเจ้าของ, last.พนักงานแก้ส่งเวลาเดิม, last.พนักงานกดส่งใบที่ตั้งไว้].every((x) => x.mails.length === 0 && issued(x).length === 0 && x.c.scheduledBy === "st") && last.เจ้าของแก้ของพนักงาน.mails.length === 4 && last.เจ้าของแก้ของพนักงาน.c.scheduledBy === "u" && drafted(goneEditor), [...Object.values(last), goneEditor].map((x) => `${x.c.scheduledBy} ${brief(x)}`).join(" ‖ "));
  let swapped = false; const swap = await rc(blank({ status: "SCHEDULED", scheduledAt: new Date(Date.now() - HOURLY), scheduledBy: "u" }), [], async (d) => { onOp = async (m, o, t) => { if (!swapped && inPlan(m, o)) { swapped = true; touch(t.c[0], { scheduledBy: "st" }); } }; return dueAt(0)(d); });
  chk("SB.7", "คนรับผิดชอบเปลี่ยนระหว่างรอบส่งอ่านใบกับจองใบ: รอบนั้นไม่ส่งด้วยสิทธิ์คนเก่า รอรอบถัดไป", swapped && swap.mails.length === 0 && swap.c.status === "SCHEDULED" && swap.c.sendClaimId === null, brief(swap));

  const nobody = await rc(blank({ status: "SCHEDULED", scheduledAt: new Date(Date.now() - HOURLY) }), [], async (d) => [await dueAt(0)(d), await dueAt(HOURLY)(d), (await MKT.getCampaign(mctx, mOwner, ID)).note_th]); show("ไม่รู้คนตั้งเวลา", nobody);
  chk("SB.8", "ใบตั้งเวลาที่ไม่รู้ว่าใครตั้ง: ไม่ส่ง กลับเป็นร่าง แจ้งทั้งร้านครั้งเดียวให้สร้างแคมเปญใหม่ · เปิดดูใบเห็นเหตุ", drafted(nobody) && /สร้างแคมเปญใหม่/.test(told(nobody)[0]!) && /กลับเป็นร่าง/.test(nobody.out), brief(nobody));
  const again = await rc(nobody.c, [], plan(BOSS)), warn = await rc(blank({ status: "SCHEDULED", scheduledAt: FUT, scheduledBy: "ไปแล้ว" }), [], () => MKT.getCampaign(mctx, mOwner, ID)), fine = await rc(blank({ status: "SCHEDULED", scheduledAt: FUT, scheduledBy: "u" }), [], () => MKT.getCampaign(mctx, mOwner, ID)), clean = await rc(again.c, again.r, () => MKT.getCampaign(mctx, mOwner, ID));
  chk("SB.9", "ตั้งเวลาใหม่แล้วส่งได้ หมายเหตุหาย · ใบที่ยังไม่ถึงเวลาแต่คนตั้งเวลาไม่อยู่แล้ว = เตือนล่วงหน้า · ใบปกติไม่มีหมายเหตุ", again.mails.length === 4 && /will not be sent/.test(warn.out) && /จะไม่ถูกส่ง/.test(warn.out) && ![fine, clean].some((x) => /"note/.test(x.out)) && ![warn, nobody].some((x) => /ตั้งเวลาใหม่/.test(x.out)), [again, warn, fine, clean].map((x) => `${x.mails.length} ${x.out.slice(-420)}`).join(" ‖ "));

  // คีย์ API = สิทธิ์ของคีย์ ไม่ใช่ของเจ้าของที่ออกคีย์
  const keyRow = { id: "k9", scopesJson: Object.keys(PERMS), createdById: "u" }, kPlan = (x: Any, after: Any[]) => async (d: Any) => { stored.apiKey = [keyRow]; await MKT.updateCampaignV2(cx(BOSS), KEYA, ID, body({ scheduledAt: FUT, ...x })); stored.apiKey = after; return dueAt()(d); };
  const keys = { เกินเพดาน: await rc(blank(), [], kPlan(V, [keyRow])), ปกติ: await rc(blank(), [], kPlan({}, [keyRow])), ถูกปิด: await rc(blank(), [], kPlan({}, [])), ลดสิทธิ์: await rc(blank(), [], kPlan({}, [{ ...keyRow, scopesJson: ["member.customer.read"] }])) }; delete stored.apiKey;
  for (const [k, x] of Object.entries(keys)) show(`คีย์ ${k}`, x);
  chk("SB.10", "ตั้งเวลาทางคีย์ API: ส่งด้วยสิทธิ์ของคีย์ตอนส่ง (ติดเพดาน แม้คนออกคีย์เป็นเจ้าของ) · คีย์ถูกปิด/ลดสิทธิ์ = กลับเป็นร่าง + แจ้ง", keys.เกินเพดาน.c.scheduledBy === "apikey:k9" && keys.เกินเพดาน.mails.length === 0 && issued(keys.เกินเพดาน).length === 0 && keys.ปกติ.mails.length === 4 && drafted(keys.ถูกปิด) && drafted(keys.ลดสิทธิ์), Object.values(keys).map((x) => `${x.c.scheduledBy} ${brief(x)}`).join(" ‖ "));

  // ปลอมคนตั้งเวลาจากคำขอ: REST · ข้อเสนอ AI · บริการตรง
  const op = (id: string) => MEMBER_OPS.find((o: Any) => o.id === id), who1: Any = { kind: "user", module: "member", tenantId: "t", systemId: "sys", userId: "st", scopes: [], membership: { role: "STAFF", unitAccess: ["*"], permissions: PERMS }, can: () => true };
  const forged: string[] = [], base11 = { status: "SCHEDULED", scheduledAt: FUT, scheduledBy: "u" };
  for (const [k, x, must] of [["scheduledBy", { scheduledBy: "u" }, false], ["segmentJson", { segmentJson: { definition: { groups: [] }, scheduledBy: "u" } }, false], ["definition ชั้นนอก", { definition: { groups: [], scheduledBy: "u" } }, false], ["definition ชั้นใน", { definition: { groups: [{ conditions: [], scheduledBy: "u" }] } }, null], ["ปกติ", { name: "ข" }, true]] as [string, Any, boolean | null][]) for (const id of ["campaigns.update", "campaigns.create"]) {
    stored.memberSegment = [seg()]; const x11 = await rc(blank(base11), [], async () => { const o = op(id), input = id === "campaigns.create" ? { name: "ก", channels: ["EMAIL"], content: { email: { subject: "ส", body: "x" } }, scheduledAt: FUT.toISOString(), ...x } : x; const p = o.input.safeParse(input); if (!p.success) return "ปฏิเสธ"; return (await runOp(o, who1, { input: p.data, params: { id: ID }, requestId: "r" })).data; });
    const w11 = x11.w.filter((q) => q.m === "mktCampaign" && (q.op === "create" || q.op === "updateMany")).at(-1)?.data, refused = !w11;
    if ((must === true && refused) || (must === false && !refused) || (w11 && w11.scheduledBy !== (must === true && id === "campaigns.update" ? "u" : "st")) || (refused && x11.c.scheduledBy !== "u")) forged.push(`${id} ${k}: ${x11.out.slice(0, 160)} ${j(w11?.scheduledBy)}`);
  }
  const svc = await rc(blank(base11), [], () => MKT.updateCampaignV2(cx(S1), S1, ID, body({ scheduledBy: "u", sendClaimBy: "u", segmentJson: { scheduledBy: "u" } })));
  const svcNew = (await rc(blank(base11), [], () => MKT.createCampaignV2(cx(S1), S1, { ...body({ scheduledAt: FUT, scheduledBy: "u", segmentJson: { scheduledBy: "u" } }), definition: { groups: [] } }))).w.find((q) => q.op === "create" && q.m === "mktCampaign")?.data;
  chk("SB.11", "ปลอมคนตั้งเวลาผ่าน scheduledBy/segmentJson/definition ไม่ได้: REST ปฏิเสธช่องแปลก · ข้อเสนอที่คนยืนยัน = คนยืนยันคนนั้น · บริการไม่รับค่าจากคำขอ (แก้และสร้าง) · แก้ชื่ออย่างเดียว = คนเดิม", forged.length === 0 && svcNew?.scheduledBy === "st" && svcNew.segmentJson.scheduledBy === undefined && svc.c.scheduledBy === "st" && svc.c.sendClaimBy === null && svc.c.segmentJson.scheduledBy === undefined, `${forged.join(" ‖ ")} ${j([svc.c.scheduledBy, svc.c.sendClaimBy, svc.c.segmentJson])}`);
  const noTime = ["campaign_draft_message", "campaign_update"].map((t) => Object.keys(writes.find((w) => w.name === t)?.parameters.properties ?? { หาย: 1 }));
  chk("SB.12", "เครื่องมือ AI ตั้งเวลาไม่ได้ (ไม่มีช่อง scheduledAt/scheduledBy)", noTime.every((k) => k.includes("name") && !k.some((x) => /schedul/i.test(x))), j(noTime));

  // ส่งไปบางส่วนแล้วดับ แล้วคนตั้งเวลาออก: ปิดเป็นส่งไม่ครบ ไม่ส่งต่อด้วยสิทธิ์ใคร
  const half = blank({ status: "SCHEDULED", scheduledAt: new Date(Date.now() - 2 * HOURLY), scheduledBy: "ไปแล้ว", sendStartedAt: new Date(Date.now() - HOURLY), sendClaimedAt: new Date(Date.now() - HOURLY), sendClaimId: "ดับ" }), h = await rc(half, [{ ...v1Recip("p02"), status: "SENT", channel: "EMAIL", variant: "A" }, { ...v1Recip("p04"), sentAt: null }], dueAt(0)); show("ส่งค้าง คนตั้งเวลาออก", h);
  chk("SB.13", "ส่งไปบางส่วนแล้วดับ คนตั้งเวลาออกจากร้าน: ไม่ส่งต่อ ปิดเป็นส่งไม่ครบ แจ้งทั้งร้านครั้งเดียว ไม่บอกให้ตั้งเวลาใหม่ (ใบปิดแล้ว)", h.mails.length === 0 && h.c.status === "SENT" && told(h).length === 1 && /ส่งไม่ครบ/.test(told(h)[0]!) && !/ตั้งเวลาใหม่/.test(told(h)[0]!), brief(h));

  // ═══ RS — ผู้รับผิดชอบการส่งเปลี่ยนเฉพาะเมื่อผู้เรียกส่งสาระการส่งมาเอง · ของคนสิทธิ์น้อยต้องไม่ออกด้วยสิทธิ์คนสิทธิ์มากกว่า ═══
  const uAct = (who: Any): Any => ({ kind: "user", module: "member", tenantId: "t", systemId: "sys", userId: who.userId, scopes: [], membership: { role: who.role, unitAccess: who.unitAccess, permissions: who.permissions }, can: () => true });
  const viaOp = async (who: Any, id: string, input: Any) => (await runOp(op(id), uAct(who), { input, params: { id: ID }, requestId: "r" })).data;
  const held = (by: string, x: Any = {}) => blank({ status: "SCHEDULED", scheduledAt: FUT, scheduledBy: by, attachVoucherTemplateId: BIG, ...x }), tplOf = (id: string) => stored.voucherTemplate!.find((q: Any) => q.id === id)!;
  /** แก้แบบ voucher ระหว่างทาง แล้วคืนค่าเดิมเมื่อจบ */
  const withTpl = async <T,>(run: () => Promise<T>): Promise<T> => { const keep = structuredClone(stored.voucherTemplate); try { return await run(); } finally { stored.voucherTemplate = keep!; } };
  const MINE = "ถึงเวลาแล้วจะส่งด้วยสิทธิ์ของคุณ", THEIRS = "ถึงเวลาแล้วจะส่งด้วยสิทธิ์ของผู้ตั้งเวลาเดิม ไม่ใช่ของคุณ";
  const conf = (who: Any, payload: Any) => mt.dispatchMemberKind({ tenantId: "t", systemId: "sys", userId: who.userId, role: who.role, unitAccess: who.unitAccess, permissions: who.permissions, proposalId: "p" }, "member.campaigns.update", payload);
  const ask = async (row: Any, args: Any, who: Any = BOSS): Promise<Any> => { stored.mktCampaign = [row]; const o = await mt.runMemberTool({ tenantId: "t", systemId: "sys", userId: who.userId, role: who.role, unitAccess: who.unitAccess, permissions: who.permissions }, "campaign_update", { campaignId: ID, ...args }); stored.mktCampaign = []; return o; };
  const lineOf = (o: Any, label: string) => String(o.summary ?? j(o)).split("\n").find((l) => l.startsWith(`${label}: `)) ?? "(ไม่มีบรรทัด)";

  const row1 = held("st"), nameCard = await ask(row1, { name: "ชื่อใหม่" });
  const rn = { เจ้าของแก้ชื่อ: await rc(held("st"), [], async (d) => [await viaOp(BOSS, "campaigns.update", { name: "ชื่อใหม่" }), await dueAt()(d)]), เจ้าของยืนยันการ์ดแก้ชื่อ: await rc(row1, [], async (d) => [await conf(BOSS, nameCard.payload), await dueAt()(d)]), พนักงานแก้ชื่อใบเจ้าของ: await rc(held("u"), [], async (d) => [await viaOp(S1, "campaigns.update", { name: "ชื่อใหม่" }), await dueAt()(d)]) };
  for (const [k, x] of Object.entries(rn)) show(k, x);
  chk("RS.1", "แก้ชื่ออย่างเดียว (REST · การ์ด AI ที่คนยืนยัน): ผู้รับผิดชอบคนเดิม — voucher ฿90,000 ของพนักงานไม่ออกด้วยสิทธิ์เจ้าของ · ใบของเจ้าของที่พนักงานแก้ชื่อยังส่งครบ · คำตอบบอกว่าสิทธิ์ของใคร", [rn.เจ้าของแก้ชื่อ, rn.เจ้าของยืนยันการ์ดแก้ชื่อ].every((x) => x.c.name === "ชื่อใหม่" && x.c.scheduledBy === "st" && issued(x).length === 0 && x.mails.length === 0) && rn.พนักงานแก้ชื่อใบเจ้าของ.c.scheduledBy === "u" && issued(rn.พนักงานแก้ชื่อใบเจ้าของ).length === 4 && Object.values(rn).every((x) => x.out.includes(THEIRS)), Object.values(rn).map((x) => `${x.c.scheduledBy} ${brief(x)}`).join(" ‖ "));

  // แทรกทุกจุด: คนสิทธิ์น้อยแก้ระหว่างที่เจ้าของกำลังบันทึก/ยืนยัน/กดส่ง
  const EVB = { email: { subject: "ส", body: "ของพนักงาน" } };
  const sweep = async (from: Any, main: (d: Any) => Promise<Any>, side: () => Promise<Any>, cap = 0) => {
    let pts = 0, late = 0; const bad: string[] = [];
    for (let i = 0; i < 80; i++) {
      let k = 0, hit = "", busy = false; const bodies: string[] = [];
      const x = await rc(from, [], async (d) => {
        const dd = { ...d, email: async (q: Any) => { bodies.push(q.body); return d.email(q); } };
        onOp = async (m, o) => { if (busy || hit || k++ !== i) return; busy = true; hit = `${m}.${o}`; await side().catch(() => null); busy = false; };
        const a = await main(dd).then((v: Any) => v, (e: Any) => `ERR ${e.message}`); onOp = null; await dueAt()(dd); await dueAt(DAYS + 2 * HOURLY)(dd); return a;
      });
      if (!hit) break;
      pts++; if (/ERR (แคมเปญนี้เพิ่งถูกแก้|แคมเปญหรือแบบ voucher)/.test(x.out)) late++;
      if (x.c.scheduledBy === "u" && (issued(x).length > cap || bodies.includes("ของพนักงาน"))) bad.push(`#${i} ${hit} ออก ${issued(x).length} ${j(bodies)} ${x.out.slice(0, 600)}`);
    }
    return { pts, late, bad };
  };
  const plainB = held("u", { attachVoucherTemplateId: null }), evil = () => viaOp(S1, "campaigns.update", { attachVoucherTemplateId: BIG, content: EVB }), all = () => viaOp(S1, "campaigns.update", { definition: { groups: [] } });
  const cardB = await ask(plainB, { content: { email: { subject: "ส", body: "ของเจ้าของ" } } });
  const sw = { ชื่อ: await sweep(plainB, () => viaOp(BOSS, "campaigns.update", { name: "ชื่อเจ้าของ" }), evil), ชื่อกับกลุ่ม: await sweep(held("st"), () => viaOp(BOSS, "campaigns.update", { name: "ชื่อเจ้าของ" }), all), ยืนยันการ์ดแก้ข้อความ: await sweep(plainB, () => conf(BOSS, cardB.payload), () => viaOp(S1, "campaigns.update", { attachVoucherTemplateId: BIG })) };
  const stRow = held("st"), wide = await sweep(stRow, () => viaOp(BOSS, "campaigns.update", { content: { email: { subject: "ส", body: "ของเจ้าของ" } }, expectedUpdatedAt: stRow.updatedAt.toISOString() }), all, 4); // เจ้าของเห็นกลุ่ม 4 คน พนักงานขยายเป็นทุกคน (6)
  const press = await sweep(plainB, () => MKT.sendCampaignV2(cx(BOSS), BOSS, ID, {}), evil);
  console.log(`    แทรก: ${j(sw)}\n    กดส่งก่อนเวลา: ${j(press)}`);
  chk("RS.2", "พนักงานแก้ voucher/ข้อความ/กลุ่มแทรกทุกจุดระหว่างที่เจ้าของแก้ชื่อหรือยืนยันการ์ด: ของพนักงานไม่ออกด้วยสิทธิ์เจ้าของสักจุด · คนที่มาทีหลังได้ 409/ให้เสนอใหม่", [...Object.values(sw), wide].every((x) => x.pts >= 5 && x.bad.length === 0 && x.late > 0) && wide.late >= wide.pts - 1, j([sw, wide]));
  chk("RS.3", "เจ้าของกดส่งใบก่อนเวลา: พนักงานแก้หลังจากที่คำสั่งอ่านใบแล้ว = 409 ไม่รับผิดชอบแทน (แก้ก่อนอ่าน = คำตอบบอก voucher ที่แนบ)", press.pts >= 4 && press.late === press.pts - 1 && press.bad.length === 1 && press.bad[0]!.includes("voucher ที่แนบ"), j(press));

  // ส่งสาระการส่งมาเอง = รับผิดชอบทั้งใบ และถูกบอก
  const TAKE: [string, Any][] = [["เวลา", { scheduledAt: FUT.toISOString() }], ["voucher", { attachVoucherTemplateId: BIG }], ["ช่องทาง", { channels: ["EMAIL"] }], ["ข้อความ", { content: { email: { subject: "ส", body: "โปร" } } }], ["แบบ B", { variantB: { email: { subject: "ส", body: "บี" } } }], ["กลุ่ม", { definition: DEF(2) }], ["กลุ่มเทียบ", { holdoutPct: 0 }], ["โค้ด", { couponCode: null }]], tkBad: string[] = [];
  let tkOne = "";
  for (const [k, input] of TAKE) { const x = await rc(held("st"), [], async (d) => { const a = await viaOp(BOSS, "campaigns.update", input); await dueAt()(d); return a; }), y = await rc(held("u"), [], async (d) => { await viaOp(S1, "campaigns.update", input); return dueAt()(d); }); tkOne ||= x.out; if (x.c.scheduledBy !== "u" || issued(x).length !== 4 || !x.out.includes(MINE) || !x.out.includes("ส่วนลด ฿90,000 ต่อคน") || !x.out.includes("THB 90,000") || y.c.scheduledBy !== "st" || issued(y).length !== 0) tkBad.push(`${k}: ${x.c.scheduledBy} ${issued(x).length} ${x.out.slice(0, 300)} / ${y.c.scheduledBy} ${issued(y).length}`); }
  const nul = await rc(held("st"), [], () => viaOp(BOSS, "campaigns.update", { name: "ข", definition: null }));
  console.log(`    ${tkOne}`);
  chk("RS.4", `ส่งสาระการส่งมาเอง (${TAKE.length} ช่อง): เจ้าของรับผิดชอบทั้งใบ ออก voucher ด้วยสิทธิ์เจ้าของ คำตอบบอกสิทธิ์+ชื่อแบบ+มูลค่า · พนักงานทำกับใบของเจ้าของ = เพดานพนักงาน · definition:null ลอย ๆ = ไม่ได้ส่ง`, tkBad.length === 0 && nul.c.scheduledBy === "st", `${tkBad.join(" ‖ ")} ${nul.c.scheduledBy}`);
  const made = await rc(blank(), [], async () => MKT.createCampaignV2(cx(S1), S1, { ...body({ scheduledAt: FUT, attachVoucherTemplateId: BIG }), definition: { groups: [] } })), madeDraft = await rc(blank(), [], async () => MKT.createCampaignV2(cx(S1), S1, { ...body({ attachVoucherTemplateId: BIG }), definition: { groups: [] } })), promo = { ...S1, permissions: { "marketing.campaign.create": true, "member.customer.read": true } }, blindMade = await rc(blank(), [], async () => MKT.createCampaignV2(cx(promo), promo, { ...body({ scheduledAt: FUT, attachVoucherTemplateId: BIG }), definition: { groups: [] } })), pressed = await rc(held("st"), [], () => MKT.sendCampaignV2(cx(BOSS), BOSS, ID, {}));
  chk("RS.5", "สร้างพร้อมเวลา/กดส่งก่อนเวลา: คำตอบบอกสิทธิ์และ voucher · ร่าง = ไม่มีหมายเหตุ · คนที่ดูแบบ voucher ไม่ได้ = ไม่บอกชื่อ/มูลค่า", [made, pressed].every((x) => x.out.includes(MINE) && x.out.includes("฿90,000")) && !/note/.test(madeDraft.out) && blindMade.out.includes("แนบ voucher อยู่") && !/90,000|ชื่อในฐาน/.test(blindMade.out), [made, madeDraft, blindMade, pressed].map((x) => x.out).join(" ‖ "));

  const cards15 = { ชื่อ: nameCard, ข้อความ: await ask(held("st"), { content: { email: { subject: "ส", body: "โปร" } } }), เปลี่ยนแบบ: await ask(held("st"), { attachVoucherTemplateId: SMALL }), เอาออก: await ask(held("st"), { attachVoucherTemplateId: null }), ร่าง: await ask(blank({ attachVoucherTemplateId: BIG }), { name: "ข" }), ไม่รู้คนตั้ง: await ask(held(null as Any), { name: "ข" }), ดูแบบไม่ได้: await ask(held("st"), { name: "ข" }, promo), จำกัดสาขา: await ask(held("st"), { name: "ข" }, S2), แบบถูกแก้: await ask(held("st", { segmentJson: { definition: DEF(2), voucherMark: "เก่า" } }), { name: "ข" }) };
  for (const [k, o] of Object.entries(cards15)) console.log(`    [การ์ด ${k}] ${lineOf(o, "voucher ที่แนบ")} | ${lineOf(o, "สิทธิ์ที่ใช้ส่ง")}`);
  const vL = (o: Any) => lineOf(o, "voucher ที่แนบ"), pL = (o: Any) => lineOf(o, "สิทธิ์ที่ใช้ส่ง"), NONE = "(ไม่มีบรรทัด)";
  chk("RS.6", "การ์ดของใบที่ตั้งเวลาไว้: บรรทัด voucher (ชื่อแบบ+มูลค่า+จำนวนคน) และบรรทัดสิทธิ์ที่ใช้ส่ง · ร่าง/ไม่แนบ = ไม่มีบรรทัด · ไม่บอกชื่อ/มูลค่าให้คนที่ดูแบบไม่ได้ ไม่บอกจำนวนคนที่จำกัดสาขา · หัวการ์ดที่คืน AI ภายนอกไม่มีมูลค่า", vL(cards15.ชื่อ) === 'voucher ที่แนบ: "ชื่อในฐาน" ส่วนลด ฿90,000 ต่อคน · ผู้รับประมาณ 4 คน' && /ผู้ตั้งเวลาเดิม/.test(pL(cards15.ชื่อ)) && /ของคุณ \(คนที่กดยืนยัน\)/.test(pL(cards15.ข้อความ)) && vL(cards15.เปลี่ยนแบบ).includes("ส่วนลด ฿50 ") && vL(cards15.เอาออก) === NONE && /ของคุณ/.test(pL(cards15.เอาออก)) && vL(cards15.ร่าง) === NONE && pL(cards15.ร่าง) === NONE && /ไม่รู้ว่าใครตั้งเวลา/.test(pL(cards15.ไม่รู้คนตั้ง)) && /ระบบจะไม่ส่งเอง/.test(String(cards15.ไม่รู้คนตั้ง.summary).split("\n")[0]!) && !/90,000/.test(cards15.ดูแบบไม่ได้.summary) && /ไม่มีสิทธิ์ดูแบบ/.test(vL(cards15.ดูแบบไม่ได้)) && !/ผู้รับประมาณ/.test(vL(cards15.จำกัดสาขา)) && /ถูกแก้หลังตั้งเวลา.*จะไม่ส่ง/.test(vL(cards15.แบบถูกแก้)) && Object.values(cards15).every((o) => !/90,000|สิทธิ์ที่ใช้ส่ง/.test(o.publicHead)), Object.values(cards15).map((o) => `${vL(o)} | ${pL(o)} | ${o.publicHead}`).join(" ‖ "));

  // การ์ดออกแล้วใบ/แบบถูกแก้ก่อนกดยืนยัน
  const smallRow = held("st", { attachVoucherTemplateId: SMALL }), cardV = await ask(smallRow, { content: { email: { subject: "ส", body: "โปร" } } });
  const stale = async (mid: () => Promise<Any> | Any) => withTpl(() => rc(smallRow, [], async () => { await mid(); const at = dbLog!.length; const a = await conf(BOSS, cardV.payload).catch((e: Any) => `ERR ${e.message}`); return [a, dbLog!.slice(at).filter((q) => q.m === "mktCampaign").length]; }));
  const st15 = { ไม่ถูกแก้: await stale(() => null), voucher: await stale(() => viaOp(S1, "campaigns.update", { attachVoucherTemplateId: BIG })), เวลา: await stale(() => viaOp(S1, "campaigns.update", { scheduledAt: LATER.toISOString() })), ข้อความ: await stale(() => viaOp(S1, "campaigns.update", { content: EVB })), มูลค่าแบบ: await stale(() => { tplOf(SMALL).value = 9_000_000; }) };
  chk("RS.7", "ใบหรือมูลค่าแบบ voucher ถูกแก้หลังการ์ดออก = ปฏิเสธให้เสนอใหม่ ไม่เขียน · ไม่ถูกแก้ = สำเร็จ", /เรียบร้อย/.test(st15.ไม่ถูกแก้.out) && st15.ไม่ถูกแก้.c.scheduledBy === "u" && [st15.voucher, st15.เวลา, st15.ข้อความ, st15.มูลค่าแบบ].every((x) => /ให้เสนอใหม่/.test(x.out) && x.out.endsWith(",0]") && x.c.scheduledBy === "st"), Object.values(st15).map((x) => `${x.c.scheduledBy} ${x.out}`).join(" ‖ "));
  const seenAt = smallRow.updatedAt.toISOString(), fresh = await rc(smallRow, [], () => viaOp(BOSS, "campaigns.update", { name: "ข", expectedUpdatedAt: seenAt })), old409 = await rc(smallRow, [], () => viaOp(BOSS, "campaigns.update", { name: "ข", expectedUpdatedAt: new Date(smallRow.updatedAt.getTime() - 1).toISOString() })), noArg = await ask(smallRow, { name: "ข", expectedUpdatedAt: seenAt });
  chk("RS.8", "expectedUpdatedAt ทาง REST: ตรง = บันทึก (และไม่นับเป็นสาระการส่ง) · ไม่ตรง = 409 ให้โหลดใหม่ ไม่เขียน · AI ใส่เองไม่ได้", fresh.out.startsWith("ok") && fresh.c.scheduledBy === "st" && old409.out === EDITED && old409.w.length === 0 && noArg.mode === "error", `${fresh.out} ‖ ${old409.out} ‖ ${j(noArg).slice(0, 200)}`);

  // R2 — แบบ voucher ถูกแก้ใต้ใบที่ตั้งเวลาไว้
  const bump = (x: Any) => () => { Object.assign(tplOf(SMALL), x); }, SM = { attachVoucherTemplateId: SMALL }, voids = (x: Run) => x.w.filter((q) => q.m === "voucher" && q.op === "create").map((q) => q.data.value);
  const under = (x: Any, extra: (d: Any) => Promise<Any> = async () => null) => withTpl(() => rc(blank(), [], async (d) => { const a = await plan(BOSS, SM, bump(x))(d); await dueAt(DAYS + 2 * HOURLY)(d); return [a, await extra(d)]; }));
  const ed = { มูลค่า: await under({ value: 9_000_000 }), ชนิด: await under({ kind: "PERCENT" }), เงื่อนไข: await under({ config: { stackWithCoupon: true } }), อายุ: await under({ validDays: 3_650 }), ลบแบบ: await under({ id: "หายไปแล้ว" }) }, renamed = await under({ name: "ชื่อแบบใหม่", active: true });
  for (const [k, x] of Object.entries({ ...ed, เปลี่ยนชื่อแบบ: renamed })) show(`แก้แบบ voucher: ${k}`, x);
  chk("RS.9", "แก้มูลค่า/ชนิด/เงื่อนไข/อายุของแบบ (หรือลบ) หลังตั้งเวลา: ส่ง 0 ฉบับ ไม่ออกสักใบ กลับเป็นร่าง แจ้งผู้ตั้งเวลาครั้งเดียว · แก้แค่ชื่อแบบ = ส่งตามปกติ", Object.values(ed).every((x) => drafted(x) && voids(x).length === 0 && /แบบ voucher ที่แนบถูกแก้หลังตั้งเวลา/.test(told(x)[0]!) && /สร้างแคมเปญใหม่/.test(told(x)[0]!) && x.w.some((q) => q.m === "appNotification" && q.data.recipientUserId === "u")) && renamed.mails.length === 4 && voids(renamed).every((v) => v === 5_000), [...Object.values(ed), renamed].map((x) => `${j(voids(x))} ${brief(x)}`).join(" ‖ "));
  const again15 = async (who: Any, input: Any) => withTpl(() => rc(blank(), [], async (d) => { await MKT.updateCampaignV2(cx(BOSS), BOSS, ID, body({ scheduledAt: FUT, ...SM })); const before = (await MKT.getCampaign(mctx, mOwner, ID)).note_th; tplOf(SMALL).value = 8_000_000; const view = (await MKT.getCampaign(mctx, mOwner, ID)).note_th; const a = await viaOp(who, "campaigns.update", input); await dueAt()(d); return [before ?? null, view, a.note_th]; }));
  const re = { เจ้าของแก้ชื่อ: await again15(BOSS, { name: "ข" }), พนักงานแก้ชื่อ: await again15(S1, { name: "ข" }), เจ้าของยืนยันใหม่: await again15(BOSS, SM) };
  chk("RS.10", "แก้แบบแล้ว: เปิดดูใบเห็นเหตุล่วงหน้า · แก้ชื่อใบ (เจ้าของ/พนักงาน) ไม่ทำให้แบบที่ถูกแก้ผ่าน และคำตอบบอกว่าจะไม่ส่ง · เจ้าของส่ง voucher มาเองอีกครั้ง = ยืนยันค่าใหม่ ส่งได้", [re.เจ้าของแก้ชื่อ, re.พนักงานแก้ชื่อ].every((x) => voids(x).length === 0 && x.c.status === "DRAFT" && x.out.startsWith("ok [null,") && (x.out.match(/ถูกแก้หลังตั้งเวลา/g) ?? []).length === 2) && voids(re.เจ้าของยืนยันใหม่).length === 4 && re.เจ้าของยืนยันใหม่.out.includes("฿80,000"), Object.values(re).map((x) => `${j(voids(x))} ${brief(x)}`).join(" ‖ "));
  const forgeM = async (x: Any) => { const p = op("campaigns.update").input.safeParse(x); if (!p.success) return "ปฏิเสธ"; const y = await rc(held("st", { segmentJson: { definition: DEF(2), voucherMark: "จริง" } }), [], () => viaOp(S1, "campaigns.update", p.data)); return y.c.segmentJson.voucherMark; };
  const fm = [await forgeM({ voucherMark: "ปลอม", name: "ข" }), await forgeM({ segmentJson: { voucherMark: "ปลอม" } }), await forgeM({ definition: { ...DEF(2), voucherMark: "ปลอม" } }), await forgeM({ name: "ข" }), await forgeM({ attachVoucherTemplateId: null })];
  const pre = await rc(held("u", { scheduledAt: new Date(Date.now() - HOURLY) }), [], dueAt(0));
  const newMark = made.w.find((q) => q.m === "mktCampaign" && q.op === "create")?.data.segmentJson.voucherMark;
  chk("RS.11", "สร้างพร้อมเวลา/กดส่งก่อนเวลา/แก้ = จำลายนิ้วมือค่าเดียวกัน · ปลอม/ลบลายนิ้วมือแบบ voucher จากคำขอไม่ได้ · แก้ชื่อ = คงเดิม · เอา voucher ออก = ล้าง · ใบที่ตั้งเวลาก่อนมีด่านนี้ (ไม่มีลายนิ้วมือ) ยังส่ง และกลุ่มผู้รับอ่านได้", fm[0] === "ปฏิเสธ" && fm[1] === "ปฏิเสธ" && !String(fm[2]).includes("ปลอม") && fm[3] === "จริง" && fm[4] === undefined && typeof newMark === "string" && pressed.c.segmentJson.voucherMark === newMark && fm[2] === newMark && issued(pre).length === 4 && Object.values(rn).every((x) => x.c.status === "SENT"), `${j([fm, newMark, pressed.c.segmentJson])} ${brief(pre)}`);
  const midSend = async (hand: boolean) => withTpl(() => rc(blank(), [], async (d) => { let k = 0; const dd = { email: async (q: Any) => { const a = await d.email(q); if (++k === 2) bump({ value: 9_000_000 })(); return a; } }; if (hand) return now1(BOSS, SM)(dd); return plan(BOSS, SM)(dd); }));
  const midT = await midSend(false), midH = await midSend(true); show("แก้แบบกลางรอบ", midT);
  const pressNow = await withTpl(() => rc(blank(), [], async (d) => { await MKT.updateCampaignV2(cx(BOSS), BOSS, ID, body(SM)); bump({ value: 7_000_000 })(); return MKT.sendCampaignV2(cx(BOSS), BOSS, ID, { deps: d }); }));
  const died = await withTpl(() => rc(blank(), [], async (d) => { await MKT.updateCampaignV2(cx(BOSS), BOSS, ID, body(SM)); let k = 0; void MKT.sendCampaignV2(cx(BOSS), BOSS, ID, { deps: { email: (q: Any) => (++k === 2 ? new Promise(() => null) : d.email(q)) } }); for (let i = 0; i < 400 && k < 2; i++) await new Promise((ok) => setTimeout(ok, 1)); bump({ value: 9_000_000 })(); return dueAt(HOURLY)(d); })); show("กดส่งเองแล้วดับ แบบถูกแก้", died);
  chk("RS.12", "แก้แบบระหว่างรอบส่ง: คนที่เหลือไม่ได้มูลค่าใหม่ (ตามเวลา/กดเอง) · กดส่งเองหลังแก้ = ค่าปัจจุบัน · กดส่งเองแล้วดับ แบบถูกแก้ = งานตามเวลาไม่ส่งต่อ ปิดเป็นส่งไม่ครบ", [midT, midH].every((x) => x.mails.length === 2 && voids(x).every((v) => v === 5_000) && x.r.filter((q) => q.status === "FAILED").length === 2) && voids(pressNow).length === 4 && voids(pressNow).every((v) => v === 7_000_000) && died.mails.length === 1 && voids(died).every((v) => v === 5_000) && died.c.status === "SENT" && /ส่งไม่ครบ.*ถูกแก้หลังสั่งส่ง/.test(told(died)[0] ?? ""), [midT, midH, pressNow, died].map((x) => `${j(voids(x))} ${brief(x)}`).join(" ‖ "));

  // R3 — ส่งตามเวลาแล้วล้มรายคนต้องไม่เงียบ
  const some3 = await rc(blank(), [], async (d) => { const a = await plan(S2, SM)(d); await dueAt(DAYS + 3 * HOURLY)(d); return a; }), sys3 = await rc(blank(), [], async (d) => plan(BOSS)({ email: async (q: Any) => (q.customerId === "p03" ? { ok: false, error: "กล่องเต็ม" } : d.email(q)) })), hand3 = await rc(blank(), [], now1(S2, SM));
  for (const [k, x] of Object.entries({ บางคน: some3, ทั้งใบ: cap.เวลา, ระบบส่งล้ม: sys3, กดเอง: hand3 })) show(`แจ้งส่งไม่สำเร็จ ${k}`, x);
  const F3 = (x: Run) => opsOf(x).filter((q) => q.includes("campaign-failed")).length;
  chk("RS.13", "งานตามเวลาจบแล้วมีคนส่งไม่สำเร็จ: แจ้งผู้ตั้งเวลาครั้งเดียว บอกจำนวนส่งได้/ไม่ได้ + เหตุหลัก + OpsEvent · ส่งครบ/กดส่งเอง = ไม่แจ้ง", told(some3).length === 1 && /ส่งได้ 2 คน ส่งไม่สำเร็จ 2 คน · เหตุหลัก: .*สาขา/.test(told(some3)[0]!) && some3.w.find((q) => q.m === "appNotification")!.data.recipientUserId === "br" && F3(some3) === 1 && told(cap.เวลา).length === 1 && /ส่งได้ 0 คน ส่งไม่สำเร็จ 4 คน · เหตุหลัก: .*พนักงานออก voucher/.test(told(cap.เวลา)[0]!) && /ส่งไม่สำเร็จ 1 คน · เหตุหลัก: กล่องเต็ม/.test(told(sys3)[0] ?? "") && told(hand3).length === 0 && told(ownOk).length === 0, [some3, cap.เวลา, sys3, hand3].map(brief).join(" ‖ "));
  // N3 — ลูกค้าสาขาอื่น = ถูกปฏิเสธด้วยกติกา ไม่ลองซ้ำเอง
  const retry = await rc(blank({ status: "SCHEDULED", scheduledAt: new Date(Date.now() - HOURLY), scheduledBy: "u", attachVoucherTemplateId: SMALL, sendStartedAt: new Date(Date.now() - HOURLY) }), per(some3).filter((q) => q[1] === "FAILED").map(([id]) => ({ ...v1Recip(id!), status: "FAILED", sentAt: null, error: some3.r.find((q) => q.customerId === id)!.error })), dueAt(0));
  chk("RS.14", "ลูกค้าสาขาอื่น: ข้อความ \"ออก voucher ให้คนนี้ไม่ได้\" และงานตามเวลาไม่ลองซ้ำเอง", some3.r.filter((q) => q.status === "FAILED").every((q) => String(q.error).startsWith("ออก voucher ให้คนนี้ไม่ได้: ")) && !retry.mails.some((x) => ["p03", "p05"].includes(x)) && retry.mails.length === 2, `${j(per(some3))} ‖ ${brief(retry)}`);
  // N4 — ดับก่อนถึงคนแรก
  const early = Object.fromEntries([["ตามเวลา", { status: "SCHEDULED", scheduledAt: new Date(Date.now() - HOURLY), scheduledBy: "ไปแล้ว" }], ["กดเอง", { sendClaimBy: "ไปแล้ว" }], ["เกิน 48 ชม.", { status: "SCHEDULED", scheduledAt: new Date(Date.now() - 60 * HOURLY), scheduledBy: "u", sendStartedAt: new Date(Date.now() - 50 * HOURLY) }]] as [string, Any][]) as Record<string, Any>, n4: string[] = [];
  for (const [k, x] of Object.entries(early)) { const y = await rc(blank({ sendStartedAt: new Date(Date.now() - HOURLY), sendClaimedAt: new Date(Date.now() - HOURLY), sendClaimId: "ดับ", ...x }), [{ ...v1Recip("p02"), sentAt: null }], dueAt(0)); show(`ดับก่อนถึงคนแรก ${k}`, y); if (y.c.status !== "DRAFT" || y.mails.length || told(y).length !== 1 || /คนที่เหลือ/.test(told(y)[0]!) || !/สร้างแคมเปญใหม่/.test(told(y)[0]!)) n4.push(`${k}: ${brief(y)}`); }
  chk("RS.15", "ดับก่อนถึงคนแรก: กลับเป็นร่าง ข้อความแจ้งไม่พูดถึง \"คนที่เหลือ\" · มีคนได้รับไปแล้ว = บอกให้ส่งเฉพาะคนที่เหลือ", n4.length === 0 && /เฉพาะคนที่เหลือ/.test(told(h)[0]!), `${n4.join(" ‖ ")} ${told(h)}`);
  // R5 — ใครไม่ใช่คนของร้านนี้/คีย์ที่ใช้ไม่ได้แล้ว
  const OTHER = { ...BOSS, tenantId: "t2" }, k5 = async (x: Any) => { stored.apiKey = [{ ...keyRow, ...x }]; const y = await rc(blank({ status: "SCHEDULED", scheduledAt: new Date(Date.now() - HOURLY), scheduledBy: "apikey:k9" }), [], dueAt(0)); delete stored.apiKey; return y; }, m5 = async (x: Any) => { staff = { u: BOSS, st: x }; const y = await rc(blank({ status: "SCHEDULED", scheduledAt: new Date(Date.now() - HOURLY), scheduledBy: "st" }), [], dueAt(0)); staff = all4; return y; };
  const no5 = { คีย์หมดอายุ: await k5({ expiresAt: new Date(Date.now() - 1000) }), คีย์ถูกปิด: await k5({ revokedAt: new Date() }), คีย์ร้านอื่น: await k5({ tenantId: "t2" }), เจ้าของร้านอื่น: await m5([OTHER]), ยังไม่รับเชิญ: await m5([{ ...S1, acceptedAt: null }]) }, yes5 = { คีย์ยังไม่หมดอายุ: await k5({ expiresAt: new Date(Date.now() + DAYS) }), สองร้าน: await m5([OTHER, S1]) };
  chk("RS.16", "คีย์หมดอายุ/ถูกปิด/ของร้านอื่น · คนที่เป็นเจ้าของร้านอื่น · ยังไม่รับเชิญ = ไม่ส่ง กลับเป็นร่าง · คีย์ที่ยังใช้ได้/สมาชิกภาพของร้านนี้ = ส่ง", Object.values(no5).every(drafted) && Object.values(yes5).every((x) => x.mails.length === 4), Object.entries({ ...no5, ...yes5 }).map(([k, x]) => `${k} ${brief(x)}`).join(" ‖ "));
  const both5 = await (async () => { staff = { u: BOSS, st: [OTHER, S1] }; const y = await rc(held("st", { scheduledAt: new Date(Date.now() - HOURLY) }), [], dueAt(0)); staff = all4; return y; })();
  chk("RS.17", "เจ้าของร้านอื่นที่เป็นพนักงานร้านนี้: ใช้สิทธิ์พนักงานของร้านนี้ (ติดเพดาน)", both5.mails.length === 0 && issued(both5).length === 0 && both5.c.status === "SENT", brief(both5));
  // ═══ RT ═══
  const V9 = 9_000_000, OLDMARK = String(newMark && (await rc(blank(), [], () => MKT.updateCampaignV2(cx(BOSS), BOSS, ID, body({ scheduledAt: FUT, ...SM })))).c.segmentJson.voucherMark), PAST = new Date(Date.now() - 60_000), markJ = { definition: DEF(2), voucherMark: OLDMARK };
  // R-1 — พนักงานกดส่งใบของเจ้าของแล้วฐานล้มที่คำสั่งใดก็ได้: แบบที่ถูกแก้เป็น ฿90,000 ต้องไม่ออก (พนักงานติดเพดาน เจ้าของไม่ได้ยืนยันแบบนี้)
  const HELD1: [string, Any][] = [["เจ้าของตั้งเวลา ถึงเวลาแล้ว", held("u", { ...SM, scheduledAt: PAST, segmentJson: markJ })], ["เจ้าของกดส่งแล้วค้าง", blank({ ...SM, sendClaimBy: "u", sendStartedAt: new Date(Date.now() - HOURLY), sendClaimedAt: new Date(Date.now() - HOURLY), sendClaimId: "ดับ", segmentJson: markJ })]], r1: string[] = [], r1ok: string[] = []; let r1pts = 0;
  for (const [k, from] of HELD1) for (const edited of [true, false]) for (let at = 0; at < 60; at++) {
    let i = 0, hit = "", back: Any = null;
    const x = await withTpl(() => rc(from, [], async (d) => { if (edited) tplOf(SMALL).value = V9; onOp = async (m, o) => { if (!hit && i++ === at) { hit = `${m}.${o}`; throw new Error("ฐานสะดุด"); } }; const a = await MKT.sendCampaignV2(cx(S1), S1, ID, { deps: d }).then(() => "จบ", (e: Any) => e.message); onOp = null; const c = table!.c[0]; back = [a, c.status, c.scheduledBy, c.sendClaimBy, c.segmentJson.voucherMark === OLDMARK]; await dueAt(HOURLY)(d); await dueAt(2 * HOURLY)(d); return back; }));
    if (!hit) break;
    r1pts++; const own = back[1] !== "SENT" && (back[2] === "u" || back[3] === "u") && back[3] !== "st";
    if (voids(x).includes(V9) || (own && !back[4])) r1.push(`${k} แก้แบบ=${edited} #${at} ${hit}: ${j(back)} ออก ${j(voids(x))}`);
    if (!edited && hit === "mktRecipient.createMany" && (voids(x).length !== 4 || x.mails.length !== 4)) r1ok.push(`${k} #${at}: ${j(back)} ${brief(x)}`);
  }
  chk("RT.1", `พนักงานกดส่งใบของเจ้าของแล้วฐานล้ม (ใบตั้งเวลา/ใบที่เจ้าของกดค้าง · ${r1pts} จุด): ใบกลับเป็นของเจ้าของพร้อมแบบที่เจ้าของยืนยัน แบบที่แก้เป็น ฿90,000 ไม่ออกสักจุด · ไม่มีใครแก้แบบ = งานตามเวลาส่งต่อครบ`, r1pts >= 60 && r1.length === 0 && r1ok.length === 0, `${r1.length} จุด ${r1.slice(0, 4).join(" ‖ ")} ${r1ok.join(" ‖ ")}`);

  // R-3 — ยกเลิกชนรอบส่งที่เพิ่งเริ่ม: รอบส่งวิ่งจนข้อความแรกกำลังออก แทรกก่อนคำสั่งที่ k ของการยกเลิก
  const r3bad: string[] = []; let r3pts = 0, r3air = 0;
  for (const [k, from] of [["ตั้งเวลา", held("u", { attachVoucherTemplateId: null, scheduledAt: PAST })], ["ค้างจากรอบที่ดับ", held("u", { attachVoucherTemplateId: null, scheduledAt: PAST, sendClaimId: "ดับ", sendClaimedAt: new Date(Date.now() - HOURLY), sendStartedAt: new Date(Date.now() - HOURLY) })]] as [string, Any][]) for (let at = 0; at < 30; at++) {
    let i = 0, hit = "", said: Any = null; const mails: string[] = [];
    const x = await rc(from, [], async () => {
      let go!: () => void, inAirNow!: () => void, run: Any = null; const gate = new Promise<void>((ok) => { go = ok; }), air = new Promise<void>((ok) => { inAirNow = ok; });
      onOp = async (m, o) => { if (hit || i++ !== at) return; hit = `${m}.${o}`; run = MKT.sendDueCampaigns({ now: new Date(), deps: { email: async (q: Any) => { mails.push(q.customerId); inAirNow(); await gate; return { ok: true }; } } }); await Promise.race([air, run]); };
      said = await MKT.cancelCampaign(mctx, mOwner, ID).catch((e: Any) => e.message); onOp = null; go(); await run; return said; });
    if (!hit) break;
    r3pts++; if (mails.length) r3air++;
    if (typeof said !== "object" || said.alreadySent + said.inFlight !== mails.length || x.r.filter((q) => q.status === "SENT").length !== mails.length || said.stopped + mails.length > 4 || x.c.status !== "CANCELLED" || x.r.some((q) => ["PENDING", "SENDING"].includes(q.status))) r3bad.push(`${k} #${at} ${hit}: ${j(said)} ออก ${mails.length} ${brief(x)}`);
  }
  chk("RT.2", `ยกเลิกชนรอบส่งที่เพิ่งเริ่ม (${r3pts} จุด · ข้อความออกจริง ${r3air} จุด): กดครั้งเดียวสำเร็จ ส่งแล้ว + กำลังออก = ฉบับที่ออกจริง`, r3pts >= 8 && r3air >= 2 && r3bad.length === 0, r3bad.join(" ‖ "));
  const cancelWith = async (from: Any, recips: Any[], hook: (c: Any, nth: number) => void) => { let k = 0; return rc(from, recips, () => MKT.cancelCampaign(mctx, mOwner, ID), (m, o, t) => { if (m === "mktCampaign" && o === "updateMany") hook(t.c[0], ++k); }); };
  const lagged = held("u", { attachVoucherTemplateId: null, scheduledAt: PAST, sendClaimId: "ช้า", sendClaimedAt: new Date(Date.now() - HOURLY), sendStartedAt: new Date(Date.now() - HOURLY) }), going = [{ ...v1Recip("p02"), status: "SENDING", sentAt: null }];
  const c3 = { ผู้ส่งช้าต่ออายุพอดี: await cancelWith(lagged, going, (c, k) => { if (k === 1) c.sendClaimedAt = new Date(); }), ส่งจบพอดี: await cancelWith(held("u", { attachVoucherTemplateId: null }), [], (c, k) => { if (k === 1) Object.assign(c, { status: "SENT", sentAt: new Date() }); }), ชนไม่เลิก: await cancelWith(held("u", { attachVoucherTemplateId: null }), [], (c, k) => { c.sendClaimId = `รอบ ${k}`; }), แก้พอดี: await cancelWith(held("u", { attachVoucherTemplateId: null }), [], (c, k) => { if (k === 1) c.status = "DRAFT"; }) };
  chk("RT.3", "ยกเลิก: ผู้ส่งที่ดูเหมือนดับเพิ่งต่ออายุ = นับฉบับที่กำลังออก · เพิ่งส่งจบพอดี = 409 ใบยังขึ้นว่าส่งแล้ว · ชนไม่เลิก = 409 ไม่วนไม่รู้จบ ใบไม่ถูกแตะ · คนเพิ่งแก้เป็นร่าง = ยกเลิกได้", /"inFlight":1/.test(c3.ผู้ส่งช้าต่ออายุพอดี.out) && c3.ผู้ส่งช้าต่ออายุพอดี.r[0].status === "SENDING" && [c3.ส่งจบพอดี, c3.ชนไม่เลิก].every((x) => /^409 .*ลองใหม่/.test(x.out)) && c3.ส่งจบพอดี.c.status === "SENT" && c3.ชนไม่เลิก.c.status === "SCHEDULED" && c3.แก้พอดี.c.status === "CANCELLED", Object.values(c3).map((x) => `${x.c.status} ${x.out}`).join(" ‖ "));

  // R-4 — แบบ voucher ถูกแก้แทรกทุกจุดของคำสั่งที่ผู้เรียกบอกว่าเห็นแบบไหน
  const TXT = { content: { email: { subject: "ส", body: "โปร" } } }, seenBy = { expectedVoucherMark: OLDMARK };
  const cases4: [string, Any, (d: Any) => Promise<Any>][] = [
    ["การ์ด AI แก้ข้อความ", smallRow, () => conf(BOSS, cardV.payload)],
    ["การ์ด AI แนบแบบใหม่", held("st"), await (async () => { const o = await ask(held("st", { updatedAt: smallRow.updatedAt }), SM); return () => conf(BOSS, o.payload); })()],
    ["PATCH ข้อความ", smallRow, () => viaOp(BOSS, "campaigns.update", { ...TXT, ...seenBy })],
    ["PATCH ตั้งเวลาให้ร่าง", blank(SM), () => viaOp(BOSS, "campaigns.update", { scheduledAt: FUT.toISOString(), ...seenBy })],
    ["กดส่งก่อนเวลา", smallRow, () => viaOp(BOSS, "campaigns.send", seenBy)],
    ["กดส่งร่างทันที", blank(SM), (d) => MKT.sendCampaignV2(cx(BOSS), BOSS, ID, { deps: d, seenVoucher: OLDMARK })],
  ], r4: string[] = [];
  cases4[1]![1] = held("st", { updatedAt: smallRow.updatedAt });
  for (const [k, from, main] of cases4) {
    let pts = 0, no = 0, big = 0; const calm = await withTpl(() => rc(from, [], async (d) => { const a = await main(d); await dueAt()(d); return a; }));
    for (let at = 0; at < 120; at++) { let i = 0, hit = ""; const x = await withTpl(() => rc(from, [], async (d) => { onOp = async (m, o) => { if (hit || i++ !== at) return; hit = `${m}.${o}`; tplOf(SMALL).value = V9; }; const a = await main(d).then((v: Any) => v, (e: Any) => `ERR ${e.message}`); onOp = null; await dueAt()(d); return a; })); if (!hit) break; pts++; if (/ERR .*แบบ voucher ที่แนบถูกแก้หลังจาก/.test(x.out)) no++; if (voids(x).includes(V9)) { big++; r4.push(`${k} #${at} ${hit} ออก ${j(voids(x))}`); } }
    console.log(`    [แก้แบบแทรก ${k}] จุด ${pts} · ปฏิเสธ ${no} · มูลค่าใหม่ออก ${big}`);
    if (pts < 4 || no < 2 || voids(calm).length !== 4 || voids(calm).some((v) => v !== 5_000)) r4.push(`${k}: จุด ${pts} ปฏิเสธ ${no} ไม่มีใครแก้ ${brief(calm)}`);
  }
  chk("RT.4", `แบบ voucher ถูกแก้แทรกทุกจุดของคำสั่งที่บอกว่าเห็นแบบไหน (การ์ด AI · PATCH · กดส่งก่อนเวลา · กดส่งทันที): มูลค่าใหม่ไม่ออกสักจุด · ไม่มีใครแก้ = ส่งครบ`, r4.length === 0, `${r4.length} ${r4.slice(0, 6).join(" ‖ ")}`);
  const g4 = async (who: Any, from: Any, x: Any = {}) => withTpl(() => rc(from, [], async () => { Object.assign(tplOf(SMALL), x); return (await MKT.getCampaign(cx(who), who, ID)).voucherMark ?? null; }));
  const m4 = [await g4(BOSS, smallRow), await g4(BOSS, smallRow, { value: 1 }), await g4(BOSS, smallRow, { name: "ใหม่" }), await g4(BOSS, blank()), await g4(promo, smallRow)].map((x) => x.out);
  const none4 = await rc(blank(SM), [], () => viaOp(BOSS, "campaigns.update", { ...TXT, expectedVoucherMark: null })), none4ok = await rc(blank(), [], () => viaOp(BOSS, "campaigns.update", { ...TXT, expectedVoucherMark: null })), name4 = await rc(held("st", SM), [], () => viaOp(BOSS, "campaigns.update", { name: "ข", ...seenBy }));
  const ai4 = [await ask(smallRow, { name: "ข", ...seenBy }), await ask(smallRow, { name: "ข", expectedVoucherMark: null })];
  chk("RT.5", "GET บอกลายนิ้วมือของแบบที่แนบ (แก้มูลค่า = เปลี่ยน · แก้ชื่อแบบ = เท่าเดิม · ไม่แนบ/ดูแบบไม่ได้ = null) · expectedVoucherMark: null กับใบที่แนบอยู่ = 409 ไม่เขียน · ไม่นับเป็นสาระการส่ง · AI ใส่เองไม่ได้", m4[0] === `ok "${OLDMARK}"` && m4[1] !== m4[0] && m4[1] !== "ok null" && m4[2] === m4[0] && m4[3] === "ok null" && m4[4] === "ok null" && /^409 .*แบบ voucher/.test(none4.out) && none4.w.length === 0 && none4ok.out.startsWith("ok") && name4.out.startsWith("ok") && name4.c.scheduledBy === "st" && ai4.every((o) => o.mode === "error"), `${j(m4)} ‖ ${none4.out} ‖ ${none4ok.out} ‖ ${name4.c.scheduledBy} ${name4.out} ‖ ${j(ai4.map((o) => o.mode))}`);

  // R-5 — กดส่งบอกสิ่งที่เห็นได้ และบอก voucher เสมอ
  const at5 = (x: Any, ms = 0) => ({ expectedUpdatedAt: new Date(x.updatedAt.getTime() + ms).toISOString() }), plain5 = blank(), sendOp5 = op("campaigns.send");
  const s5 = { ไม่ตรงร่าง: await rc(blank(SM), [], () => viaOp(BOSS, "campaigns.send", at5(plain5, -1))), ไม่ตรงก่อนเวลา: await rc(smallRow, [], () => viaOp(BOSS, "campaigns.send", at5(smallRow, -1))) }, f5r = blank(SM), t5 = { ก่อนเวลา: await rc(smallRow, [], () => viaOp(BOSS, "campaigns.send", at5(smallRow))), ทันที: await rc(f5r, [], (d) => MKT.sendCampaignV2(cx(BOSS), BOSS, ID, { deps: d, seenAt: f5r.updatedAt })) };
  const n5 = await rc(blank(), [], send()), blind5 = await rc(blank(SM), [], (d) => MKT.sendCampaignV2(cx(promo), promo, ID, { deps: d }));
  chk("RT.6", "กดส่ง: expectedUpdatedAt ไม่ตรง = 409 ไม่เขียน ไม่ส่ง · ตรง = ส่ง · คำตอบบอกชื่อแบบ + มูลค่าทั้งส่งทันทีและก่อนเวลา · ไม่แนบ = null · ดูแบบไม่ได้ = ไม่บอกชื่อ/มูลค่า · ช่องแปลกถูกปฏิเสธ · ไม่มีเครื่องมือ AI ของคำสั่งนี้", Object.values(s5).every((x) => x.out === EDITED && x.w.length === 0 && x.mails.length === 0) && t5.ก่อนเวลา.c.scheduledBy === "u" && t5.ทันที.mails.length === 4 && Object.values(t5).every((x) => x.out.includes(`"voucher":{"templateId":"${SMALL}","name":"ชื่อในฐาน","worth":"THB 50 off","worth_th":"ส่วนลด ฿50"}`)) && /"voucher":null/.test(n5.out) && blind5.out.includes(`"voucher":{"templateId":"${SMALL}","name":null,"worth":null,"worth_th":null}`) && !sendOp5.input.safeParse({ reason: "ทดสอบ", expectedUpdatedat: "x" }).success && sendOp5.input.safeParse({ reason: "ทดสอบ", ...at5(plain5), ...seenBy }).success && !sendOp5.tool && !writes.some((w) => /send/.test(w.name) && /campaign/.test(w.name) && w.name !== "campaign_test_send"), [...Object.values(s5), ...Object.values(t5), n5, blind5].map((x) => x.out).join(" ‖ "));

  // N1 — เปิดดูใบที่ถอยเพราะแบบ voucher ถูกแก้
  const view1 = await withTpl(() => rc(blank(), [], async (d) => { await plan(BOSS, SM, bump({ value: 7 }))(d); const a = await MKT.getCampaign(mctx, mOwner, ID); await MKT.updateCampaignV2(cx(BOSS), BOSS, ID, body({ name: "ใหม่" }), { sent: ["name"] }); const b = await MKT.getCampaign(mctx, mOwner, ID); return [a.status, a.note, a.note_th, "‖", b.status, b.note_th ?? null]; }));
  chk("RT.7", "ใบที่กลับเป็นร่างเพราะแบบ voucher ถูกแก้: เปิดดูเห็น note + note_th บอกเหตุนี้ (ไม่ใช่เรื่องคนตั้งเวลา) · แก้ใบแล้ว = หายไป", /^ok \["DRAFT","[^"]*voucher template was changed[^"]*","[^"]*กลับเป็นร่าง เพราะแบบ voucher ที่แนบถูกแก้[^"]*","‖","DRAFT",null\]$/.test(view1.out), view1.out);

  // R-2 — อีเมลที่ผู้ให้บริการไม่รับ = ไม่สำเร็จ · สิ่งที่ลูกค้าได้รับเท่าเดิม
  const { sendEmail } = (await import("@/lib/core/email")) as Any, wire: Any[] = [], wire2: Any[] = [], keep8 = people;
  net = (_u, i) => { wire.push(JSON.parse(i.body)); return { ok: true, json: async () => ({ id: "1" }), text: async () => "" }; };
  for (const c of ["p02", "p03", "p04", "p05"]) await sendEmail(`${c.replace("p0", "p")}@example.com`, "โปร คุณ", "บรรทัดหนึ่ง\n\nบรรทัดสอง <b>&\"</b> https://shop.example/x?a=1&b=2");
  const mail8 = { content: { email: { subject: "โปร คุณ", body: "บรรทัดหนึ่ง\n\nบรรทัดสอง <b>&\"</b> https://shop.example/x?a=1&b=2" } } }, keys8: string[] = [];
  net = (_u, i) => { wire2.push(JSON.parse(i.body)); keys8.push(i.headers["Idempotency-Key"]); return { ok: true, json: async () => ({ id: "1" }), text: async () => "" }; };
  const all8 = await rc(blank(mail8), [], () => MKT.sendCampaignV2(cx(BOSS), BOSS, ID, {}));
  people = keep8!.map((c) => (c.id === "p05" ? { ...c, email: "0812345678@phone.shark.in.th" } : c)); let asked8 = 0;
  net = (_u, i) => { asked8++; const to = String(JSON.parse(i.body).to); if (to.startsWith("p3")) return { ok: false, status: 422, text: async () => "no", json: async () => ({}) }; if (to.startsWith("p4")) throw new Error("เน็ตหลุด"); return { ok: true, json: async () => ({ id: "1" }), text: async () => "" }; };
  const bad8 = await rc(held("u", { attachVoucherTemplateId: null, scheduledAt: PAST }), [], () => MKT.sendDueCampaigns({ now: new Date() })); net = null; people = keep8;
  const flat = (a: Any[]) => j(a.map((x) => ({ ...x, to: [x.to].flat() })));
  console.log(`    [คำขอถึงผู้ให้บริการอีเมล] เดิม ${j(wire[0])}\n      ใหม่ ${j(wire2[0])}\n    ${brief(bad8)} ${j(per(bad8))}`);
  chk("RT.8", "อีเมลแคมเปญ: คำขอถึงผู้ให้บริการ (ผู้ส่ง · ผู้รับ · หัวเรื่อง · เนื้อความ และไม่มีช่องอื่น) เท่ากับทางเดิมทุกตัวอักษร · ถูกปฏิเสธ/ติดต่อไม่ได้/อีเมลสมมุติของคนที่สมัครด้วยเบอร์ = ไม่สำเร็จ พร้อมเหตุภาษาไทย และแจ้งคนตั้งเวลา", all8.r.filter((q) => q.status === "SENT").length === 4 && wire.length === 4 && flat(wire2) === flat(wire) && new Set(keys8).size === 4 && keys8.every(Boolean) && j(bad8.r.map((q) => [q.customerId, q.status]).sort()) === j([["p02", "SENT"], ["p03", "FAILED"], ["p04", "FAILED"], ["p05", "FAILED"]]) && asked8 === 3 && bad8.r.filter((q) => q.status === "FAILED").every((q) => /[ก-๙]/.test(q.error)) && told(bad8).length === 1 && /ส่งได้ 1 คน ส่งไม่สำเร็จ 3 คน/.test(told(bad8)[0]!), `${flat(wire2)} ‖ ${brief(bad8)} ${j(per(bad8))}`);

  // N3 — ข้อความบอกทางที่ทำได้จริง · มีคนได้รับไปแล้ว = ไม่ชวนสร้างใบใหม่เฉย ๆ
  const one9 = (x: Any) => [{ ...v1Recip("p02"), status: "SENT", channel: "EMAIL", variant: "A", ...x }, { ...v1Recip("p04"), sentAt: null }], broke9 = { ...mail8, content: { email: { subject: "ส", body: "ใช้ {voucher}" } }, couponCode: "GONE-1" }, NOPE9 = { definition: { groups: [{ conditions: [{ field: "nope", op: "eq", value: 1 }] }] } }, due9 = { scheduledAt: PAST, attachVoucherTemplateId: null }, died9 = { sendStartedAt: new Date(Date.now() - HOURLY), sendClaimedAt: new Date(Date.now() - HOURLY), sendClaimId: "ดับ" };
  const fresh9 = { คูปอง: await rc(held("u", { ...due9, ...broke9 }), [], dueAt(0)), กลุ่ม: await rc(held("u", { ...due9, segmentJson: NOPE9 }), [], dueAt(0)), กลุ่มอ่านไม่ออก: await rc(held("u", { ...due9, segmentJson: { tags: 1 } }), [], dueAt(0)), กดเอง: await rc(blank(broke9), [], send()) };
  const half9 = { คูปอง: await rc(held("u", { ...due9, ...died9, ...broke9 }), one9({}), dueAt(0)), กลุ่ม: await rc(held("u", { ...due9, ...died9, segmentJson: NOPE9 }), one9({}), dueAt(0)), แบบถูกแก้: await withTpl(() => rc(held("u", { ...due9, ...died9, ...SM, segmentJson: { ...markJ, voucherMark: "เก่า" } }), one9({}), dueAt(0))), ไม่รู้ผล: await rc(held("ไปแล้ว", { ...due9, ...died9 }), one9({ status: "SENDING", sentAt: null }), dueAt(0)) };
  for (const [k, x] of Object.entries({ ...fresh9, ...half9 })) console.log(`    [บอกทาง ${k}] ${told(x)[0] ?? x.out}`);
  chk("RT.9", "คูปอง/กลุ่มเสีย: ลงท้ายด้วยสร้างแคมเปญใหม่ · มีคนได้รับไปแล้ว: บอกจำนวนและให้เลือกกลุ่มที่ไม่รวมคนนั้น · ใบที่ปิดแล้วแก้ไม่ได้จึงไม่ชวนให้ส่งซ้ำเมื่อเหตุอยู่ในตัวใบ · ไม่รู้ผล = \"อาจได้รับ\"", Object.values(fresh9).every((x) => /หรือสร้างแคมเปญใหม่( ·|$)/.test(told(x)[0] ?? x.out)) && Object.values(half9).every((x) => told(x).length === 1 && /ส่งไม่ครบ/.test(told(x)[0]!) && /ถ้าสร้างแคมเปญใหม่ ให้เลือกกลุ่มที่ไม่รวม 1 คนที่ได้รับ/.test(told(x)[0]!) && !/(หรือ|— )สร้างแคมเปญใหม่/.test(told(x)[0]!)) && [half9.คูปอง, half9.กลุ่ม].every((x) => !/อีกครั้ง/.test(told(x)[0]!)) && /สั่งส่งแคมเปญนี้อีกครั้งเพื่อส่งเฉพาะคนที่เหลือ/.test(told(half9.แบบถูกแก้)[0]!) && /หรืออาจได้รับไปแล้ว/.test(told(half9.ไม่รู้ผล)[0]!), Object.values({ ...fresh9, ...half9 }).map((x) => told(x)[0] ?? x.out).join(" ‖ "));

  // N5 — แบบของร้านอื่น/ระบบอื่น · ใบที่ไม่ได้ปิดไม่แจ้งผลการส่ง
  const { describeTemplate } = (await import("@/lib/modules/voucher")) as Any, FOREIGN = "cmtplother00000000000001", tctx10 = { tenantId: "t", systemId: "sys" };
  const see10 = async (x: Any) => { const keepT = stored.voucherTemplate!; stored.voucherTemplate = [...keepT, { ...tplOf(SMALL), id: FOREIGN, name: "ของร้านอื่น", ...x }]; const got = await describeTemplate(tctx10, FOREIGN), a = await rc(blank(), [], () => viaOp(BOSS, "campaigns.update", { scheduledAt: FUT.toISOString(), attachVoucherTemplateId: FOREIGN })); stored.voucherTemplate = keepT; return [got?.name ?? null, a.out.includes("ของร้านอื่น"), a.c.segmentJson.voucherMark ?? null]; };
  const t10 = [await see10({ tenantId: "t2" }), await see10({ systemId: "sys2" }), await see10({})];
  chk("RT.10", "แบบ voucher ของร้านอื่น/ระบบสมาชิกอื่น = ไม่พบ คำตอบไม่บอกชื่อ/มูลค่า ไม่จำลายนิ้วมือ · ตัวควบคุม: ของร้านนี้ = พบ", j(t10.slice(0, 2)) === j([[null, false, null], [null, false, null]]) && t10[2]![0] === "ของร้านอื่น" && t10[2]![1] === true && typeof t10[2]![2] === "string", j(t10));
  const cut11 = await rc(blank(), [], async (d) => plan(BOSS)({ email: async (q: Any) => { await d.email(q); if (q.customerId !== "p03") return { ok: true }; await MKT.cancelCampaign(mctx, mOwner, ID); return { ok: false, error: "กล่องเต็ม" }; } }));
  chk("RT.11", "ถูกยกเลิกระหว่างส่งและคนสุดท้ายส่งไม่สำเร็จ (รอบนี้ไม่ได้ปิดใบ): แจ้งเรื่องยกเลิกเรื่องเดียว ไม่แจ้ง \"ส่งไม่สำเร็จ\" ซ้อน", cut11.c.status === "CANCELLED" && cut11.r.some((q) => q.status === "FAILED") && told(cut11).length === 1 && /ถูกยกเลิกระหว่างส่ง/.test(told(cut11)[0]!) && F3(cut11) === 0, brief(cut11));
  // ═══ RU ═══
  // R-1 — กดส่งใบที่ถึงเวลาแล้วสะดุดหลังมีคนได้รับไปแล้ว: ทางถอยคืนใบให้คนเดิม (ไม่มีรอยเริ่มส่ง) แล้วงานตามเวลาส่งต่อไม่ได้
  const half1 = async (from: Any, who: Any, edit: boolean, after: Any = all4) => { const got: string[] = []; let back = ""; const x = await withTpl(() => rc(from, [], async (d) => {
    if (edit) tplOf(SMALL).value = V9; let n = 0; const e = { email: async (q: Any) => { got.push(q.customerId); return d.email(q); } };
    onOp = async (m, o) => { if (m === "mktRecipient" && o === "updateMany" && got.length === 2 && !n++) throw new Error("ฐานสะดุด"); };
    await MKT.sendCampaignV2(cx(who), who, ID, { deps: e }).catch(() => null); onOp = null; back = j([table!.c[0].status, table!.c[0].sendStartedAt]);
    staff = after; await dueAt(HOURLY)(e); await dueAt(2 * HOURLY)(e); staff = all4; const c = structuredClone(table!.c[0]), r = table!.r.map((q) => q.status);
    await MKT.sendCampaignV2(cx(BOSS), BOSS, ID, { deps: e }); return [c.status, !!c.sentAt, c.sendClaimBy, r]; })); return { x, got, back }; };
  const dueSm = held("u", { ...SM, scheduledAt: PAST, segmentJson: markJ }), h1 = { "แบบถูกแก้ เจ้าของกดส่ง": await half1(dueSm, BOSS, true), "แบบถูกแก้ พนักงานกดส่ง": await half1({ ...dueSm, segmentJson: { ...markJ } }, { ...S1, role: "MANAGER" }, true), "คนตั้งเวลาหมดสิทธิ์": await half1(held("br", { attachVoucherTemplateId: null, scheduledAt: PAST }), BOSS, false, { u: BOSS }) };
  for (const [k, { x, back }] of Object.entries(h1)) console.log(`    [ได้รับแล้วบางคน ${k}] หลังถอย ${back} · ${brief(x)}`);
  chk("RU.1", "กดส่งใบที่ถึงเวลาแล้ว ออกไป 2 คนแล้วสะดุด จากนั้นงานตามเวลาส่งต่อไม่ได้ (แบบ voucher ถูกแก้ · คนตั้งเวลาหมดสิทธิ์): ปิดเป็นส่งไม่ครบ ไม่กลับเป็นร่าง · แจ้งครั้งเดียว บอกให้เลือกกลุ่มที่ไม่รวม 2 คน · สั่งส่งอีกครั้ง = เฉพาะคนที่เหลือ ไม่มีใครได้ซ้ำ", Object.values(h1).every(({ x, got, back }) => back === '["SCHEDULED",null]' && x.out === 'ok ["SENT",true,null,["SENT","SENT","PENDING","PENDING"]]' && told(x).length === 1 && /ส่งไม่ครบ/.test(told(x)[0]!) && /ให้เลือกกลุ่มที่ไม่รวม 2 คนที่ได้รับไปแล้ว/.test(told(x)[0]!) && !/ยังไม่ได้ส่งตามเวลา/.test(told(x)[0]!) && got.length === 4 && new Set(got).size === 4), Object.values(h1).map(({ x, got }) => `${j(got)} ${brief(x)}`).join(" ‖ "));

  // R-2 — ผู้ให้บริการขอให้ช้าลง (429) / ล่มชั่วคราว (5xx): ลองใหม่ด้วยกุญแจเดิม · ไม่รอจริง
  type Hit = { to: string; key: string }; const okNet = { ok: true, json: async () => ({ id: "1" }), text: async () => "" }, noNet = (status: number, after?: string) => ({ ok: false, status, headers: new Headers(after === undefined ? {} : { "retry-after": after }), text: async () => "ถึง p2@example.com", json: async () => ({}) });
  const wired = async (from: Any, recips: Any[], reply: (to: string, nth: number, all: number) => Any, act: (d: Any) => Promise<Any>, crowd: Any[] = people!) => { const hit: Hit[] = [], waits: number[] = [], keepP = people; people = crowd; net = (_u, i) => { const to = String([JSON.parse(i.body).to].flat()[0]); hit.push({ to, key: i.headers["Idempotency-Key"] }); return reply(to, hit.filter((h) => h.to === to).length, hit.length); }; try { const x = await rc(from, recips, () => act({ wait: async (ms: number) => { waits.push(ms); } })); return { x, hit, waits }; } finally { net = null; people = keepP; } };
  const due2 = held("u", { attachVoucherTemplateId: null, scheduledAt: PAST }), cron2 = (d: Any) => MKT.sendDueCampaigns({ now: new Date(), deps: d }), of2 = (w: { hit: Hit[] }, to: string) => w.hit.filter((h) => h.to.startsWith(to)), stat2 = (w: { x: Run }, id: string) => w.x.r.find((q) => q.customerId === id)!, ONE = (w: { hit: Hit[] }, to: string, k: number) => of2(w, to).length === k && new Set(of2(w, to).map((h) => h.key)).size === 1 && !!of2(w, to)[0]!.key;
  const only3 = (status: number, times: number, after?: string) => wired(due2, [], (to, nth) => (to.startsWith("p3") && nth <= times ? noNet(status, after) : okNet), cron2);
  const w2 = { "429 หนึ่งครั้ง": await only3(429, 1), "503 สองครั้ง": await only3(503, 2), "429 ตลอด": await only3(429, 99), "422": await only3(422, 99), "Retry-After 2": await only3(429, 1, "2"), "Retry-After 20": await only3(429, 99, "20") };
  for (const [k, w] of Object.entries(w2)) console.log(`    [${k}] ยิง p3 ${of2(w, "p3").length} ครั้ง · รอ ${j(w.waits)} · ${j(per(w.x))}`);
  const BUSY = "ผู้ให้บริการอีเมลยังไม่รับเพิ่มในตอนนี้ (ส่งถี่เกินหรือเกินโควตา)", others2 = (w: { x: Run; hit: Hit[] }) => ["p2", "p4", "p5"].every((to) => ONE(w, to, 1)) && w.x.r.filter((q) => q.status === "SENT" && q.customerId !== "p03").length === 3;
  chk("RU.2", "อีเมลเจอ 429/5xx: รอสั้น ๆ แล้วลองใหม่ด้วยกุญแจเดิม สำเร็จ = ส่งแล้ว · ไม่เกิน 2 ครั้ง (429 สามครั้ง = ไม่สำเร็จพร้อมเหตุ) · Retry-After สั้น = รอตามนั้น นาน = ไม่รอ · 4xx อื่น = ไม่ลองซ้ำ · คนอื่นคนละหนึ่งฉบับ", Object.values(w2).every(others2) && ONE(w2["429 หนึ่งครั้ง"], "p3", 2) && stat2(w2["429 หนึ่งครั้ง"], "p03").status === "SENT" && j(w2["429 หนึ่งครั้ง"].waits) === "[1000]" && ONE(w2["503 สองครั้ง"], "p3", 3) && stat2(w2["503 สองครั้ง"], "p03").status === "SENT" && j(w2["503 สองครั้ง"].waits) === "[1000,3000]" && ONE(w2["429 ตลอด"], "p3", 3) && stat2(w2["429 ตลอด"], "p03").status === "FAILED" && stat2(w2["429 ตลอด"], "p03").error === BUSY && told(w2["429 ตลอด"].x)[0]?.includes(BUSY) && ONE(w2["422"], "p3", 1) && w2["422"].waits.length === 0 && stat2(w2["422"], "p03").status === "FAILED" && j(w2["Retry-After 2"].waits) === "[2000]" && stat2(w2["Retry-After 2"], "p03").status === "SENT" && ONE(w2["Retry-After 20"], "p3", 1) && w2["Retry-After 20"].waits.length === 0 && stat2(w2["Retry-After 20"], "p03").error === BUSY, Object.entries(w2).map(([k, w]) => `${k} ${j(w.waits)} ${j(w.hit)} ${j(per(w.x))}`).join(" ‖ "));
  // งบรวมของรอบ: งานตามเวลาหนึ่งรอบ (สี่ใบ) รอรวมไม่เกินเพดาน แล้วที่เหลือยิงคนละครั้งเดียว · กดส่งใหม่ = งบใหม่
  const IDS2 = ["b", "c", "d"].map((k) => `cmqcmember0000000000${k}002`), long2 = await wired(due2, [], () => noNet(429, "5"), (d) => { for (const [i, id] of IDS2.entries()) { table!.c.push({ ...structuredClone(due2), id }); for (const c of ["p02", "p03", "p04", "p05"]) table!.r.push(v1Recip(c, { id: `r${i}-${c}`, campaignId: id, sentAt: null })); } return cron2(d); });
  const sum2 = long2.waits.reduce((a, b) => a + b, 0), burst2 = await wired(due2, [], () => noNet(429), cron2);
  console.log(`    [งบรอ] สี่ใบ รอรวม ${sum2} มิลลิวินาที ยิง ${long2.hit.length} · ใบเดียว รอ ${j(burst2.waits)}`);
  chk("RU.3", "งบรอรวมต่อรอบงานตามเวลา (รวมทุกใบ) ไม่เกิน 45 วินาที: หมดงบ = ยิงคนละครั้งเดียว ไม่สำเร็จพร้อมเหตุ ใบปิดครบทุกใบ", sum2 > 0 && sum2 <= 45_000 && long2.hit.length === 16 + long2.waits.length && long2.x.r.length === 16 && long2.x.r.every((q) => q.status === "FAILED" && q.error === BUSY) && long2.x.w.filter((q) => q.m === "mktCampaign" && q.data.status === "SENT").length === 4 && burst2.hit.length === 12, `${sum2} ${long2.hit.length} ${long2.x.r.length} ${burst2.hit.length} ${brief(long2.x)}`);
  // N5 — บันทึกเหตุรู้ร้านและแคมเปญ ไม่มีที่อยู่ลูกค้า
  const log5 = (w: { x: Run }) => w.x.w.filter((q) => q.m === "opsEvent" && q.data.source === "campaign-email").map((q) => q.data), l5 = [log5(w2["422"]), log5(w2["429 ตลอด"]), log5(w2["429 หนึ่งครั้ง"])];
  chk("RU.4", "อีเมลแคมเปญถูกปฏิเสธ: บันทึกระดับ WARN หนึ่งรายการต่อรอบ มีรหัสร้าน รหัสแคมเปญ และรหัสเหตุ · ไม่มีที่อยู่ลูกค้าในบันทึกใด · ลองใหม่แล้วสำเร็จ = ไม่บันทึก", l5[0]!.length === 1 && l5[1]!.length === 1 && l5[2]!.length === 0 && l5.flat().every((q) => q.level === "WARN" && q.tenantId === "t" && q.detail.includes(`campaignId=${ID}`)) && l5[0]![0].detail.includes("PROVIDER_422=1") && l5[1]![0].detail.includes("PROVIDER_429=1") && !Object.values(w2).some((w) => /@/.test(j(w.x.w.filter((q) => q.m === "opsEvent")))), j(l5));

  // R-3 — กุญแจกันส่งซ้ำ: ผูกแถวผู้รับ + เนื้อความ
  const twin = people!.map((c) => (c.id === "p05" ? { ...c, email: "p4@example.com" } : c));
  const again3 = await wired(due2, [], (to, nth) => (to.startsWith("p3") && nth === 1 ? noNet(422) : okNet), async (d) => { await cron2(d); return MKT.sendCampaignV2(cx(BOSS), BOSS, ID, { deps: d }); }), k3 = of2(again3, "p3").map((h) => h.key);
  const pend3 = (n: string) => ["p02", "p03", "p04", "p05"].map((c) => v1Recip(c, { id: `${n}-${c}`, sentAt: null })), sheetA = await wired(due2, pend3("ใบหนึ่ง"), () => okNet, cron2), sheetB = await wired(due2, pend3("ใบสอง"), () => okNet, cron2), same3 = await wired(due2, [], () => okNet, cron2, twin), keysOf = (w: { hit: Hit[] }) => w.hit.map((h) => h.key);
  chk("RU.5", "กุญแจกันส่งซ้ำของอีเมล: คนเดิมใบเดิมส่งซ้ำ = กุญแจเดิม · คนละใบ (เนื้อความและคนเดียวกัน) = คนละกุญแจ · คนละคนในใบเดียวที่ใช้อีเมลเดียวกัน = คนละกุญแจ ได้คนละฉบับ", k3.length === 2 && !!k3[0] && k3[0] === k3[1] && stat2(again3, "p03").status === "SENT" && sheetA.hit.length === 4 && new Set([...keysOf(sheetA), ...keysOf(sheetB)]).size === 8 && of2(same3, "p4").length === 2 && new Set(keysOf(same3)).size === 4, j([k3, keysOf(sheetA), keysOf(sheetB), same3.hit]));

  // N3 — ทดสอบส่งตอบตามจริง · เนื้ออีเมลเท่าเดิม
  const test3 = async (email: string, reply: () => Any) => { const sentTo: Any[] = []; stored.user = [{ id: "u", email }]; stored.mktCampaign = [blank({ content: { email: { subject: "โปร {ชื่อ}", body: "โค้ด {voucher}\n<b>" } } })]; net = (_u, i) => { sentTo.push(JSON.parse(i.body)); return reply(); }; const a = await viaOp(BOSS, "campaigns.testSend", {}).catch((e: Any) => ({ err: String(e.message) })); net = null; delete stored.user; stored.mktCampaign = []; return { a: a as Any, sentTo }; };
  const wasTo: Any[] = []; net = (_u, i) => { wasTo.push(JSON.parse(i.body)); return okNet; }; await sendEmail("boss@example.com", "โปร สมชาย", "โค้ด V-TEST01\n<b>"); net = null;
  const t3 = { รับ: await test3("boss@example.com", () => okNet), ปฏิเสธ: await test3("boss@example.com", () => noNet(422)), ถี่เกิน: await test3("boss@example.com", () => noNet(429)), เน็ตหลุด: await test3("boss@example.com", () => { throw new Error("เน็ตหลุด"); }), เบอร์โทร: await test3("0812345678@phone.shark.in.th", () => okNet) };
  for (const [k, x] of Object.entries(t3)) console.log(`    [ทดสอบส่ง ${k}] ${j(x.a)}`);
  chk("RU.6", "ทดสอบส่งแคมเปญ: ผู้ให้บริการรับ = sent: true · ปฏิเสธ/ส่งถี่เกิน/ติดต่อไม่ได้/บัญชีไม่มีอีเมลจริง = sent: false พร้อม note + note_th บอกเหตุ ยิงไม่เกินครั้งเดียว · ตัวอย่างข้อความยังตอบ · คำขอถึงผู้ให้บริการเท่าเดิมทุกช่อง", t3.รับ.a.sent === true && t3.รับ.a.note_th === null && flat(t3.รับ.sentTo) === flat(wasTo) && [t3.ปฏิเสธ, t3.ถี่เกิน, t3.เน็ตหลุด, t3.เบอร์โทร].every((x) => x.a.sent === false && /[ก-๙]/.test(x.a.note ?? "") && x.a.note_th === x.a.note && x.a.preview?.body === "โค้ด V-TEST01\n<b>") && t3.ปฏิเสธ.a.note.includes("422") && t3.ถี่เกิน.a.note.includes(BUSY) && [t3.ปฏิเสธ, t3.ถี่เกิน, t3.เน็ตหลุด].every((x) => x.sentTo.length === 1) && t3.เบอร์โทร.sentTo.length === 0, j(t3));

  // N6 — คนแก้คำขอบนการ์ดให้แนบแบบอื่น: ตัวเทียบของแบบเดิมต้องไม่ติดไป
  const recard = async (attachVoucherTemplateId: string | null, who: Any = BOSS) => rc(smallRow, [], () => conf(who, { ...cardV.payload, input: { ...cardV.payload.input, attachVoucherTemplateId } })), n6 = { แบบอื่น: await recard(BIG), เอาออก: await recard(null), แบบเดิม: await recard(SMALL) };
  chk("RU.7", "การ์ด AI แสดงแบบหนึ่ง คนแก้คำขอให้แนบแบบอื่น/ไม่แนบ แล้วกดยืนยัน = บันทึกตามที่คนเลือก ไม่ถูกปฏิเสธด้วยลายนิ้วมือของแบบเดิม · เลือกแบบเดิม = สำเร็จ", Object.values(n6).every((x) => /เรียบร้อย/.test(x.out) && x.c.scheduledBy === "u") && n6.แบบอื่น.c.attachVoucherTemplateId === BIG && n6.แบบอื่น.c.segmentJson.voucherMark !== OLDMARK && !n6.เอาออก.c.attachVoucherTemplateId && n6.แบบเดิม.c.segmentJson.voucherMark === OLDMARK, Object.values(n6).map((x) => `${x.out} ${j(x.c.segmentJson)}`).join(" ‖ "));
  // N7 — รอบส่งขยับช่องจองได้หลายครั้งตอนเริ่ม: ยกเลิกครั้งเดียวต้องพอ
  const c7 = await cancelWith(held("u", { attachVoucherTemplateId: null }), [], (c, k) => { if (k <= 5) c.sendClaimId = `รอบ ${k}`; });
  chk("RU.8", "ยกเลิกชนรอบส่งที่ขยับช่องจองติดกัน 5 ครั้ง: กดครั้งเดียวสำเร็จ", c7.c.status === "CANCELLED" && c7.out.startsWith("ok"), `${c7.c.status} ${c7.out}`);
  staff = null; people = were; delete stored.voucherTemplate;
}
// ── ข้อ 3 + 5: กลุ่มที่อ่านไม่ออก/ใช้ไม่ได้ ──
const NOPE = { groups: [{ conditions: [{ field: "nope", op: "eq", value: 1 }] }] };
const ODD: [string, Any][] = [["tags", { tags: ["VIP"], memberSystemId: "sys" }], ["birthdayMonth", { birthdayMonth: 5 }], ["minSpent", { minSpent: 5000 }], ["null", null], ["array", [1]], ["string", "x"], ["กลุ่มไม่มีเงื่อนไข", { segmentId: "x", name: "VIP", definition: null }], ["ระดับ+tags", { tier: "GOLD", tags: ["a"] }], ["definition:false", { definition: false }], ["definition:{}", { definition: {} }], ["definition+คีย์แปลก", { definition: { groups: [] }, tags: ["VIP"] }], ["definition.tags", { definition: { groups: [], tags: ["VIP"] } }], ["tier ไม่ใช่ข้อความ", { tier: 5 }], ["ยอดไม่ใช่ตัวเลข", { minSpentSatang: "abc" }]];
const EVERY: [string, Any][] = [["{}", {}], ["memberSystemId", { memberSystemId: "sys" }], ["groups ว่าง", { definition: { groups: [] } }], ["groups ว่าง+เจ้าของ", { memberSystemId: "sys", definition: { groups: [] } }], ["กลุ่มทุกคน", { segmentId: "x", name: "ทุกคน", definition: { groups: [] } }]];
const UNREAD = "อ่านกลุ่มเป้าหมายไม่ออก — ต้องตั้งกลุ่มใหม่ก่อนส่ง", oddBad: string[] = [];
let oddCard: Card | null = null;
const cardOf = async (c: Any, args: Any = { name: "ใหม่" }, s: Any = {}, who: Any = WHO) => { stored.mktCampaign = [c]; stored.memberSegment = [seg(s)]; const o = await mt.runMemberTool(who, "campaign_update", { campaignId: ID, ...args }); stored.mktCampaign = []; return (o.mode === "propose" ? { ok: true, full: o.summary, pub: o.publicHead, payload: o.payload } : { ok: false, full: `ERR ${j(o)}`, pub: "", payload: null }) as Card; };
const previewOf = async (c: Any) => { stored.mktCampaign = [c]; const x = await MKT.previewCampaign(mctx, mOwner, ID).then((v: Any) => `ok ${v.audience}`, (e: Any) => e.message); stored.mktCampaign = []; return x; };
for (const [k, s] of ODD) {
  const c = dueRow({ segmentJson: s }), sent = await rc(c, [], cron()), hand = await rc({ ...c, status: "DRAFT", scheduledAt: null }, [], send()), p = await patch({ ...c, scheduledAt: FUTURE }, { name: "ใหม่" }), fix = await patch({ ...c, scheduledAt: FUTURE }, { definition: DEF(3) }), cd = await cardOf({ ...c, scheduledAt: FUTURE }), pv = await previewOf(c);
  oddCard ??= cd;
  const no = [sent.r.length || sent.mails.length ? "งานตามเวลาส่ง" : "", sent.c.status !== "DRAFT" || told(sent).length !== 1 || opsOf(sent).length !== 1 ? `ไม่ถอยเป็นร่าง/ไม่แจ้ง (${sent.c.status})` : "", hand.mails.length || hand.out.startsWith("ok") ? `กดส่งแล้วออก ${hand.mails.length}` : "", p.out === "ok" || !/ส่งกลุ่ม/.test(p.out) ? `PATCH {name} ${p.out}` : "", fix.out !== "ok" ? `PATCH กลุ่มใหม่ ${fix.out}` : "", !cd.full.includes(`กลุ่มเป้าหมาย: ${UNREAD}`) || /ทุกคน/.test(cd.full) ? "การ์ดไม่บอก" : "", !pv.includes("อ่านกลุ่มเป้าหมายไม่ออก") ? `พรีวิว ${pv}` : ""].filter(Boolean);
  if (no.length) oddBad.push(`${k}: ${no.join(", ")}`);
}
for (const [k, s] of EVERY) { const pv = await previewOf(dueRow({ segmentJson: s })); if (pv !== "ok 6") oddBad.push(`${k} ควรเป็นทุกคน: ${pv}`); }
console.log(`    [การ์ดกลุ่มที่อ่านไม่ออก]\n      ${short0(oddCard!)}`);
chk("RC.10", `เงื่อนไขกลุ่มที่อ่านไม่ออก (${ODD.length} รูป): งานตามเวลาไม่ส่ง ถอยเป็นร่าง+แจ้ง · กดส่งไม่ออก · การ์ด/พรีวิวบอกว่าอ่านไม่ออก · PATCH ที่ไม่ส่งกลุ่ม = ปฏิเสธบอกให้ส่งกลุ่ม · รูปที่หมายถึงทุกคนจริง (${EVERY.length}) ยังเป็นทุกคน`, oddBad.length === 0, oddBad.join(" ‖ "));
const rest5 = async (op: string, input: Any) => { stored.mktCampaign = [mailRow()]; stored.memberSegment = [seg()]; dbLog = []; const x = await runOp(MEMBER_OPS.find((o: Any) => o.id === op), API, { input, params: { id: ID }, requestId: "r" }).then(() => ({ status: 200 }), (e: Any) => errOf(e)); const n = dbLog!.filter((q) => q.m === "mktCampaign").length; dbLog = null; stored.mktCampaign = []; return { ...x, n }; };
const NEW = { name: "ก", channels: ["LINE"], content: { line: "x" } }, STATUS_BAD = { groups: [{ conditions: [{ field: "status", op: "gte", value: 1 }] }] };
const f5 = [await rest5("campaigns.create", { ...NEW, definition: NOPE }), await rest5("campaigns.update", { definition: NOPE }), await rest5("campaigns.update", { definition: STATUS_BAD }), await rest5("campaigns.update", { definition: { tags: ["VIP"] } }), await rest5("campaigns.update", { definition: { groups: [], tags: ["VIP"] } })];
const direct = await (async () => { stored.mktCampaign = [mailRow()]; dbLog = []; const o = await MKT.updateCampaignV2(mctx, mOwner, ID, { ...NEW, definition: NOPE }).then(() => "ok", (e: Any) => e.message); const n = dbLog!.length; dbLog = null; stored.mktCampaign = []; return `${n} ${o}`; })();
const segBad = await (async () => { stored.mktCampaign = [mailRow()]; stored.memberSegment = [seg({ definition: { tags: ["VIP"] } })]; dbLog = []; const o = await MKT.updateCampaignV2(mctx, mOwner, ID, { ...NEW, segmentId: ID }).then(() => "ok", (e: Any) => e.message); const n = dbLog!.length; dbLog = null; stored.mktCampaign = []; return `${n} ${o}`; })();
const brokenDue = await rc(dueRow({ segmentJson: { definition: NOPE } }), [], cron());
console.log(`    ${j(f5)}\n    ${direct}\n    [กลุ่มที่บันทึกไว้นิยามเสีย] ${segBad}\n    ${brief(brokenDue)}`);
chk("RC.11", "definition ที่ใช้ไม่ได้ (สร้าง/แก้ · REST และบริการตรง · กลุ่มที่บันทึกไว้ซึ่งนิยามเสีย): 422 บอกช่องที่ใช้ไม่ได้ ไม่เขียน · ใบเก่าที่ถือไว้: งานตามเวลาถอยเป็นร่าง+แจ้ง", f5.every((x: Any) => x.status === 422 && x.n === 0 && x.details?.[0]?.path === "definition") && f5[0]!.message_th.includes("nope") && direct.startsWith("0 ") && direct.includes("nope") && segBad.startsWith("0 ") && !segBad.endsWith("ok") && brokenDue.c.status === "DRAFT" && brokenDue.c.scheduledAt === null && told(brokenDue).length === 1 && opsOf(brokenDue).length === 1, `${j(f5)} ‖ ${direct} ‖ ${segBad} ‖ ${brief(brokenDue)}`);

// ── ข้อ 4 + 6: การ์ด ──
people = crew;
const T_CH = "⚠ กลุ่มเป้าหมายเปลี่ยน", pick = (v: string) => ({ groups: [{ conditions: [{ field: "memberCode", op: "in", value: v.split(",") }] }] });
const seven = auRow({ segmentJson: { definition: DEF(5) } });
const f4 = { เท่าทุกคน: await cardOf(seven, { definition: DEF(0) }), คนละกลุ่มเท่ากัน: await cardOf(seven, { definition: pick("M0,M1,M2,M3,M4,M5,M6") }), เล็กลงแต่คนละคน: await cardOf(seven, { definition: pick("M0,M1") }), เดิมอ่านไม่ออก: await cardOf(auRow({ segmentJson: { tags: ["VIP"] } }), { definition: DEF(3) }), เงื่อนไขเดิม: await cardOf(seven, { definition: DEF(5) }), กว้างขึ้น: await cardOf(seven, { definition: DEF(2) }) };
const newAll = await (async () => { const o = await mt.runMemberTool(WHO, "campaign_draft_message", { ...NEW, definition: DEF(0) }); return { ok: true, full: o.summary ?? j(o), pub: o.publicHead ?? "", payload: null } as Card; })();
broken.add("mktCampaign.findFirst"); const noCard = (e: Any): Card => ({ ok: false, full: `โยน ${e.message}`, pub: "", payload: null }), blind = [await cardOf(seven).catch(noCard), await cardOf(seven, { definition: DEF(3) }).catch(noCard)]; broken.clear();
for (const [k, c] of Object.entries({ ...f4, สร้างเท่าทุกคน: newAll, อ่านใบเดิมไม่ได้: blind[0]!, อ่านใบเดิมไม่ได้เปลี่ยนกลุ่ม: blind[1]! })) console.log(`    [การ์ด ${k}]\n      ${short0(c)}`);
const hasW = (c: Card, t: string) => warns(c).some((w) => w.startsWith(t));
chk("RC.12", "คำเตือนกลุ่ม: จำนวน = ทุกคนแม้เงื่อนไขไม่ว่าง (สร้าง/แก้) · คนละกลุ่มขนาดเท่ากัน/เล็กลงแต่มีคนใหม่/กลุ่มเดิมอ่านไม่ออก = เปลี่ยน · เงื่อนไขเดิม = ไม่เตือน", [f4.เท่าทุกคน, newAll].every((c) => hasW(c, T_ALL)) && [f4.คนละกลุ่มเท่ากัน, f4.เล็กลงแต่คนละคน, f4.เดิมอ่านไม่ออก].every((c) => hasW(c, T_CH)) && warns(f4.เงื่อนไขเดิม).length === 1 && hasW(f4.กว้างขึ้น, "⚠ กลุ่มเป้าหมายกว้างขึ้น จาก 7 เป็น 10 คน"), [...Object.values(f4), newAll].map((c) => `${aud(c)} ${j(warns(c))}`).join(" ‖ "));
chk("RC.13", "อ่านแคมเปญเดิมไม่ได้: \"ไม่ทราบกลุ่มเป้าหมาย\" ไม่ใช่ \"สมาชิกทุกคน (คงเดิม)\"", blind.every((c) => c.ok && hasW(c, blind.indexOf(c) === 0 ? "⚠ ไม่ทราบกลุ่มเป้าหมาย" : T_CH) && !/ทุกคน/.test(c.full)) && aud(blind[0]!) === "กลุ่มเป้าหมาย: ไม่ทราบกลุ่มเป้าหมาย — เปิดดูก่อนอนุมัติ", blind.map((c) => c.full).join(" ‖ "));
const segCard = await cardOf(seven, { segmentId: ID }), segNew = await (async () => { stored.memberSegment = [seg()]; return (await mt.runMemberTool(WHO, "campaign_draft_message", { ...NEW, segmentId: ID })).payload; })();
const confirm = async (payload: Any, op: string, s: Any) => { stored.mktCampaign = [seven]; stored.memberSegment = [seg(s)]; dbLog = []; const o = await mt.dispatchMemberKind({ ...WHO, role: "OWNER", userId: "u", proposalId: "p" }, `member.${op}`, payload).then(() => "ok", (e: Any) => e.message); const n = dbLog!.filter((x) => x.m === "mktCampaign").length; dbLog = null; stored.mktCampaign = []; return `${n} ${o}`; };
const f4d = [await confirm(segCard.payload, "campaigns.update", {}), await confirm(segCard.payload, "campaigns.update", { definition: DEF(1) }), await confirm(segNew, "campaigns.create", { definition: DEF(1) }), await confirm(segNew, "campaigns.create", { name: "เปลี่ยนชื่อ" }), await confirm({ ...segCard.payload, audienceSeen: undefined }, "campaigns.update", { definition: DEF(1) })];
console.log(`    ${j(f4d)}`);
chk("RC.14", "กลุ่มที่บันทึกไว้ถูกแก้ระหว่างออกการ์ดกับกดยืนยัน = ปฏิเสธให้เสนอใหม่ ไม่เขียน · ไม่ถูกแก้/แค่เปลี่ยนชื่อ/ใบเก่าที่ไม่มีลายนิ้วมือ = ผ่าน", f4d[0] === "1 ok" && [f4d[1], f4d[2]].every((x) => x!.startsWith("0 ") && x!.includes("กลุ่มถูกแก้หลังจากเสนอ")) && f4d[3] === "1 ok" && f4d[4] === "1 ok", j(f4d));
const BR = { ...WHO, unitAccess: ["A"] }, scoped = [await cardOf(seven, { definition: DEF(2) }, {}, BR), await cardOf(seven, { name: "x" }, {}, BR), await cardOf(seven, { segmentId: null }, {}, BR), await cardOf(seven, { definition: DEF(9) }, {}, BR)];
console.log(`    [คนจำกัดสาขา]\n      ${scoped.map((c) => `${aud(c)} ${j(warns(c))}`).join("\n      ")}\n    [publicHead] ${f4.กว้างขึ้น.pub}`);
chk("RC.15", "จำนวนคน: บรรทัดที่คืน AI ภายนอกไม่มีตัวเลขคน (ยังบอกว่ากว้างขึ้น/ทุกคน) · คนจำกัดสาขาเห็นเป็นคำ · คนไม่ถูกจำกัดเห็นตัวเลขเดิม", [...Object.values(f4), newAll, ...scoped].every((c) => !/\d[\d,]* (?:เป็น|คน)|\d คน/.test(c.pub)) && f4.กว้างขึ้น.pub.includes("⚠ กลุ่มเป้าหมายกว้างขึ้น") && f4.เท่าทุกคน.pub.includes(T_ALL) && scoped.every((c) => c.ok && !/\d คน/.test(c.full)) && hasW(scoped[0]!, "⚠ กลุ่มเป้าหมายกว้างขึ้น") && aud(scoped[0]!).endsWith("(กว้างขึ้น)") && aud(scoped[1]!).endsWith("(คงเดิม)") && hasW(scoped[2]!, T_ALL) && aud(scoped[3]!).endsWith("(แคบลง)") && aud(f4.กว้างขึ้น).includes("10 คน (เดิม 7 คน)"), `${[...Object.values(f4), newAll].map((c) => c.pub).join(" ‖ ")} ‖ ${scoped.map((c) => c.full).join(" ‖ ")}`);

// ── ข้อ 7: อ่านใบบอกกลุ่มที่จะใช้ส่งจริง ──
const seen7 = async (s: Any, x: Any = {}) => { stored.mktCampaign = [auRow({ segmentJson: s, ...x })]; const d = (await runOp(MEMBER_OPS.find((o: Any) => o.id === "campaigns.get"), API, { input: {}, params: { id: ID }, requestId: "r" })).data; stored.mktCampaign = []; return d?.audience; };
const f7 = [await seen7({ definition: { groups: [] } }), await seen7({ definition: DEF(5) }), await seen7({ segmentId: "s", name: "ประจำ", definition: DEF(9) }, { segmentId: "s" }), await seen7({ tier: "GOLD", minSpentSatang: 300_000, memberSystemId: "sys" }), await seen7({ tags: ["VIP"] }), await seen7({ definition: NOPE }), await seen7({ memberSystemId: "sys" })];
console.log(`    ${f7.map(j).join("\n    ")}`);
chk("RC.16", "GET /campaigns/{id}: audience บอกชนิด เงื่อนไขที่แช่แข็งไว้ และประโยคไทย · อ่านไม่ออก/ใช้ไม่ได้ = unreadable ไม่ล้ม", j(f7.map((x) => x?.kind)) === j(["everyone", "definition", "segment", "legacy", "unreadable", "unreadable", "everyone"]) && j(f7[1]?.definition) === j(DEF(5)) && j(f7[2]?.definition) === j(DEF(9)) && f7[1]?.summary_th === "จำนวนครั้ง 12 เดือน ตั้งแต่ 5 ครั้ง" && f7[2]?.summary_th.includes("ประจำ") && f7[3]?.summary_th === "ระดับ GOLD · ยอดซื้อขั้นต่ำ 3,000 บาท" && f7[4]?.summary_th.includes("อ่านกลุ่มเป้าหมายไม่ออก") && f7[0]?.summary_th === "สมาชิกทุกคน" && !j(f7).includes(" คน\""), j(f7));

people = null; stored.mktCampaign = []; stored.memberSegment = [];

// ═══ OM — ข้อความถึงลูกค้าของเครื่องมืออื่น ═══
const nBody = `${"ข".repeat(700)} https://evil.co/n`;
const OM: [string, Card, (string | RegExp)[]][] = [
  ["แม่แบบแจ้งเตือน", await card("notification_template_set", { key: "POINTS_EXPIRING", channels: { EMAIL: { subject: "ก", body: nBody }, SMS: { body: "bad.asia/s" } } }), [`เนื้อหาอีเมล: ${nBody}`, "ลิงก์ในอีเมล: evil.co/n", "ลิงก์ใน SMS: bad.asia/s"]],
  ["เปิดแม่แบบโดยไม่ส่งข้อความ", await card("notification_template_set", { key: "WELCOME", enabled: true }), [/^ข้อความ LINE.*: สวัสดีคุณ\{ชื่อ\}/, /^เนื้อหาอีเมล.*: สวัสดีคุณ\{ชื่อ\}/]],
  ["ทดสอบส่งแจ้งเตือน", await card("notification_test_send", { key: "WELCOME", channel: "EMAIL" }), [/^เนื้อหาอีเมล.*: สวัสดีคุณ\{ชื่อ\}/]],
  ["ข้อความชวนเพื่อน", await card("referral_program_set", { shareText: `${"ค".repeat(420)} evil.co/r {link}` }), [new RegExp(`: ${"ค".repeat(420)} evil\\.co/r \\{link\\}$`), /^ลิงก์ใน.*: evil\.co\/r$/]],
  ["ตั้งต้นตอบรีวิว", await card("review_settings_set", { replyTemplate: `${"ง".repeat(700)} evil.co/v` }), [new RegExp(`: ${"ง".repeat(700)} evil\\.co/v$`), /^ลิงก์ใน.*: evil\.co\/v$/]],
  ["ตอบรีวิว", await card("review_reply", { reviewId: ID, body: "ขอบคุณ evil.co/w" }), ["ข้อความ: ขอบคุณ evil.co/w", "ลิงก์ในข้อความ: evil.co/w"]],
  ["รายละเอียดของรางวัล", await card("member_reward_update", { rewardId: ID, description: "ดู evil.co/d" }), [/^ลิงก์ใน.*: evil\.co\/d$/]],
  ["ชื่อสมาชิกเป็นลิงก์", await card("member_register", { firstName: "evil.co", phone: "0812345678", source: "API" }), [/^คำเตือน: ชื่อนี้มีรูปเป็นลิงก์ \(evil\.co\/\)/]],
  ["ชื่อระดับเป็นลิงก์", await card("member_tier_update", { tierId: ID, name: "evil.co/t" }), [/^คำเตือน: ชื่อนี้มีรูปเป็นลิงก์ \(evil\.co\/t\)/]],
];
stored.memberTierDef = [{ name: "Gold" }, { name: "evil.co/tier" }];
OM.push(["ข้อความใช้ {ระดับ} ที่มีชื่อเป็นลิงก์", await card("campaign_update", { campaignId: ID, content: { line: "ระดับ {ระดับ}" } }), [/^คำเตือน: ชื่อระดับ.*evil\.co\/tier/]]);
stored.memberTierDef = [];
const omBad = OM.flatMap(([k, c, want]) => { const miss = want.filter((w) => !rows(c).some((l) => (typeof w === "string" ? l === w : w.test(l)))); return miss.length || /ตัดไว้|ข้อมูลไฟล์/.test(c.full) ? [`${k}: ขาด ${miss.map((x) => String(x).slice(-60)).join(" , ")} ← ${short(c).slice(0, 400)}`] : []; });
console.log(OM.map(([k, c]) => `    [${k}]\n      ${short(c)}`).join("\n"));
chk("OM.1", `ข้อความถึงลูกค้าของเครื่องมืออื่น (${OM.length} แบบ): เต็ม ไม่ตัด + บรรทัดลิงก์ · ชื่อที่ถูกแทนลงข้อความแล้วเป็นลิงก์ = เตือน`, omBad.length === 0, omBad.join(" ‖ "));

// ═══ SR ═══
const { recordedConsentSource } = (await import("@/lib/modules/member/api/actor")) as Any;
const { validateOpInput, runOpAsActor } = (await import("@/lib/api/run")) as Any;
const { mapError } = (await import("@/lib/api/respond")) as Any;
const setOp = MEMBER_OPS.find((o: Any) => o.id === "consents.set"), createOp = MEMBER_OPS.find((o: Any) => o.id === "members.create");
const key: Any = { kind: "apikey", module: "member", tenantId: "t", systemId: "sys", scopes: ["member.customer.create", "member.customer.update"], membership: { role: "MANAGER", unitAccess: ["*"], permissions: {} }, can: () => true };
const user = { ...key, kind: "user", userId: "u", membership: { role: "OWNER", unitAccess: ["*"], permissions: {} } }, app = { ...user, via: "app" };
chk("SR.1", "consents.set: ไม่ส่ง source ได้ · ค่านอกรายการ = 422 เหมือนเดิม", validateOpInput(setOp, { channel: "SMS", granted: true }).ok && !validateOpInput(setOp, { channel: "SMS", granted: true, source: "MADE_UP" }).ok && !mt.memberToolInfos().find((t: Any) => t.name === "member_consent_set").parameters.required.includes("source"));
chk("SR.2", "ภายนอก: ไม่ส่ง/ค่าในรายการ = API · ค่านอกรายการไม่ถูกเปลี่ยนเป็น API · คนในแอป = ค่าที่ส่ง", [undefined, "STAFF", " staff ", "API"].every((v) => recordedConsentSource(key, v) === "API" && recordedConsentSource(user, v) === "API") && ["MADE_UP", ""].every((v) => recordedConsentSource(key, v) === v) && recordedConsentSource(app, "STAFF") === "STAFF" && recordedConsentSource(app, undefined) === undefined);
const status = async (op: Any, actor: Any, input: Any) => { try { await runOpAsActor(op, actor, { input, params: { id: ID }, requestId: "r" }); return "ok"; } catch (e) { const m = mapError(e); return `${m.status} ${m.message_th}`; } };
const made = { firstName: "ก", phone: "0812345678", source: "API", consents: [{ channel: "LINE", granted: true, source: "MADE_UP" }] };
const st = [await status(createOp, key, made), await status(createOp, user, made), await status(setOp, app, { channel: "SMS", granted: true })];
chk("SR.3", "members.create อ้างที่มานอกรายการ (คีย์ · ใบเสนอที่คนยืนยัน) = 422 บอกว่าที่มาไม่อยู่ในรายการ · คนในแอปไม่ส่งที่มาตอนบันทึกรายช่อง = 422 เหมือนเดิม (ไม่มีค่าปริยายให้เดา)", st.every((x) => x.startsWith("422 ") && x.includes("ที่มาของความยินยอม")) && st[2]!.includes("ระบุ"), JSON.stringify(st));

const early = await Promise.all([{ source: "MADE_UP" }, { source: "" }].map((x) => card("member_register", { firstName: "ก", phone: "0812345678", source: "API", consents: [{ channel: "LINE", granted: true, ...x }] })));
const okSrc = await Promise.all([{}, { source: " staff " }, { source: "API" }].map((x) => card("member_register", { firstName: "ก", phone: "0812345678", source: "API", consents: [{ channel: "LINE", granted: true, ...x }] })));
chk("SR.4", "member_register: ที่มานอกรายการถูกปฏิเสธตั้งแต่ตอนเสนอ (ไม่มีใบให้กดแล้วล้ม) · ไม่ส่ง/ค่าในรายการยังเสนอได้", early.every((c) => !c.ok && c.full.includes("ที่มาของความยินยอม")) && okSrc.every((c) => c.ok), JSON.stringify([early, okSrc].map((a) => a.map((c) => c.full.slice(0, 200)))));
const evil = [await card("member_register", { firstName: "ก", phone: "0812345678", source: "API", consents: [{ channel: "LINE", granted: true, source: "EVIL ที่มา" }] }), await card("member_register", { firstName: "ก", phone: "0812345678", source: "API", marketingConsent: true, consents: [{ channel: "EVIL ช่อง", granted: true }, { channel: "LINE", granted: false, source: "STAFF" }] })];
chk("SR.5", "ที่มาที่แต่งเอง: ปฏิเสธโดยไม่ทวนค่า · ช่องทางที่แต่งเองไม่ขึ้นบรรทัดหัว และที่มาที่อ้างไม่ขึ้นการ์ด", !evil[0]!.ok && !evil[0]!.full.includes("EVIL") && evil[1]!.ok && !`${rows(evil[1]!)[0]}${evil[1]!.pub}`.includes("EVIL") && /ยกเว้น ไลน์/.test(rows(evil[1]!)[0]!.slice(0, 200)) && rows(evil[1]!)[0]!.includes("ที่มาของความยินยอม: ผ่านระบบภายนอก") && !evil[1]!.full.includes("พนักงานบันทึก"), JSON.stringify(evil.map((c) => c.full)));

// ═══ PN — ใครออก PIN ใหม่ให้บัตรไหนได้ (ตัวตัดสินล้วน ๆ บนฐานปลอม · ทางเข้าจริงทุกทางอยู่ใน qc-member-m5b 10.16 10.20–10.28) ═══
const { mayReissuePin } = (await import("@/lib/modules/giftcard")) as Any;
/** สมาชิกทุกคนนับเป็นคนของสาขา ก (สาขาหลัก/เคยซื้อ) — ค่าที่ห้ามมีผล · บิล: ขายที่ ก / ขายที่ ข / ของร้านอื่น */
const BILLS: Record<string, Any> = { billA: { unitId: "A", tenantId: "t" }, billB: { unitId: "B", tenantId: "t" }, alien: { unitId: "A", tenantId: "t2" } };
const pinDb: Any = {
  customer: { findMany: async (q: Any) => idsIn(q.where).map((id) => ({ id })) },
  posSale: { findUnique: async (q: Any) => BILLS[q.where.id] ?? null, findFirst: async (q: Any) => { const b = BILLS[q.where.id]; return b && (q.where.tenantId === undefined || q.where.tenantId === b.tenantId) ? b : null; } },
};
const atA = { role: "MANAGER", unitAccess: ["A"], permissions: {}, userId: "u" }, all = { ...atA, unitAccess: ["*"] }, boss = { ...atA, role: "OWNER" };
const may = (actor: Any, ownerCustomerId: string | null, saleId: string | null) => mayReissuePin({ tenantId: "t", systemId: "sys" }, actor, { ownerCustomerId, saleId }, pinDb) as Promise<boolean>;
const pinGot = { ขายกเจ้าของมี: await may(atA, ID, "billA"), ขายกไม่มีเจ้าของ: await may(atA, null, "billA"), ขายขเจ้าของเป็นคนสาขาก: await may(atA, ID, "billB"), ขายขไม่มีเจ้าของ: await may(atA, null, "billB"), ไม่มีบิล: await may(atA, ID, null), บิลหาย: await may(atA, ID, "gone"), บิลร้านอื่น: await may(atA, null, "alien") };
chk("PN.1", "คนจำกัดสาขา ก: ได้เฉพาะบัตรที่ขายจากสาขา ก — เจ้าของบัตรเป็นคนของสาขา ก ไม่ช่วย · ไม่มีบิล/บิลหาย/บิลร้านอื่น = ไม่ได้", JSON.stringify(Object.values(pinGot)) === "[true,true,false,false,false,false,false]", JSON.stringify(pinGot));
chk("PN.2", "คนที่ไม่ถูกจำกัดสาขา (เจ้าของ · ผู้จัดการทุกสาขา) ได้ทุกใบ", (await Promise.all([all, boss].flatMap((w) => [may(w, ID, "billB"), may(w, null, null)]))).every(Boolean));

console.log(`\nผ่าน ${n - fails.length}/${n}${fails.length ? ` · ตก ${fails.join(" ")}` : ""}`);
process.exit(fails.length ? 1 : 0);
