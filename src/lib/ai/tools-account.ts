// tools-account.ts — เครื่องมือของสกิล `account` สำหรับผู้ช่วย AI (WO E1)
//
// ไฟล์นี้บาง ๆ โดยตั้งใจ: **ไม่มีความรู้เรื่องบัญชีเลย**
//   - รายชื่อ/สคีมา/การรัน = `./account-ops` (สร้างจากทะเบียน op ของ REST ตัวเดียวกัน)
//   - การเก็บข้อเสนอ = `./proposals` (createProposal ตัวเดิมของ tool อีก 63 ตัว)
// ⇒ เพิ่มเครื่องมือบัญชีใหม่ = ใส่ `tool: { name, hint }` ให้ op ในทะเบียน แล้วเติมชื่อใน skills.ts
//   (ด่าน fitness F13.3 + assertSkillRegistryComplete จะจับให้เองถ้าลืม)

import { accountToolInfos, runAccountTool } from "./account-ops";
import { createProposal, type ProposalKind } from "./proposals";
import type { AiTool, ToolCtx } from "./tools";
import { actorProblem, aiActorMembership, aiActorUserId, keyPermissions, type AiActor } from "./actor";
import { toMemberActor } from "@/lib/modules/member/access";
import { createHash } from "node:crypto";

/**
 * CRM C5.5-fix14 r3 (รีวิว RV14-2) ▸ ผู้ถามในสายตาโมดูลสมาชิก/CRM — รูปเดียวกับประตูเว็บ/REST:
 *   คน (และงานภายในที่ประกาศชื่อ) = สมาชิกภาพของเขา (`crmViewerOfSession`) · คีย์ = scope ของคีย์ (`crmViewerOfApi`) · อื่น ๆ = null (ปิด)
 */
function askerOf(a: AiActor) {
  if (a.kind === "apiKey") return { userId: "", role: "STAFF" as const, unitAccess: ["*"], permissions: keyPermissions(a.scopes), apiRole: "readonly" as const, keyId: a.keyId };
  const m = aiActorMembership(a);
  return m ? toMemberActor(aiActorUserId(a) ?? "", m) : null;
}

/**
 * เครื่องมือบัญชีทั้งชุด — สร้างจาก `ACCOUNT_OPS.filter(o => o.tool)`
 * read  → ทำทันที คืน JSON คีย์ไทย
 * write → สร้างข้อเสนอ (`account.<op id>`) ให้เจ้าของกดยืนยัน แล้วจึงลงมือผ่าน dispatch เดียวกับ REST
 */
export function accountTools(): AiTool[] {
  return accountToolInfos().map((info): AiTool => ({
    // action = true ⇒ ชั้นแชท/แอปรู้ว่าเครื่องมือนี้ต้องมี conversation + การ์ดยืนยัน
    ...(info.write ? { action: true as const } : {}),
    def: { name: info.name, description: info.description, parameters: info.parameters },
    async execute(ctx: ToolCtx, args: unknown): Promise<string> {
      // CRM C5.5-G1 r2 (F6) ▸ ไม่มี actor ที่ใช้ได้ = ปฏิเสธ (ไม่ถอยไปชุดอ่านกว้าง/คุกกี้ของคำขอ) ◂
      const bad = actorProblem(ctx);
      if (bad) return JSON.stringify({ error: bad });
      const runOpts = {
        ...(ctx.systemId ? { systemId: ctx.systemId } : {}),
        // CRM C5.5-G1 ▸ อ่านด้วยสิทธิ์บัญชีของผู้ถาม (คีย์ API = ผ่านด่าน scope มาแล้ว → ชุดอ่านของผู้ช่วยตามเดิม) ◂
        viewer: aiActorMembership(ctx.actor),
        asker: askerOf(ctx.actor),
        askerUserId: aiActorUserId(ctx.actor) ?? null, // ACC T7.6 ▸ วงเงินตามบทบาทบัญชีของผู้ถาม ◂
        ...(ctx.external ? { external: ctx.external } : {}), // ACC T6.12 ▸ ผู้ช่วยภายนอก (MCP) ◂
      };
      const outcome = await runAccountTool(ctx.tenantId, info.name, args, runOpts);
      if (outcome.mode === "error") return JSON.stringify({ error: outcome.error });
      if (outcome.mode === "read") {
        // ACC T7.6 ▸ op อ่านที่คืน "ชุดข้อเสนอ" (แก้ข้อค้นพบ · เตรียมปิดเดือน) → สร้างข้อเสนอทีละใบผ่านรั้วเดียวกัน ◂
        if (info.batch) {
          const made = await proposeBatch(ctx, outcome.data, runOpts);
          return JSON.stringify({ ...(outcome.result as Record<string, unknown>), ...made });
        }
        return JSON.stringify(outcome.result);
      }
      // ── เขียน: ต้องอยู่ในบทสนทนา (ข้อเสนอผูกกับการ์ดยืนยันใต้แชท) ──
      if (!ctx.conversationId) {
        return JSON.stringify({ error: "ต้องอยู่ในบทสนทนาก่อนจึงจะเสนอการกระทำได้" });
      }
      const p = await createProposal(
        { tenantId: ctx.tenantId },
        {
          conversationId: ctx.conversationId,
          kind: outcome.kind as ProposalKind,
          summary: outcome.summary,
          payload: outcome.payload,
          ...(outcome.risk ? { risk: outcome.risk } : {}),
        },
      );
      // waiting: user_confirm = ยังไม่ทำ ต้องรอ user กดยืนยัน (รูปแบบเดียวกับ action tool เดิมทุกตัว)
      return JSON.stringify({ proposalId: p.id, summary: outcome.summary, waiting: "user_confirm" });
    },
  }));
}

/**
 * ACC T7.6 ▸ ชุดข้อเสนอจากผลของ op อ่าน `tool.batch` — `data.proposals = [{ tool, args, title }]` · `data.batchTitle`
 *   แต่ละใบ = `runAccountTool` ของเครื่องมือนั้น (สิทธิ์ผู้ถาม · วงเงิน · สองชั้น · ตัด acknowledge) → createProposal + `_fence.batch`
 *   รหัสชุด = hash(ร้าน · บทสนทนา · ชื่อชุด · รายการ) ⇒ เรียกซ้ำด้วยของชุดเดิม = ใบเดิม (ไม่สร้างซ้ำ)
 */
export async function proposeBatch(
  ctx: ToolCtx,
  data: unknown,
  runOpts: Parameters<typeof runAccountTool>[3],
): Promise<{ batchId?: string; proposals?: { proposalId?: string; title: string; error?: string }[]; waiting?: string; error?: string }> {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const list = (Array.isArray(d.proposals) ? d.proposals : []) as { tool?: unknown; args?: unknown; title?: unknown; dependsOn?: unknown }[];
  if (list.length === 0) return {};
  if (!ctx.conversationId) return { error: "ต้องอยู่ในบทสนทนาก่อนจึงจะเสนอการกระทำได้" };
  const title = typeof d.batchTitle === "string" ? d.batchTitle : "ชุดข้อเสนอ";
  const baseId = `b_${createHash("sha256").update(JSON.stringify([ctx.tenantId, ctx.conversationId, title, list])).digest("hex").slice(0, 20)}`;
  const { listBatchProposals } = await import("./proposals");
  // ชุดเดิมที่ยังมีใบรอยืนยัน = คืนชุดเดิม (เรียกซ้ำไม่สร้างซ้ำ) · ชุดเดิมปิดหมดแล้ว (ยกเลิก/ทำแล้ว) = รุ่นถัดไปของชุด
  let batchId = baseId;
  for (let gen = 1; gen < 50; gen++) {
    const existing = await listBatchProposals(ctx.tenantId, batchId);
    if (existing.length === 0) break;
    if (existing.some((r) => r.status === "PENDING" && r.expiresAt > new Date())) {
      return { batchId, proposals: existing.map((r) => ({ proposalId: r.id, title: r.summary })), waiting: "user_confirm" };
    }
    batchId = `${baseId}-${gen + 1}`;
  }
  const out: { proposalId?: string; title: string; error?: string }[] = [];
  let index = 0;
  const count = list.length;
  // ACC T7c ▸ ลำดับในรายการ (1..n) → ลำดับในชุด (เฉพาะใบที่เกิดจริง) · ใบที่ขึ้นกับใบที่เสนอไม่ได้ = ไม่เสนอ (ปิดงวด = ขึ้นกับทุกใบก่อนหน้า) ◂
  const posToIndex = new Map<number, number>();
  const failedPos = new Set<number>();
  let pos = 0;
  for (const item of list) {
    pos += 1;
    const name = typeof item.tool === "string" ? item.tool : "";
    const itemTitle = typeof item.title === "string" ? item.title : name;
    const declared = Array.isArray(item.dependsOn) ? (item.dependsOn as unknown[]).filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n > 0 && n < pos) : [];
    const isClose = name === "account_close_period";
    const deps = isClose ? Array.from({ length: pos - 1 }, (_, i) => i + 1) : declared;
    const missingDeps = deps.filter((d0) => failedPos.has(d0));
    if (missingDeps.length > 0) {
      failedPos.add(pos);
      out.push({ title: itemTitle, error: `ไม่ได้เสนอ — ขึ้นกับรายการที่ ${missingDeps.join(", ")} ของชุดซึ่งเสนอไม่ได้` });
      continue;
    }
    const o = await runAccountTool(ctx.tenantId, name, item.args ?? {}, runOpts);
    if (o.mode !== "propose") {
      failedPos.add(pos);
      out.push({ title: itemTitle, error: o.mode === "error" ? o.error : "ไม่ใช่รายการที่ต้องยืนยัน" });
      continue;
    }
    index += 1;
    posToIndex.set(pos, index);
    const dependsOn = declared.map((d0) => posToIndex.get(d0)).filter((n): n is number => typeof n === "number");
    const fence = (o.payload._fence ?? {}) as Record<string, unknown>;
    const p = await createProposal(
      { tenantId: ctx.tenantId },
      {
        conversationId: ctx.conversationId,
        kind: o.kind as ProposalKind,
        summary: `${itemTitle} — ${o.summary}`,
        payload: { ...o.payload, _fence: { ...fence, batch: { id: batchId, title, index, count, ...(dependsOn.length ? { dependsOn } : {}) } } },
        ...(o.risk ? { risk: o.risk } : {}),
      },
    );
    out.push({ proposalId: p.id, title: itemTitle });
  }
  if (index !== count) {
    // ใบที่เสนอไม่ได้ (เกินวงเงิน/ไม่มีสิทธิ์) ไม่อยู่ในชุด ⇒ จำนวนในชุด = ใบที่เกิดจริง
    const { tenantDb } = await import("@/lib/core/db");
    for (const r of await listBatchProposals(ctx.tenantId, batchId)) {
      const pl = (r.payload ?? {}) as Record<string, unknown>;
      const f = (pl._fence ?? {}) as Record<string, unknown>;
      const b = (f.batch ?? {}) as Record<string, unknown>;
      await tenantDb({ tenantId: ctx.tenantId }).aiProposal.update({ where: { id: r.id }, data: { payload: { ...pl, _fence: { ...f, batch: { ...b, count: index } } } as never } });
    }
  }
  return { batchId, proposals: out, waiting: "user_confirm" };
}
