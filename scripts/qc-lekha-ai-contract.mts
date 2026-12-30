// QC — ขั้น 2ก: ข้อตกลงกลางของ Lekha AI (L2A-1…5) · เกณฑ์: ledger/native-plan/CONTRACT.md ข้อ 9
//
// ไม่ใช้ฐานข้อมูล: ชี้ DATABASE_URL ไปที่ที่ไม่มีอยู่ก่อนโหลดโค้ด ⇒ ถ้าเผลอแตะฐานจะล้มทันที
// รัน: bash scripts/iso.sh pnpm exec tsx scripts/qc-lekha-ai-contract.mts
process.env.DATABASE_URL = process.env.DIRECT_URL = "postgresql://none:none@127.0.0.1:1/none";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { LekhaScreen } from "../src/lib/api/lekha-contract";

const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, name: string, ok: boolean, act: unknown = "") => {
  cks.push({ id: `L2A-${id}`, ok });
  console.log(`  ${ok ? "✅" : "❌"} [L2A-${id}] ${name}${ok ? "" : ` — act ${JSON.stringify(act).slice(0, 800)}`}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const SERVER = "src/lib/api/lekha-contract.ts";
const APP = "apps/mobile/src/lib/lekha/contract.ts";
const APP_ROOT = "apps/mobile/app/(app)";
const MARK = "// ═══ เนื้อร่วม";
/** บรรทัดใต้เส้นแบ่ง · ไม่มีเส้นแบ่งพอดีหนึ่งเส้น = null */
const shared = (src: string): string[] | null => {
  const lines = src.split("\n");
  const at = lines.flatMap((l, i) => (l.startsWith(MARK) ? [i] : []));
  return at.length === 1 ? lines.slice(at[0]) : null;
};
/** บรรทัดแรกที่ต่าง · 0 = เหมือนกัน */
const firstDiff = (a: string[] | null, b: string[] | null): number => {
  if (!a || !b) return -1;
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return i + 1;
  return 0;
};

try {
  const C = await import("../src/lib/api/lekha-contract");
  const app = await import("../apps/mobile/src/lib/lekha/contract");
  const [serverSrc, appSrc] = [readFileSync(SERVER, "utf8"), readFileSync(APP, "utf8")];

  // ═══ 1 สองสำเนาตรงกัน ═══
  chk("1.1", "เนื้อร่วมของสองสำเนาเหมือนกันทุกบรรทัด (รวมชนิดข้อมูลที่หายไปตอนรัน)", firstDiff(shared(serverSrc), shared(appSrc)) === 0, firstDiff(shared(serverSrc), shared(appSrc)));
  chk("1.2", "ค่าคงที่ที่ส่งออกของสองสำเนาเท่ากัน", same({ ...C }, { ...app }) && Object.keys(C).length >= 8, [Object.keys(C), Object.keys(app)]);
  const cut = shared(serverSrc)!;
  chk("1.3", "ตัวเทียบจับได้จริง: เปลี่ยนชนิดข้อมูลหนึ่งบรรทัด / เส้นแบ่งหาย ⇒ แดง", firstDiff(cut, cut.map((l) => l.replace("lekhaAi?: true", "lekhaAi?: boolean"))) > 0 && firstDiff(cut, shared(serverSrc.replace(MARK, "//"))) === -1);
  const impure = [serverSrc, appSrc].flatMap((s) => s.split("\n").filter((l) => /^\s*(import|export \* from|export \{)|\brequire\(|\bimport\(|process\.env|\bfetch\(/.test(l)));
  chk("1.4", "สองไฟล์ไม่ import อะไร ไม่อ่าน env ไม่เรียกเครือข่าย", impure.length === 0, impure);

  // ═══ 2 ชื่อชนิด ═══
  const { PAGE_ENTITY_TYPES } = await import("@/lib/ai/secretary/page-context");
  chk("2.1", "ชนิดที่ใช้ได้แล้ว = PAGE_ENTITY_TYPES ของเซิร์ฟเวอร์ ครบ ลำดับเดียวกัน", same(C.LEKHA_ENTITY_TYPES, PAGE_ENTITY_TYPES), [C.LEKHA_ENTITY_TYPES, PAGE_ENTITY_TYPES]);
  const all: string[] = [...C.LEKHA_ENTITY_TYPES, ...C.LEKHA_PLANNED_TYPES, C.LEKHA_UI_TYPE];
  chk("2.2", "ชื่อชนิดไม่ซ้ำ รูป A_B และชนิดที่จองไว้ยังไม่อยู่ในเซิร์ฟเวอร์ (มีแล้วต้องย้ายแถว)", new Set(all).size === all.length && all.every((t) => /^[A-Z]+(_[A-Z]+)*$/.test(t)) && C.LEKHA_PLANNED_TYPES.every((t) => !(PAGE_ENTITY_TYPES as readonly string[]).includes(t)), all);

  // ═══ 3 ที่อยู่จอ เทียบไฟล์จอจริง ═══
  const screens = Object.entries(C.LEKHA_SCREENS as Record<string, LekhaScreen>);
  const fileOf = (p: string) => [`${p}.tsx`, `${p}/index.tsx`].map((f) => join(APP_ROOT, f)).find((f) => existsSync(f));
  // จอตั้งค่า/สมาชิก/ป้าย อ่านพารามิเตอร์ผ่าน SettingsGate
  const gate = readFileSync("apps/mobile/src/features/kanban/settingsUi.tsx", "utf8");
  const typesOf = (src: string) => [...src.matchAll(/useLocalSearchParams<\{([\s\S]*?)\}>\(\)/g)].map((m) => m[1]).join(" ");
  /** ปัญหาของจอหนึ่ง (ว่าง = ตรงกับไฟล์) */
  const problems = ([name, s]: [string, LekhaScreen]): string[] => {
    const f = fileOf(s.pathname);
    if (!f) return [`${name}: ไม่มีไฟล์จอ ${s.pathname}`];
    const src = readFileSync(f, "utf8");
    const body = src.includes("<SettingsGate") ? src + gate : src;
    const read = typesOf(body);
    const out: string[] = [];
    for (const p of [s.param, s.sys]) if (p && !new RegExp(`\\b${p}\\??:`).test(read)) out.push(`${name}: จอไม่อ่านพารามิเตอร์ ${p}`);
    const inPath = [...s.pathname.matchAll(/\[(\w+)\]/g)].map((m) => m[1]);
    if (inPath.some((p) => p !== s.param)) out.push(`${name}: พารามิเตอร์ในเส้นทาง ${inPath} ไม่ตรง ${s.param}`);
    if ((s.entity === null) !== (s.param === null)) out.push(`${name}: entity กับ param ต้องมีคู่กัน`);
    const bounces = /!sys\) router\.replace\("\/kanban"\)/.test(body);
    if (s.system === "KANBAN" && bounces !== s.needs.includes("sys")) out.push(`${name}: จอ${bounces ? "" : "ไม่"}เด้งกลับเมื่อไม่มี sys แต่ needs = [${s.needs}]`);
    return out;
  };
  const bad = screens.flatMap(problems);
  chk("3.1", `ทุกจอในทะเบียน (${screens.length}) มีไฟล์จริง รับพารามิเตอร์ชื่อนั้นจริง และบอกถูกว่าขาด sys แล้วเด้งหรือไม่`, bad.length === 0, bad);
  const card = C.LEKHA_SCREENS["kanban.card"];
  const labels = C.LEKHA_SCREENS["kanban.labels"];
  chk("3.2", "ตัวตรวจจับได้จริง: ไฟล์ไม่มี · ชื่อพารามิเตอร์ผิด · ไม่บอกว่าต้องมี sys ⇒ แดง", ([["x", { ...card, pathname: "/kanban/zz/[cardId]" }], ["x", { ...card, sys: "systemId" }], ["x", { ...labels, needs: [] }]] as [string, LekhaScreen][]).every((x) => problems(x).length > 0));
  const names = new Set(screens.map(([n]) => n));
  const { readdirSync } = await import("node:fs");
  const kanbanFiles = (readdirSync(join(APP_ROOT, "kanban"), { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx") && !f.endsWith("_layout.tsx")).map((f) => `/kanban/${f.replace(/\.tsx$/, "")}`.replace(/\/index$/, ""));
  // ตัวสร้างกฎต้องรู้บอร์ด+ระบบ และรหัสกฎไม่ใช่ชนิดในข้อตกลงนี้
  const missing = kanbanFiles.filter((p) => p !== "/kanban/rule/[ruleId]" && !screens.some(([, s]) => s.pathname === p));
  chk("3.3", `จอบอร์ดงานทุกไฟล์ (${kanbanFiles.length}) อยู่ในทะเบียน ยกเว้นตัวสร้างกฎ`, missing.length === 0 && kanbanFiles.length > 10, missing);
  const home = C.LEKHA_HOME_SCREEN as Record<string, string | { via: string }>;
  const lost = all.filter((t) => t !== C.LEKHA_UI_TYPE).filter((t) => {
    const h = home[t];
    if (h === "WEB") return false;
    if (typeof h === "object") return typeof home[h.via] !== "string";
    return !h || !names.has(h) || (C.LEKHA_SCREENS as Record<string, LekhaScreen>)[h]!.entity !== t;
  });
  chk("3.4", "ทุกชนิดมีปลายทางของปุ่มไปหน้า และจอปลายทางรับชนิดนั้น", lost.length === 0 && Object.keys(home).length === all.length - 1, lost);

  // ═══ 4 คำสั่งถึงจอ ═══
  chk("4.1", "รอบแรกมีแค่ เลื่อนไป และ เน้น — ไม่มีเติมค่า", same(C.LEKHA_UI_COMMANDS, ["SCROLL_TO", "HIGHLIGHT"]), C.LEKHA_UI_COMMANDS);

  // ═══ 5 จอ → สกิล ═══
  const { skillsForScreen, skillById } = await import("@/lib/ai/skills");
  const rows = screens.map(([n]) => [n, skillsForScreen(n)] as const);
  const ghosts = rows.flatMap(([n, ids]) => ids.filter((id) => !skillById(id)?.tools.length).map((id) => `${n}:${id}`));
  chk("5.1", "รหัสสกิลทุกตัวในตารางมีจริงและมีเครื่องมือ", ghosts.length === 0, ghosts);
  const kb = rows.filter(([n]) => n.startsWith("kanban."));
  const off = kb.filter(([, ids]) => ids.length === 0 || !ids.every((id) => skillById(id)?.systems?.includes("KANBAN"))).map(([n]) => n);
  chk("5.2", `จอบอร์ดงานทุกจอ (${kb.length}) มีสกิล และเป็นสกิลของระบบบอร์ดงาน`, kb.length > 10 && off.length === 0, off);
  chk("5.3", "จอที่ไม่รู้จัก/ชื่อบน prototype/ว่าง = ไม่มีสกิล ไม่โยน", ["", "kanban", "kanban.zz", "toString", "__proto__", null, undefined].every((x) => skillsForScreen(x).length === 0));
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? e.stack?.slice(0, 700) : String(e));
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Lekha AI contract (2ก) =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
