// native-switch.mts — เปิด/ปิดจอ native ของแอป Lekha ต่อระบบ ต่อร้าน (B4/F3) · เครื่องมือของทีมแพลตฟอร์มเท่านั้น
//
// ค่าเริ่มต้นของทุกร้าน = WebView · ที่เก็บ `AppSystem.settings.native = { enabled: true }` · ปิด = ลบคีย์นั้น (กลับเป็นค่าเริ่มต้น)
// ผล: แอปเห็นค่าใหม่ในการโหลดรายการระบบครั้งถัดไป (เปิดแอปใหม่ · สลับร้าน · กลับเข้าแอป/เปลี่ยนจอหลังรายการเก่าเกิน 5 นาที) ไม่ต้องออกแอปใหม่
//
// คำสั่ง:
//   list                                  ระบบที่เปิด native อยู่ทุกร้าน (อ่านอย่างเดียว)
//   list <tenantId|slug>                  ทุกระบบของร้านนั้น พร้อมสถานะ (อ่านอย่างเดียว)
//   set <tenantId|slug> <ชนิดระบบ> on|off [--dry-run]     เช่น set my-shop KANBAN on
//     ต้องระบุร้านเดียวชัด ๆ ไม่มีโหมดทุกร้าน · on = ทุกใบของชนิดนั้นที่เปิดใช้อยู่ · off = ทุกใบรวมที่ร้านปิดไว้ (เปิดระบบคืนแล้วไม่กลับมาเป็น native เอง)
//     เขียนเฉพาะคีย์ native ในคำสั่งเดียวใต้ล็อกแถว + AuditLog `platform.native_switch.set` ในธุรกรรมเดียวกัน · ค่าเดิมอยู่แล้ว = ไม่เขียน
//
// ฐานเป้าหมาย: DATABASE_URL ที่ส่งมาเองเท่านั้น (ไม่โหลดไฟล์ env) · ด่าน host = scripts/lib/pos-prod-writer-guard.mts
//   QC   : bash scripts/iso.sh node --env-file=.env.qc --import tsx scripts/native-switch.mts list
//   PROD : (⛔ เจ้าของสั่งก่อน · set ต้อง --dry-run ร้าน+ระบบ+ค่าเดียวกันภายใน 24 ชม.)
//          bash scripts/iso.sh env DATABASE_URL="$PROD_DIRECT_URL" DIRECT_URL="$PROD_DIRECT_URL" ALLOW_PROD_BACKFILL=1 pnpm exec tsx scripts/native-switch.mts set <ร้าน> KANBAN on --dry-run
// exit: 0 = สำเร็จ · 2 = ใช้ผิด/ไม่พบร้าน/ไม่พบระบบ · 3 = ร้านยังไม่เปิดระบบนั้น · 4 = ด่าน host/dry-run ปฏิเสธ
import { WRITER_HOST_ALLOWLIST, decideWriterTarget, dryRunMarkerPath, hasRecentDryRun, writeDryRunMarker } from "./lib/pos-prod-writer-guard.mjs";
import { systemDef } from "@/lib/systems";
import type { SystemType } from "@prisma/client";

const AUDIT_ACTION = "platform.native_switch.set";
const USAGE = "ใช้: native-switch.mts list [ร้าน] | set <tenantId|slug> <ชนิดระบบ> on|off [--dry-run]";
const die = (code: 2 | 3 | 4, msg: string): never => {
  console.error(`🔴 native-switch: ${msg}`);
  process.exit(code);
};

const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
const [cmd, shop, typeArg, value, ...rest] = argv.filter((a) => a !== "--dry-run");
if (argv.some((a) => a.startsWith("-") && a !== "--dry-run")) die(2, `ไม่รู้จักธง · ${USAGE}`);
if (cmd === "list" ? typeArg !== undefined || dryRun : cmd !== "set" || !shop || !typeArg || (value !== "on" && value !== "off") || rest.length > 0) die(2, USAGE);

const type = (typeArg ?? "").toUpperCase();
if (cmd === "set") {
  const def = systemDef(type);
  if (!def) die(2, `ไม่รู้จักชนิดระบบ ${typeArg}`);
  if (def!.kind !== "feature") die(2, `${type} เป็นระบบแบบสาขา — สวิตช์นี้รองรับเฉพาะระบบแบบ feature (/app/sys/…)`);
}

const wargs = { dryRun: dryRun || cmd === "list", verify: false, all: !shop, tenants: shop ? [shop] : [], unknown: [], emptyTenant: false };
const target = decideWriterTarget(process.env, wargs, [...WRITER_HOST_ALLOWLIST, { mark: "ep-jolly-haze", role: "qc4", note: "Neon wo-native-qc — ฐานข้อสอบของโครงการ native" }]);
if (!target.ok) die(target.exit, `${target.code} — ${target.reason}`);
const { role, label, prodLike } = target as Extract<typeof target, { ok: true }>;
console.log(`[target] role=${role === "qc4" ? "qc" : role} · host=${label}${cmd === "list" ? " · อ่านอย่างเดียว" : dryRun ? " · DRY-RUN (ไม่เขียน)" : " · เขียนจริง"}`);
const marker = dryRunMarkerPath(`native-switch-${type}-${value}`, label, wargs);
if (cmd === "set" && prodLike && !dryRun && !hasRecentDryRun(marker)) die(4, "ต้องรันคำสั่งเดียวกันแบบ --dry-run ก่อน (ภายใน 24 ชม.)");

const { prisma } = await import("@/lib/core/db");
type Row = { id: string; tenantId: string; type: string; name: string; active: boolean; on: boolean };
const isOn = (settings: unknown): boolean => (settings as { native?: { enabled?: unknown } } | null)?.native?.enabled === true; // กติกาเดียวกับ nativeNavKeys
const word = (on: boolean) => (on ? "native" : "WebView");
const line = (r: Row) => `  ${r.type.padEnd(10)} ${r.id}  ${word(r.on).padEnd(7)} ${r.active ? "" : "(ร้านปิดระบบนี้อยู่) "}${r.name}`;

/** ร้านเดียวที่ตรง id หรือ slug แบบตรงตัว */
async function findShop(ref: string) {
  const rows = await prisma.tenant.findMany({ where: { OR: [{ id: ref }, { slug: ref }] }, select: { id: true, slug: true, name: true, status: true } });
  if (rows.length !== 1) die(2, rows.length ? `"${ref}" ตรงกับหลายร้าน — ใช้ tenantId` : `ไม่พบร้าน "${ref}"`);
  const t = rows[0]!;
  console.log(`ร้าน ${t.name} · ${t.slug} · ${t.id} · ${t.status}`);
  return t;
}

if (cmd === "list") {
  const t = shop ? await findShop(shop) : null;
  const found = await prisma.appSystem.findMany({
    where: t ? { tenantId: t.id } : { settings: { path: ["native", "enabled"], equals: true } },
    orderBy: [{ tenantId: "asc" }, { createdAt: "asc" }],
    select: { id: true, tenantId: true, type: true, name: true, active: true, settings: true },
  });
  const names = new Map(t ? [] : (await prisma.tenant.findMany({ where: { id: { in: found.map((r) => r.tenantId) } }, select: { id: true, slug: true, name: true } })).map((x) => [x.id, `${x.name} · ${x.slug} · ${x.id}`]));
  let last = t?.id ?? "";
  for (const r of found) {
    if (r.tenantId !== last) console.log(`ร้าน ${names.get(r.tenantId) ?? r.tenantId}`);
    last = r.tenantId;
    console.log(line({ ...r, on: isOn(r.settings) }));
  }
  console.log(`รวม native ${found.filter((r) => isOn(r.settings)).length} ระบบ`);
} else {
  const t = await findShop(shop!);
  const on = value === "on";
  const code = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "AppSystem" WHERE "tenantId" = ${t.id} AND type = ${type}::"SystemType" ORDER BY id FOR UPDATE`;
    const all = (await tx.appSystem.findMany({ where: { tenantId: t.id, type: type as SystemType }, orderBy: { createdAt: "asc" }, select: { id: true, tenantId: true, type: true, name: true, active: true, settings: true } })).map((r) => ({ ...r, on: isOn(r.settings), had: !!r.settings && typeof r.settings === "object" && "native" in r.settings }));
    const rows = all.filter((r) => r.active || (!on && r.had));
    if (!rows.length) return 3 as const;
    console.log("ก่อน");
    for (const r of rows) console.log(line(r));
    const todo = rows.filter((r) => (on ? !r.on : r.had));
    console.log(dryRun ? "หลัง (จะเป็น · ยังไม่เขียน)" : "หลัง");
    if (!dryRun) {
      for (const r of todo) {
        // แตะเฉพาะคีย์ native · แถวที่ร้านปิดไว้ไม่ขยับ updatedAt (catalog เลือกแถวที่จะเปิดคืนจาก updatedAt ล่าสุด)
        if (on) await tx.$executeRaw`UPDATE "AppSystem" SET "settings" = (CASE WHEN jsonb_typeof("settings") = 'object' THEN "settings" ELSE '{}'::jsonb END) || '{"native":{"enabled":true}}'::jsonb, "updatedAt" = now() WHERE id = ${r.id} AND "tenantId" = ${t.id}`;
        else await tx.$executeRaw`UPDATE "AppSystem" SET "settings" = "settings" - 'native', "updatedAt" = (CASE WHEN active THEN now() ELSE "updatedAt" END) WHERE id = ${r.id} AND "tenantId" = ${t.id}`;
        await tx.auditLog.create({ data: { tenantId: t.id, actorType: "SYSTEM", action: AUDIT_ACTION, targetType: "AppSystem", targetId: r.id, before: { system: type, native: r.on }, after: { system: type, native: on, source: "scripts/native-switch.mts" } } });
      }
    }
    // อ่านจากฐานซ้ำ ไม่พิมพ์ค่าที่คิดเอง
    const now = await tx.appSystem.findMany({ where: { id: { in: rows.map((r) => r.id) } }, select: { id: true, settings: true } });
    for (const r of rows) console.log(line({ ...r, on: dryRun ? on : isOn(now.find((x) => x.id === r.id)?.settings) }));
    console.log(todo.length ? `${dryRun ? "จะเปลี่ยน" : "เปลี่ยนแล้ว"} ${todo.length} ระบบ` : "ไม่มีอะไรต้องเปลี่ยน (ค่าเดิมอยู่แล้ว)");
    return 0 as const;
  });
  if (code === 3) {
    await prisma.$disconnect();
    die(3, `ร้านนี้ยังไม่เปิดระบบ ${type} — ไม่ได้เขียนอะไร`);
  }
  if (dryRun) writeDryRunMarker(marker, { shop: t.id, type, value });
}
await prisma.$disconnect();
