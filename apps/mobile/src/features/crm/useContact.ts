// ลูกค้ารายคน: โหลด + เมนู ⋯ ทุกอย่าง (op ชุด 2) — จอ (ContactBody) กับแผ่น (ContactSheets) ใช้ตัวควบคุมเดียวกัน
import { useCallback, useEffect, useMemo, useState } from "react";
import { crmApi, forgetKeys, type Why } from "./api";
import { consentCommand, type ConsentRow } from "./consent";
import { deskOf, type DeskView } from "./consentDesk";
import { slotOf } from "./entityAct";
import { useEntity } from "./useEntity";
import { personRow, type ContactFetch, type ContactFull, type LeadStatus, type Owner } from "./wire";

const withContact = (d: ContactFetch, p: Partial<ContactFull>): ContactFetch => ({ ...d, contact: { ...d.contact, ...p } });

export type ContactSheetKind = "menu" | "edit" | "status" | "tags" | "owner" | "consent" | "archive" | "note" | "task";
export type ContactCtl = ReturnType<typeof useContact>;

export function useContact(o: { contactId: string | null; sys: string | null; tenantId: string; who: string; onGone: () => void }) {
  const id = o.contactId;
  const e = useEntity<ContactFetch>({ id, sys: o.sys, tenantId: o.tenantId, who: o.who, open: (s, cid, part, prev) => crmApi.contact(s, cid, part === "self" ? prev?.tasks : undefined), titleOf: (d) => d.contact.name, kind: "people", rowOf: (d) => personRow(d.contact), goneText: "contactGone", onGone: o.onGone, onLoaded: (d) => {
      const at = { who: o.who, kind: "people", id: d.contact.id };
      for (const row of deskOf(o.who, d.contact.id).loaded(d.contact)) forgetKeys(slotOf(at, consentCommand(row, true).name));
    } });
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
  // ลูกค้าที่ผูกสมาชิก: ปิดรับข่าวสาร = ระบบสมาชิกถอนความยินยอมทุกช่องทางด้วย ⇒ ต้องถามค่าจริงใหม่
  const linked = e.data?.contact.memberLinked ? ("self" as const) : ("none" as const);
  return {
    ...e,
    sheet,
    setSheet,
    owners,
    retryOwners: useCallback(() => setOwners(null), []),
    close: useCallback(() => setSheet(null), []),
    /** ทุกตัวคืนเหตุผลที่ล้ม (null = สำเร็จ) · จอเปลี่ยนค่าจากคำตอบของเซิร์ฟเวอร์ และถามใหม่เฉพาะส่วนที่คำตอบไม่บอก */
    edit: useCallback((body: Record<string, unknown>) => act("edit", body, (s, k) => crmApi.updateContact(s, cid, body, k), { load: "self", people: true }), [act, cid]),
    setLead: useCallback((v: LeadStatus) => act("lead", v, (s, k) => crmApi.setLead(s, cid, v, k), { load: "none", patch: (d) => withContact(d, { lead: v }), people: true }), [act, cid]),
    setTags: useCallback((body: { add?: string[]; remove?: string[] }) => act("tags", body, (s, k) => crmApi.setTags(s, cid, body, k), { load: "none", patch: (d, r) => (Array.isArray(r?.tags) ? withContact(d, { tags: r.tags }) : d) }), [act, cid]),
    assign: useCallback((userId: string | null) => act("owner", userId, (s, k) => crmApi.assignContact(s, cid, userId, k), { load: "all", people: true }), [act, cid]),
    desk,
    consent,
    /** บันทึกความยินยอมหนึ่งแถว · `yes` = ลูกค้ายอมรับ · 🔴 เรียกผ่าน `desk.press` เท่านั้น */
    sendConsent: useCallback(
      (row: ConsentRow, yes: boolean): Promise<Why | null> => {
        const x = consentCommand(row, yes);
        return act(x.name, x.body, (s, k) => x.go(s, cid, k), { load: row === "tracking" ? "none" : linked, patch: x.patch });
      },
      [act, cid, linked],
    ),
    archive: useCallback((reason: string) => act("archive", reason, (s, k) => crmApi.archiveContact(s, cid, reason, k), { load: "none", patch: (d) => withContact(d, { archived: true }), people: true }), [act, cid]),
    restore: useCallback((reason: string) => act("restore", reason, (s, k) => crmApi.restoreContact(s, cid, reason, k), { load: "none", patch: (d) => withContact(d, { archived: false }), people: true }), [act, cid]),
    note: useCallback((text: string) => act("note", text, (s, k) => crmApi.noteOn(s, { contactId: cid }, text, k), { load: "self" }), [act, cid]),
  };
}
