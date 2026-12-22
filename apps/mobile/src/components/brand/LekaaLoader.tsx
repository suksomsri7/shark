// โลโก้ Lekaa = เครื่องหมาย + สี่กลีบ (22 ธ.ค. 2026 · เจ้าของเลือกแบบ D แทนตัว L · ภาพร่าง /root/mockups/lekaa-plus)
//   LekaaLoader kind="chase" (เอฟเฟกต์ 1 "วิ่งวน")  = กำลังโหลดทุกจุด — สว่างไล่ทีละกลีบตามเข็ม รอบละ 1.6 วิ
//   LekaaLoader kind="spin"  (เอฟเฟกต์ 3 "หมุนรวม") = จอเปิดแอป + เลขากำลังทำงาน — หุบเข้า หมุนหนึ่งรอบ ดีดออก รอบละ 2.2 วิ
//   ท่าทาง = สูตรเดียวกับ fx.html ของภาพร่าง (หน่วย: กล่อง 230 จุดศูนย์กลาง 0,0) · วาดด้วย View ล้วน (ไม่ใช้ svg) ⇒ เล็ก/ใหญ่คมเท่ากัน
// `progress` (0..1) = เฟรมนิ่ง (QC) · ระบบตั้ง "ลดการเคลื่อนไหว" = โลโก้นิ่งเต็มสี
import { useEffect } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";

export type LoaderKind = "chase" | "spin";
/** กลีบ บน · ขวา · ล่าง · ซ้าย (ชุดสีเดิมของโลโก้) */
export const PETALS = ["#4FCDEE", "#7C66EA", "#DA33E6", "#5E8DEA"] as const;
export const LOADER_MS: Record<LoaderKind, number> = { chase: 1600, spin: 2200 };
const BOX = 230;
const W = 44; // ความหนากลีบ
const R = 26; // ระยะจากศูนย์กลางถึงโคนกลีบ
const LEN = 78; // ความยาวกลีบ

type Pose = { r: number; len: number; o: number };
const cl = (x: number) => {
  "worklet";
  return Math.max(0, Math.min(1, x));
};
const inOut = (v: number) => {
  "worklet";
  const x = cl(v);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const outBack = (v: number) => {
  "worklet";
  const x = cl(v);
  return 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
};
/** ท่าของกลีบที่ i ณ เวลา p (0..1) */
function petalPose(kind: LoaderKind, i: number, p: number): Pose {
  "worklet";
  if (kind === "chase") {
    const x = (p - i / 4 + 1) % 1;
    const k = Math.pow(1 - x, 2.2) * (1 - Math.exp(-x * 40));
    return { r: R + 7 * k, len: LEN, o: 0.22 + 0.78 * k };
  }
  const k = p < 0.52 ? inOut(p / 0.28) : 1 - outBack((p - 0.52) / 0.36);
  return { r: R - 16 * k, len: LEN - 34 * k, o: 1 };
}
const turn = (kind: LoaderKind, p: number) => {
  "worklet";
  return kind === "spin" ? 360 * inOut((p - 0.08) / 0.72) : 0;
};

/** กรอบของกลีบ: กล่องเต็มที่หมุน i×90° แล้ววางกลีบชี้ขึ้น */
const arm = (size: number, i: number): ViewStyle => ({ position: "absolute", width: size, height: size, transform: [{ rotate: `${i * 90}deg` }] });
const petal = (size: number, i: number, pose: Pose): ViewStyle => {
  "worklet";
  const u = size / BOX;
  return { position: "absolute", left: (size - W * u) / 2, width: W * u, height: pose.len * u, top: size / 2 - (pose.r + pose.len) * u, borderRadius: (W * u) / 2, backgroundColor: PETALS[i], opacity: pose.o };
};

function MovingPetal({ i, size, kind, t }: { i: number; size: number; kind: LoaderKind; t: SharedValue<number> }) {
  const st = useAnimatedStyle(() => petal(size, i, petalPose(kind, i, t.value)));
  return (
    <View style={arm(size, i)}>
      <Animated.View style={st} />
    </View>
  );
}

function Still({ size, kind, p }: { size: number; kind?: LoaderKind; p?: number }) {
  return (
    <View style={{ width: size, height: size, transform: [{ rotate: `${kind ? turn(kind, p ?? 0) : 0}deg` }] }}>
      {PETALS.map((col, i) => (
        <View key={col} style={arm(size, i)}>
          <View style={petal(size, i, kind ? petalPose(kind, i, p ?? 0) : { r: R, len: LEN, o: 1 })} />
        </View>
      ))}
    </View>
  );
}

export function LekaaLoader({
  size = 72,
  kind = "chase",
  progress,
  style,
  testID = "lekaa-loader",
  label = "Loading",
}: {
  size?: number;
  kind?: LoaderKind;
  /** 0..1 เฟรมนิ่ง (QC) */
  progress?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  label?: string;
}) {
  const reduce = useReducedMotion();
  const still = typeof progress === "number" || reduce;
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: LOADER_MS[kind], easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [still, kind, t]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn(kind, t.value)}deg` }] }));
  return (
    <View testID={testID} accessibilityRole="progressbar" accessibilityLabel={label} style={[{ width: size, height: size }, style]}>
      {typeof progress === "number" ? (
        <Still size={size} kind={kind} p={((progress % 1) + 1) % 1} />
      ) : reduce ? (
        <Still size={size} />
      ) : (
        <Animated.View style={[{ width: size, height: size }, spin]}>
          {PETALS.map((col, i) => (
            <MovingPetal key={col} i={i} size={size} kind={kind} t={t} />
          ))}
        </Animated.View>
      )}
    </View>
  );
}

/** โลโก้นิ่ง — หัวแผ่น/ปุ่ม Lekaa · ต่อจาก splash ของเครื่องตอนเปิดแอป */
export function LekaaLogo({ size = 72, style, testID }: { size?: number; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <View testID={testID} style={[{ width: size, height: size }, style]}>
      <Still size={size} />
    </View>
  );
}
