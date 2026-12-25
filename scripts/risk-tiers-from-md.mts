// risk-tiers-from-md.mts — แปลงตาราง markdown ของ session ระบบเป็นเนื้อ `rows` ของ risk-tiers.ts (native B2a)
// ใช้: bash scripts/iso.sh pnpm exec tsx scripts/risk-tiers-from-md.mts <โมดูล> <ไฟล์.md>   (พิมพ์ออกจอ ไม่เขียนไฟล์)
//
// อ่านทุกตารางที่มีหัว "op"/"คำสั่ง" + "ชั้น" · เหตุผล = "เหตุผล"/"หมายเหตุ" · คำสั่งย้อน = "ย้อนด้วย"/"ย้อนกลับ…" ("ตัวเอง…" = คำสั่งเดิม)
// กฎ: ไม่แน่ใจใช้ชั้นสูงกว่า — คำสั่งเขียนชั้น 2 ที่ไม่มีคำสั่งย้อนจริง ⇒ พิมพ์เป็นชั้น 3 · danger ต่ำกว่า 3 ⇒ 3 · ทุกแถวที่เครื่องตัดสินแทน/ต้องแก้มือมี "TODO"
// 🔴 ไม่สร้าง `byInput` / `byState` / `toolInput` / `immediate` ให้ — ต้องเขียนมือ แล้วให้ F13.43 ตรวจ
import { readFileSync } from "node:fs";
import { loadRiskModules } from "./risk-modules.mjs";

const [name, file] = process.argv.slice(2);
if (!name || !file) {
  console.error("ใช้: risk-tiers-from-md.mts <โมดูล> <ไฟล์.md>");
  process.exit(2);
}
const m = (await loadRiskModules()).find((x) => x.name === name);
if (!m) {
  console.error(`ไม่รู้จักโมดูล ${name}`);
  process.exit(2);
}
const byId = new Map(m.ops.map((o) => [o.id, o]));
const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const col = (head: string[], ...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.startsWith(`${n} `) || h.startsWith(`${n}ที่`)));

const seen = new Set<string>();
const unknown: string[] = [];
const count = { rows: 0, todo: 0 };
let head: { id: number; tier: number; why: number; undo: number } | null = null;
for (const line of readFileSync(file, "utf8").split("\n")) {
  if (!line.trim().startsWith("|")) {
    head = null;
    continue;
  }
  const c = cells(line);
  if (!head) {
    const h = { id: col(c, "op", "คำสั่ง"), tier: col(c, "ชั้น"), why: col(c, "เหตุผล", "หมายเหตุ"), undo: col(c, "ย้อนด้วย", "ย้อนกลับ") };
    head = h.id >= 0 && h.tier >= 0 ? h : { id: -1, tier: -1, why: -1, undo: -1 };
    continue;
  }
  if (head.id < 0) continue;
  const id = /[A-Za-z][\w-]*(?:\.[\w-]+)*/.exec(c[head.id] ?? "")?.[0];
  const digits = [...(c[head.tier] ?? "").matchAll(/[1-4]/g)].map((d) => Number(d[0]));
  if (!id || digits.length === 0 || seen.has(id)) continue;
  seen.add(id);
  const op = byId.get(id);
  if (!op) {
    unknown.push(id);
    continue;
  }
  const todo: string[] = [];
  let tier = digits[0]!;
  if (digits.length > 1) todo.push(`ชั้นขึ้นกับเงื่อนไข (${c[head.tier]}) — เติม byInput/byState`);
  if ((c[head.tier] ?? "").includes("?")) todo.push("ตารางติด ? — ยืนยันชั้น");
  const undoCell = head.undo >= 0 ? (c[head.undo] ?? "") : "";
  const undo = /^ตัวเอง/.test(undoCell) ? [id] : [...new Set([...undoCell.matchAll(/[A-Za-z][\w-]*(?:\.[\w-]+)*/g)].map((x) => x[0]).filter((x) => byId.has(x) && byId.get(x)!.kind !== "read"))];
  if (op.kind === "danger" && tier < 3) {
    todo.push(`ตารางให้ชั้น ${tier} แต่คำสั่งเป็น danger ⇒ 3`);
    tier = 3;
  }
  if (op.kind !== "read" && tier === 1) {
    todo.push("ตารางให้ชั้น 1 แต่คำสั่งเขียนข้อมูล ⇒ 3");
    tier = 3;
  }
  if (op.kind !== "read" && tier === 2 && undo.length === 0) {
    todo.push(`ชั้น 2 แต่ไม่มีคำสั่งย้อนที่มีจริง (${undoCell || "-"}) ⇒ 3`);
    tier = 3;
  }
  if (op.tool?.omit || op.tool?.force) todo.push(`เครื่องมือตัด/บังคับช่องอยู่แล้ว — เติม toolInput: ${JSON.stringify({ omit: op.tool.omit, force: op.tool.force })}`);
  const why = (head.why >= 0 ? (c[head.why] ?? "") : "").replaceAll("`", "") || (op.kind === "read" && tier === 1 ? "อ่าน" : "");
  if (!why) todo.push("ไม่มีเหตุผล");
  if (tier < 3 && op.kind !== "read" && undo.length > 1) todo.push("หลายคำสั่งย้อน — ตรวจ");
  count.rows += 1;
  if (todo.length > 0) count.todo += 1;
  const u = undo.length === 0 ? "" : `, undo: ${JSON.stringify(undo.length === 1 ? undo[0] : undo)}`;
  console.log(`    ${JSON.stringify(id)}: { tier: ${tier}, why: ${JSON.stringify(why)}${u} },${todo.length > 0 ? ` // TODO ${todo.join(" · ")}` : ""}`);
}
const missing = m.ops.map((o) => o.id).filter((id) => !seen.has(id));
console.error(`\n${name}: แปลง ${count.rows} แถว · ต้องดูมือ ${count.todo} · อยู่ในตารางแต่ไม่มีในทะเบียน ${unknown.length}${unknown.length ? ` (${unknown.slice(0, 40).join(" ")})` : ""} · อยู่ในทะเบียนแต่ไม่มีในตาราง ${missing.length}${missing.length ? ` (${missing.slice(0, 40).join(" ")})` : ""}`);
process.exit(0);
