// QC — TRIPS K1.3 รอบ c (เต็ม · เงิน) = สลิปโอนของออเดอร์ตั๋วออนไลน์: «ticket/slip.ts» submitTicketSlip + onTicketSlipApproved · consumer payment.slip.approved ชั้นนอก
// oracle ของผู้เขียนข้อสอบรอบ 0 — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// สัญญา: ledger/trips-briefs/K1.3.md §3.7 (ร่าง 3 · ผู้ตรวจใบ c) · ผลตรวจใบ + คำถามที่รอผู้คุม: ledger/trips-briefs/K1.3c-review.md (ข้อที่อิงคำแนะนำของคำถามมีป้าย Qn)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.3c.mts · เลือกข้อ: … with-gate-lock.sh env K13_ONLY=M,R-1 pnpm exec tsx …
//
// กลุ่ม: PC ตัวควบคุมบวก · G golden (เขียวก่อน/หลัง — กันถอยระบบอื่น) · D โดเมน/ทะเบียน · U ทางส่งสลิป · A อนุมัติ ⇒ จ่าย · M เงินผิดปกติ · R แข่ง/ลองใหม่ · X ข้ามระบบใน event เดียว · P ข้อมูลบุคคล · I ตัวนับ
// NOTBUILT: ข้อของใหม่ตั้งฟิกซ์เจอร์จริงก่อน แล้วจึง 🚧 เมื่อยังไม่มี `ticket/slip` หรือ slip-shared ยังไม่รู้จัก TICKET · หลังสร้างต้องเขียวทุกข้อ
//
// ═══ ตัวกลายพันธุ์ที่ชุดนี้ต้องจับ (ผู้คุมพิสูจน์กัดหลังสร้าง) ═══
// MU-1  อนุมัติบางส่วนก็ markPaid                                  ⇒ M-1
// MU-2  "ไม่ claimed ∧ PAID" ⇒ DUPLICATE โดยไม่ดูว่าสลิปนี้เองเป็นผู้จ่าย ⇒ A-4 A-5 R-4 R-5
// MU-3  ไม่ตรวจอีเวนต์/รอบ CANCELLED ก่อนจ่าย                        ⇒ M-6 M-7
// MU-4  ไม่ส่ง tender PROMPTPAY                                     ⇒ A-1 A-3
// MU-5  เชื่อ payload (domain/unitId/amount) แทนแถวสลิปในฐาน          ⇒ A-7 A-8 G-2
// MU-6  หาออเดอร์จาก refId โดยไม่ผูกร้าน+หน่วยของสลิป                 ⇒ A-8
// MU-7  กลืน error ของ markPaid (ไม่ throw ⇒ คิวไม่ลองใหม่)            ⇒ R-4
// MU-8  audit paidBySlip เขียนนอกธุรกรรมของ claim                    ⇒ R-5
// MU-9  ต่อ consumer ด้วย compose/แทนที่ แทน bothMain                 ⇒ X-1 X-2
// MU-10 paidAfterCancel ไม่มีคีย์ต่อสลิป                              ⇒ M-3 M-4 M-5
// MU-11 ส่งสลิปโดยไม่ดูสวิตช์ / ต้นทาง STAFF / ออเดอร์จบแล้ว            ⇒ U-1 U-3 U-4
// MU-12 กุญแจกันซ้ำสุ่มทุกครั้ง                                      ⇒ U-6
// MU-13 ผลส่งสลิป/ตัวอ่านออเดอร์คืน id ภายใน                          ⇒ U-2 U-8
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.3c";
loadTripsQcEnv(LABEL);
// ตัวต่อตรวจสลิปจำลอง (FAKE · เปิดเฉพาะนอก production) + กุญแจสุ่มของรอบนี้ (ไม่อ่าน/ไม่เขียน .env)
process.env.INTEGRATIONS_FAKE = "1";
process.env.INTEGRATIONS_CREDENTIALS_KEY = randomBytes(32).toString("hex");
if ((process.env.SESSION_SECRET ?? "").length < 32) process.env.SESSION_SECRET = randomBytes(32).toString("hex");
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));
pg.types.setTypeParser(1082, (s: string) => s);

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
const ONLY = (process.env.K13_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (ONLY.length && !id.startsWith("PC-") && !ONLY.some((p) => id === p || id.startsWith(`${p}-`))) { record(id, name, "SKIP", "K13_ONLY"); return; }
  try { await fn(); record(id, name, "PASS", ""); }
  catch (e) { record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.split("-")[0] === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `k13c_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck13c${hex(6)}`;
const SLUG = "trips-k13c-", EMAIL_PREFIX = "trips-k13c-";
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── ตัวดัก SQL ของแอป (Prisma adapter-pg → pg.Client.prototype.query · แบบ k1.3a2 · ตัวควบคุมบวก PC-4): จดคำสั่ง + ฉีดความล้มเหลว ──
type Sql = { text: string; vals: unknown[] };
let sqlTap: ((q: Sql) => void) | null = null;
let sqlFault: ((q: Sql) => boolean) | null = null;
{
  const proto = (pg.Client as unknown as { prototype: Rec }).prototype;
  const orig = proto.query as AnyFn;
  proto.query = function (this: unknown, ...a: unknown[]) {
    if (sqlTap || sqlFault) {
      const c = a[0] as { text?: unknown; values?: unknown } | string;
      const text = typeof c === "string" ? c : String(c?.text ?? "");
      const vals = Array.isArray(a[1]) ? a[1] : typeof c === "object" && Array.isArray(c?.values) ? (c.values as unknown[]) : [];
      sqlTap?.({ text, vals });
      if (sqlFault?.({ text, vals })) {
        // แก้เชิงกลไก (ผู้สร้าง c1): นอกธุรกรรม pg.Pool เรียก client.query แบบ callback ⇒ ต้องส่ง error ทาง callback (เดิมนับ hit แต่ไม่ล้มจริง)
        const cb = a[a.length - 1], err = new Error("qc_k13c_injected");
        if (typeof cb !== "function") return Promise.reject(err);
        process.nextTick(cb as AnyFn, err); return undefined;
      }
    }
    return orig.apply(this, a);
  };
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 40 });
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
const dropSql: string[] = [];

// ── ข้อคงที่ I-1/I-1c (สำเนาจาก qc-trips-k1.2a4 :149–:175 · นิยามเดียวกัน) ──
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

let exitCode = 1;
const appMods: Rec[] = [];
const touchedEvents: string[] = [];
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SYS = await tryImport("@/lib/modules/system/service");
  const SET = await tryImport("@/lib/core/settings");
  const REG = await tryImport("@/lib/core/settings/registry");
  const PB = await tryImport("@/lib/modules/ticket/public-buy");
  const SLP = await tryImport("@/lib/modules/ticket/slip"); // ← ของใหม่ (รอบ c)
  const SV = await tryImport("@/lib/payment/slip-verify");
  const SSH = await tryImport("@/lib/payment/slip-shared");
  const OC = await tryImport("@/lib/outbox-consumers");
  const BKD = await tryImport("@/lib/modules/booking/deposit");
  const DRP = await tryImport("@/lib/platform/dorm-pay");
  const HTW = await tryImport("@/lib/platform/hotel-web");
  const INT = await tryImport("@/lib/core/integrations");
  const prisma = DBI.mod?.prisma;
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n] ?? FAC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "VOID", v: fmt(r) }; } catch (e) { if (e instanceof AssertFail || e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e), code: String(asRec(e)?.code ?? "") }; } };
  const svc = (n: string, ...a: unknown[]) => call(svcFn(n), ...a);
  const sellable = (): Rec => { const s = asRec(FAC.mod?.ticketSellable); if (!s) throw new AssertFail("ไม่มี ticketSellable"); return s; };
  const sm = async (m: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await (sellable()[m] as AnyFn).apply(sellable(), a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  /** ของใหม่รอบ c ครบไหม (เรียกหลังตั้งฟิกซ์เจอร์แล้วเสมอ ⇒ รอบ 0 พิสูจน์ว่าฟิกซ์เจอร์รันได้จริง) */
  const builtWhy = (): string => {
    if (!SLP.mod) return `ไม่มี ticket/slip (${SLP.err.slice(0, 80)})`;
    const d = SSH.mod?.isSlipDomain as AnyFn | undefined;
    if (d?.("TICKET") !== true) return "slip-shared ยังไม่รู้จัก domain TICKET";
    return "";
  };
  const needBuilt = () => { const w = builtWhy(); if (w) throw new NotBuilt(w); };
  const pb = (n: string, ...a: unknown[]): Promise<Rec> => { const f = PB.mod?.[n] ?? FAC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`public-buy ไม่มี ${n}`); return call(f as AnyFn, ...a); };

  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "ฐานต่อได้ · seed · โมดูลตั๋ว/สลิปกลาง/consumer ของจองคิว หอ โรงแรม โหลดได้", async () => {
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "seed");
    ok(SVC.mod && FAC.mod && SYS.mod && SET.mod && REG.mod && PB.mod && SV.mod && SSH.mod && OC.mod && BKD.mod && DRP.mod && HTW.mod && INT.mod && prisma, [SVC, FAC, SYS, SET, REG, PB, SV, SSH, OC, BKD, DRP, HTW, INT, DBI].map((m) => m.err).join(" "));
    console.log(`     ℹ️ สถานะของใหม่: ${builtWhy() || "สร้างแล้ว"}`);
  });

  // ── ร้าน/หน่วย/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB");
  const uA = rid("uA"), uPos = rid("uPos"), uSh = rid("uSh"), uB = rid("uB"), uAu = rid("uAu"); // uAu = หน่วยต่อตัวตรวจสลิป FAKE + อนุมัติอัตโนมัติ
  let posA = "", posS = "";
  let setupErr = ""; const U: Record<string, string> = {};
  try {
    await insertRow("Tenant", { id: tA, name: "ทดสอบ K1.3c", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    await insertRow("Tenant", { id: tB, name: "ทดสอบ K1.3c ร้าน B", slug: `${SLUG}b-${STAMP}`, updatedAt: new Date() }); tenantIds.push(tB);
    for (const [id, tag, t] of [[uA, "a", tA], [uPos, "pos", tA], [uSh, "sh", tA], [uAu, "au", tA], [uB, "b", tB]] as const) await insertRow("BusinessUnit", { id, tenantId: t, type: "TICKET", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    for (const [tag, t] of [["oa", tA], ["ob", tB]] as const) {
      const id = rid(`u${tag}`); U[tag] = id;
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    }
    await insertRow("PaymentProfile", { id: rid("pp"), tenantId: tA, promptpayId: "0812345678", displayName: "ร้านทดสอบ K13", updatedAt: new Date() });
    await insertRow("PaymentProfile", { id: rid("ppb"), tenantId: tB, promptpayId: "0898765432", displayName: "ร้านทดสอบ K13 B", updatedAt: new Date() });
    const sys = SYS.mod ?? {};
    posA = String(asRec(await (sys.createSystem as AnyFn)(tA, "POS", "POS ตั๋ว K13"))?.id ?? "");
    await (sys.linkUnit as AnyFn)(tA, posA, uPos);
    posS = String(asRec(await (sys.createSystem as AnyFn)(tA, "POS", "POS บังคับกะ K13"))?.id ?? "");
    await pool.query(`UPDATE "AppSystem" SET settings = $2::jsonb WHERE id = $1`, [posS, JSON.stringify({ pos: { shift: { required: { otherSources: true } } } })]);
    await (sys.linkUnit as AnyFn)(tA, posS, uSh);
    ok(posA && posS, "ระบบ POS");
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, setupErr);
  const tenantOf = (unitId: string) => (unitId === uB ? tB : tA);
  const C = (unitId = uA) => ({ tenantId: tenantOf(unitId), unitId });
  const as = (u = "oa") => ({ tenantId: u === "ob" ? tB : tA, actorUserId: U[u] });
  const START = new Date(Math.ceil((Date.now() + 30 * DAY) / 3_600_000) * 3_600_000);
  type Ev = { id: string; types: string[]; s: string; unitId: string };
  const mkEvent = async (name: string, o: { unitId?: string; quota?: number; price?: number; nTypes?: number; extraSessions?: number } = {}): Promise<Ev> => {
    const unitId = o.unitId ?? uA; const ctx = C(unitId);
    const ev = asRec(await svcFn("createEvent")(ctx, { name, startAt: START, endAt: addMin(START, 120) })) ?? {}; const id = String(ev.id);
    const types: string[] = [];
    for (let i = 0; i < (o.nTypes ?? 1); i++) types.push(String((asRec(await svcFn("addTicketType")(ctx, id, { name: `${name} ${i}`, priceSatang: o.price ?? 35_000, quota: o.quota ?? 50 })) ?? {}).id));
    if ((o.extraSessions ?? 0) > 0) {
      await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "endsAt", "localDate", status, sold, held, reserved, version, "createdAt", "updatedAt")
        SELECT $1 || g, $2, $3, $4, $5::timestamp + make_interval(hours => g), $5::timestamp + make_interval(hours => g, mins => 60),
               ((($5::timestamp + make_interval(hours => g)) AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date, 'OPEN', 0, 0, 0, 0, now(), now()
          FROM generate_series(1, $6::int) g`, [rid("s"), tenantOf(unitId), unitId, id, START, o.extraSessions]);
    }
    await svcFn("publishEvent")(ctx, id);
    const s = (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 ORDER BY "startsAt", id LIMIT 1`, [id]))[0]?.id ?? "";
    touchedEvents.push(id);
    return { id, types, s, unitId };
  };
  const setActor = () => ({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa });
  const setSwitch = async (key: string, scope: "UNIT" | "PRODUCT", scopeId: string, value: boolean, tenantId = tA): Promise<Rec> =>
    asRec(await (SET.mod?.setSettings as AnyFn)(tenantId === tB ? { ...setActor(), userId: U.ob } : setActor(), { tenantId }, [{ key, scope, scopeId, value }], { ackLegalWarn: true })) ?? {};
  const onlineOn = async (unitId = uA, v = true) => { const r = await setSwitch("ticket.sell.onlineEnabled", "UNIT", unitId, v, tenantOf(unitId)); ok(r.ok === true, `ตั้งสวิตช์ ${fmt(r)}`); };
  // ctx ของ si
  const sctx = (unitId = uA, ch = "COUNTER", now?: Date) => ({ tenantId: tenantOf(unitId), unitId, channel: ch, actor: { kind: "STAFF", userId: U.oa }, ...(now ? { now } : {}), locale: "th" });
  const pctx = (ck: string, unitId = uA, ch = "WEB", now?: Date) => ({ tenantId: tenantOf(unitId), unitId, channel: ch, actor: { kind: "PUBLIC", clientKey: ck }, ...(now ? { now } : {}), locale: "th" });
  const line = (ev: Ev, slotId: string, pax: [string, number][]) => ({ productKind: "TICKET", unitId: ev.unitId, productId: ev.id, slotId, pax: pax.map(([paxTypeId, qty]) => ({ paxTypeId, qty })) });
  const holdOf = async (ctx: Rec, ev: Ev, qty = 2, o: { key?: string; type?: string; slot?: string } = {}) => {
    const lines = [line(ev, o.slot ?? ev.s, [[o.type ?? ev.types[0], qty]])];
    const qq = await sm("quote", ctx, { lines }); const quoteId = String(asRec(qq.value)?.quoteId ?? "");
    const h = await sm("hold", ctx, { quote: { lines }, quoteId, idempotencyKey: o.key ?? ikey() });
    return { qq, quoteId, h, holdId: String((asRec(h.value)?.holdIds as unknown[] | undefined)?.[0] ?? ""), lines };
  };
  const BUYER = "สมชาย ทดสอบลับ", PHONE = "0812345678";
  const confirmOf = (ctx: Rec, holdId: string, quoteId: string, booker: Rec = { name: BUYER, phone: PHONE }, key = ikey()) =>
    sm("confirm", ctx, { holdIds: [holdId], idempotencyKey: key, quoteId, booker, pay: { method: "PAY_NOW" } });
  const refOf = (r: Rec) => asArr(r.value)[0] ?? {};
  /** ออเดอร์ sellable (STAFF หรือ PUBLIC) PENDING ผูก hold */
  const siOrder = async (ctx: Rec, ev: Ev, qty = 2) => {
    const h = await holdOf(ctx, ev, qty); ok(h.h.ok === true, `hold ${fmt(h.h)}`);
    const c = await confirmOf(ctx, h.holdId, h.quoteId); ok(c.ok === true, `confirm ${fmt(c)}`);
    return { holdId: h.holdId, orderId: String(refOf(c).bookingId), token: String(refOf(c).publicToken ?? "") };
  };
  const pubOrder = async (ev: Ev, qty = 2, ck = `ck-${hex(4)}`) => { await onlineOn(ev.unitId); return { ck, ...(await siOrder(pctx(ck, ev.unitId), ev, qty)) }; };
  const expire = async (now = new Date()) => asRec(await (FAC.mod?.expireHolds as AnyFn)(prisma, now)) ?? {};
  const expireHold = async (holdId: string) => { await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() - interval '2 seconds' WHERE id = $1`, [holdId]); };
  const holdRow = async (id: string) => (await q<{ status: string; releasedReason: string | null; expiresAt: Date; capKeyHash: string; idempotencyKey: string; orderId: string | null; channel: string }>(`SELECT status, "releasedReason", "expiresAt", "capKeyHash", "idempotencyKey", "orderId", channel FROM "TicketHold" WHERE id = $1`, [id]))[0];
  const ordRow = async (id: string) => (await q<{ status: string; buyerName: string; buyerPhone: string | null; partyId: string | null; channel: string; publicToken: string | null; publicTokenHash: string | null; totalSatang: number }>(`SELECT status::text AS status, "buyerName", "buyerPhone", "partyId", channel, "publicToken", "publicTokenHash", "totalSatang" FROM "TicketOrder" WHERE id = $1`, [id]))[0];
  const admSt = async (orderId: string) => (await q<{ status: string }>(`SELECT status::text AS status FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY id`, [orderId])).map((r) => r.status);
  const star = async (sid: string, t: string) => (await q<{ sold: number; held: number }>(`SELECT sold, held FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [sid, t]))[0];
  const payTypes = async (orderId: string, tenantId = tA) => (await q<{ type: string; shiftId: string | null; status: string }>(`SELECT p.type::text AS type, s."shiftId", s.status::text AS status FROM "PosPayment" p JOIN "PosSale" s ON s.id = p."saleId" WHERE s."tenantId" = $1 AND s."idempotencyKey" = $2 ORDER BY p.id`, [tenantId, `ticket-sale-${orderId}`]));
  const markPaid = (unitId: string, orderId: string, out?: Rec, opts?: Rec) => call(svcFn("markPaid"), C(unitId), orderId, out, ...(opts ? [opts] : []));
  const markPaidAs = (unitId: string, orderId: string) => svc("markPaidAs", as(), { unitId, orderId });
  const bal = async (ev: Ev) => eq(await balance(ev.id), [], "I-1/I-1c");

  // ═══════════════ ตัวช่วยของรอบ c ═══════════════
  /** Q1 (OQ286 ผู้คุมตัดสิน): null = ตามใบเดิม "ไม่ยืด hold" · ตัวเลข = ส่งสลิปแล้ว hold ACTIVE ยืดเป็นอย่างน้อย N นาทีจากเวลาส่ง ครั้งเดียว (ORACLE-EDIT บรรทัดเดียว) */
  const SLIP_HOLD_EXTEND_MIN: number | null = 120;
  const EV_PAC = "ticket.order.paidAfterCancel", AU_PAID = "ticket.order.paidBySlip", EV_APPROVED = "payment.slip.approved";
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const png = (n = 96): Uint8Array => Uint8Array.from(Buffer.concat([PNG_SIG, randomBytes(n)]));
  const puts: string[] = [];
  const putDeps = { put: async (path: string) => { puts.push(path); }, del: async () => 200 };
  const newRef = () => `K13C${hex(8)}`.toUpperCase();
  const slipOn = async (unitId: string, v = true) => { const r = await setSwitch("ticket.sell.slipEnabled", "UNIT", unitId, v, tenantOf(unitId)); ok(r.ok === true, `ตั้ง slipEnabled ${fmt(r)}`); };
  /** submitTicketSlip(g, token, file, opts?) — opts = { qrPayload?, deps? {put, del} } (ฝั่งเซิร์ฟเวอร์เท่านั้น) */
  const submitT = (unitId: string, token: unknown, o: { data?: Uint8Array; contentType?: string; qrPayload?: string; deps?: Rec } = {}): Promise<Rec> => {
    needBuilt(); const f = SLP.mod?.submitTicketSlip ?? FAC.mod?.submitTicketSlip; if (typeof f !== "function") throw new NotBuilt("ไม่มี submitTicketSlip");
    return call(f as AnyFn, C(unitId), token, { data: o.data ?? png(), contentType: o.contentType ?? "image/png" }, { ...(o.qrPayload ? { qrPayload: o.qrPayload } : {}), deps: o.deps ?? putDeps });
  };
  type SlipRow = { id: string; tenantId: string; unitId: string; domain: string; refType: string; refId: string; status: string; reviewReason: string | null; expectedSatang: number; amountSatang: number | null; fileId: string; payerName: string | null; checks: Rec };
  const slipsOf = async (orderId: string) => q<SlipRow>(`SELECT * FROM "PaymentSlip" WHERE "refId" = $1 ORDER BY "createdAt", id`, [orderId]);
  const slipCount = async (t = tA) => (await q<{ n: number }>(`SELECT count(*)::int n FROM "PaymentSlip" WHERE "tenantId" = $1`, [t]))[0].n;
  /** แถวสลิปที่ตัดสินแล้ว (เขียนตรง — ข้อ consumer ไม่พึ่งทางส่ง) */
  const mkSlip = async (o: { unitId?: string; orderId: string; amount?: number | null; expected?: number; status?: string; domain?: string; refType?: string; partial?: boolean; tolerance?: number }): Promise<string> => {
    const unitId = o.unitId ?? uA; const expected = o.expected ?? 70_000; const status = o.status ?? "APPROVED"; const amount = o.amount === undefined ? expected : o.amount;
    const checks: Rec = { idempotencyKey: `qck13c-${hex(8)}`, items: {}, policy: { autoApprove: true, toleranceSatang: o.tolerance ?? 0, payerNameMatch: "WARN", maxAgeHours: 72 } };
    if (status === "APPROVED") checks.decided = o.partial ? { decision: "APPROVE_PARTIAL", amountSatang: amount, partial: true } : { decision: "APPROVE", amountSatang: amount };
    return insertRow("PaymentSlip", { id: rid("slip"), tenantId: tenantOf(unitId), unitId, domain: o.domain ?? "TICKET", refType: o.refType ?? "TICKET_ORDER", refId: o.orderId, fileId: rid("file"), imageHash: hex(32), transRef: newRef(), expectedSatang: expected, amountSatang: amount, payerName: PAYER_MASK, checks, status, decidedAt: new Date(), createdAt: new Date() });
  };
  const PAYER_FULL = "นาย ผู้โอน นามสกุลลับ", PAYER_MASK = "ผู้โอน น.";
  const consumer = (type: string): AnyFn => { const f = asRec(OC.mod?.consumers)?.[type]; if (typeof f !== "function") throw new AssertFail(`ไม่มี consumer ${type}`); return f as AnyFn; };
  /** ส่ง event payment.slip.approved เข้า consumer จริง (ทั้งชั้น) — ผล ok "VOID" = จบ · "THROW" = คิวลองใหม่ */
  const deliver = async (slipId: string, over: Rec = {}, evTenant?: string): Promise<Rec> => {
    const s = (await q<SlipRow>(`SELECT * FROM "PaymentSlip" WHERE id = $1`, [slipId]))[0]; if (!s) throw new AssertFail("ไม่พบสลิป");
    const payload = { slipId, domain: s.domain, refType: s.refType, refId: s.refId, amountSatang: s.amountSatang, status: s.status, ...over };
    return call(consumer(EV_APPROVED), { id: rid("evt"), tenantId: evTenant ?? s.tenantId, type: EV_APPROVED, payload, systemId: null, unitId: s.unitId });
  };
  const decide = async (slipId: string, input: Rec, u = "oa") => call(SV.mod?.decideSlip as AnyFn, { userId: U[u] }, { tenantId: u === "ob" ? tB : tA }, slipId, input);
  type PacRow = { payload: Rec; idempotencyKey: string };
  const pacOf = async (orderId: string) => q<PacRow>(`SELECT payload, "idempotencyKey" FROM "OutboxEvent" WHERE type = $1 AND payload->>'orderId' = $2 ORDER BY "createdAt"`, [EV_PAC, orderId]);
  const pacReasons = async (orderId: string) => (await pacOf(orderId)).map((r) => String(r.payload.reason));
  const auditsOf = async (orderId: string, like: string) => q<{ action: string; actorType: string; after: Rec | null }>(`SELECT action, "actorType"::text AS "actorType", after FROM "AuditLog" WHERE action LIKE $1 AND ("targetId" = $2 OR after->>'orderId' = $2) ORDER BY "createdAt"`, [like, orderId]);
  /** audit paidBySlip สุทธิ = ที่เขียน − ที่ถอย (`ticket.order.paidBySlip.reverted` เมื่อ POS ล้มแล้วคืน claim) */
  const paidNet = async (orderId: string) => (await auditsOf(orderId, AU_PAID)).length - (await auditsOf(orderId, `${AU_PAID}.%`)).length;
  const paidEvents = async (orderId: string) => (await q<{ n: number }>(`SELECT count(*)::int n FROM "OutboxEvent" WHERE type = 'ticket.order.paid' AND payload->>'orderId' = $1`, [orderId]))[0].n;
  const liveBills = async (orderId: string) => (await payTypes(orderId)).filter((x) => x.status !== "VOIDED");
  /** ภาพรวมหลังจ่ายสำเร็จด้วยสลิป (หน่วยไม่ผูก POS ⇒ bills []) */
  const expectPaid = async (ev: Ev, o: { orderId: string; holdId: string }, qty: number, bills: string[], what: string) => {
    eq([(await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, await admSt(o.orderId), await star(ev.s, ev.types[0])], ["PAID", "CONVERTED", Array(qty).fill("VALID"), { sold: qty, held: 0 }], `${what}: ออเดอร์/hold/ตั๋ว/ตัวนับ`);
    eq([(await liveBills(o.orderId)).map((x) => `${x.type}:${x.shiftId ?? "-"}`), await paidEvents(o.orderId), await paidNet(o.orderId)], [bills, 1, 1], `${what}: บิล/outbox paid/audit paidBySlip`);
  };
  /** เงินไม่ลงออเดอร์: สถานะ/บิล/audit ตามคาด + paidAfterCancel 1 ใบเหตุ reason */
  const expectNotApplied = async (orderId: string, status: string, reason: string, what: string) => {
    eq([(await ordRow(orderId)).status, (await liveBills(orderId)).length, await paidNet(orderId), await pacReasons(orderId)], [status, 0, 0, [reason]], what);
  };
  /** ล็อกแถวออเดอร์จากอีกการเชื่อมต่อ → เริ่มงานทีละตัวตามลำดับ โดยรอจนงานนั้น "ติดล็อกจริง" (pg_blocking_pids) ก่อนเริ่มตัวถัดไป → ปล่อย ⇒ ได้แถวตามลำดับคิว */
  const queued = async (orderId: string, jobs: (() => Promise<Rec>)[]): Promise<Rec[]> => {
    const cl = await pool.connect(); const ps: Promise<Rec>[] = [];
    try {
      await cl.query("BEGIN"); const root = (await cl.query<{ p: number }>(`SELECT pg_backend_pid() AS p`)).rows[0].p;
      await cl.query(`SELECT id FROM "TicketOrder" WHERE id = $1 FOR UPDATE`, [orderId]);
      for (let i = 0; i < jobs.length; i++) {
        ps.push(jobs[i]()); const end = Date.now() + 20_000; let n = 0;
        while (Date.now() < end) {
          n = (await q<{ n: number }>(`WITH RECURSIVE w(pid) AS (SELECT a.pid FROM pg_stat_activity a WHERE $1 = ANY(pg_blocking_pids(a.pid)) UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.pid = ANY(pg_blocking_pids(a.pid))) SELECT count(*)::int n FROM w`, [root]))[0].n;
          if (n >= i + 1) break; await sleep(60);
        }
        if (n < i + 1) throw new AssertFail(`งานที่ ${i + 1} ไม่ได้มารอแถวออเดอร์ภายใน 20 วิ (ผู้รอ ${n})`);
      }
      await cl.query("COMMIT");
    } finally { await cl.query("ROLLBACK").catch(() => undefined); cl.release(); await Promise.allSettled(ps); }
    return Promise.all(ps);
  };
  const insFault = async (tag: string, table: string, cond: string) => {
    const fn = `_qc_k13c_f${tag}_${STAMP}`, tg = `_qc_k13c_t${tag}_${STAMP}`;
    await pool.query(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${cond} THEN RAISE EXCEPTION 'qc_k13c_fault_${tag}'; END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER "${tg}" BEFORE INSERT ON "${table}" FOR EACH ROW EXECUTE FUNCTION "${fn}"()`);
    const drop = [`DROP TRIGGER IF EXISTS "${tg}" ON "${table}"`, `DROP FUNCTION IF EXISTS "${fn}"()`]; dropSql.push(...drop);
    return async () => { for (const x of drop) await pool.query(x).catch(() => undefined); };
  };
  const cancelEvent = async (ev: Ev) => { const r = await svc("setEventStatusAs", as(ev.unitId === uB ? "ob" : "oa"), { unitId: ev.unitId, eventId: ev.id, status: "CANCELLED" }); ok(r.ok === true, `ยกเลิกงาน ${fmt(r)}`); };
  const fakeQr = (o: Rec = {}) => `FAKESLIP:${Buffer.from(JSON.stringify({ status: "VALID", amountSatang: 70_000, transRef: newRef(), payerName: PAYER_FULL, receiverMasked: "xxx-xxx-5678", transferredAt: new Date(Date.now() - 5_000).toISOString(), ...o }), "utf8").toString("base64url")}`;
  const centralSubmit = (o: Rec): Promise<Rec> => call(SV.mod?.submitSlip as AnyFn, { tenantId: tA }, { file: { data: png(), contentType: "image/png" }, expectedSatang: 70_000, idempotencyKey: `qck13c-${hex(8)}`, ...o }, putDeps);
  /** คำสั่ง SQL ที่อ่าน PaymentSlip ด้วย id ของสลิปนี้ */
  const slipReads = async (slipId: string, fn: () => Promise<unknown>): Promise<Set<string>> => {
    const got = new Set<string>(); sqlTap = (x) => { if (x.text.includes(`"PaymentSlip"`) && /^\s*SELECT/i.test(x.text) && x.vals.includes(slipId)) got.add(x.text.replace(/\s+/g, " ")); };
    try { await fn(); } finally { sqlTap = null; } return got;
  };
  const others = [["จองคิว", BKD.mod?.onDepositSlipApproved], ["หอ", DRP.mod?.onDormSlipApproved], ["โรงแรม", HTW.mod?.onHotelSlipApproved]] as const;

  // r1 ▸ ตัวช่วยจากสคริปต์ผู้ตรวจโค้ด (proof.mts) ◂
  const notifs = async (orderId: string) => { const code = (await q<{ c: string }>(`SELECT COALESCE(code, "orderNo") c FROM "TicketOrder" WHERE id = $1`, [orderId]))[0].c; return (await q<{ body: string }>(`SELECT body FROM "AppNotification" WHERE "tenantId" = $1 AND body LIKE $2 ORDER BY "createdAt"`, [tA, `%${code}%`])).map((x) => x.body); };
  const evtOf = async (sid: string) => (await q<{ id: string; status: string; attempts: number }>(`SELECT id, status::text AS status, attempts FROM "OutboxEvent" WHERE type = $1 AND payload->>'slipId' = $2`, [EV_APPROVED, sid]))[0];
  const drainAll = async () => (OC.mod?.drainAll as AnyFn)();
  const sentSlip = async (unitId: string, o: { token: string; orderId: string }) => { ok((await submitT(unitId, o.token)).ok === true, "ส่ง"); return (await slipsOf(o.orderId)).at(-1)!; };
  const approve = async (id: string) => { const d = await decide(id, { decision: "APPROVE", reason: "ตรวจแล้ว", transRef: newRef() }); ok(d.ok === true, `อนุมัติ ${fmt(d)}`); };

  // ═══════════════ PC (ต่อ) ═══════════════
  await st("PC-2", "ออเดอร์ PUBLIC (ถือ+ยืนยันผ่าน si) = PENDING + hold ACTIVE + token เปิดอ่านได้ · slip ยังเป็น null", async () => {
    needSetup(); const ev = await mkEvent("PC2"); const o = await pubOrder(ev, 2); const v = await pb("publicOrderOf", C(), o.token);
    eq([(await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, v.ok, asRec(v.order)?.status, asRec(v.order)?.source, asRec(v.order)?.slip], ["PENDING", "ACTIVE", true, "PENDING", "WEB", null], "ผล"); await bal(ev);
  });
  await st("PC-3", "เส้นที่ consumer ต้องเรียก: markPaid tender PROMPTPAY บนหน่วยบังคับกะไม่มีกะ ⇒ PAID · บิล PROMPTPAY นอกกะ · hold CONVERTED", async () => {
    needSetup(); const ev = await mkEvent("PC3", { unitId: uSh }); const o = await pubOrder(ev, 2); const out: Rec = { claimed: false };
    await markPaid(uSh, o.orderId, out, { tender: "PROMPTPAY" });
    eq([out.claimed, (await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, (await liveBills(o.orderId)).map((x) => [x.type, x.shiftId])], [true, "PAID", "CONVERTED", [["PROMPTPAY", null]]], "ผล");
  });
  await st("PC-4", "ตัวดัก SQL จับได้: consumer จองคิว/หอ/โรงแรม อ่านแถวสลิปคนละคำสั่ง (ลายนิ้วมือของ X-1)", async () => {
    needSetup(); const sid = await mkSlip({ orderId: rid("none") }); const fp: string[] = [];
    for (const [n, f] of others) { const r = await slipReads(sid, () => (f as AnyFn)({ id: rid("e"), tenantId: tA, unitId: uA, payload: { slipId: sid } }) as Promise<unknown>); ok(r.size >= 1, `${n}: ไม่เห็นคำสั่งอ่านสลิป`); fp.push([...r][0]); }
    eq(new Set(fp).size, 3, "ลายนิ้วมือไม่ซ้ำกัน");
  });
  await st("PC-5", "หน่วย uAu: ตัวตรวจสลิป FAKE + autoApprove ⇒ สลิป BOOKING ผ่านครบ = AUTO_APPROVED (ฟิกซ์เจอร์ของ A-2/U-9)", async () => {
    needSetup(); const s = await call(INT.mod?.saveIntegration as AnyFn, { tenantId: tA }, setActor(), { create: true, kind: "SLIP_VERIFY", provider: "FAKE", label: `k13c-${STAMP}`, unitIds: [uAu], onFailure: "MANUAL", fields: { apiKey: `k13c${hex(14)}`, mode: "OK" } });
    ok(s.ok === true, `save ${fmt(s)}`); const t = await call(INT.mod?.testIntegration as AnyFn, { tenantId: tA }, setActor(), { id: asRec(s.integration)?.id }); ok(t.ok === true, `test ${fmt(t)}`);
    const a = await setSwitch("payments.slip.autoApprove", "UNIT", uAu, true); ok(a.ok === true, `autoApprove ${fmt(a)}`);
    const r = await centralSubmit({ unitId: uAu, domain: "BOOKING", refType: "APPT_DEPOSIT", refId: rid("appt"), qrPayload: fakeQr() }); eq([r.ok, r.status], [true, "AUTO_APPROVED"], `submit ${fmt(r)}`);
  });
  await st("PC-6", "ตัวจัดจังหวะด้วยล็อก: ร้านกดรับเงิน 2 คนเข้าคิวรอแถวออเดอร์ ⇒ คนแรกชนะ คนที่สอง STATE_CONFLICT", async () => {
    needSetup(); const ev = await mkEvent("PC6"); const o = await pubOrder(ev, 1);
    const [a, b] = await queued(o.orderId, [() => markPaidAs(uA, o.orderId), () => markPaidAs(uA, o.orderId)]); eq([a.ok, b.ok, b.code], [true, false, "STATE_CONFLICT"], "ผล");
  });
  await st("PC-7", "ตัวฉีดความล้มเหลวใช้ได้: ขวางบิล POS ของออเดอร์ ⇒ markPaid โยน + ถอยเป็น PENDING · ปลดแล้วจ่ายได้", async () => {
    needSetup(); const ev = await mkEvent("PC7", { unitId: uPos }); const o = await pubOrder(ev, 1); const off = await insFault("pc7", "PosSale", `NEW."sourceId" = '${o.orderId}'`);
    let m: Rec = {}; try { m = await markPaid(uPos, o.orderId, undefined, { tender: "PROMPTPAY" }); } finally { await off(); }
    eq([m.ok, (await ordRow(o.orderId)).status, (await liveBills(o.orderId)).length], ["THROW", "PENDING", 0], "ตอนขวาง"); await markPaid(uPos, o.orderId, undefined, { tender: "PROMPTPAY" }); eq((await ordRow(o.orderId)).status, "PAID", "หลังปลด");
  });
  groupLine("PC");

  console.log("\n── G: golden (ต้องเขียวก่อนและหลัง) ──");
  await st("G-1", "คู่ domain/refType เดิมคงเดิม · คู่ผิด (BOOKING+TICKET_ORDER · TICKET+APPT_DEPOSIT · SHOP) ⇒ VALIDATION ไม่มีแถว", async () => {
    needSetup(); const m = asRec(SSH.mod?.SLIP_DOMAIN_REF) ?? {}; eq([m.BOOKING, m.DORM, m.HOTEL], ["APPT_DEPOSIT", "DORM_BILL", "HOTEL_DEPOSIT"], "ตาราง"); const n = await slipCount(); const got: unknown[] = [];
    for (const [domain, refType] of [["BOOKING", "TICKET_ORDER"], ["TICKET", "APPT_DEPOSIT"], ["SHOP", "TICKET_ORDER"]]) got.push((await centralSubmit({ unitId: uA, domain, refType, refId: rid("x") })).code);
    eq([got, await slipCount()], [["VALIDATION", "VALIDATION", "VALIDATION"], n], "ผล");
  });
  await st("G-2", "สลิปอนุมัติของ BOOKING/DORM/HOTEL ที่ refId บังเอิญเท่ากับ id ออเดอร์ตั๋ว ⇒ ออเดอร์ตั๋วไม่ขยับ (แม้ payload อ้าง domain TICKET · MU-5)", async () => {
    needSetup(); const ev = await mkEvent("G2"); const o = await pubOrder(ev, 1);
    for (const [domain, refType] of [["BOOKING", "APPT_DEPOSIT"], ["DORM", "DORM_BILL"], ["HOTEL", "HOTEL_DEPOSIT"]]) { const sid = await mkSlip({ orderId: o.orderId, expected: 35_000, domain, refType }); await deliver(sid); await deliver(sid, { domain: "TICKET", refType: "TICKET_ORDER" }); }
    eq([(await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, await pacReasons(o.orderId), await paidNet(o.orderId)], ["PENDING", "ACTIVE", [], 0], "ผล"); await bal(ev);
  });
  groupLine("G");

  console.log("\n── D: โดเมน/ทะเบียน ──");
  await st("D-1", "slip-shared: isSlipDomain(TICKET) · SLIP_DOMAIN_REF.TICKET = TICKET_ORDER · ส่งผ่าน submitSlip กลางได้", async () => {
    needSetup(); needBuilt(); eq([asRec(SSH.mod?.SLIP_DOMAIN_REF)?.TICKET, (SSH.mod?.isSlipDomain as AnyFn)("TRIPS")], ["TICKET_ORDER", false], "ตาราง");
    const r = await centralSubmit({ unitId: uA, domain: "TICKET", refType: "TICKET_ORDER", refId: rid("ord") }); eq(r.ok, true, `submit ${fmt(r)}`);
  });
  await st("D-2", `event ใหม่ ${EV_PAC}: มี consumer · ป้ายไทย 1 แถวใน automation และ 1 แถวใน webhook (ไม่ซ้ำ)`, async () => {
    needBuilt(); consumer(EV_PAC); const A = await tryImport("@/lib/automation/labels"), W = await tryImport("@/lib/webhooks/labels");
    const hits = (m: Rec | null) => Object.entries(m ?? {}).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, asArr(v).filter((x) => x.value === EV_PAC)] as const).filter(([, v]) => v.length);
    const a = asArr(A.mod?.AUTOMATION_EVENTS).filter((x) => x.value === EV_PAC); eq(a.length, 1, "AUTOMATION_EVENTS"); ok(/[ก-๙]/.test(String(a[0].label)), "ป้ายไทย");
    const w = hits(W.mod); ok(w.length >= 1 && w.every(([, v]) => v.length === 1), `webhooks/labels ${fmt(w)}`);
  });
  groupLine("D");

  console.log("\n── U: ทางส่งสลิปของลูกค้า (submitTicketSlip) ──");
  await st("U-1", "slipEnabled ปิด (ค่าเริ่ม) ⇒ FORBIDDEN · ไม่มีแถวสลิป · ไม่อัปไฟล์ (MU-11)", async () => {
    needSetup(); const ev = await mkEvent("U1"); const o = await pubOrder(ev, 2); const n = await slipCount(), f = puts.length;
    const r = await submitT(uA, o.token); eq([r.ok, r.code, await slipCount(), puts.length], [false, "FORBIDDEN", n, f], `ผล ${fmt(r)}`);
  });
  await st("U-2", "เปิดสวิตช์ ⇒ ok {slip:{status, at}} ไม่มี id ภายใน · แถว TICKET/TICKET_ORDER ยอดคาด = ยอดออเดอร์ · ไม่มีตัวตรวจ ⇒ NEEDS_REVIEW · ออเดอร์ยัง PENDING · event submitted 1", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U2"); const o = await pubOrder(ev, 2); const r = await submitT(uA, o.token);
    ok(r.ok === true, `ผล ${fmt(r)}`); eq([asRec(r.slip)?.status, Number.isFinite(Date.parse(String(asRec(r.slip)?.at)))], ["NEEDS_REVIEW", true], "slip");
    const rows = await slipsOf(o.orderId); eq(rows.map((s) => [s.tenantId, s.unitId, s.domain, s.refType, s.expectedSatang, s.status]), [[tA, uA, "TICKET", "TICKET_ORDER", 70_000, "NEEDS_REVIEW"]], "แถว");
    const j = JSON.stringify(r); eq([o.orderId, o.holdId, rows[0].id, rows[0].fileId, tA, uA, ev.id].filter((x) => j.includes(x)), [], "id ที่หลุด");
    const n = (await q<{ n: number }>(`SELECT count(*)::int n FROM "OutboxEvent" WHERE type = 'payment.slip.submitted' AND payload->>'slipId' = $1`, [rows[0].id]))[0].n; eq([n, (await ordRow(o.orderId)).status], [1, "PENDING"], "event/ออเดอร์");
  });
  await st("U-3", "token มั่ว · token ถูกแต่หน่วยอื่น/ร้านอื่น · ออเดอร์ต้นทาง STAFF ⇒ NOT_FOUND รูปเดียวกัน ไม่มีแถว", async () => {
    needSetup(); await slipOn(uA); await slipOn(uPos); await slipOn(uB); const ev = await mkEvent("U3"); const o = await pubOrder(ev, 1); const s = await siOrder(sctx(uA, "WEB"), ev, 1); ok(s.token, "token STAFF"); const n = await slipCount(), nb = await slipCount(tB);
    const rs = [await submitT(uA, `x${hex(20)}`), await submitT(uA, null), await submitT(uPos, o.token), await submitT(uB, o.token), await submitT(uA, s.token)];
    eq([rs, await slipCount(), await slipCount(tB)], [rs.map(() => ({ ok: false, code: "NOT_FOUND" })), n, nb], "ผล");
  });
  await st("U-4", "ออเดอร์จ่ายแล้ว/ยกเลิกแล้ว ⇒ STATE_CONFLICT {status} ไม่มีแถว", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U4"); const p = await pubOrder(ev, 1), c = await pubOrder(ev, 1); ok((await markPaidAs(uA, p.orderId)).ok === true, "จ่าย"); ok((await pb("cancelPublicOrder", C(), { token: c.token })).ok === true, "ยกเลิก");
    const a = await submitT(uA, p.token), b = await submitT(uA, c.token); eq([a.code, asRec(a.details)?.status, b.code, asRec(b.details)?.status, (await slipsOf(p.orderId)).length + (await slipsOf(c.orderId)).length], ["STATE_CONFLICT", "PAID", "STATE_CONFLICT", "CANCELLED", 0], "ผล");
  });
  await st("U-5", "ไฟล์เสีย: ไม่ใช่รูป · ชนิด PDF · ว่าง · เกิน 5 MB ⇒ VALIDATION ไม่มีแถว/ไม่อัป", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U5"); const o = await pubOrder(ev, 1); const f = puts.length;
    const rs = [await submitT(uA, o.token, { data: Uint8Array.from(Buffer.from("not an image at all")) }), await submitT(uA, o.token, { contentType: "application/pdf" }), await submitT(uA, o.token, { data: new Uint8Array(0) }), await submitT(uA, o.token, { data: png(5 * 1024 * 1024) })];
    eq([rs.map((r) => r.code), (await slipsOf(o.orderId)).length, puts.length], [Array(4).fill("VALIDATION"), 0, f], "ผล");
  });
  await st("U-6", "กดส่งพร้อมกัน 3 ครั้ง (รูปต่างกัน) + ส่งซ้ำขณะรอตรวจ ⇒ ทุกครั้ง ok · สลิปรอตรวจใบเดียว (MU-12)", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U6"); const o = await pubOrder(ev, 1); needBuilt();
    const rs = await Promise.all([submitT(uA, o.token), submitT(uA, o.token), submitT(uA, o.token)]); rs.push(await submitT(uA, o.token));
    eq([rs.map((r) => r.ok), (await slipsOf(o.orderId)).map((s) => s.status)], [[true, true, true, true], ["NEEDS_REVIEW"]], `ผล ${fmt(rs)}`);
  });
  await st("U-7", "ร้านปฏิเสธสลิปใบแรก ⇒ ส่งใบใหม่ได้ (ใบที่สองรอตรวจ)", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U7"); const o = await pubOrder(ev, 1); ok((await submitT(uA, o.token)).ok === true, "ใบแรก"); const s1 = (await slipsOf(o.orderId))[0];
    const d = await decide(s1.id, { decision: "REJECT", reason: "ภาพไม่ชัด" }); eq(d.ok, true, `ปฏิเสธ ${fmt(d)}`); ok((await submitT(uA, o.token)).ok === true, "ใบสอง"); eq((await slipsOf(o.orderId)).map((s) => s.status), ["REJECTED", "NEEDS_REVIEW"], "ผล");
  });
  await st("U-8", "publicOrderOf.slip = สลิปล่าสุด {status, at} เท่านั้น · ร้าน/ออเดอร์อื่นไม่เห็น (MU-13)", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U8"); const o = await pubOrder(ev, 1), x = await pubOrder(ev, 1); needBuilt(); await mkSlip({ orderId: o.orderId, status: "REJECTED" }); await sleep(20); await mkSlip({ orderId: o.orderId, status: "NEEDS_REVIEW" });
    const v = asRec((await pb("publicOrderOf", C(), o.token)).order)?.slip, w = asRec((await pb("publicOrderOf", C(), x.token)).order)?.slip;
    eq([Object.keys(asRec(v) ?? {}).sort(), asRec(v)?.status, typeof asRec(v)?.at, w], [["at", "status"], "NEEDS_REVIEW", "string", null], "slip");
  });
  await st("U-9", "รูปสลิปเดียวกันกับออเดอร์ที่สอง (หน่วยอื่นของร้านเดียวกัน) ⇒ ใบที่สอง REJECTED ซ้ำ · ร้านอื่น = ตัดสินแยก ไม่ชน", async () => {
    needSetup(); for (const u of [uA, uPos, uB]) await slipOn(u); const e1 = await mkEvent("U9a"), e2 = await mkEvent("U9b", { unitId: uPos }), e3 = await mkEvent("U9c", { unitId: uB }); const o1 = await pubOrder(e1, 1), o2 = await pubOrder(e2, 1), o3 = await pubOrder(e3, 1); const data = png();
    for (const [u, o] of [[uA, o1], [uPos, o2], [uB, o3]] as const) ok((await submitT(u, o.token, { data })).ok === true, "ส่ง");
    eq([(await slipsOf(o1.orderId)).map((s) => s.status), (await slipsOf(o2.orderId)).map((s) => [s.status, s.reviewReason]), (await slipsOf(o3.orderId)).map((s) => s.status), (await ordRow(o2.orderId)).status], [["NEEDS_REVIEW"], [["REJECTED", "DUPLICATE_IMAGE"]], ["NEEDS_REVIEW"], "PENDING"], "ผล");
  });
  await st("U-10", "อนุมัติอัตโนมัติเปิด แต่สลิปโอนก่อนสร้างออเดอร์ 5 ชม. (สลิปเก่ายอดเท่ากัน) ⇒ ไม่อนุมัติอัตโนมัติ · ออเดอร์ PENDING (Q5)", async () => {
    needSetup(); await slipOn(uAu); const ev = await mkEvent("U10", { unitId: uAu }); const o = await pubOrder(ev, 2);
    const r = await submitT(uAu, o.token, { qrPayload: fakeQr({ transferredAt: new Date(Date.now() - 5 * 3_600_000).toISOString() }) }); ok(r.ok === true, `ผล ${fmt(r)}`); eq([(await slipsOf(o.orderId)).map((s) => s.status), (await ordRow(o.orderId)).status], [["NEEDS_REVIEW"], "PENDING"], "ผล");
  });
  await st("U-11", `ส่งสลิปแล้วเวลาถือ: ${SLIP_HOLD_EXTEND_MIN === null ? "ไม่ยืด (ใบ §3.7 เดิม)" : `ยืดครั้งเดียวเป็นอย่างน้อย ${SLIP_HOLD_EXTEND_MIN} นาทีจากเวลาส่ง`} (Q1)`, async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U11"); const o = await pubOrder(ev, 1); const before = (await holdRow(o.holdId)).expiresAt.getTime(), t0 = Date.now(); ok((await submitT(uA, o.token)).ok === true, "ส่ง"); const after = (await holdRow(o.holdId)).expiresAt.getTime();
    if (SLIP_HOLD_EXTEND_MIN === null) { eq(after, before, "expiresAt"); return; }
    const d = after - (t0 + SLIP_HOLD_EXTEND_MIN * 60_000); ok(d > -1_000 && d < 30_000, `ห่างจากที่คาด ${d} ms`); await decide((await slipsOf(o.orderId))[0].id, { decision: "REJECT", reason: "ภาพไม่ชัด" }); await submitT(uA, o.token); eq((await holdRow(o.holdId)).expiresAt.getTime(), after, "ใบที่สองไม่ยืดซ้ำ");
  });
  // ORACLE-EDIT (OQ286 · ผู้คุมอนุมัติ) ▸ U-12…U-15 ข้อเพิ่มของมติ Q1 Q6 Q10
  await st("U-12", "ยืดเวลาถือไม่เกินเวลาเริ่มรอบ / เวลาปิดขาย · เพดานสั้นกว่าเวลาเดิม ⇒ คงเวลาเดิม (ไม่หด) (Q1)", async () => {
    needSetup(); await slipOn(uA); const got: unknown[] = [];
    for (const [name, startMin, cutMin, wantMin] of [["U12a", 60, null, 60], ["U12b", 90, 45, 45], ["U12c", 10, null, null]] as const) {
      const ev = await mkEvent(name); const o = await pubOrder(ev, 1); const before = (await holdRow(o.holdId)).expiresAt.getTime(); const t = new Date(Math.floor(Date.now() / 1000) * 1000);
      await pool.query(`UPDATE "TicketEvent" SET "startAt" = $2, "endAt" = $3 WHERE id = $1`, [ev.id, addMin(t, startMin), addMin(t, startMin + 60)]);
      await pool.query(`UPDATE "TicketSession" SET "startsAt" = $2, "endsAt" = $3, "cutoffAt" = $4 WHERE id = $1`, [ev.s, addMin(t, startMin), addMin(t, startMin + 60), cutMin === null ? null : addMin(t, cutMin)]);
      needBuilt(); ok((await submitT(uA, o.token)).ok === true, "ส่ง"); got.push((await holdRow(o.holdId)).expiresAt.getTime() - (wantMin === null ? before : addMin(t, wantMin).getTime()));
    }
    eq(got, [0, 0, 0], "expiresAt ห่างจากเพดาน (ms)");
  });
  await st("U-13", "ตัวกวาดเคารพเวลาที่ยืด: ครบ 30 นาทีเดิม ⇒ ไม่ยกเลิก · ครบเวลาใหม่ ⇒ ยกเลิก + คืนที่ · สลิปที่อนุมัติทีหลัง ⇒ ORDER_CANCELLED (Q1) · สลิปถูกตีซ้ำทันที ⇒ ไม่ยืด", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U13"); const o = await pubOrder(ev, 1), d = await pubOrder(ev, 1); const before = (await holdRow(d.holdId)).expiresAt.getTime(); const data = png(); ok((await submitT(uA, o.token, { data })).ok === true, "ส่ง"); await submitT(uA, d.token, { data });
    eq([(await slipsOf(d.orderId)).map((s) => s.status), (await holdRow(d.holdId)).expiresAt.getTime()], [["REJECTED"], before], "สลิปซ้ำไม่ยืด");
    await expire(addMin(new Date(), 45)); eq([(await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, (await ordRow(d.orderId)).status, await star(ev.s, ev.types[0])], ["PENDING", "ACTIVE", "CANCELLED", { sold: 0, held: 1 }], "กวาดที่ 45 นาที"); await bal(ev);
    await expire(addMin(new Date(), 121)); eq([(await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, await star(ev.s, ev.types[0])], ["CANCELLED", "EXPIRED", { sold: 0, held: 0 }], "กวาดที่ 121 นาที");
    const s = (await slipsOf(o.orderId))[0]; const a = await decide(s.id, { decision: "APPROVE", reason: "ตรวจช้า", transRef: newRef() }); eq(a.ok, true, `อนุมัติ ${fmt(a)}`); await deliver(s.id); await deliver(s.id); await expectNotApplied(o.orderId, "CANCELLED", "ORDER_CANCELLED", "อนุมัติหลังยกเลิก"); await bal(ev);
  });
  await st("U-14", "ลูกค้ายกเลิกออเดอร์เองขณะมีสลิปรอตรวจ ⇒ STATE_CONFLICT {reason: SLIP_PENDING} ออเดอร์/hold คง · ร้านยังยกเลิกได้ · สลิปถูกปฏิเสธแล้ว ⇒ ลูกค้ายกเลิกได้ (Q6)", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U14"); const a = await pubOrder(ev, 1), b = await pubOrder(ev, 1); ok((await submitT(uA, a.token)).ok === true && (await submitT(uA, b.token)).ok === true, "ส่ง");
    const r = await pb("cancelPublicOrder", C(), { token: a.token }); eq([r.ok, r.code, asRec(r.details)?.reason, (await ordRow(a.orderId)).status, (await holdRow(a.holdId)).status], [false, "STATE_CONFLICT", "SLIP_PENDING", "PENDING", "ACTIVE"], "ลูกค้า");
    ok((await svc("cancelOrderAs", as(), { unitId: uA, orderId: b.orderId })).ok === true, "ร้านยกเลิก"); eq((await decide((await slipsOf(a.orderId))[0].id, { decision: "REJECT", reason: "ภาพไม่ชัด" })).ok, true, "ปฏิเสธ"); eq([(await pb("cancelPublicOrder", C(), { token: a.token })).ok, (await ordRow(a.orderId)).status], [true, "CANCELLED"], "หลังปฏิเสธ"); await bal(ev);
  });
  await st("U-15", "เพดาน 5 สลิปต่อออเดอร์ (นับใบที่ถูกปฏิเสธ): แข่งกันส่งใบที่ 5 ⇒ เพิ่มใบเดียว · ครบแล้วส่งอีก (เดี่ยว/พร้อมกัน) ⇒ STATE_CONFLICT {reason: SLIP_LIMIT} ไม่มีแถว/ไม่อัป (Q10)", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U15"); const o = await pubOrder(ev, 1); needBuilt();
    for (let i = 0; i < 4; i++) { ok((await submitT(uA, o.token)).ok === true, `ใบที่ ${i + 1}`); const s = (await slipsOf(o.orderId)).at(-1); eq((await decide(String(s?.id), { decision: "REJECT", reason: "ภาพไม่ชัด" })).ok, true, "ปฏิเสธ"); }
    const rs = await Promise.all([1, 2, 3, 4].map(() => submitT(uA, o.token))); const rows = await slipsOf(o.orderId); eq([rs.map((r) => r.ok), rows.map((s) => s.status)], [Array(4).fill(true), [...Array(4).fill("REJECTED"), "NEEDS_REVIEW"]], `แข่งใบที่ 5 ${fmt(rs)}`);
    ok((await submitT(uA, o.token)).ok === true, "ใบที่ 5 ยังรอตรวจ ⇒ คืนใบเดิม"); eq((await decide(rows[4].id, { decision: "REJECT", reason: "ภาพไม่ชัด" })).ok, true, "ปฏิเสธใบที่ 5"); const f = puts.length;
    const more = [await submitT(uA, o.token), ...(await Promise.all([1, 2, 3].map(() => submitT(uA, o.token))))]; eq([more.map((r) => [r.code, asRec(r.details)?.reason]), (await slipsOf(o.orderId)).length, puts.length], [Array(4).fill(["STATE_CONFLICT", "SLIP_LIMIT"]), 5, f], "เกินเพดาน");
  });
  // ◂ ORACLE-EDIT
  await st("U-16", "ออเดอร์ถูกยกเลิกระหว่างอัปรูป (ก หมดเวลา · ข ลูกค้ากดยกเลิก) ⇒ ไม่ตอบ ok: STATE_CONFLICT {status CANCELLED, slipReceived true} · สลิปที่อนุมัติทีหลัง ⇒ ORDER_CANCELLED (r1 MAJOR-2)", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("U16"); const a = await pubOrder(ev, 1), b = await pubOrder(ev, 1); let c: Rec = {};
    const ra = await submitT(uA, a.token, { deps: { put: async () => { await expireHold(a.holdId); await expire(); }, del: async () => 200 } }), rb = await submitT(uA, b.token, { deps: { put: async () => { c = await pb("cancelPublicOrder", C(), { token: b.token }); }, del: async () => 200 } });
    const want = { ok: false, code: "STATE_CONFLICT", details: { status: "CANCELLED", slipReceived: true } }; eq([c.ok, ra, rb, (await ordRow(a.orderId)).status, (await ordRow(b.orderId)).status], [true, want, want, "CANCELLED", "CANCELLED"], "ผล");
    const s = (await slipsOf(b.orderId))[0]; await approve(s.id); await deliver(s.id); await expectNotApplied(b.orderId, "CANCELLED", "ORDER_CANCELLED", "อนุมัติทีหลัง"); await bal(ev);
  });
  await st("U-17", "ลูกค้ายกเลิกขณะสลิปอนุมัติแล้วรอคิวลงเงิน (APPROVED · AUTO_APPROVED · อนุมัติบางส่วน) ⇒ SLIP_PENDING ออเดอร์คง · แล้วคิวลงเงินได้ (r1 MAJOR-3)", async () => {
    needSetup(); const ev = await mkEvent("U17"); const os = [await pubOrder(ev, 1), await pubOrder(ev, 1), await pubOrder(ev, 1)]; needBuilt();
    const s1 = await mkSlip({ orderId: os[0].orderId, expected: 35_000 }), s2 = await mkSlip({ orderId: os[1].orderId, expected: 35_000, status: "AUTO_APPROVED" }); await mkSlip({ orderId: os[2].orderId, expected: 35_000, amount: 10_000, partial: true });
    for (const o of os) { const r = await pb("cancelPublicOrder", C(), { token: o.token }); eq([r.ok, r.code, asRec(r.details)?.reason, (await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status], [false, "STATE_CONFLICT", "SLIP_PENDING", "PENDING", "ACTIVE"], "ยกเลิก"); }
    await deliver(s1); await deliver(s2); eq([(await ordRow(os[0].orderId)).status, (await ordRow(os[1].orderId)).status, await pacReasons(os[0].orderId), await pacReasons(os[1].orderId)], ["PAID", "PAID", [], []], "ลงเงิน"); await bal(ev);
  });
  groupLine("U");

  console.log("\n── A: สลิปอนุมัติ ⇒ จ่าย + ออกตั๋ว ──");
  await st("A-1", "ครบวง: ส่ง → พนักงานอนุมัติ → event จริงในคิว → PAID + ตั๋ว VALID + CONVERTED + บิล PROMPTPAY · audit SYSTEM {orderId, slipId, amountSatang, totalSatang}", async () => {
    needSetup(); await slipOn(uPos); const ev = await mkEvent("A1", { unitId: uPos }); const o = await pubOrder(ev, 2); ok((await submitT(uPos, o.token)).ok === true, "ส่ง"); const s = (await slipsOf(o.orderId))[0];
    const d = await decide(s.id, { decision: "APPROVE", reason: "ตรวจกับแอปธนาคารแล้ว", transRef: newRef() }); eq(d.ok, true, `อนุมัติ ${fmt(d)}`);
    const e = (await q<{ id: string; tenantId: string; unitId: string; payload: Rec }>(`SELECT id, "tenantId", "unitId", payload FROM "OutboxEvent" WHERE type = $1 AND payload->>'slipId' = $2`, [EV_APPROVED, s.id]))[0]; ok(e, "event อนุมัติ");
    const r = await call(consumer(EV_APPROVED), { ...e, type: EV_APPROVED, systemId: null }); eq(r.ok, "VOID", `consumer ${fmt(r)}`); await expectPaid(ev, o, 2, ["PROMPTPAY:-"], "ผล");
    const a = (await auditsOf(o.orderId, AU_PAID))[0]; eq([a.actorType, a.after?.orderId, a.after?.slipId, a.after?.amountSatang, a.after?.totalSatang], ["SYSTEM", o.orderId, s.id, 70_000, 70_000], "audit"); eq(await pacReasons(o.orderId), [], "paidAfterCancel"); await bal(ev);
  });
  await st("A-2", "ตัวตรวจอนุมัติอัตโนมัติ ⇒ AUTO_APPROVED → PAID · ทางลงเงินทันที + event ในคิวตามมา ไม่จ่ายซ้ำ/ไม่ฟ้อง DUPLICATE", async () => {
    needSetup(); await slipOn(uAu); const ev = await mkEvent("A2", { unitId: uAu }); const o = await pubOrder(ev, 2); ok((await submitT(uAu, o.token, { qrPayload: fakeQr() })).ok === true, "ส่ง"); const s = (await slipsOf(o.orderId))[0];
    eq(s.status, "AUTO_APPROVED", "สลิป"); await deliver(s.id); await deliver(s.id); await expectPaid(ev, o, 2, [], "ผล"); eq(await pacReasons(o.orderId), [], "paidAfterCancel"); await bal(ev);
  });
  await st("A-3", "หน่วยบังคับกะแต่ไม่มีกะเปิด ⇒ สลิปอนุมัติยังจ่ายได้ (PROMPTPAY นอกกะ · MU-4)", async () => {
    needSetup(); const ev = await mkEvent("A3", { unitId: uSh }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uSh, orderId: o.orderId, expected: 35_000 }); needBuilt(); const r = await deliver(sid); eq(r.ok, "VOID", `consumer ${fmt(r)}`); await expectPaid(ev, o, 1, ["PROMPTPAY:-"], "ผล");
  });
  await st("A-4", "event เดียวกันส่งซ้ำ 2 ครั้ง + พร้อมกัน 4 ⇒ บิล 1 · outbox paid 1 · audit 1 · ไม่มี DUPLICATE_PAYMENT ปลอม (MU-2)", async () => {
    needSetup(); const ev = await mkEvent("A4", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); needBuilt();
    const rs = await Promise.all([deliver(sid), deliver(sid), deliver(sid), deliver(sid)]); rs.push(await deliver(sid), await deliver(sid)); eq(rs.slice(4).map((r) => r.ok), ["VOID", "VOID"], "ซ้ำหลังจบ"); await expectPaid(ev, o, 1, ["PROMPTPAY:-"], "ผล"); eq(await pacReasons(o.orderId), [], "paidAfterCancel");
  });
  await st("A-5", "จ่ายด้วยสลิปสำเร็จ → ร้านยกเลิกออเดอร์ → event เดิมถูกส่งซ้ำ ⇒ ไม่ฟื้น ไม่ฟ้อง ORDER_CANCELLED (เงินก้อนนี้ลงไปแล้ว · MU-2)", async () => {
    needSetup(); const ev = await mkEvent("A5"); const o = await pubOrder(ev, 1); const sid = await mkSlip({ orderId: o.orderId, expected: 35_000 }); needBuilt(); await deliver(sid); eq((await ordRow(o.orderId)).status, "PAID", "จ่าย"); ok((await svc("cancelOrderAs", as(), { unitId: uA, orderId: o.orderId })).ok === true, "ยกเลิก");
    await deliver(sid); eq([(await ordRow(o.orderId)).status, await admSt(o.orderId), await pacReasons(o.orderId)], ["CANCELLED", ["VOID"], []], "ผล"); await bal(ev);
  });
  await st("A-6", "สวิตช์ถูกปิดหลังลูกค้าส่งสลิป (slipEnabled + onlineEnabled) ⇒ สลิปที่อนุมัติยังลงเงิน (Q3)", async () => {
    needSetup(); const ev = await mkEvent("A6", { unitId: uSh }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uSh, orderId: o.orderId, expected: 35_000 }); needBuilt(); await slipOn(uSh, false); await onlineOn(uSh, false); await deliver(sid); await onlineOn(uSh, true); await expectPaid(ev, o, 1, ["PROMPTPAY:-"], "ผล");
  });
  await st("A-7", "สลิปในฐานยังไม่อนุมัติ (PENDING · NEEDS_REVIEW · REJECTED) แต่มี event อ้างว่าอนุมัติ ⇒ ไม่ทำอะไร (MU-5)", async () => {
    needSetup(); const ev = await mkEvent("A7"); const o = await pubOrder(ev, 1); const ids: string[] = []; for (const status of ["PENDING", "NEEDS_REVIEW", "REJECTED"]) ids.push(await mkSlip({ orderId: o.orderId, status })); needBuilt();
    for (const id of ids) await deliver(id, { status: "APPROVED" }); eq([(await ordRow(o.orderId)).status, await pacReasons(o.orderId), await paidNet(o.orderId)], ["PENDING", [], 0], "ผล");
  });
  await st("A-8", "สลิปหน่วยอื่น/ร้านอื่นที่ refId ชี้ออเดอร์ของหน่วยนี้ · event ข้ามร้าน ⇒ ไม่จ่าย ไม่โยนวน (MU-6)", async () => {
    needSetup(); const ev = await mkEvent("A8"); const o = await pubOrder(ev, 1); const s1 = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }), s2 = await mkSlip({ unitId: uB, orderId: o.orderId, expected: 35_000 }), s3 = await mkSlip({ orderId: o.orderId, expected: 35_000 }); needBuilt();
    const rs = [await deliver(s1), await deliver(s1, { unitId: uA }), await deliver(s2), await deliver(s2, {}, tA), await deliver(s3, {}, tB)]; eq([rs.map((r) => r.ok), (await ordRow(o.orderId)).status, await paidNet(o.orderId), await pacReasons(o.orderId)], [Array(5).fill("VOID"), "PENDING", 0, []], "ผล");
    await deliver(s3, { domain: undefined, refId: "x", amountSatang: 1 }); eq((await ordRow(o.orderId)).status, "PAID", "payload มั่วแต่แถวถูก ⇒ ตัดสินจากฐาน");
  });
  await st("A-9", "ทั้งเส้นผ่านคิวจริง (drainAll): ส่ง → อนุมัติ → ระบายคิว ⇒ event DONE · PAID บิลเดียว · ไม่มีแจ้งเตือน", async () => {
    needSetup(); await slipOn(uPos); const ev = await mkEvent("A9", { unitId: uPos }); const o = await pubOrder(ev, 1); const s = await sentSlip(uPos, o); await approve(s.id);
    for (let i = 0; i < 6 && (await evtOf(s.id)).status !== "DONE"; i++) await drainAll(); eq((await evtOf(s.id)).status, "DONE", "event"); await expectPaid(ev, o, 1, ["PROMPTPAY:-"], "ผล"); eq([await pacReasons(o.orderId), await notifs(o.orderId)], [[], []], "แจ้ง"); await bal(ev);
  });
  groupLine("A");

  console.log("\n── M: เงินผิดปกติ ──");
  await st("M-1", "อนุมัติบางส่วน (ยอดขาด) ⇒ ไม่จ่าย ไม่มีบิล · ออเดอร์/hold คง · paidAfterCancel AMOUNT_SHORT 1 (Q2 · MU-1)", async () => {
    needSetup(); await slipOn(uPos); const ev = await mkEvent("M1", { unitId: uPos }); const o = await pubOrder(ev, 2); ok((await submitT(uPos, o.token)).ok === true, "ส่ง"); const s = (await slipsOf(o.orderId))[0];
    const d = await decide(s.id, { decision: "APPROVE_PARTIAL", amountSatang: 50_000, reason: "โอนขาด", transRef: newRef() }); eq(d.ok, true, `ตัดสิน ${fmt(d)}`); await deliver(s.id); await deliver(s.id); await expectNotApplied(o.orderId, "PENDING", "AMOUNT_SHORT", "ผล");
    eq([(await pacOf(o.orderId))[0].payload.amountSatang, (await holdRow(o.holdId)).status, await star(ev.s, ev.types[0])], [50_000, "ACTIVE", { sold: 0, held: 2 }], "ยอด/hold"); await bal(ev);
  });
  await st("M-2", "โอนเกิน (อนุมัติ 80,000 จากยอด 70,000) ⇒ PAID บิล = ยอดออเดอร์ · audit overSatang 10,000 · ขาดภายใน tolerance ที่อนุมัติอัตโนมัติ ⇒ PAID", async () => {
    needSetup(); const ev = await mkEvent("M2", { unitId: uPos }); const o = await pubOrder(ev, 2), t = await pubOrder(ev, 2); const a = await mkSlip({ unitId: uPos, orderId: o.orderId, amount: 80_000 }), b = await mkSlip({ unitId: uPos, orderId: t.orderId, amount: 69_950, status: "AUTO_APPROVED", tolerance: 100 }); needBuilt(); await deliver(a); await deliver(b);
    const bill = (await q<{ s: number }>(`SELECT sum(p."amountSatang")::int s FROM "PosPayment" p JOIN "PosSale" x ON x.id = p."saleId" WHERE x."sourceId" = $1`, [o.orderId]))[0].s; eq([(await ordRow(o.orderId)).status, bill, (await auditsOf(o.orderId, AU_PAID))[0]?.after?.overSatang, (await ordRow(t.orderId)).status], ["PAID", 70_000, 10_000, "PAID"], "ผล");
  });
  await st("M-3", "ร้านกดรับเงินไปก่อน แล้วสลิปอนุมัติ ⇒ PAID บิลเดียว · paidAfterCancel DUPLICATE_PAYMENT 1 (ส่งซ้ำก็ 1) · ไม่มี audit paidBySlip", async () => {
    needSetup(); const ev = await mkEvent("M3", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); ok((await markPaidAs(uPos, o.orderId)).ok === true, "ร้านกด"); needBuilt(); await deliver(sid); await deliver(sid);
    eq([(await ordRow(o.orderId)).status, (await liveBills(o.orderId)).length, await paidEvents(o.orderId), await paidNet(o.orderId), await pacReasons(o.orderId)], ["PAID", 1, 1, 0, ["DUPLICATE_PAYMENT"]], "ผล"); await bal(ev);
  });
  await st("M-4", "สลิปใบที่สอง (เลขอ้างอิงต่าง) ของออเดอร์ที่จ่ายด้วยสลิปใบแรก ⇒ DUPLICATE_PAYMENT ของใบที่สองเท่านั้น", async () => {
    needSetup(); const ev = await mkEvent("M4", { unitId: uPos }); const o = await pubOrder(ev, 1); const a = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }), b = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); needBuilt(); await deliver(a); await deliver(b); await deliver(a); await deliver(b); await expectPaid(ev, o, 1, ["PROMPTPAY:-"], "ผล");
    eq((await pacOf(o.orderId)).map((r) => [r.payload.reason, r.payload.slipId]), [["DUPLICATE_PAYMENT", b]], "paidAfterCancel");
  });
  await st("M-5", "ออเดอร์ยกเลิกแล้ว (ก ตัวกวาดหมดเวลา · ข ลูกค้ายกเลิก · ค ร้านยกเลิก) แล้วสลิปอนุมัติ ⇒ ไม่ฟื้น ตั๋ว VOID ที่ไม่ถูกตัด · ORDER_CANCELLED 1 ต่อออเดอร์", async () => {
    needSetup(); const ev = await mkEvent("M5"); const a = await pubOrder(ev, 1), b = await pubOrder(ev, 1), c = await pubOrder(ev, 1); const ids = [await mkSlip({ orderId: a.orderId, expected: 35_000 }), "", await mkSlip({ orderId: c.orderId, expected: 35_000 })];
    await expireHold(a.holdId); await expire(); await pb("cancelPublicOrder", C(), { token: b.token }); ids[1] = await mkSlip({ orderId: b.orderId, expected: 35_000 }); // ORACLE-EDIT r1 (MAJOR-3): ลูกค้ายกเลิกก่อนมีสลิป — มีสลิปที่ไม่ถูกปฏิเสธแล้วยกเลิกเองไม่ได้ (U-17)
    await svc("cancelOrderAs", as(), { unitId: uA, orderId: c.orderId }); eq([(await ordRow(a.orderId)).status, (await ordRow(b.orderId)).status, (await ordRow(c.orderId)).status], ["CANCELLED", "CANCELLED", "CANCELLED"], "ก่อน"); needBuilt();
    for (const id of ids) { await deliver(id); await deliver(id); } for (const o of [a, b, c]) { await expectNotApplied(o.orderId, "CANCELLED", "ORDER_CANCELLED", "ผล"); eq(await admSt(o.orderId), ["VOID"], "ตั๋ว"); } eq(await star(ev.s, ev.types[0]), { sold: 0, held: 0 }, "ตัวนับ"); await bal(ev);
  });
  await st("M-6", "อีเวนต์ถูกยกเลิก ออเดอร์ยัง PENDING ⇒ ไม่จ่าย ไม่มีบิล · EVENT_CANCELLED 1 (M8 · MU-3)", async () => {
    needSetup(); const ev = await mkEvent("M6", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); await cancelEvent(ev); eq((await ordRow(o.orderId)).status, "PENDING", "ก่อน"); needBuilt(); await deliver(sid); await deliver(sid); await expectNotApplied(o.orderId, "PENDING", "EVENT_CANCELLED", "ผล");
  });
  await st("M-7", "เฉพาะรอบถูกยกเลิก (อีเวนต์ยังเผยแพร่) ⇒ EVENT_CANCELLED · รอบแค่ปิดขาย (CLOSED) ⇒ ยังจ่ายได้", async () => {
    needSetup(); const e1 = await mkEvent("M7a"), e2 = await mkEvent("M7b"); const a = await pubOrder(e1, 1), b = await pubOrder(e2, 1); const s1 = await mkSlip({ orderId: a.orderId, expected: 35_000 }), s2 = await mkSlip({ orderId: b.orderId, expected: 35_000 });
    await pool.query(`UPDATE "TicketSession" SET status = 'CANCELLED' WHERE id = $1`, [e1.s]); await pool.query(`UPDATE "TicketSession" SET status = 'CLOSED' WHERE id = $1`, [e2.s]); needBuilt(); await deliver(s1); await deliver(s2); await expectNotApplied(a.orderId, "PENDING", "EVENT_CANCELLED", "รอบยกเลิก"); await expectPaid(e2, b, 1, [], "รอบปิดขาย");
  });
  await st("M-8", "paidAfterCancel: คีย์ผูกสลิป · payload {orderId, unitId, slipId, reason, amountSatang} พอดี · เจ้าของร้านได้แจ้งเตือน 1 ใบมีเลขออเดอร์ ไม่มีชื่อ/เบอร์ (Q4)", async () => {
    needSetup(); const ev = await mkEvent("M8"); const o = await pubOrder(ev, 1); const sid = await mkSlip({ orderId: o.orderId, expected: 35_000 }); await svc("cancelOrderAs", as(), { unitId: uA, orderId: o.orderId }); needBuilt(); await deliver(sid); await deliver(sid); const pacs = await pacOf(o.orderId); eq(pacs.length, 1, "จำนวนแถว paidAfterCancel"); const [p] = pacs; ok(p && p.idempotencyKey.includes(sid), "คีย์");
    eq(p.payload, { orderId: o.orderId, unitId: uA, slipId: sid, reason: "ORDER_CANCELLED", amountSatang: 35_000 }, "payload"); await call(consumer(EV_PAC), { id: rid("e"), tenantId: tA, type: EV_PAC, payload: p.payload, systemId: null, unitId: uA }); const code = (await q<{ c: string }>(`SELECT COALESCE(code, "orderNo") c FROM "TicketOrder" WHERE id = $1`, [o.orderId]))[0].c;
    const n = await q<{ title: string; body: string | null; recipientUserId: string | null }>(`SELECT title, body, "recipientUserId" FROM "AppNotification" WHERE "tenantId" = $1 AND (title || ' ' || COALESCE(body, '')) LIKE $2`, [tA, `%${code}%`]); eq(n.map((x) => x.recipientUserId), [U.oa], "แจ้งเตือน"); ok(![PHONE, BUYER, PAYER_MASK].some((x) => JSON.stringify(n).includes(x)), "ข้อมูลบุคคลในแจ้งเตือน");
  });
  await st("M-9", "งานถูกยกเลิก (commit) ระหว่างสลิปรอ claim แถวออเดอร์ ⇒ ไม่ลงเงิน ไม่มีบิล · EVENT_CANCELLED 1 · ไม่มี audit จ่าย (r1 m1)", async () => {
    needSetup(); const ev = await mkEvent("M9", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); needBuilt();
    const cl = await pool.connect(); let p: Promise<Rec> | null = null; let n = 0;
    try {
      await cl.query("BEGIN"); const root = (await cl.query<{ p: number }>(`SELECT pg_backend_pid() AS p`)).rows[0].p; await cl.query(`SELECT id FROM "TicketOrder" WHERE id = $1 FOR UPDATE`, [o.orderId]); p = deliver(sid);
      for (let i = 0; i < 300 && !n; i++) { n = (await q<{ n: number }>(`SELECT count(*)::int n FROM pg_stat_activity a WHERE $1 = ANY(pg_blocking_pids(a.pid))`, [root]))[0].n; if (!n) await sleep(60); }
      await cancelEvent(ev); await cl.query("COMMIT");
    } finally { await cl.query("ROLLBACK").catch(() => undefined); cl.release(); await Promise.allSettled([p]); }
    ok(n > 0, "สลิปไม่ได้มารอแถวออเดอร์"); eq((await p!).ok, "VOID", "consumer"); await expectNotApplied(o.orderId, "PENDING", "EVENT_CANCELLED", "ผล"); eq([await paidEvents(o.orderId), (await auditsOf(o.orderId, AU_PAID)).length], [0, 0], "ย้อนทั้งธุรกรรม");
  });
  await st("M-10", "แจ้งเตือนเหตุเดียวกันพร้อมกัน 5 ⇒ เจ้าของร้านได้ 1 ใบ", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("M10"); const o = await pubOrder(ev, 1); const payload = { orderId: o.orderId, unitId: uA, slipId: rid("s"), reason: "ORDER_CANCELLED", amountSatang: 35_000 };
    const rs = await Promise.all([1, 2, 3, 4, 5].map(() => call(consumer(EV_PAC), { id: rid("e"), tenantId: tA, type: EV_PAC, payload, systemId: null, unitId: uA }))); eq([rs.map((r) => r.ok), (await notifs(o.orderId)).length], [Array(5).fill("VOID"), 1], "ผล");
  });
  groupLine("M");

  console.log("\n── R: แข่ง / ลองใหม่ (จัดลำดับด้วยล็อกแถวออเดอร์) ──");
  await st("R-1", "ร้านกดก่อนครึ่งก้าว ∥ สลิป ⇒ ร้านชนะ · บิล 1 · audit markPaid 1 paidBySlip 0 · DUPLICATE_PAYMENT 1", async () => {
    needSetup(); const ev = await mkEvent("R1", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); needBuilt(); const [m] = await queued(o.orderId, [() => markPaidAs(uPos, o.orderId), () => deliver(sid)]);
    eq([m.ok, (await liveBills(o.orderId)).length, await paidEvents(o.orderId), (await auditsOf(o.orderId, "ticket.order.markPaid")).length, await paidNet(o.orderId), await pacReasons(o.orderId)], [true, 1, 1, 1, 0, ["DUPLICATE_PAYMENT"]], "ผล"); await bal(ev);
  });
  await st("R-2", "สลิปมาก่อนครึ่งก้าว ∥ ร้านกด ⇒ สลิปชนะ · ร้านได้ STATE_CONFLICT · บิล 1 · ไม่มี DUPLICATE_PAYMENT", async () => {
    needSetup(); const ev = await mkEvent("R2", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); needBuilt(); const [, m] = await queued(o.orderId, [() => deliver(sid), () => markPaidAs(uPos, o.orderId)]);
    eq([m.ok, m.code, (await auditsOf(o.orderId, "ticket.order.markPaid")).length, await pacReasons(o.orderId)], [false, "STATE_CONFLICT", 0, []], "ร้าน"); await expectPaid(ev, o, 1, ["PROMPTPAY:-"], "ผล"); await bal(ev);
  });
  await st("R-3", "ตัวกวาดหมดเวลาถึงแถวก่อน ∥ สลิป ⇒ CANCELLED ไม่ฟื้น + ORDER_CANCELLED · สลิปถึงก่อน ∥ ตัวกวาด ⇒ PAID + CONVERTED · ตัวนับตรง", async () => {
    needSetup(); const e1 = await mkEvent("R3a"), e2 = await mkEvent("R3b"); const a = await pubOrder(e1, 1), b = await pubOrder(e2, 1); const s1 = await mkSlip({ orderId: a.orderId, expected: 35_000 }), s2 = await mkSlip({ orderId: b.orderId, expected: 35_000 }); needBuilt();
    await expireHold(a.holdId); await queued(a.orderId, [expire, () => deliver(s1)]); await expectNotApplied(a.orderId, "CANCELLED", "ORDER_CANCELLED", "ตัวกวาดก่อน"); eq(await star(e1.s, e1.types[0]), { sold: 0, held: 0 }, "ตัวนับ"); await expireHold(b.holdId); await queued(b.orderId, [() => deliver(s2), expire]); await expectPaid(e2, b, 1, [], "สลิปก่อน"); await bal(e1); await bal(e2);
  });
  await st("R-4", "POS ล้มไม่มีบิล ⇒ consumer โยน (คิวลองใหม่) · PENDING hold ACTIVE · ไม่มี paidAfterCancel · ลองใหม่ ⇒ PAID บิลเดียว (MU-7)", async () => {
    needSetup(); const ev = await mkEvent("R4", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); needBuilt(); const off = await insFault("r4", "PosSale", `NEW."sourceId" = '${o.orderId}'`); let r: Rec = {}; try { r = await deliver(sid); } finally { await off(); }
    eq([r.ok, (await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, await paidNet(o.orderId), await pacReasons(o.orderId)], ["THROW", "PENDING", "ACTIVE", 0, []], "ตอนล้ม"); await deliver(sid); await expectPaid(ev, o, 1, ["PROMPTPAY:-"], "ลองใหม่"); eq(await pacReasons(o.orderId), [], "paidAfterCancel");
  });
  await st("R-5", "เขียน audit paidBySlip ไม่ได้ครั้งแรก ⇒ หลังลองใหม่ PAID · audit 1 · บิล 1 · ไม่มี DUPLICATE_PAYMENT ปลอม (audit ต้องอยู่ในธุรกรรม claim · MU-8)", async () => {
    needSetup(); const ev = await mkEvent("R5", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); needBuilt(); const off = await insFault("r5", "AuditLog", `NEW.action = '${AU_PAID}' AND NEW."tenantId" = '${tA}'`); let r: Rec = {}; try { r = await deliver(sid); } finally { await off(); }
    eq([r.ok, (await ordRow(o.orderId)).status], ["THROW", "PENDING"], "ตอนล้ม"); await deliver(sid); await expectPaid(ev, o, 1, ["PROMPTPAY:-"], "ลองใหม่"); eq(await pacReasons(o.orderId), [], "paidAfterCancel");
  });
  await st("R-6", "ร้านกดรับเงินแทนระหว่างรอคิวลองใหม่ (หลัง POS ล้มของสลิป) ⇒ ผู้จ่าย = ร้าน · สลิปลองใหม่ ⇒ DUPLICATE_PAYMENT (audit ที่ถอยแล้วไม่นับ)", async () => {
    needSetup(); const ev = await mkEvent("R6", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); needBuilt(); const off = await insFault("r6", "PosSale", `NEW."sourceId" = '${o.orderId}'`); try { await deliver(sid); } finally { await off(); }
    ok((await markPaidAs(uPos, o.orderId)).ok === true, "ร้านกด"); await deliver(sid); eq([(await liveBills(o.orderId)).length, await paidNet(o.orderId), await pacReasons(o.orderId)], [1, 0, ["DUPLICATE_PAYMENT"]], "ผล");
  });
  await st("R-7", "บิล POS ล้มจนคิวตายครบ 5 ครั้ง ⇒ PAY_FAILED 1 ใบ + เจ้าของร้านได้แจ้ง 1 ครั้ง (ครั้งที่ 1–4 ยังไม่แจ้ง) · ออเดอร์ถูกกวาดแล้วสลิปส่งซ้ำ ⇒ เหตุ ORDER_CANCELLED ยังแจ้งได้ (r1 MAJOR-1)", async () => {
    needSetup(); await slipOn(uPos); const ev = await mkEvent("R7", { unitId: uPos }); const o = await pubOrder(ev, 1); const s = await sentSlip(uPos, o); await approve(s.id); let early = -1;
    const off = await insFault("r7", "PosSale", `NEW."sourceId" = '${o.orderId}'`);
    try { for (let i = 0; i < 14 && (await evtOf(s.id)).status === "PENDING"; i++) { const e = await evtOf(s.id); if (e.attempts === 4) early = (await pacOf(o.orderId)).length; await q(`UPDATE "OutboxEvent" SET "availableAt" = "createdAt" WHERE id = $1 AND status = 'PENDING'`, [e.id]); await drainAll(); } } finally { await off(); }
    const e = await evtOf(s.id); eq([e.status, e.attempts, early, (await ordRow(o.orderId)).status, await pacReasons(o.orderId)], ["FAILED", 5, 0, "PENDING", ["PAY_FAILED"]], "คิวตาย"); for (let i = 0; i < 4 && !(await notifs(o.orderId)).length; i++) await drainAll();
    const [p] = await pacOf(o.orderId); eq(p.payload, { orderId: o.orderId, unitId: uPos, slipId: s.id, reason: "PAY_FAILED", amountSatang: 35_000 }, "payload"); await call(consumer(EV_PAC), { id: rid("e"), tenantId: tA, type: EV_PAC, payload: p.payload, systemId: null, unitId: uPos });
    const n = await notifs(o.orderId); eq(n.length, 1, "แจ้งเตือน"); ok(/ลงเงินไม่สำเร็จ/.test(n[0]) && /กดรับเงิน/.test(n[0]), n[0]); await expireHold(o.holdId); await expire(); await deliver(s.id); eq([(await ordRow(o.orderId)).status, await pacReasons(o.orderId)], ["CANCELLED", ["PAY_FAILED", "ORDER_CANCELLED"]], "หลังกวาด");
    await call(consumer(EV_PAC), { id: rid("e"), tenantId: tA, type: EV_PAC, payload: (await pacOf(o.orderId))[1].payload, systemId: null, unitId: uPos }); eq((await notifs(o.orderId)).length, 2, "เหตุที่สองไม่ถูกบัง"); await bal(ev);
  });
  await st("R-8", "โปรเซสตายหลัง claim ก่อนออกบิล ⇒ ใน 60 วิ โยนให้คิวลองใหม่ ไม่ฟ้องจ่ายซ้ำ · โยนครั้งสุดท้ายของคิว ⇒ PAY_FAILED · เกิน 60 วิ ⇒ จบ", async () => {
    needSetup(); const ev = await mkEvent("R8", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); needBuilt();
    await q(`UPDATE "TicketOrder" SET status = 'PAID', "paidAt" = $2 WHERE id = $1`, [o.orderId, new Date()]); await insertRow("AuditLog", { tenantId: tA, unitId: uPos, actorType: "SYSTEM", action: AU_PAID, targetType: "TicketOrder", targetId: o.orderId, after: { orderId: o.orderId, slipId: sid } });
    const payload = { slipId: sid, domain: "TICKET", refType: "TICKET_ORDER", refId: o.orderId, amountSatang: 35_000, status: "APPROVED" }; const got: unknown[] = [];
    for (const attempts of [3, 4]) { const id = await insertRow("OutboxEvent", { tenantId: tA, unitId: uPos, type: EV_APPROVED, idempotencyKey: `qck13c-${hex(8)}`, payload, status: "DONE", attempts }); await q(`UPDATE "TicketOrder" SET "paidAt" = $2 WHERE id = $1`, [o.orderId, new Date()]); got.push((await call(consumer(EV_APPROVED), { id, tenantId: tA, type: EV_APPROVED, payload, systemId: null, unitId: uPos })).ok, await pacReasons(o.orderId)); }
    eq(got, ["THROW", [], "THROW", ["PAY_FAILED"]], "ใน 60 วิ"); await q(`UPDATE "TicketOrder" SET "paidAt" = $2 WHERE id = $1`, [o.orderId, addMin(new Date(), -2)]); eq([(await deliver(sid)).ok, await pacReasons(o.orderId)], ["VOID", ["PAY_FAILED"]], "เกิน 60 วิ");
  });
  await st("R-9", "หน่วยผูก POS: บิลล้ม → หมดเวลา ตัวกวาดยกเลิก → คิวลองใหม่ ⇒ ไม่ฟื้น · ORDER_CANCELLED 1 · ตัวนับตรง", async () => {
    needSetup(); const ev = await mkEvent("R9", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); needBuilt(); const off = await insFault("r9", "PosSale", `NEW."sourceId" = '${o.orderId}'`); let r: Rec = {}; try { r = await deliver(sid); } finally { await off(); }
    eq(r.ok, "THROW", "บิลล้ม"); await expireHold(o.holdId); await expire(); await deliver(sid); await expectNotApplied(o.orderId, "CANCELLED", "ORDER_CANCELLED", "ผล"); eq([await admSt(o.orderId), await star(ev.s, ev.types[0])], [["VOID"], { sold: 0, held: 0 }], "ตั๋ว/ตัวนับ"); await bal(ev);
  });
  groupLine("R");

  console.log("\n── X: ระบบอื่นใน event เดียวกัน ──");
  await st("X-1", "ตัวของตั๋วโยน (POS ล้ม) ⇒ จองคิว/หอ/โรงแรม ยังถูกเรียกครบใน event เดียวกัน · ทั้งก้อนโยนให้คิวลองใหม่ (MU-9)", async () => {
    needSetup(); const ev = await mkEvent("X1", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); const fp: [string, string][] = [];
    for (const [n, f] of others) for (const t of await slipReads(sid, () => (f as AnyFn)({ id: rid("e"), tenantId: tA, unitId: uPos, payload: { slipId: sid } }) as Promise<unknown>)) fp.push([n, t]); needBuilt();
    const off = await insFault("x1", "PosSale", `NEW."sourceId" = '${o.orderId}'`); let r: Rec = {}; let seen = new Set<string>(); try { seen = await slipReads(sid, async () => { r = await deliver(sid, { domain: undefined }); }); } finally { await off(); }
    eq([r.ok, fp.filter(([, t]) => !seen.has(t)).map(([n]) => n)], ["THROW", []], "ระบบที่ไม่ถูกเรียก"); await deliver(sid);
  });
  await st("X-2", "ตัวของจองคิวโยน (ฉีดล้มตอนอ่านสลิป) ⇒ ตั๋วยังลงเงินครบ · ทั้งก้อนโยน · ส่งซ้ำแล้วไม่จ่ายซ้ำ/ไม่ฟ้อง (MU-9 · MU-2)", async () => {
    needSetup(); const ev = await mkEvent("X2", { unitId: uPos }); const o = await pubOrder(ev, 1); const sid = await mkSlip({ unitId: uPos, orderId: o.orderId, expected: 35_000 }); const bk = await slipReads(sid, () => (others[0][1] as AnyFn)({ id: rid("e"), tenantId: tA, unitId: uPos, payload: { slipId: sid } }) as Promise<unknown>); ok(bk.size > 0, "ลายนิ้วมือจองคิว"); needBuilt();
    let hit = 0; sqlFault = (x) => { const y = x.vals.includes(sid) && bk.has(x.text.replace(/\s+/g, " ")); if (y) hit++; return y; }; let r: Rec = {}; try { r = await deliver(sid); } finally { sqlFault = null; }
    eq([hit > 0, r.ok], [true, "THROW"], `ฉีดล้ม ${fmt(r)}`); await expectPaid(ev, o, 1, ["PROMPTPAY:-"], "ตั๋ว"); eq((await deliver(sid)).ok, "VOID", "ส่งซ้ำ"); await expectPaid(ev, o, 1, ["PROMPTPAY:-"], "หลังส่งซ้ำ"); eq(await pacReasons(o.orderId), [], "paidAfterCancel");
  });
  groupLine("X");

  console.log("\n── P: ข้อมูลบุคคล ──");
  await st("P-1", "ไฟล์สลิปเก็บส่วนตัว (private://) · ลิงก์ดูได้เฉพาะผู้มีสิทธิ์ตรวจสลิปของร้าน (เจ้าของร้านอื่น ⇒ ไม่ได้)", async () => {
    needSetup(); await slipOn(uA); const ev = await mkEvent("P1"); const o = await pubOrder(ev, 1); ok((await submitT(uA, o.token)).ok === true, "ส่ง"); const s = (await slipsOf(o.orderId))[0]; const f = (await q<{ cdnUrl: string; path: string }>(`SELECT "cdnUrl", path FROM "FileAsset" WHERE id = $1 AND "tenantId" = $2`, [s.fileId, tA]))[0]; ok(f?.cdnUrl.startsWith("private://") && f.path.includes("/private/"), "ไฟล์ต้องส่วนตัว");
    const u = SV.mod?.slipFileUrl as AnyFn; const a = await call(u, { userId: U.oa }, { tenantId: tA }, s.id), b = await call(u, { userId: U.ob }, { tenantId: tB }, s.id), c = await call(u, { userId: U.ob }, { tenantId: tA }, s.id); eq([a.ok, b.ok, c.ok], [true, false, false], "สิทธิ์");
  });
  await st("P-2", "ทั้งร้านหลังรันครบ: outbox · audit · แจ้งเตือน · OpsEvent ของร้านไม่มีชื่อ/เบอร์ผู้ซื้อ ชื่อผู้โอน หรือ token ออเดอร์", async () => {
    needSetup(); const ev = await mkEvent("P2", { unitId: uAu }); await slipOn(uAu); const o = await pubOrder(ev, 2); ok((await submitT(uAu, o.token, { qrPayload: fakeQr() })).ok === true, "ส่ง"); await deliver((await slipsOf(o.orderId))[0].id); await svc("cancelOrderAs", as(), { unitId: uAu, orderId: o.orderId }); await deliver(await mkSlip({ unitId: uAu, orderId: o.orderId }));
    const bad: string[] = []; const terms = [BUYER, PHONE, PAYER_FULL, PAYER_MASK, "นามสกุลลับ", o.token]; const typed: [string, string][] = [["OutboxEvent", `type LIKE 'ticket.%' OR type LIKE 'payment.slip.%'`], ["AuditLog", `action LIKE 'ticket.%' OR action LIKE 'payments.slip.%'`], ["AppNotification", "true"], ["OpsEvent", "true"]];
    for (const [t, w] of typed) for (const r of await q(`SELECT row_to_json(x)::text AS j FROM "${t}" x WHERE "tenantId" = $1 AND (${w})`, [tA])) for (const x of terms) if (String(r.j).includes(x)) bad.push(`${t}: ${x.slice(0, 6)}…`); eq([...new Set(bad)], [], "ที่หลุด");
  });
  groupLine("P");

  console.log("\n── I: ข้อคงที่ตัวนับ ──");
  await st("I-1", "I-1/I-1c ตรงทุกอีเวนต์ของชุด (หลังกวาดครั้งสุดท้าย)", async () => {
    needSetup(); await expire(); const bad: string[] = [];
    for (const e of touchedEvents) { const b = await balance(e); if (b.length && !(b.length === 1 && b[0].startsWith("ไม่มีแถว"))) bad.push(`${e.slice(-6)}: ${b.join(" ")}`); } eq(bad, [], "ทุกอีเวนต์");
  });

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) { record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1; }
finally {
  for (const s of dropSql) await pool.query(s).catch(() => undefined);
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = (await q<{ n: number }>(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0].n; if (left) console.log(`  ⚠️ ร้านค้าง ${left}`); } catch { /* */ }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
console.log(`\n===== QC TRIPS K1.3 c · สลิปโอนเงินของออเดอร์ตั๋วออนไลน์ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP") })}`);
process.exit(exitCode);
