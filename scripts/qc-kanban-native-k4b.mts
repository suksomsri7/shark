// QC — บอร์ดงาน ใบ K4b: ข้อมูลสมาชิกบอร์ดทางคีย์ API — ไม่มีอีเมล/เบอร์ในทุกชนิดคีย์ · เห็นเฉพาะบอร์ดที่คนออกคีย์เปิดได้ ณ เวลาที่เรียก (นอกนั้น = ไม่มีบอร์ดนั้น)
// เกณฑ์: ledger/native-plan/kanban-briefs/K4b.md · บันทึก + ตารางทางออก: K4b-notes.md · ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K4B-*` ที่สร้างเองและลบเมื่อจบ · ไม่ขึ้นกับเวลาของวัน
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps --db-wait 600 qc qc-kanban-native-k4b · เฉพาะหัวข้อ: K4B_ONLY=1,2
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
// ไม่มีอะไรออกนอกเครื่อง: อีเมล/push/เว็บฮุคถูกดักทั้งหมด
const pushed: { to: string; text: string }[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: unknown, o?: { body?: unknown }) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.startsWith("https://exp.host/")) { const b = JSON.parse(String(o?.body)) as Any[]; for (const x of b) pushed.push({ to: x.to, text: JSON.stringify(x) }); return new Response(JSON.stringify({ data: b.map(() => ({ status: "ok" })) }), { status: 200 }); }
  if (u.startsWith("https://api.resend.com/")) return new Response("{}", { status: 200 });
  return realFetch(url as Any, o as Any);
}) as typeof fetch;

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
/** `K4B_ONLY=1,3` = เฉพาะหัวข้อนั้น (รอบบั๊กจงใจ) */
const ONLY = process.env.K4B_ONLY?.split(",");
const section = async (id: string, title: string, run: () => Promise<void>) => {
  if (ONLY && !ONLY.includes(id)) return;
  console.log(`\n── ${id} ${title} ──`);
  try { await run(); } catch (e) { chk(`NK4B-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k4b")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k4b-${rand}`;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
type Res = { status: number; data: Any; code?: string; msg?: string; text: string };

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as { KANBAN_OPS: Any[] };

  // ═══ ร้าน · คน ═══
  const { phonePlaceholderEmail } = (await import("@/lib/core/phone-auth" as string)) as Any;
  const mkShop = async (k: string) => { const t = (await P.tenant.create({ data: { name: `SEC-K4B-${k} ${rand}`, slug: `${TAG}-${k}` } })).id as string; TENANTS.push(t); return { t, sys: (await createSystem(t, "KANBAN", `บอร์ดงาน ${rand}`)).id as string }; };
  const { t: T, sys: SYS } = await mkShop("a"); const Z = await mkShop("z");
  const A = { tenantId: T, systemId: SYS };
  const unit = async (n: number) => (await P.businessUnit.create({ data: { tenantId: T, name: `สาขา ${n} ${rand}`, type: "SHOP", slug: `${TAG}-u${n}` } })).id as string;
  const [U1, U2] = [await unit(1), await unit(2)];
  const ALL = Object.fromEntries([...new Set(KANBAN_OPS.map((o) => o.action as string))].map((a) => [a, true]));
  const mail = (k: string) => `mail${rand}${k}@qc.invalid`;
  const num = (i: number) => `8${String((parseInt(rand, 16) + i) % 100_000_000).padStart(8, "0")}`;
  const fake = [0, 1, 2].map((i) => phonePlaceholderEmail(`+66${num(i)}`) as string);
  const uid = {} as Record<string, string>; const tok = {} as Record<string, string>; const emailOf = {} as Record<string, string>;
  const mk = async (k: string, name: string | null, o: { email?: string; role?: string; permissions?: Any; unitAccess?: string[]; tenant?: string } = {}) => {
    emailOf[k] = o.email ?? mail(k);
    const u = (await P.user.create({ data: { email: emailOf[k], name, ...(o.email ? { prefs: { pendingEmail: mail("pend") } } : {}) } })).id as string; USERS.push(u); uid[k] = u;
    await P.membership.create({ data: { userId: u, tenantId: o.tenant ?? T, role: o.role ?? "STAFF", permissions: o.permissions ?? ALL, unitAccess: o.unitAccess ?? [], acceptedAt: new Date() } });
    tok[k] = (await issueMobileToken(u, { userAgent: TAG })).token;
  };
  await mk("owner", `เจ้าของ ${rand}`, { role: "OWNER", permissions: {} });
  await mk("adm", `ผู้ดูแล ${rand}`); // อยู่ในบอร์ดลับ
  await mk("off", `คนนอก ${rand}`); // สิทธิ์ครบเท่า adm แต่ไม่อยู่ในบอร์ดลับ
  await mk("rm", `คนถูกถอด ${rand}`); await mk("gone", `คนลาออก ${rand}`);
  await mk("noperm", `คนไม่มีสิทธิ์ ${rand}`, { permissions: {} }); // มีชื่อในบอร์ด แต่เว็บเปิดบอร์ดงานไม่ได้
  await mk("mgr1", `ผู้จัดการก ${rand}`, { role: "MANAGER", unitAccess: [U1] }); await mk("mgr2", `ผู้จัดการข ${rand}`, { role: "MANAGER", unitAccess: [U2] });
  // สมัครด้วยเบอร์: ไม่มีชื่อ · มีชื่อ · ชื่อเป็นอีเมลแทนตัวเอง
  await mk("pn", null, { email: fake[0] }); await mk("pk", `มานี ${rand}`, { email: fake[1] }); await mk("pm", fake[2]!, { email: fake[2] });
  await mk("zo", `เจ้าของร้านอื่น ${rand}`, { role: "OWNER", permissions: {}, tenant: Z.t });
  const PHONE = ["pn", "pk", "pm"];
  /** อีเมลหรือเบอร์ของใครก็ตามในคำตอบ */
  const contact = (s: string) => [...[0, 1, 2].map(num), `mail${rand}`, "@qc.invalid", "@phone.shark.in.th"].filter((x) => s.toLowerCase().includes(x));

  // ═══ บอร์ด ═══
  const mkBoard = async (name: string, o: Any = {}, at = A) => {
    const b = await P.kanbanBoard.create({ data: { ...at, name: `${name} ${rand}`, visibility: "PRIVATE", cardNoSeq: 100_000, ...o } });
    const col = (await P.kanbanColumn.create({ data: { ...at, boardId: b.id, name: "รอทำ", position: "a0" } })).id as string;
    return { id: b.id as string, col };
  };
  const SEC = await mkBoard("บอร์ดลับ"); const OPEN = await mkBoard("บอร์ดร้าน", { visibility: "TENANT" }); const UB = await mkBoard("บอร์ดสาขา", { unitId: U1 }); const ZB = await mkBoard("บอร์ดร้านอื่น", {}, { tenantId: Z.t, systemId: Z.sys });
  const NONE = "cnotexist0000000000000000";
  const IN = ["adm", "rm", "gone", "noperm", ...PHONE];
  const seat = (b: string, k: string, role = "EDITOR") => P.kanbanBoardMember.create({ data: { tenantId: T, boardId: b, userId: uid[k], role } });
  const now = Date.now(); let no = 0;
  const act = (b: string, o: Any) => P.kanbanActivity.create({ data: { tenantId: T, boardId: b, createdAt: new Date(now - 60_000 + ++no * 1000), ...o } });
  const mkCard = async (b: { id: string; col: string }, title: string, o: Any = {}) => { no++; return (await P.kanbanCard.create({ data: { ...A, boardId: b.id, columnId: b.col, title, position: `b${String(no).padStart(6, "0")}V`, cardNo: no, startAt: new Date(now - 7_200_000), dueAt: new Date(now - 3_600_000), ...o } })).id as string; };
  const CARD = await mkCard(SEC, "งานลับ");
  for (const k of IN) {
    await seat(SEC.id, k, k === "adm" ? "ADMIN" : "EDITOR"); await seat(OPEN.id, k, k === "adm" ? "ADMIN" : "EDITOR");
    for (const b of [SEC.id, OPEN.id]) await act(b, { actorUserId: uid.adm, type: "MEMBER_ADDED", data: { userId: uid[k], role: "EDITOR" } });
    await act(SEC.id, { cardId: CARD, actorUserId: uid.adm, type: "CARD_UPDATED", data: { fields: ["title"] } });
  }
  await seat(UB.id, "pk"); await act(SEC.id, { actorUserId: uid.adm, type: "MEMBER_ROLE_CHANGED", data: { userId: uid.rm, from: "VIEWER", to: "EDITOR" } }); await act(SEC.id, { actorUserId: uid.adm, type: "MEMBER_REMOVED", data: { userId: uid.mgr2, role: "EDITOR" } });

  // ═══ คีย์ · ผู้เรียก ═══
  const RAW: Record<string, string> = {};
  const key = async (name: string, bundle: string, by: string | null, at = A) => { const k = await ak.createApiKey({ tenantId: at.tenantId }, `${TAG} ${name}`, { scopes: expandBundles([bundle]), systemId: at.systemId, ...(by ? { createdById: uid[by] } : {}) }); KEY_IDS.push(k.id); RAW[name] = k.rawKey as string; return name; };
  for (const b of ["read", "edit", "admin"]) for (const by of ["owner", "adm", "off"]) await key(`${b}:${by}`, `kanban-${b}`, by);
  for (const by of ["rm", "gone", "noperm", "mgr1", "mgr2"]) await key(`admin:${by}`, "kanban-admin", by);
  await key("admin:null", "kanban-admin", null); await key("read:null", "kanban-read", null);
  let seq = 0;
  const cool = async () => { for (const x of [...KEY_IDS, ...USERS]) await P.chatRateBucket.deleteMany({ where: { key: { contains: x } } }); };
  const go = (n: string) => async (method: string, path: string, body?: unknown): Promise<Res> => {
    await cool();
    const headers: Record<string, string> = { authorization: `Bearer ${RAW[n] ?? tok[n]}`, "x-tenant-id": T, "x-shark-system": SYS };
    if (method !== "GET") headers["idempotency-key"] = `${TAG}-${++seq}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    const init = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
    const p = path.split("?")[0]!.split("/").filter(Boolean);
    const r: Response = RAW[n] ? await v1[method](new Request(`http://x/api/v1/kanban${path}`, init), { params: Promise.resolve({ path: p }) }) : await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, init), { params: Promise.resolve({ module: "kanban", path: p }) });
    const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* CSV */ }
    return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text };
  };
  const ok2 = (r: Res) => r.status >= 200 && r.status < 300;
  /** ทั้งคำตอบ ยกเว้นเลขคำขอซึ่งต่างกันทุกครั้ง */
  const bare = (r: Res) => { const { requestId: _id, ...rest } = JSON.parse(r.text) as Any; return { status: r.status, body: rest }; };
  const list = (n: string, b: string) => go(n)("GET", `/boards/${b}/members`);
  /** คำตอบต้องเท่ากับบอร์ดที่ไม่มีจริงทุกตัวอักษร */
  const asNone = async (n: string, b: string): Promise<[boolean, string, Any]> => { const [x, y] = [await list(n, b), await list(n, NONE)]; return [x.status === 404 && x.code === "not_found" && same(bare(x), bare(y)), n, [x.text, y.text]]; };
  const everyIn = (r: Res) => ok2(r) && same(r.data.map((x: Any) => x.userId).sort(), IN.map((k) => uid[k]).sort());
  const actorOf = async (k: string) => { const m = await P.membership.findFirst({ where: { userId: uid[k], tenantId: T } }); return { userId: uid[k]!, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }; };
  const web = async (k: string) => ({ ...A, actorUserId: uid[k]!, actor: await actorOf(k) });

  // ═══ 1 รูปคำตอบ ═══
  await section("1", "รายชื่อสมาชิกทางคีย์: ชื่อที่แสดง + รหัส + บทบาท เท่านั้น", async () => {
    const bad: Any[] = [];
    for (const n of ["read:owner", "edit:owner", "admin:owner", "read:adm", "edit:adm", "admin:adm"]) {
      const r = await list(n, SEC.id); const c = contact(r.text);
      if (!everyIn(r) || c.length || !r.data.every((x: Any) => same(Object.keys(x).sort(), ["name", "role", "tenantRole", "userId"]))) bad.push([n, r.status, c, r.text.slice(0, 500)]);
    }
    chk("NK4B-1.1", "คีย์ทั้งสามชุดสิทธิ์: ครบทุกคน ไม่มีช่องอีเมล ไม่มีอีเมล/เลขเบอร์ที่ใดในคำตอบ", bad.length === 0, bad);
    const r = await list("admin:owner", SEC.id); const nameOf = (k: string) => r.data?.find((x: Any) => x.userId === uid[k])?.name;
    chk("NK4B-1.2", "บัญชีที่สมัครด้วยเบอร์: มีชื่อ = ชื่อ · ไม่มีชื่อ/ชื่อเป็นอีเมลแทนตัว = คำแทน + ท้ายรหัส", nameOf("pk") === `มานี ${rand}` && ["pn", "pm"].every((k) => nameOf(k) === `พนักงานที่ยังไม่ตั้งชื่อ (${uid[k]!.slice(-4)})`), r.text);
    const app = await list("owner", SEC.id); const no = [await list("rm", SEC.id), await list("off", SEC.id)];
    chk("NK4B-1.3", "ประตูแอป: เท่าเดิม (ผู้ดูแลเห็น ไม่มีอีเมล · ผู้แก้ไข 403 · คนนอก 404)", everyIn(app) && contact(app.text).length === 0 && no[0]!.status === 403 && no[1]!.status === 404, [app.text, no.map((x) => x.status)]);
  });

  // ═══ 2 ตามสิทธิ์ของคนออกคีย์ ═══
  await section("2", "เห็นเฉพาะบอร์ดที่คนออกคีย์เปิดได้ ณ เวลาที่เรียก", async () => {
    const out: [boolean, string, Any][] = []; for (const n of ["read:off", "edit:off", "admin:off", "admin:noperm", "admin:null", "read:null"]) out.push(await asNone(n, SEC.id));
    chk("NK4B-2.1", "คนออกคีย์ไม่อยู่ในบอร์ดลับ · ไม่มีสิทธิ์บอร์ดงาน · คีย์ไม่มีคนออก = เหมือนไม่มีบอร์ดนั้นทุกตัวอักษร", out.every((x) => x[0]), out.filter((x) => !x[0]));
    const open = [await list("read:off", OPEN.id), await list("admin:off", OPEN.id), await list("admin:null", OPEN.id)];
    chk("NK4B-2.2", "บอร์ดที่ทั้งร้านเห็น: คีย์ของคนนอกบอร์ดและคีย์ไม่มีคนออกยังอ่านได้ ไม่มีอีเมล/เบอร์", open.every((r) => everyIn(r) && contact(r.text).length === 0), open.map((r) => r.text.slice(0, 300)));
    const [m1, m2] = [await list("admin:mgr1", UB.id), await asNone("admin:mgr2", UB.id)];
    chk("NK4B-2.3", "ผู้จัดการของสาขานั้นเห็นบอร์ดสาขา · ผู้จัดการสาขาอื่นไม่เห็น (กติกาเดียวกับเว็บ)", ok2(m1) && m1.data.length === 1 && m2[0], [m1.text, m2]);
    const pre = [await list("admin:rm", SEC.id), await list("admin:gone", SEC.id)];
    await P.kanbanBoardMember.deleteMany({ where: { boardId: SEC.id, userId: uid.rm } }); await P.membership.updateMany({ where: { userId: uid.gone, tenantId: T }, data: { acceptedAt: null } });
    const post = [await asNone("admin:rm", SEC.id), await asNone("admin:gone", SEC.id), await asNone("admin:gone", OPEN.id)];
    await seat(SEC.id, "rm"); await P.membership.updateMany({ where: { userId: uid.gone, tenantId: T }, data: { acceptedAt: new Date() } });
    const back = [await list("admin:rm", SEC.id), await list("admin:gone", SEC.id)];
    chk("NK4B-2.4", "ถูกถอดจากบอร์ด / ออกจากร้าน หลังออกคีย์ = ไม่เห็นทันที (ออกจากร้าน: บอร์ดร้านก็ไม่เห็น) · กลับเข้ามา = เห็นอีก", pre.every(ok2) && post.every((x) => x[0]) && back.every(ok2), [pre.map((r) => r.status), post, back.map((r) => r.status)]);
    await P.kanbanBoard.update({ where: { id: SEC.id }, data: { visibility: "TENANT" } }); const pub = await list("read:off", SEC.id); await P.kanbanBoard.update({ where: { id: SEC.id }, data: { visibility: "PRIVATE" } });
    chk("NK4B-2.5", "เปลี่ยนการมองเห็นของบอร์ด = คำตอบเปลี่ยนตามทันทีสองทิศ", ok2(pub) && (await asNone("read:off", SEC.id))[0], pub.text);
    const x = [await asNone("admin:owner", ZB.id), await asNone("admin:null", ZB.id)];
    chk("NK4B-2.6", "บอร์ดของร้านอื่น = ไม่มีบอร์ดนั้น", x.every((y) => y[0]), x);
    await P.kanbanBoard.update({ where: { id: SEC.id }, data: { status: "ARCHIVED", archivedAt: new Date() } }); const ar = [await asNone("admin:off", SEC.id), ok2(await list("admin:adm", SEC.id))]; await P.kanbanBoard.update({ where: { id: SEC.id }, data: { status: "ACTIVE", archivedAt: null } });
    chk("NK4B-2.7", "บอร์ดลับในคลัง: คนนอกยังได้คำตอบเดียวกับไม่มีบอร์ด · คนในยังอ่านได้", (ar[0] as Any)[0] && ar[1], ar);
  });

  // ═══ 3 คำสั่งเขียนสมาชิก (ไม่ปิด = เพิ่มคนออกคีย์เข้าบอร์ดเองแล้วอ่านได้) ═══
  await section("3", "เพิ่ม/เปลี่ยน/ถอดสมาชิกด้วยคีย์ของคนที่เปิดบอร์ดไม่ได้", async () => {
    const snap = async () => JSON.stringify(await P.kanbanBoardMember.findMany({ where: { boardId: SEC.id }, orderBy: { userId: "asc" }, select: { userId: true, role: true } })) + (await P.kanbanActivity.count({ where: { boardId: SEC.id } }));
    const before = await snap(); const out: Any[] = [];
    for (const n of ["admin:off", "admin:null"]) for (const [method, tail, body] of [["POST", "", { userId: uid.off, role: "ADMIN" }], ["PATCH", `/${uid.rm}`, { role: "VIEWER" }], ["PATCH", `/${uid.off}`, { role: "VIEWER" }], ["DELETE", `/${uid.rm}`, { confirm: true, reason: "ทดสอบ K4b" }]] as [string, string, Any][]) {
      const [x, y] = [await go(n)(method, `/boards/${SEC.id}/members${tail}`, body), await go(n)(method, `/boards/${NONE}/members${tail}`, body)];
      if (x.status !== 404 || !same(bare(x), bare(y))) out.push([n, method, x.text, y.text]);
    }
    chk("NK4B-3.1", "เหมือนไม่มีบอร์ดนั้นทุกตัวอักษร (แม้ระบุคนที่อยู่จริง) และไม่มีอะไรเปลี่ยนในฐาน", out.length === 0 && (await snap()) === before, out);
    const w = [await go("admin:adm")("POST", `/boards/${SEC.id}/members`, { userId: uid.mgr1, role: "VIEWER" }), await go("admin:adm")("PATCH", `/boards/${SEC.id}/members/${uid.mgr1}`, { role: "EDITOR" }), await go("admin:adm")("DELETE", `/boards/${SEC.id}/members/${uid.mgr1}`, { confirm: true, reason: "ทดสอบ K4b" }), await go("admin:off")("POST", `/boards/${OPEN.id}/members`, { userId: uid.mgr1, role: "VIEWER" })];
    chk("NK4B-3.2", "คนออกคีย์เปิดบอร์ดได้: เพิ่ม/เปลี่ยน/ถอดได้ตามเดิม ไม่มีอีเมล/เบอร์ในคำตอบ", w.every((r) => ok2(r) && contact(r.text).length === 0), w.map((r) => r.text));
    const ed = await go("edit:adm")("POST", `/boards/${SEC.id}/members`, { userId: uid.off }); chk("NK4B-3.3", "คีย์แก้ไขยังจัดการสมาชิกไม่ได้ (403)", ed.status === 403, ed.text);
    const { BOARD_SETTINGS_BUTTONS } = (await import("@/lib/modules/kanban/api/viewer-can" as string)) as Any; const was = BOARD_SETTINGS_BUTTONS.on; BOARD_SETTINGS_BUTTONS.on = true;
    let v: Any[] = []; try { v = [await go("admin:off")("GET", `/boards/${SEC.id}`), await go("admin:adm")("GET", `/boards/${SEC.id}`)].map((r) => r.data?.viewerCan?.manageMembers); } finally { BOARD_SETTINGS_BUTTONS.on = was; }
    chk("NK4B-3.4", "viewerCan.manageMembers (ตอนเปิดสวิตช์) บอกตรงกับผลจริง", same(v, [false, true]), v);
  });

  // ═══ 4 ประวัติบอร์ด ═══
  await section("4", "ประวัติบอร์ด: แถวเพิ่ม/เปลี่ยน/ถอดสมาชิก = รายชื่อสมาชิกอีกทาง", async () => {
    const all = async (n: string, b: string, take: number) => { const items: Any[] = []; let cursor: string | null = null; let st = 200; for (let i = 0; i < 80; i++) { const r: Res = await go(n)("GET", `/boards/${b}/activity?take=${take}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`); st = r.status; if (!ok2(r)) break; items.push(...r.data.items); cursor = r.data.nextCursor; if (!cursor) break; } return { st, items, text: JSON.stringify(items) }; };
    const member = (x: { items: Any[] }) => x.items.filter((i) => String(i.type).startsWith("MEMBER_")).length;
    const total = await P.kanbanActivity.count({ where: { boardId: SEC.id } }); const ofMember = await P.kanbanActivity.count({ where: { boardId: SEC.id, type: { in: ["MEMBER_ADDED", "MEMBER_ROLE_CHANGED", "MEMBER_REMOVED"] } } });
    const shut = []; for (const n of ["read:off", "admin:off", "admin:null"]) shut.push([n, await all(n, SEC.id, 100)] as const);
    const seated = IN.filter((k) => k !== "adm").map((k) => uid[k]!);
    chk("NK4B-4.1", "คีย์ของคนที่เปิดบอร์ดไม่ได้: ไม่มีแถวเรื่องสมาชิกและไม่มีรหัสสมาชิก · แถวอื่นครบเท่าเดิม", ofMember >= IN.length + 2 && shut.every(([, x]) => x.st === 200 && member(x) === 0 && x.items.length === total - ofMember && !seated.some((u) => x.text.includes(u))), shut.map(([n, x]) => [n, x.st, member(x), x.items.length, total, ofMember]));
    const paged = await all("read:off", SEC.id, 2); chk("NK4B-4.2", "ไล่ทีละหน้า: ไม่ซ้ำ ไม่ตกหล่น ไม่มีหน้าว่าง", same(paged.items.map((i) => i.id), shut[0]![1].items.map((i) => i.id)), [paged.items.length, shut[0]![1].items.length]);
    const full = [await all("read:adm", SEC.id, 100), await all("admin:owner", SEC.id, 100), await all("adm", SEC.id, 100)]; const open = [await all("read:off", OPEN.id, 100), await all("admin:null", OPEN.id, 100)];
    chk("NK4B-4.3", "คนออกคีย์เปิดบอร์ดได้ / แอป / บอร์ดร้าน: ยังเห็นแถวเรื่องสมาชิกครบ ไม่มีอีเมล/เบอร์", full.every((x) => member(x) === ofMember && contact(x.text).length === 0) && open.every((x) => member(x) >= IN.length && contact(x.text).length === 0), [...full, ...open].map((x) => [x.st, member(x), contact(x.text)]));
    const { listBoardActivity } = (await import("@/lib/modules/kanban/activity" as string)) as Any; const wb = await listBoardActivity(await web("adm"), SEC.id, { take: 200 });
    chk("NK4B-4.4", "หน้าเว็บ: ประวัติบอร์ดเท่าเดิม", member(wb) === ofMember && wb.items.length === total, [member(wb), wb.items.length]);
  });

  // ═══ 5 ทุกทางออก ═══
  await section("5", "ทุกคำสั่งอ่านในทะเบียน (รวมไฟล์ CSV) × คีย์/แอป/ผู้ช่วย + MCP + คำสั่งเขียน + เหตุการณ์", async () => {
    const HRS = (await createSystem(T, "HR", `งานบุคคล ${rand}`)).id as string; const CL = await P.kanbanChecklist.create({ data: { tenantId: T, cardId: CARD, title: "ขั้นตอน", position: "a0" } });
    for (const k of PHONE) {
      const u = uid[k]!; const name = k === "pk" ? `มานี ${rand}` : emailOf[k]!;
      await P.kanbanCardAssignee.create({ data: { cardId: CARD, userId: u, tenantId: T } }); await mkCard(SEC, `งานของ ${k}`, { createdById: u, assigneeUserId: u, assignees: { create: { userId: u, tenantId: T, assignedById: u } } });
      await P.kanbanChecklistItem.create({ data: { tenantId: T, checklistId: CL.id, text: `ขั้น ${k}`, position: `a${PHONE.indexOf(k)}`, assigneeUserId: u } });
      await P.kanbanComment.create({ data: { tenantId: T, cardId: CARD, authorUserId: u, body: `ฝาก @[${name}](${u}) ดูต่อ`, mentions: [u] } });
      await P.kanbanAttachment.create({ data: { tenantId: T, cardId: CARD, fileId: `${TAG}-${k}`, name: `ไฟล์ ${k}.png`, contentType: "image/png", bytes: 10, uploadedById: u } });
      await act(SEC.id, { cardId: CARD, actorUserId: u, type: "CARD_ASSIGNED", data: { userIds: [u] } }); await mkCard(SEC, `เก็บ ${k}`, { status: "ARCHIVED", archivedAt: new Date(), archivedById: u });
      await P.automationRule.create({ data: { ...A, boardId: SEC.id, name: `กฎ ${k}`, event: "kanban.card.created", kind: "RULE", actionType: "NOTIFY", scope: "KANBAN", conditions: [{ field: "assignee", op: "is", value: u }], actions: [{ type: "assign", params: { userId: u } }] } });
      const e = await P.hrEmployee.create({ data: { tenantId: T, systemId: HRS, name } }); await P.kanbanCardLink.create({ data: { ...A, cardId: CARD, linkType: "HR_EMPLOYEE", linkId: e.id } });
    }
    const iso = (d: number) => encodeURIComponent(new Date(now + d * DAY).toISOString()); const range = `from=${iso(-3)}&to=${iso(3)}`;
    const queryOf: Record<string, string> = { "boards.calendar": `${range}&includeExternal=true`, calendar: range, search: `q=${encodeURIComponent("งาน")}&take=50`, overview: "pageSize=100", "reports.export.csv": "kind=overdue" };
    const idOf = (o: Any) => (String(o.path).startsWith("/cards/") ? CARD : SEC.id);
    const http = (n: string) => async (o: Any) => { const r = await go(n)("GET", `${String(o.path).replace("{id}", idOf(o))}${queryOf[o.id] ? `?${queryOf[o.id]}` : ""}`); return { ok: ok2(r), text: r.text }; };
    const { userActor } = (await import("@/lib/ai/kanban-ops" as string)) as Any; const m = await actorOf("owner");
    const bot = { ...userActor(T, SYS, { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }, uid.owner), via: "assistant" };
    const viaBot = async (o: Any) => { try { const input = o.input ? o.input.parse(Object.fromEntries(new URLSearchParams(queryOf[o.id] ?? ""))) : undefined; return { ok: true, text: JSON.stringify(await o.handler({ actor: bot, params: { id: idOf(o) }, input, requestId: TAG })) ?? "" }; } catch (e) { return { ok: false, text: String(e) }; } };
    const GETS = KANBAN_OPS.filter((o) => o.method === "GET"); const PERSON = ["settings.notify.get", "settings.apiKeys.list"]; // สองตัวนี้ให้คนทำด้วยบัญชีตัวเองเท่านั้น
    const bad: Any[] = [], fail: Any[] = [], few: Any[] = [];
    for (const [n, call, no] of [["คีย์ผู้ดูแล:เจ้าของ", http("admin:owner"), PERSON], ["คีย์ผู้ดูแล:คนนอก", http("admin:off"), [...PERSON, "boards.members.list", "boards.access.preview"]], ["แอป", http("owner"), []], ["ผู้ช่วย", viaBot, PERSON]] as [string, (o: Any) => Promise<{ ok: boolean; text: string }>, string[]][]) {
      let named = 0; for (const o of GETS) { const r = await call(o); if (!r.ok && !no.includes(o.id)) fail.push([n, o.id, r.text.slice(0, 160)]); const c = contact(r.text); if (c.length) bad.push([n, o.id, c]); if (r.text.includes(`มานี ${rand}`)) named++; }
      if (named < 15) few.push([n, named]); // ตัวคุมบวก: คนกลุ่มนี้อยู่ในคำตอบจริง
    }
    chk("NK4B-5.1", `${GETS.length} คำสั่งอ่าน × 4 ผู้เรียก: ไม่มีอีเมล/เลขเบอร์ของใครเลย · ตอบสำเร็จครบ`, bad.length === 0 && fail.length === 0 && few.length === 0, { bad, fail, few });
    const mcp = (await import("@/app/api/v1/mcp/route" as string)) as Any; await P.apiKey.updateMany({ where: { id: { in: KEY_IDS } }, data: { mcpEnabledAt: new Date() } });
    const rpc = async (method: string, params: Any) => { await cool(); const r = (await mcp.POST(new Request("http://localhost/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${RAW["admin:owner"]}`, "x-shark-system": SYS, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }))) as Response; return { st: r.status, text: await r.text() }; };
    const d = await rpc("tools/call", { name: "kanban_card_detail", arguments: { cardId: CARD } }); const tl = await rpc("tools/list", {});
    chk("NK4B-5.2", "MCP จริงด้วยคีย์: การ์ดมีชื่อคน ไม่มีอีเมล/เบอร์ · ไม่มีเครื่องมืออ่านรายชื่อสมาชิก/ประวัติบอร์ด", d.st === 200 && d.text.includes(`มานี ${rand}`) && contact(d.text).length === 0 && tl.st === 200 && tl.text.includes("kanban_card_detail") && !/kanban_list_board_members|kanban_board_activity/.test(tl.text), [d, tl.text.slice(0, 300)]);
    const since = new Date(Date.now() - 1000); const w: Any[] = [];
    for (const n of ["admin:owner", "owner"]) for (const [method, path, body] of [["PUT", `/cards/${CARD}/assignees`, { userIds: n === "owner" ? PHONE.map((k) => uid[k]) : [uid.pk] }], ["POST", `/cards/${CARD}/comments`, { body: `ถึง @[${fake[2]}](${uid.pm})` }], ["POST", `/boards/${SEC.id}/members`, { userId: uid.pn, role: "VIEWER" }]] as [string, string, Any][]) { const r = await go(n)(method, path, body); w.push([n, path.split("/").pop(), r.status, contact(r.text)]); }
    const ev = (await P.outboxEvent.findMany({ where: { tenantId: T, createdAt: { gte: since } }, select: { type: true, payload: true } })) as Any[]; const nt = (await P.appNotification.findMany({ where: { tenantId: T, createdAt: { gte: since } }, select: { title: true, body: true } })) as Any[];
    chk("NK4B-5.3", "คำตอบของคำสั่งเขียน · เหตุการณ์ในคิว (ต้นทางเว็บฮุค) · ใบแจ้ง: ไม่มีอีเมล/เบอร์", w.every((x) => x[2] < 300 && x[3].length === 0) && ev.length > 0 && nt.length > 0 && [...ev, ...nt].every((x) => contact(JSON.stringify(x)).length === 0), [w, ev, nt]);
  });

  // ═══ 6 หน้าเว็บ + สิ่งที่ตั้งใจไม่แตะ ═══
  await section("6", "หน้าเว็บเท่าเดิม · คำสั่งอ่านบอร์ด/การ์ดด้วยคีย์ยังใช้กติกาเดิม (รอเจ้าของตัดสิน)", async () => {
    const SV = (await import("@/lib/modules/kanban/members" as string)) as Any; const rows = (await SV.listMembers(await web("adm"), SEC.id)) as Any[]; const no = await SV.listMembers(await web("off"), SEC.id).then(() => "ได้", (e: Any) => e.name);
    chk("NK4B-6.1", "หน้าตั้งค่าบอร์ดของผู้ดูแล: ยังเห็นอีเมลทุกคนตามเดิม · คนนอกยังไม่พบบอร์ด", IN.every((k) => rows.find((x) => x.userId === uid[k])?.email === emailOf[k]) && no === "KanbanNotFoundError", [rows, no]);
    const r = [await go("read:off")("GET", `/boards/${SEC.id}`), await go("read:off")("GET", `/cards/${CARD}`), await go("read:off")("GET", "/boards")];
    chk("NK4B-6.2", "ตรึงของเดิม (D18): คีย์ของคนนอกยังอ่านบอร์ดลับ/การ์ด/รายการบอร์ดได้ — ใบนี้ปิดเฉพาะข้อมูลสมาชิก", r.every(ok2) && r[2]!.data.some((b: Any) => b.id === SEC.id), r.map((x) => x.status), "MINOR");
  });

  // ═══ R1: ทางอ้อมที่ผู้ตรวจอิสระรันพิสูจน์ (K4b-review.md F1–F5) ═══
  await section("7", "F1 ย้ายการ์ดไปบอร์ดลับ: ไม่บอกว่าใครเปิดบอร์ดนั้นได้/ไม่ได้", async () => {
    const ppl = ["adm", "off", "mgr1", "mgr2", "noperm", "pk"].map((k) => uid[k]!);
    const move = async (n: string, to: string) => { const c = await mkCard(OPEN, `เหยื่อ ${n}`, { assigneeUserId: ppl[0], assignees: { create: ppl.map((userId) => ({ userId, tenantId: T })) } }); return go(n)("POST", `/cards/${c}/move-to-board`, { boardId: to }); };
    const shut = [await move("edit:off", SEC.id), await move("admin:off", SEC.id), await move("admin:null", SEC.id)];
    chk("NK4B-7.1", "คนออกคีย์เปิดบอร์ดปลายทางไม่ได้: ย้ายได้ตามเดิม แต่ unseenAssignees = null และไม่มีรหัสคนในคำตอบ", shut.every((r) => ok2(r) && r.data.unseenAssignees === null && !ppl.some((u) => r.text.includes(u))), shut.map((r) => r.text));
    const open = [await move("edit:adm", SEC.id), await move("owner", SEC.id)]; const want = ["off", "mgr1", "mgr2", "noperm"].map((k) => uid[k]!).sort();
    chk("NK4B-7.2", "คนออกคีย์เปิดได้ / คนในแอป: ยังบอกครบตรงคนตามเดิม", open.every((r) => ok2(r) && same(r.data.unseenAssignees?.map((x: Any) => x.userId).sort(), want)), open.map((r) => r.text));
  });

  await section("8", "F2 เปลี่ยนการมองเห็น/สาขา และดูผลก่อนเปลี่ยน", async () => {
    const row = () => P.kanbanBoard.findUnique({ where: { id: SEC.id }, select: { name: true, visibility: true, unitId: true, color: true } }); const before = await row(); const out: Any[] = [];
    for (const [n, body] of [["admin:off", { visibility: "TENANT" }], ["admin:off", { unitId: U1 }], ["admin:off", { unitId: null }], ["admin:off", { name: "แอบเปลี่ยน", visibility: "TENANT" }], ["admin:mgr2", { unitId: U2 }], ["admin:null", { visibility: "TENANT" }]] as [string, Any][]) { const [x, y] = [await go(n)("PATCH", `/boards/${SEC.id}`, body), await go(n)("PATCH", `/boards/${NONE}`, body)]; if (x.status !== 404 || !same(bare(x), bare(y))) out.push([n, body, x.text, y.text]); }
    for (const q of ["", "?visibility=TENANT", `?unitId=${U1}`]) for (const n of ["admin:off", "admin:null"]) { const [x, y] = [await go(n)("GET", `/boards/${SEC.id}/access-preview${q}`), await go(n)("GET", `/boards/${NONE}/access-preview${q}`)]; if (x.status !== 404 || !same(bare(x), bare(y))) out.push([n, q, x.text, y.text]); }
    chk("NK4B-8.1", "คนออกคีย์เปิดบอร์ดไม่ได้ = เหมือนไม่มีบอร์ดนั้นทุกตัวอักษร ไม่มีอะไรเปลี่ยน (รวมชื่อที่ส่งมาด้วยกัน)", out.length === 0 && same(await row(), before), [out, await row()]);
    await P.kanbanBoard.update({ where: { id: SEC.id }, data: before });
    const nm = await go("admin:off")("PATCH", `/boards/${SEC.id}`, { color: "BLUE" }); await P.kanbanBoard.update({ where: { id: SEC.id }, data: before });
    const w = [await go("admin:adm")("GET", `/boards/${SEC.id}/access-preview?visibility=TENANT`), await go("admin:adm")("PATCH", `/boards/${SEC.id}`, { visibility: "TENANT" }), await go("admin:off")("PATCH", `/boards/${OPEN.id}`, { visibility: "TENANT" })]; await P.kanbanBoard.update({ where: { id: SEC.id }, data: before });
    chk("NK4B-8.2", "ชื่อ/สี/คำอธิบายยังเปลี่ยนได้ตามกติกาเดิม (D18) · คนออกคีย์เปิดบอร์ดได้ = เปลี่ยนการมองเห็นและดูผลก่อนได้ตามเดิม", ok2(nm) && w.every(ok2), [nm.text, w.map((r) => r.text)]);
    const { BOARD_SETTINGS_BUTTONS } = (await import("@/lib/modules/kanban/api/viewer-can" as string)) as Any; const was = BOARD_SETTINGS_BUTTONS.on; BOARD_SETTINGS_BUTTONS.on = true;
    let v: Any[] = []; try { v = [await go("admin:off")("GET", `/boards/${SEC.id}`), await go("admin:adm")("GET", `/boards/${SEC.id}`)].map((r) => [r.data?.viewerCan?.setVisibility, r.data?.viewerCan?.setUnit]); } finally { BOARD_SETTINGS_BUTTONS.on = was; }
    chk("NK4B-8.3", "viewerCan.setVisibility / setUnit (ตอนเปิดสวิตช์) ตรงกับผลจริง", same(v, [[false, false], [true, true]]), v);
  });

  await section("9", "F5 ปุ่ม/กฎแจ้งเตือนคนเดียว: ไม่บอกว่าเขาเปิดบอร์ดลับได้ไหม", async () => {
    const btn = async (k: string, broken = false) => (await P.automationRule.create({ data: { ...A, boardId: SEC.id, name: `ปุ่ม ${broken}`, event: "", kind: "CARD_BUTTON", actionType: "NOTIFY", scope: "KANBAN", conditions: [], actions: [{ type: "notify", params: { to: [uid[k]], message: "ดูหน่อย" } }, ...(broken ? [{ type: "move_column", params: { columnId: "cnocolumn000000000000000" } }] : [])] } })).id as string;
    const press = async (n: string, id: string) => go(n)("POST", `/automation/buttons/${id}/run`, { cardId: CARD });
    const res: Any[] = []; const ids: string[] = [];
    for (const n of ["admin:off", "admin:null"]) for (const broken of [false, true]) { const pair = []; for (const k of ["pk", "mgr2"]) { const id = await btn(k, broken); ids.push(id); const r = await press(n, id); const b = bare(r); if (b.body.data) { const { ruleId: _r, ...d } = b.body.data; b.body.data = d; } pair.push(b); } res.push([n, broken, same(pair[0], pair[1]), pair]); }
    chk("NK4B-9.1", "คำตอบของการกดปุ่มเท่ากันทุกตัวอักษรไม่ว่าแจ้งคนในหรือคนนอก (ทั้งตอนสำเร็จและตอนขั้นถัดไปล้ม)", res.every((x) => x[2]) && res.filter((x) => !x[1]).every((x) => x[3][0].status === 200 && x[3][0].body.data.skipped === null) && res.filter((x) => x[1]).every((x) => x[3][0].status === 422), res);
    const log = async (n: string) => { const r = await go(n)("GET", `/boards/${SEC.id}/automation/runs?take=100`); return ok2(r) ? r.data.items.filter((x: Any) => ids.includes(x.ruleId)) : r.text; };
    const [a, b] = [await log("admin:off"), await log("admin:adm")];
    chk("NK4B-9.2", "บันทึกการรัน: คีย์ของคนนอกไม่เห็นว่าขั้นไหนถูกข้าม (skippedSteps = null ทุกแถว) แต่ยังเห็นเหตุที่ล้ม", a.length === ids.length && a.every((x: Any) => x.skippedSteps === null && !/ข้าม/.test(x.detail ?? "")) && a.filter((x: Any) => x.status === "FAILED" && /การกระทำที่ 2/.test(x.detail)).length === 4, a);
    chk("NK4B-9.3", "คนออกคีย์เปิดบอร์ดได้: บันทึกและคำตอบของปุ่มบอกขั้นที่ข้ามตามเดิม", b.length === ids.length && b.filter((x: Any) => x.skippedSteps === true && /ข้าม/.test(x.detail)).length === 4, b);
    // ใบของกฎที่รอเช้า (K3y): ปล่อยให้ตัวส่งจริงปิดแถว แล้วคีย์ของคนนอกต้องแยก "ส่งแล้ว" กับ "ไม่ส่ง" ไม่ได้
    const mon = `${new Date(now + 7 * HOUR).toISOString().slice(0, 10)}T08:00:00+07:00`; const at = new Date(mon); const night: string[] = []; const nightRules: string[] = [];
    for (const k of ["pk", "mgr2"]) { const id = await btn(k); await P.automationRule.update({ where: { id }, data: { kind: "RULE", event: "kanban.card.created", name: "กฎเช้า" } }); nightRules.push(id); night.push((await P.automationRun.create({ data: { tenantId: T, ruleId: id, boardId: SEC.id, cardId: CARD, status: "OK", detail: "เลื่อนการกระทำที่ 1 (แจ้งเตือน) ไปส่งตอนเช้าของร้าน", scheduledAt: at, payload: { morningNotice: { at: at.toISOString(), steps: [{ step: 1 }], base: "", done: true } } } })).id); }
    const rows = async (n: string) => { const r = await go(n)("GET", `/boards/${SEC.id}/automation/runs?take=100`); return night.map((id) => { const { id: _i, ruleId: _r, createdAt: _c, ...x } = r.data.items.find((q: Any) => q.id === id); return x; }); };
    const wait = [await rows("admin:off"), await rows("admin:adm")]; const AU = (await import("@/lib/modules/kanban/automation" as string)) as Any; if (!/ruleIds/.test(String(AU.sweepScheduledRules)) || nightRules.length !== 2) throw new Error("ตัวกวาดจำกัดเฉพาะกฎของข้อสอบไม่ได้ — ไม่รัน (จะไปกวาดร้านอื่น)"); await AU.sweepScheduledRules(new Date(at.getTime() + 60_000), { ruleIds: nightRules }); /* 🔴 ฐานร่วม: เฉพาะกฎสองใบนี้ */ const after = [await rows("admin:off"), await rows("admin:adm")];
    chk("NK4B-9.5", "ใบของกฎที่รอเช้า: คีย์ของคนนอกเห็นสองแถวเหมือนกันทุกช่องทั้งก่อนและหลังเช้า (morningNotice = null) · คนที่เปิดบอร์ดได้เห็น ส่งแล้ว/ไม่ส่ง ตามเดิม", [wait[0], after[0]].every((x) => same(x![0], x![1]) && x!.every((q: Any) => q.morningNotice === null && q.skippedSteps === null && q.detail === null)) && same(wait[1]!.map((x: Any) => x.morningNotice), ["waiting", "waiting"]) && same(after[1]!.map((x: Any) => x.morningNotice), ["sent", "notSent"]), [wait, after]);
    const own = [await press("admin:adm", await btn("mgr2")), await press("admin:adm", await btn("pk"))]; chk("NK4B-9.4", "คนออกคีย์เปิดบอร์ดได้: `skipped` เป็นรายการตามเดิม", same(own.map((r) => r.data?.skipped?.length), [1, 0]), own.map((r) => r.text));
  });

  await section("10", "F3 เบอร์โทรปนในชื่อ", async () => {
    const d = `0${num(0)}`; const [x, y, z] = [d.slice(0, 3), d.slice(3, 6), d.slice(6)];
    const bad: Record<string, string> = { ล้วน: d, ขีด: `${x}-${y}-${z}`, สากล: `+66${num(0)}`, เลขไทย: d.replace(/\d/g, (c) => String.fromCharCode(0x0e50 + Number(c))), โทร: `โทร ${d}`, ชื่อหน้า: `นิด ${d}`, ชื่อหลัง: `${d} นิด`, ติดกัน: `นิด${d}`, tel: `tel:${d}`, ทับ: `${x}/${y}/${z}`, จุลภาค: `${x},${y}${z}`, แทนตัว: fake[0]!, คำว่าat: `66${num(0)} at phone`, ชื่อขีดไทย: `นิด ${x}-${y}-${z}`.replace(/\d/g, (c) => String.fromCharCode(0x0e50 + Number(c))), ล่องหน: `นิด ${[...d].join("​")}`, วงเล็บ: `นิด (${x}) ${y} ${z}`, ต่างชาติ: `Taro +81 90 ${z} 5678`, ปุ่มเลข: `นิด ${[...d].map((c) => `${c}️⃣`).join("")}` };
    const fine = ["สาขา 2", "ทีม 24", "ก้อง รุ่น 2570", "ช่าง A-12/34", "สมชาย 01/01/2570", "กะ 08:00-17:00", "รหัส 12345678", "นิด @ป่าตอง", "3BB 4G 5G ทีม 24 สาขา 7 ชั้น 11"];
    const CM = (await import("@/lib/modules/kanban/comments" as string)) as Any; const SV = (await import("@/lib/modules/kanban/members" as string)) as Any; const u = uid.pn!; const tag = `พนักงานที่ยังไม่ตั้งชื่อ (${u.slice(-4)})`;
    const c = await mkCard(OPEN, "งานชื่อ", { assigneeUserId: u, assignees: { create: { userId: u, tenantId: T } } });
    const seen = async (name: string) => { await P.user.update({ where: { id: u }, data: { name } }); const r = [await list("read:owner", OPEN.id), await go("read:off")("GET", `/boards/${OPEN.id}/assignees`), await list("owner", OPEN.id)].map((q) => q.data?.find((p: Any) => p.userId === u)?.name); const t = await go("read:owner")("GET", `/cards/${c}/detail`); const w = (await SV.listMembers(await web("adm"), OPEN.id)).find((p: Any) => p.userId === u)?.name; return { r, card: t.text, w }; };
    const leak: Any[] = [], lost: Any[] = [], webBad: Any[] = [];
    for (const [k, v] of Object.entries(bad)) { const s = await seen(v); if (!s.r.every((n) => n === tag) || s.card.includes(JSON.stringify(v).slice(1, -1))) leak.push([k, s.r]); if (s.w !== v) webBad.push([k, s.w]); }
    for (const v of fine) { const s = await seen(v); if (!s.r.every((n) => n === v) || !s.card.includes(v)) lost.push([v, s.r]); }
    await P.user.update({ where: { id: u }, data: { name: null } });
    chk("NK4B-10.1", `${Object.keys(bad).length} รูปที่มีเบอร์อยู่ในชื่อ = คำแทน + ท้ายรหัส (สมาชิก · คนให้เลือก · แอป · การ์ด)`, leak.length === 0, leak);
    chk("NK4B-10.2", "ชื่อที่มีเลขปกติ (สาขา ทีม ปี วันที่ เวลา รหัส 8 หลัก) ไม่ถูกแทน", lost.length === 0, lost);
    chk("NK4B-10.3", "หน้าเว็บ: ชื่อเดิมทุกรูป", webBad.length === 0, webBad);
    const cm = await go("admin:owner")("POST", `/cards/${c}/comments`, { body: `ฝาก @[นิด ${d}](${u})` }); const rd = await go("read:owner")("GET", `/cards/${c}/comments`); const raw = (await CM.listComments(await web("owner"), c))[0]?.body;
    chk("NK4B-10.4", "ชื่อที่พิมพ์ติดใน @[…] ของความเห็น: เบอร์ไม่ออก · ฐาน/เว็บเก็บตามที่พิมพ์", ok2(cm) && contact(cm.text + rd.text).length === 0 && rd.text.includes(tag) && raw === `ฝาก @[นิด ${d}](${u})`, [cm.text, rd.text, raw]);
    const HR = (await createSystem(T, "HR", `งานบุคคล2 ${rand}`)).id as string; const e = await P.hrEmployee.create({ data: { tenantId: T, systemId: HR, name: `นิด ${d}` } }); await P.kanbanCardLink.create({ data: { ...A, cardId: c, linkType: "HR_EMPLOYEE", linkId: e.id } }); const ln = await go("owner")("GET", `/cards/${c}/links`);
    chk("NK4B-10.5", "ชื่อในทะเบียนพนักงานที่ผูกกับการ์ด: เบอร์ไม่ออก", ok2(ln) && ln.text.includes(e.id) && contact(ln.text).length === 0, ln.text);
  });

  await section("11", "F4 ข้อความของกฎที่มี @[อีเมล/เบอร์](รหัส)", async () => {
    const text = `ฝาก @[${emailOf.adm}](${uid.adm}) และ @[นิด 0${num(0)}](${uid.pn}) และ @[มานี ${rand}](${uid.pk})`;
    const rid = (await P.automationRule.create({ data: { ...A, boardId: SEC.id, name: "กฎเก่า", event: "kanban.card.created", kind: "RULE", actionType: "NOTIFY", scope: "KANBAN", conditions: [], actions: [{ type: "notify", params: { to: [uid.adm], message: text } }, { type: "comment", params: { text } }] } })).id as string;
    const url = `/boards/${SEC.id}/automation/rules`; const r = [await go("read:off")("GET", url), await go("admin:owner")("GET", url), await go("owner")("GET", url), await go("admin:owner")("PATCH", `/automation/rules/${rid}`, { name: "กฎเก่า ๆ" })];
    const { runKanbanTool } = (await import("@/lib/ai/kanban-ops" as string)) as Any; const m = await actorOf("owner"); const t = JSON.stringify(await runKanbanTool(T, "kanban_list_rules", { boardId: SEC.id }, { systemId: SYS, viewer: { userId: uid.owner, membership: m } }));
    chk("NK4B-11.1", "รายการกฎ (คีย์ · แอป · เครื่องมือ) และคำตอบของการแก้กฎ: ไม่มีอีเมล/เบอร์ · รหัสคนและชื่อปกติยังอยู่", [...r.map((x) => (ok2(x) ? x.text : `mail${rand} ${x.text}`)), t].every((s) => contact(s).length === 0 && s.includes(uid.adm!) && s.includes(`@[มานี ${rand}](${uid.pk})`)), [...r.map((x) => [x.status, contact(x.text)]), contact(t), t.slice(0, 300)]);
    const AU = (await import("@/lib/modules/kanban/automation" as string)) as Any; const wb = (await AU.listRules(await web("owner"), await actorOf("owner"), SEC.id)).find((x: Any) => x.id === rid); const db = await P.automationRule.findUnique({ where: { id: rid } });
    chk("NK4B-11.2", "หน้าเว็บและฐาน: ข้อความเดิมทุกตัวอักษร", wb?.actions?.[0]?.params?.message === text && wb.sentence.includes(text) && db.actions[1].params.text === text, [wb, db?.actions]);
  });

  // ═══ R2: ใบเตือนกำหนดส่งออกเฉพาะเมื่อผู้รับเปิดบอร์ดได้ ⇒ "เตือนเมื่อไร" บนการ์ด = คำตอบว่าใครเปิดบอร์ดลับได้ (REPORT-R1 N1) ═══
  await section("12", "N1 เวลาที่เตือนบนการ์ด: ไม่บอกว่าใครเปิดบอร์ดลับได้", async () => {
    const RM = (await import("@/lib/modules/kanban/reminders" as string)) as Any; if (!/cardIds/.test(String(RM.sweepDueSoonReminders))) throw new Error("จำกัดการ์ดไม่ได้ ไม่รัน");
    const P1 = await mkBoard("บอร์ดของคนนอก"); await seat(P1.id, "off");
    const due = new Date(Date.now() + 30 * 60_000); // กำหนดส่งกับเวลาเตือนอิงนาฬิกาตอนรัน · ไม่ใช่งานซ้ำ จึงไม่รอเวลาเช้าของร้าน
    const soon = (b: { id: string; col: string }, k: string, title: string) => mkCard(b, title, { dueAt: due, reminderMinutesBefore: 60, assigneeUserId: uid[k], assignees: { create: { userId: uid[k], tenantId: T } } });
    const CAN = ["adm", "owner", "pk"]; const CANT = ["off", "mgr1", "noperm0"]; await mk("noperm0", `คนไม่มีสิทธิ์สอง ${rand}`, { permissions: {} }); await seat(SEC.id, "noperm0");
    const of: Record<string, string> = {}; for (const k of [...CAN, ...CANT]) of[k] = await soon(SEC, k, `เตือน ${k}`);
    const [srcP1, srcSec, ownP1] = [await soon(P1, "adm", "ต้นฉบับบอร์ดคนนอก"), await soon(SEC, "adm", "ต้นฉบับบอร์ดลับ"), await soon(P1, "off", "งานของคนนอก")];
    await mkCard(SEC, "สะท้อนเข้าบอร์ดลับ", { mirrorOfId: srcP1, dueAt: null, startAt: null }); const seatP1 = await mkCard(P1, "สะท้อนออกจากบอร์ดลับ", { mirrorOfId: srcSec, dueAt: null, startAt: null });
    const [moved, plain, busy] = [await soon(SEC, "adm", "จะย้ายออก"), await soon(OPEN, "adm", "งานบอร์ดร้าน"), await soon(SEC, "adm", "จะถูกแก้หลายแบบ")];
    const ids = [...Object.values(of), srcP1, srcSec, ownP1, moved, plain, busy];
    const rowsOf = async () => ((await go("edit:off")("GET", `/boards/${SEC.id}/cards`)).data as Any[]).filter((c) => ids.includes(c.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
    const stamp = async () => Object.fromEntries(((await P.kanbanCard.findMany({ where: { id: { in: ids } }, select: { id: true, updatedAt: true } })) as Any[]).map((c) => [c.id, c.updatedAt.toISOString()]));
    const [list0, stamp0] = [await rowsOf(), await stamp()];
    await RM.sweepDueSoonReminders(new Date(), { cardIds: ids });
    const swept = { list: await rowsOf(), stamp: await stamp() };
    const sent: Record<string, string | null> = Object.fromEntries(((await P.kanbanCard.findMany({ where: { id: { in: ids } }, select: { id: true, reminderSentAt: true } })) as Any[]).map((c) => [c.id, c.reminderSentAt?.toISOString() ?? null]));
    chk("NK4B-12.0", "ตัวคุมบวก: ตัวกวาดตัวจริงเตือนเฉพาะการ์ดของคนที่เปิดบอร์ดได้ (ต้นฉบับที่เปิดได้แค่ใบสะท้อนก็นับ)", CAN.every((k) => sent[of[k]!]) && CANT.every((k) => sent[of[k]!] === null) && [srcP1, srcSec, ownP1, moved, plain, busy].every((id) => sent[id]), sent);

    const at = (r: Res) => (ok2(r) && r.data && "reminderSentAt" in r.data ? r.data.reminderSentAt : `ไม่มีช่อง ${r.status} ${r.text.slice(0, 120)}`);
    const WAYS: [string, string, (n: string, id: string) => Promise<Res>][] = [
      ["1", "GET /cards/{id}", (n, id) => go(n)("GET", `/cards/${id}`)],
      ["2", "GET /cards/{id}/detail", (n, id) => go(n)("GET", `/cards/${id}/detail`)],
      ["3", "PATCH /cards/{id}", (n, id) => go(n)("PATCH", `/cards/${id}`, { reminderMinutesBefore: 60 })],
      ["4", "POST /cards/{id}/due", (n, id) => go(n)("POST", `/cards/${id}/due`, { dueAt: due.toISOString() })],
    ];
    for (const [no, way, call] of WAYS) {
      const readOnly = no < "3"; const bad: Any[] = [];
      for (const n of readOnly ? ["read:off", "edit:off", "admin:off", "admin:noperm", "admin:null"] : ["edit:off", "admin:off", "admin:null"]) for (const k of ["adm", "pk", "mgr1"]) { const v = at(await call(n, of[k]!)); if (v !== null) bad.push([n, k, v]); }
      chk(`NK4B-12.${no}a`, `${way}: คนออกคีย์เปิดบอร์ดไม่ได้ (หรือไม่รู้คนออก) = null ทุกใบ ไม่ว่าเตือนไปแล้วหรือยัง`, bad.length === 0, bad);
      const diff: Any[] = []; for (const n of ["edit:adm", "edit:owner", "adm", "owner"]) for (const k of ["adm", "off"]) { const v = at(await call(n, of[k]!)); if (v !== sent[of[k]!]) diff.push([n, k, v, sent[of[k]!]]); }
      for (const [n, id] of [["edit:off", plain], ["admin:null", plain], ["edit:off", ownP1]] as const) { const v = at(await call(n, id)); if (v !== sent[id]) diff.push([n, id, v, sent[id]]); }
      chk(`NK4B-12.${no}b`, `${way}: คนออกคีย์เปิดบอร์ดได้ / คนในแอป / บอร์ดร้าน = ค่าตามเดิม`, diff.length === 0, diff);
    }

    const hid: Any[] = [], shown: Any[] = [];
    for (const [, way, call] of WAYS) {
      for (const [n, id, why] of [["edit:off", srcP1, "ต้นฉบับบอร์ดตัวเอง มีใบสะท้อนในบอร์ดลับ"], ["edit:off", seatP1, "ใบสะท้อนในบอร์ดตัวเอง ต้นฉบับอยู่บอร์ดลับ"], ["edit:adm", srcP1, "เปิดได้แค่ใบสะท้อน"]] as const) { const v = at(await call(n, id)); if (v !== null) hid.push([way, n, why, v]); }
      for (const [id, want] of [[srcP1, sent[srcP1]], [seatP1, sent[srcSec]]] as const) { const v = at(await call("edit:owner", id)); if (v !== want) shown.push([way, v, want]); }
    }
    chk("NK4B-12.5", "การ์ดสะท้อน: ต้องเปิดได้ทั้งบอร์ดต้นฉบับและบอร์ดของใบสะท้อน · เปิดได้ครบ = ค่าตามเดิม", hid.length === 0 && shown.length === 0, { hid, shown });

    // T1: งานที่ทำต้องเท่ากัน ไม่งั้นเวลาตอบแยกใบที่เตือนแล้วได้ — นับการอ่านฐานของคำขอนั้นเอง (ไม่จับเวลา · งานพื้นหลังไม่ปน)
    const reads = new AsyncLocalStorage<string[]>(); const undo: (() => void)[] = []; const work: Any[] = [], extra: Any[] = []; let seen = 0;
    const { Prisma: PC } = (await import("@prisma/client" as string)) as Any;
    for (const model of (PC.dmmf.datamodel.models as Any[]).map((m) => `${m.name[0].toLowerCase()}${m.name.slice(1)}`).filter((m) => /^(kanban|membership$|user$)/.test(m))) for (const method of ["findMany", "findFirst", "findUnique", "findFirstOrThrow", "findUniqueOrThrow", "count"]) {
      const d = P[model]; const real = d?.[method]; if (typeof real !== "function") continue;
      d[method] = (...args: Any[]) => { reads.getStore()?.push(`${model}.${method}${/crossBoard/.test(JSON.stringify(args)) ? " ย้ายข้ามบอร์ด" : ""}`); return real.apply(d, args); }; undo.push(() => { d[method] = real; });
    }
    try {
      const trace = async (call: (n: string, id: string) => Promise<Res>, n: string, id: string) => { const list: string[] = []; const r = await reads.run(list, () => call(n, id)); return { ok: ok2(r), list: list.sort() }; };
      for (const [, way, call] of WAYS) {
        for (const n of way.startsWith("GET") ? ["read:off", "edit:off", "admin:null"] : ["edit:off", "admin:null"]) { const [x, y] = [await trace(call, n, of.adm!), await trace(call, n, of.mgr1!)]; seen += x.list.length; if (!x.ok || !y.ok || !same(x.list, y.list) || [...x.list, ...y.list].some((q) => q.startsWith("kanbanDigestSent")) || !x.list.some((q) => q.endsWith("ย้ายข้ามบอร์ด"))) work.push([way, n, x.list.length, y.list.length, x.list.filter((q) => /Digest|ข้ามบอร์ด/.test(q)), y.list.filter((q) => /Digest|ข้ามบอร์ด/.test(q))]); }
        for (const k of ["adm", "mgr1"]) { const a = await trace(call, "adm", of[k]!); if (!a.ok || a.list.length === 0 || a.list.some((q) => q.endsWith("ย้ายข้ามบอร์ด"))) extra.push([way, k, a]); }
      }
    } finally { for (const u of undo) u(); }
    chk("NK4B-12.11", "คีย์ของคนนอก: ใบที่เตือนแล้วกับยังไม่เตือนอ่านฐานชุดเดียวกันทุกครั้ง ด่านทำงานทั้งคู่ และไม่ดูหลักฐานใบเตือนเลย", work.length === 0 && seen > 0, [seen, work]);
    chk("NK4B-12.12", "คนในแอป: ไม่มีการอ่านฐานของด่านเพิ่ม", extra.length === 0, extra);

    const mv = await go("edit:off")("POST", `/cards/${moved}/move-to-board`, { boardId: OPEN.id }); const after = { off: [] as Any[], owner: [] as Any[] };
    for (const [, , call] of WAYS) { after.off.push(at(await call("edit:off", moved))); after.owner.push(at(await call("edit:owner", moved))); }
    chk("NK4B-12.6", "ย้ายการ์ดจากบอร์ดลับออกมาบอร์ดที่ตัวเองเปิดได้หลังเตือนแล้ว: ยังเป็น null · คนที่เปิดได้ทั้งสองบอร์ดเห็นค่า", ok2(mv) && after.off.every((v) => v === null) && after.owner.every((v) => v === sent[moved]), [mv.status, after]);

    // `updatedAt` ออกในทุกแถวการ์ด — ใบเตือนไม่ใช่การแก้การ์ด ขยับเมื่อไร = บอกเรื่องเดียวกันอีกทาง
    const fresh = [...CAN, ...CANT].map((k) => of[k]!);
    chk("NK4B-12.7", "รายการการ์ดก่อน/หลังเตือนเท่ากันทุกช่อง (รวม updatedAt) ทั้งใบที่เตือนและไม่ได้เตือน", list0.length >= fresh.length && same(swept.list, list0) && same(swept.stamp, stamp0), [ids.filter((id) => swept.stamp[id] !== stamp0[id]).map((id) => [id, stamp0[id], swept.stamp[id]])]);

    const LEAK = /reminderSentAt\\*":\s*\\*"/; const q = `from=${encodeURIComponent(new Date(now - DAY).toISOString())}&to=${encodeURIComponent(new Date(now + 2 * DAY).toISOString())}`;
    const query: Record<string, string> = { "boards.calendar": q, calendar: q, search: `q=${encodeURIComponent("เตือน")}&take=50`, "reports.export.csv": "kind=overdue" };
    const scan = async (n: string) => { const hit: string[] = []; let good = 0; for (const o of KANBAN_OPS.filter((x) => x.method === "GET")) { const r = await go(n)("GET", `${String(o.path).replace("{id}", String(o.path).startsWith("/cards/") ? of.adm! : SEC.id)}${query[o.id] ? `?${query[o.id]}` : ""}`); if (ok2(r)) good++; if (LEAK.test(r.text)) hit.push(o.id); } return { hit, good }; };
    const [sOff, sAdm] = [await scan("admin:off"), await scan("admin:adm")];
    chk("NK4B-12.8", "ทุกคำสั่งอ่านในทะเบียน: คีย์ของคนนอกไม่ได้เวลาที่เตือนจากคำสั่งใด · คีย์ของคนในได้จากสองคำสั่งอ่านการ์ดเท่านั้น", sOff.hit.length === 0 && sOff.good >= sAdm.good - 2 && same(sAdm.hit.sort(), ["cards.detail", "cards.get"]), [sOff, sAdm]);

    const wr: Any[] = []; const w = async (method: string, path: string, body?: unknown) => { const r = await go("admin:off")(method, path, body); wr.push([method, path.split("/").slice(3).join("/") || "/", r.status, LEAK.test(r.text)]); return r; };
    await w("POST", `/cards/${busy}/move`, { toColumnId: SEC.col }); await w("POST", `/cards/${busy}/duplicate`); await w("PUT", `/cards/${busy}/assignees`, { userIds: [uid.adm] }); await w("POST", `/cards/${busy}/mirror`, { toBoardId: P1.id });
    await w("PUT", `/cards/${busy}/watch`); const bulk = await w("POST", `/boards/${SEC.id}/cards/bulk`, { cardIds: [busy], dueAt: new Date(due.getTime() + DAY).toISOString() }); await w("POST", "/undo", { token: bulk.data?.undoToken });
    await w("DELETE", `/cards/${busy}`, { confirm: true, reason: "ทดสอบ K4b R2" }); await w("POST", `/cards/${busy}/restore`); await w("POST", `/boards/${SEC.id}/cards`, { columnId: SEC.col, title: "งานใหม่", assigneeUserId: uid.adm });
    const still = await P.kanbanCard.findUnique({ where: { id: busy }, select: { reminderSentAt: true } });
    chk("NK4B-12.9", "คำสั่งเขียนอื่นที่คืนการ์ด (สร้าง ย้าย สำเนา มอบหมาย สะท้อน หลายใบ เลิกทำ เก็บ กู้): สำเร็จและไม่มีเวลาที่เตือนในคำตอบ", wr.every((x) => x[2] < 300 && !x[3]) && still.reminderSentAt !== null, [wr, still]);

    const mcp = (await import("@/app/api/v1/mcp/route" as string)) as Any; await P.apiKey.updateMany({ where: { id: { in: KEY_IDS } }, data: { mcpEnabledAt: new Date() } });
    const tool = async (n: string, cardId: string) => { await cool(); const r = (await mcp.POST(new Request("http://localhost/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${RAW[n]}`, "x-shark-system": SYS, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "kanban_card_detail", arguments: { cardId } } }) }))) as Response; const text = await r.text(); return { text, read: /reminderMinutesBefore/.test(text), leak: LEAK.test(text) }; };
    const m1 = [await tool("edit:off", of.adm!), await tool("read:off", of.pk!), await tool("edit:off", srcP1)]; const m2 = await tool("edit:off", plain);
    chk("NK4B-12.10", "เครื่องมือ MCP อ่านการ์ดด้วยคีย์: บอร์ดลับ = ไม่มีค่า (เครื่องมือตัดช่องที่เป็น null) · บอร์ดร้าน = ค่าตามเดิม", m1.every((x) => x.read && !x.leak) && m2.leak, [...m1, m2].map((x) => [x.read, x.leak, /.{0,160}reminderMinutesBefore.{0,200}/.exec(x.text)?.[0] ?? x.text.slice(0, 200)]));
  });
} catch (e) {
  chk("NK4B-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k4b")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 2000));
  for (const x of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: x } } }));
  if (TENANTS.length > 0) {
    for (const id of TENANTS) await del(() => P.opsEvent.deleteMany({ where: { source: { startsWith: "kanban." }, detail: { contains: id } } }));
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("NK4B-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K4b =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
