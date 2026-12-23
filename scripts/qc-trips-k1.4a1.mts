// QC — TRIPS K1.4 รอบ a1 (เต็ม) = QR ลงลายเซ็นต่อร้าน/หน่วย + กุญแจหมุนได้ · เช็กอินรับสองแบบ · ลิงก์ตั๋วจากร้าน · ค่าตั้ง 5 คีย์ · สิทธิ์ 2 คีย์ · ตัดความลับออกจากไฟล์ส่งออก
// oracle ของผู้เขียนข้อสอบรอบ 0 (ผู้ตรวจใบอิสระ · ไม่ใช่ผู้สร้าง) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// สัญญา: ledger/trips-briefs/K1.4-current.md (รอบ a1) + มติผู้คุม 23 ธ.ค. ท้าย K1.4.md
//
// กลุ่ม: PC ตัวควบคุมบวก · G golden (เขียวก่อน/หลัง a1) · M ฐาน · K ค่าตั้ง · P สิทธิ์ · Q ลงลายเซ็น/ตรวจ/ปลอม/สลับร้าน/สวิตช์ · R หมุน/เพิกถอนกุญแจ · L ลิงก์ตั๋ว · X ส่งออก · N ข้อความ · I ตัวนับ
// ทุกข้อเดินทางจริง (createOrder → markPaid → publicOrderOf/checkInAs …) · การเขียนฐานตรงมีเฉพาะ "ฟิกซ์เจอร์" ที่ระบุในชื่อข้อ (เช่น เลื่อน qrRev แทนรอบ a2/a3 ที่ยังไม่มี)
// 🔴 ข้อสอบตรวจลายเซ็นเองด้วยกุญแจสาธารณะในฐาน (ไม่เชื่อผลของโค้ดที่ถูกตรวจ)
//
// ═══ ตัวกลายพันธุ์ที่ชุดนี้ต้องจับ ═══
// MU-1 ไม่ตรวจลายเซ็น ⇒ Q-5 Q-6 · MU-2 ลายเซ็นไม่ครอบร้าน/หน่วย ⇒ Q-2 · MU-3 ถอดรุ่นออกจากทางอ่านก่อน และจาก WHERE ⇒ Q-7 Q-8 · MU-4 ถอดรุ่นจาก WHERE อย่างเดียว ⇒ Q-8
// MU-5 สวิตช์ปิดแล้วไม่รับ QR ที่ออกไปแล้ว ⇒ Q-9 · MU-6 เพดานรหัสขยายให้ทุกค่า ⇒ G-3 · MU-7 กุญแจแรกแข่งกันได้สองดอก/QR ตรวจไม่ผ่าน ⇒ Q-13 · MU-8 เก็บกุญแจลับดิบ ⇒ Q-14
// MU-9 base64url (ตัวเล็กปน · จอเดิมแปลงเป็นตัวใหญ่) ⇒ Q-1 Q-4 · MU-10 เพิกถอนแล้วยังรับ ⇒ R-3 · MU-11 เก็บ token ดิบ ⇒ L-2 · MU-12 ลิงก์ไม่หมดอายุ ⇒ L-6 · MU-13 ออกใหม่แล้วลิงก์เก่ายังใช้ได้ ⇒ L-4
// MU-14 ลิงก์คืนเบอร์/ยอด ⇒ L-3 · MU-15 ลืมกรองหน่วยในลิงก์ ⇒ L-8 · MU-16 ลืมตัดส่งออก ⇒ X-1 · MU-17 ไม่บังคับกรอกขั้นก่อนเปิดขอคืน ⇒ K-3 · MU-18 หมุนไม่เขียน audit/รั่วกุญแจใน audit ⇒ R-5
//
// 🔴 ร้านชั่วคราว slug `trips-k14a1-*` ลบใน finally · IP ทดสอบ 198.18.x.y · exit FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.4a1.mts
import { createHash, createPublicKey, generateKeyPairSync, randomBytes, sign, verify } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.4a1";
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));
pg.types.setTypeParser(1082, (s: string) => s);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 600); } catch { return String(v); } };
const ok = (c: unknown, why: string): void => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const ONLY = (process.env.K14_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (ONLY.length && !id.startsWith("PC-") && !ONLY.some((p) => id === p || id.startsWith(`${p}-`))) { record(id, name, "SKIP", "K14_ONLY"); return; }
  try { await fn(); record(id, name, "PASS", ""); }
  catch (e) { record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.split("-")[0] === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `k14a1_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck14a1${hex(6)}`;
const SLUG = "trips-k14a1-", EMAIL_PREFIX = "trips-k14a1-";
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const DAY = 86_400_000;
const ymd = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const keysOf = (o: unknown) => Object.keys(asRec(o) ?? {}).sort();
const keysEq = (o: unknown, want: string[], what: string) => eq(keysOf(o), [...want].sort(), `ชุดคีย์ ${what}`);
const usedIps = new Set<string>();
const newIp = (): string => { for (;;) { const ip = `198.18.${1 + Math.floor(Math.random() * 254)}.${1 + Math.floor(Math.random() * 254)}`; if (!usedIps.has(ip)) { usedIps.add(ip); return ip; } } };

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
const q = async <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const v: Rec = { ...vals }; const cs = await cols(table); const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) { if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue; const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    v[c.column_name] = c.column_name.endsWith("At") || t.startsWith("timestamp") ? new Date() : t === "text" ? `qc${hex(4)}` : t === "integer" ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : t === "date" ? "2027-03-01" : null; }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  let pending = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  try { const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id); if (!us.length) return;
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}
const tenantIds: string[] = [];

// ── ข้อคงที่ I-1/I-1c (สำเนาจาก qc-trips-k1.3a1 · นิยามเดียวกัน) ──
const GROUPS = ["WEB", "COUNTER", "AGENT_PORTAL", "OTA"];
const QG_SQL = (x: string) => `(CASE WHEN ${x} IN ('WEB','LIFF','EMBED','CHAT_AI','API','ONLINE') THEN 'WEB' WHEN ${x} IN ('COUNTER','POS','STAFF') THEN 'COUNTER' WHEN ${x} IN ('AGENT_PORTAL','AGENT_LINK','AGENT_API') THEN 'AGENT_PORTAL' WHEN ${x} IN ('OTA','IMPORT') THEN 'OTA' END)`;
const I1C_SQL = `SELECT
  (SELECT count(*)::int FROM "TicketAdmission" a JOIN "TicketOrder" o ON o.id = a."orderId" AND o."tenantId" = a."tenantId" JOIN "TicketType" t ON t.id = a."ticketTypeId" AND t."tenantId" = a."tenantId"
     JOIN "TicketEvent" e ON e.id = t."eventId" AND e."tenantId" = t."tenantId" JOIN "TicketSession" s ON s.id = $3 AND s."tenantId" = $1 AND s."unitId" = $2 AND s."eventId" = t."eventId"
     LEFT JOIN "TicketSession" own ON own.id = a."sessionId" AND own."tenantId" = a."tenantId" AND own."eventId" = t."eventId" LEFT JOIN "TicketHold" oh ON oh.id = o."holdId" AND oh."tenantId" = o."tenantId"
    WHERE a."tenantId" = $1 AND ($4::text IS NULL OR a."ticketTypeId" = $4) AND a.status::text <> 'VOID' AND o.status::text IN ('PENDING','PAID') AND (oh.id IS NULL OR oh.status <> 'ACTIVE')
      AND (own.id = s.id OR (own.id IS NULL AND s."startsAt" = e."startAt"))
      AND ($5::text IS NULL OR (CASE WHEN oh.id IS NOT NULL THEN ${QG_SQL("oh.channel")} WHEN o.channel = 'ONLINE' THEN 'WEB' ELSE 'COUNTER' END) = $5)) AS sold,
  (SELECT COALESCE(sum((l ->> 'qty')::int), 0)::int FROM "TicketHold" h CROSS JOIN LATERAL jsonb_array_elements(h.lines) l
    WHERE h."tenantId" = $1 AND h."unitId" = $2 AND h."sessionId" = $3 AND h.status = 'ACTIVE' AND ($4::text IS NULL OR COALESCE(l ->> 'ticketTypeId', l ->> 'paxTypeId') = $4) AND ($5::text IS NULL OR ${QG_SQL("h.channel")} = $5)) AS held`;
type QRow = { id: string; sessionId: string; ticketTypeId: string | null; channel: string; quota: number; sold: number; held: number };
async function balance(eventId: string): Promise<string[]> {
  const bad: string[] = []; let rows = 0;
  for (const s of await q<{ id: string; sold: number; held: number; tenantId: string; unitId: string }>(`SELECT id, sold, held, "tenantId", "unitId" FROM "TicketSession" WHERE "eventId" = $1`, [eventId])) {
    let ss = 0, sh = 0;
    for (const r of await q<QRow>(`SELECT * FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [s.id])) {
      rows++;
      if (r.channel !== "*" && !GROUPS.includes(r.channel)) { bad.push(`ชื่อดิบ ${r.channel}`); continue; }
      const x = (await q<{ sold: number; held: number }>(I1C_SQL, [s.tenantId, s.unitId, s.id, r.ticketTypeId, r.channel === "*" ? null : r.channel]))[0];
      if (r.sold !== x.sold || r.held !== x.held) bad.push(`${s.id.slice(-5)} ${r.ticketTypeId ? "t" : "all"}/${r.channel} ${r.sold}/${r.held} ≠ ${x.sold}/${x.held}`);
      if (r.channel === "*" && r.ticketTypeId) { ss += r.sold; sh += r.held; }
    }
    if (s.sold !== ss || s.held !== sh) bad.push(`session ${s.id.slice(-5)} ${s.sold}/${s.held} ≠ Σ ${ss}/${sh}`);
  }
  if (rows === 0) bad.push("ไม่มีแถวตัวนับให้ตรวจ (ฟิกซ์เจอร์ผิด)");
  return bad;
}

// ── ตัวนับคำสั่ง SQL ของแอป (Prisma adapter-pg → pg.Client.prototype.query · ตัวควบคุมบวก PC-3) ──
let sqlCounting = false, sqlCount = 0;
{
  const proto = (pg.Client as unknown as { prototype: Rec }).prototype;
  const orig = proto.query as AnyFn;
  proto.query = function (this: unknown, ...a: unknown[]) { if (sqlCounting) sqlCount++; return orig.apply(this, a); };
}
const countSql = async (fn: () => Promise<unknown>): Promise<number> => { sqlCount = 0; sqlCounting = true; try { await fn(); } finally { sqlCounting = false; } return sqlCount; };


// ── ตัวตรวจลายเซ็นของข้อสอบ (เขียนเอง · ไม่ยืมของโค้ดที่ถูกตรวจ) ──
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32e = (b: Buffer): string => { let v = 0, n = 0, o = ""; for (const x of b) { v = (v << 8) | x; n += 8; while (n >= 5) { o += B32[(v >>> (n - 5)) & 31]; n -= 5; } v &= (1 << n) - 1; } return n ? o + B32[(v << (5 - n)) & 31] : o; };
const b32d = (s: string): Buffer | null => { let v = 0, n = 0; const out: number[] = []; for (const c of s) { const i = B32.indexOf(c); if (i < 0) return null; v = (v << 5) | i; n += 5; if (n >= 8) { out.push((v >>> (n - 8)) & 255); n -= 8; } v &= (1 << n) - 1; } return Buffer.from(out); };
const ver = (spkiB64: string, msg: string, sig: Buffer): boolean => { try { return verify("sha256", Buffer.from(msg), { key: createPublicKey({ key: Buffer.from(spkiB64, "base64"), format: "der", type: "spki" }), dsaEncoding: "ieee-p1363" }, sig); } catch { return false; } };
/** LKT1.<รุ่นกุญแจ b36>.<รหัส 10>.<รุ่นตั๋ว b36>.<ตั้งแต่ นาที b36>.<ถึง นาที b36>.<เข้าได้ b36>.<งาน 6>.<ประเภท 6>.<ลายเซ็น base32 103> */
function parse(t: string) { const f = t.split("."); if (f.length !== 10 || f[0] !== "LKT1") throw new AssertFail(`รูป QR ผิด ${t}`); const n = (x: string) => parseInt(x, 36); const sig = b32d(f[9]); if (!sig || sig.length !== 64) throw new AssertFail("ลายเซ็นไม่ใช่ base32 ของ 64 ไบต์"); return { head: f.slice(0, 9).join("."), kid: n(f[1]), code: f[2], rev: n(f[3]), from: n(f[4]), to: n(f[5]), max: n(f[6]), sig }; }
/** สิทธิ์ของ STAFF ในรูปที่ core/rbac อ่าน */
const PERMS = (xs: readonly string[]): Rec => Object.fromEntries(xs.map((x) => [x, true]));

let exitCode = 1;
const appMods: Rec[] = [];
const touchedEvents: string[] = [];
let runStart: Date = new Date();
const savedSecret = process.env.SESSION_SECRET;
const BOXENV = "INTEGRATIONS_CREDENTIALS_KEY";
const savedBox = process.env[BOXENV];
const S5 = { qr: "ticket.scan.signedQrEnabled", tr: "ticket.transfer.enabled", ch: "ticket.change.selfServiceEnabled", rq: "ticket.cancel.selfRequestEnabled", ld: "ticket.cancel.ladder" };
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  runStart = (await q<{ n: Date }>(`SELECT now() AS n`))[0].n;
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SET = await tryImport("@/lib/core/settings");
  const TB = await tryImport("@/lib/platform/ticket-buy");
  const PDPA = await tryImport("@/lib/platform/pdpa");
  const PERM = await tryImport("@/lib/core/permissions");
  const fn = (m: Rec | null, n: string): AnyFn => { const f = m?.[n]; if (typeof f !== "function") throw new NotBuilt(`ไม่มี ${n}`); return f as AnyFn; };
  const fac = (n: string) => fn(FAC.mod, n), svc = (n: string) => fn(SVC.mod, n);
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "VOID", v: fmt(r) }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const hasTable = (await cols("GateSigningKey")).length > 0, hasRev = (await cols("TicketAdmission")).some((c) => c.column_name === "qrRev"), hasLink = (await cols("TicketOrder")).some((c) => c.column_name === "linkTokenHash");
  const defOf = (k: string) => asRec((SET.mod?.getDef as AnyFn | undefined)?.(k));
  const needQr = () => { if (!hasTable || !hasRev) throw new NotBuilt("ยังไม่มีตาราง GateSigningKey / คอลัมน์ qrRev"); if (!defOf(S5.qr)) throw new NotBuilt(`ยังไม่มีคีย์ ${S5.qr}`); };
  const needLink = () => { if (!hasLink) throw new NotBuilt("ยังไม่มีคอลัมน์ TicketOrder.linkTokenHash"); fac("ticketOrderLinkAs"); fn(TB.mod, "loadTicketLink"); };
  const needKeys = () => { const miss = Object.values(S5).filter((k) => !defOf(k)); if (miss.length) throw new NotBuilt(`ยังไม่มีคีย์ ${miss.join(" ")}`); };

  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "ฐานต่อได้ · โมดูลที่ใช้โหลดได้ครบ", () => { ok(SVC.mod && FAC.mod && SET.mod && TB.mod && PDPA.mod && PERM.mod && DBI.mod, `${SVC.err} ${FAC.err} ${SET.err} ${TB.err} ${PDPA.err} ${PERM.err}`); });
  await st("PC-2", "สภาพแวดล้อมมีกุญแจเดิมของระบบ 2 ตัว (ยาว ≥ 32) — a1 ห้ามต้องการตัวแปรใหม่", () => ok((savedSecret ?? "").length >= 32 && (savedBox ?? "").trim().length >= 32, `SESSION_SECRET ${(savedSecret ?? "").length >= 32} · กล่องความลับ ${(savedBox ?? "").trim().length >= 32}`));
  await st("PC-3", "ตัวตรวจลายเซ็นของข้อสอบ: ลายเซ็นถูก ⇒ จริง · แก้ 1 ตัว ⇒ เท็จ", () => {
    const p = generateKeyPairSync("ec", { namedCurve: "P-256" }); const m = Buffer.from("t|u|x"); const s = sign("sha256", m, { key: p.privateKey, dsaEncoding: "ieee-p1363" });
    eq([ver(p.publicKey.export({ format: "der", type: "spki" }).toString("base64"), "t|u|x", s), ver(p.publicKey.export({ format: "der", type: "spki" }).toString("base64"), "t|v|x", s), b32d(b32e(s))?.equals(s)], [true, false, true], "ผล");
  });

  // ── ร้าน/หน่วย/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB");
  const UN: Record<string, { id: string; t: string; slug: string }> = {};
  const tSlug: Record<string, string> = { [tA]: `${SLUG}${STAMP}`, [tB]: `${SLUG}b-${STAMP}` };
  const U: Record<string, string> = {};
  let setupErr = "";
  const mkUnit = async (tag: string, t = tA): Promise<string> => { const id = rid(`u${tag}`); UN[id] = { id, t, slug: `u${tag}-${STAMP}` }; await insertRow("BusinessUnit", { id, tenantId: t, type: "TICKET", name: `หน่วย ${tag}`, slug: UN[id].slug, settings: "{}", updatedAt: new Date() }); return id; };
  let uA = "", uOff = "", uA2 = "", uB = "";
  try {
    for (const t of [tA, tB]) { await insertRow("Tenant", { id: t, name: "ทดสอบ K1.4a1", slug: tSlug[t], updatedAt: new Date() }); tenantIds.push(t); }
    uA = await mkUnit("a"); uOff = await mkUnit("off"); uA2 = await mkUnit("a2"); uB = await mkUnit("b", tB);
    for (const [tag, t, role, perm] of [["oa", tA, "OWNER", []], ["ob", tB, "OWNER", []], ["mg", tA, "MANAGER", []], ["st0", tA, "STAFF", ["ticket.checkin.scan"]], ["stC", tA, "STAFF", ["ticket.order.create"]], ["stE", tA, "STAFF", ["ticket.settings.edit"]], ["stR", tA, "STAFF", ["ticket.order.refund"]]] as const) {
      const id = rid(`u${tag}`); U[tag] = id;
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@example.test`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId: t, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(PERMS(perm)), acceptedAt: new Date(), updatedAt: new Date() });
    }
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, setupErr);
  const C = (u: string) => ({ tenantId: UN[u].t, unitId: u });
  const A = (u: string, who?: string) => ({ tenantId: UN[u].t, actorUserId: U[who ?? (UN[u].t === tB ? "ob" : "oa")] });
  const START = new Date(Math.ceil((Date.now() + 30 * DAY) / DAY) * DAY + 6 * 3_600_000); // 13:00 ไทย
  type Ev = { id: string; t: string; unitId: string; s: string };
  const mkEvent = async (u: string, start = START, end: Date | null = addMin(START, 120)): Promise<Ev> => {
    const ev = asRec(await svc("createEvent")(C(u), { name: `งาน ${hex(3)}`, startAt: start, endAt: end })) ?? {}; const id = String(ev.id);
    const t = String((asRec(await svc("addTicketType")(C(u), id, { name: "ผู้ใหญ่", priceSatang: 35_000, quota: 200 })) ?? {}).id);
    await svc("publishEvent")(C(u), id); touchedEvents.push(id);
    return { id, t, unitId: u, s: (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 LIMIT 1`, [id]))[0]?.id ?? "" };
  };
  const NAME = "สมหญิง ทดสอบลับ", PHONE = "0891234567";
  type Od = { id: string; token: string; no: string; u: string };
  /** ทางจริง: createOrder → markPaid */
  const buy = async (ev: Ev, qty = 1, paid = true): Promise<Od> => {
    const r = await call(svc("createOrder"), C(ev.unitId), { eventId: ev.id, buyerName: NAME, buyerPhone: PHONE, lines: [{ ticketTypeId: ev.t, qty }] }); ok(r.ok === true, `createOrder ${fmt(r)}`);
    if (paid) await svc("markPaid")(C(ev.unitId), String(r.orderId));
    return { id: String(r.orderId), token: String(r.publicToken), no: String(r.orderNo), u: ev.unitId };
  };
  const view = async (o: Od): Promise<Rec> => { const r = await call(fac("publicOrderOf"), C(o.u), o.token); ok(r.ok === true, `publicOrderOf ${fmt(r)}`); return asRec(r.order) ?? {}; };
  const tix = async (o: Od): Promise<Rec[]> => asArr((await view(o)).tickets);
  const scan = (u: string, code: string, who?: string, extra: Rec = {}) => call(fac("checkInAs"), A(u, who), { unitId: u, code, ...extra });
  const adms = (o: Od) => q<{ id: string; code: string; status: string; entries: number }>(`SELECT id, code, status::text AS status, entries FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY "createdAt", code`, [o.id]);
  const set = async (u: string, changes: { key: string; value: unknown; scope?: string; scopeId?: string }[], who = "oa", role = "OWNER", permissions: Rec = {}): Promise<Rec> =>
    call(SET.mod?.setSettings as AnyFn, { role, unitAccess: ["*"], permissions, userId: U[UN[u].t === tB ? "ob" : who] }, { tenantId: UN[u].t }, changes.map((c) => ({ key: c.key, scope: c.scope ?? "UNIT", scopeId: c.scopeId ?? u, value: c.value })), { ackLegalWarn: true });
  const qrOn = async (u: string, on = true) => { needQr(); const r = await set(u, [{ key: S5.qr, value: on }]); ok(r.ok === true, `เปิดสวิตช์ QR ${fmt(r)}`); };
  type Key = { rev: number; publicKey: string; secretBox: string | null; status: string };
  const keysIn = (u: string) => q<Key>(`SELECT rev, "publicKey", "secretBox", status FROM "GateSigningKey" WHERE "tenantId" = $1 AND "unitId" = $2 ORDER BY rev`, [UN[u].t, u]);
  const qrOf = async (o: Od, i = 0): Promise<string> => { const t = (await tix(o))[i]; ok(typeof t?.qrText === "string", `ไม่มี qrText ${fmt(t)}`); return String(t.qrText); };
  /** หน่วยใหม่สวิตช์เปิด + ออเดอร์จ่ายแล้ว */
  const fresh = async (qty = 1, t = tA) => { const u = await mkUnit(`n${hex(2)}`, t); await qrOn(u); const ev = await mkEvent(u); return { u, ev, o: await buy(ev, qty) }; };

  // ═══════════════ G golden ═══════════════
  console.log("\n── G: พฤติกรรมเดิม (เขียวก่อนและหลัง a1) ──");
  await st("G-1", "สวิตช์ปิด (ค่าเริ่ม): หน้าออเดอร์คืนตั๋วรูปเดิมทุกคีย์ {code,typeName,status} — ไม่มีคีย์ใหม่แม้ค่าว่าง", async () => { needSetup(); const o = await buy(await mkEvent(uOff), 2); const t = await tix(o); eq(t.length, 2, "จำนวน"); for (const x of t) keysEq(x, ["code", "typeName", "status"], "ตั๋ว"); });
  await st("G-2", "เช็กอินด้วยรหัสเปล่า (ตัวเล็ก+ช่องว่าง) ⇒ ผ่าน 1 ครั้ง · ซ้ำ ⇒ ALREADY · ฐาน entries 1", async () => { needSetup(); const o = await buy(await mkEvent(uOff)); const c = (await adms(o))[0].code; const a = await scan(uOff, `  ${c.toLowerCase()} `), b = await scan(uOff, c); eq([a.ok, b.code, (await adms(o))[0].entries], [true, "ALREADY", 1], fmt([a, b])); });
  await st("G-3", "หน่วยที่ไม่เคยมีกุญแจ: รหัสยาว 65 ตัว/ข้อความขึ้นต้น LKT1. ยาว 151 ⇒ VALIDATION INVALID fields [code] รูปเดิมทุกไบต์ · LKT1. สั้น ⇒ NOT_FOUND รูปเดียวกับรหัสไม่มีจริง", async () => {
    needSetup(); const bad = { ok: false, code: "VALIDATION", reason: "INVALID", details: { fields: ["code"] } };
    eq([await scan(uOff, "A".repeat(65)), await scan(uOff, `LKT1.${"A".repeat(146)}`), await scan(uOff, "LKT1.1.ABC"), await scan(uOff, "TK-NOSUCHCODE")], [bad, bad, { ok: false, reason: "ไม่พบตั๋วรหัสนี้", code: "NOT_FOUND" }, { ok: false, reason: "ไม่พบตั๋วรหัสนี้", code: "NOT_FOUND" }], "ผล");
  });
  await st("G-4", "ออเดอร์ยังไม่จ่าย ⇒ ไม่มีตั๋วในหน้า · ยกเลิกแล้วเช็กอิน ⇒ VOID", async () => { needSetup(); const ev = await mkEvent(uOff); const p = await buy(ev, 1, false); eq((await tix(p)).length, 0, "ตั๋วของ PENDING"); const o = await buy(ev); const c = (await adms(o))[0].code; await svc("cancelOrder")(C(uOff), o.id); eq((await scan(uOff, c)).code, "VOID", "เช็กอิน"); });
  await st("G-5", "ร้านอื่น/หน่วยอื่นเช็กอินรหัสของหน่วยนี้ ⇒ NOT_FOUND ไม่แตะแถว", async () => { needSetup(); const o = await buy(await mkEvent(uOff)); const c = (await adms(o))[0].code; eq([(await scan(uB, c)).code, (await scan(uA2, c)).code, (await adms(o))[0].entries], ["NOT_FOUND", "NOT_FOUND", 0], "ผล"); });
  groupLine("G");

  // ═══════════════ M ═══════════════
  console.log("\n── M: ฐาน ──");
  await st("M-1", "ตั๋วใหม่จากทางจริงได้ qrRev 1 · ออเดอร์ linkSeq 0 linkTokenHash ว่าง", async () => { needSetup(); needQr(); if (!hasLink) throw new NotBuilt("linkTokenHash"); const o = await buy(await mkEvent(uOff)); eq([(await q<{ r: number }>(`SELECT "qrRev" r FROM "TicketAdmission" WHERE "orderId" = $1`, [o.id]))[0].r, (await q(`SELECT "linkSeq" s, "linkTokenHash" h FROM "TicketOrder" WHERE id = $1`, [o.id]))[0]], [1, { s: 0, h: null }], "ค่าเริ่ม"); });
  await st("M-2", "ฐานกันเอง: กุญแจลงนามพร้อมกัน 2 ดอกต่อหน่วยไม่ได้ · เลขรุ่นซ้ำไม่ได้ · สถานะนอกชุดไม่ได้ (แถวทดลองในหน่วยเปล่า)", async () => {
    needSetup(); needQr(); const u = await mkUnit("m2"); const ins = async (rev: number, status: string) => { try { await insertRow("GateSigningKey", { id: rid("k"), tenantId: tA, unitId: u, rev, alg: "ES256", publicKey: "x", secretBox: "x", status, createdAt: new Date(), updatedAt: new Date() }); return "ok"; } catch { return "no"; } };
    eq([await ins(1, "SIGNING"), await ins(2, "SIGNING"), await ins(1, "VERIFY"), await ins(3, "ACTIVE"), await ins(2, "VERIFY")], ["ok", "no", "no", "no", "ok"], "ผล");
  });
  groupLine("M");

  // ═══════════════ K ค่าตั้ง ═══════════════
  console.log("\n── K: ค่าตั้ง 5 คีย์ ──");
  await st("K-1", "ค่าเริ่ม: สวิตช์ 4 ตัว = ปิด · ขั้นคืน = [] ทุกแม่แบบ + ร้านไม่มีแม่แบบ · อ่านผ่าน resolver ของหน่วยใหม่ได้ค่าเดียวกัน", async () => {
    needSetup(); needKeys(); const bad: string[] = [];
    for (const [n, k] of Object.entries(S5)) { const d = asRec(defOf(k)?.defaults) ?? {}; for (const t of ["DIVE_SHOP", "DAY_TOUR", "LIVEABOARD", "ATTRACTION", "_fallback"]) if (!isDeepStrictEqual(d[t], n === "ld" ? [] : false)) bad.push(`${k}/${t}=${fmt(d[t])}`); }
    eq(bad, [], "ค่าเริ่ม"); const r = asRec(await (SET.mod?.resolveSettings as AnyFn)({ tenantId: tA }, Object.values(S5), { unitId: uA2 })) ?? {}; eq(Object.values(S5).map((k) => asRec(r[k])?.value), [false, false, false, false, []], "resolver");
  });
  await st("K-2", "ชั้นของค่า: ส่งต่อ + ขั้นคืน ตั้งรายงานได้ · อีก 3 ตัวตั้งรายงานไม่ได้", async () => {
    needSetup(); needKeys(); const ev = await mkEvent(uA2); const p = async (key: string, value: unknown) => (await set(uA2, [{ key, value, scope: "PRODUCT", scopeId: ev.id }])).ok;
    eq([await p(S5.tr, true), await p(S5.ld, [{ fromDaysBefore: 1, refundPct: 50 }]), await p(S5.qr, true), await p(S5.ch, true), await p(S5.rq, true)], [true, true, false, false, false], "ผล");
  });
  await st("K-3", "ขอคืนเองเปิดไม่ได้จนกว่าจะกรอกขั้น · กรอกพร้อมเปิดในคำสั่งเดียวได้ · เปิดอยู่แล้วล้างขั้นไม่ได้", async () => {
    needSetup(); needKeys(); const u = await mkUnit("k3"); const L = [{ fromDaysBefore: 7, refundPct: 100 }, { fromDaysBefore: 1, refundPct: 50 }];
    const a = await set(u, [{ key: S5.rq, value: true }]), b = await set(u, [{ key: S5.ld, value: L }, { key: S5.rq, value: true }]), c = await set(u, [{ key: S5.ld, value: [] }]); eq([a.ok, b.ok, c.ok], [false, true, false], fmt([a, b, c]));
  });
  await st("K-4", "ขั้นคืน: วันต้องลดลงไม่ซ้ำ · % ห้ามเพิ่มเมื่อใกล้วัน · 0–100 · ≤ 5 ขั้น · คีย์แปลกปลอมไม่รับ · 5 ขั้นถูกต้องรับ", async () => {
    needSetup(); needKeys(); const u = await mkUnit("k4"); const s = async (v: unknown) => (await set(u, [{ key: S5.ld, value: v }])).ok; const w = (d: number, p: number) => ({ fromDaysBefore: d, refundPct: p });
    eq([await s([w(1, 50), w(7, 100)]), await s([w(7, 100), w(7, 50)]), await s([w(7, 50), w(1, 100)]), await s([w(7, 101)]), await s([w(-1, 10)]), await s([6, 5, 4, 3, 2, 1].map((d) => w(d, 10))), await s([{ ...w(1, 1), x: 1 }]), await s([w(9, 100), w(7, 80), w(5, 60), w(3, 60), w(0, 0)])], [false, false, false, false, false, false, false, true], "ผล");
  });
  await st("K-5", "หน่วยเปิดขอคืนเองแล้ว งานเดียวตั้ง 'ไม่คืนเงิน' ได้ (กฎข้ามค่าไม่กักชั้นงาน)", async () => {
    needSetup(); needKeys(); const u = await mkUnit("k5"); const ev = await mkEvent(u); ok((await set(u, [{ key: S5.ld, value: [{ fromDaysBefore: 1, refundPct: 50 }] }, { key: "ticket.cancel.refund", value: "LADDER" }, { key: S5.rq, value: true }])).ok === true, "ตั้งหน่วย");
    const r = await set(u, [{ key: "ticket.cancel.refund", value: "NO_REFUND", scope: "PRODUCT", scopeId: ev.id }]); eq(r.ok, true, fmt(r));
  });
  await st("K-6", "ขั้นคืนถูกจดใน policySnapshot ของ 'ticket.order' (แก้ค่าตั้งภายหลังไม่เปลี่ยนของเดิม)", async () => {
    needSetup(); needKeys(); const u = await mkUnit("k6"); const L = [{ fromDaysBefore: 3, refundPct: 70 }]; await set(u, [{ key: S5.ld, value: L }]);
    const snap = asRec(await (SET.mod?.snapshotPolicy as AnyFn)({ tenantId: tA }, "ticket.order", { unitId: u })) ?? {}; await set(u, [{ key: S5.ld, value: [] }]);
    eq(asRec(snap.values)?.[S5.ld], L, "ค่าใน snapshot");
  });
  await st("K-7", "ค่ากลุ่มคืนเงิน (ขั้น + ขอคืนเอง) = ค่าเงิน: พนักงานที่มีแค่ ticket.settings.edit แก้ไม่ได้ · สวิตช์ QR แก้ได้", async () => {
    needSetup(); needKeys(); const u = await mkUnit("k7"); const pm = PERMS(["ticket.settings.edit"]); const go = async (k: string, v: unknown) => (await set(u, [{ key: k, value: v }], "stE", "STAFF", pm)).ok;
    eq([await go(S5.ld, [{ fromDaysBefore: 1, refundPct: 50 }]), await go(S5.qr, true)], [false, true], "ผล");
  });
  groupLine("K");

  // ═══════════════ P สิทธิ์ ═══════════════
  console.log("\n── P: สิทธิ์ ──");
  await st("P-1", "พนักงานที่มีสิทธิ์คืนเงิน (ticket.order.refund) อย่างเดียวเปิดหน้าตั๋วได้ · ไม่มีสิทธิ์ตั๋วเลย ⇒ เข้าไม่ได้", async () => {
    needSetup(); if (!JSON.stringify(PERM.mod ?? {}).includes("ticket.order.refund") && !/"ticket\.order\.refund"/.test(readFileSync(join(ROOT, "src/lib/core/permissions.ts"), "utf8"))) throw new NotBuilt("ยังไม่มีสิทธิ์ ticket.order.refund");
    const r = await call(fac("loadTicketListVM"), A(uA, "stR"), { unitId: uA }); ok(r.ok !== false && r.ok !== "THROW", fmt(r));
    const id = rid("u0"); await insertRow("User", { id, email: `${EMAIL_PREFIX}z-${STAMP}@example.test`, name: "ไม่มีสิทธิ์", updatedAt: new Date() }); await insertRow("Membership", { id: rid("mz"), userId: id, tenantId: tA, role: "STAFF", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    eq((await call(fac("loadTicketListVM"), { tenantId: tA, actorUserId: id }, { unitId: uA })).code, "FORBIDDEN", "ไม่มีสิทธิ์");
  });
  await st("P-2", "ออกลิงก์ = ticket.order.create · หมุนกุญแจ = ticket.settings.edit: คนไม่มีสิทธิ์ ⇒ FORBIDDEN และไม่เขียนฐาน · ผู้จัดการทำได้", async () => {
    needSetup(); needQr(); needLink(); const { u, o } = await fresh(); await qrOf(o); const f = (r: Rec) => [r.ok, r.code];
    eq([f(await call(fac("ticketOrderLinkAs"), A(u, "st0"), { unitId: u, orderId: o.id })), f(await call(fac("revokeTicketOrderLinkAs"), A(u, "st0"), { unitId: u, orderId: o.id })), f(await call(fac("rotateTicketQrKeyAs"), A(u, "stC"), { unitId: u, revokeOld: true }))], [[false, "FORBIDDEN"], [false, "FORBIDDEN"], [false, "FORBIDDEN"]], "ไม่มีสิทธิ์");
    eq([(await q(`SELECT "linkTokenHash" h FROM "TicketOrder" WHERE id = $1`, [o.id]))[0].h, (await keysIn(u)).length], [null, 1], "ฐานไม่เปลี่ยน");
    eq([(await call(fac("ticketOrderLinkAs"), A(u, "stC"), { unitId: u, orderId: o.id })).ok, (await call(fac("rotateTicketQrKeyAs"), A(u, "mg"), { unitId: u, revokeOld: false })).ok], [true, true], "มีสิทธิ์");
  });
  await st("P-3", "ข้ามร้าน/ข้ามหน่วย: ลิงก์ เพิกถอน หมุน ⇒ NOT_FOUND ไม่แตะของเจ้าของ", async () => {
    needSetup(); needQr(); needLink(); const { u, o } = await fresh(); await qrOf(o); const L = await call(fac("ticketOrderLinkAs"), A(u), { unitId: u, orderId: o.id }); ok(L.ok === true, fmt(L)); const h0 = (await q(`SELECT "linkTokenHash" h, "linkSeq" s FROM "TicketOrder" WHERE id = $1`, [o.id]))[0];
    const r = [await call(fac("ticketOrderLinkAs"), { tenantId: tB, actorUserId: U.ob }, { unitId: u, orderId: o.id }), await call(fac("ticketOrderLinkAs"), A(uA2), { unitId: uA2, orderId: o.id, renew: true }), await call(fac("revokeTicketOrderLinkAs"), A(uB), { unitId: uB, orderId: o.id }), await call(fac("rotateTicketQrKeyAs"), { tenantId: tB, actorUserId: U.ob }, { unitId: u, revokeOld: true })];
    eq(r.map((x) => x.code), Array(4).fill("NOT_FOUND"), "ผล"); eq([(await q(`SELECT "linkTokenHash" h, "linkSeq" s FROM "TicketOrder" WHERE id = $1`, [o.id]))[0], (await keysIn(u)).map((k) => k.status)], [h0, ["SIGNING"]], "ของเจ้าของ");
  });
  groupLine("P");

  // ═══════════════ Q ═══════════════
  console.log("\n── Q: QR ลงลายเซ็น ──");
  await st("Q-1", "เปิดสวิตช์ ⇒ ตั๋วทุกใบมี qrText ไม่ซ้ำ ขึ้นต้น LKT1. · ใช้เฉพาะตัวอักษรโหมด alphanumeric ของ QR (จอเช็กอินเดิมแปลงเป็นตัวใหญ่) · ไลบรารีของ repo วาดได้ไม่เกินรุ่น 7 (45 ช่อง)", async () => {
    needSetup(); needQr(); const { o } = await fresh(3); const t = (await tix(o)).map((x) => String(x.qrText)); eq([t.length, new Set(t).size, t.filter((x) => /^LKT1\.[0-9A-Z.\-]+$/.test(x) && x.length <= 178).length], [3, 3, 3], fmt(t[0]));
    const QR = createRequire(join(ROOT, "package.json"))("qrcode") as { create: (s: string, o: Rec) => { version: number } }; const v = QR.create(t[0], { errorCorrectionLevel: "M" }).version; ok(v <= 7, `รุ่น ${v}`);
  });
  await st("Q-2", "ข้อสอบตรวจลายเซ็นเองด้วย publicKey ในฐาน: ครอบ «ร้าน|หน่วย|หัว» · รหัส/รุ่นตั๋ว/รุ่นกุญแจ/จำนวนเข้าในหัวตรงฐาน · ใส่ร้านหรือหน่วยอื่นแล้วต้องไม่ผ่าน", async () => {
    needSetup(); needQr(); const { u, o } = await fresh(); const p = parse(await qrOf(o)); const k = (await keysIn(u))[0]; const c = (await adms(o))[0].code;
    eq([`TK-${p.code}`, p.rev, p.kid, p.max, k.status], [c, 1, k.rev, 1, "SIGNING"], "ช่อง"); ok(ver(k.publicKey, `${tA}|${u}|${p.head}`, p.sig), "ลายเซ็นไม่ผ่านกับร้าน/หน่วยจริง"); eq([ver(k.publicKey, `${tB}|${u}|${p.head}`, p.sig), ver(k.publicKey, `${tA}|${uB}|${p.head}`, p.sig), ver(k.publicKey, p.head, p.sig)], [false, false, false], "ลายเซ็นไม่ครอบร้าน/หน่วย");
  });
  await st("Q-3", "เช็กอินด้วย QR ลงลายเซ็น ⇒ ผ่าน (รูปผลเดิม + code จริงของตั๋ว) · ซ้ำ ⇒ ALREADY · รหัสเปล่าของใบเดิม ⇒ ALREADY · entries 1", async () => {
    needSetup(); needQr(); const { u, o } = await fresh(); const t = await qrOf(o); const c = (await adms(o))[0].code; const a = await scan(u, t); eq([a.ok, asRec(a.admission)?.code], [true, c], fmt(a)); keysEq(a.admission, ["code", "typeName", "buyerName", "eventName", "entries", "maxEntries", "validTo"], "admission");
    eq([(await scan(u, t)).code, (await scan(u, c)).code, (await adms(o))[0].entries], ["ALREADY", "ALREADY", 1], "ซ้ำ");
  });
  await st("Q-4", "ผ่านจอเดิมจริง: ค่าที่ถูกตัดช่องว่าง + แปลงตัวใหญ่ทั้งเส้น (CheckinForm) และตัวเล็กทั้งเส้น ⇒ ผ่านทั้งคู่ · รหัสเปล่ายังใช้ได้แม้สวิตช์เปิด", async () => { needSetup(); needQr(); const { u, o } = await fresh(3); eq([(await scan(u, `  ${(await qrOf(o, 0)).toUpperCase()} `)).ok, (await scan(u, (await qrOf(o, 1)).toLowerCase())).ok, (await scan(u, (await adms(o))[2].code)).ok], [true, true, true], "ผล"); });
  await st("Q-5", "ปลอม: แก้ทีละช่อง (รหัส/รุ่น/เวลา/จำนวนเข้า/งาน/ประเภท/ลายเซ็น/ตัด/ต่อท้าย) และเซ็นด้วยกุญแจตัวเอง ⇒ NOT_FOUND ทุกแบบ · entries 0 · ของจริงยังผ่าน (ตัวควบคุม)", async () => {
    needSetup(); needQr(); const { u, o } = await fresh(2); const t = await qrOf(o, 0), other = await qrOf(o, 1); const f = t.split("."); const oth = other.split(".");
    const put = (i: number, v: string) => f.map((x, j) => (j === i ? v : x)).join("."); const fl = (x: string, i: number) => x.slice(0, i) + (x[i] === "A" ? "C" : "A") + x.slice(i + 1);
    const own = generateKeyPairSync("ec", { namedCurve: "P-256" }); const head = f.slice(0, -1).join("."); const forged = `${head}.${b32e(sign("sha256", Buffer.from(`${tA}|${u}|${head}`), { key: own.privateKey, dsaEncoding: "ieee-p1363" }))}`;
    const bad = [put(2, oth[2]), put(3, "2"), put(4, "1"), put(5, "ZZZZZZ"), put(6, "9"), put(7, fl(f[7], 0)), put(8, fl(f[8], 0)), put(9, fl(f[9], 5)), put(9, oth[9]), put(1, "9"), t.slice(0, -1), `${t}A`, `${head}.`, head, forged];
    const got: unknown[] = []; for (const b of bad) got.push((await scan(u, b)).code); eq(got, Array(bad.length).fill("NOT_FOUND"), "ผล"); eq((await adms(o)).map((a) => a.entries), [0, 0], "entries"); eq((await scan(u, t)).ok, true, "ของจริง");
  });
  await st("Q-6", "สลับร้าน/หน่วย: QR ของหน่วยอื่น (ร้านเดียวกัน/ต่างร้าน) ⇒ NOT_FOUND แม้มีตั๋วรหัสเดียวกันในหน่วยนี้ (ฟิกซ์เจอร์รหัสซ้ำ) · entries 0", async () => {
    needSetup(); needQr(); const a = await fresh(), b = await fresh(), c = await fresh(1, tB); const t = await qrOf(a.o); await qrOf(b.o); await qrOf(c.o); const code = (await adms(a.o))[0].code;
    for (const x of [b, c]) await pool.query(`UPDATE "TicketAdmission" SET code = $1 WHERE "orderId" = $2`, [code, x.o.id]);
    eq([(await scan(b.u, t)).code, (await scan(c.u, t)).code, (await adms(b.o))[0].entries, (await adms(c.o))[0].entries, (await scan(a.u, t)).ok], ["NOT_FOUND", "NOT_FOUND", 0, 0, true], "ผล");
  });
  await st("Q-7", "รุ่นตั๋วขยับ (ฟิกซ์เจอร์ qrRev+1 แทนรอบ a2/a3) ⇒ QR เก่า QR_STALE ไม่เพิ่ม entries · หน้าออเดอร์ให้ QR ใหม่ที่ผ่าน", async () => {
    needSetup(); needQr(); const { u, o } = await fresh(); const old = await qrOf(o); await pool.query(`UPDATE "TicketAdmission" SET "qrRev" = "qrRev" + 1 WHERE "orderId" = $1`, [o.id]); const s = await scan(u, old); eq([s.ok, s.code, (await adms(o))[0].entries], [false, "QR_STALE", 0], fmt(s)); ok(!("admission" in s), "QR เก่าไม่ควรคืนข้อมูลตั๋ว");
    const n = await qrOf(o); ok(n !== old && parse(n).rev === 2, "QR ใหม่"); eq((await scan(u, n)).ok, true, "ใหม่ผ่าน");
  });
  await st("Q-8", "แข่ง: ถือแถวตั๋วไว้ เลื่อนรุ่นระหว่างที่เช็กอินด้วย QR เก่ารอล็อก ⇒ commit แล้วเช็กอินต้อง QR_STALE · entries 0 (รุ่นอยู่ใน WHERE)", async () => {
    needSetup(); needQr(); const { u, o } = await fresh(); const t = await qrOf(o); const cl = await pool.connect();
    try { await cl.query("BEGIN"); await cl.query(`UPDATE "TicketAdmission" SET "qrRev" = "qrRev" + 1 WHERE "orderId" = $1`, [o.id]); const p = scan(u, t); let waited = false;
      for (let i = 0; i < 100 && !waited; i++) { await new Promise((r) => setTimeout(r, 100)); waited = (await q<{ n: number }>(`SELECT count(*)::int n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%UPDATE "TicketAdmission"%'`))[0].n > 0; }
      await cl.query("COMMIT"); const r = await p; ok(waited, "ตัวควบคุม: เช็กอินไม่ได้รอล็อก (การแข่งไม่เกิด)"); eq([r.code, (await adms(o))[0].entries], ["QR_STALE", 0], fmt(r));
    } finally { await cl.query("ROLLBACK").catch(() => undefined); cl.release(); }
  });
  await st("Q-9", "ปิดสวิตช์ภายหลัง ⇒ หน้าออเดอร์กลับเป็นรูปเดิมทุกคีย์ แต่ QR ที่ลูกค้าบันทึกเป็นรูปไว้แล้วยังเข้าได้", async () => { needSetup(); needQr(); const { u, o } = await fresh(); const t = await qrOf(o); await qrOn(u, false); for (const x of await tix(o)) keysEq(x, ["code", "typeName", "status"], "ตั๋ว"); eq((await scan(u, t)).ok, true, "QR เดิม"); });
  await st("Q-10", "qrText เฉพาะใบที่ใช้ได้: ใบที่เช็กอินแล้ว ⇒ ไม่มี · อีกใบยังมี · ออเดอร์ยกเลิก ⇒ ไม่มีตั๋ว", async () => { needSetup(); needQr(); const { u, o } = await fresh(2); const c = (await tix(o))[0]; await scan(u, String(c.qrText)); const t = await tix(o); eq(t.map((x) => [x.status, "qrText" in x]).sort(), [["CHECKED_IN", false], ["VALID", true]], "ผล"); await svc("cancelOrder")(C(u), o.id); eq((await tix(o)).length, 0, "ยกเลิก"); });
  await st("Q-11", "QR ที่ลงลายเซ็นของออเดอร์ที่ถูกยกเลิก ⇒ VOID (ฐานตัดสิน ไม่ใช่ลายเซ็น)", async () => { needSetup(); needQr(); const { u, o } = await fresh(); const t = await qrOf(o); await svc("cancelOrder")(C(u), o.id); eq((await scan(u, t)).code, "VOID", "ผล"); });
  await st("Q-12", "QR ไม่มีข้อมูลบุคคล/ภายใน: ชื่อ เบอร์ เลขออเดอร์ ราคา รหัสร้าน รหัสหน่วย รหัสตั๋วภายใน", async () => { needSetup(); needQr(); const { u, o } = await fresh(); const t = await qrOf(o); const a = (await adms(o))[0]; const hit = [NAME, PHONE, PHONE.slice(1), o.no, "35000", tA, u, a.id, o.id].filter((x) => t.toUpperCase().includes(x.toUpperCase())); eq(hit, [], "รั่ว"); });
  await st("Q-13", "ผู้ชมคนแรก 8 คนพร้อมกันของหน่วยใหม่ ⇒ กุญแจลงนามดอกเดียว · QR ทุกคนตรวจผ่านด้วยดอกนั้น", async () => { needSetup(); needQr(); const { u, o } = await fresh(); const ts = await Promise.all(Array.from({ length: 8 }, () => tix(o))); const ks = await keysIn(u); eq(ks.map((k) => k.status), ["SIGNING"], "กุญแจ"); const good = ts.filter((x) => { const s = x[0]?.qrText; if (typeof s !== "string") return false; const p = parse(s); return ver(ks[0].publicKey, `${tA}|${u}|${p.head}`, p.sig); }).length; eq(good, 8, "QR ที่ตรวจผ่าน"); });
  await st("Q-14", "กุญแจลับเก็บในกล่อง: เปิดด้วย core/integrations ไม่ใส่ AAD ไม่ได้ · แถวไม่มี PKCS8/PEM ดิบ · ย้ายกล่องของหน่วยอื่นมาใส่ ⇒ ไม่ลงลายเซ็นด้วยกุญแจนั้น และหน้าออเดอร์ยังแสดงตั๋ว", async () => {
    needSetup(); needQr(); const a = await fresh(), b = await fresh(); await qrOf(a.o); await qrOf(b.o); const [ka] = await keysIn(a.u), [kb] = await keysIn(b.u); const SB = await tryImport("@/lib/core/integrations/secret-box"); eq((SB.mod?.openIntegrationSecret as AnyFn)(ka.secretBox), null, "เปิดได้โดยไม่ผูกแถว");
    const plain = Buffer.from(String(ka.secretBox).split(".").pop() ?? "", "base64").toString("latin1"); ok(!/BEGIN|"d"/.test(`${ka.secretBox}${plain}`) && !/^MIGH/.test(String(ka.secretBox)), "กุญแจดิบ");
    await pool.query(`UPDATE "GateSigningKey" SET "secretBox" = $1 WHERE "tenantId" = $2 AND "unitId" = $3`, [kb.secretBox, tA, a.u]); const t = (await tix(a.o))[0]; ok(t && typeof t.code === "string", "ตั๋วหาย"); ok(!("qrText" in t), "ลงลายเซ็นด้วยกล่องของหน่วยอื่น"); eq((await scan(a.u, String(t.code))).ok, true, "รหัสเปล่ายังเข้าได้");
  });
  await st("Q-15", "ระบบไม่มีกุญแจห่อความลับ (ถอดตัวแปรเดิมชั่วคราว) ⇒ หน้าออเดอร์ยังให้ตั๋วรหัสเปล่า ไม่ล้ม ไม่สร้างแถวกุญแจ · QR ที่ออกไว้แล้วยังตรวจได้ (ใช้กุญแจสาธารณะ)", async () => {
    needSetup(); needQr(); const a = await fresh(), b = await fresh(); const t = await qrOf(a.o); delete process.env[BOXENV]; try { const x = (await tix(b.o))[0]; keysEq(x, ["code", "typeName", "status"], "ตั๋ว"); eq((await keysIn(b.u)).length, 0, "แถวกุญแจ"); eq((await scan(a.u, t)).ok, true, "QR เดิม"); } finally { if (savedBox !== undefined) process.env[BOXENV] = savedBox; }
  });
  await st("Q-16", "ช่วงใช้ได้ในหัว = วันไทยของรอบ ครอบรอบที่จบหลังเที่ยงคืน (22:00–02:00) · ตั๋วที่มี validFrom/validTo (ฟิกซ์เจอร์) = ค่านั้น", async () => {
    needSetup(); needQr(); const { u, o } = await fresh(); const m = (d: Date) => Math.floor(d.getTime() / 60_000); const dayTh = (d: Date) => new Date(Math.floor((d.getTime() + 7 * 3_600_000) / DAY) * DAY - 7 * 3_600_000);
    const p = parse(await qrOf(o)); eq([p.from, p.to], [m(dayTh(START)), m(new Date(dayTh(START).getTime() + DAY))], "รอบกลางวัน");
    const S = addMin(START, 9 * 60), E = addMin(S, 240); const p2 = parse(await qrOf(await buy(await mkEvent(u, S, E)))); ok(p2.from <= m(S) && p2.to >= m(E) && p2.to - p2.from <= 2880, `รอบข้ามคืน ${p2.from}–${p2.to}`);
    const o3 = await buy(await mkEvent(u)); await pool.query(`UPDATE "TicketAdmission" SET "validFrom" = $1, "validTo" = $2 WHERE "orderId" = $3`, [START, addMin(START, 1440 * 5), o3.id]); const p3 = parse(await qrOf(o3)); eq([p3.from, p3.to], [m(START), m(addMin(START, 1440 * 5))], "ไม่ระบุวัน");
  });
  await st("Q-17", "จำนวนคำสั่ง SQL ของหน้าออเดอร์ไม่โตตามจำนวนตั๋ว (1 ใบ เทียบ 12 ใบ)", async () => { needSetup(); needQr(); const { u, ev, o } = await fresh(); const o2 = await buy(ev, 12); await qrOf(o); eq((await tix(o2)).filter((x) => typeof x.qrText === "string").length, 12, "qrText ครบ"); const a = await countSql(() => tix(o)), b = await countSql(() => tix(o2)); ok(a > 0 && a === b, `1 ใบ ${a} · 12 ใบ ${b} (${u.slice(-4)})`); });
  groupLine("Q");

  // ═══════════════ R ═══════════════
  console.log("\n── R: หมุน/เพิกถอนกุญแจ ──");
  const rot = (u: string, revokeOld: boolean, who?: string) => call(fac("rotateTicketQrKeyAs"), A(u, who), { unitId: u, revokeOld });
  await st("R-1", "หมุนปกติ ⇒ QR ใหม่ใช้กุญแจรุ่น 2 · QR เก่ายังเข้าได้ · กุญแจลับดอกเก่าถูกล้าง", async () => { needSetup(); needQr(); const { u, o } = await fresh(2); const old = await qrOf(o, 0); const r = await rot(u, false); ok(r.ok === true, fmt(r)); const n = await qrOf(o, 1); eq([parse(old).kid, parse(n).kid, (await scan(u, old)).ok, (await scan(u, n)).ok], [1, 2, true, true], "ผล"); eq((await keysIn(u)).map((k) => [k.rev, k.status, k.secretBox === null]), [[1, "VERIFY", true], [2, "SIGNING", false]], "แถว"); });
  await st("R-2", "ลายเซ็นของกุญแจเก่าห้ามอ้างเป็นรุ่นใหม่ (แก้เลขรุ่นกุญแจในหัว) ⇒ NOT_FOUND", async () => { needSetup(); needQr(); const { u, o } = await fresh(); const old = await qrOf(o); await rot(u, false); const f = old.split("."); f[1] = "2"; eq((await scan(u, f.join("."))).code, "NOT_FOUND", "ผล"); });
  await st("R-3", "เพิกถอน (กุญแจหลุด) ⇒ QR ของทุกดอกก่อนหน้า QR_STALE entries 0 · เปิดหน้าใหม่ได้ QR ที่เข้าได้ · รหัสเปล่ายังเข้าได้", async () => { needSetup(); needQr(); const { u, o } = await fresh(3); const q1 = await qrOf(o, 0); await rot(u, false); const q2 = await qrOf(o, 1); const r = await rot(u, true); ok(r.ok === true, fmt(r)); eq([(await scan(u, q1)).code, (await scan(u, q2)).code, (await adms(o)).map((a) => a.entries)], ["QR_STALE", "QR_STALE", [0, 0, 0]], "เก่า"); eq([(await scan(u, await qrOf(o, 0))).ok, (await scan(u, (await adms(o))[2].code)).ok], [true, true], "ใหม่ + รหัสเปล่า"); });
  await st("R-4", "หมุน 4 คำสั่งพร้อมกัน ⇒ ไม่มี THROW · เหลือกุญแจลงนามดอกเดียว · เลขรุ่นไม่ซ้ำ · QR ออกได้", async () => { needSetup(); needQr(); const { u, o } = await fresh(); await qrOf(o); const rs = await Promise.all([1, 2, 3, 4].map(() => rot(u, false))); ok(rs.every((r) => r.ok === true || (r.ok === false && r.code === "BUSY")) && rs.some((r) => r.ok === true), fmt(rs)); const ks = await keysIn(u); eq([ks.filter((k) => k.status === "SIGNING").length, new Set(ks.map((k) => k.rev)).size === ks.length, ks.length], [1, true, 1 + rs.filter((r) => r.ok === true).length], "แถว"); eq((await scan(u, await qrOf(o))).ok, true, "QR"); });
  await st("R-5", "หมุน ⇒ audit 1 แถวผู้กระทำถูกคน · ไม่มีกุญแจ/กล่องใน audit และในผลที่คืน · ช่องแปลกปลอม/ไม่ระบุ revokeOld ⇒ VALIDATION", async () => {
    needSetup(); needQr(); const { u, o } = await fresh(); await qrOf(o); const r = await rot(u, true, "mg"); const au = await q<{ actorId: string; t: string }>(`SELECT "actorId", row_to_json(a)::text t FROM "AuditLog" a WHERE "tenantId" = $1 AND "unitId" = $2 AND action = 'ticket.qr.keyRotate'`, [tA, u]); eq(au.map((x) => x.actorId), [U.mg], "audit"); const ks = await keysIn(u); const all = `${au[0]?.t}${JSON.stringify(r)}`; ok(!ks.some((k) => all.includes(k.publicKey) || (k.secretBox && all.includes(k.secretBox))), "มีกุญแจใน audit/ผล");
    eq([(await call(fac("rotateTicketQrKeyAs"), A(u), { unitId: u })).code, (await call(fac("rotateTicketQrKeyAs"), A(u), { unitId: u, revokeOld: true, x: 1 })).code], ["VALIDATION", "VALIDATION"], "รูปอินพุต");
  });
  groupLine("R");

  // ═══════════════ L ═══════════════
  console.log("\n── L: ลิงก์ตั๋วจากร้าน ──");
  const link = (o: Od, extra: Rec = {}, who?: string) => call(fac("ticketOrderLinkAs"), A(o.u, who), { unitId: o.u, orderId: o.id, ...extra });
  const tokOf = (r: Rec): string => { ok(r.ok === true && typeof r.path === "string", `ลิงก์ ${fmt(r)}`); return String(r.path).split("/").pop() ?? ""; };
  const openL = (u: string, token: unknown, o: { ip?: string; now?: Date } = {}) => call(fn(TB.mod, "loadTicketLink"), { tenantSlug: tSlug[UN[u].t], unitSlug: UN[u].slug, ip: o.ip ?? newIp(), cookies: {}, token }, o.now ? { now: o.now } : undefined);
  const NFR = { ok: false, code: "NOT_FOUND", setCookies: [] };
  await st("L-1", "ออกลิงก์ออเดอร์หน้าร้านที่จ่ายแล้ว ⇒ เส้นทาง /s/<ร้าน>/<หน่วย>/ticket/l/<token> (ไม่มีโดเมน) + expiresAt · เรียกซ้ำได้เส้นทางเดิม · เปิดได้โดยไม่มีคุกกี้", async () => {
    needSetup(); needLink(); const o = await buy(await mkEvent(uA), 2); const a = await link(o), b = await link(o); const t = tokOf(a); eq([a.path, a.path === b.path, t.length >= 43], [`/s/${tSlug[tA]}/${UN[uA].slug}/ticket/l/${t}`, true, true], "เส้นทาง"); ok(Date.parse(String(a.expiresAt)) > START.getTime(), "expiresAt"); const v = await openL(uA, t); eq([v.ok, asArr(asRec(v.order)?.tickets).map((x) => x.code).sort()], [true, (await adms(o)).map((x) => x.code).sort()], fmt(v));
  });
  await st("L-2", "ฐานเก็บเฉพาะ sha256 ของ token: ไม่มี token ดิบในแถวออเดอร์ / audit / outbox ของร้าน", async () => {
    needSetup(); needLink(); const o = await buy(await mkEvent(uA)); const t = tokOf(await link(o)); const row = (await q<{ h: string; j: string }>(`SELECT "linkTokenHash" h, row_to_json(o)::text j FROM "TicketOrder" o WHERE id = $1`, [o.id]))[0]; eq([row.h, row.j.includes(t)], [sha256(t), false], "แถว");
    for (const tb of ["AuditLog", "OutboxEvent"]) eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "${tb}" x WHERE "tenantId" = $1 AND position($2 in row_to_json(x)::text) > 0`, [tA, t]))[0].n, 0, tb); eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2 AND action = 'ticket.order.link'`, [tA, o.id]))[0].n, 1, "audit การออกลิงก์");
  });
  await st("L-3", "หน้าลิงก์ = ดูตั๋วอย่างเดียว: ชุดคีย์เคร่ง · ไม่มีชื่อ เบอร์ (รวมปิดบัง) ราคา เงื่อนไข สลิป id ภายใน · ไม่ตั้งคุกกี้", async () => {
    needSetup(); needLink(); const o = await buy(await mkEvent(uA)); const v = await openL(uA, tokOf(await link(o))); ok(v.ok === true, fmt(v)); keysEq(v, ["ok", "order", "setCookies"], "ผล"); eq(v.setCookies, [], "คุกกี้"); keysEq(v.order, ["serverNow", "code", "status", "eventName", "session", "tickets"], "order"); const j = JSON.stringify(v); eq([NAME, PHONE, "4567", "35000", o.id, uA, tA, o.token].filter((x) => j.includes(x)), [], "รั่ว"); for (const x of asArr(asRec(v.order)?.tickets)) keysEq(x, ["code", "typeName", "status"], "ตั๋ว (สวิตช์ QR ปิด)");
  });
  await st("L-4", "ออกใหม่ (renew) ⇒ token ใหม่ใช้ได้ · เก่าตายทันที รูปเดียวกับไม่มีจริง", async () => { needSetup(); needLink(); const o = await buy(await mkEvent(uA)); const a = tokOf(await link(o)), b = tokOf(await link(o, { renew: true })); ok(a !== b, "token เดิม"); eq([(await openL(uA, b)).ok, await openL(uA, a)], [true, NFR], "ผล"); });
  await st("L-5", "เพิกถอน ⇒ เปิดไม่ได้ แฮชถูกล้าง · เพิกถอนซ้ำไม่ล้ม · ออกอีกครั้งได้ token ที่ไม่ซ้ำของเดิม และของเดิมไม่ฟื้น", async () => { needSetup(); needLink(); const o = await buy(await mkEvent(uA)); const a = tokOf(await link(o)); const rv = () => call(fac("revokeTicketOrderLinkAs"), A(uA), { unitId: uA, orderId: o.id }); eq([(await rv()).ok, (await rv()).ok, (await q(`SELECT "linkTokenHash" h FROM "TicketOrder" WHERE id = $1`, [o.id]))[0].h, await openL(uA, a)], [true, true, null, NFR], "ผล"); const b = tokOf(await link(o)); eq([b !== a, (await openL(uA, b)).ok, (await openL(uA, a)).ok], [true, true, false], "ออกใหม่"); });
  await st("L-6", "หมดอายุ: ก่อน expiresAt 1 นาที เปิดได้ · ถึง expiresAt ⇒ NOT_FOUND รูปเดียว · expiresAt อยู่หลังรอบจบ ≤ 48 ชม.", async () => { needSetup(); needLink(); const o = await buy(await mkEvent(uA)); const r = await link(o); const t = tokOf(r), x = new Date(String(r.expiresAt)); eq([(await openL(uA, t, { now: addMin(x, -1) })).ok, await openL(uA, t, { now: x })], [true, NFR], "ผล"); const end = addMin(START, 120).getTime(); ok(x.getTime() >= end && x.getTime() - end <= 2 * DAY, `expiresAt ${x.toISOString()}`); });
  await st("L-7", "ยังไม่จ่าย/ยกเลิกแล้ว ⇒ STATE_CONFLICT ไม่เขียนแฮช · ออกลิงก์แล้วออเดอร์ถูกยกเลิก ⇒ ลิงก์ NOT_FOUND", async () => { needSetup(); needLink(); const ev = await mkEvent(uA); const p = await buy(ev, 1, false); eq([(await link(p)).code, (await q(`SELECT "linkTokenHash" h FROM "TicketOrder" WHERE id = $1`, [p.id]))[0].h], ["STATE_CONFLICT", null], "PENDING"); const o = await buy(ev); const t = tokOf(await link(o)); await svc("cancelOrder")(C(uA), o.id); eq([await openL(uA, t), (await link(o)).code], [NFR, "STATE_CONFLICT"], "ยกเลิก"); });
  await st("L-8", "ใช้กับหน่วยอื่น/ร้านอื่น · token สุ่ม/สั้น/ยาว/ไม่ใช่ข้อความ/แฮชในฐาน/token หน้าออเดอร์ ⇒ NOT_FOUND ทุกไบต์", async () => { needSetup(); needLink(); const o = await buy(await mkEvent(uA)); const t = tokOf(await link(o)); const r = [await openL(uA2, t), await openL(uB, t), await openL(uA, randomBytes(32).toString("base64url")), await openL(uA, "x"), await openL(uA, "a".repeat(5000)), await openL(uA, { a: 1 }), await openL(uA, sha256(t)), await openL(uA, o.token)]; eq(r, Array(r.length).fill(NFR), "ผล"); eq((await openL(uA, t)).ok, true, "ตัวควบคุม"); });
  await st("L-9", "token ลิงก์ทำรายการแทนผู้ซื้อไม่ได้: หน้าออเดอร์ (publicOrderOf) และยกเลิก (cancelPublicOrder) ⇒ NOT_FOUND", async () => { needSetup(); needLink(); const o = await buy(await mkEvent(uA)); const t = tokOf(await link(o)); eq([(await call(fac("publicOrderOf"), C(uA), t)).code, (await call(fac("cancelPublicOrder"), C(uA), { token: t })).code], ["NOT_FOUND", "NOT_FOUND"], "ผล"); });
  await st("L-10", "เปิดลิงก์ (GET ตัวอย่างในแชต) ไม่เปลี่ยนออเดอร์/ตั๋ว · สวิตช์ QR เปิด ⇒ ตั๋วในลิงก์มี qrText ที่เช็กอินผ่าน", async () => { needSetup(); needLink(); needQr(); const { u, o } = await fresh(); const t = tokOf(await link(o)); const snap = () => q(`SELECT xmin::text x FROM "TicketOrder" WHERE id = $1 UNION ALL SELECT xmin::text FROM "TicketAdmission" WHERE "orderId" = $1`, [o.id]); const a = await snap(); await openL(u, t); const v = await openL(u, t); eq(await snap(), a, "แถวเปลี่ยน"); eq((await scan(u, String(asArr(asRec(v.order)?.tickets)[0]?.qrText))).ok, true, "QR"); });
  await st("L-11", "ไม่มี SESSION_SECRET ⇒ ออกลิงก์ไม่ได้ (UNAVAILABLE) ไม่เขียนฐาน ไม่มีกุญแจสำรอง", async () => { needSetup(); needLink(); const o = await buy(await mkEvent(uA)); delete process.env.SESSION_SECRET; let r: Rec; try { r = await link(o); } finally { process.env.SESSION_SECRET = savedSecret; } eq([r.ok, r.code, (await q(`SELECT "linkTokenHash" h FROM "TicketOrder" WHERE id = $1`, [o.id]))[0].h], [false, "UNAVAILABLE", null], fmt(r)); });
  await st("L-12", "ถังอ่านต่อ IP เดิมครอบหน้าลิงก์: ยิงเกินเพดาน TICKET_READ_LIMIT จาก IP เดียว ⇒ RATE_LIMITED · IP อื่นเปิดได้", async () => { needSetup(); needLink(); const o = await buy(await mkEvent(uA)); const t = tokOf(await link(o)); const lim = Number(asRec((await tryImport("@/lib/platform/ticket-buy-core")).mod?.TICKET_READ_LIMIT)?.limit); ok(lim > 0 && lim <= 1000, `เพดาน ${lim}`); const ip = newIp(); let last: Rec = {}; for (let i = 0; i <= lim; i++) last = await openL(uA, t, { ip }); eq([last.code, (await openL(uA, t)).ok], ["RATE_LIMITED", true], fmt(last)); });
  groupLine("L");

  // ═══════════════ X N I ═══════════════
  console.log("\n── X/N/I ──");
  await st("X-1", "ไฟล์ส่งออกข้อมูลร้าน: แถวออเดอร์/ตั๋ว/กุญแจยังอยู่ครบ แต่ไม่มีแฮชลิงก์ · กล่องกุญแจลับ · ชื่อช่องทั้งสอง", async () => {
    needSetup(); needQr(); needLink(); const t = rid("tX"); tSlug[t] = `${SLUG}x-${STAMP}`; await insertRow("Tenant", { id: t, name: "ส่งออก", slug: tSlug[t], updatedAt: new Date() }); tenantIds.push(t); const uid = rid("ux"); await insertRow("User", { id: uid, email: `${EMAIL_PREFIX}x-${STAMP}@example.test`, name: "x", updatedAt: new Date() }); await insertRow("Membership", { id: rid("mx"), userId: uid, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    const u = await mkUnit("x", t); ok((await call(SET.mod?.setSettings as AnyFn, { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: uid }, { tenantId: t }, [{ key: S5.qr, scope: "UNIT", scopeId: u, value: true }], { ackLegalWarn: true })).ok === true, "สวิตช์"); const o = await buy(await mkEvent(u)); await qrOf(o); ok((await call(fac("ticketOrderLinkAs"), { tenantId: t, actorUserId: uid }, { unitId: u, orderId: o.id })).ok === true, "ลิงก์");
    const h = String((await q(`SELECT "linkTokenHash" h FROM "TicketOrder" WHERE id = $1`, [o.id]))[0].h); const k = (await keysIn(u))[0]; const s = String(await (PDPA.mod?.exportTenantData as AnyFn)(t)); const d = asRec(asRec(JSON.parse(s))?.data) ?? {}; eq([asArr(d.TicketOrder).length, asArr(d.TicketAdmission).length, asArr(d.GateSigningKey).length], [1, 1, 1], "แถว"); eq([h, String(k.secretBox), '"linkTokenHash"', '"secretBox"'].filter((x) => s.includes(x) || s.includes(JSON.stringify(x).slice(1, -1))), [], "ความลับในไฟล์");
  });
  await st("N-1", "ข้อความ QR เก่า (err.QR_STALE) มีครบสองภาษา ไม่ว่าง · อังกฤษไม่มีอักษรไทย · ไม่มีชื่อแบรนด์เก่า", () => { const g = (l: string) => asRec(asRec(asRec(JSON.parse(readFileSync(join(ROOT, `src/messages/${l}/ticket.json`), "utf8")))?.err)?.QR_STALE); const th = g("th"), en = g("en"); if (!th && !en) throw new NotBuilt("ยังไม่มีข้อความ err.QR_STALE"); ok(th?.title && th?.hint && en?.title && en?.hint, "ไม่ครบ"); ok(/[ก-๙]/.test(String(th?.title)) && !/[ก-๙]/.test(JSON.stringify(en)), "ภาษา"); ok(!/shark|leka/i.test(JSON.stringify([th, en])), "ชื่อเก่า"); });
  await st("I-1", "ข้อคงที่ตัวนับ I-1/I-1c ตรงทุกงานที่ชุดนี้แตะ", async () => { needSetup(); const bad: string[] = []; for (const e of touchedEvents) { const b = await balance(e); if (b.length && !(b.length === 1 && b[0].startsWith("ไม่มีแถว"))) bad.push(`${e.slice(-6)}: ${b.join(" ")}`); } eq(bad, [], "ทุกงาน"); });

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) { record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1; }
finally {
  if (savedSecret !== undefined) process.env.SESSION_SECRET = savedSecret; if (savedBox !== undefined) process.env[BOXENV] = savedBox;
  try { await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'ticket:%' AND "createdAt" >= $1`, [runStart]); } catch (e) { console.log(`  ⚠️ ลบถัง: ${errMsg(e)}`); }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = (await q<{ n: number }>(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0].n; if (left) console.log(`  ⚠️ ร้านค้าง ${left}`); } catch { /* */ }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
console.log(`\n===== QC TRIPS K1.4 a1 · QR ลงลายเซ็น + ลิงก์ตั๋ว =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP") })}`);
process.exit(exitCode);
