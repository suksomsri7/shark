// QC — เครื่องมือ AI ที่เขียนมือไม่คืนรหัสที่ถือแล้วใช้แทนเงิน/รับของได้ (ไม่ต่อฐาน · ฐานปลอมในหน่วยความจำ)
//   RW = reward_list_redemptions ไม่คืนโค้ดรับของ · CP = โค้ดคูปองเฉพาะคนปิดบัง + ค้นบางส่วนไม่ได้ · RN = resultNote ของ reward_redeem ไม่มีทางถึงโมเดล
// รัน: pnpm exec tsx scripts/qc-ai-secret-codes-unit.mts
import { readFileSync, readdirSync } from "node:fs";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let n = 0;
const fails: string[] = [];
const chk = (id: string, name: string, ok: boolean, act: unknown = "") => {
  n++;
  if (!ok) fails.push(id);
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — ${String(typeof act === "string" ? act : JSON.stringify(act)).slice(0, 500)}`}`);
};

const PICKUP = "ACDEF7";
const PERSONAL = "SAVE-K7X2QP";
const PUBLIC = "SAVE10";
const at = new Date("2026-12-01T03:00:00Z");
const cp = (id: string, code: string, name: string, perMemberCode: boolean) => ({
  id, tenantId: "t1", systemId: "sCOUPON", code, name, perMemberCode, type: "PERCENT", percent: 10, valueSatang: null, maxDiscountSatang: null, minSpendSatang: null,
  usageLimit: 1, usedCount: 0, perMemberLimit: null, active: true, startAt: null, endAt: null, applicableUnitIds: [], saveToWallet: true, stackWithVoucher: false, createdAt: at,
});
const coupons = [cp("c1", PUBLIC, "ลดทั้งร้าน", false), cp("c2", PERSONAL, "ลดเฉพาะคุณ", true)];
/** where ทั้งก้อนเป็นข้อความ (tenantDb ห่อด้วย AND) — ฐานปลอมต้องรู้แค่ชนิดระบบ/id/code */
const text = (a: Any) => JSON.stringify(a?.where ?? {});
const tables: Record<string, Record<string, (a: Any) => Any>> = {
  appSystem: {
    findFirst: (a) => ({ id: `s${/"type":"(\w+)"/.exec(text(a))?.[1]}` }),
    findMany: (a) => [{ id: `s${/"type":"(\w+)"/.exec(text(a))?.[1]}`, name: "ระบบ" }],
  },
  rewardRedemption: { findMany: () => [{ id: "r1", code: PICKUP, qrCode: "qr-secret-token", status: "PENDING", pointsCost: 50, createdAt: at, customerId: "u1", reward: { name: "แก้วน้ำ" } }] },
  customer: { findMany: () => [{ id: "u1", name: "คุณเอ", memberCode: "M001" }] },
  coupon: {
    findMany: () => coupons,
    findFirst: (a) => coupons.find((c) => text(a).includes(`"${c.id}"`) || text(a).includes(`"${c.code}"`)) ?? null,
  },
};
const fake: Any = new Proxy({}, {
  get: (_t, k: string) => {
    if (k === "then") return undefined;
    if (k === "$extends") return () => fake;
    return new Proxy({}, { get: (_x, op: string) => async (a: Any) => {
      const f = tables[k]?.[op];
      if (!f) throw new Error(`ฐานปลอมไม่รู้จัก ${k}.${op}`);
      return f(a);
    } });
  },
});
(globalThis as Any).prisma = fake; // core/db.ts ใช้ตัวนี้แทนการสร้าง client จริง

const { runTool, toolRegistry } = await import("@/lib/ai/tools");
const { aiMemberActor, aiApiKeyActor } = await import("@/lib/ai/actor");
const { personSurfaceVerdict } = await import("@/lib/mcp/tools");
const { SKILLS } = await import("@/lib/ai/skills");
const owner = aiMemberActor("t1", "owner", { role: "OWNER", unitAccess: ["*"], permissions: {} });
const run = (name: string, args: unknown, actor: Any = owner) => runTool({ tenantId: "t1", actor } as Any, name, args);
const desc = (name: string) => toolRegistry().find((t) => t.def.name === name)?.def.description ?? "";

// ── RW ──
const rw = await run("reward_list_redemptions", {});
chk("RW1", "ประวัติการแลกยังคืนรางวัล/ลูกค้า/แต้ม/สถานะ", rw.includes("แก้วน้ำ") && rw.includes("คุณเอ") && rw.includes("รอรับของ") && rw.includes("50"), rw);
chk("RW2", "ไม่มีโค้ดรับของ/qr ในคำตอบ", !rw.includes(PICKUP) && !rw.includes("qr-secret") && !rw.includes("โค้ด"), rw);
const keyRw = await run("reward_list_redemptions", {}, aiApiKeyActor({ tenantId: "t1", keyId: "k", scopes: [], systemId: null } as Any));
chk("RW3", "คีย์ API ไม่ได้โค้ดเช่นกัน", !keyRw.includes(PICKUP), keyRw);
const allOn = new Proxy({}, { get: () => "DRAFT" }) as Any;
const v = personSurfaceVerdict("reward_list_redemptions", { tenantId: "t1", actor: owner, access: allOn, openedSystemTypes: [...new Set(SKILLS.flatMap((s) => s.systems ?? []))] as string[], propose: false, grantSkills: null });
chk("RW4", "ทาง OAuth (AI ภายนอกในนามคน) เห็นเครื่องมือนี้จริง ⇒ การตัดโค้ดที่ตัวเครื่องมือจำเป็น", v.ok, v);

// ── CP ──
const all = await run("coupon_list", { includePersonal: true });
chk("CP1", "โค้ดทั่วไปเต็มเหมือนเดิม", all.includes(`"${PUBLIC}"`), all);
chk("CP2", "โค้ดเฉพาะคนปิดบัง + ยังมี couponId ให้ทำงานต่อ", !all.includes(PERSONAL) && all.includes('"SA***"') && all.includes('"c2"'), all);
const hits = async (q: string) => (JSON.parse(await run("coupon_list", { includePersonal: true, q })).คูปอง as { couponId: string }[]).map((c) => c.couponId).join();
chk("CP3", "q บางส่วนของโค้ดเฉพาะคน = ไม่เจอ", (await hits("K7X")) === "" && (await hits(PERSONAL.slice(0, -1))) === "", [await hits("K7X"), await hits(PERSONAL.slice(0, -1))]);
chk("CP4", "q บางส่วนที่ทั้งสองใบมี = เจอเฉพาะโค้ดทั่วไป", (await hits("save")) === "c1", await hits("save"));
chk("CP5", "q เต็มโค้ด (ไม่สนตัวพิมพ์) หรือชื่อคูปอง = เจอ", (await hits(PERSONAL.toLowerCase())) === "c2" && (await hits("เฉพาะคุณ")) === "c2", "");
const g2 = await run("coupon_get", { couponId: "c2" });
const g2c = await run("coupon_get", { code: PERSONAL });
chk("CP6", "coupon_get โค้ดเฉพาะคน = ปิดบัง ทั้งถามด้วย id และโค้ด", [g2, g2c].every((x) => !x.includes(PERSONAL) && x.includes('"SA***"') && x.includes("ลดเฉพาะคุณ")), [g2, g2c]);
chk("CP7", "coupon_get โค้ดทั่วไป = เต็ม", (await run("coupon_get", { couponId: "c1" })).includes(`"${PUBLIC}"`));
const staff = aiMemberActor("t1", "staff", { role: "STAFF", unitAccess: ["*"], permissions: {} });
const sl = await run("coupon_list", { includePersonal: true, q: "K7X" }, staff);
chk("CP8", "ไม่มีสิทธิ์ = ไม่เห็นแถว · จำนวนที่ซ่อนไม่ขึ้นกับ q (ของเดิม)", !sl.includes("c2") && JSON.parse(sl).โค้ดเฉพาะคนที่ซ่อนไว้ === 1, sl);
chk("CP9", "คำอธิบายบอกตรงกับผล", /partly hidden/.test(desc("coupon_list")) && /partly hidden/.test(desc("coupon_get")) && desc("reward_list_redemptions").includes("ไม่คืนโค้ดรับของ"));

// ── RN: ผลของข้อเสนอ (`resultNote` — มีโค้ดรับของหลังคนกด) ไม่มีผู้อ่านฝั่งโมเดล ──
//   ตรึงด้วยการอ่านโค้ด: ไฟล์เครื่องมือ · ตัวประกอบข้อความเข้าโมเดล · ทาง MCP/คีย์ API ต้องไม่อ้างช่องนี้ (ใครเพิ่มผู้อ่าน = ต้องปิดโค้ดก่อน)
const files = [
  ...readdirSync("src/lib/ai").filter((f) => f.startsWith("tools") && f.endsWith(".ts")).map((f) => `src/lib/ai/${f}`),
  "src/lib/ai/service.ts", "src/lib/ai/conversations.ts", "src/lib/ai/scheduled.ts", "src/lib/ai/proactive.ts",
  ...readdirSync("src/lib/mcp").map((f) => `src/lib/mcp/${f}`),
  ...(readdirSync("src/app/api/v1/ai", { recursive: true }) as string[]).filter((f) => f.endsWith(".ts")).map((f) => `src/app/api/v1/ai/${f}`),
];
const readers = files.filter((f) => readFileSync(f, "utf8").includes("resultNote"));
chk("RN1", `ไม่มีผู้อ่าน resultNote ใน ${files.length} ไฟล์ฝั่งโมเดล/MCP/คีย์`, files.length > 20 && readers.length === 0, readers);
chk("RN2", "คนที่กดยืนยันยังได้โค้ดรับของในผลลัพธ์", readFileSync("src/lib/ai/proposals.ts", "utf8").includes("โค้ดรับของ ${res.code}"));

console.log(`\nผ่าน ${n - fails.length}/${n}${fails.length ? ` · ล้ม ${fails.join(", ")}` : ""}`);
process.exit(fails.length ? 1 : 0);
