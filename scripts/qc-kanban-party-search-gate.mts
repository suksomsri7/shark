// QC — บอร์ดงาน: ช่องค้นผู้ติดต่อของป๊อปอัป "เพิ่มการเชื่อม" ใช้ด่านเดียวกับลิงก์ชนิด PARTY (K3o)
// ข้อสอบเรียก `searchPartiesForLink` (ทางค้นเดียวของโมดูล — `searchPartyForLinkAction` เรียกตัวนี้) ด้วย ctx แบบเดียวกับที่ action ประกอบ
// + ประวัติการ์ด/บอร์ดไม่ส่งชื่อของสิ่งที่ผูกไว้ (`data.label`) ให้ใคร ยกเว้นลิงก์ URL (NKPS-9.*)
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3O-*` ที่สร้างเองและลบเมื่อจบ
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-party-search-gate
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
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
const TAG = `sec-k3o-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { toActor } = (await import("@/lib/modules/kanban/access" as string)) as Any;
  const lk = (await import("@/lib/modules/kanban/links" as string)) as Any;

  const shop = async (n: string) => {
    const id = (await P.tenant.create({ data: { name: `SEC-K3O-${n} ${rand}`, slug: `${TAG}-${n}` } })).id as string; TENANTS.push(id);
    return { id, sys: (await createSystem(id, "KANBAN", `บอร์ดงาน ${rand}`)).id as string };
  };
  const [A, B] = [await shop("a"), await shop("b")];
  const WORD = `ลูกค้าลับ ${rand}`;
  const names = [`${WORD} หนึ่ง`, `${WORD} สอง`]; const FOREIGN = `${WORD} ร้านอื่น`;
  for (const name of names) await P.party.create({ data: { tenantId: A.id, name, phone: "0800000000" } });
  await P.party.create({ data: { tenantId: B.id, name: FOREIGN } });

  // ═══ ผู้เรียก: เห็นชื่อผู้ติดต่อหรือไม่ ═══
  const base = { "kanban.board.read": true, "kanban.card.update": true };
  type Who = { role: string; permissions: Any; unitAccess: string[]; see: boolean; note: string; id?: string };
  const people: Record<string, Who> = {
    board: { role: "STAFF", permissions: base, unitAccess: ["*"], see: false, note: "พนักงานมีแค่สิทธิ์บอร์ดงาน" },
    boardAll: { role: "STAFF", permissions: { "kanban.*": true }, unitAccess: ["*"], see: false, note: "พนักงานมีสิทธิ์บอร์ดงานทุกข้อ" },
    off: { role: "STAFF", permissions: { ...base, "crm.contact.read": false, "account.*": false }, unitAccess: ["*"], see: false, note: "พนักงานที่ปิดสิทธิ์ CRM/บัญชีไว้ (ค่า false)" },
    other: { role: "STAFF", permissions: { ...base, "pos.*": true, "booking.*": true }, unitAccess: ["*"], see: false, note: "พนักงานมีสิทธิ์ระบบอื่นที่ไม่ใช่ CRM/บัญชี/ผู้ติดต่อ" },
    member: { role: "STAFF", permissions: { ...base, "member.*": true, "member.profile.read": true }, unitAccess: ["*"], see: false, note: "พนักงานมีสิทธิ์สมาชิกอย่างเดียว" },
    crm: { role: "STAFF", permissions: { ...base, "crm.contact.read": true }, unitAccess: ["*"], see: true, note: "พนักงานมีสิทธิ์ CRM" },
    account: { role: "STAFF", permissions: { ...base, "account.doc.view": true }, unitAccess: ["*"], see: true, note: "พนักงานมีสิทธิ์บัญชี" },
    party: { role: "STAFF", permissions: { ...base, "party.*": true }, unitAccess: ["*"], see: true, note: "พนักงานมีสิทธิ์ผู้ติดต่อ" },
    manager: { role: "MANAGER", permissions: {}, unitAccess: [], see: true, note: "ผู้จัดการ" },
    owner: { role: "OWNER", permissions: {}, unitAccess: [], see: true, note: "เจ้าของร้าน" },
  };
  for (const [n, w] of Object.entries(people)) {
    const u = await P.user.create({ data: { email: `${TAG}-${n}@qc.invalid`, name: `คน ${n}` } }); USERS.push(u.id); w.id = u.id;
    await P.membership.create({ data: { userId: u.id, tenantId: A.id, role: w.role, permissions: w.permissions, unitAccess: w.unitAccess, acceptedAt: new Date() } });
  }

  /** ค้นแบบเดียวกับ action: สำเร็จ = รายชื่อ · ล้ม = ไม่มีรายชื่อ + ข้อความที่ผู้ใช้ได้รับ */
  type Out = { names: string[]; message: string | null; text: string };
  const find = async (ctx: Any, q: string): Promise<Out> => {
    try { const r = (await lk.searchPartiesForLink(ctx, q)) as { id: string; name: string }[]; return { names: r.map((x) => x.name).sort(), message: null, text: JSON.stringify(r) }; }
    catch (e) { const message = e instanceof Error ? e.message : String(e); return { names: [], message, text: message }; }
  };
  const ctxOf = (w: Who) => ({ tenantId: A.id, systemId: A.sys, actorUserId: w.id });
  const denied = (o: Out) => o.names.length === 0 && !o.text.includes(WORD) && /ไม่มีสิทธิ์.*ผู้ติดต่อ/.test(o.message ?? "");
  const seen = (o: Out) => o.message === null && isDeepStrictEqual(o.names, [...names].sort());

  for (const [n, w] of Object.entries(people)) {
    const o = await find(ctxOf(w), WORD);
    chk(`NKPS-1.${n}`, `${w.note} → ${w.see ? "ค้นเจอผู้ติดต่อของร้านครบ" : "ไม่ได้ชื่อใด ๆ + ข้อความว่าไม่มีสิทธิ์"}`, w.see ? seen(o) : denied(o), o);
    // กติกาเดียวกับลิงก์ PARTY บนการ์ด: คนที่ค้นได้ = คนที่เห็นชื่อในแถวเชื่อม
    const row = lk.LINK_TYPES.PARTY.canView(toActor(w.id, w), { title: names[0] });
    chk(`NKPS-2.${n}`, `${w.note} → ผลค้นตรงกับด่านแสดงชื่อของลิงก์ผู้ติดต่อ`, row === w.see && (o.names.length > 0) === row, { row, o });
  }

  const missing = await find(ctxOf(people.board!), `ไม่มีชื่อนี้ ${rand}`);
  chk("NKPS-3", "คนไม่มีสิทธิ์ค้นชื่อที่ไม่มีอยู่ = ข้อความเดียวกับชื่อที่มี (เดาไม่ได้ว่ามีลูกค้าคนนี้)", denied(missing), missing);
  const none = await find(ctxOf(people.crm!), `ไม่มีชื่อนี้ ${rand}`);
  chk("NKPS-4", "คนมีสิทธิ์ค้นชื่อที่ไม่มีอยู่ = รายการว่าง ไม่ใช่ข้อผิดพลาด", none.message === null && none.names.length === 0, none);
  const cross = await find({ tenantId: B.id, systemId: B.sys, actorUserId: people.owner!.id }, WORD);
  chk("NKPS-5", "เจ้าของร้านอื่นค้นในร้านที่ตัวเองไม่ได้เป็นสมาชิก = ไม่ได้ชื่อ", cross.names.length === 0 && !cross.text.includes(FOREIGN) && cross.message !== null, cross);
  const nobody = await find({ tenantId: A.id, systemId: A.sys, actorUserId: null }, WORD);
  chk("NKPS-6", "ผู้เรียกที่ไม่มีตัวตน = ไม่ได้ชื่อ", nobody.names.length === 0 && nobody.message !== null, nobody);
  await P.membership.updateMany({ where: { tenantId: A.id, userId: people.crm!.id }, data: { permissions: base } });
  const revoked = await find(ctxOf(people.crm!), WORD);
  chk("NKPS-7", "ถอนสิทธิ์ CRM แล้วค้นซ้ำ = ไม่ได้ชื่อทันที", denied(revoked), revoked);

  // ═══ ทางค้นมีทางเดียว ═══ (action ผูกกับ session เรียกตรงไม่ได้ ⇒ ตรวจว่าไม่มีไฟล์อื่นในโมดูลค้นทะเบียนผู้ติดต่อเอง)
  const files = (readdirSync("src/lib/modules/kanban", { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
  const callers = files.filter((f) => /\bsearchByName\s*\(/.test(readFileSync(`src/lib/modules/kanban/${f}`, "utf8")));
  const act = readFileSync("src/lib/modules/kanban/actions.ts", "utf8").split("export async function searchPartyForLinkAction")[1]?.split("\n}\n")[0] ?? "";
  chk("NKPS-8", "ทะเบียนผู้ติดต่อถูกค้นจาก links.ts ที่เดียว และ action ส่งข้อความล้มกลับ", isDeepStrictEqual(callers, ["links.ts"]) && /searchPartiesForLink\(ctx,/.test(act) && /e instanceof KanbanForbiddenError\) return \{ ok: false as const, message: e\.message \}/.test(act), { callers }, "MAJOR");

  // ═══ ประวัติ: ชื่อของสิ่งที่ผูกไว้ไม่ออก ═══
  const svc = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const act9 = (await import("@/lib/modules/kanban/activity" as string)) as Any;
  const { matchOp } = (await import("@/lib/modules/kanban/api/registry" as string)) as Any;
  const { kanbanApiKeyActor } = (await import("@/lib/modules/kanban/api/actor" as string)) as Any;
  const { cardCompleted } = (await import("@/lib/platform/kanban-outbound" as string)) as Any;
  const ownerId = people.owner!.id!;
  const octx = ctxOf(people.owner!);
  const board = await svc.createBoard({ tenantId: A.id, systemId: A.sys, name: `บอร์ด ${rand}`, visibility: "TENANT", createdById: ownerId });
  const col = await P.kanbanColumn.findFirst({ where: { boardId: board.id } }) ?? await svc.createColumn({ tenantId: A.id, systemId: A.sys, boardId: board.id, name: "รอทำ" });
  const card = await svc.createCard({ tenantId: A.id, systemId: A.sys, columnId: col.id, title: `การ์ด ${rand}`, createdById: ownerId });
  const pid = (await P.party.findFirst({ where: { tenantId: A.id, name: names[0] } })).id as string;
  const URL_LABEL = `สเปกอุปกรณ์ ${rand}`;
  const link = await lk.addLink(octx, card.id, { linkType: "PARTY", linkId: pid, label: names[0] }); // ป๊อปอัปส่งชื่อเป็น label แบบนี้
  const url = await lk.addLink(octx, card.id, { linkType: "URL", linkId: "https://example.com/spec.pdf", label: URL_LABEL });
  await lk.removeLink(octx, card.id, link.id);
  await lk.addLink(octx, card.id, { linkType: "PARTY", linkId: pid, label: names[0] }); // ผูกกลับ
  await lk.removeLink(octx, card.id, url.id);
  // แถวเก่าของทุกชนิดที่ไม่ใช่ URL + แถวที่ไม่บอกชนิด
  const kinds = [...(lk.LINK_TYPE_KINDS as string[]).filter((k) => k !== "URL"), null];
  await P.kanbanActivity.createMany({ data: kinds.flatMap((k) => ["LINK_ADDED", "LINK_REMOVED"].map((type) => ({ tenantId: A.id, boardId: board.id, cardId: card.id, actorUserId: ownerId, type, data: { ...(k ? { linkType: k } : {}), label: `${WORD} ${k}` } }))) });
  // รอยเอกสารบัญชีตอนปิดการ์ด — เรียกตัวเขียนจริง (ลิงก์สร้างตรง เพราะตัวเขียนไม่อ่านเอกสาร)
  await P.kanbanCardLink.create({ data: { tenantId: A.id, systemId: A.sys, cardId: card.id, linkType: "ACCOUNT_DOC", linkId: `doc-${rand}`, label: `${WORD} ใบแจ้งหนี้` } });
  await cardCompleted({ tenantId: A.id, type: "kanban.card.completed", payload: { cardId: card.id, boardId: board.id, completedAt: new Date().toISOString(), actorUserId: ownerId } });
  const raw = (await P.kanbanActivity.findMany({ where: { tenantId: A.id, cardId: card.id } })) as Any[];
  const LINKS = 5 + kinds.length * 2;
  const isLink = (t: string) => t === "LINK_ADDED" || t === "LINK_REMOVED";
  chk("NKPS-9.0", "ตัวควบคุม: ในฐานมีชื่ออยู่จริง (ผูก 2 · ถอด 1 · แถวเก่าทุกชนิด · รอยเอกสาร)", raw.filter((r) => isLink(r.type)).length === LINKS && raw.filter((r) => JSON.stringify(r.data).includes(WORD)).length === LINKS - 2 + 1 && raw.some((r) => r.data?.outbound === "ACCOUNT_DOC"), raw.map((r) => [r.type, r.data]));

  const key = kanbanApiKeyActor({ tenantId: A.id, systemId: A.sys, keyId: `k-${rand}`, keyName: "qc", scopes: ["kanban.board.read"] });
  const rest = async (kind: "cards" | "boards", id: string) => { const m = matchOp("GET", [kind, id, "activity"]); return m.op.handler({ actor: key, params: m.params, input: { take: 100 } }); };
  const reads: Record<string, () => Promise<Any>> = {};
  for (const n of ["board", "owner"]) {
    const c = ctxOf(people[n]!);
    reads[`${n}.card`] = () => act9.listCardActivity(c, card.id, { take: 100 });
    reads[`${n}.board`] = () => act9.listBoardActivity(c, board.id, { take: 100 });
    reads[`${n}.timeline`] = async () => { const r = await act9.listCardTimeline(c, card.id, { take: 100 }); return { ...r, items: r.items.filter((i: Any) => i.kind === "activity").map((i: Any) => i.activity ?? i) }; };
  }
  reads["key.card"] = () => rest("cards", card.id);
  reads["key.board"] = () => rest("boards", board.id);
  for (const [n, read] of Object.entries(reads)) {
    const r = await read().catch((e: Any) => ({ items: [], error: String(e?.message ?? e) }));
    const text = JSON.stringify(r);
    const rows = r.items.filter((i: Any) => isLink(i.type)) as Any[];
    chk(`NKPS-9.${n}.name`, `${n}: อ่านประวัติครบทุกแถว แต่ไม่มีชื่อของสิ่งที่ผูกไว้ทั้งก้อน`, rows.length === LINKS && !text.includes(WORD), r.error ?? { rows: rows.length, leaked: r.items.filter((i: Any) => JSON.stringify(i).includes(WORD)).length });
    const urls = rows.filter((i) => i.data.linkType === "URL");
    const doc = r.items.find((i: Any) => i.data?.outbound === "ACCOUNT_DOC");
    chk(`NKPS-9.${n}.keep`, `${n}: ป้ายของลิงก์ URL ยังอยู่ทั้งตอนผูกและถอด · ชนิดของลิงก์และรอยเอกสารช่องอื่นยังอยู่`, urls.length === 2 && urls.every((i) => i.data.label === URL_LABEL) && rows.filter((i) => i.data.linkType === "PARTY").length === 5 && doc?.data.linkId === `doc-${rand}`, r.error ?? { urls, doc });
  }
} catch (e) {
  chk("NKPS-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.message.slice(-600)} ${e.stack?.split("\n").slice(1, 4).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("NKPS-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC kanban party search gate =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR 0`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
