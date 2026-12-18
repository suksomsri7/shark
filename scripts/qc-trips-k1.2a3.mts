// QC — TRIPS K1.2 รอบ a3 (เต็ม) = a3-1 ตั๋วโหมด OPEN_DATED (สวิตช์ ⚖️ OQ261 · ช่วงใช้ได้ · ปิดขาย · validFrom/validTo · ตัวอ่าน) + a3-2 เช็กอินอะตอม · เข้าซ้ำ maxEntries · D10 D15
// oracle ของผู้เขียนข้อสอบรอบ 0 — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// สัญญา: ledger/trips-briefs/K1.2-current.md §1 (ข้อบังคับข้อสอบการแข่ง) · §5.5 · §8.1.1 · §8.2.4 · §8.2.5 · §8.2.6 · §8.4.5 (QA3-3 QA3-5 QA3-8) · มติผู้คุมรอบ 6–7 (รอบ 7 ชนะ)
//        reviews/K1.2-brief-review.md "รอบ a3 + b1" (A3-M3 · MINOR 3 4 5 7 · คำตอบ 4 5)
// ตรวจซ้ำข้อสอบ 19 ธ.ค. 2569 (หลังผู้สร้างส่ง @ff890db59): ORACLE-EDIT R-2 (รหัสแทนข้อความ) · M-2 (เทียบเฉพาะอีเวนต์ตัวเอง + ตัวควบคุมบวกตัวกวาด) · O-1 (OC-10 quote = FORBIDDEN) ·
//   เพิ่ม C-10 (PAID ใน WHERE ด้วยการแข่งจริง) · C-11 (entries < maxEntries ใน WHERE) · O-2 hold quoteId จริง · O-12 รหัส SOLD_OUT — ตัวกลายพันธุ์ 30 ตัวมีข้อแดงตรงเรื่องทุกตัว
//
// ═══ สัญญาที่ข้อสอบอ่าน (SN) — ผู้สร้างสร้างตามนี้ ═══
// SN-1 ค่าตั้ง `ticket.sell.openDatedEnabled` (core/settings getDef): type "bool" · chain ["UNIT"] · ค่าเริ่ม false ทุกแม่แบบ (defaults ทุกค่า === false) · group "sell" ⇒ editPermission "ticket.settings.money" · sensitivity "MONEY"
//      helpTh มี "OQ261" · ทะเบียน ticket = 17 คีย์ (listDefs("ticket")) · RESERVED_PREFIXES มี "TO" ⇒ setSettings ticket.sell.orderPrefix "TO" ไม่สำเร็จ (INVALID_VALUE · อ่านกลับไม่ใช่ TO — ORACLE-EDIT 19 ธ.ค.: ข้อความของ setSettings คงที่ ไม่มี "TO")
// SN-2 สวิตช์อ่านชั้น UNIT (resolveSettings refs {unitId}) ก่อนขอ 1a · ปิด ⇒
//      ตัวห่อ/คำสั่ง: {ok:false, code:"FORBIDDEN", reason:"OPEN_DATED_NOT_ENABLED"} (หรือ details.reason) — createEventAs{saleMode:OPEN_DATED} · createSessions บนอีเวนต์ OPEN_DATED · createOrderAs · sellAtCounterAs
//      sellable hold/confirm/reserveInTx: {ok:false, code:"FORBIDDEN", details:{reason:"OPEN_DATED_NOT_ENABLED"}} · createOrder เดิม: {ok:false, reason:"ร้านยังไม่เปิดขายตั๋วไม่ระบุวัน"} (สองคีย์ทุกไบต์)
//      ปฏิเสธ = ไม่เขียนอะไร (ไม่มีออเดอร์/ตั๋ว/แถว audit) · เช็กอิน/แก้อีเวนต์/ปิดอีเวนต์/updateSession ไม่อ่านสวิตช์ (QA3-5)
// SN-3 createEventAs{saleMode:"OPEN_DATED"} (สวิตช์เปิด): endAt บังคับ (ไม่มี ⇒ VALIDATION) · รอบเริ่มต้น = [startAt, endAt) · audit ticket.event.create after.saleMode = "OPEN_DATED"
//      createSessions บนอีเวนต์ OPEN_DATED: SLOTS ต้องมี endsAt (ไม่มี/null ⇒ VALIDATION) · RULE ⇒ VALIDATION reason MODE_OPEN_DATED · PAST_SLOT เมื่อ endsAt <= now (ช่วงที่เริ่มแล้วแต่ยังไม่จบสร้างได้)
//      ห้ามทับ: ช่วงไม่ CANCELLED ที่ startsAt < $end AND $start < endsAt ⇒ {code:"SESSION_OVERLAP", details:{sessionId, startsAt, endsAt}} · ทับกันเองในชุด ⇒ SESSION_OVERLAP ทั้งคำขอ · ชนขอบไม่ทับ · updateSession ก็ตรวจ
//      updateSession บน OPEN_DATED: cutoffAt ต้อง startsAt < cutoffAt <= endsAt ไม่งั้น VALIDATION reason CUTOFF_OUTSIDE_WINDOW · endsAt null ⇒ VALIDATION · PAST_SLOT ตรวจ endsAt · ยอด > 0 ⇒ แก้ได้เฉพาะ cutoffAt (SESSION_HAS_ORDERS)
// SN-4 เวลาปิดขาย OPEN_DATED = cutoffAt ?? endsAt (ไม่ใช้ K2) · เลยแล้ว ⇒ CUTOFF_PASSED (ตัวห่อ code · sellable code) · createOrder เดิมล้มรูป {ok:false, reason:<ข้อความ>} สองคีย์ (OC-3)
//      ตั๋วที่ขาย (ทุกเส้น: createOrder · createOrderAs · sellAtCounterAs · sellable confirm) ได้ validFrom/validTo = validityOf({now, startsAt, endsAt, validDays: type.validDays}) และ maxEntries = type.maxEntries
//      sellable ใช้ ctx.now เป็น now (OC-4) · SESSION ไม่เปลี่ยน (validFrom/validTo NULL · maxEntries 1)
// SN-5 ประเภท: addTicketTypeAs / updateTicketTypeAs รับ validDays int 1–3650 | null · maxEntries int 1–30 · นอกช่วง ⇒ VALIDATION · บนอีเวนต์ SESSION ส่ง validDays/maxEntries (ค่า ≠ ค่าเริ่ม) ⇒ VALIDATION reason MODE_SESSION · ไม่ย้อนแก้ตั๋วที่ขายแล้ว
// SN-6 เลขออเดอร์ sellable บนอีเวนต์ OPEN_DATED: งวด = เดือนไทยของ ctx.now (`<prefix>-<พ.ศ.2หลัก><MM>-NNNN`) · SESSION = เดือนของรอบ (เดิม)
// SN-7 ตัวอ่าน: sellable availability บน OPEN_DATED คืนช่วงที่ [localDate(startsAt), lastDay] ทับ [from, to] · loadTicketEventVM sessions[].lastDay (YYYY-MM-DD) ·
//      types[].validityPreview = validityOf({now: opts.now, startsAt, endsAt ของช่วง, validDays}) ในรูป {validFrom, validTo, lastDay} (Date หรือ ISO) · loadTicketListVM openDatedEnabled = ค่าสวิตช์ของหน่วย
// SN-8 checkIn(ctx, code, opts?: {eventId?, userId?, now?: Date}) — opts.now (ไม่บังคับ · ค่าเริ่ม new Date()) ใช้ใน UPDATE อะตอมคำสั่งเดียว (§8.2.5) · รูปผลเดิมทุกไบต์ (CheckInResult · union เพิ่ม NOT_YET EXPIRED)
//      สำเร็จ ⇒ entries+1 · status CHECKED_IN เมื่อ entries = maxEntries · checkedInAt/checkedInBy = ครั้งแรก (ไม่ทับ) · ล้มไม่แตะแถว
//      ผู้แพ้แข่ง: maxEntries 1 ⇒ {ok:false, reason:"ตั๋วนี้เพิ่งถูกเช็คอินไปแล้ว", code:"ALREADY"} · maxEntries n > 1 ⇒ {ok:false, reason:"ใช้ครบ n ครั้งแล้ว", code:"ALREADY"}
//      validFrom > now ⇒ NOT_YET · now >= validTo ⇒ EXPIRED (ปลายเปิด) · ออเดอร์ไม่ PAID ⇒ UNPAID · VOID ⇒ VOID
// SN-9 checkInAs(ctx {tenantId, actorUserId}, {unitId, code, eventId?}) (D10): สำเร็จ {ok:true, admission:{code, typeName, buyerName, eventName, entries, maxEntries, validTo}} (คีย์ตรงชุด)
//      ล้มที่มีตั๋ว ⇒ {ok:false, code, reason, admission:{validFrom, validTo, entries, maxEntries, firstCheckedInAt}} (คีย์ตรงชุด · ไม่มี "เข้าครั้งล่าสุด" QA3-3) · NOT_FOUND ไม่มี admission
//      checkedInBy = actorUserId · ไม่มี audit/outbox ใหม่จากเช็กอิน (OC-7)
// SN-10 D15: eventSummary(...).checkedIn = ตั๋วไม่ VOID ที่ status='CHECKED_IN' OR entries >= 1 · loadTicketEventVM summary.checkedIn ตัวเดียวกัน
//
// ═══ OC — จุดที่ใบไม่ชัด · ทางที่เลือก (ปลอดภัยกว่า) · [ทางเลือกอื่น] ═══
// OC-1 ฟิกซ์เจอร์อีเวนต์ OPEN_DATED สร้างด้วย createEvent เดิม + SQL (saleMode · endsAt · ช่วงเพิ่ม + แถว (type,"*") · validDays/maxEntries) — ไม่พึ่งโค้ด a3 · ข้อ a3-2 ตั้ง maxEntries/validFrom/validTo บนตั๋ว SESSION ด้วย SQL (แยกจาก a3-1)
//      [อื่น: สร้างผ่าน createEventAs ทุกข้อ ⇒ ข้อ a3-2 ทั้งหมดผูกกับ a3-1]
// OC-2 ข้อ "สร้างช่วงอดีต/ทับ/cutoff" ใช้เวลาจริง (คำสั่ง a2 ไม่รับ now) · ข้อขอบวัน (23:50 · ข้ามเดือน · endsAt 00:00 · ตัวอย่างภาพ 26) ใช้เส้น sellable ที่รับ ctx.now — ไม่ขึ้นกับวันที่รัน
// OC-3 createOrder เดิมบน OPEN_DATED หลังเวลาปิดขาย/หลังช่วง: ใบไม่ระบุข้อความ ⇒ ตรวจรูป {ok:false, reason:string} สองคีย์ + ไม่เขียน [อื่น: ตรึงข้อความ "ปิดการขายแล้ว"]
// OC-4 sellable ใช้ ctx.now ทั้งตรวจปิดขาย/validityOf/งวดเลขออเดอร์ [อื่น: นาฬิกาจริง — ข้อ O-10 จะผูกวันที่รัน]
// OC-5 checkIn รับ opts.now (SN-8) เพื่อทดสอบขอบ validFrom/validTo ตรงมิลลิวินาที [อื่น: นาฬิกาจริง ± ระยะเผื่อ — ทดสอบปลายเปิดตรงตัวไม่ได้]
// OC-6 ตั๋ว maxEntries > 1 ที่ใช้ครบแล้ว (status CHECKED_IN) สแกนอีก ⇒ ทางอ่านก่อนเดิม code ALREADY (ข้อความเดิม "ตั๋วนี้เช็คอินไปแล้ว …") — ข้อสอบตรวจ code + entries ไม่เพิ่ม · ข้อความ "ใช้ครบ n ครั้งแล้ว" ตรวจเฉพาะผู้แพ้แข่ง (ตามใบ §8.2.5)
//      [อื่น: ตั๋วหลายครั้งตอบ "ใช้ครบ n ครั้งแล้ว" ทุกกรณี]
// OC-7 ใบไม่มี audit/outbox ของเช็กอิน ⇒ ข้อสอบตรึง "ไม่มีแถว AuditLog/OutboxEvent ใหม่จากเช็กอิน" · ร่องรอย = checkedInBy/checkedInAt ครั้งแรก [อื่น: บังคับ audit ticket.admission.checkIn ต่อครั้ง — ขยายขอบเขต]
// OC-8 ส่ง maxEntries:1 / validDays:null บนอีเวนต์ SESSION (= ค่าเริ่ม) — ใบไม่ชัด ⇒ ไม่ทดสอบ · ข้อสอบส่งเฉพาะค่า ≠ ค่าเริ่ม ⇒ MODE_SESSION
// OC-9 validityPreview ต่อประเภทเมื่ออีเวนต์มีหลายช่วง — ใบไม่ชัดว่าเทียบช่วงไหน ⇒ ทดสอบเฉพาะอีเวนต์ช่วงเดียว
// OC-10 (มติผู้คุม 19 ธ.ค. · ORACLE-EDIT) sellable quote ตอนสวิตช์ปิด = FORBIDDEN details.reason OPEN_DATED_NOT_ENABLED (ตรึง · ไม่รับ "ผ่าน" อีก) · hold/confirm/reserveInTx ต้อง FORBIDDEN ด้วยตัวเอง
// OC-11 "คืนเงิน" ในรอบนี้ = ยกเลิกออเดอร์ PAID ด้วย cancelOrderAs (wasPaid) — จำนวนเงินคืนเป็นของ K6 ไม่ทดสอบ · "หมดอายุไม่คืนเงิน" = หลัง validTo ไม่มีอะไรเปลี่ยนเอง (ออเดอร์ PAID · ยอดเท่าเดิม · ไม่มี outbox/บิล void) แม้รันตัวกวาด
// OC-12 จังหวะผู้รอ: ตัวกระตุ้นฝั่งข้อสอบ (AFTER UPDATE/INSERT เฉพาะแถวฟิกซ์เจอร์) เรียก pg_advisory_xact_lock(คีย์ของข้อสอบ) ที่ตัวขวางถือ ⇒ A ค้าง "หลังได้ล็อก" · B ต้องเห็น wait_event_type='Lock' ที่ถูก A ขวาง
//      ลำดับ commit ที่สอง = A ล้มหลังได้ล็อก (ตัวกระตุ้นใช้ sequence ชั่วคราวให้ล้มเฉพาะครั้งแรก) · ไม่ใช้การหน่วงเวลาตัดสิน
// OC-13 SESSION_OVERLAP ไม่นับช่วง CANCELLED (ใบ) · startsAt ซ้ำกับช่วงที่ยกเลิกยังติด unique (eventId,startsAt) เดิม ⇒ ข้อสอบใช้เวลาเริ่มต่างกัน
//
// 🔴 ร้านชั่วคราว slug `trips-k12a3-*` ลบใน finally · ตัวกระตุ้น/ฟังก์ชัน/sequence ชั่วคราว `_qc_k12a3_*` ลบใน finally · exit FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.2a3.mts
import { randomBytes, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.2a3";
loadTripsQcEnv(LABEL);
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
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 400); } catch { return String(v); } };
const ok = (c: unknown, why: string): void => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const nb = (what: string): never => { throw new NotBuilt(what); };
const ONLY = (process.env.K12_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (ONLY.length && !id.startsWith("PC-") && !ONLY.some((p) => id === p || id.startsWith(`${p}-`))) { record(id, name, "SKIP", "K12_ONLY"); return; }
  try { await fn(); record(id, name, "PASS", ""); }
  catch (e) { record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `k12a3_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck12a3${hex(6)}`;
const SLUG = "trips-k12a3-", EMAIL_PREFIX = "trips-k12a3-";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const DAY = 86_400_000, TH = 7 * 3_600_000;
const thDay = (d: Date) => Math.floor((d.getTime() + TH) / DAY);
const thMid = (day: number) => new Date(day * DAY - TH);
const ymdOf = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
const thaiDate = (d: Date) => ymdOf(thDay(d));
const isoOf = (v: unknown): unknown => (v instanceof Date ? v.toISOString() : typeof v === "string" && Number.isFinite(Date.parse(v)) && /T/.test(v) ? new Date(v).toISOString() : v);
const periodOf = (d: Date) => { const s = thaiDate(d); return `${String((Number(s.slice(0, 4)) + 543) % 100).padStart(2, "0")}${s.slice(5, 7)}`; };
/** oracle อิสระของสูตรวัน (ใบ §8.2 · validity.ts หัวไฟล์) — PC-4 เทียบกับ validityOf จริง */
const expectValidity = (now: Date, startsAt: Date, endsAt: Date | null, validDays: number | null) => {
  const D = thDay(now), F = thDay(startsAt), L = endsAt ? thDay(new Date(endsAt.getTime() - 1)) : F;
  const s = Math.max(D, F); if (s > L) return null;
  const last = validDays === null ? L : Math.min(s + validDays - 1, L);
  return { validFrom: thMid(s).toISOString(), validTo: thMid(last + 1).toISOString(), lastDay: ymdOf(last) };
};
const OD_KEY = "ticket.sell.openDatedEnabled";
const OD_TH = "ร้านยังไม่เปิดขายตั๋วไม่ระบุวัน";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 40 });
const q = async <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
const pgCode = (e: unknown): string => String((asRec(e) ?? {}).code ?? "");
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

// ── ผู้รอล็อก (แบบชุด a3-0/a2) ──
type Blocker = { pid: number; release: (how?: "COMMIT" | "ROLLBACK") => Promise<void> };
async function blocker(sql: string, params: unknown[]): Promise<Blocker> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  await c.query("BEGIN"); await c.query(sql, params);
  const pid = Number((await c.query<{ p: number }>("SELECT pg_backend_pid() AS p")).rows[0].p); let done = false;
  return { pid, release: async (how = "COMMIT") => { if (done) return; done = true; await c.query(how).catch(() => undefined); await c.end().catch(() => undefined); } };
}
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => { let t: NodeJS.Timeout | undefined; try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วิ`)), ms); })]); } finally { if (t) clearTimeout(t); } };
const isDeadlock = (r: unknown) => /40P01|deadlock/i.test(fmt(r));
const advKey = () => 900_000_000 + Math.floor(Math.random() * 99_999_999);
const advBlocker = async (key: number) => blocker(`SELECT pg_advisory_xact_lock($1::bigint)`, [key]);
/** ผู้รอ advisory (granted=false) ของคีย์นี้ · คืน pid — = ธุรกรรมที่ "ค้างหลังได้ล็อกแถวแล้ว" (ตัวกระตุ้นของข้อสอบ) */
const advWaiters = async (n: number, ms: number, objid: number): Promise<number[]> => {
  const t0 = Date.now(); let pids: number[] = [];
  while (Date.now() - t0 < ms) {
    pids = (await q<{ pid: number }>(`SELECT DISTINCT l.pid FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid WHERE l.locktype = 'advisory' AND NOT l.granted AND a.datname = current_database() AND l.objid = $1::bigint`, [objid])).map((r) => r.pid);
    if (pids.length >= n) break; await sleep(20);
  }
  return pids;
};
/** ผู้รอล็อก (pg_stat_activity.wait_event_type = 'Lock') ที่ถูก pid นี้ขวาง — ข้อบังคับ §1 */
const blockedBy = async (pid: number, n = 1, ms = 10_000): Promise<number[]> => {
  const t0 = Date.now(); let r: number[] = [];
  while (Date.now() - t0 < ms) { r = (await q<{ pid: number }>(`SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND $1 = ANY(pg_blocking_pids(pid))`, [pid])).map((x) => x.pid); if (r.length >= n) break; await sleep(20); }
  return r;
};

// ── สูตรอิสระ I-1 / I-1c + ตัวตรวจสมดุล (ตัวช่วยเดิมของชุด k1.x · คัดจาก qc-trips-k1.2a3-0) ──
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
  const bad: string[] = []; const copy = new Map<string, number>(); let rows = 0;
  for (const s of await q<{ id: string; sold: number; held: number; tenantId: string; unitId: string }>(`SELECT id, sold, held, "tenantId", "unitId" FROM "TicketSession" WHERE "eventId" = $1`, [eventId])) {
    let ss = 0, sh = 0;
    for (const r of await q<QRow>(`SELECT * FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [s.id])) {
      rows++;
      if (r.channel !== "*" && !GROUPS.includes(r.channel)) { bad.push(`ชื่อดิบ ${r.channel}`); continue; }
      const x = (await q<{ sold: number; held: number }>(I1C_SQL, [s.tenantId, s.unitId, s.id, r.ticketTypeId, r.channel === "*" ? null : r.channel]))[0];
      if (r.sold !== x.sold || r.held !== x.held) bad.push(`${s.id.slice(-5)} ${r.ticketTypeId ? "t" : "all"}/${r.channel} ${r.sold}/${r.held} ≠ ${x.sold}/${x.held}`);
      if (r.channel === "*" && r.ticketTypeId) { ss += r.sold; sh += r.held; copy.set(r.ticketTypeId, (copy.get(r.ticketTypeId) ?? 0) + r.sold + r.held); }
    }
    if (s.sold !== ss || s.held !== sh) bad.push(`session ${s.id.slice(-5)} ${s.sold}/${s.held} ≠ Σ ${ss}/${sh}`);
  }
  for (const [t, n] of copy) { const v = (await q<{ sold: number }>(`SELECT sold FROM "TicketType" WHERE id = $1`, [t]))[0]?.sold; if (v !== n) bad.push(`สำเนา ${v} ≠ ${n}`); }
  if (rows === 0) bad.push("ไม่มีแถวตัวนับให้ตรวจ (ฟิกซ์เจอร์ผิด)");
  return bad;
}

let exitCode = 1;
const appMods: Rec[] = [];
const dropSql: string[] = [];
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SET = await tryImport("@/lib/core/settings");
  const SYS = await tryImport("@/lib/modules/system/service");
  const JOBS = await tryImport("@/lib/modules/ticket/jobs");
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n] ?? FAC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "VOID", v: fmt(r) }; } catch (e) { if (e instanceof AssertFail || e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const svc = (n: string, ...a: unknown[]) => call(svcFn(n), ...a);
  const getDef = (k: string) => asRec((SET.mod?.getDef as AnyFn | undefined)?.(k));
  const BUILT_A31 = !!getDef(OD_KEY);
  const needA31 = () => { if (!BUILT_A31) nb(`ยังไม่มีคีย์ ${OD_KEY} (a3-1)`); };
  let BUILT_A32 = false; // ตั้งหลังฟิกซ์เจอร์: checkIn เพิ่ม entries แล้วหรือยัง
  const needA32 = () => { if (!BUILT_A32) nb("checkIn ยังไม่นับ entries (a3-2)"); };
  const sellable = (): Rec => { const s = asRec(FAC.mod?.ticketSellable); if (!s) throw new AssertFail("ไม่มี ticketSellable"); return s as Rec; };
  const sm = async (m: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await (sellable()[m] as AnyFn).apply(sellable(), a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const reasonOf = (r: Rec) => String(r.reason ?? asRec(r.details)?.reason ?? "");
  const codeR = (r: Rec, code: string, w: string) => ok(r.ok === false && r.code === code, `${w}: ต้อง ${code} ได้ ${fmt(r)}`);
  const vr = (r: Rec, reason: string, w: string) => { codeR(r, "VALIDATION", w); eq(reasonOf(r), reason, `${w} reason`); };
  const fbd = (r: Rec, w: string) => ok(r.ok === false && r.code === "FORBIDDEN" && reasonOf(r) === "OPEN_DATED_NOT_ENABLED", `${w}: ต้อง FORBIDDEN OPEN_DATED_NOT_ENABLED ได้ ${fmt(r)}`);

  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "ฐานต่อได้ · seed · โมดูล ticket/service + facade + settings + system + jobs โหลดได้", async () => {
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "seed");
    ok(SVC.mod && FAC.mod && SET.mod && SYS.mod && JOBS.mod, `${SVC.err} ${FAC.err} ${SET.err} ${SYS.err} ${JOBS.err}`);
  });

  // ── ร้าน/หน่วย/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB");
  const uA = rid("uA"), uOD = rid("uOD"), uOD2 = rid("uOD2"), uPos = rid("uPos"), uO = rid("uO"), uB = rid("uB"), uBk = rid("uBk");
  let setupErr = ""; const U: Record<string, string> = {}; let posA = "";
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id, name: `ทดสอบ K1.2a3 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, type, tag] of [[uA, tA, "TICKET", "a"], [uOD, tA, "TICKET", "od"], [uOD2, tA, "TICKET", "od2"], [uPos, tA, "TICKET", "pos"], [uO, tA, "TICKET", "o"], [uB, tB, "TICKET", "b"], [uBk, tA, "BOOKING", "bk"]] as const)
      await insertRow("BusinessUnit", { id, tenantId: t, type, name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    const P = (...k: string[]) => Object.fromEntries(k.map((x) => [x, true]));
    const users: [string, string, string, string[], Rec][] = [["oa", tA, "OWNER", ["*"], {}], ["ob", tB, "OWNER", ["*"], {}], ["none", tA, "STAFF", ["*"], {}],
      ["ci", tA, "STAFF", ["*"], P("ticket.checkin.scan")], ["oc", tA, "STAFF", ["*"], P("ticket.order.create")], ["tc", tA, "STAFF", ["*"], P("ticket.type.create")],
      ["td", tA, "STAFF", ["*"], P("ticket.type.delete")], ["evc", tA, "STAFF", ["*"], P("ticket.event.create")], ["ses", tA, "STAFF", ["*"], P("ticket.session.edit")],
      ["sedit", tA, "STAFF", ["*"], P("ticket.settings.edit")], ["smoney", tA, "STAFF", ["*"], P("ticket.settings.money")], ["ci2", tA, "STAFF", ["*"], P("ticket.checkin.scan")]];
    for (const [tag, tenantId, role, access, perms] of users) {
      const id = rid(`u${tag}`); U[tag] = id;
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId, role, unitAccess: JSON.stringify(access), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    }
    const sys = SYS.mod ?? {};
    posA = String(asRec(await (sys.createSystem as AnyFn)(tA, "POS", "POS ตั๋ว K12A3"))?.id ?? "");
    await (sys.linkUnit as AnyFn)(tA, posA, uPos);
    ok(posA, "ระบบ POS");
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, setupErr);
  const C = (unitId: string, tenantId = tA) => ({ tenantId, unitId });
  const as = (u = "oa", t = tA) => ({ tenantId: t, actorUserId: U[u] });
  const NOW = new Date(); const TDAY = thDay(NOW);
  const T0 = new Date(Math.ceil((Date.now() + 2 * 3600_000) / 60_000) * 60_000);
  const START = new Date(Date.UTC(new Date(T0.getTime() + 30 * DAY).getUTCFullYear(), new Date(T0.getTime() + 30 * DAY).getUTCMonth(), new Date(T0.getTime() + 30 * DAY).getUTCDate(), 3, 0, 0));
  /** ช่วงอนาคต / ช่วงที่เริ่มแล้วแต่ยังไม่จบ (วันไทย 00:00) */
  const WF: [Date, Date] = [thMid(TDAY + 40), thMid(TDAY + 130)];
  const WR: [Date, Date] = [thMid(TDAY - 10), thMid(TDAY + 20)];
  type Ev = { id: string; types: string[]; s: string; ss: string[] };
  const sessIds = async (eventId: string) => (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 ORDER BY "startsAt", id`, [eventId])).map((r) => r.id);
  /** อีเวนต์ SESSION (เส้นเดิม) */
  const mkEvent = async (unitId: string, name: string, types: { name: string; quota: number; price?: number }[] = [], publish = true, startAt = START, tenantId = tA): Promise<Ev> => {
    const ctx = C(unitId, tenantId);
    const ev = asRec(await svcFn("createEvent")(ctx, { name, startAt, endAt: addMin(startAt, 120) })) ?? {};
    const ids: string[] = []; for (const t of types) ids.push(String((asRec(await svcFn("addTicketType")(ctx, String(ev.id), { name: t.name, priceSatang: t.price ?? 10_000, quota: t.quota })) ?? {}).id));
    if (publish) await svcFn("publishEvent")(ctx, String(ev.id));
    const ss = await sessIds(String(ev.id)); return { id: String(ev.id), types: ids, s: ss[0] ?? "", ss };
  };
  const fx = (unitId: string, name: string, quota = 20, price = 10_000) => mkEvent(unitId, name, [{ name, quota, price }]);
  /** OC-1: อีเวนต์ OPEN_DATED ด้วยเส้นเดิม + SQL — ช่วงแรกเป็นรอบเริ่มต้น · ช่วงเพิ่ม INSERT + แถว (type,"*") quota = TicketType.quota */
  type TSpec = { name: string; quota: number; price?: number; validDays?: number | null; maxEntries?: number };
  const mkOD = async (unitId: string, name: string, wins: [Date, Date][], types: TSpec[], publish = true, tenantId = tA): Promise<Ev> => {
    const ctx = C(unitId, tenantId);
    const ev = asRec(await svcFn("createEvent")(ctx, { name, startAt: wins[0][0], endAt: wins[0][1] })) ?? {}; const id = String(ev.id);
    await pool.query(`UPDATE "TicketEvent" SET "saleMode" = 'OPEN_DATED' WHERE id = $1`, [id]);
    await pool.query(`UPDATE "TicketSession" SET "endsAt" = $2 WHERE "eventId" = $1`, [id, wins[0][1]]);
    const ids: string[] = [];
    for (const t of types) {
      const tid = String((asRec(await svcFn("addTicketType")(ctx, id, { name: t.name, priceSatang: t.price ?? 10_000, quota: t.quota })) ?? {}).id); ids.push(tid);
      await pool.query(`UPDATE "TicketType" SET "validDays" = $2, "maxEntries" = $3 WHERE id = $1`, [tid, t.validDays ?? null, t.maxEntries ?? 1]);
    }
    for (const [a, b] of wins.slice(1)) {
      const sid = rid("s");
      await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "endsAt", "localDate", status, sold, held, reserved, version, "updatedAt")
        VALUES ($1, $2, $3, $4, $5, $6, ((($5)::timestamp AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date, 'OPEN', 0, 0, 0, 0, now())`, [sid, tenantId, unitId, id, a, b]);
      for (const t of ids) await pool.query(`INSERT INTO "TicketChannelQuota" (id, "tenantId", "unitId", "sessionId", "ticketTypeId", channel, quota, sold, held, "updatedAt")
        VALUES ($1, $2, $3, $4, $5, '*', (SELECT quota FROM "TicketType" WHERE id = $5), 0, 0, now())`, [rid("q"), tenantId, unitId, sid, t]);
    }
    if (publish) await svcFn("publishEvent")(ctx, id);
    const ss = await sessIds(id); return { id, types: ids, s: ss[0] ?? "", ss };
  };
  const BUYER = "ผู้ซื้อลับ K12A3";
  const order = (ctx: Rec, eventId: string, lines: [string, number][], extra: Rec = {}) => svc("createOrder", ctx, { eventId, buyerName: BUYER, lines: lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })), ...extra });
  const orderAs = (u: string, unitId: string, eventId: string, lines: [string, number][], extra: Rec = {}) => svc("createOrderAs", as(u), { unitId, eventId, buyerName: BUYER, lines: lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })), ...extra });
  const sell = (u: string, unitId: string, ev: Ev, qty: number, extra: Rec = {}) => svc("sellAtCounterAs", as(u), { unitId, eventId: ev.id, requestId: randomUUID(), buyerName: BUYER, lines: [{ ticketTypeId: ev.types[0], qty }], paid: false, ...extra });
  const sctx = (unitId: string, now: Date = T0, ch = "COUNTER", tenantId = tA) => ({ tenantId, unitId, channel: ch, actor: { kind: "STAFF", userId: U.oa ?? "x" }, now, locale: "th" });
  const line = (unitId: string, eventId: string, slotId: string, pax: [string, number][]) => ({ productKind: "TICKET", unitId, productId: eventId, slotId, pax: pax.map(([paxTypeId, qty]) => ({ paxTypeId, qty })) });
  const holdOf = async (ctx: Rec, lines: Rec[]) => { const qq = await sm("quote", ctx, { lines }); const quoteId = String(asRec(qq.value)?.quoteId ?? ""); const h = await sm("hold", ctx, { quote: { lines }, quoteId, idempotencyKey: ikey() }); return { qq, quoteId, h, holdId: String((asRec(h.value)?.holdIds as unknown[] | undefined)?.[0] ?? "") }; };
  const confirmOf = (ctx: Rec, holdId: string, quoteId: string) => sm("confirm", ctx, { holdIds: [holdId], idempotencyKey: ikey(), quoteId, booker: { name: "ผู้จอง" }, pay: { method: "PAY_NOW" } });
  type AdmRow = { id: string; code: string; status: string; entries: number; maxEntries: number; validFrom: Date | null; validTo: Date | null; checkedInAt: Date | null; checkedInBy: string | null; priceSatang: number };
  const adms = async (orderId: unknown) => q<AdmRow>(`SELECT id, code, status::text status, entries, "maxEntries", "validFrom", "validTo", "checkedInAt", "checkedInBy", "priceSatang" FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY id`, [String(orderId)]);
  const adm = async (id: string) => (await q<AdmRow>(`SELECT id, code, status::text status, entries, "maxEntries", "validFrom", "validTo", "checkedInAt", "checkedInBy", "priceSatang" FROM "TicketAdmission" WHERE id = $1`, [id]))[0];
  const ord = async (id: unknown) => (await q<{ status: string; totalSatang: number; orderNo: string; sessionId: string | null }>(`SELECT status::text AS status, "totalSatang", "orderNo", "sessionId" FROM "TicketOrder" WHERE id = $1`, [String(id)]))[0];
  const sess = async (id: string) => (await q<{ sold: number; held: number; status: string; startsAt: Date; endsAt: Date | null; cutoffAt: Date | null }>(`SELECT sold, held, status, "startsAt", "endsAt", "cutoffAt" FROM "TicketSession" WHERE id = $1`, [id]))[0];
  const ordersOf = async (eventId: string) => (await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketOrder" WHERE "eventId" = $1`, [eventId]))[0].n;
  const audits = async (action: string, since: Date, tenantId = tA) => q<{ actorType: string; actorId: string | null; targetId: string | null; after: unknown }>(`SELECT "actorType"::text AS "actorType", "actorId", "targetId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 AND "createdAt" >= $3 ORDER BY "createdAt", id`, [tenantId, action, since]);
  /** ภาพรวมร้าน A: อีเวนต์/ประเภท/รอบ/แถว/ออเดอร์/ตั๋ว (+entries/validTo)/hold/บิล/outbox/audit/SellCounter */
  const snapT = async (tenantId = tA) => JSON.stringify(await q(`SELECT
      (SELECT md5(coalesce(string_agg(id || status || name || "saleMode" || coalesce("archivedAt"::text, '-') || "startAt"::text || coalesce("endAt"::text, '-'), ',' ORDER BY id), '')) FROM "TicketEvent" WHERE "tenantId" = $1) ev,
      (SELECT md5(coalesce(string_agg(id || name || quota || sold || active || "priceSatang" || coalesce("validDays", -1) || "maxEntries", ',' ORDER BY id), '')) FROM "TicketType" WHERE "tenantId" = $1) ty,
      (SELECT md5(coalesce(string_agg(id || status || sold || held || coalesce(capacity, -1) || "startsAt"::text || coalesce("endsAt"::text, '-') || coalesce("cutoffAt"::text, '-'), ',' ORDER BY id), '')) FROM "TicketSession" WHERE "tenantId" = $1) se,
      (SELECT md5(coalesce(string_agg(id || channel || quota || sold || held, ',' ORDER BY id), '')) FROM "TicketChannelQuota" WHERE "tenantId" = $1) qu,
      (SELECT md5(coalesce(string_agg(id || status || "totalSatang", ',' ORDER BY id), '')) FROM "TicketOrder" WHERE "tenantId" = $1) od,
      (SELECT md5(coalesce(string_agg(id || status || entries || "maxEntries" || coalesce("validTo"::text, '-') || coalesce("checkedInBy", '-'), ',' ORDER BY id), '')) FROM "TicketAdmission" WHERE "tenantId" = $1) ad,
      (SELECT md5(coalesce(string_agg(id || status, ',' ORDER BY id), '')) FROM "TicketHold" WHERE "tenantId" = $1) ho,
      (SELECT md5(coalesce(string_agg(id || status, ',' ORDER BY id), '')) FROM "PosSale" WHERE "tenantId" = $1) ps,
      (SELECT count(*) FROM "OutboxEvent" WHERE "tenantId" = $1) ob,
      (SELECT count(*) FROM "AuditLog" WHERE "tenantId" = $1) au,
      (SELECT md5(coalesce(string_agg(series || period || seq, ',' ORDER BY series, period), '')) FROM "SellCounter" WHERE "tenantId" = $1) sc`, [tenantId]));
  /** ภาพรวมเฉพาะอีเวนต์เดียว (ORACLE-EDIT 19 ธ.ค. · M-2): อีเวนต์/ประเภท/รอบ/แถว/ออเดอร์/ตั๋ว/hold ของอีเวนต์ + บิล/outbox/audit ที่อ้างออเดอร์หรืออีเวนต์นี้ — ไม่ขึ้นกับข้ออื่นในร้าน */
  const snapE = async (eventId: string) => JSON.stringify(await q(`WITH o AS (SELECT id FROM "TicketOrder" WHERE "eventId" = $1), s AS (SELECT id FROM "TicketSession" WHERE "eventId" = $1) SELECT
      (SELECT md5(coalesce(string_agg(id || status || name || "saleMode" || coalesce("archivedAt"::text, '-'), ',' ORDER BY id), '')) FROM "TicketEvent" WHERE id = $1) ev,
      (SELECT md5(coalesce(string_agg(id || quota || sold || active || "priceSatang", ',' ORDER BY id), '')) FROM "TicketType" WHERE "eventId" = $1) ty,
      (SELECT md5(coalesce(string_agg(id || status || sold || held || coalesce("endsAt"::text, '-') || coalesce("cutoffAt"::text, '-'), ',' ORDER BY id), '')) FROM "TicketSession" WHERE "eventId" = $1) se,
      (SELECT md5(coalesce(string_agg(id || channel || quota || sold || held, ',' ORDER BY id), '')) FROM "TicketChannelQuota" WHERE "sessionId" IN (SELECT id FROM s)) qu,
      (SELECT md5(coalesce(string_agg(id || status || "totalSatang" || coalesce("paidAt"::text, '-'), ',' ORDER BY id), '')) FROM "TicketOrder" WHERE "eventId" = $1) od,
      (SELECT md5(coalesce(string_agg(id || status || entries || "maxEntries" || coalesce("validTo"::text, '-') || coalesce("checkedInBy", '-'), ',' ORDER BY id), '')) FROM "TicketAdmission" WHERE "eventId" = $1) ad,
      (SELECT md5(coalesce(string_agg(id || status, ',' ORDER BY id), '')) FROM "TicketHold" WHERE "sessionId" IN (SELECT id FROM s)) ho,
      (SELECT count(*) FROM "PosSale" WHERE "idempotencyKey" IN (SELECT 'ticket-sale-' || id FROM o)) ps,
      (SELECT count(*) FROM "OutboxEvent" WHERE EXISTS (SELECT 1 FROM o WHERE "OutboxEvent"."idempotencyKey" LIKE '%' || o.id || '%' OR "OutboxEvent".payload::text LIKE '%' || o.id || '%')) ob,
      (SELECT count(*) FROM "AuditLog" WHERE "targetId" = $1 OR "targetId" IN (SELECT id FROM o) OR EXISTS (SELECT 1 FROM o WHERE "AuditLog".after::text LIKE '%' || o.id || '%')) au`, [eventId]));
  /** ตัวกระตุ้นชั่วคราวฝั่งข้อสอบ (OC-12) · คืนตัวลบ */
  const trig = async (tag: string, table: string, timing: string, when: string, body: string) => {
    const fn = `_qc_k12a3_f${tag}_${STAMP}`, tg = `_qc_k12a3_t${tag}_${STAMP}`;
    await pool.query(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN ${body}; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER "${tg}" ${timing} ON "${table}" FOR EACH ROW WHEN (${when}) EXECUTE FUNCTION "${fn}"()`);
    const drop = [`DROP TRIGGER IF EXISTS "${tg}" ON "${table}"`, `DROP FUNCTION IF EXISTS "${fn}"()`]; dropSql.push(...drop);
    return async () => { for (const s of drop) await pool.query(s).catch(() => undefined); };
  };
  /** sequence ชั่วคราว: ตัวกระตุ้น "ล้มเฉพาะครั้งแรก" (ลำดับ commit ที่สอง · OC-12) */
  const seqOnce = async (tag: string) => { const n = `_qc_k12a3_q${tag}_${STAMP}`; await pool.query(`CREATE SEQUENCE "${n}"`); dropSql.push(`DROP SEQUENCE IF EXISTS "${n}"`); return n; };
  const lit = (s: string) => `'${s.replace(/'/g, "")}'`;
  const setSw = async (unitId: string, on: boolean, tenantId = tA, owner = "oa") => {
    needA31();
    const w = asRec(await (SET.mod?.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[owner] }, { tenantId }, [{ key: OD_KEY, scope: "UNIT", scopeId: unitId, value: on }], { ackLegalWarn: true })) ?? {};
    ok(w.ok === true, `ตั้งสวิตช์ ${unitId.slice(-6)}=${on}: ${fmt(w)}`);
  };
  let odReady = false;
  const odOn = async () => { needA31(); if (!odReady) { await setSw(uOD, true); await setSw(uPos, true); odReady = true; } };
  const paidTicket = async (unitId: string, ev: Ev, qty = 1, extra: Rec = {}) => { const o = await order(C(unitId), ev.id, [[ev.types[0], qty]], { markPaid: true, ...extra }); ok(o.ok === true, `ขาย ${fmt(o)}`); const a = await adms(o.orderId); ok(a.length === qty, `ตั๋ว ${a.length}`); return { orderId: String(o.orderId), a }; };
  const ci = (unitId: string, code: string, opts: Rec = {}) => svc("checkIn", C(unitId), code, { userId: U.ci, ...opts });

  // ── ตรวจว่า a3-2 สร้างแล้วหรือยัง (checkIn นับ entries) ──
  try { if (!setupErr) { const ev = await fx(uA, "DETECT"); const t = await paidTicket(uA, ev); await ci(uA, t.a[0].code); BUILT_A32 = (await adm(t.a[0].id)).entries === 1; } } catch (e) { console.log(`  ⚠️ ตรวจ a3-2: ${errMsg(e)}`); }
  console.log(`  ℹ️ a3-1 (คีย์สวิตช์) ${BUILT_A31 ? "มีแล้ว" : "ยังไม่มี"} · a3-2 (entries) ${BUILT_A32 ? "มีแล้ว" : "ยังไม่มี"}`);

  await st("PC-2", "ตัวตรวจสมดุลอิสระจับตัวกลายพันธุ์ได้ · ผู้รอล็อกจริงเห็นใน pg_stat_activity (wait_event_type=Lock ถูกตัวขวางกั้น)", async () => {
    needSetup(); const ev = await fx(uA, "PC2", 9); ok((await order(C(uA), ev.id, [[ev.types[0], 2]])).ok === true, "ขาย");
    eq(await balance(ev.id), [], "ก่อน"); await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold + 1 WHERE "sessionId" = $1`, [ev.s]); ok((await balance(ev.id)).length >= 2, "จับไม่ได้"); await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold - 1 WHERE "sessionId" = $1`, [ev.s]);
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); let w: number[] = [];
    try { const p = order(C(uA), ev.id, [[ev.types[0], 1]]); w = await blockedBy(b.pid, 1, 8000); await b.release(); ok((await withTimer(p, 30_000, "PC-2")).ok === true, "ขายหลังปล่อย"); } finally { await b.release(); }
    ok(w.length >= 1, "ไม่เห็นผู้รอ"); eq(await balance(ev.id), [], "หลัง");
  });
  await st("PC-3", "ตัวควบคุมจังหวะเช็กอิน (OC-12) บนตั๋ว maxEntries 1: A ค้างหลัง UPDATE (advisory) · B รอแถว (Lock · ถูก A ขวาง) ⇒ ลำดับ 1 A commit: A สำเร็จ B = {ok:false, reason:\"ตั๋วนี้เพิ่งถูกเช็คอินไปแล้ว\", code:\"ALREADY\"} · ลำดับ 2 A ล้มหลังได้ล็อก: B สำเร็จ · ไม่มี 40P01", async () => {
    needSetup(); const got: unknown[] = [];
    for (const variant of ["commit", "abort"]) {
      const ev = await fx(uA, `PC3${variant}`); const t = await paidTicket(uA, ev); const a = t.a[0]; const K = advKey(); const b = await advBlocker(K);
      const sq = variant === "abort" ? await seqOnce(`pc3`) : "";
      const body = variant === "abort" ? `IF nextval('"${sq}"') = 1 THEN PERFORM pg_advisory_xact_lock(${K}::bigint); RAISE EXCEPTION 'QC_ABORT_A'; END IF` : `PERFORM pg_advisory_xact_lock(${K}::bigint)`;
      const drop = await trig(`pc3${variant}`, "TicketAdmission", "AFTER UPDATE", `NEW.id = ${lit(a.id)}`, body);
      let wa: number[] = [], wb: number[] = [], rs: Rec[] = [];
      try { const pa = ci(uA, a.code); wa = await advWaiters(1, 10_000, K); const pb = ci(uA, a.code, { userId: U.ci2 }); wb = wa.length ? await blockedBy(wa[0]) : []; await b.release(); rs = await withTimer(Promise.all([pa, pb]), 30_000, "PC-3"); } finally { await b.release(); await drop(); }
      got.push([variant, wa.length >= 1, wb.length >= 1, rs.some(isDeadlock), variant === "commit" ? [rs[0].ok, rs[1]] : [rs[0].ok === "THROW" && /QC_ABORT_A/.test(String(rs[0].e)), rs[1].ok], (await adm(a.id)).status]);
    }
    eq(got, [["commit", true, true, false, [true, { ok: false, reason: "ตั๋วนี้เพิ่งถูกเช็คอินไปแล้ว", code: "ALREADY" }], "CHECKED_IN"], ["abort", true, true, false, [true, true], "CHECKED_IN"]], "สองลำดับ");
  });
  await st("PC-4", "oracle วันของข้อสอบ = validityOf จริง (a2v) ทุกกรณีขอบ + ตัวอย่างภาพ 26 ตรงตัว (ซื้อ 11 ธ.ค. · ช่วง 1 ม.ค.–31 มี.ค. · validDays 3 ⇒ validTo 2027-01-03T17:00Z)", async () => {
    const vo = FAC.mod?.validityOf as AnyFn | undefined; ok(typeof vo === "function", "ไม่มี validityOf");
    const cases: [string, string, string | null, number | null][] = [
      ["2026-12-11T05:00:00Z", "2026-12-31T17:00:00Z", "2027-03-31T17:00:00Z", 3], ["2027-02-28T16:50:00Z", "2027-01-31T17:00:00Z", "2027-02-28T17:00:00Z", 3],
      ["2027-02-27T03:00:00Z", "2027-01-31T17:00:00Z", "2027-03-31T17:00:00Z", 5], ["2027-02-10T03:00:00Z", "2027-01-31T17:00:00Z", "2027-03-01T17:00:00Z", null],
      ["2027-03-01T17:00:00Z", "2027-01-31T17:00:00Z", "2027-03-01T17:00:00Z", null], ["2027-01-15T10:00:00Z", "2027-01-15T03:00:00Z", null, 2], ["2027-02-01T00:00:00Z", "2027-01-31T17:00:00Z", "2027-02-01T05:00:00Z", 3650]];
    const bad: string[] = [];
    for (const [n, s, e, v] of cases) { const real = asRec(vo!({ now: new Date(n), startsAt: new Date(s), endsAt: e ? new Date(e) : null, validDays: v })); const got = real ? { validFrom: isoOf(real.validFrom), validTo: isoOf(real.validTo), lastDay: real.lastDay } : null; const exp = expectValidity(new Date(n), new Date(s), e ? new Date(e) : null, v); if (!isDeepStrictEqual(got, exp)) bad.push(`${n} ${fmt(got)} ≠ ${fmt(exp)}`); }
    eq(bad, [], "oracle"); eq(expectValidity(new Date("2026-12-11T05:00:00Z"), new Date("2026-12-31T17:00:00Z"), new Date("2027-03-31T17:00:00Z"), 3), { validFrom: "2026-12-31T17:00:00.000Z", validTo: "2027-01-03T17:00:00.000Z", lastDay: "2027-01-03" }, "ภาพ 26");
  });
  await st("PC-5", "ฟิกซ์เจอร์ OPEN_DATED ด้วย SQL (OC-1): saleMode · ช่วง 2 ช่วงมี endsAt · แถว (type,\"*\") ทุกช่วง · สมดุลครบ · ตั๋ว SESSION เดิม validFrom/validTo NULL maxEntries 1 entries 0", async () => {
    needSetup(); const ev = await mkOD(uA, "PC5", [WF, [WF[1], thMid(TDAY + 160)]], [{ name: "PC5", quota: 7, validDays: 3, maxEntries: 2 }]);
    eq([(await q<{ m: string }>(`SELECT "saleMode" m FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0].m, ev.ss.length, (await sess(ev.ss[0])).endsAt?.toISOString(), (await sess(ev.ss[1])).endsAt?.toISOString()], ["OPEN_DATED", 2, WF[1].toISOString(), thMid(TDAY + 160).toISOString()], "อีเวนต์/ช่วง");
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketChannelQuota" WHERE "sessionId" = ANY($1::text[]) AND channel = '*' AND quota = 7`, [ev.ss]))[0].n, 2, "แถว *"); eq(await balance(ev.id), [], "สมดุล");
    const r = await mkOD(uA, "PC5r", [WR, WF], [{ name: "PC5r", quota: 4 }]); eq([r.ss.length, (await sess(r.ss[0])).startsAt.toISOString(), (await sess(r.ss[0])).endsAt?.toISOString()], [2, WR[0].toISOString(), WR[1].toISOString()], "ช่วงที่เริ่มแล้ว"); eq(await balance(r.id), [], "สมดุล WR");
    const s = await fx(uA, "PC5s"); const t = await paidTicket(uA, s); eq(t.a.map((x) => [x.validFrom, x.validTo, x.maxEntries, x.entries]), [[null, null, 1, 0]], "ตั๋ว SESSION");
  });
  groupLine("PC");

  // ═══════════════ R. ค่าตั้ง (a3-1) ═══════════════
  console.log("\n── R: ค่าตั้งสวิตช์ OQ261 · อักษร TO · openDatedEnabled ──");
  await st("R-1", "SN-1: คีย์สวิตช์ bool · ชั้น UNIT · ค่าเริ่ม false ทุกแม่แบบ · แก้ได้ด้วย ticket.settings.money (MONEY) เท่านั้น · help มี OQ261 · ทะเบียน ticket 17 คีย์ · STAFF settings.edit แก้ไม่ได้ (NO_PERMISSION) · settings.money แก้ได้", async () => {
    needSetup(); needA31(); const d = getDef(OD_KEY) ?? {}; const dv = Object.values(asRec(d.defaults) ?? {});
    eq([d.type, d.chain, d.group, d.editPermission, d.sensitivity, dv.length >= 2 && dv.every((x) => x === false), /OQ261/.test(String(d.helpTh ?? ""))], ["bool", ["UNIT"], "sell", "ticket.settings.money", "MONEY", true, true], "นิยาม");
    eq(asArr((SET.mod?.listDefs as AnyFn)("ticket")).length, 17, "จำนวนคีย์ ticket");
    const w = (u: string, perms: Rec) => call(SET.mod?.setSettings as AnyFn, { role: "STAFF", unitAccess: ["*"], permissions: perms, userId: U[u] }, { tenantId: tA }, [{ key: OD_KEY, scope: "UNIT", scopeId: uOD2, value: true }], { ackLegalWarn: true });
    const r1 = await w("sedit", { "ticket.settings.edit": true }); ok(r1.ok !== true && /NO_PERMISSION/.test(fmt(r1)), `settings.edit ต้องไม่ผ่าน ${fmt(r1)}`);
    const r2 = await w("smoney", { "ticket.settings.money": true }); ok(r2.ok === true, `settings.money ${fmt(r2)}`); await setSw(uOD2, false);
  });
  await st("R-2", "SN-1: RESERVED_PREFIXES มี \"TO\" — ตั้ง ticket.sell.orderPrefix = TO ⇒ VALIDATION issues[0] {key, code INVALID_VALUE} · ค่าที่อ่านกลับไม่ใช่ TO (ไม่มีแถวค่าตั้ง) · รูปเดียวกันแต่ไม่สงวน (TQ) ตั้งได้ · TK ยังได้ (อ่านกลับ TK)", async () => {
    // ORACLE-EDIT (ผู้เขียนข้อสอบ 19 ธ.ค. 2569 · ตรวจซ้ำ a3): เดิมหา "TO" ในข้อความปฏิเสธ — แต่ setSettings คืน messageTh คงที่ของ INVALID_VALUE
    //   ("ค่าของ «…» อยู่นอกช่วงที่รับได้ …" · core/settings/service.ts:729–730 · ไม่ส่งข้อความ refine ออก) และไฟล์นั้นต้องห้ามในใบ a3 ⇒ ตรวจรหัส + ตั้งไม่ได้จริง (อ่านค่ากลับ)
    //   + ตัวควบคุมบวก TQ (รูป [A-Z]{1,4} เดียวกัน ไม่สงวน) ⇒ ที่ถูกปฏิเสธเพราะ refine "TO" จริง ไม่ใช่เพราะรูปแบบ
    needSetup(); needA31();
    const K = "ticket.sell.orderPrefix";
    const w = (v: string) => call(SET.mod?.setSettings as AnyFn, { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa }, { tenantId: tA }, [{ key: K, scope: "UNIT", scopeId: uOD2, value: v }], { ackLegalWarn: true });
    const back = async () => { const r = asRec(await (SET.mod?.resolveSetting as AnyFn)({ tenantId: tA }, K, { unitId: uOD2 })) ?? {}; return [r.value, r.source]; };
    const d0 = await back(); ok(d0[0] !== "TO", `ค่าเริ่มต้องไม่ใช่ TO ${fmt(d0)}`);
    const r = await w("TO"); const is0 = asArr(r.issues)[0] ?? {};
    eq([r.ok, r.code, is0.key, is0.code], [false, "VALIDATION", K, "INVALID_VALUE"], "TO ถูกปฏิเสธ"); eq(await back(), d0, "TO ตั้งไม่ได้จริง (อ่านกลับ = ค่าเดิม)");
    ok((await w("TQ")).ok === true, "TQ (ตัวควบคุมบวก)"); eq((await back())[0], "TQ", "อ่านกลับ TQ");
    ok((await w("TK")).ok === true, "TK"); eq((await back())[0], "TK", "อ่านกลับ TK");
  });
  await st("R-3", "ตรึง: loadTicketListVM.openDatedEnabled = false บนหน่วยที่ไม่ได้ตั้งสวิตช์ (ค่าเริ่ม · a2v V-8)", async () => {
    needSetup(); await fx(uA, "R3"); const vm = await svc("loadTicketListVM", as(), { unitId: uA }); ok(vm.ok === true, fmt(vm)); eq(vm.openDatedEnabled, false, "ค่าเริ่ม");
  });
  groupLine("R");

  // ═══════════════ O. OPEN_DATED (a3-1) ═══════════════
  console.log("\n── O: OPEN_DATED — สวิตช์ · ช่วง · ทับ · ปิดขาย · ประเภท · validFrom/validTo · งวด · ตัวอ่าน · ตัวนับ ──");
  await st("O-1", "SN-2 สวิตช์ปิด (หน่วย uA ค่าเริ่ม): createEventAs{OPEN_DATED} · createSessions · createOrderAs · sellAtCounterAs ⇒ FORBIDDEN OPEN_DATED_NOT_ENABLED · createOrder เดิม ⇒ {ok:false, reason:\"ร้านยังไม่เปิดขายตั๋วไม่ระบุวัน\"} · sellable hold · reserveInTx ⇒ FORBIDDEN details.reason · ไม่เขียนอะไร · สมดุล", async () => {
    needSetup(); needA31(); const ev = await mkOD(uA, "O1", [WF], [{ name: "O1", quota: 9 }]); const before = await snapT();
    fbd(await svc("createEventAs", as(), { unitId: uA, name: "O1 ใหม่", saleMode: "OPEN_DATED", startAt: WF[0].toISOString(), endAt: WF[1].toISOString() }), "createEventAs");
    fbd(await svc("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: thMid(TDAY + 200).toISOString(), endsAt: thMid(TDAY + 230).toISOString() }], capacity: null }), "createSessions");
    eq(await order(C(uA), ev.id, [[ev.types[0], 1]]), { ok: false, reason: OD_TH }, "createOrder เดิม");
    fbd(await orderAs("oa", uA, ev.id, [[ev.types[0], 1]]), "createOrderAs"); fbd(await sell("oa", uA, ev, 1), "sellAtCounterAs");
    const L = [line(uA, ev.id, ev.s, [[ev.types[0], 1]])]; const h = await holdOf(sctx(uA), L);
    // ORACLE-EDIT (ผู้เขียนข้อสอบ 19 ธ.ค. 2569 · มติผู้คุม OC-10): quote ตอนสวิตช์ปิด = FORBIDDEN (ทำได้โดยไม่เพิ่ม SQL) ⇒ ตรึง · เดิมยอม quote ผ่านแล้วตรวจ hold แทน
    //   hold ตรวจแยก (ส่ง quote.lines ตรง · quoteId ว่าง) — ต้อง FORBIDDEN ด้วยตัวเอง ไม่พึ่งว่า quote ล้ม
    const fd = (r: Rec) => r.ok === false && r.code === "FORBIDDEN" && asRec(r.details)?.reason === "OPEN_DATED_NOT_ENABLED";
    ok(fd(h.qq), `quote (OC-10) ${fmt(h.qq)}`);
    const h2 = await sm("hold", sctx(uA), { quote: { lines: L }, quoteId: h.quoteId || "qcq_k12a3_x", idempotencyKey: ikey() }); ok(fd(h2), `hold ${fmt(h2)}`);
    const rows = asArr(await (sellable().capacityRowsOf as AnyFn).call(sellable(), sctx(uA), L[0])); const db = asRec((DBI.mod?.tenantDb as AnyFn)(C(uA))) ?? {}; let rv: Rec = {};
    try { await (db.$transaction as AnyFn).call(db, async (tx: unknown) => { rv = asRec(await (sellable().reserveInTx as AnyFn).call(sellable(), tx, sctx(uA), rows, { op: "HOLD", qtyPublic: 1, qtyAllot: 0, pax: [{ paxTypeId: ev.types[0], qty: 1 }] })) ?? {}; if (rv.ok === true) throw new Error("QC_ROLLBACK"); }, { timeout: 30_000 }); } catch (e) { if (!/QC_ROLLBACK/.test(errMsg(e))) rv = { ok: "THROW", e: errMsg(e) }; }
    ok(rv.ok === false && rv.code === "FORBIDDEN" && asRec(rv.details)?.reason === "OPEN_DATED_NOT_ENABLED", `reserveInTx ${fmt(rv)}`);
    eq(await snapT(), before, "ไม่เขียน"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("O-2", "QA3-5: เปิดสวิตช์ ขาย + ถือ (hold) แล้วปิดสวิตช์ ⇒ confirm hold เดิม FORBIDDEN (hold ยัง ACTIVE ไม่มีออเดอร์) · hold ใหม่ด้วย quoteId จริง FORBIDDEN · ขายใหม่/สร้างช่วงใหม่ FORBIDDEN · ตั๋วที่ขายแล้วเช็กอินได้ (checkInAs) · แก้ชื่อ/ปิดอีเวนต์ยังได้ · สมดุล", async () => {
    needSetup(); needA31(); await setSw(uOD2, true); const ev = await mkOD(uOD2, "O2", [WR], [{ name: "O2", quota: 9 }]);
    const t = await paidTicket(uOD2, ev); const L = [line(uOD2, ev.id, ev.s, [[ev.types[0], 1]])]; const h = await holdOf(sctx(uOD2, new Date()), L); ok(h.h.ok === true, `hold ${fmt(h.h)}`);
    await setSw(uOD2, false); const n0 = await ordersOf(ev.id);
    const c = await confirmOf(sctx(uOD2, new Date()), h.holdId, h.quoteId); ok(c.ok === false && c.code === "FORBIDDEN" && asRec(c.details)?.reason === "OPEN_DATED_NOT_ENABLED", `confirm ${fmt(c)}`);
    eq([(await q<{ s: string }>(`SELECT status s FROM "TicketHold" WHERE id = $1`, [h.holdId]))[0]?.s, await ordersOf(ev.id)], ["ACTIVE", n0], "hold คง/ไม่มีออเดอร์");
    // ตรวจซ้ำ 19 ธ.ค.: hold ใหม่ด้วย quoteId ที่ได้ตอนสวิตช์เปิด (ราคาเดิม) ⇒ FORBIDDEN ด้วยด่านของ hold เอง (O-1 ส่ง quoteId ปลอม — ตัวกลายพันธุ์ "hold ข้ามด่าน" ล้มที่ PRICE_CHANGED แทน)
    const h3 = await sm("hold", sctx(uOD2, new Date()), { quote: { lines: L }, quoteId: h.quoteId, idempotencyKey: ikey() }); ok(h3.ok === false && h3.code === "FORBIDDEN" && asRec(h3.details)?.reason === "OPEN_DATED_NOT_ENABLED", `hold ใหม่ quoteId จริง ${fmt(h3)}`);
    eq([(await sess(ev.s)).held, await ordersOf(ev.id)], [1, n0], "hold ใหม่ไม่เขียน");
    eq(await order(C(uOD2), ev.id, [[ev.types[0], 1]]), { ok: false, reason: OD_TH }, "ขายใหม่"); fbd(await sell("oa", uOD2, ev, 1), "sellAtCounterAs");
    fbd(await svc("createSessions", as(), { unitId: uOD2, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: thMid(TDAY + 300).toISOString(), endsAt: thMid(TDAY + 310).toISOString() }], capacity: null }), "สร้างช่วง");
    const r = await svc("checkInAs", as("ci"), { unitId: uOD2, code: t.a[0].code }); ok(r.ok === true, `เช็กอินตั๋วเดิม ${fmt(r)}`);
    ok((await svc("updateEventAs", as(), { unitId: uOD2, eventId: ev.id, name: "O2 ใหม่" })).ok === true, "แก้ชื่อ"); ok((await svc("setEventStatusAs", as(), { unitId: uOD2, eventId: ev.id, status: "ENDED" })).ok === true, "ปิดอีเวนต์");
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("O-3", "SN-3 สวิตช์เปิด: createEventAs OPEN_DATED ไม่มี endAt ⇒ VALIDATION · มี ⇒ อีเวนต์ OPEN_DATED + รอบเริ่มต้น [startAt,endAt) + audit after.saleMode OPEN_DATED · ช่วงที่ 2 ชนขอบ (SLOTS+endsAt) ได้ · slot ไม่มี endsAt / endsAt null ⇒ VALIDATION · RULE ⇒ MODE_OPEN_DATED · สมดุล", async () => {
    needSetup(); await odOn(); const t0 = new Date(); const base = { unitId: uOD, name: `O3-${hex(2)}`, saleMode: "OPEN_DATED", startAt: WF[0].toISOString() };
    codeR(await svc("createEventAs", as(), base), "VALIDATION", "ไม่มี endAt");
    const r = await svc("createEventAs", as(), { ...base, endAt: WF[1].toISOString(), types: [{ name: "ผู้ใหญ่", priceSatang: 25_000, quota: 30 }] }); ok(r.ok === true, fmt(r)); const evId = String(r.eventId);
    const ss = await q<{ id: string; startsAt: Date; endsAt: Date | null }>(`SELECT id, "startsAt", "endsAt" FROM "TicketSession" WHERE "eventId" = $1`, [evId]);
    eq([(await q<{ m: string }>(`SELECT "saleMode" m FROM "TicketEvent" WHERE id = $1`, [evId]))[0].m, ss.map((s) => [s.startsAt.toISOString(), s.endsAt?.toISOString()])], ["OPEN_DATED", [[WF[0].toISOString(), WF[1].toISOString()]]], "อีเวนต์/ช่วง");
    eq((await audits("ticket.event.create", t0)).map((a) => [a.targetId, asRec(a.after)?.saleMode]), [[evId, "OPEN_DATED"]], "audit");
    const c2 = await svc("createSessions", as(), { unitId: uOD, eventId: evId, mode: "SLOTS", slots: [{ startsAt: WF[1].toISOString(), endsAt: thMid(TDAY + 150).toISOString() }], capacity: null }); ok(c2.ok === true && asArr(c2.created).length === 1, `ช่วงชนขอบ ${fmt(c2)}`);
    eq((await sess(String(asArr(c2.created)[0].sessionId))).endsAt?.toISOString(), thMid(TDAY + 150).toISOString(), "endsAt เก็บ");
    codeR(await svc("createSessions", as(), { unitId: uOD, eventId: evId, mode: "SLOTS", slots: [{ startsAt: thMid(TDAY + 170).toISOString() }], capacity: null }), "VALIDATION", "ไม่มี endsAt");
    codeR(await svc("createSessions", as(), { unitId: uOD, eventId: evId, mode: "SLOTS", slots: [{ startsAt: thMid(TDAY + 170).toISOString(), endsAt: null }], capacity: null }), "VALIDATION", "endsAt null");
    vr(await svc("createSessions", as(), { unitId: uOD, eventId: evId, mode: "RULE", from: ymdOf(TDAY + 200), to: ymdOf(TDAY + 210), weekdays: [1, 2, 3, 4, 5, 6, 7], times: ["10:00"], durationMin: 60, capacity: null }), "MODE_OPEN_DATED", "RULE");
    eq((await sessIds(evId)).length, 2, "จำนวนช่วง"); eq(await balance(evId), [], "สมดุล");
  });
  await st("O-4", "A3-M3: createSessions OPEN_DATED ช่วงที่เริ่มแล้วแต่ยังไม่จบ (เริ่ม −10 วัน · จบ +20 วัน) ⇒ สร้างได้ · ช่วงที่จบแล้ว (endsAt <= now) ⇒ PAST_SLOT ไม่เขียน", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "O4", [WF], [{ name: "O4", quota: 5 }]);
    const r = await svc("createSessions", as(), { unitId: uOD, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: WR[0].toISOString(), endsAt: WR[1].toISOString() }], capacity: null }); ok(r.ok === true && asArr(r.created).length === 1, `เริ่มแล้ว ${fmt(r)}`);
    const before = await snapT();
    vr(await svc("createSessions", as(), { unitId: uOD, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: thMid(TDAY - 30).toISOString(), endsAt: addMin(new Date(), -1).toISOString() }], capacity: null }), "PAST_SLOT", "จบแล้ว");
    eq(await snapT(), before, "ไม่เขียน"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("O-5", "A3-M3 updateSession OPEN_DATED: cutoffAt = startsAt / ก่อน startsAt / หลัง endsAt ⇒ CUTOFF_OUTSIDE_WINDOW · = endsAt และกลางช่วงได้ · endsAt null ⇒ VALIDATION · endsAt อดีต ⇒ PAST_SLOT · startsAt อดีตแต่ endsAt อนาคต ⇒ ได้ · มียอดแล้วแก้ endsAt ⇒ SESSION_HAS_ORDERS แต่แก้ cutoff ได้", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "O5", [WR], [{ name: "O5", quota: 5 }]); const s = ev.s; const up = (x: Rec) => svc("updateSession", as(), { unitId: uOD, sessionId: s, ...x });
    for (const [w, c] of [["= startsAt", WR[0]], ["ก่อน startsAt", addMin(WR[0], -60)], ["หลัง endsAt", addMin(WR[1], 1)]] as const) vr(await up({ cutoffAt: c.toISOString() }), "CUTOFF_OUTSIDE_WINDOW", w);
    ok((await up({ cutoffAt: WR[1].toISOString() })).ok === true, "cutoff = endsAt"); ok((await up({ cutoffAt: thMid(TDAY + 5).toISOString() })).ok === true, "cutoff กลางช่วง");
    eq((await sess(s)).cutoffAt?.toISOString(), thMid(TDAY + 5).toISOString(), "cutoff เก็บ");
    codeR(await up({ endsAt: null }), "VALIDATION", "endsAt null"); vr(await up({ endsAt: addMin(new Date(), -5).toISOString(), cutoffAt: null }), "PAST_SLOT", "endsAt อดีต");
    ok((await up({ startsAt: thMid(TDAY - 12).toISOString() })).ok === true, "startsAt อดีตได้");
    ok((await order(C(uOD), ev.id, [[ev.types[0], 1]])).ok === true, "ขาย");
    codeR(await up({ endsAt: thMid(TDAY + 25).toISOString() }), "SESSION_HAS_ORDERS", "มียอดแก้ endsAt"); ok((await up({ cutoffAt: thMid(TDAY + 6).toISOString() })).ok === true, "มียอดแก้ cutoff");
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("O-6", "SN-4 เวลาปิดขาย = cutoffAt ?? endsAt (ไม่ใช้ K2): cutoff อนาคต ⇒ ทุกเส้นขายได้ · ตั้ง cutoff อดีต (กลางช่วง) ⇒ createOrder เดิม {ok:false,reason} · createOrderAs/sellAtCounterAs/sellable hold = CUTOFF_PASSED ไม่เขียน · ช่วงจบใน 30 นาที + K2 60 ⇒ ยังขายได้ · ช่วงจบแล้ว ⇒ CUTOFF_PASSED", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "O6", [WR], [{ name: "O6", quota: 20 }]);
    ok((await svc("updateSession", as(), { unitId: uOD, sessionId: ev.s, cutoffAt: thMid(TDAY + 1).toISOString() })).ok === true, "ตั้ง cutoff อนาคต");
    ok((await order(C(uOD), ev.id, [[ev.types[0], 1]])).ok === true, "createOrder ก่อน cutoff"); ok((await orderAs("oa", uOD, ev.id, [[ev.types[0], 1]])).ok === true, "createOrderAs ก่อน cutoff");
    ok((await svc("updateSession", as(), { unitId: uOD, sessionId: ev.s, cutoffAt: addMin(new Date(), -1).toISOString() })).ok === true, "ตั้ง cutoff อดีต (มียอด · แก้ cutoff ได้)");
    const before = await snapT(); const lo = await order(C(uOD), ev.id, [[ev.types[0], 1]]);
    ok(lo.ok === false && typeof lo.reason === "string" && Object.keys(lo).length === 2, `createOrder เดิม ${fmt(lo)}`);
    codeR(await orderAs("oa", uOD, ev.id, [[ev.types[0], 1]]), "CUTOFF_PASSED", "createOrderAs"); codeR(await sell("oa", uOD, ev, 1), "CUTOFF_PASSED", "sellAtCounterAs");
    const h = await holdOf(sctx(uOD, new Date()), [line(uOD, ev.id, ev.s, [[ev.types[0], 1]])]); codeR(h.h, "CUTOFF_PASSED", "hold");
    eq(await snapT(), before, "ไม่เขียน"); eq(await balance(ev.id), [], "สมดุล");
    const e2 = await mkOD(uOD, "O6b", [[thMid(TDAY - 3), addMin(new Date(), 30)]], [{ name: "O6b", quota: 5 }]);
    const k2 = asRec(await (SET.mod?.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa }, { tenantId: tA }, [{ key: "ticket.sell.cutoffMinutes", scope: "PRODUCT", scopeId: e2.id, value: 60 }], { ackLegalWarn: true })) ?? {}; ok(k2.ok === true, `K2 ${fmt(k2)}`);
    ok((await orderAs("oa", uOD, e2.id, [[e2.types[0], 1]])).ok === true, "K2 ไม่ใช้กับ OPEN_DATED");
    const e3 = await mkOD(uOD, "O6c", [[thMid(TDAY - 5), addMin(new Date(), -1)]], [{ name: "O6c", quota: 5 }]);
    codeR(await orderAs("oa", uOD, e3.id, [[e3.types[0], 1]]), "CUTOFF_PASSED", "ช่วงจบแล้ว"); ok((await order(C(uOD), e3.id, [[e3.types[0], 1]])).ok === false, "createOrder เดิมช่วงจบแล้ว");
  });
  await st("O-7", "SN-3 ห้ามทับ: ช่วงที่ทับช่วงเดิม ⇒ SESSION_OVERLAP {sessionId, startsAt, endsAt} ไม่เขียน · ชนขอบได้ · ช่วง CANCELLED ไม่นับ · ช่องในชุดทับกันเอง ⇒ ทั้งคำขอ · updateSession ยืดไปทับ ⇒ SESSION_OVERLAP ไม่เปลี่ยน", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "O7", [WF], [{ name: "O7", quota: 5 }]); const cs = (slots: [Date, Date][]) => svc("createSessions", as(), { unitId: uOD, eventId: ev.id, mode: "SLOTS", slots: slots.map(([a, b]) => ({ startsAt: a.toISOString(), endsAt: b.toISOString() })), capacity: null });
    let before = await snapT(); const r1 = await cs([[thMid(TDAY + 129), thMid(TDAY + 140)]]); codeR(r1, "SESSION_OVERLAP", "ทับปลาย");
    eq([asRec(r1.details)?.sessionId, isoOf(asRec(r1.details)?.startsAt), isoOf(asRec(r1.details)?.endsAt)], [ev.s, WF[0].toISOString(), WF[1].toISOString()], "details"); eq(await snapT(), before, "ไม่เขียน");
    const r2 = await cs([[WF[1], thMid(TDAY + 140)]]); ok(r2.ok === true, `ชนขอบ ${fmt(r2)}`); const s2 = String(asArr(r2.created)[0]?.sessionId);
    const r3 = await cs([[thMid(TDAY + 150), thMid(TDAY + 160)]]); ok(r3.ok === true, "ช่วงที่ 3"); const s3 = String(asArr(r3.created)[0]?.sessionId);
    ok((await svc("setSessionStatus", as(), { unitId: uOD, sessionId: s3, status: "CANCELLED" })).ok === true, "ยกเลิกช่วง 3");
    ok((await cs([[thMid(TDAY + 151), thMid(TDAY + 161)]])).ok === true, "ทับช่วง CANCELLED ได้");
    before = await snapT(); codeR(await cs([[thMid(TDAY + 170), thMid(TDAY + 180)], [thMid(TDAY + 175), thMid(TDAY + 185)]]), "SESSION_OVERLAP", "ทับกันเองในชุด"); eq(await snapT(), before, "ทั้งคำขอ");
    codeR(await svc("updateSession", as(), { unitId: uOD, sessionId: ev.s, endsAt: thMid(TDAY + 135).toISOString() }), "SESSION_OVERLAP", "ยืดไปทับ"); eq(await snapT(), before, "updateSession ไม่เขียน");
    ok(s2.length > 5, "s2"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("O-8", "SN-5 ประเภท: addTicketTypeAs validDays 0/3651 · maxEntries 0/31 ⇒ VALIDATION · 3650/30 และ null ได้ (ค่าลงฐาน) · บนอีเวนต์ SESSION ⇒ MODE_SESSION (add + update) · updateTicketTypeAs บน OPEN_DATED แก้ได้ · ปฏิเสธไม่เขียน", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "O8", [WF], [{ name: "O8", quota: 5 }]); const se = await fx(uOD, "O8s"); const add = (x: Rec, e = ev.id) => svc("addTicketTypeAs", as("tc"), { unitId: uOD, eventId: e, name: `O8-${hex(2)}`, priceSatang: 1000, quota: 3, ...x });
    const before = await snapT();
    for (const x of [{ validDays: 0 }, { validDays: 3651 }, { maxEntries: 0 }, { maxEntries: 31 }, { validDays: 1.5 }]) codeR(await add(x), "VALIDATION", fmt(x));
    vr(await add({ validDays: 3 }, se.id), "MODE_SESSION", "SESSION validDays"); vr(await add({ maxEntries: 2 }, se.id), "MODE_SESSION", "SESSION maxEntries");
    vr(await svc("updateTicketTypeAs", as("tc"), { unitId: uOD, ticketTypeId: se.types[0], validDays: 3 }), "MODE_SESSION", "update SESSION");
    eq(await snapT(), before, "ปฏิเสธไม่เขียน");
    const a = await add({ validDays: 3650, maxEntries: 30 }); ok(a.ok === true, fmt(a)); const b = await add({ validDays: null, maxEntries: 1 }); ok(b.ok === true, fmt(b));
    const tv = async (id: unknown) => (await q<{ v: number | null; m: number }>(`SELECT "validDays" v, "maxEntries" m FROM "TicketType" WHERE id = $1`, [String(id)]))[0];
    eq([await tv(a.ticketTypeId), await tv(b.ticketTypeId)], [{ v: 3650, m: 30 }, { v: null, m: 1 }], "ค่าลงฐาน");
    ok((await svc("updateTicketTypeAs", as("tc"), { unitId: uOD, ticketTypeId: ev.types[0], validDays: 5, maxEntries: 4 })).ok === true, "update OPEN_DATED"); eq(await tv(ev.types[0]), { v: 5, m: 4 }, "update ลงฐาน");
    codeR(await svc("updateTicketTypeAs", as("tc"), { unitId: uOD, ticketTypeId: ev.types[0], maxEntries: 31 }), "VALIDATION", "update 31");
  });
  await st("O-9", "SN-4 ตั๋วทุกเส้นขาย (createOrder · createOrderAs · sellAtCounterAs) บนช่วงที่เริ่มแล้ว validDays 3 maxEntries 2 ⇒ validFrom = วันนี้ 00:00 ไทย · validTo = +3 วัน · maxEntries 2 · entries 0 · แก้ประเภททีหลังไม่ย้อนตั๋วเดิม (ตั๋วใหม่ใช้ค่าใหม่)", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "O9", [WR], [{ name: "O9", quota: 30, validDays: 3, maxEntries: 2 }]);
    const exp = expectValidity(new Date(), WR[0], WR[1], 3); ok(exp, "oracle");
    const shape = (a: AdmRow[]) => a.map((x) => [x.validFrom?.toISOString(), x.validTo?.toISOString(), x.maxEntries, x.entries]);
    const o1 = await order(C(uOD), ev.id, [[ev.types[0], 2]]); const o2 = await orderAs("oa", uOD, ev.id, [[ev.types[0], 1]]); const o3 = await sell("oa", uOD, ev, 1);
    ok(o1.ok === true && o2.ok === true && o3.ok === true, fmt([o1, o2, o3])); const row = [exp!.validFrom, exp!.validTo, 2, 0];
    eq([shape(await adms(o1.orderId)), shape(await adms(o2.orderId)), shape(await adms(o3.orderId))], [[row, row], [row], [row]], "ทุกเส้น");
    ok((await svc("updateTicketTypeAs", as("tc"), { unitId: uOD, ticketTypeId: ev.types[0], validDays: 7, maxEntries: 5 })).ok === true, "แก้ประเภท");
    eq(shape(await adms(o1.orderId)), [row, row], "ตั๋วเดิมไม่เปลี่ยน");
    const o4 = await order(C(uOD), ev.id, [[ev.types[0], 1]]); const e7 = expectValidity(new Date(), WR[0], WR[1], 7); eq(shape(await adms(o4.orderId)), [[e7!.validFrom, e7!.validTo, 5, 0]], "ตั๋วใหม่ค่าใหม่");
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("O-10", "OC-2/OC-4 ขอบวันผ่าน sellable (ctx.now): ภาพ 26 (ซื้อ 2026-12-11 · ช่วง 1 ม.ค.–31 มี.ค. · 3 วัน ⇒ 2026-12-31T17:00Z–2027-01-03T17:00Z · maxEntries 2) · ซื้อวันสุดท้าย 23:50 ไทย · ข้ามเดือน · endsAt 00:00 · หลังช่วง ⇒ CUTOFF_PASSED · SN-6 เลขงวด = เดือนที่ขาย", async () => {
    needSetup(); await odOn(); const Z = (s: string) => new Date(s); const bad: string[] = [];
    const cases: [string, [Date, Date], number | null, string, { validFrom: string; validTo: string } | null][] = [
      ["ภาพ26", [Z("2026-12-31T17:00:00Z"), Z("2027-03-31T17:00:00Z")], 3, "2026-12-11T05:00:00Z", { validFrom: "2026-12-31T17:00:00.000Z", validTo: "2027-01-03T17:00:00.000Z" }],
      ["วันสุดท้าย23:50", [Z("2027-01-31T17:00:00Z"), Z("2027-02-28T17:00:00Z")], 3, "2027-02-28T16:50:00Z", { validFrom: "2027-02-27T17:00:00.000Z", validTo: "2027-02-28T17:00:00.000Z" }],
      ["ข้ามเดือน", [Z("2027-01-31T17:00:00Z"), Z("2027-03-31T17:00:00Z")], 5, "2027-02-27T03:00:00Z", { validFrom: "2027-02-26T17:00:00.000Z", validTo: "2027-03-03T17:00:00.000Z" }],
      ["endsAt00:00", [Z("2027-01-31T17:00:00Z"), Z("2027-03-01T17:00:00Z")], null, "2027-02-10T03:00:00Z", { validFrom: "2027-02-09T17:00:00.000Z", validTo: "2027-03-01T17:00:00.000Z" }],
      ["หลังช่วง", [Z("2027-01-31T17:00:00Z"), Z("2027-03-01T17:00:00Z")], null, "2027-03-01T17:00:00Z", null]];
    for (const [w, win, vd, nowS, exp] of cases) {
      const ev = await mkOD(uOD, `O10${w}`, [win], [{ name: w, quota: 9, validDays: vd, maxEntries: 2 }]); const now = Z(nowS); const L = [line(uOD, ev.id, ev.s, [[ev.types[0], 1]])];
      const h = await holdOf(sctx(uOD, now), L);
      if (!exp) { if (!(h.h.ok === false && h.h.code === "CUTOFF_PASSED") && !(h.qq.ok === false && h.qq.code === "CUTOFF_PASSED")) bad.push(`${w}: ${fmt([h.qq, h.h]).slice(0, 160)}`); continue; }
      if (h.h.ok !== true) { bad.push(`${w} hold: ${fmt(h.h).slice(0, 160)}`); continue; }
      const c = await confirmOf(sctx(uOD, addMin(now, 1)), h.holdId, h.quoteId); const b = asArr(c.value)[0] ?? {}; if (c.ok !== true) { bad.push(`${w} confirm: ${fmt(c).slice(0, 160)}`); continue; }
      const a = (await adms(b.bookingId)).map((x) => ({ validFrom: x.validFrom?.toISOString(), validTo: x.validTo?.toISOString(), maxEntries: x.maxEntries }));
      if (!isDeepStrictEqual(a, [{ ...exp, maxEntries: 2 }])) bad.push(`${w} ตั๋ว ${fmt(a)}`);
      if (!isDeepStrictEqual(exp, (({ validFrom, validTo }) => ({ validFrom, validTo }))(expectValidity(now, win[0], win[1], vd)!))) bad.push(`${w} oracle`);
      const no = String((await ord(b.bookingId))?.orderNo ?? ""); if (!no.startsWith(`TK-${periodOf(now)}-`)) bad.push(`${w} งวด ${no} ต้อง TK-${periodOf(now)}-`);
      if ((await balance(ev.id)).length) bad.push(`${w} สมดุล ${fmt(await balance(ev.id))}`);
    }
    eq(bad, [], "ขอบวัน");
  });
  await st("O-11", "SN-7 ตัวอ่าน: availability OPEN_DATED คืนช่วงที่ [localDate, lastDay] ทับ from–to (กลางช่วง · วันสุดท้าย · หลังช่วง · ช่วงที่ 2) · loadTicketEventVM sessions[].lastDay + types[].validityPreview (ช่วงเดียว) · loadTicketListVM openDatedEnabled = true บนหน่วยที่เปิด", async () => {
    needSetup(); await odOn(); const Z = (s: string) => new Date(s);
    const ev = await mkOD(uOD, "O11", [[Z("2026-12-31T17:00:00Z"), Z("2027-03-31T17:00:00Z")], [Z("2027-04-30T17:00:00Z"), Z("2027-05-31T17:00:00Z")]], [{ name: "O11", quota: 9, validDays: 3 }]);
    const av = async (from: string, to: string) => { const r = await sm("availability", sctx(uOD), { productId: ev.id, from, to }); ok(r.ok === true, `availability ${fmt(r)}`); return asArr(r.value).map((x) => x.slotId).sort(); };
    eq([await av("2027-02-10", "2027-02-12"), await av("2027-03-31", "2027-04-10"), await av("2027-04-01", "2027-04-20"), await av("2027-04-25", "2027-05-02")], [[ev.ss[0]], [ev.ss[0]], [], [ev.ss[1]]], "ช่วงทับ from–to");
    const vm = await svc("loadTicketEventVM", as(), { unitId: uOD, eventId: ev.id, from: "2027-02-10", to: "2027-02-12" }, { now: Z("2026-12-11T05:00:00Z") }); ok(vm.ok === true, fmt(vm).slice(0, 200));
    eq(asArr(vm.sessions).map((s) => [s.id, s.lastDay]), [[ev.ss[0], "2027-03-31"]], "VM ช่วง + lastDay");
    const one = await mkOD(uOD, "O11b", [[Z("2026-12-31T17:00:00Z"), Z("2027-03-31T17:00:00Z")]], [{ name: "O11b", quota: 9, validDays: 3 }]);
    const vm2 = await svc("loadTicketEventVM", as(), { unitId: uOD, eventId: one.id, from: "2027-01-01", to: "2027-01-05" }, { now: Z("2026-12-11T05:00:00Z") }); ok(vm2.ok === true, fmt(vm2).slice(0, 200));
    const p = asRec(asArr(vm2.types)[0]?.validityPreview) ?? {}; eq({ validFrom: isoOf(p.validFrom), validTo: isoOf(p.validTo), lastDay: p.lastDay }, { validFrom: "2026-12-31T17:00:00.000Z", validTo: "2027-01-03T17:00:00.000Z", lastDay: "2027-01-03" }, "validityPreview");
    const lv = await svc("loadTicketListVM", as(), { unitId: uOD }); eq(lv.openDatedEnabled, true, "openDatedEnabled");
  });
  await st("O-12", "ตัวนับโหมดนี้ (ช่วง = รอบ): โควตาประเภท 5 บนช่วง A ⇒ createOrder 3 + createOrderAs 2 แล้วตัวที่ 6 SOLD_OUT · ช่วง B แยกยอด · ความจุช่วง B 1 ⇒ ใบที่ 2 ล้ม · เช็กอินแล้วยกเลิก ⇒ คืนที่ให้ช่วง · สมดุลหลังทุกคำสั่ง", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "O12", [WR, WF], [{ name: "O12", quota: 5 }]); const [sA, sB] = ev.ss; const bal = async (w: string) => eq(await balance(ev.id), [], `สมดุล ${w}`);
    const o1 = await order(C(uOD), ev.id, [[ev.types[0], 3]], { sessionId: sA, markPaid: true }); ok(o1.ok === true, fmt(o1)); await bal("1");
    ok((await orderAs("oa", uOD, ev.id, [[ev.types[0], 2]], { sessionId: sA })).ok === true, "As 2"); await bal("2");
    codeR(await orderAs("oa", uOD, ev.id, [[ev.types[0], 1]], { sessionId: sA }), "SOLD_OUT", "ใบที่ 6"); await bal("3");
    ok((await svc("setSessionCapacity", as(), { unitId: uOD, sessionId: sB, capacity: 1 })).ok === true, "ความจุ B");
    ok((await order(C(uOD), ev.id, [[ev.types[0], 1]], { sessionId: sB })).ok === true, "B 1"); codeR(await orderAs("oa", uOD, ev.id, [[ev.types[0], 1]], { sessionId: sB }), "SOLD_OUT", "B ใบที่ 2 (ตรวจซ้ำ 19 ธ.ค.: เดิมรับ ok:false ทุกแบบ)"); await bal("4");
    eq([(await sess(sA)).sold, (await sess(sB)).sold], [5, 1], "ยอดแยกช่วง");
    const a = (await adms(o1.orderId))[0]; ok((await ci(uOD, a.code)).ok === true, "เช็กอิน");
    const c = await svc("cancelOrderAs", as(), { unitId: uOD, orderId: o1.orderId }); ok(c.ok === true, fmt(c)); eq((await sess(sA)).sold, 2, "คืนที่ (รวมใบที่เข้าแล้ว)"); await bal("5");
  });
  await st("O-13", "createOrder เดิมบน OPEN_DATED 2 ช่วง ไม่ส่ง sessionId ⇒ {ok:false, reason:\"กรุณาเลือกรอบ\"} · ส่ง sessionId ได้ · ยกเลิกช่วงหนึ่ง ⇒ เลือกช่วงที่เหลืออัตโนมัติ", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "O13", [WR, WF], [{ name: "O13", quota: 5 }]);
    eq(await order(C(uOD), ev.id, [[ev.types[0], 1]]), { ok: false, reason: "กรุณาเลือกรอบ" }, "หลายช่วง");
    ok((await order(C(uOD), ev.id, [[ev.types[0], 1]], { sessionId: ev.ss[1] })).ok === true, "ระบุช่วง");
    const e2 = await mkOD(uOD, "O13b", [WR, WF], [{ name: "O13b", quota: 5 }]); ok((await svc("setSessionStatus", as(), { unitId: uOD, sessionId: e2.ss[1], status: "CANCELLED" })).ok === true, "ยกเลิกช่วง");
    const o = await order(C(uOD), e2.id, [[e2.types[0], 1]]); ok(o.ok === true, fmt(o)); eq((await ord(o.orderId))?.sessionId, e2.ss[0], "ช่วงที่เหลือ"); eq(await balance(e2.id), [], "สมดุล");
  });
  groupLine("O");

  // ═══════════════ S. เส้นแบบระบุวัน (SESSION) ต้องไม่เปลี่ยน ═══════════════
  console.log("\n── S: SESSION คงเดิม (ตรึงพฤติกรรม) ──");
  await st("S-1", "createOrder SESSION: รูปผลเดิม (คีย์ admissionCount ok orderId orderNo publicToken totalSatang) · เลข TO-YYMMDD-NNNN · ตั๋ว validFrom/validTo NULL · maxEntries 1 · entries 0", async () => {
    needSetup(); const ev = await fx(uA, "S1"); const o = await order(C(uA), ev.id, [[ev.types[0], 2]]);
    eq(Object.keys(o).sort(), ["admissionCount", "ok", "orderId", "orderNo", "publicToken", "totalSatang"], "คีย์"); ok(/^TO-\d{6}-\d{4,}$/.test(String(o.orderNo)), `เลข ${o.orderNo}`);
    eq((await adms(o.orderId)).map((x) => [x.validFrom, x.validTo, x.maxEntries, x.entries, x.status]), [[null, null, 1, 0, "VALID"], [null, null, 1, 0, "VALID"]], "ตั๋ว");
  });
  await st("S-2", "คำสั่งรอบบน SESSION: startsAt อดีต (endsAt อนาคต) ⇒ PAST_SLOT · รอบเวลาทับกันสร้างได้ (ไม่มี SESSION_OVERLAP) · RULE ได้ · updateSession cutoffAt > startsAt ⇒ CUTOFF_AFTER_START", async () => {
    needSetup(); const ev = await fx(uA, "S2"); const cs = (x: Rec) => svc("createSessions", as(), { unitId: uA, eventId: ev.id, capacity: null, ...x });
    vr(await cs({ mode: "SLOTS", slots: [{ startsAt: addMin(new Date(), -60).toISOString(), endsAt: addMin(new Date(), 600).toISOString() }] }), "PAST_SLOT", "อดีต");
    const r = await cs({ mode: "SLOTS", slots: [{ startsAt: addMin(START, 1440).toISOString(), endsAt: addMin(START, 1560).toISOString() }, { startsAt: addMin(START, 1500).toISOString(), endsAt: addMin(START, 1620).toISOString() }] }); ok(r.ok === true && asArr(r.created).length === 2, `ทับได้ ${fmt(r)}`);
    const rr = await cs({ mode: "RULE", from: thaiDate(addMin(START, 3 * 1440)), to: thaiDate(addMin(START, 4 * 1440)), weekdays: [1, 2, 3, 4, 5, 6, 7], times: ["10:00"], durationMin: 60 }); ok(rr.ok === true && asArr(rr.created).length >= 1, `RULE ${fmt(rr)}`);
    vr(await svc("updateSession", as(), { unitId: uA, sessionId: ev.s, cutoffAt: addMin(START, 10).toISOString() }), "CUTOFF_AFTER_START", "cutoff");
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("S-3", "sellable confirm บน SESSION: งวดเลขออเดอร์ = เดือนของรอบ (ไม่ใช่เดือนที่ขาย) · ตั๋ว validFrom/validTo NULL", async () => {
    needSetup(); const at = new Date(thMid(TDAY + 75).getTime() + 3 * 3600_000); const ev = await mkEvent(uA, "S3", [{ name: "S3", quota: 9 }], true, at);
    const h = await holdOf(sctx(uA), [line(uA, ev.id, ev.s, [[ev.types[0], 1]])]); ok(h.h.ok === true, fmt(h.h)); const c = await confirmOf(sctx(uA, addMin(T0, 1)), h.holdId, h.quoteId); ok(c.ok === true, fmt(c));
    const b = asArr(c.value)[0] ?? {}; ok(String((await ord(b.bookingId))?.orderNo).startsWith(`TK-${periodOf(at)}-`), `งวด ${(await ord(b.bookingId))?.orderNo} ต้อง ${periodOf(at)}`);
    ok(periodOf(at) !== periodOf(T0), "ฟิกซ์เจอร์: เดือนรอบต้องต่างจากเดือนขาย"); eq((await adms(b.bookingId)).map((x) => [x.validFrom, x.validTo]), [[null, null]], "ตั๋ว");
  });
  await st("S-4", "golden checkIn เดิม (maxEntries 1): สำเร็จ {ok, admission{code,typeName,buyerName,eventName}} ทุกไบต์ · ซ้ำ ALREADY \"ตั๋วนี้เช็คอินไปแล้ว…\" · VOID · UNPAID · NOT_FOUND · WRONG_EVENT · รหัสว่าง — ข้อความเดิม · eventSummary.checkedIn = 1", async () => {
    needSetup(); const ev = await fx(uA, "S4"); const t = await paidTicket(uA, ev); const code = t.a[0].code;
    eq(await ci(uA, code), { ok: true, admission: { code, typeName: "S4", buyerName: BUYER, eventName: "S4" } }, "ci1");
    const r2 = await ci(uA, code); ok(r2.ok === false && r2.code === "ALREADY" && /^ตั๋วนี้เช็คอินไปแล้ว/.test(String(r2.reason)) && Object.keys(r2).length === 3, `ci2 ${fmt(r2)}`);
    const v = await paidTicket(uA, ev); await svc("cancelOrder", C(uA), v.orderId); eq(await ci(uA, v.a[0].code), { ok: false, reason: "ตั๋วนี้ถูกยกเลิกแล้ว", code: "VOID" }, "VOID");
    const u = await order(C(uA), ev.id, [[ev.types[0], 1]]); eq(await ci(uA, (await adms(u.orderId))[0].code), { ok: false, reason: "ออเดอร์นี้ยังไม่ชำระเงิน", code: "UNPAID" }, "UNPAID");
    eq(await ci(uA, "TK-NOPE000000"), { ok: false, reason: "ไม่พบตั๋วรหัสนี้", code: "NOT_FOUND" }, "NOT_FOUND"); eq(await ci(uA, "   "), { ok: false, reason: "กรุณากรอกรหัสตั๋ว", code: "NOT_FOUND" }, "ว่าง");
    const other = await fx(uA, "S4x"); eq(await ci(uA, code, { eventId: other.id }), { ok: false, reason: `ตั๋วนี้เป็นของงาน "S4"`, code: "WRONG_EVENT" }, "WRONG_EVENT");
    eq(asRec(await svcFn("eventSummary")(tA, uA, ev.id))?.checkedIn, 1, "checkedIn");
  });
  await st("S-5", "sellable availability บน SESSION: เฉพาะรอบที่ localDate อยู่ใน from–to (ไม่ใช้กติกาช่วงทับ)", async () => {
    needSetup(); const ev = await fx(uA, "S5"); const d = thaiDate(START);
    const r1 = await sm("availability", sctx(uA), { productId: ev.id, from: d, to: d }); const r2 = await sm("availability", sctx(uA), { productId: ev.id, from: thaiDate(addMin(START, 1440)), to: thaiDate(addMin(START, 3 * 1440)) });
    eq([asArr(r1.value).map((x) => x.slotId), asArr(r2.value).length], [[ev.s], 0], "SESSION");
  });
  groupLine("S");

  // ═══════════════ C. เช็กอิน (a3-2) ═══════════════
  console.log("\n── C: เช็กอินอะตอม · เข้าซ้ำ · ขอบเวลา · UNPAID/VOID · D10 · D15 ──");
  await st("C-1", "SN-8 maxEntries 3: เข้า 3 ครั้ง ⇒ entries 1/2/3 · สถานะ VALID/VALID/CHECKED_IN · ผลเดิมทุกไบต์ทุกครั้ง · checkedInAt/checkedInBy = ครั้งแรก (ไม่ทับ) · ครั้งที่ 4 ALREADY entries คง 3 (OC-6)", async () => {
    needSetup(); needA32(); const ev = await fx(uA, "C1"); const t = await paidTicket(uA, ev); const a = t.a[0]; await pool.query(`UPDATE "TicketAdmission" SET "maxEntries" = 3 WHERE id = $1`, [a.id]);
    const ok1 = { ok: true, admission: { code: a.code, typeName: "C1", buyerName: BUYER, eventName: "C1" } }; const got: unknown[] = []; let first: Date | null = null;
    for (const u of [U.ci, U.ci2, U.oa]) { const r = await ci(uA, a.code, { userId: u }); const x = await adm(a.id); first ??= x.checkedInAt; got.push([isDeepStrictEqual(r, ok1), x.entries, x.status, x.checkedInBy, x.checkedInAt?.getTime() === first?.getTime()]); }
    eq(got, [[true, 1, "VALID", U.ci, true], [true, 2, "VALID", U.ci, true], [true, 3, "CHECKED_IN", U.ci, true]], "3 ครั้ง");
    const r4 = await ci(uA, a.code); eq([r4.ok, r4.code, (await adm(a.id)).entries], [false, "ALREADY", 3], "ครั้งที่ 4");
  });
  await st("C-2", "SN-8/OC-5 ขอบเวลา (opts.now): now = validFrom − 1ms ⇒ NOT_YET · = validFrom ⇒ ผ่าน · = validTo − 1ms ⇒ ผ่าน · = validTo ⇒ EXPIRED (ปลายเปิด) · ล้มไม่แตะ entries", async () => {
    needSetup(); needA32(); const ev = await fx(uA, "C2"); const t = await paidTicket(uA, ev); const a = t.a[0];
    const F = thMid(TDAY + 1), T = thMid(TDAY + 4); await pool.query(`UPDATE "TicketAdmission" SET "maxEntries" = 9, "validFrom" = $2, "validTo" = $3 WHERE id = $1`, [a.id, F, T]); const got: unknown[] = [];
    for (const n of [new Date(F.getTime() - 1), F, new Date(T.getTime() - 1), T, new Date(T.getTime() + DAY)]) { const r = await ci(uA, a.code, { now: n }); got.push([r.ok === true ? "OK" : r.code, (await adm(a.id)).entries]); }
    eq(got, [["NOT_YET", 0], ["OK", 1], ["OK", 2], ["EXPIRED", 2], ["EXPIRED", 2]], "ขอบ");
  });
  await st("C-3", "MINOR-5 ออเดอร์กลับเป็น PENDING (ฉีด) ⇒ UNPAID ไม่เข้า · คืน PAID ⇒ เข้าได้ · ออเดอร์ PENDING ตั้งแต่แรก ⇒ UNPAID", async () => {
    needSetup(); needA32(); const ev = await fx(uA, "C3"); const t = await paidTicket(uA, ev); const a = t.a[0];
    await pool.query(`UPDATE "TicketOrder" SET status = 'PENDING' WHERE id = $1`, [t.orderId]); const r1 = await ci(uA, a.code);
    await pool.query(`UPDATE "TicketOrder" SET status = 'PAID' WHERE id = $1`, [t.orderId]); const r2 = await ci(uA, a.code);
    eq([r1.code, r2.ok, (await adm(a.id)).entries], ["UNPAID", true, 1], "UNPAID → PAID");
  });
  await st("C-4", "ตรึง: ยกเลิกออเดอร์ PENDING / ยกเลิกออเดอร์ PAID (คืนเงิน · cancelOrderAs wasPaid) ⇒ ตั๋ว VOID เช็กอินไม่ได้ (VOID) · entries/สถานะไม่เปลี่ยน", async () => {
    needSetup(); const ev = await fx(uA, "C4"); const p = await order(C(uA), ev.id, [[ev.types[0], 1]]); const d = await paidTicket(uA, ev);
    const c1 = await svc("cancelOrderAs", as(), { unitId: uA, orderId: p.orderId }); const c2 = await svc("cancelOrderAs", as(), { unitId: uA, orderId: d.orderId }); ok(c1.ok === true && c2.ok === true && c2.wasPaid === true, fmt([c1, c2]));
    const pa = (await adms(p.orderId))[0]; eq([(await ci(uA, pa.code)).code, (await ci(uA, d.a[0].code)).code, (await adm(pa.id)).entries, (await adm(d.a[0].id)).entries, (await adm(d.a[0].id)).status], ["VOID", "VOID", 0, 0, "VOID"], "VOID"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("C-5", "ตั๋วหลายครั้งที่ใช้ไปบางส่วน (entries 1/3) แล้วยกเลิก/คืนเงิน ⇒ VOID เข้าไม่ได้ · หมดอายุ (validTo อดีต) ⇒ EXPIRED · entries คงเดิม", async () => {
    needSetup(); needA32(); const ev = await fx(uA, "C5"); const t1 = await paidTicket(uA, ev); const t2 = await paidTicket(uA, ev);
    await pool.query(`UPDATE "TicketAdmission" SET "maxEntries" = 3 WHERE "orderId" = ANY($1::text[])`, [[t1.orderId, t2.orderId]]);
    ok((await ci(uA, t1.a[0].code)).ok === true && (await ci(uA, t2.a[0].code)).ok === true, "เข้าครั้งแรก");
    ok((await svc("cancelOrderAs", as(), { unitId: uA, orderId: t1.orderId })).ok === true, "คืนเงิน");
    await pool.query(`UPDATE "TicketAdmission" SET "validTo" = now() - interval '1 minute' WHERE id = $1`, [t2.a[0].id]);
    eq([(await ci(uA, t1.a[0].code)).code, (await adm(t1.a[0].id)).entries, (await ci(uA, t2.a[0].code)).code, (await adm(t2.a[0].id)).entries], ["VOID", 1, "EXPIRED", 1], "ไม่เข้า");
  });
  await st("C-6", "SN-9 checkInAs D10: สำเร็จ admission คีย์ {code typeName buyerName eventName entries maxEntries validTo} ค่าเท่าแถว · ล้ม (EXPIRED) มี admission {validFrom validTo entries maxEntries firstCheckedInAt} · NOT_FOUND ไม่มี admission · ไม่มีคีย์เข้าครั้งล่าสุด", async () => {
    needSetup(); needA32(); const ev = await fx(uA, "C6"); const t = await paidTicket(uA, ev, 2); const [a, b] = t.a;
    const F = thMid(TDAY - 1), T = thMid(TDAY + 2); await pool.query(`UPDATE "TicketAdmission" SET "maxEntries" = 2, "validFrom" = $2, "validTo" = $3 WHERE "orderId" = $1`, [t.orderId, F, T]);
    const r = await svc("checkInAs", as("ci"), { unitId: uA, code: a.code }); const ad = asRec(r.admission) ?? {};
    eq([r.ok, Object.keys(ad).sort(), ad.code, ad.typeName, ad.buyerName, ad.eventName, ad.entries, ad.maxEntries, isoOf(ad.validTo)], [true, ["buyerName", "code", "entries", "eventName", "maxEntries", "typeName", "validTo"], a.code, "C6", BUYER, "C6", 1, 2, T.toISOString()], "สำเร็จ");
    ok((await svc("checkInAs", as("ci"), { unitId: uA, code: b.code })).ok === true, "b ครั้งแรก"); const firstAt = (await adm(b.id)).checkedInAt;
    await pool.query(`UPDATE "TicketAdmission" SET "validTo" = now() - interval '1 minute' WHERE id = $1`, [b.id]); const vt = (await adm(b.id)).validTo;
    const f = await svc("checkInAs", as("ci"), { unitId: uA, code: b.code }); const fa = asRec(f.admission) ?? {};
    eq([f.ok, f.code, Object.keys(fa).sort(), isoOf(fa.validFrom), isoOf(fa.validTo), fa.entries, fa.maxEntries, isoOf(fa.firstCheckedInAt)], [false, "EXPIRED", ["entries", "firstCheckedInAt", "maxEntries", "validFrom", "validTo"], F.toISOString(), vt?.toISOString(), 1, 2, firstAt?.toISOString()], "ล้ม");
    const n = await svc("checkInAs", as("ci"), { unitId: uA, code: "TK-NOPE000000" }); eq([n.ok, n.code, "admission" in n ? n.admission ?? null : null], [false, "NOT_FOUND", null], "NOT_FOUND");
  });
  await st("C-7", "SN-10 D15: eventSummary.checkedIn = ไม่ VOID ∧ (CHECKED_IN ∨ entries ≥ 1) — ตั๋ว 3 ครั้งเข้า 1 (VALID) + CHECKED_IN + VALID 0 + VOID ที่เคยเข้า ⇒ 2 · admissionsTotal 3 · VM summary.checkedIn เท่ากัน", async () => {
    needSetup(); needA32(); const ev = await fx(uA, "C7"); const t = await paidTicket(uA, ev, 3); const v = await paidTicket(uA, ev);
    await pool.query(`UPDATE "TicketAdmission" SET "maxEntries" = 3 WHERE id = $1`, [t.a[0].id]); ok((await ci(uA, t.a[0].code)).ok === true && (await ci(uA, t.a[1].code)).ok === true, "เข้า");
    ok((await ci(uA, v.a[0].code)).ok === true, "เข้าแล้วยกเลิก"); await svc("cancelOrder", C(uA), v.orderId);
    const s = asRec(await svcFn("eventSummary")(tA, uA, ev.id)) ?? {}; const vm = await svc("loadTicketEventVM", as(), { unitId: uA, eventId: ev.id });
    eq([s.checkedIn, s.admissionsTotal, asRec(vm.summary)?.checkedIn], [2, 3, 2], "checkedIn");
  });
  await st("C-8", "ตรึง: ตั๋วข้อมูลเก่า CHECKED_IN + entries 0 ⇒ ALREADY ข้อความเดิม · entries คง 0 · นับใน checkedIn", async () => {
    needSetup(); const ev = await fx(uA, "C8"); const t = await paidTicket(uA, ev); await pool.query(`UPDATE "TicketAdmission" SET status = 'CHECKED_IN', "checkedInAt" = now(), entries = 0 WHERE id = $1`, [t.a[0].id]);
    const r = await ci(uA, t.a[0].code); eq([r.code, /^ตั๋วนี้เช็คอินไปแล้ว/.test(String(r.reason)), (await adm(t.a[0].id)).entries, asRec(await svcFn("eventSummary")(tA, uA, ev.id))?.checkedIn], ["ALREADY", true, 0, 1], "ข้อมูลเก่า");
  });
  await st("C-9", "ตรึง (OC-7): checkInAs สำเร็จ ⇒ checkedInBy = actorUserId · ไม่มีแถว AuditLog/OutboxEvent ใหม่จากเช็กอิน", async () => {
    needSetup(); const ev = await fx(uA, "C9"); const t = await paidTicket(uA, ev); const n = async () => (await q<{ a: number; o: number }>(`SELECT (SELECT count(*)::int FROM "AuditLog" WHERE "tenantId" = $1) a, (SELECT count(*)::int FROM "OutboxEvent" WHERE "tenantId" = $1) o`, [tA]))[0];
    const before = await n(); ok((await svc("checkInAs", as("ci2"), { unitId: uA, code: t.a[0].code })).ok === true, "เช็กอิน"); eq([await n(), (await adm(t.a[0].id)).checkedInBy], [before, U.ci2], "ผลข้างเคียง");
  });
  await st("C-10", "MINOR-5 แข่งจริง (เพิ่ม 19 ธ.ค. · ตรวจซ้ำ a3): เช็กอินผ่านทางอ่านก่อนแล้ว (ออเดอร์ PAID) ค้างที่ UPDATE (ผู้รอ Lock · ตัวขวางถือ SHARE บน TicketAdmission) · ระหว่างนั้นออเดอร์กลับ PENDING (commit) ⇒ ปล่อย ⇒ UNPAID entries 0 (PAID ต้องอยู่ใน WHERE ของ UPDATE) · ตัวควบคุม (ไม่เปลี่ยนออเดอร์) ⇒ สำเร็จ entries 1", async () => {
    // C-3 ฉีดสถานะก่อนเรียก ⇒ ทางอ่านก่อน (svc ตรวจ order.status ก่อน UPDATE) ก็ตอบ UNPAID ได้ — แยกไม่ออกว่า EXISTS … PAID อยู่ใน WHERE จริง
    //   ข้อนี้ให้ทางอ่านก่อนเห็น PAID แล้วเปลี่ยนสถานะก่อน UPDATE ได้ snapshot (READ COMMITTED: คำสั่งที่รอล็อกตารางได้ snapshot ใหม่หลังได้ล็อก)
    needSetup(); needA32(); const got: unknown[] = [];
    for (const variant of ["flip", "control"] as const) {
      const ev = await fx(uA, `C10${variant}`); const t = await paidTicket(uA, ev); const a = t.a[0];
      const b = await blocker(`LOCK TABLE "TicketAdmission" IN SHARE MODE`, []); let w: number[] = [], r: Rec = {};
      try {
        const p = ci(uA, a.code); w = await blockedBy(b.pid, 1, 10_000);
        if (variant === "flip" && w.length) await pool.query(`UPDATE "TicketOrder" SET status = 'PENDING' WHERE id = $1`, [t.orderId]);
        await b.release(); r = await withTimer(p, 30_000, `C-10 ${variant}`);
      } finally { await b.release(); }
      got.push([variant, w.length >= 1, r.ok === true ? "OK" : r.code, (await adm(a.id)).entries, r.ok === true ? null : r.reason]);
    }
    eq(got, [["flip", true, "UNPAID", 0, "ออเดอร์นี้ยังไม่ชำระเงิน"], ["control", true, "OK", 1, null]], "แข่ง PAID");
  });
  await st("C-11", "SN-8 entries < maxEntries อยู่ใน WHERE เอง (เพิ่ม 19 ธ.ค. · ตรวจซ้ำ a3): แถวไม่คงที่ที่ฉีด (status VALID แต่ entries = maxEntries 3) ⇒ ALREADY \"ใช้ครบ 3 ครั้งแล้ว\" · entries คง 3 · สถานะ VALID (ไม่พึ่งสถานะ CHECKED_IN อย่างเดียว)", async () => {
    // ตัวกลายพันธุ์ "ตัด entries < maxEntries ออกจาก WHERE แต่คง status = 'VALID'" ไม่มีข้ออื่นจับ (สถานะ CHECKED_IN ตั้งพร้อม entries ครบ) — ข้อนี้ปิดช่องนั้น
    needSetup(); needA32(); const ev = await fx(uA, "C11"); const t = await paidTicket(uA, ev); const a = t.a[0];
    await pool.query(`UPDATE "TicketAdmission" SET "maxEntries" = 3, entries = 3, "checkedInAt" = now(), "checkedInBy" = $2 WHERE id = $1`, [a.id, U.oa]);
    const r = await ci(uA, a.code); const x = await adm(a.id);
    eq([r, x.entries, x.status, x.checkedInBy], [{ ok: false, reason: "ใช้ครบ 3 ครั้งแล้ว", code: "ALREADY" }, 3, "VALID", U.oa], "ไม่เกิน maxEntries");
  });
  groupLine("C");

  // ═══════════════ X. ผู้รอล็อกจริง / ยิงพร้อมกัน ═══════════════
  console.log("\n── X: ผู้รอล็อกจริง (สองการเชื่อมต่อ · A ค้างหลังได้ล็อก · B wait_event_type=Lock) · ยิงพร้อมกัน ──");
  /** สแกนตั๋วใบเดียวสองการเชื่อมต่อ: A ค้างหลัง UPDATE · B รอแถว · variant abort = A ล้มหลังได้ล็อก */
  const raceCheckIn = async (tag: string, a: AdmRow, variant: "commit" | "abort") => {
    const K = advKey(); const b = await advBlocker(K); const sq = variant === "abort" ? await seqOnce(tag) : "";
    const body = variant === "abort" ? `IF nextval('"${sq}"') = 1 THEN PERFORM pg_advisory_xact_lock(${K}::bigint); RAISE EXCEPTION 'QC_ABORT_A'; END IF` : `PERFORM pg_advisory_xact_lock(${K}::bigint)`;
    const drop = await trig(tag, "TicketAdmission", "AFTER UPDATE", `NEW.id = ${lit(a.id)} AND NEW.status::text <> 'VOID'`, body);
    let wa: number[] = [], wb: number[] = [], rs: Rec[] = [];
    try { const pa = ci(uA, a.code); wa = await advWaiters(1, 10_000, K); const pb = ci(uA, a.code, { userId: U.ci2 }); wb = wa.length ? await blockedBy(wa[0]) : []; await b.release(); rs = await withTimer(Promise.all([pa, pb]), 30_000, tag); } finally { await b.release(); await drop(); }
    return { waited: wa.length >= 1 && wb.length >= 1, dl: rs.some(isDeadlock), rs };
  };
  await st("X-1", "ผู้รอล็อก 11 (maxEntries 1 · สองลำดับ): A commit ⇒ A สำเร็จ B ข้อความเดิม \"ตั๋วนี้เพิ่งถูกเช็คอินไปแล้ว\" entries 1 · A ล้มหลังได้ล็อก ⇒ B สำเร็จ entries 1 · ไม่มี 40P01", async () => {
    needSetup(); needA32(); const got: unknown[] = [];
    for (const v of ["commit", "abort"] as const) { const ev = await fx(uA, `X1${v}`); const t = await paidTicket(uA, ev); const r = await raceCheckIn(`x1${v}`, t.a[0], v); const x = await adm(t.a[0].id);
      got.push([v, r.waited, r.dl, v === "commit" ? [r.rs[0].ok, r.rs[1]] : [r.rs[0].ok, r.rs[1].ok], x.entries, x.status, x.checkedInBy]); }
    eq(got, [["commit", true, false, [true, { ok: false, reason: "ตั๋วนี้เพิ่งถูกเช็คอินไปแล้ว", code: "ALREADY" }], 1, "CHECKED_IN", U.ci], ["abort", true, false, ["THROW", true], 1, "CHECKED_IN", U.ci2]], "สองลำดับ");
  });
  await st("X-2", "ผู้รอล็อก 11 (maxEntries 3 · entries 2 · สองลำดับ): A commit (ครั้งที่ 3) ⇒ B ALREADY \"ใช้ครบ 3 ครั้งแล้ว\" entries 3 · A ล้ม ⇒ B สำเร็จ entries 3 CHECKED_IN · ไม่เกิน maxEntries", async () => {
    needSetup(); needA32(); const got: unknown[] = [];
    for (const v of ["commit", "abort"] as const) { const ev = await fx(uA, `X2${v}`); const t = await paidTicket(uA, ev); await pool.query(`UPDATE "TicketAdmission" SET "maxEntries" = 3, entries = 2, "checkedInAt" = now(), "checkedInBy" = $2 WHERE id = $1`, [t.a[0].id, U.oa]);
      const r = await raceCheckIn(`x2${v}`, t.a[0], v); const x = await adm(t.a[0].id); got.push([v, r.waited, r.dl, v === "commit" ? [r.rs[0].ok, r.rs[1]] : [r.rs[0].ok, r.rs[1].ok], x.entries, x.status]); }
    eq(got, [["commit", true, false, [true, { ok: false, reason: "ใช้ครบ 3 ครั้งแล้ว", code: "ALREADY" }], 3, "CHECKED_IN"], ["abort", true, false, ["THROW", true], 3, "CHECKED_IN"]], "สองลำดับ");
  });
  await st("X-3", "ยิงพร้อมกัน 12 คำขอ (checkIn 8 + checkInAs 4) บนตั๋ว maxEntries 3 ⇒ สำเร็จ 3 พอดี · entries 3 · CHECKED_IN · ที่เหลือ ALREADY · ไม่มี 40P01", async () => {
    needSetup(); needA32(); const ev = await fx(uA, "X3"); const t = await paidTicket(uA, ev); const a = t.a[0]; await pool.query(`UPDATE "TicketAdmission" SET "maxEntries" = 3 WHERE id = $1`, [a.id]);
    const ps = [...Array.from({ length: 8 }, () => ci(uA, a.code)), ...Array.from({ length: 4 }, () => svc("checkInAs", as("ci"), { unitId: uA, code: a.code }))];
    const rs = await withTimer(Promise.all(ps), 60_000, "X-3"); const x = await adm(a.id);
    eq([rs.length, rs.filter((r) => r.ok === true).length, rs.filter((r) => r.ok === false && r.code === "ALREADY").length, rs.some(isDeadlock), x.entries, x.status], [12, 3, 9, false, 3, "CHECKED_IN"], "พร้อมกัน");
  });
  await st("X-4", "checkIn ∥ cancelOrder ใบเดียว (สองลำดับ · ผู้รอจริง): เช็กอินถือแถวก่อน ⇒ ยกเลิกรอแถวตั๋ว · ปล่อย ⇒ เช็กอินสำเร็จแล้วตั๋ว VOID · ยกเลิกถือก่อน ⇒ เช็กอินรอ · ปล่อย ⇒ VOID entries 0 · สมดุล · ไม่มี 40P01", async () => {
    needSetup(); needA32(); const got: unknown[] = [];
    { const ev = await fx(uA, "X4a"); const t = await paidTicket(uA, ev); const a = t.a[0]; const K = advKey(); const b = await advBlocker(K);
      const drop = await trig("x4a", "TicketAdmission", "AFTER UPDATE", `NEW.id = ${lit(a.id)} AND NEW.status::text <> 'VOID'`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
      let wa: number[] = [], wb: number[] = [], rs: Rec[] = [];
      try { const pc = ci(uA, a.code); wa = await advWaiters(1, 10_000, K); const px = svc("cancelOrder", C(uA), t.orderId); wb = wa.length ? await blockedBy(wa[0]) : []; await b.release(); rs = await withTimer(Promise.all([pc, px]), 30_000, "X-4a"); } finally { await b.release(); await drop(); }
      const x = await adm(a.id); got.push(["checkInFirst", wa.length >= 1 && wb.length >= 1, rs.some(isDeadlock), rs[0].ok, x.entries, x.status, (await ord(t.orderId))?.status, await balance(ev.id)]); }
    { const ev = await fx(uA, "X4b"); const t = await paidTicket(uA, ev); const a = t.a[0]; const K = advKey(); const b = await advBlocker(K);
      const drop = await trig("x4b", "TicketAdmission", "AFTER UPDATE", `NEW.id = ${lit(a.id)} AND NEW.status::text = 'VOID'`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
      let wa: number[] = [], wb: number[] = [], rs: Rec[] = [];
      try { const px = svc("cancelOrder", C(uA), t.orderId); wa = await advWaiters(1, 10_000, K); const pc = ci(uA, a.code); wb = wa.length ? await blockedBy(wa[0]) : []; await b.release(); rs = await withTimer(Promise.all([px, pc]), 30_000, "X-4b"); } finally { await b.release(); await drop(); }
      const x = await adm(a.id); got.push(["cancelFirst", wa.length >= 1 && wb.length >= 1, rs.some(isDeadlock), rs[1].code, x.entries, x.status, (await ord(t.orderId))?.status, await balance(ev.id)]); }
    eq(got, [["checkInFirst", true, false, true, 1, "VOID", "CANCELLED", []], ["cancelFirst", true, false, "VOID", 0, "VOID", "CANCELLED", []]], "สองลำดับ");
  });
  await st("X-5", "ผู้รอล็อก 10: updateSession ยืดช่วง ∥ createSessions ช่วงที่ทับ (สองลำดับ · ผู้รอที่ E จริง) ⇒ ผู้มาก่อนสำเร็จ ผู้รอได้ SESSION_OVERLAP · ไม่มีช่วงทับในฐาน · ไม่มี 40P01", async () => {
    needSetup(); await odOn(); const got: unknown[] = []; const W1: [Date, Date] = [thMid(TDAY + 400), thMid(TDAY + 430)];
    const overlaps = async (evId: string) => (await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketSession" a JOIN "TicketSession" b ON a."eventId" = b."eventId" AND a.id < b.id WHERE a."eventId" = $1 AND a.status <> 'CANCELLED' AND b.status <> 'CANCELLED' AND a."startsAt" < b."endsAt" AND b."startsAt" < a."endsAt"`, [evId]))[0].n;
    const upd = (s: string) => svc("updateSession", as(), { unitId: uOD, sessionId: s, endsAt: thMid(TDAY + 435).toISOString() });
    const crt = (e: string) => svc("createSessions", as(), { unitId: uOD, eventId: e, mode: "SLOTS", slots: [{ startsAt: thMid(TDAY + 432).toISOString(), endsAt: thMid(TDAY + 440).toISOString() }], capacity: null });
    { const ev = await mkOD(uOD, "X5a", [W1], [{ name: "X5a", quota: 5 }]); const K = advKey(); const b = await advBlocker(K);
      const drop = await trig("x5a", "TicketSession", "AFTER UPDATE", `NEW.id = ${lit(ev.s)}`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`); let wa: number[] = [], wb: number[] = [], rs: Rec[] = [];
      try { const pu = upd(ev.s); wa = await advWaiters(1, 10_000, K); const pc = crt(ev.id); wb = wa.length ? await blockedBy(wa[0]) : []; await b.release(); rs = await withTimer(Promise.all([pu, pc]), 30_000, "X-5a"); } finally { await b.release(); await drop(); }
      got.push(["updateFirst", wa.length >= 1 && wb.length >= 1, rs.some(isDeadlock), rs[0].ok, rs[1].code, await overlaps(ev.id)]); }
    { const ev = await mkOD(uOD, "X5b", [W1], [{ name: "X5b", quota: 5 }]); const K = advKey(); const b = await advBlocker(K);
      const drop = await trig("x5b", "TicketSession", "AFTER INSERT", `NEW."eventId" = ${lit(ev.id)}`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`); let wa: number[] = [], wb: number[] = [], rs: Rec[] = [];
      try { const pc = crt(ev.id); wa = await advWaiters(1, 10_000, K); const pu = upd(ev.s); wb = wa.length ? await blockedBy(wa[0]) : []; await b.release(); rs = await withTimer(Promise.all([pc, pu]), 30_000, "X-5b"); } finally { await b.release(); await drop(); }
      got.push(["createFirst", wa.length >= 1 && wb.length >= 1, rs.some(isDeadlock), rs[0].ok, rs[1].code, await overlaps(ev.id)]); }
    eq(got, [["updateFirst", true, false, true, "SESSION_OVERLAP", 0], ["createFirst", true, false, true, "SESSION_OVERLAP", 0]], "สองลำดับ");
  });
  await st("X-6", "updateSession(cutoff อดีต) ∥ createOrder บน OPEN_DATED (สองลำดับ · ผู้รอที่ 1a จริง): ปิดขายก่อน ⇒ ขายที่รอล้ม (อ่าน cutoff หลัง 1a) ไม่มีออเดอร์ · ขายก่อน ⇒ ขายสำเร็จ แล้ว updateSession แก้ cutoff ได้ · สมดุล · ไม่มี 40P01", async () => {
    needSetup(); await odOn(); const got: unknown[] = []; const cut = () => addMin(new Date(), -1).toISOString();
    { const ev = await mkOD(uOD, "X6a", [WR], [{ name: "X6a", quota: 5 }]); const K = advKey(); const b = await advBlocker(K);
      const drop = await trig("x6a", "TicketSession", "AFTER UPDATE", `NEW.id = ${lit(ev.s)} AND NEW."cutoffAt" IS NOT NULL`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`); let wa: number[] = [], wb: number[] = [], rs: Rec[] = [];
      try { const pu = svc("updateSession", as(), { unitId: uOD, sessionId: ev.s, cutoffAt: cut() }); wa = await advWaiters(1, 10_000, K); const po = order(C(uOD), ev.id, [[ev.types[0], 1]]); wb = wa.length ? await blockedBy(wa[0]) : []; await b.release(); rs = await withTimer(Promise.all([pu, po]), 30_000, "X-6a"); } finally { await b.release(); await drop(); }
      got.push(["cutoffFirst", wa.length >= 1 && wb.length >= 1, rs.some(isDeadlock), rs[0].ok, rs[1].ok, await ordersOf(ev.id), await balance(ev.id)]); }
    { const ev = await mkOD(uOD, "X6b", [WR], [{ name: "X6b", quota: 5 }]); const K = advKey(); const b = await advBlocker(K);
      const drop = await trig("x6b", "TicketAdmission", "AFTER INSERT", `NEW."eventId" = ${lit(ev.id)}`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`); let wa: number[] = [], wb: number[] = [], rs: Rec[] = [];
      try { const po = order(C(uOD), ev.id, [[ev.types[0], 1]]); wa = await advWaiters(1, 10_000, K); const pu = svc("updateSession", as(), { unitId: uOD, sessionId: ev.s, cutoffAt: cut() }); wb = wa.length ? await blockedBy(wa[0]) : []; await b.release(); rs = await withTimer(Promise.all([po, pu]), 30_000, "X-6b"); } finally { await b.release(); await drop(); }
      const after = await order(C(uOD), ev.id, [[ev.types[0], 1]]); got.push(["saleFirst", wa.length >= 1 && wb.length >= 1, rs.some(isDeadlock), rs[0].ok, rs[1].ok, after.ok, await ordersOf(ev.id), await balance(ev.id)]); }
    eq(got, [["cutoffFirst", true, false, true, false, 0, []], ["saleFirst", true, false, true, true, false, 1, []]], "สองลำดับ");
  });
  await st("X-7", "ยิงพร้อมกัน 30 คำขอขาย (createOrder 10 · createOrderAs 10 · sellAtCounterAs 10) บนช่วง OPEN_DATED โควตา 5 ⇒ สำเร็จ 5 พอดี · ตั๋ว 5 ใบมี validTo · สมดุล · ไม่มี 40P01", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "X7", [WR], [{ name: "X7", quota: 5, validDays: 2 }]);
    const ps = [...Array.from({ length: 10 }, () => order(C(uOD), ev.id, [[ev.types[0], 1]])), ...Array.from({ length: 10 }, () => orderAs("oa", uOD, ev.id, [[ev.types[0], 1]])), ...Array.from({ length: 10 }, () => sell("oa", uOD, ev, 1))];
    const rs = await withTimer(Promise.all(ps), 120_000, "X-7");
    const n = (await q<{ n: number; v: number }>(`SELECT count(*)::int n, count("validTo")::int v FROM "TicketAdmission" WHERE "eventId" = $1 AND status::text <> 'VOID'`, [ev.id]))[0];
    eq([rs.filter((r) => r.ok === true).length, rs.some(isDeadlock), n.n, n.v, (await sess(ev.s)).sold], [5, false, 5, 5, 5], "พร้อมกัน"); eq(await balance(ev.id), [], "สมดุล");
  });
  groupLine("X");

  // ═══════════════ M. เงิน (สตางค์จำนวนเต็ม) ═══════════════
  console.log("\n── M: เงิน — ยอดสตางค์ · รับเงินทางเดิม · คืนเงิน · หมดอายุไม่คืน ──");
  await st("M-1", "ยอดออเดอร์ OPEN_DATED = Σ ราคา × จำนวน (สตางค์จำนวนเต็ม · 35,050×3 + 12,000×2 = 129,150) · ตั๋วราคาต่อใบ · sellAtCounterAs paid:true หน่วยไม่ผูก POS ⇒ PAID + outbox ticket.order.paid 1 + audit ticket.order.create {requestId} · eventSummary.paidRevenueSatang", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "M1", [WR], [{ name: "M1a", quota: 9, price: 35_050 }, { name: "M1b", quota: 9, price: 12_000 }]);
    const o = await order(C(uOD), ev.id, [[ev.types[0], 3], [ev.types[1], 2]]); ok(o.ok === true, fmt(o)); eq([o.totalSatang, (await ord(o.orderId))?.totalSatang, (await adms(o.orderId)).map((a) => a.priceSatang).sort((x, y) => x - y)], [129_150, 129_150, [12_000, 12_000, 35_050, 35_050, 35_050]], "ยอด");
    const rq = randomUUID(); const r = await svc("sellAtCounterAs", as(), { unitId: uOD, eventId: ev.id, requestId: rq, buyerName: BUYER, lines: [{ ticketTypeId: ev.types[0], qty: 2 }], paid: true });
    ok(r.ok === true && r.outcome === "PAID" && r.totalSatang === 70_100 && Number.isInteger(r.totalSatang), fmt(r));
    const ob = (await q<{ n: number }>(`SELECT count(*)::int n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'ticket.order.paid' AND "idempotencyKey" = $2`, [tA, `ticket.order.paid#${String(r.orderId)}`]))[0].n;
    const au = await q(`SELECT 1 FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'ticket.order.create' AND after->>'requestId' = $2`, [tA, rq]);
    eq([ob, au.length, (await adms(r.orderId)).every((a) => a.validTo !== null), asRec(await svcFn("eventSummary")(tA, uOD, ev.id))?.paidRevenueSatang], [1, 1, true, 70_100], "รับเงิน");
  });
  await st("M-2", "OC-11 หมดอายุไม่คืนเงิน: ตั๋ว PAID ที่ validTo ผ่านแล้ว ⇒ เช็กอิน EXPIRED · ออเดอร์คง PAID ยอดเท่าเดิม · ไม่มี outbox/บิล/audit/ยกเลิก ของอีเวนต์/ออเดอร์นี้ · รันตัวกวาด expireHolds (ตัวควบคุมบวก: hold หมดเวลาของข้อนี้ถูกกวาดจริง) แล้วอีเวนต์/ออเดอร์นี้ไม่เปลี่ยน", async () => {
    // ORACLE-EDIT (ผู้เขียนข้อสอบ 19 ธ.ค. 2569 · ตรวจซ้ำ a3): เดิมเทียบ snapT() ทั้งร้าน A หลังเรียกตัวกวาดทั้งระบบ ⇒ แดงเมื่อรันต่อจาก O-10 (O-10 ใช้ ctx.now อดีต
    //   ทิ้ง hold หมดเวลา + ออเดอร์ PENDING ในร้าน A · ตัวกวาดยกเลิกตามสัญญา K1.1 — ถูกต้อง) · ยืนยันแล้ว: K12_ONLY=M-2 เขียว · K12_ONLY=O-10,M-2 แดง
    //   ⇒ เทียบเฉพาะแถวของอีเวนต์/ออเดอร์ของข้อนี้ (snapE) + ตัวควบคุมบวกว่าตัวกวาดทำงานจริงในรันนี้ (hold หมดเวลาบนอีเวนต์อื่นของข้อนี้ถูกปล่อย)
    needSetup(); needA32(); const ev = await fx(uA, "M2"); const t = await paidTicket(uA, ev, 2); await pool.query(`UPDATE "TicketAdmission" SET "validFrom" = now() - interval '5 days', "validTo" = now() - interval '1 minute' WHERE "orderId" = $1`, [t.orderId]);
    const pcEv = await fx(uA, "M2pc"); const pc = await holdOf(sctx(uA, addMin(new Date(), -24 * 60)), [line(uA, pcEv.id, pcEv.s, [[pcEv.types[0], 1]])]); ok(pc.h.ok === true, `hold ตัวควบคุม ${fmt(pc.h)}`);
    eq([(await q<{ s: string }>(`SELECT status s FROM "TicketHold" WHERE id = $1`, [pc.holdId]))[0]?.s, (await sess(pcEv.s)).held], ["ACTIVE", 1], "hold ตัวควบคุมก่อนกวาด");
    const before = await snapE(ev.id); const r = await ci(uA, t.a[0].code); codeR(r, "EXPIRED", "เช็กอิน");
    const ex = await call(JOBS.mod?.expireHolds as AnyFn, asRec(DBI.mod)?.prisma, new Date()); ok(ex.ok !== "THROW", `ตัวกวาด ${fmt(ex)}`);
    eq([(await q<{ s: string }>(`SELECT status s FROM "TicketHold" WHERE id = $1`, [pc.holdId]))[0]?.s !== "ACTIVE", (await sess(pcEv.s)).held], [true, 0], "ตัวควบคุมบวก: ตัวกวาดปล่อย hold หมดเวลา");
    eq([await snapE(ev.id), (await ord(t.orderId))?.status, (await ord(t.orderId))?.totalSatang, (await adms(t.orderId)).map((a) => [a.status, a.entries])], [before, "PAID", 20_000, [["VALID", 0], ["VALID", 0]]], "ไม่มีอะไรเปลี่ยน");
  });
  await st("M-3", "คืนเงิน = ยกเลิกออเดอร์ PAID (cancelOrderAs) บน OPEN_DATED ⇒ wasPaid true · ตั๋ว VOID · ที่คืนช่วง · เช็กอินไม่ได้ · ยอด totalSatang ไม่ถูกแก้ · สมดุล", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "M3", [WR], [{ name: "M3", quota: 5, price: 15_075 }]); const t = await paidTicket(uOD, ev, 2);
    const c = await svc("cancelOrderAs", as(), { unitId: uOD, orderId: t.orderId }); ok(c.ok === true && c.wasPaid === true, fmt(c));
    eq([(await ord(t.orderId))?.status, (await ord(t.orderId))?.totalSatang, (await adms(t.orderId)).map((a) => a.status), (await sess(ev.s)).sold, (await ci(uOD, t.a[0].code)).code], ["CANCELLED", 30_150, ["VOID", "VOID"], 0, "VOID"], "คืน"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("M-4", "OPEN_DATED บนหน่วยผูก POS (ไม่บังคับกะ): sellAtCounterAs paid:true ⇒ PAID + บิล ticket-sale-<id> PAID ยอด = totalSatang · ตั๋วมี validFrom/validTo", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uPos, "M4", [WR], [{ name: "M4", quota: 5, price: 22_225, validDays: 1 }]);
    const r = await svc("sellAtCounterAs", as(), { unitId: uPos, eventId: ev.id, requestId: randomUUID(), buyerName: BUYER, lines: [{ ticketTypeId: ev.types[0], qty: 2 }], paid: true }); ok(r.ok === true && r.outcome === "PAID", fmt(r));
    const sale = (await q<{ status: string; total: number }>(`SELECT status::text status, "grandTotalSatang" total FROM "PosSale" WHERE "tenantId" = $1 AND "idempotencyKey" = $2`, [tA, `ticket-sale-${String(r.orderId)}`]))[0];
    const e = expectValidity(new Date(), WR[0], WR[1], 1); eq([sale?.status, sale?.total, (await ord(r.orderId))?.totalSatang, (await adms(r.orderId)).map((a) => [a.validFrom?.toISOString(), a.validTo?.toISOString()])], ["PAID", 44_450, 44_450, [[e!.validFrom, e!.validTo], [e!.validFrom, e!.validTo]]], "บิล");
  });
  groupLine("M");

  // ═══════════════ T. แยกร้าน · สิทธิ์ ═══════════════
  console.log("\n── T: แยกร้าน · สิทธิ์ (§5.5 · §8.1.1) ──");
  await st("T-1", "แยกร้าน/หน่วย: ร้าน B (ผู้ใช้ B บนหน่วย A ⇒ NOT_FOUND · หน่วยตัวเองกับรหัสร้าน A ⇒ NOT_FOUND) · หน่วยอื่นร้านเดียวกัน ⇒ NOT_FOUND · checkIn เดิมด้วย ctx ร้าน B ⇒ NOT_FOUND · อ่านตั๋ว/VM ร้าน A ไม่ได้ · ตั๋วไม่ถูกแตะ", async () => {
    needSetup(); const ev = await fx(uA, "T1"); const t = await paidTicket(uA, ev); const a = t.a[0]; const before = await snapT();
    const r1 = await svc("checkInAs", as("ob", tB), { unitId: uA, code: a.code }); const r2 = await svc("checkInAs", as("ob", tB), { unitId: uB, code: a.code });
    const r3 = await svc("checkInAs", as("ci"), { unitId: uO, code: a.code }); const r4 = await svc("checkIn", C(uB, tB), a.code); const r5 = await svc("checkIn", C(uA, tB), a.code);
    const la = asArr(await svcFn("listAdmissions")(tB, uA, ev.id)); const vm = await svc("loadTicketEventVM", as("ob", tB), { unitId: uA, eventId: ev.id });
    eq([r1.code, r2.code, r3.code, r4.code, r5.code, la.length, vm.code], ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND", 0, "NOT_FOUND"], "แยก");
    eq([await snapT(), (await adm(a.id)).status, (await adm(a.id)).entries], [before, "VALID", 0], "ไม่แตะ");
  });
  await st("T-2", "สิทธิ์: checkInAs ไม่มี ticket.checkin.scan ⇒ FORBIDDEN {action} · createEventAs OPEN_DATED ไม่มี event.create ⇒ FORBIDDEN action (ก่อนสวิตช์) · addTicketTypeAs/updateTicketTypeAs validDays ด้วย type.delete อย่างเดียว ⇒ FORBIDDEN ticket.type.create · createSessions บน OPEN_DATED ไม่มี session.edit ⇒ FORBIDDEN · sellAtCounterAs ไม่มี order.create ⇒ FORBIDDEN · ไม่เขียน", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "T2", [WF], [{ name: "T2", quota: 5 }]); const t = await mkOD(uOD, "T2b", [WR], [{ name: "T2b", quota: 5 }]); const tk = await paidTicket(uOD, t); const before = await snapT();
    const act = (r: Rec) => [r.code, asRec(r.details)?.action];
    const got = [
      act(await svc("checkInAs", as("oc"), { unitId: uOD, code: tk.a[0].code })),
      act(await svc("createEventAs", as("tc"), { unitId: uOD, name: "x", saleMode: "OPEN_DATED", startAt: WF[0].toISOString(), endAt: WF[1].toISOString() })),
      act(await svc("addTicketTypeAs", as("td"), { unitId: uOD, eventId: ev.id, name: "x", priceSatang: 100, quota: 1, validDays: 3 })),
      act(await svc("updateTicketTypeAs", as("td"), { unitId: uOD, ticketTypeId: ev.types[0], validDays: 3 })),
      act(await svc("createSessions", as("oc"), { unitId: uOD, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: thMid(TDAY + 200).toISOString(), endsAt: thMid(TDAY + 210).toISOString() }], capacity: null })),
      act(await sell("ci", uOD, ev, 1)),
    ];
    eq(got, [["FORBIDDEN", "ticket.checkin.scan"], ["FORBIDDEN", "ticket.event.create"], ["FORBIDDEN", "ticket.type.create"], ["FORBIDDEN", "ticket.type.create"], ["FORBIDDEN", "ticket.session.edit"], ["FORBIDDEN", "ticket.order.create"]], "สิทธิ์");
    eq(await snapT(), before, "ไม่เขียน");
  });
  await st("T-3", "สวิตช์แยกหน่วย/ร้าน: เปิดที่ uOD ไม่มีผลกับ uA (ร้านเดียวกัน) และร้าน B ⇒ ขายบนอีเวนต์ OPEN_DATED ของหน่วยที่ไม่เปิด = FORBIDDEN · หน่วยที่เปิดขายได้", async () => {
    needSetup(); await odOn(); const a = await mkOD(uA, "T3a", [WR], [{ name: "T3a", quota: 5 }]); const b = await mkOD(uB, "T3b", [WR], [{ name: "T3b", quota: 5 }], true, tB); const o = await mkOD(uOD, "T3o", [WR], [{ name: "T3o", quota: 5 }]);
    fbd(await orderAs("oa", uA, a.id, [[a.types[0], 1]]), "uA"); fbd(await svc("createOrderAs", as("ob", tB), { unitId: uB, eventId: b.id, buyerName: BUYER, lines: [{ ticketTypeId: b.types[0], qty: 1 }] }), "ร้าน B");
    eq(await order(C(uB, tB), b.id, [[b.types[0], 1]]), { ok: false, reason: OD_TH }, "ร้าน B createOrder เดิม"); ok((await orderAs("oa", uOD, o.id, [[o.types[0], 1]])).ok === true, "uOD ขายได้");
  });
  groupLine("T");

  // ═══════════════ V. รอบแก้ r1 (ผู้สร้างเพิ่ม · มติผู้คุม r1 · ข้อเดิมไม่แตะ) ═══════════════
  console.log("\n── V: รอบแก้ r1 — ตัวอ่านจอ openDatedEnabled/editTimeReason · updateEventAs กติกาช่วง · audit before ของประเภท ──");
  const HAS_ORDERS_TH = "รอบนี้มีคนซื้อหรือถือตั๋วไว้แล้ว";
  await st("V-1", "MAJOR-1 (ก): loadTicketEventVM.openDatedEnabled = ค่าสวิตช์ของหน่วย (uA ปิด ⇒ false · uOD เปิด ⇒ true) · คำสั่งของตัวอ่าน (opts.db) เท่ากันทั้งสองค่าสวิตช์และเท่ากับอีเวนต์ SESSION · ≤ 18", async () => {
    needSetup(); await odOn();
    const PC = await tryImport("@prisma/client"), PA = await tryImport("@prisma/adapter-pg");
    const cl = new (PC.mod?.PrismaClient as new (o: Rec) => Rec)({ adapter: new (PA.mod?.PrismaPg as new (o: Rec) => unknown)({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
    let n = 0; (cl.$on as AnyFn).call(cl, "query", () => { n++; });
    try {
      const off = await mkOD(uA, "V1off", [WF], [{ name: "V1off", quota: 5 }]); const on = await mkOD(uOD, "V1on", [WF], [{ name: "V1on", quota: 5 }]); const ses = await fx(uOD, "V1s");
      const rd = async (unitId: string, eventId: string, sessionId: string) => { n = 0; const vm = await svc("loadTicketEventVM", as(), { unitId, eventId, sessionId }, { db: cl }); ok(vm.ok === true, fmt(vm).slice(0, 200)); return [vm.openDatedEnabled, n] as const; };
      const a = await rd(uA, off.id, off.s), b = await rd(uOD, on.id, on.s), c = await rd(uOD, ses.id, ses.s);
      ok(a[1] > 0 && a[1] <= 18, `งบ ${a[1]}`); eq([a[0], b[0], c[0], b[1], c[1]], [false, true, true, a[1], a[1]], "ค่าสวิตช์/จำนวนคำสั่ง");
    } finally { try { await (cl.$disconnect as AnyFn).call(cl); } catch { /* */ } }
  });
  await st("V-2", "MAJOR-1 (ข): แผงช่วง OPEN_DATED ยอด 0 ⇒ canEditTime true · editTimeReason null · updateSession แก้ endsAt ได้จริง · ขายแล้ว ⇒ editTimeReason = เหตุเดียวกับรอบเวลา (มีคนซื้อ) · updateSession แก้ endsAt ⇒ SESSION_HAS_ORDERS", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "V2", [WF], [{ name: "V2", quota: 5 }]); const se = await fx(uOD, "V2s");
    const panel = async (e: Ev) => asRec((await svc("loadTicketEventVM", as(), { unitId: uOD, eventId: e.id, sessionId: e.s })).panel) ?? {};
    const p0 = await panel(ev); const u0 = await svc("updateSession", as(), { unitId: uOD, sessionId: ev.s, endsAt: thMid(TDAY + 135).toISOString() });
    ok((await order(C(uOD), ev.id, [[ev.types[0], 1]])).ok === true, "ขาย OD"); ok((await order(C(uOD), se.id, [[se.types[0], 1]])).ok === true, "ขาย SESSION");
    const p1 = await panel(ev), ps = await panel(se); const u1 = await svc("updateSession", as(), { unitId: uOD, sessionId: ev.s, endsAt: thMid(TDAY + 140).toISOString() });
    eq([p0.canEditTime, p0.editTimeReason, u0.ok, (await sess(ev.s)).endsAt?.toISOString(), p1.canEditTime, p1.editTimeReason, ps.editTimeReason, u1.code],
      [true, null, true, thMid(TDAY + 135).toISOString(), false, HAS_ORDERS_TH, HAS_ORDERS_TH, "SESSION_HAS_ORDERS"], "แผง = updateSession");
  });
  await st("V-3", "MINOR-1 (ค): updateEventAs บน OPEN_DATED ช่วงเดียว ยอด 0: endAt null ⇒ VALIDATION END_REQUIRED · endAt ก่อน cutoffAt ของช่วง ⇒ CUTOFF_OUTSIDE_WINDOW · startAt อย่างเดียวเลย endAt ⇒ END_BEFORE_START · ไม่เขียน · endAt ที่ถูก ⇒ ได้ + ช่วงตาม · updateEvent เดิม endAt null ⇒ throw ไม่เขียน · SESSION: endAt null ⇒ ok (ผลเดิม)", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "V3", [WF], [{ name: "V3", quota: 5 }]); const up = (x: Rec) => svc("updateEventAs", as(), { unitId: uOD, eventId: ev.id, ...x });
    ok((await svc("updateSession", as(), { unitId: uOD, sessionId: ev.s, cutoffAt: thMid(TDAY + 60).toISOString() })).ok === true, "ตั้ง cutoff");
    const before = await snapT();
    const r1 = await up({ endAt: null }), r2 = await up({ endAt: thMid(TDAY + 50).toISOString() }), r3 = await up({ startAt: thMid(TDAY + 200).toISOString() });
    let legacy = ""; try { await svcFn("updateEvent")(C(uOD), ev.id, { endAt: null }); legacy = "NO_THROW"; } catch (e) { legacy = errMsg(e); }
    eq([[r1.code, reasonOf(r1)], [r2.code, reasonOf(r2)], [r3.code, reasonOf(r3)], legacy], [["VALIDATION", "END_REQUIRED"], ["VALIDATION", "CUTOFF_OUTSIDE_WINDOW"], ["VALIDATION", "END_BEFORE_START"], "END_REQUIRED"], "ปฏิเสธ");
    eq(await snapT(), before, "ไม่เขียน");
    ok((await up({ endAt: thMid(TDAY + 140).toISOString() })).ok === true, "endAt ถูก"); eq((await sess(ev.s)).endsAt?.toISOString(), thMid(TDAY + 140).toISOString(), "ช่วงตาม");
    const se = await fx(uOD, "V3s"); const rs = await svc("updateEventAs", as(), { unitId: uOD, eventId: se.id, endAt: null }); eq([rs.ok, (await sess(se.s)).endsAt], [true, null], "SESSION ผลเดิม");
  });
  await st("V-4", "MINOR-3 (ง): updateTicketTypeAs แก้ validDays 3→7 · maxEntries 2→4 ⇒ audit ticket.type.update before {validDays:3, maxEntries:2} after {validDays:7, maxEntries:4}", async () => {
    needSetup(); await odOn(); const ev = await mkOD(uOD, "V4", [WF], [{ name: "V4", quota: 5, validDays: 3, maxEntries: 2 }]); const t0 = new Date();
    ok((await svc("updateTicketTypeAs", as("tc"), { unitId: uOD, ticketTypeId: ev.types[0], validDays: 7, maxEntries: 4 })).ok === true, "แก้");
    const a = await q<{ before: Rec; after: Rec }>(`SELECT before, after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'ticket.type.update' AND "targetId" = $2 AND "createdAt" >= $3`, [tA, ev.types[0], t0]);
    eq(a.map((x) => [x.before, x.after]), [[{ validDays: 3, maxEntries: 2 }, { validDays: 7, maxEntries: 4 }]], "audit");
  });
  groupLine("V");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) { record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1; }
finally {
  for (const s of dropSql) await pool.query(s).catch(() => undefined);
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS K1.2 a3 · OPEN_DATED + เช็กอินอะตอม =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
