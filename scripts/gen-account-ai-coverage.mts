// gen-account-ai-coverage.mts — ACC T7.1 ▸ ตารางความครอบคลุมของเลขาต่อคำสั่งบัญชีทุกตัว (สร้างจากทะเบียน — แก้มือไม่ได้)
//
// ใช้:  pnpm exec tsx scripts/gen-account-ai-coverage.mts --write   (เขียน ledger/wo-notes/T7.1-coverage.md)
//       pnpm exec tsx scripts/gen-account-ai-coverage.mts --check   (exit 1 ถ้าไฟล์ไม่ตรง หรือมี op ที่ยังไม่ตัดสิน)
// fitness F13.16/F13.17 import ฟังก์ชันบริสุทธิ์ `coverageProblems` + `renderCoverage` (ไม่ spawn · ไม่เขียนไฟล์)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ACCOUNT_OPS } from "@/lib/modules/account/api/registry";
import { ACCOUNT_OPS_NOT_EXPOSED, ACCOUNT_OPS_VIA_TOOL, NOT_EXPOSED_REASON_TH, assistantStatusOf } from "@/lib/modules/account/api/assistant-coverage";

export const COVERAGE_DOC = join("ledger", "wo-notes", "T7.1-coverage.md");

/** ปัญหาของทะเบียน (ว่าง = ผ่าน) — ไม่ต้องต่อ DB */
export function coverageProblems(): string[] {
  const out: string[] = [];
  const ids = new Set(ACCOUNT_OPS.map((o) => o.id));
  const toolNames = new Set(ACCOUNT_OPS.filter((o) => o.tool).map((o) => o.tool!.name));
  for (const op of ACCOUNT_OPS) {
    const st = assistantStatusOf(op);
    if (st.kind === "undecided") out.push(`${op.id}: ยังไม่ตัดสินเรื่องเลขา (ใส่ tool ที่ op หรือเพิ่มเหตุผลใน assistant-coverage.ts)`);
    if (op.tool && (ACCOUNT_OPS_NOT_EXPOSED[op.id] || ACCOUNT_OPS_VIA_TOOL[op.id])) out.push(`${op.id}: มี tool แล้วแต่ยังอยู่ในรายการไม่เปิด/ผ่านเครื่องมืออื่น`);
    if (ACCOUNT_OPS_NOT_EXPOSED[op.id] && ACCOUNT_OPS_VIA_TOOL[op.id]) out.push(`${op.id}: อยู่ทั้งรายการไม่เปิดและผ่านเครื่องมืออื่น`);
  }
  for (const id of [...Object.keys(ACCOUNT_OPS_NOT_EXPOSED), ...Object.keys(ACCOUNT_OPS_VIA_TOOL)]) {
    if (!ids.has(id)) out.push(`${id}: อยู่ในรายการของ assistant-coverage.ts แต่ไม่มี op นี้ในทะเบียนแล้ว`);
  }
  for (const [id, tool] of Object.entries(ACCOUNT_OPS_VIA_TOOL)) {
    if (!toolNames.has(tool)) out.push(`${id}: อ้างเครื่องมือ ${tool} ที่ไม่มีในทะเบียน`);
  }
  for (const [id, r] of Object.entries(ACCOUNT_OPS_NOT_EXPOSED)) {
    if (!NOT_EXPOSED_REASON_TH[r]?.trim()) out.push(`${id}: เหตุผลว่าง`);
  }
  return out;
}

const MODE_TH = { read: "อ่าน — ทำทันที", proposal: "เขียน — ข้อเสนอให้คนยืนยัน", "proposal-2step": "อันตราย — ยืนยันสองชั้น" } as const;
const KIND_TH = { read: "read", write: "write", danger: "danger" } as const;

export function renderCoverage(): string {
  const rows = ACCOUNT_OPS.map((op) => ({ op, st: assistantStatusOf(op) }));
  const n = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const tooled = rows.filter((r) => r.st.kind === "tool");
  const skills = new Map<string, number>();
  for (const r of tooled) if (r.st.kind === "tool") skills.set(r.st.skill, (skills.get(r.st.skill) ?? 0) + 1);
  const reasons = new Map<string, number>();
  for (const r of rows) if (r.st.kind === "not_exposed") reasons.set(r.st.reason, (reasons.get(r.st.reason) ?? 0) + 1);
  const L: string[] = [];
  L.push("# T7.1 — ความครอบคลุมของเลขาต่อคำสั่งบัญชี (สร้างอัตโนมัติ)");
  L.push("");
  L.push("> ไฟล์นี้สร้างจากทะเบียน `ACCOUNT_OPS` + `src/lib/modules/account/api/assistant-coverage.ts` ด้วย `pnpm exec tsx scripts/gen-account-ai-coverage.mts --write` — **ห้ามแก้มือ** (fitness F13.17 เทียบไฟล์กับตัวสร้างทุก commit)");
  L.push("> กติกาถาวร T7.2: op ใหม่ทุกตัวต้องมี `tool` หรือเหตุผลที่ไม่เปิด (fitness F13.16 · ข้อสอบ `qc-account-api-ai-coverage`)");
  L.push("");
  L.push("## สรุป");
  L.push("");
  L.push(`- คำสั่งทั้งหมด **${rows.length}**`);
  L.push(`- เปิดเป็นเครื่องมือของตัวเอง **${tooled.length}** — อ่าน ${n((r) => r.st.kind === "tool" && r.st.mode === "read")} · เขียน (ข้อเสนอ) ${n((r) => r.st.kind === "tool" && r.st.mode === "proposal")} · อันตราย (ยืนยันสองชั้น) ${n((r) => r.st.kind === "tool" && r.st.mode === "proposal-2step")}`);
  L.push(`- ใช้ผ่านเครื่องมือของคำสั่งอื่น **${n((r) => r.st.kind === "via")}**`);
  L.push(`- ไม่เปิด (มีเหตุผล) **${n((r) => r.st.kind === "not_exposed")}** — ${[...reasons.entries()].map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  L.push(`- ยังไม่ตัดสิน **${n((r) => r.st.kind === "undecided")}**`);
  L.push(`- สกิล: ${[...skills.entries()].map(([k, v]) => `\`${k}\` ${v}`).join(" · ")}`);
  L.push("");
  L.push("## เหตุผลที่ไม่เปิด");
  L.push("");
  for (const [k, v] of Object.entries(NOT_EXPOSED_REASON_TH)) L.push(`- \`${k}\` — ${v}`);
  L.push("");
  L.push("## ตาราง");
  L.push("");
  L.push("| op | method path | ชนิด | สถานะของเลขา |");
  L.push("|---|---|---|---|");
  for (const { op, st } of rows) {
    const s =
      st.kind === "tool" ? `\`${st.tool}\` (${st.skill}) · ${MODE_TH[st.mode]}`
      : st.kind === "via" ? `ผ่าน \`${st.tool}\``
      : st.kind === "not_exposed" ? `ไม่เปิด · \`${st.reason}\``
      : "❌ ยังไม่ตัดสิน";
    L.push(`| \`${op.id}\` | ${op.method} \`${op.path}\` | ${KIND_TH[op.kind]} | ${s} |`);
  }
  L.push("");
  return L.join("\n");
}

const isMain = process.argv[1]?.endsWith("gen-account-ai-coverage.mts");
if (isMain) {
  const problems = coverageProblems();
  const text = renderCoverage();
  if (process.argv.includes("--write")) {
    writeFileSync(COVERAGE_DOC, text);
    console.log(`wrote ${COVERAGE_DOC}`);
  }
  if (process.argv.includes("--check")) {
    const onDisk = existsSync(COVERAGE_DOC) ? readFileSync(COVERAGE_DOC, "utf8") : "";
    if (onDisk !== text) problems.push(`${COVERAGE_DOC} ไม่ตรงกับทะเบียน — รัน --write`);
  }
  for (const p of problems) console.log(`  ❌ ${p}`);
  console.log(problems.length ? `FAIL ${problems.length}` : "OK");
  process.exit(problems.length ? 1 : 0);
}
