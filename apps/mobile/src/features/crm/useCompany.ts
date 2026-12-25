// บริษัทรายตัว: โหลด + เมนู ⋯ (แก้ไข · เปลี่ยนผู้ดูแล · เก็บเข้าคลัง/กู้คืน) + จดโน้ต
import { useCallback, useEffect, useState } from "react";
import { crmApi } from "./api";
import { emitRow } from "./bus";
import { useEntity } from "./useEntity";
import { firmRow, type CompanyFull, type Owner } from "./wire";

export type CompanySheetKind = "menu" | "edit" | "owner" | "archive" | "note";
export type CompanyCtl = ReturnType<typeof useCompany>;

export function useCompany(o: { companyId: string | null; sys: string | null; tenantId: string; who: string; onGone: () => void }) {
  const id = o.companyId;
  const e = useEntity<CompanyFull>({ id, sys: o.sys, tenantId: o.tenantId, who: o.who, open: (s, cid) => crmApi.company(s, cid), titleOf: (d) => d.name, kind: "firms", rowOf: firmRow, goneText: "companyGone", onGone: o.onGone });
  const [sheet, setSheet] = useState<CompanySheetKind | null>(null);
  const [owners, setOwners] = useState<Owner[] | "error" | null>(null);
  useEffect(() => {
    setSheet(null);
    setOwners(null);
  }, [id]);
  const { scope, act, store } = e;
  useEffect(() => {
    if (sheet !== "owner" || !scope || (owners && owners !== "error")) return;
    let on = true;
    crmApi.owners(scope).then(
      (x) => on && setOwners(x),
      () => on && setOwners("error"),
    );
    return () => {
      on = false;
    };
  }, [sheet, scope, owners]);
  const cid = id ?? "";
  return {
    ...e,
    sheet,
    setSheet,
    owners,
    retryOwners: useCallback(() => setOwners(null), []),
    close: useCallback(() => setSheet(null), []),
    edit: useCallback((body: Record<string, unknown>) => act("edit", body, (s, k) => crmApi.updateCompany(s, cid, body, k), { load: "self", people: true }), [act, cid]),
    /** โอนแล้วตัวเองมองไม่เห็น (visible:false) = ปิดแผง + บอก + โหลดรายการใหม่ — ไม่ต้องรอโหลดซ้ำเจอ 404 */
    setOwner: useCallback(
      async (userId: string) => {
        let hidden = false;
        const why = await act("owner", userId, (s, k) => crmApi.setCompanyOwner(s, cid, userId, k), {
          load: (r) => {
            hidden = r?.visible === false;
            return hidden ? "none" : "all"; // มองไม่เห็นแล้ว = ไม่ถามซ้ำให้ได้ 404
          },
        });
        if (!why && hidden) {
          emitRow(o.tenantId, { kind: "firms", id: cid, row: null });
          store?.gone(); // แผงเปลี่ยนไปเป็นบริษัทอื่นแล้ว = ไม่ปิดอะไร (ดู entityStore)
        }
        return why;
      },
      [act, cid, store, o.tenantId],
    ),
    archive: useCallback((reason: string) => act("archive", reason, (s, k) => crmApi.archiveCompany(s, cid, reason, k), { load: "none", patch: (d) => ({ ...d, archived: true }) }), [act, cid]),
    restore: useCallback((reason: string) => act("restore", reason, (s, k) => crmApi.restoreCompany(s, cid, reason, k), { load: "none", patch: (d) => ({ ...d, archived: false }) }), [act, cid]),
    note: useCallback((text: string) => act("note", text, (s, k) => crmApi.noteOn(s, { companyId: cid }, text, k)), [act, cid]),
  };
}
