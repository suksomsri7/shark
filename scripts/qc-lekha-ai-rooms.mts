// QC — ใบ W03a "ชนิดห้อง Lekha AI · ที่มาของข้อเสนอ · ผูกข้อเสนอกับแถวงาน" (รหัส LAI-3.x) — เขียนก่อนโค้ด
//   LAI-3.1a รหัสห้อง · b ที่มา 8 แบบ · c ไม่มีที่มา = UNKNOWN · d startTask ไม่รับห้องที่ไม่ใช่ · e สร้างใบนอกงาน = ไม่เกิดใบ
//   LAI-3.1f งานล้มใบยังผูก/รันซ้ำใบเดียว/แผนปฏิเสธ · g ไม่มีแถวแชทเดิม
//   LAI-3.8 ของเดิมเท่าเดิม: 13 ห้องเก่า × 3 บทบาท × 5 ชนิดงาน + แผน เทียบกับ scripts/fixtures/lekha-ai-rooms-ref.json (เก็บจากโค้ดก่อนแก้)
// รัน: studio-run.sh --no-fallback qc qc-lekha-ai-rooms
// เก็บไฟล์อ้างอิงใหม่ (ทำได้เฉพาะบนโค้ดที่ยืนยันแล้วว่า "ของเดิม" ถูก): studio-run.sh --no-fallback --set LAI3_WRITE_REF=<commit> --pull scripts/fixtures/lekha-ai-rooms-ref.json qc qc-lekha-ai-rooms
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve as resolvePath } from "node:path";
const { loadQcEnv } = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
loadQcEnv();
for (const k of ["LEKHA_OWN_AI", "SHARK_AI_KEY", "SHARK_AI_MOCK"]) delete process.env[k];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = resolvePath(import.meta.dirname, "..");
const REF = join(ROOT, "scripts/fixtures/lekha-ai-rooms-ref.json");
globalThis.fetch = (async () => new Response("blocked by qc", { status: 503 })) as typeof fetch;
const cks: { id: string; ok: boolean }[] = [];
const J = (v: unknown) => JSON.stringify(v);
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => { cks.push({ id, ok: !!ok }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ได้ ${(typeof act === "string" ? act : J(act) ?? "").slice(0, 900)}`}`); };
/** หนึ่งข้อ = หนึ่งฟังก์ชัน: โยน = แดงเฉพาะข้อนั้น */
const one = async (id: string, n: string, run: () => Promise<[unknown, unknown?]>) => { try { const [ok, act] = await run(); chk(id, n, ok, act); } catch (e) { chk(id, n, false, `โยน ${String(e instanceof Error ? (e.stack ?? e.message) : e).slice(0, 400)}`); } finally { clearFault(); } };
/** ปฏิเสธจริง = โยน Error ธรรมดาที่เป็นข้อความไทย (ฟังก์ชันไม่มี · Prisma/ฐานพัง ไม่นับว่าปฏิเสธ) */
const refused = async (f: () => Promise<unknown>): Promise<string | null> => { try { await f(); return null; } catch (e) { return (e as Error)?.constructor !== Error || !/[ก-๙]/.test(String((e as Error)?.message)) ? null : (e as Error).message; } };

// จดคำสั่ง SQL ของโพรเซสนี้ (ข้อ 3.8: ทางสร้างใบของห้องเก่าต้องเป็นคำสั่งเดิมทุกตัวอักษร)
const sql: { log: string[] | null } = { log: null };
{
  const pg: Any = createRequire(createRequire(import.meta.url).resolve("@prisma/adapter-pg"))("pg");
  const real = pg.Client.prototype.query;
  pg.Client.prototype.query = function (...a: Any[]) { sql.log?.push(typeof a[0] === "string" ? a[0] : String(a[0]?.text ?? "")); return real.apply(this, a); };
}
const { fault, clearFault, installPgFault } = (await import("./lib/qc-pg-fault.mts" as string)) as Any;
installPgFault();
const sqlOf = async <T,>(f: () => Promise<T>): Promise<[T, string[]]> => { sql.log = []; try { const r = await f(); return [r, sql.log!]; } finally { sql.log = null; } };

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const own: Any = await import("@/lib/ai/conversation-owner");
const props: Any = await import("@/lib/ai/proposals");
const plans: Any = await import("@/lib/ai/plans");
const key: Any = await import("@/lib/ai/tool-call-key");
const inbox: Any = await import("@/lib/ai/secretary/inbox");
const rooms: Any = await import("@/lib/ai/grant-room-origins");
const tools: Any = await import("@/lib/ai/tools");
const T: Any = await import("@/lib/ai/lekha/tasks" as string);
const ctxm: Any = await import("@/lib/ai/lekha/run-context" as string).catch(() => ({}));
const org: Any = await import("@/lib/ai/proposal-origin" as string).catch(() => ({}));
const sysSvc: Any = await import("@/lib/modules/system/service");

const RUN = Date.now().toString(36);
const uid = (n: string) => `qclai3-${n}-${RUN}`;
const U = { O: uid("o"), M: uid("m"), S: uid("s"), B: uid("b") };
const hex = () => randomBytes(12).toString("hex");
const lk = (u: string) => `u~${u}~lk${hex()}`, lj = (u: string) => `u~${u}~lj${hex()}`;
const tids: string[] = [];
const STAFF_PERMS = { "ai.chat.send": true, "kb.article.create": true, "chat.message.send": true };
const M = { O: { role: "OWNER", unitAccess: ["*"], permissions: {} }, M: { role: "MANAGER", unitAccess: ["none"], permissions: {} }, S: { role: "STAFF", unitAccess: ["*"], permissions: STAFF_PERMS }, B: { role: "STAFF", unitAccess: ["*"], permissions: STAFF_PERMS } } as Any;
type Who = "O" | "M" | "S" | "B";
const mem = (tenantId: string, w: Who, over: Any = {}) => ({ kind: "member", tenantId, userId: U[w], membership: { ...M[w], ...over } }) as Any;
const shop = async (n: string, lekha: Any = null) => {
  const t = await prisma.tenant.create({ data: { name: `QC ห้อง ${n}`, slug: `qc-lai3-${n}-${RUN}`, status: "ACTIVE" } });
  tids.push(t.id);
  if (lekha) await P.lekhaAiShop.create({ data: { tenantId: t.id, ...lekha } });
  return t.id;
};
const now = new Date();
const ON = { allowedAt: now, openedAt: now };
const exp = () => new Date(Date.now() + 3600_000);
const KB = (title: string) => ({ kind: "kb_create_article", summary: `เพิ่มบทความ "${title}" เข้าคลังความรู้`, payload: { title, body: "เนื้อหา" } });
const inRoom = async (c: string) => (c ? ((await P.aiProposal.count({ where: { conversationId: c } })) as number) : -1); // ไม่มีรหัสห้อง = ผิดเสมอ
const task = (id: string) => P.lekhaAiTask.findUnique({ where: { id } });

try {
  for (const id of Object.values(U)) await prisma.user.create({ data: { id, email: `${id}@example.com`, name: id } });

  // ═════════════ LAI-3.8 ของเดิมเท่าเดิม ═════════════
  console.log("\n── LAI-3.8 · ห้องเดิมทุกชนิดให้ผลเท่าก่อนแก้ ──");
  const snap = await (async () => {
    const t = await shop("ref");
    for (const w of ["O", "M", "S"] as const) await P.membership.create({ data: { userId: U[w], tenantId: t, ...M[w], acceptedAt: now } });
    await P.aiSystemAccess.create({ data: { tenantId: t, module: "chat", level: "DRAFT", setById: U.O } });
    const unit = await prisma.businessUnit.create({ data: { tenantId: t, type: "SHOP", name: "สาขาไกล", slug: `lai3-${RUN}` } as Any });
    const chatSys = await sysSvc.createSystem(t, "CHAT", "แชท QC");
    const contact = await P.chatContact.create({ data: { tenantId: t, systemId: chatSys.id, channel: "WEBCHAT", externalUserId: `lai3-${RUN}`, displayName: "ลูกค้า" } });
    const far = await P.chatConversation.create({ data: { tenantId: t, systemId: chatSys.id, channel: "WEBCHAT", contactId: contact.id, status: "OPEN", unitId: unit.id } });
    const apiKey = await P.apiKey.create({ data: { tenantId: t, name: "คีย์ QC", keyHash: `lai3-${RUN}`, prefix: "sk_qc_lai3" } });
    const conv = async (id?: string) => (await P.aiConversation.create({ data: { ...(id ? { id } : {}), tenantId: t, title: "QC" } })).id as string;
    const mine = (w: Who) => `u~${U[w]}~${hex()}`;
    const R: [string, string][] = [
      ["secretary", await conv(mine("S"))], ["chat-staff", await conv(mine("S"))], ["chat-manager", await conv(mine("M"))], ["chat-owner", await conv(mine("O"))],
      ["api-key", await conv(`k~${apiKey.id}~${hex()}`)], ["oauth-staff", await conv(mine("S"))], ["oauth-owner", await conv(mine("O"))], ["oauth-revoked", await conv(mine("S"))],
      ["system", await conv(`s~scheduled-task~${hex()}`)], ["legacy-cuid", await conv()], ["crm-page", `crm:card:${RUN}`], ["bad-lk", `u~${U.S}~lk12ab`], ["bad-lj", `u~${U.S}~lj${hex()}0`],
    ];
    const idOf = Object.fromEntries(R) as Record<string, string>;
    const room = await P.aiRoom.create({ data: { conversationId: idOf["secretary"], tenantId: t, startedById: U.S, title: "ห้องเลขา", members: { create: [U.S, U.M].map((u) => ({ tenantId: t, userId: u, addedById: U.S, seeHistory: true })) } } });
    for (const [n, w, off] of [["oauth-staff", "S", null], ["oauth-owner", "O", null], ["oauth-revoked", "S", now]] as const)
      await P.mcpOAuthGrant.create({ data: { tenantId: t, userId: U[w], clientId: `lkc_${RUN}`, clientName: "แอป QC", redirectHost: "127.0.0.1", scope: "leka:read", resource: "x", conversationId: idOf[n], revokedAt: off } });
    const KINDS: [string, Any][] = [
      ["kb", KB("คู่มือ")],
      ["archive", { kind: "kanban_archive_card", summary: "เก็บการ์ดถาวร", payload: { cardId: "ไม่มีจริง" } }],
      ["chat", { kind: "chat.send", summary: "ส่งข้อความถึงลูกค้า 0812345678", payload: { conversationId: "ไม่มีจริง", body: "สวัสดี" } }],
      ["chat-far", { kind: "chat.send", summary: "ส่งข้อความถึงลูกค้าสาขาไกล", payload: { conversationId: far.id, body: "สวัสดี" } }],
      ["hr-self", { kind: "hr.me.leaves.create", summary: "ยื่นใบลาของฉัน", payload: { opId: "me.leaves.create", input: {}, params: {}, systemId: "ไม่มีจริง", requestedByUserId: U.S } }],
    ];
    const names = new Map<string, string>([[t, "<ร้าน>"], [room.id, "<แถวห้อง>"], [apiKey.id, "<คีย์>"], [far.id, "<แชทไกล>"], [RUN, "<รอบ>"], ...R.map(([n, id]) => [id, `<ห้อง ${n}>`] as const), ...Object.entries(U).map(([w, id]) => [id, `<คน ${w}>`] as const)]);
    const clean = (v: unknown): Any => {
      let s = J(v) ?? "null";
      for (const [id, n] of [...names].sort((a, b) => b[0].length - a[0].length)) s = s.split(id).join(n);
      return JSON.parse(s, (k, x) => (k === "createdAt" || k === "expiresAt" || k === "updatedAt" || k === "executedAt" ? (x ? "<เวลา>" : x) : x));
    };
    type Made = { label: string; room: string; kind: string; id: string; plan?: true };
    const make = async (tag: string, rec?: Any): Promise<Made[]> => {
      const lists = await Promise.all(R.map(async ([rn, c]) => {
        const out: Made[] = [];
        for (const [kn, k] of KINDS) {
          const input = { conversationId: c, ...k };
          const f = () => props.createProposal({ tenantId: t }, input);
          const r = await f();
          names.set(r.id, `<ใบ ${rn}/${kn}>`); out.push({ label: `${rn}/${kn}`, room: rn, kind: kn, id: r.id });
        }
        const pl = await plans.createPlan({ tenantId: t }, { conversationId: c, title: "แผน QC", steps: [{ kind: "kb_create_article", summary: "เพิ่มบทความ", payload: KB(`แผน`).payload }] });
        names.set(pl.id, `<แผน ${rn}>`); out.push({ label: `${rn}/plan`, room: rn, kind: "plan", id: pl.id, plan: true });
        return out;
      }));
      void tag; void rec;
      return lists.flat();
    };
    const out: Any = { create: {}, inbox: {}, badge: {}, full: {}, confirm: {}, reject: {} };
    // ทางสร้าง: คำสั่ง SQL ทุกตัวอักษร + แถวที่ได้ · รวมกุญแจกันซ้ำสองแบบ (ทีละคำสั่ง ไม่ขนาน)
    const keep: string[] = [];
    for (const [rn, c] of R) {
      const rows: Any = {};
      for (const [kn, k] of KINDS.slice(0, 3)) { const [r, log] = await sqlOf<Any>(() => props.createProposal({ tenantId: t }, { conversationId: c, ...k })); keep.push(r.id); names.set(r.id, "<ใบ>"); rows[kn] = clean({ sql: log, row: await P.aiProposal.findUnique({ where: { id: r.id } }) }); }
      const input = { conversationId: c, ...KB("กันซ้ำ") };
      const [twice, log2] = await sqlOf<Any>(async () => { const a = await key.withToolCallKey(`tc:m1:0`, () => props.createProposal({ tenantId: t }, input)); const b = await key.withToolCallKey(`tc:m1:0`, () => props.createProposal({ tenantId: t }, input)); return [a, b]; });
      const rk = (n: string) => key.requestKey({ id: `mi_${n}_${rn.replace(/\W/g, "")}_${RUN}`, print: "ab12", reuse: true });
      const [reuse, log3] = await sqlOf<Any>(async () => { const a = await key.withToolCallKey(rk("a"), () => props.createProposal({ tenantId: t }, { conversationId: c, ...KB("ใบเดิม") })); const b = await key.withToolCallKey(rk("b"), () => props.createProposal({ tenantId: t }, { conversationId: c, ...KB("ใบเดิม") })); return [a, b]; });
      keep.push(twice[0].id, twice[1].id, reuse[0].id, reuse[1].id);
      out.create[rn] = { ...rows, keyed: { same: twice[0].id === twice[1].id, sql: log2 }, reuse: { same: reuse[0].id === reuse[1].id, sql: log3 } };
    }
    await P.aiProposal.deleteMany({ where: { id: { in: keep } } });
    // กล่อง · badge · ใบเต็ม
    const base = await make("inbox");
    const can = await inbox.approvableIdsFor(t, [U.O, U.M, U.S]);
    for (const w of ["O", "M", "S"] as const) {
      const items = (await inbox.inboxForUser(U[w], { tenantId: t, take: 100 })) as Any[];
      out.inbox[w] = clean(items.map((i) => ({ ...i, label: names.get(i.id) })).sort((a, b) => (a.label < b.label ? -1 : 1)));
      const cnt = { total: items.length, canApprove: items.filter((i) => i.canApprove).length };
      out.badge[w] = { ...cnt, count: (await inbox.approvableCounts(t, [U[w]])).get(U[w]), ids: [...(can.get(U[w]) ?? [])].map((x: string) => names.get(x)).sort() };
      out.full[w] = {};
      await Promise.all(R.map(async ([rn]) => { for (const b of base.filter((x) => x.room === rn)) out.full[w][b.label] = clean(b.plan ? await inbox.inboxPlanFull(t, M[w], U[w], b.id) : await inbox.inboxProposalFull(t, M[w], U[w], b.id)); }));
    }
    await P.aiProposal.deleteMany({ where: { tenantId: t } }); await P.aiPlan.deleteMany({ where: { tenantId: t } });
    // กดยืนยัน / ตีกลับ — ใบใหม่ต่อคน
    for (const w of ["O", "M", "S"] as const) for (const act of ["confirm", "reject"] as const) {
      const set = await make(act); out[act][w] = {};
      await Promise.all(R.map(async ([rn]) => {
        for (const b of set.filter((x) => x.room === rn)) {
          const st = async () => (await (b.plan ? P.aiPlan : P.aiProposal).findUnique({ where: { id: b.id } })) as Any;
          const ans: Any[] = [];
          if (act === "reject") ans.push(await (b.plan ? plans.rejectPlan : props.rejectProposal)({ tenantId: t, actor: mem(t, w) }, b.id));
          else {
            const go = (o: Any) => (b.plan ? plans.executePlan(M[w], { tenantId: t }, b.id, { userId: U[w], ...o }) : props.executeProposal(M[w], { tenantId: t }, b.id, { userId: U[w], ...o }));
            ans.push(await go({})); if (ans[0].needsSecondConfirm) ans.push(await go({ confirm2x: true }));
          }
          const r = await st();
          out[act][w][b.label] = clean({ ans, status: r.status, note: r.resultNote ?? null });
        }
      }));
      await P.aiProposal.deleteMany({ where: { tenantId: t } }); await P.aiPlan.deleteMany({ where: { tenantId: t } });
    }
    out.actionLog = clean(await P.aiActionLog.groupBy({ by: ["kind", "approverId", "roomId"], where: { tenantId: t }, _count: true, orderBy: [{ kind: "asc" }, { approverId: "asc" }, { roomId: "asc" }] }));
    return { out, t, idOf };
  })();
  const sorted = (v: Any): Any => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
  const got = sorted(snap.out);
  if (process.env.LAI3_WRITE_REF) writeFileSync(REF, `${JSON.stringify({ commit: process.env.LAI3_WRITE_REF, ...got }, null, 1)}\n`);
  const { commit, ...ref } = existsSync(REF) ? JSON.parse(readFileSync(REF, "utf8")) : ({} as Any);
  const diff = (a: Any, b: Any, at: string, d: string[]): string[] => {
    if (J(a) === J(b) || d.length >= 6) return d;
    if (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], `${at}/${k}`, d); return d; }
    d.push(`${at}: เดิม ${(J(a) ?? "ไม่มี").slice(0, 160)} → ${(J(b) ?? "ไม่มี").slice(0, 160)}`); return d;
  };
  const N = (v: Any) => Object.values(v ?? {}).reduce((n: number, x: Any) => n + (Array.isArray(x) ? x.length : Object.keys(x).length), 0);
  chk("LAI-3.8a", `สร้างข้อเสนอในห้องเดิม: แถวและคำสั่ง SQL เท่าก่อนแก้ทุกตัวอักษร (${Object.keys(got.create).length} ห้อง · อ้างอิง ${commit ?? "ไม่มีไฟล์"})`, ref.create && J(ref.create) === J(got.create), diff(ref.create, got.create, "create", []));
  chk("LAI-3.8b", `กล่องรออนุมัติเท่าเดิม (${N(got.inbox)} รายการของ 3 บทบาท)`, ref.inbox && J(ref.inbox) === J(got.inbox), diff(ref.inbox, got.inbox, "inbox", []));
  chk("LAI-3.8c", `badge เท่าเดิม ${J(Object.values(got.badge).map((b: Any) => b.count))}`, ref.badge && J(ref.badge) === J(got.badge), diff(ref.badge, got.badge, "badge", []));
  chk("LAI-3.8d", `ใบเต็ม/แผนเต็มเท่าเดิม (${N(got.full)} คำตอบ)`, ref.full && J(ref.full) === J(got.full), diff(ref.full, got.full, "full", []));
  chk("LAI-3.8e", `คำตอบการกดยืนยันและสถานะใบเท่าเดิม (${N(got.confirm)} ครั้ง)`, ref.confirm && J(ref.confirm) === J(got.confirm) && J(ref.actionLog) === J(got.actionLog), [...diff(ref.confirm, got.confirm, "confirm", []), ...diff(ref.actionLog, got.actionLog, "log", [])]);
  chk("LAI-3.8f", `คำตอบการตีกลับเท่าเดิม (${N(got.reject)} ครั้ง)`, ref.reject && J(ref.reject) === J(got.reject), diff(ref.reject, got.reject, "reject", []));
  const flat = Object.values(got.confirm).flatMap((x: Any) => Object.entries(x)) as [string, Any][];
  const okN = flat.filter(([, v]) => v.ans.at(-1).ok).length, goneN = flat.filter(([, v]) => v.ans[0].gone).length, heldN = flat.filter(([, v]) => !v.ans.at(-1).ok && !v.ans[0].gone && v.status === "PENDING").length, failN = flat.filter(([, v]) => v.status === "FAILED").length;
  chk("LAI-3.8g", `ตัวคุม: ตารางไม่ได้มีแต่คำตอบแบบเดียว — ทำจริง ${okN} · มองไม่เห็น ${goneN} · ปฏิเสธคงค้าง ${heldN} · ล้ม ${failN} · แก้หนึ่งคำตอบ = ตรวจพบ`, okN > 10 && goneN > 10 && heldN > 5 && failN > 0 && diff(got.confirm, { ...got.confirm, S: { ...got.confirm.S, "chat-staff/kb": 1 } }, "x", []).length === 1, [okN, goneN, heldN, failN]);

  // ═════════════ LAI-3.1 ═════════════
  const t1 = await shop("1", ON), t2 = await shop("2", ON), tPaused = await shop("3", { ...ON, pausedAt: now }), tOff = await shop("4");
  for (const t of [t1, t2]) for (const w of ["O", "S"] as const) await P.membership.create({ data: { userId: U[w], tenantId: t, ...M[w], acceptedAt: now } });
  const S = mem(t1, "S"), O = mem(t1, "O"), B = mem(t1, "B"), S2 = mem(t2, "S");
  /** รันในบริบทของงาน */
  const during = (a: Any, taskId: string, fn: () => Promise<Any>) => ctxm.withLekhaTask({ tenantId: a.tenantId, userId: a.userId, taskId }, fn);
  const propose = (tenantId: string, conversationId: string, title: string) => props.createProposal({ tenantId }, { conversationId, ...KB(title) });
  const begin = (a: Any, input: Any = {}) => T.startTask(a, { command: "เพิ่มบทความ", ...input });

  console.log("\n── LAI-3.1a · รหัสห้อง ──");
  const good = { k: lk(U.S), j: lj(U.S) }, h = hex();
  const bad = [`u~${U.S}~${h}`, `k~key1~lk${h}`, `s~scheduled-task~lj${h}`, `u~${U.S}~lk${h}0`, `u~${U.S}~lk${h.slice(1)}`, `u~${U.S}~LK${h}`, `u~${U.S}~lk${h.toUpperCase().replace(/^../, "AB")}`, `u~${U.S}~lk${h}~x`, `u~${U.S}~x~lk${h}`, `u~~lk${h}`, `u~ ~lk${h}`, ` u~${U.S}~lk${h}`, `u~${U.S}~lk${h} `, `u~${U.S}~lk${h}\n`, `x\nu~${U.S}~lk${h}`, `u~${U.S}~lx${h}`, `crm:card:~lk${h}`, "", null, undefined, {}, [`u~${U.S}~lk${h}`]];
  await one("LAI-3.1a1", "lk = ห้องที่คนสั่ง · lj = งานอัตโนมัติ · บอกเจ้าของห้องถูก", async () => [J(own.lekhaRoomOf(good.k)) === J({ kind: "user", userId: U.S }) && J(own.lekhaRoomOf(good.j)) === J({ kind: "job", userId: U.S }), [own.lekhaRoomOf(good.k), own.lekhaRoomOf(good.j)]]);
  await one("LAI-3.1a2", `🔴 รหัสผิดรูป/ห้องเดิม/ห้องคีย์/ค่าแปลก ${bad.length} แบบ = ไม่ใช่ห้อง Lekha`, async () => { const hit = bad.filter((b) => own.lekhaRoomOf(b as Any) !== null); return [hit.length === 0, hit]; });
  await one("LAI-3.1a3", "ออกรหัส: อ่านกลับตรงชนิดและคน ไม่ซ้ำ · รหัสแบบเดิม 300 ห้องไม่มีตัวไหนถูกนับเป็นห้อง Lekha", async () => {
    const ks = Array.from({ length: 50 }, () => own.newLekhaRoomId(S, "user")), js = own.newLekhaRoomId(S, "job");
    const old = Array.from({ length: 300 }, () => own.newConversationId({ tenantId: t1, actor: S }));
    return [new Set(ks).size === 50 && ks.every((x: string) => own.lekhaRoomOf(x)?.kind === "user" && own.lekhaRoomOf(x)?.userId === U.S) && own.lekhaRoomOf(js)?.kind === "job" && old.every((x: string) => own.lekhaRoomOf(x) === null), [ks[0], js, old[0]]];
  });
  await one("LAI-3.1a4", "ออกรหัสให้คีย์ API · งานภายใน · คนที่รหัสมี ~ = โยน", async () => {
    const bads = [{ kind: "apiKey", tenantId: t1, keyId: "k1", scopes: [], systemId: null }, { kind: "system", tenantId: t1, job: "scheduled-task" }, { ...S, userId: `${U.S}~lk` }, { ...S, userId: "" }, null];
    const r = bads.map((b) => { try { return own.newLekhaRoomId(b as Any, "user"); } catch (e) { return e instanceof TypeError && /is not a function/.test(e.message) ? "ไม่มีฟังก์ชัน" : null; } });
    return [r.every((x) => x === null), r];
  });
  await one("LAI-3.1a5", "ตัวกรองฐานข้อมูลเลือกเฉพาะห้อง Lekha (ไม่ได้ห้องเดิม/คีย์/หน้า CRM) · ระบุคน = ของคนนั้น", async () => {
    const t = await shop("where"), B1 = lk(U.B), ids = [good.k, good.j, B1, `u~${U.S}~${h}`, `k~key1~lk${h}`, "crm:card:lk", `cuidlk${RUN}`];
    for (const c of ids) await P.aiProposal.create({ data: { tenantId: t, conversationId: c, ...KB("x"), expiresAt: exp() } });
    const q = async (w: Any) => (await P.aiProposal.findMany({ where: { tenantId: t, ...w }, select: { conversationId: true } })).map((r: Any) => r.conversationId).sort();
    const all = await q(own.lekhaRoomWhere()), me = await q(own.lekhaRoomWhere(U.S));
    return [J(all) === J([good.k, good.j, B1].sort()) && J(me) === J([good.k, good.j].sort()), [all, me]];
  });

  console.log("\n── LAI-3.1b/c · ที่มา ──");
  const idOf = snap.idOf;
  await one("LAI-3.1b1", "ที่มาครบ 8 แบบ · การเชื่อมที่ถูกตัดแล้วยังเป็น OAUTH", async () => {
    const m = await org.proposalOriginsOf(snap.t, [...Object.values(idOf), good.k, good.j]);
    const r = Object.fromEntries([...Object.entries(idOf), ["lk", good.k], ["lj", good.j]].map(([n, c]) => [n, m.get(c as string)?.origin]));
    const want = { secretary: "SECRETARY", "chat-staff": "UNKNOWN", "chat-manager": "UNKNOWN", "chat-owner": "UNKNOWN", "api-key": "API_KEY", "oauth-staff": "OAUTH", "oauth-owner": "OAUTH", "oauth-revoked": "OAUTH", system: "SYSTEM_JOB", "legacy-cuid": "UNKNOWN", "crm-page": "PAGE", "bad-lk": "UNKNOWN", "bad-lj": "UNKNOWN", lk: "LEKHA", lj: "LEKHA_JOB" };
    return [J(r) === J(want), r];
  });
  await one("LAI-3.1b2", "ป้าย: Lekha AI · งานอัตโนมัติ · คีย์/แอปเชื่อมใช้ป้ายเดิม · ที่เหลือไม่มีป้าย", async () => {
    const m = await org.proposalOriginsOf(snap.t, [...Object.values(idOf), good.k, good.j]), L = (c: string) => m.get(c)?.label;
    return [J(L(good.k)) === J({ kind: "lekha", label: "Lekha AI", name: "" }) && J(L(good.j)) === J({ kind: "lekha_job", label: "งานอัตโนมัติ · Lekha AI", name: "" }) && L(idOf["api-key"]!)?.kind === "external_key" && L(idOf["oauth-revoked"]!)?.kind === "external_app" && ["secretary", "chat-staff", "system", "legacy-cuid", "crm-page", "bad-lk", "bad-lj"].every((n) => m.has(idOf[n]!) && L(idOf[n]!) === undefined), [...m.values()]];
  });
  await one("LAI-3.1b3", "ป้ายในกล่องและใบเต็ม: ห้อง Lekha มีป้าย · ไม่ถูกนับเป็นผู้ช่วยภายนอก (ห้อง รายการเฉพาะภายนอก และด่านอ่านเต็ม)", async () => {
    const a = await begin(S), j = await begin(S, { source: "JOB" });
    const p1 = await during(S, a.id, () => props.createProposal({ tenantId: t1 }, { conversationId: a.roomId, ...KB("ป้าย"), summary: "เพิ่มบทความ โทร 0812345678" }));
    await during(S, j.id, () => propose(t1, j.roomId, "ป้ายงาน"));
    const items = (await inbox.inboxForUser(U.S, { tenantId: t1 })) as Any[], x = items.find((i) => i.id === p1.id), y = items.find((i) => i.conversationId === j.roomId);
    const full = await inbox.inboxProposalFull(t1, M.S, U.S, p1.id), ext = (await inbox.inboxForUser(U.S, { tenantId: t1, external: true })) as Any[];
    const need = await inbox.needsFullView(t1, M.S, U.S, p1.id);
    return [J(x?.origin) === J({ kind: "lekha", label: "Lekha AI", name: "" }) && y?.origin?.kind === "lekha_job" && J(full?.origin) === J(x.origin) && ext.length === 0 && (await rooms.isExternalRoom(t1, U.S, a.roomId)) === false && x.requiresFullView === need && J(await rooms.roomOriginOf(t1, U.S, a.roomId)) === J(x.origin) && J(await rooms.liveOriginOf(t1, U.S, a.roomId)) === J(x.origin), [x, y?.origin, full?.origin, ext.length, need]];
  });
  await one("LAI-3.1c1", "ใบเก่า/รหัสผิดรูป/ที่มาของร้านอื่น = UNKNOWN หรือชนิดจากรหัสเท่านั้น ไม่เดาเป็น Lekha · ไม่ส่งห้องมา = ว่าง", async () => {
    const m = await org.proposalOriginsOf(t2, Object.values(idOf)); // ห้องของร้านอ้างอิง ถามจากร้านสอง
    const r = Object.fromEntries(Object.entries(idOf).map(([n, c]) => [n, m.get(c)?.origin]));
    return [r["secretary"] === "UNKNOWN" && r["oauth-staff"] === "UNKNOWN" && r["api-key"] === "API_KEY" && m.get(idOf["api-key"]!)?.label?.name === "" && !Object.values(r).some((x) => String(x).startsWith("LEKHA")) && (await org.proposalOriginsOf(t2, [])).size === 0, r];
  });
  await one("LAI-3.1c2", "อ่านฐานไม่ได้ = UNKNOWN ไม่โยน ไม่กลายเป็นที่มาที่มีสิทธิ์ · ห้อง Lekha ไม่ต้องถามฐานเลย", async () => {
    fault.fail = /"AiRoom"|"McpOAuthGrant"|"ApiKey"/;
    try {
      const m = await org.proposalOriginsOf(snap.t, [idOf["secretary"]!, idOf["oauth-staff"]!, idOf["api-key"]!, good.k]);
      const r = [idOf["secretary"]!, idOf["oauth-staff"]!, idOf["api-key"]!, good.k].map((c) => m.get(c)?.origin);
      clearFault();
      const [, log] = await sqlOf(() => org.proposalOriginsOf(snap.t, [good.k, good.j]));
      return [J(r) === J(["UNKNOWN", "UNKNOWN", "API_KEY", "LEKHA"]) && log.length === 0, [r, log]];
    } finally { clearFault(); }
  });
  chk("LAI-3.1c3", "ใบในห้องที่ไม่รู้ที่มา (ห้องเดิม · รหัสผิดรูป) ผลทุกด่านเท่าก่อนแก้ (ตารางข้อ 3.8)", ref.confirm && ["legacy-cuid", "bad-lk", "bad-lj", "chat-staff"].every((n) => ["O", "M", "S"].every((w) => ["kb", "archive", "chat", "chat-far", "hr-self", "plan"].every((k) => J(ref.confirm[w][`${n}/${k}`]) === J(got.confirm[w][`${n}/${k}`]) && got.confirm[w][`${n}/${k}`] && J(ref.reject[w][`${n}/${k}`]) === J(got.reject[w][`${n}/${k}`])))));

  console.log("\n── LAI-3.1d · startTask กับห้อง ──");
  await one("LAI-3.1d1", "ไม่ส่งห้อง = ออกใหม่ตามที่มา (พิมพ์/กล้อง = lk · งานอัตโนมัติ = lj) และเก็บลงแถวจริง · ส่งห้องเดิม = ใช้ต่อ", async () => {
    const a = await begin(S), c = await begin(S, { source: "CAMERA" }), j = await begin(S, { source: "JOB" }), again = await begin(S, { roomId: a.roomId }), j2 = await begin(S, { source: "JOB", roomId: j.roomId });
    const k = [a, c, j].map((x) => own.lekhaRoomOf(x.roomId)?.kind);
    return [J(k) === J(["user", "user", "job"]) && a.roomId !== c.roomId && again.roomId === a.roomId && again.id !== a.id && j2.roomId === j.roomId && (await task(a.id)).roomId === a.roomId && (await task(again.id)).roomId === a.roomId && own.lekhaRoomOf(a.roomId)?.userId === U.S, [a, c, j, again, j2]];
  });
  await one("LAI-3.1d2", "ส่งซ้ำด้วยรหัสกันซ้ำเดิม (รวมพร้อมกัน) = งานเดิมและห้องเดิม", async () => {
    const r = await Promise.all([1, 2, 3, 4].map(() => begin(S, { clientMessageId: "d2" }))), z = await begin(S, { clientMessageId: "d2" });
    return [new Set([...r, z].map((x) => `${x.id}|${x.roomId}`)).size === 1 && !!z.roomId && z.created === false, r];
  });
  await one("LAI-3.1d3", "🔴 ห้องของคนอื่น · ห้องของตัวเองอีกร้าน · ชนิดไม่ตรง · แต่งเองถูกรูป · ห้องเดิม · ค่าเพี้ยน = ปฏิเสธเป็นไทย ไม่เกิดแถวงาน", async () => {
    const mine = await begin(S), job = await begin(S, { source: "JOB" }), other = await begin(B), shop2 = await begin(S2);
    const cases: [string, Any][] = [["คนอื่น", { roomId: other.roomId }], ["อีกร้าน", { roomId: shop2.roomId }], ["พิมพ์ในห้องงาน", { roomId: job.roomId }], ["งานในห้องคน", { roomId: mine.roomId, source: "JOB" }], ["แต่งเอง", { roomId: lk(U.S) }], ["แต่งเองงาน", { roomId: lj(U.S), source: "JOB" }], ["ห้องเดิม", { roomId: `u~${U.S}~${hex()}` }], ["ห้องเก่าแบบ r1", { roomId: "room1" }], ["ว่าง", { roomId: "" }], ["ตัวเลข", { roomId: 5 }], ["ที่มาเพี้ยน", { roomId: job.roomId, source: "job" }]];
    const n0 = await P.lekhaAiTask.count({ where: { userId: { in: [U.S, U.B] } } });
    const r: [string, string | null][] = []; for (const [n, i] of cases) r.push([n, await refused(() => begin(S, i))]);
    return [r.every(([, m]) => m) && new Set(r.map(([, m]) => m)).size === 1 && (await P.lekhaAiTask.count({ where: { userId: { in: [U.S, U.B] } } })) === n0, r];
  });

  console.log("\n── LAI-3.1e · สร้างใบในห้อง Lekha ได้เฉพาะในงานที่กำลังทำ ──");
  await one("LAI-3.1e1", "🔴 นอกงาน · บริบทคนละร้าน/คนละคน/คนละงาน · ห้องของคนอื่น = ปฏิเสธเป็นไทย ไม่เกิดใบ · ตัวคุม: งานตรง = เกิดใบ", async () => {
    const a = await begin(S), a2 = await begin(S), b = await begin(B), c = await begin(S2);
    const r: [string, string | null][] = [
      ["นอกงาน", await refused(() => propose(t1, a.roomId, "x"))],
      ["บริบทของอีกงาน (คนละห้อง)", await refused(() => during(S, a2.id, () => propose(t1, a.roomId, "x")))],
      ["บริบทของคนอื่น", await refused(() => during(B, b.id, () => propose(t1, a.roomId, "x")))],
      ["คนอื่นอ้างงานนี้", await refused(() => during(B, a.id, () => propose(t1, a.roomId, "x")))],
      ["ร้านในบริบทไม่ตรง", await refused(() => during(S2, a.id, () => propose(t1, a.roomId, "x")))],
      ["ร้านปลายทางไม่ตรง", await refused(() => during(S2, c.id, () => propose(t2, a.roomId, "x")))],
      ["งานไม่มีจริง", await refused(() => during(S, "ไม่มี", () => propose(t1, a.roomId, "x")))],
      ["ห้องแต่งเอง", await refused(() => during(S, a.id, () => propose(t1, lk(U.S), "x")))],
    ];
    const n = await P.aiProposal.count({ where: { payload: { path: ["title"], equals: "x" }, tenantId: { in: [t1, t2] } } });
    const ok = await during(S, a.id, () => propose(t1, a.roomId, "จริง"));
    return [r.every(([, m]) => m) && n === 0 && (await inRoom(a.roomId)) === 1 && J((await task(a.id)).proposalIds) === J([ok.id]) && (await task(a2.id)).proposalIds.length === 0, [r, n]];
  });
  await one("LAI-3.1e2", "🔴 งานจบ/ล้ม/ถูกหยุด/รอคำตอบ/ถูกล้างข้อความ = ไม่เกิดใบ", async () => {
    const ends: [string, (id: string) => Promise<unknown>][] = [["จบ", (id) => T.finishTask(S, id, { kind: "ANSWER", answer: "ok" })], ["ล้ม", (id) => T.finishTask(S, id, { kind: "ERROR" })], ["หยุด", (id) => T.cancelTask(S, id)], ["รอคำตอบ", (id) => T.finishTask(S, id, { kind: "ASK", askOptions: ["ก"] })], ["ล้างข้อความ", async (id) => { await T.cancelTask(S, id); await T.wipeMyTasks(S, [id]); }]];
    const r: Any[] = []; for (const [n, end] of ends) { const a = await begin(S); await end(a.id); r.push([n, await refused(() => during(S, a.id, () => propose(t1, a.roomId, "x"))), await inRoom(a.roomId)]); }
    return [r.every(([, m, n]) => m && n === 0), r];
  });
  await one("LAI-3.1e3", "🔴 ร้านพัก · ร้านไม่เปิด · อ่านสถานะไม่ได้ = ไม่เกิดใบ · เปิดกลับแล้วทำได้", async () => {
    const r: Any[] = [];
    for (const [n, t] of [["พัก", tPaused], ["ไม่เปิด", tOff]] as const) { const A = mem(t, "S"), a = await begin(A); r.push([n, await refused(() => during(A, a.id, () => propose(t, a.roomId, "x"))), await inRoom(a.roomId)]); }
    const a = await begin(S); fault.fail = /"LekhaAiShop"/;
    r.push(["อ่านไม่ได้", await refused(() => during(S, a.id, () => propose(t1, a.roomId, "x"))), await inRoom(a.roomId)]); clearFault();
    await during(S, a.id, () => propose(t1, a.roomId, "เปิดแล้ว"));
    return [r.every(([, m, n]) => m && n === 0) && (await inRoom(a.roomId)) === 1, r];
  });
  await one("LAI-3.1e4", "บริบทไม่รั่ว: นอกงาน = ไม่มี · สองงานพร้อมกันเห็นของตัวเอง · หลังจบ/โยนแล้ว = ไม่มี · แก้ค่าจากข้างในไม่ได้", async () => {
    const seen = await Promise.all(["a", "b"].map((id) => during(S, id, async () => { await new Promise((f) => setTimeout(f, 20)); return ctxm.currentLekhaTask()?.taskId; })));
    await during(S, "z", async () => { throw new Error("x"); }).catch(() => {});
    const src = { tenantId: t1, userId: U.S, taskId: "q" }; const held = await ctxm.withLekhaTask(src, async () => { src.taskId = "เปลี่ยน"; try { ctxm.currentLekhaTask().taskId = "แก้"; } catch { /* */ } return ctxm.currentLekhaTask().taskId; });
    return [J(seen) === J(["a", "b"]) && ctxm.currentLekhaTask() === null && held === "q", [seen, held]];
  });

  console.log("\n── LAI-3.1f · ผูกใบกับงาน ──");
  await one("LAI-3.1f1", "🔴 เสนอแล้วงานล้ม/ถูกหยุดก่อนจบ = ใบยังผูกงาน · จบด้วยรายการรหัสเดิม = ไม่ซ้ำ", async () => {
    const a = await begin(S), b = await begin(S), c = await begin(S);
    const pa = await during(S, a.id, () => propose(t1, a.roomId, "หนึ่ง")), pb = await during(S, b.id, () => propose(t1, b.roomId, "สอง")), pc = await during(S, c.id, () => propose(t1, c.roomId, "สาม"));
    await T.finishTask(S, a.id, { kind: "ERROR" }); await T.cancelTask(S, b.id); await T.finishTask(S, c.id, { kind: "PROPOSAL", proposalIds: [pc.id] });
    const r = await Promise.all([a, b, c].map(async (x) => (await task(x.id)).proposalIds));
    return [J(r) === J([[pa.id], [pb.id], [pc.id]]), r];
  });
  await one("LAI-3.1f2", "🔴 รันซ้ำด้วยกุญแจเดิม (ทีละครั้งและพร้อมกัน) = ใบเดียว ผูกครั้งเดียว", async () => {
    const a = await begin(S), go = () => key.withToolCallKey(`tc:${a.id}:0`, () => during(S, a.id, () => propose(t1, a.roomId, "ซ้ำ")));
    const par = await Promise.all([go(), go(), go()]), z = await go();
    const other = await during(S, a.id, () => key.withToolCallKey(`tc:${a.id}:1`, () => propose(t1, a.roomId, "อีกใบ")));
    return [new Set([...par, z].map((x) => x.id)).size === 1 && (await inRoom(a.roomId)) === 2 && J((await task(a.id)).proposalIds) === J([z.id, other.id]), [par, (await task(a.id)).proposalIds]];
  });
  await one("LAI-3.1f3", "ใบที่มีอยู่แล้วแต่ยังไม่ผูก (รอบก่อนค้างกลางทาง) = ผูกให้ · ใบเนื้อเดียวกันที่รออยู่ = ใบเดิมและผูก", async () => {
    const a = await begin(S), K = `tc:${a.id}:0`, fixed = key.toolCallRowId("tc", [t1, a.roomId, K, "kb_create_article"]);
    await P.aiProposal.create({ data: { id: fixed, tenantId: t1, conversationId: a.roomId, ...KB("ค้าง"), expiresAt: exp() } });
    const r = await key.withToolCallKey(K, () => during(S, a.id, () => propose(t1, a.roomId, "ค้าง")));
    const b = await begin(S), q = (n: string) => key.withToolCallKey(key.requestKey({ id: `mi_${n}_${RUN}`, print: "ab12", reuse: true }), () => during(S, b.id, () => propose(t1, b.roomId, "แฝด")));
    const q1 = await q("q1"), q2 = await q("q2");
    return [r.id === fixed && J((await task(a.id)).proposalIds) === J([fixed]) && q1.id === q2.id && J((await task(b.id)).proposalIds) === J([q1.id]), [r, q1, q2]];
  });
  await one("LAI-3.1f4", "🔴 กุญแจชี้ไปที่ใบของห้องอื่น = ปฏิเสธ ไม่ผูกใบของคนอื่นเข้างานนี้", async () => {
    const a = await begin(S), id = `mi_foreign_${RUN}`;
    await P.aiProposal.create({ data: { id, tenantId: t1, conversationId: `u~${U.B}~${hex()}`, ...KB("ของบี"), expiresAt: exp() } });
    const r = await refused(() => key.withToolCallKey(key.requestKey({ id, print: "ab12", reuse: false }), () => during(S, a.id, () => propose(t1, a.roomId, "ของบี"))));
    return [r && (await task(a.id)).proposalIds.length === 0 && (await inRoom(a.roomId)) === 0, r];
  });
  await one("LAI-3.1f5", "🔴 ผูกไม่สำเร็จ = ใบไม่เกิด (ธุรกรรมเดียว) · งานถูกหยุดคั่นกลาง = ไม่มีใบลอย", async () => {
    const a = await begin(S); fault.fail = /UPDATE[\s\S]*"LekhaAiTask"/;
    const threw = await during(S, a.id, () => propose(t1, a.roomId, "x")).then(() => false, () => true); const hit = fault.hits; clearFault();
    const b = await begin(S); let cancelled: Any = null;
    fault.before = { re: /FOR UPDATE/, run: async () => { cancelled = await T.cancelTask(S, b.id); } };
    const r = await refused(() => during(S, b.id, () => propose(t1, b.roomId, "x"))); clearFault();
    return [threw && hit > 0 && (await inRoom(a.roomId)) === 0 && cancelled === true && r && (await inRoom(b.roomId)) === 0, [threw, hit, await inRoom(a.roomId), cancelled, r]];
  });
  await one("LAI-3.1f6", "หลายเครื่องมือพร้อมกันในงานเดียว = ทุกใบผูกครบ · รวมกับใบที่ผู้เรียกบอกตอนจบ · เกิน 50 ใบ = ปฏิเสธ ไม่มีใบลอย", async () => {
    const a = await begin(S); const ps = await Promise.all([1, 2, 3, 4, 5].map((i) => during(S, a.id, () => propose(t1, a.roomId, `ขนาน ${i}`))));
    await T.finishTask(S, a.id, { kind: "PROPOSAL", proposalIds: [ps[0].id] });
    const ids = (await task(a.id)).proposalIds as string[];
    const b = await begin(S); await P.lekhaAiTask.update({ where: { id: b.id }, data: { proposalIds: Array.from({ length: 50 }, (_, i) => `px${i}`) } });
    const r = await refused(() => during(S, b.id, () => propose(t1, b.roomId, "x")));
    return [ids.length === 5 && ps.every((p) => ids.includes(p.id)) && r && (await inRoom(b.roomId)) === 0, [ids, r]];
  });
  await one("LAI-3.1f7", "🔴 แผนหลายขั้นในห้อง Lekha = ปฏิเสธเป็นไทย ไม่เกิดแผน (ในและนอกงาน) · ห้องเดิมยังสร้างได้", async () => {
    const a = await begin(S), j = await begin(S, { source: "JOB" }), mk = (c: string) => plans.createPlan({ tenantId: t1 }, { conversationId: c, title: "แผน", steps: [{ kind: "kb_create_article", summary: "x", payload: KB("x").payload }] });
    const r = [await refused(() => mk(a.roomId)), await refused(() => during(S, a.id, () => mk(a.roomId))), await refused(() => during(S, j.id, () => mk(j.roomId)))];
    await mk(`u~${U.S}~${hex()}`);
    return [r.every(Boolean) && (await P.aiPlan.count({ where: { tenantId: t1 } })) === 1, r];
  });
  await one("LAI-3.1f8", "ใบในห้อง Lekha เนื้อเดียวกับห้องเดิมทุกช่อง (สรุป ข้อมูล ระดับเสี่ยง สถานะ) · คำสั่งไม่ตรงชื่องานยังถูกปฏิเสธ", async () => {
    const a = await begin(S), old = `u~${U.S}~${hex()}`, inp = { kind: "kanban_archive_card", summary: "เก็บการ์ด\nบรรทัดสอง", payload: { cardId: "c1" } };
    const x = await during(S, a.id, () => props.createProposal({ tenantId: t1 }, { conversationId: a.roomId, ...inp })), y = await props.createProposal({ tenantId: t1 }, { conversationId: old, ...inp });
    const pick = async (id: string) => { const r = await P.aiProposal.findUnique({ where: { id } }); return J([r.kind, r.summary, r.payload, r.risk, r.status, r.resultNote, Math.round((+r.expiresAt - +r.createdAt) / 60_000)]); };
    const mis = await refused(() => during(S, a.id, () => props.createProposal({ tenantId: t1 }, { conversationId: a.roomId, kind: "hr.me.leaves.create", summary: "x", payload: { opId: "me.ot.create" } })));
    return [(await pick(x.id)) === (await pick(y.id)) && mis && (await inRoom(a.roomId)) === 1, [await pick(x.id), await pick(y.id), mis]];
  });

  console.log("\n── LAI-3.1g · ครบวงจรไม่ทิ้งแถวแชทเดิม ──");
  await one("LAI-3.1g1", "🔴 สั่ง → เครื่องมือจริงเสนอ → จบ → ยืนยัน/ตีกลับ: ทำงานได้โดยไม่มีแถวบทสนทนา และไม่มี AiConversation/AiMessage/AiRoom/AiPlan ของห้อง Lekha เลย", async () => {
    const a = await begin(O); await T.markStep(O, a.id, "ร่าง", "kb_create_article");
    const run = (i: number, name: string, args: Any) => key.withToolCallKey(`tc:${a.id}:${i}`, () => during(O, a.id, () => tools.runTool({ tenantId: t1, actor: O, conversationId: a.roomId }, name, args)));
    const boardSys = await sysSvc.createSystem(t1, "KANBAN", "บอร์ด QC"); void boardSys;
    const r1 = JSON.parse(await run(0, "kb_create_article", { title: "ครบวงจร", body: "เนื้อหา" })), r2 = JSON.parse(await run(1, "kb_create_article", { title: "ใบตีกลับ", body: "เนื้อหา" })), r3 = JSON.parse(await run(2, "open_system", { type: "QUEUE", name: "คิว QC" }).catch((e: unknown) => J({ error: String(e) })));
    const read = JSON.parse(await run(3, "list_systems", {}));
    const plan = JSON.parse(await run(4, "propose_plan", { title: "แผน", steps: [{ kind: "kb_create_article", summary: "x", payload: { title: "x", body: "x" } }] }));
    await T.finishTask(O, a.id, { kind: "PROPOSAL", proposalIds: [r1.proposalId] });
    const yes = await props.executeProposal(M.O, { tenantId: t1 }, r1.proposalId, { userId: U.O }), no = await props.rejectProposal({ tenantId: t1, actor: O }, r2.proposalId);
    const w = { where: { tenantId: { in: [t1, t2, tPaused, tOff] } } }, left = [await P.aiConversation.count(w), await P.aiMessage.count(w), await P.aiRoom.count(w), await P.aiPlan.count({ where: { ...w.where, conversationId: { contains: "~l" } } })];
    const ids = (await task(a.id)).proposalIds as string[], art = await P.kbArticle?.count?.({ where: { tenantId: t1, title: "ครบวงจร" } });
    return [r1.proposalId && r2.proposalId && yes.ok === true && no === true && !read.error && /[ก-๙]/.test(String(plan.error)) && !plan.planId && ids.includes(r1.proposalId) && ids.includes(r2.proposalId) && (await inRoom(a.roomId)) === ids.length && J(left) === J([0, 0, 0, 0]), { r1, r2, r3, yes, no, plan, left, ids, art }];
  });
  await one("LAI-3.1g2", "ตัวคุม: ตัวนับข้างบนเห็นแถวจริง (ร้านอ้างอิงมีบทสนทนาและห้องเลขา)", async () => { const n = [await P.aiConversation.count({ where: { tenantId: snap.t } }), await P.aiRoom.count({ where: { tenantId: snap.t } })]; return [n[0]! > 5 && n[1] === 1, n]; });
  await one("LAI-3.1g3", "ห้อง Lekha ไม่โผล่ในรายการแชทเดิมและเปิดเป็นห้องแชทไม่ได้", async () => {
    const C: Any = await import("@/lib/ai/conversations"), a = await begin(S);
    return [(await C.findVisibleConversation({ tenantId: t1, actor: S }, a.roomId)) === null && (await C.latestVisibleConversation({ tenantId: t1, actor: S })) === null];
  });
} catch (e) {
  chk("LAI-3.crash", "ชุดต้องจบ", false, e instanceof Error ? (e.stack ?? e.message) : String(e));
} finally {
  clearFault();
  for (const m of ["lekhaAiShop", "lekhaAiTask", "aiActionLog", "aiProposal", "aiPlan", "aiRoomMember", "aiRoom", "aiMessage", "aiConversation", "aiSystemAccess", "aiTrainingSample", "mcpOAuthGrant", "apiKey", "chatMessage", "chatConversation", "chatContact", "kbArticle", "kbCategory", "outboxEvent", "appNotification", "businessUnit", "appSystem", "membership", "auditLog", "opsEvent"]) { try { await P[m].deleteMany({ where: { tenantId: { in: tids } } }); } catch { /* */ } }
  try { await prisma.user.deleteMany({ where: { id: { in: Object.values(U) } } }); } catch { /* */ }
  try { await prisma.tenant.deleteMany({ where: { id: { in: tids } } }); } catch (e) { console.log("  ⚠️ cleanup", String(e).slice(0, 300)); }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Lekha AI W03a ห้องและที่มา =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${J({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
