// QC — จอบอร์ดงานของแอปคุยกับเซิร์ฟเวอร์ของสาขานี้ได้จริงทุกคำสั่ง (โครงการ native + API/MCP)
// ตัวเรียกของจอตัวจริง (apps/mobile/src/features/kanban/api.ts) → ประตูแอปตัวจริง (/api/mobile/v1) → ฐาน QC · แทนเฉพาะ token/ภาษา/เครือข่าย
//   🔴 ทุกคำขอวิ่งเข้า route ในโปรเซสนี้ — ไม่มีคำขอออกเน็ต (BASE_URL ของแอปคือ production)
// ร้านทดสอบ `qc-kbapp-<rand>` สร้างเองและลบเมื่อจบ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-kanban-app-live.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, 900);
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => {
  cks.push({ id, ok: !!ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-kbapp-${rand}`;
let tenantId = "";
const USERS: string[] = [];

/** มัดรวม api.ts ของจอ · แทน expo/session/i18n */
async function loadApp(): Promise<Any> {
  const req = createRequire(import.meta.url);
  const { build } = createRequire(req.resolve("tsx"))("esbuild") as Any;
  const root = `${process.cwd()}/apps/mobile`;
  const stubs: Record<string, string> = {
    "expo/fetch": "exports.fetch = () => { throw new Error('ข้อสอบไม่ใช้') };",
    "@/src/lib/session": "exports.getToken = async () => globalThis.__kb.token; exports.getTenantId = async () => null;",
    "@/src/i18n": "exports.getLang = () => 'th'; exports.useLang = () => 'th';",
    react: "exports.useCallback = (f) => f;",
  };
  const out = await build({
    stdin: { contents: 'export * from "./api"; export { usablePlace } from "./home";', resolveDir: `${root}/src/features/kanban`, loader: "ts" },
    bundle: true, write: false, format: "cjs", platform: "node", logLevel: "silent",
    plugins: [{ name: "app", setup(b: Any) {
      b.onResolve({ filter: /.*/ }, (a: Any) => {
        if (stubs[a.path]) return { path: a.path, namespace: "stub" };
        if (!a.path.startsWith("@/")) return undefined;
        return { path: [".ts", ".tsx"].map((x) => `${root}/${a.path.slice(2)}${x}`).find(existsSync) };
      });
      b.onLoad({ filter: /.*/, namespace: "stub" }, (a: Any) => ({ contents: stubs[a.path], loader: "js" }));
    } }],
  });
  const mod = { exports: {} as Any };
  new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, req);
  return mod.exports;
}

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const sysRoute = (await import("@/app/api/mobile/secretary/systems/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as { KANBAN_OPS: Any[] };
  const { KANBAN_APP_ACCESS } = (await import("@/lib/modules/kanban/api/app-access" as string)) as Any;
  const { matchOpIn } = (await import("@/lib/api/dispatch" as string)) as Any;

  tenantId = (await P.tenant.create({ data: { name: `QC KBAPP ${rand}`, slug: TAG } })).id;
  const [s1, s2] = [(await createSystem(tenantId, "KANBAN", `บอร์ดหนึ่ง ${rand}`)).id as string, (await createSystem(tenantId, "KANBAN", `บอร์ดสอง ${rand}`)).id as string];
  const mk = async (name: string, role: string) => {
    const u = await P.user.create({ data: { email: `${TAG}-${name}@qc.invalid`, name } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId, role, permissions: {}, unitAccess: [], acceptedAt: new Date() } });
    return { id: u.id as string, token: (await issueMobileToken(u.id, { userAgent: TAG })).token as string };
  };
  const owner = await mk("owner", "OWNER");
  const mate = await mk("mate", "MANAGER");

  // ═══ เครือข่ายปลอม → route จริง ═══
  type Hit = { what: string; status: number; sys: string | null; op: string | null; open: boolean; body: Any; meant?: boolean };
  const hits: Hit[] = [];
  (globalThis as Any).__kb = { token: owner.token };
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: Any = {}) => {
    if (typeof url !== "string" || !url.startsWith("https://shark.in.th/api/mobile/")) return real(url, init);
    await P.chatRateBucket.deleteMany({ where: { OR: USERS.map((x) => ({ key: { contains: x } })) } });
    const u = new URL(url);
    const r = new Request(`http://qc.local${u.pathname}${u.search}`, { method: init.method, headers: init.headers, body: init.body });
    if (u.pathname === "/api/mobile/secretary/systems") return sysRoute.GET(r);
    const path = u.pathname.replace("/api/mobile/v1/kanban/", "");
    if (path === u.pathname) throw new Error(`คำขอนอกประตูบอร์ดงาน: ${u.pathname}`);
    const segs = path.split("/").map(decodeURIComponent);
    const op = (matchOpIn(KANBAN_OPS, init.method, segs)?.op.id as string | undefined) ?? null;
    const res: Response = await gw[init.method](r, { params: Promise.resolve({ module: "kanban", path: segs }) });
    hits.push({ what: `${init.method} /${segs.map((x) => (/^c[a-z0-9]{20,}$/.test(x) ? "{id}" : x)).join("/")}`, status: res.status, sys: init.headers["X-Shark-System"] ?? null, op, open: !!op && op in KANBAN_APP_ACCESS.open, body: await res.clone().json().catch(() => null) });
    return res;
  }) as typeof fetch;

  const app = await loadApp();
  /** คำขอที่ตั้งใจให้ถูกปฏิเสธ → สถานะที่ได้ (ไม่นับใน KBAPP-4.3) */
  const refused = async (run: () => Promise<unknown>) => {
    const st = await run().then(() => "สำเร็จ", (e: Any) => e.status);
    hits.at(-1)!.meant = true;
    return st;
  };
  let n = 0;
  const key = () => `${TAG}-${++n}`;
  const at = (systemId: string) => ({ tenantId, systemId });
  const made = async (sys: string, name: string) => {
    const b = await P.kanbanBoard.create({ data: { tenantId, systemId: sys, name, visibility: "TENANT" } });
    const cols = [];
    for (const [i, c] of ["รอทำ", "กำลังทำ", "เสร็จแล้ว"].entries()) cols.push(await P.kanbanColumn.create({ data: { tenantId, systemId: sys, boardId: b.id, name: c, sortOrder: i, isDoneColumn: i === 2 } }));
    return { id: b.id as string, cols: cols.map((c) => c.id as string) };
  };
  const [b1, b2] = [await made(s1, "งานร้าน"), await made(s2, "งานคลัง")];
  const label = await P.kanbanLabel.create({ data: { tenantId, systemId: s1, boardId: b1.id, name: "ด่วน", color: "AMBER" } });

  // ═══ KBAPP-1 จอหน้าแรก + ?sys ═══
  const home = app.homeApi(tenantId, s2);
  const only = await home.systems();
  const every = await app.homeApi(tenantId).systems();
  const stray = await app.homeApi(tenantId, "ระบบของร้านอื่น").systems();
  chk("KBAPP-1.1", "?sys = ระบบนั้นใบเดียว · ไม่มี sys = ทุกใบ · sys ที่ไม่ใช่ของร้านนี้ (สลับร้านขณะจอค้าง) = ทุกใบ", only.length === 1 && only[0].id === s2 && every.length === 2 && stray.length === 2, { only, every, stray });
  const h1 = app.homeApi(tenantId, s1);
  const boards = await h1.boards(s1);
  chk("KBAPP-1.2", "รายการบอร์ดของแต่ละระบบไม่ปนกัน", boards.length === 1 && boards[0].id === b1.id && (await home.boards(s2)).map((x: Any) => x.id).join() === b2.id, boards);
  const place = { systemId: s1, boardId: b1.id, boardName: "งานร้าน", columnId: b1.cols[0]!, columnName: "รอทำ" };
  const due = new Date(Date.now() + 3 * 3600_000).toISOString();
  const task = await h1.create(place, { title: "งานจากแผ่นจดงาน", dueAt: due, assigneeUserId: owner.id, description: "ยาว 20 เมตร" }, key());
  const tasks = await h1.tasks(s1);
  chk("KBAPP-1.3", "จดงานลงบอร์ด → อยู่ในงานของฉัน", tasks.some((x: Any) => x.id === task.id), tasks);
  chk("KBAPP-1.4", "เซิร์ฟเวอร์รุ่นนี้ (K3b): งานเข้ารับรายละเอียดและเปิดคืนได้ — จอรู้เองจากคำตอบ", h1.canNote() === true && h1.canReopen() === true, [h1.canNote(), h1.canReopen()]);
  const [n1, n2] = [await h1.note(s1, "งานเข้าหนึ่ง", key()), await h1.note(s1, "งานเข้าสอง", key())];
  await h1.place(place, n1.id, key());
  await h1.dismiss(s1, n2.id, key());
  chk("KBAPP-1.5", "งานเข้า: จด · ลงบอร์ด · ทิ้ง → รายการว่าง", (await h1.inbox(s1)).length === 0);
  const { undoToken } = await h1.complete(s1, task.id, key());
  await h1.undo(s1, undoToken, key());
  chk("KBAPP-1.6", "ติ๊กเสร็จแล้วย้อนกลับ → งานกลับมา", (await h1.tasks(s1)).some((x: Any) => x.id === task.id));
  const counts = await h1.counts(s1);
  chk("KBAPP-1.7", "จำนวนค้างต่อบอร์ด (รุ่นนี้ใช้ overview)", counts[b1.id]?.open === 2, counts);
  const n3 = await h1.note(s1, "งานเข้ามีรายละเอียด", key(), "ใช้เชือก 20 เมตร");
  await h1.dismiss(s1, n3.id, key());
  const hidden = (await h1.inbox(s1)).length === 0;
  await h1.reopen(s1, n3.id, key());
  await h1.reopen(s1, n3.id, key()); // เปิดอยู่แล้ว = คืนตามเดิม
  const inbox = await h1.inbox(s1);
  (globalThis as Any).__kb.token = mate.token;
  const other = await refused(() => h1.reopen(s1, n3.id, key()));
  (globalThis as Any).__kb.token = owner.token;
  await h1.place(place, n3.id, key());
  const placed = await P.kanbanCard.findFirst({ where: { tenantId, title: "งานเข้ามีรายละเอียด" } });
  const late = await refused(() => h1.reopen(s1, n3.id, key()));
  chk("KBAPP-1.8", "งานเข้าที่ทิ้งแล้วเปิดคืนได้ รายละเอียดอยู่ครบ (เปิดซ้ำ = เดิม) · ลงบอร์ดแล้วรายละเอียดเป็นคำอธิบายการ์ด · คนอื่นเปิด = 404 · เป็นการ์ดแล้ว = 409", hidden && inbox.length === 1 && inbox[0].id === n3.id && inbox[0].note === "ใช้เชือก 20 เมตร" && String(placed?.description).includes("ใช้เชือก 20 เมตร") && other === 404 && late === 409, { hidden, inbox, other, late, description: placed?.description });

  // ═══ KBAPP-2 จอบอร์ด ═══
  const K = app.kanbanApi;
  const [c1, c2] = [await K.create(at(s1), b1.id, b1.cols[0], "การ์ดหนึ่ง", key()), await K.create(at(s1), b1.id, b1.cols[1], "การ์ดสอง", key())];
  const moved = await K.move(at(s1), c1.id, b1.cols[1], { beforeCardId: c2.id }, key());
  const board = await K.board(at(s1), b1.id);
  chk("KBAPP-2.1", "ลากการ์ดไปวางหน้าอีกใบ: เซิร์ฟเวอร์เก็บคอลัมน์และลำดับตามที่วาง", board.columns[1].cards.map((x: Any) => x.id).join() === `${c1.id},${c2.id}` && moved.placedAt === "between", { moved, b: board.columns.map((x: Any) => x.cards.map((k: Any) => k.title)) });
  const again = key();
  const [m1, m2] = [await K.move(at(s1), c1.id, b1.cols[1], { afterCardId: c2.id }, again), await K.move(at(s1), c1.id, b1.cols[1], { afterCardId: c2.id }, again)];
  chk("KBAPP-2.2", "ส่งคำสั่งย้ายซ้ำด้วยคีย์เดิม (เน็ตสะดุด) = ผลเดิม ไม่ล้ม", isDeepStrictEqual(m1, m2) && (await K.board(at(s1), b1.id)).columns[1].cards.at(-1).id === c1.id, [m1, m2]);
  chk("KBAPP-2.3", "สีป้าย + ชื่อผู้รับผิดชอบ", (await K.labels(at(s1), b1.id))[0]?.color === "AMBER" && (await K.people(at(s1), b1.id)).some((x: Any) => x.userId === owner.id));
  const wrong = await K.board(at(s2), b1.id).then(() => "ได้ข้อมูล", (e: Any) => e.status);
  chk("KBAPP-2.4", "บอร์ดของระบบหนึ่งเปิดด้วย sys ของอีกระบบไม่ได้", wrong === 404 || wrong === 403, wrong);

  // ═══ KBAPP-3 จอการ์ด (ทุกคำสั่งเขียน) ═══
  const w = app.cardWrites(() => at(s1), c1.id);
  await w.update({ title: "ชื่อใหม่", description: "บรรทัดหนึ่ง\nบรรทัดสอง" }, key());
  await w.setDue(due, key());
  await w.setPeople({ add: [owner.id, mate.id], remove: [], all: [owner.id, mate.id] }, key());
  await w.setLabels({ add: [label.id], remove: [], all: [label.id] }, key());
  await w.addChecklist("ขั้นตอน", key());
  const list = (await K.card(at(s1), c1.id)).checklists[0];
  await w.addStep(list.id, "ข้อหนึ่ง", key());
  await w.addStep(list.id, "ข้อสอง", key());
  const items = (await K.card(at(s1), c1.id)).checklists[0].items;
  await w.tickStep(items[0].id, true, key());
  await w.dropStep(items[1].id, key());
  await w.comment("เรียบร้อย", key());
  const card = await K.card(at(s1), c1.id);
  chk("KBAPP-3.1", "แก้ชื่อ รายละเอียด กำหนดส่ง คน ป้าย ขั้นตอน ความเห็น → อ่านกลับได้ครบ", card.title === "ชื่อใหม่" && card.text.includes("บรรทัดสอง") && card.dueAt === due && card.people.length === 2 && card.labels.join() === "ด่วน" && card.checklists[0].items.length === 1 && card.checklists[0].items[0].done && card.comments.length === 1, card);
  await w.move(b1.cols[0], {}, key());
  await w.complete(key());
  const done = (await K.card(at(s1), c1.id)).completedAt;
  const back = await w.reopen(key());
  const after = await K.card(at(s1), c1.id);
  chk("KBAPP-3.2", "ทำเสร็จ → เปิดคืน (K3b): การ์ดกลับคอลัมน์เดิมก่อนเสร็จ เวลาเสร็จถูกล้าง", done !== null && back !== null && back.changed === true && back.columnId === b1.cols[0] && back.completedAt === null && after.completedAt === null, { done, back, after: after.completedAt });
  await w.archive(key());
  const gone = (await K.card(at(s1), c1.id)).archived;
  await w.restore(key());
  chk("KBAPP-3.3", "เก็บเข้าคลัง → เอากลับ", gone === true && (await K.card(at(s1), c1.id)).archived === false);
  const who = await K.assignable(at(s1), b1.id);
  chk("KBAPP-3.4", "รายชื่อคนที่มอบงานได้", who.some((x: Any) => x.userId === owner.id), who);

  // ═══ KBAPP-4 ทุกคำขอ ═══
  const NEW = ["PATCH /cards/{id}/assignees", "PATCH /cards/{id}/labels", "POST /cards/{id}/reopen", "GET /boards/{id}/assignees"]; // K3 — เปิดแล้ว ต้องไม่ใช้ทางถอย
  const table = new Map<string, { op: string | null; open: boolean; st: Set<number> }>();
  for (const x of hits) { const o = table.get(x.what) ?? { op: x.op, open: x.open, st: new Set<number>() }; o.st.add(x.status); table.set(x.what, o); }
  for (const [what, o] of [...table].sort()) console.log(`     ${what.padEnd(38)} ${(o.op ?? "— (ใช้ทางถอย)").padEnd(26)} ${o.open ? "open" : "ไม่มี"}  ${[...o.st].join(",")}`);
  const missing = [...table].filter(([what, o]) => !o.open).map(([what]) => what);
  chk("KBAPP-4.1", "ทุกคำสั่งที่จอยิงเปิดอยู่ในประตูแอป (รวมคำสั่ง K3)", missing.length === 0, missing);
  const k3 = hits.filter((x) => NEW.includes(x.what));
  for (const x of hits.filter((h) => k3.includes(h) || h.what === "POST /inbox/{id}/reopen")) console.log(`     ↳ ${x.what} → ${x.status} ${cut(x.body).slice(0, 300)}`);
  chk("KBAPP-4.2", "คำสั่ง K3 ทั้งสี่ผ่านประตูแอปได้จริง (2xx ทุกครั้ง) — จอไม่ต้องใช้ทางถอย", NEW.every((what) => k3.some((x) => x.what === what)) && k3.every((x) => x.op !== null && x.status >= 200 && x.status < 300), k3);
  const failed = hits.filter((x) => x.status >= 400 && !x.meant && !(x.sys === s2 && x.what === "GET /boards/{id}"));
  chk("KBAPP-4.3", "ไม่มีคำขออื่นถูกปฏิเสธเลย", hits.length > 30 && failed.length === 0, failed);
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name} ${(e as Any).status ?? ""} ${(e as Any).detail ?? ""} …${e.message.slice(-500)} ${e.stack?.split("\n").slice(1, 5).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 1500));
  for (const k of USERS) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (tenantId) {
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" = '${tenantId}')`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${tenantId}'`)); left = await dirty(); }
    await del(() => P.tenant.delete({ where: { id: tenantId } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const still = (await P.tenant.count({ where: { id: tenantId } })) + (await P.user.count({ where: { id: { in: USERS } } }));
    chk("KBAPP-CLEAN", "เก็บกวาดครบ", left.length === 0 && still === 0, `${left.join(" ")} ${still}`);
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC kanban app live =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
