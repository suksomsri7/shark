// ลูกค้ารายคน: โหลด + เมนู ⋯ ทุกอย่าง (op ชุด 2) — จอ (ContactBody) กับแผ่น (ContactSheets) ใช้ตัวควบคุมเดียวกัน
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { crmApi } from "./api";
import { deskOf, type DeskView } from "./consentDesk";
import { consentSender, learnConsent } from "./consentSheet";
import { emitChanged } from "./bus";
import { askAgain, ERASE_PATIENCE, type Erasure } from "./erase";
import { leadSender } from "./expected";
import { useEntity } from "./useEntity";
import { personRow, type ContactFetch, type ContactFull, type LeadStatus, type Owner } from "./wire";

const withContact = (d: ContactFetch, p: Partial<ContactFull>): ContactFetch => ({ ...d, contact: { ...d.contact, ...p } });

export type ContactSheetKind = "menu" | "edit" | "status" | "tags" | "owner" | "consent" | "archive" | "note" | "task" | "erase" | "erase-cancel";
export type ContactCtl = ReturnType<typeof useContact>;

export function useContact(o: { contactId: string | null; sys: string | null; tenantId: string; who: string; onGone: () => void }) {
  const id = o.contactId;
  const e = useEntity<ContactFetch>({ id, sys: o.sys, tenantId: o.tenantId, who: o.who, open: (s, cid, part, prev) => crmApi.contactPart(s, cid, part, prev), titleOf: (d) => d.contact.name, kind: "people", rowOf: (d) => personRow(d.contact), goneText: "contactGone", onGone: o.onGone, onLoaded: (d) => learnConsent(deskOf(o.who, d.contact.id), { who: o.who, kind: "people", id: d.contact.id }, d.contact) });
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

  const { act, store } = e;
  const { tenantId } = o;
  const cid = id ?? "";
  // ความยินยอม: ตัวคุมอยู่นอกแผ่น (ปิดแผ่น/เปิดจอเดียวกันอีกใบ ยังรู้ว่าคำขอไหนไม่รู้ผล) — กติกาอยู่ใน consentDesk.ts
  const desk = useMemo(() => (id ? deskOf(o.who, id) : null), [o.who, id]);
  const [consent, setConsentView] = useState<DeskView | null>(null);
  useEffect(() => {
    setConsentView(desk?.view() ?? null);
    if (!desk || !store) return;
    return desk.on(({ recheck }) => {
      setConsentView(desk.view());
      if (recheck === "all" || (recheck && recheck.not !== store)) store.recheck();
    });
  }, [desk, store]);
  const linked = !!e.data?.contact.memberLinked;
  // เคยเห็นว่าถ้าคนนี้ขอเองจะลบสมาชิกด้วย แต่ได้คำขอเดิมที่ไม่ลบ ⇒ แถบต้องบอกทางแก้
  const couldMember = useRef<string | null>(null);
  const at = e.data?.contact;
  if (at?.erasePreview?.memberWillErase) couldMember.current = at.id;
  return {
    ...e,
    sheet,
    setSheet,
    owners,
    retryOwners: useCallback(() => setOwners(null), []),
    close: useCallback(() => setSheet(null), []),
    /** ทุกตัวคืนเหตุผลที่ล้ม (null = สำเร็จ) · จอเปลี่ยนค่าจากคำตอบของเซิร์ฟเวอร์ และถามใหม่เฉพาะส่วนที่คำตอบไม่บอก */
    edit: useCallback((body: Record<string, unknown>) => act("edit", body, (s, k) => crmApi.updateContact(s, cid, body, k), { load: "self", people: true }), [act, cid]),
    setLead: useCallback((v: LeadStatus) => leadSender(act, cid, () => emitChanged("contact", tenantId))(v, store?.data?.contact), [act, cid, store, tenantId]),
    setTags: useCallback((body: { add?: string[]; remove?: string[] }) => act("tags", body, (s, k) => crmApi.setTags(s, cid, body, k), { load: "none", patch: (d, r) => (Array.isArray(r?.tags) ? withContact(d, { tags: r.tags }) : d) }), [act, cid]),
    assign: useCallback((userId: string | null) => act("owner", userId, (s, k) => crmApi.assignContact(s, cid, userId, k), { load: "all", people: true }), [act, cid]),
    desk,
    consent,
    /** บันทึกความยินยอมหนึ่งแถว · `yes` = ลูกค้ายอมรับ · 🔴 เรียกผ่าน `consentRows` (ปุ่มของแผ่น) เท่านั้น */
    sendConsent: useMemo(() => consentSender(act, cid, linked).seeing(() => store?.data?.contact), [act, cid, linked, store]),
    archive: useCallback((reason: string) => act("archive", reason, (s, k) => crmApi.archiveContact(s, cid, reason, k), { load: "none", patch: (d) => withContact(d, { archived: true }), people: true }), [act, cid]),
    restore: useCallback((reason: string) => act("restore", reason, (s, k) => crmApi.restoreContact(s, cid, reason, k), { load: "none", patch: (d) => withContact(d, { archived: false }), people: true }), [act, cid]),
    eraseAgain: askAgain(at?.erasure, !!at && couldMember.current === at.id),
    /** ขอลบ: แถบและป้ายขึ้นจากคำตอบของเซิร์ฟเวอร์ทันที แล้วถามของจริงซ้ำ · `onAnswer` = คำขอที่อยู่ก่อนแล้ว (null = เพิ่งรับใหม่) */
    askErase: useCallback((reason: string, onAnswer: (had: Erasure | null) => void) => act("erase", reason, async (s, k) => { const r = await crmApi.eraseRequest(s, cid, reason, k); onAnswer(r.already ? r.erasure : null); return r; }, { patience: ERASE_PATIENCE, twins: true, load: "self", patch: (d, r) => (r.erasure ? withContact(d, { erasure: r.erasure, erasePreview: null }) : d), people: true }), [act, cid]),
    cancelErase: useCallback((reason: string) => act("erase-cancel", reason, (s, k) => crmApi.eraseCancel(s, cid, reason, k), { patience: ERASE_PATIENCE, twins: true, load: "self", patch: (d) => withContact(d, { erasure: null }), people: true }), [act, cid]),
    note: useCallback((text: string) => act("note", text, (s, k) => crmApi.noteOn(s, { contactId: cid }, text, k), { load: "self" }), [act, cid]),
  };
}
