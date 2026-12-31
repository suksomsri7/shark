// ที่เดียวที่ประกอบแผ่น "ลูกค้าใหม่" กับ "บริษัทใหม่" ของแท็บลูกค้า
import type { Scope } from "./api";
import { NewCompanySheet, QuickLeadSheet } from "./LeadSheets";

export function LeadSheets({ scope, who, adding, look, onClose, onOpenContact, onOpenCompany }: { scope: Scope | null; who: string; adding: "lead" | "company" | null; /** เซิร์ฟเวอร์ดูชื่อบริษัทที่คล้ายก่อนเพิ่มได้ */ look: boolean; onClose: () => void; onOpenContact: (id: string) => void; onOpenCompany: (id: string) => void }) {
  return (
    <>
      <QuickLeadSheet open={adding === "lead"} scope={scope} who={who} onClose={onClose} onOpen={onOpenContact} />
      <NewCompanySheet open={adding === "company"} scope={scope} who={who} look={look} onClose={onClose} onOpen={onOpenCompany} />
    </>
  );
}
