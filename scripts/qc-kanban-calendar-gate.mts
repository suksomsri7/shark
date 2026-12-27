// QC — บอร์ดงาน: ปฏิทินของบอร์ด + งานจากระบบอื่น — นัดหมาย/เข้าพัก (มีชื่อลูกค้า) เห็นเฉพาะผู้มีสิทธิ์ "ดูปฏิทินรวมของร้าน" (K3n G1)
// ยืนเดี่ยว: ใช้เฉพาะของที่มีบน main (ไม่พึ่ง K3k/K3l/K3m) · ทุกทางเข้า: ประตูแอป · คีย์ REST · คนยืนยันข้อเสนอ · ตัวอ่านที่หน้าเว็บเรียก
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3N-g-*` ที่สร้างเองและลบเมื่อจบ
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-calendar-gate
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: unknown, act: unknown = "", sev: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${(typeof act === "string" ? act : JSON.stringify(act)).slice(0, 1500)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3n-g-${rand}`;
const DAY = 86_400_000;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEYS_MADE: string[] = [];
type Res = { status: number; data: Any; text: string };

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as { KANBAN_OPS: Any[] };
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run" as string)) as Any;
  const { userActor } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const kanban = (await import("@/lib/modules/kanban/service" as string)) as Any;

  const T = (await P.tenant.create({ data: { name: `SEC-K3N-g ${rand}`, slug: TAG } })).id as string; TENANTS.push(T);
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const HR = (await createSystem(T, "HR", `งานบุคคล ${rand}`)).id as string;
  const unit = async (n: string) => (await P.businessUnit.create({ data: { tenantId: T, name: `สาขา${n} ${rand}`, type: "SHOP", slug: `${TAG}-${n === "หนึ่ง" ? 1 : 2}` } })).id as string;
  const [U1, U2] = [await unit("หนึ่ง"), await unit("สอง")];

  // ═══ ผู้เรียก: สิ่งที่ควรเห็น ═══
  const ONE = ["นัดหนึ่ง", "พักหนึ่ง"]; const ALL = [...ONE, "นัดสอง", "พักสอง"];
  const base = { "kanban.board.read": true };
  type Who = { role: string; permissions: Any; unitAccess: string[]; want: string[]; note: string; id?: string; tok?: string };
  const people: Record<string, Who> = {
    board1: { role: "STAFF", permissions: base, unitAccess: [U1], want: [], note: "ผูกสาขา มีแค่สิทธิ์บอร์ดงาน" },
    boardAll: { role: "STAFF", permissions: base, unitAccess: ["*"], want: [], note: "ทุกสาขา มีแค่สิทธิ์บอร์ดงาน" },
    booker: { role: "STAFF", permissions: { ...base, "booking.*": true, "hotel.*": true }, unitAccess: [U1], want: [], note: "ผูกสาขา + สิทธิ์จอง/โรงแรม ไม่มีสิทธิ์ปฏิทินรวม" },
    leave: { role: "STAFF", permissions: { ...base, "hr.leave.read": true }, unitAccess: [U1], want: ["ลา"], note: "ผูกสาขา + ดูใบลา" },
    cal: { role: "STAFF", permissions: { ...base, "calendar.event.read": true }, unitAccess: [U1], want: ONE, note: "ผูกสาขา + ดูปฏิทินรวม" },
    calAll: { role: "STAFF", permissions: { ...base, "calendar.*": true, "hr.leave.read": true }, unitAccess: ["*"], want: [...ALL, "ลา"], note: "ทุกสาขา + ปฏิทินทั้งหมด + ดูใบลา" },
    calFree: { role: "STAFF", permissions: { ...base, "calendar.event.read": true }, unitAccess: [], want: [], note: "ไม่ผูกสาขา + ดูปฏิทินรวม" },
    mgr1: { role: "MANAGER", permissions: {}, unitAccess: [U1], want: [...ONE, "ลา"], note: "ผู้จัดการสาขา" },
    mgr: { role: "MANAGER", permissions: {}, unitAccess: [], want: ["ลา"], note: "ผู้จัดการไม่ผูกสาขา" },
    owner: { role: "OWNER", permissions: {}, unitAccess: [], want: [...ALL, "ลา"], note: "เจ้าของร้าน" },
  };
  for (const [n, w] of Object.entries(people)) {
    const u = await P.user.create({ data: { email: `${TAG}-${n}@qc.invalid`, name: `คน ${n}` } }); USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: T, role: w.role, permissions: w.permissions, unitAccess: w.unitAccess, acceptedAt: new Date() } });
    w.id = u.id; w.tok = (await issueMobileToken(u.id, { userAgent: TAG })).token;
  }
  const keys: Record<string, string> = {};
  for (const [n, b] of [["คีย์อ่าน", "kanban-read"], ["คีย์ผู้ดูแล", "kanban-admin"]] as const) { const k = await ak.createApiKey({ tenantId: T }, `${TAG} key`, { scopes: expandBundles([b]), systemId: SYS, createdById: people.owner!.id }); KEYS_MADE.push(k.id); keys[n] = k.rawKey; }

  // ═══ บอร์ด 1 ใบ · นัด+เข้าพักสาขาละ 1 · ใบลาสาขาหนึ่ง ═══
  const board = (await P.kanbanBoard.create({ data: { tenantId: T, systemId: SYS, name: `บอร์ด ${rand}`, visibility: "TENANT" } })).id as string;
  const column = (await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: board, name: "รอทำ", position: "a0" } })).id as string;
  await P.kanbanCard.create({ data: { tenantId: T, systemId: SYS, boardId: board, columnId: column, title: `ในบอร์ด ${rand}`, position: "a0", cardNo: 1, dueAt: new Date() } });
  const day = (d: number) => new Date(new Date(Date.now() + d * DAY).toISOString().slice(0, 10)); const GUEST = `ลูกค้าลับ ${rand}`; const OFF = `คนลา ${rand}`;
  for (const [unitId, tag] of [[U1, "หนึ่ง"], [U2, "สอง"]] as [string, string][]) {
    const at = { tenantId: T, unitId }; const staff = await P.bookingStaff.create({ data: { ...at, name: "ช่าง" } }); const svc = await P.bookingService.create({ data: { ...at, name: "ตัดผม", durationMin: 60 } }); const room = await P.hotelRoomType.create({ data: { ...at, name: "ห้องทะเล" } });
    await P.appointment.create({ data: { ...at, staffId: staff.id, serviceId: svc.id, startAt: new Date(Date.now() + 3_600_000), endAt: new Date(Date.now() + 7_200_000), customerName: `${GUEST} นัด${tag}`, customerPhone: "0800000000" } });
    await P.hotelReservation.create({ data: { ...at, code: `G-${tag}-${rand}`, guestName: `${GUEST} พัก${tag}`, roomTypeId: room.id, checkInDate: day(0), checkOutDate: day(2) } });
  }
  const e = await P.hrEmployee.create({ data: { tenantId: T, systemId: HR, name: OFF, unitId: U1 } }); await P.hrLeave.create({ data: { tenantId: T, systemId: HR, employeeId: e.id, type: "SICK", fromDate: day(0), toDate: day(1), status: "APPROVED" } });

  // ═══ ทางเข้า ═══
  const range = { from: new Date(Date.now() - 3 * DAY).toISOString(), to: new Date(Date.now() + 3 * DAY).toISOString() };
  const path = ["boards", board, "calendar"]; const qs = `?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); return { status: r.status, data: JSON.parse(text).data, text }; };
  const rest = async (raw: string, ext = "&includeExternal=true") => shape(await v1.GET(new Request(`http://x/api/v1/kanban/${path.join("/")}${qs}${ext}`, { headers: { authorization: `Bearer ${raw}` } }), { params: Promise.resolve({ path }) }));
  const app = async (w: Who, ext = "&includeExternal=true") => shape(await gw.GET(new Request(`http://x/api/mobile/v1/kanban/${path.join("/")}${qs}${ext}`, { headers: { authorization: `Bearer ${w.tok}`, "x-tenant-id": T, "x-shark-system": SYS } }), { params: Promise.resolve({ module: "kanban", path }) }));
  const mine = (w: Who) => ({ role: w.role, unitAccess: w.unitAccess, permissions: w.permissions }); const wrap = (data: unknown): Res => ({ status: 200, data, text: JSON.stringify(data) });
  const op = KANBAN_OPS.find((o) => o.id === "boards.calendar"); const prop = async (w: Who) => wrap((await runOpAsActor(op, userActor(T, SYS, mine(w), w.id), { input: validateOpInput(op, { ...range, includeExternal: "true" }).input, params: { id: board }, requestId: TAG })).data);
  const web = async (w: Who) => { const actor = kanban.toActor(w.id, mine(w)); return wrap(await kanban.listBoardCalendar({ tenantId: T, systemId: SYS, actorUserId: w.id, actor }, actor, board, { from: new Date(range.from), to: new Date(range.to), now: new Date(), filters: {}, includeExternal: true })); };
  const eyes = (r: Res) => [...new Set((Object.values(r.data?.days ?? {}).flatMap((d: Any) => d.external ?? []) as Any[]).map((x) => (x.kind === "HR_LEAVE" ? "ลา" : (/(นัด|พัก)(หนึ่ง|สอง)$/.exec(x.title)?.[0] ?? x.title))))].sort() as string[];
  /** ผิดตรงไหน (ว่าง = ถูก) */
  const wrong = (r: Res, want: string[]) => { const got = eyes(r); const names = want.some((x) => x !== "ลา") || (!r.text.includes(GUEST) && !/APPOINTMENT|HOTEL_STAY/.test(r.text)); const leave = want.includes("ลา") || !r.text.includes(OFF); return r.status === 200 && names && leave && r.text.includes(`ในบอร์ด ${rand}`) && isDeepStrictEqual(got, [...want].sort()) ? null : { status: r.status, got }; };

  for (const [n, w] of Object.entries(people)) {
    const bad: Any[] = []; for (const [way, run] of [["ประตูแอป", app], ["ข้อเสนอ", prop], ["หน้าเว็บ", web]] as [string, (w: Who) => Promise<Res>][]) { const x = wrong(await run(w), w.want); if (x) bad.push([way, x]); }
    chk(`NKCG-1.${n}`, `${w.note} → เห็น: ${w.want.join(" ") || "ไม่มีรายการระบบอื่น"} (3 ทาง)`, bad.length === 0, bad);
  }
  for (const [n, raw] of Object.entries(keys)) { const x = wrong(await rest(raw), []); chk(`NKCG-2.${n}`, `${n} (REST) → ไม่มีรายการระบบอื่น`, !x, x); }
  const plain = [await app(people.owner!, ""), await rest(keys["คีย์อ่าน"]!, "")]; chk("NKCG-3", "ไม่ขอรายการระบบอื่น = ไม่มี แม้เป็นเจ้าของร้าน", plain.every((r) => !wrong(r, [])), plain.map(eyes));
} catch (e) {
  chk("NKCG-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.message.slice(-600)} ${e.stack?.split("\n").slice(1, 4).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 2000));
  for (const k of [...KEYS_MADE, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("NKCG-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC kanban calendar gate =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR 0`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
