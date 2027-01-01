// ทางไปจอต่าง ๆ ของโซน CRM ใหม่ (ทุกจอส่ง ?sys= ต่อไปด้วย) · + โทรออก
import { useCallback, useMemo, useRef, useState } from "react";
import { Linking } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { crmApi, crmErrorText, type Scope } from "./api";
import { callContact, onceTillBack, oneAtATime } from "./callStore";
import { statusOf } from "./net";
import { useCrmT } from "./strings";
import { useFront } from "./useFront";
import { memberHref, type MemberLink } from "./wire";

export type CrmNav = ReturnType<typeof useNav>;
export function useNav(sys: string | null) {
  const router = useRouter();
  // ข้ามโซนแล้วแตะที่ค้างในคิวจะซ้อนหน้าเดิมอีกใบ ⇒ เปิดได้ครั้งเดียวจนกลับมาจอนี้
  const [once] = useState(onceTillBack);
  useFocusEffect(useCallback(() => once.back(), [once]));
  return useMemo(() => {
    const p = sys ? { sys } : {};
    return {
      tab: (k: "today" | "deals" | "customers") => router.replace({ pathname: k === "today" ? "/crm/n" : k === "deals" ? "/crm/n/deals" : "/crm/n/customers", params: p }),
      deal: (dealId: string) => router.push({ pathname: "/crm/n/d/[dealId]", params: { dealId, ...p } }),
      contact: (contactId: string) => router.push({ pathname: "/crm/n/c/[contactId]", params: { contactId, ...p } }),
      company: (companyId: string) => router.push({ pathname: "/crm/n/co/[companyId]", params: { companyId, ...p } }),
      /** หน้าสมาชิกของระบบสมาชิก (นอกโซน CRM — ในแผงแท็บเล็ตก็เปิดเต็มจอ) */
      member: (m: MemberLink) => {
        const to = memberHref(m);
        if (to) once.go(() => router.push(to));
      },
      /** ค้นหาทั้งระบบ */
      search: () => router.push({ pathname: "/crm/n/search", params: p }),
      /** รายการสินค้าและเอกสารของดีล */
      lines: (dealId: string) => router.push({ pathname: "/crm/n/lines", params: { ...p, dealId } }),
      /** ความเคลื่อนไหวของดีล/ลูกค้า */
      timeline: (of: { kind: "deal" | "contact"; id: string }) => router.push({ pathname: "/crm/n/timeline", params: { ...p, ...(of.kind === "deal" ? { dealId: of.id } : { contactId: of.id }) } }),
      newDeal: (contact?: { id: string; name: string }) => router.push({ pathname: "/crm/n/new-deal", params: { ...p, ...(contact ? { cid: contact.id, cn: contact.name } : {}) } }),
    };
  }, [router, sys, once]);
}

/** ปุ่มโทรทุกปุ่มของโซน: จำสายไว้ (callStore) แล้วเปิดหน้าโทรของเครื่อง · ไม่ได้ = ข้อความในจอ
 *  `known` = เบอร์ที่มากับแถว/จอนั้นอยู่แล้ว (wire.ts telOf)
 *  🔴 ไม่ส่ง `known` = ขอเบอร์ตอนกด (op contacts.get หนึ่งคำขอ) ใช้แล้วทิ้ง — ห้ามเก็บเบอร์ที่ขอมาลง state/ref · ห้าม log และห้ามเก็บเบอร์ลงที่เก็บถาวรทุกกรณี */
export function useCall(scope: Scope | null, warn: (text: string) => void) {
  const t = useCrmT();
  const front = useFront();
  /** ลูกค้าที่กำลังขอเบอร์ */
  const [calling, setCalling] = useState<string | null>(null);
  const now = useRef({ scope, warn, t });
  now.current = { scope, warn, t };
  const [press] = useState(() =>
    oneAtATime(async (contactId: string, dealId: string | null, known: string | null) => {
      const at = now.current.scope;
      if (!at) return;
      setCalling(contactId);
      try {
        const r = await callContact({ read: () => crmApi.phone(at, contactId), open: (u) => Linking.openURL(u), still: () => front.current }, { ...at, contactId, dealId }, known);
        const text = { none: "noPhone", hidden: "noPhoneShown", unreadable: "badPhone", cannotOpen: "cannotCall" } as const;
        if (r !== "dialed" && r !== "left" && r !== "cancelled") now.current.warn(now.current.t(text[r]));
      } catch (e) {
        now.current.warn(statusOf(e) === 404 || statusOf(e) === 403 ? now.current.t("noPhoneShown") : crmErrorText(e));
      } finally {
        setCalling(null);
      }
    }),
  );
  return { calling, call: useCallback((contactId: string, dealId: string | null = null, known: string | null = null) => void press(contactId, dealId, known), [press]) };
}
