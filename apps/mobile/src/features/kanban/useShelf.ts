// ต่อ ShelfStore เข้ากับ React (K7e) — ใช้ที่หน้าแรก (ทางเข้า + แถบหลังเก็บ) · บอร์ดในคลัง · จอของบอร์ดที่อยู่ในคลัง (รวมจอการ์ด) · แผ่นถามก่อนเก็บ
//   แถบของการกู้แยกจากแถบของจอ (วางซ้อนกัน) ⇒ ผลอื่นไม่ทับผลล้ม · ผลล้มค้างจนปิดหรือบอร์ดนั้นกู้สำเร็จ
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { kbErrorText, newKey, shelfApi } from "./api";
import { emitChanged, emitLate, onChanged } from "./bus";
import type { Bar } from "./bar";
import { shutBy, shutWhy } from "./gate";
import { statusOf } from "./net";
import type { SettingsStore } from "./settingsStore";
import { leaveNews, ShelfStore, takeNews, type ShelfBoard, type ShelfData, type ShelfNotice, type ShelfRef } from "./shelfStore";
import { useKbT, type KbT } from "./strings";
import { useBarTimer } from "./useBoard";

type Fail = { board: ShelfRef | null; text: string; again: boolean };
const failText = (n: Extract<ShelfNotice, { kind: "failed" }>, t: KbT): string => t("shelfFail", { name: n.board.name, why: statusOf(n.error) === 403 ? t("shelfDenied") : kbErrorText(n.error) });

export type ShelfCtl = ReturnType<typeof useShelf>;
/** `list` = ต้องใช้รายการ (จอของบอร์ดไม่ใช้) · `onNews` = จอนี้รับข่าว "เพิ่งเก็บบอร์ด" (หน้าแรก) */
export function useShelf({ tenantId, sys, list = true, onNews }: { tenantId: string; sys: string | null; list?: boolean; onNews?: () => void }) {
  const t = useKbT();
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const [bar, setBar] = useState<Bar<ShelfRef> | null>(null);
  const [fails, setFails] = useState<readonly Fail[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const front = useRef(false);
  const ref = useRef({ t, onNews });
  ref.current = { t, onNews };
  const say = useCallback((b: Omit<Bar<ShelfRef>, "id">) => setBar((old) => ({ ...b, id: (old?.id ?? 0) + 1 })), []);
  const [listed] = useState(list);
  const [store] = useState(() => {
    const st: ShelfStore = new ShelfStore({
      api: shelfApi(tenantId, sys),
      only: sys,
      newKey,
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      front: () => front.current,
      shut: (s) => shutWhy(owner, `shelf:${s}`),
      onShut: (s, why) => shutBy(owner, `shelf:${s}`, why),
      onData: (d) => setData(d),
      onNotice: (n) => {
        const { t } = ref.current;
        if (n.kind === "stale") return setFails((l) => [...l.filter((x) => x.board), { board: null, text: kbErrorText(n.error), again: false }]);
        setFails((l) => (l.some((x) => x.board?.id === n.board.id) ? l.filter((x) => x.board?.id !== n.board.id) : l));
        if (n.kind === "working") return say({ text: t("shelfRestoring", { name: n.board.name }), busy: true, sticky: true });
        if (n.kind === "back") return say({ text: t("shelfBack", { name: n.board.name }), ...(listed ? { undo: n.board, word: "shelfOpen" as const } : {}), long: true }); // จอของบอร์ดนั้นเอง: เปิดอยู่แล้ว
        setBar((b) => (b?.busy ? null : b));
        if (n.kind === "failed") setFails((l) => [...l, { board: n.board, text: failText(n, t), again: n.again }]);
      },
      onLate: (n) => emitLate({ owner, cardId: `shelf:${n.board.id}`, title: n.board.name, text: failText(n, ref.current.t) }),
      onWritten: (boardId) => emitChanged("shelf", boardId, st),
    });
    return st;
  });
  const [data, setData] = useState<ShelfData>(() => store.data);
  useBarTimer(bar, (id) => setBar((b) => (b?.id === id ? null : b)));
  useEffect(() => {
    store.setAlive(true);
    const off = list ? onChanged("shelf", null, () => void store.load(true), store) : null;
    return () => {
      off?.();
      store.setAlive(false);
    };
  }, [store, list]);
  useFocusEffect(
    useCallback(() => {
      front.current = true;
      const news = ref.current.onNews ? takeNews(owner) : null;
      if (news) {
        const { id, name, systemId } = news.board;
        store.add(news.board);
        say({ text: ref.current.t("shelved", { name }), ...(news.mine ? { undo: { id, name, systemId } } : {}), long: true });
        ref.current.onNews?.();
      }
      if (list) void store.load(true);
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active" && list) void store.load(true);
      });
      return () => {
        front.current = false;
        sub.remove();
      };
    }, [store, owner, list, say]),
  );
  const only = fails.length === 1 ? fails[0]! : null;
  return {
    data,
    bar,
    /** ผลล้มที่ยังไม่ได้ปิด · ปุ่ม "ลองอีกครั้ง" มีเมื่อล้มเรื่องเดียวและลองได้ */
    fail: fails.length ? ({ id: 0, text: fails.map((x) => x.text).join("\n"), bad: true, ...(only?.board && only.again ? { undo: only.board, again: true } : {}) } satisfies Bar<ShelfRef>) : null,
    refreshing,
    /** ในแท็บบอร์ด: มีบอร์ดในคลัง (หรือเพิ่งเก็บเอง) */
    entry: !data.blocked && !!data.rows?.length,
    /** ในเมนู ⋯ ของระบบ: เซิร์ฟเวอร์ตอบรายการได้ แม้ว่าง */
    known: !data.blocked && data.rows !== null,
    restore: (b: ShelfRef) => store.restore(b),
    closeBar: () => setBar(null),
    closeFail: () => setFails([]),
    retryFail: () => (only?.board ? store.restore(only.board) : undefined),
    /** ปุ่มบนแถบผลสำเร็จ: เพิ่งเก็บ = ย้อนกลับ · เพิ่งกู้ = เปิดบอร์ด (คืนบอร์ดให้จอพาไป) */
    act: (): ShelfRef | null => {
      const b = bar?.undo;
      if (!b) return null;
      if (bar.word) {
        setBar(null);
        return b;
      }
      store.restore(b);
      return null;
    },
    /** ผลล้มของจออื่นที่ปิดไปแล้ว */
    warn: (text: string) => setFails((l) => [...l.filter((x) => x.board), { board: null, text, again: false }]),
    retry: () => void store.load(),
    refresh: async () => {
      setRefreshing(true);
      await store.load();
      setRefreshing(false);
    },
  };
}

/** แผ่นถามก่อนเก็บบอร์ด (op boards.archive) · สำเร็จ = ฝากข่าวไว้ที่หน้าแรก แล้วออกจากจอ**เฉพาะเมื่อจอนี้ยังอยู่ข้างหน้า**
 *  ล้ม = ข้อความในแผ่น · ออกจากจอไปก่อน = SettingsStore ส่งต่อให้จอที่อยู่ข้างหน้า (`onLate`)
 *  `can` หายขณะแผ่นเปิด (สิทธิ์ถูกถอด · คนอื่นเก็บไปแล้ว) = แผ่นปิด ไม่เปิดกลับเองเมื่อสิทธิ์กลับมา */
export function useArchiveBoard({ store, tenantId, board, asking, can, onClose, leave }: { store: Pick<SettingsStore, "archive">; tenantId: string; board: ShelfRef & { cards: number }; asking: boolean; can: boolean; onClose: () => void; leave: () => void }) {
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const front = useRef(false);
  const live = useRef(true);
  const now = useRef({ board, leave, onClose });
  now.current = { board, leave, onClose };
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      now.current.onClose();
    };
  }, []);
  useEffect(() => {
    if (asking && !can) now.current.onClose();
    if (!asking) setError(null);
  }, [asking, can]);
  useFocusEffect(
    useCallback(() => {
      front.current = true;
      return () => void (front.current = false);
    }, []),
  );
  return {
    visible: asking && can,
    busy,
    error,
    /** ระหว่างรอผลปิดไม่ได้ (คำสั่งยกเลิกไม่ได้) */
    close: () => {
      if (!sending.current) now.current.onClose();
    },
    go: async (): Promise<void> => {
      if (sending.current) return;
      sending.current = true;
      setBusy(true);
      setError(null);
      const { board: b } = now.current;
      try {
        const mine = await store.archive();
        const kept: ShelfBoard = { id: b.id, name: b.name, systemId: b.systemId, at: new Date().toISOString(), by: null, cards: b.cards };
        leaveNews(owner, { board: kept, mine });
        emitChanged("shelf", b.id, store);
        if (live.current && front.current) now.current.leave();
      } catch (e) {
        if (live.current) setError(kbErrorText(e));
      }
      sending.current = false;
      if (live.current) setBusy(false);
    },
  };
}
