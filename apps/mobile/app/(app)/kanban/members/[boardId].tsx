// สมาชิกและสิทธิ์ของบอร์ด (K7a · แบบ Members.png) — ผู้ดูแลบอร์ดเท่านั้น (op: boards.members.list)
//   🔴 เพิ่ม/เปลี่ยนสิทธิ์/เอาออก: ประตูแอปยังปิดคำสั่ง ⇒ ปุ่มซ่อนจนกว่าเซิร์ฟเวอร์จะบอก viewerCan.manageMembers (คำขอใน K7a-notes)
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { assignees } from "@/src/features/kanban/api";
import { Ask } from "@/src/features/kanban/boardSheets";
import { Avatar } from "@/src/features/kanban/CardBody";
import { Choice, H2, ROLES, SheetWait, useSheetLoad } from "@/src/features/kanban/cardSheets";
import type { Person } from "@/src/features/kanban/cardStore";
import { Empty, List } from "@/src/features/kanban/HomeBody";
import type { BoardRole } from "@/src/features/kanban/model";
import { lastAdmin, type Member, type SetData } from "@/src/features/kanban/settingsStore";
import { Note, SettingsGate, SettingsScreen } from "@/src/features/kanban/settingsUi";
import { useKbT, type KbKey } from "@/src/features/kanban/strings";
import { CtaButton, FindField, KbSheet, KbTabs, Opt, useSheetPad } from "@/src/features/kanban/ui";
import type { SettingsCtl } from "@/src/features/kanban/useSettings";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";

const ACCESS: Record<BoardRole, KbKey> = { ADMIN: "accessADMIN", EDITOR: "accessEDITOR", VIEWER: "accessVIEWER" };
const ORDER: BoardRole[] = ["EDITOR", "VIEWER", "ADMIN"];
/** เจ้าของร้านเป็นผู้ดูแลเสมอ ไม่ว่ารายชื่อจะตั้งไว้อย่างไร */
const accessOf = (m: Member): BoardRole => (m.shop === "OWNER" ? "ADMIN" : m.role);
type Open = { step: "add" } | { step: "role" | "drop"; id: string } | { step: "lower"; id: string; to: BoardRole };

export default function KanbanMembersScreen() {
  const t = useKbT();
  const [open, setOpen] = useState<Open | null>(null);
  return (
    <SettingsGate>
      {(at) => (
        <SettingsScreen
          key={at.boardId}
          {...at}
          screen="members"
          parts="members"
          title={t("membersTitle")}
          add={{ label: t("addMember"), on: (d) => d.can.members && !!d.members, press: () => setOpen({ step: "add" }), hide: !!open }}
          sheet={(ctl, d) => <MemberSheets ctl={ctl} d={d} at={at} open={open} setOpen={setOpen} />}
        >
          {(_, d) => <Members d={d} onRole={(id) => setOpen({ step: "role", id })} />}
        </SettingsScreen>
      )}
    </SettingsGate>
  );
}

function Members({ d, onRole }: { d: SetData; onRole: (id: string) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  if (!d.members) return <Empty testID="kanban.members.hidden" icon="lock" title={t("membersAdminOnly")} />; // บทบาทเปลี่ยนขณะเปิดจอ / ลิงก์ตรง
  if (!d.members.length) return <Empty testID="kanban.members.empty" icon="users" title={t("noMembers")} sub={t("membersOwner")} />;
  return (
    <>
      <List>
        {d.members.map((m, i) => {
          const access = t(ACCESS[accessOf(m)]);
          // เจ้าของร้าน: เปลี่ยนไปก็ไม่มีผล จึงไม่มีปุ่ม
          const press = d.can.members && m.shop !== "OWNER" ? () => onRole(m.userId) : undefined;
          return (
            <View key={m.userId} testID={`kanban.members.row.${m.userId}`} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
              <Avatar name={m.name} />
              <View style={styles.mid}>
                <Text style={[styles.t, { color: c.text }]} numberOfLines={1}>
                  {m.name}
                </Text>
                {ROLES[m.shop] ? (
                  <Text style={[styles.s, { color: c.textDim }]} numberOfLines={1}>
                    {t(ROLES[m.shop]!)}
                  </Text>
                ) : null}
              </View>
              {press ? (
                <Pressable testID={`kanban.members.access.${m.userId}`} onPress={press} accessibilityRole="button" accessibilityLabel={t("accessOf", { name: m.name, role: access })} style={styles.hit}>
                  <View style={[styles.chip, { backgroundColor: c.chip.bg }]}>
                    <Text style={[styles.chipT, { color: c.text }]}>{access}</Text>
                    <Icon name="chevron-down" size={18} color={c.text} />
                  </View>
                </Pressable>
              ) : (
                <Text style={[styles.plain, { color: c.textDim }]}>{access}</Text>
              )}
            </View>
          );
        })}
      </List>
      <Note>{[t("membersNote"), t("membersOwner"), d.can.members ? t("membersTap") : ""].filter(Boolean).join("\n")}</Note>
    </>
  );
}

function MemberSheets({ ctl, d, at, open, setOpen }: { ctl: SettingsCtl; d: SetData; at: { boardId: string; sys: string }; open: Open | null; setOpen: (o: Open | null) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const { user } = useAuth();
  const close = () => setOpen(null);
  const m = open && "id" in open ? d.members?.find((x) => x.userId === open.id) : undefined;
  // สิทธิ์หาย หรือคนนั้นออกจากบอร์ดไปแล้วขณะแผ่นเปิด = ไม่มีแผ่น
  const on = !!open && d.can.members && !!d.members && (open.step === "add" || !!m);
  const back = () => (m && open?.step !== "role" ? setOpen({ step: "role", id: m.userId }) : close());
  const set = (role: BoardRole) => {
    if (!m) return;
    if (ctl.store.losesAdmin(m.userId, role)) return setOpen({ step: "lower", id: m.userId, to: role });
    ctl.store.setRole(m.userId, role); // op: boards.members.update
    close();
  };
  const me = m?.userId === user?.id;
  return (
    <KbSheet visible={on} onClose={close} onBack={back} testID="kanban.members.sheet">
      {!on ? null : open.step === "add" ? (
        <AddPeople ctl={ctl} d={d} at={at} onClose={close} />
      ) : !m ? null : open.step === "role" ? (
        <>
          <H2>{m.name}</H2>
          {lastAdmin(d.members, m.userId) ? (
            <Text testID="kanban.members.last-admin" style={[styles.last, { color: c.text }]}>
              {t("lastAdmin", { name: m.name })}
            </Text>
          ) : (
            <>
              {(["ADMIN", "EDITOR", "VIEWER"] as const).map((x, i) => (
                <Choice key={x} testID={`kanban.members.role.${x}`} first={i === 0} on={m.role === x} lead={null} title={t(ACCESS[x])} sub={t(`${ACCESS[x]}Sub` as KbKey)} onPress={() => (m.role === x ? close() : set(x))} />
              ))}
              <Opt testID="kanban.members.drop" first={false} title={t("dropMember")} onPress={() => setOpen({ step: "drop", id: m.userId })} />
            </>
          )}
        </>
      ) : open.step === "lower" ? (
        <Ask title={t("lowerAsk")} note={t("lowerNote")} yes={t("changeYes")} onBack={back} onYes={() => (ctl.store.setRole(m.userId, open.to), close())} />
      ) : (
        // op: boards.members.remove
        <Ask
          title={me ? t("leaveAsk") : t("dropMemberAsk", { name: m.name })}
          note={me ? t("leaveNote") : t(m.shop === "MANAGER" && d.unitId ? "dropMemberManager" : d.sees === "TENANT" ? "dropMemberOpen" : "dropMemberPrivate", { name: m.name })}
          yes={t("dropYes")}
          onBack={back}
          onYes={() => (ctl.store.dropMember(m.userId), close())}
        />
      )}
    </KbSheet>
  );
}

/** op: boards.assignees.list (คนทั้งร้าน) → boards.members.add ทีละคน */
function AddPeople({ ctl, d, at, onClose }: { ctl: SettingsCtl; d: SetData; at: { boardId: string; sys: string }; onClose: () => void }) {
  const t = useKbT();
  const pad = useSheetPad();
  const [all, setAll] = useState<Person[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [role, setRole] = useState<BoardRole>("EDITOR");
  const [q, setQ] = useState("");
  const { state, again } = useSheetLoad(async () => setAll((await assignees({ tenantId: ctl.tenantId, systemId: at.sys }, at.boardId)) ?? []));
  const list = all.filter((p) => !d.members!.some((m) => m.userId === p.userId));
  const shown = list.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const chosen = list.filter((p) => picked.includes(p.userId));
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{t("addMember")}</H2>
      {state !== "ok" ? (
        <SheetWait id="members.add" state={state} again={again} />
      ) : !list.length ? (
        <Note>{t("allIn")}</Note>
      ) : (
        <>
          <FindField testID="kanban.members.find" label={t("findName")} value={q} onChange={setQ} />
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {shown.map((p, i) => (
              <Choice key={p.userId} testID={`kanban.members.pick.${p.userId}`} first={i === 0} on={picked.includes(p.userId)} lead={<Avatar name={p.name} />} title={p.name} onPress={() => setPicked((l) => (l.includes(p.userId) ? l.filter((x) => x !== p.userId) : [...l, p.userId]))} />
            ))}
            {!shown.length ? <Note>{t("noPeople")}</Note> : null}
          </ScrollView>
          <View style={styles.tabs}>
            <KbTabs testID="kanban.members.as" value={role} onChange={setRole} tabs={ORDER.map((key) => ({ key, label: t(ACCESS[key]) }))} />
          </View>
          <View style={styles.cta}>
            <CtaButton
              flat
              testID="kanban.members.save"
              label={chosen.length ? t("addMemberN", { n: chosen.length }) : t("addMember")}
              disabled={!chosen.length}
              onPress={() => {
                void ctl.store.addMembers(chosen.map((p) => ({ ...p, shop: "" })), role);
                onClose();
              }}
            />
          </View>
        </>
      )}
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 16, paddingRight: 14, paddingVertical: 8 },
  mid: { flex: 1, minWidth: 0 },
  t: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  s: { fontSize: 14, lineHeight: 20 },
  hit: { minHeight: 44, justifyContent: "center" },
  chip: { minHeight: 36, borderRadius: 10, flexDirection: "row", alignItems: "center", gap: 5, paddingLeft: 12, paddingRight: 10 },
  chipT: { fontSize: 16, lineHeight: 22 },
  plain: { fontSize: 15, lineHeight: 21 },
  last: { fontSize: 16, lineHeight: 23, paddingBottom: 6 },
  shrink: { flexShrink: 1 },
  list: { flexGrow: 0, flexShrink: 1, marginTop: 6 },
  tabs: { marginHorizontal: -20 },
  cta: { marginTop: 14 },
});
