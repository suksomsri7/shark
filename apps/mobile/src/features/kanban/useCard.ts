// ต่อ CardStore เข้ากับ React: เรียก API · แถบข้อความ · แผ่น/หน้าย่อยที่เปิดอยู่
//   ใช้สองที่: จอเต็มของโทรศัพท์ (c/[cardId]) และแผงขวาของแท็บเล็ตในจอบอร์ด (เปลี่ยนการ์ดโดยไม่ถอดบอร์ด ⇒ รับ cardId เป็น null ได้)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Keyboard } from "react-native";
import { ApiError } from "@/src/api/client";
import { useAuth } from "@/src/lib/auth-context";
import { cardWrites, kanbanApi, kanbanSystems, kbErrorText, kbLoadFail, newKey, type KbLabel, type KbLoadFail, type Scope } from "./api";
import { emitChanged, onChanged } from "./bus";
import { CardStore, type CardData, type CardGroup, type CardInfo, type CardNotice, type CardUndo, type Person } from "./cardStore";
import { addAttempt, statusOf } from "./net";
import { useKbT, type KbKey, type KbT } from "./strings";
import { useBarTimer, type Bar } from "./useBoard";

export type CardSheet = "move" | "menu" | "people" | "due" | "labels" | "detail";
export type CardPane = "card" | "comments" | "files";
type State = { key: string; data: CardData | null; error: KbLoadFail | null; bar: Bar<CardUndo> | null; sheet: CardSheet | null; pane: CardPane; labels: KbLabel[]; draft: string; sending: boolean };
const blank = (key: string): State => ({ key, data: null, error: null, bar: null, sheet: null, pane: "card", labels: [], draft: "", sending: false });

const DENIED: Record<CardGroup, KbKey> = { move: "cannotMove", edit: "cannotEdit", label: "cannotLabel", comment: "cannotComment", archive: "cannotArchive" };
function barOf(n: CardNotice, t: KbT, doneCol: string): Omit<Bar<CardUndo>, "id"> {
  switch (n.kind) {
    case "moved":
      return { text: t("moved", { col: n.col }), undo: n.undo };
    case "completed":
      return { text: t("completed", { col: doneCol }), undo: n.undo };
    case "stepGone":
      return { text: t("stepGone"), undo: n.undo };
    case "undone":
    case "restored":
    case "commented":
      return { text: t(n.kind) };
    case "undoGone":
      return { text: t("undoGone"), bad: true };
    case "denied":
      return { text: t(DENIED[n.what]), bad: true };
    case "failed":
      return { text: kbErrorText(n.error), bad: true };
  }
}

export type CardCtl = ReturnType<typeof useCard>;

export function useCard({ cardId, sys, tenantId }: { cardId: string | null; sys: string | null; tenantId: string }) {
  const t = useKbT();
  const { user } = useAuth();
  const key = cardId ?? "";
  const [raw, setRaw] = useState<State>(() => blank(key));
  const st = raw.key === key ? raw : blank(key);
  const env = useRef({ t, key });
  env.current = { t, key };

  const box = useMemo(() => {
    if (!cardId) return null;
    /** การ์ดใบก่อนที่ตอบช้า ห้ามเขียนทับใบที่เปิดอยู่ */
    const patch = (p: Partial<State> | ((s: State) => Partial<State>)) => {
      if (env.current.key !== cardId) return;
      setRaw((s) => {
        const cur = s.key === cardId ? s : blank(cardId);
        return { ...cur, ...(typeof p === "function" ? p(cur) : p) };
      });
    };
    let system = sys;
    let barId = 0;
    let labelsAsked = false;
    const scope = (): Scope => ({ tenantId, systemId: system! });
    /** ลิงก์ตรงไม่รู้ระบบ = ไล่ระบบบอร์ดงานของร้านจนเจอ (แบบเดียวกับ useBoard) */
    const read = async (): Promise<CardInfo> => {
      if (system) return kanbanApi.card(scope(), cardId);
      let last: unknown = new ApiError(404, "not_found", env.current.t("notFound"));
      for (const s of await kanbanSystems(tenantId)) {
        try {
          const k = await kanbanApi.card({ tenantId, systemId: s.id }, cardId);
          system = s.id;
          return k;
        } catch (e) {
          if (statusOf(e) !== 404 && statusOf(e) !== 403) throw e;
          last = e;
        }
      }
      throw last;
    };
    const store: CardStore = new CardStore({
      api: {
        ...cardWrites(scope, cardId),
        open: async () => {
          const card = await read();
          if (!labelsAsked) {
            labelsAsked = true;
            // สี + รายการป้ายของบอร์ด มาทีหลังได้ (จุดเทา · แถวป้ายยังไม่ขึ้นถ้าการ์ดไม่มีป้าย)
            kanbanApi.labels(scope(), card.boardId).then((labels) => patch({ labels }), () => void (labelsAsked = false));
          }
          return { card, board: await kanbanApi.board(scope(), card.boardId) };
        },
      },
      newKey,
      nowMs: () => Date.now(),
      sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      onData: (data) => patch({ data }),
      onNotice: (n) => {
        if (n.kind !== "stepGone") store.flush(); // แถบอื่นมาแทน = ย้อนการลบไม่ได้แล้ว
        const done = store.data?.columns.find((x) => x.isDoneColumn)?.name ?? "";
        patch({ bar: { ...barOf(n, env.current.t, done), id: ++barId } });
      },
      onLoadError: (e) => patch({ error: e === null ? null : kbLoadFail(e) }),
      onWritten: (boardId) => emitChanged("card", boardId),
    });
    return { store, patch, scope, attempt: addAttempt(newKey) };
  }, [cardId, sys, tenantId]);

  const store = box?.store;
  const boardId = st.data?.card.boardId;
  useEffect(() => {
    if (!store) return;
    store.setAlive(true);
    void store.load();
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") void store.load(true);
      else store.flush();
    });
    return () => {
      app.remove();
      store.setAlive(false);
      store.flush(); // ออกจากจอ = ลบจริง (คำสั่งยังส่งต่อจนจบ)
    };
  }, [store]);
  useEffect(() => {
    if (!store || !boardId) return;
    const again = () => void store.load(true);
    const offs = [onChanged("board", boardId, again), onChanged("home", boardId, again)];
    return () => offs.forEach((off) => off());
  }, [store, boardId]);

  const closeBar = useCallback(
    (id?: number) => {
      store?.flush();
      box?.patch((s) => (id === undefined || s.bar?.id === id ? { bar: null } : {}));
    },
    [store, box],
  );
  useBarTimer(st.bar, closeBar);

  return {
    ...st,
    store,
    closeBar,
    undo: () => {
      const u = st.bar?.undo;
      if (!u) return;
      box?.patch({ bar: null });
      store?.undo(u);
    },
    retry: () => {
      box?.patch({ error: null });
      void store?.load();
    },
    openSheet: (sheet: CardSheet | null) => {
      Keyboard.dismiss(); // ช่องชื่อ/ขั้นตอนที่พิมพ์ค้างอยู่บันทึกก่อน
      box?.patch({ sheet });
    },
    setPane: (pane: CardPane) => {
      Keyboard.dismiss();
      box?.patch({ pane });
    },
    setDraft: (draft: string) => box?.patch({ draft }),
    me: user ? ({ userId: user.id, name: user.name ?? user.email ?? "" } satisfies Person) : null,
    /** op comments.create — ช่องว่างทันที · ส่งไม่สำเร็จ = ข้อความกลับมาในช่อง (ไม่ทับที่พิมพ์ใหม่) */
    send: async () => {
      const text = st.draft.trim();
      if (!text || !box) return;
      const { attempt, patch } = box;
      patch({ draft: "", sending: true });
      try {
        await box.store.comment(text, user?.name ?? "", attempt.keyFor("comment", text));
        attempt.settled();
      } catch (e) {
        attempt.settled(e);
        patch((s) => (s.draft ? {} : { draft: text }));
      } finally {
        patch({ sending: false });
      }
    },
    assignable: () => (box && boardId ? kanbanApi.assignable(box.scope(), boardId) : Promise.resolve([])),
  };
}
