// ลูกค้ารายคน: โหลด + เมนู ⋯ ทุกอย่าง (op ชุด 2) — จอ (ContactBody) กับแผ่น (ContactSheets) ใช้ตัวควบคุมเดียวกัน
import { useCallback, useEffect, useState } from "react";
import { crmApi } from "./api";
import { gotConsent, gotOptOut, gotTracking } from "./consent";
import { useEntity } from "./useEntity";
import { personRow, type ContactFetch, type ContactFull, type LeadStatus, type Owner } from "./wire";

const withContact = (d: ContactFetch, p: Partial<ContactFull>): ContactFetch => ({ ...d, contact: { ...d.contact, ...p } });

export type ContactSheetKind = "menu" | "edit" | "status" | "tags" | "owner" | "consent" | "archive" | "note" | "task";
export type ContactCtl = ReturnType<typeof useContact>;

export function useContact(o: { contactId: string | null; sys: string | null; tenantId: string; who: string; onGone: () => void }) {
  const id = o.contactId;
  const e = useEntity<ContactFetch>({ id, sys: o.sys, tenantId: o.tenantId, who: o.who, open: (s, cid, part, prev) => crmApi.contact(s, cid, part === "self" ? prev?.tasks : undefined), titleOf: (d) => d.contact.name, kind: "people", rowOf: (d) => personRow(d.contact), goneText: "contactGone", onGone: o.onGone });
  const [sheet, setSheet] = useState<ContactSheetKind | null>(null);
  const [owners, setOwners] = useState<Owner[] | "error" | null>(null);
  useEffect(() => {
    setSheet(null);
    setOwners(null);
  }, [id]);
  // รายชื่อผู้ดูแลที่เลือกได้ (op deals.owners.list) — โหลดเมื่อเปิดแผ่นเปลี่ยนผู้ดูแลครั้งแรก
  const { scope } = e;
  useEffect(() => {
    if (sheet !== "owner" || !scope || (owners && owners !== "error")) return;
    let on = true;
    crmApi.owners(scope).then(
      (x) => on && setOwners(x),
      () => on && setOwners("error"),
    );
    return () => {
      on = false;
    };
  }, [sheet, scope, owners]);

  const { act } = e;
  const cid = id ?? "";
  // ลูกค้าที่ผูกสมาชิก: ปิดรับข่าวสาร = ระบบสมาชิกถอนความยินยอมทุกช่องทางด้วย ⇒ ต้องถามค่าจริงใหม่
  const linked = e.data?.contact.memberLinked ? ("self" as const) : ("none" as const);
  return {
    ...e,
    sheet,
    setSheet,
    owners,
    retryOwners: useCallback(() => setOwners(null), []),
    close: useCallback(() => setSheet(null), []),
    /** ทุกตัวคืนข้อความผิดพลาด (null = สำเร็จ) · จอเปลี่ยนค่าจากคำตอบของเซิร์ฟเวอร์ และถามใหม่เฉพาะส่วนที่คำตอบไม่บอก */
    edit: useCallback((body: Record<string, unknown>) => act("edit", body, (s, k) => crmApi.updateContact(s, cid, body, k), { load: "self", people: true }), [act, cid]),
    setLead: useCallback((v: LeadStatus) => act("lead", v, (s, k) => crmApi.setLead(s, cid, v, k), { load: "none", patch: (d) => withContact(d, { lead: v }), people: true }), [act, cid]),
    setTags: useCallback((body: { add?: string[]; remove?: string[] }) => act("tags", body, (s, k) => crmApi.setTags(s, cid, body, k), { load: "none", patch: (d, r) => (Array.isArray(r?.tags) ? withContact(d, { tags: r.tags }) : d) }), [act, cid]),
    assign: useCallback((userId: string | null) => act("owner", userId, (s, k) => crmApi.assignContact(s, cid, userId, k), { load: "all", people: true }), [act, cid]),
    /** `optOut` ตามเซิร์ฟเวอร์ (true = ลูกค้าขอไม่รับ) — จอคิดจาก consent.ts เท่านั้น */
    setOptOut: useCallback((optOut: boolean) => act("optout", optOut, (s, k) => crmApi.setOptOut(s, cid, optOut, k), { load: linked, patch: gotOptOut }), [act, cid, linked]),
    setTracking: useCallback((optOut: boolean) => act("tracking", optOut, (s, k) => crmApi.setTracking(s, cid, optOut, k), { load: "none", patch: gotTracking }), [act, cid]),
    setConsent: useCallback((channel: string, granted: boolean) => act(`consent:${channel}`, granted, (s, k) => crmApi.setConsent(s, cid, channel, granted, k), { load: linked, patch: gotConsent }), [act, cid, linked]),
    archive: useCallback((reason: string) => act("archive", reason, (s, k) => crmApi.archiveContact(s, cid, reason, k), { load: "none", patch: (d) => withContact(d, { archived: true }), people: true }), [act, cid]),
    restore: useCallback((reason: string) => act("restore", reason, (s, k) => crmApi.restoreContact(s, cid, reason, k), { load: "none", patch: (d) => withContact(d, { archived: false }), people: true }), [act, cid]),
    note: useCallback((text: string) => act("note", text, (s, k) => crmApi.noteOn(s, { contactId: cid }, text, k), { load: "self" }), [act, cid]),
  };
}
