// ตัวช่วยฝั่งเซิร์ฟเวอร์ของหน้า /agent (RUN TRIPS A1.2b รอบ b)
// 🔴 ด่าน Host/เซสชันยังอยู่ใน agentPage/requireAgent ของ agent-web — ที่นี่แค่ส่ง "ทางกลับ" ให้หน้าเข้าสู่ระบบ (C25)
import { agentPlatformOrigin, requireAgent, type AgentReq } from "@/lib/platform/agent-web";

/** หน้า public ที่ต้องเข้าระบบ: ไม่มีเซสชัน ⇒ /agent/login?next=<ทางนี้> (safeNext ตรวจซ้ำใน requireAgent) */
export async function needAgent(req: AgentReq | null, here: string): Promise<AgentReq> {
  return req ?? (await requireAgent({ next: here }));
}

/** ปุ่ม "ไปที่พอร์ทัลเอเจนซี่" ของจอโดเมนผิด (C26) — origin จาก APP_URL (ไม่ฝังโดเมน) */
export const portalLoginHref = (): string => `${agentPlatformOrigin() ?? ""}/agent/login`;

/** slug จาก params ของ URL (รูปที่บริการรับ · อื่น ⇒ null ให้หน้าใช้ notFound เดียวกัน) */
export const shopSlugOf = (v: unknown): string | null => (typeof v === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(v) ? v : null);
