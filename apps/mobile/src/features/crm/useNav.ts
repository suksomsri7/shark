// ทางไปจอต่าง ๆ ของโซน CRM ใหม่ (ทุกจอส่ง ?sys= ต่อไปด้วย) · + โทรออก
import { useCallback, useMemo } from "react";
import { Linking } from "react-native";
import { useRouter } from "expo-router";
import type { Scope } from "./api";
import { dialOut } from "./callStore";

export type CrmNav = ReturnType<typeof useNav>;
export function useNav(sys: string | null) {
  const router = useRouter();
  return useMemo(() => {
    const p = sys ? { sys } : {};
    return {
      tab: (k: "today" | "deals" | "customers") => router.replace({ pathname: k === "today" ? "/crm/n" : k === "deals" ? "/crm/n/deals" : "/crm/n/customers", params: p }),
      deal: (dealId: string) => router.push({ pathname: "/crm/n/d/[dealId]", params: { dealId, ...p } }),
      contact: (contactId: string) => router.push({ pathname: "/crm/n/c/[contactId]", params: { contactId, ...p } }),
      company: (companyId: string) => router.push({ pathname: "/crm/n/co/[companyId]", params: { companyId, ...p } }),
      newDeal: (contact?: { id: string; name: string }) => router.push({ pathname: "/crm/n/new-deal", params: { ...p, ...(contact ? { cid: contact.id, cn: contact.name } : {}) } }),
    };
  }, [router, sys]);
}

/** กดโทร: จำสายไว้ (callStore) แล้วเปิดหน้าโทรของเครื่อง · เปิดไม่ได้ = false */
export function useDial(scope: Scope | null) {
  return useCallback(
    (contactId: string, dealId: string | null, phone: string): Promise<boolean> => (scope ? dialOut((u) => Linking.openURL(u), { tenantId: scope.tenantId, systemId: scope.systemId, contactId, dealId }, phone) : Promise.resolve(false)),
    [scope],
  );
}
