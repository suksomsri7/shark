// QC — TRIPS K1.1 · ตั๋ว V2: migration ticket_v2 + backfill ขั้นเดียว + ตัวนับรอบ/โควตาเป็นตัวตัดสิน + ทางเดิมย้ายมาคำสั่งอะตอม + ค่าตั้ง ticket + ticketSellable
// oracle ของผู้เขียนข้อสอบ (รอบ 0 + r1 ตามมติผู้คุม รอบ 2) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม)
// สัญญา: ledger/trips-briefs/K1.1-current.md (+ มติผู้คุม รอบ 1 · **รอบ 2 ชนะเมื่อขัด**) · reviews/K1.1-brief-review.md (B-3 M-1 M-6 M-7 M-8 m-1 m-2 m-4 m-5 m-8 m-9)
//        ledger/TRIPS-CORE-CONTRACT.md §B.3 §C §D.0 §D.1 §D.4 §D.5 §E §F.2 §K §N.3 · ledger/TRIPS-DEFAULTS.md §3 (K1–K15) + X4
//
// ═══ สัญญาชื่อ (SN) — ผู้สร้างทำตามตรงตัว ═══
// SN-1 migration: โฟลเดอร์เดียว prisma/migrations/<14 หลัก > 20270211000000>_ticket_v2/{migration.sql,down.sql}
//      migration.sql: มี `SET lock_timeout` … `RESET lock_timeout` · ไม่มี DROP/RENAME/CREATE TYPE/ALTER TYPE/SET NOT NULL/CONCURRENTLY/_prisma_migrations/BEGIN;/COMMIT;
//      CREATE TABLE/CREATE [UNIQUE] INDEX/ADD COLUMN ทุกตัวมี IF NOT EXISTS · ทั้งไฟล์รันซ้ำบนฐานที่ลงแล้วได้ไม่ error
// SN-2 บล็อก backfill อยู่ท้าย migration.sql ระหว่างบรรทัด `-- BEGIN ticket_v2_backfill` และ `-- END ticket_v2_backfill` (อย่างละครั้ง)
//      ในบล็อก: ไม่มีคำสั่งคุมธุรกรรม/DDL · ชื่อตารางไม่ระบุ schema (ข้อสอบรันบล็อกใน schema ชั่วคราวผ่าน search_path) · มี AT TIME ZONE 'UTC' + 'Asia/Bangkok'
//      หลัง END มีได้แค่คอมเมนต์ / RESET lock_timeout
// SN-3 ตาราง (ชนิด Postgres): ทั้ง 5 ตารางมี "tenantId" "unitId" text NOT NULL · สถานะเป็น text + CHECK (ไม่มี enum ใหม่) · ไม่มี FK เข้า/ออก
//      TicketSession(eventId, startsAt ts, endsAt ts?, localDate date, status text CHECK OPEN|CLOSED|CANCELLED, capacity int?, sold/held/reserved int default 0, cutoffAt ts?, version int default 0)
//        UNIQUE(eventId,startsAt) · INDEX(tenantId,unitId,localDate)
//      TicketChannelQuota(sessionId, ticketTypeId?, channel text, quota int, sold/held int default 0) · UNIQUE NULLS NOT DISTINCT(sessionId,ticketTypeId,channel) · INDEX(sessionId)
//      TicketHold(sessionId, orderId?, basketId?, channel, agentAccountId?, lines jsonb, qty int, purpose text, capKeyHash, requestHash, idempotencyKey, status CHECK ACTIVE|CONVERTED|EXPIRED|RELEASED, expiresAt ts, releasedReason?)
//        UNIQUE(tenantId,idempotencyKey) · partial INDEX("expiresAt") WHERE status='ACTIVE'
//      TicketBatch(agentAccountId, ticketTypeId, sessionId?, qty, issued/returned default 0, consignment bool, returnBy?, status text default 'ACTIVE' CHECK ACTIVE|SETTLED|VOID) · INDEX(tenantId,agentAccountId)
//      TicketScan(admissionId, gateId, deviceId, scannedAt, receivedAt, result CHECK FIRST|REENTRY|DUPLICATE|INVALID) · INDEX(admissionId,scannedAt)
//      TicketOrder + sessionId? agentAccountId? batchId? holdId? basketId? policySnapshot jsonb? publicTokenHash? (UNIQUE) code? (UNIQUE(tenantId,code)) currency text NOT NULL default 'THB' · INDEX(sessionId,status)
//      TicketAdmission + sessionId? validFrom? validTo? maxEntries int default 1 · entries int default 0 · holderName? transferredFromId? batchId? · INDEX(sessionId,status)
//      TicketEvent/TicketType + nameEn text?
//      CHECK ≥ 0: TicketSession sold held reserved capacity · TicketChannelQuota sold held · TicketBatch qty issued returned · ไม่มี CHECK sold ≤ quota/capacity
//      CHECK ทุกตัวอยู่ในบรรทัด CREATE TABLE IF NOT EXISTS · ตารางเดิมไม่เพิ่ม CHECK/ADD CONSTRAINT (มติ 2.11) · migration.sql ทั้งไฟล์รัน 2 ครั้งติดกันได้
// SN-4 ไฟล์/ฟังก์ชัน: src/lib/modules/ticket/{quota,sellable-impl,numbering,snapshot,jobs,index}.ts · defs src/lib/core/settings/defs/ticket.ts
//      facade `@/lib/modules/ticket` ส่งออก: ticketSellable (Sellable kind "TICKET") · expireHolds · sellView · sessionCounters
//      expireHolds(client, now: Date, opts?: {signal, deadline}) ⇒ { expired, sessions, cancelledOrders, converted, failed: [{sessionId, code}] } (มติ 2.7)
//      sellableFor("TICKET") = { ok:true, value: ticketSellable } · minute-jobs.ts ลงงาน name "ticket.expireHolds" เรียก expireHolds(<client>, now, …)
//      service.createOrder รับ `sessionId?` · รอบ ≥ 2 ไม่ส่ง ⇒ "กรุณาเลือกรอบ" · sessionId ไม่ใช่รอบของอีเวนต์ในร้าน/หน่วยนี้ ⇒ "ไม่พบอีเวนต์" · รอบไม่ OPEN ⇒ "อีเวนต์นี้ปิดการขายแล้ว" (มติ 2.2)
//      reserveInTx(tx, ctx, แถวทั้งหมดของบรรทัดเดียว, {op, qtyPublic, qtyAllot, pax}) ⇒ Reservation {kind:"TICKET", slotId, qtyPublic: Σpax, qtyAllot:0, unitIds:[]} · CONVERT/RELEASE = ล็อกอย่างเดียว · finalizeInTx ⇒ {holds?|bookings?, ledger: []}
//      sellView(ctx: SellCtx, eventId, from, to) ⇒ { event:{id,name,nameEn,venue,cover}, types:[{id,name,nameEn,description,priceSatang}] (active เรียง sortOrder), sessions:[{slotId,startsAt,localDate,status,publicLeft,left:{[ticketTypeId]:number}}] } | null
//        left[type] = min(แถว (type,*), (type,ctx.channel), (null,ctx.channel), ที่ว่างรอบ) ตัดที่ 0 · ไม่พบ/ร้านอื่น/PUBLIC บนอีเวนต์ไม่เผยแพร่ ⇒ null
//      sessionCounters ⇒ [{ sessionId,startsAt,localDate,status,capacity,sold,held,reserved, quotas:[{id,ticketTypeId,channel,quota,sold,held}] }] (เรียง startsAt)
// SN-5 รหัสผิดพลาด: SellResult ตาม core/sellable.ts (ไม่ throw) — รหัสตามใบ §3.3 · เส้นเดิมไม่มีรหัสใหม่ (ข้อความเดิมทุกคำ · OC-3)
//      ช่องทาง (มติ 2.4): hold/confirm/cancel EXECUTE เฉพาะ STAFF · PUBLIC ⇒ FORBIDDEN (ข้อความ/รายละเอียดมี PUBLIC_NOT_ENABLED) · AGENT/SYSTEM ⇒ FORBIDDEN
//      PUBLIC อ่านได้ (availability/quote/sellView) เฉพาะ PUBLISHED + archivedAt NULL · อื่น ⇒ NOT_FOUND / null · confirm รับเฉพาะ pay.method PAY_NOW (อื่น ⇒ VALIDATION · มติ 2.12)
//      TicketHold ของ STAFF: idempotencyKey = `st:<userId>:<key>` ตรงตัว · capKey `st:<userId>` (capKeyHash hex64) · K1.1 ไม่ปล่อย outbox `ticket.*` ใหม่ (มติ 2.3)
// SN-6 ค่าตั้ง: โดเมน "ticket" 16 คีย์ (K1–K15 + X4 ticket.sell.orderPrefix) — ORACLE-EDIT K1.2a3 (ใบ §8.2.6): +ticket.sell.openDatedEnabled (a3-1 · OQ261) ⇒ 17 คีย์ เมื่อ defs/ticket.ts มีคีย์นี้ · แม่แบบ DIVE_SHOP DAY_TOUR LIVEABOARD ATTRACTION · SNAPSHOT_KEYS["ticket.order"] = K4 K5 K6 K7 K8 K9 K15
//      สิทธิ์ ticket.settings.edit · ticket.settings.money ใน permissions.ts
//
// ═══ ค่าที่ผู้เขียนข้อสอบเลือกเมื่อใบไม่ชัด (OC) ═══
// I-1 (มติ 2.1 · ใช้ทุกที่): แถว (type,"*",รอบ).sold = ตั๋วไม่ VOID ของออเดอร์ PENDING|PAID ที่ holdId IS NULL หรือ hold ≠ ACTIVE · held = Σ qty ของ TicketHold ACTIVE ตามบรรทัด
//      TicketSession.sold/held = Σ แถว (type,"*") · สำเนา TicketType.sold = Σ ทุกรอบ (sold + held) (มติ 2.10) · convert ไม่เปลี่ยนสำเนา
// OC-1 (เปลี่ยน · มติ 2.1) backfill นับใหม่ทั้งฐานด้วย I-1 (รวมรอบ/แถวที่มีอยู่แล้ว) · quota ของแถวที่มีอยู่ไม่เขียนทับ · sessionId NULL ผูก/นับเข้ารอบเริ่มต้น (startsAt = TicketEvent.startAt)
//      ฟิกซ์เจอร์ TicketHold.lines = [{ ticketTypeId, paxTypeId, qty }] (ใบไม่ระบุรูป · ใส่ทั้งสองชื่อ)
// OC-2 ข้อสอบรันบล็อก backfill ใน schema ชั่วคราว (CREATE TABLE … LIKE … INCLUDING ALL) ด้วย search_path แล้ว ROLLBACK — ไม่แตะร้านอื่นของฐานเลน
// OC-3 เส้นเดิมที่ล้มเพราะตัวนับใหม่ใช้ข้อความ `ตั๋ว "<ชื่อ>" เต็มแล้ว` · ล้มที่รอบ/แถว (null,ch) ใช้ชื่อบรรทัดแรก · ล้มที่ (type,·) ใช้ชื่อบรรทัดนั้น
// OC-4 ช่องทางเส้นเดิม STAFF→COUNTER · ONLINE→WEB · บังคับแถว (type,ch) และ (null,ch) ด้วย
// OC-5 (เปลี่ยน) eventSummary/listPublicEvents: quota = Σ แถว (type,"*") ทุกรอบ · sold ที่แสดง = Σ (sold + held) · remaining = max(0, quota − sold − held)
// OC-6 (เปลี่ยน) แถว (type,"*") ที่สร้างตอนขาย: quota = TicketType.quota · sold/held ตาม I-1
// OC-7 (เปลี่ยน) availability: from/to = "YYYY-MM-DD" รวมปลาย เทียบ localDate · publicLeft = min(ที่ว่างรอบถ้ามี capacity, Σ ประเภท active ของ left[type], แถว (null,ctx.channel))
//      status: CANCELLED/CLOSED ตามรอบ · OPEN ที่ startsAt − K2 ≤ ctx.now ⇒ CUTOFF
// OC-8 TicketHold.idempotencyKey = `st:<userId>:<key>` (มติ 2.4)
// OC-9 code = `<X4>-<YY><MM>-<NNNN>` · YY = (ค.ศ. ของ localDate + 543) mod 100 · MM ของ localDate · SellCounter series = X4 ("TK") ต่อ tenant · ใบแรก 0001 · เกิน 9999 ⇒ 5 หลัก · X4 ห้าม TR/LB/ST/CR
// OC-10 cancel EXECUTE ของ PENDING: hold ⇒ RELEASED · ออเดอร์ CANCELLED + cancelledAt · ตั๋ว VOID · held − n · สำเนา − n · คีย์เดิมซ้ำ = ok (กันซ้ำด้วยสถานะ)
// OC-11 expireHolds/sellable ตัดสินเวลาจากอาร์กิวเมนต์ now / ctx.now (ไม่ใช่ now() ของฐาน) · hold.expiresAt = ctx.now + K1 นาที พอดี
// OC-12 dues = 1 งวด { seq 1, amount.satang = ยอดรวม, dueAt = ctx.now ของ confirm + K1 } · taxKind "VAT7" เมื่อ K7 STANDARD · NO_REFUND ⇒ cancelLadder [] · QUOTE ⇒ refund 0 · ladderStep null · source "SNAPSHOT"
//      K5 = LADDER ⇒ cancelLadder [] + warning TICKET_LADDER_NOT_SUPPORTED
// OC-13 (เปลี่ยน · มติ 2.6) K11 = {WEB, COUNTER, AGENT_PORTAL, OTA} null ทุกตัว · K13 = {confirmation, reminder, sessionCancelled} แม่แบบ true/false/true · _fallback false ทั้งสาม · K4 _fallback {maxTimes:0, beforeMinutes:0} · K1 _fallback 10
// OC-14 editPermission: sensitivity MONEY ⇒ ticket.settings.money · ทุกคีย์ ∈ {ticket.settings.edit, ticket.settings.money}
// OC-15 migrate diff: คำสั่งที่แตะตาราง Ticket* ได้เฉพาะ DROP INDEX / DROP CONSTRAINT ที่ชื่อจดไว้ในคอมเมนต์ ticket.prisma (SQL มือ)
// OC-16 (เปลี่ยน) X3 ไม่พึ่ง FIFO: ตัวขวางถือ TicketType ⇒ updateTicketType ถือรอบ (1a) ไว้ก่อนคำขอซื้อเริ่ม (พิสูจน์ด้วย probe) ⇒ คำขอซื้อทุกตัวเห็น quota ใหม่
//
// 🔴 แถวทดสอบอยู่ใต้ร้านชั่วคราว slug `trips-k11-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่แตะร้าน seed · บล็อก backfill/down/migration รันใน tx ที่ ROLLBACK เสมอ
// 🔴 ยังไม่มีตาราง/โมดูล/ฟังก์ชัน = NOTBUILT ("ยังไม่สร้าง" · ไม่ใช่ exception) · ข้อควบคุม PC/L/E-12 ต้องเขียวตั้งแต่รอบ 0 · exit: FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.1.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));
pg.types.setTypeParser(1082, (s: string) => s);

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 360); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const nb = (what: string): never => { throw new NotBuilt(what); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); }
  catch (e) { record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+[a-z]?$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const stripSqlComments = (s: string) => s.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `k11qc_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck11${hex(6)}`;
const SLUG = "trips-k11-", EMAIL_PREFIX = "trips-k11-", CTL_PREFIX = "_qc_k11_ctl_", BF_PREFIX = "_qc_k11_bf_";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const thaiDate = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const beYYMM = (ymd: string) => `${String((Number(ymd.slice(0, 4)) + 543) % 100).padStart(2, "0")}${ymd.slice(5, 7)}`;
const BASE_SHA = "6a1320a9e"; // HEAD ตอนเขียนข้อสอบรอบ 0 (ใบ + มติรอบ 1)
// ORACLE-EDIT K1.2a1 (ผู้เขียนข้อสอบ · ใบ K1.2-current §5.3 §5.4 §5.5 §7): ทรีที่มี migration ticket_k12 = โค้ด a1 ลงแล้ว ⇒ ข้อที่ "ความจริงเปลี่ยนตามเจตนา" ใช้ค่าหลัง a1 (S-10 · R2-4 · R2-9 · R2-12) · ข้ออื่นต้องเขียวเหมือนเดิม
const K12_A1 = existsSync(join(ROOT, "prisma/migrations/20270212000000_ticket_k12/migration.sql"));
// ORACLE-EDIT K1.2a3 (ผู้เขียนข้อสอบ 19 ธ.ค. 2569 · ใบ K1.2-current §8.2.6 "ORACLE-EDIT ที่คาด" E-1 R2-13): a3-1 เพิ่มคีย์สวิตช์ OQ261 ในทะเบียน ticket (16 ⇒ 17) ·
//   ข้อที่วนตาม K (ชนิด/chain/ความไว ฯลฯ) ไม่เปลี่ยน · คีย์ใหม่ตรวจนิยามเต็มใน qc-trips-k1.2a3 R-1
const K12_A3_OD = "ticket.sell.openDatedEnabled";
const K12_A3 = /["']ticket\.sell\.openDatedEnabled["']/.test(existsSync(join(ROOT, "src/lib/core/settings/defs/ticket.ts")) ? readFileSync(join(ROOT, "src/lib/core/settings/defs/ticket.ts"), "utf8") : "");
// ORACLE-EDIT K1.3 a1 (ผู้คุมอนุมัติ 19 ธ.ค. · ใบ K1.3 §3.1): a1 เพิ่มสวิตช์ ticket.sell.onlineEnabled (U_P) + ticket.sell.slipEnabled (U) ในทะเบียน ticket (17 ⇒ 19) ·
//   ข้อ BL-3: markPaid แปลง hold ทันทีหลังจบบล็อก POS (ใบ §3.4 B1) ⇒ หลัง markPaid = PAID/CONVERTED และตัวกวาดไม่มีอะไรให้แปลง (converted = 0)
const K13_ON = "ticket.sell.onlineEnabled", K13_SLIP = "ticket.sell.slipEnabled";
const K13_A1 = /["']ticket\.sell\.onlineEnabled["']/.test(existsSync(join(ROOT, "src/lib/core/settings/defs/ticket.ts")) ? readFileSync(join(ROOT, "src/lib/core/settings/defs/ticket.ts"), "utf8") : "");

// ═══════════════ สเปก ═══════════════
const MIG_RE = /^(\d{14})_ticket_v2$/;
const MIG_AFTER = "20270211000000";
const BF_BEGIN = "-- BEGIN ticket_v2_backfill", BF_END = "-- END ticket_v2_backfill";
const NEW_TABLES = ["TicketSession", "TicketChannelQuota", "TicketHold", "TicketBatch", "TicketScan"] as const;
const LEGACY = ["TicketEvent", "TicketType", "TicketOrder", "TicketAdmission"] as const;
const TS = "timestamp without time zone";
type ColSpec = [string, string, "NO" | "YES", RegExp?];
const COLS: Record<string, ColSpec[]> = {
  TicketSession: [["tenantId", "text", "NO"], ["unitId", "text", "NO"], ["eventId", "text", "NO"], ["startsAt", TS, "NO"], ["endsAt", TS, "YES"], ["localDate", "date", "NO"], ["status", "text", "NO"],
    ["capacity", "integer", "YES"], ["sold", "integer", "NO", /^0$/], ["held", "integer", "NO", /^0$/], ["reserved", "integer", "NO", /^0$/], ["cutoffAt", TS, "YES"], ["version", "integer", "NO", /^0$/]],
  TicketChannelQuota: [["tenantId", "text", "NO"], ["unitId", "text", "NO"], ["sessionId", "text", "NO"], ["ticketTypeId", "text", "YES"], ["channel", "text", "NO"], ["quota", "integer", "NO"], ["sold", "integer", "NO", /^0$/], ["held", "integer", "NO", /^0$/]],
  TicketHold: [["tenantId", "text", "NO"], ["unitId", "text", "NO"], ["sessionId", "text", "NO"], ["orderId", "text", "YES"], ["basketId", "text", "YES"], ["channel", "text", "NO"], ["agentAccountId", "text", "YES"], ["lines", "jsonb", "NO"],
    ["qty", "integer", "NO"], ["purpose", "text", "NO"], ["capKeyHash", "text", "NO"], ["requestHash", "text", "NO"], ["idempotencyKey", "text", "NO"], ["status", "text", "NO"], ["expiresAt", TS, "NO"], ["releasedReason", "text", "YES"]],
  TicketBatch: [["tenantId", "text", "NO"], ["unitId", "text", "NO"], ["agentAccountId", "text", "NO"], ["ticketTypeId", "text", "NO"], ["sessionId", "text", "YES"], ["qty", "integer", "NO"], ["issued", "integer", "NO", /^0$/], ["returned", "integer", "NO", /^0$/],
    ["consignment", "boolean", "NO"], ["returnBy", TS, "YES"], ["status", "text", "NO"]],
  TicketScan: [["tenantId", "text", "NO"], ["unitId", "text", "NO"], ["admissionId", "text", "NO"], ["gateId", "text", "NO"], ["deviceId", "text", "NO"], ["scannedAt", TS, "NO"], ["receivedAt", TS, "NO"], ["result", "text", "NO"]],
  TicketOrder: [["sessionId", "text", "YES"], ["agentAccountId", "text", "YES"], ["batchId", "text", "YES"], ["holdId", "text", "YES"], ["basketId", "text", "YES"], ["policySnapshot", "jsonb", "YES"], ["publicTokenHash", "text", "YES"], ["code", "text", "YES"], ["currency", "text", "NO", /'THB'/]],
  TicketAdmission: [["sessionId", "text", "YES"], ["validFrom", TS, "YES"], ["validTo", TS, "YES"], ["maxEntries", "integer", "NO", /^1$/], ["entries", "integer", "NO", /^0$/], ["holderName", "text", "YES"], ["transferredFromId", "text", "YES"], ["batchId", "text", "YES"]],
  TicketEvent: [["nameEn", "text", "YES"]],
  TicketType: [["nameEn", "text", "YES"]],
};
const NEW_ORDER_COLS = COLS.TicketOrder.map((c) => c[0]), NEW_ADM_COLS = COLS.TicketAdmission.map((c) => c[0]);
const K = {
  K1: "ticket.sell.holdMinutes", K2: "ticket.sell.cutoffMinutes", K3: "ticket.types", K4: "ticket.change.session", K5: "ticket.cancel.refund", K6: "ticket.cancel.venueCancelRefundPct",
  K7: "ticket.tax.vatMode", K8: "ticket.tax.invoiceForm", K9: "ticket.tax.resellerBase", K10: "ticket.agent.batch", K11: "ticket.channel.quotaPct", K12: "ticket.scan.duplicate",
  K13: "ticket.msg.enabled", K14: "ticket.pdpa.buyerRetentionDays", K15: "ticket.consumer.withdraw7Days", X4: "ticket.sell.orderPrefix",
} as const;
const KTYPE: Record<string, string> = { K1: "minutes", K2: "minutes", K3: "table", K4: "table", K5: "enum", K6: "percent", K7: "enum", K8: "enum", K9: "enum", K10: "table", K11: "table", K12: "enum", K13: "table", K14: "days", K15: "bool", X4: "text" };
const U = ["UNIT"], UP = ["UNIT", "PRODUCT"];
const KCHAIN: Record<string, string[]> = { K1: UP, K2: UP, K3: U, K4: UP, K5: UP, K6: U, K7: UP, K8: U, K9: UP, K10: ["UNIT", "AGENT_TIER", "AGENT"], K11: UP, K12: UP, K13: U, K14: U, K15: U, X4: U };
const SNAP_KEYS = [K.K4, K.K5, K.K6, K.K7, K.K8, K.K9, K.K15];
const TEMPLATES = ["DIVE_SHOP", "DAY_TOUR", "LIVEABOARD", "ATTRACTION"];
const NEW_SRC = ["quota.ts", "sellable-impl.ts", "numbering.ts", "snapshot.ts", "jobs.ts", "index.ts"].map((f) => `src/lib/modules/ticket/${f}`);
const SOLD_OUT_TXT = (n: string) => `ตั๋ว "${n}" เต็มแล้ว`;
// สิ่งที่ห้ามแตะ (ใบ §5) — เทียบ BASE_SHA
const FORBIDDEN = ["src/app", "src/lib/modules/pos", "src/lib/modules/trips", "src/lib/modules/agency", "src/lib/core/sellable.ts", "src/lib/platform/basket.ts", "scripts/fitness.mts", "scripts/with-gate-lock.sh",
  "scripts/qc-ticket-cancel.mts", "scripts/qc-ticket-money.mts", "scripts/qc-ticket-public.mts"];

// ═══════════════ ค่าควบคุมที่เก็บจากทางเดิมก่อนมีโค้ด (รอบ 0 · 11 ธ.ค. 2569) ═══════════════
// ผลของสถานการณ์ GOLDEN (ดู runGolden) หลังแทน id ด้วยป้าย — ทุกไบต์ (ลำดับคีย์ด้วย) ต้องเท่าเดิมหลัง K1.1
const GOLDEN: Record<string, string> = {"r1": "{\"ok\":false,\"reason\":\"กรุณาเลือกจำนวนตั๋วอย่างน้อย 1 ใบ\"}",
  "c1": "undefined",
  "c2": "undefined",
  "c3": "{\"THROW\":\"ORDER_NOT_FOUND\"}",
  "ci1": "{\"ok\":true,\"admission\":{\"code\":\"<code>\",\"typeName\":\"ทั่วไป\",\"buyerName\":\"สมชาย\",\"eventName\":\"งานทดสอบ K11\"}}",
  "ci2": "{\"ok\":false,\"reason\":\"ตั๋วนี้เช็คอินไปแล้ว <hh:mm>\",\"code\":\"ALREADY\"}",
  "ci3": "{\"ok\":false,\"reason\":\"ไม่พบตั๋วรหัสนี้\",\"code\":\"NOT_FOUND\"}",
  "ci4": "{\"ok\":false,\"reason\":\"ตั๋วนี้เป็นของงาน \\\"งานทดสอบ K11\\\"\",\"code\":\"WRONG_EVENT\"}",
  "m1": "undefined",
  "p1": "[{\"id\":\"<ev>\",\"name\":\"งานทดสอบ K11\",\"description\":\"รายละเอียด\",\"venue\":\"ลาน\",\"startAt\":\"2027-07-01T12:00:00.000Z\",\"endAt\":\"2027-07-01T15:00:00.000Z\",\"types\":[{\"id\":\"<ta>\",\"name\":\"ทั่วไป\",\"description\":null,\"priceSatang\":10000,\"remaining\":1},{\"id\":\"<tb>\",\"name\":\"VIP\",\"description\":\"ที่นั่งหน้า\",\"priceSatang\":50000,\"remaining\":0}]}]",
  "p2": "[{\"id\":\"<ev>\",\"name\":\"งานทดสอบ K11\",\"description\":\"รายละเอียด\",\"venue\":\"ลาน\",\"startAt\":\"2027-07-01T12:00:00.000Z\",\"endAt\":\"2027-07-01T15:00:00.000Z\",\"types\":[{\"id\":\"<ta>\",\"name\":\"ทั่วไป\",\"description\":null,\"priceSatang\":10000,\"remaining\":1}]}]",
  "r2": "{\"ok\":false,\"reason\":\"กรุณากรอกชื่อผู้ซื้อ\"}",
  "r3": "{\"ok\":true,\"orderId\":\"<o3>\",\"orderNo\":\"TO-<d>-0001\",\"publicToken\":\"<tok3>\",\"admissionCount\":2,\"totalSatang\":20000}",
  "r4": "{\"ok\":false,\"reason\":\"ตั๋ว \\\"ทั่วไป\\\" เต็มแล้ว\"}",
  "r5": "{\"ok\":false,\"reason\":\"ไม่พบอีเวนต์\"}",
  "r6": "{\"ok\":false,\"reason\":\"ไม่พบประเภทตั๋ว\"}",
  "r7": "{\"ok\":true,\"orderId\":\"<o7>\",\"orderNo\":\"TO-<d>-0002\",\"publicToken\":\"<tok7>\",\"admissionCount\":1,\"totalSatang\":50000}",
  "r8": "{\"ok\":false,\"reason\":\"ประเภทตั๋วนี้ปิดขายแล้ว\"}",
  "r9": "{\"ok\":false,\"reason\":\"อีเวนต์นี้ปิดการขายแล้ว\"}",
  "s1": "{\"quota\":4,\"sold\":3,\"remaining\":1,\"paidRevenueSatang\":0,\"paidOrders\":0,\"admissionsTotal\":3,\"checkedIn\":0}",
  "s2": "{\"quota\":4,\"sold\":3,\"remaining\":1,\"paidRevenueSatang\":20000,\"paidOrders\":1,\"admissionsTotal\":3,\"checkedIn\":0}",
  "s3": "{\"quota\":3,\"sold\":2,\"remaining\":1,\"paidRevenueSatang\":20000,\"paidOrders\":1,\"admissionsTotal\":2,\"checkedIn\":1}",
  "s4": "{\"quota\":3,\"sold\":2,\"remaining\":1,\"paidRevenueSatang\":20000,\"paidOrders\":1,\"admissionsTotal\":2,\"checkedIn\":1}"};
const GOLDEN_DEFS_HASH = "d12d6f748f640063c25563b0441243ab53c11995f7c0cb4737a2cd3f0b56bf61";

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
const q = async <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
const pgCode = (e: unknown): string => String((asRec(e) ?? {}).code ?? "");
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => {
  if (!colCache.has(table)) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const hasTable = async (t: string) => (await cols(t)).length > 0;
const needTable = async (t: string) => { if (!(await hasTable(t))) nb(`ยังไม่มีตาราง ${t} (migration ticket_v2 ยังไม่ลงฐานเลน)`); };
const hasCol = async (t: string, c: string) => (await cols(t)).some((x) => x.column_name === c);
type IxRow = { name: string; uniq: boolean; nnd: boolean; pred: string | null; cols: string[] };
const ixOf = async (t: string) => q<IxRow>(`SELECT ic.relname AS name, ix.indisunique AS uniq, COALESCE((to_jsonb(ix) ->> 'indnullsnotdistinct')::boolean, false) AS nnd, pg_get_expr(ix.indpred, ix.indrelid) AS pred,
  ARRAY(SELECT a.attname::text FROM unnest(ix.indkey) WITH ORDINALITY k(n, o) JOIN pg_attribute a ON a.attrelid = ix.indrelid AND a.attnum = k.n ORDER BY k.o) AS cols
  FROM pg_index ix JOIN pg_class t ON t.oid = ix.indrelid JOIN pg_class ic ON ic.oid = ix.indexrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1`, [t]);
const checksOf = async (t: string) => (await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE c.contype = 'c' AND n.nspname = current_schema() AND t.relname = $1`, [t])).map((r) => r.def);
const litsOf = (defs: string[], col: string): string[] => { for (const d of defs) if (new RegExp(`\\b${col}\\b`).test(d) && /'/.test(d)) { const l = [...d.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]); if (l.length) return l.sort(); } return []; };

async function insertRow(table: string, vals: Rec): Promise<string> {
  const v: Rec = { ...vals };
  const cs = await cols(table);
  if (!cs.length) nb(`ยังไม่มีตาราง ${table}`);
  const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}

// ═══════════════ ร้านชั่วคราว ═══════════════
async function tablesWithTenant(): Promise<string[]> {
  const rows = await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`);
  return rows.map((r) => r.t).filter((t) => t !== "Tenant");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  let pending = await tablesWithTenant();
  for (let pass = 0; pass < 14 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } }
    pending = next;
  }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (!us.length) return;
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]);
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}
async function dropStale() {
  try { for (const r of await q<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = current_schema() AND tablename LIKE $1`, [`${CTL_PREFIX}%`])) await pool.query(`DROP TABLE IF EXISTS "${r.t}"`); } catch { /* */ }
  try { for (const r of await q<{ s: string }>(`SELECT nspname AS s FROM pg_namespace WHERE nspname LIKE $1`, [`${BF_PREFIX}%`])) await pool.query(`DROP SCHEMA IF EXISTS "${r.s}" CASCADE`); } catch { /* */ }
}
const tenantIds: string[] = [];

// ═══════════════ ตัวช่วยการแข่ง ═══════════════
type Blocker = { c: pg.Client; pid: number; release: () => Promise<void> };
async function blocker(sql: string, params: unknown[]): Promise<Blocker> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  await c.query("BEGIN"); await c.query(sql, params);
  const pid = Number((await c.query<{ p: number }>("SELECT pg_backend_pid() AS p")).rows[0].p);
  let done = false;
  return { c, pid, release: async () => { if (done) return; done = true; await c.query("COMMIT").catch(() => undefined); await c.end().catch(() => undefined); } };
}
/** รอจนมีผู้รอล็อก ≥ n (นับทุก backend ของฐานนี้ที่ wait_event_type = Lock) · คืนจำนวนสูงสุดที่เห็น · ต้องมีอย่างน้อย 1 ตัวที่ถูก blocker ขวางตรง */
async function waitWaiters(bpid: number, n: number, ms = 10_000): Promise<{ max: number; direct: number }> {
  const t0 = Date.now(); let max = 0, direct = 0;
  while (Date.now() - t0 < ms) {
    const r = (await q<{ n: number; d: number }>(`SELECT count(*)::int AS n, count(*) FILTER (WHERE $1 = ANY(pg_blocking_pids(pid)))::int AS d FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> pg_backend_pid()`, [bpid]))[0];
    max = Math.max(max, r.n); direct = Math.max(direct, r.d);
    if (r.n >= n && direct >= 1) break;
    await sleep(25);
  }
  return { max, direct };
}
async function probe(table: string, id: string): Promise<"LOCKED" | "FREE" | string> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); await c.query(`SELECT 1 FROM "${table}" WHERE id = $1 FOR UPDATE NOWAIT`, [id]); return "FREE"; }
  catch (e) { return pgCode(e) === "55P03" ? "LOCKED" : `ERR:${pgCode(e)}:${errMsg(e).slice(0, 60)}`; }
  finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
}
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วินาที`)), ms); })]); }
  finally { if (t) clearTimeout(t); }
};
const isDeadlock = (r: Rec) => /40P01|deadlock/i.test(`${r.e ?? ""} ${r.pg ?? ""} ${r.reason ?? ""} ${r.messageTh ?? ""}`);

// ═══════════════ main ═══════════════
let exitCode = 1;
const appMods: Rec[] = [];
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers(); await dropStale();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const BASE_SCHEMA = (await q<{ s: string }>(`SELECT current_schema() AS s`))[0].s;

  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVCI = await tryImport("@/lib/modules/ticket/service");
  const FACI = await tryImport("@/lib/modules/ticket");
  const SETI = await tryImport("@/lib/core/settings");
  const SETSI = await tryImport("@/lib/core/settings/service");
  const SELLI = await tryImport("@/lib/platform/sellables");
  const prisma = DBI.mod?.prisma;
  const svcFn = (name: string): AnyFn => { const f = SVCI.mod?.[name]; if (typeof f !== "function") throw new AssertFail(`ticket/service ไม่มี ${name} (${SVCI.err.slice(0, 80)})`); return f as AnyFn; };
  const call = async (name: string, ...a: unknown[]): Promise<Rec> => { try { const r = await svcFn(name)(...a); return asRec(r) ?? { ok: "VOID", v: r === undefined ? "undefined" : fmt(r) }; } catch (e) { if (e instanceof AssertFail) throw e; return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const fac = (): Rec => { if (!FACI.mod) nb(`ยังไม่มี facade @/lib/modules/ticket (${FACI.err.slice(0, 100)})`); return FACI.mod as Rec; };
  const facFn = (name: string): AnyFn => { const f = fac()[name]; if (typeof f !== "function") nb(`facade ticket ยังไม่ส่งออก ${name}`); return f as AnyFn; };
  const sellable = (): Rec => { const s = asRec(fac().ticketSellable); if (!s) nb("facade ticket ยังไม่ส่งออก ticketSellable"); return s as Rec; };
  const sm = async (m: string, ...a: unknown[]): Promise<Rec> => {
    const f = sellable()[m]; if (typeof f !== "function") nb(`ticketSellable ยังไม่มี ${m}`);
    try { return asRec(await (f as AnyFn).apply(sellable(), a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), pg: pgCode(e), code: (e as { code?: unknown }).code }; }
  };
  const V = (r: Rec, what: string): unknown => { ok(r.ok === true, `${what}: ${fmt(r)}`); return r.value; };
  const codeR = (r: Rec, code: string | string[], what: string) => { const cs = Array.isArray(code) ? code : [code]; ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`); };
  const S = (name: string): AnyFn => { const f = SETI.mod?.[name]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${name}`); return f as AnyFn; };
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail("โหลด tenantDb ไม่ได้");
    const db = asRec((td as AnyFn)({ tenantId, unitId })) ?? {};
    const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { const r = await tr.call(db, body, { timeout: 60_000, maxWait: 60_000 }); return asRec(r) ?? { ok: true }; }
    catch (e) { const c = (e as { code?: unknown }).code; return typeof c === "string" && /^[A-Z_]+$/.test(c) ? { ok: false, code: c, thrown: true, e: errMsg(e) } : { ok: "THROW", e: errMsg(e), pg: String(c ?? "") }; }
  };

  // ═══════════════ PC. ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม (เขียวตั้งแต่รอบ 0) ──");
  const CTL = `${CTL_PREFIX}${STAMP}`;
  let ctlErr = "";
  try { await pool.query(`CREATE TABLE "${CTL}" (id text PRIMARY KEY, v int NOT NULL DEFAULT 0)`); } catch (e) { ctlErr = errMsg(e); }
  const ctlRow = async () => { const id = rid("ctl"); await pool.query(`INSERT INTO "${CTL}" (id) VALUES ($1)`, [id]); return id; };
  await st("PC-1", "ฐาน qc-trips ต่อได้ · ร้าน seed andaman-dive อยู่ · สร้างตารางควบคุมได้ · โมดูล ticket/service โหลดได้", async () => {
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "ร้าน seed");
    ok(!ctlErr, `ตารางควบคุม: ${ctlErr}`); ok(SVCI.mod, `ticket/service: ${SVCI.err}`);
  });
  await st("PC-2", "ตัวขวาง: ถือแถว FOR UPDATE แล้วอีกการเชื่อมต่อขอแถวเดียวกัน ⇒ waitWaiters เห็นผู้รอที่ถูกขวางตรง ≥ 1 · ปล่อยแล้วอีกฝั่งจบ", async () => {
    ok(!ctlErr, ctlErr); const id = await ctlRow();
    const b = await blocker(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [id]);
    const c2 = await pool.connect();
    try {
      await c2.query("BEGIN");
      const p = c2.query(`UPDATE "${CTL}" SET v = v + 1 WHERE id = $1`, [id]);
      const w = await waitWaiters(b.pid, 1, 8000);
      await b.release(); await p; await c2.query("COMMIT");
      ok(w.direct >= 1, `ไม่เห็นผู้รอ: ${fmt(w)}`);
    } finally { await b.release(); c2.release(); }
  });
  await st("PC-3", "probe NOWAIT: แถวที่ถูกถือ ⇒ LOCKED · แถวว่าง ⇒ FREE", async () => {
    ok(!ctlErr, ctlErr); const id = await ctlRow(), id2 = await ctlRow();
    const b = await blocker(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [id]);
    try { eq([await probe(CTL, id), await probe(CTL, id2)], ["LOCKED", "FREE"], "probe"); } finally { await b.release(); }
  });
  await st("PC-4", "ล็อกสลับลำดับ ⇒ Postgres ตอบ 40P01 (ตัวจับ deadlock มองเห็นได้จริง)", async () => {
    ok(!ctlErr, ctlErr); const r1 = await ctlRow(), r2 = await ctlRow();
    const a = await pool.connect(), b = await pool.connect(); const codes: string[] = [];
    try {
      await a.query("BEGIN"); await b.query("BEGIN");
      await a.query(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [r1]); await b.query(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [r2]);
      const pa = a.query(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [r2]).then(() => "ok", (e) => pgCode(e));
      await sleep(150);
      const pb = b.query(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [r1]).then(() => "ok", (e) => pgCode(e));
      codes.push(...(await withTimer(Promise.all([pa, pb]), 20_000, "PC-4")));
    } finally { await a.query("ROLLBACK").catch(() => undefined); await b.query("ROLLBACK").catch(() => undefined); a.release(); b.release(); }
    ok(codes.includes("40P01"), `ไม่เห็น 40P01: ${codes.join(",")}`);
  });
  await st("PC-5", "schema ชั่วคราว (LIKE … INCLUDING ALL + search_path) ใช้ได้ · ROLLBACK แล้วไม่เหลือ schema/แถว", async () => {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    const sch = `${BF_PREFIX}pc${hex(3)}`;
    try {
      await c.query("BEGIN"); await c.query(`CREATE SCHEMA "${sch}"`);
      await c.query(`CREATE TABLE "${sch}"."TicketEvent" (LIKE "${BASE_SCHEMA}"."TicketEvent" INCLUDING ALL)`);
      await c.query(`SET LOCAL search_path TO "${sch}", "${BASE_SCHEMA}"`);
      await c.query(`INSERT INTO "TicketEvent" (id, "tenantId", "unitId", name, "startAt", "updatedAt") VALUES ('pc5', 't', 'u', 'x', now(), now())`);
      eq((await c.query(`SELECT count(*)::int AS n FROM "TicketEvent"`)).rows[0].n, 1, "แถวใน schema ชั่วคราว");
      eq((await c.query(`SELECT count(*)::int AS n FROM "${BASE_SCHEMA}"."TicketEvent" WHERE id = 'pc5'`)).rows[0].n, 0, "ไม่รั่วไป schema หลัก");
    } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
    eq((await q(`SELECT 1 FROM pg_namespace WHERE nspname = $1`, [sch])).length, 0, "schema เหลือหลัง ROLLBACK");
  });

  // ── ร้านชั่วคราว (ใช้ทุกกลุ่มที่แตะฐาน) ──
  const tA = rid("tA"), tB = rid("tB"), tG = rid("tG");
  const uA = rid("uA"), uA2 = rid("uA2"), uB = rid("uB"), uG = rid("uG");
  let setupErr = "", ownerA = "", ownerB = "";
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"], [tG, "g"]] as const) { await insertRow("Tenant", { id, name: `ทดสอบ K1.1 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, type, tag] of [[uA, tA, "TICKET", "a"], [uA2, tA, "TICKET", "a2"], [uB, tB, "TICKET", "b"], [uG, tG, "TICKET", "g"]] as const)
      await insertRow("BusinessUnit", { id, tenantId: t, type, name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    for (const [tag, tenantId] of [["oa", tA], ["ob", tB]] as const) {
      const id = rid(`u${tag}`);
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
      if (tag === "oa") ownerA = id; else ownerB = id;
    }
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, `ไม่มีร้านทดสอบ: ${setupErr}`);
  const ctxA = { tenantId: tA, unitId: uA }, ctxA2 = { tenantId: tA, unitId: uA2 }, ctxB = { tenantId: tB, unitId: uB };
  const DAY = 86_400_000;
  const T0 = new Date(Math.ceil((Date.now() + 2 * 3600_000) / 60_000) * 60_000);
  const START = new Date(Date.UTC(new Date(T0.getTime() + 30 * DAY).getUTCFullYear(), new Date(T0.getTime() + 30 * DAY).getUTCMonth(), new Date(T0.getTime() + 30 * DAY).getUTCDate(), 3, 0, 0));
  const mkEvent = async (ctx: Rec, name: string, opts: { startAt?: Date; publish?: boolean; types?: { name: string; priceSatang: number; quota: number; sortOrder?: number }[] } = {}) => {
    const ev = asRec(await svcFn("createEvent")(ctx, { name, venue: "ลานทดสอบ", startAt: opts.startAt ?? START, endAt: addMin(opts.startAt ?? START, 180) })) ?? {};
    const types: string[] = [];
    for (const t of opts.types ?? []) types.push(String((asRec(await svcFn("addTicketType")(ctx, String(ev.id), t)) ?? {}).id));
    if (opts.publish) await svcFn("publishEvent")(ctx, String(ev.id));
    return { id: String(ev.id), types };
  };
  const sessOf = async (eventId: string) => q<Rec & { id: string; sold: number; held: number; reserved: number; capacity: number | null; status: string; localDate: string; startsAt: Date }>(`SELECT * FROM "TicketSession" WHERE "eventId" = $1 ORDER BY "startsAt", id`, [eventId]);
  const rowsOf = async (sessionId: string) => q<Rec & { id: string; ticketTypeId: string | null; channel: string; quota: number; sold: number; held: number }>(`SELECT * FROM "TicketChannelQuota" WHERE "sessionId" = $1 ORDER BY "ticketTypeId" NULLS LAST, channel`, [sessionId]);
  const star = async (sessionId: string, typeId: string) => (await q<{ id: string; quota: number; sold: number; held: number }>(`SELECT id, quota, sold, held FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [sessionId, typeId]))[0];
  // ORACLE-EDIT a4: .sold = Σ ทุกรอบของ (type,"*").(sold+held) = นิยามสำเนามติ 2.10 · .quota/.name อ่านแถวประเภทเหมือนเดิม
  const typeRow = async (typeId: string) => (await q<{ quota: number; sold: number; name: string }>(`SELECT t.quota, (SELECT coalesce(sum(r.sold + r.held), 0)::int FROM "TicketChannelQuota" r WHERE r."ticketTypeId" = t.id AND r.channel = '*') AS sold, t.name FROM "TicketType" t WHERE t.id = $1`, [typeId]))[0];
  /** ตั๋วจริงที่นับเป็น sold: ไม่ VOID · ออเดอร์ PENDING|PAID · ไม่ผูก hold ACTIVE (OQ-K5) */
  const realSold = async (typeId: string, sessionId?: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketAdmission" a JOIN "TicketOrder" o ON o.id = a."orderId"
    WHERE a."ticketTypeId" = $1 AND a.status <> 'VOID' AND o.status IN ('PENDING','PAID') AND ($2::text IS NULL OR a."sessionId" = $2)
    AND NOT EXISTS (SELECT 1 FROM "TicketHold" h WHERE h.id = o."holdId" AND h.status = 'ACTIVE')`, [typeId, sessionId ?? null]))[0].n;
  /** ค่าคงที่ I-1 ของอีเวนต์รอบเดียว: แถว (type,"*").sold = ตั๋วจริง · session.sold/held = Σ แถว · session.held = Σ qty hold ACTIVE · สำเนา TicketType.sold = sold + held (มติ 2.10) */
  const invariant = async (eventId: string, typeIds: string[]): Promise<string[]> => {
    const bad: string[] = []; const ss = await sessOf(eventId);
    if (ss.length !== 1) return [`รอบ ${ss.length}`];
    let sum = 0, sumH = 0;
    for (const t of typeIds) {
      const r = await star(ss[0].id, t); const ty = await typeRow(t); const real = await realSold(t, ss[0].id);
      if (!r) { bad.push(`ไม่มีแถว ${t.slice(-5)}`); continue; }
      sum += r.sold; sumH += r.held;
      if (r.sold !== real) bad.push(`แถว ${t.slice(-5)} sold ${r.sold} ≠ จริง ${real}`);
      if (ty.sold !== r.sold + r.held) bad.push(`สำเนา ${t.slice(-5)} ${ty.sold} ≠ sold+held ${r.sold + r.held}`);
      if (r.sold < 0 || r.held < 0) bad.push("ติดลบ");
    }
    const hq = (await q<{ n: number }>(`SELECT coalesce(sum(qty), 0)::int AS n FROM "TicketHold" WHERE "sessionId" = $1 AND status = 'ACTIVE'`, [ss[0].id]))[0].n;
    if (ss[0].sold !== sum) bad.push(`session.sold ${ss[0].sold} ≠ Σ ${sum}`);
    if (ss[0].held !== sumH || ss[0].held !== hq) bad.push(`session.held ${ss[0].held} · Σ แถว ${sumH} · Σ hold ACTIVE ${hq}`);
    return bad;
  };
  const coOk = (r: Rec) => r.ok === true;
  const isSoldOutTxt = (r: Rec) => r.ok === false && typeof r.reason === "string" && /^ตั๋ว ".*" เต็มแล้ว$/.test(String(r.reason));
  const order = async (ctx: Rec, eventId: string, lines: [string, number][], extra: Rec = {}) => call("createOrder", ctx, { eventId, buyerName: "ผู้ซื้อทดสอบ", lines: lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })), ...extra });

  await st("PC-6", "ทางเดิม: createOrder 50 คำขอพร้อมกันบนประเภทเหลือ 1 ⇒ สำเร็จ 1 · ที่เหลือข้อความ SOLD_OUT เดิม · ไม่มี throw/timeout · ตั๋วออก = quota (ตัวควบคุมความสามารถรับพร้อมกันของ pool)", async () => {
    needSetup();
    const ev = await mkEvent(ctxA, "PC6", { types: [{ name: "ทั่วไป", priceSatang: 1000, quota: 5 }] });
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 4]])), "ขายตั้งต้น 4");
    const rs = await withTimer(Promise.all(Array.from({ length: 50 }, () => order(ctxA, ev.id, [[ev.types[0], 1]]))), 180_000, "PC-6");
    eq([rs.filter(coOk).length, rs.filter(isSoldOutTxt).length], [1, 49], `ผล (ตัวอย่างอื่น ${fmt(rs.find((r) => !coOk(r) && !isSoldOutTxt(r)))})`);
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketAdmission" WHERE "ticketTypeId" = $1 AND status <> 'VOID'`, [ev.types[0]]))[0].n, 5, "ตั๋วออก");
  });
  groupLine("PC");

  // ═══════════════ L. รูปผลเดิมทุกไบต์ (ตัวควบคุม · เขียวตั้งแต่รอบ 0) ═══════════════
  console.log("\n── L: รูปผล/ข้อความเดิมของ createOrder · cancelOrder · eventSummary · listPublicEvents · checkIn (เทียบค่าที่เก็บรอบ 0) ──");
  const golden: Record<string, string> = {}; let goldenErr = "";
  try {
    needSetup();
    const ctx = { tenantId: tG, unitId: uG };
    const map = new Map<string, string>();
    const N = (v: unknown): string => {
      let s = v === undefined ? "undefined" : JSON.stringify(v);
      for (const [id, tag] of map) s = s.split(id).join(tag);
      return s.replace(/TO-\d{6}-(\d{4})/g, "TO-<d>-$1").replace(/เช็คอินไปแล้ว \d{2}:\d{2}/g, "เช็คอินไปแล้ว <hh:mm>");
    };
    const C = async (f: string, ...a: unknown[]): Promise<unknown> => { try { return await svcFn(f)(...a); } catch (e) { return { THROW: e instanceof Error ? e.message : String(e) }; } };
    const st0 = new Date("2027-07-01T12:00:00.000Z");
    const ev = asRec(await svcFn("createEvent")(ctx, { name: "งานทดสอบ K11", venue: "ลาน", startAt: st0, endAt: new Date("2027-07-01T15:00:00.000Z"), description: "รายละเอียด" })) ?? {};
    map.set(String(ev.id), "<ev>");
    const ta = String((asRec(await svcFn("addTicketType")(ctx, String(ev.id), { name: "ทั่วไป", priceSatang: 10000, quota: 3 })) ?? {}).id); map.set(ta, "<ta>");
    const tb = String((asRec(await svcFn("addTicketType")(ctx, String(ev.id), { name: "VIP", priceSatang: 50000, quota: 1, sortOrder: 1, description: "ที่นั่งหน้า" })) ?? {}).id); map.set(tb, "<tb>");
    const ev2 = asRec(await svcFn("createEvent")(ctx, { name: "งานอื่น", startAt: st0 })) ?? {}; map.set(String(ev2.id), "<ev2>");
    const t2 = String((asRec(await svcFn("addTicketType")(ctx, String(ev2.id), { name: "อื่น", priceSatang: 100, quota: 9 })) ?? {}).id); map.set(t2, "<t2>");
    const E = String(ev.id);
    const r = async (label: string, v: unknown) => { golden[label] = N(v); };
    await r("r1", await C("createOrder", ctx, { eventId: E, buyerName: "ก", lines: [] }));
    await r("r2", await C("createOrder", ctx, { eventId: E, buyerName: "  ", lines: [{ ticketTypeId: ta, qty: 1 }] }));
    const r3 = asRec(await C("createOrder", ctx, { eventId: E, buyerName: "สมชาย", lines: [{ ticketTypeId: ta, qty: 2 }] })) ?? {};
    map.set(String(r3.orderId), "<o3>"); if (typeof r3.publicToken === "string") map.set(r3.publicToken, "<tok3>");
    await r("r3", r3);
    await r("r4", await C("createOrder", ctx, { eventId: E, buyerName: "สมชาย", lines: [{ ticketTypeId: ta, qty: 2 }] }));
    await r("r5", await C("createOrder", ctx, { eventId: "ไม่มีจริง", buyerName: "ก", lines: [{ ticketTypeId: ta, qty: 1 }] }));
    await r("r6", await C("createOrder", ctx, { eventId: E, buyerName: "ก", lines: [{ ticketTypeId: t2, qty: 1 }] }));
    const r7 = asRec(await C("createOrder", ctx, { eventId: E, buyerName: "ข", lines: [{ ticketTypeId: tb, qty: 1 }], channel: "ONLINE", note: "ออนไลน์" })) ?? {};
    map.set(String(r7.orderId), "<o7>"); if (typeof r7.publicToken === "string") map.set(r7.publicToken, "<tok7>");
    await r("r7", r7);
    await r("s1", await C("eventSummary", tG, uG, E));
    await C("publishEvent", ctx, E);
    await r("p1", await C("listPublicEvents", tG, uG));
    await r("m1", await C("markPaid", ctx, String(r3.orderId)));
    await r("s2", await C("eventSummary", tG, uG, E));
    const code = (await q<{ code: string }>(`SELECT code FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY "createdAt", id LIMIT 1`, [String(r3.orderId)]))[0]?.code ?? "";
    map.set(code, "<code>");
    await r("ci1", await C("checkIn", ctx, code));
    await r("ci2", await C("checkIn", ctx, code));
    await r("ci3", await C("checkIn", ctx, "TK-ไม่มี"));
    await r("ci4", await C("checkIn", ctx, code, { eventId: String(ev2.id) }));
    await C("deactivateTicketType", ctx, tb);
    await r("r8", await C("createOrder", ctx, { eventId: E, buyerName: "ค", lines: [{ ticketTypeId: tb, qty: 1 }] }));
    await r("c1", await C("cancelOrder", ctx, String(r7.orderId)));
    await r("c2", await C("cancelOrder", ctx, String(r7.orderId)));
    await r("c3", await C("cancelOrder", ctx, "ไม่มีจริง"));
    await r("s3", await C("eventSummary", tG, uG, E));
    await r("p2", await C("listPublicEvents", tG, uG));
    await C("setEventStatus", ctx, E, "ENDED");
    await r("r9", await C("createOrder", ctx, { eventId: E, buyerName: "ง", lines: [{ ticketTypeId: ta, qty: 1 }] }));
    await r("s4", await C("eventSummary", tG, uG, E));
  } catch (e) { goldenErr = errMsg(e); }
  if (process.env.K11_PRINT_GOLDEN) console.log(`GOLDEN_JSON ${JSON.stringify(golden)}`);
  const gold = (ids: string[]) => () => {
    ok(!goldenErr, `สถานการณ์ GOLDEN ล้ม: ${goldenErr}`);
    const diff = ids.filter((k) => golden[k] !== GOLDEN[k]);
    ok(diff.length === 0, diff.map((k) => `${k}: ได้ ${golden[k]} · เดิม ${GOLDEN[k]}`).join(" | ").slice(0, 900));
  };
  await st("L-1", "createOrder ข้อความปฏิเสธเดิมทุกคำ (ไม่มีบรรทัด · ไม่มีชื่อ · เต็ม · ไม่พบอีเวนต์ · ไม่พบประเภท · ประเภทปิด · อีเวนต์ปิด)", gold(["r1", "r2", "r4", "r5", "r6", "r8", "r9"]));
  await st("L-2", "createOrder ผลสำเร็จ (STAFF · ONLINE) รูป CreateOrderResult เดิม (ลำดับคีย์ · publicToken ข้อความ · admissionCount · totalSatang)", gold(["r3", "r7"]));
  await st("L-3", "eventSummary คีย์/ตัวเลขเดิม ก่อนจ่าย · หลังจ่าย · หลังยกเลิก · หลังจบงาน", gold(["s1", "s2", "s3", "s4"]));
  await st("L-4", "listPublicEvents รูป PublicTicketEvent/Type เดิม (remaining = max(0, quota−sold) · ประเภทปิดหายจากรายการ)", gold(["p1", "p2"]));
  await st("L-5", "cancelOrder: คืน undefined · ซ้ำ = undefined · ไม่พบ ⇒ throw ORDER_NOT_FOUND · markPaid คืน undefined", gold(["c1", "c2", "c3", "m1"]));
  await st("L-6", "checkIn รูป CheckInResult เดิม (สำเร็จ · ALREADY · NOT_FOUND · WRONG_EVENT)", gold(["ci1", "ci2", "ci3", "ci4"]));
  groupLine("L");

  // ═══════════════ MG. migration ═══════════════
  console.log("\n── MG: migration ticket_v2 ──");
  const migDirs = existsSync(join(ROOT, "prisma/migrations")) ? readdirSync(join(ROOT, "prisma/migrations")).filter((d) => MIG_RE.test(d)) : [];
  const MIG_DIR = migDirs.length === 1 ? `prisma/migrations/${migDirs[0]}` : "";
  const migSql = MIG_DIR ? read(`${MIG_DIR}/migration.sql`) : "", downSql = MIG_DIR ? read(`${MIG_DIR}/down.sql`) : "";
  const needMig = () => { if (!MIG_DIR || !migSql) nb("ยังไม่มีโฟลเดอร์ <ts>_ticket_v2/migration.sql"); };
  const bi = migSql.indexOf(BF_BEGIN), ei = migSql.indexOf(BF_END);
  const BLOCK = bi >= 0 && ei > bi ? migSql.slice(bi + BF_BEGIN.length, ei) : "";
  const needBlock = () => { needMig(); if (!BLOCK.trim()) nb(`ยังไม่มีบล็อก ${BF_BEGIN} … ${BF_END}`); };
  const needDbMig = async () => { needMig(); await needTable("TicketSession"); };
  await st("MG-1", "โฟลเดอร์ <ts>_ticket_v2 เดียว · ts > 20270211000000 · มี migration.sql + down.sql", () => {
    if (migDirs.length === 0) nb("ยังไม่มีโฟลเดอร์ *_ticket_v2");
    eq(migDirs.length, 1, "จำนวนโฟลเดอร์"); ok(migDirs[0].slice(0, 14) > MIG_AFTER, `ts ${migDirs[0]} ต้องหลัง ${MIG_AFTER}`);
    ok(migSql.length > 0 && downSql.length > 0, "ต้องมี migration.sql + down.sql");
  });
  await st("MG-2", "migration.sql เพิ่มอย่างเดียว: lock_timeout SET/RESET · ไม่มี DROP/RENAME/TYPE/SET NOT NULL/CONCURRENTLY/_prisma_migrations/BEGIN;/COMMIT;/ALTER TABLE … ADD CONSTRAINT|CHECK · IF NOT EXISTS ทุก CREATE TABLE/INDEX/ADD COLUMN", () => {
    needMig(); const s = stripSqlComments(migSql);
    const bad = [/\bDROP\b/i, /\bRENAME\b/i, /\b(CREATE|ALTER)\s+TYPE\b/i, /SET\s+NOT\s+NULL/i, /CONCURRENTLY/i, /_prisma_migrations/, /^\s*(BEGIN|COMMIT|ROLLBACK)\s*;/im, /ALTER\s+TABLE[^;]*\b(ADD\s+CONSTRAINT|CHECK)\b/i].filter((r) => r.test(s)).map(String);
    eq(bad, [], "คำต้องห้าม (รวม ADD CONSTRAINT/CHECK บน ALTER TABLE · มติ 2.11)");
    ok(/SET\s+lock_timeout/i.test(s) && /RESET\s+lock_timeout/i.test(s), "ต้องมี SET/RESET lock_timeout");
    const noIfne = [...s.matchAll(/CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+(?!IF\s+NOT\s+EXISTS)[^\s(]+/gi), ...s.matchAll(/ADD\s+COLUMN\s+(?!IF\s+NOT\s+EXISTS)[^\s]+/gi)].map((m) => m[0].slice(0, 60));
    eq(noIfne, [], "ไม่มี IF NOT EXISTS");
  });
  await st("MG-3", "บล็อก backfill: เครื่องหมาย BEGIN/END อย่างละครั้ง · อยู่ท้ายไฟล์ · ไม่มี DDL/คุมธุรกรรม/ระบุ schema · มี ON CONFLICT ทั้งรอบและแถวโควตา · แปลงเวลา UTC→Asia/Bangkok", () => {
    needBlock();
    eq([migSql.split(BF_BEGIN).length - 1, migSql.split(BF_END).length - 1], [1, 1], "จำนวนเครื่องหมาย");
    const tail = stripSqlComments(migSql.slice(ei + BF_END.length)).replace(/RESET\s+lock_timeout\s*;/gi, "").trim();
    eq(tail, "", "หลัง END มีคำสั่งอื่น");
    const b = stripSqlComments(BLOCK);
    const bad = [/\b(CREATE|ALTER|DROP|TRUNCATE)\b/i, /^\s*(BEGIN|COMMIT|ROLLBACK|START\s+TRANSACTION)\b/im, /"?public"?\s*\.\s*"/i, /_prisma_migrations/].filter((r) => r.test(b)).map(String);
    eq(bad, [], "ในบล็อก");
    ok(/INSERT\s+INTO\s+"TicketSession"[\s\S]*?ON\s+CONFLICT/i.test(b) && /INSERT\s+INTO\s+"TicketChannelQuota"[\s\S]*?ON\s+CONFLICT/i.test(b), "ต้อง INSERT … ON CONFLICT ทั้ง 2 ตาราง");
    ok(/AT\s+TIME\s+ZONE\s+'UTC'\s*\)?\s*AT\s+TIME\s+ZONE\s+'Asia\/Bangkok'/i.test(b), "localDate ต้อง (x AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok' (M-6)");
  });
  await st("MG-4", "5 ตารางใหม่ + คอลัมน์ตาม SN-3 (ชนิด · null · default) · tenantId/unitId text NOT NULL", async () => {
    await needDbMig(); const bad: string[] = [];
    for (const [t, spec] of Object.entries(COLS)) {
      const cs = new Map((await cols(t)).map((c) => [c.column_name, c]));
      for (const [n, ty, nl, def] of spec) {
        const c = cs.get(n); if (!c) { bad.push(`${t}.${n} ไม่มี`); continue; }
        if (c.data_type !== ty) bad.push(`${t}.${n} ชนิด ${c.data_type}`);
        if (c.is_nullable !== nl) bad.push(`${t}.${n} null=${c.is_nullable}`);
        if (def && !def.test(String(c.column_default ?? "").replace(/::\w+.*$/, "").trim()) && !def.test(String(c.column_default ?? ""))) bad.push(`${t}.${n} default ${c.column_default}`);
      }
    }
    eq(bad, [], "คอลัมน์");
  });
  const findIx = (ixs: IxRow[], c: string[]) => ixs.find((x) => isDeepStrictEqual(x.cols, c));
  await st("MG-5", "TicketSession: UNIQUE(eventId,startsAt) · INDEX(tenantId,unitId,localDate)", async () => {
    await needDbMig(); const ix = await ixOf("TicketSession");
    ok(findIx(ix, ["eventId", "startsAt"])?.uniq, "UNIQUE(eventId,startsAt)"); ok(findIx(ix, ["tenantId", "unitId", "localDate"]), "INDEX(tenantId,unitId,localDate)");
  });
  await st("MG-6", "TicketChannelQuota: UNIQUE NULLS NOT DISTINCT(sessionId,ticketTypeId,channel) · INDEX(sessionId) · แทรก (s,NULL,'WEB') ซ้ำ ⇒ 23505", async () => {
    await needDbMig(); const ix = await ixOf("TicketChannelQuota");
    const u = findIx(ix, ["sessionId", "ticketTypeId", "channel"]); ok(u?.uniq && u.nnd, `NND: ${fmt(u)}`); ok(findIx(ix, ["sessionId"]), "INDEX(sessionId)");
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const ins = `INSERT INTO "TicketChannelQuota" (id, "tenantId", "unitId", "sessionId", "ticketTypeId", channel, quota, sold, held) VALUES ($1, 't', 'u', 'sx', NULL, 'WEB', 1, 0, 0)`;
      await c.query(ins, [rid("q1")]);
      let code = ""; try { await c.query(ins, [rid("q2")]); } catch (e) { code = pgCode(e); }
      eq(code, "23505", "แถว null ซ้ำ");
    } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
  });
  await st("MG-7", "TicketHold: UNIQUE(tenantId,idempotencyKey) · partial INDEX(expiresAt) WHERE status='ACTIVE'", async () => {
    await needDbMig(); const ix = await ixOf("TicketHold");
    ok(findIx(ix, ["tenantId", "idempotencyKey"])?.uniq, "UNIQUE(tenantId,idempotencyKey)");
    const p = ix.find((x) => isDeepStrictEqual(x.cols, ["expiresAt"]) && /status/.test(x.pred ?? "") && /'ACTIVE'/.test(x.pred ?? "")); ok(p, `partial: ${fmt(ix)}`);
  });
  await st("MG-8", "TicketBatch INDEX(tenantId,agentAccountId) · TicketScan INDEX(admissionId,scannedAt)", async () => {
    await needDbMig();
    ok(findIx(await ixOf("TicketBatch"), ["tenantId", "agentAccountId"]), "TicketBatch"); ok(findIx(await ixOf("TicketScan"), ["admissionId", "scannedAt"]), "TicketScan");
  });
  await st("MG-9", "TicketOrder: UNIQUE(publicTokenHash) · UNIQUE(tenantId,code) · INDEX(sessionId,status) · TicketAdmission INDEX(sessionId,status) · ดัชนีเดิมครบ", async () => {
    await needDbMig(); const o = await ixOf("TicketOrder"), a = await ixOf("TicketAdmission");
    ok(findIx(o, ["publicTokenHash"])?.uniq, "UNIQUE(publicTokenHash)"); ok(findIx(o, ["tenantId", "code"])?.uniq, "UNIQUE(tenantId,code)");
    ok(findIx(o, ["sessionId", "status"]), "TicketOrder(sessionId,status)"); ok(findIx(a, ["sessionId", "status"]), "TicketAdmission(sessionId,status)");
    ok(findIx(o, ["unitId", "orderNo"])?.uniq && findIx(o, ["publicToken"])?.uniq && findIx(a, ["unitId", "code"])?.uniq, "ดัชนี unique เดิมหาย");
  });
  await st("MG-10", "CHECK สถานะ: TicketSession OPEN/CLOSED/CANCELLED · TicketHold ACTIVE/CONVERTED/EXPIRED/RELEASED · TicketScan FIRST/REENTRY/DUPLICATE/INVALID · TicketBatch ACTIVE/SETTLED/VOID default ACTIVE (มติ 2.6)", async () => {
    await needDbMig();
    eq(litsOf(await checksOf("TicketSession"), "status"), ["CANCELLED", "CLOSED", "OPEN"], "TicketSession");
    eq(litsOf(await checksOf("TicketHold"), "status"), ["ACTIVE", "CONVERTED", "EXPIRED", "RELEASED"], "TicketHold");
    eq(litsOf(await checksOf("TicketScan"), "result"), ["DUPLICATE", "FIRST", "INVALID", "REENTRY"], "TicketScan");
    eq(litsOf(await checksOf("TicketBatch"), "status"), ["ACTIVE", "SETTLED", "VOID"], "TicketBatch");
    ok(/'ACTIVE'/.test(String((await cols("TicketBatch")).find((c) => c.column_name === "status")?.column_default ?? "")), "TicketBatch.status default ACTIVE");
  });
  await st("MG-11", "CHECK ตัวนับ ≥ 0 ครบ (Session sold/held/reserved/capacity · Quota sold/held · Batch qty/issued/returned) · ไม่มี CHECK sold ≤ quota/capacity", async () => {
    await needDbMig(); const miss: string[] = [], over: string[] = [];
    for (const [t, cs] of [["TicketSession", ["sold", "held", "reserved", "capacity"]], ["TicketChannelQuota", ["sold", "held"]], ["TicketBatch", ["qty", "issued", "returned"]]] as const) {
      const defs = (await checksOf(t)).join(" ");
      for (const c of cs) if (!new RegExp(`"?\\b${c}\\b"?\\s*>=\\s*0`).test(defs)) miss.push(`${t}.${c}`);
      if (/<=\s*\(?\s*"?(quota|capacity)\b/.test(defs) || /(quota|capacity)"?\s*>=\s*\(?\s*"?(sold|held)/.test(defs)) over.push(t);
    }
    eq(miss, [], "ขาด CHECK ≥ 0"); eq(over, [], "มี CHECK ห้ามขายเกิน (ใบ §2 ห้าม)");
  });
  await st("MG-12", "ไม่มี FK เข้า/ออกตารางใหม่และคอลัมน์ใหม่ · ไม่มี enum ใหม่ (enum Ticket* = 3 ตัวเดิม)", async () => {
    await needDbMig();
    const fk = await q<{ t: string; def: string }>(`SELECT t.relname AS t, pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid LEFT JOIN pg_class f ON f.oid = c.confrelid
      WHERE c.contype = 'f' AND (t.relname = ANY($1::text[]) OR f.relname = ANY($1::text[]) OR t.relname IN ('TicketOrder','TicketAdmission'))`, [[...NEW_TABLES]]);
    const newCol = new RegExp(`\\(("?(${[...NEW_ORDER_COLS, ...NEW_ADM_COLS].join("|")})"?)\\)`);
    eq(fk.filter((r) => (NEW_TABLES as readonly string[]).includes(r.t) || /REFERENCES "?Ticket(Session|ChannelQuota|Hold|Batch|Scan)/.test(r.def) || newCol.test(r.def.split("REFERENCES")[0])).map((r) => `${r.t}:${r.def}`), [], "FK");
    eq((await q<{ n: string }>(`SELECT typname AS n FROM pg_type WHERE typtype = 'e' AND typname ILIKE 'ticket%' ORDER BY 1`)).map((r) => r.n), ["TicketAdmissionStatus", "TicketEventStatus", "TicketOrderStatus"], "enum");
  });
  const runnable = (sql: string) => sql.split("\n").filter((l) => !/_prisma_migrations/.test(l)).join("\n");
  await st("MG-13", "migration.sql ทั้งไฟล์รันซ้ำ 2 ครั้งติดกันบนฐานเลนที่ลงแล้วได้ไม่ error (tx ROLLBACK · มติ 2.11/2.15)", async () => {
    await needDbMig();
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    let n = 0;
    try { await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '20s'"); await c.query(migSql); n = 1; await c.query(migSql); n = 2; }
    catch (e) { throw new AssertFail(`รันซ้ำครั้งที่ ${n + 1} ล้ม ${pgCode(e)}: ${errMsg(e)}`); }
    finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
  });
  await st("MG-14", "down.sql DROP เฉพาะของใหม่ (ไม่แตะตาราง/คอลัมน์เดิม) · ถอยจริงแล้ว migration.sql ลง 2 ครั้งติดกันจากฐานที่ถอยแล้วได้ · หลังลงซ้ำทุกอีเวนต์มีรอบ · ฟังก์ชัน SQL ticket_v2_* ถูก DROP แล้วกลับมา (tx ROLLBACK)", async () => {
    await needDbMig(); ok(downSql, "ไม่มี down.sql");
    const d = stripSqlComments(downSql);
    const dropsLegacy = [...d.matchAll(/DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?"(\w+)"/gi)].map((m) => m[1]).filter((t) => (LEGACY as readonly string[]).includes(t));
    const legacyColDrops = [...d.matchAll(/ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?"(\w+)"[^;]*?DROP\s+COLUMN\s+(?:IF\s+EXISTS\s+)?"(\w+)"/gi)].filter((m) => !(COLS[m[1]] ?? []).some((c) => c[0] === m[2])).map((m) => `${m[1]}.${m[2]}`);
    eq([dropsLegacy, legacyColDrops], [[], []], "down.sql แตะของเดิม");
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    try {
      await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '20s'");
      const state = async () => {
        const t = (await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM unnest($1::text[]) x WHERE to_regclass('"' || x || '"') IS NOT NULL`, [[...NEW_TABLES]])).rows[0].n;
        const k = (await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema = current_schema() AND ((table_name = 'TicketOrder' AND column_name = ANY($1::text[])) OR (table_name = 'TicketAdmission' AND column_name = ANY($2::text[])) OR (table_name IN ('TicketEvent','TicketType') AND column_name = 'nameEn'))`, [NEW_ORDER_COLS, NEW_ADM_COLS])).rows[0].n;
        const f = (await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = current_schema() AND p.proname = 'ticket_v2_i1'`)).rows[0].n; // ORACLE-EDIT K1.2a1 (ต้องยังเขียว): นับเฉพาะฟังก์ชันของ migration ticket_v2 — ticket_v2_qgroup/ticket_v2_i1c เป็นของ ticket_k12 ไม่ถูก down.sql ของ ticket_v2 ลบ
        return [t, k, f > 0 ? 1 : 0];
      };
      const full = [5, NEW_ORDER_COLS.length + NEW_ADM_COLS.length + 2];
      const st0 = await state(); eq(st0.slice(0, 2), full, "ก่อนถอย");
      await c.query(runnable(downSql)); eq(await state(), [0, 0, 0], "หลังถอย (ตาราง · คอลัมน์ · ฟังก์ชัน ticket_v2_* ต้องหายหมด)");
      await c.query(migSql); eq(await state(), [...full, st0[2]], "หลังลงซ้ำ (ฟังก์ชันกลับมา)");
      try { await c.query(migSql); } catch (e) { throw new AssertFail(`ลงครั้งที่ 2 หลังถอยล้ม ${pgCode(e)}: ${errMsg(e)}`); }
      eq((await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketEvent" e WHERE NOT EXISTS (SELECT 1 FROM "TicketSession" s WHERE s."eventId" = e.id)`)).rows[0].n, 0, "อีเวนต์ไม่มีรอบหลังลงซ้ำ");
    } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); colCache.clear(); }
  });
  await st("MG-15", "prisma migrate diff (ฐาน → schema): คำสั่งที่แตะ Ticket* มีได้แค่ DROP INDEX/CONSTRAINT ที่ชื่อจดในคอมเมนต์ ticket.prisma", async () => {
    await needDbMig(); const hdr = read("prisma/schema/ticket.prisma");
    const r = spawnSync(join(ROOT, "node_modules/.bin/prisma"), ["migrate", "diff", "--from-config-datasource", "prisma.config.ts", "--to-schema", "prisma/schema", "--script"],
      { cwd: ROOT, env: { ...process.env, CHECKPOINT_DISABLE: "1", PRISMA_HIDE_UPDATE_MESSAGE: "1" }, encoding: "utf8", timeout: 600_000, maxBuffer: 64 * 1024 * 1024 });
    ok(r.status === 0, `diff ล้ม exit=${r.status}: ${(r.stderr ?? "").slice(-200)}`);
    const stm = stripSqlComments(r.stdout ?? "").split(";").map((s) => s.trim().replace(/\s+/g, " ")).filter((s) => /"Ticket\w*"/.test(s));
    const allowed = (s: string) => { const m = /^DROP INDEX "(\w+)"$/.exec(s) ?? /^ALTER TABLE "\w+" DROP CONSTRAINT "(\w+)"$/.exec(s); return !!m && hdr.includes(m[1]); };
    eq(stm.filter((s) => !allowed(s)).map((s) => s.slice(0, 120)), [], "drift");
  });
  await st("MG-16", "ticket.prisma: 5 model ใหม่ · คอมเมนต์จดชื่อ SQL มือ (ดัชนี NND/partial ทุกตัวในแคตตาล็อก)", async () => {
    await needDbMig(); const s = read("prisma/schema/ticket.prisma");
    const models = [...s.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1]);
    eq(NEW_TABLES.filter((t) => !models.includes(t)), [], "model ขาด");
    const miss: string[] = [];
    for (const t of NEW_TABLES) for (const ix of await ixOf(t)) if ((ix.nnd || ix.pred) && !s.includes(ix.name)) miss.push(ix.name);
    eq(miss, [], "ชื่อ SQL มือที่ไม่ได้จด");
  });
  await st("MG-17", "scope.ts ลง 5 model เป็นแกน unit · tenantDb แยกร้านบนตารางใหม่ (ร้าน B มองไม่เห็นรอบของร้าน A)", async () => {
    await needDbMig(); needSetup();
    const s = stripComments(read("src/lib/core/scope.ts"));
    eq(NEW_TABLES.filter((t) => !new RegExp(`\\b${t}\\s*:\\s*unit\\b`).test(s)), [], "scope.ts");
    const ev = await mkEvent(ctxA, "MG17");
    const sid = (await sessOf(ev.id))[0]?.id; ok(sid, "createEvent ไม่สร้างรอบ");
    const td = DBI.mod?.tenantDb as AnyFn;
    const see = async (ctx: Rec) => { const db = asRec(td(ctx)) ?? {}; const m = asRec(db.ticketSession); if (!m || typeof m.findMany !== "function") return nb("prisma client ยังไม่มี ticketSession (generate)"); return ((await (m.findMany as AnyFn)({ where: { id: sid } })) as unknown[]).length; };
    eq([await see(ctxA), await see(ctxB)], [1, 0], "มองเห็น");
  });
  groupLine("MG");

  // ═══════════════ BF. backfill บนฟิกซ์เจอร์รูปเก่า (schema ชั่วคราว · ROLLBACK) ═══════════════
  console.log("\n── BF: บล็อก backfill (schema ชั่วคราว · OC-2) ──");
  type Snap = { sessions: Rec[]; rows: Rec[]; types: Rec[]; orders: Rec[]; adms: Rec[]; json: string };
  const BF: { err: string; empty?: { err: string; n: number[] }; s1?: Snap; s2?: Snap; ev: Record<string, string>; ty: Record<string, string>; od: Record<string, string>;
    norm1?: string; normPart?: string; partErr?: string; q3b?: string[]; q3a?: string[]; q4b?: string; q4a?: string; qErr?: string } = { err: "", ev: {}, ty: {}, od: {} };
  /** แยกคำสั่งระดับบน (เคารพ '…' และ $$…$$) */
  const splitSql = (sql: string): string[] => {
    const src = stripSqlComments(sql); const out: string[] = []; let cur = "", dollar: string | null = null, quote = false;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (!quote && ch === "$") { const m = /^\$[A-Za-z_]*\$/.exec(src.slice(i)); if (m) { if (dollar === null) dollar = m[0]; else if (dollar === m[0]) dollar = null; cur += m[0]; i += m[0].length - 1; continue; } }
      if (dollar === null && ch === "'") quote = !quote;
      if (dollar === null && !quote && ch === ";") { if (cur.trim()) out.push(cur.trim()); cur = ""; continue; }
      cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };
  const QSQL = existsSync("/root/trips-runs/k11-prod-queries/q.sql") ? readFileSync("/root/trips-runs/k11-prod-queries/q.sql", "utf8") : "";
  const qBetween = (a: string, b: string) => { const i = QSQL.indexOf(a), j = QSQL.indexOf(b); return i >= 0 && j > i ? QSQL.slice(QSQL.indexOf("\n", i) + 1, j).trim().replace(/;\s*$/, "") : ""; };
  const Q3 = qBetween("\\echo == Q3", "\\echo == Q4"), Q4 = qBetween("\\echo == Q4", "\\echo == Q5");
  const runIsolated = async (body: (c: pg.Client) => Promise<void>) => {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    const sch = `${BF_PREFIX}${STAMP}${hex(2)}`;
    try {
      await c.query("BEGIN"); await c.query(`CREATE SCHEMA "${sch}"`);
      for (const t of [...LEGACY, ...NEW_TABLES]) await c.query(`CREATE TABLE "${sch}"."${t}" (LIKE "${BASE_SCHEMA}"."${t}" INCLUDING ALL)`);
      await c.query(`SET LOCAL search_path TO "${sch}", "${BASE_SCHEMA}"`);
      await body(c);
    } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
  };
  /** INSERT ใน schema ชั่วคราว (search_path) · เติม NOT NULL ที่ไม่มี default ให้ (ผู้สร้างเพิ่มคอลัมน์ได้) */
  const isoInsert = async (c: pg.Client, table: string, vals: Rec) => {
    const cs = (await c.query<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table])).rows;
    const v: Rec = {}; const names = new Set(cs.map((x) => x.column_name));
    for (const [k, x] of Object.entries(vals)) if (names.has(k)) v[k] = x;
    for (const col of cs) {
      if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue;
      const t = col.data_type;
      v[col.column_name] = col.column_name.endsWith("At") || t.startsWith("timestamp") ? new Date() : t === "text" ? `qc${hex(3)}` : t === "integer" ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : t === "date" ? "2027-03-01" : null;
    }
    const keys = Object.keys(v);
    await c.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  };
  const snapOf = async (c: pg.Client): Promise<Snap> => {
    const g = async (sql: string) => (await c.query(sql)).rows as Rec[];
    const sessions = await g(`SELECT * FROM "TicketSession" ORDER BY "eventId", "startsAt"`);
    const rows = await g(`SELECT * FROM "TicketChannelQuota" ORDER BY "sessionId", "ticketTypeId", channel`);
    const types = await g(`SELECT id, quota, sold FROM "TicketType" ORDER BY id`);
    const orders = await g(`SELECT id, "sessionId", status FROM "TicketOrder" ORDER BY id`);
    const adms = await g(`SELECT id, "orderId", "sessionId", status FROM "TicketAdmission" ORDER BY id`);
    // ORACLE-EDIT K1.2 a4 (BF-14): สำเนาหยุดเขียน — ไม่เทียบ TicketType.sold
    return { sessions, rows, types, orders, adms, json: JSON.stringify([sessions, rows, types.map((t) => ({ id: t.id, quota: t.quota })), orders, adms]) };
  };
  /** ฟิกซ์เจอร์รูปเก่า (B1) ใน schema ชั่วคราว — คืนแผนที่ป้าย → id */
  const buildFixture = async (c: pg.Client) => {
    const ev: Record<string, string> = {}, ty: Record<string, string> = {}, od: Record<string, string> = {};
    const E = async (k: string, t: string, u: string, status: string, startAt: string, endAt: string | null, archived = false) => {
      ev[k] = `bf_${k}_${hex(3)}`;
      await isoInsert(c, "TicketEvent", { id: ev[k], tenantId: t, unitId: u, name: `อีเวนต์ ${k}`, startAt: new Date(`${startAt.replace(" ", "T")}Z`), endAt: endAt ? new Date(`${endAt.replace(" ", "T")}Z`) : null, status, archivedAt: archived ? new Date("2027-01-01T00:00:00Z") : null });
    };
    const T = async (k: string, e: string, t: string, u: string, quota: number, sold: number, active = true) => {
      ty[k] = `bf_${k}_${hex(3)}`;
      await isoInsert(c, "TicketType", { id: ty[k], tenantId: t, unitId: u, eventId: ev[e], name: `ประเภท ${k}`, priceSatang: 1000, quota, sold, sortOrder: 0, active });
    };
    let an = 0;
    const O = async (k: string, e: string, t: string, u: string, status: string, adms: [string, string, string?][], sessionId: string | null = null, holdId: string | null = null) => {
      od[k] = `bf_${k}_${hex(3)}`;
      await isoInsert(c, "TicketOrder", { id: od[k], tenantId: t, unitId: u, eventId: ev[e], orderNo: `TO-BF-${k}`, buyerName: "ผู้ซื้อ", status, totalSatang: 0, channel: "STAFF", sessionId, holdId });
      for (const [typeK, st2, evK] of adms) {
        an++;
        await isoInsert(c, "TicketAdmission", { id: `bf_a${an}_${hex(3)}`, tenantId: t, unitId: u, eventId: ev[evK ?? e], orderId: od[k], ticketTypeId: ty[typeK], code: `TK-BF${an}${hex(2)}`, priceSatang: 1000, status: st2, sessionId });
      }
    };
    const [ta, tb, tc] = ["bfA", "bfB", "bfC"], [ua, ub, uc] = ["bfUA", "bfUB", "bfUC"];
    await E("E1", ta, ua, "PUBLISHED", "2027-03-10 03:00:00", "2027-03-10 06:00:00");
    await E("E2", ta, ua, "DRAFT", "2027-03-09 17:30:00", null);            // 00:30 ไทย 10 มี.ค. (M-6)
    await E("E3", ta, ua, "ENDED", "2027-03-10 17:00:00", null);            // 00:00 ไทย 11 มี.ค.
    await E("E4", ta, ua, "CANCELLED", "2027-03-12 05:00:00", null);
    await E("E5", ta, ua, "PUBLISHED", "2027-03-13 05:00:00", null, true);  // archived
    await E("E6", tb, ub, "PUBLISHED", "2027-03-14 05:00:00", null);        // ร้าน B
    await E("E7", tc, uc, "PUBLISHED", "2027-03-15 05:00:00", null);        // ร้าน C backfill แล้ว (มีรอบ+แถว+hold ACTIVE)
    await T("T1a", "E1", ta, ua, 10, 7);           // sold เพี้ยน (จริง 6)
    await T("T1b", "E1", ta, ua, 2, 3, false);     // inactive · ขายเกินโควตา (จริง 3)
    await T("T3", "E3", ta, ua, 5, 0);
    await T("T5", "E5", ta, ua, 3, 1);
    await T("T6", "E6", tb, ub, 5, 1);
    await T("T7", "E7", tc, uc, 10, 9);            // เพี้ยน (I-1: sold 3 + held 1 = 4)
    await O("O1", "E1", ta, ua, "PAID", [["T1a", "VALID"], ["T1a", "CHECKED_IN"], ["T1a", "VOID"]]);
    await O("O2", "E1", ta, ua, "PENDING", [["T1a", "VALID"], ["T1a", "VALID"], ["T1a", "VALID"]]);
    await O("O3", "E1", ta, ua, "CANCELLED", [["T1a", "VALID"], ["T1a", "VALID"]]);  // CANCELLED แต่ตั๋วไม่ VOID ⇒ ไม่นับ
    await O("O4", "E1", ta, ua, "PAID", [["T1b", "VALID"], ["T1b", "VALID"], ["T1b", "VALID"]]);
    await O("O5", "E1", ta, ua, "PENDING", []);                                        // ไม่มีตั๋ว
    await O("O6", "E2", ta, ua, "PAID", [["T1a", "VALID", "E2"]]);                     // ประเภทของ E1 บนอีเวนต์ E2 ⇒ นับที่ T1a · ผูกรอบ E2
    await O("O7", "E5", ta, ua, "PENDING", [["T5", "VALID"]]);
    await O("O8", "E6", tb, ub, "PAID", [["T6", "VALID"]]);
    const s7 = `bf_s7_${hex(3)}`, h7 = `bf_h7_${hex(3)}`;
    await isoInsert(c, "TicketSession", { id: s7, tenantId: tc, unitId: uc, eventId: ev.E7, startsAt: new Date("2027-03-15T05:00:00Z"), localDate: "2027-03-15", status: "OPEN", capacity: null, sold: 9, held: 0, reserved: 0, version: 0 });
    await isoInsert(c, "TicketChannelQuota", { id: `bf_q7_${hex(3)}`, tenantId: tc, unitId: uc, sessionId: s7, ticketTypeId: ty.T7, channel: "*", quota: 10, sold: 9, held: 0 });
    await isoInsert(c, "TicketHold", { id: h7, tenantId: tc, unitId: uc, sessionId: s7, channel: "COUNTER", lines: JSON.stringify([{ ticketTypeId: ty.T7, paxTypeId: ty.T7, qty: 1 }]), qty: 1, purpose: "PAYMENT",
      capKeyHash: "a".repeat(64), requestHash: "b".repeat(64), idempotencyKey: `st:bf:${hex(4)}`, status: "ACTIVE", expiresAt: new Date("2030-01-01T00:00:00Z") });
    ev.S7 = s7;
    await O("O9", "E7", tc, uc, "PAID", [["T7", "VALID"], ["T7", "VALID"]], s7);
    await O("O10", "E7", tc, uc, "PENDING", [["T7", "VALID"]], s7, h7);               // ถือไว้ (hold ACTIVE) ⇒ held ไม่ใช่ sold
    await O("O11", "E7", tc, uc, "PAID", [["T7", "VALID"]], null);                    // sessionId NULL ⇒ ผูก/นับเข้ารอบเริ่มต้น
    return { ev, ty, od };
  };
  /** สรุปที่ไม่ขึ้นกับ id (เทียบข้าม schema) */
  const normOf = async (c: pg.Client): Promise<string> => {
    const g = async (sql: string) => (await c.query(sql)).rows;
    return JSON.stringify([
      await g(`SELECT e.name, s.status, s."localDate", s.sold, s.held, s.reserved, s.capacity FROM "TicketSession" s JOIN "TicketEvent" e ON e.id = s."eventId" ORDER BY e.name, s."startsAt"`),
      await g(`SELECT t.name, e.name AS ev, r.channel, r.quota, r.sold, r.held FROM "TicketChannelQuota" r JOIN "TicketType" t ON t.id = r."ticketTypeId" JOIN "TicketSession" s ON s.id = r."sessionId" JOIN "TicketEvent" e ON e.id = s."eventId" ORDER BY t.name`),
      await g(`SELECT name, quota, sold FROM "TicketType" ORDER BY name`),
      await g(`SELECT o."orderNo", e.name FROM "TicketOrder" o LEFT JOIN "TicketSession" s ON s.id = o."sessionId" LEFT JOIN "TicketEvent" e ON e.id = s."eventId" ORDER BY o."orderNo"`),
      await g(`SELECT o."orderNo", e.name, count(*)::int AS n FROM "TicketAdmission" a JOIN "TicketOrder" o ON o.id = a."orderId" LEFT JOIN "TicketSession" s ON s.id = a."sessionId" LEFT JOIN "TicketEvent" e ON e.id = s."eventId" GROUP BY 1, 2 ORDER BY 1, 2`),
    ]);
  };
  if (BLOCK.trim() && (await hasTable("TicketSession"))) {
    try {
      await runIsolated(async (c) => {
        let err = ""; try { await c.query("SAVEPOINT e"); await c.query(BLOCK); } catch (e) { err = `${pgCode(e)} ${errMsg(e)}`; await c.query("ROLLBACK TO SAVEPOINT e"); }
        const n = [];
        for (const t of [...NEW_TABLES, ...LEGACY]) n.push((await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0].n);
        BF.empty = { err, n };
      });
      await runIsolated(async (c) => {
        const m = await buildFixture(c); BF.ev = m.ev; BF.ty = m.ty; BF.od = m.od;
        const q3 = async () => (await c.query<{ id: string }>(Q3)).rows.map((r) => Object.entries(m.ty).find(([, v]) => v === r.id)?.[0] ?? r.id).sort();
        const q4 = async () => JSON.stringify((await c.query(Q4)).rows);
        if (Q3 && Q4) { try { await c.query("SAVEPOINT qq"); BF.q3b = await q3(); BF.q4b = await q4(); } catch (e) { BF.qErr = errMsg(e); await c.query("ROLLBACK TO SAVEPOINT qq"); } } else BF.qErr = "อ่าน Q3/Q4 จาก /root/trips-runs/k11-prod-queries/q.sql ไม่ได้";
        await c.query("SAVEPOINT b1");
        try { await c.query(BLOCK); } catch (e) { BF.err = `รันครั้งแรกล้ม ${pgCode(e)}: ${errMsg(e)}`; await c.query("ROLLBACK TO SAVEPOINT b1"); return; }
        BF.s1 = await snapOf(c); BF.norm1 = await normOf(c);
        if (!BF.qErr) { try { await c.query("SAVEPOINT qa"); BF.q3a = await q3(); BF.q4a = await q4(); } catch (e) { BF.qErr = errMsg(e); await c.query("ROLLBACK TO SAVEPOINT qa"); } }
        try { await c.query(BLOCK); } catch (e) { BF.err = `รันครั้งที่ 2 ล้ม ${pgCode(e)}: ${errMsg(e)}`; return; }
        BF.s2 = await snapOf(c);
      });
      await runIsolated(async (c) => {
        await buildFixture(c);
        const stm = splitSql(BLOCK); const k = stm.findIndex((x) => /INSERT\s+INTO\s+"TicketSession"/i.test(x));
        try {
          if (k < 0) throw new Error("ไม่พบคำสั่ง INSERT INTO \"TicketSession\" (ข้อ 1) ในบล็อก");
          for (const x of stm.slice(0, k + 1)) await c.query(x);   // ข้อ 1 แล้ว "หยุด" ก่อนข้อ 2–3
          await c.query(BLOCK);                                      // รันทั้งบล็อกใหม่
          BF.normPart = await normOf(c);
        } catch (e) { BF.partErr = `${pgCode(e)} ${errMsg(e)}`; }
      });
    } catch (e) { BF.err = BF.err || `ตั้ง schema ชั่วคราวล้ม: ${errMsg(e)}`; }
  }
  const needBF = (): Snap => { needBlock(); if (!BF.s1 && !BF.err) nb("ยังไม่มีตาราง TicketSession บนฐานเลน (migration ยังไม่ลง)"); ok(!BF.err, BF.err); return BF.s1 as Snap; };
  const sOf = (s: Snap, ek: string) => s.sessions.filter((x) => x.eventId === BF.ev[ek]);
  const rOf = (s: Snap, tk: string) => s.rows.filter((x) => x.ticketTypeId === BF.ty[tk]);
  await st("BF-1", "ฐานว่าง (เหมือนฐานจริง · OQ253): บล็อกรันได้ไม่ error · ไม่สร้างแถวใด", () => {
    needBlock(); const em = BF.empty; if (!em) return nb("ยังไม่มีตาราง TicketSession บนฐานเลน");
    eq(em.err, "", "error"); eq(em.n, [0, 0, 0, 0, 0, 0, 0, 0, 0], "จำนวนแถว");
  });
  await st("BF-2", "ทุกอีเวนต์ (รวม archived · ENDED · CANCELLED · DRAFT · ทุกร้าน) ได้รอบละ 1 แถว · tenantId/unitId ของอีเวนต์", () => {
    const s = needBF();
    eq(["E1", "E2", "E3", "E4", "E5", "E6", "E7"].map((k) => sOf(s, k).length), [1, 1, 1, 1, 1, 1, 1], "รอบต่ออีเวนต์");
    eq(s.sessions.length, 7, "รอบทั้งหมด");
    eq(sOf(s, "E6").map((x) => [x.tenantId, x.unitId]), [["bfB", "bfUB"]], "ร้าน B");
  });
  await st("BF-3", "สถานะ: DRAFT/PUBLISHED→OPEN · ENDED→CLOSED · CANCELLED→CANCELLED (archived ยัง OPEN)", () => {
    const s = needBF();
    eq(["E1", "E2", "E3", "E4", "E5"].map((k) => sOf(s, k)[0]?.status), ["OPEN", "OPEN", "CLOSED", "CANCELLED", "OPEN"], "สถานะ");
  });
  await st("BF-4", "startsAt/endsAt คัดตรง · localDate = วันไทย (00:30 ไทย ⇒ วันใหม่ · 17:00Z ⇒ วันถัดไป · M-6) · capacity NULL · held = reserved = 0", () => {
    const s = needBF(); const e1 = sOf(s, "E1")[0];
    eq([(e1.startsAt as Date).toISOString(), (e1.endsAt as Date | null)?.toISOString()], ["2027-03-10T03:00:00.000Z", "2027-03-10T06:00:00.000Z"], "เวลา E1");
    eq(["E1", "E2", "E3", "E4"].map((k) => sOf(s, k)[0]?.localDate), ["2027-03-10", "2027-03-10", "2027-03-11", "2027-03-12"], "localDate");
    eq(s.sessions.filter((x) => x.eventId !== BF.ev.E7).map((x) => [x.capacity, x.held, x.reserved]), Array(6).fill([null, 0, 0]), "capacity/held/reserved");
  });
  await st("BF-5", "แถวโควตาต่อประเภท (type,\"*\") ครบ · quota = TicketType.quota · held 0 · ผูกรอบของอีเวนต์ประเภท · tenant/unit ของประเภท", () => {
    const s = needBF();
    for (const [tk, ek, quota] of [["T1a", "E1", 10], ["T1b", "E1", 2], ["T3", "E3", 5], ["T5", "E5", 3], ["T6", "E6", 5]] as const) {
      const r = rOf(s, tk); eq(r.length, 1, `${tk} จำนวนแถว`);
      eq([r[0].channel, r[0].quota, r[0].held, r[0].sessionId, r[0].tenantId], ["*", quota, 0, sOf(s, ek)[0].id, tk === "T6" ? "bfB" : "bfA"], tk);
    }
  });
  await st("BF-6", "sold ของแถว = ตั๋วไม่ VOID ของออเดอร์ PENDING|PAID (CHECKED_IN นับ · VOID ไม่นับ · CANCELLED ที่ตั๋วไม่ VOID ไม่นับ)", () => {
    const s = needBF(); eq(["T1a", "T3", "T5", "T6"].map((k) => rOf(s, k)[0]?.sold), [6, 0, 1, 1], "sold");
  });
  await st("BF-7", "เพี้ยน: ขายเกินโควตาคงตัวเลขจริง (T1b quota 2 sold 3) · ประเภท inactive ก็นับ · ประเภทคนละอีเวนต์นับที่ประเภท (m-5)", () => {
    const s = needBF(); eq([rOf(s, "T1b")[0]?.quota, rOf(s, "T1b")[0]?.sold], [2, 3], "T1b");
    eq(rOf(s, "T1a")[0]?.sold, 6, "T1a รวมตั๋วของ O6 (อีเวนต์ E2)");
  });
  await st("BF-8", "session.sold = Σ sold ของแถว (type,\"*\") ที่สร้าง · อีเวนต์ไม่มีประเภท ⇒ มีรอบ ไม่มีแถวโควตา sold 0", () => {
    const s = needBF();
    eq(["E1", "E2", "E3", "E4", "E5", "E6"].map((k) => sOf(s, k)[0]?.sold), [9, 0, 0, 0, 1, 1], "session.sold");
    eq(s.rows.filter((r) => [sOf(s, "E2")[0].id, sOf(s, "E4")[0].id].includes(String(r.sessionId))).length, 0, "แถวของอีเวนต์ไม่มีประเภท");
  });
  await st("BF-9", "sessionId ของออเดอร์/ตั๋ว = รอบของ eventId ของแถวนั้น (O6 + ตั๋ว ⇒ รอบ E2) · ออเดอร์ไม่มีตั๋วผูกรอบ · NULL เหลือ 0", () => {
    const s = needBF(); const sid = (k: string) => sOf(s, k)[0]?.id;
    const o = (k: string) => s.orders.find((x) => x.id === BF.od[k])?.sessionId;
    eq(["O1", "O2", "O3", "O4", "O5", "O6", "O7", "O8", "O11"].map(o), [sid("E1"), sid("E1"), sid("E1"), sid("E1"), sid("E1"), sid("E2"), sid("E5"), sid("E6"), sid("E7")], "order.sessionId");
    eq([s.orders.filter((x) => x.sessionId === null).length, s.adms.filter((x) => x.sessionId === null).length], [0, 0], "NULL เหลือ");
    eq(s.adms.filter((x) => x.orderId === BF.od.O6).map((x) => x.sessionId), [sid("E2")], "ตั๋วของ O6 ผูกรอบ E2");
  });
  await st("BF-10", "TicketType.sold = Σ (sold + held) ตาม I-1 (สำเนา มติ 2.10: T1a 7→6 · T1b 3 · T3 0 · T5 1 · T6 1 · T7 9→4)", () => {
    const s = needBF(); const t = (k: string) => s.types.find((x) => x.id === BF.ty[k])?.sold;
    eq(["T1a", "T1b", "T3", "T5", "T6", "T7"].map(t), [6, 3, 0, 1, 1, 4], "TicketType.sold");
  });
  await st("BF-11", "รันบล็อกซ้ำครั้งที่ 2 ⇒ ทุกแถวทุกคอลัมน์เท่าครั้งแรก (B2)", () => {
    needBF(); ok(BF.s2, "ไม่มีผลครั้งที่ 2"); ok(BF.s1?.json === BF.s2?.json, "ผลต่างจากครั้งแรก");
  });
  await st("BF-12", "นับใหม่ทั้งฐาน (มติ 2.1): ร้าน C ที่มีรอบ/แถว/hold ACTIVE แล้ว (sold 9 เพี้ยน) ⇒ ถูกแก้ด้วย I-1: sold 3 (O9 2 + O11 1) · held 1 (hold ACTIVE ของ O10) · สำเนา 4 · quota เดิม 10 ไม่ทับ · รอบเดิม (id เดิม) · O11 ผูกรอบเริ่มต้น · ร้าน A/B ไม่ข้ามร้าน", () => {
    const s = needBF(); const s7 = sOf(s, "E7");
    eq([s7.length, s7[0]?.id, s7[0]?.sold, s7[0]?.held], [1, BF.ev.S7, 3, 1], "รอบร้าน C");
    eq(rOf(s, "T7").map((r) => [r.quota, r.sold, r.held]), [[10, 3, 1]], "แถว T7");
    eq(s.types.find((x) => x.id === BF.ty.T7)?.sold, 4, "สำเนา T7 = sold + held");
    eq(["O9", "O10", "O11"].map((k) => s.orders.find((x) => x.id === BF.od[k])?.sessionId), [BF.ev.S7, BF.ev.S7, BF.ev.S7], "ออเดอร์ร้าน C");
    const evTenant = new Map<string, string>([[BF.ev.E6, "bfB"], [BF.ev.E7, "bfC"]]);
    eq(s.sessions.filter((x) => (evTenant.get(String(x.eventId)) ?? "bfA") !== x.tenantId).length, 0, "รอบข้ามร้าน");
    eq(s.rows.filter((r) => !s.sessions.some((x) => x.id === r.sessionId && x.tenantId === r.tenantId)).length, 0, "แถวโควตาข้ามร้าน");
  });
  await st("BF-13", "B3 ข้อมูลไม่เพี้ยน (ร้าน B): ตัวเลขหน้าขายก่อน (Σ TicketType active) = หลัง (Σ แถว (type,\"*\")) · ข้อมูลเพี้ยน (E1) หลัง = ตัวเลขจริง", () => {
    const s = needBF();
    eq([rOf(s, "T6")[0]?.quota, rOf(s, "T6")[0]?.sold], [5, 1], "ร้าน B (ก่อน 5/1)");
    eq([rOf(s, "T1a")[0]?.quota, rOf(s, "T1a")[0]?.sold], [10, 6], "E1 ประเภท active");
  });
  await st("BF-14", "บล็อกบนฐานเลนจริง (tx ROLLBACK): ไม่เปลี่ยนแถวใดที่ migration ลงไว้แล้ว (idempotent บนข้อมูลที่โค้ดใหม่เขียน)", async () => {
    needBlock(); await needTable("TicketSession");
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    try {
      await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '20s'");
      const a = await snapOf(c); await c.query(BLOCK); const b = await snapOf(c);
      ok(a.json === b.json, `แถวเปลี่ยน: รอบ ${a.sessions.length}→${b.sessions.length} · แถวโควตา ${a.rows.length}→${b.rows.length}`);
    } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
  });
  await st("BF-15", "backfill หยุดกลางทาง (รันถึงข้อ 1 = INSERT TicketSession แล้วหยุด) แล้วรันทั้งบล็อกใหม่ ⇒ ผลเท่ารันครั้งเดียว (มติ 2.15)", () => {
    needBF(); ok(!BF.partErr, `รันใหม่ล้ม: ${BF.partErr}`); ok(BF.normPart, "ไม่มีผล");
    ok(BF.normPart === BF.norm1, `ผลต่าง: ${(BF.normPart ?? "").slice(0, 200)} ≠ ${(BF.norm1 ?? "").slice(0, 200)}`);
  });
  await st("BF-16", "รายงานส่วนต่าง (มติ 2.5): Q3 ของ q.sql ก่อน = {T1a, T1b, T7} (T7 สำเนา 9 ≠ ตั๋วจริง 4 · ORACLE-FIX r2) · หลัง = {T1b} (ขายเกินโควตาคงอยู่) · Q4 ก่อน = หลัง (backfill ไม่แก้ข้อมูลเดิม)", () => {
    needBF(); ok(!BF.qErr, `Q3/Q4: ${BF.qErr}`);
    eq([BF.q3b, BF.q3a], [["T1a", "T1b", "T7"], ["T1b"]], "Q3"); eq(BF.q4a, BF.q4b, "Q4");
  });
  groupLine("BF");

  // ═══════════════ C. ตัวนับใหม่เป็นตัวตัดสินในเส้นเดิม ═══════════════
  console.log("\n── C: createOrder/cancelOrder/updateTicketType/eventSummary บนตัวนับรอบ+โควตา ──");
  const needC = async () => { needSetup(); await needTable("TicketSession"); await needTable("TicketChannelQuota"); };
  await st("C-1", "createEvent ⇒ รอบเริ่มต้น 1 รอบ (OPEN · localDate ไทย · capacity NULL · ตัวนับ 0) · addTicketType ⇒ แถว (type,\"*\") quota = quota · sold 0", async () => {
    await needC();
    const st0 = new Date(Date.UTC(START.getUTCFullYear(), START.getUTCMonth(), START.getUTCDate(), 17, 30));
    const ev = await mkEvent(ctxA, "C1", { startAt: st0, types: [{ name: "ทั่วไป", priceSatang: 100, quota: 7 }] });
    const ss = await sessOf(ev.id); eq(ss.length, 1, "จำนวนรอบ");
    eq([ss[0].status, ss[0].localDate, ss[0].capacity, ss[0].sold, ss[0].held, ss[0].reserved, (ss[0].startsAt as Date).toISOString(), ss[0].tenantId, ss[0].unitId], ["OPEN", thaiDate(st0), null, 0, 0, 0, st0.toISOString(), tA, uA], "รอบ");
    const r = await rowsOf(ss[0].id); eq(r.map((x) => [x.ticketTypeId, x.channel, x.quota, x.sold, x.held]), [[ev.types[0], "*", 7, 0, 0]], "แถว");
  });
  await st("C-2", "createOrder 3 ใบ ⇒ session/แถว sold 3 · สำเนา TicketType.sold 3 · ออเดอร์+ตั๋วมี sessionId · held 0 · cancelOrder ⇒ กลับ 0 ทุกตัว · ยกเลิกซ้ำไม่ลดซ้ำ", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C2", { types: [{ name: "ทั่วไป", priceSatang: 100, quota: 10 }] });
    const r = await order(ctxA, ev.id, [[ev.types[0], 3]]); ok(coOk(r), fmt(r));
    const s = (await sessOf(ev.id))[0];
    eq([s.sold, s.held, (await star(s.id, ev.types[0])).sold, (await typeRow(ev.types[0])).sold], [3, 0, 3, 3], "หลังขาย");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketOrder" WHERE id = $1 AND "sessionId" = $2`, [r.orderId, s.id]))[0].n, 1, "order.sessionId");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketAdmission" WHERE "orderId" = $1 AND "sessionId" = $2`, [r.orderId, s.id]))[0].n, 3, "ตั๋ว sessionId");
    await call("cancelOrder", ctxA, r.orderId); await call("cancelOrder", ctxA, r.orderId);
    eq([(await sessOf(ev.id))[0].sold, (await star(s.id, ev.types[0])).sold, (await typeRow(ev.types[0])).sold], [0, 0, 0], "หลังยกเลิก 2 ครั้ง");
  });
  await st("C-3", "ตัดสินด้วยตัวนับใหม่เท่านั้น: สำเนา TicketType.sold = 0 แต่แถวเต็ม ⇒ เต็ม (ข้อความเดิม) · สำเนาเต็มแต่แถวว่าง ⇒ ขายได้", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C3", { types: [{ name: "ทดสอบสำเนา", priceSatang: 100, quota: 2 }] });
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 2]])), "ขาย 2");
    await pool.query(`UPDATE "TicketType" SET sold = 0 WHERE id = $1`, [ev.types[0]]);
    const r1 = await order(ctxA, ev.id, [[ev.types[0], 1]]); eq(r1, { ok: false, reason: SOLD_OUT_TXT("ทดสอบสำเนา") }, "สำเนาว่างแต่แถวเต็ม");
    const ev2 = await mkEvent(ctxA, "C3b", { types: [{ name: "ทดสอบสำเนา2", priceSatang: 100, quota: 2 }] });
    await pool.query(`UPDATE "TicketType" SET sold = 2 WHERE id = $1`, [ev2.types[0]]);
    const r2 = await order(ctxA, ev2.id, [[ev2.types[0], 2]]); ok(coOk(r2), `สำเนาเต็มแต่แถวว่าง ต้องขายได้: ${fmt(r2)}`);
    eq((await star((await sessOf(ev2.id))[0].id, ev2.types[0])).sold, 2, "แถว");
  });
  await st("C-4", "B-3/L1: ประเภทไม่มีแถว (type,\"*\") (แทรก SQL) ⇒ สร้างจาก TicketType.quota + ตั๋วจริง ⇒ ไม่ขายเกิน (ไม่ใช่ไม่จำกัด)", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C4", {});
    const typeId = await insertRow("TicketType", { id: rid("ty"), tenantId: tA, unitId: uA, eventId: ev.id, name: "แทรกตรง", priceSatang: 100, quota: 2, sold: 0, sortOrder: 0, active: true, updatedAt: new Date() });
    const rA = await order(ctxA, ev.id, [[typeId, 3]]); eq(rA, { ok: false, reason: SOLD_OUT_TXT("แทรกตรง") }, "ขอ 3 จาก 2");
    ok(coOk(await order(ctxA, ev.id, [[typeId, 2]])), "ขาย 2");
    eq(await order(ctxA, ev.id, [[typeId, 1]]), { ok: false, reason: SOLD_OUT_TXT("แทรกตรง") }, "ใบที่ 3");
    const s = (await sessOf(ev.id))[0]; eq([(await star(s.id, typeId))?.quota, (await star(s.id, typeId))?.sold, (await typeRow(typeId)).sold], [2, 2, 2], "แถวที่สร้าง");
  });
  await st("C-5", "L1: อีเวนต์ไม่มีรอบ (แทรก SQL รูปเก่า + ตั๋ว PAID เดิม 1 ใบ) ⇒ ขายแล้วสร้างรอบเริ่มต้น 1 รอบ + แถวนับของเดิม ⇒ เหลือขายได้ quota − 1 พอดี", async () => {
    await needC();
    const ev = await insertRow("TicketEvent", { id: rid("ev"), tenantId: tA, unitId: uA, name: "รูปเก่า", startAt: START, status: "PUBLISHED", updatedAt: new Date() });
    const ty = await insertRow("TicketType", { id: rid("ty"), tenantId: tA, unitId: uA, eventId: ev, name: "เก่า", priceSatang: 100, quota: 3, sold: 1, sortOrder: 0, active: true, updatedAt: new Date() });
    const o = await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uA, eventId: ev, orderNo: `TO-K11-${hex(3)}`, buyerName: "เดิม", status: "PAID", totalSatang: 100, channel: "STAFF", updatedAt: new Date() });
    await insertRow("TicketAdmission", { id: rid("a"), tenantId: tA, unitId: uA, eventId: ev, orderId: o, ticketTypeId: ty, code: `TK-K11${hex(4)}`, priceSatang: 100, status: "VALID", updatedAt: new Date() });
    eq(await order(ctxA, ev, [[ty, 3]]), { ok: false, reason: SOLD_OUT_TXT("เก่า") }, "ขอ 3 (เหลือ 2)");
    ok(coOk(await order(ctxA, ev, [[ty, 2]])), "ขาย 2");
    const ss = await sessOf(ev); eq(ss.length, 1, "รอบที่สร้าง");
    eq([(await star(ss[0].id, ty))?.sold, (await typeRow(ty)).sold], [3, 3], "แถว/สำเนา");
  });
  await st("C-6", "หลายรอบ (แทรก SQL): ไม่ส่ง sessionId ⇒ \"กรุณาเลือกรอบ\" · ส่ง ⇒ ตัดเฉพาะรอบนั้น · addTicketType เพิ่มแถวทุกรอบ · รอบของอีเวนต์อื่น/ไม่มี ⇒ \"ไม่พบอีเวนต์\" · รอบไม่ OPEN ⇒ \"อีเวนต์นี้ปิดการขายแล้ว\"", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C6");
    const s2 = await insertRow("TicketSession", { id: rid("s"), tenantId: tA, unitId: uA, eventId: ev.id, startsAt: addMin(START, 1440), localDate: thaiDate(addMin(START, 1440)), status: "OPEN", sold: 0, held: 0, reserved: 0, version: 0, updatedAt: new Date() });
    const ty = String((asRec(await svcFn("addTicketType")(ctxA, ev.id, { name: "สองรอบ", priceSatang: 100, quota: 4 })) ?? {}).id);
    const ss = await sessOf(ev.id); eq(ss.length, 2, "รอบ");
    eq([(await star(ss[0].id, ty))?.quota, (await star(s2, ty))?.quota], [4, 4], "แถวทุกรอบ");
    eq(await order(ctxA, ev.id, [[ty, 1]]), { ok: false, reason: "กรุณาเลือกรอบ" }, "ไม่ส่งรอบ");
    ok(coOk(await order(ctxA, ev.id, [[ty, 2]], { sessionId: s2 })), "ส่งรอบ");
    eq([(await star(ss[0].id, ty)).sold, (await star(s2, ty)).sold, (await sessOf(ev.id)).map((x) => x.sold)], [0, 2, [0, 2]], "ตัดเฉพาะรอบ");
    const other = await mkEvent(ctxA, "C6o"); const os = (await sessOf(other.id))[0].id;
    eq(await order(ctxA, ev.id, [[ty, 1]], { sessionId: os }), { ok: false, reason: "ไม่พบอีเวนต์" }, "sessionId ของอีเวนต์อื่น (มติ 2.2)");
    eq(await order(ctxA, ev.id, [[ty, 1]], { sessionId: "ไม่มีจริง" }), { ok: false, reason: "ไม่พบอีเวนต์" }, "sessionId ไม่มีจริง");
    await pool.query(`UPDATE "TicketSession" SET status = 'CLOSED' WHERE id = $1`, [s2]);
    eq(await order(ctxA, ev.id, [[ty, 1]], { sessionId: s2 }), { ok: false, reason: "อีเวนต์นี้ปิดการขายแล้ว" }, "รอบไม่ OPEN");
  });
  await st("C-7", "แถวช่องทาง (OQ-K3 · OC-4): (type,COUNTER) quota 1 ⇒ STAFF ขอ 2 เต็ม · STAFF 1 ได้ · (null,WEB) quota 0 ⇒ ONLINE เต็ม · ไม่มีแถว (type,WEB) = ไม่จำกัดชั้นนั้น", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C7", { types: [{ name: "ช่องทาง", priceSatang: 100, quota: 10 }] }); const s = (await sessOf(ev.id))[0];
    await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s.id, ticketTypeId: ev.types[0], channel: "COUNTER", quota: 1, sold: 0, held: 0 });
    eq(await order(ctxA, ev.id, [[ev.types[0], 2]]), { ok: false, reason: SOLD_OUT_TXT("ช่องทาง") }, "STAFF 2");
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 1]])), "STAFF 1");
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 3]], { channel: "ONLINE" })), "ONLINE ไม่มีแถว WEB");
    const w = await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s.id, ticketTypeId: null, channel: "WEB", quota: 0, sold: 0, held: 0 });
    eq(await order(ctxA, ev.id, [[ev.types[0], 1]], { channel: "ONLINE" }), { ok: false, reason: SOLD_OUT_TXT("ช่องทาง") }, "ONLINE (null,WEB) 0");
    await pool.query(`DELETE FROM "TicketChannelQuota" WHERE id = $1`, [w]);
    eq([(await star(s.id, ev.types[0])).sold, (await typeRow(ev.types[0])).sold], [4, 4], "แถว */สำเนา");
  });
  await st("C-8", "capacity ระดับรอบ (ตั้ง SQL) ⇒ sold+held+reserved+n ≤ capacity · NULL = ไม่มีเพดาน (OQ-K2)", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C8", { types: [{ name: "ความจุ", priceSatang: 100, quota: 10 }] }); const s = (await sessOf(ev.id))[0];
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 3]])), "ขาย 3");
    await pool.query(`UPDATE "TicketSession" SET capacity = 4 WHERE id = $1`, [s.id]);
    eq(await order(ctxA, ev.id, [[ev.types[0], 2]]), { ok: false, reason: SOLD_OUT_TXT("ความจุ") }, "เกิน capacity");
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 1]])), "พอดี capacity");
    eq((await sessOf(ev.id))[0].sold, 4, "session.sold");
  });
  await st("C-9", "updateTicketType{quota}: แถว (type,\"*\") ทุกรอบตาม · ลดต่ำกว่าที่ขาย = ยอม (ไม่ error) ที่ว่าง 0 · ขายต่อไม่ได้", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C9", { types: [{ name: "ลดโควตา", priceSatang: 100, quota: 6 }] }); const s = (await sessOf(ev.id))[0];
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 4]])), "ขาย 4");
    const u = await call("updateTicketType", ctxA, ev.types[0], { quota: 3 }); ok(u.ok !== "THROW", `update: ${fmt(u)}`);
    eq([(await star(s.id, ev.types[0])).quota, (await typeRow(ev.types[0])).quota], [3, 3], "quota");
    const sum = asRec(await svcFn("eventSummary")(tA, uA, ev.id)) ?? {}; eq([sum.quota, sum.sold, sum.remaining], [3, 4, 0], "eventSummary");
    eq(await order(ctxA, ev.id, [[ev.types[0], 1]]), { ok: false, reason: SOLD_OUT_TXT("ลดโควตา") }, "ขายต่อ");
    await call("updateTicketType", ctxA, ev.types[0], { quota: 8 }); ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 4]])), "เพิ่ม quota แล้วขายได้");
  });
  await st("C-10", "setEventStatus ⇒ รอบเริ่มต้นตาม (PUBLISHED→OPEN · ENDED→CLOSED · CANCELLED→CANCELLED) · updateEvent startAt ⇒ startsAt/localDate ตาม", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C10"); const out: unknown[] = [];
    for (const x of ["PUBLISHED", "ENDED", "CANCELLED"]) { await svcFn("setEventStatus")(ctxA, ev.id, x); out.push((await sessOf(ev.id))[0]?.status); }
    eq(out, ["OPEN", "CLOSED", "CANCELLED"], "สถานะรอบ");
    const ns = new Date(START.getTime() + 2 * DAY + 18 * 3600_000);
    await svcFn("updateEvent")(ctxA, ev.id, { startAt: ns });
    const s = (await sessOf(ev.id)); eq([s.length, (s[0].startsAt as Date).toISOString(), s[0].localDate], [1, ns.toISOString(), thaiDate(ns)], "ซิงก์เวลา");
  });
  await st("C-11", "eventSummary/listPublicEvents อ่านแถว (type,\"*\") (OC-5): สำเนา TicketType เพี้ยน (sold 99 · quota 1) ไม่กระทบตัวเลข", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C11", { publish: true, types: [{ name: "อ่านแถว", priceSatang: 100, quota: 5 }] });
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 2]])), "ขาย 2");
    await pool.query(`UPDATE "TicketType" SET sold = 99, quota = 1 WHERE id = $1`, [ev.types[0]]);
    const sum = asRec(await svcFn("eventSummary")(tA, uA, ev.id)) ?? {}; eq([sum.quota, sum.sold, sum.remaining], [5, 2, 3], "eventSummary");
    const pub = asArr(await svcFn("listPublicEvents")(tA, uA)).find((e) => e.id === ev.id); eq(asArr(pub?.types)[0]?.remaining, 3, "remaining");
  });
  await st("C-12", "ลำดับคำสั่งผสม (ขาย 2 ประเภท · ยกเลิก · ขายซ้ำ · ตั๋ว VOID บางใบ) ⇒ ค่าคงที่: แถว = ตั๋วจริง · session = Σ แถว · สำเนา = แถว ทุกขั้น", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C12", { types: [{ name: "ก", priceSatang: 100, quota: 9 }, { name: "ข", priceSatang: 200, quota: 9 }] });
    const bad: string[] = [];
    const chk = async (w: string) => { for (const b of await invariant(ev.id, ev.types)) bad.push(`${w}: ${b}`); };
    const o1 = await order(ctxA, ev.id, [[ev.types[0], 2], [ev.types[1], 3]]); await chk("ขาย1");
    const o2 = await order(ctxA, ev.id, [[ev.types[0], 1]]); await chk("ขาย2");
    await pool.query(`UPDATE "TicketAdmission" SET status = 'VOID' WHERE id = (SELECT id FROM "TicketAdmission" WHERE "orderId" = $1 AND "ticketTypeId" = $2 LIMIT 1)`, [o1.orderId, ev.types[1]]);
    await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold - 1 WHERE "ticketTypeId" = $1 AND channel = '*'`, [ev.types[1]]);
    await pool.query(`UPDATE "TicketSession" SET sold = sold - 1 WHERE "eventId" = $1`, [ev.id]); await pool.query(`UPDATE "TicketType" SET sold = sold - 1 WHERE id = $1`, [ev.types[1]]);
    await call("cancelOrder", ctxA, o1.orderId); await chk("ยกเลิก1 (ตั๋ว VOID บางใบ)");
    await order(ctxA, ev.id, [[ev.types[1], 4]]); await call("cancelOrder", ctxA, o2.orderId); await chk("ขาย3+ยกเลิก2");
    eq(bad, [], "ค่าคงที่");
  });
  await st("C-13", "cancelOrder เมื่อแถว sold < n (ข้อมูลไม่คงที่) ⇒ throw · ธุรกรรมย้อนทั้งหมด (ออเดอร์ไม่ CANCELLED · ตั๋วไม่ VOID · ตัวนับเดิม)", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C13", { types: [{ name: "ไม่คงที่", priceSatang: 100, quota: 5 }] });
    const o = await order(ctxA, ev.id, [[ev.types[0], 2]]); const s = (await sessOf(ev.id))[0];
    await pool.query(`UPDATE "TicketChannelQuota" SET sold = 1 WHERE "sessionId" = $1 AND channel = '*'`, [s.id]);
    const r = await call("cancelOrder", ctxA, o.orderId); ok(r.ok === "THROW", `ต้อง throw: ${fmt(r)}`);
    const od = (await q<{ status: string }>(`SELECT status FROM "TicketOrder" WHERE id = $1`, [o.orderId]))[0];
    eq([od.status, (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketAdmission" WHERE "orderId" = $1 AND status = 'VOID'`, [o.orderId]))[0].n, (await star(s.id, ev.types[0])).sold, (await typeRow(ev.types[0])).sold], ["PENDING", 0, 1, 1], "ย้อน");
  });
  await st("C-14", "held นับกันที่ในเส้นเดิม: แถวถือ held 4 (ตั้ง SQL) quota 5 ⇒ createOrder 2 เต็ม · 1 ได้ (sold+held+n ≤ quota)", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "C14", { types: [{ name: "มีถือ", priceSatang: 100, quota: 5 }] }); const s = (await sessOf(ev.id))[0];
    await pool.query(`UPDATE "TicketChannelQuota" SET held = 4 WHERE "sessionId" = $1 AND channel = '*'`, [s.id]); await pool.query(`UPDATE "TicketSession" SET held = 4 WHERE id = $1`, [s.id]);
    eq(await order(ctxA, ev.id, [[ev.types[0], 2]]), { ok: false, reason: SOLD_OUT_TXT("มีถือ") }, "ขอ 2");
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 1]])), "ขอ 1");
  });
  groupLine("C");

  // ═══════════════ S. ticketSellable + job ═══════════════
  console.log("\n── S: ticketSellable · expireHolds · sellView · sessionCounters ──");
  const TSb = new Date(T0.getTime() + 2 * DAY);
  const sctx = (o: { now?: Date; ch?: string; actor?: Rec; tenant?: string; unit?: string } = {}) => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: o.ch ?? "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: ownerA || "x" }, now: o.now ?? TSb, locale: "th" });
  const line = (eventId: string, slotId: string, pax: [string, number][], extra: Rec = {}) => ({ productKind: "TICKET", unitId: uA, productId: eventId, slotId, pax: pax.map(([paxTypeId, qty]) => ({ paxTypeId, qty })), ...extra });
  const quoteOf = async (ctx: Rec, lines: Rec[]) => { const r = await sm("quote", ctx, { lines }); return { r, quoteId: String(asRec(r.value)?.quoteId ?? ""), value: asRec(r.value) ?? {} }; };
  const holdOf = async (ctx: Rec, lines: Rec[], key = ikey()) => { const qq = await quoteOf(ctx, lines); const h = await sm("hold", ctx, { quote: { lines }, quoteId: qq.quoteId, idempotencyKey: key }); return { q: qq, h, key, holdId: String((asRec(h.value)?.holdIds as unknown[] | undefined)?.[0] ?? "") }; };
  const confirmOf = async (ctx: Rec, holdId: string, quoteId: string, key = ikey()) => sm("confirm", ctx, { holdIds: [holdId], idempotencyKey: key, quoteId, booker: { name: "ผู้จองลับ K11", phone: "0899999999" }, pay: { method: "PAY_NOW" } });
  const countRows = async (tenant: string) => (await q<{ n: string }>(`SELECT concat_ws(',', (SELECT count(*) FROM "TicketHold" WHERE "tenantId" = $1), (SELECT count(*) FROM "TicketOrder" WHERE "tenantId" = $1), (SELECT count(*) FROM "TicketAdmission" WHERE "tenantId" = $1),
    (SELECT count(*) FROM "SellCounter" WHERE "tenantId" = $1), (SELECT count(*) FROM "OutboxEvent" WHERE "tenantId" = $1), (SELECT coalesce(sum(held + sold), 0) FROM "TicketChannelQuota" WHERE "tenantId" = $1)) AS n`, [tenant]))[0].n;
  let SE: { id: string; types: string[]; s: string } | null = null; let seErr = "";
  try {
    if (FACI.mod && (await hasTable("TicketHold")) && !setupErr) {
      const ev = await mkEvent(ctxA, "SE", { publish: true, types: [{ name: "ผู้ใหญ่", priceSatang: 15000, quota: 10, sortOrder: 0 }, { name: "เด็ก", priceSatang: 5000, quota: 5, sortOrder: 1 }, { name: "ปิด", priceSatang: 1, quota: 5, sortOrder: 2 }] });
      await svcFn("deactivateTicketType")(ctxA, ev.types[2]);
      SE = { ...ev, s: (await sessOf(ev.id))[0].id };
    }
  } catch (e) { seErr = errMsg(e); }
  const needS = async () => { needSetup(); fac(); sellable(); await needTable("TicketHold"); ok(!seErr && SE, `ตั้งอีเวนต์ S ไม่ได้: ${seErr}`); return SE as { id: string; types: string[]; s: string }; };
  await st("S-1", "facade: ticketSellable (kind TICKET · 8 เมธอด) · expireHolds · sellView · sessionCounters · sellableFor(\"TICKET\") คืนตัวเดียวกัน · HOTEL ยัง KIND_NOT_SUPPORTED", async () => {
    const s = sellable(); eq(s.kind, "TICKET", "kind");
    eq(["availability", "quote", "hold", "confirm", "cancel", "capacityRowsOf", "reserveInTx", "finalizeInTx"].filter((m) => typeof s[m] !== "function"), [], "เมธอด");
    for (const f of ["expireHolds", "sellView", "sessionCounters"]) facFn(f);
    const sf = SELLI.mod?.sellableFor as AnyFn; ok(typeof sf === "function", "sellableFor");
    const r = asRec(await sf("TICKET")) ?? {}; ok(r.ok === true && r.value === s, `sellableFor TICKET: ${fmt(r)}`);
    eq((asRec(await sf("HOTEL")) ?? {}).code, "KIND_NOT_SUPPORTED", "HOTEL");
  });
  await st("S-2", "availability (OC-7): แถว {slotId,startsAt,localDate,status,publicLeft} · publicLeft = Σ ประเภท active (10+5) · ตาม capacity · แถว (null,ctx.channel) · CUTOFF เมื่อ now ≥ startsAt · ไม่พบ ⇒ NOT_FOUND", async () => {
    const se = await needS(); const ymd = thaiDate(START);
    const rows = asArr(V(await sm("availability", sctx(), { productId: se.id, from: ymd, to: ymd }), "availability"));
    eq(rows.map((r) => [r.slotId, r.startsAt, r.localDate, r.status, r.publicLeft]), [[se.s, START.toISOString(), ymd, "OPEN", 15]], "แถว");
    const ev = await mkEvent(ctxA, "S2c", { publish: true, types: [{ name: "จุ", priceSatang: 100, quota: 9 }] }); const s2 = (await sessOf(ev.id))[0].id;
    await pool.query(`UPDATE "TicketSession" SET capacity = 4 WHERE id = $1`, [s2]);
    eq(asArr(V(await sm("availability", sctx(), { productId: ev.id, from: ymd, to: ymd }), "cap"))[0]?.publicLeft, 4, "capacity");
    const cq = await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s2, ticketTypeId: null, channel: "COUNTER", quota: 2, sold: 0, held: 0 });
    eq([asArr(V(await sm("availability", sctx(), { productId: ev.id, from: ymd, to: ymd }), "ch"))[0]?.publicLeft, asArr(V(await sm("availability", sctx({ ch: "WEB" }), { productId: ev.id, from: ymd, to: ymd }), "ch web"))[0]?.publicLeft], [2, 4], "แถว (null,ctx.channel) (OC-7)");
    await pool.query(`DELETE FROM "TicketChannelQuota" WHERE id = $1`, [cq]);
    eq(asArr(V(await sm("availability", sctx({ now: addMin(START, 1) }), { productId: ev.id, from: ymd, to: ymd }), "cutoff"))[0]?.status, "CUTOFF", "CUTOFF");
    eq(asArr(V(await sm("availability", sctx(), { productId: ev.id, from: thaiDate(addMin(START, 2 * 1440)), to: thaiDate(addMin(START, 3 * 1440)) }), "นอกช่วง")).length, 0, "นอกช่วง");
    codeR(await sm("availability", sctx(), { productId: "ไม่มีจริง", from: ymd, to: ymd }), "NOT_FOUND", "ไม่พบ");
  });
  await st("S-3", "ช่องทาง (มติ 2.4 · M-8): PUBLIC อ่านอีเวนต์ DRAFT/archived ⇒ NOT_FOUND (availability · quote) · sellView null · PUBLIC อ่านอีเวนต์เผยแพร่ได้ · PUBLIC hold ⇒ FORBIDDEN (PUBLIC_NOT_ENABLED) · AGENT/SYSTEM hold ⇒ FORBIDDEN", async () => {
    const se = await needS(); const ymd = thaiDate(START); const pub = { actor: { kind: "PUBLIC", clientKey: "qc" }, ch: "WEB" };
    const d = await mkEvent(ctxA, "S3d", { types: [{ name: "ร่าง", priceSatang: 100, quota: 5 }] }); const ds = (await sessOf(d.id))[0].id;
    const a = await mkEvent(ctxA, "S3a", { publish: true, types: [{ name: "เก็บ", priceSatang: 100, quota: 5 }] }); const as = (await sessOf(a.id))[0].id; await svcFn("archiveEvent")(ctxA, a.id);
    for (const [ev, s, ty] of [[d.id, ds, d.types[0]], [a.id, as, a.types[0]]]) {
      codeR(await sm("availability", sctx(pub), { productId: ev, from: ymd, to: ymd }), "NOT_FOUND", "availability");
      codeR(await sm("quote", sctx(pub), { lines: [line(ev, s, [[ty, 1]])] }), "NOT_FOUND", "quote");
      eq(await facFn("sellView")(sctx(pub), ev, ymd, ymd), null, "sellView");
    }
    ok(V(await sm("availability", sctx(pub), { productId: se.id, from: ymd, to: ymd }), "PUBLIC availability เผยแพร่"), "PUBLIC อ่านได้");
    const L = [line(se.id, se.s, [[se.types[0], 1]])]; const qq = await quoteOf(sctx(pub), L); ok(qq.r.ok === true, `PUBLIC quote: ${fmt(qq.r)}`);
    const before = await countRows(tA);
    const ph = await sm("hold", sctx(pub), { quote: { lines: L }, quoteId: qq.quoteId, idempotencyKey: ikey() });
    codeR(ph, "FORBIDDEN", "PUBLIC hold"); ok(/PUBLIC_NOT_ENABLED/.test(fmt(ph)), `ไม่มี PUBLIC_NOT_ENABLED: ${fmt(ph)}`);
    codeR(await sm("hold", sctx({ actor: { kind: "AGENT", agentAccountId: "ag", agentUserId: "u" }, ch: "AGENT_PORTAL" }), { quote: { lines: L }, quoteId: qq.quoteId, idempotencyKey: ikey() }), "FORBIDDEN", "AGENT");
    codeR(await sm("hold", sctx({ actor: { kind: "SYSTEM", job: "qc" } }), { quote: { lines: L }, quoteId: qq.quoteId, idempotencyKey: ikey() }), "FORBIDDEN", "SYSTEM");
    eq(await countRows(tA), before, "เขียนฐาน");
  });
  await st("S-4", "quote ไม่เขียนฐาน · quoteId คงที่ · payable = 2×15000 + 1×5000 · holdMinutes 10 (K1) · taxKind VAT7 (K7 STANDARD) · cancelLadder [] · expiresAt", async () => {
    const se = await needS(); const before = await countRows(tA);
    const L = [line(se.id, se.s, [[se.types[0], 2], [se.types[1], 1]])];
    const a = await quoteOf(sctx(), L), b = await quoteOf(sctx(), L); const v = asRec(V(a.r, "quote")) ?? {};
    eq(await countRows(tA), before, "แถวเปลี่ยน");
    ok(a.quoteId && a.quoteId === b.quoteId, `quoteId: ${a.quoteId} / ${b.quoteId}`);
    eq([asRec(asRec(v.totals)?.payable)?.satang, v.holdMinutes], [35000, 10], "ยอด/holdMinutes");
    const items = asArr(asArr(v.lines)[0]?.items); ok(items.length > 0 && items.every((i) => i.taxKind === "VAT7"), `taxKind: ${fmt(items)}`);
    ok(typeof v.expiresAt === "string", "expiresAt"); eq(v.cancelLadder, [], "cancelLadder ของ NO_REFUND (มติ 2.6)");
  });
  await st("S-5", "quote ปฏิเสธ: ประเภทปิด/คนละอีเวนต์/extras (OQ-K8)/slot คนละอีเวนต์ ⇒ VALIDATION · currency USD ⇒ CURRENCY_NOT_ALLOWED", async () => {
    const se = await needS(); const o = await mkEvent(ctxA, "S5", { types: [{ name: "อื่น", priceSatang: 1, quota: 1 }] }); const os = (await sessOf(o.id))[0].id;
    codeR(await sm("quote", sctx(), { lines: [line(se.id, se.s, [[se.types[2], 1]])] }), "VALIDATION", "ประเภทปิด");
    codeR(await sm("quote", sctx(), { lines: [line(se.id, se.s, [[o.types[0], 1]])] }), "VALIDATION", "ประเภทคนละอีเวนต์");
    codeR(await sm("quote", sctx(), { lines: [line(se.id, se.s, [[se.types[0], 1]], { extras: [{ extraId: "fishfood", qty: 1 }] })] }), "VALIDATION", "extras");
    codeR(await sm("quote", sctx(), { lines: [line(se.id, os, [[se.types[0], 1]])] }), ["VALIDATION", "NOT_FOUND"], "slot คนละอีเวนต์");
    codeR(await sm("quote", sctx(), { lines: [line(se.id, se.s, [[se.types[0], 1]], { currency: "USD" })] }), "CURRENCY_NOT_ALLOWED", "USD");
  });
  let H1: { holdId: string; quoteId: string; key: string } | null = null;
  await st("S-6", "hold: Hold {holdIds[1], expiresAt = now+10 นาที} · TicketHold ACTIVE/PAYMENT qty 3 · capKeyHash/requestHash hex64 · idempotencyKey = st:<userId>:<key> · held รอบ 3 แถว 2/1 · sold 0 · สำเนา = sold+held (2/1)", async () => {
    const se = await needS(); const L = [line(se.id, se.s, [[se.types[0], 2], [se.types[1], 1]])];
    const x = await holdOf(sctx(), L); const v = asRec(V(x.h, "hold")) ?? {};
    eq([(v.holdIds as unknown[] | undefined)?.length, v.expiresAt], [1, addMin(TSb, 10).toISOString()], "Hold");
    const h = (await q<Rec>(`SELECT * FROM "TicketHold" WHERE id = $1`, [x.holdId]))[0]; ok(h, "ไม่มีแถว TicketHold");
    eq([h.status, h.purpose, h.qty, h.sessionId, h.channel, h.tenantId, h.unitId, (h.expiresAt as Date).toISOString()], ["ACTIVE", "PAYMENT", 3, se.s, "COUNTER", tA, uA, addMin(TSb, 10).toISOString()], "แถว hold");
    ok(/^[0-9a-f]{64}$/.test(String(h.capKeyHash)) && /^[0-9a-f]{64}$/.test(String(h.requestHash)) && h.idempotencyKey === `st:${ownerA}:${x.key}`, `แฮช/คีย์: ${fmt([h.capKeyHash, h.requestHash, h.idempotencyKey])}`);
    eq([(await sessOf(se.id))[0].held, (await star(se.s, se.types[0])).held, (await star(se.s, se.types[1])).held, (await sessOf(se.id))[0].sold, (await typeRow(se.types[0])).sold, (await typeRow(se.types[1])).sold], [3, 2, 1, 0, 2, 1], "ตัวนับ (สำเนา = sold + held)");
    eq(await invariant(se.id, se.types), [], "I-1");
    H1 = { holdId: x.holdId, quoteId: x.q.quoteId, key: x.key };
  });
  await st("S-7", "hold กันซ้ำ: คีย์เดิม+คำขอเดิม ⇒ holdIds เดิม ตัวนับไม่เพิ่ม · คีย์เดิม+คำขอต่าง ⇒ IDEMPOTENCY_CONFLICT · คีย์ผิดรูป ⇒ VALIDATION", async () => {
    const se = await needS(); ok(H1, "ต้องผ่าน S-6 ก่อน"); const h1 = H1 as { holdId: string; quoteId: string; key: string };
    const L = [line(se.id, se.s, [[se.types[0], 2], [se.types[1], 1]])];
    const r = await sm("hold", sctx(), { quote: { lines: L }, quoteId: h1.quoteId, idempotencyKey: h1.key });
    eq((asRec(V(r, "ซ้ำ"))?.holdIds as unknown[] | undefined)?.[0], h1.holdId, "holdIds เดิม"); eq((await sessOf(se.id))[0].held, 3, "held");
    const L2 = [line(se.id, se.s, [[se.types[0], 1]])]; const q2 = await quoteOf(sctx(), L2);
    codeR(await sm("hold", sctx(), { quote: { lines: L2 }, quoteId: q2.quoteId, idempotencyKey: h1.key }), "IDEMPOTENCY_CONFLICT", "แฮชต่าง");
    codeR(await sm("hold", sctx(), { quote: { lines: L2 }, quoteId: q2.quoteId, idempotencyKey: "ab" }), "VALIDATION", "คีย์สั้น");
  });
  await st("S-8", "PRICE_CHANGED: แก้ราคาหลัง quote ⇒ hold ด้วย quoteId เก่า ⇒ PRICE_CHANGED (+details) · ไม่เขียนฐาน", async () => {
    const ev = await mkEvent(ctxA, "S8", { publish: true, types: [{ name: "ราคา", priceSatang: 1000, quota: 5 }] }); await needS(); const s = (await sessOf(ev.id))[0].id;
    const L = [line(ev.id, s, [[ev.types[0], 1]])]; const qq = await quoteOf(sctx(), L);
    await svcFn("updateTicketType")(ctxA, ev.types[0], { priceSatang: 1200 });
    const r = await sm("hold", sctx(), { quote: { lines: L }, quoteId: qq.quoteId, idempotencyKey: ikey() });
    codeR(r, "PRICE_CHANGED", "ราคาเปลี่ยน"); ok(r.details !== undefined, "ไม่มี details");
    eq([(await sessOf(ev.id))[0].held, (await q(`SELECT 1 FROM "TicketHold" WHERE "sessionId" = $1`, [s])).length], [0, 0], "ไม่เขียน");
  });
  await st("S-9", "hold ปฏิเสธ: เกินโควตา ⇒ SOLD_OUT · แถว (type,COUNTER) ไม่พอ ⇒ INSUFFICIENT_ALLOTMENT · รอบ CANCELLED ⇒ SLOT_CLOSED · now ≥ startsAt ⇒ CUTOFF_PASSED · ตัวนับไม่ขยับ", async () => {
    await needS();
    const ev = await mkEvent(ctxA, "S9", { publish: true, types: [{ name: "จำกัด", priceSatang: 100, quota: 2 }] }); const s = (await sessOf(ev.id))[0].id;
    const hq = async (n: number, ctx = sctx()) => { const L = [line(ev.id, s, [[ev.types[0], n]])]; const qq = await quoteOf(ctx, L); return sm("hold", ctx, { quote: { lines: L }, quoteId: qq.quoteId, idempotencyKey: ikey() }); };
    codeR(await hq(3), "SOLD_OUT", "เกิน");
    const qid = await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s, ticketTypeId: ev.types[0], channel: "COUNTER", quota: 1, sold: 0, held: 0 });
    codeR(await hq(2), "INSUFFICIENT_ALLOTMENT", "ช่องทาง"); await pool.query(`DELETE FROM "TicketChannelQuota" WHERE id = $1`, [qid]);
    codeR(await hq(1, sctx({ now: addMin(START, 1) })), "CUTOFF_PASSED", "ปิดรับ");
    await pool.query(`UPDATE "TicketSession" SET status = 'CANCELLED' WHERE id = $1`, [s]);
    codeR(await hq(1), "SLOT_CLOSED", "รอบยกเลิก");
    eq([(await sessOf(ev.id))[0].held, (await star(s, ev.types[0])).held], [0, 0], "ตัวนับ");
  });
  let B1: { bookingId: string; code: string; token: string; holdId: string } | null = null;
  await st("S-10", "confirm (M-7 · OQ-K5): BookingRef TICKET PENDING · code TK-<YYMM พ.ศ.>-NNNN = orderNo = code · publicToken ดิบคืนครั้งเดียว (ฐาน NULL · hash sha256) · ตั๋ว 3 ใบ sessionId · hold ยัง ACTIVE ผูก orderId · held คงเดิม sold 0 · สำเนาไม่เปลี่ยน · pay PAY_NOW", async () => {
    const se = await needS(); ok(H1, "ต้องผ่าน S-6 ก่อน"); const h1 = H1 as { holdId: string; quoteId: string; key: string };
    const r = await confirmOf(sctx({ now: addMin(TSb, 3) }), h1.holdId, h1.quoteId);
    const b = asArr(V(r, "confirm"))[0] ?? {}; const yymm = beYYMM(thaiDate(START));
    ok(new RegExp(`^TK-${yymm}-\\d{4}$`).test(String(b.code)), `code ${b.code}`);
    eq([b.productKind, b.status, typeof b.publicToken === "string" && String(b.publicToken).length >= 16], ["TICKET", "PENDING", true], "BookingRef");
    const dues = asArr(b.dues); eq([dues.length, dues[0]?.seq, asRec(dues[0]?.amount)?.satang, dues[0]?.dueAt], [1, 1, 35000, (K12_A1 ? addMin(TSb, 10) : addMin(TSb, 13)).toISOString()], K12_A1 ? "dues (ORACLE-EDIT K1.2a1 เปลี่ยนตามเจตนา · OQ257: dueAt = hold.expiresAt)" : "dues (OC-12: dueAt = now ของ confirm + K1)");
    const o = (await q<Rec>(`SELECT * FROM "TicketOrder" WHERE id = $1`, [b.bookingId]))[0]; ok(o, "ไม่มีออเดอร์");
    eq([o.status, o.orderNo, o.code, o.publicToken, o.publicTokenHash, o.sessionId, o.holdId, o.totalSatang, o.tenantId, o.unitId], ["PENDING", b.code, b.code, null, sha256(String(b.publicToken)), se.s, h1.holdId, 35000, tA, uA], "ออเดอร์");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketAdmission" WHERE "orderId" = $1 AND "sessionId" = $2 AND status = 'VALID'`, [b.bookingId, se.s]))[0].n, 3, "ตั๋ว");
    const h = (await q<Rec>(`SELECT status, "orderId" FROM "TicketHold" WHERE id = $1`, [h1.holdId]))[0]; eq([h.status, h.orderId], ["ACTIVE", b.bookingId], "hold");
    eq([(await sessOf(se.id))[0].held, (await sessOf(se.id))[0].sold, (await typeRow(se.types[0])).sold], [3, 0, 2], "ตัวนับ (confirm ไม่เปลี่ยนสำเนา)");
    eq(await invariant(se.id, se.types), [], "I-1");
    B1 = { bookingId: String(b.bookingId), code: String(b.code), token: String(b.publicToken), holdId: h1.holdId };
  });
  await st("S-11", "confirm กันซ้ำ (คีย์เดิม ⇒ bookingId เดิม) · ใบถัดไปเลขต่อ +1 (SellCounter series TK) · hold หมดเวลา ⇒ HOLD_EXPIRED", async () => {
    const se = await needS(); ok(B1, "ต้องผ่าน S-10 ก่อน");
    const L = [line(se.id, se.s, [[se.types[1], 1]])]; const x = await holdOf(sctx(), L); const key = ikey();
    const c1 = await confirmOf(sctx(), x.holdId, x.q.quoteId, key), c2 = await confirmOf(sctx(), x.holdId, x.q.quoteId, key);
    const b1 = asArr(V(c1, "c1"))[0], b2 = asArr(V(c2, "c2"))[0]; eq(b2?.bookingId, b1?.bookingId, "ซ้ำ");
    eq(Number(String(b1?.code).slice(-4)), Number((B1 as { code: string }).code.slice(-4)) + 1, "เลขต่อ");
    ok((await q(`SELECT 1 FROM "SellCounter" WHERE "tenantId" = $1 AND series = 'TK'`, [tA])).length >= 1, "SellCounter series TK");
    const y = await holdOf(sctx(), L); codeR(await confirmOf(sctx({ now: addMin(TSb, 11) }), y.holdId, y.q.quoteId), "HOLD_EXPIRED", "หมดเวลา");
  });
  await st("S-12", "snapshot (F.2): policySnapshot v1 productKind TICKET refs.slotId · policy.ticket · SNAPSHOT_KEYS[\"ticket.order\"] = 7 คีย์ · แก้ K5 หลังจองไม่กระทบ snapshot · K5 LADDER ⇒ cancelLadder [] + TICKET_LADDER_NOT_SUPPORTED", async () => {
    await needS(); ok(B1, "ต้องผ่าน S-10 ก่อน"); const b1 = B1 as { bookingId: string };
    const snap0 = (await q<{ p: unknown }>(`SELECT "policySnapshot" AS p FROM "TicketOrder" WHERE id = $1`, [b1.bookingId]))[0]?.p; const s = asRec(snap0) ?? {};
    eq([s.v, s.productKind, asRec(s.refs)?.slotId, !!asRec(asRec(s.policy)?.ticket)], [1, "TICKET", SE?.s, true], "รูป snapshot");
    eq([...((asRec(SETI.mod?.SNAPSHOT_KEYS)?.["ticket.order"] as string[] | undefined) ?? [])].sort(), [...SNAP_KEYS].sort(), "SNAPSHOT_KEYS");
    const r = asRec(await S("setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: ownerA }, { tenantId: tA }, [{ key: K.K5, scope: "UNIT", scopeId: uA, value: "LADDER" }], { ackLegalWarn: true })) ?? {};
    ok(r.ok === true, `setSettings K5: ${fmt(r)}`);
    const snap1 = (await q<{ p: unknown }>(`SELECT "policySnapshot" AS p FROM "TicketOrder" WHERE id = $1`, [b1.bookingId]))[0]?.p;
    eq(JSON.stringify(snap1), JSON.stringify(snap0), "snapshot เปลี่ยน");
    const c = asRec(V(await sm("cancel", sctx(), { bookingId: b1.bookingId, mode: "QUOTE", reason: "ถาม", idempotencyKey: ikey() }), "cancel QUOTE")) ?? {};
    eq(asRec(c.computed)?.source, "SNAPSHOT", "source");
    const qv = asRec(V((await quoteOf(sctx(), [line(SE?.id ?? "", SE?.s ?? "", [[SE?.types[0] ?? "", 1]])])).r, "quote หลังตั้ง LADDER")) ?? {};
    eq([qv.cancelLadder, asArr(qv.warnings).some((w) => w.code === "TICKET_LADDER_NOT_SUPPORTED")], [[], true], "K5 LADDER ⇒ [] + warning (มติ 2.6)");
    const r2 = asRec(await S("setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: ownerA }, { tenantId: tA }, [{ key: K.K5, scope: "UNIT", scopeId: uA, value: "NO_REFUND" }], { ackLegalWarn: true })) ?? {};
    ok(r2.ok === true, `คืน K5: ${fmt(r2)}`);
  });
  await st("S-13", "K1.1 ไม่ปล่อย event ใหม่ (มติ 2.3): หลัง hold/confirm/cancel ไม่มีแถว OutboxEvent ชนิด ticket.* (นอกจาก ticket.order.paid เดิม) ของร้านทดสอบ · confirm ด้วย PAY_LATER ⇒ VALIDATION (มติ 2.12)", async () => {
    const se = await needS(); ok(B1, "ต้องผ่าน S-10 ก่อน");
    eq((await q<{ t: string }>(`SELECT type AS t FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]) AND type LIKE 'ticket.%' AND type <> 'ticket.order.paid'`, [[tA, tB]])).map((r) => r.t), [], "outbox ticket.*");
    const L = [line(se.id, se.s, [[se.types[1], 1]])]; const x = await holdOf(sctx(), L); ok(x.h.ok === true, fmt(x.h));
    const before = await countRows(tA);
    for (const method of ["PAY_LATER", "WALLET", "CREDIT"]) codeR(await sm("confirm", sctx(), { holdIds: [x.holdId], idempotencyKey: ikey(), quoteId: x.q.quoteId, booker: { name: "ทดสอบ" }, pay: { method } }), "VALIDATION", method);
    eq(await countRows(tA), before, "เขียนฐาน");
  });
  await st("S-14", "cancel QUOTE: PENDING ไม่มีเงิน ⇒ refund 0 source SNAPSHOT · ออเดอร์เดิม (createOrder · policySnapshot NULL) ⇒ ok แบบ _fallback ไม่ throw (m-9) · ไม่เขียนฐาน", async () => {
    const se = await needS();
    const L = [line(se.id, se.s, [[se.types[1], 1]])]; const x = await holdOf(sctx(), L); const b = asArr(V(await confirmOf(sctx(), x.holdId, x.q.quoteId), "confirm"))[0] ?? {};
    const before = await countRows(tA);
    const c = asRec(V(await sm("cancel", sctx(), { bookingId: b.bookingId, mode: "QUOTE", reason: "ถาม", idempotencyKey: ikey() }), "QUOTE")) ?? {};
    eq([asRec(c.computed)?.refundSatang, asRec(c.computed)?.ladderStep, asRec(c.computed)?.source], [0, null, "SNAPSHOT"], "ผล");
    const lo = await order(ctxA, se.id, [[se.types[0], 1]]); ok(coOk(lo), fmt(lo));
    const l = await sm("cancel", sctx(), { bookingId: lo.orderId, mode: "QUOTE", reason: "ถาม", idempotencyKey: ikey() }); ok(l.ok === true, `ออเดอร์เดิม: ${fmt(l)}`);
    const after = await countRows(tA); eq(after.split(",").slice(0, 2).map(Number), [Number(before.split(",")[0]), Number(before.split(",")[1]) + 1], "QUOTE เขียนฐาน");
  });
  await st("S-15", "cancel EXECUTE (OC-10): PENDING ⇒ CANCELLED · ตั๋ว VOID · hold RELEASED · held คืน · คีย์เดิมซ้ำ ok · PAID ⇒ REQUIRES_APPROVAL ไม่เขียน · ไม่พบ ⇒ NOT_FOUND · คีย์ผิดรูป ⇒ VALIDATION", async () => {
    const ev = await mkEvent(ctxA, "S15", { publish: true, types: [{ name: "ยกเลิก", priceSatang: 300, quota: 9 }] }); await needS(); const s = (await sessOf(ev.id))[0].id;
    const L = [line(ev.id, s, [[ev.types[0], 2]])]; const x = await holdOf(sctx(), L); const b = asArr(V(await confirmOf(sctx(), x.holdId, x.q.quoteId), "confirm"))[0] ?? {};
    const key = ikey(); ok((await sm("cancel", sctx(), { bookingId: b.bookingId, mode: "EXECUTE", reason: "ลูกค้าขอ", idempotencyKey: key })).ok === true, "EXECUTE");
    ok((await sm("cancel", sctx(), { bookingId: b.bookingId, mode: "EXECUTE", reason: "ลูกค้าขอ", idempotencyKey: key })).ok === true, "ซ้ำ");
    const o = (await q<Rec>(`SELECT status, "cancelledAt" FROM "TicketOrder" WHERE id = $1`, [b.bookingId]))[0];
    eq([o.status, o.cancelledAt !== null, (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketAdmission" WHERE "orderId" = $1 AND status <> 'VOID'`, [b.bookingId]))[0].n,
      (await q<{ s: string }>(`SELECT status AS s FROM "TicketHold" WHERE id = $1`, [x.holdId]))[0].s, (await sessOf(ev.id))[0].held, (await star(s, ev.types[0])).held, (await typeRow(ev.types[0])).sold], ["CANCELLED", true, 0, "RELEASED", 0, 0, 0], "หลังยกเลิก (สำเนา −n)");
    const y = await holdOf(sctx(), L); const b2 = asArr(V(await confirmOf(sctx(), y.holdId, y.q.quoteId), "confirm2"))[0] ?? {};
    await pool.query(`UPDATE "TicketOrder" SET status = 'PAID', "paidAt" = now() WHERE id = $1`, [b2.bookingId]);
    codeR(await sm("cancel", sctx(), { bookingId: b2.bookingId, mode: "EXECUTE", reason: "ขอคืน", idempotencyKey: ikey() }), "REQUIRES_APPROVAL", "PAID");
    eq((await q<{ s: string }>(`SELECT status AS s FROM "TicketOrder" WHERE id = $1`, [b2.bookingId]))[0].s, "PAID", "PAID ไม่ถูกเขียน");
    codeR(await sm("cancel", sctx(), { bookingId: "ไม่มีจริง", mode: "EXECUTE", reason: "x", idempotencyKey: ikey() }), "NOT_FOUND", "ไม่พบ");
    codeR(await sm("cancel", sctx(), { bookingId: b2.bookingId, mode: "EXECUTE", reason: "x", idempotencyKey: "a b" }), "VALIDATION", "คีย์");
  });
  await st("S-16", "capacityRowsOf: 1a TicketSession (id รอบ) + 1b TicketChannelQuota (แถว (type,\"*\") ของทุกประเภทในบรรทัด) · ไม่เขียนฐาน", async () => {
    const se = await needS(); const before = await countRows(tA);
    const rows = asArr(await (sellable().capacityRowsOf as AnyFn).call(sellable(), sctx(), line(se.id, se.s, [[se.types[0], 1], [se.types[1], 1]])));
    ok(rows.some((r) => r.layer === "1a" && r.table === "TicketSession" && r.id === se.s), `1a: ${fmt(rows)}`);
    const want = [(await star(se.s, se.types[0])).id, (await star(se.s, se.types[1])).id];
    ok(want.every((id) => rows.some((r) => r.layer === "1b" && r.table === "TicketChannelQuota" && r.id === id)), `1b: ${fmt(rows)}`);
    eq(await countRows(tA), before, "เขียนฐาน");
  });
  await st("S-17", "reserveInTx (มติ 2.7 · แถวทั้งบรรทัดต่อครั้ง + pax): HOLD 2 ⇒ Reservation {TICKET, slotId, 2, 0, []} · held +2 ทั้ง 1a/1b · สำเนา +2 · RELEASE/CONVERT = ล็อกอย่างเดียว (ตัวนับไม่ขยับ) · ไม่มี pax ⇒ VALIDATION · qtyAllot/MOVE ⇒ FORBIDDEN · เกิน ⇒ SOLD_OUT ไม่ขยับ", async () => {
    await needS();
    const ev = await mkEvent(ctxA, "S17", { publish: true, types: [{ name: "สำรอง", priceSatang: 100, quota: 3 }] }); const s = (await sessOf(ev.id))[0].id; const qr = (await star(s, ev.types[0])).id;
    const rows = asArr(await (sellable().capacityRowsOf as AnyFn).call(sellable(), sctx(), line(ev.id, s, [[ev.types[0], 2]])));
    const pax = [{ paxTypeId: ev.types[0], qty: 2 }];
    const run = (intent: Rec) => inTx(tA, uA, async (tx) => (sellable().reserveInTx as AnyFn).call(sellable(), tx, sctx(), rows, intent));
    const cnt = async () => [(await sessOf(ev.id))[0].held, (await q<{ h: number }>(`SELECT held AS h FROM "TicketChannelQuota" WHERE id = $1`, [qr]))[0].h, (await sessOf(ev.id))[0].sold, (await typeRow(ev.types[0])).sold];
    const r1 = await run({ op: "HOLD", qtyPublic: 2, qtyAllot: 0, pax });
    eq(r1.value, { kind: "TICKET", slotId: s, qtyPublic: 2, qtyAllot: 0, unitIds: [] }, `HOLD (${fmt(r1)})`);
    eq(await cnt(), [2, 2, 0, 2], "หลัง HOLD");
    ok((await run({ op: "RELEASE", qtyPublic: 2, qtyAllot: 0, pax })).ok === true, "RELEASE"); eq(await cnt(), [2, 2, 0, 2], "RELEASE = ล็อกอย่างเดียว");
    ok((await run({ op: "CONVERT", qtyPublic: 2, qtyAllot: 0, pax })).ok === true, "CONVERT"); eq(await cnt(), [2, 2, 0, 2], "CONVERT = ล็อกอย่างเดียว");
    codeR(await run({ op: "HOLD", qtyPublic: 1, qtyAllot: 0 }), "VALIDATION", "ไม่มี pax");
    codeR(await run({ op: "HOLD", qtyPublic: 1, qtyAllot: 1, allotmentId: "a", pax: [{ paxTypeId: ev.types[0], qty: 1 }] }), "FORBIDDEN", "qtyAllot");
    codeR(await run({ op: "MOVE", qtyPublic: 1, qtyAllot: 0, pax: [{ paxTypeId: ev.types[0], qty: 1 }] }), "FORBIDDEN", "MOVE");
    codeR(await run({ op: "HOLD", qtyPublic: 2, qtyAllot: 0, pax }), "SOLD_OUT", "เกิน");
    eq(await cnt(), [2, 2, 0, 2], "ล้มแล้วไม่ขยับ");
  });
  await st("S-18", "finalizeInTx (ตะกร้าชนิดเดียว): reserveInTx HOLD + finalizeInTx([Reservation], HoldRequest+basketId) ⇒ {holds.holdIds 1, ledger []} · TicketHold ACTIVE qty 1 basketId", async () => {
    await needS();
    const ev = await mkEvent(ctxA, "S18", { publish: true, types: [{ name: "ตะกร้า", priceSatang: 100, quota: 3 }] }); const s = (await sessOf(ev.id))[0].id;
    const L = line(ev.id, s, [[ev.types[0], 1]]); const qq = await quoteOf(sctx(), [L]); const rows = asArr(await (sellable().capacityRowsOf as AnyFn).call(sellable(), sctx(), L));
    const basketId = rid("bk");
    const r = await inTx(tA, uA, async (tx) => {
      const x = asRec(await (sellable().reserveInTx as AnyFn).call(sellable(), tx, sctx(), rows, { op: "HOLD", qtyPublic: 1, qtyAllot: 0, pax: [{ paxTypeId: ev.types[0], qty: 1 }] })) ?? {};
      if (x.ok !== true) return x;
      return (sellable().finalizeInTx as AnyFn).call(sellable(), tx, sctx(), [x.value], { quote: { lines: [L] }, quoteId: qq.quoteId, idempotencyKey: ikey(), basketId });
    });
    const v = asRec(V(r, "finalizeInTx")) ?? {}; eq([((asRec(v.holds)?.holdIds as unknown[] | undefined) ?? []).length, v.ledger], [1, []], "ผล");
    const h = (await q<Rec>(`SELECT status, qty, "basketId" FROM "TicketHold" WHERE "sessionId" = $1`, [s])); eq(h.map((x) => [x.status, x.qty, x.basketId]), [["ACTIVE", 1, basketId]], "แถว hold");
    eq(await invariant(ev.id, ev.types), [], "I-1");
  });
  await st("S-19", "expireHolds(client, now) (OC-11 · มติ 2.7): คืน {expired, sessions, cancelledOrders, converted, failed[]} · hold+ออเดอร์ PENDING หมดเวลา ⇒ EXPIRED · CANCELLED+cancelledAt · ตั๋ว VOID · held/สำเนาคืน · hold ยังไม่หมดไม่แตะ · รันซ้ำ expired 0 ไม่เปลี่ยน", async () => {
    await needS(); const ex = facFn("expireHolds");
    const ev = await mkEvent(ctxA, "S19", { publish: true, types: [{ name: "หมดเวลา", priceSatang: 100, quota: 9 }] }); const s = (await sessOf(ev.id))[0].id;
    const base = new Date(TSb.getTime() + 3 * 3600_000);
    const L = [line(ev.id, s, [[ev.types[0], 2]])];
    const a = await holdOf(sctx({ now: base }), L); const b = asArr(V(await confirmOf(sctx({ now: addMin(base, 2) }), a.holdId, a.q.quoteId), "confirm"))[0] ?? {};
    const later = await holdOf(sctx({ now: addMin(base, 30) }), [line(ev.id, s, [[ev.types[0], 1]])]);
    eq([(await sessOf(ev.id))[0].held, (await typeRow(ev.types[0])).sold], [3, 3], "ก่อนกวาด");
    const res = asRec(await ex(prisma, addMin(base, 11))) ?? {};
    eq(Object.keys(res).sort(), ["cancelledOrders", "converted", "expired", "failed", "sessions"], "คีย์ผล");
    ok(Number(res.expired) >= 1 && Number(res.cancelledOrders) >= 1 && isDeepStrictEqual(res.failed, []), `ผล: ${fmt(res)}`);
    const o = (await q<Rec>(`SELECT status, "cancelledAt" FROM "TicketOrder" WHERE id = $1`, [b.bookingId]))[0];
    eq([(await q<{ s: string }>(`SELECT status AS s FROM "TicketHold" WHERE id = $1`, [a.holdId]))[0].s, o.status, o.cancelledAt !== null,
      (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketAdmission" WHERE "orderId" = $1 AND status <> 'VOID'`, [b.bookingId]))[0].n,
      (await q<{ s: string }>(`SELECT status AS s FROM "TicketHold" WHERE id = $1`, [later.holdId]))[0].s, (await sessOf(ev.id))[0].held, (await star(s, ev.types[0])).held, (await typeRow(ev.types[0])).sold], ["EXPIRED", "CANCELLED", true, 0, "ACTIVE", 1, 1, 1], "หลังกวาด");
    eq(await invariant(ev.id, ev.types), [], "I-1");
    const snapA = await countRows(tA); const res2 = asRec(await ex(prisma, addMin(base, 11))) ?? {}; eq([await countRows(tA), res2.expired], [snapA, 0], "รันซ้ำ");
  });
  await st("S-20", "sellView / sessionCounters (SN-4 · มติ 2.7): คีย์ตามสัญญา · ประเภท active เรียง sortOrder · left[type] = max(0, quota−sold−held) ของแถว · publicLeft = Σ left · ร้านอื่น ⇒ null · ตัวนับ = ฐาน", async () => {
    const se = await needS(); const ymd = thaiDate(START);
    const v = asRec(await facFn("sellView")(sctx(), se.id, ymd, ymd)) ?? {};
    eq(Object.keys(asRec(v.event) ?? {}).sort(), ["cover", "id", "name", "nameEn", "venue"], "event keys");
    eq(asArr(v.types).map((t) => t.id), [se.types[0], se.types[1]], "types");
    eq(Object.keys(asArr(v.types)[0] ?? {}).sort(), ["description", "id", "name", "nameEn", "priceSatang"], "type keys");
    const ses = asArr(v.sessions); eq([ses.length, ses[0]?.slotId, Object.keys(ses[0] ?? {}).sort()], [1, se.s, ["left", "localDate", "publicLeft", "slotId", "startsAt", "status"]], "sessions");
    const want: Record<string, number> = {}; let tot = 0;
    for (const t of se.types.slice(0, 2)) { const r = await star(se.s, t); want[t] = Math.max(0, r.quota - r.sold - r.held); tot += want[t]; }
    eq([ses[0].left, ses[0].publicLeft], [want, tot], "left/publicLeft");
    const sc = asArr(await facFn("sessionCounters")({ tenantId: tA, unitId: uA }, se.id));
    eq([sc.length, sc[0]?.sessionId, Object.keys(sc[0] ?? {}).sort()], [1, se.s, ["capacity", "held", "localDate", "quotas", "reserved", "sessionId", "sold", "startsAt", "status"]], "sessionCounters");
    const db = (await sessOf(se.id))[0]; eq([sc[0].sold, sc[0].held], [db.sold, db.held], "ตัวเลข = ฐาน");
    eq(Object.keys(asArr(sc[0].quotas)[0] ?? {}).sort(), ["channel", "held", "id", "quota", "sold", "ticketTypeId"], "quota keys");
    eq(await facFn("sellView")(sctx({ tenant: tB, unit: uB, actor: { kind: "STAFF", userId: ownerB || "x" } }), se.id, ymd, ymd), null, "ร้านอื่นต้องได้ null");
  });
  await st("S-22", "OC-5 (เปลี่ยน): ถือ 2 (sellable) + ขาย 1 (createOrder) บน quota 5 ⇒ eventSummary sold 3 remaining 2 · listPublicEvents remaining 2 · สำเนา 3 · createOrder 3 ⇒ เต็ม (held กันที่)", async () => {
    await needS();
    const ev = await mkEvent(ctxA, "S22", { publish: true, types: [{ name: "แสดงถือ", priceSatang: 100, quota: 5 }] }); const s = (await sessOf(ev.id))[0].id;
    ok((await holdOf(sctx(), [line(ev.id, s, [[ev.types[0], 2]])])).h.ok === true, "hold");
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 1]])), "createOrder 1");
    const sum = asRec(await svcFn("eventSummary")(tA, uA, ev.id)) ?? {}; eq([sum.quota, sum.sold, sum.remaining], [5, 3, 2], "eventSummary");
    eq(asArr(asArr(await svcFn("listPublicEvents")(tA, uA)).find((e) => e.id === ev.id)?.types)[0]?.remaining, 2, "listPublicEvents");
    eq((await typeRow(ev.types[0])).sold, 3, "สำเนา");
    eq(await order(ctxA, ev.id, [[ev.types[0], 3]]), { ok: false, reason: SOLD_OUT_TXT("แสดงถือ") }, "createOrder 3");
    eq(await invariant(ev.id, ev.types), [], "I-1");
  });
  await st("S-21", "minute-jobs.ts ลงงาน ticket.expireHolds (ทุก 1 นาที) เรียก expireHolds(<client>, now) · jobs.ts ไม่ import prisma ดิบ (m-2)", () => {
    const m = stripComments(read("src/lib/platform/minute-jobs.ts"));
    const blk = /registerMinuteJob\(\{\s*name:\s*"ticket\.expireHolds"[\s\S]*?\}\);/.exec(m)?.[0] ?? "";
    if (!blk) nb("ยังไม่มีงาน ticket.expireHolds");
    ok(/everyMinutes:\s*1\b/.test(blk) && /expireHolds\(\s*[\w.]+\s*,\s*now\b/.test(blk), `บล็อก: ${blk.slice(0, 200)}`);
    const j = read("src/lib/modules/ticket/jobs.ts"); if (!j) nb("ยังไม่มี jobs.ts");
    ok(!/import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s+["']@\/lib\/core\/db["']/.test(j), "jobs.ts import prisma ดิบ");
  });
  groupLine("S");

  // ═══════════════ X. พร้อมกัน (การเชื่อมต่อจริง + ตัวขวาง) ═══════════════
  console.log("\n── X: แข่งกัน · ลำดับล็อก 1a → 1b → 1b′ ──");
  const TX = T0;
  const xctx = (now = TX) => sctx({ now });
  const needX = async () => { await needC(); };
  await st("X-1", "X1: createOrder 25 + hold 25 พร้อมกันบนโควตาเหลือ 1 (ตัวขวางที่รอบ · พิสูจน์ผู้รอ) ⇒ สำเร็จ 1 · แถว sold+held = quota · สำเนา = sold+held · ไม่มี 40P01", async () => {
    await needX(); sellable();
    const ev = await mkEvent(ctxA, "X1", { publish: true, types: [{ name: "แข่ง", priceSatang: 100, quota: 30 }] }); const s = (await sessOf(ev.id))[0].id;
    ok(coOk(await order(ctxA, ev.id, [[ev.types[0], 29]])), "ขายตั้งต้น 29");
    const L = [line(ev.id, s, [[ev.types[0], 1]])]; const qq = await quoteOf(xctx(), L); ok(qq.quoteId, `quote: ${fmt(qq.r)}`);
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [s]);
    let w = { max: 0, direct: 0 }; let rs: Rec[] = [];
    try {
      const ps = [...Array.from({ length: 25 }, () => order(ctxA, ev.id, [[ev.types[0], 1]])), ...Array.from({ length: 25 }, () => sm("hold", xctx(), { quote: { lines: L }, quoteId: qq.quoteId, idempotencyKey: ikey() }))];
      w = await waitWaiters(b.pid, 8, 1500); await b.release(); // ปล่อยภายใน 1.5 วิ (ทางเดิมใช้ maxWait ค่าเริ่ม 2 วิของ Prisma · pool ~10)
      rs = await withTimer(Promise.all(ps), 180_000, "X-1");
    } finally { await b.release(); }
    console.log(`     ℹ️ X-1 ผู้รอสูงสุด ${w.max}`);
    ok(w.direct >= 1 && w.max >= 5, `ผู้รอล็อกรอบไม่พอ (ต้อง ≥ 5 · r2): ${fmt(w)}`);
    eq(rs.filter(isDeadlock).length, 0, "40P01");
    const okN = rs.filter((r) => r.ok === true).length, rej = rs.filter((r) => isSoldOutTxt(r) || (r.ok === false && ["SOLD_OUT", "INSUFFICIENT_ALLOTMENT"].includes(String(r.code)))).length;
    eq([okN, rej], [1, 49], `ผล (อื่น: ${fmt(rs.find((r) => r.ok !== true && !isSoldOutTxt(r) && r.ok !== false))})`);
    const r = await star(s, ev.types[0]); eq([r.sold + r.held, (await typeRow(ev.types[0])).sold, r.sold], [30, 30, await realSold(ev.types[0], s)], "ตัวนับ (สำเนา = sold + held)");
    eq(await invariant(ev.id, ev.types), [], "I-1");
  });
  await st("X-2", "X2: createOrder ∥ cancelOrder บนอีเวนต์เดียว 50 คู่ (2 ชุด · ตัวขวางที่รอบ) ⇒ ตัวนับ = ตั๋วจริง · สำเนาตรง · ไม่มี deadlock/throw", async () => {
    await needX();
    const ev = await mkEvent(ctxA, "X2", { types: [{ name: "สลับ", priceSatang: 100, quota: 1000 }] }); const s = (await sessOf(ev.id))[0].id;
    for (let round = 0; round < 2; round++) {
      const pre: string[] = [];
      for (let i = 0; i < 25; i++) { const r = await order(ctxA, ev.id, [[ev.types[0], 2]]); ok(coOk(r), fmt(r)); pre.push(String(r.orderId)); }
      const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [s]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
      try {
        const ps = [...pre.map((id) => call("cancelOrder", ctxA, id)), ...Array.from({ length: 25 }, () => order(ctxA, ev.id, [[ev.types[0], 2]]))];
        w = await waitWaiters(b.pid, 8, 1500); await b.release(); rs = await withTimer(Promise.all(ps), 180_000, "X-2");
      } finally { await b.release(); }
      console.log(`     ℹ️ X-2 รอบ ${round} ผู้รอสูงสุด ${w.max}`);
      ok(w.direct >= 1 && w.max >= 5, `รอบ ${round}: ผู้รอไม่พอ (ต้อง ≥ 5 · r2) ${fmt(w)}`);
      eq(rs.filter((r) => r.ok === "THROW" || isDeadlock(r) || r.ok === false).map((r) => fmt(r)).slice(0, 3), [], `รอบ ${round} ล้ม`);
      eq(await invariant(ev.id, ev.types), [], `รอบ ${round} ค่าคงที่`);
    }
  });
  await st("X-3", "X3 (OC-16 ไม่พึ่ง FIFO): ตัวขวางถือ TicketType ⇒ updateTicketType{quota 10→5} รอโดยถือรอบ (1a) แล้ว (probe) ⇒ คำขอซื้อ 10 ใบรอหลัง update ⇒ ขายได้ 5 พอดี · quota ใหม่ทั้งสองที่ · ไม่ deadlock", async () => {
    await needX();
    const ev = await mkEvent(ctxA, "X3", { types: [{ name: "แก้โควตา", priceSatang: 100, quota: 10 }] }); const s = (await sessOf(ev.id))[0].id;
    const b = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [ev.types[0]]); let rs: Rec[] = []; let u: Rec = {}; let w1 = { max: 0, direct: 0 }; let p1 = ""; let w2 = { max: 0, direct: 0 };
    try {
      const pu = call("updateTicketType", ctxA, ev.types[0], { quota: 5 });
      w1 = await waitWaiters(b.pid, 1, 8000); p1 = await probe("TicketSession", s);
      const ps = Array.from({ length: 10 }, () => order(ctxA, ev.id, [[ev.types[0], 1]]));
      w2 = await waitWaiters(b.pid, 4, 8000); await b.release();
      [u, rs] = await withTimer(Promise.all([pu, Promise.all(ps)]), 120_000, "X-3");
    } finally { await b.release(); }
    ok(w1.direct >= 1, "updateTicketType ไม่รอ TicketType (1b′)"); eq(p1, "LOCKED", "updateTicketType ต้องถือรอบ (1a) ก่อน 1b′"); ok(w2.max >= 4, `คำขอซื้อไม่รอ: ${fmt(w2)}`);
    ok(u.ok !== "THROW", `update: ${fmt(u)}`); eq(rs.filter(isDeadlock).length, 0, "deadlock");
    eq([rs.filter(coOk).length, rs.filter(isSoldOutTxt).length, (await star(s, ev.types[0])).quota, (await star(s, ev.types[0])).sold, (await typeRow(ev.types[0])).quota, (await typeRow(ev.types[0])).sold], [5, 5, 5, 5, 5, 5], "ผล");
  });
  await st("X-4", "X4: hold ∥ expireHolds ∥ confirm บนรอบเดียว (hold หมดกลางทาง) ⇒ confirm สำเร็จหรือ HOLD_EXPIRED อย่างใดอย่างหนึ่ง · held กลับ 0 · ออเดอร์ที่หมดเวลา CANCELLED + ตั๋ว VOID · ไม่มี ACTIVE ค้าง", async () => {
    await needX(); sellable(); const ex = facFn("expireHolds");
    const ev = await mkEvent(ctxA, "X4", { publish: true, types: [{ name: "หมดกลางทาง", priceSatang: 100, quota: 50 }] }); const s = (await sessOf(ev.id))[0].id;
    const L = [line(ev.id, s, [[ev.types[0], 1]])];
    const hs = await Promise.all(Array.from({ length: 10 }, () => holdOf(xctx(), L)));
    ok(hs.every((h) => h.h.ok === true), `hold: ${fmt(hs.find((h) => h.h.ok !== true)?.h)}`);
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [s]); let rs: Rec[] = [];
    try {
      const ps: Promise<unknown>[] = [...hs.map((h, i) => confirmOf(xctx(addMin(TX, i % 2 ? 9 : 12)), h.holdId, h.q.quoteId)), Promise.resolve(ex(prisma, addMin(TX, 11))).then(() => ({ ok: "JOB" }), (e) => ({ ok: "THROW", e: errMsg(e) })),
        ...Array.from({ length: 5 }, () => holdOf(xctx(addMin(TX, 10)), L).then((x) => x.h))];
      const w = await waitWaiters(b.pid, 8, 12000); await b.release(); console.log(`     ℹ️ X-4 ผู้รอสูงสุด ${w.max}`); ok(w.direct >= 1 && w.max >= 6, `ผู้รอไม่พอ (ต้อง ≥ 6 · r2): ${fmt(w)}`);
      rs = (await withTimer(Promise.all(ps), 120_000, "X-4")) as Rec[];
    } finally { await b.release(); }
    eq(rs.filter((r) => r.ok === "THROW" || isDeadlock(r)).map((r) => fmt(r)), [], "throw");
    eq(rs.slice(0, 10).filter((r) => !(r.ok === true || (r.ok === false && r.code === "HOLD_EXPIRED"))).map((r) => fmt(r)), [], "confirm ต้องสำเร็จหรือ HOLD_EXPIRED");
    eq(rs.slice(0, 10).filter((r, i) => i % 2 === 0 && r.ok === true).length, 0, "confirm หลังหมดเวลา (now+12) สำเร็จ");
    await ex(prisma, addMin(TX, 25));
    const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketHold" WHERE "sessionId" = $1 AND status = 'ACTIVE'`, [s]);
    const bad = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketOrder" o WHERE o."sessionId" = $1 AND (o.status <> 'CANCELLED' OR EXISTS (SELECT 1 FROM "TicketAdmission" a WHERE a."orderId" = o.id AND a.status <> 'VOID'))`, [s]);
    eq([left[0].n, bad[0].n, (await sessOf(ev.id))[0].held, (await star(s, ev.types[0])).held, (await sessOf(ev.id))[0].sold, (await typeRow(ev.types[0])).sold], [0, 0, 0, 0, 0, 0], "หลังกวาด");
  });
  await st("X-5", "ลำดับล็อก createOrder (M-1): ตัวขวางถือ TicketType (1b′) ⇒ ขณะรอ รอบ (1a) และแถวโควตา (1b) ถูกถือแล้ว · ตัวขวางถือแถวโควตา ⇒ รอบถูกถือ · TicketType ยังว่าง", async () => {
    await needX();
    const ev = await mkEvent(ctxA, "X5", { types: [{ name: "ลำดับ", priceSatang: 100, quota: 9 }] }); const s = (await sessOf(ev.id))[0].id; const qr = (await star(s, ev.types[0])).id;
    const b1 = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [ev.types[0]]); let p1: string[] = []; let r1: Promise<Rec> | null = null;
    try { r1 = order(ctxA, ev.id, [[ev.types[0], 1]]); const w = await waitWaiters(b1.pid, 1, 8000); ok(w.direct >= 1, "createOrder ไม่รอ TicketType (ไม่เขียนสำเนา?)"); p1 = [await probe("TicketSession", s), await probe("TicketChannelQuota", qr)]; }
    finally { await b1.release(); }
    ok(coOk(await (r1 as Promise<Rec>)), "createOrder หลังปล่อย");
    eq(p1, ["LOCKED", "LOCKED"], "ขณะรอ 1b′: 1a/1b");
    const b2 = await blocker(`SELECT 1 FROM "TicketChannelQuota" WHERE id = $1 FOR UPDATE`, [qr]); let p2: string[] = []; let r2: Promise<Rec> | null = null;
    try { r2 = order(ctxA, ev.id, [[ev.types[0], 1]]); const w = await waitWaiters(b2.pid, 1, 8000); ok(w.direct >= 1, "createOrder ไม่รอแถวโควตา"); p2 = [await probe("TicketSession", s), await probe("TicketType", ev.types[0])]; }
    finally { await b2.release(); }
    ok(coOk(await (r2 as Promise<Rec>)), "createOrder 2");
    eq(p2, ["LOCKED", "FREE"], "ขณะรอ 1b: 1a ถือ · 1b′ ว่าง");
  });
  await st("X-6", "ลำดับล็อก cancelOrder (M-1): ตัวขวางถือแถว TicketOrder (2b) ⇒ ขณะรอ รอบ/แถวโควตา/TicketType ถูกถือแล้ว (1a→1b→1b′ ก่อน claim)", async () => {
    await needX();
    const ev = await mkEvent(ctxA, "X6", { types: [{ name: "ลำดับยกเลิก", priceSatang: 100, quota: 9 }] }); const s = (await sessOf(ev.id))[0].id; const qr = (await star(s, ev.types[0])).id;
    const o = await order(ctxA, ev.id, [[ev.types[0], 2]]);
    const b = await blocker(`SELECT 1 FROM "TicketOrder" WHERE id = $1 FOR UPDATE`, [o.orderId]); let p: string[] = []; let r: Promise<Rec> | null = null;
    try { r = call("cancelOrder", ctxA, o.orderId); const w = await waitWaiters(b.pid, 1, 8000); ok(w.direct >= 1, "cancelOrder ไม่รอแถวออเดอร์"); p = [await probe("TicketSession", s), await probe("TicketChannelQuota", qr), await probe("TicketType", ev.types[0])]; }
    finally { await b.release(); }
    ok((await (r as Promise<Rec>)).ok !== "THROW", "cancelOrder หลังปล่อย");
    eq(p, ["LOCKED", "LOCKED", "LOCKED"], "ขณะรอ 2b");
    eq(await invariant(ev.id, ev.types), [], "ค่าคงที่");
  });
  await st("X-7", "ลำดับล็อก updateTicketType{quota} + expireHolds + confirm: ตัวขวางชั้นหลัง ⇒ รอบ (1a) ถูกถือก่อนเสมอ", async () => {
    await needX(); sellable(); const ex = facFn("expireHolds");
    const ev = await mkEvent(ctxA, "X7", { publish: true, types: [{ name: "ลำดับอื่น", priceSatang: 100, quota: 9 }] }); const s = (await sessOf(ev.id))[0].id;
    const got: string[] = [];
    const b1 = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [ev.types[0]]); let u: Promise<Rec> | null = null;
    try { u = call("updateTicketType", ctxA, ev.types[0], { quota: 8 }); const w = await waitWaiters(b1.pid, 1, 8000); ok(w.direct >= 1, "updateTicketType ไม่รอ TicketType"); got.push(await probe("TicketSession", s)); } finally { await b1.release(); }
    await u;
    const L = [line(ev.id, s, [[ev.types[0], 1]])]; const h = await holdOf(xctx(addMin(TX, 60)), L); ok(h.h.ok === true, fmt(h.h));
    const b2 = await blocker(`SELECT 1 FROM "TicketHold" WHERE id = $1 FOR UPDATE`, [h.holdId]); let c: Promise<Rec> | null = null;
    try { c = confirmOf(xctx(addMin(TX, 62)), h.holdId, h.q.quoteId); const w = await waitWaiters(b2.pid, 1, 8000); ok(w.direct >= 1, "confirm ไม่รอ hold"); got.push(await probe("TicketSession", s)); } finally { await b2.release(); }
    await c;
    const h2 = await holdOf(xctx(addMin(TX, 60)), L);
    const b3 = await blocker(`SELECT 1 FROM "TicketHold" WHERE id = $1 FOR UPDATE`, [h2.holdId]); let e: Promise<unknown> | null = null;
    try { e = Promise.resolve(ex(prisma, addMin(TX, 75))).catch((x) => x); const w = await waitWaiters(b3.pid, 1, 8000); ok(w.direct >= 1, "expireHolds ไม่รอ hold"); got.push(await probe("TicketSession", s)); } finally { await b3.release(); }
    await e;
    eq(got, ["LOCKED", "LOCKED", "LOCKED"], "1a ถูกถือก่อน (update · confirm · expire)");
  });
  groupLine("X");

  // ═══════════════ BL. BLOCKER มติ 2.8–2.10 (เส้นเดิมบนออเดอร์ที่ถือที่ไว้ · markPaid ∥ expireHolds · สำเนา) ═══════════════
  console.log("\n── BL: cancelOrder บนออเดอร์ที่มี hold ACTIVE · markPaid ∥ expireHolds ──");
  const TBL = new Date(T0.getTime() + DAY);
  const bctx = (base: Date, m = 0) => sctx({ now: addMin(base, m) });
  const mkHeld = async (name: string, base: Date, quota = 6, n = 2) => {
    const ev = await mkEvent(ctxA, name, { publish: true, types: [{ name, priceSatang: 500, quota }] }); const s = (await sessOf(ev.id))[0].id;
    const x = await holdOf(bctx(base), [line(ev.id, s, [[ev.types[0], n]])]); ok(x.h.ok === true, `hold: ${fmt(x.h)}`);
    const b = asArr(V(await confirmOf(bctx(base, 1), x.holdId, x.q.quoteId), "confirm"))[0] ?? {};
    return { ev, s, holdId: x.holdId, orderId: String(b.bookingId) };
  };
  const holdSt = async (id: string) => (await q<{ s: string }>(`SELECT status AS s FROM "TicketHold" WHERE id = $1`, [id]))[0]?.s;
  const ordSt = async (id: string) => (await q<{ s: string }>(`SELECT status AS s FROM "TicketOrder" WHERE id = $1`, [id]))[0]?.s;
  const liveAdm = async (id: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketAdmission" WHERE "orderId" = $1 AND status <> 'VOID'`, [id]))[0].n;
  const ctr = async (x: { ev: { id: string; types: string[] }; s: string }) => { const r = await star(x.s, x.ev.types[0]); const ss = (await sessOf(x.ev.id))[0]; return [ss.sold, ss.held, r.sold, r.held, (await typeRow(x.ev.types[0])).sold]; };
  await st("BL-1", "BLOCKER-1: cancelOrder (เส้นเดิม) บนออเดอร์ PENDING ที่ hold ACTIVE ⇒ hold RELEASED · held −2 · sold ไม่เปลี่ยน · สำเนา −2 · ออเดอร์ CANCELLED ตั๋ว VOID · ตัวกวาดมาทีหลังไม่คืนซ้ำ", async () => {
    await needS(); const ex = facFn("expireHolds");
    const x = await mkHeld("BL1", TBL);
    eq(await ctr(x), [0, 2, 0, 2, 2], "ก่อนยกเลิก [sold, held, แถว sold, แถว held, สำเนา]");
    const r = await call("cancelOrder", ctxA, x.orderId); ok(r.ok !== "THROW", `cancelOrder: ${fmt(r)}`);
    eq([await ordSt(x.orderId), await liveAdm(x.orderId), await holdSt(x.holdId), ...(await ctr(x))], ["CANCELLED", 0, "RELEASED", 0, 0, 0, 0, 0], "หลังยกเลิก");
    await ex(prisma, addMin(TBL, 11));
    eq([await holdSt(x.holdId), ...(await ctr(x))], ["RELEASED", 0, 0, 0, 0, 0], "หลังตัวกวาด");
    eq(await invariant(x.ev.id, x.ev.types), [], "I-1");
  });
  await st("BL-2", "ลำดับล็อก cancelOrder บนออเดอร์ที่ถือ (มติ 2.8/2.10): ตัวขวางถือ TicketHold (2a) ⇒ ขณะรอ รอบ/แถวโควตา/TicketType (1b′) ถูกถือแล้ว · TicketOrder (2b) ยังว่าง", async () => {
    await needS();
    const x = await mkHeld("BL2", new Date(TBL.getTime() + 3600_000)); const qr = (await star(x.s, x.ev.types[0])).id;
    const b = await blocker(`SELECT 1 FROM "TicketHold" WHERE id = $1 FOR UPDATE`, [x.holdId]); let p: string[] = []; let r: Promise<Rec> | null = null;
    try { r = call("cancelOrder", ctxA, x.orderId); const w = await waitWaiters(b.pid, 1, 8000); ok(w.direct >= 1, "cancelOrder ไม่รอ hold (ไม่ CAS hold?)"); p = [await probe("TicketSession", x.s), await probe("TicketChannelQuota", qr), await probe("TicketType", x.ev.types[0]), await probe("TicketOrder", x.orderId)]; }
    finally { await b.release(); }
    ok((await (r as Promise<Rec>)).ok !== "THROW", "cancelOrder หลังปล่อย");
    eq(p, ["LOCKED", "LOCKED", "LOCKED", "FREE"], "ขณะรอ 2a: 1a/1b/1b′ ถือ · 2b ว่าง");
    eq([await holdSt(x.holdId), ...(await ctr(x))], ["RELEASED", 0, 0, 0, 0, 0], "ผล");
  });
  await st("BL-3", "BLOCKER-2 ลำดับ ก: markPaid ก่อน แล้ว expireHolds (หลังหมดเวลา) ⇒ ออเดอร์ PAID คงเดิม · hold CONVERTED · held −2 sold +2 · สำเนาไม่เปลี่ยน · ตั๋ว VALID · ผล converted ≥ 1 · ไม่ขายเกิน", async () => {
    await needS(); const ex = facFn("expireHolds"); const base = new Date(TBL.getTime() + 2 * 3600_000);
    const x = await mkHeld("BL3", base, 2, 2);
    const m = await call("markPaid", ctxA, x.orderId); ok(m.ok !== "THROW", `markPaid: ${fmt(m)}`);
    // ORACLE-EDIT K1.3 a1 (ผู้คุมอนุมัติ 19 ธ.ค. · ใบ K1.3 §3.4 B1): markPaid แปลง hold ทันที ⇒ CONVERTED + held −2 sold +2 ก่อนตัวกวาด
    eq([await ordSt(x.orderId), await holdSt(x.holdId), ...(await ctr(x))], ["PAID", "CONVERTED", 2, 0, 2, 0, 2], "หลัง markPaid (แปลงแล้ว · ORACLE-EDIT K1.3 a1)");
    const res = asRec(await ex(prisma, addMin(base, 11))) ?? {};
    eq([await ordSt(x.orderId), await holdSt(x.holdId), await liveAdm(x.orderId), ...(await ctr(x))], ["PAID", "CONVERTED", 2, 2, 0, 2, 0, 2], "หลังกวาด");
    eq(Number(res.converted), 0, `converted (ORACLE-EDIT K1.3 a1: แปลงไปแล้วตอน markPaid): ${fmt(res)}`); // ORACLE-EDIT K1.3 a1
    eq(await order(ctxA, x.ev.id, [[x.ev.types[0], 1]]), { ok: false, reason: SOLD_OUT_TXT("BL3") }, "ขายเกินไม่ได้");
    eq(await invariant(x.ev.id, x.ev.types), [], "I-1");
  });
  await st("BL-4", "BLOCKER-2 ลำดับ ข: expireHolds ก่อน แล้ว markPaid ⇒ ออเดอร์ CANCELLED คงเดิม (markPaid ไม่ทำอะไร) · hold EXPIRED · ตัวนับ 0 · ไม่มี ticket.order.paid ของออเดอร์นี้", async () => {
    await needS(); const ex = facFn("expireHolds"); const base = new Date(TBL.getTime() + 3 * 3600_000);
    const x = await mkHeld("BL4", base);
    await ex(prisma, addMin(base, 11));
    const m = await call("markPaid", ctxA, x.orderId); ok(m.ok !== "THROW", `markPaid: ${fmt(m)}`);
    eq([await ordSt(x.orderId), await holdSt(x.holdId), await liveAdm(x.orderId), ...(await ctr(x))], ["CANCELLED", "EXPIRED", 0, 0, 0, 0, 0, 0], "ผล");
    eq((await q(`SELECT 1 FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'ticket.order.paid' AND payload::text LIKE $2`, [tA, `%${x.orderId}%`])).length, 0, "ticket.order.paid");
  });
  await st("BL-5", "BLOCKER-2 แข่งจริง 4 รอบ (ตัวขวางที่แถวออเดอร์ · พิสูจน์ผู้รอทั้งสอง): markPaid เข้าคิวก่อน ⇒ PAID + CONVERTED (sold 2 held 0 · ตั๋ว VALID) · expireHolds เข้าคิวก่อน ⇒ CANCELLED + EXPIRED (0/0 · ตั๋ว VOID · markPaid ไม่ทำอะไร) · สำเนา = sold+held · ไม่ throw", async () => {
    await needS(); const ex = facFn("expireHolds"); const outs: string[] = [];
    for (let i = 0; i < 4; i++) {
      const payFirst = i % 2 === 0;
      const base = new Date(TBL.getTime() + (4 + i) * 3600_000);
      const x = await mkHeld(`BL5r${i}`, base, 2, 2);
      const b = await blocker(`SELECT 1 FROM "TicketOrder" WHERE id = $1 FOR UPDATE`, [x.orderId]); let rs: Rec[] = []; let w1 = { max: 0, direct: 0 }, w2 = { max: 0, direct: 0 };
      try {
        const pay = () => call("markPaid", ctxA, x.orderId);
        const exp = () => Promise.resolve(ex(prisma, addMin(base, 11))).then((v) => asRec(v) ?? { ok: "JOB" }, (e) => ({ ok: "THROW", e: errMsg(e) }) as Rec);
        const p1 = payFirst ? pay() : exp();
        w1 = await waitWaiters(b.pid, 1, 8000);
        const p2 = payFirst ? exp() : pay();
        w2 = await waitWaiters(b.pid, 2, 8000);
        await b.release(); rs = await withTimer(Promise.all([p1, p2]), 60_000, "BL-5");
      } finally { await b.release(); }
      ok(w1.direct >= 1 && w2.max >= 2, `รอบ ${i}: ผู้รอไม่ครบ ${fmt([w1, w2])}`);
      eq(rs.filter((r) => r.ok === "THROW" || isDeadlock(r)).map(fmt), [], `รอบ ${i} throw`);
      const o = await ordSt(x.orderId), h = await holdSt(x.holdId), c = await ctr(x), la = await liveAdm(x.orderId);
      outs.push(`${payFirst ? "จ่ายก่อน" : "กวาดก่อน"}=${o}`);
      if (payFirst) eq([o, h, la, c], ["PAID", "CONVERTED", 2, [2, 0, 2, 0, 2]], `รอบ ${i} (markPaid ก่อน)`);
      else eq([o, h, la, c], ["CANCELLED", "EXPIRED", 0, [0, 0, 0, 0, 0]], `รอบ ${i} (expireHolds ก่อน)`);
      eq(await invariant(x.ev.id, x.ev.types), [], `รอบ ${i} I-1`);
    }
    console.log(`     ℹ️ BL-5 ผล: ${outs.join(" · ")}`);
  });
  await st("BL-6", "ลำดับล็อก expireHolds (มติ 2.9/2.10): ตัวขวางถือ TicketHold ⇒ ขณะรอ รอบ (1a) และ TicketType (1b′) ถูกถือแล้ว", async () => {
    await needS(); const ex = facFn("expireHolds"); const base = new Date(TBL.getTime() + 8 * 3600_000);
    const x = await mkHeld("BL6", base);
    const b = await blocker(`SELECT 1 FROM "TicketHold" WHERE id = $1 FOR UPDATE`, [x.holdId]); let p: string[] = []; let e: Promise<unknown> | null = null;
    try { e = Promise.resolve(ex(prisma, addMin(base, 11))).catch((z) => z); const w = await waitWaiters(b.pid, 1, 8000); ok(w.direct >= 1, "expireHolds ไม่รอ hold"); p = [await probe("TicketSession", x.s), await probe("TicketType", x.ev.types[0])]; }
    finally { await b.release(); }
    await e;
    eq(p, ["LOCKED", "LOCKED"], "1a/1b′ ก่อน 2a");
    eq([await ordSt(x.orderId), ...(await ctr(x))], ["CANCELLED", 0, 0, 0, 0, 0], "ผล");
  });
  groupLine("BL");

  // ═══════════════ T. แยกร้าน/หน่วย/สิทธิ์ ═══════════════
  console.log("\n── T: แยกร้าน · หน่วย · สิทธิ์ · raw SQL ──");
  const TT = new Date(T0.getTime() + 4 * DAY);
  await st("T-1", "cancelOrder ด้วย ctx ร้าน B บนออเดอร์ร้าน A ⇒ throw/ไม่แตะ (สถานะ · ตั๋ว · ตัวนับคงเดิม)", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "T1", { types: [{ name: "ข้ามร้าน", priceSatang: 100, quota: 5 }] }); const o = await order(ctxA, ev.id, [[ev.types[0], 2]]);
    await call("cancelOrder", ctxB, o.orderId);
    eq([(await q<{ s: string }>(`SELECT status AS s FROM "TicketOrder" WHERE id = $1`, [o.orderId]))[0].s, (await sessOf(ev.id))[0].sold, (await typeRow(ev.types[0])).sold], ["PENDING", 2, 2], "ไม่แตะ");
  });
  await st("T-2", "หน่วยอื่นของร้านเดียวกัน: createOrder(ctx หน่วย A2, อีเวนต์หน่วย A) ⇒ \"ไม่พบอีเวนต์\" · ตัวนับไม่ขยับ", async () => {
    await needC();
    const ev = await mkEvent(ctxA, "T2", { types: [{ name: "ข้ามหน่วย", priceSatang: 100, quota: 5 }] });
    eq(await order(ctxA2, ev.id, [[ev.types[0], 1]]), { ok: false, reason: "ไม่พบอีเวนต์" }, "ข้ามหน่วย");
    eq((await sessOf(ev.id))[0].sold, 0, "sold");
  });
  await st("T-3", "X5 sellable ข้ามร้าน: ctx ร้าน B กับ id ร้าน A ⇒ NOT_FOUND (availability · quote · hold · confirm · cancel) · แถว A ไม่แตะ", async () => {
    const se = await needS(); const ymd = thaiDate(START); const bc = sctx({ tenant: tB, unit: uB, actor: { kind: "STAFF", userId: ownerB || "x" }, now: TT });
    const L = [{ ...line(se.id, se.s, [[se.types[0], 1]]), unitId: uB }]; const before = await countRows(tA);
    codeR(await sm("availability", bc, { productId: se.id, from: ymd, to: ymd }), "NOT_FOUND", "availability");
    codeR(await sm("quote", bc, { lines: L }), "NOT_FOUND", "quote");
    codeR(await sm("hold", bc, { quote: { lines: L }, quoteId: "x", idempotencyKey: ikey() }), "NOT_FOUND", "hold");
    ok(B1, "ต้องผ่าน S-10 ก่อน");
    codeR(await sm("confirm", bc, { holdIds: [(B1 as { holdId: string }).holdId], idempotencyKey: ikey(), quoteId: "x", booker: { name: "x" }, pay: { method: "PAY_NOW" } }), ["NOT_FOUND", "HOLD_NOT_FOUND"], "confirm");
    codeR(await sm("cancel", bc, { bookingId: (B1 as { bookingId: string }).bookingId, mode: "EXECUTE", reason: "x", idempotencyKey: ikey() }), "NOT_FOUND", "cancel");
    eq(await countRows(tA), before, "แถวร้าน A");
  });
  await st("T-4", "expireHolds ข้ามร้าน: hold หมดเวลาของร้าน A และ B ⇒ แต่ละร้านคืนเฉพาะรอบของตัวเอง · ร้าน A ที่ยังไม่หมดไม่แตะ", async () => {
    await needS(); const ex = facFn("expireHolds");
    const ea = await mkEvent(ctxA, "T4a", { publish: true, types: [{ name: "ก", priceSatang: 100, quota: 9 }] }); const sa = (await sessOf(ea.id))[0].id;
    const eb = await mkEvent(ctxB, "T4b", { publish: true, types: [{ name: "ข", priceSatang: 100, quota: 9 }] }); const sb = (await sessOf(eb.id))[0].id;
    const bc = sctx({ tenant: tB, unit: uB, actor: { kind: "STAFF", userId: ownerB || "x" }, now: TT });
    const ha = await holdOf(sctx({ now: TT }), [line(ea.id, sa, [[ea.types[0], 2]])]);
    const hb = await holdOf(bc, [{ ...line(eb.id, sb, [[eb.types[0], 3]]), unitId: uB }]);
    const hk = await holdOf(sctx({ now: addMin(TT, 30) }), [line(ea.id, sa, [[ea.types[0], 1]])]);
    ok(ha.h.ok === true && hb.h.ok === true && hk.h.ok === true, `hold: ${fmt([ha.h, hb.h, hk.h])}`);
    await ex(prisma, addMin(TT, 11));
    eq([(await sessOf(ea.id))[0].held, (await sessOf(eb.id))[0].held, (await q<{ s: string }>(`SELECT status AS s FROM "TicketHold" WHERE id = $1`, [hk.holdId]))[0].s,
      (await q<{ t: string }>(`SELECT "tenantId" AS t FROM "TicketHold" WHERE id = $1`, [hb.holdId]))[0].t], [1, 0, "ACTIVE", tB], "หลังกวาด");
  });
  await st("T-5", "raw SQL ในไฟล์ใหม่ของ ticket: ทุกคำสั่งที่แตะตาราง Ticket* มี \"tenantId\" (ใบ §3.3)", () => {
    const files = NEW_SRC.filter((f) => read(f)); if (!files.includes("src/lib/modules/ticket/quota.ts")) nb("ยังไม่มี quota.ts");
    const bad: string[] = [];
    for (const f of files) {
      const s = stripComments(read(f));
      for (const m of s.matchAll(/`([^`]*\b(?:UPDATE|SELECT|INSERT|DELETE)\b[^`]*"Ticket\w+"[^`]*)`/g)) if (!/"tenantId"/.test(m[1])) bad.push(`${f.split("/").pop()}: ${m[1].replace(/\s+/g, " ").slice(0, 80)}`);
    }
    eq(bad, [], "ไม่มี tenantId");
  });
  await st("T-6", "permissions.ts: ticket.settings.edit · ticket.settings.money ในหมวด ticket", () => {
    const s = read("src/lib/core/permissions.ts"); const blk = /module:\s*"ticket"[\s\S]*?actions:\s*\{([\s\S]*?)\}/.exec(s)?.[1] ?? "";
    const miss = ["ticket.settings.edit", "ticket.settings.money"].filter((k) => !blk.includes(`"${k}"`)); if (miss.length === 2) nb("ยังไม่มีสิทธิ์ใหม่"); eq(miss, [], "สิทธิ์");
  });
  groupLine("T");

  // ═══════════════ E. ค่าตั้ง ticket ═══════════════
  console.log("\n── E: ค่าตั้งโดเมน ticket (K1–K15 + X4) ──");
  const defs = (): Rec[] => { const l = asArr(S("listDefs")("ticket")); if (!l.length) nb("ยังไม่ลงทะเบียนโดเมน ticket"); return l; };
  const def = (k: keyof typeof K): Rec => { const d = defs().find((x) => x.key === K[k]); if (!d) throw new AssertFail(`ไม่มี ${K[k]}`); return d; };
  const dv = (k: keyof typeof K, tpl: string): unknown => { const d = asRec(def(k).defaults) ?? {}; return Object.prototype.hasOwnProperty.call(d, tpl) ? d[tpl] : d._fallback; };
  await st("E-1", "listDefs(\"ticket\") = 16 คีย์พอดี (K1–K15 + X4 · ORACLE-EDIT K1.2a3: +openDatedEnabled = 17) · domain ticket · unitTypes [\"TICKET\"] ทุกคีย์ · defs/ticket.ts import ใน settings/index.ts", () => {
    eq(defs().map((d) => d.key).sort(), [...Object.values(K), ...(K12_A3 ? [K12_A3_OD] : []), ...(K13_A1 ? [K13_ON, K13_SLIP] : [])].sort(), K12_A3 ? "คีย์ (ORACLE-EDIT K1.2a3: 17 คีย์ +openDatedEnabled · ORACLE-EDIT K1.3 a1: 19 คีย์ +onlineEnabled +slipEnabled)" : "คีย์"); // ORACLE-EDIT K1.3 a1
    eq(defs().filter((d) => d.domain !== "ticket" || !isDeepStrictEqual(d.unitTypes, ["TICKET"])).map((d) => d.key), [], "domain/unitTypes");
    ok(/import\s+["']\.\/defs\/ticket["']/.test(read("src/lib/core/settings/index.ts")), "index.ts ไม่ import defs/ticket");
  });
  await st("E-2", "ชนิดค่าตาม TD §3 (minutes/table/enum/percent/days/bool/text) · K6 percentScale 100", () => {
    eq(Object.keys(K).filter((k) => def(k as keyof typeof K).type !== KTYPE[k]).map((k) => `${k}:${def(k as keyof typeof K).type}`), [], "ชนิด");
    eq(def("K6").percentScale, 100, "K6 percentScale");
  });
  await st("E-3", "chain ตามคอลัมน์ \"ชั้น\" ของ TD (SHOP = UNIT)", () => {
    eq(Object.keys(K).filter((k) => !isDeepStrictEqual(def(k as keyof typeof K).chain, KCHAIN[k])).map((k) => `${k}:${fmt(def(k as keyof typeof K).chain)}`), [], "chain");
  });
  await st("E-4", "แม่แบบ 4 ตัวลงทะเบียนในโดเมน ticket · ATTRACTION = TD (K1 10 · K2 0 · K4 1/120 · K5 NO_REFUND · K6 100 · K7 STANDARD · K8 · K9 · K10 50/90 · K12 · K14 365 · K15 ปิด · X4 TK · K3 3 แถว)", () => {
    defs(); eq(TEMPLATES.filter((t) => !S("getTemplate")("ticket", t)), [], "แม่แบบ");
    const A = "ATTRACTION";
    eq([dv("K1", A), dv("K2", A), dv("K4", A), dv("K5", A), dv("K6", A), dv("K7", A), dv("K8", A), dv("K9", A), dv("K10", A), dv("K12", A), dv("K14", A), dv("K15", A), dv("X4", A)],
      [10, 0, { maxTimes: 1, beforeMinutes: 120 }, "NO_REFUND", 100, "STANDARD", "SHORT_UPGRADE_ON_REQUEST", "COMMISSION_ONLY", { minQty: 50, validityDays: 90 }, "FIRST_WINS_WARN_LATER", 365, false, "TK"], "ATTRACTION");
    const k3 = asArr(dv("K3", A)); eq(k3.length, 3, "K3 จำนวน");
    ok(k3.some((r) => r.ageFrom === 4 && r.ageTo === 11) && k3.some((r) => r.ageFrom === 60) && k3.every((r) => typeof r.code === "string" && typeof r.labelTh === "string"), `K3: ${fmt(k3)}`);
    eq(dv("K11", A), { WEB: null, COUNTER: null, AGENT_PORTAL: null, OTA: null }, "K11 (มติ 2.6)");
    eq(dv("K13", A), { confirmation: true, reminder: false, sessionCancelled: true }, "K13 (มติ 2.6)");
    for (const t of TEMPLATES) eq([dv("K11", t), dv("K13", t)], [{ WEB: null, COUNTER: null, AGENT_PORTAL: null, OTA: null }, { confirmation: true, reminder: false, sessionCancelled: true }], `K11/K13 แม่แบบ ${t}`);
  });
  await st("E-5", "_fallback = MVP (CC §E.5 ข้อ 8): K1 10 · K2 0 · K4 {0,0} · K5 NO_REFUND · K11 4 ช่อง null · K13 false ทั้งสาม · K14 365 (OQ-K6) · ที่เหลือ = TD · X4 schema ห้าม TR/LB/ST/CR (มติ 2.6/2.13)", () => {
    const F = "_fallback";
    eq([dv("K1", F), dv("K2", F), dv("K4", F), dv("K5", F), dv("K6", F), dv("K7", F), dv("K8", F), dv("K9", F), dv("K10", F), dv("K12", F), dv("K14", F), dv("K15", F), dv("X4", F)],
      [10, 0, { maxTimes: 0, beforeMinutes: 0 }, "NO_REFUND", 100, "STANDARD", "SHORT_UPGRADE_ON_REQUEST", "COMMISSION_ONLY", { minQty: 50, validityDays: 90 }, "FIRST_WINS_WARN_LATER", 365, false, "TK"], "_fallback");
    eq([dv("K11", F), dv("K13", F)], [{ WEB: null, COUNTER: null, AGENT_PORTAL: null, OTA: null }, { confirmation: false, reminder: false, sessionCancelled: false }], "K11/K13 _fallback");
    const sch = def("X4").schema as { safeParse?: (v: unknown) => { success: boolean } } | undefined; ok(typeof sch?.safeParse === "function", "X4 ไม่มี schema");
    eq(["TK", "TR", "LB", "ST", "CR"].map((v) => (sch as { safeParse: (v: unknown) => { success: boolean } }).safeParse(v).success), [true, false, false, false, false], "X4 ห้าม TR/LB/ST/CR (มติ 2.13)");
  });
  await st("E-6", "sensitivity: tax=LEGAL · cancel/sell/agent=MONEY · pdpa=PRIVACY · editPermission ∈ {ticket.settings.edit, ticket.settings.money} · MONEY ⇒ money (OC-14)", () => {
    const want: Record<string, string> = { K7: "LEGAL", K8: "LEGAL", K9: "LEGAL", K5: "MONEY", K6: "MONEY", K1: "MONEY", K2: "MONEY", X4: "MONEY", K10: "MONEY", K14: "PRIVACY" };
    eq(Object.entries(want).filter(([k, s]) => def(k as keyof typeof K).sensitivity !== s).map(([k]) => `${k}:${def(k as keyof typeof K).sensitivity}`), [], "sensitivity");
    eq(defs().filter((d) => !["ticket.settings.edit", "ticket.settings.money"].includes(String(d.editPermission)) || (d.sensitivity === "MONEY" && d.editPermission !== "ticket.settings.money")).map((d) => `${d.key}:${d.editPermission}`), [], "editPermission");
  });
  await st("E-7", "ป้าย: K8 K9 reviewHint ACCOUNTANT · K15 AUTHORITY + reviewAuthorityTh มี สคบ", () => {
    eq([def("K8").reviewHint, def("K9").reviewHint, def("K15").reviewHint], ["ACCOUNTANT", "ACCOUNTANT", "AUTHORITY"], "reviewHint");
    ok(/สคบ|คุ้มครองผู้บริโภค/.test(String(def("K15").reviewAuthorityTh ?? "")), `reviewAuthorityTh: ${def("K15").reviewAuthorityTh}`);
  });
  await st("E-8", "WARN ไม่ BLOCK: ตั้ง K7 = EXEMPT_81_1 ชั้นหน่วย ⇒ ok หรือ NEEDS_APPROVAL (ไม่ใช่ LEGAL_BLOCK) · ackLegalWarn ⇒ ok", async () => {
    needSetup(); defs();
    const actor = { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: ownerA };
    const ch = [{ key: K.K7, scope: "UNIT", scopeId: uA2, value: "EXEMPT_81_1" }];
    const r1 = asRec(await S("setSettings")(actor, { tenantId: tA }, ch, {})) ?? {}; ok(r1.ok === true || r1.code === "NEEDS_APPROVAL", `ไม่ ack: ${fmt(r1)}`);
    const r2 = asRec(await S("setSettings")(actor, { tenantId: tA }, ch, { ackLegalWarn: true })) ?? {}; ok(r2.ok === true, `ack: ${fmt(r2)}`);
  });
  await st("E-9", "locate (CC §E.1): refsFor PRODUCT = TicketEvent ⇒ {unitId, productId} · DEPARTURE = TicketSession ⇒ {unitId, productId: eventId, departureId} · tripEntitiesWithRows เห็นแถว PRODUCT ของตั๋ว (ORACLE-FIX r2: ไม่มีคีย์ ticket ชั้น DEPARTURE ใน K1.1)", async () => {
    await needC(); defs();
    const ev = await mkEvent(ctxA, "E9"); const s = (await sessOf(ev.id))[0].id; const rf = S("refsFor");
    eq(await rf({ tenantId: tA }, "PRODUCT", ev.id), { unitId: uA, productId: ev.id }, "PRODUCT");
    eq(await rf({ tenantId: tA }, "DEPARTURE", s), { unitId: uA, productId: ev.id, departureId: s }, "DEPARTURE");
    eq(await rf({ tenantId: tB }, "PRODUCT", ev.id), null, "ข้ามร้าน");
    const actor = { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: ownerA };
    const r = asRec(await S("setSettings")(actor, { tenantId: tA }, [{ key: K.K1, scope: "PRODUCT", scopeId: ev.id, value: 15 }], { ackLegalWarn: true })) ?? {};
    ok(r.ok === true, `setSettings PRODUCT: ${fmt(r)}`);
    const tf = SETSI.mod?.tripEntitiesWithRows as AnyFn; ok(typeof tf === "function", "tripEntitiesWithRows");
    const got = asArr(await tf(prisma, tA, uA, { scopes: ["PRODUCT", "DEPARTURE"] })).map((x) => `${x.scope}|${x.scopeId}`);
    ok(got.includes(`PRODUCT|${ev.id}`), `ไม่เห็น: ${fmt(got)}`);
    const got2 = asArr(await tf(prisma, tA, uA2, { scopes: ["PRODUCT", "DEPARTURE"] })).map((x) => `${x.scope}|${x.scopeId}`);
    ok(!got2.includes(`PRODUCT|${ev.id}`), "หน่วยอื่นเห็น");
  });
  await st("E-10", "defs/ticket.ts บริสุทธิ์ (import ได้เฉพาะ zod · ../registry · import type)", () => {
    const s = read("src/lib/core/settings/defs/ticket.ts"); if (!s) nb("ยังไม่มี defs/ticket.ts");
    const imps = [...s.matchAll(/^import\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']/gm)].map((m) => m[1]).filter((p) => !["zod", "../registry"].includes(p));
    eq(imps, [], "import");
  });
  await st("E-11", "ตัวควบคุม: ค่าตั้งโดเมนเดิม booking/rooms ทุกไบต์ (แฮชเทียบรอบ 0)", () => {
    const pick = (d: Rec) => ({ key: d.key, domain: d.domain, group: d.group, type: d.type, defaults: d.defaults, chain: d.chain, editPermission: d.editPermission, ownerOnly: d.ownerOnly, sensitivity: d.sensitivity, legal: d.legal, unitTypes: d.unitTypes, labelTh: d.labelTh, helpTh: d.helpTh, hiddenUntil: d.hiddenUntil, reviewHint: d.reviewHint });
    const h = sha256(JSON.stringify(["booking", "rooms"].map((dm) => asArr(S("listDefs")(dm)).map(pick))));
    if (process.env.K11_PRINT_GOLDEN) console.log(`GOLDEN_DEFS_HASH ${h}`);
    eq(h, GOLDEN_DEFS_HASH, "แฮช");
  });
  groupLine("E");

  // ═══════════════ F. fitness / ขอบเขต ═══════════════
  console.log("\n── F: fitness · ขอบเขตไฟล์ ──");
  await st("F-1", "F5 (m-2): ไฟล์โมดูลที่ import prisma ดิบ ≤ 54 · ไฟล์ใหม่ของ ticket ไม่ import prisma ดิบ", () => {
    const walk = (d: string): string[] => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
    const re = /import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s+["']@\/lib\/core\/db["']/;
    const all = walk("src/lib/modules").filter((f) => re.test(read(f)));
    ok(all.length <= 54, `F5 ${all.length} > 54`);
    eq(NEW_SRC.filter((f) => re.test(read(f))), [], "ไฟล์ใหม่ import prisma ดิบ");
    if (!NEW_SRC.some((f) => read(f))) nb("ยังไม่มีไฟล์ใหม่ใต้ ticket/");
  });
  await st("F-2", "ไฟล์ต้องห้าม (ใบ §5) ไม่เปลี่ยนจาก BASE: src/app/** · pos/trips/agency · core/sellable.ts · platform/basket.ts · fitness.mts · with-gate-lock.sh · ชุดตั๋วเดิม · migration เดิม · prisma/schema อื่น", () => {
    // ORACLE-EDIT ผู้คุม 11 ธ.ค.: ข้อตรวจขอบเขตของรอบสร้าง — เมื่อ merge ของ K1.1 อยู่ในประวัติแล้ว ถือว่าผ่าน (ไฟล์ที่ใบอื่นแก้หลังรวมไม่ใช่ของใบนี้)
    if (git(["merge-base", "0b78ba4b8b2ec3ababf4d18de07830b4656fc6c7", "HEAD"]).trim() === "0b78ba4b8b2ec3ababf4d18de07830b4656fc6c7") return;
    const base = git(["rev-parse", "--verify", BASE_SHA]).trim(); ok(base, "ไม่พบ BASE");
    const ch = [...git(["diff", "--name-only", BASE_SHA, "--", ...FORBIDDEN]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...FORBIDDEN]).split("\n")].filter(Boolean);
    const migCh = git(["diff", "--name-only", "--diff-filter=MDR", BASE_SHA, "--", "prisma/migrations", "prisma/schema"]).split("\n").filter((f) => f && f !== "prisma/schema/ticket.prisma");
    const qcCh = git(["diff", "--name-only", "--diff-filter=MDR", BASE_SHA, "--", "scripts"]).split("\n").filter((f) => /^scripts\/qc-[\w.-]+\.mts$/.test(f));
    eq([...ch, ...migCh, ...qcCh], [], "ไฟล์ต้องห้ามเปลี่ยน");
  });
  await st("F-3", "ไฟล์ใหม่ของ ticket ไม่เรียก pos.* / ไม่ import pos (m-4) · ไม่ import ticket→trips (CC :106)", () => {
    const files = NEW_SRC.filter((f) => read(f)); if (!files.length) nb("ยังไม่มีไฟล์ใหม่");
    const bad = files.filter((f) => { const s = stripComments(read(f)); return /@\/lib\/modules\/(pos|trips)\b|\bpos\.\w+\(/.test(s); });
    eq(bad, [], "ไฟล์");
  });
  await st("F-4", "คำสั่งตัวนับคำสั่งเดียว (D.0): ทุก UPDATE \"TicketSession\"/\"TicketChannelQuota\" ในไฟล์ใหม่มี RETURNING", () => {
    const files = NEW_SRC.filter((f) => read(f)); if (!files.length) nb("ยังไม่มีไฟล์ใหม่");
    const bad: string[] = [];
    for (const f of files) for (const m of stripComments(read(f)).matchAll(/`([^`]*\bUPDATE\s+"Ticket(?:Session|ChannelQuota)"[^`]*)`/g)) if (!/RETURNING/i.test(m[1])) bad.push(`${f.split("/").pop()}: ${m[1].replace(/\s+/g, " ").slice(0, 70)}`);
    eq(bad, [], "ไม่มี RETURNING");
  });
  groupLine("F");

  // ═══════════════ R2. ตรวจซ้ำหลังโค้ดผู้สร้าง (ช่องที่ยังไม่ครอบ · ORACLE r2) ═══════════════
  console.log("\n── R2: ตรวจซ้ำ — I-1 สามที่ · lazy พร้อมกัน · rowIds · confirm ซ้ำ/แข่ง · markPaid แทรก cancel · เลขออเดอร์ · ตัวกวาด · สิทธิ์ · ค่าตั้งทุกชั้น ──");
  const TR2 = new Date(T0.getTime() + 6 * DAY);
  const i1 = async (sid: string, typeId: string) => (await q<{ sold: number; held: number }>(`SELECT sold, held FROM ticket_v2_i1($1, $2, $3, $4)`, [tA, uA, sid, typeId]))[0];
  /** อีเวนต์รูปเก่า (แทรก SQL · ไม่มีรอบ) + ประเภท + ออเดอร์เดิม sessionId NULL */
  const legacyEvent = async (name: string, quota: number, legacy: [string, number, string?][]) => {
    const ev = await insertRow("TicketEvent", { id: rid("ev"), tenantId: tA, unitId: uA, name, startAt: START, status: "PUBLISHED", updatedAt: new Date() });
    const ty = await insertRow("TicketType", { id: rid("ty"), tenantId: tA, unitId: uA, eventId: ev, name, priceSatang: 100, quota, sold: 0, sortOrder: 0, active: true, updatedAt: new Date() });
    const orders: string[] = [];
    for (const [status, n, admSt] of legacy) {
      const o = await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uA, eventId: ev, orderNo: `TO-K11R2-${hex(3)}`, buyerName: "เดิม", status, totalSatang: 100 * n, channel: "STAFF", updatedAt: new Date() });
      for (let k = 0; k < n; k++) await insertRow("TicketAdmission", { id: rid("a"), tenantId: tA, unitId: uA, eventId: ev, orderId: o, ticketTypeId: ty, code: `TK-R2${hex(5)}`, priceSatang: 100, status: admSt ?? "VALID", updatedAt: new Date() });
      orders.push(o);
    }
    return { ev, ty, orders };
  };
  const needR2 = async () => { await needS(); await needTable("TicketSession"); if (!(await q(`SELECT 1 FROM pg_proc WHERE proname = 'ticket_v2_i1'`)).length) nb("ยังไม่มีฟังก์ชัน ticket_v2_i1"); };
  await st("R2-1", "I-1 ที่เดียวกันสามที่ (ฟังก์ชัน ticket_v2_i1): ตัวอ่าน (eventSummary/sellView ก่อนมีแถว) = ฟังก์ชัน = สูตรอิสระของข้อสอบ · แถวที่สร้างตอนขาย = ฟังก์ชันก่อนขาย + n · backfill (tx ROLLBACK) ไม่เปลี่ยนแถว", async () => {
    await needR2();
    const L = await legacyEvent("R21", 20, [["PAID", 3], ["PENDING", 2], ["CANCELLED", 2], ["PAID", 1, "VOID"]]);
    const sid = await insertRow("TicketSession", { id: rid("s"), tenantId: tA, unitId: uA, eventId: L.ev, startsAt: START, localDate: thaiDate(START), status: "OPEN", sold: 0, held: 0, reserved: 0, version: 0, updatedAt: new Date() });
    await pool.query(`UPDATE "TicketOrder" SET "sessionId" = $1 WHERE "eventId" = $2`, [sid, L.ev]); await pool.query(`UPDATE "TicketAdmission" SET "sessionId" = $1 WHERE "eventId" = $2`, [sid, L.ev]);
    const h = await insertRow("TicketHold", { id: rid("h"), tenantId: tA, unitId: uA, sessionId: sid, channel: "COUNTER", lines: JSON.stringify([{ ticketTypeId: L.ty, paxTypeId: L.ty, qty: 2 }]), qty: 2, purpose: "PAYMENT", capKeyHash: "c".repeat(64), requestHash: "d".repeat(64), idempotencyKey: `st:r2:${hex(4)}`, status: "ACTIVE", expiresAt: new Date("2031-01-01T00:00:00Z") });
    const ho = await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uA, eventId: L.ev, orderNo: `TO-K11R2H-${hex(3)}`, buyerName: "ถือ", status: "PENDING", totalSatang: 200, channel: "STAFF", sessionId: sid, holdId: h, updatedAt: new Date() });
    for (let k = 0; k < 2; k++) await insertRow("TicketAdmission", { id: rid("a"), tenantId: tA, unitId: uA, eventId: L.ev, orderId: ho, ticketTypeId: L.ty, code: `TK-R2H${hex(5)}`, priceSatang: 100, status: "VALID", sessionId: sid, updatedAt: new Date() });
    const f = await i1(sid, L.ty);
    eq([f.sold, f.held, await realSold(L.ty, sid)], [5, 2, 5], "ฟังก์ชัน vs สูตรอิสระ (PAID 3 + PENDING 2 · hold 2 ไม่เป็น sold)");
    eq((await rowsOf(sid)).length, 0, "ยังไม่มีแถว");
    const sum = asRec(await svcFn("eventSummary")(tA, uA, L.ev)) ?? {}; eq([sum.quota, sum.sold, sum.remaining], [20, 7, 13], "ตัวอ่าน eventSummary (sold+held)");
    const sv = asRec(await facFn("sellView")(sctx(), L.ev, thaiDate(START), thaiDate(START))) ?? {}; eq(asRec(asArr(sv.sessions)[0]?.left)?.[L.ty], 13, "ตัวอ่าน sellView.left");
    eq((await rowsOf(sid)).length, 0, "ตัวอ่านต้องไม่เขียน");
    ok(coOk(await order(ctxA, L.ev, [[L.ty, 1]])), "ขายครั้งแรก (สร้างแถว)");
    const r = await star(sid, L.ty); eq([r.quota, r.sold, r.held, (await typeRow(L.ty)).sold], [20, 6, 2, 8], "แถวที่สร้าง = I-1 + 1 · สำเนา = sold+held");
    needBlock();
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    try { await c.query("BEGIN"); await c.query(BLOCK); const rr = (await c.query(`SELECT sold, held FROM "TicketChannelQuota" WHERE id = $1`, [r.id])).rows[0]; eq([rr.sold, rr.held], [6, 2], "backfill บนแถวเดียวกัน"); }
    finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
  });
  await st("R2-2", "lazy พร้อมกัน: 50 createOrder บนอีเวนต์รูปเก่าที่ยังไม่มีรอบ (quota 10 · ตั๋วเดิม PAID 3 sessionId NULL) ⇒ รอบเดียว · แถว (type,\"*\") แถวเดียว · สำเร็จ 7 · sold 10 · ออเดอร์เดิมถูกผูกรอบ · มีผู้รอล็อกจริง · ไม่ throw", async () => {
    await needR2();
    const L = await legacyEvent("R22", 10, [["PAID", 3]]);
    let stop = false, maxW = 0;
    const samp = (async () => { while (!stop) { const r = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> pg_backend_pid()`))[0].n; maxW = Math.max(maxW, r); await sleep(5); } })();
    let rs: Rec[] = [];
    try { rs = await withTimer(Promise.all(Array.from({ length: 50 }, () => order(ctxA, L.ev, [[L.ty, 1]]))), 180_000, "R2-2"); } finally { stop = true; await samp; }
    console.log(`     ℹ️ R2-2 ผู้รอสูงสุด ${maxW}`);
    eq(rs.filter((r) => r.ok === "THROW").map(fmt).slice(0, 2), [], "throw");
    eq([rs.filter(coOk).length, rs.filter(isSoldOutTxt).length], [7, 43], "ผล");
    const ss = await sessOf(L.ev); eq(ss.length, 1, "รอบ");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [ss[0].id, L.ty]))[0].n, 1, "แถวไม่ซ้ำ");
    eq([(await star(ss[0].id, L.ty)).sold, (await typeRow(L.ty)).sold, ss[0].sold], [10, 10, 10], "ตัวนับ");
    eq((await q<{ s: string | null }>(`SELECT "sessionId" AS s FROM "TicketOrder" WHERE id = $1`, [L.orders[0]]))[0].s, ss[0].id, "ออเดอร์เดิมผูกรอบ");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketAdmission" WHERE "eventId" = $1 AND "sessionId" IS NULL`, [L.ev]))[0].n, 0, "ตั๋ว sessionId NULL");
    ok(maxW >= 1, "ไม่เห็นผู้รอล็อกเลย (คำขอไม่ได้แข่งกันจริง)");
  });
  await st("R2-3", "lazy ผูกออเดอร์เก่า แล้วยกเลิกออเดอร์เก่า ⇒ ตัวนับคืนถูก (แถว · รอบ · สำเนา = ตั๋วจริง)", async () => {
    await needR2();
    const L = await legacyEvent("R23", 6, [["PAID", 2], ["PENDING", 1]]);
    ok(coOk(await order(ctxA, L.ev, [[L.ty, 1]])), "ขาย (สร้างรอบ)");
    const ss = await sessOf(L.ev); eq((await star(ss[0].id, L.ty)).sold, 4, "หลังขาย");
    const r = await call("cancelOrder", ctxA, L.orders[0]); ok(r.ok !== "THROW", `ยกเลิกออเดอร์เก่า: ${fmt(r)}`);
    await call("cancelOrder", ctxA, L.orders[1]);
    eq([(await star(ss[0].id, L.ty)).sold, (await sessOf(L.ev))[0].sold, (await typeRow(L.ty)).sold, await realSold(L.ty, ss[0].id)], [1, 1, 1, 1], "หลังยกเลิก");
  });
  await st("R2-4", "TicketHold.lines.rowIds: hold ก่อนมีแถวช่องทาง (rowIds = [*]) · เพิ่มแถว (type,COUNTER)+(null,COUNTER) ระหว่างทาง · hold ที่สอง (rowIds 3 แถว) · ตัวกวาดคืนแถวเดียวกับตอนถือ (แถวใหม่ไม่ติดลบ · held ทุกแถว 0) · failed []", async () => {
    await needR2(); const ex = facFn("expireHolds"); const base = new Date(TR2.getTime() + 3600_000);
    const ev = await mkEvent(ctxA, "R24", { publish: true, types: [{ name: "R24", priceSatang: 100, quota: 9 }] }); const s = (await sessOf(ev.id))[0].id;
    const h1 = await holdOf(sctx({ now: base }), [line(ev.id, s, [[ev.types[0], 2]])]); ok(h1.h.ok === true, fmt(h1.h));
    const starId = (await star(s, ev.types[0])).id;
    eq(asArr((await q<{ l: unknown }>(`SELECT lines AS l FROM "TicketHold" WHERE id = $1`, [h1.holdId]))[0].l)[0]?.rowIds, [starId], "rowIds ของ hold แรก");
    // ORACLE-EDIT K1.2a1 (เปลี่ยนตามเจตนา · ใบ §3 เลิกตัดสินด้วย rowIds): หลัง a1 แถวกลุ่มที่แทรกขณะมี hold ต้องนับยอดตาม I-1c (ticket_v2_i1c) ไม่งั้นเป็น "ข้อมูลไม่คงที่ตามเจตนา" · ก่อน a1 = ยอด 0 แบบเดิม
    const i1cOf = async (type: string | null) => (K12_A1 ? (await q<{ sold: number; held: number }>(`SELECT sold, held FROM ticket_v2_i1c($1, $2, $3, $4, 'COUNTER')`, [tA, uA, s, type]))[0] : { sold: 0, held: 0 });
    const c1 = await i1cOf(ev.types[0]), c2 = await i1cOf(null);
    const ch = await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s, ticketTypeId: ev.types[0], channel: "COUNTER", quota: 5, sold: c1.sold, held: c1.held });
    const all = await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s, ticketTypeId: null, channel: "COUNTER", quota: 9, sold: c2.sold, held: c2.held });
    const h2 = await holdOf(sctx({ now: base }), [line(ev.id, s, [[ev.types[0], 1]])]); ok(h2.h.ok === true, fmt(h2.h));
    eq([...(asArr((await q<{ l: unknown }>(`SELECT lines AS l FROM "TicketHold" WHERE id = $1`, [h2.holdId]))[0].l)[0]?.rowIds as string[] ?? [])].sort(), [starId, ch, all].sort(), "rowIds ของ hold ที่สอง");
    const held = async () => (await q<{ id: string; held: number }>(`SELECT id, held FROM "TicketChannelQuota" WHERE "sessionId" = $1 ORDER BY id`, [s])).map((r) => r.held);
    eq((await held()).reduce((a, b) => a + b, 0), K12_A1 ? 3 + 3 + 3 : 3 + 1 + 1, K12_A1 ? "ก่อนกวาด (ORACLE-EDIT K1.2a1: * 3 · COUNTER 3 · ทุกประเภท 3 — แถวกลุ่มนับ hold แรกด้วย I-1c)" : "ก่อนกวาด (* 3 · COUNTER 1 · ทุกประเภท 1)");
    const res = asRec(await ex(prisma, addMin(base, 11))) ?? {};
    eq([await held(), (await sessOf(ev.id))[0].held, (await typeRow(ev.types[0])).sold, res.failed], [[0, 0, 0], 0, 0, []], "หลังกวาด");
  });
  await st("R2-5", "confirm ซ้ำ (คีย์เดิม · คีย์ใหม่บน hold เดิม) ⇒ bookingId/code เดิม · publicToken \"\" · ไม่มีออเดอร์ที่สอง · ตัวนับ/SellCounter ไม่ขยับ", async () => {
    await needR2(); const base = new Date(TR2.getTime() + 2 * 3600_000);
    const ev = await mkEvent(ctxA, "R25", { publish: true, types: [{ name: "R25", priceSatang: 100, quota: 9 }] }); const s = (await sessOf(ev.id))[0].id;
    const x = await holdOf(sctx({ now: base }), [line(ev.id, s, [[ev.types[0], 2]])]); const key = ikey();
    const b1 = asArr(V(await confirmOf(sctx({ now: addMin(base, 1) }), x.holdId, x.q.quoteId, key), "c1"))[0] ?? {};
    const snap = [JSON.stringify(await sessOf(ev.id)), JSON.stringify(await rowsOf(s)), (await typeRow(ev.types[0])).sold, (await q<{ n: number }>(`SELECT coalesce(sum(seq),0)::int AS n FROM "SellCounter" WHERE "tenantId" = $1`, [tA]))[0].n];
    const b2 = asArr(V(await confirmOf(sctx({ now: addMin(base, 2) }), x.holdId, x.q.quoteId, key), "c2 คีย์เดิม"))[0] ?? {};
    const b3 = asArr(V(await confirmOf(sctx({ now: addMin(base, 2) }), x.holdId, x.q.quoteId, ikey()), "c3 คีย์ใหม่"))[0] ?? {};
    eq([b2.bookingId, b2.code, b2.publicToken, b3.bookingId, b3.publicToken], [b1.bookingId, b1.code, "", b1.bookingId, ""], "ผลซ้ำ");
    ok(typeof b1.publicToken === "string" && String(b1.publicToken).length >= 16, "ครั้งแรกต้องได้ token ดิบ");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketOrder" WHERE "holdId" = $1`, [x.holdId]))[0].n, 1, "ออเดอร์ต่อ hold");
    eq([JSON.stringify(await sessOf(ev.id)), JSON.stringify(await rowsOf(s)), (await typeRow(ev.types[0])).sold, (await q<{ n: number }>(`SELECT coalesce(sum(seq),0)::int AS n FROM "SellCounter" WHERE "tenantId" = $1`, [tA]))[0].n], snap, "ตัวนับ/เลข");
  });
  await st("R2-6", "confirm ∥ expireHolds บน hold เดียวกัน (ตัวขวางที่รอบ · สองลำดับ · ผู้รอจริง): confirm ก่อน ⇒ ออเดอร์ถูกตัวกวาดยกเลิก (CANCELLED · VOID) · กวาดก่อน ⇒ HOLD_EXPIRED ไม่มีออเดอร์ · ไม่มี PENDING ที่ไม่มีที่ · held 0 · ไม่คืนซ้ำ", async () => {
    await needR2(); const ex = facFn("expireHolds");
    for (let i = 0; i < 2; i++) {
      const confirmFirst = i === 0; const base = new Date(TR2.getTime() + (3 + i) * 3600_000);
      const ev = await mkEvent(ctxA, `R26r${i}`, { publish: true, types: [{ name: `R26r${i}`, priceSatang: 100, quota: 4 }] }); const s = (await sessOf(ev.id))[0].id;
      const x = await holdOf(sctx({ now: base }), [line(ev.id, s, [[ev.types[0], 2]])]); ok(x.h.ok === true, fmt(x.h));
      const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [s]); let rs: Rec[] = []; let w1 = { max: 0, direct: 0 }, w2 = { max: 0, direct: 0 };
      try {
        const cf = () => confirmOf(sctx({ now: addMin(base, 9) }), x.holdId, x.q.quoteId);
        const exf = () => Promise.resolve(ex(prisma, addMin(base, 11))).then((v) => asRec(v) ?? {}, (e) => ({ ok: "THROW", e: errMsg(e) }) as Rec);
        const p1 = confirmFirst ? cf() : exf(); w1 = await waitWaiters(b.pid, 1, 8000);
        const p2 = confirmFirst ? exf() : cf(); w2 = await waitWaiters(b.pid, 2, 8000);
        await b.release(); rs = await withTimer(Promise.all([p1, p2]), 60_000, "R2-6");
      } finally { await b.release(); }
      ok(w1.direct >= 1 && w2.max >= 2, `รอบ ${i}: ผู้รอไม่ครบ ${fmt([w1, w2])}`);
      eq(rs.filter((r) => r.ok === "THROW").map(fmt), [], "throw");
      const c = confirmFirst ? rs[0] : rs[1];
      const orders = await q<{ status: string; id: string }>(`SELECT status, id FROM "TicketOrder" WHERE "holdId" = $1`, [x.holdId]);
      if (confirmFirst) { ok(c.ok === true, `confirm ก่อนต้องสำเร็จ: ${fmt(c)}`); eq(orders.map((o) => o.status), ["CANCELLED"], "ออเดอร์"); eq(await liveAdm(orders[0].id), 0, "ตั๋ว VOID"); }
      else { codeR(c, "HOLD_EXPIRED", "confirm หลังกวาด"); eq(orders.length, 0, "ไม่มีออเดอร์"); }
      eq([await holdSt(x.holdId), (await sessOf(ev.id))[0].held, (await sessOf(ev.id))[0].sold, (await typeRow(ev.types[0])).sold], ["EXPIRED", 0, 0, 0], `รอบ ${i} ตัวนับ`);
      eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketOrder" o WHERE o."sessionId" = $1 AND o.status = 'PENDING' AND NOT EXISTS (SELECT 1 FROM "TicketHold" h WHERE h.id = o."holdId" AND h.status = 'ACTIVE')`, [s]))[0].n, 0, "PENDING ไม่มีที่");
      const res2 = asRec(await ex(prisma, addMin(base, 30))) ?? {}; eq([(await sessOf(ev.id))[0].held, res2.failed], [0, []], "กวาดซ้ำไม่คืนซ้ำ");
    }
  });
  await st("R2-7", "markPaid แทรกระหว่าง cancelOrder (หน่วยผูก POS · ตัวขวางที่ TicketType ⇒ cancelOrder อ่านสถานะซ้ำแล้วรอ 1b′ · markPaid จบก่อน) ⇒ ผลต้องคงที่: CANCELLED ⇒ บิล POS ไม่ค้าง PAID + ตัวนับคืน · PAID ⇒ ตั๋วใช้ได้ + ตัวนับคงขาย", async () => {
    await needR2();
    const sys = (await tryImport("@/lib/modules/system/service")).mod as Rec, acc = (await tryImport("@/lib/modules/account/service")).mod as Rec, gl = (await tryImport("@/lib/modules/account/gl")).mod as Rec;
    ok(sys && acc && gl, "โหลดโมดูล system/account ไม่ได้");
    const uPos = rid("uPos"); await insertRow("BusinessUnit", { id: uPos, tenantId: tA, type: "TICKET", name: "หน่วย POS", slug: `${SLUG}pos-${STAMP}`, settings: "{}", updatedAt: new Date() });
    const posSys = asRec(await (sys.createSystem as AnyFn)(tA, "POS", "POS K11")) ?? {}; await (sys.linkUnit as AnyFn)(tA, posSys.id, uPos);
    const accSys = asRec(await (sys.createSystem as AnyFn)(tA, "ACCOUNT", "บัญชี K11")) ?? {};
    await (acc.saveSettings as AnyFn)(tA, accSys.id, { orgName: "ทดสอบ จำกัด", taxId: "0105561177639", vatRegistered: true });
    await (gl.ensureAccounting as AnyFn)({ tenantId: tA, systemId: accSys.id });
    await insertRow("AccountSystemLink", { id: rid("asl"), tenantId: tA, systemId: accSys.id, linkedKind: "POS", linkedId: posSys.id });
    const cP = { tenantId: tA, unitId: uPos };
    const ev = await mkEvent(cP, "R27", { types: [{ name: "R27", priceSatang: 10700, quota: 5 }] }); const s = (await sessOf(ev.id))[0].id;
    const o = await order(cP, ev.id, [[ev.types[0], 2]]); ok(coOk(o), fmt(o));
    const b = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [ev.types[0]]); let cr: Rec = {}; let mp: Rec = {}; let w = { max: 0, direct: 0 }; let pS = "";
    try {
      const pc = call("cancelOrder", cP, o.orderId);
      w = await waitWaiters(b.pid, 1, 8000); pS = await probe("TicketSession", s);
      mp = await withTimer(call("markPaid", cP, o.orderId), 60_000, "markPaid");
      await b.release(); cr = await withTimer(pc, 60_000, "cancelOrder");
    } finally { await b.release(); }
    ok(w.direct >= 1 && pS === "LOCKED", `cancelOrder ต้องรอที่ 1b′ โดยถือรอบแล้ว: ${fmt([w, pS])}`);
    const st2 = (await q<{ s: string }>(`SELECT status AS s FROM "TicketOrder" WHERE id = $1`, [o.orderId]))[0].s;
    const sale = (await q<{ s: string }>(`SELECT status AS s FROM "PosSale" WHERE "tenantId" = $1 AND "idempotencyKey" = $2`, [tA, `ticket-sale-${o.orderId}`]))[0]?.s ?? null;
    const c = [(await sessOf(ev.id))[0].sold, (await star(s, ev.types[0])).sold, (await typeRow(ev.types[0])).sold], la = await liveAdm(String(o.orderId));
    console.log(`     ℹ️ R2-7 ผลจริง: markPaid=${fmt(mp).slice(0, 60)} · cancelOrder=${fmt(cr).slice(0, 60)} · ออเดอร์=${st2} · บิล POS=${sale} · ตั๋วใช้ได้=${la} · ตัวนับ=${c.join("/")}`);
    const good = (st2 === "CANCELLED" && sale !== "PAID" && la === 0 && isDeepStrictEqual(c, [0, 0, 0])) || (st2 === "PAID" && sale === "PAID" && la === 2 && isDeepStrictEqual(c, [2, 2, 2]));
    ok(good, `ไม่คงที่: ออเดอร์ ${st2} · บิล POS ${sale} · ตั๋วใช้ได้ ${la} · ตัวนับ ${c.join("/")}`);
  });
  await st("R2-8", "ข้อมูลให้ K1.2: แถว (type,COUNTER) ที่สร้างหลังออเดอร์เก่าโดยไม่นับออเดอร์เก่า ⇒ cancelOrder ของออเดอร์เก่า throw STATE_CONFLICT และย้อนทั้งหมด (ออเดอร์/ตั๋ว/ตัวนับคงเดิม)", async () => {
    await needR2();
    const ev = await mkEvent(ctxA, "R28", { types: [{ name: "R28", priceSatang: 100, quota: 9 }] }); const s = (await sessOf(ev.id))[0].id;
    const o = await order(ctxA, ev.id, [[ev.types[0], 2]]); ok(coOk(o), fmt(o));
    await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s, ticketTypeId: ev.types[0], channel: "COUNTER", quota: 5, sold: 0, held: 0 });
    const r = await call("cancelOrder", ctxA, o.orderId);
    console.log(`     ℹ️ R2-8 (ให้ K1.2): cancelOrder ⇒ ${fmt(r).slice(0, 120)}`);
    ok(r.ok === "THROW" && /STATE_CONFLICT/.test(`${r.e} ${fmt(r)}`), `คาด throw STATE_CONFLICT: ${fmt(r)}`);
    eq([(await q<{ s: string }>(`SELECT status AS s FROM "TicketOrder" WHERE id = $1`, [o.orderId]))[0].s, await liveAdm(String(o.orderId)), (await star(s, ev.types[0])).sold, (await typeRow(ev.types[0])).sold], ["PENDING", 2, 2, 2], "ย้อน");
  });
  await st("R2-9", "เลขพร้อมกันข้ามอีเวนต์ในร้านเดียว: confirm 10 คำขอ (2 อีเวนต์ · เดือนเดียวกัน) ⇒ สำเร็จทั้งหมด · code ไม่ซ้ำ ต่อเนื่อง · (ℹ️ createOrder เดิม orderNo max+1 ข้ามอีเวนต์ = หนี้เดิม CC :1011 จดจำนวนที่ throw)", async () => {
    await needR2(); const base = new Date(TR2.getTime() + 6 * 3600_000);
    const evs = [await mkEvent(ctxA, "R29a", { publish: true, types: [{ name: "R29a", priceSatang: 100, quota: 20 }] }), await mkEvent(ctxA, "R29b", { publish: true, types: [{ name: "R29b", priceSatang: 100, quota: 20 }] })];
    const ses = [(await sessOf(evs[0].id))[0].id, (await sessOf(evs[1].id))[0].id];
    const hs = await Promise.all(Array.from({ length: 10 }, (_, i) => holdOf(sctx({ now: base }), [line(evs[i % 2].id, ses[i % 2], [[evs[i % 2].types[0], 1]])])));
    ok(hs.every((h) => h.h.ok === true), "hold");
    const cs = await withTimer(Promise.all(hs.map((h) => confirmOf(sctx({ now: addMin(base, 1) }), h.holdId, h.q.quoteId))), 120_000, "R2-9");
    ok(cs.every((c) => c.ok === true), `confirm: ${fmt(cs.find((c) => c.ok !== true))}`);
    const codes = cs.map((c) => String(asArr(c.value)[0]?.code)); const nums = codes.map((c) => Number(c.slice(-4))).sort((a, b) => a - b);
    eq([new Set(codes).size, nums[9] - nums[0]], [10, 9], `code ไม่ซ้ำ/ต่อเนื่อง ${codes.join(",")}`);
    const ls = await Promise.all(Array.from({ length: 10 }, (_, i) => order(ctxA, evs[i % 2].id, [[evs[i % 2].types[0], 1]])));
    const dup = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM (SELECT "orderNo" FROM "TicketOrder" WHERE "unitId" = $1 GROUP BY 1 HAVING count(*) > 1) x`, [uA]))[0].n;
    console.log(`     ℹ️ R2-9 createOrder เดิมพร้อมกันข้ามอีเวนต์: สำเร็จ ${ls.filter(coOk).length}/10 · throw ${ls.filter((r) => r.ok === "THROW").length} (หนี้ orderNo max+1)`);
    eq(dup, 0, "orderNo ซ้ำในหน่วย");
    if (K12_A1) eq(ls.filter(coOk).length, 10, "ORACLE-EDIT K1.2a1 (เปลี่ยนตามเจตนา · ใบ §5.3 SellCounter): createOrder เดิมพร้อมกันข้ามอีเวนต์ต้องสำเร็จครบ");
  });
  await st("R2-10", "ตัวกวาด signal/deadline: signal ที่ยกเลิกแล้ว ⇒ ไม่ทำอะไร (hold ยัง ACTIVE) · deadline ผ่านแล้ว ⇒ ไม่ทำอะไร · รอบถัดไป (ไม่มีตัวหยุด) ทำต่อครบ", async () => {
    await needR2(); const ex = facFn("expireHolds"); const base = new Date(TR2.getTime() + 8 * 3600_000);
    const evs = [await mkEvent(ctxA, "R210a", { publish: true, types: [{ name: "a", priceSatang: 100, quota: 5 }] }), await mkEvent(ctxA, "R210b", { publish: true, types: [{ name: "b", priceSatang: 100, quota: 5 }] })];
    const hs = []; for (const e of evs) { const s = (await sessOf(e.id))[0].id; hs.push((await holdOf(sctx({ now: base }), [line(e.id, s, [[e.types[0], 1]])])).holdId); }
    const ac = new AbortController(); ac.abort();
    const r1 = asRec(await ex(prisma, addMin(base, 11), { signal: ac.signal })) ?? {};
    const r2 = asRec(await ex(prisma, addMin(base, 11), { deadline: Date.now() - 1 })) ?? {};
    eq([r1.expired, r2.expired, await holdSt(hs[0]), await holdSt(hs[1])], [0, 0, "ACTIVE", "ACTIVE"], "หยุดแล้วไม่ทำ");
    const r3 = asRec(await ex(prisma, addMin(base, 11))) ?? {};
    ok(Number(r3.expired) >= 2, `รอบถัดไป: ${fmt(r3)}`); eq([await holdSt(hs[0]), await holdSt(hs[1])], ["EXPIRED", "EXPIRED"], "ทำต่อ");
  });
  await st("R2-11", "ตัวกวาด: รอบของร้านหนึ่งล้ม (ตัวนับไม่คงที่ · held 0 แต่มี hold ACTIVE) ⇒ failed [{sessionId, STATE_CONFLICT}] · ร้านอื่นถูกกวาดตามปกติ · แก้ข้อมูลแล้วรอบหน้าทำต่อ", async () => {
    await needR2(); const ex = facFn("expireHolds"); const base = new Date(TR2.getTime() + 10 * 3600_000);
    const ea = await mkEvent(ctxA, "R211a", { publish: true, types: [{ name: "a", priceSatang: 100, quota: 5 }] }); const sa = (await sessOf(ea.id))[0].id;
    const eb = await mkEvent(ctxB, "R211b", { publish: true, types: [{ name: "b", priceSatang: 100, quota: 5 }] }); const sb = (await sessOf(eb.id))[0].id;
    const ha = (await holdOf(sctx({ now: base }), [line(ea.id, sa, [[ea.types[0], 2]])])).holdId;
    const hb = (await holdOf(sctx({ tenant: tB, unit: uB, actor: { kind: "STAFF", userId: ownerB || "x" }, now: base }), [{ ...line(eb.id, sb, [[eb.types[0], 1]]), unitId: uB }])).holdId;
    await pool.query(`UPDATE "TicketSession" SET held = 0 WHERE id = $1`, [sa]);
    const r = asRec(await ex(prisma, addMin(base, 11))) ?? {};
    eq([asArr(r.failed).filter((f) => f.sessionId === sa).map((f) => f.code), await holdSt(ha), await holdSt(hb), (await sessOf(eb.id))[0].held], [["STATE_CONFLICT"], "ACTIVE", "EXPIRED", 0], `ผล ${fmt(r)}`);
    await pool.query(`UPDATE "TicketSession" SET held = 2 WHERE id = $1`, [sa]);
    const r2 = asRec(await ex(prisma, addMin(base, 11))) ?? {};
    eq([await holdSt(ha), (await sessOf(ea.id))[0].held, r2.failed], ["EXPIRED", 0, []], "รอบหน้า");
  });
  await st("R2-12", "สิทธิ์ (ตรึงรายชื่อ): หมวด ticket ใน permissions.ts = 9 สิทธิ์เดิม + ticket.settings.edit + ticket.settings.money (ไม่มีอื่น)", () => {
    const blk = /module:\s*"ticket"[\s\S]*?actions:\s*\{([\s\S]*?)\}/.exec(read("src/lib/core/permissions.ts"))?.[1] ?? "";
    eq([...blk.matchAll(/"(ticket\.[\w.]+)"\s*:/g)].map((m) => m[1]).sort(), ["ticket.checkin.scan", "ticket.event.archive", "ticket.event.create", "ticket.event.setStatus", "ticket.order.cancel", "ticket.order.create", "ticket.order.markPaid", ...(K12_A1 ? ["ticket.quota.edit"] : []), ...(K12_A1 ? ["ticket.session.edit"] : []), "ticket.settings.edit", "ticket.settings.money", "ticket.type.create", "ticket.type.delete"], K12_A1 ? "สิทธิ์ (ORACLE-EDIT K1.2a1 เปลี่ยนตามเจตนา · ใบ §5.5 +2)" : "สิทธิ์");
  });
  await st("R2-13", "ค่าตั้ง 16 คีย์ (ORACLE-EDIT K1.2a3: 17 เมื่อมีสวิตช์ OQ261)อ่านได้ทุกชั้นตาม chain: ตั้งค่าที่ชั้นทั่วไป→เจาะจง (UNIT · PRODUCT · AGENT_TIER · AGENT · ค่าต่างจากค่าสืบทุกชั้น) ⇒ resolveSetting คืน source = ชั้นนั้น · scopeId ตรง · ค่าตรง (K12 ค่าเดียว ข้าม)", async () => {
    await needR2(); defs();
    const uE = rid("uE"); await insertRow("BusinessUnit", { id: uE, tenantId: tA, type: "TICKET", name: "หน่วยค่าตั้ง", slug: `${SLUG}set-${STAMP}`, settings: "{}", updatedAt: new Date() });
    const ev = await mkEvent({ tenantId: tA, unitId: uE }, "R213");
    const tier = await insertRow("AgentTier", { id: rid("tier"), tenantId: tA, code: "A", name: "ระดับทดสอบ", updatedAt: new Date() });
    const party = await insertRow("Party", { id: rid("pty"), tenantId: tA, name: "เอเจนซี่ทดสอบ", updatedAt: new Date() });
    const agent = await insertRow("AgentAccount", { id: rid("ag"), tenantId: tA, kind: "AGENT", code: `AG${hex(2)}`, status: "INVITED", tierId: tier, partyId: party, unitIds: [uE], legalName: "เอเจนซี่ทดสอบ", payeeType: "TH_JURISTIC", updatedAt: new Date() });
    const ids: Record<string, string> = { UNIT: uE, PRODUCT: ev.id, AGENT_TIER: tier, AGENT: agent };
    const refs = { unitId: uE, productId: ev.id, agentTierId: tier, agentId: agent };
    const actor = { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: ownerA };
    const bad: string[] = [];
    const k11 = (web: number) => ({ WEB: web, COUNTER: null, AGENT_PORTAL: null, OTA: null });
    const VAR: Record<string, unknown[]> = {
      [K.K1]: [15, 20], [K.K2]: [30, 45], [K.K3]: [asArr((S("defaultFor") as AnyFn)(def("K3"), null)).slice(0, 1)], [K.K4]: [{ maxTimes: 2, beforeMinutes: 60 }, { maxTimes: 3, beforeMinutes: 30 }],
      [K.K5]: ["LADDER", "NO_REFUND"], [K.K6]: [50], [K.K7]: ["EXEMPT_81_1", "STANDARD"], [K.K8]: ["FULL_ONLY"], [K.K9]: ["FULL_PRICE", "COMMISSION_ONLY"],
      [K.K10]: [{ minQty: 20, validityDays: 30 }, { minQty: 30, validityDays: 60 }, { minQty: 40, validityDays: 120 }], [K.K11]: [k11(50), k11(40)],
      [K.K13]: [{ confirmation: false, reminder: true, sessionCancelled: false }], [K.K14]: [100], [K.K15]: [true], [K.X4]: ["TT"],
      [K12_A3_OD]: [true], // ORACLE-EDIT K1.2a3: สวิตช์ OQ261 (bool · chain UNIT · ค่าเริ่ม false ⇒ true ต่างจากค่าสืบ)
      [K13_ON]: [true, false], // ORACLE-EDIT K1.3 a1: chain UNIT → PRODUCT · ค่าเริ่ม false ⇒ UNIT true · PRODUCT false (ต่างจากค่าสืบ true)
      [K13_SLIP]: [true], // ORACLE-EDIT K1.3 a1: chain UNIT · ค่าเริ่ม false ⇒ true
    }; // K12 มีค่าเดียว (FIRST_WINS_WARN_LATER) ⇒ ตั้งค่าที่ต่างจากค่าสืบไม่ได้ — ข้าม (ระบบไม่เก็บแถวที่เท่าค่าสืบ · settings/service.ts:1096)
    for (const d of defs()) for (const [i, sc] of (d.chain as string[]).entries()) {
      if (d.key === K.K12) continue;
      const value = VAR[String(d.key)]?.[i];
      if (value === undefined) { bad.push(`${d.key}@${sc}: ข้อสอบไม่มีค่าทดสอบ`); continue; }
      const w = asRec(await S("setSettings")(actor, { tenantId: tA }, [{ key: d.key, scope: sc, scopeId: ids[sc], value }], { ackLegalWarn: true })) ?? {};
      if (w.ok !== true) { bad.push(`${d.key}@${sc} ตั้งไม่ได้ ${fmt(w).slice(0, 80)}`); continue; }
      const r = asRec(await S("resolveSetting")({ tenantId: tA }, d.key, refs)) ?? {};
      if (r.source !== sc || r.scopeId !== ids[sc] || !isDeepStrictEqual(r.value, value)) bad.push(`${d.key}@${sc} ⇒ ${fmt([r.source, r.scopeId])}`);
    }
    eq(bad, [], "ชั้น");
  });
  groupLine("R2");

  // ═══════════════ Z. ท้ายชุด ═══════════════
  console.log("\n── Z: ท้ายชุด ──");
  await st("Z-1", "มติ 2.3: ทั้งชุด (sellable · expireHolds · cancelOrder · markPaid) ไม่สร้างแถว OutboxEvent ชนิด ticket.* ใหม่ นอกจาก ticket.order.paid เดิม", async () => {
    needSetup(); fac();
    eq((await q<{ t: string }>(`SELECT DISTINCT type AS t FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]) AND type LIKE 'ticket.%' AND type <> 'ticket.order.paid'`, [tenantIds])).map((r) => r.t), [], "outbox ticket.*");
  });
  groupLine("Z");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); await dropStale(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+[a-z]?$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS K1.1 · ตั๋ว V2 migration + backfill + ตัวนับ + sellable + ค่าตั้ง =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
