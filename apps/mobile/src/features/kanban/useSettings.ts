// ต่อ SettingsStore เข้ากับ React: เรียก API · ข้อความบนแถบ · โหลดเมื่อจอได้โฟกัส — จอละหนึ่งตัว (ตั้งค่าบอร์ด · สมาชิก · ป้าย)
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { kbErrorText, kbLoadFail, newKey, settingsApi, type KbLoadFail, type SetParts } from "./api";
import { emitChanged, emitLate, onChanged } from "./bus";
import { boardsTab } from "./homeTab";
import { SettingsStore, type SetData, type SetNotice, type SetWhat } from "./settingsStore";
import { useKbT, type KbKey, type KbT } from "./strings";
import { useBarTimer, type Bar } from "./useBoard";
import { useLateFails } from "./useLate";

const DENIED: Record<SetWhat, KbKey> = { rename: "cannotRenameBoard", sees: "cannotSetting", unit: "cannotSetting", members: "cannotMembers", labelAdd: "cannotLabels", labelEdit: "cannotLabels", labelDrop: "cannotLabels", fields: "cannotFields", templates: "cannotTemplates", views: "cannotViews", archive: "cannotArchiveBoard" };
const textOf = (n: SetNotice, t: KbT): string => (n.kind === "denied" ? t(DENIED[n.what]) : [n.names?.length ? t("notAdded", { names: n.names.join(", ") }) : "", kbErrorText(n.error)].filter(Boolean).join(" · "));
/** สิทธิ์ที่ถูกปฏิเสธไปแล้ว — จำไว้จนปิดแอป (ออกแล้วเข้าจอใหม่ปุ่มไม่กลับมา) */
const shuts = new Map<string, Set<SetWhat>>();

export type SettingsCtl = ReturnType<typeof useSettings>;
export function useSettings({ boardId, sys, tenantId, sameShop, parts }: { boardId: string; sys: string; tenantId: string; sameShop: boolean; parts: SetParts }) {
  const t = useKbT();
  const router = useRouter();
  const { user } = useAuth();
  const [error, setError] = useState<KbLoadFail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [bar, setBar] = useState<Bar | null>(null);
  const say = (text: string) => setBar((old) => ({ text, bad: true, long: true, id: (old?.id ?? 0) + 1 }));
  const ref = useRef({ t, router, say });
  ref.current = { t, router, say };
  /** จอนี้อยู่ข้างหน้า — จอที่ถูกทับไม่พาใครออก (ได้โฟกัสเมื่อไรจะโหลดเอง) */
  const here = useRef(false);
  const put = useRef<(d: SetData) => void>(() => {});
  const [store] = useState(() => {
    const owner = `${user?.id ?? ""}:${tenantId}`;
    const at = `${owner}|${boardId}`;
    if (!shuts.has(at)) shuts.set(at, new Set());
    const st: SettingsStore = new SettingsStore({
      api: settingsApi({ tenantId, systemId: sys }, boardId, parts),
      me: user?.id ?? null,
      shut: shuts.get(at)!,
      newKey,
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      onData: (d) => put.current(d),
      onNotice: (n) => ref.current.say(textOf(n, ref.current.t)),
      onLoadError: (e) => setError(e === null ? null : kbLoadFail(e)),
      onGone: () => here.current && ref.current.router.dismissTo(boardsTab(sys)),
      onWritten: () => emitChanged("board", boardId, st), // จอบอร์ดและจอตั้งค่าข้างหลังโหลดใหม่
      onLate: (n, board) => emitLate({ owner, cardId: `settings:${boardId}`, title: board, text: `${ref.current.t("lateSetting", { board })} · ${textOf(n, ref.current.t)}` }),
    });
    return st;
  });
  const [data, setData] = useState<SetData | null>(null);
  put.current = setData;
  useBarTimer(bar, (id) => setBar((b) => (b?.id === id ? null : b)));
  useLateFails(tenantId, say);
  useEffect(() => {
    store.setAlive(true);
    const offs = [onChanged("board", boardId, () => void store.load(true), store), onChanged("shelf", boardId, () => void store.load(true), store)];
    return () => {
      offs.forEach((off) => off());
      store.setAlive(false);
    };
  }, [store, boardId]);
  useFocusEffect(
    useCallback(() => {
      if (!sameShop) {
        router.dismissTo("/kanban");
        return;
      }
      here.current = true;
      void store.load();
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void store.load(true);
      });
      return () => {
        here.current = false;
        sub.remove();
      };
    }, [store, sameShop, router]),
  );
  return {
    tenantId,
    store,
    data,
    error,
    refreshing,
    refresh: async () => {
      setRefreshing(true);
      await store.load();
      setRefreshing(false);
    },
    bar,
    closeBar: () => setBar(null),
    /** ปิดแผ่นไปก่อนแล้วคำขอล้ม */
    fail: (e: unknown) => say(kbErrorText(e)),
  };
}
