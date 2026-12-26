// แผ่น "แก้ไข" ของลูกค้า/บริษัท ต่อเข้ากับ React — กติกาทั้งหมดอยู่ใน editForm.ts
import { useEffect, useState } from "react";
import { editBody, editDoubtOf, keepEdit, knownEdit, openEdit, sendEdit, sentEdit, typeEdit, type EditKept } from "./editForm";
import { slotOf, type Target } from "./entityAct";
import type { EntityStore } from "./entityStore";
import type { Why } from "./api";
import { useCrmT } from "./strings";
import { useFresh } from "./useFresh";
import { useKept, useSend } from "./useSend";

export function useEditForm<V extends Record<string, string>>(o: {
  at: Target;
  draftKey: string;
  title: string;
  store: Pick<EntityStore<unknown>, "fresh"> | null;
  /** ค่าของเซิร์ฟเวอร์ที่จอถืออยู่ */
  now: V;
  hidden: readonly ((keyof V & string) | false)[];
  /** ช่องที่ห้ามว่าง */
  name: keyof V & string;
  labels: Record<keyof V & string, string>;
  /** เติมเนื้อก่อนส่ง */
  also?(body: Record<string, string | null>, v: V): void;
  send(body: Record<string, unknown>): Promise<Why | null>;
  close(): void;
}) {
  const t = useCrmT();
  const kept = useKept<EditKept<V>>(o.draftKey);
  const doubt = editDoubtOf(slotOf(o.at, "edit"));
  const [form, setForm] = useState(() => openEdit(o.now, { doubt, hidden: o.hidden, kept: kept?.values }));
  const [ask] = useState(!form.ready); // ไม่มีอะไรค้าง = เปิดแก้ได้ทันที ไม่ถามเซิร์ฟเวอร์เพิ่ม
  useEffect(() => doubt.sheet(kept?.values.doubt), [doubt, kept]);
  const fresh = useFresh(ask ? o.store : null);
  const [bad, setBad] = useState<string | null>(null);
  const s = useSend<EditKept<V>>({ who: o.at.who, what: t("editInfo"), title: o.title, okText: t("saved"), draftKey: o.draftKey, why: kept?.why });
  const { setError } = s;
  useEffect(() => {
    if (form.ready || fresh.state !== "ok") return;
    const next = knownEdit(o.now, { doubt, hidden: o.hidden, kept: kept?.values });
    setForm(next);
    if (next.clash.length) setError(t("editClash", { label: next.clash.map((k) => o.labels[k]).join(" · ") }));
    else if (kept?.unsure) setError(Object.keys(editBody(next, { doubt, name: o.name, hidden: o.hidden })).length ? t("editNotYet") : null); // ข้อความ "ยังไม่รู้ผล" ของครั้งก่อนหมดความหมายแล้ว
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ทำครั้งเดียวเมื่อค่าจริงมาถึง (`now` ของรอบวาดนี้คือค่าที่เพิ่งโหลด)
  }, [fresh.state, form.ready]);
  return {
    v: form.v,
    ready: form.ready,
    fresh,
    busy: s.busy,
    error: bad ?? s.error,
    type: (k: keyof V & string, x: string) => {
      setForm((f) => typeEdit(f, k, x));
      setBad(null);
    },
    save: () => {
      if (!form.ready) return;
      if (!form.v[o.name]!.trim()) return setBad(t("needName2"));
      const body = editBody(form, { doubt, name: o.name, hidden: o.hidden });
      if (!Object.keys(body).length) return o.close();
      o.also?.(body, form.v);
      const mine = sentEdit(form, body);
      setForm((f) => ({ ...f, sent: mine.sent }));
      void s.run(() => sendEdit(doubt, body, () => o.send(body)), o.close, () => keepEdit(mine, doubt));
    },
  };
}
