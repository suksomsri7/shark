// การ์ด proposal ใต้แชท — AI เสนอการกระทำ user ยืนยัน/ไม่ทำ
// DESTRUCTIVE = ปุ่มแดง · ยืนยันครั้งที่ 2 อยู่ในใบเต็ม (useApprovalFlow ของจอ) · resolved = โชว์ note ใต้การ์ด
// MOBILE-CARDS (22 ธ.ค.): การ์ดหลายบรรทัด/ยาว (long) = ย่อ 6 บรรทัด + แตะ/ปุ่ม "อ่านและอนุมัติ" เปิดใบเต็ม
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { C, R, S } from "@/src/theme";
import { useBrand } from "@/src/lib/brand";
import { useT } from "@/src/i18n";
import type { ConfirmKind, Origin } from "@/src/api/secretary";
import { isNeutralTwoStep } from "@/src/components/secretary/labels";

export type ProposalView = {
  id: string;
  kind: string;
  kindLabel?: string | null;
  origin?: Origin | null;
  summary: string;
  risk: "NORMAL" | "DESTRUCTIVE";
  /** ประเภทของการยืนยันสองชั้นจากเซิร์ฟเวอร์ · null = เซิร์ฟเวอร์รุ่นเก่า (ข้อความเดิม) */
  confirmKind?: ConfirmKind | null;
  resolved?: boolean;
  /** resolved แล้วเป็นอะไร — ตีกลับ = ไม่ได้ทำ (ห้ามแสดงแบบทำสำเร็จ) */
  outcome?: "approved" | "rejected";
  note?: string;
};

export function ProposalCard({
  proposal,
  busy,
  long,
  onOpen,
  onConfirm,
  onReject,
  readOnly,
}: {
  proposal: ProposalView;
  busy: boolean;
  /** ข้อความเกินที่การ์ดควรแสดงทั้งหมด — อนุมัติได้จากใบเต็มเท่านั้น */
  long: boolean;
  onOpen: () => void;
  onConfirm: () => void;
  onReject: () => void;
  /** รอบแก้ 21 ธ.ค. (f) ▸ ห้องดูอย่างเดียว (ผู้ช่วยภายนอก/งานอัตโนมัติ): ซ่อนปุ่มยืนยัน/ไม่ทำ · แสดงคำแนะนำ + ปุ่มไปกล่องรออนุมัติ */
  readOnly?: { hint: string; action: string; onOpen: () => void };
}) {
  const brand = useBrand();
  const t = useT();
  const destructive = proposal.risk === "DESTRUCTIVE";
  const send = destructive && proposal.confirmKind === "send";

  if (proposal.resolved) {
    return (
      <View style={[styles.card, { borderColor: C.border }]}>
        <Text style={styles.summary}>{proposal.summary}</Text>
        {proposal.outcome === "rejected" ? (
          <Text testID="chat-proposal-rejected" style={[styles.doneNote, { color: C.textDim }]}>{proposal.note || t("sec.room.ap.rejected")}</Text>
        ) : (
          <Text testID="chat-proposal-done" style={styles.doneNote}>{proposal.note || t("chat.proposal.done")}</Text>
        )}
      </View>
    );
  }

  const confirmLabel = busy ? "กำลังทำ…" : long ? t("sec.full.readApprove") : send ? t("sec.confirm.send.ok") : "ยืนยัน";

  return (
    <View style={[styles.card, { borderColor: destructive ? C.danger : brand.accent }]}>
      <Text style={[styles.head, { color: destructive ? C.danger : C.textDim }]}>
        {send ? t("sec.confirm.send.head") : destructive ? (proposal.confirmKind === "important" || isNeutralTwoStep(proposal.kind) ? `ผู้ช่วยขอยืนยันสองชั้น${proposal.kindLabel ? `: ${proposal.kindLabel}` : ""}` : "ผู้ช่วยขอยืนยันการลบ/ยกเลิกถาวร") : "ผู้ช่วยขอยืนยันก่อนทำ"}
      </Text>
      {long ? (
        <Pressable testID="chat-approval-open" accessibilityRole="button" onPress={onOpen}>
          <Text style={styles.summary} numberOfLines={6}>
            {proposal.summary}
          </Text>
          <Text style={[styles.more, { color: brand.accent }]}>{t("sec.inbox.readFull")}</Text>
        </Pressable>
      ) : (
        <Text style={styles.summary}>{proposal.summary}</Text>
      )}
      {/* ยืนยันแล้วไม่ผ่าน (ข้อมูลเปลี่ยน/สิทธิ์ไม่พอ) — การ์ดยังรออยู่ + เหตุผลจากเซิร์ฟเวอร์ */}
      {proposal.note ? <Text style={[styles.doneNote, { color: C.danger }]}>{proposal.note}</Text> : null}
      {readOnly ? (
        <View style={styles.actions}>
          <Text testID="chat-proposal-readonly-hint" style={[styles.roHint, { color: C.textDim }]}>
            {readOnly.hint}
          </Text>
        </View>
      ) : null}
      {readOnly ? (
        <Pressable testID="chat-proposal-open-inbox" accessibilityRole="button" onPress={readOnly.onOpen} style={[styles.btn, styles.inboxBtn, { backgroundColor: brand.accent }]}>
          <Text style={[styles.btnText, { color: brand.accentFg }]}>{readOnly.action}</Text>
        </Pressable>
      ) : (
      <View style={styles.actions}>
        <Pressable
          testID="chat-approve"
          accessibilityRole="button"
          onPress={onConfirm}
          disabled={busy}
          style={[
            styles.btn,
            styles.confirm,
            destructive ? styles.dangerOutline : { backgroundColor: brand.accent },
            busy && styles.disabled,
          ]}
        >
          {busy ? (
            <ActivityIndicator color={destructive ? C.danger : "#ffffff"} size="small" />
          ) : (
            <Text
              style={[
                styles.btnText,
                { color: destructive ? C.danger : brand.accentFg },
              ]}
            >
              {confirmLabel}
            </Text>
          )}
        </Pressable>
        <Pressable testID="chat-reject" accessibilityRole="button" onPress={onReject} disabled={busy} style={[styles.btn, styles.reject, busy && styles.disabled]}>
          <Text style={[styles.btnText, { color: C.text }]}>ไม่ทำ</Text>
        </Pressable>
      </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: "stretch",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderRadius: R.lg,
    padding: S.md,
  },
  head: { fontSize: 12, fontWeight: "600", marginBottom: S.xs },
  summary: { color: C.text, fontSize: 14, lineHeight: 20 },
  more: { fontSize: 13, fontWeight: "600", marginTop: S.xs },
  doneNote: { color: C.ok, fontSize: 13, marginTop: S.sm },
  actions: { flexDirection: "row", gap: S.sm, marginTop: S.md },
  btn: { minHeight: 44, borderRadius: R.md, alignItems: "center", justifyContent: "center", paddingHorizontal: S.md },
  confirm: { flex: 1 },
  reject: { backgroundColor: C.surfaceHi, paddingHorizontal: S.lg },
  dangerOutline: { backgroundColor: "transparent", borderWidth: 1, borderColor: C.danger },
  btnText: { fontSize: 15, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  roHint: { flex: 1, fontSize: 13, lineHeight: 18 },
  inboxBtn: { marginTop: S.sm },
});
