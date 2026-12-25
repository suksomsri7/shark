// ต่อรายการลูกค้า (คน/บริษัท) เข้ากับ React: ค้นหน่วง · หน้าถัดไป · ของฉัน/ทั้งทีม — โหลดเฉพาะแท็บที่เปิดอยู่ (อีกแท็บรอจนสลับมา)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { crmApi, crmErrorText, type Home } from "./api";
import { onChanged } from "./bus";
import { afterProbe, ownerFor, shouldProbe, type Mode } from "./customers";
import { PagedSearch, type PagedState } from "./pagedSearch";
import type { Firm, Person } from "./wire";

export type Kind = "people" | "firms";
export function useCustomers(home: Home | null, tenantId: string) {
  const [kind, setKindState] = useState<Kind>("people");
  const [mode, setMode] = useState<Mode>("mine");
  const [canTeam, setCanTeam] = useState(false);
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<PagedState<Person> | null>(null);
  const [firms, setFirms] = useState<PagedState<Firm> | null>(null);
  const live = useRef({ kind: "people" as Kind, q: "", mode: "mine" as Mode, chosen: false, probed: { people: false, firms: false }, stale: { people: false, firms: true }, me: null as string | null });
  const scope = home?.scope ?? null;
  live.current.me = home?.me ?? null;

  const stores = useMemo(() => {
    if (!scope) return null;
    const owner = () => ownerFor(live.current.mode, live.current.me);
    return {
      people: new PagedSearch<Person>({ fetch: (a, signal) => crmApi.people(scope, { ...a, owner: owner() }, signal), onState: setPeople }),
      firms: new PagedSearch<Firm>({ fetch: (a, signal) => crmApi.firms(scope, { ...a, owner: owner() }, signal), onState: setFirms }),
    };
  }, [scope]);

  /** โหลดหน้าแรกของแท็บที่เปิดอยู่ใหม่ · อีกแท็บรอจนสลับมา */
  const refreshActive = useCallback(() => {
    if (!stores) return;
    const l = live.current;
    l.stale = { people: l.kind !== "people", firms: l.kind !== "firms" };
    void stores[l.kind].reload();
  }, [stores]);

  useEffect(() => {
    if (!stores) return;
    live.current = { ...live.current, kind: "people", q: "", mode: "mine", chosen: false, probed: { people: false, firms: false }, stale: { people: false, firms: true } };
    setKindState("people");
    setMode("mine");
    setCanTeam(false);
    setQ("");
    void stores.people.reload();
    return () => {
      stores.people.dispose();
      stores.firms.dispose();
    };
  }, [stores]);

  // กลับเข้าจอ/ลูกค้าถูกแก้ที่จออื่น = โหลดหน้าแรกใหม่ (ผลเดิมค้างจนผลใหม่มา)
  useFocusEffect(
    useCallback(() => {
      if (stores?.[live.current.kind].state.loaded) refreshActive();
    }, [stores, refreshActive]),
  );
  useEffect(() => (stores ? onChanged("contact", tenantId, refreshActive) : undefined), [stores, tenantId, refreshActive]);

  // ถามทั้งทีมหนึ่งครั้งหลังหน้าแรกของ "ของฉัน" มาแล้ว (op contacts.list / companies.list ไม่ส่ง owner)
  const probe = useCallback(
    async (which: Kind, st: PagedState<Person> | PagedState<Firm>) => {
      if (!scope || !stores) return;
      const l = live.current;
      if (!shouldProbe({ me: l.me, mode: l.mode, chosen: l.chosen, q: st.q, loaded: st.loaded, count: st.items.length, probed: l.probed[which] })) return;
      l.probed[which] = true;
      try {
        const all = which === "people" ? (await crmApi.people(scope, {})).items : (await crmApi.firms(scope, {})).items;
        const r = afterProbe({ chosen: l.chosen, count: st.items.length, me: l.me }, all);
        if (r.canTeam) setCanTeam(true);
        if (r.switchToTeam) {
          l.mode = "team";
          setMode("team");
          refreshActive();
        }
      } catch {
        l.probed[which] = false; // ตัวเลือก "ทั้งทีม" แค่ยังไม่ขึ้น · ถามใหม่ครั้งหน้า
      }
    },
    [scope, stores, refreshActive],
  );
  useEffect(() => {
    if (people) void probe("people", people);
  }, [people, probe]);
  useEffect(() => {
    if (firms) void probe("firms", firms);
  }, [firms, probe]);

  const active = kind === "people" ? people : firms;
  return {
    kind,
    setKind: useCallback(
      (k: Kind) => {
        const l = live.current;
        l.kind = k;
        setKindState(k);
        const s = stores?.[k];
        if (!s) return;
        if (s.state.q !== l.q) s.setQuery(l.q);
        else if (l.stale[k] || !s.state.loaded) {
          l.stale[k] = false;
          void s.reload();
        }
      },
      [stores],
    ),
    mode,
    canTeam,
    pickMode: useCallback(
      (w: Mode) => {
        const l = live.current;
        l.chosen = true;
        if (w === l.mode) return;
        l.mode = w;
        setMode(w);
        refreshActive();
      },
      [refreshActive],
    ),
    q,
    setQ: useCallback(
      (x: string) => {
        setQ(x);
        live.current.q = x.trim();
        live.current.stale = { people: live.current.kind !== "people", firms: live.current.kind !== "firms" };
        stores?.[live.current.kind].setQuery(x);
      },
      [stores],
    ),
    people,
    firms,
    error: active?.error ? crmErrorText(active.error) : null,
    retry: useCallback(() => void stores?.[live.current.kind].reload(), [stores]),
    more: useCallback(() => void stores?.[live.current.kind].more(), [stores]),
    refresh: useCallback(async () => void (await stores?.[live.current.kind].reload()), [stores]),
  };
}
