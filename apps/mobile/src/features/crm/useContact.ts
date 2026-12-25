// ลูกค้ารายคน: โหลด + เมนู ⋯ ทุกอย่าง (op ชุด 2) — จอ (ContactBody) กับแผ่น (ContactSheets) ใช้ตัวควบคุมเดียวกัน
import { useCallback, useEffect, useState } from "react";
import { crmApi, type Scope } from "./api";
import { useEntity } from "./useEntity";
import type { ContactFetch, LeadStatus, Owner } from "./wire";

export type ContactSheetKind = "menu" | "edit" | "status" | "tags" | "owner" | "consent" | "archive" | "note" | "task";
export type ContactCtl = ReturnType<typeof useContact>;

export function useContact(o: { contactId: string | null; sys: string | null; tenantId: string; who: string; onGone: () => void }) {
  const id = o.contactId;
  const e = useEntity<ContactFetch>({ id, sys: o.sys, tenantId: o.tenantId, who: o.who, open: (s: Scope, cid) => crmApi.contact(s, cid), titleOf: (d) => d.contact.name, goneText: "contactGone", onGone: o.onGone });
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
  return {
    ...e,
    sheet,
    setSheet,
    owners,
    retryOwners: useCallback(() => setOwners(null), []),
    close: useCallback(() => setSheet(null), []),
    /** ทุกตัวคืนข้อความผิดพลาด (null = สำเร็จ) */
    edit: useCallback((body: Record<string, unknown>) => act("edit", body, (s, k) => crmApi.updateContact(s, cid, body, k)), [act, cid]),
    setLead: useCallback((v: LeadStatus) => act("lead", v, (s, k) => crmApi.setLead(s, cid, v, k)), [act, cid]),
    setTags: useCallback((body: { add?: string[]; remove?: string[] }) => act("tags", body, (s, k) => crmApi.setTags(s, cid, body, k)), [act, cid]),
    assign: useCallback((userId: string | null) => act("owner", userId, (s, k) => crmApi.assignContact(s, cid, userId, k)), [act, cid]),
    setOptOut: useCallback((v: boolean) => act("optout", v, (s, k) => crmApi.setOptOut(s, cid, v, k)), [act, cid]),
    setTracking: useCallback((v: boolean) => act("tracking", v, (s, k) => crmApi.setTracking(s, cid, v, k)), [act, cid]),
    setConsent: useCallback((channel: string, v: boolean) => act(`consent:${channel}`, v, (s, k) => crmApi.setConsent(s, cid, channel, v, k)), [act, cid]),
    archive: useCallback((reason: string) => act("archive", reason, (s, k) => crmApi.archiveContact(s, cid, reason, k)), [act, cid]),
    restore: useCallback((reason: string) => act("restore", reason, (s, k) => crmApi.restoreContact(s, cid, reason, k)), [act, cid]),
    note: useCallback((text: string) => act("note", text, (s, k) => crmApi.noteOn(s, { contactId: cid }, text, k)), [act, cid]),
  };
}
