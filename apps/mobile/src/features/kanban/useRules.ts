// ต่อ RulesStore / RunsStore เข้ากับ React (K7b · กฎอัตโนมัติ) — จอละหนึ่งบอร์ด · โหลดเมื่อจอได้โฟกัส
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { kbErrorText, kbLoadFail, newKey, rulesApi, runsApi, type KbLoadFail } from "./api";
import { emitChanged, emitLate } from "./bus";
import { blockOf, shutBy, type Block } from "./gate";
import { RulesStore, RunsStore, type Rule, type RulesNotice, type RunsState } from "./rulesStore";
import { useKbT, type KbT } from "./strings";
import { useBarTimer, type Bar } from "./useBoard";

const textOf = (n: RulesNotice, t: KbT): string => (n.kind === "denied" ? t("cannotRules") : n.kind === "gone" ? t("ruleGone") : [n.rule ? t("ruleToggleFail", { name: n.rule }) : "", kbErrorText(n.error)].filter(Boolean).join(" · "));

export type RulesCtl = ReturnType<typeof useRules>;
/** `onBlock` = ถูกปฏิเสธ/ไม่มีคำสั่ง (ผู้เรียกวาดทางเข้าใหม่) */
export function useRules({ boardId, boardName, sys, tenantId, onBlock }: { boardId: string; boardName: string; sys: string; tenantId: string; onBlock: () => void }) {
  const t = useKbT();
  const router = useRouter();
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const [data, setData] = useState<Rule[] | null>(null);
  const [error, setError] = useState<KbLoadFail | null>(null);
  const [blocked, setBlocked] = useState<Block | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [bar, setBar] = useState<Bar | null>(null);
  const alive = useRef(true);
  const ref = useRef({ t, onBlock, boardName });
  ref.current = { t, onBlock, boardName };
  const say = (text: string) => setBar((old) => ({ text, bad: true, long: true, id: (old?.id ?? 0) + 1 }));
  /** ผลล้มที่รู้หลังแผ่น/จอถูกปิด: จอยังอยู่ = แถบ · ออกจากจอไปแล้ว = ส่งต่อให้จอที่อยู่ข้างหน้า (bus emitLate) */
  const tell = (text: string) => {
    if (alive.current) say(text);
    else emitLate({ owner, cardId: `rules:${boardId}`, title: ref.current.boardName, text: `${ref.current.boardName} · ${text}` });
  };
  const [store] = useState(
    () =>
      new RulesStore({
        api: rulesApi({ tenantId, systemId: sys }, boardId),
        newKey,
        sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
        onData: setData,
        onNotice: (n) => tell(textOf(n, ref.current.t)),
        onLoadError: (e) => setError(e === null ? null : kbLoadFail(e)),
        onBlocked: (e) => {
          const why = blockOf(e);
          if (!why) return;
          shutBy(owner, `rules:${boardId}`, why);
          setBlocked(why);
          // อ่านรายการไม่ได้ = จอกลายเป็นข้อความ "ไม่มีสิทธิ์" · ปฏิเสธตอนสั่งสวิตช์/ลบ = อยู่จอเดิมให้เห็นข้อความบนแถบ (สวิตช์ปิดแล้ว) ทางเข้าซ่อนในครั้งถัดไป
          if (!store.data) ref.current.onBlock();
        },
        onWritten: () => emitChanged("board", boardId, store),
      }),
  );
  useBarTimer(bar, (id) => setBar((b) => (b?.id === id ? null : b)));
  useEffect(() => {
    alive.current = true;
    store.setAlive(true);
    return () => {
      alive.current = false;
      store.setAlive(false);
    };
  }, [store]);
  useFocusEffect(
    useCallback(() => {
      void store.load(store.data !== null);
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void store.load(true);
      });
      return () => sub.remove();
    }, [store]),
  );
  return {
    store,
    data,
    error,
    blocked,
    refreshing,
    refresh: async () => {
      setRefreshing(true);
      await store.load();
      setRefreshing(false);
    },
    bar,
    closeBar: () => setBar(null),
    say,
    tell,
    /** ข้อความสำเร็จบนแถบ (ไม่ใช่ข้อผิดพลาด) */
    toast: (text: string) => setBar((old) => ({ text, id: (old?.id ?? 0) + 1 })),
    back: () => router.canGoBack() && router.back(),
  };
}

/** ประวัติการทำงานของกฎ — เปิดแผ่นเมื่อ `on` · โหลดหน้าแรกตอนเปิด */
export function useRuns({ boardId, sys, tenantId, on }: { boardId: string; sys: string; tenantId: string; on: boolean }) {
  const [state, setState] = useState<RunsState>({ items: null, usage: null, more: false, busy: false, error: null });
  const [store] = useState(() => new RunsStore({ api: runsApi({ tenantId, systemId: sys }, boardId), onState: setState }));
  useEffect(() => {
    store.setAlive(true);
    if (on) void store.load();
    return () => store.setAlive(false);
  }, [store, on]);
  /** `next` = เลื่อนใกล้ท้าย (ล้มแล้วไม่ยิงซ้ำเอง) · `retry` = แตะปุ่มลองใหม่ */
  return { state, next: () => void store.next(), retry: () => void store.next(true), reload: () => void store.load() };
}
