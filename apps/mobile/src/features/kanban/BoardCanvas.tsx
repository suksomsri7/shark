// พื้นที่บอร์ด: แถบชื่อคอลัมน์ (โทรศัพท์) · คอลัมน์ละหน้า/เรียงข้างกัน (แท็บเล็ต) · ท่าลากการ์ด
//
// ท่าลาก = Gesture.Pan().activateAfterLongPress(300) ตัวเดียวคลุมทั้งกระดาน (ไม่ใช่ตัวต่อการ์ด) แล้วหาการ์ดใต้นิ้วเองจาก Geo
//   UI thread : การ์ดลอยตามนิ้ว · หาช่องวาง · เพื่อนบ้านหลบ · เลื่อนขึ้นลง/ซ้ายขวาอัตโนมัติ · ค้างชิดขอบเปลี่ยนหน้า (useFrameCallback)
//   JS thread : 3 จังหวะเท่านั้น — ยก (วาดการ์ดลอย) · เปลี่ยนคอลัมน์ (แถบชื่อ/ช่องวาง) · วาง (เปลี่ยนข้อมูล + cards.move)
// วางแล้วไม่กระตุก: การ์ดลอยยังบังอยู่จนใบจริงวาดในที่ใหม่ (2 เฟรม) แล้วสลับกันในเฟรมเดียวด้วย overlayOn
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { scrollTo, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { BoardColumn } from "./BoardColumn";
import { CardView } from "./CardView";
import { armEdges, cardX, COL_PAD, COL_STRIDE, COL_W, CARD_GAP, EDGE_BOTTOM, EDGE_LEFT, EDGE_RIGHT, EDGE_TOP, EDGE_X, EDGE_Y, HOLD_MS, hitCard, listH, listTop, MOVE_MS, PAGE_PAD, slotAt, TAB_HIT, TAP_SLOP, useDragUi, type DragUi } from "./drag";
import type { KbCard } from "./model";
import { revealX } from "./panel";
import { useKbT } from "./strings";
import type { BoardData } from "./useBoard";

/** ค้างชิดขอบนานเท่านี้ก่อนเปลี่ยนหน้า · เปลี่ยนแล้วพักก่อนเปลี่ยนต่อ */
const DWELL_MS = 380;
const DWELL_REST_MS = 520;
/** ความเร็วเลื่อนอัตโนมัติสูงสุด (dp ต่อ ms) */
const SPEED = 0.95;
const DROP_MS = 170;
/** ชิปที่เปิดอยู่ห่างขอบแถบอย่างน้อยเท่านี้ (เห็นว่ามีคอลัมน์ข้าง ๆ) */
const TAB_PEEK = 48;

type Drag = { card: KbCard; h: number; src: number; idx: number; over: number };

export type CanvasProps = {
  data: BoardData;
  wide: boolean;
  /** ย้ายการ์ดได้ (ลาก · แตะ · คำสั่งของโปรแกรมอ่านจอ) */
  canMove: boolean;
  bottomPad: number;
  labelColors: Record<string, string>;
  people: Record<string, string>;
  refreshing: boolean;
  onRefresh: () => void;
  initialPage: number;
  onPage: (i: number) => void;
  onDragging: (on: boolean) => void;
  /** การ์ดที่เปิดอยู่ในแผงขวา */
  openId: string | null;
  /** แท็บเล็ต: แผงการ์ดบังขอบขวาอยู่เท่านี้ (0 = ไม่มี) · ที่เผื่อท้ายแถวให้เลื่อนคอลัมน์สุดท้ายพ้นแผง (คงไว้จนแผงเลื่อนออกจบ) */
  cover?: number;
  tail?: number;
  /** แตะการ์ด */
  onOpen: (cardId: string) => void;
  /** กดค้างแล้วปล่อยโดยไม่ลาก · คำสั่งของโปรแกรมอ่านจอ */
  onPick: (cardId: string) => void;
  /** วางแล้ว: คอลัมน์ปลายทาง + ลำดับ (นับหลังเอาการ์ดออก) */
  onDrop: (cardId: string, columnId: string, index: number) => void;
  setBusy: (on: boolean) => void;
  /** กดค้างที่ชื่อคอลัมน์ = เมนูของคอลัมน์ · ไม่ส่ง = ไม่มีสิทธิ์ */
  onColumn?: (columnId: string) => void;
  /** เฉพาะ __DEV__: ยกการ์ดใบแรกค้างไว้เหนือคอลัมน์นี้ (ถ่ายภาพ) */
  demoOver: number | null;
};

export function BoardCanvas(p: CanvasProps) {
  const { data, wide, canMove, demoOver } = p;
  const { columns, epoch, now } = data;
  const n = columns.length;
  const ui = useDragUi();
  const { active, overlayOn, cardId, dragEpoch, src, srcIdx, over, slot, slotY, dist, ox, oy, tx, ty, fx, fy, maxD, lift, dwell, armed, ids, geo, scrolls, scrollReq, hx, w: W, h: H } = ui;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [page, setPageState] = useState(() => Math.max(0, Math.min(p.initialPage, n - 1)));
  const [reach, setReach] = useState(page); // คอลัมน์ไกลสุดที่เคยถึง ⇒ วาดล่วงหน้า 1 หน้า วาดแล้วไม่ถอด
  // จอกว้างเปิดที่ x = 0 เสมอ ⇒ ต้องวาดตั้งแต่คอลัมน์แรก ไม่ว่าหน้าเริ่มจะเป็นคอลัมน์ไหน
  const [low, setLow] = useState(wide ? 0 : page);
  /** คอลัมน์ที่เพิ่งดึงลง — ตัวหมุนขึ้นตรงที่ดึง */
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

  // ลูก (BoardColumn) เขียน geo ใน layout effect ของรอบเดียวกัน ⇒ ลำดับคอลัมน์กับ geo เปลี่ยนพร้อมกันเสมอ
  useLayoutEffect(() => {
    ids.value = columns.map((x) => x.id);
  }, [columns, ids]);
  // ถูกถอดกลางการลาก (พับ/กางเครื่อง แบ่งจอ ข้ามเกณฑ์แท็บเล็ต) ⇒ finish() ไม่ถูกเรียก ต้องคืนสถานะให้จอเอง ไม่งั้นค้างถาวร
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

  // ── แผงการ์ดบังขอบขวา (แท็บเล็ต) ── W = ความกว้างที่เห็นจริง ⇒ เขตชิดขอบของท่าลากอยู่ที่ขอบแผง
  const still = useReducedMotion();
  const rowW = PAGE_PAD * 2 + n * COL_STRIDE - 12;
  /** ความกว้างเนื้อหาที่เครื่องวาดแล้ว — ที่เผื่อท้ายแถวต้องมาก่อน ไม่งั้นเลื่อนไปไม่ถึง */
  const drawnW = useRef(0);
  const waiting = useRef(false);
  /** ยกการ์ดขณะแผงเปิด = แผงปิด แต่ที่เผื่อท้ายแถวอยู่ต่อจนวางเสร็จ — บอร์ดเลื่อนใต้นิ้วแล้วการ์ดจะลงผิดคอลัมน์ */
  const [spare, setSpare] = useState(0);
  const room = Math.max(tail, spare);
  const slideTo = useRef(() => {});
  slideTo.current = () => {
    const { openId } = p;
    const i = cover ? columns.findIndex((x) => x.cards.some((k) => k.id === openId)) : -1;
    if (cover && i < 0) return;
    const view = box.w - cover;
    const max = Math.max(0, rowW + (cover ? tail : 0) - box.w);
    const colX = PAGE_PAD + i * COL_STRIDE;
    const x = Math.min(max, i < 0 ? hx.value : revealX(hx.value, colX, COL_W, PAGE_PAD, view));
    if (Math.abs(x - hx.value) > 1) hRef.current?.scrollTo({ x, animated: !still });
  };
  useEffect(() => {
    if (!wide || !box.w) return;
    W.value = box.w - cover;
    if (!cover && dragRef.current) {
      setSpare(tail);
      return;
    }
    // เปิด: คอลัมน์ของการ์ดที่แตะต้องไม่ถูกแผงบัง · ปิด: เลื่อนกลับเข้าขอบไปพร้อมกับแผง
    if (drawnW.current >= rowW + tail - 2) slideTo.current();
    else waiting.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- เฉพาะตอนเปิด/ปิด/เปลี่ยนการ์ด/หมุนจอ (ข้อมูลบอร์ดเปลี่ยนห้ามดึงจอผู้ใช้)
  }, [wide, box.w, cover, p.openId]);
  useEffect(() => {
    if (drag || !spare) return;
    slideTo.current(); // วางเสร็จแล้วค่อยเลื่อนกลับเข้าขอบ
    const h = setTimeout(() => setSpare(0), 400);
    return () => clearTimeout(h);
  }, [drag, spare]);
  const onRowSize = useCallback((w: number) => {
    drawnW.current = w;
    if (!waiting.current) return;
    waiting.current = false;
    slideTo.current();
  }, []);

  // ── จังหวะที่ JS ต้องรู้ ──
  const onLift = useCallback((id: string, c: number, i: number, height: number) => {
    const card = latest.current.data.columns[c]?.cards[i];
    if (card?.id !== id) {
      // ข้อมูลเปลี่ยนในเสี้ยวเวลาระหว่างเธรด UI ยก กับ JS รู้ ⇒ ลำดับที่จับไว้เป็นของชุดเก่า — ยกเลิกการยก
      scheduleOnUI(() => {
        "worklet";
        cardId.value = "";
        active.value = 0;
      });
      return;
    }
    const d: Drag = { card, h: height, src: c, idx: i, over: c };
    dragRef.current = d;
    latest.current.setBusy(true);
    latest.current.onDragging(true);
    setDrag(d);
  }, [active, cardId]);
  const onOver = useCallback(
    (c: number) => {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = { ...d, over: c };
      setDrag(dragRef.current);
      if (!latest.current.wide) setPage(c);
      else setReach((r) => Math.max(r, c));
    },
    [setPage],
  );
  const setFrame = useRef<(on: boolean) => void>(() => {});
  const finish = useCallback(() => {
    setFrame.current(false);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        scheduleOnUI(() => {
          "worklet";
          overlayOn.value = 0;
          cardId.value = "";
          active.value = 0;
        });
        if (!dragRef.current) return; // ถูกถอดไปแล้ว คืนสถานะไปแล้ว
        dragRef.current = null;
        setDrag(null);
        latest.current.onDragging(false);
        latest.current.setBusy(false);
      }),
    );
  }, [active, overlayOn, cardId]);
  const onDropped = useCallback(
    (c: number, s: number) => {
      const d = dragRef.current;
      const col = latest.current.data.columns[c];
      if (d && col && !(c === d.src && s === d.idx)) latest.current.onDrop(d.card.id, col.id, s);
      finish();
    },
    [finish],
  );
  const onReleased = useCallback(
    (held: boolean) => {
      const id = dragRef.current?.card.id;
      finish();
      if (held && id) latest.current.onPick(id);
    },
    [finish],
  );

  /** แตะครั้งเดียว · ระหว่างลาก/เพิ่งวาง ไม่นับ (เว็บยิง click ตามหลังการปล่อยเมาส์) */
  const onTap = useCallback((id: string) => {
    if (!dragRef.current) latest.current.onOpen(id);
  }, []);
  const onMovePick = useCallback((id: string) => {
    if (!dragRef.current) latest.current.onPick(id);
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
        const py = fy.value + ty.value;
        let c = over.value;
        const top = listTop(wide);
        const vh = listH(wide, H.value);
        const y = py - top;
        const arm = armEdges(armed.value, px, y, fx.value, fy.value - top, W.value, vh);
        armed.value = arm;
        const atLeft = px < EDGE_X && (arm & EDGE_LEFT) !== 0;
        const atRight = px > W.value - EDGE_X && (arm & EDGE_RIGHT) !== 0;
        if (wide) {
          const k = atLeft ? (px - EDGE_X) / EDGE_X : atRight ? (px - W.value + EDGE_X) / EDGE_X : 0;
          if (k !== 0) {
            const max = Math.max(0, PAGE_PAD * 2 + count.value * COL_STRIDE - 12 - W.value);
            const nx = Math.max(0, Math.min(max, hx.value + Math.max(-1, Math.min(1, k)) * SPEED * dt));
            if (nx !== hx.value) {
              hx.value = nx;
              scrollTo(hRef, nx, 0, false);
            }
          }
          c = Math.max(0, Math.min(count.value - 1, Math.floor((px + hx.value - PAGE_PAD) / COL_STRIDE)));
        } else {
          const dir = atLeft ? -1 : atRight ? 1 : 0;
          if (dir === 0 || c + dir < 0 || c + dir >= count.value) dwell.value = 0;
          else {
            dwell.value += dt;
            if (dwell.value >= DWELL_MS) {
              dwell.value = -DWELL_REST_MS;
              c += dir;
              pageSv.value = c;
              goal.value = c;
              scrollTo(hRef, c * W.value, 0, true);
            }
          }
        }
        if (c !== over.value) {
          over.value = c;
          slot.value = -1;
          scheduleOnRN(onOver, c);
        }
        const colId = ids.value[c] ?? "";
        const g = geo.value[colId];
        let sy = scrolls.value[colId] ?? 0;
        const kv = y < EDGE_Y && (arm & EDGE_TOP) !== 0 ? (y - EDGE_Y) / EDGE_Y : y > vh - EDGE_Y && (arm & EDGE_BOTTOM) !== 0 ? (y - vh + EDGE_Y) / EDGE_Y : 0;
        if (g && kv !== 0) {
          const max = Math.max(0, g.end + g.pad + (src.value === c ? 0 : dist.value) - vh);
          const ny = Math.max(0, Math.min(max, sy + Math.max(-1, Math.min(1, kv)) * SPEED * dt));
          if (ny !== sy) {
            sy = ny;
            scrolls.modify((v) => {
              "worklet";
              v[colId] = ny;
              return v;
            }, false);
            scrollReq.value = { id: colId, y: ny };
          }
        }
        const s = slotAt(g, src.value === c ? srcIdx.value : -1, dist.value, oy.value + ty.value - top + sy);
        if (s.slot !== slot.value) {
          const fresh = slot.value === -1;
          slot.value = s.slot;
          slotY.value = fresh ? s.y : withTiming(s.y, { duration: MOVE_MS });
        }
      },
      [wide, active, maxD, fx, fy, tx, ty, over, W, H, hx, hRef, count, dwell, pageSv, goal, slot, slotY, armed, ids, geo, scrolls, scrollReq, dist, src, srcIdx, oy, onOver],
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
      const top = g.tops[i]!;
      active.value = 1;
      overlayOn.value = 0;
      cardId.value = g.ids[i]!;
      dragEpoch.value = g.epoch;
      src.value = c;
      srcIdx.value = i;
      over.value = c;
      slot.value = i;
      slotY.value = top;
      dist.value = g.hs[i]! + CARD_GAP;
      ox.value = cardX(c, wide, hx.value);
      oy.value = listTop(wide) + top - (scrolls.value[colId] ?? 0);
      tx.value = 0;
      ty.value = 0;
      fx.value = x;
      fy.value = y;
      maxD.value = 0;
      armed.value = 0;
      dwell.value = 0;
      lift.value = 0;
      scheduleOnRN(onLift, g.ids[i]!, c, i, g.hs[i]!);
    },
    [wide, ids, geo, active, overlayOn, cardId, dragEpoch, src, srcIdx, over, slot, slotY, dist, ox, oy, hx, scrolls, armed, tx, ty, fx, fy, maxD, dwell, lift, onLift],
  );

  const x0 = useSharedValue(0);
  const y0 = useSharedValue(0);
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canMove)
        .maxPointers(1)
        .activateAfterLongPress(HOLD_MS)
        .onStart((e) => {
          "worklet";
          if (active.value !== 0) return;
          const hit = hitCard(e.x, e.y, wide, W.value, hx.value, ids.value, geo.value, scrolls.value);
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
          active.value = 2;
          const c = over.value;
          const held = maxD.value <= TAP_SLOP;
          lift.value = withTiming(0, { duration: DROP_MS });
          if (held || !ok) {
            // ไม่ได้ลาก หรือระบบตัดท่ากลางทาง ⇒ กลับที่เดิม
            over.value = src.value;
            slot.value = srcIdx.value;
            tx.value = withTiming(0, { duration: DROP_MS });
            ty.value = withTiming(0, { duration: DROP_MS }, () => {
              scheduleOnRN(onReleased, held && ok);
            });
            return;
          }
          const s = Math.max(0, slot.value);
          const yTo = listTop(wide) + slotAtY(geo.value[ids.value[c] ?? ""], slot.value, slotY.value, src.value === c ? srcIdx.value : -1, dist.value) - (scrolls.value[ids.value[c] ?? ""] ?? 0);
          tx.value = withTiming(cardX(c, wide, hx.value) - ox.value, { duration: DROP_MS });
          ty.value = withTiming(yTo - oy.value, { duration: DROP_MS }, () => {
            scheduleOnRN(onDropped, c, s);
          });
        }),
    [canMove, wide, active, W, hx, ids, geo, scrolls, x0, y0, begin, tx, ty, maxD, over, src, srcIdx, slot, slotY, dist, ox, oy, lift, onReleased, onDropped],
  );

  // ── ?demoDrag=1 (เฉพาะ __DEV__): ยกการ์ดใบแรกของหน้าที่เปิด ค้างไว้เหนือช่องที่ 2 ของคอลัมน์ demoOver ──
  const demoDone = useRef(false);
  const lifted = n > 0 && box.w > 0;
  useEffect(() => {
    if (!__DEV__ || demoOver === null || demoDone.current || !lifted) return;
    demoDone.current = true;
    const to = Math.max(0, Math.min(demoOver, n - 1));
    setReach((r) => Math.max(r, to));
    setLow((r) => Math.min(r, to));
    const from = page;
    setTimeout(() => {
      scheduleOnUI(() => {
        "worklet";
        const g = geo.value[ids.value[from] ?? ""];
        if (!g || !g.ids.length) return;
        begin(from, 0, W.value / 2, oy.value + 40);
        fy.value = oy.value + 30;
        maxD.value = TAP_SLOP + 1;
        const t = geo.value[ids.value[to] ?? ""];
        const at = t && t.tops.length > 1 ? t.tops[1]! : (t?.end ?? 0);
        if (!wide && to !== from) {
          over.value = to;
          slot.value = -1;
          pageSv.value = to;
          goal.value = to;
          scrollTo(hRef, to * W.value, 0, false);
          scheduleOnRN(onOver, to);
        }
        tx.value = wide ? cardX(to, true, hx.value) - ox.value + 6 : 0;
        if (wide) fx.value = ox.value + COL_W / 2;
        ty.value = listTop(wide) + at - 12 - oy.value;
      });
    }, 1200);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ทำครั้งเดียวเมื่อจอพร้อม
  }, [demoOver, lifted]);

  const perView = wide && box.w ? Math.ceil(box.w / COL_STRIDE) : 1;
  const cw = wide ? COL_W - COL_PAD * 2 : box.w - PAGE_PAD * 2;
  // จำนวนบนแถบ: ระหว่างลากข้ามคอลัมน์ ต้นทางลดลง 1 (แบบ BoardDrag: "รอทำ 5" · ปลายทางยังไม่เพิ่ม)
  const countOf = (i: number) => columns[i]!.cards.length - (drag && drag.src === i && drag.over !== i && columns[i]!.cards.some((x) => x.id === drag.card.id) ? 1 : 0);

  return (
    <View style={styles.fill}>
      {wide ? null : <ColumnTabs names={columns.map((x, i) => `${x.name} ${countOf(i)}`)} ids={columns.map((x) => x.id)} page={page} onPick={(i) => (drag ? undefined : goTo(i))} onColumn={p.onColumn} />}
      <GestureDetector gesture={pan} touchAction="auto">
        <View
          testID="kanban.board.canvas"
          collapsable={false}
          style={styles.fill}
          onLayout={(e: LayoutChangeEvent) => {
            const { width, height } = e.nativeEvent.layout; // อ่านทันที (บทเรียน build 28)
            W.value = width - cover;
            H.value = height;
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
              {columns.map((col, i) => (
                <BoardColumn
                  key={col.id}
                  column={col}
                  index={i}
                  epoch={epoch}
                  wide={wide}
                  w={box.w}
                  h={box.h}
                  bottomPad={p.bottomPad}
                  mounted={i >= low - 1 && i <= reach + perView}
                  canMove={canMove}
                  dragH={drag?.h ?? 0}
                  isOver={drag?.over === i}
                  isSrc={drag?.src === i}
                  shownCount={countOf(i)}
                  now={now}
                  labelColors={p.labelColors}
                  people={p.people}
                  heights={heights}
                  ui={ui}
                  refreshing={p.refreshing && i === (pulled < 0 ? page : pulled)}
                  onRefresh={onPull}
                  openId={p.openId}
                  onTap={onTap}
                  onMovePick={onMovePick}
                  onColumn={p.onColumn}
                />
              ))}
              {room ? <View style={{ width: room }} /> : null}
            </Animated.ScrollView>
          ) : null}
          {drag ? <LiftedCard key={drag.card.id} ui={ui} card={drag.card} w={cw} h={drag.h} wide={wide} now={now} labelColors={p.labelColors} person={drag.card.assigneeUserId ? p.people[drag.card.assigneeUserId] : undefined} /> : null}
        </View>
      </GestureDetector>
    </View>
  );
}

/** ขอบบนของช่องที่จะวาง — คิดจาก Geo ตรง ๆ (slotY อาจยังเล่นแอนิเมชันไม่จบ) */
function slotAtY(g: { tops: number[]; hs: number[]; first: number } | undefined, slot: number, fallback: number, skip: number, dist: number): number {
  "worklet";
  if (!g || slot < 0) return fallback;
  let at = 0;
  let end = g.first;
  for (let i = 0; i < g.tops.length; i++) {
    if (i === skip) continue;
    const t = g.tops[i]! - (skip >= 0 && i > skip ? dist : 0);
    if (at === slot) return t;
    at++;
    end = t + g.hs[i]! + CARD_GAP;
  }
  return end;
}

/** การ์ดที่ยกอยู่ — ลอยเหนือทุกคอลัมน์ · แบบ: กว้าง 322 จาก 350 (= ย่อ 0.92) เอียง -2° เงาเข้ม */
function LiftedCard({ ui, card, w, h, wide, now, labelColors, person }: { ui: DragUi; card: KbCard; w: number; h: number; wide: boolean; now: number; labelColors: Record<string, string>; person?: string }) {
  const { ox, oy, tx, ty, lift, overlayOn } = ui;
  const small = wide ? 0.04 : 0.08;
  useLayoutEffect(() => {
    // วาดเสร็จแล้วจึงซ่อนใบจริง (สองอย่างเปลี่ยนพร้อมกันบนเธรด UI)
    scheduleOnUI(() => {
      "worklet";
      overlayOn.value = 1;
      if (ui.active.value === 1) lift.value = withTiming(1, { duration: 140 });
    });
  }, [overlayOn, lift, ui]);
  const st = useAnimatedStyle(() => ({
    opacity: overlayOn.value,
    transform: [{ translateX: ox.value + tx.value }, { translateY: oy.value + ty.value }, { rotate: `${-2 * lift.value}deg` }, { scale: 1 - small * lift.value }],
  }));
  return (
    <Animated.View testID="kanban.board.lifted" pointerEvents="none" style={[styles.lifted, { width: w, height: h }, st]}>
      <CardView card={card} now={now} labelColors={labelColors} person={person} wide={wide} lifted />
    </Animated.View>
  );
}

/** แถบชื่อคอลัมน์พร้อมจำนวน (.cols) — แตะเพื่อข้ามไปคอลัมน์นั้น · เลื่อนเฉพาะเมื่อชิปที่เปิดอยู่ยังเห็นไม่เต็ม */
function ColumnTabs({ names, ids, page, onPick, onColumn }: { names: string[]; ids: string[]; page: number; onPick: (i: number) => void; onColumn?: (columnId: string) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const ref = useRef<ScrollView>(null);
  const at = useRef<Record<number, { x: number; w: number }>>({});
  const view = useRef({ x: 0, w: 0 });
  const reveal = useCallback((i: number, animated: boolean) => {
    const b = at.current[i];
    const { x, w } = view.current;
    if (!b || !w) return;
    const to = b.x - TAB_PEEK < x ? b.x - TAB_PEEK : b.x + b.w + TAB_PEEK > x + w ? b.x + b.w + TAB_PEEK - w : x;
    if (to !== x) ref.current?.scrollTo({ x: Math.max(0, to), animated });
  }, []);
  useEffect(() => reveal(page, true), [page, reveal]);
  return (
    <View>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        scrollEventThrottle={32}
        onScroll={(e) => {
          view.current.x = e.nativeEvent.contentOffset.x;
        }}
        onLayout={(e) => {
          view.current.w = e.nativeEvent.layout.width;
          reveal(page, false);
        }}
      >
        {names.map((label, i) => (
          // ไม่เรียก op — เลื่อนหน้าอย่างเดียว
          <Pressable
            key={ids[i]}
            testID={`kanban.board.tab.${i}`}
            onPress={() => onPick(i)}
            onLongPress={onColumn ? () => onColumn(ids[i]!) : undefined}
            accessibilityActions={onColumn ? [{ name: "longpress", label: t("columnMenu") }] : undefined}
            onAccessibilityAction={onColumn ? () => onColumn(ids[i]!) : undefined}
            accessibilityRole="button"
            accessibilityState={{ selected: i === page }}
            style={styles.tabHit}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              at.current[i] = { x, w: width };
              if (i === page) reveal(i, false);
            }}
          >
            <View style={[styles.tab, { backgroundColor: i === page ? c.accent : c.chip.bg }]}>
              <Text style={[styles.tabT, { color: i === page ? c.onAccent : c.chip.fg }]}>{label}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tabs: { paddingHorizontal: PAGE_PAD, paddingTop: 14 - TAB_HIT, gap: 8 },
  tabHit: { paddingVertical: TAB_HIT },
  tab: { borderRadius: 14, paddingVertical: 9, paddingHorizontal: 14 },
  tabT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  wideRow: { paddingLeft: PAGE_PAD, paddingRight: PAGE_PAD - 12 },
  lifted: { position: "absolute", left: 0, top: 0 },
});
