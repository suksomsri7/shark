// ops/contact-privacy.ts — ขอลบ / ยกเลิก / รายการรอลบ ข้อมูลส่วนบุคคลของผู้ติดต่อ (ใบ ง-E3 · มติเจ้าของ 1–2 ม.ค. · แบบ: D-erase-wait-design.md)
//
//   contacts.privacy.eraseRequest  POST /contacts/{id}/privacy/erase-request   ขอลบ — รอ 7 วัน ยังไม่แตะข้อมูลใด
//   contacts.privacy.eraseCancel   POST /contacts/{id}/privacy/erase-cancel    ยกเลิกได้จนกว่าจะลบจริง
//   contacts.privacy.eraseList     GET  /contacts/privacy/erase-requests       คำขอที่ยังไม่จบ
// 🔴 ไม่มีตรรกะของตัวเอง — บริการคือ `erase-wait.ts` · ห้ามส่ง `deps`/เวลาต่อให้บริการ · ห้ามทำ `runDueErasures` / `eraseClaimedRequest` เป็นคำสั่ง
// 🔴 คนเท่านั้นที่ขอ/ยกเลิกได้: คีย์ API ถูกปฏิเสธที่บริการ · ผู้ช่วย/MCP/"ทำทันที" ถูกปฏิเสธที่นี่ (บริการมองคนที่เชื่อม AI ไว้เป็นคน) ⇒ AI เสนอได้ คนกดยืนยันเท่านั้น

import { z } from "zod";
import { actorVia, isAgentActor, type ApiActor } from "@/lib/api/actor";
import { nothingWritten } from "@/lib/api/respond";
import * as eraseWait from "../../erase-wait";
import { crmActorOf, crmCtxOf } from "../actor";
import { crmApiError } from "../http-errors";
import { defineCrmOp, type ApiOp } from "../op";
import { cursor, idStr, reason, take } from "../schema";

function assertPersonPressed(actor: ApiActor): void {
  if (isAgentActor(actor)) throw nothingWritten(crmApiError(403, "human_confirmation_required", "การขอลบและยกเลิกการลบข้อมูลส่วนบุคคลต้องมีคนในร้านกดยืนยันก่อน", "A person in the shop must confirm this operation."));
}

const request = defineCrmOp({
  id: "contacts.privacy.eraseRequest",
  method: "POST",
  path: "/contacts/{id}/privacy/erase-request",
  kind: "danger",
  action: "crm.contact.delete",
  summary: "Ask for a contact's personal data in this CRM system to be erased. Nothing is erased now: the shop can cancel for 7 days (cancelUntil), then the data is erased for good early on eraseOn (Thai dates). A linked member is erased too only when memberWillErase is true; with memberEraseNeedsApproval that part is only filed on that day and waits for the shop to approve it. Other CRM systems are not touched unless the member is erased: then every contact linked to that member, in every CRM system of the shop, is erased with it at once, with no extra wait. Asking again returns the open request with already: true and does not change it. People only: API keys answer 403. Needs confirm: true and a reason; do not put the customer's name or phone in it.",
  label: "ขอลบข้อมูลส่วนบุคคลของลูกค้าในระบบนี้",
  input: z.object({ reason }).strict(),
  test: "C7.3-S1.1",
  async handler({ actor, params, input }) {
    assertPersonPressed(actor);
    const r = await eraseWait.requestContactErase(crmCtxOf(actor), crmActorOf(actor), { contactId: params.id ?? "", confirm: true, reason: input.reason, via: actorVia(actor) });
    return { ...r, canCancel: true };
  },
});

const cancel = defineCrmOp({
  id: "contacts.privacy.eraseCancel",
  method: "POST",
  path: "/contacts/{id}/privacy/erase-cancel",
  kind: "write",
  action: "crm.contact.delete",
  summary: "Cancel an open erase request and keep the contact's data in this CRM system. Works until the data is really erased, even after cancelUntil. No open request, or data already erased, answers 409 state_conflict. People only: API keys answer 403. The reason is kept as evidence; do not put the customer's name or phone in it.",
  label: "ยกเลิกการลบข้อมูลส่วนบุคคลของลูกค้าในระบบนี้",
  input: z.object({ reason }).strict(),
  test: "C7.3-S2.1",
  async handler({ actor, params, input }) {
    assertPersonPressed(actor);
    return eraseWait.cancelContactErase(crmCtxOf(actor), crmActorOf(actor), { contactId: params.id ?? "", reason: input.reason });
  },
});

const list = defineCrmOp({
  id: "contacts.privacy.eraseList",
  method: "GET",
  path: "/contacts/privacy/erase-requests",
  kind: "read",
  action: "crm.contact.delete",
  summary: "Open erase requests of this CRM system for the contacts the caller can see, the next to be erased first. state: WAITING, ERASING or FAILED; overdue means the due day passed more than 48 hours ago. The typed reason is never returned.",
  label: "รายการรอลบข้อมูลส่วนบุคคล",
  input: z.object({ take, cursor, contactId: idStr.optional() }).strict(),
  test: "C7.3-S3.1",
  async handler({ actor, input }) {
    const r = await eraseWait.listEraseRequests(crmCtxOf(actor), crmActorOf(actor), input);
    return { items: r.items.map((x) => ({ ...x, canCancel: actor.kind !== "apikey" })), nextCursor: r.nextCursor };
  },
});

/**
 * เครื่องมือ AI/MCP ของสามคำสั่งนี้ — 🔴 ยังไม่ผูกกับ op: ชื่อเครื่องมือต้องมีบ้านใน `lib/ai/skills.ts` และชนิดยืนยันใน `lib/ai/kind-tables.ts`
 * (ไฟล์ของห้องฐาน) ในชุดเดียวกัน · แพตช์พร้อมใช้: ledger/native-plan/crm/briefs/D-E3-mcp-tools.patch · ข้อสอบ d2 ผูกเองเพื่อพิสูจน์ทางข้อเสนอ
 */
export const ERASE_TOOLS: Readonly<Record<string, NonNullable<ApiOp["tool"]>>> = {
  "contacts.privacy.eraseRequest": { name: "crm_request_data_deletion", hint: "Use only when the customer has asked for their personal data to be deleted. It covers this CRM system; but if the linked member is erased too, that member's contacts in every CRM system of the shop are erased as well. It proposes a request: a person confirms twice, the 7 days start then, and the shop can still cancel." },
  "contacts.privacy.eraseCancel": { name: "crm_cancel_data_deletion", hint: "Use when the customer changed their mind and the shop wants to keep the contact's data. Needs a human to confirm." },
  "contacts.privacy.eraseList": { name: "crm_data_deletion_requests", hint: "Use to see which contacts are waiting for their data to be deleted, until when it can be cancelled, and which ones failed." },
};

export const CONTACT_PRIVACY_OPS: ApiOp[] = [request, cancel, list];
