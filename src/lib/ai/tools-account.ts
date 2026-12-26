// tools-account.ts — เครื่องมือของสกิล `account` สำหรับผู้ช่วย AI (WO E1)
//
// ไฟล์นี้บาง ๆ โดยตั้งใจ: **ไม่มีความรู้เรื่องบัญชีเลย**
//   - รายชื่อ/สคีมา/การรัน = `./account-ops` (สร้างจากทะเบียน op ของ REST ตัวเดียวกัน)
//   - การเก็บข้อเสนอ = `./proposals` (createProposal ตัวเดิมของ tool อีก 63 ตัว)
// ⇒ เพิ่มเครื่องมือบัญชีใหม่ = ใส่ `tool: { name, hint }` ให้ op ในทะเบียน แล้วเติมชื่อใน skills.ts
//   (ด่าน fitness F13.3 + assertSkillRegistryComplete จะจับให้เองถ้าลืม)

import { cardText } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { accountToolInfos, runAccountTool } from "./account-ops";
import { createProposal, type ProposalKind } from "./proposals";
import { headForCaller } from "./summary-head";
import type { AiTool, ToolCtx } from "./tools";
import { hrHiddenFrom } from "./tools-hr"; // HRAPI-FINAL-FIX (B1) ◂
import { HR_PAYROLL_READ } from "@/lib/modules/account/payroll-mask"; // H2-R3d ◂
import { proposalWithoutPayroll } from "@/lib/modules/account/payroll-tool-mask"; // HRAPI-INT-3 (X1) ◂
import { actorProblem, aiActorMembership, aiActorUserId, keyPermissions, type AiActor } from "./actor";
import { toMemberActor } from "@/lib/modules/member/access";
import { createHash } from "node:crypto";
import { membershipFromScopes } from "@/lib/api/actor";

/**
 * CRM C5.5-fix14 r3 (รีวิว RV14-2) ▸ ผู้ถามในสายตาโมดูลสมาชิก/CRM — รูปเดียวกับประตูเว็บ/REST:
 *   คน (และงานภายในที่ประกาศชื่อ) = สมาชิกภาพของเขา (`crmViewerOfSession`) · คีย์ = scope ของคีย์ (`crmViewerOfApi`) · อื่น ๆ = null (ปิด)
 */
function askerOf(a: AiActor) {
  if (a.kind === "apiKey") return { userId: "", role: "STAFF" as const, unitAccess: ["*"], permissions: keyPermissions(a.scopes), apiRole: "readonly" as const, keyId: a.keyId };
  const m = aiActorMembership(a);
  return m ? toMemberActor(aiActorUserId(a) ?? "", m) : null;
}

/** HRAPI-FINAL-FIX (B1) ▸ + ธง payHidden: แอปที่คนเชื่อมโดยไม่ได้ติ๊กหัวข้อเงินเดือน ไม่เห็นรายละเอียดเงินเดือนในสมุดบัญชี (payroll-mask.ts) ◂ */
async function askerFor(ctx: ToolCtx) {
  const a = askerOf(ctx.actor);
  return a && (await hrHiddenFrom(ctx, "hr_payroll")) ? { ...a, payHidden: true } : a;
}

/**
 * H2-R3d ▸ ข้อความของ "ข้อเสนอ" (หัว · เกินวงเงิน) ต้องผ่านตัวซ่อนเงินเดือนไหม: แอปที่ไม่ได้ติ๊กเงินเดือน หรือคีย์ API ที่ไม่มี `hr.payroll.read`
 *   แยกจาก `payHidden` โดยตั้งใจ — ธงนั้นเปลี่ยนเครื่องมืออ่านด้วย ซึ่งของคีย์ต้องคงเดิม ◂
 */
const hidesPayInProposals = (ctx: ToolCtx, asker: Awaited<ReturnType<typeof askerFor>>): boolean =>
  (asker as { payHidden?: boolean } | null)?.payHidden === true || (ctx.actor.kind === "apiKey" && !ctx.actor.scopes.includes(HR_PAYROLL_READ));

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
      const asker = await askerFor(ctx);
      const runOpts = {
        ...(ctx.systemId ? { systemId: ctx.systemId } : {}),
        // CRM C5.5-G1 ▸ อ่านด้วยสิทธิ์บัญชีของผู้ถาม (คีย์ API = ผ่านด่าน scope มาแล้ว → ชุดอ่านของผู้ช่วยตามเดิม) ◂
        // audit 1214 S2-A (R2 กลาง 1) ▸ คีย์ API = scope ของคีย์ใบนั้น (เดิม null ⇒ ชุดอ่านเต็มของผู้ช่วย · ข้ามการซ่อนยอดหน้าหลัก/รั้วข้อเสนอ) ◂
        viewer: ctx.actor.kind === "apiKey" ? membershipFromScopes(ctx.actor.scopes) : aiActorMembership(ctx.actor),
        asker,
        hidePayInProposals: hidesPayInProposals(ctx, asker), // H2-R3d ◂
        ownerReads: ctx.actor.kind === "apiKey", // Q1 (รวม B2) ▸ ใบของคีย์มีแต่เจ้าของร้านที่อ่าน ⇒ การ์ดมีชื่อครบ · คำตอบถึงคีย์ไม่มีชื่อ ◂
        askerUserId: aiActorUserId(ctx.actor) ?? null, // ACC T7.6 ▸ วงเงินตามบทบาทบัญชีของผู้ถาม ◂
        ...(ctx.external ? { external: ctx.external } : {}), // ACC T6.12 ▸ ผู้ช่วยภายนอก (MCP) ◂
      };
      const outcome = await runAccountTool(ctx.tenantId, info.name, args, runOpts);
      if (outcome.mode === "error") return JSON.stringify({ error: outcome.error });
      if (outcome.mode === "read") {
        // ACC T7.6 ▸ op อ่านที่คืน "ชุดข้อเสนอ" (แก้ข้อค้นพบ · เตรียมปิดเดือน) → สร้างข้อเสนอทีละใบผ่านรั้วเดียวกัน ◂
        if (info.batch) {
          const made = await proposeBatch(ctx, outcome.data, runOpts);
          // ACC T7.8 ▸ บอกโมเดลชัด ๆ ว่าข้อเสนอเกิดแล้ว (รันจริง: เรียกเครื่องมือสร้างซ้ำหลังร่าง) ◂
          const note = made.proposals?.length ? { note: "Proposals above are already created for the person to confirm. Do not create them again with another tool." } : {};
          return JSON.stringify({ ...(outcome.result as Record<string, unknown>), ...made, ...note });
        }
        return JSON.stringify(outcome.result);
      }
      // ── เขียน: ต้องอยู่ในบทสนทนา (ข้อเสนอผูกกับการ์ดยืนยันใต้แชท) ──
      if (!ctx.conversationId) {
        return JSON.stringify({ error: "ต้องอยู่ในบทสนทนาก่อนจึงจะเสนอการกระทำได้" });
      }
      // ACC T7.8 ▸ เครื่องมือร่างเสนอใบนี้ไว้แล้ว (หรือเรียกซ้ำ) ⇒ คืนใบเดิม ไม่สร้างซ้ำ (รันจริง: sales_draft แล้ว create_document ซ้ำ = ทำเกิน) ◂
      const itemKey = itemKeyOf(info.name, args);
      const dup = await pendingItemProposal(ctx.tenantId, ctx.conversationId, itemKey);
      if (dup) return JSON.stringify({ proposalId: dup, summary: "เสนอไว้แล้ว — รอคนกดยืนยันใบเดิม (ไม่ได้สร้างซ้ำ)", waiting: "user_confirm" });
      const p = await createProposal(
        { tenantId: ctx.tenantId },
        {
          conversationId: ctx.conversationId,
          kind: outcome.kind as ProposalKind,
          summary: outcome.summary,
          payload: { ...outcome.payload, _fence: { ...((outcome.payload as Record<string, unknown>)._fence as Record<string, unknown> | undefined), itemKey } },
          ...(outcome.risk ? { risk: outcome.risk } : {}),
        },
      );
      // waiting: user_confirm = ยังไม่ทำ ต้องรอ user กดยืนยัน (รูปแบบเดียวกับ action tool เดิมทุกตัว)
      // HRAPI-INT-3 (X1) ▸ การ์ดในแอปเต็มเหมือนเดิม — ข้อความที่คืนแอปภายนอกไม่บอกรายการเงินเดือน ◂
      //   H2-R3c ▸ ซ่อนจากสรุปเต็ม + รหัสที่อ้างก่อน แล้วค่อยเลือกหัว (หัวของ AI ภายนอกไม่มีเลขใบให้ตัวซ่อนจับ) ◂
      const { systemId: book, input, params } = outcome.payload as { systemId?: string; input?: unknown; params?: unknown };
      const told = { summary: outcome.summary, publicHead: outcome.publicHead };
      const seen = runOpts.hidePayInProposals ? await proposalWithoutPayroll({ tenantId: ctx.tenantId, systemId: book ?? "" }, [input, params], told) : told;
      return JSON.stringify({ proposalId: p.id, summary: headForCaller(ctx, seen), waiting: "user_confirm" });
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
  /** ข้อความที่ผู้เรียกเห็นได้ — ผู้เรียกที่ไม่ได้รับอนุญาตเรื่องเงินเดือน: ตัดสินจากรหัสที่อ้าง + ทุกบรรทัดของสรุป (`refs`) */
  const tellable = async <T extends Record<string, string>>(told: T, pl: { systemId?: string; input?: unknown; params?: unknown }, refs: unknown = null): Promise<T> =>
    runOpts?.hidePayInProposals ? proposalWithoutPayroll({ tenantId: ctx.tenantId, systemId: pl.systemId ?? "" }, [pl.input, pl.params, refs], told) : told;
  // ชุดเดิมที่ยังมีใบรอยืนยัน = คืนชุดเดิม (เรียกซ้ำไม่สร้างซ้ำ) · ชุดเดิมปิดหมดแล้ว (ยกเลิก/ทำแล้ว) = รุ่นถัดไปของชุด
  let batchId = baseId;
  for (let gen = 1; gen < 50; gen++) {
    const existing = await listBatchProposals(ctx.tenantId, batchId);
    if (existing.length === 0) break;
    if (existing.some((r) => r.status === "PENDING" && r.expiresAt > new Date())) {
      // B2-R1 (R1-5) + H2-R3c/d ▸ เรียกซ้ำคืนหัวของใบเดิม: ซ่อนเงินเดือนจาก **สรุปเต็มก่อน** (เบาะแสอยู่บรรทัดล่าง) แล้วค่อยเลือกหัว · ครอบทั้งแอปที่ไม่ได้ติ๊กและคีย์ ·
      //   AI ภายนอกได้แค่ชื่อรายการ (ส่วนหน้า " — ") ◂
      const proposals = await Promise.all(existing.map(async (r) => {
        const pl = (r.payload ?? {}) as { systemId?: string; input?: unknown; params?: unknown };
        return { proposalId: r.id, title: headForCaller(ctx, await tellable({ summary: r.summary, publicHead: r.summary.split(" — ")[0]! }, pl)) };
      }));
      return { batchId, proposals, waiting: "user_confirm" };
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
  const { tenantDb } = await import("@/lib/core/db");
  // สมุดที่รายการจะลง (ใช้หาใบเงินเดือนของชื่อรายการที่ไม่เกิดใบ) — กติกาเดียวกับ account-ops: ที่ผูกมา หรือเล่มแรก
  const book = !runOpts?.hidePayInProposals ? undefined : (runOpts.systemId ?? (await tenantDb({ tenantId: ctx.tenantId }).appSystem.findFirst({ where: { type: "ACCOUNT" }, orderBy: { createdAt: "asc" }, select: { id: true } }))?.id);
  for (const item of list) {
    pos += 1;
    const name = typeof item.tool === "string" ? item.tool : "";
    const itemTitle = cardText(typeof item.title === "string" ? item.title : name); // H2-R2 (M1) ◂
    // Q4 (รวม B2) ▸ ชื่อรายการที่คืนผู้เรียกผ่านตัวซ่อนเงินเดือนตั้งแต่ครั้งแรก ทุกทางออก (การ์ดในแอปเต็มเหมือนเดิม) ◂
    const { title: shownTitle } = await tellable({ title: itemTitle }, { systemId: book, input: item.args });
    const declared = Array.isArray(item.dependsOn) ? (item.dependsOn as unknown[]).filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n > 0 && n < pos) : [];
    const isClose = name === "account_close_period";
    const deps = isClose ? Array.from({ length: pos - 1 }, (_, i) => i + 1) : declared;
    const missingDeps = deps.filter((d0) => failedPos.has(d0));
    if (missingDeps.length > 0) {
      failedPos.add(pos);
      out.push({ title: shownTitle, error: `ไม่ได้เสนอ — ขึ้นกับรายการที่ ${missingDeps.join(", ")} ของชุดซึ่งเสนอไม่ได้` });
      continue;
    }
    // ACC T7.8 ▸ ใบเดียวกัน (เครื่องมือ + อาร์กิวเมนต์) ที่ยังรอยืนยันในบทสนทนานี้ = คืนใบเดิม — ชุดคนละชุด (เรียกทั้งกล่อง แล้วเรียกรายไฟล์) ไม่เสนอซ้ำ ◂
    const itemKey = itemKeyOf(name, item.args);
    const dup = await pendingItemProposal(ctx.tenantId, ctx.conversationId, itemKey);
    if (dup) {
      out.push({ proposalId: dup, title: `${shownTitle} (เสนอไว้แล้ว รอยืนยันใบเดิม)` });
      continue;
    }
    const o = await runAccountTool(ctx.tenantId, name, item.args ?? {}, runOpts);
    if (o.mode !== "propose") {
      failedPos.add(pos);
      out.push({ title: shownTitle, error: o.mode === "error" ? o.error : "ไม่ใช่รายการที่ต้องยืนยัน" });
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
        payload: { ...o.payload, _fence: { ...fence, itemKey, batch: { id: batchId, title, index, count, ...(dependsOn.length ? { dependsOn } : {}) } } },
        ...(o.risk ? { risk: o.risk } : {}),
      },
    );
    // มีสรุปเต็มแล้ว ⇒ ตัดสินซ้ำด้วยเบาะแสทุกบรรทัด (ใบที่ชื่อรายการไม่บอกว่าเป็นเงินเดือน)
    const { title: toldTitle } = await tellable({ title: itemTitle }, o.payload as { systemId?: string; input?: unknown; params?: unknown }, o.summary.split("\n"));
    out.push({ proposalId: p.id, title: toldTitle });
  }
  if (index !== count) {
    // ใบที่เสนอไม่ได้ (เกินวงเงิน/ไม่มีสิทธิ์) ไม่อยู่ในชุด ⇒ จำนวนในชุด = ใบที่เกิดจริง
    for (const r of await listBatchProposals(ctx.tenantId, batchId)) {
      const pl = (r.payload ?? {}) as Record<string, unknown>;
      const f = (pl._fence ?? {}) as Record<string, unknown>;
      const b = (f.batch ?? {}) as Record<string, unknown>;
      await tenantDb({ tenantId: ctx.tenantId }).aiProposal.update({ where: { id: r.id }, data: { payload: { ...pl, _fence: { ...f, batch: { ...b, count: index } } } as never } });
    }
  }
  return { batchId, proposals: out, waiting: "user_confirm" };
}

/** ACC T7.8 ▸ ข้อเสนอที่ยังรอยืนยัน (ไม่หมดอายุ) ของรายการเดียวกันในบทสนทนา — id หรือ null */
async function pendingItemProposal(tenantId: string, conversationId: string, itemKey: string): Promise<string | null> {
  const { tenantDb } = await import("@/lib/core/db");
  const hit = await tenantDb({ tenantId }).aiProposal.findFirst({
    where: { conversationId, status: "PENDING", expiresAt: { gt: new Date() }, payload: { path: ["_fence", "itemKey"], equals: itemKey } },
    select: { id: true },
  });
  return hit?.id ?? null;
}

/** ACC T7.8 ▸ กุญแจ "รายการเดียวกัน" ของข้อเสนอ — ไฟล์กล่องขาเข้า 1 ไฟล์ = 1 รายจ่าย · สร้างเอกสาร = ชนิด + ลูกค้า + ยอด · อื่น ๆ = อาร์กิวเมนต์ทั้งก้อน */
function itemKeyOf(name: string, args: unknown): string {
  const a = (args && typeof args === "object" ? args : {}) as Record<string, unknown>;
  // สร้างเอกสาร: ชนิด + ลูกค้า + มูลค่ารวมก่อนภาษี (Σ จำนวน × ราคา) — สองใบคนละยอดให้ลูกค้าเดียวกันยังเสนอได้
  const gross = Array.isArray(a.lines) ? (a.lines as Record<string, unknown>[]).reduce((n, l) => n + Number(l.qty ?? 1) * Number(l.unitPriceSatang ?? 0), 0) : null;
  const k = typeof a.fileId === "string" ? { fileId: a.fileId } : name === "account_create_document" && typeof a.contactId === "string" ? { type: a.type, contactId: a.contactId, gross } : a;
  return createHash("sha256").update(JSON.stringify([name, k])).digest("hex").slice(0, 24);
}
