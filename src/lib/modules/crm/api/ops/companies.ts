// ops/companies.ts — op ของบริษัท (ใบ C1.10 · CRM-API §2.2)
//
// 🔴 ไม่มี engine ที่สอง: ทุก op เรียกบริการ `companies.ts` ของใบ C1.3 เท่านั้น (ไม่มี prisma ในไฟล์นี้)
// AUDIT-CLASS X1: id ของบริษัท/ผู้ติดต่อ/ผู้ใช้ถูกตัดสินโดยบริการ (companyWhere · ผู้ใช้ต้องเป็นสมาชิกของร้าน) — ของคนอื่น = 404
// AUDIT-CLASS X6: เว็บไซต์รับเฉพาะ http/https (schema.httpUrl)
// AUDIT-CLASS X9: archive · merge = danger

import { z } from "zod";
import { actorVia } from "@/lib/api/actor";
import * as companies from "../../companies";
import { crmActorOf, crmCtxOf } from "../actor";
import { assertOwnerInFilter, teamInFilter } from "../filters";
import { defineCrmOp, type ApiOp } from "../op";
import { phonesFor } from "../phones";
import { companyCan, seesOthers } from "../viewer-can";
import { cursor, fieldsBag, flag, httpUrl, idStr, isOn, optId, optText, pageCursor, pageOfCursor, reason, take, text } from "../schema";

const SIZES = ["MICRO", "SMALL", "MEDIUM", "LARGE", "ENTERPRISE"] as const;
const ROLES = ["DECISION_MAKER", "INFLUENCER", "COORDINATOR", "BILLING", "TECHNICAL", "END_USER", "OTHER"] as const;
const SORTS = ["name", "-name", "createdAt", "-createdAt", "lastActivityAt", "-lastActivityAt", "openDealCount", "-openDealCount", "wonValueSatang", "-wonValueSatang"] as const;
const MERGE_FIELDS = ["legalName", "industry", "size", "website", "phone", "email", "emailDomain", "note"] as const;

const list = defineCrmOp({
  id: "companies.list",
  method: "GET",
  path: "/companies",
  kind: "read",
  action: "crm.company.read",
  summary: "List the companies this key can see, with filters and cursor paging. Each item carries seen: the people, open deals and open value that this caller can see (openDealCount and wonValueSatang on the item are the shop-wide cache). archivedOnly=true lists only archived companies.",
  label: "รายชื่อบริษัท",
  input: z
    .object({
      take,
      cursor,
      q: text(100).optional(),
      owner: text(64).optional(),
      team: text(64).optional(),
      industry: text(100).optional(),
      size: z.enum(SIZES).optional(),
      hasOpenDeals: flag,
      includeArchived: flag,
      archivedOnly: flag,
      sort: z.enum(SORTS).optional(),
    })
    .strict(),
  test: "C1.10-X6.2",
  async handler({ actor, input }) {
    const pageSize = input.take ?? 50;
    const page = pageOfCursor(input.cursor);
    const { take: _t, cursor: _c, hasOpenDeals, includeArchived, archivedOnly, ...filters } = input;
    const r = await companies.listCompanies(crmCtxOf(actor), crmActorOf(actor), {
      ...filters,
      ...(hasOpenDeals !== undefined ? { hasOpenDeals: isOn(hasOpenDeals) } : {}),
      includeArchived: isOn(includeArchived),
      archivedOnly: isOn(archivedOnly),
      page,
      pageSize,
    });
    const [seen, others] = await Promise.all([companies.seenTotals(crmCtxOf(actor), crmActorOf(actor), r.items.map((x) => x.id)), seesOthers(actor, "COMPANY")]);
    return { items: r.items.map((x) => ({ ...x, seen: seen.get(x.id)! })), total: r.total, nextCursor: r.page * r.pageSize < r.total ? pageCursor(r.page + 1) : null, seesOthers: others };
  },
});

const get = defineCrmOp({
  id: "companies.get",
  method: "GET",
  path: "/companies/{id}",
  kind: "read",
  action: "crm.company.read",
  summary: "One company in full: details, contacts and their roles, deals, documents and timeline. Custom field values are not in the answer. A timeline row with unverifiedFrom = true is inbound mail whose sender the system could not authenticate (the From can be forged).",
  label: "บริษัท 360",
  tool: { name: "crm_company_360", hint: "Use to read everything about one company (people, open deals, money owed) before answering." },
  test: "C1.10-X1.1",
  async handler({ actor, params }) {
    const r = await companies.getCompany360(crmCtxOf(actor), crmActorOf(actor), params.id ?? "");
    const id = r.company.id;
    const [totals, phones, viewerCan] = await Promise.all([companies.seenTotals(crmCtxOf(actor), crmActorOf(actor), [id]), phonesFor(actor, r.contacts.map((x) => x.contactId)), companyCan(actor)]);
    return { ...r, kpis: { ...r.kpis, openValueSatang: totals.get(id)!.openValueSatang }, contacts: r.contacts.map((x) => ({ ...x, phone: phones.get(x.contactId) ?? null })), viewerCan };
  },
});

const body = {
  legalName: optText(200),
  taxId: optText(20),
  branchCode: optText(10),
  emailDomain: optText(200),
  industry: optText(200),
  size: z.enum(SIZES).nullable().optional(),
  website: httpUrl.nullable().optional(),
  phone: optText(40),
  email: optText(200),
  note: optText(4000),
  fields: fieldsBag.nullable().optional(),
};

const candidate = (c: { companyId: string; name: string; reason: string }) => ({ companyId: c.companyId, name: c.name, reason: c.reason });

const create = defineCrmOp({
  id: "companies.create",
  method: "POST",
  path: "/companies",
  kind: "write",
  action: "crm.company.create",
  summary: "Create a company. The same tax id as an existing company creates nothing and returns that company (created: false, duplicateOf). Without a tax id, a company with the same e-mail domain or a very similar name does not stop the creation: created: true with candidates (id, name, reason; only companies the caller can see). Send force: false to look first: when there are candidates nothing is saved and the answer is created: false with companyId null. That is a similar-name warning, not a duplicate guard: requests sent at the same time, or a similar company the caller cannot see, can still end in two companies. A same-tax-id company the caller cannot see is refused (409 duplicate) without any detail of it.",
  label: "เพิ่มบริษัท",
  input: z.object({ name: text(200).min(1), ...body, ownerUserId: optId, teamId: optId, parentCompanyId: optId, force: z.boolean().optional() }).strict(),
  tool: { name: "crm_create_company", hint: "Use when the user wants to add a business customer; give the company name and the tax id if known. force: false only warns about similar names, it does not guarantee there is no duplicate." },
  test: "C1.10-X6.4",
  async handler({ actor, input: { force, ...input } }) {
    // AUDIT-CLASS X2: บริษัทใหม่ต้องลงในขอบเขตของคีย์ (ผู้ดูแล · ทีม — ตัวกรองทีมเดียว = ใช้ทีมนั้นให้)
    assertOwnerInFilter(actor, input.ownerUserId ?? actor.userId ?? null);
    const teamId = teamInFilter(actor, input.teamId ?? null);
    // native C2b ▸ `force: false` = ดูก่อน: มีบริษัทคล้ายกันที่ผู้เรียกเห็น ⇒ ยังไม่เพิ่ม (ไม่ส่ง/true = เพิ่มเลยเหมือนเดิม) ◂
    if (force === false) {
      const similar = await companies.similarCompanies(crmCtxOf(actor), crmActorOf(actor), input);
      if (similar.length > 0) return { companyId: null, created: false, company: null, duplicateOf: null, candidates: similar.map(candidate) };
    }
    // C4.3-fix part 2 · round 2 ▸ ผู้เรียก API = คนกรอก ⇒ ฟิลด์กำหนดเองที่ต้องกรอกบังคับเหมือนหน้าจอ ◂
    const r = await companies.createCompany(crmCtxOf(actor), crmActorOf(actor), { ...input, ...(teamId !== undefined ? { teamId } : {}) }, { requireCustom: true });
    return { companyId: r.company.id, created: r.created, company: r.company, duplicateOf: r.duplicateOf, candidates: r.candidates.map(candidate) };
  },
});

const update = defineCrmOp({
  id: "companies.update",
  method: "PATCH",
  path: "/companies/{id}",
  kind: "write",
  action: "crm.company.update",
  summary: "Change a company's details or custom fields. A tax id that belongs to another company fails with 409.",
  label: "แก้ไขบริษัท",
  tool: { name: "crm_update_company", hint: "Use to correct a company's name, tax id, phone, e-mail, website, industry, note or custom fields by its id. There is no address field. For the owner use crm_set_company_owner. Needs a human to confirm." },
  input: z.object({ name: optText(200), ...body }).strict(),
  test: "C1.10-S4.3",
  async handler({ actor, params, input }) {
    const company = await companies.updateCompany(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input);
    return { companyId: company.id, company };
  },
});

const setOwner = defineCrmOp({
  id: "companies.setOwner",
  method: "PUT",
  path: "/companies/{id}/owner",
  kind: "write",
  action: "crm.company.update",
  summary: "Give the company to another owner (a user of this shop), or null for no owner.",
  label: "ตั้งผู้ดูแลบริษัท",
  tool: { name: "crm_set_company_owner", hint: "Use to hand a company to another salesperson (user id) by its id. Needs a human to confirm." },
  input: z.object({ userId: idStr.nullable() }).strict(),
  test: "C1.10-S2.3",
  async handler({ actor, params, input }) {
    assertOwnerInFilter(actor, input.userId);
    // native C2a-R1 ▸ คนในแอปโอนให้ทีมอื่นแล้วมองไม่เห็นบริษัทนี้อีก = สำเร็จ (คีย์ API เดินทางเดิม) ◂
    if (actorVia(actor) === "app") {
      const seen = await companies.handOverCompany(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input.userId);
      return seen ? { companyId: seen.id, ownerUserId: seen.ownerUserId, visible: true } : { companyId: params.id ?? "", visible: false };
    }
    const company = await companies.setOwner(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input.userId);
    return { companyId: company.id, ownerUserId: company.ownerUserId };
  },
});

const addContact = defineCrmOp({
  id: "companies.contacts.add",
  method: "POST",
  path: "/companies/{id}/contacts",
  kind: "write",
  action: "crm.company.update",
  summary: "Link a contact to the company with a role; isPrimary makes it the contact's main company.",
  label: "เพิ่มผู้ติดต่อเข้าบริษัท",
  tool: { name: "crm_company_add_contact", hint: "Use to link a contact to a company (both ids from crm_search). Needs a human to confirm." },
  input: z.object({ contactId: idStr, role: z.enum(ROLES).nullable().optional(), jobTitle: optText(200), isPrimary: z.boolean().nullable().optional() }).strict(),
  test: "C1.10-X1.3",
  async handler({ actor, params, input }) {
    return companies.addContact(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input);
  },
});

const removeContact = defineCrmOp({
  id: "companies.contacts.remove",
  method: "DELETE",
  path: "/companies/{id}/contacts/{contactId}",
  kind: "write",
  action: "crm.company.update",
  summary: "Unlink a contact from the company (the contact itself is kept).",
  label: "นำผู้ติดต่อออกจากบริษัท",
  tool: { name: "crm_company_remove_contact", hint: "Use to unlink a contact from a company. Needs a human to confirm." },
  test: "C1.10-S2.3",
  async handler({ actor, params }) {
    return companies.removeContact(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", params.contactId ?? "");
  },
});

const archive = defineCrmOp({
  id: "companies.archive",
  method: "POST",
  path: "/companies/{id}/archive",
  kind: "danger",
  action: "crm.company.delete",
  summary: "Archive a company (hidden from lists; contacts, deals and history are kept). Needs confirm: true and a reason.",
  label: "เก็บถาวรบริษัท",
  input: z.object({ reason }).strict(),
  test: "C1.10-X9.2",
  async handler({ actor, params, input }) {
    const company = await companies.archiveCompany(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", { confirm: true, reason: input.reason });
    return { companyId: company.id, archivedAt: company.archivedAt };
  },
});

const duplicates = defineCrmOp({
  id: "companies.duplicates.list",
  method: "GET",
  path: "/companies/duplicates",
  kind: "read",
  action: "crm.company.merge",
  summary: "Pairs of companies that look like the same business (tax id, e-mail domain or name).",
  label: "บริษัทที่อาจซ้ำ",
  tool: { name: "crm_company_duplicates", hint: "Use to list likely duplicate companies. No tool can merge them: a person merges them on the CRM web page." },
  input: z.object({ limit: z.coerce.number().int().min(1).max(500).optional() }).strict(),
  test: "C1.10-X2.1",
  async handler({ actor, input }) {
    return companies.findDuplicates(crmCtxOf(actor), crmActorOf(actor), { limit: input.limit });
  },
});

const merge = defineCrmOp({
  id: "companies.merge",
  method: "POST",
  path: "/companies/{id}/merge",
  kind: "danger",
  action: "crm.company.merge",
  summary: "Merge another company (mergeId) into this one; contacts, deals and records move over. Needs confirm: true and a reason.",
  label: "รวมบริษัท",
  input: z
    .object({
      mergeId: idStr,
      fieldChoices: z.partialRecord(z.enum(MERGE_FIELDS), z.enum(["keep", "merge"])).nullable().optional(),
      reason,
    })
    .strict(),
  test: "C1.10-S11.6",
  async handler({ actor, params, input }) {
    return companies.mergeCompanies(crmCtxOf(actor), crmActorOf(actor), { keepId: params.id ?? "", mergeId: input.mergeId, fieldChoices: input.fieldChoices ?? null, confirm: true, reason: input.reason });
  },
});

export const COMPANIES_OPS: ApiOp[] = [list, duplicates, get, create, update, setOwner, addContact, removeContact, archive, merge];
