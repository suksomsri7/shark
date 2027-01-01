// QC — บอร์ดงาน ใบ K3v: มติเจ้าของ 31 ธ.ค. — การ์ดงานบุคคลเป็นแม่แบบไม่ได้ · ใบ "ได้รับมอบหมาย" ของงานซ้ำออกตอนเช้าของร้าน ไม่ใช่ตีสาม
// บันทึก: ledger/native-plan/kanban-briefs/K3v-notes.md (หัวข้อ 5–6 = R1) · โครงร้าน/ผู้เรียก/เก็บกวาดเหมือน k3t
//
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3V-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ดของชุดนี้ (ตัวจริงกวาดทุกร้านในฐานร่วม)
// เวลาทั้งหมดเป็นเวลาสมมุติที่ส่งเข้าตัวกวาด ไม่จับเวลาจริง ⇒ ฐานช้าไม่ทำให้แดง (เพดาน 60 วินาทีของตัวกวาดถูกขยายในชุดนี้ ยกเว้นข้อที่ตั้งใจลด)
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3v · เฉพาะหัวข้อ: K3V_ONLY=1,2
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
// ไม่มีอะไรออกนอกเครื่อง: อีเมล/push/เว็บฮุคถูกดักทั้งหมด
/** นาฬิกาของข้อสอบ: push หนึ่งครั้งกินเวลา `pushMs` โดยไม่ต้องรอจริง (เฉพาะ `Date.now` ซึ่งตัวกวาดใช้ดูเพดานเวลา) ⇒ ไม่ขึ้นกับความเร็วฐาน */
let pushMs = 0;
let skew = 0;
const clockNow = Date.now.bind(Date);
Date.now = () => clockNow() + skew;
const pushed: { to: string; text: string }[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: unknown, o?: { body?: unknown }) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.startsWith("https://exp.host/")) { skew += pushMs; const b = JSON.parse(String(o?.body)) as Any[]; for (const x of b) pushed.push({ to: x.to, text: JSON.stringify(x) }); return new Response(JSON.stringify({ data: b.map(() => ({ status: "ok" })) }), { status: 200 }); }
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
/** `K3V_ONLY=1,3` = เฉพาะหัวข้อนั้น (รอบบั๊กจงใจ) */
const ONLY = process.env.K3V_ONLY?.split(",");
const section = async (id: string, title: string, run: () => Promise<void>) => {
  if (ONLY && !ONLY.includes(id)) return;
  console.log(`\n── ${id} ${title} ──`);
  try { await run(); } catch (e) { chk(`NK3V-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3v")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3v-${rand}`;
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
  const rec = (await import("@/lib/modules/kanban/recurrence" as string)) as Any;

  // ═══ ร้าน · คน · คีย์ ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K3V-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const T = await mkTenant("a");
  const TB = await mkTenant("b");
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const SYSB = (await createSystem(TB, "KANBAN", `บอร์ดงาน b ${rand}`)).id as string;
  const [A, BB] = [{ tenantId: T, systemId: SYS }, { tenantId: TB, systemId: SYSB }];
  const ALL = Object.fromEntries([...new Set(KANBAN_OPS.map((o) => o.action as string))].map((a) => [a, true]));
  const uid = {} as Record<string, string>;
  const tok = {} as Record<string, string>;
  const mkPerson = async (key: string, role: string, permissions: Any) => {
    const u = await P.user.create({ data: { email: `${TAG}-${key}@qc.invalid`, name: `คน ${key} ${rand}` } });
    USERS.push(u.id); uid[key] = u.id;
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess: [], acceptedAt: new Date() } });
    tok[key] = (await issueMobileToken(u.id, { userAgent: TAG })).token;
  };
  await mkPerson("owner", "OWNER", {});
  await mkPerson("adm", "STAFF", ALL);
  await mkPerson("ed", "STAFF", ALL);
  await mkPerson("vw", "STAFF", ALL);
  const k = await ak.createApiKey({ tenantId: T }, `${TAG} key`, { scopes: expandBundles(["kanban-admin"]), systemId: SYS, createdById: uid.owner }); KEY_IDS.push(k.id);
  const RAW = k.rawKey as string;

  type Board = { id: string; todo: string; doing: string; label: string };
  const mkBoard = async (name: string, at = A, roles: Record<string, string> = {}, visibility = "TENANT"): Promise<Board> => {
    const b = await P.kanbanBoard.create({ data: { ...at, name: `${name} ${rand}`, visibility, cardNoSeq: 100_000 } });
    const col = async (n: string, position: string) => (await P.kanbanColumn.create({ data: { ...at, boardId: b.id, name: n, position } })).id as string;
    const label = (await P.kanbanLabel.create({ data: { ...at, boardId: b.id, name: "ด่วน", color: "RED", sortOrder: 0 } })).id as string;
    await P.kanbanBoardMember.createMany({ data: Object.entries(roles).map(([n, role]) => ({ tenantId: at.tenantId, boardId: b.id, userId: uid[n]!, role })) });
    return { id: b.id, todo: await col("รอทำ", "a0"), doing: await col("กำลังทำ", "a1"), label };
  };
  let no = 0;
  const cardData = (b: Board, at: typeof A, o: Any = {}) => { no++; return { ...at, boardId: b.id, columnId: b.todo, title: `งาน ${no} ${rand}`, position: `b${String(no).padStart(6, "0")}V`, cardNo: no, ...o }; };
  const mkCard = async (b: Board, o: Any = {}, at = A) => (await P.kanbanCard.create({ data: cardData(b, at, o) })).id as string;

  // ═══ ผู้เรียก ═══
  let seq = 0;
  const cool = async () => { for (const x of [...KEY_IDS, ...USERS]) await P.chatRateBucket.deleteMany({ where: { key: { contains: x } } }); };
  const go = (n: string) => async (method: string, path: string, body?: unknown): Promise<Res> => {
    await cool();
    const headers: Record<string, string> = { authorization: `Bearer ${n === "คีย์" ? RAW : tok[n]}`, "x-tenant-id": T, "x-shark-system": SYS };
    if (method !== "GET") headers["idempotency-key"] = `${TAG}-${++seq}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    const init = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
    const p = path.split("/").filter(Boolean);
    const r: Response = n === "คีย์" ? await v1[method](new Request(`http://x/api/v1/kanban${path}`, init), { params: Promise.resolve({ path: p }) }) : await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, init), { params: Promise.resolve({ module: "kanban", path: p }) });
    const text = await r.text(); const b = JSON.parse(text) as Any;
    return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text };
  };
  const NONE = "nosuchid0000000000000000";

  const rem = (await import("@/lib/modules/kanban/reminders" as string)) as Any;
  const D = (s: string) => new Date(`${s}+07:00`);

  const cards = (await import("@/lib/modules/kanban/cards" as string)) as Any;
  /** แทนคำสั่งของฐานชั่วคราว · `hit` ตอบว่าครั้งนี้ล้มไหม */
  const failing = async <R,>(o: Any, m: string, hit: (a: Any) => boolean, run: () => Promise<R>): Promise<R> => { const was = o[m]; o[m] = (...a: Any[]) => (hit(a[0]) ? Promise.reject(new TypeError(`ลับ${rand}`)) : was.apply(o, a)); try { return await run(); } finally { o[m] = was; } };
  const TODAY = "2026-01-07"; // พุธ — ต้องเป็นอดีต: ใบแจ้งลงเวลาจริง และตัวกวาดนับเฉพาะใบที่ออกหลังการ์ดเกิด (R1 L4)
  const BORN = new Date(D(`${TODAY}T03:00:00`).getTime() + 700); // cron จริงไม่ตรงเสี้ยววินาที

  const watch = (await import("@/lib/modules/kanban/watch" as string)) as Any;
  const SL = rem.SWEEP_LIMITS as Record<string, number>;
  SL.ms = 600_000;

  // ═══ 1 การ์ดงานบุคคลเป็นแม่แบบไม่ได้ ═══
  await section("1", "การ์ดงานบุคคลบันทึกเป็นแม่แบบไม่ได้ทุกทาง", async () => {
    const tp = (await import("@/lib/modules/kanban/card-templates" as string)) as Any; const { mirrorCard } = (await import("@/lib/modules/kanban/mirror" as string)) as Any;
    const N = `สมชาย${rand}`; const [B, B2, SECRET] = [await mkBoard("รวม", A, { adm: "ADMIN", ed: "EDITOR", vw: "VIEWER" }), await mkBoard("ปลายทาง", A, { adm: "ADMIN" }), await mkBoard("ลับ", A, { owner: "ADMIN" }, "PRIVATE")];
    const actorOf = async (n: string) => { const m = await P.membership.findFirst({ where: { userId: uid[n], tenantId: T } }); return { userId: uid[n], role: m.role, unitAccess: ["*"], permissions: m.permissions }; };
    const own = { ...A, actorUserId: uid.owner, actor: await actorOf("owner") };
    const hr = async (title: string, key: string) => mkCard(B, { title, sourceType: "AUTOMATION", sourceKey: key, description: `<p>${N} อาการป่วย</p>` });
    const leave = await hr(`หาคนแทน: ${N} ลาป่วย 9 ม.ค.–9 ม.ค.`, `hrleave:${rand}`);
    /** แม่แบบที่บันทึกไว้ก่อนรุ่นนี้ (รูปแถวเดียวกับที่ `saveAsCardTemplate` เขียน) */
    const oldTpl = await P.kanbanCardTemplate.create({ data: { ...A, boardId: B.id, name: `แบบเก่า ${rand}`, title: `หาคนแทน: ${N} ลาป่วย`, sortOrder: 0 } }); await P.kanbanActivity.create({ data: { tenantId: T, boardId: B.id, cardId: leave, type: "BOARD_UPDATED", data: { cardTemplateCreated: oldTpl.name, cardTemplateId: oldTpl.id } } });
    const dup = await go("adm")("POST", `/cards/${leave}/duplicate`, {});
    const HR: Record<string, string> = {
      ใบลา: leave, พนักงาน: await hr(`ครบทดลองงาน: ${N}`, `hrlife:${rand}:PROBATION_END:2026-01-02`), งานออก: await hr(`ออกจากงาน: ${N} · คืนกุญแจ`, `hrtask:${rand}`), คำขอ: await hr(`คำขออนุมัติ: ใบลา ${N}`, `approval:gone-${rand}`),
      ใบสะท้อน: (await mirrorCard(own, { cardId: leave, toBoardId: B2.id })).mirrorId, ลูกงานซ้ำ: await mkCard(B, { title: `ลูก ${N}`, sourceType: "AUTOMATION", recurrenceParentId: leave, recurrenceKey: `kanban.recur.${leave}.${TODAY}` }), สำเนา: dup.data?.id ?? dup.data?.cardId, จากแม่แบบเก่า: (await tp.createCardFromTemplate(own, undefined, { templateId: oldTpl.id, columnId: B.todo })).id,
    };
    const hand = await mkCard(B, { title: `ซื้อถุงขยะ ${rand}` }), typed = await mkCard(B, { title: `หาคนแทน: ${N} ลาป่วย` }); await P.kanbanCardLink.create({ data: { ...A, cardId: hand, linkType: "HR_LEAVE", linkId: `x-${rand}`, role: "RELATED", createdById: uid.owner } });
    const Plain: Record<string, string> = { ธรรมดาผูกลิงก์ใบลา: hand, คนพิมพ์ชื่อเอง: typed, สะท้อนของธรรมดา: (await mirrorCard(own, { cardId: hand, toBoardId: B2.id })).mirrorId };
    const count = () => P.kanbanCardTemplate.count({ where: { tenantId: T } }) as Promise<number>; const save = (n: string, id: string, name = `แบบ ${rand}`) => go(n)("POST", `/cards/${id}/card-templates`, { name });
    const show = (r: Res) => `${r.status} ${r.code ?? ""} ${r.msg ?? ""}`;

    const n0 = await count(); const bad: string[] = [];
    for (const [k, id] of Object.entries(HR)) for (const n of k === "ใบลา" || k === "ใบสะท้อน" ? ["adm", "owner", "คีย์"] : ["adm"]) { const r = await save(n, id); if (r.status !== 409 || r.code !== "state_conflict" || !r.msg?.includes("งานบุคคล") || r.text.includes(N)) bad.push(`${k} ${n} ${show(r)}`); }
    chk("NK3V-1.1", "ใบที่ระบบเปิดจากงานบุคคล 4 แบบ · ใบสะท้อน · ลูกงานซ้ำ · สำเนา · ใบจากแม่แบบเก่า: จอแอป เจ้าของร้าน และคีย์ REST ได้ 409 ข้อความไทยที่ไม่มีชื่อ · ไม่มีแม่แบบเกิด", bad.length === 0 && Object.values(HR).every(Boolean) && (await count()) === n0, [bad, n0, await count()]);
    const svc = await tp.saveAsCardTemplate(own, await actorOf("owner"), leave, { name: "ปุ่มเว็บ" }).then(() => "บันทึกได้", (e: Any) => `${e.name}: ${e.message}`);
    chk("NK3V-1.2", "ปุ่มเว็บ (เรียก service ตรง) ก็ถูกปฏิเสธพร้อมข้อความไทย · ไม่มีเครื่องมือ MCP ของคำสั่งนี้", svc.startsWith("HrCardTemplateError:") && svc.includes("งานบุคคล") && !svc.includes(N) && (KANBAN_OPS.find((o) => o.id === "templates.cards.create") as Any).tool === undefined, svc);
    const okd: string[] = []; for (const [k, id] of Object.entries(Plain)) for (const n of ["adm", "คีย์"]) { const r = await save(n, id, `${k} ${n}`); if (r.status !== 200 && r.status !== 201) okd.push(`${k} ${n} ${show(r)}`); }
    chk("NK3V-1.3", "การ์ดทั่วไปบันทึกได้เหมือนเดิม: ผูกลิงก์ใบลา · คนพิมพ์ชื่อแบบใบลาเอง · ใบสะท้อนของการ์ดทั่วไป", okd.length === 0, okd);
    const [e403, eNone, eHidden] = [await save("ed", leave), await save("adm", NONE), await save("adm", await mkCard(SECRET, { title: N, sourceKey: `hrleave:${rand}-s` }))];
    chk("NK3V-1.4", "สิทธิ์มาก่อน: ผู้แก้ไข = 403 · ไม่มีจริงและบอร์ดลับ = 404 เหมือนกันทุกตัวอักษร (ไม่บอกว่าเป็นงานบุคคล)", e403.status === 403 && !e403.text.includes("งานบุคคล") && eNone.status === 404 && eHidden.status === 404 && eNone.msg === eHidden.msg && eNone.code === eHidden.code, [show(e403), show(eNone), show(eHidden)]);

    // พฤติกรรมเดิมที่มติปิด: เก็บการ์ดไปแล้ว ผู้ดูยังอ่านชื่อคนลาจากรายการแม่แบบ
    await save("adm", HR.พนักงาน!, `แบบพนักงาน ${rand}`); await cards.archiveCard(own, HR.พนักงาน!); const list = await go("vw")("GET", `/boards/${B.id}/card-templates`); const seen = (list.data ?? []).filter((x: Any) => x.title.includes(`ครบทดลองงาน: ${N}`)).map((x: Any) => x.title);
    console.log(`      ผู้ดูบอร์ด อ่านรายการแม่แบบหลังการ์ดพนักงานถูกเก็บ → เห็น ${JSON.stringify(seen)}`);
    chk("NK3V-1.5", "การ์ดพนักงานถูกเก็บแล้ว ผู้ดูบอร์ดไม่เห็นชื่อคนในรายการแม่แบบ · แม่แบบเก่าที่มีอยู่ก่อนไม่ถูกลบหรือแก้ และยังใช้สร้างการ์ดได้", list.status === 200 && seen.length === 0 && (await P.kanbanCardTemplate.findUnique({ where: { id: oldTpl.id } }))?.title === oldTpl.title && !!HR.จากแม่แบบเก่า, [list.status, seen]);

    const can = async (n: string, id: string) => [(await go(n)("GET", `/cards/${id}`)).data?.viewerCan?.saveAsTemplate, (await go(n)("GET", `/cards/${id}/detail`)).data?.viewerCan?.saveAsTemplate];
    const flags = { ผู้ดูแลธรรมดา: await can("adm", hand), คีย์ธรรมดา: await can("คีย์", hand), คนพิมพ์เอง: await can("adm", typed), ผู้แก้ไข: await can("ed", hand), ผู้ดู: await can("vw", hand), ใบลา: await can("adm", leave), เจ้าของใบลา: await can("owner", leave), คีย์ใบลา: await can("คีย์", leave), สะท้อนใบลา: await can("adm", HR.ใบสะท้อน!), ลูก: await can("adm", HR.ลูกงานซ้ำ!) };
    chk("NK3V-1.6", "`viewerCan.saveAsTemplate` ของ cards.get และ cards.detail: จริงเฉพาะผู้ดูแล/คีย์ผู้ดูแลกับการ์ดทั่วไป ตรงกับผลจริง · การ์ดงานบุคคล = เท็จทุกคน", same(flags, { ผู้ดูแลธรรมดา: [true, true], คีย์ธรรมดา: [true, true], คนพิมพ์เอง: [true, true], ผู้แก้ไข: [false, false], ผู้ดู: [false, false], ใบลา: [false, false], เจ้าของใบลา: [false, false], คีย์ใบลา: [false, false], สะท้อนใบลา: [false, false], ลูก: [false, false] }), flags);
    const n1 = await count(); const broke = await failing(P, "$queryRaw", (q) => String((q as Any)?.sql ?? (Array.isArray(q) ? q.join("") : q)).includes("KanbanCard"), () => save("adm", hand, "ตัดสินไม่ได้")); chk("NK3V-1.7", "ตัวตัดสินงานบุคคลล้ม = ไม่บันทึก (ไม่เดาว่าเป็นการ์ดทั่วไป)", broke.status >= 400 && (await count()) === n1, show(broke));
  });

  // ═══ 2 ใบ "ได้รับมอบหมาย" ของงานซ้ำ ═══
  const ASSIGN = "ได้รับมอบหมายงาน", SOON = "ใกล้ถึงกำหนดส่ง"; const at = (t: string, d = TODAY) => D(`${d}T${t}:00`);
  type Slip = { id: string; title: string; body: string; recipientUserId: string };
  const slipsOf = (ids: string[]) => P.appNotification.findMany({ where: { tenantId: { in: TENANTS }, OR: ids.map((id) => ({ body: { contains: `card=${id}` } })) }, select: { id: true, title: true, body: true, recipientUserId: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }) as Promise<Slip[]>;
  const nameOf = (id: string) => Object.entries(uid).find(([, v]) => v === id)?.[0] ?? "?";
  const label = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;
  /** เดินนาฬิกาทีละชั่วโมง (cron ซ้อนสองตัวทุกชั่วโมง) · `acts[h]` ทำหลังตัวกวาดของชั่วโมงนั้น · คืน "ชั่วโมง ชนิด คน" ต่อการ์ด (คนทำเองติด `*`) */
  const clock = async (ids: string[], acts: Record<number, () => Promise<unknown>> = {}, to = 28, known = new Set<string>()): Promise<(id: string) => string[]> => {
    const log = new Map<string, string[]>();
    const take = async (h: number, mark = "") => { for (const s of await slipsOf(ids)) if (!known.has(s.id) && (s.title === ASSIGN || s.title === SOON)) { known.add(s.id); const c = /card=(\w+)$/.exec(s.body)?.[1] ?? "?"; log.set(c, [...(log.get(c) ?? []), `${label(h)}${mark} ${s.title === ASSIGN ? "มอบ" : "เตือน"} ${nameOf(s.recipientUserId)}`]); } };
    await take(3);
    for (let h = 3; h <= to; h++) {
      const now = new Date(at("00:00").getTime() + h * HOUR + 1500);
      if (h > 3) { await Promise.all([rem.sweepDueSoonReminders(now, { cardIds: ids }), rem.sweepDueSoonReminders(now, { cardIds: ids })]); await take(h); }
      if (acts[h]) { await acts[h]!(); await take(h, "*"); }
    }
    return (id) => (log.get(id) ?? []).sort();
  };
  const child = async (parent: string) => ((await P.kanbanCard.findFirst({ where: { recurrenceParentId: parent }, orderBy: { createdAt: "desc" } })) as Any).id as string;
  /** งานซ้ำหนึ่งใบ + ลูกที่ตัวกวาดตีสามสร้าง */
  const born = async (b: Board, a: typeof A, due: string, before: number | null, people: string[], o: Any = {}, edit?: (parent: string) => Promise<unknown>) => { const p = await mkCard(b, { dueAt: at(due, "2026-01-06"), reminderMinutesBefore: before, recurrenceRule: "FREQ=DAILY", ...o }, a); for (const n of people) await P.kanbanCardAssignee.create({ data: { cardId: p, userId: uid[n], tenantId: a.tenantId } }); if (people[0]) await P.kanbanCard.update({ where: { id: p }, data: { assigneeUserId: uid[people[0]] } }); await edit?.(p); await rec.sweepRecurringCards(BORN, { parentIds: [p] }); return child(p); };
  const shop = async (name: string, s: string, open: string | null, quiet: Any = undefined, tz = "Asia/Bangkok") => {
    const t = await mkTenant(s); const a = { tenantId: t, systemId: (await createSystem(t, "KANBAN", `บอร์ดงาน ${s} ${rand}`)).id as string };
    await P.membership.create({ data: { userId: uid.owner, tenantId: t, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
    if (open) { const chat = (await createSystem(t, "CHAT", `แชท ${rand}`)).id as string; const businessHours = { tz, note: null, holidays: [], days: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, open, close: "23:59" })) }; await P.chatSetting.upsert({ where: { systemId: chat }, create: { tenantId: t, systemId: chat, businessHours }, update: { businessHours } }); }
    if (quiet) await P.settingValue.create({ data: { tenantId: t, key: "messaging.quietHours", scope: "TENANT", scopeId: t, value: quiet } });
    return { name, a, b: await mkBoard(name, a) };
  };

  await section("2", "เวลาออกของใบมอบหมาย: เช้าของร้าน", async () => {
    const [plain, cafe, half, q7, tokyo, la] = [await shop("ไม่ตั้งค่า", "p", null), await shop("เปิด 11:00", "cafe", "11:00"), await shop("เปิด 09:30", "half", "09:30"), await shop("เปิด 11:00 เงียบถึง 07:00", "q7", "11:00", { start: "22:00", end: "07:00" }), await shop("โตเกียว เปิด 09:00", "tokyo", "09:00", undefined, "Asia/Tokyo"), await shop("ลอสแอนเจลิส เปิด 09:00", "la", "09:00", undefined, "America/Los_Angeles")];
    const [G, W] = ["มอบ owner", "เตือน owner"];
    const rows: [typeof plain, string, number | null, string[]][] = [
      [plain, "17:00", null, [`08:00 ${G}`]], [plain, "17:00", 1440, [`08:00 ${W}`]], [plain, "17:00", 60, [`08:00 ${G}`, `16:00 ${W}`]], [plain, "07:00", 1440, [`08:00 ${G}`]], [plain, "05:00", 60, [`04:00 ${W}`]],
      [cafe, "18:00", null, [`11:00 ${G}`]], [cafe, "10:00", null, [`08:00 ${G}`]], [cafe, "07:30", null, [`08:00 ${G}`]], [cafe, "18:00", 1440, [`11:00 ${W}`]], [half, "17:00", null, [`10:00 ${G}`]],
      [q7, "12:00", null, [`11:00 ${G}`]], [q7, "06:30", null, [`07:00 ${G}`]], [tokyo, "17:00", null, [`07:00 ${G}`]], [la, "17:00", null, [`04:00 ${G}`]],
    ];
    const ids: string[] = []; for (const [s, due, before] of rows) ids.push(await born(s.b, s.a, due, before, ["owner"]));
    const got = await clock(ids); console.log(rows.map(([s, due, before], i) => `      ${s.name} · ส่ง ${due} เตือน ${before ?? "ไม่"} → ${got(ids[i]!).join(" · ") || "ไม่มี"}`).join("\n"));
    const wrong = rows.flatMap(([s, due, before, want], i) => (same(got(ids[i]!), want) ? [] : [`${s.name} ส่ง ${due} เตือน ${before} → ${got(ids[i]!).join(",") || "ไม่มี"} (ควร ${want.join(",")})`]));
    chk("NK3V-2.1", "ไม่มีใบตอนตีสาม · ออกตอนเปิดร้าน/สิ้นสุดช่วงเงียบ/08:00 · ทุกเวลาเลยกำหนดส่ง = เช้าที่เร็วที่สุด ไม่หาย · เช้าเดียวกับใบเตือน = ใบเตือนใบเดียว · ใบเดียวแม้ cron ซ้อน", wrong.length === 0, wrong);
  });

  await section("3", "ถอด · เสร็จ · เก็บ · มอบใหม่ ก่อนเช้า", async () => {
    const B = await mkBoard("ร้านหลัก", A, { adm: "ADMIN", ed: "EDITOR" }), SH = await mkBoard("จะเข้าคลัง", A, { adm: "ADMIN" }); const as = { ...A, actorUserId: uid.adm };
    const mk = (b = B, people = ["owner", "ed"], o: Any = {}, edit?: (p: string) => Promise<unknown>) => born(b, A, "17:00", null, people, o, edit); const set = (id: string, people: string[]) => cards.setCardAssignees(as, id, people.map((n) => uid[n]));
    const old = await mk(); { const row = (await P.kanbanActivity.findFirst({ where: { cardId: old, type: "CARD_CREATED" } })) as Any; const { assignNotice: _a, ...rest } = row.data; await P.kanbanActivity.update({ where: { id: row.id }, data: { data: rest } }); }
    const g = await P.kanbanCard.findUniqueOrThrow({ where: { id: await mk() }, select: { id: true, createdAt: true } });
    const c = { ปกติ: g.id as string, ถอด: await mk(), ถอดแล้วมอบกลับ: await mk(), มอบเพิ่ม: await mk(), เสร็จ: await mk(), เสร็จแล้วเปิดกลับ: await mk(), เก็บ: await mk(), เลื่อนวัน: await mk(), เอาวันออก: await mk(), คลัง: await mk(SH), เกิดก่อนรุ่นนี้: old };
    const hand = await mkCard(B, { dueAt: at("17:00"), createdAt: BORN }); const ids = [...Object.values(c), hand];
    const patch = (id: string, data: Any) => P.kanbanCard.update({ where: { id }, data });
    const got = await clock(ids, {
      3: async () => { await set(hand, ["owner"]); },
      5: async () => { await set(c.ถอด, ["owner"]); await set(c.ถอดแล้วมอบกลับ, ["owner"]); await set(c.ถอดแล้วมอบกลับ, ["owner", "ed"]); await set(c.มอบเพิ่ม, ["owner", "ed", "vw"]); await patch(c.เสร็จ, { completedAt: new Date() }); await patch(c.เสร็จแล้วเปิดกลับ, { completedAt: new Date() }); await cards.archiveCard(as, c.เก็บ); await P.kanbanBoard.update({ where: { id: SH.id }, data: { status: "ARCHIVED" } }); await cards.updateCardFields(as, c.เลื่อนวัน, { dueAt: at("17:00", "2026-01-20") }); await cards.updateCardFields(as, c.เอาวันออก, { dueAt: null }); },
      9: async () => { await set(c.ปกติ, ["owner"]); await set(c.ปกติ, ["owner", "ed"]); },
      10: async () => { await patch(c.เสร็จแล้วเปิดกลับ, { completedAt: null }); },
    });
    const both = (t: string) => [`${t} มอบ ed`, `${t} มอบ owner`];
    const want: Record<string, string[]> = { ปกติ: [...both("08:00"), "09:00* มอบ ed"].sort(), ถอด: ["08:00 มอบ owner"], ถอดแล้วมอบกลับ: ["05:00* มอบ ed", "08:00 มอบ owner"], มอบเพิ่ม: ["05:00* มอบ vw", ...both("08:00")], เสร็จ: [], เสร็จแล้วเปิดกลับ: both("11:00"), เก็บ: [], เลื่อนวัน: both("08:00"), เอาวันออก: both("08:00"), คลัง: [], เกิดก่อนรุ่นนี้: [] };
    console.log(Object.entries(c).map(([k, id]) => `      ${k} → ${got(id).join(" · ") || "ไม่มี"}`).join("\n"));
    const wrong = Object.entries(want).flatMap(([k, w]) => (same(got(c[k as keyof typeof c]), w) ? [] : [`${k} → ${got(c[k as keyof typeof c]).join(",") || "ไม่มี"} (ควร ${w.join(",") || "ไม่มี"})`]));
    chk("NK3V-3.1", "ถูกถอด/เสร็จ/เก็บ/บอร์ดเข้าคลังก่อนเช้า = ไม่แจ้ง · คนที่คนมอบเองแจ้งทันทีและไม่ซ้ำตอนเช้า · เลื่อนวัน/เอาวันออก = ยังได้เช้านี้ · ลูกที่เกิดก่อนรุ่นนี้ (แจ้งไปแล้วตอนเกิด) ไม่ได้ซ้ำ", wrong.length === 0, wrong);
    chk("NK3V-3.2", "คนมอบการ์ดธรรมดาตอนตีสาม: ได้ใบทันที ใบเดียว ตัวกวาดไม่ส่งซ้ำ", same(got(hand), ["03:00* มอบ owner"]), got(hand));
    const link = (id: string) => `/app/sys/${SYS}/kanban/b/${B.id}?card=${id}`; const title = async (id: string) => (await P.kanbanCard.findUnique({ where: { id } })).title as string; const text = async (id: string) => `คน owner ${rand}: "${await title(id)}" · บอร์ด ร้านหลัก ${rand} · ดูงาน ${link(id)}`;
    const first = async (id: string) => (await slipsOf([id])).find((s) => s.recipientUserId === uid.owner); const [a, m] = [await first(hand), await first(c.ปกติ)];
    chk("NK3V-3.3", "ข้อความและลิงก์ของใบที่คนมอบเองและใบตอนเช้า = รูปเดิมทุกตัวอักษร", a?.title === ASSIGN && a.body === (await text(hand)) && m?.title === ASSIGN && m.body === (await text(c.ปกติ)), [a, m]);
  });

  await section("4", "ผู้รับ · การมองเห็น · งานบุคคล · เหตุการณ์ · push · ความผิดพลาด", async () => {
    const B = await mkBoard("สี่", A, { adm: "ADMIN", ed: "EDITOR" }), PRIV = await mkBoard("ลับสี่", A, { ed: "EDITOR" }, "PRIVATE"); const tokenOf = (n: string) => `ExponentPushToken[${TAG}-${n}]`; for (const n of ["owner", "ed", "vw"]) await P.pushDevice.create({ data: { userId: uid[n], tenantId: T, expoToken: tokenOf(n), platform: "ios" } });
    const moved = (p: string) => P.kanbanActivity.create({ data: { tenantId: T, boardId: PRIV.id, cardId: p, type: "CARD_MOVED", data: { crossBoard: "in" } } });
    const secret = `ใบลา สมหญิง${rand}`; const hrP = await born(B, A, "17:00", null, ["ed"], { title: secret, sourceKey: `hrleave:${rand}-r` }), hrW = await born(B, A, "17:00", 1440, ["ed"], { title: secret, sourceKey: `hrleave:${rand}-w` });
    pushed.length = 0; const plain = await born(B, A, "17:00", null, ["owner", "ed"]); const mv = await born(PRIV, A, "17:00", null, ["vw", "ed"], {}, moved), direct = await born(PRIV, A, "17:00", null, ["vw"]), gone = await born(B, A, "17:00", null, ["vw", "ed"]);
    const events = async (id: string) => ((await P.outboxEvent.findMany({ where: { tenantId: T, type: "kanban.card.assigned", idempotencyKey: { startsWith: `kanban.assign.${id}.` } } })) as Any[]).map((e) => nameOf(e.payload.assigneeUserId)).sort(); const ev0 = await events(plain); const push0 = pushed.length;
    const ids = [hrP, hrW, plain, mv, direct, gone]; const rows0 = await slipsOf(ids);
    chk("NK3V-4.1", "ตอนเกิด (ตีสาม): ไม่มีใบในแอปและไม่มี push เลย · เหตุการณ์ kanban.card.assigned ของกฎ/เว็บฮุคออกทันทีเหมือนเดิม คนละหนึ่ง", rows0.length === 0 && push0 === 0 && same(ev0, ["ed", "owner"]), [rows0.length, push0, ev0]);
    const got = await clock(ids, { 5: async () => { await P.membership.updateMany({ where: { userId: uid.vw, tenantId: T }, data: { acceptedAt: null } }); }, 6: async () => { await P.membership.updateMany({ where: { userId: uid.vw, tenantId: T }, data: { acceptedAt: new Date() } }); } });
    const g2 = await born(B, A, "17:00", null, ["vw", "ed"]); await P.membership.updateMany({ where: { userId: uid.vw, tenantId: T }, data: { acceptedAt: null } }); const got2 = await clock([g2], {}, 9); await P.membership.updateMany({ where: { userId: uid.vw, tenantId: T }, data: { acceptedAt: new Date() } });
    chk("NK3V-4.2", "งานที่เคยย้ายเข้าบอร์ดลับ: คนที่เปิดไม่ได้ไม่ได้ใบ คนที่เปิดได้ยังได้ · มอบในบอร์ดลับโดยตรง = ได้เหมือนเดิม · คนที่ถูกถอนสิทธิ์ร้านก่อนเช้าไม่ได้", same(got(mv), ["08:00 มอบ ed"]) && same(got(direct), ["08:00 มอบ vw"]) && same(got(gone), ["08:00 มอบ ed", "08:00 มอบ vw"]) && same(got2(g2), ["08:00 มอบ ed"]), [got(mv), got(direct), got(gone), got2(g2)]);
    const pl = pushed.filter((x) => x.text.includes(plain)); chk("NK3V-4.3", "push ตอนเช้าถึงเครื่องของแต่ละคนครั้งเดียว · เหตุการณ์ไม่ออกซ้ำ", same(pl.map((x) => x.to).sort(), [tokenOf("ed"), tokenOf("owner")].sort()) && same(await events(plain), ev0) && same(got(plain), ["08:00 มอบ ed", "08:00 มอบ owner"]), [pl.map((x) => x.to), await events(plain), got(plain)]);
    const hs = await slipsOf([hrP, hrW]); const hp = pushed.filter((x) => x.text.includes(hrP) || x.text.includes(hrW)); chk("NK3V-4.4", "งานซ้ำที่เป็นการ์ดงานบุคคล: ใบตอนเช้าและ push ใช้คำกลาง ไม่มีชื่อการ์ด · ที่ได้ใบเตือนแล้วไม่ได้ใบมอบหมายซ้ำ", same(got(hrP), ["08:00 มอบ ed"]) && same(got(hrW), ["08:00 เตือน ed"]) && hs.length === 2 && hs.every((s) => s.body.includes("การ์ดงานบุคคล") && !s.body.includes("สมหญิง")) && hp.length === 2 && !JSON.stringify(hp).includes("สมหญิง"), [got(hrP), got(hrW), hs.map((s) => s.body), hp]);

    // เขียนใบไม่ได้: คนอื่นยังได้ · คนที่ล้มได้ในการลองซ้ำ/ชั่วโมงถัดไป ไม่ซ้ำ ไม่หาย
    const f1 = await born(B, A, "17:00", null, ["owner", "ed"]), f2 = await born(B, A, "17:00", null, ["owner", "ed"]); const eight = new Date(at("08:00").getTime() + 1500), nine = new Date(eight.getTime() + HOUR); const mine = async (id: string) => (await slipsOf([id])).map((s) => nameOf(s.recipientUserId)).sort();
    let left = 1; await failing(P.appNotification, "create", (a) => a?.data?.body?.includes(f1) && left-- > 0, () => rem.sweepDueSoonReminders(eight, { cardIds: [f1] })); const r1 = await mine(f1);
    await failing(P.appNotification, "create", (a) => a?.data?.body?.includes(f2) && a.data.recipientUserId === uid.ed, () => rem.sweepDueSoonReminders(eight, { cardIds: [f2] })); const r2 = await mine(f2); const errs = ((await P.opsEvent.findMany({ where: { source: "kanban.notice", tenantId: T, detail: { contains: f2 } } })) as Any[]); await rem.sweepDueSoonReminders(nine, { cardIds: [f1, f2] }); const r3 = [await mine(f1), await mine(f2)];
    chk("NK3V-4.5", "เขียนใบล้มครั้งเดียว = ลองซ้ำในรอบเดียวกัน · ล้มทั้งรอบ = อีกคนยังได้ ลง ERROR ไม่มีชื่อการ์ด และชั่วโมงหน้าได้ครบคนละใบเดียว", same(r1, ["ed", "owner"]) && same(r2, ["owner"]) && errs.length === 1 && errs[0].level === "ERROR" && !JSON.stringify(errs).includes(`ลับ${rand}`) && r3.every((x) => same(x, ["ed", "owner"])), [r1, r2, errs, r3]);
    const many: string[] = []; for (let i = 0; i < 3; i++) many.push(await born(B, A, "17:00", null, ["owner"])); const was = SL.perTenant!; SL.perTenant = 2; await rem.sweepDueSoonReminders(eight, { cardIds: many }); const p1 = (await slipsOf(many)).length; SL.perTenant = was; await rem.sweepDueSoonReminders(nine, { cardIds: many }); const p2 = (await slipsOf(many)).length; const late = await born(B, A, "17:00", null, ["owner"]); await rem.sweepDueSoonReminders(new Date(BORN.getTime() + DAY + HOUR), { cardIds: [late] });
    chk("NK3V-4.6", "เพดานต่อร้าน: ใบที่เหลือได้ชั่วโมงถัดไป ไม่ซ้ำ · พ้น 24 ชม. หลังเกิดแล้วไม่ส่งย้อน", p1 === 2 && p2 === 3 && (await slipsOf([late])).length === 0, [p1, p2]);
    // ใบเตือนจองไว้แต่ใบยังไม่ปรากฏ = cron อีกตัวกำลังส่ง
    const w = await born(B, A, "17:00", null, ["owner"]); await P.kanbanDigestSent.create({ data: { tenantId: T, userId: uid.owner, periodKey: watch.soonKey(w, at("17:00")) } }); await rem.sweepDueSoonReminders(eight, { cardIds: [w] }); const w1 = await mine(w); await P.kanbanDigestSent.updateMany({ where: { tenantId: T, periodKey: watch.soonKey(w, at("17:00")) }, data: { sentAt: new Date(Date.now() - HOUR) } }); await rem.sweepDueSoonReminders(nine, { cardIds: [w] }); const w2 = await mine(w);
    chk("NK3V-4.7", "ใบเตือนกำลังออกจาก cron อีกตัว: รอก่อน · ชั่วโมงหน้ายังไม่มีใบเตือน = ส่งใบมอบหมาย (ไม่หายทั้งคู่)", w1.length === 0 && same(w2, ["owner"]), [w1, w2]);
    const key = watch.assignKey?.(plain) ?? "ไม่มี"; const q = { where: { tenantId: T, periodKey: key } }; const had = await P.kanbanDigestSent.count(q); await rem.sweepOverdue(new Date(), { cardIds: [plain] }); const kept = await P.kanbanDigestSent.count(q); await P.kanbanDigestSent.updateMany({ ...q, data: { sentAt: new Date(Date.now() - 91 * DAY) } }); await rem.sweepOverdue(new Date(), { cardIds: [plain] });
    chk("NK3V-4.8", "หลักฐานกันซ้ำของใบมอบหมาย: อยู่ครบคน · เก่ากว่า 90 วันถูกล้างรอบรายวัน", had === 2 && kept === 2 && (await P.kanbanDigestSent.count(q)) === 0, [had, kept], "MAJOR");
  });

  // ═══ 5 เลิกทำก่อนเช้า (R1 · M1) ═══
  await section("5", "เลิกทำการแก้หลายใบ: ใบมอบหมายตอนเช้าของคนที่ไม่ถูกแตะไม่หาย", async () => {
    const B = await mkBoard("หก", A, { adm: "ADMIN", ed: "EDITOR" }); const mk = (people = ["owner", "ed"]) => born(B, A, "17:00", null, people); const as = { ...A, actorUserId: uid.adm };
    const bulk = async (id: string, body: Any) => { const r = await go("adm")("POST", `/boards/${B.id}/cards/bulk`, { cardIds: [id], ...body }); if (r.status !== 200 || typeof r.data?.undoToken !== "string") throw new Error(`bulk ${r.status} ${r.msg}`); return r.data.undoToken as string; };
    const undo = async (token: string) => { const r = await go("adm")("POST", "/undo", { token }); if (r.status !== 200 || r.data?.restored !== 1) throw new Error(`undo ${r.status} ${r.text.slice(0, 200)}`); };
    const ids4 = (...n: string[]) => n.map((x) => uid[x]!); const seats = async (id: string) => ((await P.kanbanCardAssignee.findMany({ where: { cardId: id }, orderBy: { userId: "asc" } })) as Any[]).map((r) => [nameOf(r.userId), r.assignedAt.toISOString(), r.assignedById]);
    const c = { ถอดแล้วเลิกทำ: await mk(), เพิ่มแล้วเลิกทำ: await mk(), ถอดทุกคนแล้วเลิกทำ: await mk(), สลับคนแล้วเลิกทำ: await mk(), เลิกทำหลังใบออก: await mk(), คนมอบกลับเองก่อน: await mk() }; const at0 = await seats(c.ถอดแล้วเลิกทำ); let late = "";
    const set = (id: string, people: string[]) => cards.setCardAssignees(as, id, ids4(...people));
    const got = await clock(Object.values(c), {
      5: async () => {
        await undo(await bulk(c.ถอดแล้วเลิกทำ, { removeAssigneeUserIds: ids4("ed") })); await undo(await bulk(c.เพิ่มแล้วเลิกทำ, { addAssigneeUserIds: ids4("vw") })); await undo(await bulk(c.ถอดทุกคนแล้วเลิกทำ, { removeAssigneeUserIds: ids4("owner", "ed") })); await undo(await bulk(c.สลับคนแล้วเลิกทำ, { removeAssigneeUserIds: ids4("ed"), addAssigneeUserIds: ids4("vw") }));
        await set(c.คนมอบกลับเองก่อน, ["owner"]); await set(c.คนมอบกลับเองก่อน, ["owner", "ed"]); await undo(await bulk(c.คนมอบกลับเองก่อน, { removeAssigneeUserIds: ids4("ed") }));
      },
      7: async () => { late = await bulk(c.เลิกทำหลังใบออก, { removeAssigneeUserIds: ids4("ed") }); },
      8: async () => { await undo(late); },
    });
    const both = ["08:00 มอบ ed", "08:00 มอบ owner"]; const want: Record<string, string[]> = { ถอดแล้วเลิกทำ: both, เพิ่มแล้วเลิกทำ: ["05:00* มอบ vw", ...both], ถอดทุกคนแล้วเลิกทำ: both, สลับคนแล้วเลิกทำ: ["05:00* มอบ vw", ...both], เลิกทำหลังใบออก: ["08:00 มอบ owner", "09:00 มอบ ed"], คนมอบกลับเองก่อน: ["05:00* มอบ ed", "08:00 มอบ owner"] };
    console.log(Object.entries(c).map(([k, id]) => `      ${k} → ${got(id).join(" · ") || "ไม่มี"}`).join("\n"));
    const wrong = Object.entries(want).flatMap(([k, w]) => (same(got(c[k as keyof typeof c]), w) ? [] : [`${k} → ${got(c[k as keyof typeof c]).join(",") || "ไม่มี"} (ควร ${w.join(",")})`]));
    chk("NK3V-5.1", "ถอด/เพิ่ม/สลับ/ถอดทุกคน แบบหลายใบแล้วเลิกทำก่อนเช้า: คนที่ติดมาตั้งแต่เกิดยังได้ใบเช้าคนละใบ · คนที่คนมอบเองไปแล้วไม่ได้ซ้ำ · เลิกทำหลังใบออก = คนที่กลับมาได้ชั่วโมงถัดไป", wrong.length === 0, wrong);
    chk("NK3V-5.2", "ย้อนแล้วแถวผู้รับของลูกงานซ้ำเท่าเดิมทุกช่อง (คน · เวลามอบ · ใครมอบ)", same(await seats(c.ถอดแล้วเลิกทำ), at0), [at0, await seats(c.ถอดแล้วเลิกทำ)]);

    // การ์ดธรรมดา: เวลามอบหมายเดิมของทุกคนกลับมา · คนหลักเดิม · คนที่ไม่ถูกแตะไม่ถูกเขียนทับ
    const plain = await mkCard(B, { assigneeUserId: uid.owner }); const day = (n: number) => new Date(Date.now() - n * DAY); for (const [n, d, by] of [["owner", 9, "adm"], ["ed", 8, null], ["vw", 7, "ed"]] as const) await P.kanbanCardAssignee.create({ data: { cardId: plain, userId: uid[n], tenantId: T, assignedAt: day(d), assignedById: by && uid[by] } });
    const p0 = await seats(plain); const main = async () => nameOf(((await P.kanbanCard.findUnique({ where: { id: plain } })) as Any).assigneeUserId); await undo(await bulk(plain, { removeAssigneeUserIds: ids4("owner", "vw"), addAssigneeUserIds: ids4("adm") })); const p1 = await seats(plain);
    chk("NK3V-5.3", "การ์ดธรรมดา: ย้อนแล้วได้ชุดคน เวลามอบ และคนหลักเดิม · คนที่ไม่ถูกแตะคงแถวเดิม", same(p1, p0) && (await main()) === "owner", [p0, p1, await main()]);
    // token ที่ออกก่อนรุ่นนี้ (ไม่มีเวลาเดิม) + คนที่ออกจากร้านไปแล้ว
    const tk = await bulk(plain, { removeAssigneeUserIds: ids4("owner", "vw") }); const row = (await P.kanbanUndoToken.findUnique({ where: { id: tk } })) as Any; for (const x of row.payload.cards) if (x.people) x.people = { before: x.people.before, after: x.people.after }; await P.kanbanUndoToken.update({ where: { id: tk }, data: { payload: row.payload } });
    await P.membership.updateMany({ where: { tenantId: T, userId: { in: ids4("ed", "vw") } }, data: { acceptedAt: null } }); await undo(tk); await P.membership.updateMany({ where: { tenantId: T, userId: { in: ids4("ed", "vw") } }, data: { acceptedAt: new Date() } }); const p2 = await seats(plain); const ago = Date.now() - new Date(p2[0]?.[1] ?? 0).getTime();
    chk("NK3V-5.4", "token รุ่นก่อน (ไม่มีเวลาเดิม) ยังย้อนได้ด้วยเวลาแบบเดิม · คนที่ออกจากร้านไปแล้วไม่ถูกใส่กลับและไม่เหลือบนการ์ด (เหมือนเดิม)", same(p2.map((x) => x[0]), ["owner"]) && ago > 0 && ago < 10 * 60_000 && (await main()) === "owner", [p2, ago]);
  });

  // ═══ 6 ใบเตือนออกแล้วไม่ส่งใบมอบหมายตาม (R1 · L2 L4 L5) ═══
  await section("6", "รู้ว่าได้ใบเตือนไปแล้ว แม้หลักฐานเก่า", async () => {
    const B = await mkBoard("เจ็ด", A, { adm: "ADMIN", ed: "EDITOR" }), PV = await mkBoard("ลับเจ็ด", A, { adm: "ADMIN" }, "PRIVATE"); const { mirrorCard } = (await import("@/lib/modules/kanban/mirror" as string)) as Any; const as = { ...A, actorUserId: uid.adm };
    const tick = (h: number, ids: string[]) => rem.sweepDueSoonReminders(new Date(at("00:00").getTime() + h * HOUR + 1500), { cardIds: ids }); const list = async (...ids: string[]) => (await slipsOf(ids)).map((s) => `${s.title === ASSIGN ? "มอบ" : s.title === SOON ? "เตือน" : s.title} ${nameOf(s.recipientUserId)}`).sort();
    /** หนึ่งชั่วโมงจริงผ่านไป: หลักฐานที่จองไว้ไม่ใช่ "กำลังส่ง" แล้ว */
    const age = () => P.kanbanDigestSent.updateMany({ where: { tenantId: T }, data: { sentAt: new Date(Date.now() - HOUR) } });
    const a = await born(B, A, "17:00", 1440, ["owner"]), told = await born(B, A, "17:00", null, ["owner"]); await tick(8, [a, told]); await age(); await tick(9, [a, told]);
    chk("NK3V-6.1", "ได้ใบเตือน 08:00 แล้ว ชั่วโมงถัดไป (หลักฐานพ้นช่วงกำลังส่ง) ไม่ได้ใบมอบหมายตาม", same(await list(a), ["เตือน owner"]) && same(await list(told), ["มอบ owner"]), [await list(a), await list(told)]);
    await cards.updateCardFields(as, told, { dueAt: at("20:00") }); await age(); await tick(10, [told]); chk("NK3V-6.2", "ได้ใบมอบหมายแล้วคนเลื่อนกำหนดส่ง: หลักฐานใบมอบหมายไม่ถูกล้างไปกับใบเตือน ไม่ได้ซ้ำ", same(await list(told), ["มอบ owner"]), await list(told));
    const src = await born(PV, A, "17:00", 1440, ["vw"]); const seat = (await mirrorCard(as, { cardId: src, toBoardId: B.id })).mirrorId as string; await tick(8, [src]); const m8 = await list(src, seat); await age(); await tick(9, [src]); const m9 = await list(src, seat);
    chk("NK3V-6.3", "คนที่เปิดได้แค่ใบสะท้อน: ได้ใบเตือนของใบสะท้อนแล้วไม่ได้ใบมอบหมายซ้ำอีกใบ", same(m8, ["เตือน vw"]) && same(m9, m8), [m8, m9]);
    const old = await born(B, A, "17:00", null, ["owner"]); await P.appNotification.create({ data: { tenantId: T, recipientUserId: uid.owner, title: SOON, body: `x · /app/sys/${SYS}/kanban/b/${B.id}?card=${old}`, createdAt: new Date(BORN.getTime() - DAY) } }); await tick(8, [old]);
    chk("NK3V-6.4", "ใบเตือนที่ลงเวลาก่อนการ์ดเกิดไม่นับ (ค้นเฉพาะช่วงหลังการ์ดเกิด ไม่ใช่ทั้งประวัติ)", same(await list(old), ["มอบ owner", "เตือน owner"].sort()), await list(old), "MAJOR");
  });

  // ═══ 7 ใบเช้าไม่ซ้ำ ไม่หาย ไม่ลากเวลา (K3y R1 · M1 M2 N1) ═══
  await section("7", "ใบมอบหมายตอนเช้า: คำตอบหาย · เพิ่มกลับแล้วเลิกทำ · push ช้า", async () => {
    const B = await mkBoard("แปด", A, { adm: "ADMIN", ed: "EDITOR" }); const mk = (people = ["owner", "ed"]) => born(B, A, "17:00", null, people); const tick = (h: number, ids: string[]) => rem.sweepDueSoonReminders(new Date(at("00:00").getTime() + h * HOUR + 1500), { cardIds: ids }); const mine = async (id: string) => (await slipsOf([id])).filter((s) => s.title === ASSIGN).map((s) => nameOf(s.recipientUserId)).sort(); const pushesOf = (id: string) => pushed.filter((x) => x.text.includes(`card=${id}`)).map((x) => x.to.slice(0, -1).split("-").at(-1)).sort();
    for (const n of ["owner", "adm", "ed", "vw"]) await P.pushDevice.upsert({ where: { expoToken: `ExponentPushToken[${TAG}-${n}]` }, create: { userId: uid[n], tenantId: T, expoToken: `ExponentPushToken[${TAG}-${n}]`, platform: "ios" }, update: {} });
    const lost = async (id: string, times: number, run: () => Promise<unknown>) => { const o = P.appNotification; const was = o.create; let left = times; o.create = async (x: Any) => { let row: Any, err: unknown; try { row = await was.call(o, x); } catch (e) { err = e; } if (x?.data?.body?.includes(id) && left-- > 0) throw new TypeError("คำตอบหาย"); if (err) throw err; return row; }; try { await run(); } finally { o.create = was; } return left <= 0; };
    const a = await mk(), b = await mk(); pushed.length = 0; const hitA = await lost(a, 1, () => tick(8, [a])); await tick(9, [a]); const hitB = await lost(b, 4, () => tick(8, [b])); await tick(9, [b]); await tick(10, [b]);
    chk("NK3V-7.1", "เขียนใบแล้วคำตอบหาย (ครั้งเดียว · ทุกครั้งในรอบ): คนละใบเดียว ไม่ซ้ำ ไม่หาย และ push คนละครั้ง", hitA && hitB && same(await mine(a), ["ed", "owner"]) && same(await mine(b), ["ed", "owner"]) && same(pushesOf(a), ["ed", "owner"]) && same(pushesOf(b), ["ed", "owner"]), [hitA, hitB, await mine(a), await mine(b), pushesOf(a), pushesOf(b)]);
    const z = await mk(); pushed.length = 0; { const o = P.kanbanDigestSent; const was = o.createMany; let left = 1; o.createMany = async (x: Any) => { const r = await was.call(o, x); if (x?.data?.some?.((y: Any) => y.periodKey === watch.assignKey(z) && y.userId === uid.ed) && left-- > 0) throw new TypeError("คำตอบหาย"); return r; }; try { await tick(8, [z]); } finally { o.createMany = was; } } await tick(9, [z]);
    chk("NK3V-7.4", "จองหลักฐานสำเร็จแต่คำตอบหาย: คนนั้นไม่ถูกนับว่าได้แล้ว ยังได้ใบเดียว push เดียว", same(await mine(z), ["ed", "owner"]) && same(pushesOf(z), ["ed", "owner"]), [await mine(z), pushesOf(z)]);
    const bulk = async (id: string, body: Any) => (await go("adm")("POST", `/boards/${B.id}/cards/bulk`, { cardIds: [id], ...body })).data.undoToken as string; const undo = async (token: string) => { const r = await go("adm")("POST", "/undo", { token }); if (r.data?.restored !== 1) throw new Error(`undo ${r.status} ${r.text.slice(0, 200)}`); };
    const c = await mk(), d = await mk(); const got = await clock([c, d], { 5: async () => { const t1 = await bulk(c, { removeAssigneeUserIds: [uid.ed] }); const t2 = await bulk(c, { addAssigneeUserIds: [uid.ed] }); await undo(t2); await undo(t1); await undo(await bulk(d, { removeAssigneeUserIds: [uid.ed] })); } }, 10);
    chk("NK3V-7.2", "ถอด → เพิ่มกลับ (ได้ใบทันที) → เลิกทำทั้งสอง: ไม่ได้ใบเช้าซ้ำ · คนที่ไม่เคยได้ใบ (ถอดแล้วเลิกทำเฉย ๆ) ยังได้ใบเช้า", same(got(c), ["05:00* มอบ ed", "08:00 มอบ owner"]) && same(got(d), ["08:00 มอบ ed", "08:00 มอบ owner"]), [got(c), got(d)]);
    const y = await mk(); pushed.length = 0; { const o = P.appNotification; const was = o.create; let mid = true; o.create = async (x: Any) => { if (mid && x?.data?.body?.includes(y)) { mid = false; await tick(8, [y]); } return was.call(o, x); }; try { await tick(8, [y]); } finally { o.create = was; } await tick(9, [y]); }
    chk("NK3V-7.5", "cron ตัวที่สองเข้ามาระหว่างจองกับเขียนใบของคนแรก: คนละใบเดียว push เดียว ไม่มีใครหาย", same(await mine(y), ["ed", "owner"]) && same(pushesOf(y), ["ed", "owner"]), [await mine(y), pushesOf(y)]);
    const w = await mk(["ed"]); await P.appNotification.create({ data: { tenantId: T, recipientUserId: uid.ed, title: ASSIGN, body: `x · /app/sys/${SYS}/kanban/b/${B.id}?card=${w}`, createdAt: new Date(BORN.getTime() - DAY) } }); await tick(8, [w]); chk("NK3V-7.6", "ใบมอบหมายที่ลงเวลาก่อนการ์ดเกิดไม่นับว่าได้แล้ว", same(await mine(w), ["ed", "ed"]), await mine(w));
    const four = ["owner", "adm", "ed", "vw"]; const e = await mk(four), f = await mk(["ed"]); pushed.length = 0; const wasMs = SL.ms!; SL.ms = 60_000; pushMs = 20_000; const t0 = Date.now(); const lines: string[] = []; const log = console.log; console.log = (...x: unknown[]) => { lines.push(x.map(String).join(" ")); }; try { await tick(8, [e, f]); } finally { console.log = log; } const used = Date.now() - t0; pushMs = 0; skew = 0; const e8 = (await mine(e)).length + (await mine(f)).length; const line = lines.find((x) => x.includes("morning-assigned")) ?? ""; await tick(9, [e, f]); SL.ms = wasMs;
    chk("NK3V-7.3", "push ค้างนาน: รอบหยุดระหว่างคนในใบเดียวกัน เกินเพดานไม่เกินหนึ่ง push · ที่เหลือนับเป็นค้าง และได้ชั่วโมงหน้า ไม่ซ้ำ", used < 60_000 + 20_000 + 5000 && e8 > 0 && e8 <= 3 && / left=[12] /.test(line) && same(await mine(e), [...four].sort()) && same(await mine(f), ["ed"]) && pushed.length === 5, [used, e8, line, await mine(e), await mine(f), pushed.length]);
  });

  // ═══ 8 หลายใบในคำสั่งเดียว (K3y R1 · N2 ของผู้ตรวจ) ═══
  await section("8", "เลิกทำ/ส่งใบเช้าหลายใบพร้อมกัน: ของใบใครใบมัน", async () => {
    const [B, PV] = [await mkBoard("เก้า", A, { adm: "ADMIN", ed: "EDITOR" }), await mkBoard("ลับเก้า", A, { adm: "ADMIN" }, "PRIVATE")]; const { mirrorCard } = (await import("@/lib/modules/kanban/mirror" as string)) as Any; const as = { ...A, actorUserId: uid.adm }; const ids4 = (...n: string[]) => n.map((x) => uid[x]!);
    const seats = async (id: string) => [((await P.kanbanCard.findUnique({ where: { id } })) as Any).assigneeUserId, ((await P.kanbanCardAssignee.findMany({ where: { cardId: id }, orderBy: { userId: "asc" } })) as Any[]).map((r) => [nameOf(r.userId), r.assignedAt.toISOString(), r.assignedById])];
    const plain = async (rows: [string, number, string][]) => { const id = await mkCard(B, { assigneeUserId: uid[rows[0]![0]] }); for (const [n, days, by] of rows) await P.kanbanCardAssignee.create({ data: { cardId: id, userId: uid[n], tenantId: T, assignedAt: new Date(Date.now() - days * DAY), assignedById: uid[by] } }); return id; };
    const roundTrip = async (ids: string[], body: Any) => { const was = await Promise.all(ids.map(seats)); const r = await go("adm")("POST", `/boards/${B.id}/cards/bulk`, { cardIds: ids, ...body }); const mid = await Promise.all(ids.map(seats)); const u = await go("adm")("POST", "/undo", { token: r.data.undoToken }); return { ok: u.data?.restored === ids.length && !same(mid, was) && same(await Promise.all(ids.map(seats)), was), was, now: await Promise.all(ids.map(seats)), text: r.text + u.text }; };
    const x = await roundTrip([await plain([["ed", 5, "owner"]]), await plain([["ed", 2, "adm"]])], { removeAssigneeUserIds: ids4("ed") }); chk("NK3V-8.1", "คนเดียวกันบนสองใบ คนละเวลามอบและคนละผู้มอบ: ย้อนแล้วคืนของใบนั้นเอง", x.ok, [x.was, x.now]);
    const y = await roundTrip([await plain([["owner", 9, "adm"], ["ed", 8, "adm"]]), await plain([["ed", 7, "owner"], ["vw", 6, "owner"]])], { removeAssigneeUserIds: ids4("ed"), addAssigneeUserIds: ids4("vw") }); chk("NK3V-8.2", "สองใบคนละชุดคน: คนที่เพิ่มในใบหนึ่งถูกเอาออก แม้เขาเป็นคนเดิมของอีกใบ", y.ok, [y.was, y.now]);
    const src = await born(PV, A, "17:00", 1440, ["vw"]), other = await born(B, A, "17:00", null, ["vw"]); const seat = (await mirrorCard(as, { cardId: src, toBoardId: B.id })).mirrorId as string; await rem.sweepDueSoonReminders(new Date(at("08:00").getTime() + 1500), { cardIds: [src, other] }); const list = async (...ids: string[]) => (await slipsOf(ids)).map((s) => `${s.title === ASSIGN ? "มอบ" : "เตือน"} ${nameOf(s.recipientUserId)}`).sort();
    chk("NK3V-8.3", "รอบเดียวกัน ใบหนึ่งได้ใบเตือนผ่านใบสะท้อน: อีกใบของคนเดียวกันยังได้ใบมอบหมาย", same(await list(src, seat), ["เตือน vw"]) && same(await list(other), ["มอบ vw"]), [await list(src, seat), await list(other)]);
    const put = await go("adm")("PUT", `/cards/${await plain([["ed", 5, "owner"]])}/assignees`, { userIds: ids4("vw") }); chk("NK3V-8.4", "คำตอบของคำสั่งตั้งผู้รับ/หลายใบ/เลิกทำ ไม่มีเวลามอบหรือผู้มอบเดิม", put.status === 200 && same(Object.keys(put.data).sort(), ["added", "assigneeUserIds", "cardId", "ok"]) && !/removedSeats|assignedAt|assignedById/.test(put.text + x.text + y.text), [put.status, put.text]);
  });

  // ═══ 9 คนหลักของลูกงานซ้ำ (K3y R1 · N3) ═══
  await section("9", "คนหลักของใบลูก = คนหลักของแม่", async () => {
    const B = await mkBoard("สิบ", A, { adm: "ADMIN", ed: "EDITOR" }); const people = ["vw", "ed", "adm", "owner"]; const bad: string[] = []; let n = 0;
    const mainOf = async (id: string) => { const m = ((await P.kanbanCard.findUnique({ where: { id } })) as Any).assigneeUserId; return m && nameOf(m); };
    for (let i = 0; i < 8; i++) { const who = [...people.slice(i % 4), ...people.slice(0, i % 4)].slice(0, 2 + (i % 3)); const id = await born(B, A, "17:00", null, who, {}, i < 4 ? undefined : async (p) => { const r = await go("adm")("POST", `/boards/${B.id}/cards/bulk`, { cardIds: [p], removeAssigneeUserIds: [uid[who[0]!]] }); await go("adm")("POST", "/undo", { token: r.data.undoToken }); }); n++; const kids = ((await P.kanbanCardAssignee.findMany({ where: { cardId: id } })) as Any[]).map((r) => nameOf(r.userId)).sort(); if ((await mainOf(id)) !== who[0] || !same(kids, [...who].sort())) bad.push(`${i} แม่ ${who} → ลูก ${await mainOf(id)} [${kids}]`); }
    chk("NK3V-9.1", "แม่ 8 แบบ (คนหลักต่างกัน · เคยถอดคนหลักแล้วเลิกทำ): คนหลักของลูกตรงกับแม่ทุกใบ คนครบ", bad.length === 0 && n === 8, bad);
    const later: string[] = []; for (const m of ["ed", "vw", "owner"]) { const id = await born(B, A, "17:00", null, ["ed", "vw", "owner"], {}, (p) => P.kanbanCard.update({ where: { id: p }, data: { assigneeUserId: uid[m] } })); if ((await mainOf(id)) !== m) later.push(`${m} → ${await mainOf(id)}`); } chk("NK3V-9.3", "แม่ที่คนหลักไม่ใช่คนที่ถูกมอบก่อน: ลูกได้คนหลักของแม่", later.length === 0, later);
    const old = await born(B, A, "17:00", null, ["ed", "vw"], {}, (p) => P.kanbanCard.update({ where: { id: p }, data: { assigneeUserId: null } })); const order = ((await P.kanbanCardAssignee.findMany({ where: { cardId: ((await P.kanbanCard.findUnique({ where: { id: old } })) as Any).recurrenceParentId }, orderBy: [{ assignedAt: "asc" }, { userId: "asc" }] })) as Any[]).map((r) => nameOf(r.userId)); chk("NK3V-9.2", "แม่ไม่มีช่องคนหลัก: ใช้คนที่ถูกมอบก่อน", (await mainOf(old)) === order[0], [await mainOf(old), order]);
  });
} catch (e) {
  chk("NK3V-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3v")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3V-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3v =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
