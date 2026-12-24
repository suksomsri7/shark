// mask-url.ts — ที่อยู่ปลายทางที่มักมีรหัสลับฝังอยู่ (เว็บฮุค) → เหลือแค่โดเมน (native B2-R1) · ไฟล์บริสุทธิ์ ใช้ร่วมบอร์ดงาน + CRM
//
// URL เว็บฮุคมักมีรหัสลับอยู่ใน path/query/userinfo (ใครถือ URL = ยิงเข้าระบบปลายทางได้)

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

/**
 * URL ของการกระทำชนิดเว็บฮุคในก้อน `actions` ดิบของกฎ (ไม่พึ่งสคีมา — แถวเก่าที่รูปเพี้ยนก็ต้องเก็บได้)
 * บอร์ดงานใช้ `webhook` · CRM ใช้ `WEBHOOK` และซ้อนใน `thenActions` ของขั้น "รอ n วัน" ได้
 */
function webhookUrlsOf(actions: unknown): string[] {
  if (!Array.isArray(actions)) return [];
  return actions.flatMap((a: { type?: unknown; params?: { url?: unknown; thenActions?: unknown } } | null) => [
    ...(typeof a?.type === "string" && a.type.toLowerCase() === "webhook" && typeof a.params?.url === "string" ? [a.params.url] : []),
    ...webhookUrlsOf(a?.params?.thenActions),
  ]);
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

/** ปิดบังทุกลิงก์ในข้อความ (ทั้งก้อนข้อมูล ซ้อนกี่ชั้นก็ได้) */
export function withoutLinks(value: unknown, label = "(ลิงก์ — เปิดดูในแอป)"): unknown {
  if (typeof value === "string") return value.replace(/https?:\/\/[^\s"'<>]+/gi, label);
  if (Array.isArray(value)) return value.map((v) => withoutLinks(v, label));
  if (typeof value !== "object" || value === null || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutLinks(v, label)]));
}
