// บริษัทรายตัวเต็มจอ (C4 · แบบ Company.png) — params: companyId · ?sys=<systemId>
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { onSay } from "@/src/features/crm/bus";
import { CompanyBody } from "@/src/features/crm/CompanyBody";
import { CompanySheets } from "@/src/features/crm/CompanySheets";
import { useCompany } from "@/src/features/crm/useCompany";
import { useNav } from "@/src/features/crm/useNav";
import { useAuth } from "@/src/lib/auth-context";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function CrmCompanyScreen() {
  const params = useLocalSearchParams<{ companyId: string; sys?: string }>();
  const id = one(params.companyId);
  const { activeTenantId } = useAuth();
  if (!activeTenantId || !id) return null;
  return <Screen key={id} companyId={id} sys={one(params.sys) || null} activeTenantId={activeTenantId} />;
}

function Screen({ companyId, sys, activeTenantId }: { companyId: string; sys: string | null; activeTenantId: string }) {
  const router = useRouter();
  const wide = useWideScreen();
  const { user } = useAuth();
  const [tenantId] = useState(activeTenantId);
  const sameShop = tenantId === activeTenantId;
  const who = `${user?.id ?? ""}:${tenantId}`;
  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/crm/n/customers", params: sys ? { sys } : {} }));
  const ctl = useCompany({ companyId, sys, tenantId, who, onGone: close });
  const nav = useNav(sys ?? ctl.scope?.systemId ?? null);
  const still = !!ctl.sheet;
  const parent = useNavigation().getParent();
  useEffect(() => {
    if (!still) return;
    parent?.setOptions({ gestureEnabled: false } as object);
    return () => parent?.setOptions({ gestureEnabled: true } as object);
  }, [parent, still]);
  useLekaaFabHidden(true);
  useFocusEffect(useCallback(() => onSay(who, (s) => ctl.say(s.text, s.bad)), [who, ctl.say])); // eslint-disable-line react-hooks/exhaustive-deps -- ctl.say คงที่
  useFocusEffect(
    useCallback(() => {
      if (!sameShop) router.dismissTo("/crm/n/customers");
    }, [sameShop, router]),
  );
  if (!sameShop) return null;
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !still }} />
      <AiryScreen testID="crm.company" topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
        <CompanyBody ctl={ctl} wide={wide} nav={nav} onClose={close} />
      </AiryScreen>
      <CompanySheets ctl={ctl} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
