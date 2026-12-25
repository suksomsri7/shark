// ที่เดียวที่ประกอบแผ่น "ลูกค้าใหม่" กับ "บริษัทใหม่" ของแท็บลูกค้า
import type { Scope } from "./api";
import { NewCompanySheet, QuickLeadSheet } from "./LeadSheets";

export function LeadSheets({ scope, adding, onClose, onSaved, onOpenContact, onOpenCompany }: { scope: Scope | null; adding: "lead" | "company" | null; onClose: () => void; onSaved: (name: string, kind: "lead" | "company") => void; onOpenContact: (id: string) => void; onOpenCompany: (id: string) => void }) {
  return (
    <>
      <QuickLeadSheet open={adding === "lead"} scope={scope} onClose={onClose} onSaved={(n) => onSaved(n, "lead")} onOpen={onOpenContact} />
      <NewCompanySheet open={adding === "company"} scope={scope} onClose={onClose} onSaved={(n) => onSaved(n, "company")} onOpen={onOpenCompany} />
    </>
  );
}
