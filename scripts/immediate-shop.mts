// immediate-shop.mts — รายชื่อร้านที่แพลตฟอร์มอนุญาตให้เปิด "AI ทำทันที" (native B2-R3) · เครื่องมือของทีมแพลตฟอร์มเท่านั้น
//
// ค่าเริ่มต้นของทุกร้าน = ไม่อนุญาต (เจ้าของร้านกดสวิตช์ไม่ได้) · ที่เก็บ `AppSystem.settings.mcpImmediate = { enabled: true }` · ปิด = ลบคีย์
// อนุญาตแล้วยังไม่มีผลเอง: ต้องครบ env `LEKHA_MCP_IMMEDIATE=1` + โมดูลผ่านผู้ตรวจ + เจ้าของร้านเปิดสวิตช์ + คนที่เชื่อมเปิดของตัวเอง
// ถอดออก = มีผลทันที รวมสวิตช์ที่ร้านเปิดค้างไว้ (ตรวจในธุรกรรมเดียวกับการลงมือ)
//
// คำสั่ง:
//   list [tenantId|slug]                         ร้านที่อนุญาตอยู่ / ทุกระบบของร้านนั้น (อ่านอย่างเดียว)
//   set <tenantId|slug> kanban on|off --by <ใครสั่ง> --reason <เหตุผล> [--dry-run]
//     ต้องระบุร้านเดียวชัด ๆ ไม่มีโหมดทุกร้าน · on = ทุกใบของชนิดนั้นที่เปิดใช้อยู่ · off = ทุกใบรวมที่ร้านปิดไว้
//     เขียนเฉพาะคีย์นี้ใต้ล็อกแถว + AuditLog `platform.mcp_immediate.set` ในธุรกรรมเดียวกัน · ค่าเดิมอยู่แล้ว = ไม่เขียน
// ฐานเป้าหมาย: DATABASE_URL ที่ส่งมาเองเท่านั้น · ด่าน host + dry-run ภายใน 24 ชม. บน production = เดียวกับ scripts/native-switch.mts
//   PROD : (⛔ เจ้าของสั่งก่อน) bash scripts/iso.sh env DATABASE_URL="$PROD_DIRECT_URL" DIRECT_URL="$PROD_DIRECT_URL" ALLOW_PROD_BACKFILL=1 pnpm exec tsx scripts/immediate-shop.mts set <ร้าน> kanban on --by … --reason … --dry-run
// exit: 0 = สำเร็จ · 2 = ใช้ผิด/ไม่พบร้าน · 3 = ร้านยังไม่เปิดระบบนั้น · 4 = ด่าน host/dry-run ปฏิเสธ
import { WRITER_HOST_ALLOWLIST, decideWriterTarget, dryRunMarkerPath, hasRecentDryRun, writeDryRunMarker } from "./lib/pos-prod-writer-guard.mjs";
import type { SystemType } from "@prisma/client";

/** โมดูลที่มีตัวลงมือแล้ว (`RUNNERS` ของ src/lib/ai/immediate.ts) */
const MODULES = ["kanban"];
const AUDIT_ACTION = "platform.mcp_immediate.set";
const USAGE = `ใช้: immediate-shop.mts list [ร้าน] | set <tenantId|slug> <${MODULES.join("|")}> on|off --by <ใครสั่ง> --reason <เหตุผล> [--dry-run]`;
const die = (code: 2 | 3 | 4, msg: string): never => {
  console.error(`🔴 immediate-shop: ${msg}`);
  process.exit(code);
};

const words: string[] = [];
const note: Record<string, string> = {};
let dryRun = false;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]!;
  if (a === "--dry-run") dryRun = true;
  else if (a === "--by" || a === "--reason") {
    const v = (argv[++i] ?? "").trim();
    if (!v || v.startsWith("--") || v.length > 200) die(2, `${a} ต้องมีข้อความ ไม่เกิน 200 ตัวอักษร`);
    note[a.slice(2)] = v;
  } else if (a.startsWith("-")) die(2, `ไม่รู้จักธง ${a} · ${USAGE}`);
  else words.push(a);
}
const [cmd, shop, mod, value, ...rest] = words;
if (cmd === "list" ? !!mod || dryRun : cmd !== "set" || !shop || !mod || (value !== "on" && value !== "off") || rest.length > 0) die(2, USAGE);
if (cmd === "set" && !MODULES.includes(mod!)) die(2, `ระบบ ${mod} ยังไม่มีตัวลงมือทันที — ใช้ได้: ${MODULES.join(" ")}`);
if (cmd === "set" && (!note.by || !note.reason)) die(2, "ต้องใส่ --by <ใครสั่ง> และ --reason <เหตุผล> (ลง AuditLog)");

const wargs = { dryRun: dryRun || cmd === "list", verify: false, all: !shop, tenants: shop ? [shop] : [], unknown: [], emptyTenant: false };
const target = decideWriterTarget(process.env, wargs, [...WRITER_HOST_ALLOWLIST, { mark: "ep-jolly-haze", role: "qc4", note: "Neon wo-native-qc — ฐานข้อสอบของโครงการ native" }]);
if (!target.ok) die(target.exit === 4 ? 4 : 2, `${target.code} — ${target.reason}`);
const { label, prodLike } = target as Extract<typeof target, { ok: true }>;
console.log(`[target] host=${label}${cmd === "list" ? " · อ่านอย่างเดียว" : dryRun ? " · DRY-RUN (ไม่เขียน)" : " · เขียนจริง"}`);
const marker = dryRunMarkerPath(`immediate-shop-${mod}-${value}`, label, wargs);
if (cmd === "set" && prodLike && !dryRun && !hasRecentDryRun(marker)) die(4, "ต้องรันคำสั่งเดียวกันแบบ --dry-run ก่อน (ภายใน 24 ชม.)");

const { prisma } = await import("@/lib/core/db");
const isOn = (s: unknown): boolean => (s as { mcpImmediate?: { enabled?: unknown } } | null)?.mcpImmediate?.enabled === true;
const hasKey = (s: unknown): boolean => !!s && typeof s === "object" && !Array.isArray(s) && "mcpImmediate" in s;

async function findShop(ref: string) {
  const rows = await prisma.tenant.findMany({ where: { OR: [{ id: ref }, { slug: ref }] }, select: { id: true, slug: true, name: true, status: true } });
  if (rows.length !== 1) die(2, rows.length ? `"${ref}" ตรงกับหลายร้าน — ใช้ id` : `ไม่พบร้าน "${ref}"`);
  const t = rows[0]!;
  console.log(`ร้าน ${t.name} · ${t.slug} · ${t.id} · ${t.status}`);
  return t;
}

if (cmd === "list") {
  const t = shop ? await findShop(shop) : null;
  const rows = await prisma.appSystem.findMany({
    where: t ? { tenantId: t.id, type: { in: MODULES.map((m) => m.toUpperCase()) as SystemType[] } } : { settings: { path: ["mcpImmediate", "enabled"], equals: true } },
    orderBy: [{ tenantId: "asc" }, { createdAt: "asc" }],
    select: { id: true, tenantId: true, type: true, name: true, active: true, settings: true },
  });
  const sw = new Set((await prisma.aiSystemAccess.findMany({ where: { tenantId: { in: rows.map((r) => r.tenantId) }, level: "AUTO" }, select: { tenantId: true, module: true } })).map((x) => `${x.tenantId}:${x.module}`));
  for (const r of rows) console.log(`  ${r.tenantId} ${r.type} ${r.id} ${isOn(r.settings) ? "อนุญาต" : "ไม่อนุญาต"} · สวิตช์ของร้าน ${sw.has(`${r.tenantId}:${r.type.toLowerCase()}`) ? "เปิด" : "ปิด"}${r.active ? "" : " (ร้านปิดระบบนี้อยู่)"} · ${r.name}`);
  console.log(`รวมที่อนุญาต ${rows.filter((r) => isOn(r.settings)).length} ระบบ`);
} else {
  const t = await findShop(shop!);
  const on = value === "on";
  const type = mod!.toUpperCase();
  const n = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "AppSystem" WHERE "tenantId" = ${t.id} AND type = ${type}::"SystemType" ORDER BY id FOR UPDATE`;
    const rows = (await tx.appSystem.findMany({ where: { tenantId: t.id, type: type as SystemType }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, active: true, settings: true } })).filter((r) => r.active || (!on && hasKey(r.settings)));
    if (!rows.length) return null;
    const todo = rows.filter((r) => (on ? !isOn(r.settings) : hasKey(r.settings)));
    for (const r of rows) console.log(`  ${r.id} ${isOn(r.settings) ? "อนุญาต" : "ไม่อนุญาต"} → ${on ? "อนุญาต" : "ไม่อนุญาต"}${todo.includes(r) ? "" : " (เท่าเดิม)"} · ${r.name}`);
    if (dryRun) return todo.length;
    for (const r of todo) {
      if (on) await tx.$executeRaw`UPDATE "AppSystem" SET "settings" = (CASE WHEN jsonb_typeof("settings") = 'object' THEN "settings" ELSE '{}'::jsonb END) || '{"mcpImmediate":{"enabled":true}}'::jsonb, "updatedAt" = now() WHERE id = ${r.id} AND "tenantId" = ${t.id}`;
      else await tx.$executeRaw`UPDATE "AppSystem" SET "settings" = "settings" - 'mcpImmediate', "updatedAt" = (CASE WHEN active THEN now() ELSE "updatedAt" END) WHERE id = ${r.id} AND "tenantId" = ${t.id}`;
      await tx.auditLog.create({ data: { tenantId: t.id, actorType: "SYSTEM", action: AUDIT_ACTION, targetType: "AppSystem", targetId: r.id, before: { module: mod, allowed: isOn(r.settings) }, after: { module: mod, allowed: on, source: "scripts/immediate-shop.mts", ...note } } });
    }
    return todo.length;
  });
  if (n === null) {
    await prisma.$disconnect();
    die(3, `ร้านนี้ยังไม่เปิดระบบ ${type} — ไม่ได้เขียนอะไร`);
  }
  if (dryRun) writeDryRunMarker(marker, { shop: t.id, mod, value });
  console.log(n ? `${dryRun ? "จะเปลี่ยน" : "เปลี่ยนแล้ว"} ${n} ระบบ` : "ไม่มีอะไรต้องเปลี่ยน (ค่าเดิมอยู่แล้ว)");
}
await prisma.$disconnect();
