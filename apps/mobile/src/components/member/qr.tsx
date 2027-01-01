// QR ของรหัสรับของ — วาดด้วย View ล้วน (ไม่เพิ่ม native module/ไลบรารี) · รองรับข้อความสั้น ≤ 42 ไบต์ (รุ่น 1–3 ระดับ M · รหัสรับของ = 16 ตัว)
// ยาวกว่านั้น = ไม่วาด (จอมีรหัสตัวอักษรให้พิมพ์อยู่แล้ว)
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";

const SPEC = [
  { size: 21, data: 16, ec: 10, align: 0 },
  { size: 25, data: 28, ec: 16, align: 18 },
  { size: 29, data: 44, ec: 26, align: 22 },
];
const FORMAT_M0 = 0b101010000010010; // ระดับ M · หน้ากาก 0

function gfMul(a: number, b: number): number {
  let r = 0;
  for (let i = 7; i >= 0; i--) {
    r = (r << 1) ^ ((r >>> 7) * 0x11d);
    r ^= ((b >>> i) & 1) * a;
  }
  return r & 0xff;
}
function ecOf(data: number[], n: number): number[] {
  const gen = new Array<number>(n).fill(0);
  gen[n - 1] = 1;
  let root = 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) gen[j] = gfMul(gen[j]!, root) ^ (j + 1 < n ? gen[j + 1]! : 0);
    root = gfMul(root, 2);
  }
  const rem = new Array<number>(n).fill(0);
  for (const b of data) {
    const f = b ^ rem.shift()!;
    rem.push(0);
    gen.forEach((g, i) => (rem[i] = rem[i]! ^ gfMul(g, f)));
  }
  return rem;
}

/** ตารางจุด (true = ดำ) · ข้อความว่าง ไม่ใช่ ASCII หรือยาวเกิน = null */
export function qrMatrix(text: string): boolean[][] | null {
  if (!text || !/^[\x20-\x7e]+$/.test(text)) return null;
  const spec = SPEC.find((s) => text.length <= s.data - 2);
  if (!spec) return null;
  const { size: n, align } = spec;
  // ข้อมูล: โหมดไบต์ (0100) + ความยาว 8 บิต + ตัวอักษร + ปิดท้าย + เติมเต็ม
  let bits = `0100${text.length.toString(2).padStart(8, "0")}${Array.from(text, (ch) => ch.charCodeAt(0).toString(2).padStart(8, "0")).join("")}0000`;
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, "0");
  const data = (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)).slice(0, spec.data);
  for (let i = 0; data.length < spec.data; i++) data.push(i % 2 === 0 ? 0xec : 0x11);
  const code = [...data, ...ecOf(data, spec.ec)];

  const m = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const fixed = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const put = (x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    m[y]![x] = on;
    fixed[y]![x] = true;
  };
  for (let i = 0; i < n; i++) (put(6, i, i % 2 === 0), put(i, 6, i % 2 === 0));
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]] as const)
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      put(cx + dx, cy + dy, d !== 2 && d !== 4);
    }
  if (align) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) put(align + dx, align + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  const f = (i: number) => ((FORMAT_M0 >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) put(8, i, f(i));
  put(8, 7, f(6));
  put(8, 8, f(7));
  put(7, 8, f(8));
  for (let i = 9; i < 15; i++) put(14 - i, 8, f(i));
  for (let i = 0; i < 8; i++) put(n - 1 - i, 8, f(i));
  for (let i = 8; i < 15; i++) put(8, n - 15 + i, f(i));
  put(8, n - 8, true);

  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++) {
      const x = right - j;
      const y = ((right + 1) & 2) === 0 ? n - 1 - v : v;
      if (fixed[y]![x]) continue;
      const bit = i < code.length * 8 ? ((code[i >>> 3]! >>> (7 - (i & 7))) & 1) === 1 : false;
      m[y]![x] = bit !== ((x + y) % 2 === 0);
      i++;
    }
  }
  return m;
}

// ดำบนขาวเสมอ ไม่ตามธีม: กล้อง/เครื่องสแกนหลายรุ่นอ่าน QR กลับสีไม่ได้
const INK = "#000000";
const PAPER = "#ffffff";

export function QrView({ value, size = 200, label, testID }: { value: string; size?: number; label: string; testID: string }) {
  const m = useMemo(() => qrMatrix(value), [value]);
  if (!m) return null;
  const cell = Math.floor(size / (m.length + 8)); // ขอบขาว 4 ช่องต่อด้าน
  const side = cell * m.length;
  return (
    <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.paper, { padding: cell * 4 }]}>
      <View style={{ width: side, height: side }}>
        {m.flatMap((row, y) => {
          const out = [];
          for (let x = 0; x < row.length; x++) {
            if (!row[x]) continue;
            let w = 1;
            while (row[x + w]) w++;
            out.push(<View key={`${y}-${x}`} style={{ position: "absolute", left: x * cell, top: y * cell, width: w * cell, height: cell, backgroundColor: INK }} />);
            x += w;
          }
          return out;
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ paper: { backgroundColor: PAPER, alignSelf: "center", borderRadius: 16 } });
