// QC — ข้อความยืนยันชั้นที่สองตามประเภทของงาน (ลบ/ยกเลิก · งานบุคคล · ส่งถึงลูกค้า)
//   CK-1 ทะเบียน: ทุกชนิดสองชั้นประกาศประเภท (ชนิดใหม่ที่ไม่ประกาศ = แดง) · CK-2 คำตอบของเซิร์ฟเวอร์ · CK-3 payload ที่ส่งให้เว็บ/แอป/AI ภายนอก · CK-4 ถ้อยคำบนจอ (ซอร์ส + ไฟล์ภาษา)
// รัน: bash scripts/studio-run.sh qc qc-confirm-kind
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-confirm-kind"); // 🔴 กัน prod
process.env.SHARK_AI_MOCK = "1";
import { readFileSync } from "node:fs";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${(JSON.stringify(act) ?? String(act)).slice(0, 900)}`}`);
};
const rd = (f: string) => readFileSync(f, "utf8");
const DELETES = /ลบ|ยกเลิก|ย้อนกลับไม่ได้|delet|cancel/i;
const SEND = ["crm.emails.send", "crm.emails.schedule", "crm.sequences.enroll", "crm.portal.invite", "member.reviews.request", "member.journeys.toggle"];
const OWNER = { role: "OWNER" as const, unitAccess: ["*"], permissions: {} };
const TAG = `qc-ck-${Date.now().toString(36)}`;
let tid = "";
let uid = "";

try {
  const pr: Any = await import("@/lib/ai/proposals" as string);
  const plans: Any = await import("@/lib/ai/plans" as string);
  const kt: Any = await import("@/lib/ai/kind-tables" as string);
  const pv: Any = await import("@/lib/ai/pending-view" as string);
  const dto: Any = await import("@/lib/ai/secretary/dto" as string);
  const kc: Any = await import("@/lib/ai/secretary/kind-class" as string);
  const box: Any = await import("@/lib/ai/secretary/inbox" as string);
  const appr: Any = await import("@/lib/ai/external-approvals" as string);
  const ct: Any = await import("@/lib/modules/crm/api/tools" as string);
  const kindOf = (k: string, p?: unknown) => (typeof kt.confirmKindOf === "function" ? kt.confirmKindOf(k, p) : undefined);

  // ═══ CK-1 ทะเบียน ═══
  const two = [...kt.DESTRUCTIVE_KINDS] as string[];
  const undeclared = two.filter((k) => !["remove", "important", "send"].includes(kindOf(k)));
  chk("CK-1.1", `ชนิดสองชั้นทุกตัวในทะเบียน (${two.length}) ประกาศประเภทที่ CONFIRM_KINDS`, two.length > 80 && undeclared.length === 0, undeclared);
  chk("CK-1.2", "ชนิดใหม่ที่ไม่ประกาศถูกจับได้ (positive control) และตอนรันใช้ข้อความเดิม", kindOf("crm.qcNever.send") === null && kt.confirmKindField?.({ kind: "crm.qcNever.send", risk: "DESTRUCTIVE" }).confirmKind === "remove");
  chk("CK-1.3", `ส่งถึงลูกค้า: ${SEND.join(" · ")}`, SEND.every((k) => kindOf(k) === "send"), SEND.map((k) => [k, kindOf(k)]));
  const toolKinds = ["crm_send_email", "crm_schedule_email", "crm_enroll_sequence", "crm_portal_invite"].map((n) => [n, `crm.${ct.crmToolInfos().find((t: Any) => t.name === n)?.opId}`]);
  chk("CK-1.4", "เครื่องมือ 4 ตัวของ CRM ชี้ไปชนิดที่เป็น 'ส่งถึงลูกค้า' จริง (ชื่อ op เปลี่ยน = แดง)", toolKinds.every(([, k]) => kindOf(k!) === "send"), toolKinds);
  // ตัวจับชนิดที่คำอธิบายเครื่องมือบอกเองว่าถึงลูกค้า แต่ประกาศเป็นลบ/ยกเลิก
  const mt: Any = await import("@/lib/modules/member/api/tools" as string);
  const reach = [...ct.crmToolInfos().map((t: Any) => ({ ...t, kind: `crm.${t.opId}` })), ...mt.memberToolInfos().map((t: Any) => ({ ...t, kind: `member.${t.opId}` }))].filter((t: Any) => kt.DESTRUCTIVE_KINDS.has(t.kind) && /reach(es)? (a|the) customer|messaging members/i.test(t.description));
  chk("CK-1.5", "เครื่องมือสองชั้นที่คำอธิบายบอกว่าถึงลูกค้า = ประเภทส่งถึงลูกค้าทุกตัว", reach.length >= 4 && reach.every((t: Any) => kindOf(t.kind) === "send"), reach.map((t: Any) => [t.kind, kindOf(t.kind)]));
  const removes = ["void_sale", "cancel_appointment", "account.documents.void", "pos.sales.void", "member.segments.delete", "kanban.cards.archive"];
  chk("CK-1.6", "ลบ/ยกเลิก = remove · งานบุคคล = important · ปิด journey (ไม่ได้ส่งอะไร) = remove", removes.every((k) => kindOf(k) === "remove") && two.filter((k) => k.startsWith("hr.")).every((k) => kindOf(k) === "important") && kindOf("member.journeys.toggle", { input: { enabled: false } }) === "remove" && kindOf("member.journeys.toggle", { input: { enabled: true } }) === "send");
  chk("CK-1.7", "ใบชั้นเดียวไม่มีช่อง confirmKind · ประเภทไม่ทำให้ชั้นยืนยันเปลี่ยน (ตารางประเภทไม่เพิ่มชนิดเข้าชุดสองชั้น)", JSON.stringify(kt.confirmKindField?.({ kind: "crm.emails.send", risk: "NORMAL" })) === "{}" && !/CONFIRM_KINDS/.test(rd("src/lib/ai/kind-tables.ts").slice(rd("src/lib/ai/kind-tables.ts").indexOf("export function registerDerivedKinds"))));

  // ═══ CK-2 คำตอบของเซิร์ฟเวอร์ ═══
  tid = (await P.tenant.create({ data: { name: "QC CONFIRM KIND", slug: TAG, status: "ACTIVE" } })).id;
  uid = (await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: "QC" } })).id;
  await P.membership.create({ data: { userId: uid, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const sys: Record<string, string> = {};
  for (const ty of ["CRM", "MEMBER", "POS", "INVENTORY"]) sys[ty] = (await P.appSystem.create({ data: { tenantId: tid, type: ty, name: ty } })).id;
  const ak: Any = await import("@/lib/api-keys/service" as string);
  const key = await ak.createApiKey({ tenantId: tid }, "QC ภายนอก");
  const conv = (await P.aiConversation.create({ data: { id: `k~${key.id}~${TAG}`, tenantId: tid, title: "qc" } })).id as string;
  const make = (kind: string, input: unknown = {}, risk?: string) => pr.createProposal({ tenantId: tid }, { conversationId: conv, kind, summary: `งาน ${kind}`, payload: { opId: kind.slice(kind.indexOf(".") + 1), systemId: kind.startsWith("crm.") ? sys.CRM : sys.MEMBER, input, args: input }, ...(risk ? { risk } : {}) }).then((x: Any) => x.id as string);
  const press = (id: string) => pr.executeProposal(OWNER, { tenantId: tid }, id, { userId: uid });
  const ids: Record<string, string> = {};
  for (const k of SEND) ids[k] = await make(k, k === "member.journeys.toggle" ? { enabled: true } : {}, "DESTRUCTIVE");
  ids.off = await make("member.journeys.toggle", { enabled: false }, "DESTRUCTIVE");
  ids.seg = await make("member.segments.delete");
  ids.void = (await pr.createProposal({ tenantId: tid }, { conversationId: conv, kind: "void_sale", summary: "ยกเลิกบิล", payload: { saleId: "x" } })).id;
  ids.normal = (await pr.createProposal({ tenantId: tid }, { conversationId: conv, kind: "inventory_receive", summary: "รับของ", payload: { sku: "x", qty: 1 } })).id;
  for (const k of SEND) {
    const r = await press(ids[k]!);
    const st = (await P.aiProposal.findUnique({ where: { id: ids[k] } })).status;
    chk(`CK-2.${k}`, "กดครั้งแรก: ยังไม่ทำ · บอกว่าจะส่งถึงลูกค้าจริง ไม่มีคำว่าลบ/ยกเลิก", r.ok === false && r.needsSecondConfirm === true && r.confirmKind === "send" && /ส่งถึงลูกค้าจริง/.test(r.note) && !DELETES.test(r.note) && st === "PENDING", [r, st]);
  }
  const OLD = "ต้องยืนยันอีกครั้งเพื่อดำเนินการที่ลบข้อมูลถาวร";
  for (const k of ["seg", "off"]) {
    const r = await press(ids[k]!);
    chk(`CK-2.old.${k}`, "ชนิดลบ/ยกเลิก: ข้อความเดิมทุกตัวอักษร", r.needsSecondConfirm === true && r.note === OLD && (r.confirmKind ?? "remove") === "remove", r);
  }
  const txt: Any = await import("@/lib/ai/confirm-text" as string).catch(() => ({}));
  chk("CK-2.text", "ถ้อยคำกลาง: ลบ/งานบุคคล = เดิม · ส่ง = ไม่มีคำว่าลบ/ยกเลิก (รวมแผน)", txt.CONFIRM_AGAIN_TH?.remove === OLD && txt.CONFIRM_AGAIN_TH?.important === "ต้องยืนยันอีกครั้งเพื่อดำเนินการ" && !DELETES.test(txt.CONFIRM_AGAIN_TH?.send ?? "ลบ") && !DELETES.test(txt.planConfirmAgainTh?.("send") ?? "ลบ") && txt.planConfirmAgainTh?.("remove") === "แผนนี้มีรายการลบ/ยกเลิกถาวร ต้องยืนยันอีกครั้งก่อนทำจริง");
  const rules = { "chat.send": { enabled: true, limitSatang: null }, "money.limit": { enabled: true, limitSatang: null }, "pii.export": { enabled: true, limitSatang: null } };
  const whys = ["crm.emails.schedule", "crm.portal.invite", "member.reviews.request"].map((k) => kc.whyApproval(k, {}, rules));
  chk("CK-2.why", "เหตุผล 'ทำไมต้องอนุมัติ': ส่งถึงลูกค้า = ไม่พูดว่าลบ/ยกเลิก · ลบ = เดิม", whys.every((w: string) => /ส่งถึงลูกค้าจริง — ต้องยืนยัน 2 ชั้น/.test(w) && !DELETES.test(w)) && /ลบ\/ยกเลิกถาวร — ต้องยืนยัน 2 ชั้น/.test(kc.whyApproval("void_sale", {}, rules)), whys);
  const planOf = (kinds: string[]) => kinds.map((kind) => ({ kind, summary: kind, payload: {}, status: "PENDING" }));
  const plan = async (kinds: string[]) => (await P.aiPlan.create({ data: { tenantId: tid, conversationId: conv, title: "แผน", hasDestructive: true, stepsJson: planOf(kinds), expiresAt: new Date(Date.now() + 3_600_000) } })).id as string;
  const pSend = await plan(["inventory_receive", "crm.emails.schedule"]);
  const pMix = await plan(["crm.emails.schedule", "member.segments.delete"]);
  const [rs, rm] = [await plans.executePlan(OWNER, { tenantId: tid }, pSend, { userId: uid }), await plans.executePlan(OWNER, { tenantId: tid }, pMix, { userId: uid })];
  chk("CK-2.plan", "แผนที่มีแต่งานส่ง = send · มีลบปน = ข้อความเดิม (remove)", rs.needsSecondConfirm === true && rs.confirmKind === "send" && rm.needsSecondConfirm === true && rm.confirmKind === "remove", [rs, rm]);

  // ═══ CK-3 ช่องที่ส่งให้หน้าจอ ═══
  const row = async (id: string) => P.aiProposal.findUnique({ where: { id } });
  const em = await row(ids["crm.emails.schedule"]!);
  const vo = await row(ids.void!);
  const no = await row(ids.normal!);
  chk("CK-3.web", "การ์ดเว็บ (toPending): send / remove / ไม่มีช่อง", pv.toPending(em).confirmKind === "send" && pv.toPending(vo).confirmKind === "remove" && !("confirmKind" in pv.toPending(no)));
  chk("CK-3.room", "รายการในห้องของแอป (proposalDto · planDto)", dto.proposalDto(em).confirmKind === "send" && dto.proposalDto(vo).confirmKind === "remove" && !("confirmKind" in dto.proposalDto(no)) && dto.planDto(await P.aiPlan.findUnique({ where: { id: pSend } })).confirmKind === "send");
  const inbox = (await box.inboxForUser(uid, { tenantId: tid, take: 100 })).map(dto.inboxItemDto) as Any[];
  const at = (l: Any[], id: string) => l.find((x) => x.id === id);
  chk("CK-3.inbox", "กล่องรวมของแอป: ใบ + แผน", at(inbox, em.id)?.confirmKind === "send" && at(inbox, vo.id)?.confirmKind === "remove" && !!at(inbox, no.id) && !("confirmKind" in at(inbox, no.id)) && at(inbox, pSend)?.confirmKind === "send" && at(inbox, pMix)?.confirmKind === "remove", inbox.map((x) => [x.kind ?? x.type, x.confirmKind]));
  const full = await box.inboxProposalFull(tid, OWNER, uid, em.id);
  const fullPlan = await box.inboxPlanFull(tid, OWNER, uid, pMix);
  chk("CK-3.full", "ใบเต็ม + แผนเต็มของแอป (ต่อขั้นด้วย)", full?.confirmKind === "send" && fullPlan?.confirmKind === "remove" && JSON.stringify(fullPlan?.steps.map((s: Any) => s.confirmKind)) === '["send","remove"]', [full, fullPlan]);
  const ext = (await appr.listExternalApprovals(tid, uid)) as Any[];
  chk("CK-3.external", "หน้าเว็บ 'รออนุมัติจาก AI'", at(ext, em.id)?.confirmKind === "send" && at(ext, vo.id)?.confirmKind === "remove" && at(ext, no.id)?.confirmKind === null && at(ext, pSend)?.confirmKind === "send", ext.map((x) => [x.kindLabel, x.confirmKind]));
  const mcp = rd("src/lib/mcp/server.ts");
  chk("CK-3.mcp", "คำตอบ MCP: บอก AI ว่ายืนยันแล้วส่งถึงลูกค้าจริง (ไทย+อังกฤษ · ไม่มีคำว่าลบ/ยกเลิก)", /confirmKindField\(r\)\.confirmKind === "send"/.test(mcp) && mcp.includes("SEND_PROPOSAL_NOTE}") && /ลูกค้าจริง .*real customer/.test(txt.SEND_PROPOSAL_NOTE ?? "") && !DELETES.test(txt.SEND_PROPOSAL_NOTE ?? "ลบ"));
  chk("CK-3.route", "เส้น GET /api/mobile/proposals ส่งช่องประเภท", /\.\.\.confirmKindField\(p\)/.test(rd("src/app/api/mobile/proposals/route.ts")));

  // ═══ CK-4 ถ้อยคำบนจอ ═══
  const M = (l: string) => JSON.parse(rd(`src/messages/${l}/common.json`)).aiInbox as Record<string, string>;
  const webKeys = ["sendTitle", "reasonSend", "confirmSend", "confirmSendAgain", "confirmPlanSend", "stepSend"];
  chk("CK-4.web-words", "เว็บ th+en: ครบทุกคำ ไม่มีคำว่าลบ/ยกเลิก", ["th", "en"].every((l) => webKeys.every((k) => !!M(l)[k] && !DELETES.test(M(l)[k]!))) && M("th").confirmSend === "ยืนยันส่ง", webKeys.map((k) => [M("th")[k], M("en")[k]]));
  chk("CK-4.web-old", "เว็บ: คำเดิมของงานลบไม่เปลี่ยน", M("th").reasonDanger === "งานนี้ลบ ยกเลิก หรือย้อนกลับไม่ได้ จึงต้องกดยืนยัน 2 ครั้ง" && M("th").confirm === "ยืนยัน" && M("th").confirmAgain === "แน่ใจ กดอีกครั้งเพื่อทำจริง");
  const [chat, list, steps] = [rd("src/components/app-shell/AiChat.tsx"), rd("src/app/app/ai-inbox/ApprovalList.tsx"), rd("src/components/ai/PlanSteps.tsx")];
  chk("CK-4.chat", "AiChat เลือกคำจาก confirmKind ของเซิร์ฟเวอร์ (ใบ + แผน)", chat.includes('p.confirmKind === "send"') && chat.includes('pl.confirmKind === "send"') && chat.includes('t("sendTitle")') && chat.includes('t(armed ? "confirmSendAgain" : "confirmSend")'));
  chk("CK-4.chat-old", "AiChat: ข้อความเดิมของงานลบยังครบ", ["ผู้ช่วยขอยืนยันการลบ/ยกเลิกถาวร", '"ยืนยันลบ/ยกเลิก"', "แน่ใจนะ? ลบถาวร กดอีกครั้ง", "ผู้ช่วยขอยืนยันแผน (มีรายการลบ/ยกเลิกถาวร)"].every((s) => chat.includes(s)));
  chk("CK-4.list", "ApprovalList + PlanSteps เลือกคำจาก confirmKind", /i\.confirmKind === "send" \? "reasonSend"/.test(list) && /i\.confirmKind === "send" \? "confirmSendAgain"/.test(list) && /i\.confirmKind === "send" \? "confirmSend"/.test(list) && /s\.confirmKind === "send" \? sendLabel/.test(steps));
  const app = Object.fromEntries(["components/chat/ProposalCard.tsx", "components/secretary/ApprovalCard.tsx", "components/secretary/FullCardSheet.tsx", "api/secretary.ts"].map((f) => [f, rd(`apps/mobile/src/${f}`)])) as Record<string, string>;
  const [card, ap, sheet, api] = Object.values(app) as [string, string, string, string];
  chk("CK-4.app", "แอป: การ์ดแชท · การ์ดอนุมัติ · ใบเต็ม เลือกคำจาก confirmKind · ไม่รู้จัก/ไม่ส่ง = null (ข้อความเดิม)", card.includes('proposal.confirmKind === "send"') && ap.includes("confirmKindOf(r.confirmKind)") && ap.includes('item.confirmKind === "send"') && sheet.includes('item.confirmKind === "send"') && sheet.includes('s.confirmKind === "send"') && /v === "send" \? v : null/.test(api));
  const guess = [chat, list, steps, card, ap, sheet].filter((s) => /crm[._](send|schedule|enroll|portal|emails|sequences)|reviews\.request|journeys\.toggle/.test(s)).length;
  chk("CK-4.noguess", "จอไม่เดาประเภทจากชื่อชนิดงาน", guess === 0, guess);
  const words = (l: string) => Object.fromEntries([...rd(`apps/mobile/src/i18n/${l}.ts`).matchAll(/"(sec\.(?:confirm\.send|room\.c2)\.\w+|sec\.inbox\.detail\.stepDestructive)": "([^"]*)"/g)].map((m) => [m[1]!, m[2]!]));
  const sendKeys = ["title", "body", "ok", "head", "step"].map((k) => `sec.confirm.send.${k}`);
  // "can't be taken back / เรียกกลับไม่ได้" = บอกตรง ๆ ว่าส่งแล้วส่งเลย ไม่ใช่คำว่าลบ
  chk("CK-4.app-words", "แอป th+en: ครบทุกคำ ไม่มีคำว่าลบ/ยกเลิก", ["th", "en"].every((l) => sendKeys.every((k) => !!words(l)[k] && !DELETES.test(words(l)[k]!))) && words("th")["sec.confirm.send.ok"] === "ยืนยันส่ง", [words("th"), words("en")]);
  chk("CK-4.app-old", "แอป: ข้อความเดิมของงานลบไม่เปลี่ยน", card.includes("ผู้ช่วยขอยืนยันการลบ/ยกเลิกถาวร") && words("th")["sec.room.c2.title"] === "ยืนยันอีกครั้ง" && words("th")["sec.room.c2.body"] === "งานนี้เปลี่ยนหรือลบข้อมูลแบบย้อนกลับไม่ได้ ตรวจรายละเอียดแล้วกดยืนยัน" && words("th")["sec.room.c2.ok"] === "ยืนยัน ทำเลย" && words("th")["sec.inbox.detail.stepDestructive"] === "ลบ/ยกเลิกถาวร");
} catch (e) {
  chk("CRASH", "จบ", false, e instanceof Error ? (e.stack ?? e.message) : String(e));
} finally {
  if (tid) {
    for (const m of ["aiPlan", "aiProposal", "aiConversation", "apiKey", "auditLog", "appSystem", "membership"]) await P[m]?.deleteMany({ where: { tenantId: tid } }).catch(() => null);
    await P.tenant.delete({ where: { id: tid } }).catch((e: unknown) => console.log(`ล้างร้านทดสอบไม่ได้: ${String(e).slice(0, 200)}`));
  }
  if (uid) await P.user.delete({ where: { id: uid } }).catch(() => null);
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Confirm Kind =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exitCode = f.length ? 1 : 0;
