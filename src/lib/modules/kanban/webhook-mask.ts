// webhook-mask.ts — ปิดบังที่อยู่เว็บฮุคของกฎอัตโนมัติ (B2-R1-2) · ไฟล์บริสุทธิ์ ไม่แตะ prisma
//
// URL เว็บฮุคมักมีรหัสลับอยู่ใน path/query/userinfo (ใครถือ URL = ยิงเข้าระบบปลายทางได้) ⇒ ผู้ที่ไม่ใช่ผู้ดูแลบอร์ด
// และผู้ช่วย AI ทุกกรณี เห็นแค่ปลายทางเป็นโดเมนไหน — เหตุผลเดียวกับที่บันทึกการทำงานของกฎเปิดเฉพาะผู้ดูแล

/** `https://user:pw@host:8443/secret?t=1` → `https://host/…` · อ่านไม่ออก = ไม่บอกอะไรเลย */
export function maskWebhookUrl(raw: string): string {
  try {
    const u = new URL(raw);
    if (u.hostname && (u.protocol === "https:" || u.protocol === "http:")) return `${u.protocol}//${u.hostname}/…`;
  } catch {
    /* ไม่ใช่ URL — ตกไปค่ากลาง */
  }
  return "https://…";
}

/** URL ของการกระทำชนิดเว็บฮุคในก้อน `actions` ดิบของกฎ (ไม่พึ่งสคีมา — แถวเก่าที่รูปเพี้ยนก็ต้องเก็บได้) */
function webhookUrlsOf(actions: unknown): string[] {
  if (!Array.isArray(actions)) return [];
  return actions.flatMap((a: { type?: unknown; params?: { url?: unknown } } | null) => (a?.type === "webhook" && typeof a.params?.url === "string" ? [a.params.url] : []));
}

/**
 * แทน URL เว็บฮุคของกฎชุดนี้ด้วยฉบับปิดบัง ใน **ทุกข้อความ** ของคำตอบ (การกระทำ · ประโยคไทย · ชื่อกฎ/ข้อความที่มีคนวาง URL เดียวกันไว้)
 * `ruleActions` = `actions` ของทุกกฎที่เกี่ยว · แทนรอบเดียว ตัวยาวก่อน ⇒ URL ที่เป็นส่วนหน้าของอีกตัวไม่ทำให้ท่อนท้ายหลุด
 */
export function maskWebhookUrls<T>(value: T, ruleActions: readonly unknown[]): T {
  const urls = new Set(ruleActions.flatMap(webhookUrlsOf).flatMap((u) => [u, u.trim()]).filter(Boolean));
  if (urls.size === 0) return value;
  const re = new RegExp([...urls].sort((a, b) => b.length - a.length).map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return v.replace(re, maskWebhookUrl);
    if (Array.isArray(v)) return v.map(walk);
    // เฉพาะ object ธรรมดา — Date ฯลฯ คงเดิม
    if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}
