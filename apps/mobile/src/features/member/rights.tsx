// สิทธิ์ที่ใช้ได้ของสมาชิก (M5b · ดูอย่างเดียว) — รายการในจอสมาชิกรายคน + แผ่นรายละเอียด · ข้อมูลทั้งหมดจาก wallet.get ที่จอโหลดอยู่แล้ว
// บัตรของขวัญ: คนที่ดูแลบัตรเห็นปุ่ม "ออก PIN ใหม่" (giftcards.settings.get › can.reissuePin) → ไปทำที่จอบัตรของขวัญ (ล็อกปัดกลับได้)
// มติ Q1/Q2: ไม่มีปุ่มใช้/ตัดยอดในแอป — voucher คูปอง และบัตรของขวัญใช้ที่หน้าขายตอนคิดเงิน · ของรางวัลที่รอรับทำต่อได้ที่จอรอรับของ
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PrimaryButton } from "@/src/components/airy";
import { MbSheet } from "@/src/components/member/sheetLayer";
import { Facts, GhostButton, Heading, List, Msg, Row } from "@/src/components/member/parts";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { memberApi, type Wallet } from "./api";
import { Frame } from "./sheets";
import { useMbT, type MbT } from "./strings";
import { fmtMoney, useDay } from "./util";

/** แสดงก่อนกี่แถว (ที่เหลืออยู่ใต้ "ดูทั้งหมด") */
const FIRST = 4;

export type Right = { key: string; /** id ของบัตร (เฉพาะบัตรของขวัญ) */ cardId?: string; kind: "voucher" | "coupon" | "gift"; title: string; off: string | null; minSatang: number | null; until: string | null; balance: number | null };

export function rightsOf(w: Wallet, t: MbT): Right[] {
  const baht = (n: number) => t("offBaht", { b: fmtMoney(n) });
  return [
    ...w.vouchers.map((v): Right => ({ key: `v-${v.id}`, kind: "voucher", title: v.name, off: v.kind === "FIXED" ? baht(v.value) : v.kind === "PERCENT" ? t("offPct", { p: v.value }) : t("freeOne"), minSatang: v.minSatang, until: v.expiresAt, balance: null })),
    ...w.gifts.filter((g) => g.balanceSatang > 0).map((g): Right => ({ key: `g-${g.id}`, cardId: g.id, kind: "gift", title: g.numberMasked, off: null, minSatang: null, until: g.expiresAt, balance: g.balanceSatang })),
    ...w.coupons.map((x): Right => ({ key: `c-${x.id}`, kind: "coupon", title: x.name, off: x.percent ? t("offPct", { p: x.percent }) : x.valueSatang ? baht(x.valueSatang) : null, minSatang: x.minSatang, until: x.endAt, balance: null })),
  ];
}
const KIND = { voucher: "kindVoucher", coupon: "kindCoupon", gift: "kindGift" } as const;

export function RightsList({ wallet, onReward, onRight }: { wallet: Wallet | null; onReward: (r: Wallet["rewards"][number]) => void; onRight: (r: Right) => void }) {
  const { c } = useTheme();
  const t = useMbT();
  const day = useDay();
  const [all, setAll] = useState(false);
  const plain = (testID: string, text: string) => (
    <>
      <Heading>{t("rights")}</Heading>
      <Text testID={testID} style={[styles.plain, { color: c.textDim }]}>{text}</Text>
    </>
  );
  if (!wallet) return plain("member.detail.rights-fail", t("rightsFail"));
  // ของที่ทำต่อได้ในแอป (รอรับ) ขึ้นก่อน · ของเฉพาะคนนี้ · คูปองรวมของร้านท้ายสุด
  const rows = [
    ...wallet.rewards.map((r) => ({ id: r.redemptionId, title: r.rewardName, sub: r.expiresAt ? t("rightExpire", { d: day(r.expiresAt) }) : t("rightReward"), press: () => onReward(r) })),
    ...rightsOf(wallet, t).map((r) => ({ id: r.key, title: r.kind === "gift" ? `${t("kindGift")} ${fmtMoney(r.balance ?? 0)}` : r.title, sub: `${r.kind === "gift" ? r.title : t(KIND[r.kind])}${r.until ? ` · ${t("until", { d: day(r.until) })}` : ""}`, press: () => onRight(r) })),
  ];
  if (rows.length === 0) return plain("member.detail.rights-empty", t("noRights"));
  return (
    <>
      {/* จำนวนอยู่ที่หัวข้อ: ปุ่ม "ดูทั้งหมด" อาจอยู่ใต้ขอบจอ (แท็บเล็ตแนวนอน) */}
      <Heading>{rows.length > FIRST ? t("rightsN", { n: rows.length }) : t("rights")}</Heading>
      <View style={styles.gap}>
      <List>
        {(all ? rows : rows.slice(0, FIRST)).map((r, i) => (
          <Row key={r.id} first={i === 0} testID={`member.detail.right.${r.id}`} title={r.title} sub={r.sub} onPress={r.press} />
        ))}
      </List>
      {rows.length > FIRST ? <GhostButton testID="member.detail.rights-all" label={all ? t("rightsLess") : t("rightsAll", { n: rows.length })} icon={all ? "chevron-up" : "chevron-down"} onPress={() => setAll((v) => !v)} /> : null}
      </View>
    </>
  );
}

export function RightSheet({ systemId, right, onClose, onNewPin }: { systemId: string; right: Right | null; onClose: () => void; onNewPin: (cardId: string, masked: string) => void }) {
  const { c } = useTheme();
  const t = useMbT();
  const day = useDay();
  const insets = useSafeAreaInsets();
  const cardId = right?.cardId;
  const [canPin, setCanPin] = useState(false);
  useEffect(() => {
    setCanPin(false);
    if (!cardId) return;
    let live = true;
    // op giftcards.settings.get — ถามไม่ได้/ไม่มีสิทธิ์ = ไม่แสดงปุ่ม
    memberApi.giftShop(systemId).then((g) => live && setCanPin(g.canReissuePin), () => undefined);
    return () => {
      live = false;
    };
  }, [systemId, cardId]);
  if (!right) return null;
  const r = right;
  const sub = r.kind === "coupon" ? t("couponAtPosSub") : r.kind === "gift" ? t("giftAtPosSub") : t("useAtPosSub");
  return (
    <MbSheet visible onClose={onClose} testID="member.right.sheet">
      <Frame
        bottomInset={insets.bottom}
        head={
          <View>
            <Text style={[styles.h2, { color: c.text }]} numberOfLines={2}>{r.title}</Text>
            <Text style={[styles.sub, { color: c.textDim }]}>{t(KIND[r.kind])}</Text>
          </View>
        }
        foot={
          <>
            {cardId && canPin ? <GhostButton testID="member.right.new-pin" label={t("giftPinNew")} icon="key" onPress={() => onNewPin(cardId, r.title)} /> : null}
            <PrimaryButton testID="member.right.close" label={t("closeIt")} onPress={onClose} />
          </>
        }
      >
        <Facts
          testID="member.right.facts"
          rows={[
            ...(r.balance !== null ? [{ k: t("giftLeft"), v: fmtMoney(r.balance), big: true }] : []),
            ...(r.off ? [{ k: t("discount"), v: r.off, big: true }] : []),
            ...(r.minSatang ? [{ k: t("minSpend"), v: fmtMoney(r.minSatang) }] : []),
            { k: t("expiryLabel"), v: r.until ? day(r.until) : t("noExpiry") },
          ]}
        />
        <Msg testID="member.right.where" text={`${t("useAtPos")}\n${sub}`} />
      </Frame>
    </MbSheet>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  plain: { fontSize: 16, lineHeight: 22, paddingHorizontal: 4 },
  h2: { fontSize: 19, lineHeight: 26, fontWeight: "700" },
  sub: { fontSize: 16, lineHeight: 22 },
});
