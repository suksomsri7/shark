// กระดานดีล: แถบชื่อขั้น (โทรศัพท์) · ขั้นละหน้า/เรียงข้างกัน (แท็บเล็ต) · ท่าลากย้ายขั้น — โครงท่าจาก features/kanban/BoardCanvas.tsx (ลองเครื่องจริงแล้ว)
//
// ท่าลาก = Gesture.Pan().activateAfterLongPress(300) ตัวเดียวคลุมพื้นที่การ์ด แล้วหาการ์ดใต้นิ้วเองจาก Geo
//   UI thread : การ์ดลอยตามนิ้ว · หาขั้นที่จะวาง (ชื่อขั้นในแถบ / หน้าที่เปิด / คอลัมน์) · กรอบประของขั้นนั้น · เลื่อนแถบ/กระดานอัตโนมัติ · ค้างชิดขอบเปลี่ยนหน้า
//   JS thread : 3 จังหวะเท่านั้น — ยก (วาดการ์ดลอย) · เปลี่ยนหน้า · วาง
// ต่างจากบอร์ดงาน: ไม่มีช่องวางในขั้น (ดีลไม่มีลำดับ) ⇒ ไม่มีเพื่อนบ้านหลบ ไม่เลื่อนขึ้นลงระหว่างลาก · การ์ดลอยวาดเหนือแถบชื่อขั้นด้วย (อยู่นอกพื้นที่รับท่า)
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { scrollTo, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, withTiming, type AnimatedRef } from "react-native-reanimated";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { DealCardView } from "./DealCardView";
import type { DealsData } from "./dealsStore";
import { armEdges, cardX, COL_PAD, COL_STRIDE, COL_W, CARD_GAP, edgePull, HOLD_MS, hitCard, liftY, listTop, nearTabs, PAGE_PAD, tabAt, TAB_HIT, TAP_SLOP, useDragUi, type DragUi, type Tab } from "./drag";
import type { DealCard, StageCol } from "./model";
import { revealX } from "./panel";
import { StageColumn } from "./StageColumn";
import { useCrmT } from "./strings";

/** ค้างชิดขอบนานเท่านี้ก่อนเปลี่ยนหน้า · เปลี่ยนแล้วพักก่อนเปลี่ยนต่อ */
const DWELL_MS = 380;
const DWELL_REST_MS = 520;
/** ความเร็วเลื่อนอัตโนมัติสูงสุด (dp ต่อ ms) */
const SPEED = 0.95;
const TAB_SPEED = 0.5;
const DROP_MS = 170;
/** ชิปที่เปิดอยู่ห่างขอบแถบอย่างน้อยเท่านี้ (เห็นว่ามีขั้นข้าง ๆ) */
const TAB_PEEK = 48;

type Drag = { card: DealCard; h: number; src: number; reach: number };

export type CanvasProps = {
  data: DealsData;
  wide: boolean;
  bottomPad: number;
  refreshing: boolean;
  onRefresh: () => void;
  initialPage: number;
  onPage: (i: number) => void;
  onDragging: (on: boolean) => void;
  /** ดีลที่เปิดอยู่ในแผงขวา */
  openId: string | null;
  /** แท็บเล็ต: แผงบังขอบขวาอยู่เท่านี้ (0 = ไม่มี) · ที่เผื่อท้ายแถวให้เลื่อนขั้นสุดท้ายพ้นแผง (คงไว้จนแผงเลื่อนออกจบ) */
  cover?: number;
  tail?: number;
  onOpen: (dealId: string) => void;
  /** โหลดใบถัดไปของขั้น */
  onMore: (stageId: string, again: boolean) => void;
  /** วางบนขั้นอื่น */
  onDrop: (dealId: string, stageId: string) => void;
  setBusy: (on: boolean) => void;
  /** แถวตัวกรอง — อยู่ใต้แถบชื่อขั้น เหนือการ์ด */
  children?: ReactNode;
  /** เฉพาะ __DEV__: ยกการ์ดใบแรกค้างไว้เหนือขั้นนี้ (ถ่ายภาพ) */
  demoOver: number | null;
};

export function DealsCanvas(p: CanvasProps) {
  const { data, wide, demoOver } = p;
  const { cols, now, canMove } = data;
  const n = cols.length;
  const ui = useDragUi();
  const { active, overlayOn, cardId, src, over, ox, oy, tx, ty, fx, fy, maxD, lift, suck, fade, dwell, armed, ids, closed, geo, scrolls, scrollReq, hx, w: W, h: H, tabs, tabX, tabsW, tabEdge } = ui;
  const [box, setBox] = useState({ w: 0, h: 0 });
  /** ขอบบนของพื้นที่การ์ดในกรอบนอก (การ์ดลอยวาดในกรอบนอก) */
  const [topY, setTopY] = useState(0);
  const tabsH = useRef(0);
  const [page, setPageState] = useState(() => Math.max(0, Math.min(p.initialPage, n - 1)));
  const [reach, setReach] = useState(page); // หน้าไกลสุดที่เคยถึง ⇒ วาดล่วงหน้า 1 หน้า วาดแล้วไม่ถอด
  const [low, setLow] = useState(wide ? 0 : page);
  /** ขั้นที่เพิ่งดึงลง — ตัวหมุนขึ้นตรงที่ดึง */
  const [pulled, setPulled] = useState(-1);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const heights = useRef(new Map<string, number>()).current;
  const cover = wide ? (p.cover ?? 0) : 0;
  const tail = wide ? (p.tail ?? 0) : 0;
  const latest = useRef(p);
  latest.current = p;

  const setPage = useCallback((i: number) => {
    setPageState(i);
    setReach((r) => Math.max(r, i));
    setLow((r) => Math.min(r, i));
    latest.current.onPage(i);
  }, []);
  useEffect(() => {
    latest.current.onPage(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- บอกหน้าเริ่มต้นครั้งเดียว
  }, []);

  useLayoutEffect(() => {
    ids.value = cols.map((x) => x.id);
    closed.value = cols.map((x) => x.kind !== "OPEN");
  }, [cols, ids, closed]);
  // ถูกถอดกลางการลาก (พับ/กางเครื่อง แบ่งจอ) ⇒ finish() ไม่ถูกเรียก ต้องคืนสถานะให้จอเอง ไม่งั้นค้างถาวร
  useEffect(
    () => () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      latest.current.onDragging(false);
      latest.current.setBusy(false);
    },
    [],
  );

  // ── เลื่อนแนวนอน ──
  const hRef = useAnimatedRef<Animated.ScrollView>();
  const tRef = useAnimatedRef<Animated.ScrollView>();
  const pageSv = useSharedValue(page);
  /** หน้าที่กำลังเลื่อนไปหา (แตะแถบ/ลากชิดขอบ) — ระหว่างทางไม่นับเป็นการเปลี่ยนหน้า */
  const goal = useSharedValue(-1);
  const count = useSharedValue(n);
  useEffect(() => {
    count.value = n;
    if (page > n - 1) setPage(Math.max(0, n - 1));
  }, [n, count, page, setPage]);
  const onHScroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      goal.value = -1;
    },
    onScroll: (e) => {
      const x = e.contentOffset.x;
      hx.value = x;
      if (goal.value >= 0) {
        if (Math.abs(x - goal.value * W.value) < 2) goal.value = -1;
        return;
      }
      if (W.value <= 0) return;
      const at = Math.max(0, Math.min(count.value - 1, wide ? Math.floor((x + COL_STRIDE / 2) / COL_STRIDE) : Math.round(x / W.value)));
      if (at !== pageSv.value) {
        pageSv.value = at;
        scheduleOnRN(setPage, at);
      }
    },
  });
  const goTo = (i: number, animated = true) => {
    setPage(i);
    scheduleOnUI(() => {
      "worklet";
      pageSv.value = i;
      goal.value = Math.abs(hx.value - i * W.value) < 2 ? -1 : i;
      scrollTo(hRef, i * W.value, 0, animated);
    });
  };
  // วัดกรอบเสร็จ/หมุนจอ ⇒ กลับมาตรงหน้าเดิม
  useEffect(() => {
    if (!box.w || wide) return;
    const h = requestAnimationFrame(() => goTo(page, false));
    return () => cancelAnimationFrame(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- เฉพาะขนาดเปลี่ยน
  }, [box.w, wide]);

  // ── แผงดีลบังขอบขวา (แท็บเล็ต): เปิด = ขั้นของดีลนั้นต้องไม่ถูกบัง · ปิด = เลื่อนกลับเข้าขอบพร้อมแผง ──
  const still = useReducedMotion();
  const rowW = PAGE_PAD * 2 + n * COL_STRIDE - 12;
  /** ความกว้างเนื้อหาที่เครื่องวาดแล้ว — ที่เผื่อท้ายแถวต้องมาก่อน ไม่งั้นเลื่อนไปไม่ถึง */
  const drawnW = useRef(0);
  const waiting = useRef(false);
  const slideTo = useRef(() => {});
  slideTo.current = () => {
    const i = cover ? cols.findIndex((x) => x.cards.some((k) => k.id === p.openId)) : -1;
    if (cover && i < 0) return;
    const max = Math.max(0, rowW + (cover ? tail : 0) - box.w);
    const x = Math.min(max, i < 0 ? hx.value : revealX(hx.value, PAGE_PAD + i * COL_STRIDE, COL_W, PAGE_PAD, box.w - cover));
    if (Math.abs(x - hx.value) > 1) hRef.current?.scrollTo({ x, animated: !still });
  };
  useEffect(() => {
    if (!wide || !box.w) return;
    if (drawnW.current >= rowW + tail - 2) slideTo.current();
    else waiting.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- เฉพาะตอนเปิด/ปิด/เปลี่ยนดีล/หมุนจอ (ข้อมูลเปลี่ยนห้ามดึงจอผู้ใช้)
  }, [wide, box.w, cover, p.openId]);
  const onRowSize = useCallback((w: number) => {
    drawnW.current = w;
    if (!waiting.current) return;
    waiting.current = false;
    slideTo.current();
  }, []);

  // ── จังหวะที่ JS ต้องรู้ ──
  const onLift = useCallback((id: string, c: number, i: number, height: number) => {
    const card = latest.current.data.cols[c]?.cards[i];
    if (card?.id !== id) {
      // ข้อมูลเปลี่ยนในเสี้ยวเวลาระหว่างเธรด UI ยก กับ JS รู้ ⇒ ลำดับที่จับไว้เป็นของชุดเก่า — ยกเลิกการยก
      scheduleOnUI(() => {
        "worklet";
        cardId.value = "";
        active.value = 0;
      });
      return;
    }
    const d: Drag = { card, h: height, src: c, reach: c };
    dragRef.current = d;
    latest.current.setBusy(true);
    latest.current.onDragging(true);
    setDrag(d);
  }, [active, cardId]);
  /** โทรศัพท์ = เปลี่ยนหน้า · แท็บเล็ต = เลื่อนถึงคอลัมน์ที่ยังไม่วาด */
  const onReach = useCallback(
    (c: number) => {
      if (!dragRef.current) return;
      if (!latest.current.wide) setPage(c);
      else setReach((r) => Math.max(r, c));
    },
    [setPage],
  );
  const setFrame = useRef<(on: boolean) => void>(() => {});
  /** การ์ดลอยยังบังอยู่จนใบจริงวาดในที่ใหม่ (2 เฟรม) แล้วสลับกันในเฟรมเดียว */
  const finish = useCallback(() => {
    setFrame.current(false);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        scheduleOnUI(() => {
          "worklet";
          overlayOn.value = 0;
          cardId.value = "";
          src.value = -1;
          over.value = -1;
          active.value = 0;
        });
        if (!dragRef.current) return; // ถูกถอดไปแล้ว คืนสถานะไปแล้ว
        dragRef.current = null;
        setDrag(null);
        latest.current.onDragging(false);
        latest.current.setBusy(false);
      }),
    );
  }, [active, overlayOn, cardId, src, over]);
  const onDone = useCallback(
    (to: number) => {
      const d = dragRef.current;
      const stage = latest.current.data.cols[to];
      if (d && stage) latest.current.onDrop(d.card.id, stage.id);
      finish();
    },
    [finish],
  );

  /** แตะครั้งเดียว · ระหว่างลาก/เพิ่งวาง ไม่นับ (เว็บยิง click ตามหลังการปล่อยเมาส์) */
  const onTap = useCallback((id: string) => {
    if (!dragRef.current) latest.current.onOpen(id);
  }, []);
  const onPull = useCallback((i: number) => {
    setPulled(i);
    latest.current.onRefresh();
  }, []);

  // ── ทุกเฟรมระหว่างยก (UI thread) ──
  const frame = useFrameCallback(
    useCallback(
      (info: { timeSincePreviousFrame: number | null }) => {
        "worklet";
        if (active.value !== 1 || maxD.value <= TAP_SLOP) return;
        const dt = Math.min(48, info.timeSincePreviousFrame ?? 16);
        const px = fx.value + tx.value;
        const arm = armEdges(armed.value, px, fx.value, W.value);
        armed.value = arm;
        const pull = edgePull(arm, px, W.value);
        let c = over.value;
        if (wide) {
          if (pull !== 0) {
            const max = Math.max(0, PAGE_PAD * 2 + count.value * COL_STRIDE - 12 - W.value);
            const nx = Math.max(0, Math.min(max, hx.value + pull * SPEED * dt));
            if (nx !== hx.value) {
              hx.value = nx;
              scrollTo(hRef, nx, 0, false);
            }
          }
          c = Math.max(0, Math.floor((px + hx.value - PAGE_PAD) / COL_STRIDE));
          if (c >= count.value) c = -1; // ที่ว่างหลังขั้นสุดท้าย = ไม่ย้าย
          else if (c !== over.value) scheduleOnRN(onReach, c);
        } else if (nearTabs(oy.value, ty.value, fy.value, tabEdge.value)) {
          // เล็งชื่อขั้นในแถบ · ชื่อที่อยู่นอกจอ: เลื่อนนิ้วไปชิดขอบ แถบเลื่อนเอง
          dwell.value = 0;
          if (pull !== 0) {
            const x = Math.max(0, Math.min(Math.max(0, tabsW.value - W.value), tabX.value + pull * TAB_SPEED * dt));
            if (x !== tabX.value) {
              tabX.value = x;
              scrollTo(tRef, x, 0, false);
            }
          }
          c = tabAt(tabs.value, px + tabX.value);
          if (c >= count.value) c = -1;
        } else {
          let at = pageSv.value;
          const dir = pull < 0 ? -1 : pull > 0 ? 1 : 0;
          if (dir === 0 || at + dir < 0 || at + dir >= count.value) dwell.value = 0;
          else {
            dwell.value += dt;
            if (dwell.value >= DWELL_MS) {
              dwell.value = -DWELL_REST_MS;
              at += dir;
              pageSv.value = at;
              goal.value = at;
              scrollTo(hRef, at * W.value, 0, true);
              scheduleOnRN(onReach, at);
            }
          }
          c = at;
        }
        if (c !== over.value) over.value = c;
      },
      [wide, active, maxD, fx, fy, tx, ty, oy, over, W, hx, hRef, tRef, count, dwell, pageSv, goal, armed, tabs, tabX, tabsW, tabEdge, onReach],
    ),
    false,
  );
  setFrame.current = frame.setActive;
  useEffect(() => {
    if (drag) frame.setActive(true);
  }, [drag, frame]);

  const begin = useCallback(
    (c: number, i: number, x: number, y: number) => {
      "worklet";
      const colId = ids.value[c]!;
      const g = geo.value[colId]!;
      active.value = 1;
      overlayOn.value = 0;
      cardId.value = g.ids[i]!;
      src.value = c;
      over.value = c;
      ox.value = cardX(c, wide, hx.value);
      oy.value = listTop(wide) + g.tops[i]! - (scrolls.value[colId] ?? 0);
      tx.value = 0;
      ty.value = 0;
      fx.value = x;
      fy.value = y;
      maxD.value = 0;
      armed.value = 0;
      dwell.value = 0;
      lift.value = 0;
      suck.value = 0;
      fade.value = 0;
      scheduleOnRN(onLift, g.ids[i]!, c, i, g.hs[i]!);
    },
    [wide, ids, geo, active, overlayOn, cardId, src, over, ox, oy, hx, scrolls, armed, tx, ty, fx, fy, maxD, dwell, lift, suck, fade, onLift],
  );

  const x0 = useSharedValue(0);
  const y0 = useSharedValue(0);
  const cardW = useSharedValue(0);
  const cardH = useSharedValue(0);
  const cw = wide ? COL_W - COL_PAD * 2 : box.w - PAGE_PAD * 2;
  useEffect(() => {
    cardW.value = cw;
    cardH.value = drag?.h ?? 0;
  }, [cw, drag, cardW, cardH]);
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canMove)
        .maxPointers(1)
        .activateAfterLongPress(HOLD_MS)
        .onStart((e) => {
          "worklet";
          if (active.value !== 0) return;
          const hit = hitCard(e.x, e.y, wide, W.value, hx.value, ids.value, closed.value, geo.value, scrolls.value);
          if (!hit) return;
          x0.value = e.translationX;
          y0.value = e.translationY;
          begin(hit.c, hit.i, e.x, e.y);
        })
        .onUpdate((e) => {
          "worklet";
          if (active.value !== 1) return;
          tx.value = e.translationX - x0.value;
          ty.value = e.translationY - y0.value;
          maxD.value = Math.max(maxD.value, Math.abs(tx.value), Math.abs(ty.value));
        })
        .onFinalize((_e, ok) => {
          "worklet";
          if (active.value !== 1) return;
          const c = over.value;
          const onTab = !wide && nearTabs(oy.value, ty.value, fy.value, tabEdge.value);
          active.value = 2;
          ty.value = wide ? ty.value : liftY(oy.value, ty.value, tabEdge.value) - oy.value; // ต่อจากที่เห็น ไม่กระโดด
          lift.value = withTiming(0, { duration: DROP_MS });
          if (!ok || maxD.value <= TAP_SLOP || c < 0 || c === src.value || closed.value[c]) {
            // ไม่ย้ายตอนนี้ (ไม่ได้ลาก · ขั้นเดิม · ท่าถูกตัด · ชนะ/แพ้ = ถามก่อน) ⇒ กลับที่เดิม · เปลี่ยนหน้าไปแล้วที่เดิมไม่อยู่บนจอ = จางหาย
            const ask = ok && maxD.value > TAP_SLOP && c >= 0 && c !== src.value ? c : -1;
            const away = !wide && pageSv.value !== src.value;
            if (away) fade.value = withTiming(1, { duration: DROP_MS });
            else tx.value = withTiming(cardX(src.value, wide, hx.value) - ox.value, { duration: DROP_MS });
            ty.value = withTiming(away ? ty.value + 12 : 0, { duration: DROP_MS }, () => {
              scheduleOnRN(onDone, ask);
            });
            return;
          }
          if (onTab) {
            // หดเข้าชื่อขั้น
            const b = tabs.value[c];
            const mid = b ? b.x + b.w / 2 - tabX.value : fx.value + tx.value;
            suck.value = withTiming(1, { duration: DROP_MS });
            fade.value = withTiming(1, { duration: DROP_MS });
            tx.value = withTiming(mid - cardW.value / 2 - ox.value, { duration: DROP_MS });
            ty.value = withTiming(tabEdge.value - 20 - cardH.value / 2 - oy.value, { duration: DROP_MS }, () => {
              scheduleOnRN(onDone, c);
            });
            return;
          }
          // ดีลที่เพิ่งย้ายอยู่หัวขั้น (เซิร์ฟเวอร์เรียงใหม่สุดก่อน) ⇒ พาขั้นนั้นกลับบนสุดแล้ววางใบแรก
          scrollReq.value = { id: ids.value[c] ?? "", y: 0 };
          tx.value = withTiming(cardX(c, wide, hx.value) - ox.value, { duration: DROP_MS });
          ty.value = withTiming(listTop(wide) + CARD_GAP - oy.value, { duration: DROP_MS }, () => {
            scheduleOnRN(onDone, c);
          });
        }),
    [canMove, wide, active, W, hx, ids, closed, geo, scrolls, scrollReq, x0, y0, begin, tx, ty, fx, fy, maxD, over, src, ox, oy, lift, suck, fade, tabs, tabX, tabEdge, pageSv, cardW, cardH, onDone],
  );

  // ── ?demoDrag=1 (เฉพาะ __DEV__): ยกการ์ดใบแรกของหน้าที่เปิด ค้างไว้เล็งขั้น demoOver (โทรศัพท์ = ชื่อขั้นในแถบ · แท็บเล็ต = คอลัมน์) ──
  const demoDone = useRef(false);
  const ready = n > 0 && box.w > 0;
  useEffect(() => {
    if (!__DEV__ || demoOver === null || demoDone.current || !ready) return;
    demoDone.current = true;
    const to = Math.max(0, Math.min(demoOver, n - 1));
    setReach((r) => Math.max(r, to));
    const from = page;
    setTimeout(() => {
      scheduleOnUI(() => {
        "worklet";
        const g = geo.value[ids.value[from] ?? ""];
        if (!g || !g.ids.length) return;
        begin(from, 0, W.value / 2, 60);
        maxD.value = TAP_SLOP + 1;
        if (wide) {
          fx.value = ox.value + COL_W / 2;
          tx.value = cardX(to, true, hx.value) - ox.value + 6;
          ty.value = 70;
          return;
        }
        const b = tabs.value[to];
        fx.value = b ? b.x + b.w / 2 - tabX.value : fx.value;
        tx.value = 14; // แบบ DealDrag: การ์ดเยื้องขวา 14 ชิดใต้แถบ
        fx.value -= 14;
        ty.value = tabEdge.value - oy.value;
      });
    }, 1200);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ทำครั้งเดียวเมื่อจอพร้อม
  }, [demoOver, ready]);

  const perView = wide && box.w ? Math.ceil(box.w / COL_STRIDE) : 1;
  const edge = useCallback(
    (canvasY: number) => {
      tabEdge.value = tabsH.current - TAB_HIT - canvasY;
    },
    [tabEdge],
  );

  return (
    <View style={styles.fill} collapsable={false}>
      {wide ? null : (
        <StageTabs
          cols={cols}
          page={page}
          ui={ui}
          listRef={tRef}
          still={!!drag}
          onPick={(i) => (dragRef.current ? undefined : goTo(i))}
          onHeight={(h) => {
            tabsH.current = h;
            edge(topY);
          }}
        />
      )}
      {p.children}
      <GestureDetector gesture={pan} touchAction="auto">
        <View
          testID="crm.deals.canvas"
          collapsable={false}
          style={styles.fill}
          onLayout={(e: LayoutChangeEvent) => {
            const { y, width, height } = e.nativeEvent.layout; // อ่านทันที (บทเรียน build 28)
            W.value = width;
            H.value = height;
            edge(y);
            setTopY(y);
            setBox((b) => (b.w === width && b.h === height ? b : { w: width, h: height }));
          }}
        >
          {box.w ? (
            <Animated.ScrollView
              ref={hRef}
              horizontal
              pagingEnabled={!wide}
              scrollEnabled={!drag}
              onScroll={onHScroll}
              scrollEventThrottle={16}
              showsHorizontalScrollIndicator={false}
              onContentSizeChange={onRowSize}
              contentContainerStyle={wide ? styles.wideRow : undefined}
            >
              {cols.map((stage, i) => (
                <StageColumn
                  key={stage.id}
                  stage={stage}
                  index={i}
                  wide={wide}
                  w={box.w}
                  h={box.h}
                  bottomPad={p.bottomPad}
                  mounted={i >= low - 1 && i <= reach + perView}
                  dragging={!!drag}
                  liftedId={drag?.src === i ? drag.card.id : null}
                  now={now}
                  heights={heights}
                  ui={ui}
                  refreshing={p.refreshing && i === (pulled < 0 ? page : pulled)}
                  onRefresh={onPull}
                  openId={p.openId}
                  onTap={onTap}
                  onMore={p.onMore}
                />
              ))}
              {tail ? <View style={{ width: tail }} /> : null}
            </Animated.ScrollView>
          ) : null}
        </View>
      </GestureDetector>
      {drag ? <LiftedCard key={drag.card.id} ui={ui} card={drag.card} w={cw} h={drag.h} top={topY} wide={wide} now={now} /> : null}
    </View>
  );
}

/** การ์ดที่ยกอยู่ — ลอยเหนือทุกอย่างรวมแถบชื่อขั้น · แบบ DealDrag: ขนาดเท่าเดิม เอียง -2.5° เงาเข้ม */
function LiftedCard({ ui, card, w, h, top, wide, now }: { ui: DragUi; card: DealCard; w: number; h: number; top: number; wide: boolean; now: number }) {
  const { active, ox, oy, tx, ty, lift, suck, fade, overlayOn, tabEdge } = ui;
  useLayoutEffect(() => {
    // วาดเสร็จแล้วจึงซ่อนใบจริง (สองอย่างเปลี่ยนพร้อมกันบนเธรด UI)
    scheduleOnUI(() => {
      "worklet";
      overlayOn.value = 1;
      if (active.value === 1) lift.value = withTiming(1, { duration: 140 });
    });
  }, [overlayOn, lift, active]);
  const st = useAnimatedStyle(() => {
    const y = wide || active.value !== 1 ? oy.value + ty.value : liftY(oy.value, ty.value, tabEdge.value);
    return {
      opacity: overlayOn.value * (1 - fade.value),
      transform: [{ translateX: ox.value + tx.value }, { translateY: top + y }, { rotate: `${-2.5 * lift.value}deg` }, { scale: 1 - 0.7 * suck.value }],
    };
  });
  return (
    <Animated.View testID="crm.deals.lifted" pointerEvents="none" style={[styles.lifted, { width: w, height: h }, st]}>
      <DealCardView card={card} now={now} wide={wide} lifted />
    </Animated.View>
  );
}

type TabsProps = { cols: StageCol[]; page: number; ui: DragUi; listRef: AnimatedRef<Animated.ScrollView>; /** กำลังลาก = แถบไม่ขยับเอง */ still: boolean; onPick: (i: number) => void; onHeight: (h: number) => void };

/** แถบชื่อขั้นพร้อมจำนวน (.cols) — แตะเพื่อข้ามขั้น · เป็นที่วางดีลตอนลาก · เลื่อนเฉพาะเมื่อชิปที่เปิดอยู่ยังเห็นไม่เต็ม */
function StageTabs({ cols, page, ui, listRef, still, onPick, onHeight }: TabsProps) {
  const { c } = useTheme();
  const t = useCrmT();
  const { tabs, tabX, tabsW } = ui;
  const at = useRef<Record<string, Tab>>({});
  const view = useRef(0);
  const order = useRef<string[]>([]);
  order.current = cols.map((x) => x.id);
  const share = useCallback(() => {
    tabs.value = order.current.map((id) => at.current[id] ?? { x: -1000, w: 0 });
  }, [tabs]);
  useLayoutEffect(share, [cols, share]);
  const reveal = useCallback(
    (i: number, animated: boolean) => {
      const b = at.current[order.current[i] ?? ""];
      const w = view.current;
      if (!b || !w) return;
      const x = tabX.value;
      const to = b.x - TAB_PEEK < x ? b.x - TAB_PEEK : b.x + b.w + TAB_PEEK > x + w ? b.x + b.w + TAB_PEEK - w : x;
      if (to !== x) listRef.current?.scrollTo({ x: Math.max(0, to), animated });
    },
    [listRef, tabX],
  );
  useEffect(() => {
    if (!still) reveal(page, true);
  }, [page, reveal, still]);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      tabX.value = e.contentOffset.x;
    },
  });
  return (
    <View onLayout={(e) => onHeight(e.nativeEvent.layout.height)}>
      <Animated.ScrollView
        ref={listRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onContentSizeChange={(w) => {
          tabsW.value = w;
        }}
        onLayout={(e) => {
          view.current = e.nativeEvent.layout.width;
          reveal(page, false);
        }}
      >
        {cols.map((x, i) => (
          // ไม่เรียก op — เลื่อนหน้าอย่างเดียว
          <Pressable
            key={x.id}
            testID={`crm.deals.tab.${i}`}
            onPress={() => onPick(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: i === page }}
            accessibilityLabel={`${x.name} ${t("stageCount", { n: x.count })}`}
            style={styles.tabHit}
            onLayout={(e) => {
              const { x: left, width } = e.nativeEvent.layout;
              at.current[x.id] = { x: left, w: width };
              share();
              if (i === page) reveal(i, false);
            }}
          >
            <View style={[styles.tab, { backgroundColor: i === page ? c.accent : c.chip.bg }]}>
              <Text style={[styles.tabT, { color: i === page ? c.onAccent : c.chip.fg }]}>{x.kind === "OPEN" ? `${x.name} ${x.count}` : x.name}</Text>
            </View>
            <DropRing ui={ui} index={i} />
          </Pressable>
        ))}
      </Animated.ScrollView>
    </View>
  );
}

/** กรอบประรอบชื่อขั้นที่จะวาง (.drop) — เปลี่ยนบนเธรด UI ไม่รอ React */
function DropRing({ ui, index }: { ui: DragUi; index: number }) {
  const { c } = useTheme();
  const { active, over, src, maxD } = ui;
  const st = useAnimatedStyle(() => ({ opacity: active.value === 1 && maxD.value > TAP_SLOP && over.value === index && src.value !== index ? 1 : 0 }));
  return <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: c.accent }, st]} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // เผื่อ 4 รอบชิปให้กรอบประไม่ถูกขอบแถบตัด (แบบ: แถบห่างแท็บบน 14)
  tabs: { paddingHorizontal: PAGE_PAD, paddingTop: 14 - TAB_HIT, gap: 8 },
  tabHit: { paddingVertical: TAB_HIT },
  tab: { borderRadius: 14, paddingVertical: 9, paddingHorizontal: 14 },
  tabT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  ring: { position: "absolute", left: -3, right: -3, top: 0, bottom: 0, borderWidth: 2, borderStyle: "dashed", borderRadius: 17 },
  wideRow: { paddingLeft: PAGE_PAD, paddingRight: PAGE_PAD - 12 },
  lifted: { position: "absolute", left: 0, top: 0 },
});
