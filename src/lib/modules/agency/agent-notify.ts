// ─────────────────────────────────────────────────────────────
// agency/agent-notify.ts — อีเมลแจ้งเอเจนซี่เมื่อร้าน (1) ยกเลิกรอบ (2) ยกเลิกการจอง (3) ไม่อนุมัติคำขอจอง · RUN TRIPS A2.3c
//   ใบ ledger/trips-briefs/A2.3-current.md §4 + มติผู้คุมรอบ 3 + A2.3c-rulings.md (มติรอบ 4 — แทนถ้อยคำในใบที่ขัด)
//
//   onAgencyNotifyEvent: ตัวรับเหตุ trips.booking.cancel_choice_offered (recipient AGENT) · trips.booking.cancelled — **ไม่ throw ทุกกรณี** (มติรอบ 4 ข้อ 1)
//     ชนิดข่าวเลือกจากสถานะรอบของการจอง (agentNotifyFactsOf): รอบ CANCELLED และการจองถูกยกเลิกพร้อม/หลังรอบ ⇒ DEP_CANCELLED ·
//     ไม่ใช่ ∧ มี audit trips.booking.reject ⇒ REQUEST_REJECTED · อื่น ⇒ BOOKING_CANCELLED · ลิงก์ขาย/การจองไม่ใช่เอเจนซี่ ⇒ จบเงียบ
//   runAgentNotifyRetry: ตัวส่งซ้ำของงานรายชั่วโมง (route cron/hourly บล็อก TRIPS A2.3c) — แถวลองใหม่ได้: FAILED* (ห่าง ≥ 30 นาทีจาก now) · HELD_RATE · SENDING* ค้าง > 2 นาที
//
// ▸ ผู้รับ (§4.2 · มติรอบ 4 ข้อ 3 ข้อ 5): สมาชิก active ของบัญชีของการจอง (บัญชี ACTIVE · ผู้ใช้ ACTIVE · ล็อกอิน EMAIL) ที่เป็น OWNER/ADMIN +
//   ผู้ขายของการจอง (บทบาทอื่นที่ไม่ใช่ ACCOUNTING) · ข่าวรอบ: OWNER/ADMIN ได้รหัสทั้งบัญชีในรอบ · ผู้ขายได้เฉพาะรหัสที่ตัวเองขาย (ไม่มี = ไม่ส่ง) ·
//   บัญชีถูกถอนหน่วยยังได้ข่าวของการจองที่มีอยู่ · 1 ฉบับต่อผู้รับ (to ผู้เดียว · ไม่มี cc/bcc/Reply-To)
// ▸ กันซ้ำ (§4.3 · SN-3): แถว ServiceMessageLog (domain agency · channel EMAIL · messageKey = ชื่อแม่แบบ · unitId = หน่วยของการจอง)
//   dedupeKey: DEP_CANCELLED ⇒ agency:dep:<departureId>:<memberId> · อื่น ⇒ agency:<bookingId>:<ชนิด>:<memberId>
//   ลำดับต่อผู้รับ: อ่านแถว → ถัง agency:notify:<t>:<member> 60/ชม. (เต็ม ⇒ ไม่ claim · แถว HELD_RATE ลองใหม่ได้ · WARN) → claim (INSERT SENDING / CAS)
//   → ไม่มีผู้ให้บริการ ⇒ SKIPPED_NO_PROVIDER (จบ · WARN) → ส่ง sendEmailRich → SENT | FAILED (ลองใหม่ได้ · WARN)
//   ครั้งที่ลองถึงผู้ให้บริการนับในสถานะ: ครั้งที่ k (k ≥ 2) = SENDING_k / FAILED_k · ครบ 5 ครั้งยังล้ม ⇒ STUCK (จบ) + logOps ERROR "…ตกค้าง"
//   ตายหลังส่งก่อนบันทึก ⇒ ยึดคืนหลัง 2 นาทีแล้วส่งซ้ำได้ ≤ 1 ฉบับ (ข้อจำกัดที่ใบยอมรับ)
// ▸ เนื้อหา (§4.4 · มติรอบ 4 ข้อ 4 ข้อ 6): ฉบับเดียวสองภาษา ไทยก่อนอังกฤษ (หัวเรื่อง · text · html) · แม่แบบ agency.msg.* ชั้นร้าน + รายละเอียดที่ตัวแจ้งเติมเสมอ
//   (ทริป · วันเดินทาง · รหัส · ลิงก์จาก APP_URL · "ติดต่อร้านโดยตรง" + เบอร์จาก trips.public.shopContact) · ไม่มีชื่อผู้เดินทาง/ผู้จอง · เงิน · เหตุยกเลิกภายใน ·
//   ชื่อแพลตฟอร์ม · ผู้ส่ง = EMAIL_FROM ของเซิร์ฟเวอร์ (ชื่อแสดง = ชื่อร้าน · OQ-A23c-2)
// 🔴 ห้าม import platform/agent-auth.ts (F-AG2) · ข้อเท็จจริงของ trips ผ่าน facade (agentNotifyFactsOf · F18.5) · ตาราง global ผ่าน entry.ts (F17.1)
// 🔴 log ไม่มีที่อยู่อีเมล/ชื่อ (มีแค่ id ในคีย์)
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { getDef, renderTemplate, resolveSettings } from "@/lib/core/settings";
import { agentMemberEmailsOf, agentNotifyPendingOf, type AgentMemberEmail } from "./entry";

export type AgentNotifyKind = "DEP_CANCELLED" | "BOOKING_CANCELLED" | "REQUEST_REJECTED";
export const AGENT_NOTIFY_TEMPLATES: Readonly<Record<AgentNotifyKind, string>> = {
  DEP_CANCELLED: "agency.msg.departureCancelled",
  BOOKING_CANCELLED: "agency.msg.bookingCancelled",
  REQUEST_REJECTED: "agency.msg.requestRejected",
};
/** ลองส่งถึงผู้ให้บริการไม่เกินกี่ครั้งต่อแถว (รวมครั้งแรกจากตัวรับเหตุ · มติรอบ 4 ข้อ 2) */
export const AGENT_NOTIFY_MAX_TRIES = 5;
const T_OFFERED = "trips.booking.cancel_choice_offered";
const T_CANCELLED = "trips.booking.cancelled";
const SRC = "agency.notify";
const RATE = { limit: 60, windowMs: 3_600_000 };
/** แถว SENDING ค้างนานกว่านี้ = โพรเซสตายกลางทาง ⇒ ยึดคืนได้ (เวลาจริงของเครื่อง · แบบ notify-customer) */
const STALE_CLAIM_MS = 2 * 60_000;
/** แถวล้มลองใหม่ห่างจากครั้งก่อนอย่างน้อยเท่านี้ (เทียบ now ของผู้เรียก) */
const RETRY_GAP_MS = 30 * 60_000;
/** แถวถังเต็มค้างนานเกินนี้ ⇒ ตกค้าง (จบ + ERROR) */
const HELD_GIVE_UP_MS = 24 * 3_600_000;
const MAX_CODES = 50;

const S_SENT = "SENT";
const S_HELD = "HELD_RATE";
const S_STUCK = "STUCK";
const S_NO_PROVIDER = "SKIPPED_NO_PROVIDER";
const S_GONE = "SKIPPED_GONE";
const sendingOf = (k: number) => (k <= 1 ? "SENDING" : `SENDING_${k}`);
const failedOf = (k: number) => (k <= 1 ? "FAILED" : `FAILED_${k}`);
const SENDING_ALL = Array.from({ length: AGENT_NOTIFY_MAX_TRIES }, (_, i) => sendingOf(i + 1));
const FAILED_RETRYABLE = Array.from({ length: AGENT_NOTIFY_MAX_TRIES - 1 }, (_, i) => failedOf(i + 1));
/** จำนวนครั้งที่ลองถึงผู้ให้บริการแล้วตามสถานะของแถว (SENDING_k ค้าง = นับว่าลองแล้ว) */
function attemptsOf(status: string): number {
  const m = /^(SENDING|FAILED)(?:_(\d+))?$/.exec(status);
  return m ? (m[2] ? Number(m[2]) : 1) : 0;
}
const isSending = (s: string) => /^SENDING(_\d+)?$/.test(s);
const isFailed = (s: string) => /^FAILED(_\d+)?$/.test(s);

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const isId = (v: unknown): v is string => typeof v === "string" && ID_RE.test(v);
const errName = (e: unknown) => (e instanceof Error ? e.name : "Error").slice(0, 60);

type Facts = NonNullable<Awaited<ReturnType<typeof import("@/lib/modules/trips").agentNotifyFactsOf>>>;
const tripsFacade = () => import("@/lib/modules/trips");

// ───────────────────────── ผู้รับ · รหัส ─────────────────────────
const ADMIN_ROLES: ReadonlySet<string> = new Set(["OWNER", "ADMIN"]);
/** รหัสที่สมาชิกนี้ควรได้ในข่าวชนิดนี้ (null = ไม่ใช่ผู้รับ) */
function codesFor(kind: AgentNotifyKind, f: Facts, m: AgentMemberEmail): string[] | null {
  if (m.agentAccountId !== f.agentAccountId || m.role === "ACCOUNTING") return null;
  const admin = ADMIN_ROLES.has(m.role);
  if (kind === "DEP_CANCELLED") {
    const codes = f.depBookings.filter((b) => admin || b.agentUserId === m.agentUserId).map((b) => b.code);
    return codes.length ? codes : null;
  }
  return admin || (f.agentUserId !== null && f.agentUserId === m.agentUserId) ? [f.code] : null;
}
const dedupeKeyOf = (kind: AgentNotifyKind, f: Facts, memberId: string) =>
  kind === "DEP_CANCELLED" ? `agency:dep:${f.departureId}:${memberId}` : `agency:${f.bookingId}:${kind}:${memberId}`;
/** ข่าวของเหตุนี้ (null = ไม่ส่ง) — การจองของเอเจนซี่เท่านั้น (agentAccountId ∧ ไม่ใช่ลิงก์ขาย) */
function kindOf(type: string, payload: Record<string, unknown>, f: Facts): AgentNotifyKind | null {
  if (!f.agentAccountId || f.linkId) return null;
  if (type === T_OFFERED) {
    if (payload.recipient !== "AGENT" || payload.agentAccountId !== f.agentAccountId) return null;
    return f.withDeparture ? "DEP_CANCELLED" : null;
  }
  if (type === T_CANCELLED) {
    if (f.status !== "CANCELLED") return null;
    return f.withDeparture ? "DEP_CANCELLED" : f.rejected ? "REQUEST_REJECTED" : "BOOKING_CANCELLED";
  }
  return null;
}

// ───────────────────────── เนื้อหา ─────────────────────────
type Content = { tplTh: Record<AgentNotifyKind, unknown>; phone: string | null };
async function contentOf(tenantId: string, unitId: string): Promise<Content> {
  const keys = [...Object.values(AGENT_NOTIFY_TEMPLATES), "trips.public.shopContact"];
  const r = await resolveSettings({ tenantId }, keys, { unitId });
  const v = r["trips.public.shopContact"]?.value;
  const p = isRec(v) && typeof v.phone === "string" ? v.phone.trim().slice(0, 30) : "";
  const tplTh = Object.fromEntries((Object.keys(AGENT_NOTIFY_TEMPLATES) as AgentNotifyKind[]).map((k) => [k, r[AGENT_NOTIFY_TEMPLATES[k]]?.value])) as Record<AgentNotifyKind, unknown>;
  return { tplTh, phone: p || null };
}
/** ต้นทางแอป (APP_URL → NEXT_PUBLIC_APP_URL · ไม่ฝังโดเมน · แบบ agent-portal appOriginOf) · ไม่มี ⇒ "" (ไม่มีลิงก์) */
function appOrigin(): string {
  for (const raw of [process.env.APP_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    try {
      const u = new URL(raw.trim());
      if (u.protocol === "https:" || u.protocol === "http:") return u.origin;
    } catch {
      /* ค่าเพี้ยน — ลองตัวถัดไป */
    }
  }
  return "";
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
// eslint-disable-next-line no-control-regex
const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim();
/** ชื่อแสดงของผู้ส่ง = ชื่อร้าน (ตัดอักขระที่ทำให้หัว From ผิดรูป) */
const fromNameOf = (shop: string) => oneLine(shop).replace(/["<>,;:\\()[\]@]/g, "").replace(/\s+/g, " ").trim().slice(0, 64);
const dmy = (ymd: string) => (/^\d{4}-\d{2}-\d{2}$/.test(ymd) ? `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}` : ymd);
const SUBJECT: Record<AgentNotifyKind, { th: string; en: string }> = {
  DEP_CANCELLED: { th: "ร้านยกเลิกรอบเดินทาง", en: "Departure cancelled" },
  BOOKING_CANCELLED: { th: "ร้านยกเลิกการจอง", en: "Booking cancelled" },
  REQUEST_REJECTED: { th: "ร้านไม่อนุมัติคำขอจอง", en: "Booking request not approved" },
};
type Mail = { subject: string; text: string; html: string; fromName: string };
function mailOf(kind: AgentNotifyKind, f: Facts, codesAll: string[], c: Content): Mail {
  const codes = codesAll.slice(0, MAX_CODES);
  const more = codesAll.length - codes.length;
  const shop = oneLine(f.shopName);
  const date = dmy(f.localDate);
  const origin = appOrigin();
  const slug = encodeURIComponent(f.shopSlug);
  const link = !origin || !f.shopSlug ? "" : codes.length === 1 ? `${origin}/agent/${slug}/bookings/${encodeURIComponent(codes[0])}` : `${origin}/agent/${slug}/bookings`;
  const def = getDef(AGENT_NOTIFY_TEMPLATES[kind]);
  const tv = c.tplTh[kind] ?? (isRec(def?.defaults) ? def.defaults._fallback : null);
  const part = (lang: "th" | "en") => {
    const trip = oneLine(lang === "th" ? f.title.th : f.title.en || f.title.th);
    const codeText = `${codes.join(", ")}${more > 0 ? (lang === "th" ? ` และอีก ${more} รายการ` : ` and ${more} more`) : ""}`;
    const vars = { codes: codeText, trip, date, shop, link };
    const lead = def ? renderTemplate(def, tv, vars, lang).trim() : "";
    const L = lang === "th"
      ? { trip: "ทริป", date: "วันเดินทาง", code: "รหัสการจอง", link: "ดูรายละเอียด", contact: `มีคำถาม กรุณาติดต่อร้านโดยตรง: ${shop}${c.phone ? ` โทร ${c.phone}` : ""}` }
      : { trip: "Trip", date: "Travel date", code: "Booking", link: "Details", contact: `Questions? Please contact the shop directly: ${shop}${c.phone ? `, tel. ${c.phone}` : ""}` };
    const facts: [string, string][] = [[L.trip, trip], [L.date, date], [L.code, codeText]];
    const text = [lead, "", ...facts.map(([k, v]) => `${k}: ${v}`), ...(link ? [`${L.link}: ${link}`] : []), L.contact].join("\n");
    const html =
      `<div lang="${lang}">` +
      lead.split("\n").map((x) => `<p style="margin:0 0 8px">${esc(x)}</p>`).join("") +
      `<p style="margin:12px 0 8px">${facts.map(([k, v]) => `${esc(k)}: <b>${esc(v)}</b>`).join("<br>")}</p>` +
      (link ? `<p style="margin:0 0 8px">${esc(L.link)}: <a href="${esc(link)}">${esc(link)}</a></p>` : "") +
      `<p style="margin:0 0 8px">${esc(L.contact)}</p></div>`;
    return { text, html };
  };
  const th = part("th"), en = part("en");
  const s = SUBJECT[kind];
  return {
    subject: oneLine(`${s.th} · ${s.en} — ${shop} · ${date}`).slice(0, 200),
    text: `${th.text}\n\n———\n\n${en.text}\n`,
    html: `<div style="font-family:sans-serif;font-size:14px;line-height:1.5">${th.html}<hr style="border:0;border-top:1px solid #ddd;margin:16px 0">${en.html}</div>`,
    fromName: fromNameOf(f.shopName),
  };
}

// ───────────────────────── ส่งต่อผู้รับ (อ่าน → ถัง → claim → ส่ง → บันทึก) ─────────────────────────
type Job = { tenantId: string; unitId: string; kind: AgentNotifyKind; dedupeKey: string; member: AgentMemberEmail; mail: () => Mail };
type Row = { id: string; status: string; at: Date };
export type AgentNotifyOutcome = "SENT" | "FAILED" | "STUCK" | "HELD" | "NO_PROVIDER" | "DONE" | "BUSY" | "WAIT";
const P2002 = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

async function deliver(job: Job, opts: { failedBefore: Date }): Promise<AgentNotifyOutcome> {
  const db = tenantDb({ tenantId: job.tenantId, unitId: job.unitId });
  const detail = `key=${job.dedupeKey}`;
  const row = (await db.serviceMessageLog.findUnique({ where: { tenantId_dedupeKey: { tenantId: job.tenantId, dedupeKey: job.dedupeKey } }, select: { id: true, status: true, at: true } })) as Row | null;
  const wall = Date.now();
  if (row) {
    if (isSending(row.status)) {
      if (row.at.getTime() >= wall - STALE_CLAIM_MS) return "BUSY";
    } else if (isFailed(row.status)) {
      if (attemptsOf(row.status) >= AGENT_NOTIFY_MAX_TRIES) return "DONE";
      if (row.at.getTime() > opts.failedBefore.getTime()) return "WAIT";
    } else if (row.status !== S_HELD) return "DONE"; // SENT · STUCK · SKIPPED_* = จบ
  }
  const k = (row ? attemptsOf(row.status) : 0) + 1;
  if (row && k > AGENT_NOTIFY_MAX_TRIES) {
    // SENDING_<สุดท้าย> ค้าง (ตายหลังครั้งที่ 5) ⇒ ตกค้าง
    const n = await db.serviceMessageLog.updateMany({ where: { id: row.id, tenantId: job.tenantId, status: row.status, at: row.at }, data: { status: S_STUCK, at: new Date(wall) } });
    if (n.count === 1) await logOps("ERROR", SRC, "อีเมลแจ้งเอเจนซี่ตกค้าง — ลองครบแล้วไม่สำเร็จ", { tenantId: job.tenantId, detail });
    return "STUCK";
  }
  if (row?.status === S_HELD && row.at.getTime() < wall - HELD_GIVE_UP_MS) {
    const n = await db.serviceMessageLog.updateMany({ where: { id: row.id, tenantId: job.tenantId, status: row.status, at: row.at }, data: { status: S_STUCK, at: new Date(wall) } });
    if (n.count === 1) await logOps("ERROR", SRC, "อีเมลแจ้งเอเจนซี่ตกค้าง — ถังส่งเต็มนานเกิน 24 ชม.", { tenantId: job.tenantId, detail });
    return "STUCK";
  }
  // ถัง (ค่าป้องกันระบบ) — ตรวจก่อน claim · เต็ม ⇒ ไม่ claim แต่เก็บงานค้างไว้ในแถว (ลองใหม่ได้)
  const rate = await checkRateLimitDb(`agency:notify:${job.tenantId}:${job.member.memberId}`, RATE, wall);
  if (!rate.ok) {
    if (!row) {
      try {
        await db.serviceMessageLog.create({ data: { tenantId: job.tenantId, unitId: job.unitId, domain: "agency", messageKey: AGENT_NOTIFY_TEMPLATES[job.kind], dedupeKey: job.dedupeKey, channel: "EMAIL", status: S_HELD, at: new Date(wall) }, select: { id: true } });
      } catch (e) {
        if (!P2002(e)) throw e;
      }
    }
    await logOps("WARN", SRC, "อีเมลแจ้งเอเจนซี่รอส่ง — ถังส่งของผู้รับเต็ม (ส่งซ้ำรอบถัดไป)", { tenantId: job.tenantId, detail });
    return "HELD";
  }
  // claim
  const claimAt = new Date(Date.now());
  let id: string;
  if (!row) {
    try {
      id = (await db.serviceMessageLog.create({ data: { tenantId: job.tenantId, unitId: job.unitId, domain: "agency", messageKey: AGENT_NOTIFY_TEMPLATES[job.kind], dedupeKey: job.dedupeKey, channel: "EMAIL", status: sendingOf(k), at: claimAt }, select: { id: true } })).id;
    } catch (e) {
      if (P2002(e)) return "BUSY"; // อีกทางชนะ claim
      throw e;
    }
  } else {
    const n = await db.serviceMessageLog.updateMany({ where: { id: row.id, tenantId: job.tenantId, status: row.status, at: row.at }, data: { status: sendingOf(k), at: claimAt } });
    if (n.count !== 1) return "BUSY";
    id = row.id;
  }
  const finish = (status: string) => db.serviceMessageLog.updateMany({ where: { id, tenantId: job.tenantId, status: sendingOf(k) }, data: { status, at: new Date() } });
  const { emailEnabled } = await import("@/lib/env");
  if (!emailEnabled) {
    await finish(S_NO_PROVIDER);
    await logOps("WARN", SRC, "อีเมลแจ้งเอเจนซี่ไม่ได้ส่ง — ระบบไม่มีผู้ให้บริการอีเมล", { tenantId: job.tenantId, detail });
    return "NO_PROVIDER";
  }
  let ok = false;
  let why = "";
  try {
    const m = job.mail();
    const { sendEmailRich } = await import("@/lib/core/email");
    const r = await sendEmailRich({ to: [job.member.email], subject: m.subject, text: m.text, html: m.html, ...(m.fromName ? { fromName: m.fromName } : {}) });
    ok = r.ok === true;
    why = ok ? "" : String(r.error ?? "").slice(0, 40);
  } catch (e) {
    why = errName(e);
  }
  if (ok) {
    await finish(S_SENT);
    return "SENT";
  }
  if (k >= AGENT_NOTIFY_MAX_TRIES) {
    await finish(S_STUCK);
    await logOps("ERROR", SRC, `อีเมลแจ้งเอเจนซี่ตกค้าง — ลองครบ ${AGENT_NOTIFY_MAX_TRIES} ครั้งแล้วไม่สำเร็จ`, { tenantId: job.tenantId, detail: `${detail} err=${why}` });
    return "STUCK";
  }
  await finish(failedOf(k));
  await logOps("WARN", SRC, `อีเมลแจ้งเอเจนซี่ส่งไม่สำเร็จ (ครั้งที่ ${k}/${AGENT_NOTIFY_MAX_TRIES}) — ส่งซ้ำรอบถัดไป`, { tenantId: job.tenantId, detail: `${detail} err=${why}` });
  return "FAILED";
}

function jobsOf(tenantId: string, kind: AgentNotifyKind, f: Facts, members: AgentMemberEmail[], c: Content): Job[] {
  const out: Job[] = [];
  for (const m of members) {
    const codes = codesFor(kind, f, m);
    if (!codes) continue;
    out.push({ tenantId, unitId: f.unitId, kind, dedupeKey: dedupeKeyOf(kind, f, m.memberId), member: m, mail: () => mailOf(kind, f, codes, c) });
  }
  return out;
}

// ───────────────────────── ตัวรับเหตุ ─────────────────────────
/** consumer ของ trips.booking.cancel_choice_offered · trips.booking.cancelled (ผ่าน compose ใน outbox-consumers) — ไม่ throw · ไม่ใช่เอเจนซี่ ⇒ จบเงียบ */
export async function onAgencyNotifyEvent(evt: { id?: string; tenantId: string; type: string; payload: unknown; systemId?: string | null; unitId?: string | null }): Promise<void> {
  try {
    if (!evt || (evt.type !== T_OFFERED && evt.type !== T_CANCELLED) || !isId(evt.tenantId)) return;
    const p = isRec(evt.payload) ? evt.payload : {};
    const bookingId = isId(p.bookingId) ? p.bookingId : isId(p.id) ? p.id : "";
    if (!bookingId) return;
    if (evt.type === T_OFFERED && (p.recipient !== "AGENT" || !isId(p.agentAccountId))) return;
    const f = await (await tripsFacade()).agentNotifyFactsOf({ tenantId: evt.tenantId, bookingId });
    if (!f) return;
    const kind = kindOf(evt.type, p, f);
    if (!kind || !f.agentAccountId) return;
    const members = await agentMemberEmailsOf({ tenantId: evt.tenantId, agentAccountId: f.agentAccountId });
    if (!members.length) return;
    const c = await contentOf(evt.tenantId, f.unitId);
    const failedBefore = new Date(Date.now() - RETRY_GAP_MS);
    for (const j of jobsOf(evt.tenantId, kind, f, members, c)) {
      try {
        await deliver(j, { failedBefore });
      } catch (e) {
        // ผู้รับรายนี้ล้มก่อน/ระหว่างบันทึก (ฐาน) — แถวที่ claim แล้วจะถูกยึดคืนโดยตัวส่งซ้ำ · ผู้รับอื่นไปต่อ
        await logOps("WARN", SRC, "อีเมลแจ้งเอเจนซี่ล้มระหว่างทาง — ส่งซ้ำรอบถัดไป", { tenantId: evt.tenantId, detail: `key=${j.dedupeKey} err=${errName(e)}` });
      }
    }
  } catch (e) {
    // ล้มก่อนรู้ผู้รับ (ยังไม่มีแถว log) ⇒ ops ให้เห็น · ไม่โยน (มติรอบ 4 ข้อ 1: ห้ามให้ outbox เรียกตัวรับเหตุอื่นซ้ำ)
    await logOps("WARN", SRC, "อีเมลแจ้งเอเจนซี่ล้มก่อนบันทึก — ไม่ได้ส่ง", { tenantId: isId(evt?.tenantId) ? evt.tenantId : undefined, detail: `event=${String(evt?.id ?? "").slice(0, 60)} type=${String(evt?.type ?? "").slice(0, 60)} err=${errName(e)}` });
  }
}

// ───────────────────────── ตัวส่งซ้ำ (งานรายชั่วโมง) ─────────────────────────
export type AgentNotifyRetryResult = { scanned: number; sent: number; failed: number; held: number; stuck: number; skipped: number; more: boolean };
const KEY_DEP = /^agency:dep:([A-Za-z0-9_-]{1,128}):([A-Za-z0-9_-]{1,128})$/;
const KEY_BK = /^agency:([A-Za-z0-9_-]{1,128}):(BOOKING_CANCELLED|REQUEST_REJECTED):([A-Za-z0-9_-]{1,128})$/;
/**
 * ส่งแถวที่ค้าง (FAILED* ห่าง ≥ 30 นาทีจาก now · HELD_RATE · SENDING* ค้าง > 2 นาทีตามเวลาจริง) — tenantIds ว่าง/ไม่ส่ง = ทุกร้านที่มีบัญชีเอเจนซี่ ·
 * ผู้รับ/การจองไม่เข้าเงื่อนไขแล้ว (สมาชิกถูกปิด · บัญชีถูกปิด · ไม่มีอีเมล) ⇒ SKIPPED_GONE (จบ) · ไม่ throw (ล้มทั้งรอบ = ops WARN)
 */
export async function runAgentNotifyRetry(opts: { tenantIds?: readonly string[] | null; now?: Date; deadline?: number; limit?: number } = {}): Promise<AgentNotifyRetryResult> {
  const out: AgentNotifyRetryResult = { scanned: 0, sent: 0, failed: 0, held: 0, stuck: 0, skipped: 0, more: false };
  try {
    const now = opts.now instanceof Date && Number.isFinite(opts.now.getTime()) ? opts.now : new Date();
    const tenantIds = Array.isArray(opts.tenantIds) ? opts.tenantIds.filter(isId) : null;
    if (tenantIds && !tenantIds.length) return out;
    const limit = Math.max(1, Math.min(opts.limit ?? 300, 1000));
    const failedBefore = new Date(now.getTime() - RETRY_GAP_MS);
    const rows = await agentNotifyPendingOf({
      tenantIds, failedBefore, staleBefore: new Date(Date.now() - STALE_CLAIM_MS), limit: limit + 1,
      statuses: { failed: FAILED_RETRYABLE, held: S_HELD, sending: SENDING_ALL },
    });
    if (rows.length > limit) out.more = true;
    const factsCache = new Map<string, Facts | null>();
    const contentCache = new Map<string, Content>();
    const facts = async (tenantId: string, q: { bookingId?: string; departureId?: string; agentAccountId?: string }) => {
      const ck = `${tenantId}|${q.bookingId ?? ""}|${q.departureId ?? ""}|${q.agentAccountId ?? ""}`;
      if (!factsCache.has(ck)) factsCache.set(ck, await (await tripsFacade()).agentNotifyFactsOf({ tenantId, ...q }));
      return factsCache.get(ck) ?? null;
    };
    for (const r of rows.slice(0, limit)) {
      if (typeof opts.deadline === "number" && Date.now() >= opts.deadline) {
        out.more = true;
        break;
      }
      out.scanned++;
      try {
        const dep = KEY_DEP.exec(r.dedupeKey), bk = dep ? null : KEY_BK.exec(r.dedupeKey);
        if (!dep && !bk) continue;
        const memberId = dep ? dep[2] : (bk as RegExpExecArray)[3];
        const kind: AgentNotifyKind = dep ? "DEP_CANCELLED" : ((bk as RegExpExecArray)[2] as AgentNotifyKind);
        const m = (await agentMemberEmailsOf({ tenantId: r.tenantId, memberIds: [memberId] }))[0];
        const f = m ? (dep ? await facts(r.tenantId, { departureId: dep[1], agentAccountId: m.agentAccountId }) : await facts(r.tenantId, { bookingId: (bk as RegExpExecArray)[1] })) : null;
        const codes = m && f && !f.linkId ? codesFor(kind, f, m) : null;
        if (!m || !f || !codes) {
          // ผู้รับ/การจองไม่เข้าเงื่อนไขแล้ว ⇒ จบ (ไม่ส่ง)
          const n = await tenantDb({ tenantId: r.tenantId, unitId: r.unitId }).serviceMessageLog.updateMany({ where: { tenantId: r.tenantId, dedupeKey: r.dedupeKey, status: r.status, at: r.at }, data: { status: S_GONE, at: new Date() } });
          if (n.count === 1) out.skipped++;
          continue;
        }
        const ck = `${r.tenantId}|${f.unitId}`;
        if (!contentCache.has(ck)) contentCache.set(ck, await contentOf(r.tenantId, f.unitId));
        const c = contentCache.get(ck) as Content;
        const res = await deliver({ tenantId: r.tenantId, unitId: f.unitId, kind, dedupeKey: r.dedupeKey, member: m, mail: () => mailOf(kind, f, codes, c) }, { failedBefore });
        if (res === "SENT") out.sent++;
        else if (res === "FAILED") out.failed++;
        else if (res === "HELD") out.held++;
        else if (res === "STUCK") out.stuck++;
        else if (res === "NO_PROVIDER") out.skipped++;
      } catch (e) {
        await logOps("WARN", SRC, "ตัวส่งซ้ำอีเมลแจ้งเอเจนซี่ล้มที่แถวหนึ่ง — ลองรอบถัดไป", { tenantId: r.tenantId, detail: `key=${r.dedupeKey} err=${errName(e)}` });
      }
    }
  } catch (e) {
    await logOps("WARN", SRC, "ตัวส่งซ้ำอีเมลแจ้งเอเจนซี่ล้ม — ลองรอบถัดไป", { detail: `err=${errName(e)}` });
  }
  return out;
}
