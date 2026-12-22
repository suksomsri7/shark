// qc-hr-api-10-lib.mts — world + doors shared by qc-hr-api-10 (reads · gates) and qc-hr-api-10b (writes) — HRAPI-10/11 · nothing runs on import
//   One shop, four linked people in HR system A (staff S, peer P, manager M, owner O), one ended (X), one linked in A while an unlinked twin exists in A2 (D — the database allows one link per account per shop), one only in A2 (Z), one unlinked (L).
import { type Any, addDay, dbDate } from "./qc-hr-lib.mjs";
import { seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { nextScope, norm } from "./qc-hr-api-svc-lib.mjs";

export const at = (day: string, hm: string) => new Date(`${day}T${hm}:00+07:00`);
export const J = (s: unknown): Any => { try { return JSON.parse(String(s)); } catch { return { __raw: String(s) }; } };
export const isErr = (r: Any) => typeof r?.error === "string";

export async function mods() {
  // ก่อนโหลดโมดูลใดที่ลาก next/headers — ไม่งั้น server action อ่านคุกกี้ไม่ได้
  const { AsyncLocalStorage } = await import("node:async_hooks");
  (globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
  const [REG, BR, TOOLS, PROPS, AIA, CONV, AK, sysSvc, ACT, RT, SA, PA, LA, SELF, SLIP, FIL, LINE, SVC, DATE] = (await Promise.all([
    import("@/lib/modules/hr/api/registry"), import("@/lib/modules/hr/api/tools"), import("@/lib/ai/tools"), import("@/lib/ai/proposals"), import("@/lib/ai/actor"), import("@/lib/ai/conversation-owner"), import("@/lib/api-keys/service"),
    import("@/lib/modules/system/service"), import("@/lib/modules/hr/api/actor"), import("@/app/api/v1/hr/[...path]/route"), import("@/lib/modules/hr/self-actions"), import("@/lib/modules/hr/payslip-actions"), import("@/lib/modules/hr/line-actions"),
    import("@/lib/modules/hr/self"), import("@/lib/modules/hr/payslip"), import("@/lib/modules/hr/filings/service"), import("@/lib/modules/hr/line-link"), import("@/lib/modules/hr/service"), import("@/lib/ui/date"),
  ])) as Any[];
  return { REG, BR, TOOLS, PROPS, AIA, CONV, AK, sysSvc, ACT, RT, SA, PA, LA, SELF, SLIP, FIL, LINE, SVC, DATE };
}
export type Mods = Awaited<ReturnType<typeof mods>>;

export const PII = (tag: string) => ({ nid: "1102000999881", bank: `9988${tag}77`, phone: `qcTEL${tag}`, email: `me${tag}@x.invalid`, addr: `qcADDRME${tag}`, dev: `qcDEVME${tag}`, lat: "13.777123" });

export async function world(P: Any, fx: Any, M: Mods, tag: string, suite: string) {
  const S = await seedH48(P, fx, M.sysSvc, tag);
  const { TA, sA, sA2, u1, E, U } = S as Any;
  const base = { tenantId: TA, systemId: sA };
  const today = M.DATE.thaiDateKey() as string;
  const mk = (t: string, r: "OWNER" | "MANAGER" | "STAFF") => fx.mkUser(TA, t, `QC10 ${t} ${tag}`, r, ["*"], {}) as Promise<Any>;
  const W = { S: U.staff, O: U.owner, M: await mk("m", "MANAGER"), P: await mk("p", "STAFF"), X: await mk("x", "STAFF"), D: await mk("d", "STAFF"), Z: await mk("z", "STAFF"), L: await mk("l", "STAFF") } as Record<string, Any>;
  const emp = (s: string, nm: string, o: Any) => fx.mkEmp(TA, s, `${nm} ${tag}`, { startDate: "2025-01-01", position: "บาริสต้า", unitId: u1, status: "ACTIVE", ...o }) as Promise<string>;
  const e = {
    S: E.eS as string, O: E.eOwn as string, M: await emp(sA, "มานะ", { linkedUserId: W.M!.id }), P: await emp(sA, "ปรีดา", { linkedUserId: W.P!.id }), X: await emp(sA, "เอ็กซ์", { linkedUserId: W.X!.id, status: "ENDED", active: false }),
    D: await emp(sA, "ดวง", { linkedUserId: W.D!.id }), D2: await emp(sA2, "ดวงสอง", {}), Z: await emp(sA2, "ซีต้า", { linkedUserId: W.Z!.id }),
  };
  // หน้าจอหาเพื่อนรับกะด้วย NOT employmentStatus = ENDED — แถวที่สถานะว่าง (NULL) ไม่ติดมาด้วย (ช่องโหว่ของ self.ts swapTargetsOf · รายงานใน hrapi-10.md)
  await P.hrEmployee.updateMany({ where: { id: { in: [e.S, e.O] } }, data: { employmentStatus: "ACTIVE" } });
  const X = PII(tag);
  await P.hrEmployee.update({ where: { id: e.S }, data: { nationalId: X.nid, phone: X.phone, email: X.email, addressLine: X.addr, bankName: "KBank", bankAccountNo: X.bank, bankAccountName: X.bank, birthDate: new Date("1991-01-01T00:00:00Z") } });
  for (const id of [e.S, e.O, e.M, e.P]) await P.hrSalaryProfile.create({ data: { ...base, employeeId: id, payType: "MONTHLY", baseSalarySatang: 3_000_000 } });
  const polQ = (await P.hrLeavePolicy.create({ data: { ...base, category: "VACATION", name: `พักร้อน ${tag}`, quotaDays: 6, allowHalfDay: true, allowHours: true } })).id as string;
  const shift = (await P.hrShift.findFirst({ where: base })) as Any;
  const evening = (await P.hrShift.create({ data: { ...base, unitId: u1, name: `เย็น ${tag}`, startMin: 1020, endMin: 1320, breakMin: 0 } })).id as string;
  /** กะเย็น (ไม่ซ้ำกับกะเช้า — แลกกันได้) */
  const EVE = { shiftId: evening, startMin: 1020, endMin: 1320, breakMin: 0 };
  const entry = async (employeeId: string, day: string, o: Any = {}) => (await P.hrRosterEntry.create({ data: { ...base, employeeId, date: dbDate(day), shiftId: shift.id, unitId: u1, startMin: 480, endMin: 1020, breakMin: 60, crossesMidnight: false, published: true, publishedAt: new Date(), ...o } })).id as string;
  const punch = async (employeeId: string, kind: string, when: Date) => (await P.hrAttendance.create({ data: { ...base, employeeId, kind, at: when, source: "MOBILE", note: "หมายเหตุลับ", lat: X.lat, lng: "100.1", deviceId: X.dev } })).id as string;
  const note = async (employeeId: string, o: Any = {}) => (await P.hrReviewNote.create({ data: { ...base, employeeId, kind: "WRITTEN_WARNING", title: `เรื่องสาย ${tag}`, body: `มาสายสามครั้ง ${tag}`, visibleToEmployee: true, authorUserId: W.O!.id, ...o } })).id as string;

  // ── doors ──
  const mem = (x: Any) => P.membership.findFirst({ where: { tenantId: TA, userId: x.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const actorOf = async (w: Any) => (w.raw ? M.AIA.aiApiKeyActor({ tenantId: TA, keyId: w.id, scopes: w.scopes, systemId: w.sys }) : M.AIA.aiMemberActor(TA, w.id, await mem(w)));
  const newConv = async (actor: Any) => (await P.aiConversation.create({ data: { id: M.CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc api10" } })).id as string;
  const convs = new Map<string, string>();
  const chat = async (w: Any) => { if (!convs.has(w.id)) convs.set(w.id, await newConv(await actorOf(w))); return convs.get(w.id)!; };
  const room = async (w: Any, others: Any[] = []) => {
    const id = await newConv(await actorOf(w));
    const r = await P.aiRoom.create({ data: { tenantId: TA, conversationId: id, startedById: w.id, title: "qc room" } });
    for (const o of others) await P.aiRoomMember.create({ data: { tenantId: TA, roomId: r.id, userId: o.id, addedById: w.id, seeHistory: true } });
    return id;
  };
  const tool = async (w: Any, name: string, args: Any = {}, conv?: string) => J(await M.TOOLS.runTool({ tenantId: TA, actor: await actorOf(w), conversationId: conv ?? (await chat(w)), systemId: sA }, name, args));
  const confirm = async (w: Any, id: string, o: Any = { confirm2x: true }) => M.PROPS.executeProposal(await mem(w), { tenantId: TA }, id, { userId: w.id, ...o }) as Promise<Any>;
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id } }) as Promise<Any>;
  const tcOf = (w: Any) => ({ tenantId: TA, systemId: sA, key: null, person: { userId: w.id, role: w.role }, ownChat: true, conversationId: "qc-card-helper" });
  const sa = async (w: Any) => ({ tenantId: TA, userId: w.id, ...(await mem(w)) });
  const op = (id: string) => M.REG.HR_OPS.find((o: Any) => o.id === id);
  const mine = M.REG.HR_OPS.filter((o: Any) => o.id.startsWith("me.")) as Any[];
  const audits = (where: Any) => P.auditLog.findMany({ where: { tenantId: TA, ...where }, orderBy: { createdAt: "desc" } }) as Promise<Any[]>;
  const inScope = await nextScope(suite);
  const labels = new Map<string, string>([[TA, "T"], [sA, "SYS"], ...Object.entries(W).map(([k, w]) => [w.id, `U:${k}`] as [string, string]), ...Object.entries(e).map(([k, id]) => [id, `E:${k}`] as [string, string])]);
  return { ...(S as Any), W, e, X, base, today, polQ, shift, EVE, entry, punch, note, mem, actorOf, newConv, chat, room, tool, confirm, prop, tcOf, sa, op, mine, audits, inScope, labels, convs, day: (n: number) => addDay(today, n) };
}
export type World = Awaited<ReturnType<typeof world>>;

// ═════════════ rows written: screen action vs op ═════════════
export const TABLES = ["HrLeave", "HrLeaveBalanceTxn", "HrOtRequest", "HrShiftSwapRequest", "HrTimeCorrection", "HrAttendance", "HrAttendanceDay", "HrWorkEntry", "HrRosterEntry", "HrPayAdjustment", "HrSalaryCertificate", "HrReviewNote", "HrLineLink", "ApprovalRequest", "ApprovalDecision", "OutboxEvent", "AppNotification", "AuditLog"];
/** audit rows only the API channel adds */
const CHANNEL_AUDIT = /^hr\.(api|ai)\./;
export async function snap(P: Any, tenantId: string): Promise<Map<string, Any>> {
  const out = new Map<string, Any>();
  for (const t of TABLES) for (const r of (await P.$queryRawUnsafe(`SELECT to_jsonb(x) AS j FROM "${t}" x WHERE x."tenantId" = $1`, tenantId)) as Any[]) out.set(`${t}:${r.j.id}`, r.j);
  return out;
}
export function delta(a: Map<string, Any>, b: Map<string, Any>, labels: Map<string, string>): string[] {
  const out: string[] = [];
  for (const [k, v] of b) {
    if (JSON.stringify(a.get(k)) === JSON.stringify(v)) continue;
    const t = k.split(":")[0]!;
    if (t === "AuditLog" && CHANNEL_AUDIT.test(v.action)) continue;
    out.push(`${a.has(k) ? "~" : "+"}${t} ${norm(v, labels)}`);
  }
  for (const k of a.keys()) if (!b.has(k)) out.push(`-${k.split(":")[0]} ${norm(a.get(k), labels)}`);
  return out.sort();
}
/** remove every row created after `keep` was taken */
export async function rollback(P: Any, tenantId: string, keep: Map<string, Any>): Promise<void> {
  for (let pass = 0; pass < 4; pass++) {
    const now = await snap(P, tenantId);
    const extra = [...now.keys()].filter((k) => !keep.has(k));
    if (!extra.length) return;
    for (const t of TABLES) {
      const ids = extra.filter((k) => k.startsWith(`${t}:`)).map((k) => k.slice(t.length + 1));
      if (ids.length) await P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "id" = ANY($1::text[])`, ids).catch(() => 0);
    }
  }
}
