// แผ่นความยินยอมทั้งแผ่นเป็นข้อมูล: ป้าย → ปุ่มที่ไฮไลต์ → ค่าที่ส่งเมื่อกด — ล้วน ไม่แตะ React
//   🔴 แผ่นจริง (ContactSheets Consent) และข้อสอบเรียกตัวเดียวกันนี้ · แผ่นแค่วาด `on` `disabled` และเรียก `press` ห้ามคำนวณเอง
import { getLang } from "@/src/i18n";
import { crmApi, forgetKeys, type Scope, type Why } from "./api";
import { channelState, choicesOf, consentCommand, mainRows, valueOf, type Choice, type ChannelState, type ConsentRow, type MainRow, type MainState } from "./consent";
import type { ConsentDesk, DeskView, Press } from "./consentDesk";
import { slotOf, type Target } from "./entityAct";
import type { After } from "./entityStore";
import { settleClash } from "./expected";
import { crmTranslate } from "./strings";
import type { ContactFetch, ContactFull } from "./wire";

export type SheetButton = { key: Choice["key"]; label: Choice["label"]; on: boolean; disabled: boolean; press(): void };
export type SheetRow = {
  row: ConsentRow;
  /** ป้ายของแถวบน (คำแปล) · null = ช่องทาง ใช้ `name` จากเซิร์ฟเวอร์ */
  label: MainRow["label"] | null;
  name: string;
  state: MainState | ChannelState;
  /** แถวนี้กำลังบันทึก */
  saving: boolean;
  buttons: SheetButton[];
};
type Ask = {
  p: Pick<ContactFull, "optOut" | "trackingOptOut" | "channels" | "marketing">;
  at: DeskView | null;
  desk: Pick<ConsentDesk, "press">;
  /** โหลดค่าล่าสุดหลังเปิดแผ่นแล้ว — ก่อนหน้านั้นกดไม่ได้ (ค่าบนจออาจเก่า) */
  known: boolean;
  /** จอที่เป็นคนส่ง */
  from: unknown;
  send(row: ConsentRow, yes: boolean): Promise<Why | null>;
  done: Press["done"];
};
export function consentRows(o: Ask): SheetRow[] {
  const busy = o.at?.busy ?? null;
  const make = (row: ConsentRow, x: Pick<SheetRow, "label" | "name" | "state">): SheetRow => {
    const shown = valueOf(o.p, row);
    const again = !!o.at?.unsure.some((u) => u.row === row); // ไม่รู้ผล: ค่าที่เห็นอาจยังไม่จริง ⇒ กดตัวที่เลือกอยู่ก็ส่งได้
    return {
      row,
      ...x,
      saving: busy === row,
      buttons: choicesOf(row).map(({ key, label, yes }) => ({
        key,
        label,
        on: shown === yes,
        disabled: !o.known || !!busy || (shown === yes && !again),
        press: () => {
          if (o.known) o.desk.press({ row, yes, shown, from: o.from, send: () => o.send(row, yes), done: o.done });
        },
      })),
    };
  };
  return [
    ...mainRows(o.p).map((x) => make(x.row, { label: x.label, name: "", state: x.state })),
    ...o.p.channels.map((x) => make(`ch:${x.channel}`, { label: null, name: x.label, state: channelState(x.granted) })),
  ];
}

/** ตัวส่งคำสั่งของจอลูกค้า (useEntity `act`) */
export type ConsentAct = (name: string, body: unknown, go: (scope: Scope, key: string) => Promise<unknown>, after: After<ContactFetch, unknown>) => Promise<Why | null>;
/** ส่งค่าที่กดหนึ่งแถว · ลูกค้าผูกสมาชิก: ปิดรับข่าวสาร = ระบบสมาชิกถอนทุกช่องทางด้วย ⇒ ถามค่าจริงใหม่
 *  `.seeing(now)` = รู้ว่าลูกค้าบนจอเป็นอย่างไร ณ ตอนส่ง ⇒ รายช่องทางส่ง `expected` กันเขียนทับ (ค่าที่กดต่อคิวไว้ใช้ค่าหลังคำสั่งก่อนหน้า) */
export function consentSender(act: ConsentAct, contactId: string, linked: boolean) {
  const make =
    (now?: () => ContactFull | null | undefined) =>
    async (row: ConsentRow, yes: boolean): Promise<Why | null> => {
      const seen = now?.();
      const x = consentCommand(row, yes, seen);
      let sc: Scope | null = null;
      const why = await act(x.name, x.body, (s, k) => ((sc = s), x.go(s, contactId, k)), { load: (linked && row !== "tracking") || (row === "marketing" && seen?.marketing !== undefined) ? "self" : "none", patch: x.patch });
      return settleClash(why, {
        read: async () => (sc ? (await crmApi.contact(sc, contactId, null)).contact : undefined),
        same: (p) => valueOf(p, row) === yes,
        changed: () => crmTranslate(getLang(), "consentChanged", { label: seen?.channels.find((c) => `ch:${c.channel}` === row)?.label ?? "" }),
      });
    };
  return Object.assign(make(), { seeing: make });
}
/** ได้ค่าจริงจากเซิร์ฟเวอร์: จบเรื่องที่ค้าง · กดครั้งต่อไปของแถวที่เคยไม่รู้ผล = คำสั่งใหม่ ไม่ใช่คำตอบเก่า */
export function learnConsent(desk: ConsentDesk, at: Target, p: Ask["p"]): void {
  for (const row of desk.loaded(p)) forgetKeys(slotOf(at, consentCommand(row, true).name));
}
