// เลือกลูกค้าของดีลใหม่ (แผ่นล่าง) — ค้นตามที่พิมพ์ (op contacts.search · ไม่เกิน 20 คน)
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { crmApi, crmErrorText, type Scope } from "./api";
import { Avatar } from "./DealCardView";
import { useCrmT } from "./strings";
import { CrmSheet, useSheetPad } from "./ui";
import type { Found } from "./wire";

const TYPE_MS = 300;

export function ContactPick({ open, scope, onPick, onClose }: { open: boolean; scope: Scope | null; onPick: (x: Found) => void; onClose: () => void }) {
  return (
    <CrmSheet visible={open && !!scope} onClose={onClose} testID="crm.pick.sheet">
      {scope ? <Body scope={scope} onPick={onPick} /> : null}
    </CrmSheet>
  );
}

function Body({ scope, onPick }: { scope: Scope; onPick: (x: Found) => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const pad = useSheetPad();
  const [q, setQ] = useState("");
  const [state, setState] = useState<{ q: string; list: Found[] | null; error: string | null }>({ q: "", list: null, error: null });
  const seq = useRef(0);
  const [again, setAgain] = useState(0);
  const word = q.trim();
  useEffect(() => {
    const my = ++seq.current;
    if (!word) return;
    const h = setTimeout(() => {
      crmApi.findContacts(scope, word).then(
        (list) => my === seq.current && setState({ q: word, list, error: null }),
        (e: unknown) => my === seq.current && setState({ q: word, list: null, error: crmErrorText(e) }),
      );
    }, TYPE_MS);
    return () => clearTimeout(h);
  }, [word, scope, again]);
  useEffect(() => () => void ++seq.current, []);
  const shown = word ? state : null; // ผลของคำก่อนค้างไว้จนคำใหม่มา (ไม่กะพริบ)
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <Text accessibilityRole="header" style={[styles.h2, { color: c.text }]}>
        {t("pickCustomer")}
      </Text>
      <View style={[styles.search, { borderColor: c.accent }]}>
        <Icon name="search" size={20} color={c.textDim} />
        <TextInput testID="crm.pick.search" accessibilityLabel={t("findCustomer")} value={q} onChangeText={setQ} autoFocus autoCorrect={false} maxLength={100} placeholder={t("findCustomer")} placeholderTextColor={c.textDim} style={[styles.input, { color: c.text }]} />
      </View>
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {shown?.error ? (
          <Pressable testID="crm.pick.retry" onPress={() => setAgain((n) => n + 1)} accessibilityRole="button" style={styles.wait}>
            <Text style={[styles.waitT, { color: c.status.fail }]}>{shown.error}</Text>
            <Text style={[styles.waitT, styles.bold, { color: c.text }]}>{t("retry")}</Text>
          </Pressable>
        ) : !shown?.list?.length ? (
          <Text style={[styles.wait, styles.waitT, { color: c.textDim }]}>{shown?.list && shown.q === word ? t("noneFound") : t("findHint")}</Text>
        ) : (
          shown.list.map((x, i) => (
            <Pressable key={x.id} testID={`crm.pick.contact.${x.id}`} onPress={() => onPick(x)} accessibilityRole="button" style={[styles.opt, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
              <Avatar name={x.name} />
              <View style={styles.mid}>
                <Text style={[styles.optT, { color: c.text }]} numberOfLines={1}>
                  {x.name}
                </Text>
                {x.company ? (
                  <Text style={[styles.sub, { color: c.textDim }]} numberOfLines={1}>
                    {x.company}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  h2: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2, paddingBottom: 10 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16 },
  input: { flex: 1, fontSize: 17, paddingVertical: 14 },
  list: { flexGrow: 0, flexShrink: 1, marginTop: 6 },
  opt: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingVertical: 6 },
  optT: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  mid: { flex: 1, minWidth: 0 },
  sub: { fontSize: 14, lineHeight: 20 },
  wait: { paddingVertical: 24, gap: 6 },
  waitT: { fontSize: 16, lineHeight: 23, textAlign: "center" },
  bold: { fontWeight: "700" },
});
