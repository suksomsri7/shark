// gen-module-ai-coverage.mts — AI-COVERAGE (20 ธ.ค.) ▸ ตารางความครอบคลุมของเลขา/MCP ต่อคำสั่ง REST ของระบบสมาชิกและ CRM (สร้างจากทะเบียน — แก้มือไม่ได้)
//
// ใช้:  pnpm exec tsx scripts/gen-module-ai-coverage.mts --write   (เขียน ledger/wo-notes/{MEMBER,CRM}-AI-coverage.md)
//       pnpm exec tsx scripts/gen-module-ai-coverage.mts --check   (exit 1 ถ้าไฟล์ไม่ตรง · มี op ที่ยังไม่ตัดสิน · หมวดสกิลเกินเพดาน)
// fitness F13.19–F13.22 import ฟังก์ชันบริสุทธิ์ `moduleCoverageProblems` + `renderModuleCoverage` (ไม่ spawn · ไม่เขียนไฟล์)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { ApiOp } from "@/lib/api/op";
import { coverageProblemsOf, coverageStatusOf, renderCoverageMarkdown, type CoverageConfig } from "@/lib/api/assistant-coverage";

export type CoverageModule = "member" | "crm";

export const MODULE_COVERAGE_DOC: Record<CoverageModule, string> = {
  member: join("ledger", "wo-notes", "MEMBER-AI-coverage.md"),
  crm: join("ledger", "wo-notes", "CRM-AI-coverage.md"),
};

/** เพดานต่อหมวดสกิล `members_*` / `crm_*` (แบบเดียวกับบัญชี T7.9 — กันค่า token ไหลกลับ) */
export const MODULE_SKILL_BUDGET = { maxTools: 25, maxSchemaTokens: 8_000 } as const;

async function load(mod: CoverageModule): Promise<{ ops: ApiOp[]; cfg: CoverageConfig; family: (id: string) => boolean; label: string; registry: string; file: string; fitness: string }> {
  if (mod === "member") {
    const { MEMBER_OPS } = await import("@/lib/modules/member/api/registry");
    const { MEMBER_COVERAGE } = await import("@/lib/modules/member/api/assistant-coverage");
    return { ops: MEMBER_OPS, cfg: MEMBER_COVERAGE, family: (id) => id === "members" || id.startsWith("members_"), label: "member", registry: "MEMBER_OPS", file: "src/lib/modules/member/api/assistant-coverage.ts", fitness: "fitness F13.19/F13.20 · ข้อสอบ qc-member-ai-coverage" };
  }
  const { CRM_OPS } = await import("@/lib/modules/crm/api/registry");
  const { CRM_COVERAGE } = await import("@/lib/modules/crm/api/assistant-coverage");
  return { ops: CRM_OPS, cfg: CRM_COVERAGE, family: (id) => id === "crm" || id.startsWith("crm_"), label: "crm", registry: "CRM_OPS", file: "src/lib/modules/crm/api/assistant-coverage.ts", fitness: "fitness F13.21/F13.22 · ข้อสอบ qc-crm-ai-coverage" };
}

/** ปัญหา (ว่าง = ผ่าน): op ที่ยังไม่ตัดสิน · VIA ที่อ้างเครื่องมือไม่มีจริง · tool ที่ไม่มีบ้านในสกิลของโมดูล · หมวดเกินเพดาน */
export async function moduleCoverageProblems(mod: CoverageModule): Promise<string[]> {
  const m = await load(mod);
  const { toolRegistry } = await import("@/lib/ai/tools");
  const { SKILLS, skillSchemaTokens } = await import("@/lib/ai/skills");
  const known = new Set(toolRegistry().map((t) => t.def.name));
  const out = coverageProblemsOf(m.ops, m.cfg, known, m.label);
  const fam = SKILLS.filter((s) => m.family(s.id));
  for (const op of m.ops) {
    if (!op.tool) continue;
    const homes = fam.filter((s) => s.tools.includes(op.tool!.name));
    if (homes.length !== 1) out.push(`${m.label} ${op.id}: tool ${op.tool.name} อยู่ในสกิลของโมดูล ${homes.length} ที่ (ต้อง 1)`);
  }
  const names = m.ops.filter((o) => o.tool).map((o) => o.tool!.name);
  for (const n of names.filter((x, i) => names.indexOf(x) !== i)) out.push(`${m.label}: ชื่อ tool ซ้ำ ${n}`);
  for (const s of fam) {
    if (s.id === "members" || s.id === "crm") continue; // สกิลหลักเดิม (ก่อนแบ่งหมวด) — ไม่ขยายเพิ่มอีก
    if (s.tools.length > MODULE_SKILL_BUDGET.maxTools) out.push(`${s.id}: ${s.tools.length} เครื่องมือ (เพดาน ${MODULE_SKILL_BUDGET.maxTools})`);
    const tk = skillSchemaTokens(s);
    if (tk > MODULE_SKILL_BUDGET.maxSchemaTokens) out.push(`${s.id}: ≈${tk} token (เพดาน ${MODULE_SKILL_BUDGET.maxSchemaTokens})`);
  }
  return out;
}

export async function renderModuleCoverage(mod: CoverageModule): Promise<string> {
  const m = await load(mod);
  const { SKILLS } = await import("@/lib/ai/skills");
  const fam = SKILLS.filter((s) => m.family(s.id));
  const skillOf = (tool: string) => fam.find((s) => s.tools.includes(tool))?.id ?? null;
  const dyn: string[] = [];
  if (mod === "crm") {
    const rec = m.ops.filter((o) => o.path.startsWith("/objects/{key}/records"));
    dyn.push(`- op ไดนามิกต่อวัตถุ (\`/objects/<key>/records…\` ใน OpenAPI ของร้าน · id \`<op>.<key>\`) = op ต้นแบบ ${rec.length} ตัวข้างล่าง (\`${rec.map((o) => o.id).join("` `")}\`) ตัวเดียวกัน — สถานะตามต้นแบบ: ${rec.map((o) => { const st = coverageStatusOf(o, m.cfg); return `\`${o.id}\` ${st.kind === "tool" ? st.tool : st.kind === "not_exposed" ? `ไม่เปิด (${st.reason})` : st.kind}`; }).join(" · ")} · เครื่องมือรับ \`objectKey\` จึงใช้ได้กับวัตถุใหม่ทันที`);
  }
  return renderCoverageMarkdown(m.ops, m.cfg, {
    title: `${mod === "member" ? "ระบบสมาชิก" : "CRM"} — ความครอบคลุมของเลขา/MCP ต่อคำสั่ง REST (สร้างอัตโนมัติ)`,
    registry: m.registry,
    file: m.file,
    generator: "pnpm exec tsx scripts/gen-module-ai-coverage.mts --write",
    fitness: m.fitness,
    skillOf,
    extra: [`- สกิล: ${fam.map((s) => `\`${s.id}\` ${s.tools.length}`).join(" · ")}`, ...dyn],
  });
}

if (process.argv[1] && /gen-module-ai-coverage\.mts$/.test(process.argv[1])) {
  const write = process.argv.includes("--write");
  let bad = 0;
  for (const mod of ["member", "crm"] as CoverageModule[]) {
    const problems = await moduleCoverageProblems(mod);
    for (const p of problems) console.log(`❌ ${p}`);
    bad += problems.length;
    const doc = await renderModuleCoverage(mod);
    const path = join(process.cwd(), MODULE_COVERAGE_DOC[mod]);
    if (write) {
      writeFileSync(path, doc);
      console.log(`เขียน ${MODULE_COVERAGE_DOC[mod]}`);
    } else if (!existsSync(path) || readFileSync(path, "utf8") !== doc) {
      console.log(`❌ ${MODULE_COVERAGE_DOC[mod]} ไม่ตรงกับทะเบียน — รัน --write`);
      bad++;
    }
  }
  console.log(bad ? `ไม่ผ่าน ${bad} ข้อ` : "ผ่าน");
  process.exit(bad ? 1 : 0);
}
