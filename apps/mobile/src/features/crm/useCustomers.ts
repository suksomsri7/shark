// ต่อรายการลูกค้า (คน/บริษัท) เข้ากับ React — ตรรกะอยู่ใน pagedSearch.ts (ค้น/หน้าถัดไป) + customers.ts (ของฉัน/ทั้งทีม) · โหลดเฉพาะแท็บที่เปิดอยู่
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { crmApi, crmErrorText, type Home } from "./api";
import { onChanged, onRow } from "./bus";
import { CustomerView, onlyPick, type Meta } from "./customers";
import { listView, PagedSearch, type PagedState } from "./pagedSearch";
import { memo } from "./remember";
import { useFront } from "./useFront";
import type { Firm, Person } from "./wire";

export type Kind = "people" | "firms";
/** กลับเข้าจอเร็วกว่านี้ = ใช้รายการเดิม (แถวที่แก้ถูกเปลี่ยนให้แล้ว) */
const FRESH_MS = 60_000;

export function useCustomers(home: Home | null, tenantId: string, who: string) {
  const [kind, setKindState] = useState<Kind>("people");
  const [team, setTeam] = useState(false);
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<PagedState<Person, Meta> | null>(null);
  const [firms, setFirms] = useState<PagedState<Firm, Meta> | null>(null);
  const live = useRef({ kind: "people" as Kind, q: "" });
  const front = useFront();
  const scope = home?.scope ?? null;
  const me = home?.me ?? null;

  const at = useMemo(() => {
    if (!scope) return null;
    const view = new CustomerView(me, memo(who, scope.systemId, "customers.whose"));
    const onTeam = () => setTeam(true);
    const shown = (m: Meta) => {
      view.shown(m);
      setTeam(view.team);
    };
    return {
      view,
      tab: memo<Kind>(who, scope.systemId, "customers.kind"),
      people: new PagedSearch<Person, Meta>({ fetch: (a, signal) => view.read("people", a, (x, s) => crmApi.people(scope, x, s), signal, onTeam), onState: setPeople, onShown: shown }),
      firms: new PagedSearch<Firm, Meta>({ fetch: (a, signal) => view.read("firms", a, (x, s) => crmApi.firms(scope, x, s), signal, onTeam), onState: setFirms, onShown: shown }),
    };
  }, [scope, me, who]);

  useEffect(() => {
    if (!at) return;
    const k = at.tab.get() ?? "people";
    live.current = { kind: k, q: "" };
    setKindState(k);
    setTeam(at.view.team);
    setQ("");
    void at[k].reload();
    return () => {
      at.people.dispose();
      at.firms.dispose();
    };
  }, [at]);

  useFocusEffect(
    useCallback(() => {
      const s = at?.[live.current.kind];
      if (s?.loadedAt && Date.now() - s.loadedAt > FRESH_MS) void s.refresh();
    }, [at]),
  );
  useEffect(() => {
    if (!at) return;
    // แก้หนึ่งคน = เปลี่ยนแถวเดียว · เพิ่มคนใหม่ = โหลดซ้ำโดยคงจำนวนแถว
    const offs = [
      onRow(tenantId, (n) => {
        const s = at[n.kind];
        const had = s.state.items.length;
        if (n.kind === "people") at.people.setRow(n.id, n.row && at.view.keeps(n.row as Person) ? (n.row as Person) : null);
        else at.firms.setRow(n.id, n.row && at.view.keeps(n.row as Firm) ? (n.row as Firm) : null);
        if (had && !s.state.items.length) void s.reload(); // แถวสุดท้ายหายไป: ห้ามสรุปเองว่า "ยังไม่มีลูกค้า"
      }),
      onChanged("people", tenantId, () => {
        const s = at[live.current.kind];
        if (front.current) void s.refresh();
        else s.loadedAt = 1; // โหลดตอนกลับมา
      }),
    ];
    return () => offs.forEach((f) => f());
  }, [at, tenantId, front]);

  const active: PagedState<Person, Meta> | PagedState<Firm, Meta> | null = kind === "people" ? people : firms;
  const ask = useCallback(
    (p: Parameters<CustomerView["pick"]>[0]) => {
      if (at?.view.pick(p)) void at[live.current.kind].reload();
    },
    [at],
  );
  return {
    kind,
    setKind: useCallback(
      (k: Kind) => {
        live.current.kind = k;
        setKindState(k);
        if (!at) return;
        at.tab.set(k);
        const s = at[k];
        if (s.state.q !== live.current.q) s.setQuery(live.current.q);
        else if (s.state.at === null || !at.view.matches(s.state.meta)) void s.reload();
      },
      [at],
    ),
    /** ป้ายตัวกรอง = ของแถวที่แสดงอยู่ */
    mode: active?.meta?.whose ?? at?.view.whose ?? "mine",
    archived: active?.meta?.archived ?? false,
    only: !!active?.meta?.only,
    /** เซิร์ฟเวอร์รับตัวกรอง "เฉพาะที่เก็บเข้าคลัง" และดูชื่อคล้ายก่อนเพิ่มบริษัท */
    modern: !!at?.view.modern,
    canTeam: team && me !== null,
    /** ไม่มี "ของฉัน" (ไม่อยู่ในรายชื่อผู้ดูแล) */
    noMine: !!home && me === null,
    pickMode: useCallback((w: "mine" | "team") => ask({ whose: w }), [ask]),
    setArchived: useCallback((on: boolean) => ask({ archived: on }), [ask]),
    setOnly: useCallback((on: boolean) => ask(onlyPick(on)), [ask]),
    q,
    setQ: useCallback(
      (x: string) => {
        setQ(x);
        live.current.q = x.trim();
        at?.[live.current.kind].setQuery(x);
      },
      [at],
    ),
    rows: (active?.items ?? []) as (Person | Firm)[],
    view: listView(active),
    loadingMore: !!active?.loadingMore,
    /** กำลังเปลี่ยนตัวกรองโดยแถวเดิมยังอยู่ */
    switching: !!active?.loading && !!at && !at.view.matches(active.meta) && active.meta !== null,
    failed: active?.failed ?? null,
    error: active?.error ? crmErrorText(active.error) : null,
    offline: !!active?.error && !(typeof (active.error as { status?: unknown }).status === "number"),
    retry: useCallback(() => void at?.[live.current.kind].retry(), [at]),
    more: useCallback(() => void at?.[live.current.kind].more(), [at]),
    refresh: useCallback(async () => void (await at?.[live.current.kind].refresh()), [at]),
  };
}
