// ตั้งค่าบอร์ด (K7a · แบบ BoardSettings.png) — เปิดจากเมนู ⋯ ของบอร์ด · แถวสั้น ๆ เข้าเรื่องทีละจอ (ไม่ใช่แท็บแบบหน้าเดิม)
//   แสดงเฉพาะแถวที่มีจอแล้ว: ชื่อและคนที่เห็นได้ (แผ่น) · สมาชิก (ผู้ดูแลบอร์ดเท่านั้น) · ป้าย · คลังเก็บ
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { kanbanApi, type Unit } from "@/src/features/kanban/api";
import { Ask, ErrorLine, NameStep } from "@/src/features/kanban/boardSheets";
import { Choice, H2, SheetWait, useSheetLoad } from "@/src/features/kanban/cardSheets";
import { List } from "@/src/features/kanban/HomeBody";
import type { Sees, SetData } from "@/src/features/kanban/settingsStore";
import { Note, SetRow, SettingsGate, SettingsScreen } from "@/src/features/kanban/settingsUi";
import { useKbT } from "@/src/features/kanban/strings";
import { KbSheet, SubHead } from "@/src/features/kanban/ui";
import type { SettingsCtl } from "@/src/features/kanban/useSettings";

type Step = "main" | "rename" | "sees" | "unit" | { sees: Sees } | { unit: Unit | null };

export default function KanbanSettingsScreen() {
  const t = useKbT();
  const router = useRouter();
  const [step, setStep] = useState<Step | null>(null);
  return (
    <SettingsGate>
      {(at) => {
        const params = { boardId: at.boardId, sys: at.sys };
        return (
          <SettingsScreen key={at.boardId} {...at} screen="settings" parts="all" title={t("boardSettings")} sheet={(ctl, d) => <AboutSheet ctl={ctl} d={d} sys={at.sys} step={step} setStep={setStep} />}>
            {(_, d) => (
              <>
                <List>
                  <SetRow testID="kanban.settings.about" first title={t("nameAndSees")} value={d.sees ? t(d.sees === "PRIVATE" ? "seeMembers" : "seeAll") : null} onPress={() => setStep("main")} />
                  {d.role === "ADMIN" ? <SetRow testID="kanban.settings.members" first={false} title={t("membersTitle")} value={d.members ? t("membersN", { n: d.members.length }) : null} onPress={() => router.push({ pathname: "/kanban/members/[boardId]", params })} /> : null}
                  <SetRow testID="kanban.settings.labels" first={false} title={t("labelsTitle")} value={d.labels ? String(d.labels.length) : null} onPress={() => router.push({ pathname: "/kanban/labels/[boardId]", params })} />
                </List>
                <View style={styles.gap} />
                <List>
                  <SetRow testID="kanban.settings.archive" first title={t("archiveBox")} onPress={() => router.push({ pathname: "/kanban/archive/[boardId]", params })} />
                </List>
              </>
            )}
          </SettingsScreen>
        );
      }}
    </SettingsGate>
  );
}

/** ชื่อ · ใครเห็นได้ · สาขา — แถวที่คนนี้แก้ไม่ได้ (หรือแอปยังแก้ไม่ได้) = แสดงค่าเฉย ๆ */
function AboutSheet({ ctl, d, sys, step, setStep }: { ctl: SettingsCtl; d: SetData; sys: string; step: Step | null; setStep: (s: Step | null) => void }) {
  const t = useKbT();
  const close = () => setStep(null);
  const main = () => setStep("main");
  const { can } = d;
  // สิทธิ์หายขณะแผ่นเปิด = กลับขั้นแรก
  const at: Step | null = (step === "rename" && !can.rename) || ((step === "sees" || (typeof step === "object" && step && "sees" in step)) && !can.sees) || ((step === "unit" || (typeof step === "object" && step && "unit" in step)) && !can.unit) ? "main" : step;
  const whole = t("wholeShop");
  const seesText = (x: Sees) => t(x === "PRIVATE" ? "seeMembers" : "seeAll");
  return (
    <KbSheet visible={at !== null} onClose={close} onBack={at === "main" ? close : main} testID="kanban.settings.sheet">
      {at === "main" ? (
        <>
          <H2>{t("nameAndSees")}</H2>
          <View style={styles.flat}>
            <SetRow testID="kanban.settings.name" first title={t("boardNameWord")} value={d.name} onPress={can.rename ? () => setStep("rename") : undefined} />
            {d.sees ? <SetRow testID="kanban.settings.sees" first={false} title={t("whoSees")} value={seesText(d.sees)} onPress={can.sees ? () => setStep("sees") : undefined} /> : null}
            {/* มีสาขาแต่เซิร์ฟเวอร์ไม่บอกชื่อ = ไม่แสดง */}
            {d.unitId && !d.unitName ? null : <SetRow testID="kanban.settings.unit" first={false} title={t("unit")} value={d.unitName ?? whole} onPress={can.unit ? () => setStep("unit") : undefined} />}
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
        <UnitPick d={d} scope={{ tenantId: ctl.tenantId, systemId: sys }} onBack={main} onPick={(u) => setStep((u?.id ?? null) === d.unitId ? "main" : { unit: u })} />
      ) : at && "sees" in at ? (
        // op: boards.update { visibility }
        at.sees === "TENANT" ? (
          <Ask title={t("seesOpenAsk")} note={t("seesOpenNote")} yes={t("seesOpenYes")} onBack={() => setStep("sees")} onYes={() => (ctl.store.setSees("TENANT"), main())} />
        ) : (
          <Ask title={t("seesCloseAsk")} note={t(d.unitId ? "seesCloseUnit" : "seesCloseNote")} yes={t("seeMembers")} onBack={() => setStep("sees")} onYes={() => (ctl.store.setSees("PRIVATE"), main())} />
        )
      ) : at ? (
        // op: boards.update { unitId }
        <Ask title={t("unitAsk")} note={at.unit ? t("unitNote", { unit: at.unit.name }) : t("unitNoneNote")} yes={t("changeYes")} onBack={() => setStep("unit")} onYes={() => (ctl.store.setUnit(at.unit), main())} />
      ) : null}
      {/* แถบของจอถูกแผ่นบัง */}
      {at === "main" ? <ErrorLine text={ctl.bar?.text ?? null} /> : null}
    </KbSheet>
  );
}

/** op: units.list */
function UnitPick({ d, scope, onBack, onPick }: { d: SetData; scope: { tenantId: string; systemId: string }; onBack: () => void; onPick: (u: Unit | null) => void }) {
  const t = useKbT();
  const [units, setUnits] = useState<Unit[]>([]);
  const { state, again } = useSheetLoad(async () => setUnits(await kanbanApi.units(scope)));
  return (
    <>
      <SubHead title={t("unit")} onBack={onBack} />
      {state !== "ok" ? (
        <SheetWait id="settings.unit" state={state} again={again} />
      ) : (
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          <Choice testID="kanban.settings.unit.all" first on={!d.unitId} lead={null} title={t("wholeShop")} onPress={() => onPick(null)} />
          {units.map((u) => (
            <Choice key={u.id} testID={`kanban.settings.unit.${u.id}`} first={false} on={d.unitId === u.id} lead={null} title={u.name} onPress={() => onPick(u)} />
          ))}
          {!units.length ? <Note>{t("noUnits")}</Note> : null}
        </ScrollView>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  gap: { height: 14 },
  flat: { marginHorizontal: -16 },
  list: { flexGrow: 0, flexShrink: 1 },
});
