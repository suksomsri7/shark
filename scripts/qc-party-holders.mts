// QC — ตัวนับผู้ถือ Party ของการลบตาม PDPA (PH-*) · `src/lib/modules/party/holders.ts`
//
// นับได้ 0 = `eraseMember` / CRM `eraseContact` ล้างชื่อ-เบอร์ของ Party ถาวร ⇒ ตารางที่ตกหล่น = เอกสารของตารางนั้นเสียชื่อ
//   S โครงสร้าง : อ่าน prisma/schema/*.prisma เอง — คอลัมน์ที่เก็บ Party.id ทุกตัวต้องลงทะเบียน (ผู้ถือ หรือ ยกเว้นพร้อมเหตุผล)
//   B รายตาราง  : สร้างแถวจริงใน tx ที่ย้อนทิ้ง → นับได้ 1 · แถวของร้านอื่น → 0 · ถอดตัวนับตัวนั้นออก → 0 และ S แดง (บั๊กจงใจรายตัว)
//   E ฉากเต็ม   : เรียกตัวลบจริงของสมาชิก/CRM
// ร้านชั่วคราว `qc-ph-<rand>` บนฐาน QC สร้างเองลบเอง · ไม่ต้องมี seed
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-party-holders.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;

const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, 700);
const chk = (id: string, n: string, ok: unknown, exp: string, act: unknown) => {
  cks.push({ id: `PH-${id}`, ok: !!ok });
  console.log(`  ${ok ? "✅" : "❌"} [PH-${id}] ${n}${ok ? "" : ` — exp ${exp} | act ${cut(act)}`}`);
};
const section = async (id: string, fn: () => Promise<void>) => {
  try { await fn(); } catch (e) { chk(`${id}.crash`, "หมวดนี้จบโดยไม่ล้ม", false, "จบ", e instanceof Error ? `${e.name}: ${e.message.slice(-500)}` : String(e)); }
};

const PT = (await import("@/lib/modules/party" as string)) as Any;
const H = (await import("@/lib/modules/party/holders" as string).catch(() => ({ PARTY_HOLDERS: {}, PARTY_NON_HOLDERS: {} }))) as Any;
const HOLDERS = H.PARTY_HOLDERS as Record<string, unknown>;
const EXEMPT = H.PARTY_NON_HOLDERS as Record<string, string>;
/** รายการยกเว้นที่ตกลงกันแล้ว — ย้ายตารางใดเข้ามาต้องแก้ที่นี่ด้วย (ไม่ให้ยกเว้นเงียบ ๆ) */
const AGREED_EXEMPT = ["CustomRecord.partyId", "DormAnnouncementRead.partyId", "Party.mergedIntoId", "PartyMergeCandidate.partyAId", "PartyMergeCandidate.partyBId", "ServiceMessageLog.partyId"];

// ── คอลัมน์ที่อ้าง Party จากไฟล์สคีมา ──
type Ref = { key: string; model: string; column: string; linkColumn: string | null };
function schemaRefs(): { refs: Ref[]; models: number } {
  const text = readdirSync("prisma/schema").filter((f) => f.endsWith(".prisma")).map((f) => readFileSync(join("prisma/schema", f), "utf8")).join("\n");
  const partyEnums = new Set([...text.matchAll(/^enum (\w+) \{([\s\S]*?)^\}/gm)].filter((m) => /^\s*PARTY\b/m.test(m[2]!)).map((m) => m[1]!));
  const out: Ref[] = [];
  const models = [...text.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)];
  for (const [, model, body] of models as unknown as [string, string, string][]) {
    for (const line of body.split("\n")) {
      const m = /^\s+(\w+)\s+(\w+)(\[\])?\??(.*)$/.exec(line);
      if (!m) continue;
      const [, name, type, , rest] = m as unknown as [string, string, string, string, string];
      const add = (column: string, linkColumn: string | null = null) => out.push({ key: `${model}.${column}`, model, column, linkColumn });
      // ชื่อคอลัมน์บอกเอง (partyId · customerPartyId · partyAId · partyIds …) หรือคำอธิบายบอกว่าเก็บ Party.id
      if (type === "String" && (/party\w*ids?$/i.test(name) || /\/\/.*\bParty\.id\b/.test(rest))) add(name);
      else if (type === "String" && model === "Party" && name === "mergedIntoId") add(name);
      else if (type === "Party") { const fk = /fields:\s*\[(\w+)\]/.exec(rest); if (fk) add(fk[1]!); } // FK จริงที่ใช้ชื่ออื่น
      else if (partyEnums.has(type)) add(name.replace(/Type$/, "Id"), name); // ชี้แบบ <x>Type = "PARTY" + <x>Id
    }
  }
  return { refs: [...new Map(out.map((r) => [r.key, r])).values()], models: models.length };
}
const { refs, models } = schemaRefs();
const known = (k: string) => k in HOLDERS || !!EXEMPT[k]?.trim();
const missing = () => refs.filter((r) => !known(r.key)).map((r) => r.key);

await section("S", async () => {
  chk("S.0", "อ่านสคีมาได้จริง (ตัวควบคุม: เจอ DormLease · PosSale.customerPartyId · KanbanCardLink.linkId)", models > 200 && ["DormLease.partyId", "PosSale.customerPartyId", "KanbanCardLink.linkId"].every((k) => refs.some((r) => r.key === k)), "เจอ", { models, refs: refs.map((r) => r.key) });
  chk("S.1", `ทุกคอลัมน์ที่เก็บ Party.id (${refs.length}) ลงทะเบียนแล้ว`, missing().length === 0, "ไม่ขาด", missing());
  const all = [...Object.keys(HOLDERS), ...Object.keys(EXEMPT)];
  chk("S.2", "ทะเบียนไม่มีรายการค้าง/ซ้ำสองฝั่ง", all.length > 0 && all.every((k) => refs.some((r) => r.key === k)) && new Set(all).size === all.length, "ตรงสคีมา", all.filter((k) => !refs.some((r) => r.key === k)));
  const ex = Object.keys(EXEMPT).sort();
  chk("S.3", "รายการยกเว้นตรงที่ตกลง และมีเหตุผลทุกตัว", JSON.stringify(ex) === JSON.stringify(AGREED_EXEMPT) && ex.every((k) => EXEMPT[k]!.length >= 20), cut(AGREED_EXEMPT), ex);
  const PV = (await import("@/lib/modules/member/privacy" as string)) as Any;
  const files: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(n)) files.push(p); } };
  walk("src");
  const copies = files.filter((f) => new RegExp(`["'\`]${PV.ERASED_NAME}["'\`]`).test(readFileSync(f, "utf8")));
  chk("S.4", "ชื่อของแถวที่ลบแล้ว: สมาชิกกับตัวนับใช้ค่าเดียวกัน และมีสำเนาเดียวใน src", !!PV.ERASED_NAME && PV.ERASED_NAME === PT.ERASED_MEMBER_NAME && copies.length === 1, "1 สำเนา", { member: PV.ERASED_NAME, party: PT.ERASED_MEMBER_NAME, copies });
});

// ── ตัวสร้างแถวขั้นต่ำจากแคตตาล็อกของฐาน (ไม่ต้องพิมพ์คอลัมน์บังคับของแต่ละตารางมือ) ──
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ph-${rand}`;
type Col = { t: string; c: string; typ: string; kind: string; elem: boolean };
const need = new Map<string, Col[]>();
const typeOf = new Map<string, string>();
for (const r of (await P.$queryRawUnsafe(`SELECT c.relname AS t, a.attname AS c, format_type(a.atttypid, NULL) AS typ, ty.typtype::text AS kind, (ty.typcategory = 'A') AS elem, (a.attnotnull AND NOT a.atthasdef AND a.attidentity = '') AS need
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid AND c.relkind = 'r' JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public' JOIN pg_type ty ON ty.oid = a.atttypid
   WHERE a.attnum > 0 AND NOT a.attisdropped`)) as (Col & { need: boolean })[]) {
  typeOf.set(`${r.t}.${r.c}`, r.typ);
  if (r.need) need.set(r.t, [...(need.get(r.t) ?? []), r]);
}
const fks = new Map<string, { t: string; c: string }>();
for (const r of (await P.$queryRawUnsafe(`SELECT c.relname AS t, a.attname AS c, p.relname AS pt, pa.attname AS pc FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid JOIN pg_class p ON p.oid = k.confrelid
    JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1] JOIN pg_attribute pa ON pa.attrelid = k.confrelid AND pa.attnum = k.confkey[1] WHERE k.contype = 'f' AND array_length(k.conkey, 1) = 1`)) as Any[]) fks.set(`${r.t}.${r.c}`, { t: r.pt, c: r.pc });
const enums = new Map<string, string>();
for (const r of (await P.$queryRawUnsafe(`SELECT format_type(t.oid, NULL) AS typ, (array_agg(e.enumlabel ORDER BY e.enumsortorder))[1] AS v FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid GROUP BY t.oid`)) as Any[]) enums.set(r.typ, r.v);
const SOON = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
/** ค่าที่ CHECK ของฐานบังคับ */
const FIXED: Record<string, Record<string, unknown>> = { BookingWaitlist: { dateStr: SOON, fromMin: 0, toMin: 60 }, DormBillRun: { periodKey: "2570-01" }, DormBill: { periodKey: "2570-01" } };
let seq = 0;
async function insert(db: Any, tenantId: string, table: string, values: Record<string, unknown> = {}): Promise<Any> {
  const row: Record<string, unknown> = { ...FIXED[table], ...values };
  for (const col of need.get(table) ?? []) {
    if (col.c in row) continue;
    const fk = fks.get(`${table}.${col.c}`);
    if (col.c === "tenantId") row[col.c] = tenantId;
    else if (fk && fk.t !== table) row[col.c] = (await insert(db, tenantId, fk.t))[fk.c];
    else if (col.elem) row[col.c] = "{}";
    else if (col.kind === "e") row[col.c] = enums.get(col.typ);
    else if (/^json/.test(col.typ)) row[col.c] = "{}";
    else if (/^(timestamp|date)/.test(col.typ)) row[col.c] = SOON;
    else if (col.typ === "boolean") row[col.c] = "false";
    else if (/int|numeric|double|real/.test(col.typ)) row[col.c] = 1;
    else row[col.c] = `${TAG}-${++seq}`;
  }
  const keys = Object.keys(row);
  const sql = `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((k, i) => `$${i + 1}::text::${typeOf.get(`${table}.${k}`)}`).join(", ")}) RETURNING *`;
  return ((await db.$queryRawUnsafe(sql, ...keys.map((k) => (row[k] === null ? null : String(row[k]))))) as Any[])[0];
}
class Undo extends Error {}

let T = "";
let T2 = "";
let userId = "";
try {
  const { createSystem } = (await import("@/lib/modules/system/service")) as Any;
  const PV = (await import("@/lib/modules/member/privacy" as string)) as Any;
  const PR = (await import("@/lib/modules/member/profile" as string)) as Any;
  const CP = (await import("@/lib/modules/crm/privacy" as string)) as Any;
  T = (await P.tenant.create({ data: { name: `QC ผู้ถือ ${rand}`, slug: TAG } })).id;
  T2 = (await P.tenant.create({ data: { name: `QC ผู้ถือ ข ${rand}`, slug: `${TAG}-b` } })).id;
  userId = (await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: `คน ${rand}` } })).id;
  await P.membership.create({ data: { userId, tenantId: T, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });

  // ═══ B รายตาราง ═══
  for (const r of refs.filter((x) => !AGREED_EXEMPT.includes(x.key))) {
    await section(`B.${r.key}`, async () => {
      const seen: Record<string, number> = {};
      let structRed = true;
      await P.$transaction(async (tx: Any) => {
        const pid = `${TAG}-p${++seq}`;
        const vals = { [r.column]: pid, ...(r.linkColumn ? { [r.linkColumn]: "PARTY" } : {}) };
        const count = () => PT.countPartyHolders(T, pid, {}, tx) as Promise<number>;
        seen.empty = await count();
        await insert(tx, T2, r.model, vals);
        seen.otherShop = await count();
        await insert(tx, T, r.model, vals);
        seen.own = await count();
        if (r.key in HOLDERS) {
          const fn = HOLDERS[r.key];
          delete HOLDERS[r.key];
          try { seen.removed = await count(); structRed = missing().includes(r.key); } finally { HOLDERS[r.key] = fn; }
        }
        throw new Undo();
      }, { timeout: 60_000, maxWait: 20_000 }).catch((e: unknown) => { if (!(e instanceof Undo)) throw e; });
      chk(`B.${r.key}`, "ร้านอื่นไม่นับ · ร้านนี้นับได้ · ถอดตัวนับแล้วจับได้ทั้งสองทาง", seen.empty === 0 && seen.otherShop === 0 && seen.own === 1 && seen.removed === 0 && structRed, "0/0/1/0 + S แดง", { ...seen, structRed });
    });
  }

  // ═══ E ฉากเต็ม ═══
  const SYS = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const SYS2 = (await createSystem(T, "MEMBER", `สมาชิกสอง ${rand}`)).id as string;
  const CRM = (await createSystem(T, "CRM", `CRM ${rand}`)).id as string;
  const ctx = { tenantId: T, systemId: SYS, actorUserId: userId };
  const owner = { userId, role: "OWNER", unitAccess: ["*"], permissions: {} };
  const mkParty = async () => { const n = ++seq; const phone = `08${String(10_000_000 + n * 7919)}`; return (await P.party.create({ data: { tenantId: T, name: `สมหมาย ${rand} ${n}`, phone, phoneNorm: phone, email: `p${n}.${rand}@qc.invalid`, taxId: "1234567890123", address: `บ้านเลขที่ ${n}` } })) as Any; };
  const mkMember = async (p: Any, extra: Any = {}) => (await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, memberCode: `PH${rand}${++seq}`, name: p.name, partyId: p.id, ...extra } })).id as string;
  const mkContact = async (p: Any) => (await P.crmContact.create({ data: { tenantId: T, systemId: CRM, name: p.name, firstName: p.name, phone: p.phone, partyId: p.id } })).id as string;
  const now = async (p: Any) => (await P.party.findUnique({ where: { id: p.id } })) as Any;
  const kept = (a: Any, b: Any) => ["name", "phone", "phoneNorm", "email", "taxId", "address"].every((k) => a[k] === b[k]);
  const eraseM = (id: string, c: Any = ctx) => PV.eraseMember(c, id);
  const gone = async (id: string) => { const c = await P.customer.findUnique({ where: { id } }); return c.name === PV.ERASED_NAME && c.status === "CLOSED" && c.phone === null; };
  const eraseC = (contactId: string) => CP.eraseContact({ tenantId: T, systemId: CRM, actorUserId: userId }, owner, { contactId, confirm: true, reason: "ลูกค้าขอลบข้อมูลส่วนตัว" }, { del: async () => undefined });
  const contactGone = async (id: string) => { const c = await P.crmContact.findUnique({ where: { id } }); return c.name === CP.CRM_ERASED_NAME && c.phone === null; };

  await section("E1", async () => {
    const p = await mkParty(); const m = await mkMember(p);
    const r = await eraseM(m); const a = await now(p);
    chk("E1", "ตัวควบคุม: สมาชิกที่ไม่มีใครอื่นถือ → Party ถูกล้างตามเดิม", r.erased && (await gone(m)) && a.name === PV.ERASED_NAME && a.phone === null && a.email === null, "ล้าง", { r, a });
  });
  await section("E2", async () => {
    const p = await mkParty(); const m = await mkMember(p);
    await insert(P, T, "DormLease", { partyId: p.id, status: "ACTIVE" });
    const r = await eraseM(m); const a = await now(p);
    chk("E2", "สมาชิกที่เป็นผู้เช่าหอ → ลบสมาชิกแล้ว Party ยังมีชื่อ/เบอร์ครบ · แถวสมาชิกเองถูกล้าง", r.erased && (await gone(m)) && kept(p, a), "Party อยู่", { r, a });
  });
  await section("E3", async () => {
    const p = await mkParty(); const m = await mkMember(p);
    await insert(P, T, "HotelGuestRecord", { partyId: p.id });
    const r = await eraseM(m); const a = await now(p);
    chk("E3", "สมาชิกที่เคยเข้าพักโรงแรม → Party ยังอยู่", r.erased && (await gone(m)) && kept(p, a), "Party อยู่", { r, a });
  });
  await section("E4", async () => {
    const p = await mkParty(); const m = await mkMember(p);
    const other = await mkMember(p, { memberSystemId: SYS2 });
    await PR.setStatus({ ...ctx, systemId: SYS2 }, owner, other, "CLOSED");
    const r = await eraseM(m); const a = await now(p); const o1 = await P.customer.findUnique({ where: { id: other } });
    chk("E4", "อีกระบบสมาชิกของคนเดียวกันแค่ปิดบัญชี (เปิดกลับได้) → ไม่ล้าง Party", r.erased && o1.status === "CLOSED" && o1.name === p.name && kept(p, a), "Party อยู่", { r, a, o: o1.status });
    const r2 = await eraseM(other, { ...ctx, systemId: SYS2 }); const b = await now(p);
    chk("E5", "ลบรายสุดท้ายแล้ว (อีกแถวลบข้อมูลไปก่อน) → Party ถูกล้าง = การลบจบได้จริง", r2.erased && b.name === PV.ERASED_NAME && b.phone === null, "ล้าง", { r2, b });
  });
  await section("E6", async () => {
    const p = await mkParty(); const m = await mkMember(p);
    await mkMember(p, { memberSystemId: SYS2, name: null, status: "CLOSED" });
    const r = await eraseM(m); const a = await now(p);
    chk("E6", "แถวที่ปิดไว้และไม่มีชื่อ (name = null) ยังนับเป็นผู้ถือ", r.erased && kept(p, a), "Party อยู่", { r, a });
  });
  await section("E7", async () => {
    const p = await mkParty(); const m = await mkMember(p);
    await mkMember(p, { status: "MERGED", mergedIntoId: m });
    const r = await eraseM(m); const a = await now(p);
    chk("E7", "รหัสเก่าที่ถูกรวมยังมีชื่ออยู่ → ยังนับเป็นผู้ถือ (พฤติกรรมเดิม) และการลบไม่ค้าง", r.erased && (await gone(m)) && kept(p, a), "Party อยู่", { r, a });
  });
  await section("E8", async () => {
    const p = await mkParty(); const k = await mkContact(p);
    const r = await eraseC(k); const a = await now(p);
    chk("E8", "ตัวควบคุม: ผู้ติดต่อ CRM ที่ไม่มีใครอื่นถือ → Party ถูกล้างทุกช่องตามเดิม", r.erased && (await contactGone(k)) && a.name === CP.CRM_ERASED_NAME && [a.phone, a.phoneNorm, a.email, a.taxId, a.address].every((v) => v === null), "ล้าง", { r, a });
  });
  for (const [id, table, label] of [["E9", "PosOrder", "มีออเดอร์ POS"], ["E10", "PosCreditAccount", "เป็นลูกหนี้ POS"], ["E11", "DormLease", "เป็นผู้เช่าหอ"]] as const) {
    await section(id, async () => {
      const p = await mkParty(); const k = await mkContact(p);
      await insert(P, T, table, { partyId: p.id });
      const r = await eraseC(k); const a = await now(p);
      chk(id, `ผู้ติดต่อ CRM ที่${label} → ลบแล้ว Party ยังครบทุกช่อง`, r.erased && (await contactGone(k)) && kept(p, a), "Party อยู่", { r, a });
    });
  }
} catch (e) {
  chk("FATAL", "จบโดยไม่ล้ม", false, "จบ", e instanceof Error ? `${e.name}: ${e.message.slice(-600)}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 800));
  const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string).filter((t) => /^[A-Za-z_]+$/.test(t));
  const left: string[] = [];
  for (const id of [T, T2].filter((x) => /^[a-z0-9]+$/i.test(x))) {
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" = '${id}')`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let rest = await dirty();
    for (let pass = 0; pass < 8 && rest.length > 0; pass += 1) {
      for (const t of rest) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      rest = await dirty();
    }
    left.push(...rest);
    await del(() => P.tenant.delete({ where: { id } }));
  }
  if (userId) await del(() => P.user.delete({ where: { id: userId } }));
  const rest = (await P.tenant.count({ where: { slug: { startsWith: TAG } } })) + (await P.user.count({ where: { email: { startsWith: TAG } } }));
  chk("CLEAN", "เก็บกวาดครบ", left.length === 0 && rest === 0, "0", { left, rest });
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ผู้ถือ Party =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
