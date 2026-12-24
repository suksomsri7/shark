// webhook-mask.ts — ปิดบังที่อยู่ในคำตอบของกฎอัตโนมัติ (B2-R1-2) · ไฟล์บริสุทธิ์ ไม่แตะ prisma
//
// URL เว็บฮุคมักมีรหัสลับอยู่ใน path/query/userinfo (ใครถือ URL = ยิงเข้าระบบปลายทางได้) ⇒ ผู้ที่ไม่ใช่ผู้ดูแลกฎ
// และผู้ช่วย AI ทุกกรณี เห็นแค่ปลายทางเป็นโดเมนไหน — เหตุผลเดียวกับที่บันทึกการทำงานของกฎเปิดเฉพาะผู้ดูแล

/** ท้ายของฉบับปิดบัง — `isMaskedWebhookUrl` ใช้จับค่าที่ถูกส่งกลับมาบันทึก */
const MASK_PATH = "/…";

/** `https://user:pw@host:8443/secret?t=1` → `https://host/…` · อ่านไม่ออก = ไม่บอกอะไรเลย */
export function maskWebhookUrl(raw: string): string {
  try {
    const u = new URL(raw);
    if (u.hostname) return `${u.protocol}//${u.hostname}${MASK_PATH}`;
  } catch {
    /* ไม่ใช่ URL — ตกไปค่ากลาง */
  }
  return "https://…";
}

/** ค่านี้คือฉบับปิดบังที่เราเคยคืนไป ไม่ใช่ที่อยู่จริง (บันทึกลงไป = กฎยิงผิดที่เงียบ ๆ) */
export function isMaskedWebhookUrl(raw: string): boolean {
  const url = raw.trim();
  if (url === maskWebhookUrl(url)) return true;
  try {
    return decodeURIComponent(new URL(url).pathname) === MASK_PATH;
  } catch {
    return false;
  }
}

/** URL ของการกระทำชนิดเว็บฮุคในก้อน `actions` ดิบของกฎ (ไม่พึ่งสคีมา — แถวเก่าที่รูปเพี้ยนก็ต้องเก็บได้) */
function webhookUrlsOf(actions: unknown): string[] {
  if (!Array.isArray(actions)) return [];
  return actions.flatMap((a: { type?: unknown; params?: { url?: unknown } } | null) => (a?.type === "webhook" && typeof a.params?.url === "string" ? [a.params.url] : []));
}

/** ตัวอักษรที่ถือว่ายังอยู่ใน URL เดียวกัน (หยุดที่ช่องว่างและเครื่องหมายคำพูดของประโยคไทย) */
const TAIL = "[^\\s“”<>]";

/**
 * ปิดบัง **ทุก URL** ในทุกข้อความของคำตอบกฎ 1 ใบ — URL เว็บฮุคของกฎ (`actions`) และ URL ที่คนพิมพ์ไว้ในชื่อกฎ/ข้อความ
 * (อาจเป็นเว็บฮุคของกฎอื่นหรือลิงก์ที่มีรหัส) · URL ของกฎเองเทียบตรงตัวด้วย เพราะค่าที่เก็บอาจมีช่องว่าง
 * ต่อ `TAIL` ท้ายตัวที่เทียบตรงตัวเสมอ ⇒ ตัวที่เป็นส่วนหน้าของ URL ยาวกว่าไม่ทำให้ท่อนท้ายหลุด
 */
export function maskRuleUrls<T>(value: T, actions: unknown): T {
  const own = [...new Set(webhookUrlsOf(actions).flatMap((u) => [u, u.trim()]))].filter(Boolean).sort((a, b) => b.length - a.length);
  const exact = own.map((u) => `${u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${TAIL}*`);
  const re = new RegExp([...exact, `[a-z][a-z0-9+.-]*://${TAIL}+`].join("|"), "gi");
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return v.replace(re, (m) => maskWebhookUrl(m));
    if (Array.isArray(v)) return v.map(walk);
    // เฉพาะ object ธรรมดา — Date ฯลฯ คงเดิม
    if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}
