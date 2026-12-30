// lekha-ai-shop.mts — เปิด/พัก/ปิด Lekha AI ต่อร้าน (ใบ W01) · เครื่องมือของทีมแพลตฟอร์มเท่านั้น · ผู้เขียนเดียวของตาราง LekhaAiShop
//
// ค่าเริ่มต้นทุกร้าน = ปิด (ไม่มีแถว) · เปิด = แพลตฟอร์มอนุญาต + ร้านตกลงเปิด + ไม่ถูกพัก · มีผลในคำขอถัดไปของร้าน
//
// คำสั่ง:
//   list [ร้าน]                       ร้านที่มีแถวทั้งหมด หรือร้านเดียว (อ่านอย่างเดียว)
//   set <tenantId|slug> <ค่า> [--dry-run] [--by <ใครสั่ง>] [--reason <เหตุผล>] [--terms <รุ่นข้อความ>]
//     allow   แพลตฟอร์มอนุญาต (ร้านยังไม่เปิด)
//     open    ร้านตกลงเปิดใช้ — ต้องอนุญาตก่อน · ต้องมี --terms (รุ่นข้อความที่ร้านตกลง)
//     on      allow + open ในครั้งเดียว (ต้องมี --terms)
//     pause   พักชั่วคราว (ค่าอื่นคงอยู่) · resume = เลิกพัก
//     off     ปิด: ล้างทั้งอนุญาตและเปิด (การพักคงอยู่จนกว่าจะ resume)
//   pause-all [--dry-run] …           พักทุกร้านที่เปิดอยู่ (เหตุฉุกเฉิน) · ไม่มีคำสั่งเปิดทุกร้าน
//     ใต้ล็อกแถว + AuditLog `platform.lekha_ai.set` ในธุรกรรมเดียวกัน · ค่าเดิมอยู่แล้ว = ไม่เขียน
//     production: --by --reason บังคับเมื่อเขียนจริง · ไม่ใส่ --dry-run ต้องมี dry-run คำสั่งเดียวกันภายใน 24 ชม.
//
// ฐานเป้าหมาย: DATABASE_URL ที่ส่งมาเองเท่านั้น (ไม่โหลดไฟล์ env) · ด่าน host = scripts/lib/pos-prod-writer-guard.mts
//   QC   : bash scripts/iso.sh node --env-file=.env.qc --import tsx scripts/lekha-ai-shop.mts list
//   PROD : (⛔ เจ้าของสั่งก่อน) แบบเดียวกับหัวไฟล์ scripts/native-switch.mts
// exit: 0 = สำเร็จ · 2 = ใช้ผิด/ไม่พบร้าน · 3 = ขั้นตอนยังไม่ครบ (open ก่อน allow · pause ร้านที่ไม่มีแถว · ร้านไม่ใช้งาน) · 4 = ด่าน host/dry-run ปฏิเสธ
import { WRITER_HOST_ALLOWLIST, decideWriterTarget, dryRunMarkerPath, hasRecentDryRun, writeDryRunMarker } from "./lib/pos-prod-writer-guard.mjs";
import type { Prisma } from "@prisma/client";

const AUDIT_ACTION = "platform.lekha_ai.set";
const VALUES = ["allow", "open", "on", "pause", "resume", "off"] as const;
type Value = (typeof VALUES)[number];
const USAGE = `ใช้: lekha-ai-shop.mts list [ร้าน] | set <tenantId|slug> ${VALUES.join("|")} [--dry-run] [--by …] [--reason …] [--terms …] | pause-all [--dry-run] [--by …] [--reason …]`;
class Stop extends Error {
  constructor(readonly code: 2 | 3 | 4, msg: string) { super(msg); }
}
const die = (code: 2 | 3 | 4, msg: string): never => { console.error(`🔴 lekha-ai-shop: ${msg}`); process.exit(code); };

const words: string[] = [];
const note: { by?: string; reason?: string; terms?: string } = {};
let dryRun = false;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]!;
  const m = /^--(by|reason|terms)(?:=([\s\S]*))?$/.exec(a);
  if (m) {
    const v = (m[2] ?? argv[++i] ?? "").trim();
    if (!v || v.startsWith("--") || v.length > 200) die(2, `--${m[1]} ต้องมีข้อความ ไม่เกิน 200 ตัวอักษร`);
    note[m[1] as "by"] = v;
  } else if (a === "--dry-run") dryRun = true;
  else if (a.startsWith("-")) die(2, `ไม่รู้จักธง ${a} · ${USAGE}`);
  else words.push(a);
}
const [cmd, shop, valueArg, ...rest] = words;
const value = valueArg as Value;
const okArgs =
  cmd === "list" ? words.length <= 2 && !dryRun && !Object.keys(note).length
  : cmd === "set" ? !!shop && VALUES.includes(value) && !rest.length
  : cmd === "pause-all" ? words.length === 1 && !note.terms
  : false;
if (!okArgs) die(2, USAGE);
if ((value === "open" || value === "on") && !note.terms) die(2, `${value} ต้องมี --terms <รุ่นข้อความที่ร้านตกลง>`);
if (note.terms && value !== "open" && value !== "on") die(2, "--terms ใช้กับ open/on เท่านั้น");

const wargs = { dryRun: dryRun || cmd === "list", verify: false, all: !shop, tenants: shop ? [shop] : [], unknown: [], emptyTenant: false };
const target = decideWriterTarget(process.env, wargs, [...WRITER_HOST_ALLOWLIST, { mark: "ep-jolly-haze", role: "qc4", note: "Neon wo-native-qc — ฐานข้อสอบของโครงการ native" }]);
if (!target.ok) die(target.exit, `${target.code} — ${target.reason}`);
const { role, label, prodLike } = target as Extract<typeof target, { ok: true }>;
console.log(`[target] role=${role === "qc4" ? "qc" : role} · host=${label}${cmd === "list" ? " · อ่านอย่างเดียว" : dryRun ? " · DRY-RUN (ไม่เขียน)" : " · เขียนจริง"}`);
const marker = dryRunMarkerPath(`lekha-ai-shop-${cmd}-${value ?? "x"}-${note.terms ?? ""}`.replace(/[^\w.-]/g, "_"), label, wargs);
if (cmd !== "list" && prodLike && !dryRun) {
  if (!note.by || !note.reason) die(2, "เขียนจริงบน production ต้องใส่ --by <ใครสั่ง> และ --reason <เหตุผล> (ลง AuditLog)");
  if (!hasRecentDryRun(marker)) die(4, "ต้องรันคำสั่งเดียวกันแบบ --dry-run ก่อน (ภายใน 24 ชม.)");
}

const { prisma } = await import("@/lib/core/db");
type Row = { tenantId: string; allowedAt: Date | null; allowedBy: string | null; openedAt: Date | null; openedBy: string | null; termsVersion: string | null; pausedAt: Date | null; pausedBy: string | null; pauseReason: string | null };
type State = Omit<Row, "tenantId">;
const EMPTY: State = { allowedAt: null, allowedBy: null, openedAt: null, openedBy: null, termsVersion: null, pausedAt: null, pausedBy: null, pauseReason: null };
const word = (s: State | null) => (!s?.allowedAt ? "ปิด (ไม่ได้รับอนุญาต)" : s.pausedAt ? "พักอยู่" : s.openedAt ? "เปิด" : "อนุญาตแล้ว ร้านยังไม่เปิด");
const day = (d: Date | null) => (d ? new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16).replace("T", " ") : "-");
const line = (name: string, s: State | null) => `  ${word(s)} · ${name} · อนุญาต ${day(s?.allowedAt ?? null)} โดย ${s?.allowedBy ?? "-"} · เปิด ${day(s?.openedAt ?? null)} โดย ${s?.openedBy ?? "-"} ข้อความรุ่น ${s?.termsVersion ?? "-"}${s?.pausedAt ? ` · พัก ${day(s.pausedAt)} โดย ${s.pausedBy ?? "-"} (${s.pauseReason ?? "-"})` : ""}`;

async function findShop(ref: string) {
  const rows = await prisma.tenant.findMany({ where: { OR: [{ id: ref }, { slug: ref }] }, select: { id: true, slug: true, name: true, status: true } });
  if (rows.length !== 1) throw new Stop(2, rows.length ? `"${ref}" ตรงกับหลายร้าน — ใช้ค่าอีกตัวของร้านที่ต้องการ` : `ไม่พบร้าน "${ref}"`);
  console.log(`ร้าน ${rows[0]!.name} · ${rows[0]!.slug} · ${rows[0]!.id} · ${rows[0]!.status}`);
  return rows[0]!;
}
const lockRow = async (tx: Prisma.TransactionClient, tenantId: string): Promise<State | null> => {
  // ยังไม่มีแถว = ไม่มีอะไรให้ล็อก ⇒ ล็อกด้วยชื่อร้านก่อน แล้วค่อยล็อกแถว
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`lekha-ai-shop:${tenantId}`}, 0))`;
  const [r] = await tx.$queryRaw<Row[]>`SELECT * FROM "LekhaAiShop" WHERE "tenantId" = ${tenantId} FOR UPDATE`;
  return r ? (Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k as keyof State]])) as State) : null;
};
const by = note.by ?? "qc";

/** สถานะใหม่ตามคำสั่ง (null = ค่าเดิมอยู่แล้ว) */
function next(cur: State | null, v: Value, now: Date): State | null {
  const s: State = { ...(cur ?? EMPTY) };
  if (v === "allow" || v === "on") if (!s.allowedAt) Object.assign(s, { allowedAt: now, allowedBy: by });
  if (v === "open" || v === "on") {
    if (!s.allowedAt) throw new Stop(3, "แพลตฟอร์มยังไม่อนุญาตร้านนี้ — ใช้ allow ก่อน");
    if (!s.openedAt || s.termsVersion !== note.terms) Object.assign(s, { openedAt: now, openedBy: by, termsVersion: note.terms });
  }
  if (v === "pause") {
    if (!s.allowedAt) throw new Stop(3, "ร้านนี้ปิดอยู่แล้ว ไม่มีอะไรให้พัก");
    if (!s.pausedAt) Object.assign(s, { pausedAt: now, pausedBy: by, pauseReason: note.reason ?? null });
  }
  if (v === "resume") Object.assign(s, { pausedAt: null, pausedBy: null, pauseReason: null });
  // ปิดไม่ล้างการพัก: ไม่งั้น พัก → ปิด → เปิดใหม่ จะพ้นการพักโดยไม่มีใครสั่ง resume
  if (v === "off") Object.assign(s, EMPTY, { pausedAt: s.pausedAt, pausedBy: s.pausedBy, pauseReason: s.pauseReason });
  return JSON.stringify(s) === JSON.stringify(cur ?? EMPTY) ? null : s;
}

async function save(tx: Prisma.TransactionClient, tenantId: string, before: State | null, s: State, v: string) {
  await tx.$executeRaw`
    INSERT INTO "LekhaAiShop" ("tenantId","allowedAt","allowedBy","openedAt","openedBy","termsVersion","pausedAt","pausedBy","pauseReason","updatedAt")
    VALUES (${tenantId},${s.allowedAt},${s.allowedBy},${s.openedAt},${s.openedBy},${s.termsVersion},${s.pausedAt},${s.pausedBy},${s.pauseReason},now())
    ON CONFLICT ("tenantId") DO UPDATE SET "allowedAt"=EXCLUDED."allowedAt","allowedBy"=EXCLUDED."allowedBy","openedAt"=EXCLUDED."openedAt","openedBy"=EXCLUDED."openedBy",
      "termsVersion"=EXCLUDED."termsVersion","pausedAt"=EXCLUDED."pausedAt","pausedBy"=EXCLUDED."pausedBy","pauseReason"=EXCLUDED."pauseReason","updatedAt"=now()`;
  const j = (x: State | null) => JSON.parse(JSON.stringify(x ?? EMPTY)) as Prisma.InputJsonObject;
  await tx.auditLog.create({ data: { tenantId, actorType: "SYSTEM", action: AUDIT_ACTION, targetType: "LekhaAiShop", targetId: tenantId, before: j(before), after: { ...j(s), command: v, source: "scripts/lekha-ai-shop.mts", ...note } } });
}

try {
  if (cmd === "list") {
    const t = shop ? await findShop(shop) : null;
    const rows = t ? await prisma.$queryRaw<Row[]>`SELECT * FROM "LekhaAiShop" WHERE "tenantId" = ${t.id}` : await prisma.$queryRaw<Row[]>`SELECT * FROM "LekhaAiShop" ORDER BY "createdAt"`;
    const names = new Map((await prisma.tenant.findMany({ where: { id: { in: rows.map((r) => r.tenantId) } }, select: { id: true, slug: true, name: true, status: true } })).map((x) => [x.id, `${x.name} · ${x.slug} · ${x.status}`]));
    if (t && !rows.length) console.log(line(t.name, null));
    for (const r of rows) console.log(line(`${names.get(r.tenantId) ?? "(ไม่พบร้าน)"} · ${r.tenantId}`, r));
    console.log(`รวมเปิดอยู่ ${rows.filter((r) => word(r) === "เปิด").length} ร้าน`);
  } else if (cmd === "set") {
    const t = await findShop(shop!);
    if (t.status !== "ACTIVE" && ["allow", "open", "on", "resume"].includes(value)) throw new Stop(3, `ร้านสถานะ ${t.status} — เปิดไม่ได้`);
    await prisma.$transaction(async (tx) => {
      const cur = await lockRow(tx, t.id);
      const s = next(cur, value, new Date());
      console.log(`ก่อน\n${line(t.name, cur)}`);
      if (!s) return console.log("ไม่มีอะไรต้องเปลี่ยน (ค่าเดิมอยู่แล้ว)");
      if (!dryRun) await save(tx, t.id, cur, s, value);
      console.log(`${dryRun ? "หลัง (จะเป็น · ยังไม่เขียน)" : "หลัง"}\n${line(t.name, dryRun ? s : await lockRow(tx, t.id))}`);
    });
    if (dryRun) writeDryRunMarker(marker, { shop: t.id, value });
  } else {
    const open = await prisma.$queryRaw<{ tenantId: string }[]>`SELECT "tenantId" FROM "LekhaAiShop" WHERE "allowedAt" IS NOT NULL AND "pausedAt" IS NULL ORDER BY "tenantId"`;
    let n = 0;
    for (const { tenantId } of open) await prisma.$transaction(async (tx) => {
      const cur = await lockRow(tx, tenantId);
      if (!cur?.allowedAt || cur.pausedAt) return; // ถูกเปลี่ยนระหว่างรอล็อก
      const s = next(cur, "pause", new Date());
      if (s && !dryRun) await save(tx, tenantId, cur, s, "pause-all");
      n++;
    });
    console.log(`${dryRun ? "จะพัก" : "พักแล้ว"} ${n} ร้าน`);
    if (dryRun) writeDryRunMarker(marker, { n });
  }
} catch (e) {
  await prisma.$disconnect();
  if (e instanceof Stop) die(e.code, `${e.message} — ไม่ได้เขียนอะไร`);
  throw e;
}
await prisma.$disconnect();
