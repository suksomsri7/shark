// ตัวจัดวางของ React Native จริง (Yoga จาก apps/mobile/node_modules/react-native/ReactCommon/yoga คอมไพล์ด้วย g++ ของเครื่อง) — ใช้ใน kanban-k7d-logic.mjs
//   เหตุ: ภาพ Expo web ใช้ตัวจัดวางของเบราว์เซอร์ ซึ่งปัดเศษคนละแบบ จับ "ตารางวันแถวละ 6 ช่อง" ไม่ได้
//   จอ → ต้นไม้: รัน component จริงด้วยตัวแทนของ react-native (View/Pressable/Text = กล่อง + สไตล์) → Yoga ตั้งค่าแบบเดียวกับ Fabric (YGErrataAll · ไม่ใช้ค่าเริ่มของเว็บ · ปัดตามความหนาแน่นจอ)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CPP = String.raw`
#include <yoga/Yoga.h>
#include <cstdio>
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <vector>
using namespace std;
static float num(const string& v) { return stof(v); }
static bool pct(const string& v) { return v.back() == '%'; }
static void put(YGNodeRef n, const string& k, const string& v) {
  static const map<string, YGEdge> E = {{"", YGEdgeAll}, {"Left", YGEdgeLeft}, {"Right", YGEdgeRight}, {"Top", YGEdgeTop}, {"Bottom", YGEdgeBottom}, {"Horizontal", YGEdgeHorizontal}, {"Vertical", YGEdgeVertical}};
  static const map<string, YGAlign> A = {{"center", YGAlignCenter}, {"flex-start", YGAlignFlexStart}, {"flex-end", YGAlignFlexEnd}, {"stretch", YGAlignStretch}};
  static const map<string, YGJustify> J = {{"center", YGJustifyCenter}, {"flex-start", YGJustifyFlexStart}, {"flex-end", YGJustifyFlexEnd}, {"space-between", YGJustifySpaceBetween}};
  if (k == "width") pct(v) ? YGNodeStyleSetWidthPercent(n, num(v)) : YGNodeStyleSetWidth(n, num(v));
  else if (k == "height") pct(v) ? YGNodeStyleSetHeightPercent(n, num(v)) : YGNodeStyleSetHeight(n, num(v));
  else if (k == "minWidth") YGNodeStyleSetMinWidth(n, num(v));
  else if (k == "minHeight") YGNodeStyleSetMinHeight(n, num(v));
  else if (k == "flex") YGNodeStyleSetFlex(n, num(v));
  else if (k == "flexGrow") YGNodeStyleSetFlexGrow(n, num(v));
  else if (k == "flexShrink") YGNodeStyleSetFlexShrink(n, num(v));
  else if (k == "flexBasis") pct(v) ? YGNodeStyleSetFlexBasisPercent(n, num(v)) : YGNodeStyleSetFlexBasis(n, num(v));
  else if (k == "flexDirection") YGNodeStyleSetFlexDirection(n, v == "row" ? YGFlexDirectionRow : YGFlexDirectionColumn);
  else if (k == "flexWrap") YGNodeStyleSetFlexWrap(n, v == "wrap" ? YGWrapWrap : YGWrapNoWrap);
  else if (k == "alignItems") YGNodeStyleSetAlignItems(n, A.at(v));
  else if (k == "justifyContent") YGNodeStyleSetJustifyContent(n, J.at(v));
  else if (k == "gap") YGNodeStyleSetGap(n, YGGutterAll, num(v));
  else if (k == "rowGap") YGNodeStyleSetGap(n, YGGutterRow, num(v));
  else if (k == "columnGap") YGNodeStyleSetGap(n, YGGutterColumn, num(v));
  else if (k == "borderWidth") YGNodeStyleSetBorder(n, YGEdgeAll, num(v));
  else if (k.rfind("padding", 0) == 0) YGNodeStyleSetPadding(n, E.at(k.substr(7)), num(v));
  else if (k.rfind("margin", 0) == 0) YGNodeStyleSetMargin(n, E.at(k.substr(6)), num(v));
  else throw runtime_error("unknown style " + k);
}
static YGConfigRef cfg;
static YGNodeRef read(vector<YGNodeRef>& all) {
  string line; getline(cin, line);
  stringstream s(line); int kids; s >> kids;
  YGNodeRef n = YGNodeNewWithConfig(cfg); all.push_back(n);
  string k, v; while (s >> k >> v) put(n, k, v);
  for (int i = 0; i < kids; i++) YGNodeInsertChild(n, read(all), i);
  return n;
}
int main() {
  string line;
  while (getline(cin, line)) {
    stringstream s(line); float scale, w; s >> scale >> w;
    cfg = YGConfigNew(); YGConfigSetUseWebDefaults(cfg, false); YGConfigSetErrata(cfg, YGErrataAll); YGConfigSetPointScaleFactor(cfg, scale);
    vector<YGNodeRef> all; YGNodeRef root = read(all);
    YGNodeStyleSetWidth(root, w);
    YGNodeCalculateLayout(root, w, YGUndefined, YGDirectionLTR);
    for (auto n : all) printf("%.4f,%.4f,%.4f,%.4f ", YGNodeLayoutGetLeft(n), YGNodeLayoutGetTop(n), YGNodeLayoutGetWidth(n), YGNodeLayoutGetHeight(n));
    printf("\n"); YGNodeFreeRecursive(root); YGConfigFree(cfg);
  }
}`;

/** สไตล์ที่ไม่มีผลต่อตำแหน่ง — คีย์อื่นที่ตัวรันไม่รู้จัก = โยน (ไม่ปล่อยให้ข้อสอบเขียวเพราะข้ามสไตล์) */
const PAINT = /^(color|backgroundColor|opacity|border\w*Color|border\w*Radius|shadow\w*|elevation|boxShadow|font\w+|lineHeight|textAlign|textDecorationLine)$/;
const flat = (s) => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : s && typeof s === "object" ? s : {});

/** คอมไพล์ครั้งเดียวต่อการรัน (~15 วิ) · คืน layout(tree, width, scale) → ต้นไม้เดิมที่มี x y w h (ตำแหน่งนับจากตัวแม่) */
export function yoga(mobile) {
  const src = join(mobile, "node_modules/react-native/ReactCommon/yoga");
  const dir = mkdtempSync(join(tmpdir(), "kyoga-"));
  const files = readdirSync(join(src, "yoga"), { recursive: true }).filter((f) => f.endsWith(".cpp")).map((f) => join(src, "yoga", f));
  writeFileSync(join(dir, "main.cpp"), CPP);
  execFileSync("g++", ["-std=c++20", "-O0", `-I${src}`, join(dir, "main.cpp"), ...files, "-o", join(dir, "yoga")], { stdio: ["ignore", "ignore", "inherit"] });
  const layout = (tree, width, scale) => {
    const lines = [`${scale} ${width}`], all = [];
    const walk = (n) => {
      all.push(n);
      const st = Object.entries(n.style).filter(([k, v]) => v !== undefined && !PAINT.test(k));
      lines.push([n.kids.length, ...st.flat()].join(" "));
      n.kids.forEach(walk);
    };
    walk(tree);
    const out = execFileSync(join(dir, "yoga"), { input: lines.join("\n") + "\n", encoding: "utf8" }).trim().split(" ");
    if (out.length !== all.length) throw new Error(`Yoga ตอบ ${out.length} กล่อง ควรเป็น ${all.length}`);
    const at = new Map(all.map((n, i) => { const [x, y, w, h] = out[i].split(",").map(Number); return [n, { x, y, w, h }]; }));
    const put = (n) => ({ ...n, ...at.get(n), kids: n.kids.map(put) });
    return put(tree);
  };
  return { layout, close: () => rmSync(dir, { recursive: true, force: true }) };
}

/** รัน component จริง (ไม่มี state) เป็นต้นไม้ของกล่อง: { id, style, kids, props } · Text = กล่องสูงเท่าบรรทัด กว้างพอดีคำ */
export async function screenTree({ build, src, mobile, entry }) {
  const STUB = {
    "react-native": "export const View = 'View', Pressable = 'Pressable', ScrollView = 'ScrollView'; export const StyleSheet = { create: (x) => x, flatten: (x) => x };",
    "@/src/components/ui/text": "export const Text = 'Text';",
    "@/src/i18n": "export const useLang = () => 'th';",
    "@/src/theme/index": "const any = new Proxy({}, { get: (_, k) => (k === 'toString' || k === Symbol.toPrimitive ? () => '#000' : any) }); export const useTheme = () => ({ c: any }); export const shadow = () => ({});",
    "react/jsx-runtime": "export const Fragment = 'Fragment'; export const jsx = (type, props) => ({ type, props }); export const jsxs = jsx;",
  };
  const dir = mkdtempSync(join(tmpdir(), "ktree-"));
  await build({
    entryPoints: [join(src, entry)], bundle: true, format: "cjs", platform: "node", outfile: join(dir, "t.cjs"), logLevel: "error", jsx: "automatic",
    plugins: [{ name: "stub", setup(b) {
      b.onResolve({ filter: /./ }, (a) => (a.path in STUB ? { path: a.path, namespace: "stub" } : null));
      b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path] }));
      b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(mobile, a.path.slice(2) + ".ts") }));
    } }],
  });
  const M = createRequire(join(dir, "x.js"))(join(dir, "t.cjs"));
  rmSync(dir, { recursive: true, force: true });
  const walk = (e) => {
    if (e === null || e === undefined || typeof e === "boolean") return [];
    if (Array.isArray(e)) return e.flatMap(walk);
    if (typeof e !== "object") throw new Error(`ตัวหนังสือนอก Text: ${e}`);
    if (e.type === "Fragment") return walk(e.props.children);
    if (typeof e.type === "function") return walk(e.type(e.props));
    const style = flat(e.props.style), { children, style: _, ...props } = e.props;
    if (e.type === "Text") { const text = [children].flat(9).join(""); return [{ type: "Text", props, text, style: { ...style, width: text.length * (style.fontSize ?? 14) * 0.6, height: style.lineHeight ?? Math.ceil((style.fontSize ?? 14) * 1.4) }, kids: [] }]; }
    return [{ type: e.type, id: props.testID, props, style, kids: walk(children) }];
  };
  return { M, tree: (type, props) => walk({ type, props })[0] };
}
