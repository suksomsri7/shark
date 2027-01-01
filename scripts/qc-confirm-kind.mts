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
/** ชนิดที่ส่งถึงลูกค้าทั้งหมด (รายการอ้างอิงตายตัว) — ชนิดอื่นใดได้ send = แดง */
const FENCE_SEND = ["account.documents.send", "account.documents.remind", "account.etax.send"];
const SEND = ["crm.emails.send", "crm.emails.schedule", "crm.sequences.enroll", "crm.portal.invite", "member.reviews.request", "member.journeys.toggle"];
/** งานเงิน/ลบ/ยกเลิก — รายการอ้างอิงตายตัว ต้องเป็น remove ทุกตัว */
const REMOVE = ["void_sale", "cancel_appointment", "cancel_reservation", "kanban_archive_card", "shop_refund_order", "queue_cancel_ticket", "booking_remove_closure", "inventory_archive_item", "crm.contacts.consents.set", "kanban.cards.archive", "member.members.merge", "member.segments.delete", "pos.sales.void", "account.assets.dispose", "account.bad-debt.recovery-void", "account.bad-debt.write-off", "account.cheques.void", "account.contacts.merge", "account.documents.forfeit-deposit", "account.documents.refund-deposit", "account.documents.void", "account.documents.replace-tax-invoice", "account.goods-receipts.void", "account.journal.reverse", "account.links.disconnect", "account.marketplace.void", "account.payment-files.void", "account.payments.void", "account.payments.void-group", "account.periods.reopen", "account.periods.vat-unfiled", "account.periods.signoff-revoke", "account.wht.unmark-filed", "account.wht.replace-cert"];
/** มีผลสำคัญแต่ไม่ลบ/ยกเลิก/ย้อนเงิน (นอกงานบุคคล) — รายการอ้างอิงตายตัว: ตัวใหม่ต้องเปิดตัวลงมือดูก่อนเพิ่ม */
const IMPORTANT = ["restaurant_close_bill", "crm.commissions.approve", "member.tiers.setManual", "account.periods.vat-additional", "account.periods.vat-filed", "account.wht.additional-filing", "account.wht.mark-filed", "account.documents.approval.decide", "account.documents.approve", "account.documents.convert", "account.documents.issue", "account.goods-receipts.issue", "account.settings.documents.next-no", "account.wht.issue-cert", "account.periods.close", "account.periods.signoff", "account.postings.acknowledge", "account.approval.settings.update", "account.branches.update", "account.chart.set-tax-add-back", "account.dimensions.update", "account.doc-type-accounts.set", "account.etax.settings.update", "account.fx.settings.update", "account.goods-receipts.settings.update", "account.links.connect", "account.links.update", "account.mappings.set", "account.marketplace.mapping.update", "account.print.images.update", "account.print.templates.update", "account.reconcile.statement-mapping.update", "account.reminders.settings.update", "account.reports.dbd-mapping.update", "account.settings.assistant-limits.update", "account.settings.compliance.update", "account.settings.documents.update", "account.settings.policy.update", "account.settings.statement-meeting", "account.settings.tax.update", "account.settings.update", "account.settings.vat-rounding.update"];
/** ถ้อยคำเดิมของงานลบ/ยกเลิก ณ 21c629f9a (ก่อนมีประเภท) — ห้ามเปลี่ยนแม้ตัวอักษรเดียว */
const WORDS_21C629F9A: Record<string, Record<string, string>> = {
  "web.th": {
    "reasonDanger": "งานนี้ลบ ยกเลิก หรือย้อนกลับไม่ได้ จึงต้องกดยืนยัน 2 ครั้ง",
    "reasonDouble": "งานนี้สำคัญ จึงต้องกดยืนยัน 2 ครั้ง",
    "confirm": "ยืนยัน",
    "confirmAgain": "แน่ใจ กดอีกครั้งเพื่อทำจริง",
    "confirmBatchAgain": "แน่ใจ มีงานที่ย้อนไม่ได้ กดอีกครั้ง",
    "stepDanger": "ย้อนกลับไม่ได้",
    "cannotUndo": "ย้อนไม่ได้: {text}"
  },
  "app.th": {
    "sec.room.c2.title": "ยืนยันอีกครั้ง",
    "sec.room.c2.body": "งานนี้เปลี่ยนหรือลบข้อมูลแบบย้อนกลับไม่ได้ ตรวจรายละเอียดแล้วกดยืนยัน",
    "sec.room.c2.bodyNeutral": "ยืนยันอีกครั้งเพื่อดำเนินการ: {job} — ตรวจรายละเอียดแล้วกดยืนยัน",
    "sec.room.c2.ok": "ยืนยัน ทำเลย",
    "sec.room.c2.cancel": "ยกเลิก",
    "sec.room.ap.cls.destructive": "ย้อนกลับไม่ได้",
    "sec.room.ap.cls.twoStep": "ยืนยันสองชั้น",
    "sec.inbox.detail.stepDestructive": "ลบ/ยกเลิกถาวร"
  },
  "web.en": {
    "reasonDanger": "This deletes, cancels or cannot be undone, so you must confirm twice.",
    "reasonDouble": "This is an important change, so you must confirm twice.",
    "confirm": "Confirm",
    "confirmAgain": "Are you sure? Press again to do it",
    "confirmBatchAgain": "Are you sure? Some cannot be undone. Press again",
    "stepDanger": "cannot be undone",
    "cannotUndo": "Cannot be undone: {text}"
  },
  "app.en": {
    "sec.room.c2.title": "Confirm once more",
    "sec.room.c2.body": "This permanently changes or deletes data. Check the details, then confirm",
    "sec.room.c2.bodyNeutral": "Confirm once more to go ahead: {job}. Check the details, then confirm",
    "sec.room.c2.ok": "Confirm",
    "sec.room.c2.cancel": "Cancel",
    "sec.room.ap.cls.destructive": "Can't be undone",
    "sec.room.ap.cls.twoStep": "Two-step confirmation",
    "sec.inbox.detail.stepDestructive": "Permanent delete/cancel"
  }
};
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
  chk("CK-1.6", `รายการอ้างอิงเงิน/ลบ/ยกเลิก ${REMOVE.length} ตัว = remove ทุกตัว · งานบุคคล = important · ปิด journey (ไม่ได้ส่งอะไร) = remove`, REMOVE.every((k) => kindOf(k) === "remove") && two.filter((k) => k.startsWith("hr.")).every((k) => kindOf(k) === "important") && kindOf("member.journeys.toggle", { input: { enabled: false } }) === "remove" && kindOf("member.journeys.toggle", { input: { enabled: true } }) === "send", REMOVE.filter((k) => kindOf(k) !== "remove"));
  // งานบัญชี: รั้วยกเป็นสองชั้นรายใบแม้ชนิดไม่อยู่ใน DESTRUCTIVE_KINDS
  const fence: Any = await import("@/lib/ai/account-fence" as string);
  const aops: Any = await import("@/lib/ai/account-ops" as string);
  const fenced = (aops.accountToolOps() as Any[]).map((o) => ({ kind: `account.${o.id}`, cat: fence.irreversibleCategoryOf(o) as string | null })).filter((x) => x.cat);
  const byRow = (kind: string, category: string) => kindOf(kind, { _fence: { irreversible: { category } } });
  const fSend = fenced.filter((x) => x.cat === "SEND" || x.cat === "ETAX");
  chk("CK-1.8", "บัญชี: เครื่องมือทุกตัวที่รั้วจัดหมวดส่ง/e-Tax = send ทั้งจากชนิดและจากรั้วของใบ", FENCE_SEND.every((k) => fSend.some((x) => x.kind === k)) && fSend.every((x) => kindOf(x.kind) === "send" && byRow(x.kind, x.cat!) === "send"), fSend.map((x) => [x.kind, kindOf(x.kind), byRow(x.kind, x.cat!)]));
  const cats = [...new Set([...Object.keys(fence.IRREVERSIBLE_TEXT), ...fenced.map((x) => x.cat!)])];
  const noKind = [...cats.filter((c) => !["remove", "important", "send"].includes(kt.FENCE_CONFIRM_KINDS?.[c])), ...fenced.filter((x) => !kindOf(x.kind)).map((x) => `${x.kind}:${x.cat}`)];
  chk("CK-1.9", `บัญชี: ทุกหมวดรั้ว (${cats.length}) และทุกชนิดสองชั้นของรั้ว (${fenced.length}) มีประเภทประกาศ`, cats.length >= 8 && fenced.length > 50 && noKind.length === 0, noKind);
  chk("CK-1.10", "บัญชี: ลงเดือนที่ยื่นแบบแล้ว = important · หมวดที่ไม่รู้จัก = ไม่มีประเภท (ตอนรันใช้ข้อความเดิม)", byRow("account.payments.record", "FILED_MONTH") === "important" && byRow("account.payments.record", "QC_NEW") === null && kt.confirmKindField?.({ kind: "account.payments.record", risk: "DESTRUCTIVE", payload: { _fence: { irreversible: { category: "QC_NEW" } } } }).confirmKind === "remove");
  const everyKind = [...new Set([...two, ...fenced.map((x) => x.kind), ...Object.keys(kt.CONFIRM_KINDS ?? {})])];
  const gotSend = everyKind.filter((k) => kindOf(k) === "send").sort();
  const wantSend = [...SEND, ...FENCE_SEND, "chat.send"].sort();
  const gotImp = everyKind.filter((k) => !k.startsWith("hr.") && kindOf(k) === "important").sort();
  chk("CK-1.12", `มีผลสำคัญ (นอกงานบุคคล) ตรงกับรายการอ้างอิงพอดี (${IMPORTANT.length})`, JSON.stringify(gotImp) === JSON.stringify([...IMPORTANT].sort()), { extra: gotImp.filter((k) => !IMPORTANT.includes(k)), missing: IMPORTANT.filter((k) => !gotImp.includes(k)) });
  const inp = (k: string, input: unknown) => kindOf(k, { input });
  chk("CK-1.13", "ผลขึ้นกับค่า: ถอนความยินยอม = remove · บันทึกยินยอม = important · ลบรูปตรา = remove · เปิดทวงอัตโนมัติ = send", inp("crm.contacts.consents.set", { granted: false }) === "remove" && inp("crm.contacts.consents.set", { granted: true }) === "important" && inp("account.print.images.update", { kind: "stamp", dataBase64: null }) === "remove" && inp("account.print.images.update", { kind: "stamp", dataBase64: "AA" }) === "important" && inp("account.reminders.settings.update", { enabled: true }) === "send" && inp("account.reminders.settings.update", { enabled: false }) === "important");
  chk("CK-1.11", `ไล่ทุกชนิดสองชั้น (${everyKind.length}): ที่ได้ send ตรงกับรายการอ้างอิงพอดี`, JSON.stringify(gotSend) === JSON.stringify(wantSend), { extra: gotSend.filter((k) => !wantSend.includes(k)), missing: wantSend.filter((k) => !gotSend.includes(k)) });
  chk("CK-1.7", "ใบชั้นเดียวไม่มีช่อง confirmKind · ประเภทไม่ทำให้ชั้นยืนยันเปลี่ยน (ตารางประเภทไม่เพิ่มชนิดเข้าชุดสองชั้น)", JSON.stringify(kt.confirmKindField?.({ kind: "crm.emails.send", risk: "NORMAL" })) === "{}" && !/CONFIRM_KINDS/.test(rd("src/lib/ai/kind-tables.ts").slice(rd("src/lib/ai/kind-tables.ts").indexOf("export function registerDerivedKinds"))));

  // ═══ CK-2 คำตอบของเซิร์ฟเวอร์ ═══
  tid = (await P.tenant.create({ data: { name: "QC CONFIRM KIND", slug: TAG, status: "ACTIVE" } })).id;
  uid = (await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: "QC" } })).id;
  await P.membership.create({ data: { userId: uid, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const sys: Record<string, string> = {};
  for (const ty of ["CRM", "MEMBER", "POS", "INVENTORY"]) sys[ty] = (await P.appSystem.create({ data: { tenantId: tid, type: ty, name: ty, ...(ty === "CRM" ? { settings: { crm: { uiVersion: 2 } } } : {}) } })).id;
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
  ids.comm = await make("crm.commissions.approve");
  const rc = await press(ids.comm);
  const cc = pv.toPending(await P.aiProposal.findUnique({ where: { id: ids.comm } }));
  chk("CK-2.important", "งานสำคัญนอกงานบุคคล: คำตอบ + การ์ดเป็นถ้อยคำกลางเดิม ไม่มีคำว่าลบ/ยกเลิก", rc.needsSecondConfirm === true && rc.confirmKind === "important" && rc.note === "ต้องยืนยันอีกครั้งเพื่อดำเนินการ" && cc.neutralConfirm === "อนุมัติคอมมิชชัน", [rc, cc]);
  const txt: Any = await import("@/lib/ai/confirm-text" as string).catch(() => ({}));
  chk("CK-2.text", "ถ้อยคำกลาง: ลบ/งานบุคคล = เดิม · ส่ง = ไม่มีคำว่าลบ/ยกเลิก (รวมแผน)", txt.CONFIRM_AGAIN_TH?.remove === OLD && txt.CONFIRM_AGAIN_TH?.important === "ต้องยืนยันอีกครั้งเพื่อดำเนินการ" && !DELETES.test(txt.CONFIRM_AGAIN_TH?.send ?? "ลบ") && !DELETES.test(txt.planConfirmAgainTh?.({ confirmKind: "send" }) ?? "ลบ") && txt.planConfirmAgainTh?.({}) === txt.planConfirmAgainTh?.({ confirmKind: "remove" }) && !DELETES.test(txt.planConfirmAgainTh?.({ confirmKind: "important", alsoSends: true }) ?? "ลบ") && /ลูกค้าจริงด้วย/.test(txt.planConfirmAgainTh?.({ confirmKind: "remove", alsoSends: true }) ?? "") && txt.planConfirmAgainTh?.({ confirmKind: "remove" }) === "แผนนี้มีรายการลบ/ยกเลิกถาวร ต้องยืนยันอีกครั้งก่อนทำจริง");
  const rules = { "chat.send": { enabled: true, limitSatang: null }, "money.limit": { enabled: true, limitSatang: null }, "pii.export": { enabled: true, limitSatang: null } };
  const whys = ["crm.emails.schedule", "crm.portal.invite", "member.reviews.request"].map((k) => kc.whyApproval(k, {}, rules));
  chk("CK-2.why", "เหตุผล 'ทำไมต้องอนุมัติ': ส่งถึงลูกค้า = ไม่พูดว่าลบ/ยกเลิก · ลบ = เดิม", whys.every((w: string) => /ส่งถึงลูกค้าจริง — ต้องยืนยัน 2 ชั้น/.test(w) && !DELETES.test(w)) && /ลบ\/ยกเลิกถาวร — ต้องยืนยัน 2 ชั้น/.test(kc.whyApproval("void_sale", {}, rules)) && /มีผลสำคัญ — ต้องยืนยัน 2 ชั้น/.test(kc.whyApproval("crm.commissions.approve", {}, rules)), whys);
  const planOf = (kinds: string[]) => kinds.map((kind) => ({ kind, summary: kind, payload: {}, status: "PENDING" }));
  const plan = async (kinds: string[]) => (await P.aiPlan.create({ data: { tenantId: tid, conversationId: conv, title: "แผน", hasDestructive: true, stepsJson: planOf(kinds), expiresAt: new Date(Date.now() + 3_600_000) } })).id as string;
  const pSend = await plan(["inventory_receive", "crm.emails.schedule"]);
  const pMix = await plan(["crm.emails.schedule", "member.segments.delete"]);
  const [rs, rm] = [await plans.executePlan(OWNER, { tenantId: tid }, pSend, { userId: uid }), await plans.executePlan(OWNER, { tenantId: tid }, pMix, { userId: uid })];
  chk("CK-2.plan", "แผนที่มีแต่งานส่ง = send · มีลบปน = ข้อความเดิม (remove)", rs.needsSecondConfirm === true && rs.confirmKind === "send" && rm.needsSecondConfirm === true && rm.confirmKind === "remove" && rm.alsoSends === true && !rs.alsoSends, [rs, rm]);
  const hrMix = kt.planConfirmKindField?.(planOf(["hr.employees.offboard", "crm.emails.schedule"]));
  chk("CK-2.plan-hr", "แผนงานบุคคล + ส่ง (ไม่มีลบ) = important + บอกว่ามีการส่ง", hrMix?.confirmKind === "important" && hrMix?.alsoSends === true && !kt.planConfirmKindField?.(planOf(["inventory_receive"])).confirmKind, hrMix);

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
  const cardS = await pv.toPendingPlan?.(tid, await P.aiPlan.findUnique({ where: { id: pSend } }));
  const cardM = await pv.toPendingPlan?.(tid, await P.aiPlan.findUnique({ where: { id: pMix } }));
  const actions = rd("src/lib/ai/actions.ts");
  chk("CK-3.web-plan", "การ์ดแผนบนเว็บ: ประเภท + มีการส่งปน · actions.ts ใช้ตัวสร้างเดียวทั้งสองทาง", cardS?.confirmKind === "send" && cardM?.confirmKind === "remove" && cardM?.alsoSends === true && (actions.match(/plans\.map\(\(p\) => toPendingPlan\(ctx\.tenantId, p\)\)/g) ?? []).length === 2 && !/hasDestructive: p\.hasDestructive/.test(actions), [cardS, cardM]);
  // ใบบัญชีที่รั้วยกเป็นสองชั้น (รูป payload เดียวกับ runAccountTool)
  const acc = async (op: string, category: string) => row((await pr.createProposal({ tenantId: tid }, { conversationId: conv, kind: `account.${op}`, summary: op, risk: "DESTRUCTIVE", payload: { opId: op, input: {}, params: {}, systemId: "x", _fence: { irreversible: { category, titleTh: "ก", whatTh: "ข", cannotUndoTh: "ค" } } } })).id);
  const [aSend, aIssue, aVoid] = [await acc("documents.send", "SEND"), await acc("documents.issue", "NUMBERED"), await acc("payments.void", "VOID")];
  chk("CK-3.account", "ใบบัญชี: ส่งเอกสาร = send · ออกเลขที่ = important · ยกเลิกการชำระ = remove (เว็บ + แอป)", [pv.toPending, dto.proposalDto].every((f) => f(aSend).confirmKind === "send" && f(aIssue).confirmKind === "important" && f(aVoid).confirmKind === "remove"), [aSend, aIssue, aVoid].map((x) => pv.toPending(x).confirmKind));

  // ═══ แท็บของกล่องรออนุมัติ (แอปจริงอ่านคำตอบจริงของเซิร์ฟเวอร์) ═══
  const { mobileModule } = await import("./mobile-module.mjs");
  const app_: Any = await mobileModule("src/api/secretary.ts", [/^src\/api\/full-card/]);
  const inboxScreen = rd("apps/mobile/app/(app)/secretary/inbox.tsx");
  const rowsApp = app_.normalizeInbox((await box.inboxForUser(uid, { tenantId: tid, take: 100 })).map(dto.inboxItemDto)) as Any[];
  const tab = (id: string) => { const r = rowsApp.find((x) => x.id === id)?.cls; return r ? `${r.customer ? "C" : "-"}${r.cancels ? "D" : "-"}${r.destructive ? "2" : "-"}` : "ไม่มีแถว"; };
  const tabs = Object.fromEntries([...SEND.map((k) => [k, tab(ids[k]!)]), ["account.documents.send", tab(aSend.id)], ["ปิด journey", tab(ids.off!)], ["segments.delete", tab(ids.seg!)], ["void_sale", tab(ids.void!)], ["commissions.approve", tab(ids.comm!)], ["แผนส่ง", tab(pSend)], ["แผนปน", tab(pMix)]]);
  chk("CK-3.tabs", "งานส่งถึงลูกค้า = แท็บ 'ส่งลูกค้า' ไม่อยู่ 'ลบ/ยกเลิก' · งานลบกลับกัน · แผนปนอยู่ทั้งสอง · ชั้นยืนยันคงเดิม (2)", [...SEND, "account.documents.send", "แผนส่ง"].every((k) => tabs[k] === "C-2") && ["ปิด journey", "segments.delete", "void_sale"].every((k) => tabs[k] === "-D2") && tabs["แผนปน"] === "CD2" && tabs["commissions.approve"] === "--2", tabs);
  const listedC = rowsApp.filter((r) => r.cls.customer).length;
  chk("CK-3.tab-count", "ตัวเลขบนแท็บ = รายการ (ตัวกรองเดียวกัน)", listedC === SEND.length + 3 && /const n = \(k: Tab\) => all\.filter\(\(r\) => inTab\(r, k\)\)\.length/.test(inboxScreen) && /const shown = all\.filter\(\(r\) => inTab\(r, tab\)\)/.test(inboxScreen) && /tab === "customer" \? r\.cls\.customer : tab === "delete" \? r\.cls\.cancels/.test(inboxScreen), listedC);
  const roomC = dto.proposalDto(em).classes;
  chk("CK-3.room-classes", "การ์ดในห้อง: ชั้นแสดงผลตรงกับกล่อง", roomC.customerFacing === true && roomC.cancels === false && roomC.destructive === true && dto.proposalDto(await row(ids.off!)).classes.cancels === true && dto.planClassesOf?.(["crm.emails.schedule"], { confirmKind: "send" }).cancels === false, roomC);

  // ═══ AI ภายนอก: เรียกประตูจริงทั้งสองทาง ═══
  const email = `${TAG}-c@example.com`;
  const party = (await P.party.create({ data: { tenantId: tid, name: "คุณทดสอบ", kind: "PERSON" } })).id;
  const contactId = (await P.crmContact.create({ data: { tenantId: tid, systemId: sys.CRM, name: "คุณทดสอบ", firstName: "คุณทดสอบ", partyId: party, ownerUserId: uid, email } })).id;
  const k2 = await ak.createApiKey({ tenantId: tid }, "QC ขาย", { scopes: ["crm.email.send", "crm.contact.read", "crm.activity.create"] });
  await P.apiKey.update({ where: { id: k2.id }, data: { mcpEnabledAt: new Date() } });
  const args = { contactId, subject: "QC", body: "ทดสอบ", scheduledAt: new Date(Date.now() + 7 * 86_400_000).toISOString() };
  const head = { authorization: `Bearer ${k2.rawKey}`, "content-type": "application/json", accept: "application/json, text/event-stream" };
  const restRoute: Any = await import("@/app/api/v1/ai/tools/[name]/route" as string);
  const rest = async (name: string, a: unknown) => (await restRoute.POST(new Request(`http://qc.invalid/api/v1/ai/tools/${name}`, { method: "POST", headers: head, body: JSON.stringify({ args: a }) }), { params: Promise.resolve({ name }) })).json() as Promise<Any>;
  const rSend = await rest("crm_schedule_email", args);
  const rPlain = await rest("crm_log_activity", { type: "NOTE", title: "QC", contactId });
  const { result: _r, ...shell } = rSend;
  void _r;
  chk("CK-3.rest", "REST /api/v1/ai/tools: confirmKind + หมายเหตุ เมื่อส่งถึงลูกค้า · งานอื่นไม่มี · ไม่มีข้อมูลลูกค้าเพิ่ม", rSend.confirmKind === "send" && rSend.note === txt.SEND_PROPOSAL_NOTE && rSend.pendingConfirmation === true && !JSON.stringify(shell).includes(email) && !("confirmKind" in rPlain) && !("note" in rPlain), [shell, rPlain]);
  const mcpRoute: Any = await import("@/app/api/v1/mcp/route" as string);
  const viaMcp = (await (await mcpRoute.POST(new Request("http://qc.invalid/api/v1/mcp", { method: "POST", headers: head, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "crm_schedule_email", arguments: { ...args, subject: "QC2" } } }) }))).json()) as Any;
  chk("CK-3.mcp-real", "MCP ทางจริง: confirmKind + หมายเหตุเดียวกับ REST", viaMcp?.result?.structuredContent?.confirmKind === "send" && String(viaMcp?.result?.content?.[0]?.text).includes(txt.SEND_PROPOSAL_NOTE), viaMcp);

  const mcp = rd("src/lib/mcp/server.ts");
  chk("CK-3.mcp", "คำตอบ MCP: บอก AI ว่ายืนยันแล้วส่งถึงลูกค้าจริง (ไทย+อังกฤษ · ไม่มีคำว่าลบ/ยกเลิก)", /sendsToCustomer\(tenantId, proposalIds\)/.test(mcp) && mcp.includes("SEND_PROPOSAL_NOTE}") && /ลูกค้าจริง.*real customer/.test(txt.SEND_PROPOSAL_NOTE ?? "") && !DELETES.test(txt.SEND_PROPOSAL_NOTE ?? "ลบ"));
  chk("CK-3.route", "เส้น GET /api/mobile/proposals ส่งช่องประเภท", /\.\.\.confirmKindField\(p\)/.test(rd("src/app/api/mobile/proposals/route.ts")));

  // ═══ CK-4 ถ้อยคำบนจอ ═══
  const M = (l: string) => JSON.parse(rd(`src/messages/${l}/common.json`)).aiInbox as Record<string, string>;
  const webKeys = ["sendTitle", "reasonSend", "confirmSend", "confirmSendAgain", "confirmPlanSend", "stepSend", "planImportant", "confirmPlanImportant", "alsoSends", "stepImportant"];
  chk("CK-4.web-words", "เว็บ th+en: ครบทุกคำ ไม่มีคำว่าลบ/ยกเลิก", ["th", "en"].every((l) => webKeys.every((k) => !!M(l)[k] && !DELETES.test(M(l)[k]!))) && M("th").confirmSend === "ยืนยันส่ง", webKeys.map((k) => [M("th")[k], M("en")[k]]));
  chk("CK-4.web-old", "เว็บ th+en: คำเดิมของงานลบ/ยกเลิก (รวมป้ายต่อขั้น) ตรงกับ 21c629f9a ทุกตัวอักษร", ["th", "en"].every((l) => Object.entries(WORDS_21C629F9A[`web.${l}`]!).every(([k, v]) => M(l)[k] === v)));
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
  const sendKeys = ["title", "body", "ok", "head", "step", "also"].map((k) => `sec.confirm.send.${k}`);
  // "can't be taken back / เรียกกลับไม่ได้" = บอกตรง ๆ ว่าส่งแล้วส่งเลย ไม่ใช่คำว่าลบ
  chk("CK-4.app-words", "แอป th+en: ครบทุกคำ ไม่มีคำว่าลบ/ยกเลิก", ["th", "en"].every((l) => sendKeys.every((k) => !!words(l)[k] && !DELETES.test(words(l)[k]!))) && words("th")["sec.confirm.send.ok"] === "ยืนยันส่ง", [words("th"), words("en")]);
  const raw = (l: string) => rd(`apps/mobile/src/i18n/${l}.ts`);
  chk("CK-4.app-old", "แอป th+en: คำเดิมของงานลบ/ยกเลิก (รวมป้าย 'ย้อนกลับไม่ได้') ตรงกับ 21c629f9a ทุกตัวอักษร", card.includes("ผู้ช่วยขอยืนยันการลบ/ยกเลิกถาวร") && ["th", "en"].every((l) => Object.entries(WORDS_21C629F9A[`app.${l}`]!).every(([k, v]) => raw(l).includes(`"${k}": ${JSON.stringify(v)}`))));
  chk("CK-4.app-honest", "แอป: เนื้อใบยืนยันไม่สัญญาเกินจริง (ทันทีหรือตามเวลา · ไม่อ้างลูกค้ารายเดียว)", words("th")["sec.confirm.send.body"] === "เมื่อยืนยัน ระบบจะส่งถึงลูกค้าจริง (ทันทีหรือตามเวลาที่ตั้ง) ข้อความที่ส่งไปแล้วเรียกคืนไม่ได้" && /now or at the set time/.test(words("en")["sec.confirm.send.body"] ?? "") && !/\bthe customer\b|a real customer/.test(JSON.stringify([words("en"), webKeys.map((k) => M("en")[k]), txt.SEND_PROPOSAL_NOTE])));
  chk("CK-4.plan-mix", "แผนปน: เว็บและแอปบอกว่ามีการส่งด้วย · แผนงานสำคัญไม่ใช้คำว่าลบ/ยกเลิก", /pl\.alsoSends/.test(chat) && /pl\.confirmKind === "important" \? t\("planImportant"\)/.test(chat) && /i\.alsoSends/.test(list) && /plan\?\.alsoSends/.test(sheet) && /item\.confirmKind === "important"/.test(sheet) && /item\.alsoSends/.test(ap));
} catch (e) {
  chk("CRASH", "จบ", false, e instanceof Error ? (e.stack ?? e.message) : String(e));
} finally {
  if (tid) {
    for (const m of ["aiPlan", "aiProposal", "aiConversation", "mcpCallLog", "crmContact", "party", "notification", "apiKey", "auditLog", "appSystem", "membership"]) await P[m]?.deleteMany({ where: { tenantId: tid } }).catch(() => null);
    await P.tenant.delete({ where: { id: tid } }).catch((e: unknown) => console.log(`ล้างร้านทดสอบไม่ได้: ${String(e).slice(0, 200)}`));
  }
  if (uid) await P.user.delete({ where: { id: uid } }).catch(() => null);
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Confirm Kind =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exitCode = f.length ? 1 : 0;
