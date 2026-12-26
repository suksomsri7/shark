// แผงขวาของแท็บเล็ตที่เปิดได้ทั้งดีล · ลูกค้า · บริษัท (จอวันนี้ · จอดีล · จอลูกค้า · CONTRACT 4ก ข้อ 10: แตะแถว = แผงเลื่อนเข้าจากขวา ไม่เปิดเต็มจอ)
//   แตะดีลจากในแผงลูกค้า (หรือกลับกัน) = เปลี่ยนเนื้อในแผงเดิม · ปิด (x / ปุ่มย้อน) = ถอยใบก่อนหน้า · แตะม่าน = ปิดทั้งแผง
//   โทรศัพท์: เปิดเต็มจอผ่าน nav ตามเดิม · จอแคบลงขณะแผงเปิด (แบ่งจอ/พับเครื่อง) = เนื้อเดิมเต็มจอ
import { useCallback, useMemo, useState, type ReactNode } from "react";
import type { Say } from "./bus";
import { CompanyBody } from "./CompanyBody";
import { CompanySheets } from "./CompanySheets";
import { ContactBody } from "./ContactBody";
import { ContactSheets } from "./ContactSheets";
import { DealBody, DealFoot } from "./DealBody";
import { DealPanel, useDealPanel } from "./DealPanel";
import { DealSheets } from "./DealSheets";
import { LinesBody } from "./LinesBody";
import { MoveSheets } from "./MoveSheets";
import { TimelineBody } from "./TimelineBody";
import { useCompany } from "./useCompany";
import { useContact } from "./useContact";
import { useDeal } from "./useDeal";
import type { CrmNav } from "./useNav";

type Open = { kind: "deal" | "contact" | "company"; id: string; /** จอย่อยของใบนั้น (ไม่มี = ตัวใบเอง) */ view?: "lines" | "timeline" };

export function useSidePanels({ sys, tenantId, who, wide, nav }: { sys: string | null; tenantId: string; who: string; wide: boolean; nav: CrmNav }) {
  const panel = useDealPanel<Open>();
  const { item, show, close: slideOut } = panel;
  /** ใบก่อนหน้าในแผง */
  const [trail, setTrail] = useState<Open[]>([]);
  const close = useCallback(() => {
    setTrail([]);
    slideOut();
  }, [slideOut]);
  const idOf = (k: Open["kind"]) => (item?.kind === k ? item.id : null);
  const contact = useContact({ contactId: idOf("contact"), sys, tenantId, who, onGone: close });
  const company = useCompany({ companyId: idOf("company"), sys, tenantId, who, onGone: close });
  const deal = useDeal({ dealId: idOf("deal"), sys, tenantId, onGone: close });

  /** แตะแถวในรายการ */
  const open = (x: Pick<Open, "kind" | "id">) => {
    if (!wide) return nav[x.kind](x.id);
    setTrail([]);
    show(x);
  };
  // ลิงก์ในแผง = เปลี่ยนเนื้อในแผง
  const inside = useMemo<CrmNav>(() => {
    const to = (x: Open) => {
      if (item && item.kind === x.kind && item.id === x.id && item.view === x.view) return;
      if (item) setTrail((x) => (x[x.length - 1] === item ? x : [...x, item])); // แตะลิงก์รัวก่อนจอวาดใหม่ = ใบเดิมเข้าประวัติครั้งเดียว
      show(x);
    };
    const go = (kind: Open["kind"]) => (id: string) => to({ kind, id });
    return { ...nav, deal: go("deal"), contact: go("contact"), company: go("company"), lines: (id) => to({ kind: "deal", id, view: "lines" }), timeline: (x) => to({ ...x, view: "timeline" }) };
  }, [nav, item, show]);
  const back = () => {
    const last = trail[trail.length - 1];
    if (!last) return close();
    setTrail(trail.slice(0, -1));
    show(last);
  };

  let body: ReactNode = null;
  const at = (item?.kind === "deal" ? deal : contact).scope?.systemId ?? sys;
  if (item?.view === "timeline" && item.kind === "deal") body = <TimelineBody key={`t:${item.id}`} of={{ kind: "deal", id: item.id }} sys={at} tenantId={tenantId} wide={wide} moves={deal.data?.deal.history} owner={{ ready: !!deal.data, fail: deal.error, retry: deal.retry }} rev={deal.noted} bar={deal.bar} onCloseBar={deal.closeBar} foot={deal.data ? <DealFoot ctl={deal} data={deal.data} wide={wide} /> : undefined} onClose={back} />;
  else if (item?.view === "timeline" && item.kind === "contact") body = <TimelineBody key={`t:${item.id}`} of={{ kind: "contact", id: item.id }} seen={!!contact.data} sys={at} tenantId={tenantId} wide={wide} bar={contact.bar} onCloseBar={contact.closeBar} onClose={back} />;
  else if (item?.view === "lines") body = <LinesBody key={`l:${item.id}`} ctl={deal} wide={wide} onClose={back} />;
  else if (item?.kind === "contact") body = <ContactBody key={item.id} ctl={contact} wide={wide} nav={inside} onClose={back} />;
  else if (item?.kind === "company") body = <CompanyBody key={item.id} ctl={company} wide={wide} nav={inside} onClose={back} />;
  else if (item?.kind === "deal") body = <DealBody key={item.id} ctl={deal} wide={wide} nav={inside} onClose={back} />;

  const sheetOpen = !!contact.sheet || !!company.sheet || !!deal.ask || !!deal.sheet;
  return {
    open,
    /** แผงเปิดอยู่ (แท็บเล็ต) */
    isOpen: panel.open,
    /** ใบที่อยู่ในแผง (ยังอยู่ระหว่างเลื่อนออก) */
    item,
    /** ส่วนที่แผงบัง · ที่เผื่อท้ายบอร์ด (จอดีล) */
    cover: panel.cover,
    tail: panel.tail,
    /** ห้ามปัดย้อนกลับ */
    still: panel.open || (!!item && !wide) || sheetOpen,
    sheetOpen,
    /** จอแคบแต่แผงยังมีของ: แสดงเต็มจอแทนรายการ */
    full: wide ? null : body,
    /** วางเป็นตัวสุดท้ายในเนื้อของ AiryScreen */
    panel: wide && body ? <DealPanel ctl={{ ...panel, close }}>{body}</DealPanel> : null,
    /** วางนอก AiryScreen (ม่านคลุมเต็มจอ) */
    sheets: (
      <>
        <ContactSheets ctl={contact} nav={inside} />
        <CompanySheets ctl={company} />
        <DealSheets ctl={deal} />
        <MoveSheets ask={deal.ask} scope={deal.scope} onConfirm={deal.confirm} onClose={deal.closeAsk} />
      </>
    ),
    /** ข้อความข้ามจอ: แผงเปิดอยู่ = แถบในแผง (แถบของจอข้างหลังอยู่ใต้ม่าน) · คืน false = จอหลักแสดงเอง */
    hear: (s: Say): boolean => {
      if (s.leaving || !item || (wide && !panel.open)) return false;
      (item.kind === "deal" ? deal : item.kind === "contact" ? contact : company).say(s.text, s.bad);
      return true;
    },
  };
}
