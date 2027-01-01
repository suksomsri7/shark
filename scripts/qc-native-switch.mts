// QC — B4/F3 สวิตช์ WebView ↔ native ต่อระบบ ต่อร้าน (โครงการ native + API/MCP) · เขียนก่อนสร้าง
// เกณฑ์: ปริยาย = WebView ทุกร้าน · เปิดได้จาก scripts/native-switch.mts ของทีมแพลตฟอร์มเท่านั้น · ร้าน/คีย์ API/MCP/ประตูแอปตั้ง ลบ แก้ ไม่ได้
// ร้านทดสอบ `qc-nsw-<rand>-*` สร้างเองและลบเมื่อจบ — ไม่เขียนลงร้านอื่นในฐาน QC
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-native-switch.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { AsyncLocalStorage } from "node:async_hooks";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
const rand = randomBytes(4).toString("hex");
const TAG = `qc-nsw-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const FEATURES = ["KANBAN", "MEMBER", "CRM", "POS", "HR"] as const;
type Feature = (typeof FEATURES)[number];

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const sysRoute = (await import("@/app/api/mobile/secretary/systems/route" as string)) as Any;
  const orderRoute = (await import("@/app/api/mobile/secretary/systems/order/route" as string)) as Any;
  const catRoute = (await import("@/app/api/mobile/secretary/systems/catalog/route" as string)) as Any;
  const v1 = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as { KANBAN_OPS: Any[] };
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run" as string)) as Any;
  const { userActor } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const kbAct = (await import("@/lib/modules/kanban/actions" as string)) as Any;
  const sysAct = (await import("@/lib/actions/systems" as string)) as Any;

  // ═══ ขอบเขตคำขอของ Next — server action อ่านคุกกี้ได้ (เทคนิคเดียวกับ qc-crm-forms) ═══
  const nw = (await import("next/dist/server/app-render/work-async-storage.external.js" as string)) as Any;
  const nu = (await import("next/dist/server/app-render/work-unit-async-storage.external.js" as string)) as Any;
  const nc = (await import("next/dist/server/web/spec-extension/cookies.js" as string)) as Any;
  const inScope = async <T,>(cookie: string, fn: () => Promise<T>): Promise<T> => {
    const headers = new Request("http://qc.local/app", { headers: { cookie } }).headers;
    const jar = new nc.RequestCookies(headers);
    const store = { route: "/app", page: "/app/page", forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const unit = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers, draftMode: undefined, rootParams: {}, url: { pathname: "/app", search: "" } };
    return nw.workAsyncStorage.run(store, () => nu.workUnitAsyncStorage.run(unit, fn));
  };

  // ═══ ร้าน · ระบบ · คน ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `QC NSW ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const [A, B] = [await mkTenant("a"), await mkTenant("b")];
  const mkSystems = async (t: string) => { const o = {} as Record<Feature, string>; for (const k of FEATURES) o[k] = (await createSystem(t, k, `${k} ${rand}`)).id; return o; };
  const [SA, SB] = [await mkSystems(A), await mkSystems(B)];
  await P.businessUnit.create({ data: { tenantId: A, type: "BOOKING", name: `สาขา ${rand}`, slug: `u-${rand}`, sortOrder: 0 } });
  const who = {} as Record<string, { id: string; tok: string }>;
  const mkUser = async (name: string, ms: [string, string][]) => {
    const u = await P.user.create({ data: { email: `${TAG}-${name}@qc.invalid`, name } });
    USERS.push(u.id);
    for (const [tenantId, role] of ms) await P.membership.create({ data: { userId: u.id, tenantId, role, permissions: {}, unitAccess: [], acceptedAt: new Date() } });
    who[name] = { id: u.id, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token };
  };
  await mkUser("owner", [[A, "OWNER"]]);
  await mkUser("both", [[A, "OWNER"], [B, "OWNER"]]);
  await mkUser("staff", [[A, "STAFF"]]);
  await mkUser("ownerB", [[B, "OWNER"]]);
  const key = await ak.createApiKey({ tenantId: A }, `${TAG} key`, { scopes: expandBundles(["kanban-admin"]), systemId: SA.KANBAN, createdById: who.owner!.id });
  KEY_IDS.push(key.id);
  const board = await P.kanbanBoard.create({ data: { tenantId: A, systemId: SA.KANBAN, name: `บอร์ด ${rand}`, visibility: "TENANT" } });

  // ═══ ตัวเรียก ═══
  let seq = 0;
  const cool = () => P.chatRateBucket.deleteMany({ where: { OR: [...USERS, ...KEY_IDS].map((x) => ({ key: { contains: x } })) } });
  const body = async (r: Response) => { const text = await r.text(); let j: Any = null; try { j = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, j, text }; };
  const mob = async (h: Any, method: string, name: string, tenantId: string, payload?: unknown) => {
    await cool();
    // catalog เรียก revalidatePath ⇒ ต้องอยู่ในขอบเขตคำขอของ Next
    return body(await inScope("", () => h[method](new Request("http://x/api/mobile/secretary/systems", { method, headers: { authorization: `Bearer ${who[name]!.tok}`, "x-tenant-id": tenantId, "content-type": "application/json" }, body: payload === undefined ? undefined : JSON.stringify(payload) }))));
  };
  const systems = async (name: string, tenantId: string) => mob(sysRoute, "GET", name, tenantId);
  const natives = (r: { j: Any }) => ((r.j?.items ?? []) as Any[]).filter((x) => x.native !== undefined).map((x) => `${x.code}:${x.native}`).sort();
  const segs = (p: string) => p.split("/").filter(Boolean);
  const rest = async (method: string, path: string, payload?: unknown) => body(await v1[method](new Request(`http://x/api/v1/kanban${path}`, { method, headers: { authorization: `Bearer ${key.rawKey}`, "content-type": "application/json", "idempotency-key": `${TAG}-${++seq}` }, body: payload === undefined ? undefined : JSON.stringify(payload) }), { params: Promise.resolve({ path: segs(path) }) }));
  const app = async (method: string, path: string, payload?: unknown) => body(await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, { method, headers: { authorization: `Bearer ${who.owner!.tok}`, "x-tenant-id": A, "x-shark-system": SA.KANBAN, "content-type": "application/json", "idempotency-key": `${TAG}-${++seq}` }, body: payload === undefined ? undefined : JSON.stringify(payload) }), { params: Promise.resolve({ module: "kanban", path: segs(path) }) }));
  const prop = async (input: unknown) => {
    const op = KANBAN_OPS.find((o) => o.id === "settings.integrations.set")!;
    const v = validateOpInput(op, input);
    if (!v.ok) return { status: 422, text: cut(v.details) };
    try { const r = await runOpAsActor(op, userActor(A, SA.KANBAN, { role: "OWNER", unitAccess: [], permissions: {} }, who.owner!.id), { input: v.input, params: {}, requestId: TAG }); return { status: 200, text: JSON.stringify(r.data) }; }
    catch (e) { return { status: 400, text: String(e) }; }
  };
  const cookie = `shark_session=${who.owner!.tok}; __Host-shark_session=${who.owner!.tok}; shark_tenant=${A}`;
  const action = (patch: unknown) => inScope(cookie, () => kbAct.setIntegrationsAction({ systemId: SA.KANBAN, patch })) as Promise<Any>;
  /** ค่าดิบในฐาน — ไม่ผ่านตัวอ่านของโค้ดที่กำลังทดสอบ */
  const raw = async (id: string) => ((await P.appSystem.findUnique({ where: { id } }))?.settings ?? {}) as Any;
  const others = async () => { const rows = (await P.$queryRawUnsafe(`SELECT md5(coalesce(string_agg(id || settings::text || active::text, '|' ORDER BY id), '')) AS h FROM "AppSystem" WHERE "tenantId" NOT IN ('${A}','${B}') AND "settings" ? 'native'`)) as Any[]; return rows[0].h as string; };
  const ARGV = ["exec", "tsx", "scripts/native-switch.mts"];
  const env = (over: Record<string, string | undefined> = {}) => ({ ...process.env, NATIVE_SWITCH_VERIFY_MS: "200", ...over }) as NodeJS.ProcessEnv; // ฐานข้อสอบย่นเวลารอตรวจซ้ำได้ (production ย่นไม่ได้)
  const runWith = (over: Record<string, string | undefined>, args: string[]) => {
    const r = spawnSync("pnpm", [...ARGV, ...args], { encoding: "utf8", env: env(over), timeout: 120_000 });
    return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
  };
  const script = (...args: string[]) => runWith({}, args);
  /** เปิดสวิตช์ในข้อสอบ — จอของชนิดนั้นในแอปยังไม่พร้อมก็เปิดได้ */
  const switchOn = (t: string, k: string, ...more: string[]) => script("set", t, k, "on", "--allow-not-ready", ...more);
  const audits = () => P.auditLog.findMany({ where: { tenantId: { in: [A, B] }, action: "platform.native_switch.set" }, orderBy: { createdAt: "asc" } }) as Promise<Any[]>;
  const others0 = await others();

  // ═══ NSW-1 ไม่ตั้งอะไร ═══
  const ROW_KEYS = ["badge", "code", "href", "key", "kind", "label"]; // รูปแถวเดิมก่อนมีสวิตช์
  const base = await systems("owner", A);
  const baseB = await systems("ownerB", B);
  const shapes = [...base.j.items, ...baseB.j.items].map((x: Any) => Object.keys(x).sort());
  chk("NSW-1.1", "ไม่ตั้งสวิตช์: ทุกแถวทุกร้านไม่มี native · คีย์ของแถวเท่ารูปเดิมทุกคีย์ · คีย์ชั้นบนเท่าเดิม", base.status === 200 && base.j.items.length >= FEATURES.length + 1 && shapes.every((s: string[]) => same(s, ROW_KEYS)) && same(Object.keys(base.j).sort(), ["items", "order"]), { st: base.status, shapes: shapes.slice(0, 2), n: base.j?.items?.length });
  {
    // ค่าเพี้ยนในฐานต้องไม่เปิดสวิตช์ (อ่านไม่ชัด = WebView)
    const bad: Any[] = [];
    for (const v of [true, "on", 1, null, {}, { enabled: "true" }, { enabled: 1 }, { enabled: false }, [true]]) {
      await P.appSystem.update({ where: { id: SA.KANBAN }, data: { settings: { native: v } } });
      const n = natives(await systems("owner", A));
      if (n.length) bad.push([v, n]);
    }
    await P.appSystem.update({ where: { id: SA.KANBAN }, data: { settings: {} } });
    chk("NSW-1.2", "ค่าในฐานที่ไม่ใช่ { enabled: true } ตรงตัว = WebView เสมอ", bad.length === 0, bad);
  }

  // ═══ NSW-5 สคริปต์ (ส่วนปฏิเสธก่อน — ต้องไม่เขียนอะไร) ═══
  {
    const snap = async () => JSON.stringify([await P.appSystem.findMany({ where: { tenantId: { in: [A, B] } }, orderBy: { id: "asc" } }), (await audits()).length]);
    const s0 = await snap();
    const slugA = `${TAG}-a`;
    const twin = await mkTenant("c"); // ร้านที่ตั้ง slug เท่ากับ id ของร้าน A
    await P.tenant.update({ where: { id: twin }, data: { slug: A } });
    const N = "--allow-not-ready";
    // [ชื่อ, คำสั่ง, exit, เหตุที่ต้องบอก]
    const cases: [string, string[], number, RegExp][] = [
      ["ร้านไม่มีจริง", ["set", `ไม่มี-${rand}`, "KANBAN", "on", N], 2, /ไม่พบร้าน/],
      ["ดอกจัน", ["set", "*", "KANBAN", "on", N], 2, /ไม่พบร้าน/],
      ["slug ของร้านหนึ่ง = id ของอีกร้าน", ["set", A, "KANBAN", "on", N], 2, /ตรงกับหลายร้าน/],
      ["ระบบไม่มีจริง", ["set", slugA, "ZZZ", "on", N], 2, /ไม่รู้จักชนิดระบบ/],
      ["ระบบแบบสาขา", ["set", slugA, "BOOKING", "on", N], 2, /แบบสาขา/],
      ["ระบบที่ร้านยังไม่เปิด", ["set", slugA, "ACCOUNT", "on", N], 3, /ยังไม่เปิดระบบ ACCOUNT/],
      ["แอปยังไม่มีจอ (POS) และไม่ใส่ --allow-not-ready", ["set", slugA, "POS", "on"], 5, /ยังไม่มีจอ native.*--allow-not-ready/],
      ["ไม่ระบุร้าน", ["set", "KANBAN", "on", N], 2, /ใช้: /],
      ["ค่าแปลก", ["set", slugA, "KANBAN", "true", N], 2, /ใช้: /],
      ["ไม่มีคำสั่ง", [], 2, /ใช้: /],
      ["ขอทั้งหมด", ["set", "--all", "KANBAN", "on", N], 2, /ไม่รู้จักธง --all/],
      ["ธงแปลก", ["set", slugA, "KANBAN", "on", "--force"], 2, /ไม่รู้จักธง --force/],
      ["--by ว่าง", ["set", slugA, "KANBAN", "on", N, "--by=", "--reason=x"], 2, /--by/],
    ];
    const bad = cases.map(([n, a, code, why]) => ({ n, code, why, r: script(...a) })).filter((x) => x.r.code !== x.code || !x.why.test(x.r.out)).map((x) => ({ n: x.n, want: x.code, why: String(x.why), got: x.r }));
    chk("NSW-5.1", `สคริปต์ปฏิเสธด้วยเหตุที่ถูกต้อง และไม่เขียน: ${cases.map((c) => c[0]).join(" · ")}`, bad.length === 0 && (await snap()) === s0, bad);
    await P.tenant.update({ where: { id: twin }, data: { slug: `${TAG}-c` } });
    const dry = switchOn(slugA, "KANBAN", "--dry-run");
    // ด่าน production — host ปลอมที่ไม่มีจริง ทุกกรณีต้องถูกปฏิเสธก่อนต่อฐาน
    const { dryRunMarkerPath, writeDryRunMarker } = (await import("./lib/pos-prod-writer-guard.mjs" as string)) as Any;
    const url = (host: string) => ({ DATABASE_URL: `postgresql://${host}.example.neon.tech:5432/db`, DIRECT_URL: `postgresql://${host}.example.neon.tech:5432/db`, ALLOW_PROD_BACKFILL: "1" });
    const prod = url("ep-royal-night-000000");
    const ref = `${TAG}-prod`;
    const set = ["set", ref, "KANBAN", "on", N];
    const who1 = ["--by", "ผู้คุม", "--reason=ร้านทดสอบ"];
    const mark = (value: string) => dryRunMarkerPath(`native-switch-KANBAN-${value}`, "ep-royal-night…", { all: false, tenants: [ref] }) as string;
    const gates: [string, Record<string, string | undefined>, string[], number, RegExp, (() => void)?][] = [
      ["ไม่มี DATABASE_URL", { DATABASE_URL: undefined, DIRECT_URL: undefined }, ["list"], 2, /NO_URL/],
      ["host ไม่รู้จัก", url("ep-other-000000"), ["list"], 4, /NOT_ALLOWLISTED/],
      ["ไม่ตั้ง ALLOW", { ...prod, ALLOW_PROD_BACKFILL: undefined }, [...set, "--dry-run"], 4, /NO_ALLOW/],
      ["pooler", url("ep-royal-night-000000-pooler"), [...set, "--dry-run"], 4, /POOLER/],
      ["ไม่มี --by --reason", prod, set, 2, /--by.*--reason/],
      ["ขาด --reason", prod, [...set, "--by=ผู้คุม"], 2, /--by.*--reason/],
      ["ไม่เคย dry-run", prod, [...set, ...who1], 4, /--dry-run ก่อน/],
      ["dry-run คนละค่า (off)", prod, [...set, ...who1], 4, /--dry-run ก่อน/, () => writeDryRunMarker(mark("off"), {})],
      ["dry-run เก่า 25 ชม.", prod, [...set, ...who1], 4, /--dry-run ก่อน/, () => writeFileSync(mark("on"), JSON.stringify({ at: new Date(Date.now() - 25 * 3600_000).toISOString() }))],
    ];
    const open: Any[] = [];
    for (const [n, over, args, code, why, prep] of gates) { prep?.(); const r = runWith(over, args); if (r.code !== code || !why.test(r.out)) open.push({ n, code, why: String(why), r }); }
    for (const v of ["on", "off"]) rmSync(mark(v), { force: true });
    chk("NSW-5.8", `ด่าน production ปฏิเสธก่อนต่อฐาน: ${gates.map((g) => g[0]).join(" · ")}`, open.length === 0, open);
    chk("NSW-5.2", "--dry-run พิมพ์ก่อน/หลังแต่ไม่เขียน", dry.code === 0 && dry.out.includes(SA.KANBAN) && (await snap()) === s0, dry);
  }

  // ═══ NSW-2 เปิดร้าน A บอร์ดงาน ═══
  await P.appSystem.update({ where: { id: SA.KANBAN }, data: { settings: { integrations: { closeCardOnDocApproved: { enabled: true } } } } });
  const on1 = switchOn(`${TAG}-a`, "KANBAN", "--by=ทีมข้อสอบ", "--reason", "ทดสอบสวิตช์");
  const afterOn = await raw(SA.KANBAN);
  chk("NSW-5.3", "ตั้ง on ด้วย slug: exit 0 · พิมพ์ก่อน/หลัง · settings.native = { enabled: true } · คีย์อื่นของ settings คงเดิม", on1.code === 0 && /ก่อน/.test(on1.out) && /หลัง/.test(on1.out) && same(afterOn.native, { enabled: true }) && same(afterOn.integrations, { closeCardOnDocApproved: { enabled: true } }), { on1, afterOn });
  const [a1, b1, x1, x2, st1] = [await systems("owner", A), await systems("ownerB", B), await systems("both", A), await systems("both", B), await systems("staff", A)];
  const kbRow = (a1.j.items as Any[]).find((x) => x.code === "KANBAN");
  chk("NSW-2.1", "ร้าน A: native: true เฉพาะแถวบอร์ดงาน · href/ช่องอื่นเดิม", same(natives(a1), ["KANBAN:true"]) && kbRow.href === `/app/sys/${SA.KANBAN}`, natives(a1));
  chk("NSW-2.2", "ร้าน B ไม่ได้ · คำตอบของร้าน B เท่าเดิมทุกไบต์", natives(b1).length === 0 && b1.text === baseB.text, natives(b1));
  chk("NSW-2.3", "คนที่อยู่ทั้งสองร้านได้ค่าตามร้านใน X-Tenant-Id", same(natives(x1), ["KANBAN:true"]) && natives(x2).length === 0, [natives(x1), natives(x2)]);
  chk("NSW-2.4", "พนักงานของร้าน A เห็นค่าเดียวกัน (สวิตช์เป็นของร้าน ไม่ใช่ของคน)", same(natives(st1), ["KANBAN:true"]), natives(st1));
  chk("NSW-2.5", "แถวอื่นของร้าน A เท่าเดิมทุกช่อง (ต่างจากก่อนเปิดเฉพาะ native ของบอร์ดงาน)", same((a1.j.items as Any[]).map(({ native: _n, ...r }) => r), base.j.items) && same(a1.j.order, base.j.order), "ต่าง");
  const ord = await mob(orderRoute, "PUT", "owner", A, { keys: (base.j.order as string[]).slice().reverse() });
  chk("NSW-2.6", "PUT systems/order ไม่คืนช่องของสวิตช์ (รูปเดิม)", ord.status === 200 && same(Object.keys(ord.j), ["order"]), ord.text);
  {
    const l = script("list");
    const lt = script("list", `${TAG}-a`);
    chk("NSW-5.4", "list: ร้านที่เปิดอยู่มีร้าน A บอร์ดงาน ไม่มีร้าน B · list <ร้าน> แสดงทุกระบบของร้านพร้อมสถานะ และบอกชนิดที่แอปยังไม่มีจอ", /POS.*แอปยังไม่มีจอ/.test(lt.out) && !/(KANBAN|CRM|MEMBER).*แอปยังไม่มีจอ/.test(lt.out) && l.code === 0 && l.out.includes(SA.KANBAN) && !l.out.includes(SB.KANBAN) && lt.code === 0 && FEATURES.every((k) => lt.out.includes(SA[k])), { l: l.out, lt: lt.out });
    const again = switchOn(A, "kanban");
    const au = await audits();
    chk("NSW-5.5", "AuditLog หนึ่งแถว: ผู้กระทำ SYSTEM + ใครสั่ง/เหตุผล · ชี้ระบบที่ถูก · ก่อน/หลัง · ตั้งซ้ำค่าเดิม = ไม่เขียนเพิ่ม", again.code === 0 && au.length === 1 && au[0].tenantId === A && au[0].actorType === "SYSTEM" && au[0].targetType === "AppSystem" && au[0].targetId === SA.KANBAN && au[0].before?.native === false && au[0].after?.native === true && au[0].after?.by === "ทีมข้อสอบ" && au[0].after?.reason === "ทดสอบสวิตช์", au);
  }

  // ═══ NSW-3 ร้านตั้ง/ลบ/แก้ไม่ได้ + NSW-4 บันทึกอย่างอื่นแล้วสวิตช์ไม่หาย ═══
  const ATTACKS: Any[] = [{ native: { enabled: false } }, { native: null }, { native: { enabled: true } }, { integrations: { native: { enabled: false } } }, { closeCardOnDocApproved: { enabled: false, native: false } }, { closeCardOnDocApproved: { enabled: false }, native: { enabled: false } }];
  const good = (on: boolean) => ({ closeCardOnDocApproved: { enabled: on } });
  const doors: [string, (p: unknown) => Promise<{ status?: number; ok?: boolean; text?: string }>][] = [
    ["REST คีย์สิทธิ์เต็ม", (p) => rest("PATCH", "/settings/integrations", p)],
    ["ประตูแอป (เจ้าของ)", (p) => app("PATCH", "/settings/integrations", p)],
    ["ยืนยันข้อเสนอ AI/MCP", prop],
    ["server action หน้าตั้งค่า", action],
  ];
  for (const [state, want] of [["เปิดอยู่", { enabled: true }], ["ปิดอยู่", undefined]] as const) {
    const id = want ? "a" : "b";
    if (!want) script("set", A, "KANBAN", "off");
    const bad: Any[] = [];
    const lost: Any[] = [];
    let flip = false;
    for (const [name, call] of doors) {
      for (const p of ATTACKS) {
        const r = await call(p).catch((e) => ({ status: 0, text: String(e) }));
        const now = await raw(SA.KANBAN);
        if (!same(now.native, want)) bad.push([name, p, r.status, now.native]);
        if (now.integrations?.native !== undefined || now.integrations?.closeCardOnDocApproved?.native !== undefined) bad.push([name, p, "หลุดเข้า integrations", now.integrations]);
        if (name !== "server action หน้าตั้งค่า" && r.status !== 422 && r.status !== 400) bad.push([name, p, "ไม่ถูกปฏิเสธ", r.status]);
      }
      flip = !flip;
      const r = await call(good(flip));
      const now = await raw(SA.KANBAN);
      if (!(r.status === 200 || r.ok === true) || now.integrations?.closeCardOnDocApproved?.enabled !== flip || !same(now.native, want)) lost.push([name, r.status, r.text ?? r, now]);
    }
    chk(`NSW-3.1${id}`, `สวิตช์${state}: ส่ง native ผ่าน ${doors.map((d) => d[0]).join(" · ")} — ถูกปฏิเสธหรือเมิน ค่าจริงไม่เปลี่ยน`, bad.length === 0, bad);
    chk(`NSW-4.1${id}`, `สวิตช์${state}: บันทึกตั้งค่าจริงผ่านทั้ง 4 ทางสำเร็จ และสวิตช์คงเดิม`, lost.length === 0, lost);
  }
  {
    const off = await raw(SA.KANBAN);
    const au = await audits();
    chk("NSW-5.6", "ตั้ง off: คีย์ native หาย · คีย์อื่นคงเดิม · systems กลับเป็นรูปเดิม · audit แถวที่สอง true→false", off.native === undefined && off.integrations && natives(await systems("owner", A)).length === 0 && au.length === 2 && au[1].before?.native === true && au[1].after?.native === false, { off, au: au.length });
    const got = [await rest("GET", "/settings/integrations"), await app("GET", "/settings/integrations")];
    switchOn(A, "KANBAN");
    const got2 = [await rest("GET", "/settings/integrations"), await app("GET", "/settings/integrations")];
    chk("NSW-3.2", "คำตอบ op อ่านตั้งค่าไม่มีสวิตช์ และเท่ากันทั้งเปิดและปิด", got.every((r) => r.status === 200) && got.every((r, i) => same(r.j?.data, got2[i]!.j?.data)) && !JSON.stringify(got2.map((r) => r.j?.data)).includes("native"), got2.map((r) => cut(r.text, 200)));
  }
  // catalog + หน้าเว็บ "เอาระบบออก"/"เพิ่มระบบ"
  {
    const c0 = await mob(catRoute, "POST", "owner", A, { code: "KANBAN", on: false, native: true });
    const cOff = await mob(catRoute, "POST", "owner", A, { code: "KANBAN", on: false });
    const gone = natives(await systems("owner", A));
    const refuse = switchOn(A, "KANBAN");
    const cOn = await mob(catRoute, "POST", "owner", A, { code: "KANBAN", on: true });
    chk("NSW-3.3", "catalog: ส่ง native = 400 · ปิดระบบ = ไม่มีแถว (สคริปต์ on ปฏิเสธ) · เปิดคืน = แถวเดิม ค่าที่แพลตฟอร์มตั้งไว้คงอยู่ (เปิด → เปิด)", c0.status === 400 && cOff.status === 200 && gone.length === 0 && refuse.code === 3 && cOn.status === 200 && same(natives(await systems("owner", A)), ["KANBAN:true"]) && !cOn.text.includes("native"), { c0: c0.status, off: cOff.status, gone, refuse: refuse.code, on: cOn.status });
    await mob(catRoute, "POST", "owner", A, { code: "KANBAN", on: false });
    const offClosed = script("set", A, "KANBAN", "off");
    await mob(catRoute, "POST", "owner", A, { code: "KANBAN", on: true });
    chk("NSW-3.4", "ปิดสวิตช์ระหว่างที่ระบบถูกปิด: สคริปต์ off ล้างแถวที่ปิดด้วย ⇒ เปิดระบบคืนแล้วเป็น WebView (สวิตช์ไม่เปิดเอง)", offClosed.code === 0 && natives(await systems("owner", A)).length === 0, offClosed);
    await mob(catRoute, "POST", "owner", A, { code: "KANBAN", on: false });
    await mob(catRoute, "POST", "owner", A, { code: "KANBAN", on: true });
    chk("NSW-3.5", "ปิดแล้วเปิดระบบตอนสวิตช์ปิด = ยังปิด", natives(await systems("owner", A)).length === 0);
    switchOn(A, "KANBAN");
    const fd = new FormData();
    for (const [k, v] of Object.entries({ code: "KANBAN", name: `บอร์ดใบสอง ${rand}`, native: "true", settings: '{"native":{"enabled":true}}' })) fd.set(k, v);
    const red = await inScope(cookie, () => sysAct.addSystemAction({ status: "idle" }, fd)).then((x: Any) => cut(x), (e: Any) => String(e?.digest ?? e));
    const kb2 = await P.appSystem.findFirst({ where: { tenantId: A, type: "KANBAN", id: { not: SA.KANBAN } } });
    const rows = ((await systems("owner", A)).j.items as Any[]).filter((x) => x.code === "KANBAN");
    chk("NSW-3.6", "เพิ่มระบบบนเว็บพร้อมส่ง native/settings = ระบบใหม่เป็น WebView · ใบเดิมคงเปิด (สวิตช์อยู่ที่ใบของมันเอง)", /NEXT_REDIRECT/.test(red) && kb2 && same(kb2.settings, {}) && rows.length === 2 && rows.every((x) => (x.native === true) === (x.href === `/app/sys/${SA.KANBAN}`)), { red, s: kb2?.settings, rows });
  }
  // CRM (จอดีล C3): เปิดได้โดยไม่ต้องใช้ --allow-not-ready · เฉพาะใบ CRM ของร้านนั้น · ปิดแล้วกลับเป็นหน้าเว็บ
  {
    const nCrm = async (id: string) => (await raw(id)).native;
    const dry = script("set", A, "CRM", "on", "--dry-run");
    const dryNative = await nCrm(SA.CRM);
    const on = script("set", A, "CRM", "on");
    const [ra, rb] = [natives(await systems("owner", A)), natives(await systems("ownerB", B))];
    const settings = await raw(SA.CRM);
    const off = script("set", A, "CRM", "off");
    chk("NSW-2.9", "CRM: --dry-run ไม่เขียน · on ผ่านโดยไม่ต้องบังคับ (แอปมีจอแล้ว) · ได้เฉพาะแถว CRM ของร้าน A · off = กลับเป็น WebView", dry.code === 0 && dryNative === undefined && on.code === 0 && same(settings.native, { enabled: true }) && ra.includes("CRM:true") && rb.length === 0 && off.code === 0 && (await nCrm(SA.CRM)) === undefined && !natives(await systems("owner", A)).includes("CRM:true"), { dry, dryNative, on, ra, rb, off });
  }
  // ตัวเขียน settings ของโมดูลอื่น — ตัวแทนของทุกแบบ (อ่าน-แก้-เขียนทั้งก้อนครบทุกตัว · jsonb_set ตัวแทนโมดูลละตัว)
  {
    for (const k of ["MEMBER", "CRM", "POS", "HR"]) switchOn(A, k);
    const mp = (await import("@/lib/modules/member/privacy" as string)) as Any;
    const mn = (await import("@/lib/modules/member/notifications" as string)) as Any;
    const mr = (await import("@/lib/modules/member/reports" as string)) as Any;
    const mv = (await import("@/lib/modules/member/reviews" as string)) as Any;
    const vis = (await import("@/lib/modules/member/visibility" as string)) as Any;
    const pt = (await import("@/lib/modules/point/service" as string)) as Any;
    const cs = (await import("@/lib/modules/crm/settings" as string)) as Any;
    const pp = (await import("@/lib/modules/pos/payment-settings" as string)) as Any;
    const pg = (await import("@/lib/modules/pos/settings-general" as string)) as Any;
    const hr = (await import("@/lib/modules/hr/settings-lock" as string)) as Any;
    const act = { userId: who.owner!.id, role: "OWNER", unitAccess: ["*"], permissions: {} };
    const c = (k: Feature) => ({ tenantId: A, systemId: SA[k], actorUserId: who.owner!.id });
    const N = { native: { enabled: false } };
    const writers: [string, Feature, () => Promise<Any>][] = [
      ["member.setAutoEraseYears", "MEMBER", () => mp.setAutoEraseYears(c("MEMBER"), act, 3)],
      ["member.setNotificationSettings", "MEMBER", () => mn.setNotificationSettings(c("MEMBER"), act, { respectConsent: false, ...N })],
      ["member.setReportSchedule", "MEMBER", () => mr.setReportSchedule(c("MEMBER"), act, { hour: 7, ...N })],
      ["member.setReviewSettings", "MEMBER", () => mv.setReviewSettings(c("MEMBER"), act, { ...N })],
      ["member.setSeesAllBranches", "MEMBER", () => vis.setSeesAllBranches(c("MEMBER"), act, true)],
      ["point.setPointExtras", "MEMBER", () => pt.setPointExtras({ tenantId: A, systemId: SA.MEMBER }, { transferFeePoints: 5, ...N })],
      ["crm.setCrmSettingsKey", "CRM", () => cs.setCrmSettingsKey(c("CRM"), "chatToLead", true)],
      ["pos.updatePosPaymentSettings", "POS", () => pp.updatePosPaymentSettings(c("POS"), act, { deposit: { enabled: true }, ...N })],
      ["pos.updatePosIntentSettings", "POS", () => pp.updatePosIntentSettings(c("POS"), act, { qrExpiryMinutes: 20 })],
      ["pos.updatePosGeneralSettings", "POS", () => pg.updatePosGeneralSettings(c("POS"), act, { heldCartExpireDays: 9 })],
      ["hr.writeHrSettingsKeys", "HR", () => P.$transaction(async (tx: Any) => { await hr.lockHrSettings(tx, c("HR")); return hr.writeHrSettingsKeys(tx, c("HR"), { hrReports: { registerFullId: true } }); })],
    ];
    const bad: Any[] = [];
    for (const [name, k, run] of writers) {
      const before = await raw(SA[k]);
      const r = await run().catch((e: Any) => ({ err: String(e?.message ?? e) }));
      const after = await raw(SA[k]);
      if (r?.err || r?.ok === false) bad.push([name, "เขียนไม่สำเร็จ", r]);
      if (same(before, after)) bad.push([name, "ไม่ได้เขียนจริง (ข้อสอบไม่พิสูจน์อะไร)"]);
      if (!same(after.native, { enabled: true })) bad.push([name, "สวิตช์เปลี่ยน", after.native]);
    }
    chk("NSW-4.2", `บันทึกตั้งค่าผ่านตัวเขียนของโมดูลอื่น ${writers.length} ตัว — เขียนจริงและสวิตช์คงเดิม`, bad.length === 0, bad);
    const n = natives(await systems("owner", A));
    chk("NSW-2.7", "สวิตช์รายระบบแยกกัน: เปิด 5 ระบบได้ 5 แถว · ร้าน B ยังไม่มี", same(n, ["CRM:true", "HR:true", "KANBAN:true", "MEMBER:true", "POS:true"]) && natives(await systems("ownerB", B)).length === 0, n);
    // สั่งเปิดสวิตช์ (SQL เดียวกับ native-switch.mts) ระหว่างที่ตัวเขียน visibility รอล็อกแถวเดียวกัน ⇒ ต้องอ่านค่าใหม่หลังได้ล็อก ไม่เขียนก้อนเก่าทับ
    await P.$executeRaw`UPDATE "AppSystem" SET "settings" = "settings" - 'native' WHERE id = ${SA.MEMBER}`;
    let [waited, vr]: [boolean, Any] = [true, null];
    let run: Promise<unknown> = Promise.resolve();
    await P.$transaction(async (tx: Any) => {
      const [me] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid FROM "AppSystem" WHERE id = ${SA.MEMBER} FOR UPDATE`;
      run = vis.setSeesAllBranches(c("MEMBER"), act, false).then((r: Any) => (vr = r), (e: Any) => (vr = { err: String(e?.message ?? e) }));
      for (let i = 0; i < 40; i++) {
        const [w] = await P.$queryRaw`SELECT count(*)::int AS n FROM pg_stat_activity WHERE ${me.pid}::int = ANY(pg_blocking_pids(pid))`; // นอกธุรกรรม: ในธุรกรรมเดียวกันอ่านได้ภาพเดิม
        if (w.n > 0) break;
        if (i === 39) waited = false;
        await new Promise((r) => setTimeout(r, 250));
      }
      waited &&= vr === null;
      await tx.$executeRaw`UPDATE "AppSystem" SET "settings" = "settings" || '{"native":{"enabled":true}}'::jsonb, "updatedAt" = now() WHERE id = ${SA.MEMBER}`;
    }, { timeout: 30_000 });
    await run;
    const end = await raw(SA.MEMBER);
    chk("NSW-4.4", "สวิตช์เห็นสมาชิกทุกสาขาบันทึกชนกับการเปิดสวิตช์ native: รอล็อกจริง แล้วคงทั้งสองค่าและค่าของเรื่องอื่น", waited && vr?.previous === true && same(end.native, { enabled: true }) && end.member?.visibility?.allBranches === false && end.member?.privacy?.autoEraseYears === 3, { waited, vr, end });
  }
  // กันโค้ดในอนาคต: จุดที่เขียน AppSystem.settings ต้องเท่ากับชุดที่ไล่ตรวจแล้ว · ไม่มีไฟล์ใน src เขียนคีย์ native
  {
    const REVIEWED: Record<string, number> = {
      "lib/modules/crm/ai-bridges.ts": 2, "lib/modules/crm/portal.ts": 1, "lib/modules/crm/reports.ts": 3, "lib/modules/crm/settings.ts": 15, "lib/modules/crm/templates.ts": 2, "lib/modules/crm/tracking.ts": 2,
      "lib/modules/hr/settings-lock.ts": 1, "lib/modules/kanban/integrations.ts": 1, "lib/modules/member/notifications.ts": 1, "lib/modules/member/privacy.ts": 1, "lib/modules/member/reports.ts": 3, "lib/modules/member/reviews.ts": 2, "lib/modules/member/visibility.ts": 1,
      "lib/modules/point/service.ts": 1, "lib/modules/pos/ai-settings-actions.ts": 1, "lib/modules/pos/board-settings.ts": 1, "lib/modules/pos/chat-link.ts": 1, "lib/modules/pos/credit-settings.ts": 2, "lib/modules/pos/payment-settings.ts": 3, "lib/modules/pos/receipt-settings.ts": 2, "lib/modules/pos/settings-general.ts": 1,
    };
    const found: Record<string, number> = {};
    const nativeWord: string[] = [];
    for (const f of readdirSync("src", { recursive: true, encoding: "utf8" }).filter((x) => /\.tsx?$/.test(x))) {
      const s = readFileSync(`src/${f}`, "utf8");
      const calls = [...s.matchAll(/appSystem\s*\.(?:create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert)\(/g)].filter((m) => /\bsettings\b/.test(s.slice(m.index, m.index + 260).split(/;\s*\n/)[0]!)).length;
      const sql = [...s.matchAll(/(?:UPDATE|INSERT INTO)\s+"AppSystem"/g)].length;
      if (calls + sql) found[f] = calls + sql;
      if (/['"]native['"]\s*[,:]|'\{native|settings[^\n]{0,40}\bnative\s*:/.test(s) && /AppSystem|appSystem/.test(s)) nativeWord.push(f);
    }
    const diff = [...new Set([...Object.keys(found), ...Object.keys(REVIEWED)])].filter((f) => found[f] !== REVIEWED[f]).map((f) => `${f}: ตรวจแล้ว ${REVIEWED[f] ?? 0} พบ ${found[f] ?? 0}`);
    chk("NSW-4.3", "จุดเขียน AppSystem.settings ใน src เท่ากับชุดที่ไล่ตรวจแล้ว (เพิ่ม/ลด = ตรวจจุดใหม่ก่อนว่าคงคีย์ native แล้วแก้ตัวเลข)", diff.length === 0, diff, "MAJOR");
    chk("NSW-3.7", "ไม่มีโค้ดใน src ที่เขียนคีย์ native (มีแต่ตัวอ่าน src/lib/core/native-switch.ts)", nativeWord.filter((f) => f !== "lib/core/native-switch.ts").length === 0, nativeWord);
  }

  // ═══ NSW-5.9 เส้นของโมดูลอื่นเขียน settings ทับทั้งก้อนด้วยค่าที่อ่านไว้ก่อน ⇒ สคริปต์ต้องจับได้ ═══
  {
    /** รัน off พร้อมตัวเขียนทับ: เห็นคีย์ native หายเมื่อไร เขียนก้อนเก่ากลับ (ไม่เกิน `times` ครั้ง) */
    const clobbered = async (times: number, over: Record<string, string | undefined>) => {
      switchOn(A, "KANBAN");
      const stale = await raw(SA.KANBAN);
      // ร้าน A มีบอร์ดงานสองใบแล้ว (NSW-3.6) — นับเฉพาะใบที่ถูกเขียนทับ
      const rows = async () => (await audits()).filter((x) => x.targetId === SA.KANBAN).length;
      const n0 = await rows();
      const p = spawn("pnpm", [...ARGV, "set", A, "KANBAN", "off"], { env: env(over) });
      let out = "";
      let code: number | null | undefined;
      p.stdout.on("data", (d) => (out += d));
      p.stderr.on("data", (d) => (out += d));
      const end = new Promise<void>((ok) => p.on("close", (c) => { code = c; ok(); }));
      let hits = 0;
      while (code === undefined) {
        if (hits < times && (await raw(SA.KANBAN)).native === undefined) { await P.appSystem.update({ where: { id: SA.KANBAN }, data: { settings: stale } }); hits++; }
        await new Promise((r) => setTimeout(r, 150));
      }
      await end;
      return { code, hits, audits: (await rows()) - n0, native: (await raw(SA.KANBAN)).native, out };
    };
    const once = await clobbered(1, { NATIVE_SWITCH_VERIFY_MS: undefined }); // เวลารอจริง
    chk("NSW-5.9", "ถูกเขียนทับหนึ่งครั้งหลังสั่ง off: ตรวจซ้ำเจอ เขียนใหม่ จบที่ WebView · exit 0 · audit ทั้งสองครั้ง", once.hits === 1 && once.code === 0 && once.native === undefined && /ถูกเขียนทับ/.test(once.out) && once.audits === 2, once);
    const always = await clobbered(99, { NATIVE_SWITCH_VERIFY_MS: "4000" });
    chk("NSW-5.10", "ถูกเขียนทับทุกครั้ง: เขียนใหม่ครั้งเดียวแล้วหยุด · exit 6 พร้อมข้อความชัด ไม่รายงานว่าสำเร็จ", always.hits === 2 && always.code === 6 && same(always.native, { enabled: true }) && /ยังไม่เป็นค่าที่สั่ง/.test(always.out) && always.audits === 2, always);
  }

  // ═══ NSW-2.8 อ่านสวิตช์ล้ม = WebView ═══
  {
    const Client = createRequire(import.meta.url)("pg").Client.prototype as Any;
    const query = Client.query;
    let hits = 0;
    Client.query = function (this: Any, q: Any, v: Any, ...x: Any[]) {
      const text = `${typeof q === "string" ? q : q?.text} ${JSON.stringify([q?.values, v], (_k, y) => (typeof y === "bigint" ? String(y) : y))}`;
      if (/"AppSystem"/.test(text) && /settings/.test(text) && /native/.test(text)) {
        hits++;
        const err = new Error("QC: อ่านสวิตช์ล้ม");
        const cb = [v, ...x].find((y) => typeof y === "function"); // pg-pool เรียกแบบ callback
        if (!cb) return Promise.reject(err);
        setImmediate(cb, err);
        return undefined;
      }
      return query.call(this, q, v, ...x);
    };
    let r: Any;
    try { r = await systems("owner", A); } finally { Client.query = query; }
    const log = await P.opsEvent.count({ where: { tenantId: A, source: "native-switch" } });
    const back = natives(await systems("owner", A));
    chk("NSW-2.8", "อ่านสวิตช์ล้ม: รายการระบบยังตอบ 200 ครบทุกแถว ทุกระบบเป็น WebView · ลง log · หายแล้วกลับเป็น native", hits > 0 && back.length > 0 && r.status === 200 && r.j.items.length > FEATURES.length && natives(r).length === 0 && log === 1, { hits, back, st: r?.status, n: natives(r), log });
  }

  // ═══ NSW-6 ด่านเดิม ═══
  {
    const x = await systems("ownerB", A);
    await P.tenant.update({ where: { id: A }, data: { status: "SUSPENDED" } });
    const s = await systems("owner", A);
    await P.tenant.update({ where: { id: A }, data: { status: "ACTIVE" } });
    await P.membership.deleteMany({ where: { userId: who.staff!.id, tenantId: A } });
    const r = await systems("staff", A);
    chk("NSW-6", "ร้านถูกระงับ · คนถูกถอดจากร้าน · คนร้านอื่น = 403 ไม่มีรายการระบบ", [x, s, r].every((v) => v.status === 403 && !v.j?.items && !v.text.includes("native")), [x, s, r].map((v) => [v.status, cut(v.text, 80)]));
  }
  chk("NSW-5.7", "สคริปต์ไม่แตะสวิตช์ของร้านอื่นในฐาน", (await others()) === others0);

  /** รัน navSystems.ts + openSystem.ts ตัวจริง (มัดรวมด้วย esbuild · แทนเฉพาะ React/RN/เครือข่าย) */
  async function storeSuite() {
    const req = createRequire(import.meta.url);
    const { build } = createRequire(req.resolve("tsx"))("esbuild") as Any;
    const dir = `${process.cwd()}/apps/mobile/src`;
    const real: Record<string, string> = { "./navSystems": `${dir}/components/secretary/navSystems.ts`, "./openSystem": `${dir}/components/secretary/openSystem.ts`, "@/src/lib/native-systems": `${dir}/lib/native-systems.ts` };
    const out = await build({
      stdin: { contents: 'export * from "./navSystems"; export * from "./openSystem"; export { NATIVE_SYSTEMS } from "@/src/lib/native-systems";', resolveDir: `${dir}/components/secretary`, loader: "ts" },
      bundle: true, write: false, format: "cjs", platform: "node", logLevel: "silent",
      plugins: [{ name: "stub", setup(b: Any) {
        b.onResolve({ filter: /.*/ }, (a: Any) => (a.kind === "entry-point" ? undefined : real[a.path] ? { path: real[a.path] } : { path: a.path, namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, (a: Any) => ({ contents: `module.exports = stub(${JSON.stringify(a.path)})`, loader: "js" }));
      } }],
    });
    const any: Any = new Proxy(() => undefined, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "x" : any) });
    const reqs: { tenant: string; done: (items: Any[]) => Promise<void> }[] = [];
    const auth = { user: { id: "u1" }, activeTenantId: "A" };
    const went: Any[] = [];
    const focus: (() => void)[] = [];
    const appState: ((s: string) => void)[] = [];
    const effect = (cb: () => void) => void cb();
    const stubs: Record<string, Any> = {
      react: { useMemo: (f: Any) => f(), useCallback: (f: Any) => f, useEffect: effect, useSyncExternalStore: (_s: Any, g: Any) => g() },
      "react-native": { AppState: { addEventListener: (_e: string, f: Any) => { appState.push(f); return { remove() {} }; } } },
      "expo-router": { useRouter: () => ({ navigate: (x: Any) => went.push(x) }), useFocusEffect: (cb: Any) => { focus.push(cb); cb(); } },
      "@/src/lib/auth-context": { useAuth: () => auth },
      "@/src/lib/own-ai": { useOwnAi: () => process.env.QC_OWN_AI === "1" }, // ซ่อน AI: ค่าเริ่มต้น = ปิด (ค่าของระบบจริง) · QC_OWN_AI=1 = เปิด
      "@/src/api/secretary": { secGet: (_p: string, _q: Any, o: Any) => new Promise((ok) => reqs.push({ tenant: o?.tenantId, done: async (items) => { ok({ items, order: [] }); await new Promise((r) => setImmediate(r)); } })), secPut: async () => ({}), useZoneBadgeCounts: () => ({}) },
      "@/src/i18n": { useT: () => (k: string) => k },
      "@/src/theme/index": { useTheme: () => ({ c: any, scheme: "light" }), themePalette: () => ({ accent: "x" }) },
      "@/src/theme/custom": { MONO_ID: "mono" },
      "@/src/lib/custom-theme-store": { themeForSystem: () => ({ id: "mono" }), useThemeState: () => ({}) },
      "./BusinessSwitcherSheet": { useBusinessSwitcher: () => ({ close() {} }) },
    };
    const mod = { exports: {} as Any };
    new Function("module", "exports", "stub", out.outputFiles[0].text)(mod, mod.exports, (n: string) => { if (!stubs[n]) throw new Error(`ข้อสอบยังไม่มีตัวแทนของ ${n}`); return stubs[n]; });
    const S = mod.exports;
    S.NATIVE_SYSTEMS.KANBAN.ready = true; // ทดสอบเสมือนจอรวมแล้ว
    const kb = (t: string, on: boolean) => ({ key: `s-${t}`, kind: "system", code: "KANBAN", href: `/app/sys/${t}`, label: "บอร์ดงาน", badge: 0, ...(on ? { native: true } : {}) });
    const tap = (t: string) => { went.length = 0; S.useOpenSystem()(`/app/sys/${t}`, "KANBAN"); return went[0]?.pathname as string; };
    const labels = () => S.useNavTiles().tiles.filter((x: Any) => x.code === "KANBAN").map((x: Any) => x.href);
    const clock = Date.now;
    let now = clock();
    Date.now = () => now;
    const min = (n: number) => { now += n * 60_000; };
    try {
      S.useNavTiles(); // จอหนึ่งเปิดแล้ว mount ค้างใน Drawer ตลอดข้อสอบ
      const onFocus = focus[0]!;
      await reqs[0]?.done([kb("A", true)]);
      const first = tap("A");
      min(1); onFocus?.(); tap("A");
      const quiet = reqs.length;
      min(6); onFocus?.();
      const onF = reqs.length;
      await reqs[1]?.done([kb("A", false)]);
      chk("NSW-7.7", "จอที่ mount ค้าง: กลับมาอยู่หน้าหลังรายการเก่าเกิน 5 นาที = โหลดใหม่ เห็นสวิตช์ปิด · ภายใน 5 นาที focus/แตะไม่ยิงเพิ่ม", first === "/kanban" && quiet === 1 && onF === 2 && tap("A") === "/" && reqs.length === 2, { first, quiet, onF, n: reqs.length });
      min(6);
      const stale = tap("A");
      const onTap = reqs.length;
      tap("A"); // คำขอยังค้าง = ใช้คำขอเดิม
      const dup = reqs.length;
      await reqs[2]?.done([kb("A", true)]);
      chk("NSW-7.8", "แตะไอคอนเมื่อรายการเก่าเกิน 5 นาที = โหลดใหม่ (การแตะครั้งนั้นใช้ค่าที่มี · ครั้งถัดไปค่าใหม่) · แตะซ้ำไม่ยิงซ้อน", stale === "/" && onTap === 3 && dup === 3 && tap("A") === "/kanban", { stale, onTap, dup });
      min(6);
      for (const f of appState) f("active");
      chk("NSW-7.9", "กลับเข้าแอป: ตัวฟังตัวเดียว · รายการเก่า = โหลดใหม่หนึ่งครั้ง", appState.length === 1 && reqs.length === 4, { l: appState.length, n: reqs.length });
      // A (คำขอค้าง) → B (คำขอค้าง) → A แล้วคำตอบมาสลับลำดับ
      auth.activeTenantId = "B"; S.useNavTiles();
      auth.activeTenantId = "A"; S.useNavTiles();
      const waiting = tap("A"); // สลับกลับมา ค่าเก่าเชื่อไม่ได้จนเซิร์ฟเวอร์ตอบ
      const tenants = reqs.slice(3).map((x) => x.tenant).join();
      await reqs[4]?.done([kb("B", true)]);
      const mixed = [labels().join(), tap("A")];
      await reqs[3]?.done([kb("A", false)]);
      const a = [labels().join(), tap("A")];
      auth.activeTenantId = "B"; S.useNavTiles();
      const bWait = tap("B");
      await reqs[5]?.done([kb("B", true)]);
      const b2 = [labels().join(), tap("B")];
      chk("NSW-7.10", "สลับ A→B→A ขณะคำขอค้าง: คำขอระบุร้านของตัวเอง · คำตอบของ B ไม่ปนกับ A · ระหว่างรอ = WebView · จบที่ค่าของร้านที่เปิดอยู่", tenants === "A,B" && waiting === "/" && same(mixed, ["/app/sys/A", "/"]) && same(a, ["/app/sys/A", "/"]) && bWait === "/" && same(b2, ["/app/sys/B", "/kanban"]) && reqs[5]?.tenant === "B", { tenants, waiting, mixed, a, bWait, b2, n: reqs.length });
    } finally { Date.now = clock; }
  }

  // ═══ NSW-7 ฝั่งแอป (ตรรกะบริสุทธิ์) ═══
  {
    const M = (await import("../apps/mobile/src/lib/native-systems" as string).catch((e) => ({ err: String(e) }))) as Any;
    if (M.err) chk("NSW-7", "apps/mobile/src/lib/native-systems.ts", false, M.err);
    else {
      const row = (x: Any = {}) => ({ key: "s-abc123", kind: "system", code: "KANBAN", href: "/app/sys/abc123", label: "บอร์ดงาน", badge: 0, ...x });
      const REG = { KANBAN: { path: "/kanban", ready: true }, CRM: { path: "/crm", ready: false } };
      chk("NSW-7.1", "native: true + จออยู่ในทะเบียน ⇒ route native + systemId ของแถวนั้น", same(M.nativeRoute(row({ native: true }), REG), { pathname: "/kanban", params: { sys: "abc123" } }), M.nativeRoute(row({ native: true }), REG));
      const web = [row(), row({ native: false }), row({ native: "true" }), row({ native: 1 }), row({ native: true, code: "MEMBER" }), row({ native: true, code: "CRM" }), row({ native: true, code: "constructor" }), row({ native: true, href: "/app/u/shop" }), row({ native: true, href: "/app/sys/a/b" }), row({ native: true, href: "/app/sys/../x" }), row({ native: true, href: "https://x/app/sys/abc" }), undefined];
      const wrong = web.filter((r) => M.nativeRoute(r, REG) !== null);
      chk("NSW-7.2", "ไม่มีช่อง/false/ค่าเพี้ยน · ไม่มีในทะเบียน · จอยังไม่พร้อม · href ไม่ใช่ระบบแบบ feature ⇒ WebView", wrong.length === 0, wrong);
      const reg = M.NATIVE_SYSTEMS as Record<string, { path: string; ready: boolean }>;
      const missing = Object.entries(reg).filter(([, v]) => v.ready && !existsSync(`apps/mobile/app/(app)${v.path}/index.tsx`) && !existsSync(`apps/mobile/app/(app)${v.path}.tsx`)).map(([k]) => k);
      chk("NSW-7.3", "ทะเบียนจริง: มี KANBAN → /kanban · ทุกตัวที่ ready มีไฟล์จอในแอปรุ่นนี้", reg.KANBAN?.path === "/kanban" && missing.length === 0, { reg, missing });
      // สวิตช์ส่ง ?sys= ให้จอ — จอหน้าแรกของทุกระบบที่ ready ต้องอ่านค่านี้แล้วใช้จริง + มีทางถอยเปิดแบบเว็บ
      const src = (f: string) => (existsSync(f) ? readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, "") : "");
      const homes = Object.entries(reg).filter(([, v]) => v.ready).map(([k, v]) => ({ k, s: src(`apps/mobile/app/(app)${v.path}/index.tsx`) || src(`apps/mobile/app/(app)${v.path}.tsx`) }));
      const deaf = homes.filter(({ s }) => !/useLocalSearchParams<\{[^}]*\bsys\?: string/.test(s) || !/\bparams\.sys\b/.test(s)).map(({ k }) => k);
      chk("NSW-7.11", "จอหน้าแรกของทุกระบบที่ ready อ่าน ?sys= (ชื่อพารามิเตอร์เดียวกับที่ nativeRoute ส่ง)", homes.length > 0 && deaf.length === 0, deaf);
      if (reg.KANBAN?.ready) {
        const kb = "apps/mobile/src/features/kanban";
        const home = homes.find((x) => x.k === "KANBAN")!.s;
        // wire.ts ดึงโมดูลของแอป (เช่น "@/src/i18n" ผ่าน people.ts) ที่รันนอกแอปไม่ได้ ⇒ มัดรวมด้วย esbuild: ไฟล์ในโฟลเดอร์ (./x) ใช้ตัวจริง · ที่เหลือ (alias/แพ็กเกจ) เป็นตัวแทนเปล่า — ข้อนี้ใช้แค่ systemsShown ซึ่งเป็นฟังก์ชันล้วน
        const W = (await (async () => {
          try {
            const rq = createRequire(import.meta.url);
            const { build } = createRequire(rq.resolve("tsx"))("esbuild") as Any;
            const out = await build({
              entryPoints: [`${process.cwd()}/${kb}/wire.ts`], bundle: true, write: false, format: "cjs", platform: "node", logLevel: "silent",
              plugins: [{ name: "stub", setup(bd: Any) {
                bd.onResolve({ filter: /^[^./]/ }, (x: Any) => (x.kind === "entry-point" ? undefined : { path: x.path, namespace: "stub" }));
                bd.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "const p = new Proxy(function () {}, { get: () => p, apply: () => p }); module.exports = p;", loader: "js" }));
              } }],
            });
            const m: Any = { exports: {} };
            new Function("module", "exports", "require", out.outputFiles[0].text)(m, m.exports, rq);
            return m.exports;
          } catch (e) {
            return { err: String(e) };
          }
        })()) as Any;
        const two = [{ id: "s1" }, { id: "s2" }];
        const pick = W.err ? W.err : ["s2", null, "ร้านอื่น"].map((x) => W.systemsShown(two, x).map((y: Any) => y.id).join());
        const wired = [/const sys = one\(params\.sys\) \|\| null/.test(home), /key=\{`\$\{activeTenantId\}:\$\{sys \?\? ""\}`\}/.test(home), /only=\{sys\}/.test(home), /useHome\(\{ tenantId, sys: only,/.test(home), /homeApi\(tenantId, sys\)/.test(src(`${kb}/useHome.ts`)), /systemsShown\(await kanbanSystems\(tenantId\), sys\)/.test(src(`${kb}/api.ts`))];
        chk("NSW-7.12", "บอร์ดงาน: sys ไหลจาก URL ถึงรายการระบบที่โหลด (ใบเดียว) · เปลี่ยน sys = จอใหม่ · ไม่มี/ไม่ใช่ของร้านนี้ = ทุกใบ", same(pick, ["s2", "s1,s2", "s1,s2"]) && wired.every(Boolean), { pick, wired });
        const board = src("apps/mobile/app/(app)/kanban/b/[boardId].tsx");
        chk("NSW-7.13", "บอร์ดงาน: จอรายการบอร์ดและจอบอร์ดมี เปิดแบบเว็บ (useOpenAsWeb) ในเมนู ⋯", [home, board].every((s) => /<MoreBtn /.test(s) && /<WebMenuSheet [^>]*systemId=/.test(s)) && /useOpenAsWeb\(systemId\)/.test(src(`${kb}/WebMenu.tsx`)), "ไม่ครบ");
      }
      {
        // CRM (หลังจอชุดสอง): หน้าแรก /crm/n = "วันนี้" · จอดีลย้ายไป n/deals.tsx · ทั้งสามแท็บใช้ ?sys= จริง + มีทางถอย เปิดแบบเว็บ ในเมนู ⋯ · จอ CRM เดิมไม่ถูกแตะ (ยังอยู่ที่ /crm)
        const home = homes.find((x) => x.k === "CRM")?.s ?? "";
        const F = "apps/mobile/src/features/crm";
        const N = "apps/mobile/app/(app)/crm/n";
        const deals = src(`${N}/deals.tsx`);
        const cust = src(`${N}/customers.tsx`);
        const tab = (s: string, id: string) => new RegExp(`testID="crm\\.${id}\\.menu"[^>]*onPress=\\{\\(\\) => setMenu\\(true\\)\\}`).test(s) && /<WebMenuSheet [^>]*systemId=\{[^}]*systemId[^}]*\}/.test(s);
        const wired = [
          reg.CRM?.path === "/crm/n" && reg.CRM.ready,
          /key=\{`\$\{activeTenantId\}:\$\{one\(params\.sys\)\}`\}/.test(home) && /sys=\{one\(params\.sys\) \|\| null\}/.test(home) && /useHome\(tenantId, sys\)/.test(home),
          /const sys = one\(params\.sys\) \|\| null/.test(deals) && /key=\{`\$\{activeTenantId\}:\$\{sys \?\? ""\}`\}/.test(deals) && /useDeals\(tenantId, sys, owner\)/.test(deals),
          /sys=\{one\(params\.sys\) \|\| null\}/.test(cust) && /useHome\(tenantId, sys\)/.test(cust),
          /openIn\(/.test(src(`${F}/useDeals.ts`)),
          tab(home, "today") && tab(deals, "deals") && tab(cust, "customers"),
          /useOpenAsWeb\(systemId(?:, sub)?\)/.test(src(`${F}/WebMenu.tsx`)),
        ];
        const old = ["index", "tasks", "call-log", "scan-card"].filter((x) => !existsSync(`apps/mobile/app/(app)/crm/${x}.tsx`));
        const go = [M.nativeRoute(row({ code: "CRM", native: true })), M.nativeRoute(row({ code: "CRM" }))];
        chk("NSW-7.14", "CRM: เปิดสวิตช์ → /crm/n?sys= ใบนั้น · ไม่เปิด → WebView · แท็บวันนี้/ดีล/ลูกค้ามี เปิดแบบเว็บ ในเมนู ⋯ · จอเดิม 4 จอยังอยู่", wired.every(Boolean) && old.length === 0 && same(go, [{ pathname: "/crm/n", params: { sys: "abc123" } }, null]), { wired, old, go });
      }
      {
        // สมาชิก: เปิดสวิตช์ → /member?sys= ใบนั้น · เฉพาะชนิด MEMBER · ทางถอยเปิดแบบเว็บในเมนู ⋯ (การแตะจริงของเมนู = scripts/qc-member-entry.mts)
        const F = "apps/mobile/src/features/member";
        const home = homes.find((x) => x.k === "MEMBER")?.s ?? "";
        const hs = src(`${F}/Home.tsx`);
        const wired = [
          reg.MEMBER?.path === "/member" && reg.MEMBER.ready,
          /const (?:sys|asked) = params\.sys \?/.test(home) && /<MemberHome key=\{key\} \{\.\.\.nav\}/.test(home) && /<Wide key=\{key\} nav=\{nav\}/.test(home),
          /useMemberSystem\(sys\)/.test(hs),
          /useOpenAsWeb\(systemId\)/.test(hs) && /testID="member\.home\.menu"/.test(hs) && /testID=\{openWeb\.testID\}/.test(hs),
        ];
        const go = [M.nativeRoute(row({ code: "MEMBER", native: true })), M.nativeRoute(row({ code: "MEMBER" })), ...["POINT", "REWARD", "COUPON"].map((code) => M.nativeRoute(row({ code, native: true })))];
        chk("NSW-7.15", "สมาชิก: เปิดสวิตช์ → /member?sys= ใบนั้น · ไม่เปิด → WebView · แต้ม/รางวัล/คูปอง ยังเป็น WebView · จอใช้ ?sys= จริงและมี เปิดแบบเว็บ ในเมนู ⋯", wired.every(Boolean) && same(go, [{ pathname: "/member", params: { sys: "abc123" } }, null, null, null, null]), { wired, go });
      }
      const waiting = Object.entries(reg).filter(([, v]) => !v.ready && existsSync(`apps/mobile/app/(app)${v.path}/index.tsx`)).map(([k]) => k);
      if (waiting.length) console.log(`  ℹ️  จอมีแล้วแต่ทะเบียนยังปิด: ${waiting.join(", ")} — เปิดด้วย ready: true ใน apps/mobile/src/lib/native-systems.ts`);
      const items = [row({ native: true }), row({ key: "s-2", code: "CRM" })];
      const kA = "u1|tA";
      const plan = M.navLoadPlan;
      chk("NSW-7.4", "โหลดรายการระบบ: ยังไม่มีแคช = โหลด · เข้าร้านใหม่ที่มีแคช = โหลด + ตัดค่า native เก่าระหว่างรอ · แคชยังใหม่ = ไม่ยิง · แคชเก่า = โหลด",
        same(plan({ key: kA, current: null, at: undefined, now: 1000 }), { load: true, strip: false }) && same(plan({ key: kA, current: "u1|tB", at: 900, now: 1000 }), { load: true, strip: true }) && same(plan({ key: kA, current: kA, at: 900, now: 1000 }), { load: false, strip: false }) && same(plan({ key: kA, current: kA, at: 0, now: M.NAV_STALE_MS + 1 }), { load: true, strip: false }), "แผนไม่ตรง");
      const stripped = M.withoutNative(items);
      chk("NSW-7.5", "ตัดค่า native: ทุกแถวเป็น WebView · ช่องอื่นเดิม · ไม่แก้ของเดิมในที่", stripped.every((x: Any) => M.nativeRoute(x, REG) === null) && same(stripped, [row(), row({ key: "s-2", code: "CRM" })]) && items[0].native === true, stripped);
      chk("NSW-7.6", "เปิดแบบเว็บ: ได้หน้าระบบเดียวกันใน WebView (พาธผ่าน OPEN_PATH_RE) · id เพี้ยน = หน้าหลัก", same(M.webRoute(M.webSystemHref("abc123"), "9"), { pathname: "/", params: { open: "/app/sys/abc123", t: "9" } }) && M.webSystemHref("../x") === "/app" && M.webSystemHref("") === "/app", M.webSystemHref("../x"));
      chk("NSW-7.6b", "เปิดแบบเว็บไปหน้าย่อยของระบบเดียวกัน · หน้าย่อยเพี้ยน (.. · :// · ? · //) = หน้าหลักของระบบ · id เพี้ยน = หน้าหลักของร้าน", M.webSystemHref("abc123", "/settings") === "/app/sys/abc123/settings" && M.webSystemHref("abc123", "/reports/export") === "/app/sys/abc123/reports/export" && ["/../x", "//evil.com", "/a?b=1", "settings", "/a:b", "/a//b", ""].every((x) => M.webSystemHref("abc123", x) === "/app/sys/abc123") && M.webSystemHref("../x", "/settings") === "/app", M.webSystemHref("abc123", "//evil.com"));
      await storeSuite();
    }
  }
  void board;
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("native-switch")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 1500));
  for (const k of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("NSW-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native switch (B4/F3) =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
