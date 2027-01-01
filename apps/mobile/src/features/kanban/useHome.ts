// ต่อ HomeStore เข้ากับ React: เรียก API · ข้อความบนแถบ · นาฬิกาของจอ · ที่เก็บล่าสุดของ "จดงาน"
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useAuth } from "@/src/lib/auth-context";
import { getToken } from "@/src/lib/session";
import { homeApi, kanbanApi, kbErrorText, newKey, type NewBoard, type Unit } from "./api";
import { emitChanged, onChanged } from "./bus";
import type { Place } from "./home";
import { HomeStore, type HomeData, type HomeNotice, type HomeUndo, type NewTask } from "./homeStore";
import { clearPlaces, readPlace, savePlace } from "./lastPlace";
import { statusOf } from "./net";
import { personName } from "./people";
import { useKbT, type KbT } from "./strings";
import { useBarTimer, type Bar } from "./useBoard";

function barOf(n: HomeNotice, t: KbT): Omit<Bar<HomeUndo>, "id"> {
  switch (n.kind) {
    case "completed":
      return { text: t("doneTask", { title: n.title }), undo: n.undo };
    case "dismissed":
      return { text: t("dismissed", { title: n.title }), undo: n.undo };
    case "undone":
      return { text: t("backAgain") };
    case "placed":
      return { text: t("placed", { board: n.board }) };
    case "noted":
    case "notedBefore":
      return { text: t(n.kind) };
    case "added":
      return { text: t("kept", { col: n.col }) };
    case "denied":
      return { text: t(n.what === "tick" ? "cannotTick" : "cannotAdd"), bad: true };
    case "failed":
      return { text: kbErrorText(n.error), bad: true };
  }
}

/** ใช้หนึ่งตัวต่อร้าน+ระบบ (จอผูก key กับทั้งคู่) · `sys` null = ทุกระบบบอร์ดงานของร้าน · `beside` = มีการ์ดเปิดอยู่ข้าง ๆ (แท็บเล็ต) ต้องตามการแก้ของมัน */
export function useHome({ tenantId, sys, beside, counts }: { tenantId: string; sys: string | null; beside: boolean; counts: boolean }) {
  const t = useKbT();
  const { user, tenants } = useAuth();
  const uid = user?.id ?? "";
  const role = tenants.find((x) => x.tenantId === tenantId)?.role;
  const [bar, setBar] = useState<Bar<HomeUndo> | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [noMake, setNoMake] = useState(false);
  const barId = useRef(0);
  const tRef = useRef(t);
  tRef.current = t;
  const show = useRef<(n: HomeNotice) => void>(() => {});
  const put = useRef<(d: HomeData) => void>(() => {});
  const [store] = useState(
    () =>
      new HomeStore({
        api: homeApi(tenantId, sys),
        owner: role === "OWNER",
        me: user?.id ?? null,
        newKey,
        nowMs: () => Date.now(),
        sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
        onData: (d) => put.current(d),
        onNotice: (n) => show.current(n),
        onWritten: (boardId) => emitChanged("home", boardId),
      }),
  );
  const [data, setData] = useState<HomeData>(store.data);
  put.current = (d) => {
    setNow(Date.now());
    setData(d);
  };
  show.current = (n) => {
    if (n.kind !== "dismissed") store.flush(); // แถบอื่นมาแทน = ย้อนการทิ้งไม่ได้แล้ว
    setBar({ ...barOf(n, tRef.current), id: ++barId.current });
  };
  const closeBar = useCallback(
    (id?: number) => {
      store.flush();
      setBar((b) => (id === undefined || b?.id === id ? null : b));
    },
    [store],
  );
  useBarTimer(bar, closeBar);
  // ไม่มีแถบแล้ว = งานที่ติ๊กไว้ออกจากรายการ
  useEffect(() => {
    if (!bar) store.settle();
  }, [bar, store]);

  useEffect(() => {
    store.setAlive(true);
    return () => {
      store.setAlive(false);
      store.flush(); // คำสั่งยังส่งต่อจนจบ
    };
  }, [store]);
  useEffect(() => {
    let on = true;
    void readPlace(uid, tenantId).then((p) => on && setPlace(p));
    return () => {
      on = false;
      void getToken().then((x) => (x ? undefined : clearPlaces())); // จอถูกปิดเพราะออกจากระบบ
    };
  }, [uid, tenantId]);
  // พนักงาน: รู้สิทธิ์ของบอร์ดที่จำไว้ก่อนเปิดแผ่นจดงาน
  const { boards } = data;
  useEffect(() => {
    const b = boards?.find((x) => x.id === place?.boardId);
    if (b && b.add === null) void store.learn([b]);
  }, [store, boards, place]);
  useEffect(() => (beside ? onChanged("card", null, () => void store.load(true)) : undefined), [store, beside]);

  useEffect(() => onChanged("shelf", null, () => void store.load(true)), [store]); // เก็บ/กู้ทั้งบอร์ด (จอบอร์ดในคลังทับอยู่ หรือกดย้อนจากแถบ)

  const wantCounts = useRef(counts);
  wantCounts.current = counts;
  const load = useCallback(
    async (quiet = false) => {
      await Promise.all([store.load(quiet), wantCounts.current ? store.loadCounts() : null]);
    },
    [store],
  );
  useEffect(() => {
    if (counts) void store.loadCounts();
  }, [store, counts]);
  /** ทำงานระหว่างจออยู่ข้างหน้า · คืนตัวเลิก */
  const focus = useCallback(() => {
    void load();
    const leave = () => {
      if (store.flush()) setBar(null); // ทิ้งจริงแล้ว ปุ่มย้อนกลับห้ามค้าง
    };
    const tick = setInterval(() => setNow(Date.now()), 30_000); // ข้ามเวลาส่ง/ข้ามเที่ยงคืน = เปลี่ยนกลุ่มเอง
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void load(true);
      // iOS แจ้ง "inactive" แค่ดึงศูนย์แจ้งเตือนลงมา — ยังไม่ได้ออกจากแอป
      else if (s === "background") leave();
    });
    return () => {
      clearInterval(tick);
      sub.remove();
      leave();
    };
  }, [load, store]);

  return {
    data,
    now,
    bar,
    place,
    store,
    load,
    /** สร้างบอร์ดได้ไหม — เซิร์ฟเวอร์บอก (boards.list viewerCan.createBoard) · รุ่นก่อนไม่บอก: เจ้าของ/ผู้จัดการผ่านเสมอ (rbac evaluate) พนักงาน = ไม่แสดง */
    canMakeBoard: !!data.make && (data.make.can ?? (role === "OWNER" || role === "MANAGER")) && !noMake,
    /** รุ่นที่บอกสิทธิ์ใส่ผู้สร้างเป็นผู้ดูแลบอร์ดแล้ว · รุ่นก่อน: คนที่ไม่ใช่เจ้าของจะเปิดบอร์ดเปล่าที่ตัวเองสร้างไม่ได้ */
    canBlankBoard: data.make?.can === true || role === "OWNER",
    /** op boards.create */
    makeBoard: async (b: NewBoard, key: string): Promise<{ id: string; systemId: string }> => {
      const systemId = data.make?.systemId ?? "";
      try {
        return { id: (await kanbanApi.makeBoard({ tenantId, systemId }, b, key)).id, systemId };
      } catch (e) {
        if (statusOf(e) === 403) {
          setNoMake(true);
          setBar({ text: tRef.current("cannotMakeBoard"), bad: true, id: ++barId.current });
        }
        throw e;
      }
    },
    templates: () => kanbanApi.templates({ tenantId, systemId: data.make?.systemId ?? "" }),
    /** สาขาที่เลือกได้ · [] = ไม่แสดงแถว */
    units: (): Promise<Unit[]> => kanbanApi.units({ tenantId, systemId: data.make?.systemId ?? "" }),
    focus,
    closeBar,
    me: user ? { userId: user.id, name: personName(user.name, user.id) } : null,
    undo: () => {
      if (!bar?.undo) return;
      setBar(null);
      store.undo(bar.undo);
    },
    /** ข้อความเตือนบนแถบ */
    warn: (text: string) => {
      store.flush();
      setBar({ text, bad: true, id: ++barId.current });
    },
    /** ข้อผิดพลาดที่ไม่มีที่แสดงแล้ว (ปิดแผ่นไปก่อนได้คำตอบ) */
    fail: (e: unknown) => show.current({ kind: "failed", error: e }),
    /** บันทึกจากแผ่นจดงาน แล้วจำที่เก็บไว้ใช้ครั้งหน้า */
    add: async (to: Place | null, task: NewTask, key: string) => {
      try {
        await store.add(to, task, key);
      } catch (e) {
        const s = statusOf(e);
        if (to && (s === 403 || s === 404)) {
          setPlace(null); // ที่เก็บเดิมใช้ไม่ได้แล้ว ครั้งหน้าเริ่มที่งานเข้า
          void savePlace(uid, tenantId, null);
        }
        throw e;
      }
      setPlace(to);
      void savePlace(uid, tenantId, to);
    },
    assignable: (to: Place) => kanbanApi.assignable({ tenantId, systemId: to.systemId }, to.boardId),
  };
}
export type HomeCtl = ReturnType<typeof useHome>;
