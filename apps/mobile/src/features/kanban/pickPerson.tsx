// แผ่นเลือกคนหนึ่งคนเพื่อกรอง — ใช้สามจอ: ค้นหา · ภาพรวมทุกบอร์ด · รายการของบอร์ด
//   คนที่มอบงานได้ (op: boards.assignees.list ของบอร์ดแรก = ทุกคนในร้าน · เซิร์ฟเวอร์รุ่นก่อน = คนในบอร์ดนั้น)
import { useState } from "react";
import { ScrollView } from "react-native";
import { kanbanApi } from "./api";
import { Avatar } from "./CardBody";
import { Choice, H2, merge, SheetWait, useSheetLoad, type Picked } from "./cardSheets";
import type { Person } from "./cardStore";
import { useKbT } from "./strings";
import { SubHead } from "./ui";

export type WhoValue = "me" | Person | null;
/** `mine` = มีแถว "ของฉัน" (จอค้นหามีเป็นชิปแล้ว) */
export function PersonFilter({ screen = "search", board, tenantId, getSystems, me, value, mine, none, onBack, onPick }: { screen?: string; /** null = ทุกบอร์ด */ board: { id: string } | null; tenantId: string; getSystems: () => Promise<{ id: string }[]>; me: Person | null; value: WhoValue; mine?: () => void; /** แถว "ยังไม่มีคนรับ" */ none?: { on: boolean; press: () => void }; /** เป็นขั้นย่อยของแผ่น = มีปุ่มถอย */ onBack?: () => void; onPick: (p: Person | null) => void }) {
  const t = useKbT();
  const [list, setList] = useState<Picked[]>([]);
  const { state, again } = useSheetLoad(async () => {
    let all: Picked[] = [];
    for (const s of await getSystems()) {
      const scope = { tenantId, systemId: s.id };
      const first = board ?? (await kanbanApi.boards(scope))[0];
      if (first) all = merge(all, await kanbanApi.assignable(scope, first.id));
    }
    setList(all.filter((p) => p.userId !== me?.userId)); // ตัวเอง = "ของฉัน"
  });
  return (
    <>
      {onBack ? <SubHead title={t("people")} onBack={onBack} /> : <H2>{t("pickPerson")}</H2>}
      {state !== "ok" ? (
        <SheetWait id={`${screen}-person`} state={state} again={again} />
      ) : (
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} showsVerticalScrollIndicator={false}>
          <Choice testID={`kanban.${screen}.person.any`} first on={(!value && !none?.on) || (value === "me" && !mine)} lead={null} title={t("anyPerson")} onPress={() => onPick(null)} />
          {mine ? <Choice testID={`kanban.${screen}.person.me`} first={false} on={value === "me"} lead={null} title={t("mine")} onPress={mine} /> : null}
          {none ? <Choice testID={`kanban.${screen}.person.none`} first={false} on={none.on} lead={null} title={t("noOwner")} onPress={none.press} /> : null}
          {list.map((p) => (
            <Choice key={p.userId} testID={`kanban.${screen}.person.${p.userId}`} first={false} on={value !== "me" && value?.userId === p.userId} lead={<Avatar name={p.name} />} title={p.name} onPress={() => onPick({ userId: p.userId, name: p.name })} />
          ))}
        </ScrollView>
      )}
    </>
  );
}
