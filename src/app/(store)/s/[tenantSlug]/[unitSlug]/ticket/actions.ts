"use server";
// /s/[tenant]/[unit]/ticket — ฟอร์มของหน้าซื้อตั๋วสาธารณะ (RUN TRIPS K1.3 b1 · ใบ K1.3 §4 §4.1 · แทน createPublicTicketOrderAction เดิม §3.5)
// ไม่มี session (ลูกค้าไม่ล็อกอิน) — ด่านทั้งหมดอยู่ใน platform/ticket-buy (ถัง · สวิตช์ · คุกกี้เครื่อง · nonce) · ไฟล์นี้ไม่ตัดสินอะไรเอง
// FormData → platform → ตั้งคุกกี้ตาม setCookies ทุกคำตอบ (รวมผลพลาด) → redirect จากผล (รหัสลูกค้าจาก isTicketBuyErrorCode เท่านั้นใน URL · ไม่มีค่าที่กรอก)
// 🔴 ปล่อยที่ / ยกเลิก / ลบออเดอร์จากเครื่อง = server action (POST) เท่านั้น — ไม่มีผลข้างเคียงใน GET (§4.1)
// อาร์กิวเมนต์ที่ผูกด้วย bind มาจาก URL ของหน้า — ผู้ใช้แก้ได้ · platform ตรวจทุกตัว
import { notFound, redirect } from "next/navigation";
import { cancelTicketOrder, confirmTicketHold, loadTicketCheckout, loadTicketOrder, loadTicketSlip, releaseTicketHold, startTicketHold, submitTicketSlip } from "@/lib/platform/ticket-buy";
import { applyCookies, buyInput, forgetDevice, noteHoldSession, noteOrder, isTicketBuyErrorCode as isCode, orderSig, ticketBase } from "./_buy/req";
import { slipMark } from "@/components/ticket-buy/tb-slip";

const REF_RE = /^[A-Za-z0-9_-]{22}$/;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const CODE_RE = /^[A-Za-z0-9_-]{1,64}$/;
const s = (v: unknown, max = 200): string => (typeof v === "string" && v.length <= max ? v : "");
const slugs = (t: unknown, u: unknown): [string, string] => {
  const a = s(t), b = s(u);
  if (!a || !b) notFound();
  return [a, b];
};
function formOf(data: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!(data instanceof FormData)) return out;
  let n = 0;
  for (const [k, v] of data.entries()) {
    if (++n > 60) break;
    if (typeof v === "string" && !(k in out) && v.length <= 2000) out[k] = v;
  }
  return out;
}
const langQ = (l: string): string => (l === "en" || l === "th" ? `lang=${l}` : "");
const qs = (parts: (string | null | false)[]): string => {
  const x = parts.filter((p): p is string => !!p);
  return x.length ? `?${x.join("&")}` : "";
};

/** หน้าเลือก → ถือที่ → หน้ายืนยัน (ไม่สำเร็จ ⇒ กลับหน้าเลือกพร้อมรหัส + วัน/รอบเดิม) */
export async function holdTicketAction(tenantSlug: unknown, unitSlug: unknown, data: unknown): Promise<void> {
  const [t, u] = slugs(tenantSlug, unitSlug);
  const f = formOf(data);
  const base = ticketBase(t, u);
  const e = REF_RE.test(f.e ?? "") ? f.e : "";
  const r = await startTicketHold({ ...(await buyInput(t, u)), form: { e: f.e, d: f.d, s: f.s, p: f.p, nonce: f.nonce } });
  await applyCookies(r.setCookies);
  if (r.ok) {
    await noteHoldSession(base, f.s ?? "");
    redirect(`${base}/checkout${qs([e && `e=${e}`, langQ(f.lang ?? "")])}`);
  }
  if (r.code === "NOT_FOUND" && !e) notFound();
  const back = e ? `${base}/e/${e}` : base;
  const from = YMD_RE.test(f.from ?? "") ? `from=${f.from}` : null;
  const d = YMD_RE.test(f.d ?? "") ? `d=${f.d}` : null;
  const sr = REF_RE.test(f.s ?? "") ? `s=${f.s}` : null;
  redirect(`${back}${qs([from, d, sr, isCode(r.code) ? `err=${r.code}` : "err=BUSY", langQ(f.lang ?? "")])}`);
}

/** หน้ายืนยัน → ยืนยัน → หน้าออเดอร์ทันที (§4.1) · ไม่สำเร็จ ⇒ หน้ายืนยันพร้อมรหัส */
export async function confirmTicketAction(tenantSlug: unknown, unitSlug: unknown, data: unknown): Promise<void> {
  const [t, u] = slugs(tenantSlug, unitSlug);
  const f = formOf(data);
  const base = ticketBase(t, u);
  const r = await confirmTicketHold({ ...(await buyInput(t, u)), form: { name: f.name ?? "", phone: f.phone, nonce: f.nonce, seen: f.seen } });
  await applyCookies(r.setCookies);
  if (r.ok && CODE_RE.test(r.code)) {
    await noteOrder(base, r.code);
    redirect(`${base}/order/${encodeURIComponent(r.code)}${qs([langQ(f.lang ?? "")])}`);
  }
  const e = REF_RE.test(f.e ?? "") ? `e=${f.e}` : null;
  const code = r.ok ? "BUSY" : r.code;
  const field = !r.ok && r.code === "INVALID" && r.fields?.includes("phone") ? "f=phone" : null;
  redirect(`${base}/checkout${qs([e, `err=${code}`, field, langQ(f.lang ?? "")])}`);
}

/** หน้ายืนยันที่มีออเดอร์แล้ว (คำตอบยืนยันหาย/ย้อนกลับ) ⇒ ตั้ง tk_ord + ลบ tk_hold ตามผล แล้วไปหน้าออเดอร์ */
export async function syncCheckoutAction(tenantSlug: unknown, unitSlug: unknown, data: unknown): Promise<void> {
  const [t, u] = slugs(tenantSlug, unitSlug);
  const f = formOf(data);
  const base = ticketBase(t, u);
  const r = await loadTicketCheckout(await buyInput(t, u));
  await applyCookies(r.setCookies);
  if (r.ok && "orderCode" in r && CODE_RE.test(r.orderCode)) {
    await noteOrder(base, r.orderCode);
    redirect(`${base}/order/${encodeURIComponent(r.orderCode)}${qs([langQ(f.lang ?? "")])}`);
  }
  redirect(`${base}/checkout${qs([REF_RE.test(f.e ?? "") ? `e=${f.e}` : null, langQ(f.lang ?? "")])}`);
}

/** "ยกเลิก / เลือกใหม่" ⇒ ปล่อยที่ที่ถือ (ไม่มี/หมดแล้วก็ไปต่อ) ⇒ หน้าเลือกของงานเดิม (หรือรายการงาน) */
export async function releaseTicketAction(tenantSlug: unknown, unitSlug: unknown, data: unknown): Promise<void> {
  const [t, u] = slugs(tenantSlug, unitSlug);
  const f = formOf(data);
  const base = ticketBase(t, u);
  const r = await releaseTicketHold(await buyInput(t, u));
  await applyCookies(r.setCookies);
  if (!r.ok && r.code === "STATE_CHANGED") redirect(`${base}/checkout${qs([REF_RE.test(f.e ?? "") ? `e=${f.e}` : null, langQ(f.lang ?? "")])}`); // hold เป็นออเดอร์แล้ว ⇒ หน้ายืนยันพาไปออเดอร์
  // ยังไม่ได้ปล่อย (ถังเต็ม/ระบบสะดุด) ⇒ บอกที่หน้ายืนยัน ไม่พาไปเลือกใหม่เหมือนปล่อยแล้ว
  if (!r.ok && (r.code === "RATE_LIMITED" || r.code === "BUSY")) redirect(`${base}/checkout${qs([REF_RE.test(f.e ?? "") ? `e=${f.e}` : null, `err=${r.code}`, langQ(f.lang ?? "")])}`);
  redirect(`${REF_RE.test(f.e ?? "") ? `${base}/e/${f.e}` : base}${qs([langQ(f.lang ?? "")])}`);
}

/** ยกเลิกออเดอร์ค้างจ่ายของตัวเอง ⇒ หน้าออเดอร์เดิม (แสดงสถานะยกเลิก) */
export async function cancelOrderTicketAction(tenantSlug: unknown, unitSlug: unknown, code: unknown, data: unknown): Promise<void> {
  const [t, u] = slugs(tenantSlug, unitSlug);
  const f = formOf(data);
  const c = s(code, 64);
  if (!CODE_RE.test(c)) notFound();
  const r = await cancelTicketOrder({ ...(await buyInput(t, u)), code: c });
  await applyCookies(r.setCookies);
  redirect(`${ticketBase(t, u)}/order/${encodeURIComponent(c)}${qs([!r.ok ? `err=${r.code}` : null, langQ(f.lang ?? "")])}`);
}

/**
 * ลูกค้าส่งสลิปค่าตั๋ว (K1.3 b2b) ⇒ หน้าออเดอร์เดิม · `serr` = คำอธิบายผลเท่านั้น (รหัส · EXISTING = คำตอบมาจากใบเดิม รูปนี้ไม่ถูกเก็บ)
 *   `sat` = เวลาของสลิปล่าสุดที่คำอธิบายนั้นพูดถึง (r1 M2) ⇒ จอเลิกแสดงเมื่อมีใบใหม่กว่า: EXISTING ใบที่ตอบ · SLIP_CONTACT_SHOP ใบที่เพิ่งไม่ผ่าน (อ่านใหม่) · อื่น ๆ ใบที่จอเห็นก่อนกดส่ง (ช่อง seen)
 * 🔴 ค่าช่องไฟล์ส่งตรงให้ platform (นับถังกันยิงก่อนอ่านไฟล์) · ไม่มีอาร์กิวเมนต์ที่สอง · จอไม่เชื่อผลนี้ — หน้าออเดอร์อ่านออเดอร์ + สถานะสลิปใหม่ทุกครั้ง
 */
export async function sendSlipAction(tenantSlug: unknown, unitSlug: unknown, code: unknown, data: unknown): Promise<void> {
  const [t, u] = slugs(tenantSlug, unitSlug);
  const c = s(code, 64);
  if (!CODE_RE.test(c)) notFound();
  const r = await submitTicketSlip({ ...(await buyInput(t, u)), code: c, file: data instanceof FormData ? data.get("slip") : null });
  await applyCookies(r.setCookies);
  const f = formOf(data);
  let mark = /^\d{1,16}$/.test(f.seen ?? "") ? f.seen : "0";
  if (r.ok) mark = slipMark(r.slip);
  else if (r.code === "SLIP_CONTACT_SHOP") {
    const now = await loadTicketSlip({ ...(await buyInput(t, u)), code: c });
    mark = slipMark(now.ok ? now.slip : null);
  }
  const serr = !r.ok ? r.code : r.existing ? "EXISTING" : null;
  redirect(`${ticketBase(t, u)}/order/${encodeURIComponent(c)}${qs([serr && `serr=${serr}`, serr && mark !== "0" && `sat=${mark}`, langQ(f.lang ?? "")])}`);
}

/** ลบออเดอร์ออกจากเครื่องนี้ (ล้าง tk_ord tk_hold tk_dev tk_last · ไม่ยกเลิกออเดอร์ · §4.1) ⇒ รายการงาน */
export async function forgetOrdersAction(tenantSlug: unknown, unitSlug: unknown, data: unknown): Promise<void> {
  const [t, u] = slugs(tenantSlug, unitSlug);
  const f = formOf(data);
  const base = ticketBase(t, u);
  await forgetDevice(base);
  redirect(`${base}${qs([langQ(f.lang ?? "")])}`);
}

/** ตรวจสถานะทุก 10 วิ (จอเรียกเป็น POST) ⇒ ลายเซ็นสถานะ (จอเทียบแล้วรีเฟรชเมื่อเปลี่ยน) · ตั้งคุกกี้ตามผล */
export async function pollOrderAction(tenantSlug: unknown, unitSlug: unknown, code: unknown): Promise<string | null> {
  const a = s(tenantSlug), b = s(unitSlug), c = s(code, 64);
  if (!a || !b || !CODE_RE.test(c)) return null;
  const r = await loadTicketOrder({ ...(await buyInput(a, b)), code: c });
  await applyCookies(r.setCookies);
  if (!r.ok && (r.code === "RATE_LIMITED" || r.code === "BUSY")) return null; // ไม่รู้สถานะ ⇒ คงหน้าเดิมไว้ (QR ไม่หาย) รอรอบถัดไป
  return r.ok ? orderSig(r.order) : `x|${r.code}`;
}
