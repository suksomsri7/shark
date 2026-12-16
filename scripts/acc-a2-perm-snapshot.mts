// acc-a2-perm-snapshot.mts — audit 1214 A2 ข้อ 1 (แยก ดู/จัดการ ผู้ติดต่อ+สินค้า): ภาพสิทธิ์ที่ได้จริง "ก่อน/หลัง" ของทุกผู้ถือสิทธิ์ในฐาน QC
//
// ใช้: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC> pnpm exec tsx scripts/acc-a2-perm-snapshot.mts before|after <out.json>
//   before = โค้ดเดิม + ข้อมูลก่อน migration 20270119100000 · ประเมิน "ข้อกำหนดเดิม" ของทุกทางเข้า
//   after  = โค้ดใหม่ + ข้อมูลหลัง migration · ประเมิน "ข้อกำหนดใหม่"
//   เทียบ: pnpm exec tsx scripts/acc-a2-perm-snapshot.mts compare <before.json> <after.json>
// ผู้ถือสิทธิ์ = Membership · StaffInvite · ApiKey (ทุกร้านในฐาน) + บทบาทบัญชีของร้าน (AccountSettings.accountRoles → คีย์ที่บทบาทเขียน)
// ทางเข้า (surface) = หน้า/action/REST(=เครื่องมือ AI) ของผู้ติดต่อ+สินค้า · ค่า = รายการ "ข้อใดข้อหนึ่ง" ของคีย์
import { readFileSync, writeFileSync } from "node:fs";

const { SURFACES } = (await import("./acc-a2-surfaces.mts" as string)) as { SURFACES: Record<string, [readonly string[], readonly string[]]> };

const mode = process.argv[2];
if (mode === "compare") {
  const a = JSON.parse(readFileSync(process.argv[3]!, "utf8")) as Record<string, Record<string, boolean>>;
  const b = JSON.parse(readFileSync(process.argv[4]!, "utf8")) as Record<string, Record<string, boolean>>;
  const lost: string[] = [];
  const missing: string[] = [];
  const gained: Record<string, number> = {};
  const gainedWho: Record<string, string[]> = {};
  let holders = 0;
  for (const [h, sa] of Object.entries(a)) {
    const sb = b[h];
    if (!sb) {
      missing.push(h); // ร้านฟิกซ์เจอร์ของชุดทดสอบที่ถูกลบระหว่างสองภาพ — ไม่นับเป็นสิทธิ์หาย
      continue;
    }
    holders++;
    for (const [s, v] of Object.entries(sa)) {
      if (v && !sb[s]) lost.push(`${h} · ${s}`);
      if (!v && sb[s]) {
        gained[s] = (gained[s] ?? 0) + 1;
        (gainedWho[s] ??= []).push(h);
      }
    }
  }
  console.log(JSON.stringify({ holders, surfaces: Object.keys(SURFACES).length, lost: lost.length, lostRows: lost, missingHolders: missing.length, gained, gainedWho }, null, 2));
  process.exit(lost.length === 0 ? 0 : 1);
}
if (mode !== "before" && mode !== "after") {
  console.error("ใช้: acc-a2-perm-snapshot.mts before|after <out.json> · compare <a> <b>");
  process.exit(2);
}
const out = process.argv[3]!;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
const { prisma } = await import("@/lib/core/db");
const { accountCanMember } = await import("@/lib/modules/account/access");
const PM = await import("@/lib/modules/account/permissions-matrix");
type Ctx = Parameters<typeof accountCanMember>[0];
const pick = mode === "before" ? 0 : 1;
const evalCtx = (ctx: Ctx) => Object.fromEntries(Object.entries(SURFACES).map(([s, r]) => [s, r[pick].some((k) => accountCanMember(ctx, k))]));
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const res: Record<string, Record<string, boolean>> = {};

for (const m of await prisma.membership.findMany({ select: { id: true, role: true, unitAccess: true, permissions: true } })) {
  res[`membership:${m.id}`] = evalCtx({ role: m.role, unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [], permissions: obj(m.permissions) });
}
for (const i of await prisma.staffInvite.findMany({ select: { id: true, role: true, unitAccess: true, permissions: true } })) {
  res[`invite:${i.id}`] = evalCtx({ role: i.role as Ctx["role"], unitAccess: Array.isArray(i.unitAccess) ? (i.unitAccess as string[]) : [], permissions: obj(i.permissions) });
}
for (const k of await prisma.apiKey.findMany({ select: { id: true, scopesJson: true } })) {
  const scopes = Array.isArray(k.scopesJson) ? (k.scopesJson as string[]) : [];
  res[`apikey:${k.id}`] = evalCtx({ role: "STAFF", unitAccess: [], permissions: Object.fromEntries(scopes.map((s) => [s, true])) });
}
for (const s of await prisma.accountSettings.findMany({ select: { id: true, accountRoles: true } })) {
  for (const r of PM.parseRoles(s.accountRoles)) {
    const keys = PM.cellsToPermissionKeys(r.cells);
    res[`role:${s.id}:${r.key}`] = evalCtx({ role: "STAFF", unitAccess: ["*"], permissions: Object.fromEntries(keys.map((k) => [k, true])) });
  }
}
writeFileSync(out, JSON.stringify(res, null, 1));
console.log(`snapshot ${mode}: ${Object.keys(res).length} ผู้ถือสิทธิ์ × ${Object.keys(SURFACES).length} ทางเข้า → ${out}`);
await prisma.$disconnect();
