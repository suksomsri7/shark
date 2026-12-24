// native-switch.mts — เปิด/ปิดจอ native ของแอป Lekha ต่อระบบ ต่อร้าน (B4/F3) · เครื่องมือของทีมแพลตฟอร์มเท่านั้น
//
// ค่าเริ่มต้นของทุกร้าน = WebView · ที่เก็บ `AppSystem.settings.native = { enabled: true }` · ปิด = ลบคีย์นั้น (กลับเป็นค่าเริ่มต้น)
// ผล: แอปเห็นค่าใหม่ในการโหลดรายการระบบครั้งถัดไป ไม่ต้องออกแอปใหม่ — เปิดแอปใหม่ · สลับร้าน · หรือรายการเก่าเกิน 5 นาทีแล้วเปลี่ยนจอ/แตะไอคอนระบบ/กลับเข้าแอป
//   (การแตะไอคอนที่ทำให้โหลดใหม่ยังใช้ค่าเดิม ครั้งถัดไปจึงได้ค่าใหม่) · จอ native ที่เปิดค้างอยู่ไม่ถูกปิดเอง
//
// คำสั่ง:
//   list                                  ระบบที่เปิด native อยู่ทุกร้าน (อ่านอย่างเดียว)
//   list <tenantId|slug>                  ทุกระบบของร้านนั้น พร้อมสถานะ (อ่านอย่างเดียว)
//   set <tenantId|slug> <ชนิดระบบ> on|off [--dry-run] [--by <ใครสั่ง>] [--reason <เหตุผล>] [--allow-not-ready]
//     ต้องระบุร้านเดียวชัด ๆ ไม่มีโหมดทุกร้าน · on = ทุกใบของชนิดนั้นที่เปิดใช้อยู่ · off = ทุกใบรวมที่ร้านปิดไว้ (เปิดระบบคืนแล้วไม่กลับมาเป็น native เอง)
//     เขียนเฉพาะคีย์ native ใต้ล็อกแถว + AuditLog `platform.native_switch.set` ในธุรกรรมเดียวกัน · ค่าเดิมอยู่แล้ว = ไม่เขียน
//     เขียนแล้วรอ 8 วินาที อ่านซ้ำ: ไม่ตรง (โมดูลที่เขียน settings ทั้งก้อนโดยไม่ล็อกทับค่า) = เขียนใหม่หนึ่งครั้งแล้วอ่านอีกรอบ · ยังไม่ตรง = exit 6
//     --by --reason บังคับเมื่อเขียนจริงบน production (ลง audit) · --allow-not-ready = ยอมเปิดทั้งที่ทะเบียนแอป (apps/mobile/src/lib/native-systems.ts) ยังไม่มีจอ/ยังไม่ ready
//
// ฐานเป้าหมาย: DATABASE_URL ที่ส่งมาเองเท่านั้น (ไม่โหลดไฟล์ env) · ด่าน host = scripts/lib/pos-prod-writer-guard.mts
//   QC   : bash scripts/iso.sh node --env-file=.env.qc --import tsx scripts/native-switch.mts list
//   PROD : (⛔ เจ้าของสั่งก่อน · set ต้อง --dry-run ร้าน+ระบบ+ค่าเดียวกันภายใน 24 ชม.)
//          bash scripts/iso.sh env DATABASE_URL="$PROD_DIRECT_URL" DIRECT_URL="$PROD_DIRECT_URL" ALLOW_PROD_BACKFILL=1 pnpm exec tsx scripts/native-switch.mts set <ร้าน> KANBAN on --dry-run
// exit: 0 = สำเร็จ · 2 = ใช้ผิด/ไม่พบร้าน/ไม่พบระบบ · 3 = ร้านยังไม่เปิดระบบนั้น · 4 = ด่าน host/dry-run ปฏิเสธ · 5 = แอปยังไม่มีจอ native ของระบบนั้น · 6 = เขียนแล้วแต่ค่าถูกเขียนทับ
import { WRITER_HOST_ALLOWLIST, decideWriterTarget, dryRunMarkerPath, hasRecentDryRun, writeDryRunMarker } from "./lib/pos-prod-writer-guard.mjs";
import { systemDef } from "@/lib/systems";
import type { Prisma, SystemType } from "@prisma/client";

const AUDIT_ACTION = "platform.native_switch.set";
const USAGE = "ใช้: native-switch.mts list [ร้าน] | set <tenantId|slug> <ชนิดระบบ> on|off [--dry-run] [--by <ใครสั่ง>] [--reason <เหตุผล>] [--allow-not-ready]";
const die = (code: 2 | 3 | 4 | 5 | 6, msg: string): never => {
  console.error(`🔴 native-switch: ${msg}`);
  process.exit(code);
};

const words: string[] = [];
const flags = new Set<string>();
const note: Record<string, string> = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]!;
  const [name, inline] = a.startsWith("--") && a.includes("=") ? [a.slice(2, a.indexOf("=")), a.slice(a.indexOf("=") + 1)] : [a.replace(/^--/, ""), undefined];
  if (a.startsWith("--") && (name === "by" || name === "reason")) {
    const v = (inline ?? argv[++i] ?? "").trim();
    if (!v || (inline === undefined && v.startsWith("--")) || v.length > 200) die(2, `--${name} ต้องมีข้อความ ไม่เกิน 200 ตัวอักษร`);
    note[name] = v;
  } else if (a === "--dry-run" || a === "--allow-not-ready") flags.add(a);
  else if (a.startsWith("-")) die(2, `ไม่รู้จักธง ${a} · ${USAGE}`);
  else words.push(a);
}
const dryRun = flags.has("--dry-run");
const [cmd, shop, typeArg, value, ...rest] = words;
if (cmd === "list" ? typeArg !== undefined || flags.size > 0 || Object.keys(note).length > 0 : cmd !== "set" || !shop || !typeArg || (value !== "on" && value !== "off") || rest.length > 0) die(2, USAGE);

const { NATIVE_SYSTEMS } = (await import("../apps/mobile/src/lib/native-systems" as string)) as { NATIVE_SYSTEMS: Record<string, { ready: boolean }> };
const appReady = (code: string): boolean => Object.prototype.hasOwnProperty.call(NATIVE_SYSTEMS, code) && NATIVE_SYSTEMS[code]!.ready;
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
if (cmd === "set" && prodLike && !dryRun) {
  if (!note.by || !note.reason) die(2, "เขียนจริงบน production ต้องใส่ --by <ใครสั่ง> และ --reason <เหตุผล> (ลง AuditLog)");
  if (!hasRecentDryRun(marker)) die(4, "ต้องรันคำสั่งเดียวกันแบบ --dry-run ก่อน (ภายใน 24 ชม.)");
}
/** เวลารอก่อนอ่านซ้ำ — ย่นได้เฉพาะฐานข้อสอบ */
const VERIFY_MS = prodLike ? 8000 : Number(process.env.NATIVE_SWITCH_VERIFY_MS ?? 8000);

const { prisma } = await import("@/lib/core/db");
type Row = { id: string; tenantId: string; type: string; name: string; active: boolean; on: boolean };
const isOn = (settings: unknown): boolean => (settings as { native?: { enabled?: unknown } } | null)?.native?.enabled === true; // กติกาเดียวกับ nativeNavKeys
const hasKey = (settings: unknown): boolean => !!settings && typeof settings === "object" && !Array.isArray(settings) && "native" in settings;
const word = (on: boolean) => (on ? "native" : "WebView");
const line = (r: Row) => `  ${r.type.padEnd(10)} ${r.id}  ${word(r.on).padEnd(7)} ${r.active ? "" : "(ร้านปิดระบบนี้อยู่) "}${appReady(r.type) ? "" : "(แอปยังไม่มีจอ — ได้ WebView) "}${r.name}`;

/** ร้านเดียวที่ตรง id หรือ slug แบบตรงตัว */
async function findShop(ref: string) {
  const rows = await prisma.tenant.findMany({ where: { OR: [{ id: ref }, { slug: ref }] }, select: { id: true, slug: true, name: true, status: true } });
  if (rows.length !== 1) die(2, rows.length ? `"${ref}" ตรงกับหลายร้าน (id ของร้านหนึ่งเท่ากับ slug ของอีกร้าน): ${rows.map((x) => `${x.name} id=${x.id} slug=${x.slug}`).join(" · ")} — ใช้ค่าอีกตัวของร้านที่ต้องการ` : `ไม่พบร้าน "${ref}"`);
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
  const want = (settings: unknown): boolean => (on ? isOn(settings) : !hasKey(settings));
  const ids = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "AppSystem" WHERE "tenantId" = ${t.id} AND type = ${type}::"SystemType" ORDER BY id FOR UPDATE`;
    const all = await tx.appSystem.findMany({ where: { tenantId: t.id, type: type as SystemType }, orderBy: { createdAt: "asc" }, select: { id: true, tenantId: true, type: true, name: true, active: true, settings: true } });
    const rows = all.filter((r) => r.active || (!on && hasKey(r.settings)));
    if (!rows.length) return null;
    // ร้านเปิดระบบนี้จริงแล้วค่อยบอกเรื่องจอ (เหตุแรกที่ผิดคือเหตุที่พิมพ์)
    if (on && !appReady(type) && !flags.has("--allow-not-ready")) return "not-ready" as const;
    console.log("ก่อน");
    for (const r of rows) console.log(line({ ...r, on: isOn(r.settings) }));
    const todo = rows.filter((r) => !want(r.settings));
    if (!dryRun) await write(tx, todo);
    // อ่านจากฐานซ้ำ ไม่พิมพ์ค่าที่คิดเอง
    const now = await tx.appSystem.findMany({ where: { id: { in: rows.map((r) => r.id) } }, select: { id: true, settings: true } });
    console.log(dryRun ? "หลัง (จะเป็น · ยังไม่เขียน)" : "หลัง");
    for (const r of rows) console.log(line({ ...r, on: dryRun ? on : isOn(now.find((x) => x.id === r.id)?.settings) }));
    console.log(todo.length ? `${dryRun ? "จะเปลี่ยน" : "เปลี่ยนแล้ว"} ${todo.length} ระบบ` : "ไม่มีอะไรต้องเปลี่ยน (ค่าเดิมอยู่แล้ว)");
    return dryRun ? [] : todo.map((r) => r.id);
  });
  if (ids === null || ids === "not-ready") {
    await prisma.$disconnect();
    if (ids === null) die(3, `ร้านนี้ยังไม่เปิดระบบ ${type} — ไม่ได้เขียนอะไร`);
    die(5, `แอปยังไม่มีจอ native ของ ${type} (apps/mobile/src/lib/native-systems.ts) — ไม่ได้เขียนอะไร · ตั้งใจเปิดรอไว้ก่อนให้ใส่ --allow-not-ready`);
  }
  if (dryRun) writeDryRunMarker(marker, { shop: t.id, type, value });
  // ตรวจซ้ำหลังเขียน: ผู้เขียน settings ทั้งก้อนที่อ่านไว้ก่อนเราอาจทับค่าหลัง commit
  const undone = async () => {
    console.log(`รอ ${VERIFY_MS / 1000} วินาทีแล้วอ่านซ้ำ…`);
    await new Promise((r) => setTimeout(r, VERIFY_MS));
    return (await prisma.appSystem.findMany({ where: { id: { in: ids as string[] }, tenantId: t.id }, select: { id: true, settings: true } })).filter((r) => !want(r.settings));
  };
  if (ids!.length) {
    let bad = await undone();
    if (bad.length) {
      console.warn(`⚠️  ถูกเขียนทับหลังสั่ง ${bad.length} ระบบ (${bad.map((r) => r.id).join(" ")}) — เขียนใหม่หนึ่งครั้ง`);
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "AppSystem" WHERE "tenantId" = ${t.id} AND type = ${type}::"SystemType" ORDER BY id FOR UPDATE`;
        await write(tx, (await tx.appSystem.findMany({ where: { id: { in: bad.map((r) => r.id) }, tenantId: t.id }, select: { id: true, settings: true } })).filter((r) => !want(r.settings)), "เขียนใหม่หลังถูกเขียนทับ");
      });
      bad = await undone();
    }
    if (bad.length) {
      await prisma.$disconnect();
      die(6, `ค่ายังไม่เป็นค่าที่สั่ง (${value}) หลังเขียนสองครั้ง: ${bad.map((r) => r.id).join(" ")} — มีผู้อื่นกำลังบันทึกตั้งค่าของระบบนี้ รอสักครู่แล้วรันคำสั่งเดิมอีกครั้ง`);
    }
    console.log(`ยืนยันแล้ว: ${ids!.length} ระบบเป็น ${word(on)}`);
  }

  /** เขียนเฉพาะคีย์ native + audit (ผู้เรียกถือล็อกแถวแล้ว) · แถวที่ร้านปิดไว้ไม่ขยับ updatedAt (catalog เลือกแถวที่จะเปิดคืนจาก updatedAt ล่าสุด) */
  async function write(tx: Prisma.TransactionClient, rows: readonly { id: string; settings: unknown }[], retry?: string) {
    for (const r of rows) {
      if (on) await tx.$executeRaw`UPDATE "AppSystem" SET "settings" = (CASE WHEN jsonb_typeof("settings") = 'object' THEN "settings" ELSE '{}'::jsonb END) || '{"native":{"enabled":true}}'::jsonb, "updatedAt" = now() WHERE id = ${r.id} AND "tenantId" = ${t.id}`;
      else await tx.$executeRaw`UPDATE "AppSystem" SET "settings" = "settings" - 'native', "updatedAt" = (CASE WHEN active THEN now() ELSE "updatedAt" END) WHERE id = ${r.id} AND "tenantId" = ${t.id}`;
      await tx.auditLog.create({ data: { tenantId: t.id, actorType: "SYSTEM", action: AUDIT_ACTION, targetType: "AppSystem", targetId: r.id, before: { system: type, native: isOn(r.settings) }, after: { system: type, native: on, source: "scripts/native-switch.mts", ...note, ...(retry ? { retry } : {}) } } });
    }
  }
}
await prisma.$disconnect();
