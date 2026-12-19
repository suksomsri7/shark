// doc-send-transport.ts — ACC T6.1 (เลน 2 · T6b) ▸ ช่องทางส่งเอกสาร/เตือนชำระถึงลูกค้า (อินเทอร์เฟซ + ตัวจับ + ตัวจริง)
//
//   🔴 นอก production (`APP_ENV` ≠ production) = CAPTURE เสมอ ทั้งอีเมลและ LINE — ไม่ยิงเครือข่ายแม้มีกุญแจ (ข้อสอบ/QC/ภาพหน้าจอปลอดภัย)
//   🔴 production อีเมล: ค่าเริ่ม NONE — แพลตฟอร์มยังไม่มีช่องทางส่งอีเมลในนามร้าน (ข้อค้นพบ T5.4) ⇒ จอบอก "ยังไม่มีช่องทางส่งอีเมล"
//      เปิดด้วย env `ACCOUNT_DOC_MAIL_TRANSPORT=resend` เมื่อผู้ดูแลแพลตฟอร์มยืนยันโดเมนผู้ส่งแล้ว (ยังไม่ทดสอบกับระบบจริง)
//   🔴 production LINE: ส่งผ่าน LINE OA ที่ร้านเชื่อมในระบบแชท (`chat.sendLineToParty`) — ลูกค้าต้องผูกไลน์ไว้แล้ว (ไม่มี = เหตุผลไทย)
// design note: ledger/wo-notes/T6.1.md §3
import { randomUUID } from "node:crypto";
// 🔴 ไม่ import `@/lib/env` ตอนโหลด (ทะเบียน REST ถูกโหลดโดยตัวสร้างคู่มือที่ไม่มี env)
const isProdNow = () => process.env.APP_ENV === "production";

export type DocSendResult = { ok: true; providerId: string } | { ok: false; error: string };
export type DocMail = { to: string; subject: string; text: string };
export type DocLine = { tenantId: string; partyId: string; text: string };
export type DocTransportName = "CAPTURE" | "RESEND" | "LINE_OA" | "NONE";

export interface DocMailTransport {
  readonly name: DocTransportName;
  /** มีช่องทางส่งจริงไหม (NONE = false → จอบอก "ยังไม่มีช่องทางส่งอีเมล") */
  readonly available: boolean;
  send(m: DocMail): Promise<DocSendResult>;
}
export interface DocLineTransport {
  readonly name: DocTransportName;
  readonly available: boolean;
  send(m: DocLine): Promise<DocSendResult>;
}

/** ข้อความที่ "ส่ง" ผ่านตัวจับในโพรเซสนี้ (ข้อสอบอ่านได้) — เก็บล่าสุด 100 ฉบับ */
export const CAPTURED_DOC_SENDS: ({ channel: "EMAIL"; providerId: string; at: Date } & DocMail | { channel: "LINE"; providerId: string; at: Date } & DocLine)[] = [];
const keep = () => {
  if (CAPTURED_DOC_SENDS.length > 100) CAPTURED_DOC_SENDS.splice(0, CAPTURED_DOC_SENDS.length - 100);
};

export const captureMail: DocMailTransport = {
  name: "CAPTURE",
  available: true,
  async send(m) {
    const providerId = `capture_${randomUUID()}`;
    CAPTURED_DOC_SENDS.push({ channel: "EMAIL", ...m, providerId, at: new Date() });
    keep();
    return { ok: true, providerId };
  },
};
export const captureLine: DocLineTransport = {
  name: "CAPTURE",
  available: true,
  async send(m) {
    const providerId = `capture_${randomUUID()}`;
    CAPTURED_DOC_SENDS.push({ channel: "LINE", ...m, providerId, at: new Date() });
    keep();
    return { ok: true, providerId };
  },
};

export const NO_MAIL_CHANNEL_TH = "ยังไม่มีช่องทางส่งอีเมล — ระบบยังไม่ได้ตั้งผู้ให้บริการส่งอีเมลในนามร้าน · ใช้ปุ่มคัดลอกลิงก์แล้วส่งเองได้";
export const noneMail: DocMailTransport = {
  name: "NONE",
  available: false,
  async send() {
    return { ok: false, error: NO_MAIL_CHANNEL_TH };
  },
};

export const resendMail: DocMailTransport = {
  name: "RESEND",
  available: true,
  async send(m) {
    const { sendEmailRich } = await import("@/lib/core/email");
    const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const r = await sendEmailRich({ to: [m.to], subject: m.subject, text: m.text, html: `<p>${esc(m.text).replace(/\n/g, "<br>")}</p>` });
    return r.ok ? { ok: true, providerId: r.providerId ?? "resend" } : { ok: false, error: r.error ?? "SEND_FAILED" };
  },
};

export const lineOa: DocLineTransport = {
  name: "LINE_OA",
  available: true,
  async send(m) {
    // ACC T6.1 ▸ เส้น account→chat (lazy · facade) — ส่งผ่าน OA ของร้านที่ลูกค้าคุยด้วย ◂
    const chat = await import("@/lib/modules/chat");
    const r = await chat.sendLineToParty({ tenantId: m.tenantId }, { partyId: m.partyId, text: m.text });
    return r.ok ? { ok: true, providerId: r.externalMessageId ?? "line" } : { ok: false, error: r.reason ?? "ส่ง LINE ไม่สำเร็จ" };
  },
};

let mailOverride: DocMailTransport | null = null;
let lineOverride: DocLineTransport | null = null;
/** ข้อสอบเท่านั้น — ใช้ได้เฉพาะนอก production (เช่น จำลองว่า "ไม่มีช่องทางส่งอีเมล") */
export function setDocTransportsForTests(t: { mail?: DocMailTransport | null; line?: DocLineTransport | null }): void {
  if (isProdNow()) throw new Error("ห้ามเปลี่ยนช่องทางส่งเอกสารใน production");
  if (t.mail !== undefined) mailOverride = t.mail;
  if (t.line !== undefined) lineOverride = t.line;
}

export function docMailTransport(): DocMailTransport {
  if (!isProdNow()) return mailOverride ?? captureMail;
  return process.env.ACCOUNT_DOC_MAIL_TRANSPORT === "resend" ? resendMail : noneMail;
}
export function docLineTransport(): DocLineTransport {
  if (!isProdNow()) return lineOverride ?? captureLine;
  return lineOa;
}
