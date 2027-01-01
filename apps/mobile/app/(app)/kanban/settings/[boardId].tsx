// ตั้งค่าบอร์ด (K7a · แบบ BoardSettings.png) — เปิดจากเมนู ⋯ ของบอร์ด · แถวสั้น ๆ เข้าเรื่องทีละจอ (ไม่ใช่แท็บแบบหน้าเดิม)
//   แสดงเฉพาะแถวที่มีจอแล้ว: ชื่อและคนที่เห็นได้ (แผ่น) · สมาชิก (ผู้ดูแลบอร์ดเท่านั้น) · ป้าย · ช่องข้อมูลเพิ่มเติม (ผู้ดูแลบอร์ด · K7g) · แม่แบบการ์ด (ผู้ดูแลบอร์ด) · มุมมองที่บันทึกไว้ (K7h) · คลังเก็บ · ท้ายจอ: เก็บบอร์ดเข้าคลัง (ผู้ดูแลบอร์ด/เจ้าของร้านที่มีสิทธิ์ · K7e)
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Text } from "@/src/components/ui/text";
import { accessPreview, type Scope, type Unit } from "@/src/features/kanban/api";
import { Ask, ErrorLine, NameStep } from "@/src/features/kanban/boardSheets";
import { Choice, H2 } from "@/src/features/kanban/cardSheets";
import { List } from "@/src/features/kanban/HomeBody";
import { isShut } from "@/src/features/kanban/gate";
import { accessWords } from "@/src/features/kanban/menus";
import { unitShown, type Sees, type SetData } from "@/src/features/kanban/settingsStore";
import { lateColors } from "@/src/features/kanban/colors";
import { ArchiveBoardSheet } from "@/src/features/kanban/shelfUi";
import { SetRow, SettingsGate, SettingsScreen } from "@/src/features/kanban/settingsUi";
import { useKbT } from "@/src/features/kanban/strings";
import { KbSheet, SubHead } from "@/src/features/kanban/ui";
import type { SettingsCtl } from "@/src/features/kanban/useSettings";
import type { AccessPreview } from "@/src/features/kanban/wire";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";

type Step = "main" | "rename" | "sees" | "unit" | { sees: Sees } | { unit: Unit | null };

export default function KanbanSettingsScreen() {
  const { c } = useTheme();
  const t = useKbT();
  const router = useRouter();
  const [step, setStep] = useState<Step | null>(null);
  const [asking, setAsking] = useState(false); // แผ่นถามก่อนเก็บบอร์ด
  const { user } = useAuth();
  return (
    <SettingsGate>
      {(at) => {
        const params = { boardId: at.boardId, sys: at.sys };
        return (
          <SettingsScreen key={at.boardId} {...at} screen="settings" parts="all" title={t("boardSettings")} sheet={(ctl, d) => (
            <>
              <AboutSheet ctl={ctl} d={d} sys={at.sys} boardId={at.boardId} step={step} setStep={setStep} />
              <ArchiveBoardSheet ctl={ctl} d={d} sys={at.sys} boardId={at.boardId} asking={asking} onClose={() => setAsking(false)} />
            </>
          )}>
            {(_, d) => {
              const rulesShut = d.role !== "ADMIN" || isShut(`${user?.id ?? ""}:${at.activeTenantId}`, `rules:${at.boardId}`);
              return (
              <>
                <List>
                  <SetRow testID="kanban.settings.about" first title={t("nameAndSees")} value={d.sees ? t(d.sees === "PRIVATE" ? "seeMembers" : "seeAll") : null} onPress={() => setStep("main")} />
                  {d.role === "ADMIN" ? <SetRow testID="kanban.settings.members" first={false} title={t("membersTitle")} value={d.members ? t("membersN", { n: d.members.length }) : null} onPress={() => router.push({ pathname: "/kanban/members/[boardId]", params })} /> : null}
                  <SetRow testID="kanban.settings.labels" first={false} title={t("labelsTitle")} value={d.labels ? String(d.labels.length) : null} onPress={() => router.push({ pathname: "/kanban/labels/[boardId]", params })} />
                  {d.role === "ADMIN" && !d.noFields ? <SetRow testID="kanban.settings.fields" first={false} title={t("fieldsTitle")} value={d.fields ? String(d.fields.length) : null} onPress={() => router.push({ pathname: "/kanban/fields/[boardId]", params })} /> : null}
                </List>
                <View style={styles.gap} />
                <List>
                  {/* แม่แบบ: จัดการได้เฉพาะผู้ดูแลบอร์ด · มุมมอง: ทุกคนมีของตัวเอง · เซิร์ฟเวอร์ปิดให้ = ไม่มีแถว */}
                  {d.role === "ADMIN" && !d.noTemplates ? <SetRow testID="kanban.settings.templates" first title={t("tplTitle")} value={d.templates ? String(d.templates.length) : null} onPress={() => router.push({ pathname: "/kanban/templates/[boardId]", params })} /> : null}
                  {!d.noViews ? <SetRow testID="kanban.settings.views" first={d.role !== "ADMIN" || !!d.noTemplates} title={t("savedViews")} value={d.views ? String(d.views.length) : null} onPress={() => router.push({ pathname: "/kanban/views/[boardId]", params })} /> : null}
                  {/* กฎอัตโนมัติ: เงื่อนไขของ automation.rules.list = ผู้ดูแลบอร์ด + สิทธิ์ตั้งกฎ · แอปรู้สิทธิ์ล่วงหน้าไม่ได้ ⇒ ผู้ดูแลเห็นแถวนี้ แล้วซ่อนเมื่อเซิร์ฟเวอร์ปฏิเสธ */}
                  {!rulesShut ? <SetRow testID="kanban.settings.rules" first={!!d.noTemplates && !!d.noViews} title={t("rulesTitle")} onPress={() => router.push({ pathname: "/kanban/rules/[boardId]", params: { ...params, name: d.name } })} /> : null}
                  <SetRow testID="kanban.settings.archive" first={(d.role !== "ADMIN" || !!d.noTemplates) && !!d.noViews && rulesShut} title={t("archiveBox")} onPress={() => router.push({ pathname: "/kanban/archive/[boardId]", params })} />
                </List>
                {/* เก็บบอร์ดเข้าคลัง: ขึ้นเมื่อเซิร์ฟเวอร์บอก viewerCan.archiveBoard เท่านั้น */}
                {d.can.archive ? (
                  <>
                    <View style={styles.push} />
                    <Pressable testID="kanban.settings.archive-board" onPress={() => setAsking(true)} accessibilityRole="button" style={[styles.bye, { backgroundColor: c.chip.bg }]}>
                      <Text style={[styles.byeT, { color: lateColors(c).fg }]}>{t("archiveBoard")}</Text>
                    </Pressable>
                  </>
                ) : null}
              </>
              );
            }}
          </SettingsScreen>
        );
      }}
    </SettingsGate>
  );
}

/** ชื่อ · ใครเห็นได้ · สาขา — แถวที่คนนี้แก้ไม่ได้ (หรือแอปยังแก้ไม่ได้) = แสดงค่าเฉย ๆ */
function AboutSheet({ ctl, d, sys, boardId, step, setStep }: { ctl: SettingsCtl; d: SetData; sys: string; boardId: string; step: Step | null; setStep: (s: Step | null) => void }) {
  const t = useKbT();
  const close = () => setStep(null);
  const main = () => setStep("main");
  const { can } = d;
  const at0 = { scope: { tenantId: ctl.tenantId, systemId: sys }, boardId };
  // สิทธิ์หายขณะแผ่นเปิด = กลับขั้นแรก
  const at: Step | null = (step === "rename" && !can.rename) || ((step === "sees" || (typeof step === "object" && step && "sees" in step)) && !can.sees) || ((step === "unit" || (typeof step === "object" && step && "unit" in step)) && !can.unit) ? "main" : step;
  const whole = t("wholeShop");
  const seesText = (x: Sees) => t(x === "PRIVATE" ? "seeMembers" : "seeAll");
  return (
    <KbSheet visible={at !== null} onClose={close} onBack={at === "main" ? close : main} testID="kanban.settings.sheet">
      {at === "main" ? (
        <>
          <H2>{t("nameAndSees")}</H2>
          <View>
            <SetRow testID="kanban.settings.name" flat first title={t("boardNameWord")} value={d.name} onPress={can.rename ? () => setStep("rename") : undefined} />
            {d.sees ? <SetRow testID="kanban.settings.sees" flat first={false} title={t("whoSees")} value={seesText(d.sees)} onPress={can.sees ? () => setStep("sees") : undefined} /> : null}
            {unitShown(d) ? <SetRow testID="kanban.settings.unit" flat first={false} title={t("unit")} value={d.unitName ?? whole} onPress={can.unit ? () => setStep("unit") : undefined} /> : null}
          </View>
        </>
      ) : at === "rename" ? (
        // op: boards.update
        <NameStep title={t("renameBoard")} initial={d.name} placeholder={t("boardPlaceholder")} max={120} onSave={(text) => ctl.store.rename(text)} onBack={main} onDone={main} onLate={ctl.fail} />
      ) : at === "sees" ? (
        <>
          <SubHead title={t("whoSees")} onBack={main} />
          {(["PRIVATE", "TENANT"] as const).map((x, i) => (
            <Choice key={x} testID={`kanban.settings.sees.${x}`} first={i === 0} on={d.sees === x} lead={null} title={seesText(x)} sub={t(x === "PRIVATE" ? "seeMembersSub" : "seeAllSub")} onPress={() => setStep(d.sees === x ? "main" : { sees: x })} />
          ))}
        </>
      ) : at === "unit" ? (
        <UnitPick d={d} onBack={main} onPick={(u) => setStep((u?.id ?? null) === d.unitId ? "main" : { unit: u })} />
      ) : at && "sees" in at ? (
        // op: boards.update { visibility }
        at.sees === "TENANT" ? (
          <AccessAsk {...at0} to={{ visibility: "TENANT" }} title={t("seesOpenAsk")} note={t("seesOpenNote")} yes={t("seesOpenYes")} onBack={() => setStep("sees")} onYes={() => (ctl.store.setSees("TENANT"), main())} />
        ) : (
          <AccessAsk {...at0} to={{ visibility: "PRIVATE" }} title={t("seesCloseAsk")} note={t(d.unitId ? "seesCloseUnit" : "seesCloseNote")} yes={t("seeMembers")} onBack={() => setStep("sees")} onYes={() => (ctl.store.setSees("PRIVATE"), main())} />
        )
      ) : at ? (
        // op: boards.update { unitId }
        <AccessAsk {...at0} to={{ unitId: at.unit?.id ?? null }} title={t("unitAsk")} note={at.unit ? t("unitNote", { unit: at.unit.name }) : t("unitNoneNote")} yes={t("changeYes")} onBack={() => setStep("unit")} onYes={() => (ctl.store.setUnit(at.unit), main())} />
      ) : null}
      {/* แถบของจอถูกแผ่นบัง */}
      {at === "main" ? <ErrorLine text={ctl.bar?.text ?? null} /> : null}
    </KbSheet>
  );
}

function UnitPick({ d, onBack, onPick }: { d: SetData; onBack: () => void; onPick: (u: Unit | null) => void }) {
  const t = useKbT();
  return (
    <>
      <SubHead title={t("unit")} onBack={onBack} />
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        <Choice testID="kanban.settings.unit.all" first on={!d.unitId} lead={null} title={t("wholeShop")} onPress={() => onPick(null)} />
        {(d.units ?? []).map((u) => (
          <Choice key={u.id} testID={`kanban.settings.unit.${u.id}`} first={false} on={d.unitId === u.id} lead={null} title={u.name} onPress={() => onPick(u)} />
        ))}
      </ScrollView>
    </>
  );
}

/** ถามก่อนเปลี่ยนว่าใครเห็นบอร์ด · จำนวนคนที่กระทบตามมาทีหลัง (op: boards.access.preview) ไม่ต้องรอก็กดได้ */
function AccessAsk({ scope, boardId, to, note, ...ask }: { scope: Scope; boardId: string; to: { visibility: Sees } | { unitId: string | null }; note: string; title: string; yes: string; onBack: () => void; onYes: () => void }) {
  const t = useKbT();
  const [found, setFound] = useState<AccessPreview | null>(null);
  useEffect(() => {
    let on = true;
    void accessPreview(scope, boardId, to).then((p) => (on ? setFound(p) : undefined));
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ถามครั้งเดียวต่อการเปิดคำถาม
  }, []);
  return <Ask {...ask} note={[note, ...accessWords(found).map((x) => t(x.key, { n: x.n }))].join("\n")} />;
}

const styles = StyleSheet.create({
  gap: { height: 14 },
  push: { flexGrow: 1, minHeight: 28 },
  bye: { minHeight: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", paddingHorizontal: 20, paddingVertical: 10 },
  byeT: { fontSize: 16, lineHeight: 23 },
  list: { flexGrow: 0, flexShrink: 1 },
});
