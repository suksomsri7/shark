// call-log.ts — ผู้เขียนเดียวของ `McpCallLog` (Leka MCP phase 1)
//
// 1 แถวต่อ tools/call (คีย์ API หรือการเชื่อม OAuth ของคน — phase 2: apiKeyId = null + oauthGrantId/oauthClientId/userId · ไม่มีค่าโทเคนใด ๆ)
// เดิม: 1 แถวต่อ tools/call (รวมที่ถูกปฏิเสธ/ล้ม) · อาร์กิวเมนต์และ intent ถูกปิดบังก่อนเก็บ (mask.ts)
// 🔴 การบันทึกห้ามทำให้คำขอพังหรือช้าลงจนรู้สึก: เขียนคำสั่งเดียว · กลืน error ทุกชนิด (แบบ writeAudit ของ core)
import { tenantDb } from "@/lib/core/db";
import { isHrPayTool, isHrSecretTool } from "@/lib/modules/hr/api/tools"; // HRAPI-0 รอบแก้ (F3) ◂
import { maskArgsForLog, maskShort, REDACTED } from "./mask";

export type McpEndpoint = "leka" | "account";

export type McpCallRecord = {
  tenantId: string;
  /** null = เรียกผ่านการเชื่อม OAuth ของคน (Leka MCP phase 2) */
  apiKeyId: string | null;
  /** ชื่อคีย์ · ทาง OAuth = ชื่อแอปที่เชื่อม */
  keyName: string;
  oauthGrantId?: string | null;
  oauthClientId?: string | null;
  userId?: string | null;
  endpoint: McpEndpoint;
  tool: string;
  write: boolean;
  ok: boolean;
  errorCode?: string | null;
  latencyMs: number;
  proposalId?: string | null;
  caseId?: string | null;
  signature?: string | null;
  userAgent?: string | null;
  clientName?: string | null;
  clientVersion?: string | null;
  intent?: unknown;
  args?: unknown;
  /** HRAPI-FINAL-FIX (N3) ▸ คำสั่งนี้พูดถึงเครื่องมือลับ (leka_report_problem ที่อ้างเครื่องมือเงินเดือน) — ไม่เก็บอาร์กิวเมนต์/เจตนาเหมือนเครื่องมือลับเอง ◂ */
  secretOf?: string | null;
};

export const INTENT_MAX = 300;

/** หัวคำขอ → ข้อมูลลูกข่าย (เซิร์ฟเวอร์ไม่มีสถานะ ⇒ clientInfo ของ initialize ไม่มาถึงคำขอถัดไป — อ่านหัวเสริม `Mcp-Client: name/version` ถ้ามี) */
export function clientOf(req: Request): { userAgent: string | null; clientName: string | null; clientVersion: string | null } {
  const ua = req.headers.get("user-agent")?.slice(0, 300) ?? null;
  const raw = (req.headers.get("mcp-client") ?? req.headers.get("x-mcp-client") ?? "").trim().slice(0, 200);
  const [name, version] = raw ? raw.split("/", 2).map((x) => x.trim()) : [];
  return { userAgent: ua, clientName: name ? name.slice(0, 100) : null, clientVersion: version ? version.slice(0, 50) : null };
}

/** เขียน 1 แถว — ไม่ throw เสมอ · คืน true เมื่อเขียนได้ (ไว้ให้ข้อสอบตรวจ) */
export async function logMcpCall(r: McpCallRecord): Promise<boolean> {
  try {
    const secret = r.secretOf && isHrSecretTool(r.secretOf) ? r.secretOf : r.tool;
    await tenantDb({ tenantId: r.tenantId }).mcpCallLog.create({
      data: {
        tenantId: r.tenantId,
        apiKeyId: r.apiKeyId,
        keyName: r.keyName.slice(0, 200),
        endpoint: r.endpoint,
        tool: r.tool.slice(0, 120),
        write: r.write,
        ok: r.ok,
        errorCode: r.errorCode ?? null,
        latencyMs: Math.max(0, Math.round(r.latencyMs)),
        proposalId: r.proposalId ?? null,
        caseId: r.caseId ?? null,
        signature: r.signature ?? null,
        userAgent: r.userAgent ?? null,
        clientName: r.clientName ?? null,
        clientVersion: r.clientVersion ?? null,
        // HRAPI-0 รอบแก้ (F3) + HRAPI-SYNC ▸ เครื่องมืองานบุคคลเรื่องเงิน/เรื่องส่วนตัว (รวม hr_me_* ทุกตัว): ไม่เก็บอาร์กิวเมนต์และเจตนาเลย ทั้งทางคีย์และทาง OAuth
        //   (ตัวเลขเงินเดือน < 1e8 ไม่ถูกปิดบังด้วยกติกาทั่วไป · "ลาป่วยเพราะ…" อยู่ในเจตนา) ◂
        intent: isHrSecretTool(secret) ? (r.intent ? REDACTED : null) : maskShort(r.intent, INTENT_MAX),
        argsJson: (isHrSecretTool(secret) ? { _masked: isHrPayTool(secret) ? "hr_payroll" : "hr_private" } : maskArgsForLog(r.args)) as never,
        ...(r.oauthGrantId ? { oauthGrantId: r.oauthGrantId, oauthClientId: (r.oauthClientId ?? "").slice(0, 300) || null, userId: r.userId ?? null } : {}),
      },
    });
    return true;
  } catch {
    return false; // บันทึกล้ม ≠ คำขอล้ม
  }
}
