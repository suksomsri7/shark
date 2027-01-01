// ด่าน "ร้านเดิม" ของจอย่อยสมาชิก — จอเป็นของร้านที่เปิดอยู่ตอนเข้าจอ · สลับร้านแล้ว:
//   ไม่มีงานค้าง = ถอดเนื้อจอ (ของที่พิมพ์ไม่ค้าง) แล้วถอยออกเมื่อจอนี้อยู่ข้างหน้า — ถอยเฉพาะจอตัวเอง ห้ามกวาดจออื่นในกอง (ข้างใต้อาจมี PIN ของอีกร้านซ่อนอยู่)
//   🔴 มีงานค้าง (useKeepShop: แผ่น/PIN เปิดอยู่ · กำลังส่งงาน) = ไม่ถอด ไม่ถอย แค่ซ่อน แล้วบอกให้สลับกลับร้านเดิม — PIN ของบัตรผู้ถือมีครั้งเดียว ถอดจอ = กู้ไม่ได้
//   ที่ตรึงของ api.ts แยกตามร้าน แต่ "ร้านไหนอยู่ข้างหน้า" รู้ได้เมื่อมีคนเรียก pinBind ⇒ ด่านนี้ผูกให้เองก่อนตัดสินถอดจอ (เนื้อจอที่ถูกถอดผูกให้ไม่ได้แล้ว)
//     ไม่ผูก = คำตอบของร้านเดิมที่มาช้าถูกนับเป็น "ของฉัน" แล้วล้างรายการค้างทิ้ง = พนักงานทำรายการซ้ำได้
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation, useRouter } from "expo-router";
import { AiryScreen, PrimaryButton } from "@/src/components/airy";
import { Empty } from "@/src/components/member/parts";
import { useAuth } from "@/src/lib/auth-context";
import { useHoldRoute } from "@/src/lib/use-hold-route";
import { pinBind } from "./api";
import { useMbT } from "./strings";

const Keep = createContext<(on: boolean, pin?: boolean) => void>(() => undefined);
/** เนื้อจอบอกด่านว่ามีงานค้าง (true) หรือไม่มีแล้ว (false) · `pin` = งานค้างคือรหัสที่มีครั้งเดียว */
export const useKeepShop = (): ((on: boolean, pin?: boolean) => void) => useContext(Keep);

export function SameShop({ children }: { children: ReactNode }) {
  const { activeTenantId, user } = useAuth();
  pinBind(user?.id, activeTenantId);
  if (!activeTenantId) return null; // ลิงก์ตรงตอนเปิดแอป: รอรู้ร้านก่อน
  return <Held activeTenantId={activeTenantId}>{children}</Held>;
}

function Held({ activeTenantId, children }: { activeTenantId: string; children: ReactNode }) {
  const router = useRouter();
  const navigation = useNavigation();
  const { tenants, switchTenant, user } = useAuth();
  const t = useMbT();
  const [tenantId] = useState(activeTenantId);
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState(false);
  const keepIt = useCallback((on: boolean, isPin = false) => (setBusy(on), setPin(on && isPin)), []);
  useHoldRoute(busy, pin, `${user?.id ?? ""}|${tenantId}`); // แตะเมนูสมาชิก/เปิดสมาชิกจากโซนอื่น ก็ห้ามถอดจอนี้เช่นกัน
  const sameShop = tenantId === activeTenantId;
  const shop = tenants.find((x) => x.tenantId === tenantId);
  const keep = busy && (!!shop || tenants.length === 0); // ถูกถอดจากร้านเดิมแล้ว = กลับไปไม่ได้ ไม่ค้างจอไว้
  const gone = !sameShop && !keep;
  useFocusEffect(
    useCallback(() => {
      if (!gone) return;
      const st = navigation.getState();
      // ระบุกอง (target) = เอาออกเฉพาะจอนี้จริง ๆ (source เป็นจอนี้เสมอ) สั่งซ้ำก็ไม่โดนจอข้างใต้ · จอข้างใต้ที่เป็นของร้านอื่นเหมือนกันจะถอยตัวเองต่อ
      if (st && st.index > 0) navigation.dispatch({ type: "POP", payload: { count: 1 }, target: st.key });
      else router.replace("/member");
    }, [gone, navigation, router]),
  );
  if (gone) return null;
  const name = shop?.name ?? "";
  return (
    <>
      <Keep.Provider value={keepIt}>
        <View style={sameShop ? styles.fill : styles.hidden}>{children}</View>
      </Keep.Provider>
      {sameShop ? null : (
        <AiryScreen testID="member.keep">
          <View style={styles.box}>
            <Empty testID="member.keep.text" title={t("keepTitle", { shop: name })} sub={t("keepSub")} />
            <PrimaryButton testID="member.keep.back" label={t("keepBack", { shop: name })} onPress={() => void switchTenant(tenantId)} />
          </View>
        </AiryScreen>
      )}
    </>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 }, hidden: { display: "none" }, box: { flex: 1, justifyContent: "center", gap: 16, paddingHorizontal: 20 } });
