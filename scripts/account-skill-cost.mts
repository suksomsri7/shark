// account-skill-cost.mts — ACC T7.9 ▸ ขนาดสคีมาเครื่องมือต่อสกิล (ไม่ต่อฐาน · ไม่เรียกโมเดล)
//
// ใช้:  pnpm exec tsx scripts/account-skill-cost.mts            ตารางต่อสกิล (ทุกสกิล · เน้นบัญชี)
//       pnpm exec tsx scripts/account-skill-cost.mts --tools    + รายเครื่องมือของสกิลบัญชี
//       pnpm exec tsx scripts/account-skill-cost.mts --json     บรรทัด SKILL_COST_JSON สำหรับข้อสอบ/บันทึก
// ตัวประมาณ token = ตัวเดียวกับ dry-run ของ T7.8 (`estimateTokens`: ASCII/4 + อื่น/1.5) วัดจาก JSON ที่ sendMessage ยื่นจริง ({name, description, parameters})
import { SKILLS, CORE_TOOLS, estimateTokens } from "@/lib/ai/skills";
import { toolRegistry } from "@/lib/ai/tools";

export type SkillCost = { id: string; tools: number; tokens: number; perTool: { name: string; tokens: number }[] };

export function skillCosts(): SkillCost[] {
  const reg = new Map(toolRegistry().map((t) => [t.def.name, t.def]));
  const one = (n: string) => estimateTokens(JSON.stringify(reg.get(n) ?? {}));
  const rows: SkillCost[] = [{ id: "(core)", tools: CORE_TOOLS.length, tokens: 0, perTool: CORE_TOOLS.map((n) => ({ name: n, tokens: one(n) })) }];
  for (const s of SKILLS) rows.push({ id: s.id, tools: s.tools.length, tokens: 0, perTool: s.tools.map((n) => ({ name: n, tokens: one(n) })) });
  for (const r of rows) r.tokens = estimateTokens(JSON.stringify(r.perTool.map((p) => reg.get(p.name) ?? {})));
  return rows;
}

const isMain = process.argv[1]?.endsWith("account-skill-cost.mts");
if (isMain) {
  const rows = skillCosts();
  const acc = rows.filter((r) => r.id === "account" || r.id.startsWith("account_"));
  console.log("skill".padEnd(22), "tools".padStart(6), "tokens".padStart(8));
  for (const r of rows) console.log(r.id.padEnd(22), String(r.tools).padStart(6), String(r.tokens).padStart(8));
  console.log(`บัญชีรวม: ${acc.reduce((a, r) => a + r.tools, 0)} เครื่องมือ · ${acc.reduce((a, r) => a + r.tokens, 0)} token`);
  if (process.argv.includes("--tools")) {
    for (const r of acc) {
      console.log(`\n## ${r.id}`);
      for (const p of [...r.perTool].sort((a, b) => b.tokens - a.tokens)) console.log(`  ${p.name.padEnd(44)} ${p.tokens}`);
    }
  }
  if (process.argv.includes("--json")) console.log(`SKILL_COST_JSON ${JSON.stringify(rows.map(({ id, tools, tokens }) => ({ id, tools, tokens })))}`);
  process.exit(0);
}
