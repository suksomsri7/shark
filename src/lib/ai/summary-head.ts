// summary-head.ts — หัวสั้นของสรุปข้อเสนอ (บรรทัดแรก ≤ 200 ตัวอักษร)
//   สรุปของข้อเสนอมีเนื้อหาเต็มให้คนอนุมัติอ่าน — ที่อื่น (คำตอบถึงโมเดล · บันทึกการกระทำ · บทเรียน · จอทีมงาน) ใช้แค่หัวนี้
export const SUMMARY_HEAD_MAX = 200;

export function summaryHead(summary: string): string {
  const chars = [...(summary.trim().split("\n")[0] ?? "").trim()];
  return chars.length > SUMMARY_HEAD_MAX ? `${chars.slice(0, SUMMARY_HEAD_MAX - 1).join("")}…` : chars.join("");
}

/**
 * H2-R3b ▸ บรรทัดหัวที่คืนให้ผู้เรียกเครื่องมือ: AI ภายนอก (MCP · คีย์ API) = `publicHead` ซึ่งไม่มีชื่อ/เลขที่ที่ได้จากการค้นรหัส ·
 *   ครอบเครื่องมือบัญชี · สมาชิก · CRM เท่านั้น — ยังไม่ครอบทุกทาง (`tools-write-kit.ts` · `tools.ts` · `tools-pos.ts` คืนสรุปเดิม · หัว CRM ยังมีชื่อขั้น/พนักงาน — ledger/hide-ai/FOLLOWUPS.md) ·
 *   โมเดลของเราเองในแชทของคน = หัวเต็มเหมือนเดิม · บันทึกภายใน (การกระทำ · บทสรุปชุด · จอทีมงาน) อ่านหัวเต็มจาก `summary` ที่เก็บไว้ ◂
 */
export function headForCaller(ctx: { external?: unknown; actor?: { kind?: string } | null }, o: { summary: string; publicHead: string }): string {
  return summaryHead(isOutsideCaller(ctx) ? o.publicHead : o.summary);
}
export const isOutsideCaller = (ctx: { external?: unknown; actor?: { kind?: string } | null }): boolean => !!ctx.external || ctx.actor?.kind === "apiKey";
