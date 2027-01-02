// ข้อสอบตรรกะของจอ CRM (C3 + C4 + C5 ส่วน ก) — ไม่มีแอป ไม่มีเครือข่าย · รันจากที่ไหนก็ได้: node apps/mobile/src/features/crm/__logic__/crm-c3-logic.mjs
//   รวมโมดูลล้วนของ features/crm ในหน่วยความจำด้วย esbuild ที่มากับรีโป (ไม่เขียนไฟล์ ไม่เพิ่มไลบรารี)
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CRM = dirname(dirname(fileURLToPath(import.meta.url)));
const MOBILE = join(CRM, "../../..");
const PNPM = join(MOBILE, "../../node_modules/.pnpm");
const { build } = await import(pathToFileURL(join(PNPM, readdirSync(PNPM).filter((x) => x.startsWith("esbuild@")).sort().pop(), "node_modules/esbuild/lib/main.js")).href);
const STUBS = {
  "@/src/i18n": "export const useLang=()=>'th'; export const getLang=()=>'th';",
  "@/src/api/client": "export class ApiError extends Error{constructor(status,code,detail){super(code);Object.assign(this,{status,code,detail})}}; export const BASE_URL=''; export const api=async()=>({});",
  "@/src/lib/session": "export const getToken=async()=>null;",
  react: "const no=()=>{throw new Error('react')}; export const useCallback=(f)=>f; export {no as useEffect,no as useMemo,no as useRef,no as useState};",
  "expo-router": "export const useFocusEffect=()=>{throw new Error('expo-router')};",
};
const out = await build({
  stdin: { contents: ["dealsStore", "dealStore", "model", "wire", "net", "format", "geometry", "drafts", "bus", "whose", "useBar", "strings", "api", "pagedSearch", "entityStore", "todayStore", "callStore", "leadFlow", "customers", "todayCount", "consent", "consentDesk", "consentSheet", "editForm", "callInvite", "entityAct", "sheetSend", "useSend", "remember", "search", "timeline", "dealMenu", "dealMoney", "dealEdit", "dealAct", "dealCmd", "viewerCan", "approvals", "expected", "boardSummary", "companyFlow", "erase"].map((x) => `export * as ${x} from ${JSON.stringify(join(CRM, `${x}.ts`))};`).join("\n"), resolveDir: CRM },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  logLevel: "error",
  plugins: [
    {
      name: "app",
      setup(b) {
        b.onResolve({ filter: /^(@\/|react$|expo-router$)/ }, (a) => {
          if (a.path in STUBS) return { path: a.path, namespace: "stub" };
          const f = join(MOBILE, `${a.path.slice(2)}.ts`);
          return { path: existsSync(f) ? f : `${f}x` };
        });
        b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUBS[a.path] }));
      },
    },
  ],
});
const m = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString("base64")}`);
/** ซอร์สที่ตัดคอมเมนต์ออกแล้ว — ข้อความที่เหลืออยู่แค่ในคอมเมนต์ต้องไม่ทำให้ข้อสอบผ่าน (ข้อความในเครื่องหมายคำพูดคงเดิม) */
const bare = (x) => x.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_, text) => text ?? "");
const src = (f) => bare(readFileSync(join(CRM, f), "utf8"));
const { DealsStore } = m.dealsStore, { DealStore } = m.dealStore, { missingOf, dialable, systemTitle, startOf } = m.wire;
let n=0; const ok=(s)=>{n++;console.log("ok",s)};
const err=(status,code,hint)=>Object.assign(new Error(code),{status,code,hint});
const tick=()=>new Promise(r=>setTimeout(r,0));
const card=(id,kind="OPEN")=>({id,title:id,who:"",valueSatang:100,owner:null,stalledAt:null,nextAt:null,kind});
const S=(id,kind,cards)=>({id,name:id,kind,count:cards.length,sumSatang:cards.length*100,cards});
function rig(server){ const log=[],notes=[],asks=[],late=[],hid={on:false}; let k=0;
 const st=new DealsStore({ board:async()=>{log.push("board");return {pipelineId:"p",whose:"mine",canTeam:false,cols:structuredClone(server.cols)}}, send:async(id,b,key)=>{log.push(["move",id,b,key]);return server.move(id,b)}, missingOf, newKey:()=>"k"+ ++k, nowMs:()=>0, sleep:async()=>{}, onData(){}, onNotice:x=>notes.push(x), onAsk:x=>asks.push(x), onLoadError(){}, onShown(){}, hidden:()=>hid.on, onLate:x=>late.push(x), onWritten(){log.push("written")} });
 return {st,log,notes,asks,late,hid}; }
const srv=()=>{const o={cols:[S("a","OPEN",[card("1"),card("2")]),S("b","OPEN",[card("3")]),S("won","WON",[card("9","WON")]),S("lost","LOST",[])]}; o.move=(id,b)=>{o.cols=m.model.placeDeal(o.cols,id,b.stageId).map(x=>({...x,sumSatang:x.count*100}))}; return o;};
const where=(st,id)=>m.model.locate(st.data.cols,id)?.stage.id;
{ const s=srv(), r=rig(s); await r.st.live.load(); r.st.move("1","b"); assert.equal(where(r.st,"1"),"b"); assert.equal(r.st.data.cols[0].sumSatang,null); assert.equal(r.st.data.cols[1].cards[0].id,"1"); await tick();await tick();await tick(); assert.equal(r.st.data.cols[1].sumSatang,200); assert.equal(r.notes[0].kind,"moved"); r.st.moves.undo(r.notes[0].undo); r.st.moves.undo(r.notes[0].undo); assert.equal(where(r.st,"1"),"a"); await tick();await tick(); assert.equal(r.log.filter(x=>x[0]==="move").length,2); ok("move + server sum + undo once"); }
{ const s=srv(), r=rig(s); await r.st.live.load(); s.move=()=>{throw err(422,"validation")}; r.st.move("1","b"); await tick();await tick();await tick(); assert.equal(where(r.st,"1"),"a"); assert.equal(r.notes.at(-1).kind,"failed"); ok("rejected -> rollback + message"); }
{ const s=srv(), r=rig(s); await r.st.live.load(); r.st.move("1","won"); r.st.move("1","lost"); r.st.move("9","a"); await tick(); assert.equal(r.asks.length,2); assert.equal(r.log.filter(x=>x[0]==="move").length,0); assert.equal(where(r.st,"1"),"a"); assert.equal(where(r.st,"9"),"won"); ok("won/lost ask first, closed deals never sent"); const a=r.asks[1]; assert.equal(await r.st.moves.confirm(a,{lostReasonId:"x"},"K"),"done"); await tick(); assert.equal(where(r.st,"1"),"lost"); assert.deepEqual(r.log.find(x=>x[0]==="move")[2],{stageId:"lost",lostReasonId:"x"}); assert.equal(r.notes.at(-1).kind,"closed"); assert.equal(r.notes.at(-1).undo,undefined); ok("confirm lost, no undo"); }
{ const s=srv(), r=rig(s); await r.st.live.load(); const real=s.move; s.move=(id,b)=>{ if(!b.requireFieldsValues) throw err(409,"stage_requirements","missing: expectedCloseAt, LINES"); real(id,b)}; r.st.move("1","b"); await tick();await tick();await tick(); assert.equal(where(r.st,"1"),"a"); assert.deepEqual(r.asks[0].need,["expectedCloseAt","LINES"]); await r.st.moves.confirm(r.asks[0],{requireFieldsValues:{x:1}},"K"); await tick(); assert.equal(where(r.st,"1"),"b"); ok("stage_requirements -> need -> resend");
 s.move=(id,b)=>{ if(!b.requireFieldsValues) throw err(409,"stage_requirements","missing: q"); }; r.st.move("2","lost"); assert.equal(await r.st.moves.confirm(r.asks.at(-1),{lostReasonId:"z"},"K2"),"need"); assert.equal(r.asks.at(-1).extra.lostReasonId,"z"); ok("lost + need keeps reason"); }
{ const s=srv(), r=rig(s); await r.st.live.load(); s.move=()=>{throw err(403,"scope_missing")}; r.st.move("1","b"); r.st.move("2","b"); await tick();await tick();await tick();await tick(); assert.equal(r.st.data.canMove,false); assert.equal(r.log.filter(x=>x[0]==="move").length,1); assert.equal(r.notes.filter(x=>x.kind==="denied").length,1); assert.equal(where(r.st,"2"),"a"); ok("403 scope_missing turns dragging off once"); }
{ const s=srv(), r=rig(s); await r.st.live.load(); r.st.live.setBusy(true); r.st.move("1","b"); assert.equal(where(r.st,"1"),"b"); await tick();await tick(); assert.equal(r.notes.length,0); r.st.live.setBusy(false); await tick();await tick(); assert.equal(r.notes[0].kind,"moved"); assert.equal(where(r.st,"1"),"b"); ok("drop draws while busy, notice after"); }
{ const log=[],notes=[],late=[]; let fail=false; let tasks=[{id:"t1",title:"x",at:null},{id:"t2",title:"y",at:null}]; const deal={id:"d",title:"D",stageId:"a",stages:[{id:"a",name:"a",kind:"OPEN"},{id:"b",name:"b",kind:"OPEN"}],contact:{id:"c",name:"c"}};
 const st=new DealStore({open:async()=>({deal:{...deal},tasks:[...tasks]}),send:async(i,b)=>{log.push("mv");deal.stageId=b.stageId},complete:async id=>{log.push(id); if(fail)throw err(422,"validation"); tasks=tasks.filter(x=>x.id!==id)},note:async()=>{log.push("note")},missingOf,isDenied:e=>e.code==="scope_missing",newKey:()=>"k",nowMs:()=>0,sleep:async()=>{},onData(){},onNotice:x=>notes.push(x),onAsk(){},onLoadError(){},onWritten(){},hidden:()=>false,onLate:(w,t)=>late.push([w,t]),onLateMove(){},onGone(){}});
 await st.live.load(); st.tick("t1"); assert.ok(st.data.done.has("t1")); assert.deepEqual(log,[]); st.untick(); assert.ok(!st.data.done.has("t1")); st.commitTick(); assert.deepEqual(log,[]); ok("tick then undo sends nothing");
 st.tick("t1"); st.tick("t2"); await tick();await tick(); assert.deepEqual(log,["t1"]); assert.ok(st.data.done.has("t2")); st.commitTick(); await tick();await tick();await tick(); assert.deepEqual(log,["t1","t2"]); assert.equal(st.data.tasks.length,0); ok("second tick commits first");
 tasks=[{id:"t3",title:"z",at:null}]; await st.live.load(); fail=true; st.tick("t3"); st.commitTick(); st.live.alive=false; await tick();await tick(); assert.deepEqual(late,[["tick","D"]]); ok("late failure reported");
 st.live.alive=true; st.move("b"); assert.equal(st.data.deal.stageId,"b"); await tick();await tick();await tick(); assert.equal(st.data.deal.stageId,"b"); ok("detail optimistic move"); }
{ const f=m.format; assert.equal(f.dealChip({kind:"OPEN",stalledAt:null,nextAt:"2026-12-25T07:00:00Z"},Date.parse("2026-12-25T03:00:00Z"),"en",false).text,"Today 14:00"); assert.equal(f.money(9600000),"฿96,000"); assert.equal(f.money(123456789),"฿1,234,567.89"); assert.equal(f.money(5),"฿0.05"); assert.equal(f.typedBaht("๑2500.567"),"12,500.56"); assert.equal(f.satangOf("12,500.5"),1250050); assert.equal(f.satangOf(""),null); assert.equal(f.satangOf("0.07"),7);
 const now=Date.parse("2026-12-25T03:00:00Z"); assert.equal(f.dealChip({kind:"OPEN",stalledAt:null,nextAt:"2026-12-25T07:00:00Z"},now,"th",false).text,"นัด วันนี้ 14:00"); assert.equal(f.dealChip({kind:"OPEN",stalledAt:null,nextAt:"2026-12-24T07:00:00Z"},now,"th",true).text,"เลย 1 วัน"); assert.equal(f.dealChip({kind:"OPEN",stalledAt:"2026-12-16T00:00:00Z",nextAt:null},now,"th",true).text,"นิ่ง 9 วัน"); assert.equal(f.dayText("2026-12-30",now,"th"),"30 ธ.ค."); assert.equal(f.dayText("2027-01-02",now,"th"),"2 ม.ค. 2570"); ok("format"); }
{ assert.equal(dialable("xxxxxxx123"),null); assert.equal(dialable("081-234-5678"),"0812345678"); assert.equal(dialable("+66 81 234"),"+6681234"); assert.equal(dialable(null),null); assert.equal(systemTitle("CRM (ลูกค้า/ดีล)"),"CRM"); assert.equal(systemTitle("ขายทริป"),"ขายทริป"); assert.equal(startOf([{id:"p",isDefault:true,archivedAt:null,stages:[{id:"2",name:"B",kind:"OPEN",sortOrder:2},{id:"1",name:"A",kind:"OPEN",sortOrder:1}]}],null).stage,"A"); assert.equal(m.model.initialOf("คุณมานพ ศรีสุข"),"ม"); assert.equal(m.model.initialOf("เจน"),"จ"); assert.deepEqual(missingOf({}),[]); ok("wire"); }
{ const g=m.geometry; const E=-53; assert.equal(g.nearTabs(10,-10,40,E),false); assert.equal(g.nearTabs(10,-50,40,E),true); assert.equal(g.nearTabs(-300,-10,40,E),false); assert.equal(g.nearTabs(300,-200,340,E),false); assert.equal(g.nearTabs(300,-360,340,E),true); assert.equal(g.liftY(10,-200,E),E+g.TAB_CLEAR); assert.equal(g.liftY(-90,0,E),-90); assert.equal(g.tabAt([{x:20,w:100},{x:128,w:80}],124),1); assert.equal(g.tabAt([{x:20,w:100}],300),-1); assert.equal(g.hitCard(100,30,false,390,0,["a"],[true],{a:{ids:["1"],tops:[10],hs:[100]}},{}),null); assert.deepEqual(g.hitCard(100,30,false,390,0,["a"],[false],{a:{ids:["1"],tops:[10],hs:[100]}},{}),{c:0,i:0}); ok("geometry"); }

// ───────────── รอบแก้ R1 ─────────────
const settle = async () => {
  for (let i = 0; i < 12; i++) await tick();
};
const wire = m.wire;
const offline = () => new Error("Network request failed");
/** ดีลรายตัวจำลอง */
async function dealRig(o = {}) {
  const log = [], notes = [], asks = [], late = [], lateMoves = [], gone = [], errors = [];
  const srv = { move() {}, complete() {}, open() {}, stage: "a", tasks: [{ id: "t1", title: "x", at: null }], ...o };
  const deal = { id: "d", title: "D", contact: { id: "c", name: "c" }, stages: [["a", "OPEN"], ["b", "OPEN"], ["c", "OPEN"], ["won", "WON"], ["lost", "LOST"]].map(([id, kind]) => ({ id, name: id, kind })) };
  const st = new DealStore({
    open: async () => {
      srv.open();
      return { deal: { ...deal, stageId: srv.stage }, tasks: [...srv.tasks] };
    },
    send: async (id, b) => {
      log.push(["move", b.stageId]);
      await srv.move(b);
      srv.stage = b.stageId;
    },
    complete: async (id) => {
      log.push(["complete", id]);
      await srv.complete(id);
    },
    note: async () => {},
    missingOf,
    isDenied: (e) => e.code === "scope_missing",
    newKey: () => "k",
    nowMs: () => 0,
    sleep: async () => {},
    onData() {},
    onNotice: (x) => notes.push(x),
    onAsk: (x) => asks.push(x),
    onLoadError: (e) => errors.push(e),
    onWritten() {},
    hidden: () => !!srv.hidden,
    onLate: (...x) => late.push(x),
    onLateMove: (x) => lateMoves.push(x),
    onGone: (t) => gone.push(t),
  });
  await st.live.load();
  return { st, srv, log, notes, asks, late, lateMoves, gone, errors };
}

// ส1
for (const [name, e] of [["409", err(409, "stage_requirements", "missing: budget")], ["403", err(403, "scope_missing")], ["422", err(422, "validation")], ["offline", offline()]]) {
  const r = await dealRig({ move() { throw e; } });
  r.st.move("b");
  r.st.live.alive = false; // ปิดดีลก่อนได้คำตอบ
  await settle();
  assert.equal(r.lateMoves.length, 1, name);
  assert.deepEqual(r.lateMoves[0], { title: "D", to: "b", others: 0, error: e });
  assert.equal(r.asks.length, 0);
  assert.equal(r.notes.length, 1); // แค่ "ย้ายไป … แล้ว" ตอนกด
  const text = m.useBar.lateMoveText(r.lateMoves[0], (k, v) => m.strings.crmTranslate("th", k, v));
  assert.match(text, /“D”/);
  assert.equal(/ยังไม่รู้ว่า/.test(text), name === "offline");
}
ok("S1 deal closed before a refusal -> told by name (409/403/422/offline)");
{
  const r = await dealRig({ move() { throw err(409, "stage_requirements", "missing: budget"); } });
  r.st.move("lost");
  const p = r.st.moves.confirm(r.asks[0], { lostReasonId: "x" }, "K");
  r.st.live.alive = false;
  await assert.rejects(p);
  assert.equal(r.lateMoves.length, 1);
  assert.equal(r.asks.length, 1);
  ok("S1 closing sheet dismissed while sending -> told");
}
{
  const s = srv(), r = rig(s);
  await r.st.live.load();
  s.move = () => { throw offline(); };
  r.st.move("1", "b");
  r.st.move("2", "b");
  r.hid.on = true; // เปิดจอดีลรายตัวทับทันที
  await settle();
  assert.equal(where(r.st, "1"), "a");
  assert.equal(where(r.st, "2"), "a");
  assert.equal(r.late.at(-1).others, 1);
  assert.ok(!r.notes.some((x) => x.kind === "failed"));
  ok("S1 board covered by another screen -> cards back + one message for both deals");
}
{
  const r = await dealRig();
  r.st.move("b");
  r.st.live.alive = false;
  await settle();
  assert.equal(r.lateMoves.length, 0);
  assert.equal(r.srv.stage, "b");
  ok("S1 success after leaving stays quiet");
}
// ส2
{
  const r = await dealRig();
  r.st.tick("t1");
  assert.equal(r.st.onApp("inactive"), false);
  await settle();
  assert.deepEqual(r.log, []);
  r.st.untick();
  assert.ok(!r.st.data.done.has("t1"));
  r.st.tick("t1");
  assert.equal(r.st.onApp("background"), true); // true = จอเก็บแถบย้อนกลับ
  assert.equal(r.st.onApp("background"), false);
  const said = r.notes.length;
  r.st.untick();
  assert.equal(r.notes.length, said); // ไม่บอกว่า "ย้อนกลับแล้ว"
  assert.ok(r.st.data.done.has("t1"));
  await settle();
  assert.deepEqual(r.log, [["complete", "t1"]]);
  ok("S2 inactive keeps undo, background sends once and closes it");
}
// ก2
{
  let k = 0;
  const once = m.net.saveOnce(() => `k${++k}`);
  assert.ok(once.start());
  assert.ok(!once.start());
  const key = once.keyFor({ a: 1 });
  once.fail(offline());
  assert.ok(once.start());
  assert.equal(once.keyFor({ a: 1 }), key); // ยังไม่รู้ผล = คีย์เดิม
  once.fail(err(422, "validation"));
  assert.ok(once.start());
  assert.notEqual(once.keyFor({ a: 1 }), key);
  once.done();
  assert.ok(!once.start());
  ok("M2 save locks until it fails, never reopens after success");
}
// ก3 ก4
function whoseRig(o) {
  const calls = [], shown = [], notes = [], errors = [];
  const cols = (k) => [S("a", "OPEN", Array.from({ length: k }, (_, i) => card(`${k}-${i}`)))];
  const reader = new m.whose.WhoseReader({
    me: async () => ("me" in o ? o.me : "u1"),
    board: async (owner) => {
      calls.push(owner ?? "all");
      return { pipelineId: "p", cols: cols(await (owner ? o.mine() : o.all())) };
    },
    onTeam: () => st.teamSeen(),
  });
  const st = new DealsStore({ board: () => reader.read(), send: async () => {}, missingOf, newKey: () => "k", nowMs: () => 0, sleep: async () => {}, onData: (d) => shown.push(d), onNotice: (x) => notes.push(x), onAsk() {}, onLoadError: (e) => errors.push(e), onWritten() {}, onShown: (w) => reader.shown(w), hidden: () => false, onLate() {} });
  const pick = (w) => (reader.pick(w) ? st.live.load() : Promise.resolve());
  return { st, calls, shown, notes, errors, pick };
}
{
  let answer;
  const r = whoseRig({ mine: () => 0, all: () => new Promise((yes) => (answer = yes)) });
  const p = r.st.live.load();
  await settle();
  assert.equal(r.st.data, null); // ยังไม่รู้ว่าทีมมีไหม = ยังโหลดอยู่
  answer(3);
  await p;
  assert.equal(r.shown[0].canTeam, true);
  const none = whoseRig({ mine: () => 0, all: () => 0 });
  await none.st.live.load();
  assert.equal(none.st.data.canTeam, false);
  const o = { mine: () => 0, all: () => { throw offline(); } };
  const bad = whoseRig(o);
  await bad.st.live.load();
  assert.equal(bad.st.data, null);
  assert.ok(bad.errors.at(-1));
  o.all = () => 2;
  await bad.st.live.load();
  assert.equal(bad.st.data.canTeam, true);
  ok("M3 never 'no deals' before both answers; second request failing -> error with retry");
}
{
  const o = { mine: () => 1, all: () => 2 };
  const r = whoseRig(o);
  await r.st.live.load();
  await settle();
  assert.equal(r.st.data.canTeam, true);
  r.calls.length = 0;
  await r.st.live.load(true);
  assert.deepEqual(r.calls, ["u1"]); // รู้แล้วไม่ถามซ้ำ
  o.all = () => { throw offline(); };
  await r.pick("team");
  assert.equal(r.st.data.whose, "mine");
  assert.equal(r.notes.at(-1).kind, "failed");
  r.calls.length = 0;
  await r.st.live.load(true);
  assert.deepEqual(r.calls, ["u1"]); // โหลดครั้งต่อไปยังเป็นชุดเดียวกับป้าย
  o.all = () => 2;
  const p = r.pick("team");
  assert.equal(r.st.data.whose, "mine"); // ระหว่างรอ ป้ายยังตรงกับตัวเลข
  await p;
  assert.equal(r.st.data.whose, "team");
  assert.equal(r.st.data.cols[0].count, 2);
  const solo = whoseRig({ me: null, mine: () => 9, all: () => 4 });
  await solo.st.live.load();
  assert.deepEqual([solo.st.data.whose, solo.st.data.canTeam, solo.st.data.cols[0].count], ["team", false, 4]);
  ok("M4 filter label always matches the data on screen");
}
// ก5
for (const status of [404, 403]) {
  const r = await dealRig();
  r.st.tick("t1");
  r.srv.open = () => { throw err(status, status === 404 ? "not_found" : "forbidden"); };
  await r.st.live.load(true);
  assert.equal(r.st.data, null);
  assert.deepEqual(r.gone, ["D"]);
  await r.st.live.load(true);
  assert.equal(r.gone.length, 1);
  r.st.commitTick();
  assert.deepEqual(r.log, []);
}
{
  const r = await dealRig();
  r.srv.open = () => { throw offline(); };
  await r.st.live.load(true);
  assert.ok(r.st.data);
  assert.equal(r.gone.length, 0);
  ok("M5 deal gone while open -> dropped once; offline keeps it");
}
// ก6
{
  const e = err(409, "stage_requirements", "something new");
  assert.deepEqual(wire.missingOf(e), []);
  const r = await dealRig({ move() { throw e; } });
  r.st.move("b");
  await settle();
  assert.equal(r.asks.length, 0);
  assert.equal(r.notes.at(-1).error, e);
  r.st.move("lost");
  await assert.rejects(r.st.moves.confirm(r.asks[0], { lostReasonId: "x" }, "K"), e);
  assert.equal(r.asks.length, 1);
  ok("M6 unreadable stage_requirements -> plain message, no empty sheet");
}
// ต่ำ 1 · 2
{
  let first = true;
  const r = await dealRig({ move() { if (first) { first = false; throw err(409, "stage_requirements", "missing: budget"); } } });
  r.st.move("b");
  r.st.moves.undo(r.notes[0].undo);
  await settle();
  assert.equal(r.asks.length, 0);
  assert.equal(r.st.data.deal.stageId, "a");
  ok("L2 undone before the 409 -> no sheet");
  let lost = 2; // ส่งครั้งแรก + ส่งซ้ำ ไม่ได้คำตอบ แต่เซิร์ฟเวอร์รับแล้ว
  const q = await dealRig({ move() { if (lost-- > 0) { q.srv.stage = "b"; throw offline(); } } });
  q.st.move("b");
  q.st.moves.undo(q.notes[0].undo);
  await settle();
  assert.deepEqual(q.log.map((x) => x[1]), ["b", "b", "a"]);
  assert.equal(q.srv.stage, "a");
  ok("L1 undo is still sent when the move got no answer");
}
// ต่ำ 8
{
  const d = (k) => wire.dealOf({ deal: {}, stages: [], lines: [], timeline: Array.from({ length: k }, () => ({ kind: "ACTIVITY" })).concat({ kind: "CREATED" }), contact: {} }).moves;
  assert.deepEqual([d(2), d(30)], ["3", "31+"]);
  ok("L8 capped timeline is shown as N+");
}
// ═════════════════════════ C4 ═════════════════════════
// ข้อ 9: ของตัวเองไม่มีดีลแต่ทีมมี → เปิดเป็น "ทั้งทีม" ให้เลย · ผู้ใช้เลือกเองแล้วไม่ดึงกลับ
{
  const o = { mine: () => 0, all: () => 3 };
  const r = whoseRig(o);
  await r.st.live.load();
  assert.equal(r.st.data.whose, "team");
  assert.equal(r.st.data.canTeam, true);
  assert.equal(r.st.data.cols[0].count, 3);
  await r.pick("mine"); // ผู้ใช้เลือกเอง (เหมือนกดเลือกในแผ่น)
  assert.equal(r.st.data.whose, "mine");
  await r.st.live.load(true);
  assert.equal(r.st.data.whose, "mine", "เลือกเองแล้วโหลดซ้ำยังเป็น ของฉัน");
  assert.equal(r.st.data.canTeam, true);
  const own = whoseRig({ mine: () => 2, all: () => 5 });
  await own.st.live.load();
  assert.equal(own.st.data.whose, "mine");
  const none = whoseRig({ mine: () => 0, all: () => 0 });
  await none.st.live.load();
  assert.equal(none.st.data.whose, "mine");
  assert.equal(none.st.data.canTeam, false);
  ok("C4-9 mine empty + team has deals -> opens as team once · user's own choice sticks");
}
// วันนี้: จัดหมวด · นับ · หน่วงติ๊ก
const tk = (id, extra = {}) => ({ id, title: id, at: null, contactId: null, contactName: null, companyName: null, dealId: null, dealTitle: null, ...extra });
function todayRig(load) {
  const log = [], notes = [], late = [], data = [], hid = { on: false };
  let k = 0;
  const st = new m.todayStore.TodayStore({ open: async () => structuredClone(load), complete: async (id, key) => { log.push([id, key]); if (log.fail) throw err(422, "validation"); }, isDenied: (e) => e.code === "scope_missing", newKey: () => "k" + ++k, nowMs: () => 0, sleep: async () => {}, onData: (d) => data.push(d), onNotice: (x) => notes.push(x), onLoadError() {}, onWritten() { log.push("written"); }, hidden: () => hid.on, onLate: (t) => late.push(t) });
  return { st, log, notes, late, data, hid };
}
{
  const items = m.wire.todayOf([{ id: "a", type: "CALL", title: "x", dueAt: "2026-12-20T03:00:00Z", startAt: null, doneAt: null, contactId: "c1", contactName: "ก", companyName: null, dealId: null, dealTitle: null }, { id: "n", type: "NOTE", title: "note", dueAt: null, startAt: null, doneAt: null }, { id: "d", type: "TASK", title: "done", dueAt: null, startAt: null, doneAt: "2026-12-01T00:00:00Z" }]);
  assert.deepEqual(items.map((x) => x.id), ["a"]);
  assert.equal(items[0].contactId, "c1");
  const load = { overdue: [tk("o1"), tk("o2")], today: [tk("t1")], moreOverdue: false, moreToday: false, leads: [] };
  const r = todayRig(load);
  await r.st.live.load();
  assert.equal(m.todayStore.countOf(r.st.data), 3);
  assert.equal(m.todayStore.countText(r.st.data), "3");
  assert.equal(m.todayStore.countText({ ...r.st.data, moreToday: true }), "3+");
  assert.equal(m.todayStore.countText({ overdue: [], today: [], done: new Set(), moreOverdue: false, moreToday: false }), "");
  r.st.tick("o1");
  assert.equal(m.todayStore.countOf(r.st.data), 2);
  assert.deepEqual(r.log, [], "ติ๊กแล้วยังไม่ส่ง");
  r.st.tick("t1"); // ติ๊กอีกงาน = งานแรกส่งจริงตอนนี้
  assert.deepEqual(r.log.map((x) => x[0]), ["o1"]);
  r.st.untick(); // ย้อนกลับงานที่สอง = ไม่ส่ง
  assert.ok(!r.st.data.done.has("t1"));
  assert.equal(r.st.onApp("inactive"), false);
  r.st.tick("t1");
  assert.equal(r.st.onApp("inactive"), false, "inactive ไม่ส่ง");
  assert.equal(r.st.onApp("background"), true);
  await tick(); await tick();
  assert.deepEqual(r.log.filter((x) => Array.isArray(x)).map((x) => x[0]), ["o1", "t1"]);
  assert.equal(r.st.commitTick(), false, "ส่งแล้ว ไม่มีอะไรให้ย้อน");
  ok("C4 today: buckets, count, 5s-delay tick (undo sends nothing · replace commits · background only)");
}
{
  const r = todayRig({ overdue: [tk("o1")], today: [], moreOverdue: false, moreToday: false, leads: [] });
  await r.st.live.load();
  r.log.fail = true;
  r.st.tick("o1");
  r.st.commitTick();
  await tick(); await tick(); await tick();
  assert.ok(!r.st.data.done.has("o1"), "ล้ม = งานกลับมาไม่เสร็จ");
  assert.equal(r.notes.at(-1).kind, "failed");
  r.st.live.alive = false;
  r.log.fail = true;
  r.st.tick("o1"); r.st.commitTick();
  await tick(); await tick(); await tick();
  assert.deepEqual(r.late, ["o1"], "ล้มหลังออกจากจอ = บอกชื่องาน");
  ok("C4 today: failed tick rolls back + tells (even after leaving the screen)");
}
// ค้นหา: หน่วง · ยกเลิกคำขอเก่า · ผลช้าไม่ทับ
function pagedRig(server) {
  const timers = []; const calls = []; const states = [];
  const ps = new m.pagedSearch.PagedSearch({ fetch: (a, signal) => { const c = { a, signal, done: null }; calls.push(c); return new Promise((ok, no) => { c.ok = ok; c.no = no; signal.addEventListener("abort", () => no(new Error("aborted"))); }); }, onState: (s) => states.push(s), setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length - 1; }, clearTimer: (h) => { if (timers[h]) timers[h].fn = null; } });
  const fire = () => { const t = timers.filter((x) => x.fn).pop(); const f = t.fn; t.fn = null; f(); };
  return { ps, timers, calls, states, fire };
}
{
  const r = pagedRig();
  assert.ok(m.pagedSearch.TYPE_DELAY_MS >= 350);
  r.ps.setQuery("ม"); r.ps.setQuery("มา"); r.ps.setQuery("มาน");
  assert.equal(r.calls.length, 0, "ยังไม่ยิงขณะพิมพ์");
  assert.ok(r.timers.filter((x) => x.fn).length === 1 && r.timers.every((x) => x.ms >= 350));
  r.fire();
  assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0].a.q, "มาน");
  r.ps.setQuery("มานพ"); // คำใหม่ระหว่างคำขอเก่ายังค้าง
  assert.ok(r.calls[0].signal.aborted, "คำขอเก่าถูกยกเลิก");
  r.fire();
  r.calls[1].ok({ items: [{ id: "b" }], next: null });
  await tick();
  r.calls[0].ok({ items: [{ id: "OLD" }], next: null }); // มาช้า
  await tick();
  assert.deepEqual(r.ps.state.items.map((x) => x.id), ["b"]);
  assert.equal(r.ps.state.q, "มานพ");
  ok("C4 search: debounce >=350ms, old request aborted, late answer ignored");
}
{
  const r = pagedRig();
  const p = r.ps.reload();
  r.calls[0].ok({ items: [{ id: "1" }, { id: "2" }], next: "c2" });
  await p;
  const more = r.ps.more(); r.ps.more(); // กดซ้ำ = คำขอเดียว
  assert.equal(r.calls.length, 2);
  assert.equal(r.calls[1].a.cursor, "c2");
  r.calls[1].ok({ items: [{ id: "2" }, { id: "3" }], next: null });
  await more;
  assert.deepEqual(r.ps.state.items.map((x) => x.id), ["1", "2", "3"], "ไม่ซ้ำแถว");
  assert.equal(r.ps.state.next, null);
  await r.ps.more();
  assert.equal(r.calls.length, 2, "หมดหน้า = ไม่ถามอีก");
  const e = r.ps.reload();
  r.calls[2].no(offline());
  await e;
  assert.equal(r.ps.state.items.length, 3, "ล้ม = ผลเดิมยังอยู่");
  assert.ok(r.ps.state.error);
  // เปลี่ยนตัวกรองระหว่างโหลดหน้าถัดไป → หน้าเก่าไม่ต่อท้ายผลใหม่
  const f = pagedRig();
  const fp = f.ps.reload(); f.calls[0].ok({ items: [{ id: "a" }], next: "x" }); await fp;
  const mp = f.ps.more();
  const again = f.ps.reload();
  f.calls[2].ok({ items: [{ id: "z" }], next: null }); await again;
  f.calls[1].ok({ items: [{ id: "STALE" }], next: null }); await tick();
  assert.deepEqual(f.ps.state.items.map((x) => x.id), ["z"]);
  ok("C4 paging: one request at a time, no dup rows, failure keeps list, filter change drops stale page");
}
// เจอซ้ำ
{
  let k = 0; const sent = [];
  const person = { id: "p9", name: "คุณสมหญิง", phone: "0812345678", ownerName: "ปุ๊ก" };
  const flow = m.leadFlow.leadFlow({ newKey: () => "K" + ++k, send: async (b, key) => { sent.push([b, key]); if (sent.length === 1) return { id: "p9", created: false, existing: person, reason: "PHONE" }; return { id: "new1", created: true, existing: null, reason: null }; } });
  const a = await flow.save("คุณสมหญิง แก้วใส", "081-234-5678");
  assert.equal(a.kind, "dup");
  assert.equal(a.existing.id, "p9");
  assert.equal(a.reason, "PHONE");
  assert.deepEqual(sent[0][0], { firstName: "คุณสมหญิง", lastName: "แก้วใส", phone: "081-234-5678" });
  const b = await flow.saveAsNew("คุณสมหญิง แก้วใส", "081-234-5678");
  assert.deepEqual(b, { kind: "created", id: "new1" });
  assert.equal(sent[1][0].force, true);
  assert.notEqual(sent[0][1], sent[1][1], "เนื้อต่างกัน = รหัสใหม่");
  assert.deepEqual(m.wire.leadBody("คุณเจน", "j@x.co"), { firstName: "คุณเจน", email: "j@x.co" });
  assert.ok(m.wire.contactTypedOk("081 234 5678") && m.wire.contactTypedOk("a@b.co") && !m.wire.contactTypedOk("12") && !m.wire.contactTypedOk("abc"));
  // ไม่ได้คำตอบ → ส่งซ้ำเนื้อเดิมใช้รหัสเดิม · 422 ผู้ดูแลใช้ CRM ไม่ได้ = failed (ข้อความในจอ)
  const keys = []; let n2 = 0;
  const f2 = m.leadFlow.leadFlow({ newKey: () => "Q" + ++n2, send: async (bd, key) => { keys.push(key); if (keys.length === 1) throw offline(); if (keys.length === 2) throw err(422, "validation"); return { id: "x", created: true, existing: null, reason: null }; } });
  assert.equal((await f2.save("ก", "0812345678")).kind, "failed");
  assert.equal((await f2.save("ก", "0812345678")).kind, "failed");
  assert.equal(keys[0], keys[1], "ยังไม่รู้ผล = รหัสเดิม");
  await f2.save("ก", "0812345678");
  assert.notEqual(keys[1], keys[2], "ได้คำตอบล้มแล้ว = รหัสใหม่");
  ok("C4 quick lead: duplicate asks first, 'not the same' sends force with a new key, 422 shown, retry key rules");
}
// บันทึกสาย
{
  const T = { tenantId: "t", systemId: "s", contactId: "c1", dealId: "d1" };
  const cs = m.callStore;
  cs.clearCall();
  assert.equal(cs.onAppState("active", 1000), null);
  cs.markCall(T, 0);
  assert.equal(cs.onAppState("active", 5000), null, "ยังไม่เคยลงพื้นหลัง = ยังไม่เด้ง");
  assert.equal(cs.onAppState("active", 20_000), null);
  assert.equal(cs.hasPending(), false, "ไม่ได้ลงพื้นหลังเกิน 15 วิ = ลืม");
  cs.markCall(T, 0);
  cs.onAppState("inactive", 1000);
  cs.onAppState("background", 2000);
  const back = cs.onAppState("active", 192_000);
  assert.deepEqual(back, { ...T, durationSec: 190, startedAt: 2000 }, "ระยะเวลา = ช่วงที่อยู่เบื้องหลังจริง");
  assert.deepEqual(cs.durationParts(192), { m: 3, s: 12 });
  assert.equal(cs.onAppState("active", 193_000), null, "เด้งครั้งเดียว");
  cs.markCall(T, 0); cs.onAppState("background", 1); assert.equal(cs.onAppState("active", 4 * 3600_000), null, "นานเกิน 3 ชม. = ไม่เด้ง");
  assert.equal(await cs.dialOut(async () => { throw new Error("no"); }, T, "0812345678"), "cannotOpen");
  assert.equal(cs.hasPending(), false, "เปิดหน้าโทรไม่ได้ = ลืมสาย");
  const opened = []; assert.equal(await cs.dialOut(async (u) => opened.push(u), T, "0812345678"), "dialed");
  assert.deepEqual(opened, ["tel:0812345678"]);
  cs.clearCall();
  ok("C4 call log: returns only after a real background trip, one sheet, forgets failed dial");
}
{
  // กดซ้ำ = แถวเดียว: ล็อกทันที · รหัสเดิมเมื่อเนื้อเดิม · สำเร็จแล้วไม่ปลด
  const once = m.net.saveOnce(() => "K" + Math.random());
  const body = { direction: "OUT", outcome: "รับสาย" };
  assert.ok(once.start()); const k1 = once.keyFor(body);
  assert.ok(!once.start(), "กดซ้ำระหว่างส่ง");
  once.fail(offline());
  assert.ok(once.start()); assert.equal(once.keyFor(body), k1, "ไม่รู้ผล = รหัสเดิม (เซิร์ฟเวอร์รับแถวเดียว)");
  once.done();
  assert.ok(!once.start(), "สำเร็จแล้วไม่ปลด");
  ok("C4 call log: double tap = one row");
}
// รายตัว: โอนแล้วมองไม่เห็น
{
  const log = []; let hidden = false;
  const st = new m.entityStore.EntityStore({ open: async () => { if (hidden) throw err(404, "not_found"); return { name: "คุณมานพ" }; }, titleOf: (d) => d.name, sleep: async () => {}, onData: (d) => log.push(["data", d.name]), onLoadError: (e) => log.push(["err", e ? e.status : null]), onGone: (t) => log.push(["gone", t]) });
  await st.live.load();
  assert.equal(st.data.name, "คุณมานพ");
  await st.write(async () => { hidden = true; });
  await tick(); await tick();
  assert.deepEqual(log.filter((x) => x[0] === "gone"), [["gone", "คุณมานพ"]]);
  assert.equal(st.data, null);
  const st2 = new m.entityStore.EntityStore({ open: async () => ({ name: "บริษัท" }), titleOf: (d) => d.name, sleep: async () => {}, onData() {}, onLoadError() {}, onGone: (t) => log.push(["gone2", t]) });
  await st2.live.load();
  st2.gone(); // companies.setOwner → visible:false
  assert.deepEqual(log.at(-1), ["gone2", "บริษัท"]);
  assert.equal(st2.data, null);
  const first = new m.entityStore.EntityStore({ open: async () => { throw err(404, "not_found"); }, titleOf: () => "", sleep: async () => {}, onData() {}, onLoadError: (e) => log.push(["first", e.status]), onGone: () => log.push(["BAD"]) });
  await first.live.load();
  assert.deepEqual(log.at(-1), ["first", 404], "ยังไม่เคยมีข้อมูล = ข้อผิดพลาดของจอ ไม่ใช่ gone");
  ok("C4 detail: transferred/deleted -> data dropped + told once · setOwner visible:false · first-load 404 is an error");
}
// ลูกค้า: แปลงคำตอบ · ของฉัน/ทั้งทีม
{
  const w = m.wire;
  const p = w.personOf({ id: "1", name: "ก", phone: "xxxxxxx678", email: "m***@a.co", leadStatus: "NEW", sourceKind: "WEB_FORM", companyName: " " });
  assert.equal(p.phone, null); assert.equal(p.phoneHidden, true); assert.equal(p.emailHidden, true); assert.equal(p.company, null);
  const q = w.personOf({ id: "2", name: "ข", phone: "081 234 5678", email: "k@a.co" });
  assert.equal(q.phone, "0812345678"); assert.equal(q.phoneHidden, false); assert.equal(q.lead, "NEW");
  const c360 = w.contactOf({ contact: { id: "1", name: "ก", leadStatus: "CONTACTED", phone: null, tags: ["vip"], marketingOptOut: true }, owner: { id: "u", name: "ธนา" }, company: { id: "c", name: "บริษัท" }, deals: [{ id: "d", title: "T", stageName: "S", kind: "OPEN", valueSatang: 100 }], timeline: [1, 2], consent: { memberLinked: true, optOut: true, trackingOptOut: false, channels: [{ channel: "EMAIL", label: "อีเมล", granted: null }] } });
  assert.equal(c360.owner, "ธนา"); assert.equal(c360.company, "บริษัท"); assert.equal(c360.deals[0].valueSatang, 100); assert.equal(c360.optOut, true); assert.equal(c360.channels[0].granted, null); assert.equal(c360.moves, "2");
  const co = w.companyOf({ company: { id: "c", name: "A" }, owner: null, kpis: { openDealCount: 2, wonDealCount: 1, wonValueSatang: 500, outstandingSatang: 300 }, contacts: [{ contactId: "p", name: "ก", roleLabel: "ผู้ตัดสินใจ", jobTitle: null, isPrimary: true, channel: "PHONE" }], deals: [], documents: [1, 2, 3], timeline: [], accountLinked: true });
  assert.equal(co.openDeals, 2); assert.equal(co.outstandingSatang, 300); assert.equal(co.people[0].canCall, true); assert.equal(co.docs, 3);
  const cr = w.createdOf({ contactId: "x", created: false, contact: { id: "x", name: "เดิม", phone: "0899999999" }, duplicates: [{ contactId: "x", reason: "EMAIL" }] });
  assert.equal(cr.created, false); assert.equal(cr.existing.id, "x"); assert.equal(cr.reason, "EMAIL");
  ok("C4 customers: wire mapping (hidden phone/email, 360, company kpis, duplicate)");
}
{
  const tc = m.todayCount; const S = { tenantId: "t", systemId: "s" };
  const heard = []; const off = tc.onCount(S, "u", (x) => heard.push(x));
  tc.publishCount(S, "u", { overdue: [tk("a")], today: [tk("b")], done: new Set(["b"]), moreOverdue: false, moreToday: true }, 1);
  assert.equal(tc.peekCount(S, "u"), "1+"); assert.deepEqual(heard, ["1+"]);
  off(); tc.publishCount(S, "u", { overdue: [], today: [], done: new Set(), moreOverdue: false, moreToday: false }, 2);
  assert.equal(heard.length, 1); assert.equal(tc.peekCount({ tenantId: "t", systemId: "other" }, "u"), "");
  ok("C4 tab count shared across screens, per shop/system/person");
}
// ═════════════════════════ C4-R1 ═════════════════════════
const tr = (lang) => (k, v) => m.strings.crmTranslate(lang, k, v);
/** เซิร์ฟเวอร์จำลองของ crmApi: จดทุกคำขอ แล้วตอบตาม `reply` */
async function withServer(reply, run) {
  const calls = [];
  const was = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const c = { method: o.method, path: String(url).replace("/api/mobile/v1/crm", ""), body: o.body ? JSON.parse(o.body) : undefined, key: o.headers["Idempotency-Key"] };
    calls.push(c);
    const r = await reply(c);
    return { headers: { get: (k) => (k === "Idempotent-Replayed" && r.replayed ? "true" : null) }, ok: !r.error, status: r.status ?? 200, json: async () => (r.error ? { error: { code: r.error, message_th: r.th, hint: r.hint } } : { data: r.data }) };
  };
  try {
    return await run(calls);
  } finally {
    globalThis.fetch = was;
  }
}
const SC = { tenantId: "t", systemId: "s" };
const contact360 = (p) => ({ contact: { id: "c1", name: "ก", marketingOptOut: p.optOut, trackingOptOut: p.trackingOptOut, tags: [] }, owner: null, company: null, deals: [], timeline: [], consent: { memberLinked: false, optOut: p.optOut, trackingOptOut: p.trackingOptOut, channels: p.channels ?? [] } });
const CS = m.consent;
/** จอลูกค้าจำลอง: EntityStore + consentDesk + runAct ของจริง · ปุ่ม = `consentRows` ตัวเดียวกับที่แผ่นวาด · ตัวส่ง = `consentSender` ตัวเดียวกับ useContact
 *  `tap(แถว, "yes"|"no")` = กดปุ่ม (ปุ่มที่จางอยู่กดไม่ได้) · `raw` = แตะก่อนจอวาดปุ่มจาง · `shown` = ค่าของปุ่มที่ไฮไลต์ · `ui.known` = รู้ค่าล่าสุดหลังเปิดแผ่นแล้ว */
async function contactRig(server, { id = "c1", who = `w${Math.random()}`, linked = false } = {}) {
  const at = { who, kind: "people", id }, told = [], news = [], ui = { known: true };
  const desk = m.consentDesk.deskOf(who, id);
  const st = new m.entityStore.EntityStore({
    open: (part, prev) => m.api.crmApi.contact(SC, id, part === "self" ? prev?.tasks : null), titleOf: (d) => d.contact.name, sleep: () => new Promise((yes) => news.push(yes)), onData() {}, onLoadError() {}, onGone() {},
    onLoaded: (d) => { m.entityAct.learnEntity(at); m.consentSheet.learnConsent(desk, at, d.contact); },
  });
  const off = desk.on(({ recheck }) => { if (recheck === "all" || (recheck && recheck.not !== st)) st.recheck(); });
  await st.live.load();
  assert.equal(st.data.contact.optOut, server.optOut);
  const act = (name, body, go, after) => m.entityAct.runAct(st, at, name, body, (k) => go(SC, k), after, async () => {});
  const send = m.consentSheet.consentSender(act, id, linked);
  const rows = () => m.consentSheet.consentRows({ p: st.data.contact, at: desk.view(), desk, known: ui.known, from: st, send, done: (why, late) => told.push([why, late]) });
  const btn = (row, key) => rows().find((x) => x.row === row).buttons.find((x) => x.key === key);
  const shown = (row) => { const lit = rows().find((x) => x.row === row).buttons.filter((x) => x.on); assert.ok(lit.length <= 1); return lit.length ? lit[0].key === "yes" : null; };
  const raw = (row, key) => btn(row, key).press();
  const can = (row, key) => !btn(row, key).disabled;
  const tap = (row, key) => (can(row, key) ? (raw(row, key), true) : false);
  /** รอบถัดไปของการโหลดซ้ำเอง (3 · 6 · 12 … วินาที) */
  const later = async () => { news.splice(0).forEach((f) => f()); await settle(); };
  return { st, desk, tap, raw, can, shown, rows, ui, act, told, later, off, who, at };
}
/** เซิร์ฟเวอร์จำลองของความยินยอม: ทำตามรหัสกันกดซ้ำเหมือนของจริง (รหัสเดิม = ตอบผลเดิม ไม่บันทึกซ้ำ) · `rows` = หลักฐานตามลำดับ
 *  `lose` = บันทึกแล้วแต่คำตอบหายกี่ครั้ง · `drop` = คำขอไม่ถึงเซิร์ฟเวอร์กี่ครั้ง · `blind` = โหลดไม่ได้ */
function consentServer(p = {}) {
  const sv = { optOut: false, trackingOptOut: false, channels: [{ channel: "LINE", label: "LINE", granted: null }, { channel: "EMAIL", label: "อีเมล", granted: true }], rows: [], lose: 0, drop: 0, blind: false, puts: 0, gets: 0, seen: new Map(), ...p };
  sv.value = (row) => CS.valueOf(sv, row);
  sv.set = (row, yes) => { if (row === "marketing") sv.optOut = !yes; else if (row === "tracking") sv.trackingOptOut = !yes; else sv.channels = sv.channels.map((x) => (`ch:${x.channel}` === row ? { ...x, granted: yes } : x)); sv.rows.push([row, yes]); };
  sv.reply = (c) => {
    if (c.method === "GET") { sv.gets++; if (sv.blind) throw offline(); return { data: contact360(sv) }; }
    sv.puts++;
    if (sv.drop > 0) { sv.drop--; throw offline(); }
    if (!sv.seen.has(c.key)) {
      if (/tracking-opt-out$/.test(c.path)) { sv.set("tracking", !c.body.optOut); sv.seen.set(c.key, { trackingOptOut: c.body.optOut }); }
      else if (/opt-out$/.test(c.path)) { sv.set("marketing", !c.body.optOut); sv.seen.set(c.key, { marketingOptOut: c.body.optOut }); }
      else { sv.set(`ch:${c.body.channel}`, c.body.granted); sv.seen.set(c.key, { channel: c.body.channel, granted: c.body.granted }); }
    }
    if (sv.lose > 0) { sv.lose--; throw offline(); }
    return { data: sv.seen.get(c.key) };
  };
  return sv;
}
const MAIN = ["marketing", "tracking"];
const flip = (k) => (k === "yes" ? "no" : "yes");
// ส1: ป้าย ↔ ค่าที่แสดง ↔ ปุ่ม ↔ คำสั่ง ทั้งสองแถว ทั้งสองทิศ
{
  const want = { marketing: { th: "รับข่าวสารการตลาด", yes: "รับ", no: "ไม่รับ", path: "/contacts/c1/opt-out" }, tracking: { th: "ให้ติดตามการเปิดอ่านและการคลิก", yes: "ให้ติดตาม", no: "ไม่ให้ติดตาม", path: "/contacts/c1/tracking-opt-out" } };
  for (const row of MAIN)
    for (const press of ["yes", "no"]) {
      const w = want[row], yes = press === "yes";
      const sv = consentServer({ [row === "marketing" ? "optOut" : "trackingOptOut"]: yes });
      await withServer(sv.reply, async (calls) => {
        const r = await contactRig(sv);
        const main = () => CS.mainRows(r.st.data.contact).find((x) => x.row === row);
        const other = MAIN.find((x) => x !== row), before = r.shown(other);
        assert.equal(tr("th")(main().label), w.th);
        assert.ok(!/ไม่|\bnot\b/i.test(tr("th")(main().label) + tr("en")(main().label)), "ป้ายเป็นประโยคบวก");
        assert.deepEqual(CS.choicesOf(row).map((x) => [tr("th")(x.label), x.yes]), [[w.yes, true], [w.no, false]]);
        assert.deepEqual(CS.choicesOf(row).map((x) => /not/.test(tr("en")(x.label))), [false, true]);
        assert.equal(/ลูกค้าขอไม่/.test(tr("th")(main().state)), !main().value, "คำบอกสถานะตรงกับปุ่มที่เลือก");
        assert.equal(/asked not/.test(tr("en")(main().state)), !main().value);
        assert.ok(r.tap(row, press));
        assert.equal(r.shown(row), !yes, "ยังไม่ได้คำตอบ = ค่าบนจอไม่ขยับ");
        await settle();
        const put = calls.filter((c) => c.method === "PUT");
        assert.deepEqual(put.map((c) => [c.path, c.body]), [[w.path, { optOut: !yes, source: "STAFF" }]], "ยอมรับ = optOut false");
        assert.equal(r.shown(row), yes); assert.equal(sv.value(row), yes); assert.equal(r.shown(other), before, "อีกแถวไม่เปลี่ยน");
        assert.equal(sv.gets, 1, "สำเร็จ = ไม่ถามซ้ำ");
        assert.equal(r.tap(row, press), false, "กดตัวที่เลือกอยู่ = ไม่ส่ง"); r.raw(row, press); await settle(); assert.equal(sv.puts, 1);
      });
    }
  // ตัวแผ่น (React) ไม่ได้รันที่นี่ ⇒ ตรวจซอร์ส: ปุ่มส่งค่าตายตัวของตัวเอง ไม่มีสวิตช์ ไม่มีการกลับค่าที่แสดง
  const sheet = src("ContactSheets.tsx"), body = sheet.slice(sheet.indexOf("function Consent("), sheet.indexOf("export function useAlready"));
  assert.match(body, /onPress=\{b\.press\}/); assert.match(body, /disabled=\{b\.disabled\}/); assert.match(body, /b\.on \? \{ backgroundColor: c\.accent/); assert.match(body, /send: ctl\.sendConsent,/); assert.match(body, /known: fresh\.state === "ok"/);
  assert.equal(body.match(/onPress=/g).length, 1, "มีทางส่งทางเดียว"); assert.ok(!/role="switch"|valueOf|optOut|granted|!b\.on \?|\.press\(/i.test(body), "แผ่นไม่คำนวณค่าเอง");
  assert.match(src("useContact.ts"), /sendConsent: useMemo\(\(\) => consentSender\(act, cid, linked\)/);
  ok("R2-1 consent rows: label <-> shown value <-> fixed button <-> command, both ways, both rows");
}
{
  // ช่องทาง: สามสถานะ · บันทึก "ไม่ยินยอม" ตรง ๆ จาก "ยังไม่เคยถาม" · ถูกปฏิเสธ = ค่าเดิม
  assert.deepEqual([null, true, false].map((g) => tr("th")(CS.channelState(g))), ["ยังไม่เคยถาม", "ยินยอม", "ไม่ยินยอม"]);
  assert.deepEqual(CS.choicesOf("ch:LINE").map((x) => [tr("th")(x.label), x.yes]), [["ยินยอม", true], ["ไม่ยินยอม", false]]);
  for (const key of ["yes", "no"]) {
    const sv = consentServer();
    await withServer(sv.reply, async (calls) => {
      const r = await contactRig(sv);
      r.tap("ch:LINE", key); await settle();
      assert.deepEqual(calls.filter((c) => c.method === "PUT").map((c) => [c.path, c.body]), [["/contacts/c1/consents", { channel: "LINE", granted: key === "yes" }]], "คำสั่งเดียว ไม่ผ่านค่าตรงข้าม");
      assert.equal(r.shown("ch:LINE"), key === "yes"); assert.equal(r.shown("ch:EMAIL"), true, "ช่องทางอื่นไม่เปลี่ยน");
    });
  }
  const sv = consentServer({ optOut: true });
  await withServer((c) => (c.method === "GET" ? sv.reply(c) : { error: "forbidden", status: 403, th: "ผูกสมาชิก" }), async (calls) => {
    const r = await contactRig(sv); const close = r.desk.sheet();
    r.tap("ch:LINE", "no"); await settle(); assert.equal(r.desk.view().error, "ผูกสมาชิก"); assert.deepEqual(r.desk.view().unsure, []);
    r.tap("marketing", "yes"); await settle();
    assert.equal(r.shown("ch:LINE"), null); assert.equal(r.shown("marketing"), false, "ลูกค้าที่ขอไม่รับไว้ ยังเป็นไม่รับ");
    assert.equal(calls.filter((c) => c.method === "GET").length, 1, "ถูกปฏิเสธชัดเจน = ไม่ต้องถามใหม่");
    assert.deepEqual(r.told.map(([w, late]) => [w.unsure, late]), [[false, false], [false, false]]);
    close(); assert.equal(r.desk.view().error, null);
  });
  ok("R2-1 channel consent: unknown -> decline directly, server answer only, refusal changes nothing");
}
// 🔴 ส1 ของรีวิวรอบสอง: บันทึกแล้วแต่คำตอบหาย → โหลดเบื้องหลัง → กดซ้ำ
for (const row of [...MAIN, "ch:EMAIL"])
  for (const key of ["yes", "no"]) {
    const yes = key === "yes", start = { optOut: yes, trackingOptOut: yes, channels: [{ channel: "EMAIL", label: "อีเมล", granted: !yes }] };
    const go = async (p, run) => { const sv = consentServer({ ...start, ...p }); await withServer(sv.reply, async () => run(sv, await contactRig(sv))); };
    await go({ lose: 2 }, async (sv, r) => {
      const close = r.desk.sheet(); r.tap(row, key); await settle();
      // โหลดของจริงมาแล้ว: ตรงกับที่กด ⇒ ข้อความหายเอง ปุ่มที่กดกลายเป็นตัวที่เลือก
      assert.equal(r.shown(row), yes); assert.deepEqual(r.desk.view(), { busy: null, error: null, unsure: [] });
      assert.equal(r.told.length, 1); assert.equal(r.told[0][0].unsure, true); assert.match(r.told[0][0].text, /ยังไม่รู้ว่าบันทึกสำเร็จไหม/);
      r.raw(row, key); await settle(); r.raw(row, key); await settle(); // ผู้ใช้กดซ้ำปุ่มเดิม
      assert.equal(sv.value(row), yes, "ต้องได้ค่าที่ผู้ใช้ตั้งใจ"); assert.deepEqual(sv.rows, [[row, yes]]); close();
    });
    await go({ lose: 2, blind: false }, async (sv, r) => {
      sv.blind = true; r.tap(row, key); await settle(); // เน็ตยังไม่กลับ: ค่าบนจอเก่า ไม่รู้ผล
      assert.equal(r.shown(row), !yes); assert.deepEqual(r.desk.view().unsure, [{ row, yes, checked: false }]);
      assert.ok(r.can(row, key) && r.can(row, flip(key)), "ไม่รู้ผล = กดได้ทั้งสองปุ่ม");
      r.tap(row, key); await settle(); // กดซ้ำค่าเดิมก่อนรู้ผล = รหัสเดิม ไม่มีหลักฐานแถวที่สอง
      assert.equal(sv.value(row), yes); assert.deepEqual(sv.rows, [[row, yes]]);
      sv.blind = false; await r.later(); await settle(); assert.equal(r.shown(row), yes); assert.deepEqual(r.desk.view().unsure, []);
    });
    await go({ lose: 2 }, async (sv, r) => {
      sv.blind = true; r.tap(row, key); await settle();
      assert.ok(r.tap(row, flip(key)), "เปลี่ยนใจกดปุ่มที่จอ (ยังเก่า) บอกว่าเลือกอยู่ = ต้องส่ง"); await settle();
      assert.equal(sv.value(row), !yes, "ปุ่มล่าสุดชนะ");
      sv.blind = false; await r.later();
      r.raw(row, key); await settle(); // กดค่าแรกอีกครั้ง: รหัสของคำขอแรกใช้ต่อไม่ได้ (จะได้คำตอบเก่าโดยไม่บันทึก)
      assert.equal(sv.value(row), yes); assert.equal(r.shown(row), yes); assert.deepEqual(sv.rows.map((x) => x[1]), [yes, !yes, yes]);
    });
    await go({ drop: 2 }, async (sv, r) => {
      r.tap(row, key); await settle(); // ไม่ถึงเซิร์ฟเวอร์: โหลดแล้วยังไม่ใช่ค่าที่กด = บอก
      assert.deepEqual(r.desk.view().unsure, [{ row, yes, checked: true }]); assert.equal(r.shown(row), !yes);
      await r.st.live.load(true); assert.equal(r.desk.view().unsure.length, 1, "โหลดเบื้องหลังซ้ำ ข้อความยังอยู่จนกว่าจะตรง");
      r.tap(row, key); await settle(); assert.equal(sv.value(row), yes); assert.equal(r.shown(row), yes); assert.deepEqual(r.desk.view().unsure, []);
    });
    await go({ lose: 2 }, async (sv, r) => {
      sv.blind = true; r.tap(row, key); await settle(); sv.blind = false; sv.set(row, !yes); // คนอื่นเปลี่ยนกลับบนเว็บหลังคำขอเรา
      await r.st.live.load(true); await settle(); assert.equal(r.shown(row), !yes);
      r.tap(row, key); await settle(); assert.equal(sv.value(row), yes, "รู้ค่าจริงแล้วกดใหม่ = คำสั่งใหม่ ไม่ใช่คำตอบเก่า"); assert.equal(r.shown(row), yes);
    });
    await go({}, async (sv, r) => {
      r.raw(row, key); r.raw(row, key); r.raw(row, key); await settle(); assert.deepEqual(sv.rows, [[row, yes]], "แตะรัวปุ่มเดิม = แถวเดียว");
      r.raw(row, flip(key)); r.raw(row, key); await settle(); assert.equal(sv.value(row), yes, "แตะรัวสองปุ่ม = ปุ่มล่าสุด"); assert.equal(r.shown(row), yes);
      r.raw(row, flip(key)); r.raw(row, key); r.raw(row, flip(key)); await settle(); assert.equal(sv.value(row), !yes); assert.equal(r.shown(row), !yes);
    });
    await go({}, async (sv, r) => {
      sv.set(row, yes); await r.st.live.load(true); // โหลดเบื้องหลังพลิกค่าก่อนนิ้วแตะพอดี
      r.raw(row, key); await settle(); assert.equal(sv.value(row), yes); assert.equal(sv.puts, 0);
    });
  }
ok("R2-1 saved but the answer was lost -> reload -> press again: always the pressed value (3 rows x 2 ways x 7 sequences)");
{
  // สลับลูกค้า · ปิดแผ่นก่อนรู้ผล · เปิดลูกค้าคนเดิมอีกจอ
  const a = consentServer({ optOut: false }), b = consentServer({ optOut: true }); const who = "u:t";
  const sv = (c) => (/\/c2/.test(c.path) ? b : a).reply(c);
  await withServer(sv, async () => {
    const A = await contactRig(a, { who }), B = await contactRig(b, { id: "c2", who });
    a.lose = 2; A.tap("marketing", "no"); A.st.live.alive = false; // แผงเปลี่ยนเป็น ข ระหว่างส่ง
    B.tap("marketing", "yes"); await settle();
    assert.equal(a.value("marketing"), false); assert.equal(b.value("marketing"), true); assert.equal(B.shown("marketing"), true);
    assert.deepEqual([A.told[0][0].unsure, A.told[0][1]], [true, true], "แผ่นปิดไปแล้ว = บอกที่จอที่เห็น"); assert.deepEqual(B.told, [[null, true]]);
    A.off(); const again = await contactRig(a, { who }); // เปิดลูกค้า ก ใหม่: ค่าจริง + จบเรื่องค้าง
    assert.equal(again.shown("marketing"), false); assert.deepEqual(again.desk.view().unsure, []);
    // เปิดใหม่ระหว่างที่คำขอยังค้าง: ปุ่มล็อก แล้วได้ค่าจริงเมื่อจบ
    let open; const gate = new Promise((yes) => (open = yes)); const real = a.reply; a.reply = async (c) => { if (c.method === "PUT") await gate; return real(c); };
    again.tap("marketing", "yes"); again.st.live.alive = false; const third = await contactRig(a, { who });
    assert.equal(third.shown("marketing"), false); assert.equal(third.can("marketing", "no"), false, "ยังส่งอยู่ = กดไม่ได้");
    open(); await settle(); assert.equal(third.shown("marketing"), true, "จออีกใบโหลดค่าจริงเมื่อคำขอจบ");
  });
  // คำตอบไม่ยืนยันค่าที่ส่ง = ไม่บอกว่าบันทึกแล้ว
  const c = consentServer(); await withServer((x) => (x.method === "GET" ? c.reply(x) : { data: { contactId: "c1", marketingOptOut: false } }), async () => { const r = await contactRig(c); r.tap("marketing", "no"); await settle(); assert.equal(r.told[0][0].unsure, true); assert.equal(r.shown("marketing"), true); assert.equal(r.desk.view().unsure[0].checked, true); });
  ok("R2-1 switching customers / closing the sheet / same customer on another screen: never mixed, never stale");
}
{
  // ก1: เซิร์ฟเวอร์แยกไม่ได้ว่าลูกค้ายืนยันเองหรือยังไม่เคยแจ้ง ⇒ ห้ามอ้างว่ารับอยู่ · ไม่มีช่องทางที่ยินยอม = ยังส่งไม่ได้
  const st = (p) => CS.mainRows({ optOut: false, trackingOptOut: false, channels: [], ...p })[0].state;
  assert.equal(st({}), "marketingNoChannel"); assert.equal(st({ channels: [{ channel: "SMS", label: "", granted: false }] }), "marketingNoChannel");
  assert.equal(st({ channels: [{ channel: "SMS", label: "", granted: true }] }), "marketingOn"); assert.equal(st({ optOut: true }), "marketingOff");
  for (const k of ["marketingOn", "marketingNoChannel", "trackingOn"]) assert.ok(!/รับอยู่|ให้ติดตามอยู่|^Yes|^Allowed/.test(tr("th")(k) + "|" + tr("en")(k)));
  assert.match(tr("th")("marketingOn"), /^ส่งข่าวสารได้/);
  ok("R2-2 never claims the customer accepted when the server only knows they did not opt out");
}
// ส2: ปิดแผ่นก่อนรู้ผล
{
  const sheet = (o = {}) => { const log = []; const at = { open: true }; return { log, at, ends: { isOpen: () => at.open, done: (late) => log.push(["done", late]), close: () => log.push(["close"]), failed: (w) => log.push(["inSheet", w]), late: (w) => log.push(["bar", w]), draft: { key: "k", values: (why) => ({ values: "ข้อความที่พิมพ์", why }) }, ...o } }; };
  const SS = m.sheetSend;
  let answer; const slow = () => new Promise((yes) => (answer = yes));
  let r = sheet(); let p = SS.settleSheet(slow, r.ends); answer(null); await p;
  assert.deepEqual(r.log, [["done", false], ["close"]]);
  r = sheet(); p = SS.settleSheet(slow, r.ends); r.at.open = false; answer(null); await p;
  assert.deepEqual(r.log, [["done", true]], "สำเร็จช้า: บอก แต่ห้ามปิดแผ่นที่เปิดอยู่ตอนนี้");
  r = sheet(); p = SS.settleSheet(slow, r.ends); answer("เน็ตหลุด"); await p;
  assert.deepEqual(r.log, [["inSheet", "เน็ตหลุด"]]);
  assert.equal(SS.peekDraft("k"), undefined, "แผ่นยังเปิด ค่าอยู่ในช่องอยู่แล้ว");
  r = sheet(); p = SS.settleSheet(slow, r.ends); r.at.open = false; answer("เน็ตหลุด"); await p;
  assert.deepEqual(r.log, [["bar", "เน็ตหลุด"]]);
  assert.deepEqual(SS.peekDraft("k"), { values: "ข้อความที่พิมพ์", why: "เน็ตหลุด" }, "เปิดแผ่นใหม่ได้ค่าเดิม");
  SS.dropDraft("k"); assert.equal(SS.peekDraft("k"), undefined);
  // แผง ก ปิดไปแล้ว คำตอบโอนที่มองไม่เห็นแล้วมาช้า ⇒ ห้ามปิดแผงของ ข
  const gone = []; const st = new m.entityStore.EntityStore({ open: async () => ({ name: "ก" }), titleOf: (d) => d.name, sleep: async () => {}, onData() {}, onLoadError: () => gone.push("cleared"), onGone: (t) => gone.push(t) });
  await st.live.load(); gone.length = 0;
  st.live.alive = false; st.gone();
  assert.deepEqual(gone, []);
  // ข้อความของจอที่กำลังปิดตัวเอง: จอนั้นเองไม่รับ จอถัดไปได้
  const b = m.bus, heard = []; const O = "u:t";
  const off = b.onSay(O, (s) => heard.push(["self", s.text]), true);
  b.say({ owner: O, text: "ถูกโอน", bad: true, leaving: true });
  b.say({ owner: "x:t", text: "ของคนอื่น", bad: true });
  assert.deepEqual(heard, []);
  off(); const off2 = b.onSay(O, (s) => heard.push(["list", s.text]));
  assert.deepEqual(heard, [["list", "ถูกโอน"]]);
  b.say({ owner: O, text: "ล้ม", bad: true }); assert.deepEqual(heard.at(-1), ["list", "ล้ม"]); off2();
  // แถบใต้ม่านรอแผ่นปิด
  const c1 = SS.sheetShown(), c2 = SS.sheetShown(); let closed = 0; const offW = SS.onSheetsClosed(() => closed++);
  c1(); c1(); assert.equal(closed, 0); assert.ok(SS.sheetsOpen()); c2(); assert.equal(closed, 1); assert.ok(!SS.sheetsOpen()); offW();
  ok("R1-S2 sheet closed before the answer: told on the visible screen, typed text kept, no other sheet/panel closed");
}
// ส3: จอถูกบัง (ยังไม่ถูกถอด)
{
  for (const e of [err(403, "scope_missing"), err(404, "not_found"), offline()]) {
    const r = todayRig({ overdue: [tk("o1")], today: [], moreOverdue: false, moreToday: false, leads: [] });
    await r.st.live.load();
    const real = r.st.deps.complete; r.st.deps.complete = async () => { throw e; };
    r.st.tick("o1"); r.st.commitTick(); r.hid.on = true;
    await settle();
    assert.deepEqual(r.late, ["o1"]);
    assert.deepEqual(r.notes.map((x) => x.kind), ["ticked"], "ไม่มีข้อความบนจอที่มองไม่เห็น");
    assert.ok(!r.st.data.done.has("o1"), "งานกลับมาไม่เสร็จ");
    assert.equal(r.st.data.canTick, e.code !== "scope_missing");
    r.st.deps.complete = real;
  }
  for (const [name, e] of [["409", err(409, "stage_requirements", "missing: budget")], ["403", err(403, "scope_missing")], ["offline", offline()]]) {
    const r = await dealRig({ move() { throw e; }, complete() { throw e; } });
    r.st.move("b"); r.srv.hidden = true; // แตะแถวผู้ติดต่อทันที: จอลูกค้าทับ
    await settle();
    assert.equal(r.lateMoves.length, 1, name); assert.equal(r.lateMoves[0].title, "D");
    assert.equal(r.asks.length, 0, "ไม่เปิดแผ่นในจอข้างหลัง");
    assert.deepEqual(r.notes.map((x) => x.kind), ["moved"]);
    assert.equal(r.st.data.deal.stageId, "a", "จอข้างหลังกลับขั้นเดิม");
    r.srv.hidden = false; r.st.tick("t1"); r.srv.hidden = true; r.st.commitTick();
    await settle();
    assert.deepEqual(r.late, [["tick", "D", name === "offline"]]);
  }
  ok("R1-S3 today/deal covered by another screen: failure goes to the visible screen, state rolled back");
}
// ส4 + ก4 + ก5 + ก11: รายการลูกค้า
function customerRig(server, { me = "u", who = `w${Math.random()}` } = {}) {
  const calls = [], team = [];
  const view = new m.customers.CustomerView(me, m.remember.memo(who, "s", "customers.whose"));
  const ps = new m.pagedSearch.PagedSearch({ fetch: (a, signal) => view.read("people", a, async (x) => { calls.push(x); return server(x); }, signal, () => team.push(1)), onState() {}, onShown: (x) => view.shown(x), setTimer: (fn) => (ps0.fire = fn, 1), clearTimer: () => {} });
  const ps0 = { fire: null };
  const type = async (q) => { ps.setQuery(q); const f = ps0.fire; ps0.fire = null; f?.(); await settle(); };
  const pick = async (p) => { if (view.pick(p)) await ps.reload(); await settle(); };
  return { view, ps, calls, team, type, pick, who, see: () => m.pagedSearch.listView(ps.state) };
}
const row = (id, ownerId = "u") => ({ id, name: id, ownerId, archived: false });
const pageOf = (items, next = null) => ({ items, next });
{
  let down = false;
  const r = customerRig((a) => { if (down) throw offline(); return pageOf(a.q ? [row("somchai")] : [row("1"), row("2", a.owner ? "u" : "z")]); });
  assert.equal(r.see(), "loading");
  await r.ps.reload(); await settle();
  assert.equal(r.see(), "rows");
  down = true;
  r.ps.setQuery("สมชาย");
  assert.equal(r.see(), "loading", "คำค้นยังไม่ได้คำตอบ = กำลังโหลด ไม่ใช่รายชื่อเดิม");
  await r.type("สมชาย");
  assert.equal(r.see(), "error", "ค้นล้ม = บอกว่าล้ม");
  assert.equal(r.ps.state.items.length, 2, "(แถวเดิมยังอยู่ในหน่วยความจำแต่ไม่แสดง)");
  down = false; await r.ps.retry(); await settle();
  assert.equal(r.see(), "rows"); assert.equal(r.ps.state.at, "สมชาย");
  await r.type(""); down = true; await r.ps.reload(); await settle();
  assert.equal(r.see(), "rows"); assert.ok(r.ps.state.error); assert.equal(r.ps.state.failed, "first"); // มีแถว + แถบข้อความ
  ok("R1-S4 a failed search says so and never shows the old list as the result");
}
{
  const r = customerRig((a) => { if (!a.owner && r.down) throw offline(); return pageOf(a.owner ? [row("1")] : [row("1"), row("2", "z")]); });
  r.down = false; await r.ps.reload(); await settle();
  assert.equal(r.ps.state.meta.whose, "mine"); assert.equal(r.view.team, true);
  r.down = true; await r.pick({ whose: "team" });
  assert.equal(r.ps.state.meta.whose, "mine", "เปลี่ยนไม่สำเร็จ = ป้ายยังตรงกับแถว");
  assert.ok(r.ps.state.error);
  r.calls.length = 0; await r.ps.refresh(); await settle();
  assert.equal(r.calls[0].owner, "u", "โหลดครั้งต่อไปยังเป็นชุดที่แสดงอยู่");
  r.down = false; const p = r.pick({ whose: "team" });
  assert.equal(r.ps.state.meta.whose, "mine", "ระหว่างรอ ป้ายยังเป็นของชุดเดิม");
  await p; assert.equal(r.ps.state.meta.whose, "team"); assert.equal(r.ps.state.items.length, 2);
  // พิมพ์คำค้นระหว่างเปลี่ยนตัวกรอง (คำขอถูกยกเลิก) ≠ เปลี่ยนไม่สำเร็จ
  const q = customerRig((a) => pageOf(a.owner ? [row("1")] : [row("2", "z")])); await q.ps.reload(); await settle();
  q.view.pick({ whose: "team" }); void q.ps.reload(); await q.type("ก");
  assert.equal(q.ps.state.meta.whose, "team");
  ok("R1-S4 filter label always matches the rows shown");
}
{
  let answer; const r = customerRig((a) => (a.owner ? pageOf([]) : new Promise((yes, no) => (answer = { yes, no }))));
  void r.ps.reload(); await settle();
  assert.equal(r.see(), "loading", "ยังไม่รู้ว่าทีมมีไหม = ยังไม่บอกว่าไม่มีลูกค้า");
  answer.no(offline()); await settle();
  assert.equal(r.see(), "error", "มีปุ่มลองใหม่");
  void r.ps.retry(); await settle(); answer.yes(pageOf([row("9", "z")])); await settle();
  assert.equal(r.see(), "rows"); assert.equal(r.ps.state.meta.whose, "team", "ของตัวเองไม่มี ทีมมี = เปิดทั้งทีมให้");
  const none = customerRig(() => pageOf([])); await none.ps.reload(); await settle(); assert.equal(none.see(), "empty");
  const solo = customerRig((a) => (assert.equal(a.owner, undefined), pageOf([row("1", "z")])), { me: null }); await solo.ps.reload(); assert.equal(solo.ps.state.meta.whose, "team");
  ok("R1-S4 never 'no customers' before every answer; that request failing -> retry");
}
{
  // ก4: สลับแท็บ = จอใหม่ แต่ตัวเลือกอยู่ · ต่อคน+ร้าน+ระบบ
  const server = (a) => pageOf(a.owner ? [row("1")] : [row("1"), row("2", "z")]);
  const a = customerRig(server, { who: "me:shop" }); await a.ps.reload(); await settle(); await a.pick({ whose: "team" });
  const b2 = customerRig(server, { who: "me:shop" }); await b2.ps.reload(); await settle();
  assert.equal(b2.ps.state.meta.whose, "team");
  const c = customerRig(server, { who: "other:shop" }); await c.ps.reload(); await settle(); assert.equal(c.ps.state.meta.whose, "mine");
  await b2.pick({ whose: "mine" }); const d = customerRig((x) => (x.owner ? pageOf([]) : pageOf([row("2", "z")])), { who: "me:shop" }); await d.ps.reload(); await settle();
  assert.equal(d.ps.state.meta.whose, "mine", "เลือก ของฉัน เอง = ไม่ดึงไปทั้งทีม แม้เปิดจอใหม่");
  // จอดีล: WhoseReader ใช้ที่จำเดียวกัน
  const saved = m.remember.memo("me:shop", "s", "deals.whose"); const cols = (k) => ({ pipelineId: "p", cols: [S("a", "OPEN", Array.from({ length: k }, (_, i) => card(`${i}`)))] });
  const deals = () => { const x = new m.whose.WhoseReader({ me: async () => "u1", board: async (o) => cols(o ? 1 : 2), onTeam() {}, saved: () => saved }); return x; };
  const x1 = deals(); x1.shown((await x1.read()).whose); assert.equal(saved.get(), null, "ยังไม่ได้เลือกเอง = ไม่จำ");
  x1.pick("team"); x1.shown((await x1.read()).whose); assert.equal((await deals().read()).whose, "team");
  ok("R1-M4 mine/team choice survives switching tabs, per person+shop+system");
}
{
  // ก5: โหลดซ้ำคงจำนวนแถว · แก้คนเดียวเปลี่ยนแถวเดียว · ก11: 30 คนล่าสุดเป็นของตัวเองหมด
  const all = Array.from({ length: 75 }, (_, i) => row(`p${i}`));
  const server = (a) => { const at = Number(a.cursor ?? 0), n = a.take ?? 30; return pageOf(all.slice(at, at + n), at + n < all.length ? String(at + n) : null); };
  const r = customerRig(server); await r.ps.reload(); await r.ps.more(); await r.ps.more(); await settle();
  assert.equal(r.ps.state.items.length, 75);
  r.calls.length = 0; await r.ps.refresh(); assert.equal(r.ps.state.items.length, 75); assert.equal(r.calls.length, 3);
  assert.equal(r.view.team, false, "เห็นครบแล้วเป็นของตัวเองทั้งหมด = ไม่มีตัวเลือกทั้งทีม");
  r.calls.length = 0; r.ps.setRow("p60", { ...row("p60"), name: "ใหม่" }); assert.equal(r.ps.state.items[60].name, "ใหม่"); assert.equal(r.calls.length, 0);
  assert.equal(r.view.keeps(row("x", "z")), false, "โอนให้คนอื่นขณะดู ของฉัน = หายจากรายการ"); assert.equal(r.view.keeps({ ...row("x"), archived: true }), false);
  r.ps.setRow("p60", null); assert.equal(r.ps.state.items.length, 74);
  const many = customerRig((a) => pageOf(Array.from({ length: a.take ?? 30 }, (_, i) => row(`m${i}`)), "more")); await many.ps.reload(); await settle();
  assert.equal(many.view.team, true, "ดูไม่ครบ 100 คน = ยังให้เลือกดูทั้งทีมได้");
  // หน้าถัดไปล้ม: บอก + ลองใหม่เฉพาะหน้านั้น
  let down = false; const f = customerRig((a) => { if (down) throw offline(); return server(a); }); await f.ps.reload(); down = true; await f.ps.more();
  assert.equal(f.ps.state.failed, "more"); assert.equal(f.see(), "rows"); f.calls.length = 0; await f.ps.more(); assert.equal(f.calls.length, 0, "เลื่อนต่อไม่ยิงวน");
  down = false; await f.ps.retry(); assert.equal(f.ps.state.items.length, 60);
  // ก12: รวมที่เก็บเข้าคลัง
  await f.pick({ archived: true }); assert.equal(f.calls.at(-1).archived, true); assert.equal(f.ps.state.meta.archived, true);
  await withServer(() => ({ data: { items: [], nextCursor: null } }), async (calls) => { await m.api.crmApi.people(SC, { owner: "u", archived: true }); await m.api.crmApi.people(SC, {}); assert.match(calls[0].path, /includeArchived=true/); assert.ok(!/includeArchived/.test(calls[1].path)); });
  ok("R1-M5/M11/M12 refresh keeps depth, single-row updates, next-page retry, team option, archived filter");
}
// ก2: ขอเบอร์ตอนกดเท่านั้น
{
  const cs = m.callStore, T = { ...SC, contactId: "c1", dealId: null };
  const w = m.wire;
  const load = await withServer((c) => (/leadStatus=NEW/.test(c.path) ? { data: { items: [{ id: "c1", name: "ก", phone: "0812345678", leadStatus: "NEW" }, { id: "c2", name: "ข", phone: "xxxxxxx678" }], nextCursor: "n" } } : { data: { items: [{ id: "a", type: "CALL", title: "x", dueAt: "2026-12-20T03:00:00Z", startAt: null, doneAt: null, contactId: "c1" }], nextCursor: null } }), async (calls) => {
    const d = [await m.api.crmApi.todayTasks(SC, "overdue"), await m.api.crmApi.newLeads(SC, "u")];
    assert.ok(!calls.some((c) => /^\/contacts\/c/.test(c.path)), "เปิดจอวันนี้ไม่เปิดดูลูกค้ารายคน");
    return d;
  });
  assert.ok(!/08|678/.test(JSON.stringify(load)), "ไม่มีเบอร์ในข้อมูลของจอวันนี้");
  assert.deepEqual(load[1].items.map((x) => x.canCall), [true, false]); assert.equal(load[1].more, true);
  await withServer(() => ({ data: { contact: { phone: "081-234-5678" } } }), async (calls) => {
    const opened = []; let done;
    const press = cs.oneAtATime(() => cs.callContact({ read: () => m.api.crmApi.phone(SC, "c1"), open: async (u) => { opened.push(u); await new Promise((y) => (done = y)); }, still: () => true }, T));
    const p = press(); void press(); void press(); await settle(); done(); assert.equal(await p, "dialed");
    assert.equal(calls.length, 1, "กดรัว = คำขอเดียว"); assert.deepEqual(opened, ["tel:0812345678"]);
    const p2 = press(); await settle(); done(); await p2; assert.equal(calls.length, 2, "กดใหม่ = ขอใหม่ (ไม่เก็บเบอร์)");
  });
  const run = (read, still = true, known) => { const opened = []; cs.clearCall(); return cs.callContact({ read: async () => read, open: async (u) => opened.push(u), still: () => still }, T, known).then((x) => [x, opened, cs.hasPending()]); };
  assert.deepEqual(await run(w.phoneRead("xxxxxxx678")), ["hidden", [], false]);
  assert.deepEqual(await run(w.phoneRead(null)), ["none", [], false]);
  assert.deepEqual(await run(w.phoneRead("0812345678"), false), ["left", [], false], "ออกจากจอไปแล้ว = ไม่เปิดหน้าโทรทับ");
  assert.deepEqual(await run({ why: "none" }, true, "0899999999"), ["dialed", ["tel:0899999999"], true]);
  cs.clearCall();
  assert.equal(w.dialable("02-123-4567 ต่อ 12"), "021234567"); assert.equal(w.dialable("02-123-4567,8"), "021234567"); assert.equal(w.dialable("12 หมู่ 5"), null);
  const odd = w.personOf({ id: "1", name: "ก", phone: "02-123-4567 ต่อ 12" }); assert.equal(odd.phoneHidden, false); assert.equal(odd.phone, "021234567");
  ok("R1-M2 phone number: no prefetch, one request per press, nothing kept, clear reason when not callable");
}
// ก3: กดโทรแล้วยกเลิก
{
  const cs = m.callStore, T = { ...SC, contactId: "c1", dealId: "d1" };
  const play = (...ev) => { cs.clearCall(); cs.markCall(T, 0); let out = null; for (const [s, at] of ev) out = cs.onAppState(s, at) ?? out; return out; };
  assert.equal(play(["inactive", 500], ["active", 4000], ["background", 600_000], ["active", 720_000]), null, "ยกเลิก แล้ว 10 นาทีต่อมาไปแอปอื่น");
  assert.equal(play(["inactive", 500], ["active", 2000], ["background", 9000], ["active", 60_000]), null, "ยกเลิก แล้วออกจากแอปใน 15 วินาที");
  assert.equal(play(["background", 20_000], ["active", 60_000]), null, "ลงพื้นหลังช้าเกินกว่าจะเป็นการโทร");
  assert.equal(play(["background", 1000], ["active", 2500]), null, "ออกไปแวบเดียว");
  assert.equal(play(["inactive", 500], ["active", 1500], ["inactive", 1600], ["background", 2000], ["active", 62_000]).durationSec, 60, "iOS: หน้าต่างปิดแล้วหน้าโทรขึ้นทันที = โทรจริง");
  assert.deepEqual(play(["background", 1000], ["active", 193_000]), { ...T, durationSec: 192, startedAt: 1000 });
  assert.equal(cs.hasPending(), false);
  ok("R1-M3 cancelled dial never opens the sheet later; length = time really in the background");
}
// ก7: companies.create ตามโค้ดเซิร์ฟเวอร์
{
  const w = m.wire;
  assert.deepEqual(w.companyCreatedOf({ companyId: "new", created: true, duplicateOf: null, candidates: [] }), { kind: "created", id: "new" });
  assert.deepEqual(w.companyCreatedOf({ companyId: "new", created: true, duplicateOf: null, candidates: [{ companyId: "old", reason: "NAME" }] }), { kind: "similar", id: "new", like: ["old"] }, "ชื่อคล้าย = เพิ่มแล้ว ต้องเตือน");
  assert.deepEqual(w.companyCreatedOf({ companyId: "old", created: false, duplicateOf: "old", candidates: [] }), { kind: "exists", id: "old" }, "ไม่ได้เพิ่ม = เปิดของเดิม");
  // ก8 · ก9 · ก10
  const p = (channel) => w.companyOf({ company: { id: "c", name: "A" }, owner: null, kpis: {}, contacts: [{ contactId: "p", name: "ก", roleLabel: "", jobTitle: null, isPrimary: false, channel }], deals: [], documents: [], timeline: Array(50).fill(0), accountLinked: false });
  assert.deepEqual(["LINE", "EMAIL", "PHONE", null].map((x) => p(x).people[0].canCall), [true, true, true, false]); assert.equal(p(null).moves, "50+");
  assert.equal(w.missingFieldOf({ status: 422, detail: 'ช่อง "แหล่งที่มา" เป็นข้อมูลที่ต้องกรอก' }), "แหล่งที่มา"); assert.equal(w.missingFieldOf({ status: 422, detail: "เบอร์ไม่ถูกต้อง" }), null);
  await withServer(() => ({ error: "validation", status: 422, th: 'ช่อง "แหล่งที่มา" เป็นข้อมูลที่ต้องกรอก' }), async () => { const e = await m.api.crmApi.createLead(SC, {}, "k").catch((x) => x); assert.match(m.api.crmErrorText(e), /“แหล่งที่มา”.*หน้าเว็บ/); });
  assert.deepEqual(w.leadBody("คุณ สมชาย ใจดี", "0812345678"), { titleTh: "คุณ", firstName: "สมชาย", lastName: "ใจดี", phone: "0812345678" });
  assert.deepEqual(w.leadBody("Mr. John Smith", "a@b.co"), { titleTh: "Mr.", firstName: "John", lastName: "Smith", email: "a@b.co" });
  assert.deepEqual(w.leadBody("คุณ", "a@b.co"), { firstName: "คุณ", email: "a@b.co" }); assert.deepEqual(w.leadBody("สมชาย ใจดี", "a@b.co"), { firstName: "สมชาย", lastName: "ใจดี", email: "a@b.co" });
  ok("R1-M7..M10 company answers read as the server means them, call button, required-field text, honorific");
}
// 8ช: หลังบันทึก ถามเท่าที่จำเป็น · คีย์กันซ้ำข้ามแผ่น
{
  const opens = []; const st = new m.entityStore.EntityStore({ open: async (part, prev) => { opens.push(part); return { v: opens.length, prev: !!prev }; }, titleOf: () => "", sleep: async () => {}, onData() {}, onLoadError() {}, onGone() {} });
  await st.live.load(); assert.deepEqual(opens, ["all"]);
  await st.write(async () => ({ v: 99 }), { load: "none", patch: (d, r) => ({ ...d, v: r.v }) }); await settle();
  assert.deepEqual(opens, ["all"]); assert.equal(st.data.v, 99);
  await st.write(async () => {}, { load: "self" }); await settle(); assert.deepEqual(opens, ["all", "self"]);
  await Promise.all([st.write(async () => {}, { load: "self" }), st.write(async () => {}, { load: "all" })]); await settle(); assert.deepEqual(opens, ["all", "self", "all"], "สองคำสั่งพร้อมกัน = โหลดครั้งเดียว ครบกว่า");
  await assert.rejects(st.write(async () => { throw offline(); }, { load: "none" })); await settle(); assert.equal(opens.length, 4, "ไม่รู้ผล = ถามของจริง");
  let k = 0; const ring = m.net.keyring(() => `k${++k}`); const a = ring.keyFor({ id: "A", body: 1 });
  ring.settled({ id: "A", body: 1 }, offline()); assert.notEqual(ring.keyFor({ id: "B", body: 1 }), a); assert.equal(ring.keyFor({ id: "A", body: 1 }), a, "ลูกค้าคนอื่นคั่นกลาง คีย์เดิมยังอยู่");
  ring.settled({ id: "A", body: 1 }); assert.notEqual(ring.keyFor({ id: "A", body: 1 }), a);
  ok("R1-8 after saving only the needed part is reloaded; retry key survives other commands");
}
// ก2: บันทึกสายล้มหลังออกจากโซน CRM
{
  const cs = m.callStore, O = "u1:t", d1 = { n: 1 }, d2 = { n: 2 }; const got = []; let free = true;
  assert.equal(cs.returnCall(O, d1), "kept", "ไม่มีโซนเปิดอยู่ = เก็บไว้");
  assert.equal(cs.takeCallDraft("u1:other"), null, "คนละร้านไม่เห็น"); assert.equal(cs.takeCallDraft(O), d1, "กลับเข้าโซน = เปิดคืน"); assert.equal(cs.takeCallDraft(O), null, "ครั้งเดียว");
  const off = cs.hostCalls({ owner: O, offer: (x) => (free ? (got.push(x), true) : false) });
  assert.equal(cs.returnCall(O, d1), "shown"); assert.deepEqual(got, [d1]);
  free = false; assert.equal(cs.returnCall(O, d1), "kept", "มีแผ่นของสายอื่นเปิดอยู่ = รอ ไม่ทิ้ง"); assert.equal(cs.returnCall(O, d2), "kept");
  assert.equal(cs.returnCall("u1:other", d2), "kept"); assert.equal(cs.takeCallDraft(O), d1); assert.equal(cs.takeCallDraft(O), d2);
  off(); free = true; assert.equal(cs.returnCall(O, d1), "kept"); assert.equal(got.length, 1);
  cs.keepCallDraftsOf("u2:t", null); assert.equal(cs.takeCallDraft(O), null, "คนอื่นเข้าใช้เครื่อง = ทิ้งของคนก่อน");
  ok("R2-3 call log failed after leaving the CRM: kept in memory, reopened on return, per person + shop");
}
// ก3: ไม่รู้ผล ≠ ยังไม่ได้บันทึก
{
  const N = m.net, late = m.useSend.lateText;
  assert.deepEqual([offline(), new Error("timeout"), err(502, "error"), err(500, "internal"), err(409, "idempotency_in_progress"), err(409, "idempotency_outcome_unknown")].map(N.unsureOf), [true, true, true, true, true, true]);
  assert.deepEqual([err(422, "validation"), err(403, "scope_missing"), err(404, "not_found"), err(409, "stage_requirements")].map(N.unsureOf), [false, false, false, false]);
  assert.deepEqual(m.api.whyOf(offline()), { text: "ยังไม่รู้ว่าบันทึกสำเร็จไหม ตรวจดูก่อนกดอีกครั้ง", unsure: true });
  for (const l of ["th", "en"]) {
    assert.ok(!/ยังไม่ได้บันทึก|was not saved/.test(late(tr(l), "แก้ไข", "ก", m.api.whyOf(offline())))); assert.match(late(tr(l), "แก้ไข", "ก", { text: "ไม่มีสิทธิ์", unsure: false }), /(ยังไม่ได้บันทึก|was not saved) · ไม่มีสิทธิ์/);
    for (const k of ["lateTickUnsure", "lateNoteUnsure", "lateTaskUnsure", "lateCreateUnsure", "lateUnsureSave", "unsure"]) assert.match(tr(l)(k, { title: "ก", what: "ข" }), /ยังไม่รู้ว่า|do not know if/);
  }
  // ลองใหม่เนื้อเดิม = รหัสเดิม · ตั้งค่าช่องเดียวกันเป็นค่าอื่นไปแล้ว = รหัสใหม่ · โน้ตคั่นกันได้
  const keys = []; let down = true; const at = { who: "k", kind: "people", id: "c9" }; const st = new m.entityStore.EntityStore({ open: async () => ({}), titleOf: () => "", sleep: async () => {}, onData() {}, onLoadError() {}, onGone() {} }); await st.live.load();
  const act = (name, body) => m.entityAct.runAct(st, at, name, body, async (k) => { keys.push(k); if (down) throw offline(); }, { load: "none" }, async () => {});
  assert.equal((await act("lead", "NEW")).unsure, true); await act("lead", "NEW"); assert.equal(new Set(keys).size, 1);
  down = false; assert.equal(await act("lead", "QUALIFIED"), null); await act("lead", "NEW"); assert.equal(new Set(keys).size, 3, "ก (ไม่รู้ผล) → ข → ก = คำสั่งใหม่");
  keys.length = 0; down = true; await act("archive", "เหตุผล"); down = false; await act("restore", "เหตุผล"); await act("archive", "เหตุผล"); assert.equal(new Set(keys).size, 3, "เก็บ → กู้คืน → เก็บ");
  keys.length = 0; down = true; await act("note", "A"); down = false; await act("note", "B"); await act("note", "A"); assert.equal(new Set(keys).size, 2, "โน้ต ก ส่งซ้ำด้วยรหัสเดิม");
  // แผ่นใหม่บันทึกสำเร็จแล้ว ร่างที่ค้างของแผ่นก่อนไม่โผล่อีก · ข่าวเก่าไม่แสดง · ข้อความล้มไม่ถูกข้อความสำเร็จทับ
  const SS = m.sheetSend, ends = (open) => ({ isOpen: () => open, done() {}, failed() {}, late() {}, draft: { key: "u:t/x", values: (w) => w } });
  await SS.settleSheet(async () => "ล้ม", ends(false)); assert.equal(SS.peekDraft("u:t/x"), "ล้ม"); await SS.settleSheet(async () => null, ends(true)); assert.equal(SS.peekDraft("u:t/x"), undefined);
  await SS.settleSheet(async () => "ล้ม", ends(false)); SS.keepDraftsOf("u"); assert.equal(SS.peekDraft("u:t/x"), "ล้ม"); SS.keepDraftsOf("z"); assert.equal(SS.peekDraft("u:t/x"), undefined);
  const heard = [], hear = (now) => m.bus.onSay("o:s", (x) => heard.push(x), false, now)();
  m.bus.say({ owner: "o:s", text: "เก่า", bad: true }, 0); hear(11 * 60_000); assert.deepEqual(heard, []);
  m.bus.say({ owner: "o:s", text: "ล้ม", bad: true }, 0); m.bus.say({ owner: "o:s", text: "สำเร็จ", bad: false }, 1000); hear(2000); assert.deepEqual(heard, [{ owner: "o:s", text: "ล้ม", bad: true }]);
  ok("R2-4 unknown result is never called 'not saved'; same body keeps its key, a changed setting gets a new one");
}
// ก4: iPhone กดยกเลิกในหน้าต่างโทร
{
  const cs = m.callStore, T = { ...SC, contactId: "c1", dealId: null };
  const dial = (...ev) => cs.dialOut(async () => { for (const [s, at] of ev) cs.onAppState(s, at); throw new Error("Unable to open URL"); }, T, "0812345678", 0);
  assert.equal(await dial(["inactive", 300], ["active", 2000]), "cancelled"); assert.equal(cs.hasPending(), false);
  assert.equal(await dial(["inactive", 300]), "cancelled", "คำตอบมาก่อนแอปกลับมา"); assert.equal(cs.hasPending(), false);
  assert.equal(await dial(["inactive", 300], ["active", 16_000]), "cancelled", "คิดนานเกิน 15 วินาที");
  assert.equal(await dial(), "cannotOpen", "ไม่มีหน้าต่างขึ้นเลย = เปิดไม่ได้จริง"); assert.equal(cs.hasPending(), false);
  assert.equal(await dial(["inactive", 300], ["background", 900]), "dialed"); assert.equal(cs.onAppState("active", 60_900).durationSec, 60, "ออกไปโทรจริงแล้ว ข้อผิดพลาดของระบบไม่ลบสาย");
  assert.deepEqual(m.wire.phoneRead("0812345678 0898765432"), { why: "unreadable" }); assert.deepEqual(m.wire.phoneRead("โทร 081"), { why: "unreadable" }); assert.deepEqual(m.wire.phoneRead(" "), { why: "none" }); assert.deepEqual(m.wire.phoneRead("+66 81 234 5678"), { tel: "+66812345678" });
  ok("R2-5 cancelling the iPhone call prompt is silent; a device that cannot dial still says so");
}
// 7: โอนบริษัทจนมองไม่เห็น = ไม่ถามซ้ำ · 8: ระหว่างค้นไม่ถามทั้งทีม · แถบล้มอยู่นานพอ
{
  let opens = 0; const gone = []; const st = new m.entityStore.EntityStore({ open: async () => { opens++; return { name: "บ" }; }, titleOf: (d) => d.name, sleep: async () => {}, onData() {}, onLoadError() {}, onGone: (t) => gone.push(t) }); await st.live.load();
  const after = { load: (r) => (r.visible === false ? "none" : "all") };
  await st.write(async () => ({ visible: true }), after); await settle(); assert.equal(opens, 2);
  await st.write(async () => ({ visible: false }), after); st.gone(); await settle(); assert.equal(opens, 2); assert.deepEqual(gone, ["บ"]);
  const r = customerRig((a) => pageOf(a.q ? [] : a.owner ? [row("1")] : [row("1"), row("2", "z")])); await r.ps.reload(); await settle();
  r.calls.length = 0; await r.type("ก");
  assert.deepEqual(r.calls.map((x) => [x.q, x.owner]), [["ก", "u"]], "ค้นใน ของฉัน ไม่เจอ = ไม่ถามทั้งทีม"); assert.equal(r.see(), "empty"); assert.equal(r.ps.state.meta.whose, "mine", "ไม่สลับเป็นทั้งทีมให้เอง");
  assert.ok(m.useBar.BAD_BAR_MS >= 6000);
  ok("R2-7/8 hidden company is not asked again; searching never asks for the whole team; failure bar stays long enough");
}
// ═════════════════════════ C4-R3 ═════════════════════════
/** แผ่นแก้ไขจำลอง: EntityStore + runAct + ฟังก์ชันของ editForm.ts ตามลำดับเดียวกับ useEditForm · ค่าที่พิมพ์ค้างเก็บเมื่อล้มหลังปิดแผ่น */
async function editRig(kind) {
  const F = m.editForm, at = { who: `e${Math.random()}:t`, kind, id: "c1" }, name = "firstName", hidden = [];
  const sv = { row: { firstName: "ก", phone: "081", email: "", jobTitle: "x" }, sent: [], gets: 0, lose: 0, drop: 0, down: false, refuse: false, gate: null };
  const st = new m.entityStore.EntityStore({ open: async () => { sv.gets++; if (sv.down) throw offline(); return { ...sv.row }; }, titleOf: () => "", sleep: () => new Promise(() => {}), onData() {}, onLoadError() {}, onGone() {}, onLoaded: () => m.entityAct.learnEntity(at) });
  await st.live.load();
  const D = F.editDoubtOf(m.entityAct.slotOf(at, "edit")); let kept;
  const open = () => {
    const mine = kept; kept = undefined;
    const o = { doubt: D, hidden, kept: mine }, x = { form: F.openEdit({ ...st.data }, o), on: true, fails: 0 };
    const shut = D.sheet(mine?.doubt), off = x.form.ready ? () => {} : st.fresh((ok) => { if (!ok) x.fails++; else if (!x.form.ready) x.form = F.knownEdit({ ...st.data }, o); });
    x.close = () => { if (x.on) { x.on = false; off(); shut(); } };
    x.type = (k, v) => void (x.form = F.typeEdit(x.form, k, v));
    x.save = async () => {
      const body = F.editBody(x.form, { doubt: D, name, hidden }); if (!Object.keys(body).length) return x.form.ready ? (x.close(), "closed") : "locked";
      const f = (x.form = F.sentEdit(x.form, body));
      const why = await F.sendEdit(D, body, () => m.entityAct.runAct(st, at, "edit", body, async () => { sv.sent.push(body); if (sv.gate) await sv.gate; if (sv.refuse) throw err(422, "validation"); if (sv.drop > 0) { sv.drop--; throw offline(); } Object.assign(sv.row, body); if (sv.lose > 0) { sv.lose--; throw offline(); } }, { load: "self" }, async () => {}));
      if (why && !x.on) kept = F.keepEdit(f, D);
      if (!why) x.close();
      return why;
    };
    return x;
  };
  return { sv, st, D, open, hidden, kept: () => kept };
}
// 1: แผ่นแก้ไข — ก → ข คำตอบหาย → พิมพ์ ก กลับ → บันทึก ต้องส่ง ก จริง
for (const kind of ["people", "firms"]) {
  const r = await editRig(kind), { sv } = r; let x = r.open();
  assert.equal(await x.save(), "closed", "ไม่ได้แก้อะไร = ไม่ส่ง");
  x = r.open(); x.type("phone", "099"); x.type("jobTitle", "y"); sv.lose = 2; assert.equal((await x.save()).unsure, true); await settle(); assert.equal(sv.row.phone, "099");
  x.type("phone", "081"); assert.equal(await x.save(), null); assert.deepEqual(sv.sent.at(-1), { phone: "081", jobTitle: "y" }, "คืนช่องเดียว = ช่องนั้นต้องถูกส่ง"); assert.equal(sv.row.phone, "081"); await settle();
  assert.deepEqual(r.D.list(), []); x = r.open(); assert.ok(x.form.ready, "ไม่มีอะไรค้าง = เปิดแก้ได้ทันที"); x.type("phone", "0"); x.type("phone", "081"); assert.equal(await x.save(), "closed", "สำเร็จแล้ว = ลืม");
  x = r.open(); x.type("phone", "099"); sv.lose = 2; await x.save(); x.type("phone", "081"); sv.refuse = true; await x.save(); sv.refuse = false; assert.deepEqual(r.D.list(), ["phone"], "ถูกปฏิเสธ = ช่องที่ไม่รู้ผลยังค้าง");
  assert.equal(await x.save(), null, "คืนทุกช่อง ก็ต้องส่ง ไม่ใช่ปิดแผ่นเงียบ"); assert.equal(sv.row.phone, "081"); await settle();
  // พิมพ์ค่าเดิมกลับ แล้วปิดแผ่นระหว่างส่ง คำตอบหาย → เปิดคืน: ค่าที่พิมพ์ยังอยู่และส่งได้
  x = r.open(); x.type("phone", "099"); sv.lose = 2; await x.save(); await settle(); x.type("phone", "081"); sv.drop = 2; const p = x.save(); x.close(); await p; await settle(); assert.equal(sv.row.phone, "099");
  x = r.open(); assert.equal(x.form.ready, false); await settle(); assert.deepEqual([x.form.v.phone, x.form.was.phone, x.form.clash.length], ["081", "099", 0], "099 เป็นค่าที่เราเคยส่งเอง ไม่ใช่ของคนอื่น"); assert.equal(await x.save(), null); assert.equal(sv.row.phone, "081");
}
{
  const r = await editRig("people"), x = r.open(); r.sv.lose = 2; x.type("phone", "099"); x.type("email", "a@b.c"); await x.save(); r.hidden.push("email"); x.type("phone", "081"); x.type("email", "");
  assert.deepEqual(m.editForm.editBody(x.form, { doubt: r.D, name: "firstName", hidden: r.hidden }), { phone: "081" }, "ช่องที่ถูกปิดตามสิทธิ์ไม่ถูกส่ง"); r.D.known(); assert.equal(r.D.list().length, 2, "แผ่นยังเปิด = ยังไม่ลืม"); x.close(); assert.equal(r.D.list().length, 0);
  const hook = src("useEditForm.ts"); for (const w of ["openEdit(o.now", "knownEdit(o.now", "typeEdit(f, k, x)", "editBody(form, {", "sendEdit(doubt, body", "keepEdit(mine, doubt)", "useFresh(ask ? o.store : null)"]) assert.ok(hook.includes(w), w);
  for (const f of ["ContactSheets.tsx", "CompanySheets.tsx"]) { const s = src(f); assert.match(s, /useEditForm\(\{/); assert.match(s, /disabled=\{e\.busy \|\| !e\.ready\}/); assert.equal(s.match(/editable=\{!hidden && e\.ready\}/g).length, 1); }
  ok("R3-1 edit sheet: a field whose result is unknown is always sent again, even when typed back to the old value");
}
// 2: เปิดแผ่น = ถามค่าจริงก่อน แล้วจึงกดได้ · โหลดล้ม = บอก + ลองใหม่
{
  const sv = consentServer({ optOut: true });
  await withServer(sv.reply, async () => {
    const r = await contactRig(sv); sv.set("marketing", true); // คนอื่นเปลี่ยนเป็น "รับ" ระหว่างที่จอค้าง "ไม่รับ"
    const seen = []; r.ui.known = false; const off = r.st.fresh((x) => { seen.push(x); r.ui.known ||= x; });
    assert.equal(r.shown("marketing"), false); for (const row of r.rows()) for (const b of row.buttons) { assert.ok(b.disabled); b.press(); } await settle();
    assert.equal(sv.puts, 0, "ยังไม่รู้ค่าจริง = กดไม่ได้ทุกปุ่ม"); assert.deepEqual(seen, [true]); assert.equal(sv.gets, 2, "หนึ่งคำขอต่อการเปิด");
    assert.equal(r.shown("marketing"), true); assert.ok(r.tap("marketing", "no"), "ลูกค้าย้ำว่าไม่รับ = กดได้"); await settle(); assert.equal(sv.value("marketing"), false); off();
    sv.blind = true; const got = []; const off2 = r.st.fresh((x) => got.push(x)); await settle(); assert.deepEqual(got, [false]); off2();
    sv.blind = false; const off3 = r.st.fresh((x) => got.push(x)); await settle(); assert.deepEqual(got, [false, true], "ลองใหม่ได้ · เลิกฟังแล้วไม่ถูกเรียก"); off3();
    // เปิดแผ่นใหม่ระหว่างที่คำสั่งยังส่งอยู่: ค่าที่โหลดคาบเกี่ยวไม่นับ ต้องได้ค่าหลังคำสั่งจบ
    let open; const gate = new Promise((yes) => (open = yes)), real = sv.reply; sv.reply = real; const f = globalThis.fetch; globalThis.fetch = async (u, o) => { if (o.method === "PUT") await gate; return f(u, o); };
    r.tap("marketing", "yes"); const late = []; const off4 = r.st.fresh((x) => late.push([x, r.st.data.contact.optOut])); await settle(); assert.deepEqual(late, []); open(); await settle(); assert.deepEqual(late, [[true, false]]); off4();
  });
  const sheets = src("ContactSheets.tsx"); assert.equal(sheets.match(/= useFresh\(/g).length, 3, "ความยินยอม · สถานะ · เก็บ/กู้คืน");
  assert.equal(src("CompanySheets.tsx").match(/= useFresh\(/g).length, 1);
  ok("R3-2 opening a sheet asks the server once; nothing can be pressed until the current value is known");
}
// 3: ทั้งแผ่นมาจาก consentRows — ไฮไลต์ = ค่าในเซิร์ฟเวอร์ · กดปุ่มไหน เซิร์ฟเวอร์ได้ค่าของปุ่มนั้น ไม่ว่าจอแสดงอะไรอยู่
for (const row of [...MAIN, "ch:EMAIL"])
  for (const start of [true, false])
    for (const key of ["yes", "no"]) {
      const sv = consentServer({ optOut: !start, trackingOptOut: !start, channels: [{ channel: "EMAIL", label: "อีเมล", granted: start }] }), want = key === "yes";
      await withServer(sv.reply, async (calls) => {
        const r = await contactRig(sv), x = r.rows().find((y) => y.row === row);
        assert.deepEqual(x.buttons.map((b) => [b.key, b.on, b.disabled]), [["yes", start, start], ["no", !start, !start]], "ปุ่มที่ไฮไลต์ = ค่าจริง");
        x.buttons.find((b) => b.key === key).press();
        assert.deepEqual(r.rows().map((y) => [y.row, y.saving]).filter(([, s]) => s), want === start ? [] : [[row, true]], "บอกว่ากำลังบันทึกในแถวนั้นแถวเดียว");
        await settle(); assert.equal(sv.value(row), want); assert.equal(sv.puts, want === start ? 0 : 1);
        for (const c of calls.filter((y) => y.method === "PUT")) assert.equal(row.startsWith("ch:") ? c.body.granted : !c.body.optOut, want, "เนื้อที่ส่ง = ค่าของปุ่ม");
      });
    }
ok("R3-3 the sheet's own rows: highlight = server value, press = that button's value (3 rows x 2 starts x 2 buttons)");
// 5: ร่างบันทึกสายหมดอายุ
{
  const cs = m.callStore, O = "u1:t", H = 3_600_000, d = { n: 1 }; cs.keepCallDraftsOf(O, "s1");
  cs.returnCall(O, d, 0); assert.equal(cs.takeCallDraft(O, 3 * H - 1), d); cs.returnCall(O, d, 3 * H - 1); assert.equal(cs.takeCallDraft(O, 3 * H), null, "เปิดคืนแล้วกลับไปรอ = นับจากครั้งแรก");
  const a = { n: 2 }, b = { n: 3 }; cs.returnCall(O, a, 0); cs.returnCall(O, b, 2 * H); assert.equal(cs.takeCallDraft(O, 4 * H), b, "ใบเก่าหมดอายุ ใบใหม่ยังอยู่");
  const keep = () => cs.returnCall(O, { n: 4 }); keep(); cs.keepCallDraftsOf(O, "s1"); assert.ok(cs.takeCallDraft(O), "คนเดิม ร้านเดิม เข้าระบบครั้งเดิม = ยังอยู่");
  keep(); cs.keepCallDraftsOf("u1:t2", "s1"); cs.keepCallDraftsOf(O, "s1"); assert.equal(cs.takeCallDraft(O), null, "สลับร้าน = ทิ้ง");
  keep(); cs.keepCallDraftsOf(O, "s2"); assert.equal(cs.takeCallDraft(O), null, "ออกจากระบบแล้วเข้าใหม่ = ทิ้ง");
  assert.equal(cs.loginTag(null), null); assert.notEqual(cs.loginTag("aaa"), cs.loginTag("aab")); assert.ok(!cs.loginTag("secret-token").includes("secret"));
  ok("R3-5 kept call log expires after 3 hours, on shop switch and on signing in again");
}
// ต่ำ 2: รู้ค่าจริงแล้ว คำสั่งตั้งค่าอื่นก็ต้องเป็นคำสั่งใหม่ · ข้อความของแผ่นสั้นพอ
{
  const at = { who: "k3", kind: "people", id: "c1" }, seen = new Map(), srvr = { lead: "NEW" }; let lose = 0;
  const st = new m.entityStore.EntityStore({ open: async () => ({ ...srvr }), titleOf: () => "", sleep: async () => {}, onData() {}, onLoadError() {}, onGone() {}, onLoaded: () => m.entityAct.learnEntity(at) }); await st.live.load();
  const set = (v) => m.entityAct.runAct(st, at, "lead", v, async (k) => { if (!seen.has(k)) { seen.set(k, v); srvr.lead = v; } if (lose > 0) { lose--; throw offline(); } }, { load: "none", patch: (d) => ({ ...d, lead: v }) }, async () => {});
  lose = 2; await set("CONTACTED"); await settle(); srvr.lead = "QUALIFIED"; await st.live.load(true); assert.equal(st.data.lead, "QUALIFIED");
  assert.equal(await set("CONTACTED"), null); assert.equal(srvr.lead, "CONTACTED", "ไม่ใช่คำตอบเก่าของรหัสเดิม"); assert.equal(st.data.lead, srvr.lead);
  assert.match(tr("th")("marketingNoChannel"), /^ยังส่งไม่ได้ · ต้องมีอย่างน้อยหนึ่งช่องทางที่ยินยอมด้านล่าง$/);
  for (const l of ["th", "en"]) for (const k of ["consentMember", "consentHint", "consentChecking", "marketingOff", "marketingNoChannel", "freshFail"]) assert.ok(tr(l)(k).length <= 90, `${l} ${k} ยาวเกินสองบรรทัดบนจอ 360`);
  ok("R3-6 once the real value is loaded, setting it again is a new command; sheet texts stay short");
}
// ก4 (มติเจ้าของ): บันทึกสายสำเร็จ + ลูกค้ายัง "ใหม่" = ชวนเปลี่ยนเป็น "ติดต่อแล้ว"
{
  const I = m.callInvite, now = (lead, archived = false) => ({ lead, archived }), base = { logged: null, canEdit: true, now: now("NEW"), asked: false };
  assert.equal(I.shouldInvite(base), true);
  for (const lead of ["CONTACTED", "QUALIFIED", "UNQUALIFIED", "NURTURE"]) assert.equal(I.shouldInvite({ ...base, now: now(lead) }), false, lead);
  for (const x of [{ logged: { text: "", unsure: true } }, { logged: { text: "", unsure: false } }, { canEdit: false }, { now: now("NEW", true) }, { now: null }, { asked: true }]) assert.equal(I.shouldInvite({ ...base, ...x }), false, JSON.stringify(x));
  let reads = 0; const never = () => new Promise(() => {}); const ask = (o = {}) => I.logThenAsk({ log: async () => ({ activityId: "a1" }), canEdit: () => true, read: async () => { reads++; return now("NEW"); }, sleep: never, ...o });
  const unsure = { text: "x", unsure: true }; assert.deepEqual(await ask({ log: async () => unsure }), { why: unsure, invite: false }); assert.deepEqual(await ask({ canEdit: () => false }), { why: null, invite: false }); assert.equal(reads, 0, "ไม่รู้ผล/ไม่มีสิทธิ์ = ไม่อ่านลูกค้าด้วย");
  assert.deepEqual(await ask({ read: async () => { throw offline(); } }), { why: null, invite: false }, "อ่านไม่ได้ ไม่ทำให้สายที่บันทึกแล้วดูล้ม"); assert.deepEqual(await ask({ read: never, sleep: async () => {} }), { why: null, invite: false }, "ช้า = ไม่ชวน");
  assert.deepEqual(await ask(), { why: null, invite: true }); assert.deepEqual(await ask(), { why: null, invite: false }, "ครั้งเดียวต่อการบันทึกหนึ่งครั้ง (ส่งซ้ำได้แถวเดิม)"); assert.equal((await ask({ log: async () => ({ activityId: "a2" }) })).invite, true, "สายใหม่ = ชวนใหม่ได้");
  // สิทธิ์: รู้แน่เท่านั้น
  assert.deepEqual(["OWNER", "MANAGER", "STAFF", undefined].map((r) => I.canEditContact("p:t", r)), [true, true, false, false]);
  const at = { who: "p:t", kind: "people", id: "c1" }, st = new m.entityStore.EntityStore({ open: async () => ({}), titleOf: () => "", sleep: async () => {}, onData() {}, onLoadError() {}, onGone() {} }); await st.live.load();
  const act = (name, fn, kind = "people") => m.entityAct.runAct(st, { ...at, kind }, name, 1, fn, { load: "none" }, async () => {});
  await act("note", async () => {}); await act("owner", async () => {}, "firms"); assert.equal(I.canEditContact("p:t", "STAFF"), false, "โน้ต/บริษัทไม่ได้พิสูจน์สิทธิ์นี้");
  await act("tags", async () => {}); assert.equal(I.canEditContact("p:t", "STAFF"), true); assert.equal(I.canEditContact("p:other", "STAFF"), false, "คนละร้าน");
  await act("lead", async () => { throw err(422, "validation"); }); assert.equal(I.canEditContact("p:t", "STAFF"), true); await act("lead", async () => { throw err(403, "scope_missing"); }); assert.equal(I.canEditContact("p:t", "MANAGER"), false, "เพิ่งถูกปฏิเสธ = ไม่ชวน");
  // กด "เปลี่ยน": ดูค่าจริงก่อนเขียน
  let writes = 0; const mark = (lead, o = {}) => I.markContacted({ tried: false, read: async () => now(lead), write: async () => { writes++; return null; }, whyRead: m.api.whyOf, tell: (p) => told.push(p && p.lead), ...o }), told = [];
  assert.deepEqual(await mark("NEW"), { why: null, moved: null }); assert.equal(writes, 1);
  assert.deepEqual(await mark("CONTACTED"), { why: null, moved: null }); assert.deepEqual(await mark("QUALIFIED"), { why: null, moved: "status" }); assert.deepEqual(await mark("NEW", { read: async () => now("NEW", true) }), { why: null, moved: "archived" }); assert.deepEqual(told, ["CONTACTED", "CONTACTED", "QUALIFIED", "NEW"], "จอข้างหลังรู้ค่าจริงทุกทางที่จบ รวมครั้งก่อนสำเร็จแต่คำตอบหาย");
  await mark("NEW", { write: async () => unsure }); assert.equal(told.at(-1), null, "ไม่รู้ผล = ให้จอถามเอง"); await mark("NEW", { write: async () => ({ text: "", unsure: false }) }); assert.equal(told.length, 5, "ถูกปฏิเสธ = ไม่มีอะไรเปลี่ยน"); assert.equal(writes, 1, "คนอื่นเลื่อนไปแล้ว = ไม่ดึงกลับ");
  const down = async () => { throw offline(); }; assert.equal((await mark("NEW", { read: down })).why.unsure, false, "ยังไม่ได้ส่งอะไร"); assert.equal((await mark("NEW", { read: down, tried: true })).why.unsure, true); assert.equal(writes, 1);
  ok("R4 after a saved call: invite only when the customer is still new, once, and never without the right");
}
// ═════════════════════════ C4-R4 ═════════════════════════
// 1: เปิดแผ่นแก้ไขใหม่ขณะช่องเดิมยังไม่รู้ผล ⇒ ห้ามส่งค่าที่ผู้ใช้ไม่ได้พิมพ์
for (const kind of ["people", "firms"]) {
  /** แก้เบอร์ 081 → 099 คำตอบหาย (`lost` = เซิร์ฟเวอร์เก็บแล้ว · ไม่งั้นไม่ถึงเซิร์ฟเวอร์) เน็ตหลุดต่อ แล้วปิดแผ่น */
  const begin = async (lost = true) => { const r = await editRig(kind), x = r.open(); x.type("phone", "099"); r.sv[lost ? "lose" : "drop"] = 2; r.sv.down = true; await x.save(); await settle(); x.close(); assert.equal(r.st.data.phone, "081", "จอยังเก่า"); r.sv.sent.length = 0; return r; };
  // ฉากของผู้ตรวจ: เปิดใหม่ก่อนรู้ค่าจริง → แก้ตำแหน่งอย่างเดียว
  let r = await begin(), x = r.open(); await settle(); x.type("jobTitle", "y"); await x.save(); assert.deepEqual(r.sv.sent.filter((b) => "phone" in b), [], "ช่องเบอร์ไม่ได้แตะ ห้ามถูกส่ง"); assert.equal(r.sv.row.phone, "099");
  assert.deepEqual([x.form.ready, x.form.v.jobTitle, x.fails, r.sv.sent.length], [false, "x", 1, 0], "ยังไม่รู้ค่าจริง = พิมพ์/บันทึกไม่ได้ และบอกว่าโหลดล้ม"); x.close();
  // เปิดซ้ำหลายรอบระหว่างเน็ตหลุด = ยังล็อก · เน็ตกลับ = ตั้งต้นจากค่าจริง เลิกสงสัย
  x = r.open(); await settle(); assert.equal(x.form.ready, false); x.close(); r.sv.down = false; const gets = r.sv.gets; x = r.open(); await settle(); assert.equal(r.sv.gets, gets + 1); assert.ok(x.form.ready); assert.equal(x.form.v.phone, "099"); assert.deepEqual(r.D.list(), []);
  x.type("jobTitle", "y"); assert.equal(await x.save(), null); assert.deepEqual(r.sv.sent, [{ jobTitle: "y" }]); assert.equal(r.sv.row.phone, "099"); await settle();
  // ผู้ใช้ตั้งใจพิมพ์ค่าเดิมกลับหลังเปิดใหม่ = ส่ง
  r = await begin(); r.sv.down = false; x = r.open(); await settle(); x.type("phone", "081"); await x.save(); assert.deepEqual(r.sv.sent, [{ phone: "081" }]); assert.equal(r.sv.row.phone, "081");
  // คนอื่นแก้ช่องเดียวกันระหว่างนั้น = ของเขาอยู่
  r = await begin(); r.sv.row.phone = "077"; r.sv.down = false; x = r.open(); await settle(); assert.equal(x.form.v.phone, "077"); x.type("jobTitle", "y"); await x.save(); assert.deepEqual(r.sv.sent, [{ jobTitle: "y" }]); assert.equal(r.sv.row.phone, "077");
  // ปิดแผ่นระหว่างที่คำสั่งยังส่งอยู่ แล้วเปิดใหม่ทันที: ยังไม่มีผลให้สงสัย แต่ค่าบนจอก็ยังเชื่อไม่ได้
  for (const how of ["ok", "lose"]) {
    r = await editRig(kind); let go; r.sv.gate = new Promise((yes) => (go = yes)); if (how === "lose") r.sv.lose = 2; x = r.open(); x.type("phone", "099"); const p = x.save(); x.close(); const y = r.open(); await settle(); assert.equal(y.form.ready, false, how);
    go(); await p; await settle(); assert.ok(y.form.ready); assert.equal(y.form.v.phone, "099"); r.sv.sent.length = 0; r.sv.gate = null; y.type("jobTitle", "y"); await y.save(); assert.deepEqual(r.sv.sent, [{ jobTitle: "y" }], how); assert.equal(r.sv.row.phone, "099");
  }
  // ล้มหลังปิดแผ่น = เปิดคืนพร้อมสิ่งที่พิมพ์ · ค่าจริงตัดสินรายช่อง: เก็บแล้ว = สำเร็จ · ยังไม่เก็บ = ยังเป็นช่องที่แก้ · คนอื่นแก้ = ค่าของเขา + บอก
  for (const [how, real, v, body] of [["lose", null, "099", {}], ["drop", null, "099", { phone: "099" }], ["lose", "077", "077", {}]]) {
    r = await editRig(kind); x = r.open(); x.type("phone", "099"); x.type("email", "z"); x.type("email", ""); r.sv[how] = 2; r.sv.down = true; const p = x.save(); x.close(); await p; await settle(); assert.deepEqual(r.kept().doubt, ["phone"]);
    if (real) r.sv.row.phone = real; r.sv.row.email = "new@x.y"; r.sv.down = false; await r.st.live.load(true); r.sv.sent.length = 0; // จอรู้ค่าจริงแล้วก่อนเปิดแผ่น: สิ่งที่พิมพ์ค้างยังต้องตรวจ
    x = r.open(); assert.equal(x.form.ready, false); await settle(); assert.equal(x.form.v.phone, v); assert.equal(x.form.v.email, "new@x.y", "พิมพ์แล้วแก้กลับเอง = ไม่ใช่สิ่งที่แก้"); assert.deepEqual(x.form.clash, real ? ["phone"] : []);
    await x.save(); assert.deepEqual(r.sv.sent, Object.keys(body).length ? [body] : [], `${how} ${real}`);
  }
}
{ for (const l of ["th", "en"]) for (const k of ["editNotYet", "editClash"]) assert.ok(tr(l)(k, { label: "x" }).length > 20); ok("R4-1 edit sheet reopened while a field is still unknown: loads the real value first and never sends what was not typed"); }
// ต่ำ: รายการงานไม่ค้างเมื่อเปิดแผ่นทันทีหลังบันทึกสาย · ร่างบันทึกสายไม่ถูกทิ้งตอนยังไม่รู้ว่าใคร · ชื่อไม่ติดคำไทย · การต่อสายในจอ
{
  const parts = []; let gate = null, down = false; const st = new m.entityStore.EntityStore({ open: async (part) => { parts.push(part); if (gate) await gate; if (down) throw offline(); return { part }; }, titleOf: () => "", sleep: () => new Promise(() => {}), onData() {}, onLoadError() {}, onGone() {} });
  await st.live.load(); let go; gate = new Promise((yes) => (go = yes)); void st.live.load(true); const off = st.fresh(() => {}); go(); await settle(); off(); assert.deepEqual(parts, ["all", "all", "all"], "คำขอทั้งใบที่ถูกแทน = ขอทั้งใบ");
  gate = null; parts.length = 0; st.fresh(() => {})(); await settle(); assert.deepEqual(parts, ["self"], "ไม่มีอะไรค้าง = เฉพาะตัว"); down = true; void st.live.load(true); await settle(); down = false; st.fresh(() => {})(); await settle(); st.fresh(() => {})(); await settle(); assert.deepEqual(parts.slice(1), ["all", "all", "self"], "โหลดทั้งใบล้ม = ยังค้างอยู่ จนได้คำตอบ");
  const cs = m.callStore, O = "g1:t", d = { n: 9 }; cs.keepCallDraftsOf(O, "g"); cs.returnCall(O, d); for (const [o, l] of [[":", null], ["g1:", "g"], [":t", "g"]]) cs.keepCallDraftsOf(o, l); assert.equal(cs.takeCallDraft(O), d, "ผู้ใช้/ร้านยังว่าง = ยังไม่ทิ้ง");
  cs.returnCall(O, { n: 1 }); cs.keepCallDraftsOf(":", null); cs.keepCallDraftsOf(O, "g2"); assert.equal(cs.takeCallDraft(O), null, "ออกแล้วเข้าใหม่ ยังทิ้ง"); cs.returnCall(O, { n: 1 }); cs.keepCallDraftsOf("g1:", "g2"); cs.keepCallDraftsOf("g1:t2", "g2"); assert.equal(cs.takeCallDraft(O), null, "สลับร้าน ยังทิ้ง");
  const words = ["strings.ts", "strings2.ts", "strings3.ts"].map((f) => src(f)).join("\n"); assert.deepEqual(words.match(/[ก-๙]\{\w+\}|\{\w+\}[ก-๙]/g), null, "ค่าที่แทรกต้องเว้นวรรคจากคำไทย"); assert.equal(tr("th")("callTitle", { name: "John" }), "คุยกับ John เป็นอย่างไร");
  const has = (f, ...w) => { const s = src(f); for (const x of w) assert.ok(s.includes(x), `${f}: ${x}`); };
  has("CallHost.tsx", 'crmApi.setLead(scope, contactId, "CONTACTED", key)', "canEditContact(who,", "keepCallDraftsOf(who, login)", "tried: s.unsure", "if (p) emitRow(", 'emitChanged("deal", scope.tenantId)'); has("useContact.ts", "learnConsent(deskOf("); has("useEntity.ts", "learnEntity({"); has("useFresh.ts", 'useState<Fresh["state"]>("wait")'); has("ContactSheets.tsx", 'disabled={s.busy || fresh.state !== "ok"}');
  ok("R4-2 behind-screen refresh after the invite, whole reload not lost, drafts kept while signed-in user is unknown, spacing around names");
}
// ═════════════════════════ C5 ส่วน ก ═════════════════════════
const uses = (f, ...w) => { const s = src(f); for (const x of w) assert.ok(s.includes(x), `${f}: ${x}`); };
/** ดีลเต็มรูปจากคำตอบของเซิร์ฟเวอร์ (ผ่าน dealOf ตัวจริง) */
const apiDeal = (o = {}) => ({ deal: { id: "d", title: "ทริป", valueSatang: 9600000, stageId: "a", expectedCloseAt: null, nextStep: null, ownerUserId: "u1", forecastCategory: "BEST_CASE", discountBp: 0, hasPendingLines: false, quotationDocId: null, invoiceDocId: null, ...o.deal }, pipeline: { id: "p1", name: "หลัก" }, stages: [["a", "OPEN"], ["b", "OPEN"], ["won", "WON"], ["lost", "LOST"]].map(([id, kind]) => ({ id, name: id, kind })), lines: o.lines ?? [], subtotalSatang: 0, discountSatang: 0, docs: o.docs ?? [], quotationDiffers: !!o.differs, history: o.history ?? [], timeline: [], company: null, contact: { id: "c", name: "c" }, owner: { name: "ธนา" }, lostReason: null });
const mkDeal = (o) => wire.dealOf(apiDeal(o));
const LINE = { id: "l1", productId: "sku", name: "ทริปดำน้ำ", qty: 12, unitPriceSatang: 650000, discountBp: 0, vatRateBp: 700, note: "เช้า", amountSatang: 7800000 };
const DOC = (docType, status = "DRAFT", id = docType) => ({ id, docType, docNo: null, status, grandTotal: 1 });
const G = m.dealMoney, U = m.dealMenu;

// ค้นหาทั้งระบบ
{
  const S = m.search, hit = (kind, i) => ({ kind, id: `${kind}${i}`, title: "x", sub: null, valueSatang: null });
  const hits = wire.hitsOf({ contacts: [{ id: "c1", name: "คุณมานพ", companyName: " ", leadStatus: "NEW", phone: "0812345678", matchedBy: "phone" }], companies: [{ id: "f1", name: "อันดามัน", industry: null, openDealCount: 9 }], deals: [{ id: "d1", title: "ทริป", stageName: "เสนอราคา", kind: "OPEN", valueSatang: 5, contactName: "คุณมานพ" }] });
  assert.deepEqual(hits, [{ kind: "contact", id: "c1", title: "คุณมานพ", sub: null, valueSatang: null }, { kind: "deal", id: "d1", title: "ทริป", sub: "คุณมานพ · เสนอราคา", valueSatang: 5 }, { kind: "company", id: "f1", title: "อันดามัน", sub: null, valueSatang: null }], "ช่องที่ไม่รู้จัก (เบอร์/เหตุที่เจอ/ยอดทั้งระบบ) ไม่ผ่านถึงจอ");
  assert.deepEqual(S.groupHits(hits).map((g) => [g.kind, g.n]), [["contact", "1"], ["deal", "1"], ["company", "1"]]); assert.deepEqual(S.groupHits([]).map((g) => g.n), ["0", "0", "0"]);
  const ten = S.groupHits(Array.from({ length: 10 }, (_, i) => hit("deal", i))); assert.equal(ten[1].n, "10+"); assert.ok(S.hitsCapped(ten)); assert.ok(!S.hitsCapped(S.groupHits(hits)));
  // ต่อกับ PagedSearch ตัวจริง: หน่วง · คำว่างไม่ยิง · คำเก่าถูกยกเลิกและผลช้าถูกทิ้ง · ล้มแล้วลองใหม่
  const asked = [], open = {}; let fire = null, st = null, bad = false;
  const p = new m.pagedSearch.PagedSearch({ fetch: S.searchFetch((q, signal) => { asked.push([q, signal]); if (bad) return Promise.reject(offline()); return new Promise((ok) => (open[q] = ok)); }), onState: (x) => (st = x), setTimer: (f) => ((fire = f), 1), clearTimer: () => (fire = null) });
  assert.equal(S.searchView("", st), "start"); p.setQuery("มา"); assert.equal(S.searchView("มา", st), "loading"); assert.equal(asked.length, 0, "ยังไม่หยุดพิมพ์ = ไม่ยิง"); fire(); p.setQuery("มานพ"); assert.ok(asked[0][1].aborted, "คำเก่าถูกยกเลิก"); fire();
  open["มานพ"](hits); await settle(); open["มา"]([hit("deal", 1)]); await settle(); assert.equal(st.items.length, 3); assert.equal(S.searchView("มานพ", st), "rows");
  p.setQuery(" "); assert.equal(S.searchView(" ", st), "start"); fire(); await settle(); assert.equal(asked.length, 2, "คำว่างไม่ยิง"); bad = true; p.setQuery("ก"); fire(); await settle(); assert.equal(S.searchView("ก", st), "error"); bad = false; void p.retry(); open["ก"]([]); await settle(); assert.equal(S.searchView("ก", st), "empty");
  // จอพูดเหมือนกันทุกสิทธิ์: ไม่มีคำว่าเบอร์/อีเมลในข้อความของจอค้นหา
  for (const l of ["th", "en"]) for (const k of ["searchAll", "searchStart", "searchStartSub", "noHits", "noHitsSub", "noHitContact", "noHitDeal", "noHitCompany", "hitsCapped"]) assert.ok(!/เบอร์|อีเมล|โทร|phone|email/i.test(tr(l)(k)), k);
  uses("useSearch.ts", "searchFetch(", "searchView(q, state)", "groupHits("); for (const f of ["index.tsx", "deals.tsx", "customers.tsx"]) uses(`../../../app/(app)/crm/n/${f}`, "onPress={nav.search}", "<WebMenuSheet");
  ok("C5-1 search: grouped, debounced, old words cancelled, never hints at what matched");
}
// เมนู ⋯ ของดีล
{
  const keys = (o, boss = true) => U.dealMenu(mkDeal(o), boss).map((x) => x.key), off = (o, k) => U.dealMenu(mkDeal(o), true).find((x) => x.key === k)?.off;
  assert.deepEqual(keys(), ["quote", "invoice", "edit", "owner", "forecast", "pipeline", "delete"]); assert.deepEqual(keys({}, false), ["quote", "invoice", "edit", "owner", "forecast", "delete"], "พนักงานย้ายสายงานไม่ได้");
  assert.deepEqual(keys({ deal: { stageId: "won" } }), ["reopen", "quote", "invoice", "edit", "owner", "forecast"], "ชนะแล้วลบไม่ได้"); assert.deepEqual(keys({ deal: { stageId: "lost" } }, false), ["quote", "invoice", "edit", "owner", "forecast", "delete"], "พนักงานเปิดดีลที่ปิดแล้วไม่ได้"); assert.ok(keys({ deal: { stageId: "lost" } }).includes("reopen"));
  assert.ok(!keys({ deal: { quotationDocId: "x" } }).includes("delete"), "มีเอกสารผูก (แม้อ่านไม่ได้) = ลบไม่ได้"); assert.equal(off({ docs: [DOC("INVOICE")] }, "quote"), "whyInvoiced"); assert.equal(off({ deal: { valueSatang: 0 } }, "invoice"), "whyNoValue"); assert.ok(!keys({ docs: [DOC("QUOTATION")] }).includes("quote"));
  assert.deepEqual(["OWNER", "MANAGER", "STAFF", undefined].map(U.isBoss), [true, true, false, false]);
  const P = (id, o = {}) => ({ id, name: id, archivedAt: null, stages: [{ name: "ชนะ", kind: "WON", sortOrder: 0 }, { name: "สอง", kind: "OPEN", sortOrder: 2 }, { name: "หนึ่ง", kind: "OPEN", sortOrder: 1 }], ...o });
  assert.deepEqual(U.pipelineChoices([P("p1"), P("p2"), P("p3", { archivedAt: "x" }), P("p4", { stages: [] })], "p1"), [{ id: "p2", name: "p2", stage: "หนึ่ง" }]);
  assert.deepEqual(U.reopenEffects(mkDeal({ deal: { stageId: "won", invoiceDocId: "x" } })), ["reopenWon", "reopenDocs", "reopenLog"]); assert.deepEqual(U.reopenEffects(mkDeal({ deal: { stageId: "lost" } })), ["reopenLost", "reopenLog"]);
  assert.deepEqual([["a", "เปิดผิด", true], ["a", " 1234 ", true], [null, "เปิดผิดนะ", true], ["a", "เปิดผิดนะ", false]].map(([stageId, reason, known]) => U.reopenReady({ stageId, reason, known })), [true, false, false, false]);
  uses("DealSheets.tsx", "dealMenu(d, ctl.boss)", "pipelineChoices(", "reopenReady(", "reopenEffects(d)", "<TwoStep"); for (const f of ["DealSheets.tsx", "LinesSheet.tsx", "WebMenu.tsx", "TimelineBody.tsx", "LinesBody.tsx", "Shell.tsx"]) { assert.ok(!/\bAlert\.|\bAlert\b[^\n]*react-native/.test(src(f)), f); assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(src(f)), `${f} ฝังสี`); }
  ok("C5-2 deal menu: only what can be done, closed rows carry a reason, manager-only actions hidden from staff");
}
// แก้ชื่อ มูลค่า วันปิด
{
  const E = m.dealEdit, d = mkDeal({ deal: { expectedCloseAt: "2026-12-30", valueSatang: 1250050 } }); assert.deepEqual(E.fieldsOf(d), { title: "ทริป", value: "12,500.5", closeAt: "2026-12-30" });
  assert.deepEqual(E.lockedFields(d), { title: null, value: null }); assert.equal(E.lockedFields(mkDeal({ lines: [LINE] })).value, "valueFromLines"); assert.equal(E.lockedFields(mkDeal({ deal: { stageId: "won" } })).value, "valueClosed"); assert.equal(E.lockedFields(mkDeal({ deal: { title: "โทร xxxxxxx678" } })).title, "hiddenTitle");
  assert.deepEqual(["", "0", "20,000,001", "12"].map(E.valueProblem), ["needValue", null, "tooMuch", null]); assert.deepEqual(E.dealPatch({ title: "ก", value: "1,000.5", closeAt: null }), { title: "ก", valueSatang: 100050, expectedCloseAt: null }); assert.deepEqual(E.dealPatch({ closeAt: "2027-01-02" }), { expectedCloseAt: "2027-01-02" });
  // ผ่าน editForm ตัวจริง: แก้วันอย่างเดียว = ส่งวันอย่างเดียว
  const F = m.editForm, D = new F.EditDoubt(); let f = F.openEdit(E.fieldsOf(d), { doubt: D, hidden: [false, false] }); f = F.typeEdit(f, "closeAt", ""); assert.deepEqual(E.dealPatch(F.editBody(f, { doubt: D, name: "title", hidden: [false, false] })), { expectedCloseAt: null });
  uses("DealSheets.tsx", "send: (body) => ctl.edit(dealPatch(body))", "valueProblem(e.v.value)", "lockedFields(d)"); ok("C5-2 edit deal: only edited fields, locked fields explained, masked name never sent back");
}
// ออกเอกสารได้ไหม
{
  const q = (o) => G.docState("quote", mkDeal(o)), i = (o) => G.docState("invoice", mkDeal(o));
  assert.equal(q({}), "ok"); assert.equal(q({ docs: [DOC("INVOICE")] }), "invoiced"); assert.equal(q({ docs: [DOC("INVOICE", "VOIDED")] }), "ok", "ใบแจ้งหนี้ที่ยกเลิกแล้วไม่ขวาง"); assert.equal(q({ deal: { quotationDocId: "INVOICE" }, docs: [DOC("INVOICE")] }), "invoiced", "ดูชนิดจริง ไม่ดูรหัสที่ดีลชี้");
  assert.equal(q({ docs: [DOC("QUOTATION"), DOC("INVOICE")] }), "has"); assert.equal(q({ docs: [DOC("QUOTATION", "CANCELLED")] }), "voided"); assert.equal(q({ deal: { valueSatang: 0 } }), "noValue"); assert.equal(q({ deal: { valueSatang: 0 }, lines: [LINE] }), "ok"); assert.equal(i({ docs: [DOC("QUOTATION")], differs: true }), "differs"); assert.equal(i({ docs: [DOC("INVOICE", "PAID")] }), "has");
  assert.deepEqual(G.nextDoc(mkDeal()), { kind: "quote", off: null }); assert.deepEqual(G.nextDoc(mkDeal({ docs: [DOC("INVOICE")] })), { kind: "quote", off: "whyInvoiced" }); assert.deepEqual(G.nextDoc(mkDeal({ docs: [DOC("QUOTATION")] })), { kind: "invoice", off: null }); assert.equal(G.nextDoc(mkDeal({ docs: [DOC("QUOTATION"), DOC("INVOICE")] })), null);
  for (const s of ["voided", "invoiced", "noValue", "differs"]) assert.ok(tr("th")(G.docWhy(s)).length > 10); assert.equal(G.docWhy("ok"), null); assert.equal(G.docStatus("SOMETHING"), null, "รหัสที่ไม่รู้จักไม่ถึงจอ");
  uses("LinesBody.tsx", "nextDoc(d)", "disabled={!!next.off}"); uses("DealSheets.tsx", "docState(kind, d)", 'disabled={s.busy || !known || st !== "ok"}'); ok("C5-3 documents: invoice without quotation blocks the quotation with a reason, checked by real document type");
}
// ออกใบเสนอราคา: รหัสกันซ้ำ · ไม่รู้ผล
{
  /** ดีลจำลอง + คำสั่งออกใบผ่าน DealStore/runAct ตัวจริง · เซิร์ฟเวอร์: รหัสเดิม = ใบเดิม · รหัสใหม่ก่อนใบก่อนหน้าเสร็จ = ใบใหม่ (จุดอ่อนที่รู้กัน) */
  let who = 0;
  const rig = async (o = {}) => {
    const sv = { docs: [], made: 0, keys: [], seen: new Set(), mode: "ok", down: false, gets: 0, ...o }, at = { who: `q${++who}:t`, kind: "deal", id: "d" }, written = [];
    const st = new DealStore({ open: async () => { sv.gets++; if (sv.down) throw offline(); return { deal: mkDeal({ docs: [...sv.docs] }), tasks: null }; }, onLoaded: (v) => m.entityAct.learnDeal(at, v.deal.docs.map((x) => x.type)), send: async () => {}, complete: async () => {}, note: async () => {}, missingOf, isDenied: () => false, newKey: () => "k", nowMs: () => 0, sleep: () => new Promise(() => {}), onData() {}, onNotice() {}, onAsk() {}, onLoadError() {}, onWritten: () => written.push(1), hidden: () => false, onLate() {}, onLateMove() {}, onGone() {} });
    const issue = () => m.entityAct.runAct(st, at, "quote", G.DOC_BODY.quote, async (k) => { sv.keys.push(k); if (sv.mode === "drop") throw offline(); if (sv.mode === "refuse") throw err(422, "validation"); if (!sv.seen.has(k)) { sv.seen.add(k); sv.made++; if (!sv.late) sv.docs = [DOC("QUOTATION")]; } if (sv.mode === "lose") throw offline(); return { created: true }; }, { load: "all" }, async () => {});
    await st.live.load(); return { st, sv, issue, written };
  };
  let r = await rig({ mode: "lose", late: true }); const w = await r.issue(); assert.equal(w.unsure, true); await settle(); assert.equal(G.docState("quote", r.st.data.deal), "ok", "ยังไม่เห็นใบ");
  await r.issue(); await r.st.live.load(true); r.sv.mode = "ok"; r.sv.late = false; assert.equal(await r.issue(), null); assert.equal(new Set(r.sv.keys).size, 1, "โหลดดีลคั่นกี่รอบ รหัสยังเดิม"); assert.equal(r.sv.made, 1, "ใบเดียว");
  // เห็นใบแล้ว = รู้ผลแล้ว · ออกจากระบบอื่นแล้วยกเลิก ฯลฯ ⇒ คำสั่งใหม่ใช้รหัสใหม่
  r = await rig({ mode: "lose" }); await r.issue(); await settle(); assert.equal(G.docState("quote", r.st.data.deal), "has"); r.sv.docs = []; r.sv.mode = "ok"; await r.st.live.load(true); await r.issue(); assert.equal(new Set(r.sv.keys).size, 2);
  // ถูกปฏิเสธชัดเจน = รหัสใหม่ (422 ถูกจำกับรหัสเดิม 24 ชม.) และไม่บอกจออื่น
  r = await rig({ mode: "refuse" }); assert.equal((await r.issue()).unsure, false); assert.equal(r.written.length, 0); r.sv.mode = "ok"; await r.issue(); assert.equal(new Set(r.sv.keys).size, 2); assert.equal(r.written.length, 1);
  assert.deepEqual(G.DOC_BODY, { quote: { validDays: 30 }, invoice: {} }); uses("useDeal.ts", "learnDeal({ who: owner", "act(doc, DOC_BODY[doc]"); uses("DealSheets.tsx", "retry();", "useAlready(st === \"has\" && !s.busy");
  // ถามค่าจริง: ได้ = ok · ล้ม = fail · หลังลบสำเร็จไม่โหลดต่อ
  r = await rig(); const got = []; const offf = r.st.fresh((x) => got.push(x)); await settle(); r.sv.down = true; void r.st.live.load(true); await settle(); offf(); assert.deepEqual(got, [true, false]); r.sv.down = false; const g0 = r.sv.gets; await r.st.write(async () => {}, { load: "none" }); r.st.removed(); await settle(); assert.equal(r.sv.gets, g0); assert.equal(r.st.data, null);
  ok("C5-3 issue quotation: one key until the document is seen, new key only after a clear answer");
}
// แก้รายการสินค้า
{
  const d = mkDeal({ lines: [LINE], deal: { discountBp: 525 } }), draft = G.draftOfLines(d); assert.deepEqual([draft.rows[0].qty, draft.rows[0].price, draft.rows[0].off, draft.endOff], ["12", "6,500", "", "5.25"]);
  assert.ok(G.sameLines(G.linesBody(draft), G.bodyOfDeal(d)), "เปิดแล้วไม่แก้ = ไม่มีอะไรเปลี่ยน (ภาษี หมายเหตุ รหัสสินค้าอยู่ครบ)"); assert.deepEqual(G.bodyOfDeal(d), { lines: [{ name: "ทริปดำน้ำ", qty: 12, unitPriceSatang: 650000, discountBp: 0, productId: "sku", vatRateBp: 700, note: "เช้า" }], discountBp: 525 });
  const row = { ...G.blankLine(), name: "รถ", qty: "2.5", price: "1,000.05", off: "10" }; assert.deepEqual(G.linesBody({ rows: [row], endOff: "" }), { lines: [{ name: "รถ", qty: 2.5, unitPriceSatang: 100005, discountBp: 1000 }], discountBp: 0 }, "ไม่มียอดรวม ไม่มีช่องที่ไม่ใช้");
  assert.deepEqual([{ name: " " }, { qty: "0" }, { qty: "" }, { price: "" }, { price: "20,000,001" }, { off: "101" }, {}].map((x) => G.lineProblem({ ...row, ...x })?.why ?? null), ["needItem", "badQty", "badQty", "badPrice", "bigPrice", "badOff", null]); assert.equal(G.lineProblem({ ...row, price: "0" }), null, "แถมฟรีได้"); assert.equal(G.linesBody({ rows: [row], endOff: "100.01" }), null);
  assert.equal(G.typedNumber("๑๒.๓๔๕๖x", 3), "12.345"); assert.equal(G.typedNumber(".5", 2), "0.5"); assert.deepEqual(G.lineNotes({ discountBp: 550, vatBp: -1, priceChanged: true }), [{ key: "lineOff", pct: "5.5" }, { key: "vatNone" }, { key: "priceMoved" }]);
  // แก้ไม่ได้เมื่อไร
  assert.equal(G.linesWhy(d), null); assert.equal(G.linesWhy(mkDeal({ deal: { stageId: "won" } })), "closedLines"); assert.equal(G.linesWhy(mkDeal({ deal: { hasPendingLines: true } })), "waitApproval"); assert.equal(G.linesWhy(mkDeal({ lines: [{ ...LINE, note: "โทร xxxxxxx678" }] })), "hiddenLines", "ส่งข้อความที่ถูกปิดเบอร์กลับไป = ทับของจริง"); assert.deepEqual(["a***@x.y", "xxxxxxx678 ต่อ 1", "ไซซ์ xxl", "xx1", null].map(G.hasMasked), [true, true, false, false, false]);
  // บันทึก: อ่านก่อนเสมอ · คนอื่นแก้ = ไม่ทับ · ทำไปแล้ว = ไม่ส่งซ้ำ · อ่านไม่ได้ = ไม่ส่ง
  let sent = 0; const base = G.bodyOfDeal(d), mine = G.linesBody({ rows: [...draft.rows, row], endOff: "5.25" }), after = mkDeal({ deal: { discountBp: 525 }, lines: [LINE, { id: "l2", productId: null, name: "รถ", qty: 2.5, unitPriceSatang: 100005, discountBp: 1000, vatRateBp: null, note: null, amountSatang: 1 }] }), other = mkDeal({ lines: [] });
  const go = (o) => m.dealAct.saveLinesFlow({ base, mine, tried: false, read: async () => d, write: async () => (sent++, { why: null, asked: false }), whyRead: m.api.whyOf, clash: "ชน", ...o });
  assert.deepEqual(await go(), { why: null, asked: false, now: null }); assert.equal(sent, 1); assert.deepEqual(await go({ read: async () => after }), { why: null, asked: false, now: null }); assert.equal(sent, 1); const cl = await go({ read: async () => other }); assert.equal(cl.why.text, "ชน"); assert.equal(cl.now, other); assert.equal(sent, 1);
  const lost = async () => { throw offline(); }; assert.equal((await go({ read: lost })).why.unsure, false); assert.equal((await go({ read: lost, tried: true })).why.unsure, true); assert.equal(sent, 1);
  // ส่วนลดเกินเพดาน = ยื่นขออนุมัติแล้ว: จบ ไม่ใช่ล้ม (ไม่มีปุ่มลองใหม่)
  assert.deepEqual(await m.dealAct.withApproval(async (watch) => { try { await watch(async () => { throw err(409, "approval_required"); }); return null; } catch (e) { return m.api.whyOf(e); } }), { why: null, asked: true }); assert.equal((await m.dealAct.withApproval(async () => ({ text: "x", unsure: true }))).asked, false);
  // เปิดแผ่นพร้อมร่างค้าง
  const kept = { draft: { rows: [...draft.rows, row], endOff: "5.25" }, base }; assert.equal(G.openLines(d).from, "server"); assert.equal(G.openLines(d, kept).from, "kept"); assert.equal(G.openLines(d, kept).draft, kept.draft); assert.equal(G.openLines(after, kept).from, "already"); assert.equal(G.openLines(other, kept).from, "clash"); assert.equal(G.openLines(other, kept).draft.rows.length, 0);
  uses("useDeal.ts", "saveLinesFlow({", "withApproval("); uses("LinesSheet.tsx", "openLines(d, kept?.values)", "linesWhy(d)", "lineProblem(row)");
  for (const f of ["LinesBody.tsx", "LinesSheet.tsx", "DealSheets.tsx", "dealMoney.ts"]) assert.ok(!/\.reduce\(|amountSatang\s*[*+]|unitSatang\s*\*|qty\s*\*/.test(src(f)), `${f} ห้ามคิดยอดเงิน`);
  ok("C5-3 edit items: whole set starts from the real one, never overwrites someone else, no totals computed in the app");
}
// แถบเวลา
{
  const T = m.timeline, th = tr("th"), now = Date.parse("2026-12-26T05:00:00Z"), A = (id, createdAt, o = {}) => wire.actOf({ id, type: "NOTE", title: "t", body: null, direction: null, outcome: null, ownerName: "ธนา", createdAt, startAt: null, dueAt: null, doneAt: null, ...o });
  const acts = [A("3", "2026-12-26T03:00:00Z"), A("2", "2026-12-24T03:00:00Z")], moves = [{ id: "m2", from: "ก", to: "ข", by: "ธนา", at: "2026-12-25T03:00:00Z" }, { id: "m1", from: null, to: "ก", by: null, at: "2026-12-01T03:00:00Z" }];
  const ids = (...a) => T.mergeTimeline(...a).map((x) => x.id); assert.deepEqual(ids(acts, moves, false, "all"), ["3", "m2", "2", "m1"]); assert.deepEqual(ids(acts, moves, true, "all"), ["3", "m2", "2"], "ยังโหลดไม่หมด = ไม่โชว์แถวที่เก่ากว่าที่โหลดแล้ว"); assert.deepEqual(ids(acts, moves, false, "NOTE"), ["3", "2"]); assert.deepEqual(ids([], moves, false, "all"), ["m2", "m1"]);
  const call = T.actLine(A("c", "2026-12-26T04:00:00Z", { type: "CALL", direction: "OUT", outcome: "รับสาย", title: "โทรออก", body: "ขอราคารวม", startAt: "2026-12-26T03:12:00Z", doneAt: "x" }), now, "th", th); assert.deepEqual(call, { by: "ธนา", meta: "โทรออก · รับสาย · วันนี้ 10:12", title: "โทรออก", body: "ขอราคารวม" });
  assert.deepEqual(T.actLine(A("n", "2026-12-26T03:00:00Z", { title: "ส่งแล้ว", body: "ส่งแล้ว\nทางไลน์" }), now, "th", th).title, null, "หัวเรื่องของโน้ต = บรรทัดแรกของเนื้อ ไม่แสดงซ้ำ"); assert.match(T.actLine(A("k", "2026-12-26T03:00:00Z", { type: "TASK", dueAt: "2026-12-27T07:00:00Z" }), now, "th", th).meta, /^งานติดตาม · กำหนด พรุ่งนี้ 14:00/); assert.match(T.actLine(A("k", "2025-12-26T03:00:00Z", { type: "NEWTYPE", ownerName: null }), now, "th", th).meta, /^ความเคลื่อนไหว · 26 ธ\.ค\. 2568 10:00$/); assert.equal(T.actLine(A("k", "2026-12-26T03:00:00Z", { ownerName: null }), now, "th", th).by, "ระบบ");
  assert.equal(T.moveLine(moves[0], now, "th", th), "ธนา ย้ายดีลจาก ก ไป ข · ศ. 25 ธ.ค. 10:00"); assert.ok(T.moveLine(moves[1], now, "th", th).startsWith("เปิดดีลที่ขั้น ก · "));
  // เปลี่ยนตัวกรอง = ผลเก่าไม่ค้างเป็นของตัวกรองใหม่ · โหลดต่อด้วย cursor + type · ล้มตอนโหลดต่อ = ลองใหม่เฉพาะหน้านั้น
  const asks = []; let st = null, bad = false; const p = new m.pagedSearch.PagedSearch({ delay: 0, setTimer: (f) => (f(), null), clearTimer() {}, fetch: async (a) => { asks.push(a); if (bad) throw offline(); return a.cursor ? { items: [A("9", "2026-12-01T00:00:00Z")], next: null, meta: null } : { items: acts, next: "cur", meta: null }; }, onState: (x) => (st = x) });
  await p.reload(); bad = true; await p.more(); assert.equal(st.failed, "more"); assert.equal(st.items.length, 2); bad = false; await p.retry(); assert.equal(st.items.length, 3); assert.deepEqual(asks.at(-1), { q: "", cursor: "cur" }); p.setQuery(T.wordOf("CALL")); assert.equal(m.pagedSearch.listView(st), "loading"); await settle(); assert.equal(asks.at(-1).q, "CALL"); assert.equal(T.wordOf("all"), "");
  for (const f of T.FILTERS) { const e = T.emptyOf(f); for (const l of ["th", "en"]) assert.ok(tr(l)(e.title) && tr(l)(e.sub)); }
  uses("TimelineBody.tsx", "mergeTimeline(s.acts, moves, s.more, s.filter)", "actLine(", "emptyOf(s.filter)", "<LoadErrorView"); uses("useTimeline.ts", "wordOf(f)"); assert.ok(!src("../../../app/(app)/crm/n/timeline.tsx").includes("useContact("), "แถบเวลาของลูกค้าไม่ขอข้อมูลติดต่อ");
  ok("C5-4 timeline: stage moves only inside the loaded range, filters never show old rows, load more retries itself");
}
// ข้อความ C5
{
  const ST = src("strings3.ts"); assert.ok(!/shark/i.test(ST)); assert.ok(!/เลขา|Lekha|สแกน|AI\b/.test(ST)); const keysOf = (x) => [...x.matchAll(/^  (\w+): /gm)].map((k) => k[1]); const all = keysOf(ST); assert.equal(all.length % 2, 0);
  for (const k of all) for (const l of ["th", "en"]) { const x = m.strings.crmTranslate(l, k); assert.ok(x, k); if (l === "en") assert.ok(!/[ก-๙]/.test(x), k); }
  const vars = (x) => (x.match(/\{\w+\}/g) ?? []).sort().join(); for (const k of new Set(all)) assert.equal(vars(m.strings.crmTranslate("th", k)), vars(m.strings.crmTranslate("en", k)), k);
  assert.equal(m.api.loadFail(err(403, "scope_missing")).denied, true); assert.equal(m.api.loadFail(offline()).denied, false); uses("ui.tsx", "!!fail.denied) && !!onBack");
  ok("C5-6 texts in both languages, no permission is its own state");
}
// ═════════════════════════ C5-R1 ═════════════════════════
// ก1 · ก2: บันทึกรายการสินค้า — ของจริงที่เพิ่งอ่านต้องผ่านเงื่อนไขของปุ่ม · มูลค่าหาย = ต้องบอกก่อน
{
  const L2 = { ...LINE, id: "l2", name: "รถ" }, d = mkDeal({ lines: [LINE] }), base = G.bodyOfDeal(d), mine = G.bodyOfDeal(mkDeal({ lines: [LINE, L2] })); let sent = 0;
  const go = (now, o = {}) => m.dealAct.saveLinesFlow({ base, mine, tried: false, sure: false, read: async () => now, write: async () => (sent++, { why: null, asked: false }), whyRead: m.api.whyOf, clash: "ชน", say: (k) => k, ...o });
  // คนอื่นยื่นขออนุมัติส่วนลด: lines ยังเป็นชุดเดิม จึงดูเหมือนไม่มีใครแก้
  const pending = mkDeal({ lines: [LINE], deal: { hasPendingLines: true } }); let r = await go(pending); assert.equal(sent, 0, "ห้ามล้างคำขออนุมัติของคนอื่น"); assert.deepEqual(r.why, { text: "waitApproval", unsure: false }); assert.equal(r.now, pending, "จอแสดงของจริง"); assert.equal(r.asked, false);
  for (const [now, why] of [[mkDeal({ lines: [LINE], deal: { stageId: "won" } }), "closedLines"], [mkDeal({ lines: [{ ...LINE, note: "โทร xxxxxxx678" }] }), "hiddenLines"]]) { r = await go(now); assert.equal(r.why.text, why); assert.equal(r.now, now); } assert.equal(sent, 0);
  r = await go(mkDeal({ lines: [LINE, L2], deal: { stageId: "won" } }), { tried: true }); assert.deepEqual(r, { why: null, asked: false, now: null }, "ครั้งก่อนบันทึกแล้ว ดีลปิดทีหลัง = บันทึกแล้ว"); assert.equal((await go(mkDeal({ lines: [LINE, L2], deal: { hasPendingLines: true } }), { tried: true })).why.text, "waitApproval"); assert.equal((await go(d)).why, null); assert.equal(sent, 1);
  // ก2
  const none = { lines: [], discountBp: 0 }, off = { lines: [], discountBp: 1000 }, typed = mkDeal(), zero = mkDeal({ deal: { valueSatang: 0 } });
  assert.deepEqual([[none, d], [none, typed], [none, zero], [off, typed], [off, d], [off, zero], [mine, typed], [mine, zero], [mine, d]].map((x) => G.linesRisk(...x)), ["empty", "empty", null, "offOnly", "offOnly", "offOnly", "replace", null, null]);
  sent = 0; r = await go(d, { mine: none }); assert.equal(sent, 0, "ยังไม่ยืนยัน = ไม่ส่ง"); assert.equal(r.why.text, "emptyChanged"); r = await go(d, { mine: none, sure: true }); assert.equal(sent, 1); assert.equal(r.why, null); r = await go(d, { mine: off, sure: true }); assert.equal(sent, 1, "ลดราคาของที่ไม่มี = ไม่ส่งแม้ยืนยัน"); assert.equal(r.why.text, "offNeedsItem");
  r = await go(typed, { base: G.bodyOfDeal(typed), mine, sure: false }); assert.equal(sent, 2, "เพิ่มรายการแรก = บอกในแผ่น ไม่ขวาง");
  for (const l of ["th", "en"]) { assert.equal(tr(l)("emptyEffects").split(" · ").length, 3); assert.ok(!/฿|\d/.test(tr(l)("emptyEffects")), "ไม่พูดยอดเงิน"); }
  uses("LinesSheet.tsx", 'testID="crm.deal.items.empty"', "ctl.saveLines(step.go)", 'linesRisk(mineNow, d) === "replace"'); uses("useDeal.ts", "sure,", 'tried ? "itemsClashTried" : "itemsClash"');
  ok("R1-1/2 saving items: a pending approval is never wiped; losing the deal value is said and confirmed first");
}
// ก3: หัวเรื่องของโน้ต
{
  const line = (title, body, type = "NOTE") => m.timeline.actLine(wire.actOf({ id: "n", type, title, body, direction: null, outcome: null, ownerName: "ธนา", createdAt: "2026-12-26T03:00:00Z", startAt: null, dueAt: null, doneAt: null }), Date.parse("2026-12-26T05:00:00Z"), "th", tr("th"));
  assert.deepEqual([line("ลูกค้าขอเลื่อนโอนเป็น 5 ม.ค.", "คุยกับฝ่ายบัญชีแล้ว รออีเมลยืนยัน")].map((x) => [x.title, x.body])[0], ["ลูกค้าขอเลื่อนโอนเป็น 5 ม.ค.", "คุยกับฝ่ายบัญชีแล้ว รออีเมลยืนยัน"], "โน้ตจากเว็บ: เห็นทั้งคู่");
  const long = "ก".repeat(200); assert.equal(line(long.slice(0, 120), long).title, null); assert.equal(line("สอง คำ", "สอง  คำ\nต่อ").title, null, "เซิร์ฟเวอร์ยุบช่องว่างในหัวเรื่อง"); assert.equal(line("มีแต่หัว", null).title, "มีแต่หัว"); assert.equal(line("นัดดูห้อง", "นัดดูห้อง", "MEETING").title, null);
  ok("R1-3 a note's own title is shown unless it is just the start of the text");
}
// ก4: ผลของเปิดอีกครั้ง/ลบ
{
  const all = (l, d) => U.reopenEffects(mkDeal(d)).flatMap((k) => tr(l)(k).split(" · ")); assert.equal(all("th", { deal: { stageId: "won" } }).filter((x) => /ค่าคอมมิชชัน|ถอนคืน/.test(x)).length, 2); assert.equal(all("en", { deal: { stageId: "won" } }).filter((x) => /[Cc]ommission/.test(x)).length, 2); assert.ok(!all("th", { deal: { stageId: "lost" } }).some((x) => /ค่าคอม/.test(x)), "ดีลที่แพ้ไม่มีค่าคอมจากการชนะ");
  assert.match(tr("th")("deleteSub"), /ไฟล์แนบจะถูกถอด/); assert.match(tr("en")("deleteSub"), /files/i); assert.equal(tr("th")("deleteSub").split(" · ").length, 4); uses("DealSheets.tsx", "reopenEffects(d).flatMap(");
  ok("R1-4 reopening a won deal says what happens to commission; deleting says files are taken off");
}
let srvSees = true;
// ท1: แถบเวลาว่างเพราะมองไม่เห็น ≠ ยังไม่มีความเคลื่อนไหว
{
  const T = m.timeline, api = m.api, rig = (o = {}) => {
    const sv = { sees: true, acts: [], down: false, asked: [], ...o }; let st = null, seen = !!o.seen;
    const p = new m.pagedSearch.PagedSearch({ delay: 0, setTimer: (f) => (f(), null), clearTimer() {}, onState: (x) => (st = x), fetch: T.timelineFetch({
      open: async (go) => (await api.openIn("t", "s", go)).value, notSeen: api.notSeen,
      list: async (s, a) => (sv.asked.push("list"), { items: sv.acts, next: null }), sees: o.deal ? null : async (s) => seen || m.api.crmApi.seesContact(s, "c 1") }) });
    return { sv, p, see: (owner = "ok", rows = sv.acts.length) => T.timelineView({ list: m.pagedSearch.listView(st), rows, owner }), st: () => st };
  };
  await withServer((c) => (c.path.startsWith("/contacts/brief") ? { data: { items: srvSees ? [{ contactId: "c 1" }] : [] } } : { status: 500, error: "x" }), async (calls) => {
    srvSees = false; let r = rig(); await r.p.reload(); assert.equal(r.see(), "error"); const f = api.loadFail(r.st().error); assert.equal(f.missing, true, "จอขึ้น ไม่พบ หรือคุณไม่มีสิทธิ์ดู + ปุ่มกลับ"); assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), ["GET /contacts/brief?ids=c+1"], "ไม่ใช่ contacts.get (ร่องรอยการเปิดดู)");
    srvSees = true; calls.length = 0; r = rig(); await r.p.reload(); assert.equal(r.see(), "empty"); r.p.setQuery("NOTE"); await settle(); await r.p.refresh(); assert.equal(r.see(), "empty"); assert.equal(calls.length, 1, "รู้แล้วไม่ถามซ้ำ");
    calls.length = 0; r = rig({ acts: [{ id: "1" }] }); await r.p.reload(); assert.equal(r.see(), "rows"); assert.equal(calls.length, 0, "มีแถว = ไม่มีคำขอเพิ่ม"); r = rig({ seen: true }); await r.p.reload(); assert.equal(r.see(), "empty"); r = rig({ deal: true }); await r.p.reload(); assert.equal(calls.length, 0, "ดีลใช้ผล deals.get ที่จอถามอยู่แล้ว");
    assert.deepEqual(["ok", "wait", "fail"].map((o) => r.see(o)), ["empty", "loading", "owner-error"]); assert.equal(r.see("wait", 1), "rows"); assert.equal(T.timelineView({ list: "error", rows: 0, owner: "ok" }), "error"); assert.equal(T.timelineView({ list: "loading", rows: 3, owner: "ok" }), "loading");
  });
  // ไม่รู้ระบบ (ลิงก์ตรง): ไม่เห็นในระบบแรก = ไปหาในระบบถัดไป
  let tried = []; const page = await T.timelineFetch({ open: async (go) => { for (const s of ["s1", "s2"]) try { return await go(s); } catch (e) { if (e.status !== 404) throw e; } throw api.notSeen(); }, list: async (s) => (tried.push(s), { items: [], next: null }), sees: async (s) => s === "s2", notSeen: api.notSeen })({ q: "" }, new AbortController().signal); assert.deepEqual([tried, page.items], [["s1", "s2"], []]);
  uses("TimelineBody.tsx", "timelineView({ list: s.view, rows: rows.length, owner:", "fail={owner.fail}"); uses("useTimeline.ts", "timelineFetch<Scope>({", "crmApi.seesContact(x, id, signal)"); uses("../../../app/(app)/crm/n/timeline.tsx", "owner={{ ready: !!ctl.data, fail: ctl.error"); uses("SidePanels.tsx", "owner={{ ready: !!deal.data, fail: deal.error", "seen={!!contact.data}");
  ok("R1-5 an empty timeline of something you cannot see says so; at most one extra request");
}
// ท3 · ท6 · ท7 · ต่ำ 12
{
  const below = m.geometry.moreBelow; assert.deepEqual([[0, 0, 900], [0, 400, 400], [0, 400, 403], [0, 400, 620], [100, 400, 620], [220, 400, 620], [220, 400, 700]].map(([y, view, all]) => below({ y, view, all })), [false, false, false, true, true, false, true], "เนื้อหายาวขึ้นหลังเลื่อนสุด = ส่วนจางกลับมา");
  uses("sheetKit.tsx", "moreBelow(Object.assign(at.current, x))"); uses("DealSheets.tsx", '<FadeList testID="crm.deal.edit.list" toEnd={day}>'); assert.equal(src("LinesSheet.tsx").match(/<FadeList /g).length, 2);
  for (const l of ["th", "en"]) assert.ok(!/ร่าง|draft/i.test(tr(l)("ds_DRAFT")), "หัวแถวบอกว่าเป็นฉบับร่างแล้ว");
  const now = Date.parse("2026-12-26T05:00:00Z"), call = (o, lang = "th") => m.timeline.actLine(wire.actOf({ id: "c", type: "CALL", title: "โทรออก — รับสาย", body: null, direction: "OUT", outcome: "รับสาย", ownerName: "ธนา", createdAt: "2026-12-26T04:00:00Z", startAt: "2026-12-26T03:12:00Z", dueAt: null, doneAt: "x", ...o }), now, lang, tr(lang));
  assert.deepEqual([call({}).title, call({}, "en").title, call({ direction: "IN", title: "สายเข้า — รับสาย" }).title, call({ title: "คุยเรื่องราคา" }).title, call({ outcome: "ไม่รับ" }).title], [null, null, null, "คุยเรื่องราคา", "โทรออก — รับสาย"]);
  assert.equal(call({}).meta, "โทรออก · รับสาย · วันนี้ 10:12"); assert.match(call({ startAt: "2026-12-24T09:40:00Z" }).meta, /24 ธ\.ค\. 16:40 · จดเมื่อ วันนี้ 11:00$/);
  ok("R1-6 sheets show there is more below; no doubled words; a call logged later says when it was logged");
}
// ท5 · ต่ำ 2 · 10 · 13: ลบ/โอนแล้วคำตอบหาย — ผ่าน DealStore + runAct + คำขอจริง
{
  let who = 0; const Goer = m.dealCmd.dealGo;
  const rig = async (reply) => {
    const at = { who: `z${++who}:t`, kind: "deal", id: "d" }, gone = [], sv = { owner: "u1", there: true, gets: 0 };
    const st = new DealStore({ open: async () => { sv.gets++; if (!sv.there) throw err(404, "not_found"); return { deal: mkDeal({ deal: { ownerUserId: sv.owner } }), tasks: null }; }, onLoaded: (v) => m.entityAct.learnDeal(at, [], v.deal.ownerId), send: async () => {}, complete: async () => {}, note: async () => {}, missingOf, isDenied: () => false, newKey: () => "k", nowMs: () => 0, sleep: () => new Promise(() => {}), onData() {}, onNotice() {}, onAsk() {}, onLoadError() {}, onWritten() {}, hidden: () => false, onLate() {}, onLateMove() {}, onGone: (t, by) => gone.push(by) });
    await st.live.load(); const S = { tenantId: "t", systemId: "s" };
    const remove = async () => { st.expect("deleted"); const w = await m.entityAct.runAct(st, at, "delete", "ซ้ำกับดีลอื่น", (k) => Goer.remove("d", "ซ้ำกับดีลอื่น")(S, k), { load: "none" }, async () => {}); if (w && !w.unsure) st.expect(null); return w; };
    const assign = (to) => { m.entityAct.askOwner(at, st.data.deal.ownerId); st.expect("moved"); return m.dealAct.withApproval((watch) => m.entityAct.runAct(st, at, "owner", to, (k) => watch(() => Goer.assign("d", to)(S, k)), { load: "all" }, async () => {})); };
    return { st, sv, gone, remove, assign };
  };
  let r, lose = 0; const seen = new Map(), asked = []; // เซิร์ฟเวอร์: รหัสเดิม = คำตอบเดิม
  await withServer((c) => { if (!seen.has(c.key)) { if (c.method === "DELETE") r.sv.there = false; else asked.push(c.body.ownerUserId); seen.set(c.key, c.method === "DELETE" ? { data: { deleted: true } } : { status: 409, error: "approval_required" }); } if (lose-- > 0) throw offline(); return seen.get(c.key); }, async (calls) => {
    r = await rig(); lose = 2; assert.equal((await r.remove()).unsure, true); await settle(); assert.deepEqual(r.gone, ["deleted"], "เราเพิ่งลบเอง แล้วโหลดไม่พบ = ลบแล้ว"); assert.deepEqual(calls.map((c) => [c.method, c.path, c.body]), Array(2).fill(["DELETE", "/deals/d", { confirm: true, reason: "ซ้ำกับดีลอื่น" }]));
    r = await rig(); r.sv.there = false; await r.st.live.load(true); assert.deepEqual(r.gone, [null], "ไม่ได้สั่งเอง = ข้อความเดิม");
    // โอน: ยื่นขออนุมัติแล้วแต่คำตอบหาย ผู้ดูแลยังคนเดิม กดซ้ำ = ใบเดิม
    r = await rig(); calls.length = 0; lose = 2; const w = await r.assign("u2"); assert.equal(w.why.unsure, true); assert.equal(w.asked, false); await settle(); await r.st.live.load(true); assert.equal(r.st.data.deal.ownerId, "u1"); const again = await r.assign("u2"); assert.deepEqual(again, { why: null, asked: true }); assert.equal(asked.length, 1, "คำขออนุมัติใบเดียว"); assert.equal(new Set(calls.map((c) => c.key)).size, 1); assert.deepEqual([calls[0].method, calls[0].path, calls[0].body], ["PUT", "/deals/d/owner", { ownerUserId: "u2" }]);
    // เห็นผู้ดูแลเปลี่ยนแล้ว = คำสั่งใหม่
    r = await rig(); lose = 2; await r.assign("u2"); r.sv.owner = "u3"; await r.st.live.load(true); calls.length = 0; await r.assign("u2"); assert.equal(asked.length, 3); assert.equal(calls.length, 1);
    r = await rig(); r.sv.there = false; lose = 2; await r.assign("u2"); await settle(); assert.deepEqual(r.gone, ["moved"], "โอนแล้วตัวเองมองไม่เห็น"); r = await rig(); lose = 2; await r.assign("u2"); await settle(); r.sv.there = false; await r.st.live.load(true); assert.deepEqual(r.gone, [null], "เห็นดีลอยู่หลังคำสั่งนั้นแล้ว หายทีหลัง = เรื่องอื่น");
  });
  r = await rig(); const g = r.sv.gets; await assert.rejects(r.st.write(async () => { throw err(422, "validation"); })); await settle(); assert.equal(r.sv.gets, g + 1, "422 = จอเก่า โหลดของจริง"); await assert.rejects(r.st.write(async () => { throw err(403, "scope_missing"); })); await settle(); assert.equal(r.sv.gets, g + 1);
  uses("useDeal.ts", 'by === "deleted" ? "dealDeleted" : by === "moved" ? "dealHanded" : "dealGone"', 'store?.expect("deleted")', 'store?.expect("moved")', "askOwner({ who: owner", "v.deal.ownerId)", "store.removed();");
  ok("R1-7 delete or hand over with a lost answer: says what we did, one approval request, stale buttons reload");
}
// ชั้นต่อสายของจอ: เส้นทาง + เนื้อของคำสั่งที่แก้ยาก · เมื่อไรกดได้
{
  await withServer(() => ({ data: { created: true } }), async (calls) => {
    const S = { tenantId: "t", systemId: "s" }, D = m.dealCmd.dealGo; await D.issue("a/b", "quote")(S, "k1"); await D.issue("d", "invoice")(S, "k2"); await D.remove("d", "ซ้ำกับดีลอื่น")(S, "k3"); await D.reopen("d", { stageId: "a", reason: "ลูกค้ากลับมา" })(S, "k4"); await D.assign("d", "u2")(S, "k5");
    assert.deepEqual(calls.map((c) => [c.method, c.path, c.body, c.key]), [["POST", "/deals/a%2Fb/quotation", { validDays: 30 }, "k1"], ["POST", "/deals/d/invoice", {}, "k2"], ["DELETE", "/deals/d", { confirm: true, reason: "ซ้ำกับดีลอื่น" }, "k3"], ["POST", "/deals/d/reopen", { confirm: true, stageId: "a", reason: "ลูกค้ากลับมา" }, "k4"], ["PUT", "/deals/d/owner", { ownerUserId: "u2" }, "k5"]]);
  });
  const C = m.dealCmd; assert.deepEqual([["เหตุผล", true], ["  ab  ", true], ["เหตุผล", false], ["", true]].map(([reason, known]) => C.deleteReady({ reason, known })), [true, false, false, false]);
  assert.deepEqual([["u1", "u1", false], ["u1", "u1", true], ["u1", "u2", false], [null, "u2", false]].map(([now, to, unsure]) => C.ownerTap({ now, to, unsure })), ["close", "send", "send", "send"]);
  uses("useDeal.ts", "dealGo.issue(did, doc)(s, k)", 'dealGo.remove(did, reason), "none")', "dealGo.reopen(did, body)", "dealGo.assign(did, userId)(s, k)"); assert.ok(!/crmApi\.(issueDoc|deleteDeal|reopenDeal|assignDeal)/.test(src("useDeal.ts")), "คำขอประกอบที่ dealCmd.ts ที่เดียว");
  uses("DealSheets.tsx", 'deleteReady({ reason, known: fresh.state === "ok" })', "ownerTap({ now: d.ownerId, to: id, unsure: s.unsure, approved })", "useState<1 | 2>(1)", "disabled={!ready}", "if (unsure) retry();", '<TwoStep id="delete" danger'); uses("ui.tsx", "danger ? c.danger.bg", "danger ? c.danger.fg");
  uses("LinesBody.tsx", 'sum(t("total"), money(d.valueSatang), "total", true)');
  // เอกสาร: บอกก่อนกด · ปุ่มหลัก
  assert.deepEqual(G.docNotes("invoice", mkDeal()), ["docNoQuoteAfter"]); assert.deepEqual(G.docNotes("quote", mkDeal({ deal: { hasPendingLines: true } })), ["docOldItems"]); assert.deepEqual(G.docNotes("invoice", mkDeal({ docs: [DOC("QUOTATION")] })), []);
  assert.deepEqual(G.nextDoc(mkDeal({ docs: [DOC("QUOTATION", "VOIDED")] })), { kind: "invoice", off: null }, "ใบเสนอราคาถูกยกเลิก = ไปต่อที่ใบแจ้งหนี้"); assert.equal(G.nextDoc(mkDeal({ docs: [DOC("QUOTATION", "REJECTED")] })), null, "ลูกค้าปฏิเสธ = ไม่ชวน"); assert.equal(G.nextDoc(mkDeal({ docs: [DOC("QUOTATION", "VOIDED"), DOC("INVOICE")] })), null);
  for (const stageId of ["lost", "won"]) assert.deepEqual(U.dealMenu(mkDeal({ deal: { stageId } }), true).filter((x) => /quote|invoice/.test(x.key)).map((x) => x.off), [null, null], "ดีลที่ปิดแล้วออกเอกสารได้เท่าเว็บ");
  // 403 ของปุ่มที่ยังซ่อนไม่ได้: พูดเรื่องสิทธิ์ ไม่ใช่ระบบล่ม
  for (const e of [new m.api.CrmApiError(403, "scope_missing"), new m.api.CrmApiError(403, "forbidden"), new m.api.CrmApiError(403, "forbidden", "Your API key is not allowed")]) { const x = m.api.whyOf(e); assert.equal(x.unsure, false); assert.match(x.text, /สิทธิ์/); }
  ok("R1-8 the requests behind issue, delete, reopen and hand over; when their buttons may be pressed; what is said first");
}
// ═════════════════════════ C5-R2 ═════════════════════════
{
  assert.equal(bare('a("x // y"); // ctl.saveLines(\nb /* save() */ {/* z */}`http://k`'), 'a("x // y"); \nb  {}`http://k`'); assert.ok(readFileSync(join(CRM, "LinesSheet.tsx"), "utf8").includes("ปุ่มบันทึกและปุ่มยืนยัน") && !src("LinesSheet.tsx").includes("ปุ่มบันทึกและปุ่มยืนยัน"));
  for (const f of ["useDeal.ts", "LinesSheet.tsx", "DealSheets.tsx", "sheetKit.tsx"]) assert.ok(src(f).length > readFileSync(join(CRM, f), "utf8").length * 0.7 && !/\n\s*\/\//.test(src(f)), `${f} ตัดเฉพาะคอมเมนต์`);
  ok("R2-0 source checks ignore comments");
}
// ลบแล้วคำตอบหาย และจอโหลดได้ก่อนเซิร์ฟเวอร์ลบเสร็จ
{
  let who = 0; const S = { tenantId: "t", systemId: "s" };
  const rig = async () => {
    const at = { who: `y${++who}:t`, kind: "deal", id: "d" }, gone = [], sv = { there: true, wrote: 0 };
    const st = new DealStore({ open: async () => { const there = sv.there; await tick(); /* เครือข่ายช้ากว่าการสรุปผลเสมอ */ if (!there) throw err(404, "not_found"); return { deal: mkDeal(), tasks: null }; }, onLoaded: (v) => m.entityAct.learnDeal(at, [], v.deal.ownerId), send: async () => {}, complete: async () => {}, note: async () => {}, missingOf, isDenied: () => false, newKey: () => "k", nowMs: () => 0, sleep: () => new Promise(() => {}), onData() {}, onNotice() {}, onAsk() {}, onLoadError() {}, onWritten: () => sv.wrote++, hidden: () => false, onLate() {}, onLateMove() {}, onGone: (t, by) => gone.push(by) });
    await st.live.load();
    const remove = async () => { st.expect("deleted"); const w = st.settleDelete(await m.entityAct.runAct(st, at, "delete", "ซ้ำกับดีลอื่น", (k) => m.dealCmd.dealGo.remove("d", "ซ้ำกับดีลอื่น")(S, k), { load: "none" }, async () => {})); if (!w) st.removed(); return w; };
    return { st, sv, gone, remove };
  };
  let mode = "lose"; const keys = [];
  await withServer((c) => { keys.push(c.key); if (mode === "lose") throw offline(); return mode === "gone" ? { status: 404, error: "not_found" } : { status: 409, error: "conflict", th: "มีเอกสาร" }; }, async () => {
    let r = await rig(); assert.equal((await r.remove()).unsure, true); await settle(); assert.ok(r.st.data, "โหลดแล้วยังเห็นดีล"); r.sv.there = false; mode = "gone"; const w0 = r.sv.wrote;
    assert.equal(await r.remove(), null, "กดซ้ำได้ 404 = ครั้งก่อนลบสำเร็จ"); assert.equal(r.sv.wrote, w0 + 1, "จออื่นโหลดใหม่"); assert.equal(new Set(keys).size, 2, "โหลดเห็นดีลแล้ว = รหัสใหม่"); await settle(); assert.ok(!r.gone.includes(null), "ไม่มีข้อความว่าคนอื่นลบ");
    // ไม่กดซ้ำ: โหลดเบื้องหลังไม่พบทีหลัง
    mode = "lose"; r = await rig(); await r.remove(); await settle(); await r.st.live.load(true); r.sv.there = false; await r.st.live.load(true); assert.deepEqual(r.gone, ["deleted"]);
    // ไม่เคยไม่รู้ผล แล้วได้ 404 = คนอื่นลบ/โอนไป ไม่ใช่เรา
    mode = "gone"; r = await rig(); r.sv.there = false; const w = await r.remove(); assert.equal(w.unsure, false); await settle(); assert.deepEqual(r.gone, [null]);
    // ไม่รู้ผล → ครั้งถัดไปถูกปฏิเสธชัด = ไม่ได้ลบ · หายทีหลังเป็นเรื่องอื่น
    mode = "lose"; r = await rig(); await r.remove(); await settle(); mode = "no"; assert.equal((await r.remove()).text, "มีเอกสาร"); await settle(); r.sv.there = false; await r.st.live.load(true); assert.deepEqual(r.gone, [null]);
  });
  uses("useDeal.ts", "store.settleDelete(r)"); ok("R2-1 our own delete is still called ours when the deal was seen once more before it went");
}
// แถบเวลา: ลิงก์ตรงของดีลที่ไม่มี sys
{
  const P = m.pagedSearch, states = [], make = (log, o = {}) => new P.PagedSearch({ delay: 0, setTimer: (f) => (f(), null), clearTimer() {}, fetch: (a) => { log.push(a.q); return o.wait ? new Promise((yes) => (o.wait[a.q] = () => yes({ items: [{ id: a.q || "all" }], next: null, meta: null }))) : Promise.resolve({ items: [{ id: a.q || "all" }], next: null, meta: null }); }, onState: (x) => states.push(x) });
  const h = new P.HeldSearch(), log = []; h.setWord("NOTE"); await h.refresh(); await h.retry(); await h.more(); assert.equal(states.length, 0, "ยังไม่รู้ระบบ = ไม่ถาม");
  h.open(make(log)); await settle(); assert.deepEqual(log, ["NOTE"], "ถามรอบเดียว ตามตัวกรองที่เลือกไว้"); assert.deepEqual([states.at(-1).q, states.at(-1).at, states.at(-1).items[0].id], ["NOTE", "NOTE", "NOTE"]);
  // เปลี่ยนตัวกรองระหว่างรอ: ผลของตัวกรองเก่าถูกทิ้ง
  const w = {}, log2 = []; const off = h.open(make(log2, { wait: w })); h.setWord(""); w[""](); await settle(); w.NOTE(); await settle(); assert.deepEqual(log2, ["NOTE", ""]); assert.equal(states.at(-1).items[0].id, "all"); assert.equal(P.listView(states.at(-1)), "rows");
  // เปลี่ยนที่ถาม/ปิดจอ: ผลค้างไม่ขึ้น และตัวกรองยังอยู่
  h.setWord("CALL"); const n = states.length; off(); w.CALL(); await settle(); assert.equal(states.length, n); h.setWord("NOTE"); const log3 = []; h.open(make(log3)); await settle(); assert.deepEqual(log3, ["NOTE"]);
  const T = m.timeline.timelineView; assert.deepEqual(["ok", "wait", "fail"].map((owner) => T({ list: "loading", rows: 2, owner, held: true })), ["loading", "loading", "owner-error"], "ดีลเปิดไม่ได้ = บอกผลของดีล ไม่หมุนค้าง");
  uses("useTimeline.ts", "if (wait) return;", "s.setWord(wordOf(f))"); uses("TimelineBody.tsx", "const held = !!owner && !sys;", "useTimeline(of, sys, tenantId, rev, seen, held)"); ok("R2-2 timeline without a known system: one request, with the filter chosen meanwhile; stale answers dropped");
}
// ด่านของการบันทึกรายการ
{
  const d = mkDeal({ lines: [LINE] }), base = G.bodyOfDeal(d), full = G.draftOfLines(d), none = { rows: [], endOff: "" }, step = (o) => G.saveStep({ draft: full, base, now: d, tried: false, asking: false, ...o });
  assert.deepEqual(step({ draft: none }), { do: "ask" }, "มูลค่าจะหาย = ถามก่อน"); assert.deepEqual(step({ draft: none, tried: true }), { do: "ask" }, "กดใหม่หลังไม่รู้ผล = ถามใหม่"); assert.deepEqual(step({ draft: none, asking: true }), { do: "send", go: { mine: { lines: [], discountBp: 0 }, base, tried: false, sure: true } });
  assert.deepEqual(step(), { do: "close" }); assert.equal(step({ tried: true }).do, "send"); assert.deepEqual(step({ draft: { rows: [], endOff: "10" }, asking: true }), { do: "stop", bad: "offNeedsItem" }); assert.equal(step({ draft: { ...full, endOff: "101" } }).bad, "badOff"); assert.equal(step({ draft: { rows: [G.blankLine()], endOff: "" } }).bad, "needItem");
  const more = step({ draft: { ...full, endOff: "5" }, asking: true }); assert.equal(more.do, "send"); assert.equal(more.go.sure, false, "ไม่มีอะไรให้ยืนยัน = ไม่อ้างว่ายืนยันแล้ว (ตัวส่งตรวจซ้ำกับของจริง)");
  // จอ: ทางส่งเดียว · ปุ่มทั้งสองเรียกตัวเดียวกันโดยไม่มีค่าให้ข้าม
  const L = src("LinesSheet.tsx"); assert.equal(L.match(/saveLines\(/g).length, 1); assert.equal(L.match(/setSure\(true\)/g).length, 1); assert.ok(!/save\(|LinesGo|as never|as any/.test(L)); uses("LinesSheet.tsx", "saveStep({ draft, base, now: d, tried: tried.current, asking: sure })", 'if (step.do === "ask") return setSure(true);', "onPress={save}", "onBack={() => setSure(false)} onGo={save}"); uses("useDeal.ts", "async ({ mine, base, tried, sure }: LinesGo) =>");
  assert.equal(src("dealMoney.ts").match(/as LinesGo/g).length, 1); ok("R2-3 saving items goes through one gate; the confirm page cannot be skipped");
}
// คนอื่นยื่นส่วนลด/ปิดดีลระหว่างแก้ · ข้อความ
{
  const L2 = { ...LINE, id: "l2", name: "รถ" }, d = mkDeal({ lines: [LINE] }), base = G.bodyOfDeal(d), mine = G.bodyOfDeal(mkDeal({ lines: [LINE, L2] }));
  const go = (now, o = {}) => m.dealAct.saveLinesFlow({ base, mine, tried: false, sure: false, read: async () => now, write: async () => ({ why: null, asked: false }), whyRead: m.api.whyOf, clash: "ชน", say: (k) => k, ...o });
  const pending = mkDeal({ lines: [LINE], deal: { hasPendingLines: true } }); assert.equal((await go(pending)).unsaved, true); assert.equal((await go(pending, { tried: true })).unsaved, undefined, "ครั้งก่อนไม่รู้ผล = ห้ามพูดว่ายังไม่ได้บันทึก"); assert.equal((await go(mkDeal({ lines: [LINE], deal: { stageId: "won" } }))).unsaved, true); assert.equal((await go(mkDeal())).unsaved, undefined, "ข้อความชนพูดแล้ว"); assert.equal((await go(mkDeal({ lines: [LINE, L2], deal: { hasPendingLines: true } }))).unsaved, undefined, "ของจริงตรงกับที่พิมพ์");
  assert.ok(!/กดบันทึก/.test(tr("th")("emptyChanged")) && !/press save/i.test(tr("en")("emptyChanged"))); assert.match(tr("th")("itemsNotSaved"), /ยังไม่ได้บันทึก/); uses("LinesSheet.tsx", "setUnsaved(!!r.unsaved);", 'testID="crm.deal.items.unsaved"'); assert.equal(src("LinesSheet.tsx").match(/\{lostText\}/g).length, 2);
  // ลบ: คำขออนุมัติส่วนลดที่ค้าง
  assert.deepEqual([U.deleteEffects(d), U.deleteEffects(pending)], [["deleteSub"], ["deleteSub", "deletePending"]]); uses("DealSheets.tsx", "deleteEffects(d).flatMap("); uses("sheetKit.tsx", "<FadeList testID={`${testID}.sure`}>");
  const V = src("sheetKit.tsx"), view = V.slice(V.indexOf("function SureView"), V.indexOf("const FADE")); assert.ok(view.indexOf("</FadeList>") < view.indexOf("{note}") && view.indexOf("{note}") < view.indexOf("<CtaButton"), "ปุ่มและเหตุผลอยู่นอกส่วนเลื่อน");
  ok("R2-4 what was typed is said to be unsaved; deleting says a waiting discount request is cancelled; confirm buttons stay in view");
}
// โอนซ้ำหลังผู้อนุมัติปฏิเสธ
{
  const at = { who: "w1:t", kind: "deal", id: "d" }, seen = new Map(); let lose = 0, made = 0;
  const st = new DealStore({ open: async () => ({ deal: mkDeal(), tasks: null }), onLoaded: (v) => m.entityAct.learnDeal(at, [], v.deal.ownerId), send: async () => {}, complete: async () => {}, note: async () => {}, missingOf, isDenied: () => false, newKey: () => "k", nowMs: () => 0, sleep: () => new Promise(() => {}), onData() {}, onNotice() {}, onAsk() {}, onLoadError() {}, onWritten() {}, hidden: () => false, onLate() {}, onLateMove() {}, onGone() {} }); await st.live.load();
  const assign = async () => { m.entityAct.askOwner(at, "u1"); const r = await m.dealAct.withApproval((watch) => m.entityAct.runAct(st, at, "owner", "u2", (k) => watch(() => m.dealCmd.dealGo.assign("d", "u2")({ tenantId: "t", systemId: "s" }, k)), { load: "all" }, async () => {})); await settle(); return r; };
  await withServer((c) => { const replayed = seen.has(c.key); if (!replayed) { seen.set(c.key, 1); made++; } if (lose-- > 0) throw offline(); return { status: 409, error: "approval_required", replayed }; }, async () => {
    assert.deepEqual(await assign(), { why: null, asked: true }, "ยื่นใหม่"); lose = 2; assert.equal((await assign()).why.unsure, true); assert.equal(made, 2);
    assert.deepEqual(await assign(), { why: null, asked: true, old: true }, "คำตอบเดิม ไม่มีคำขอใหม่"); assert.equal(made, 2); assert.deepEqual(await assign(), { why: null, asked: true }, "กดอีกครั้ง = ยื่นจริง"); assert.equal(made, 3);
    lose = 1; assert.deepEqual(await assign(), { why: null, asked: true }, "ส่งซ้ำเองในการกดครั้งเดียว = คำขอยังใหม่"); assert.equal(made, 4);
  });
  assert.match(tr("th")("sentApprovalOld"), /ไม่ได้ส่งใหม่/); uses("DealSheets.tsx", 'r.old ? "old" : "new"', '"sentApprovalOld"'); ok("R2-5 a replayed answer is not called a new approval request");
}
// ═════════════════════════ C5 ส่วน ข — ช่องใหม่ของคำสั่ง C2b ═════════════════════════
//   ทุกกลุ่ม: ช่องใหม่มา = ใช้ช่องนั้น · ช่องใหม่ไม่มา (เซิร์ฟเวอร์รุ่นก่อน) = เหมือนเดิมทุกประการ
const CAN = m.viewerCan;
const dealWith = (extra, o) => wire.dealOf({ ...apiDeal(o), ...extra });
// 1: ธงสิทธิ์
{
  const rows = (can, o, boss = false) => U.dealMenu(dealWith(can ? { viewerCan: can } : {}, o), boss).map((x) => x.key), ALL = ["quote", "invoice", "edit", "owner", "forecast", "delete"];
  assert.ok(!("can" in mkDeal()), "ไม่มีธง = ไม่มีคีย์"); assert.deepEqual(rows(null), ALL); assert.deepEqual(rows({}), ALL, "ธงไม่ครบ = ตัวที่ไม่มาแสดงตามเดิม");
  for (const [flag, key] of [["quote", "quote"], ["invoice", "invoice"], ["edit", "edit"], ["reassign", "owner"], ["forecast", "forecast"], ["delete", "delete"]]) { assert.deepEqual(rows({ [flag]: false }), ALL.filter((k) => k !== key), flag); assert.deepEqual(rows({ [flag]: true }), ALL); }
  // ธงชนะตำแหน่งในร้าน ทั้งสองทาง
  assert.ok(rows({ changePipeline: true }).includes("pipeline")); assert.ok(!rows({ changePipeline: false }, {}, true).includes("pipeline")); assert.ok(rows(null, {}, true).includes("pipeline"));
  const won = { deal: { stageId: "won" } }; assert.ok(rows({ reopen: true }, won).includes("reopen")); assert.ok(!rows({ reopen: false }, won, true).includes("reopen")); assert.ok(!rows({ reopen: true }, {}, true).includes("reopen"), "ดีลเปิดอยู่");
  assert.deepEqual([[{ reopen: true }, won, false], [{ reopen: false }, won, true], [null, won, true], [null, won, false], [{ reopen: true }, {}, true]].map(([c, o, b]) => U.mayReopen(dealWith(c ? { viewerCan: c } : {}, o), b)), [true, false, true, false, false]);
  assert.deepEqual([[{ move: false }], [{ move: true }], [null], [{ move: false }, won]].map(([c, o]) => U.moveWhy(dealWith(c ? { viewerCan: c } : {}, o))), ["cannotMove", null, null, null]);
  // ปุ่มหลักของจอรายการสินค้า = ปิดพร้อมเหตุผล · เหตุเรื่องเอกสารมาก่อน
  assert.deepEqual(G.nextDoc(dealWith({ viewerCan: { quote: false } })), { kind: "quote", off: "noRight" }); assert.deepEqual(G.nextDoc(dealWith({ viewerCan: { quote: false } }, { deal: { valueSatang: 0 } })), { kind: "quote", off: "whyNoValue" }); assert.deepEqual(G.nextDoc(dealWith({ viewerCan: { invoice: false } }, { docs: [DOC("QUOTATION")] })), { kind: "invoice", off: "noRight" }); assert.deepEqual(G.nextDoc(dealWith({ viewerCan: { quote: true } })), { kind: "quote", off: null });
  assert.equal(G.linesWhy(dealWith({ viewerCan: { lines: false } })), "cannotLines"); assert.equal(G.linesWhy(dealWith({ viewerCan: { lines: true } })), null); assert.equal(G.linesWhy(dealWith({ viewerCan: { lines: false } }, won)), "closedLines");
  uses("DealBody.tsx", "moveWhy(deal)", "mayReopen(deal, ctl.boss)", 'allowed(deal.can?.edit) ? () => ctl.setSheet("edit") : undefined', 'allowed(deal.can?.reassign) ? () => ctl.setSheet("owner") : undefined');
  ok("C5b-1 deal buttons follow the server's flags; no flags = as before");
}
{
  // จอดีลรายตัวและกระดาน: ลาก · ติ๊ก · จดโน้ต
  const deal = async (can) => { const st = new DealStore({ open: async () => ({ deal: dealWith(can ? { viewerCan: can } : {}), tasks: [] }), missingOf, isDenied: () => false, newKey: () => "k", nowMs: () => 0, sleep: async () => {}, onData() {}, onNotice() {}, onAsk() {}, onLoadError() {}, onWritten() {}, hidden: () => false, onLate() {}, onLateMove() {}, onGone() {} }); await st.live.load(); return [st.data.canMove, st.data.canTick, st.data.canNote]; };
  assert.deepEqual(await deal(null), [true, true, true]); assert.deepEqual(await deal({ move: false, completeTask: true, note: false }), [false, true, false]); assert.deepEqual(await deal({ completeTask: false }), [true, false, true]);
  const col = { stageId: "a", name: "a", kind: "OPEN", count: 0, sumSatang: 0, cards: [] }, board = async (can) => { const b = wire.boardOf({ pipeline: { id: "p" }, columns: [col], ...(can ? { viewerCan: can } : {}) }); const st = new DealsStore({ board: async () => ({ ...b, whose: "mine", canTeam: false }), missingOf, newKey: () => "k", nowMs: () => 0, sleep: async () => {}, onData() {}, onNotice() {}, onAsk() {}, onLoadError() {}, onShown() {}, onWritten() {}, hidden: () => false, onLate() {} }); await st.live.load(); return [st.data.canMove, CAN.allowed(st.data.can?.create)]; };
  assert.deepEqual(await board(null), [true, true]); assert.deepEqual(await board({ move: false, create: false }), [false, false]); assert.deepEqual(await board({ move: true, create: true }), [true, true]);
  const today = async (can) => { const r = todayRig({ overdue: [tk("o")], today: [], moreOverdue: false, moreToday: false, leads: [], ...(can ? { can } : {}) }); await r.st.live.load(); r.st.tick("o"); return [r.st.data.canTick, r.st.data.canAdd]; };
  assert.deepEqual(await today(null), [true, true]); assert.deepEqual(await today({ complete: false, create: false }), [false, false]);
  uses("../../../app/(app)/crm/n/index.tsx", "fabShown({ canAdd: d.canAdd", "disabled={!d.canAdd}"); uses("../../../app/(app)/crm/n/deals.tsx", "allowed(data?.can?.create)", "fabShown({ canAdd,", "disabled={!canAdd}");
  await withServer((c) => (/activities/.test(c.path) ? { data: { items: [], nextCursor: null, viewerCan: { complete: true, create: false } } } : { data: { ...contact360({ optOut: false, trackingOptOut: false }), viewerCan: { update: true, linkCompany: false } } }), async () => {
    assert.deepEqual((await m.api.crmApi.todayTasks(SC, "today")).can, { complete: true, create: false }); const d = await m.api.crmApi.contact(SC, "c1"); assert.deepEqual([d.acts, d.contact.can], [{ complete: true, create: false }, { update: true, linkCompany: false }]); assert.deepEqual((await m.api.crmApi.contact(SC, "c1", d.tasks, d.acts)).acts, d.acts, "ถามเฉพาะตัวลูกค้า = ธงของงานคงเดิม");
  });
  await withServer((c) => (/activities/.test(c.path) ? { data: { items: [], nextCursor: null } } : { data: contact360({ optOut: false, trackingOptOut: false }) }), async () => { const d = await m.api.crmApi.contact(SC, "c1"); assert.ok(!("acts" in d) && !("can" in d.contact)); assert.ok(!("can" in (await m.api.crmApi.todayTasks(SC, "today")))); });
  ok("C5b-1 dragging, ticking, notes and the + button follow the flags; no flags = as before");
}
{
  // เมนูลูกค้า/บริษัท
  const C = (can, archived = false) => CAN.contactMenu({ archived, ...CAN.canOf(can) }), ALL = ["edit", "new-deal", "status", "tags", "owner", "consent", "archive"];
  assert.deepEqual(C(undefined), ALL); assert.deepEqual(C(undefined, true), ["restore"]); assert.deepEqual(C({ update: false }), ["new-deal", "status", "owner", "consent", "archive"], "ป้ายใช้สิทธิ์เดียวกับแก้ไข"); assert.deepEqual(C({ setLeadStatus: false, setConsents: false, archive: false, setOwner: false }), ["edit", "new-deal", "tags"]); assert.deepEqual(C({ restore: false }, true), []);
  assert.deepEqual(C({ update: true, linkCompany: false }), ALL, "เปลี่ยนบริษัทไม่ได้ ≠ แก้ลูกค้าไม่ได้"); assert.ok(!/companyId/.test(src("ContactSheets.tsx")), "แผ่นแก้ลูกค้าไม่มีช่องบริษัท จึงไม่ส่ง companyId");
  const F = (can, archived = false) => CAN.companyMenu({ archived, ...CAN.canOf(can) }); assert.deepEqual(F(undefined), ["edit", "owner", "archive"]); assert.deepEqual(F({ update: false, setOwner: false }), ["archive"]); assert.deepEqual(F({ restore: false }, true), []); assert.deepEqual(F(undefined, true), ["restore"]);
  assert.deepEqual([[true, undefined], [false, undefined], [true, false], [false, false], [false, true]].map(([phone, create]) => CAN.noteButton({ phone, create })), ["second", "main", "none", "off", "main"]); assert.deepEqual(CAN.canOf({ a: true, b: null, c: "x", d: false }), { can: { a: true, d: false } }); assert.deepEqual([CAN.canOf(undefined), CAN.canOf(null)], [{}, {}]);
  uses("ContactSheets.tsx", "contactMenu(p)"); uses("CompanySheets.tsx", "companyMenu(d)"); uses("ContactBody.tsx", "noteButton({ phone: !!phone, create: d?.acts?.create })");
  // คำชวนหลังโทร: ธงมา = ไม่เดา
  const I = m.callInvite; assert.deepEqual([[true, false], [false, true], [undefined, true], [undefined, false]].map(([flag, guess]) => CAN.leadRight(flag, () => guess)), [true, false, true, false]);
  assert.equal(I.shouldInvite({ logged: null, canEdit: true, asked: false, now: { lead: "NEW", archived: false, can: { setLeadStatus: false } } }), false, "ค่าที่เพิ่งอ่านบอกว่าเปลี่ยนไม่ได้"); assert.equal(I.shouldInvite({ logged: null, canEdit: true, asked: false, now: { lead: "NEW", archived: false, can: { setLeadStatus: true } } }), true);
  uses("CallHost.tsx", "leadRight(prompt.canUpdateContact, () => canEditContact(who,");
  const ST = src("strings4.ts"), names = [...new Set([...ST.matchAll(/^  (\w+): /gm)].map((k) => k[1]))], holes = (x) => (x.match(/\{\w+\}/g) ?? []).sort().join();
  assert.ok(!/shark|pipeline|เลขา|Lekha|\bAI\b/i.test(ST)); assert.equal(ST.match(/[ก-๙]\{\w+\}|\{\w+\}[ก-๙]/g), null); for (const k of names) { assert.ok(tr("th")(k) && tr("en")(k), k); assert.ok(!/[ก-๙]/.test(tr("en")(k)), k); assert.equal(holes(tr("th")(k)), holes(tr("en")(k)), k); }
  ok("C5b-1 customer and company menus, note button and the invite after a call follow the flags; no flags = as before");
}
// 8: คำขออนุมัติของดีล
{
  const P = m.approvals, th = tr("th"), A = (o) => ({ requestId: "r1", kind: "REASSIGN", status: "PENDING", requestedAt: "2026-12-26T00:00:00Z", byUserId: "u1", byName: "แอน", toOwnerUserId: "u2", ownerName: "บี", ...o }), D = (list, can, o) => dealWith({ ...(list ? { approvals: list } : {}), ...(can ? { viewerCan: can } : {}) }, o);
  const rows = (list, can = { reassign: true }, lang = "th") => P.approvalRows(D(list, can), tr(lang)), texts = (...a) => rows(...a).map((x) => x.text);
  // ช่องไม่มา = ไม่มีอะไรขึ้นจอ และรออนุมัติดูจาก hasPendingLines แบบเดิม
  assert.ok(!("approvals" in mkDeal())); assert.deepEqual(P.approvalRows(mkDeal(), th), []); assert.equal(mkDeal({ deal: { hasPendingLines: true } }).waitingApproval, true); assert.equal(G.linesWhy(mkDeal({ deal: { hasPendingLines: true } })), "waitApproval");
  // วนทุกแถว ตามลำดับที่ได้
  assert.deepEqual(texts([A(), A({ requestId: "r2", byUserId: "u3", byName: "วี" })]), ["แอน ขอโอนให้ บี · รออนุมัติ", "วี ขอโอนให้ บี · รออนุมัติ"]);
  assert.deepEqual(texts([A({ status: "REJECTED" }), A({ requestId: "r2", byUserId: "u3", byName: "วี", status: "APPROVED" })]), ["คำขอโอนให้ บี ของ แอน ไม่ผ่าน", "อนุมัติให้โอนถึง บี แล้ว แต่ดีลยังไม่ย้าย"]);
  // อนุมัติแล้วยังไม่ย้าย: มีสิทธิ์ = ปุ่ม · ไม่มี = แจ้งผู้จัดการ · ธงไม่มา = แสดงปุ่ม (รับ 403 ในแผ่น)
  const ok1 = [A({ status: "APPROVED" })]; assert.deepEqual(rows(ok1).map((x) => [x.go, x.sub, x.todo]), [["โอนให้ บี", null, true]]); assert.deepEqual(rows(ok1, { reassign: false }).map((x) => [x.go, x.sub]), [[null, "แจ้งผู้จัดการให้โอนดีลนี้ให้"]]); assert.equal(rows(ok1, null)[0].go, "โอนให้ บี");
  // ชื่อ: "ผู้ใช้" แสดงตามนั้น · null = ออกจากร้านแล้ว · เอาผู้ดูแลออก · สถานะที่ไม่รู้จัก/ถอนการโอน = ไม่แสดง
  assert.deepEqual(texts([A({ byName: "ผู้ใช้", ownerName: "ผู้ใช้" })]), ["คำขอโอนดีล · รออนุมัติ"]); assert.match(texts([A({ byName: null })])[0], /^คนที่ออกจากร้านแล้ว ขอโอนให้ บี/); assert.deepEqual(rows([A({ status: "APPROVED", ownerName: null })]).map((x) => x.go), [null]);
  assert.deepEqual(rows([A({ toOwnerUserId: null, ownerName: null }), A({ toOwnerUserId: null, ownerName: null, status: "APPROVED" })]).map((x) => [x.text, x.go]), [["แอน ขอเอาผู้ดูแลออก · รออนุมัติ", null], ["อนุมัติให้เอาผู้ดูแลออกแล้ว แต่ดีลยังไม่เปลี่ยน", null]]); assert.deepEqual(rows([A({ status: "CANCELLED" }), A({ status: "NEW_STATE" }), A({ kind: "OTHER" })]), []);
  // ส่วนลด: status ชี้ขาด ไม่ใช่ hasPendingLines
  const off = (status, by = "แอน") => A({ kind: "DISCOUNT", status, byName: by, toOwnerUserId: null, ownerName: null }), parked = { deal: { hasPendingLines: true } };
  assert.deepEqual(["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((x) => texts([off(x)])[0]), ["รออนุมัติส่วนลด · แอน", "อนุมัติส่วนลดแล้ว กำลังปรับรายการ", "ส่วนลดไม่ผ่าน ตั้งรายการใหม่ได้", "ถอนคำขอส่วนลดแล้ว ตั้งรายการใหม่ได้"]);
  assert.deepEqual(["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((x) => G.linesWhy(D([off(x)], null, parked))), ["waitApproval", "waitApproval", null, null], "ถอนแล้ว = แก้รายการได้ ห้ามบอกว่ารอ"); assert.equal(D([], null, parked).waitingApproval, true, "ไม่มีแถวแต่ดีลพักรายการ = รอไว้ก่อน"); assert.equal(D([A()], null).waitingApproval, false, "คำขอโอนไม่เกี่ยวกับรายการ"); assert.deepEqual(U.deleteEffects(D([off("CANCELLED")], null, parked)), ["deleteSub"]);
  // 🔴 ไม่มีข้อความไหนบอกว่าดีลจะย้ายเอง ทั้งสองภาษา
  for (const l of ["th", "en"]) for (const k of ["sentHandover", "sentHandoverSeen", "ap_move_PENDING", "ap_move_APPROVED", "ap_clear_APPROVED", "askHandover", "hoWaiting", "hoApproved"]) assert.ok(!/จะย้าย|จะเปลี่ยน|will (move|change)|once approved/i.test(tr(l)(k, { by: "a", to: "b" })), `${l} ${k}`);
  // แผ่นโอน: ใช้ผลจริงแทนการเดา
  const staff = P.viewerOf("u1", "STAFF"), H = (l, to, v) => P.handoverNote(l, to, v, Date.parse("2026-12-26T05:00:00Z")), list = D([A(), A({ requestId: "r2", byUserId: "u3", toOwnerUserId: "u4", ownerName: "ซี" }), A({ requestId: "r3", toOwnerUserId: "u5", status: "APPROVED" }), A({ requestId: "r4", toOwnerUserId: "u6", status: "REJECTED" })]).approvals;
  assert.deepEqual(["u2", "u4", "u5", "u6", "u9"].map((to) => H(list, to, staff)), ["waiting", null, "tellBoss", null, null], "คำขอของคนอื่น/ไม่ผ่านแล้ว = กดขอเองได้"); assert.equal(H(list, "u2", P.viewerOf(null, "STAFF")), null); assert.equal(H(undefined, "u2", staff), null);
  assert.deepEqual([[false, list, "u6"], [false, list, "u2"], [true, list, "u6"], [true, undefined, "u6"], [false, undefined, "u6"]].map(([replayed, approvals, toId]) => P.askedText({ replayed, approvals, toId, viewer: staff, now: Date.parse("2026-12-26T05:00:00Z") })), ["sentHandover", "sentHandoverSeen", "sentHandoverSeen", "sentApprovalOld", "sentHandover"]);
  uses("DealBody.tsx", "approvalRows(deal, t, ctl.viewer)", "ctl.setSheet(x.sheet)", '<Approvals ctl={ctl} deal={deal} />'); uses("LinesBody.tsx", "approvalRows(d, t)"); uses("DealSheets.tsx", 'ownerRows(o.list, d.approvals, ctl.viewer, !s.busy && fresh.state === "ok")', "disabled={x.off}", "askedText({ replayed:"); const own = src("DealSheets.tsx"), O = own.slice(own.indexOf("function Owner("), own.indexOf("const LEVELS")); assert.ok(!/"sentApproval"|message/.test(O));
  // รู้คำขอจริงแล้ว = ไม่ยึดรหัสเดิม (ใบที่ไม่ผ่านขอใหม่ได้ทันที) · ไม่รู้ = ยึดไว้จนเห็นผู้ดูแลเปลี่ยน (เดิม)
  uses("useDeal.ts", "v.deal.approvals ? undefined : v.deal.ownerId)");
  for (const knows of [true, false]) { const at = { who: `h${knows}:t`, kind: "deal", id: "d" }, keys = []; const st = new m.entityStore.EntityStore({ open: async () => ({}), titleOf: () => "", sleep: async () => {}, onData() {}, onLoadError() {}, onGone() {} }); await st.live.load(); const go = () => (m.entityAct.askOwner(at, "u1"), m.entityAct.runAct(st, at, "owner", "u2", async (k) => { keys.push(k); throw offline(); }, { load: "none" }, async () => {})); await go(); m.entityAct.learnDeal(at, [], knows ? undefined : "u1"); await go(); assert.equal(new Set(keys).size, knows ? 2 : 1); }
  ok("C5b-8 approval requests: every row, by status, approved handovers are done by hand; without the field = as before");
}
// 7: `expected` กันเขียนทับ + กติกา "กดแล้วไม่รู้ผล" (R3-2)
/** เซิร์ฟเวอร์ลูกค้าหนึ่งคนตามสัญญา C2b · `modern` = รู้จัก `expected` (รุ่นก่อนปฏิเสธช่องที่ไม่รู้จัก) · `lose` = บันทึกแล้วแต่คำตอบหาย */
function guardServer(o = {}) {
  const sv = { modern: true, lead: "NEW", ch: { granted: null, at: null }, lose: 0, writes: 0, puts: [], gets: 0, blind: false, clock: 0, seen: new Map(), ...o };
  sv.touch = (granted) => { sv.ch = { granted, at: `2026-12-27T00:00:0${++sv.clock}.000Z` }; };
  sv.reply = (c) => {
    if (c.method === "GET") { sv.gets++; if (sv.blind) throw offline(); return { data: { ...contact360({ optOut: false, trackingOptOut: false, channels: [{ channel: "LINE", label: "LINE", ...sv.ch }] }), contact: { id: "c1", name: "ก", leadStatus: sv.lead, tags: [] }, ...(sv.modern ? { viewerCan: { setLeadStatus: true } } : {}) } }; }
    sv.puts.push(c); const e = c.body.expected;
    if (e !== undefined && !sv.modern) return { status: 422, error: "validation", th: "ช่องที่ไม่รู้จัก" };
    if (!sv.seen.has(c.key)) {
      const now = c.path.endsWith("lead-status") ? sv.lead : JSON.stringify(sv.ch), want = c.path.endsWith("lead-status") ? e : e && JSON.stringify({ granted: e.granted, at: e.at });
      if (e !== undefined && want !== now) return { status: 409, error: "state_conflict", th: "มีคนแก้", hint: `current: ${c.path.endsWith("lead-status") ? now : "x"}` };
      sv.writes++; if (c.path.endsWith("lead-status")) sv.lead = c.body.leadStatus; else sv.touch(c.body.granted);
      sv.seen.set(c.key, c.path.endsWith("lead-status") ? {} : { channel: "LINE", granted: sv.ch.granted, ...(sv.modern ? { at: sv.ch.at } : {}) });
    }
    if (sv.lose > 0) { sv.lose--; throw offline(); }
    return { data: sv.seen.get(c.key) };
  };
  return sv;
}
async function guardRig(sv) {
  const at = { who: `g${Math.random()}`, kind: "people", id: "c1" }, desk = m.consentDesk.deskOf(at.who, "c1"), told = []; let moved = 0;
  const st = new m.entityStore.EntityStore({ open: (part, prev) => m.api.crmApi.contact(SC, "c1", part === "self" ? prev?.tasks : null), titleOf: () => "", sleep: () => new Promise(() => {}), onData() {}, onLoadError() {}, onGone() {}, onLoaded: (d) => { m.entityAct.learnEntity(at); m.consentSheet.learnConsent(desk, at, d.contact); } });
  await st.live.load(); const act = (name, body, go, after) => m.entityAct.runAct(st, at, name, body, (k) => go(SC, k), after, async () => {});
  const send = m.consentSheet.consentSender(act, "c1", false).seeing(() => st.data.contact), lead = async (v) => { const w = await m.expected.leadSender(act, "c1", () => moved++)(v, st.data.contact); await settle(); return w; };
  const tap = async (key) => { const b = m.consentSheet.consentRows({ p: st.data.contact, at: desk.view(), desk, known: true, from: st, send, done: (w) => told.push(w) }).find((x) => x.row === "ch:LINE").buttons.find((x) => x.key === key); b.press(); await settle(); };
  return { st, desk, lead, tap, told, moved: () => moved };
}
{
  const E = m.expected, clash = Object.assign(err(409, "state_conflict", "current: CONTACTED")), plain = err(409, "state_conflict");
  assert.equal(m.api.whyOf(clash).clash, true); assert.equal(m.api.whyOf(plain).clash, undefined, "409 ตัวอื่นที่ใช้รหัสเดียวกัน = ข้อความของเซิร์ฟเวอร์ตามเดิม");
  const vague = Object.assign(err(422, "validation"), { detail: "ทำรายการไม่สำเร็จ — ลองใหม่อีกครั้ง" }); assert.equal(m.net.unsureOf(vague), true, "422 ข้อความกลาง = ไม่รู้ผล"); assert.equal(m.net.unsureOf(Object.assign(err(422, "validation"), { detail: "เบอร์ไม่ถูกต้อง" })), false);
  // ส่งอะไร: ช่องใหม่ไม่มา = ไม่ส่ง
  const c = { lead: "NEW", channels: [{ channel: "LINE", label: "LINE", granted: null, at: null }, { channel: "SMS", label: "SMS", granted: true }] }; assert.equal(E.leadExpected(c), undefined); assert.equal(E.consentExpected(c, "LINE"), undefined); assert.equal(E.leadExpected({ ...c, can: {} }), "NEW"); assert.deepEqual(["LINE", "SMS", "FAX"].map((x) => E.consentExpected({ ...c, can: {} }, x)), [{ granted: null, at: null }, { granted: true, at: null }, undefined], "ส่ง at เสมอ แม้ null");
  // สถานะลูกค้า
  let sv = guardServer(); await withServer(sv.reply, async () => {
    let r = await guardRig(sv); assert.equal(await r.lead("CONTACTED"), null); assert.deepEqual(sv.puts[0].body, { leadStatus: "CONTACTED", expected: "NEW" }); assert.equal(r.st.data.contact.lead, "CONTACTED");
    sv.lead = "QUALIFIED"; const w = await r.lead("NURTURE"); assert.equal(sv.lead, "QUALIFIED", "ไม่ทับของคนอื่น"); assert.match(w.text, /“มีโอกาส”/); assert.equal(w.unsure, false); assert.equal(r.st.data.contact.lead, "QUALIFIED", "จอแสดงค่าจริง"); assert.equal(sv.writes, 1, "ไม่ส่งซ้ำเอง"); assert.equal(r.moved(), 1);
    assert.equal(await r.lead("NURTURE"), null, "กดเองอีกครั้งหลังเห็นค่าจริง = ส่งได้");
    // บันทึกแล้วคำตอบหาย แล้วโหลดค่าจริงไม่ได้ → กดใหม่ (รหัสใหม่) ชนกับค่าของเราเอง = สำเร็จ ไม่บอกว่ามีคนแก้
    sv.lose = 2; sv.blind = true; assert.equal((await r.lead("CONTACTED")).unsure, true); assert.equal(r.st.data.contact.lead, "NURTURE"); sv.blind = false; for (const k of [...sv.seen.keys()]) sv.seen.delete(k); assert.equal(await r.lead("CONTACTED"), null); assert.equal(sv.puts.at(-1).body.expected, "NURTURE"); assert.equal(r.st.data.contact.lead, "CONTACTED");
    // ชนแล้วอ่านค่าไม่ได้ = ไม่รู้ผล ห้ามพูดว่ายังไม่ได้บันทึก
    sv.lead = "NEW"; sv.blind = true; assert.deepEqual(await r.lead("QUALIFIED"), { text: tr("th")("clashNoRead"), unsure: true });
  });
  sv = guardServer({ modern: false }); await withServer(sv.reply, async () => { const r = await guardRig(sv); assert.equal(await r.lead("CONTACTED"), null); assert.deepEqual(sv.puts[0].body, { leadStatus: "CONTACTED" }, "เซิร์ฟเวอร์รุ่นก่อน = เนื้อเดิม"); sv.lead = "QUALIFIED"; assert.equal(await r.lead("NURTURE"), null, "ทับได้เหมือนเดิม"); });
  // ความยินยอม
  sv = guardServer(); await withServer(sv.reply, async () => {
    const r = await guardRig(sv); await r.tap("yes"); assert.deepEqual(sv.puts[0].body, { channel: "LINE", granted: true, expected: { granted: null, at: null } }); const at1 = sv.ch.at; await r.tap("no"); assert.deepEqual(sv.puts[1].body.expected, { granted: true, at: at1 }, "at ของคำตอบ = expected ของครั้งถัดไป ไม่ต้องโหลดซ้ำ"); assert.equal(sv.gets, 1);
    // คนอื่นบันทึก "ไม่รับ" ทับ (ค่าเท่ากันแต่คนละครั้ง) แล้วเรากด "รับ" = ชน
    sv.touch(false); await r.tap("yes"); assert.equal(sv.ch.granted, false); assert.match(r.desk.view().error, /^LINE: /); assert.equal(r.st.data.contact.channels[0].at, sv.ch.at, "จอถือค่าล่าสุดแล้ว"); assert.equal(r.desk.view().unsure.length, 0); const n = sv.puts.length; await settle(); assert.equal(sv.puts.length, n, "ไม่ส่งทับเอง");
    await r.tap("yes"); assert.equal(sv.ch.granted, true); assert.equal(r.desk.view().error, null);
    // คำตอบหาย + โหลดไม่ได้ → กดซ้ำ ชนกับของเราเอง = สำเร็จ
    sv.lose = 2; sv.blind = true; await r.tap("no"); assert.equal(r.desk.view().unsure.length, 1); sv.blind = false; sv.seen.clear(); await r.tap("no"); assert.equal(r.told.at(-1), null); assert.deepEqual(r.desk.view(), { busy: null, error: null, unsure: [] }); assert.equal(r.st.data.contact.channels[0].granted, false);
    // ไม่รู้ผล แล้วคนอื่นบันทึกค่าตรงข้าม → กดซ้ำชน = บอกว่ามีคนบันทึกไปก่อน และเลิกบอกว่า "ยังไม่รู้ผล"
    sv.lose = 2; sv.blind = true; await r.tap("yes"); assert.equal(r.desk.view().unsure.length, 1); sv.blind = false; sv.seen.clear(); sv.touch(false); await r.tap("yes"); assert.equal(sv.ch.granted, false); assert.equal(r.desk.view().unsure.length, 0); assert.match(r.desk.view().error, /^LINE: /);
  });
  sv = guardServer({ modern: false }); await withServer(sv.reply, async () => { const r = await guardRig(sv); await r.tap("yes"); assert.deepEqual(sv.puts[0].body, { channel: "LINE", granted: true }); assert.equal(sv.ch.granted, true); });
  uses("useContact.ts", "leadSender(act, cid,", "(v, store?.data?.contact)", "consentSender(act, cid, linked).seeing(() => store?.data?.contact)");
  ok("C5b-7 status and consent: never overwrite someone else, our own lost answer counts as done; older server = same request as before");
}
{
  // คำชวนหลังโทร
  const I = m.callInvite, seen = { lead: "NEW", archived: false, can: {} }, clash = { text: "x", unsure: false, clash: true }; let reads = 0, wrote = 0; const told = [];
  const go = (o) => I.markContacted({ seen, tried: false, read: async () => (reads++, { lead: "NEW", archived: false }), write: async () => (wrote++, null), whyRead: m.api.whyOf, tell: (p) => told.push(p && p.lead), ...o });
  assert.deepEqual(await go(), { why: null, moved: null }); assert.deepEqual([reads, wrote, told.at(-1)], [0, 1, "CONTACTED"], "กันทับที่เซิร์ฟเวอร์ = ไม่อ่านก่อนเขียน");
  assert.deepEqual(await go({ write: async () => clash, read: async () => ({ lead: "CONTACTED", archived: false }) }), { why: null, moved: null }, "ครั้งก่อนลงแล้ว"); assert.deepEqual(await go({ write: async () => clash, read: async () => ({ lead: "QUALIFIED", archived: false }) }), { why: null, moved: "status" }); assert.equal(told.at(-1), "QUALIFIED"); wrote = 0; assert.equal((await go({ write: async () => (wrote++, clash) })).why, clash); assert.equal(wrote, 1, "ไม่ส่งทับเอง");
  assert.equal((await go({ write: async () => ({ text: "", unsure: true }) })).why.unsure, true); assert.equal(told.at(-1), null); assert.equal((await go({ write: async () => clash, read: async () => { throw offline(); } })).moved, null);
  reads = 0; await go({ seen: null }); assert.equal(reads, 1, "เซิร์ฟเวอร์รุ่นก่อน = อ่านก่อนเขียน"); uses("CallHost.tsx", "seen: guard ? seen : null", 'crmApi.setLead(scope, contactId, "CONTACTED", key, "NEW")', "const guard = guarded(seen);");
  // รายการสินค้า
  const L2 = { ...LINE, id: "l2", name: "รถ" }, D = (rev, o) => dealWith(rev ? { linesRev: rev } : {}, o), d = D("v1", { lines: [LINE] }), base = G.bodyOfDeal(d), mine = G.linesBody(G.draftOfLines(D(null, { lines: [LINE, L2] }))); assert.equal(base.rev, "v1"); assert.ok(!("rev" in G.bodyOfDeal(D(null, { lines: [LINE] })))); assert.ok(!("rev" in mine)); assert.ok(G.sameLines(base, G.bodyOfDeal(D("v2", { lines: [LINE] }))), "เทียบรายการ ไม่ใช่รุ่น");
  let got = [], gets = 0; const flow = (o = {}) => { const { now, ...x } = o; return m.dealAct.saveLinesFlow({ base, mine, tried: false, sure: false, read: async () => (gets++, now ?? d), write: async (e) => (got.push(e), { why: null, asked: false }), whyRead: m.api.whyOf, clash: "ชน", say: (k) => k, ...x }); }, hit = async (e) => (got.push(e), { why: clash, asked: false });
  assert.deepEqual(await flow(), { why: null, asked: false, now: null }); assert.deepEqual([got, gets], [["v1"], 0], "ส่งรุ่นที่เห็น ไม่อ่านก่อน");
  got = []; const other = D("v2", { lines: [{ ...LINE, qty: 1 }] }); let r = await flow({ write: hit, now: other }); assert.deepEqual([r.why.text, r.now, got.length], ["ชน", other, 1], "คนอื่นแก้ = บอก + แสดงของจริง ไม่ส่งซ้ำ"); assert.deepEqual(await flow({ write: hit, tried: true, now: D("v2", { lines: [LINE, L2] }) }), { why: null, asked: false, now: null }, "ของจริงตรงกับที่ส่ง = ครั้งก่อนบันทึกแล้ว");
  got = []; r = await flow({ write: hit, now: D("v2", { lines: [LINE], deal: { hasPendingLines: true } }) }); assert.deepEqual([r.why.text, r.unsaved, got.length], ["waitApproval", true, 1], "คนอื่นยื่นส่วนลด (รายการเท่าเดิม)"); r = await flow({ write: hit, now: D("v2", { lines: [LINE] }) }); assert.equal(r.why.text, "ชน", "รายการเท่าเดิมแต่รุ่นเปลี่ยน (มูลค่า) = ไม่ส่งทับเอง");
  assert.deepEqual((await flow({ write: hit, read: async () => { throw offline(); } })).why, { text: "clashNoRead", unsure: true }); assert.deepEqual(await flow({ write: async () => ({ why: null, asked: true }) }), { why: null, asked: true, now: null });
  // จับรุ่นตอนเปิดแผ่น · ผ่านด่านไปกับใบเดียวกัน · รุ่นก่อน = อ่านก่อนเขียน ไม่ส่ง expected
  assert.equal(G.openLines(d).base.rev, "v1"); assert.equal(G.saveStep({ draft: G.draftOfLines(D(null, { lines: [LINE, L2] })), base, now: D("v9", { lines: [LINE] }), tried: false, asking: false }).go.base.rev, "v1", "ข้อมูลข้างหลังโหลดใหม่ ไม่เปลี่ยนรุ่นที่จับไว้"); got = []; gets = 0; await flow({ base: G.bodyOfDeal(D(null, { lines: [LINE] })) }); assert.deepEqual([got, gets], [[undefined], 1]);
  uses("useDeal.ts", "{ ...mine, expected }", "expected === undefined ? mine : { mine, expected }"); await withServer(() => ({ data: {} }), async (calls) => { await m.api.crmApi.setLines(SC, "d", { ...mine, expected: "v1" }, "k"); assert.equal(calls[0].body.expected, "v1"); assert.ok(!("rev" in calls[0].body)); });
  ok("C5b-7 call invite and items: the server guards the write, the screen reads only after a conflict; older server = read first as before");
}
// 3: เบอร์ที่มากับแถว
{
  const w = m.wire, cs = m.callStore, T = { ...SC, contactId: "c1", dealId: null };
  assert.deepEqual(["081-234-5678", "+66 81 234 5678", "xxxxxxx678", "XXXXXXX678", null, undefined, "", "โทร 081"].map(w.telOf), [{ tel: "0812345678" }, { tel: "+66812345678" }, { noTel: true }, { noTel: true }, { noTel: true }, {}, { noTel: true }, { noTel: true }]);
  const task = (o) => w.todayOf([{ id: "a", type: "CALL", title: "x", dueAt: "2026-12-20T03:00:00Z", startAt: null, doneAt: null, contactId: "c1", contactName: "ก", companyName: null, dealId: null, dealTitle: null, ...o }])[0];
  const firm = (o) => w.companyOf({ company: { id: "c", name: "A" }, owner: null, kpis: {}, contacts: [{ contactId: "p", name: "ก", roleLabel: "", jobTitle: null, isPrimary: false, channel: null, ...o }], deals: [], documents: [], timeline: [], accountLinked: false }).people[0], deal = (o) => wire.dealOf({ ...apiDeal(), contact: { id: "c", name: "c", ...o } }).contact;
  assert.equal(task({ contactPhone: "0812345678" }).tel, "0812345678"); assert.equal(deal({ phone: "0812345678" }).tel, "0812345678"); assert.deepEqual([firm({ phone: "0812345678" }).tel, firm({ phone: "0812345678" }).canCall], ["0812345678", true]);
  for (const phone of [undefined, null, "xxxxxxx678"]) { assert.ok(!("tel" in task({ contactPhone: phone })) && !("tel" in deal({ phone })) && !("tel" in firm({ phone })), `${phone}`); const old = phone === undefined; assert.equal(firm({ phone, channel: "PHONE" }).canCall, old, "รุ่นก่อน = ดูช่องทางล่าสุด · รุ่นใหม่ = ดูเบอร์อย่างเดียว"); assert.equal(firm({ phone }).canCall, false); assert.deepEqual([w.canRing(task({ contactPhone: phone })), w.canRing(deal({ phone }))], [old, old], `${phone}: null/ถูกปิด = ไม่มีปุ่มโทร`); }
  assert.deepEqual([w.canRing(task({})), w.canRing(deal({})), firm({ channel: "LINE" }).canCall, w.canRing(task({ contactPhone: "0812345678" })), w.canRing(deal({ phone: "0812345678" }))], [true, true, true, true, true], "ช่องไม่มา = ปุ่มเดิม · มีเบอร์ = มีปุ่ม");
  // จอลูกค้า/รายการลูกค้า: เบอร์มากับ contacts.get/list อยู่แล้ว
  assert.deepEqual([null, "xxxxxxx678", "0812345678"].map((phone) => w.personOf({ id: "c", name: "ก", phone }).phone), [null, null, "0812345678"]); assert.match(src("ContactBody.tsx"), /\{phone \? \(\s*<Pressable testID="crm\.contact\.call"/); uses("../../../app/(app)/crm/n/customers.tsx", "{p.phone ? <CallBtn");
  uses("../../../app/(app)/crm/n/index.tsx", "{x.contactId && canRing(x) ? <CallBtn"); assert.match(src("DealBody.tsx"), /\{canRing\(deal\.contact\) \? \(\s*<Pressable testID="crm\.deal\.call"/); uses("CompanyBody.tsx", "{x.canCall ? <CallBtn");
  // กดโทร: มีเบอร์ = ไม่ขอ contacts.get · ช่องไม่มา = ขอตอนกดแบบเดิม · เบอร์ที่ถูกปิดไม่ถูกโทรไม่ว่าทางไหน
  const press = async (tel, answer) => { let reads = 0; const opened = []; cs.clearCall(); const r = await cs.callContact({ read: async () => (reads++, w.phoneRead(answer)), open: async (u) => opened.push(u), still: () => true }, T, tel ?? null); cs.clearCall(); return [r, reads, opened]; };
  assert.deepEqual(await press(task({ contactPhone: "0812345678" }).tel), ["dialed", 0, ["tel:0812345678"]]); assert.deepEqual(await press(task({}).tel, "0899999999"), ["dialed", 1, ["tel:0899999999"]]); assert.deepEqual(await press(task({ contactPhone: "xxxxxxx678" }).tel, "xxxxxxx678"), ["hidden", 1, []]);
  uses("../../../app/(app)/crm/n/index.tsx", "calls.call(x.contactId!, x.dealId, x.tel)"); uses("DealBody.tsx", "call(deal.contact.id, deal.id, deal.contact.tel)"); uses("CompanyBody.tsx", "call(x.id, null, x.tel)");
  for (const f of readdirSync(CRM).filter((x) => /\.tsx?$/.test(x))) assert.ok(!/AsyncStorage|SecureStore|expo-file-system|MMKV|localStorage|console\.log/.test(src(f)), `${f} ห้ามเก็บถาวร/log`);
  ok("C5b-3 a phone number that came with the row is dialled directly; null or masked = no call button (C6); older server = asked on press as before");
}
// 2: "ของฉัน / ทั้งทีม" จากธง seesOthers
{
  const rig = (o) => { const calls = [], cols = (k) => [S("a", "OPEN", Array.from({ length: k }, (_, i) => card(`${i}`)))]; const reader = new m.whose.WhoseReader({ me: async () => ("me" in o ? o.me : "u1"), board: async (owner) => { calls.push(owner ?? "all"); if (!owner) await tick(); return { pipelineId: "p", cols: cols(owner ? o.mine : o.all), ...(o.sees === undefined ? {} : { can: { seesOthers: o.sees } }) }; }, onTeam: () => st.teamSeen() }); const st = new DealsStore({ board: () => reader.read(), send: async () => {}, missingOf, newKey: () => "k", nowMs: () => 0, sleep: async () => {}, onData() {}, onNotice() {}, onAsk() {}, onLoadError() {}, onWritten() {}, onShown: (w) => reader.shown(w), hidden: () => false, onLate() {} }); return { st, o, calls, load: async () => { await st.live.load(); await settle(); return [st.data.whose, st.data.canTeam, m.dealsStore.blankBoard(st.data)]; }, pick: (w) => reader.pick(w) }; };
  let r = rig({ mine: 2, all: 5, sees: true }); assert.deepEqual(await r.load(), ["mine", true, false]); assert.deepEqual(r.calls, ["u1"], "ไม่ถามทั้งทีมเผื่อ");
  r = rig({ mine: 2, all: 2, sees: false }); assert.deepEqual(await r.load(), ["mine", false, false]); assert.deepEqual(r.calls, ["u1"]); r = rig({ mine: 0, all: 0, sees: false }); assert.deepEqual(await r.load(), ["mine", false, true]); assert.deepEqual(r.calls, ["u1"], "เห็นได้แค่ของตัวเอง = ว่างจริง");
  // ของตัวเองไม่มี ทีมมี = เปิดทั้งทีมให้ (มติเจ้าของ) · เลือกเองแล้วไม่ดึงกลับและไม่ถามเพิ่ม · ทั้งทีมก็ไม่มี = จอว่างพร้อมปุ่มเริ่ม
  r = rig({ mine: 0, all: 3, sees: true }); assert.deepEqual(await r.load(), ["team", true, false]); assert.deepEqual(r.calls, ["u1", "all"]); r.pick("mine"); r.calls.length = 0; assert.deepEqual(await r.load(), ["mine", true, false]); assert.deepEqual(r.calls, ["u1"]);
  r = rig({ mine: 0, all: 0, sees: true }); assert.deepEqual(await r.load(), ["mine", true, true]); r.pick("team"); assert.deepEqual(await r.load(), ["team", true, true]); r.o.all = 1; assert.deepEqual(await r.load(), ["team", true, false], "มีดีลแล้ว = เลิกว่าง");
  r = rig({ mine: 1, all: 5, sees: true }); await r.load(); r.o.sees = false; assert.deepEqual(await r.load(), ["mine", false, false], "ธงเปลี่ยน = ตัวเลือกหายตาม"); r = rig({ me: null, mine: 0, all: 4, sees: true }); assert.deepEqual(await r.load(), ["team", false, false]);
  // ธงไม่มา = ถามเทียบเองแบบเดิม
  r = rig({ mine: 2, all: 5 }); assert.deepEqual(await r.load(), ["mine", true, false]); assert.deepEqual(r.calls, ["u1", "all"]); r = rig({ mine: 0, all: 0 }); assert.deepEqual(await r.load(), ["mine", false, true]); assert.deepEqual(r.calls, ["u1", "all"]);
  // ลูกค้า · บริษัท
  const C = (sees, mine, all) => customerRig((a) => ({ ...pageOf(a.owner ? mine : all), ...(sees === undefined ? {} : { others: sees }) })), see = (x) => [x.ps.state.meta.whose, x.view.team, x.calls.length];
  let c = C(true, [row("1")], [row("1"), row("2", "z")]); await c.ps.reload(); await settle(); assert.deepEqual(see(c), ["mine", true, 1]); c = C(false, [row("1")], []); await c.ps.reload(); await settle(); assert.deepEqual(see(c), ["mine", false, 1]); c = C(false, [], []); await c.ps.reload(); await settle(); assert.deepEqual([...see(c), c.see()], ["mine", false, 1, "empty"]);
  c = C(true, [], [row("2", "z")]); await c.ps.reload(); await settle(); assert.deepEqual(see(c), ["team", true, 2]); await c.pick({ whose: "mine" }); assert.deepEqual(see(c), ["mine", true, 3], "เลือกเองแล้ว = ไม่ถามเพิ่ม"); c = C(true, [], []); await c.ps.reload(); await settle(); assert.deepEqual([...see(c), c.see()], ["mine", true, 2, "empty"]);
  c = C(true, [], [row("2", "z")]); await c.type("ก"); assert.deepEqual(see(c), ["mine", true, 1], "ระหว่างค้น ไม่สลับเป็นทั้งทีมให้เอง"); c = C(undefined, [row("1")], [row("1"), row("2", "z")]); await c.ps.reload(); await settle(); assert.deepEqual(see(c), ["mine", true, 2], "ธงไม่มา = เดิม");
  await withServer((x) => ({ data: { items: [], total: 0, nextCursor: null, ...(x.path.includes("owner=new") ? { seesOthers: false } : {}) } }), async () => { for (const f of ["people", "firms"]) { assert.deepEqual(await m.api.crmApi[f](SC, { owner: "new" }), { items: [], next: null, others: false }); assert.deepEqual(await m.api.crmApi[f](SC, { owner: "old" }), { items: [], next: null }); } });
  uses("../../../app/(app)/crm/n/deals.tsx", "blankBoard(data)");
  ok("C5b-2 mine/team comes from the server's flag with no extra request; without the flag = as before");
}
// 4: แถวบริษัท · หัวจอดีล · การ์ด · โหลดต่อของขั้น
{
  const th = tr("th"), C = m.customers, w = m.wire, firm = (o) => w.firmOf({ id: "f", name: "A", industry: "ทัวร์", openDealCount: 9, ...o }), seen = (contactCount, openDealCount, openValueSatang) => ({ contactCount, openDealCount, openValueSatang });
  assert.deepEqual(C.firmLine(firm({ seen: seen(3, 2, 15600000) }), th), { sub: "3 คน · 2 ดีลเปิดอยู่", value: "฿156,000" }); assert.deepEqual(C.firmLine(firm({ seen: seen(0, 0, 0) }), th), { sub: "ไม่มีดีลที่เปิดอยู่", value: null }, "0 อาจแปลว่าไม่มีสิทธิ์อ่าน = ไม่เขียนว่า 0 คน/ยังไม่มีดีล"); assert.deepEqual(C.firmLine(firm({ archivedAt: "x", seen: seen(1, 0, 0) }), th), { sub: "1 คน · เก็บเข้าคลังแล้ว", value: null });
  assert.deepEqual([firm({}), firm({ openDealCount: 0 }), firm({ archivedAt: "x" })].map((f) => C.firmLine(f, th)), [{ sub: "ทัวร์ · 9 ดีลเปิดอยู่", value: null }, { sub: "ทัวร์ · ยังไม่มีดีล", value: null }, { sub: "ทัวร์ · เก็บเข้าคลังแล้ว", value: null }], "ช่องไม่มา = บรรทัดเดิม"); assert.ok(!("seen" in firm({})));
  const co = (k) => w.companyOf({ company: { id: "f", name: "A" }, owner: null, kpis: { openDealCount: 2, wonDealCount: 0, wonValueSatang: 0, outstandingSatang: 0, ...k }, contacts: [{ contactId: "p", name: "ก", roleLabel: "", jobTitle: null, isPrimary: true, channel: null }], deals: [], documents: [], timeline: [], accountLinked: false });
  assert.deepEqual(C.openKpi(co({ openValueSatang: 15600000 }), th), { big: "฿156,000", label: "ดีลที่เปิดอยู่ 2" }); assert.deepEqual(C.openKpi(co({}), th), { big: "2", label: "ดีลที่เปิดอยู่" }); assert.deepEqual(w.firmRow(co({ openValueSatang: 5 })).seen, { people: 1, openDeals: 2, openValueSatang: 5 }, "กลับจากจอบริษัท แถวไม่ตกกลับไปแบบเก่า"); assert.ok(!("seen" in w.firmRow(co({}))));
  // การ์ด
  const now = Date.parse("2026-12-25T03:00:00Z"), F = m.format, apiCard = (o) => ({ id: "k", title: "t", companyName: null, contactName: null, valueSatang: 1, ownerName: null, stalledAt: null, nextActivityAt: null, kind: "OPEN", ...o }), chip = (o, lang = "th", wide = false) => F.dealChip(w.cardsOf({ items: [apiCard(o)], nextCursor: null }).cards[0], now, lang, wide)?.text ?? null;
  assert.equal(chip({ nextActivity: { id: "a", type: "CALL", title: "x", at: "2026-12-25T07:00:00Z" } }), "นัดโทร วันนี้ 14:00"); assert.equal(chip({ nextActivity: { type: "MEETING", at: "2026-12-26T07:00:00Z" } }), "นัดพบ พรุ่งนี้"); assert.equal(chip({ nextActivity: { type: "TASK", at: "2026-12-25T07:00:00Z" } }, "th", true), "วันนี้ 14:00"); assert.equal(chip({ nextActivity: { type: "CALL", at: "2026-12-24T07:00:00Z" } }), "เลย 1 วัน"); assert.equal(chip({ nextActivity: null, nextActivityAt: "2026-12-25T07:00:00Z" }), "ยังไม่มีงานนัด", "ช่องเดิมไม่มีใครเขียน"); assert.equal(chip({ nextActivityAt: "2026-12-25T07:00:00Z" }), "นัด วันนี้ 14:00", "ช่องใหม่ไม่มา = ช่องเดิม");
  assert.equal(chip({ kind: "WON", closedAt: "2026-12-22T03:00:00Z" }), "ปิดเมื่อ 22 ธ.ค."); assert.equal(chip({ kind: "WON", closedAt: null }), null); assert.equal(chip({ kind: "LOST" }), null);
  // หัวจอ
  const B = (o = {}) => w.boardOf({ pipeline: { id: "p" }, columns: [["a", "OPEN", 3, 21800000], ["won", "WON", 12, 99]].map(([stageId, kind, count, sumSatang]) => ({ stageId, name: stageId, kind, count, sumSatang, cards: [] })), ...o }), T = { openCount: 9, openSumSatang: 61200000, wonThisMonthCount: 6, wonThisMonthSatang: 4500000 }, sum = m.boardSummary.boardSummary;
  assert.deepEqual([sum(B({ totals: T }), 0, false, th), sum(B({ totals: T }), 1, false, th), sum(B({ totals: T }), 0, true, th)], ["3 ดีล · ฿218,000", "ชนะเดือนนี้ 6 ดีล · ฿45,000", "9 ดีลเปิดอยู่ · ฿612,000 · ชนะเดือนนี้ 6 ดีล · ฿45,000"]); assert.deepEqual([sum(B(), 0, false, th), sum(B(), 1, false, th), sum(B(), 0, true, th)], ["3 ดีล · ฿218,000", "12 ดีล · ฿0.99", "3 ดีลเปิดอยู่"], "ช่องไม่มา = เดิม");
  const moved = B({ totals: T }); moved.cols[0].sumSatang = null; assert.deepEqual([sum(moved, 0, false, th), sum(moved, 0, true, th)], ["3 ดีล", "3 ดีลเปิดอยู่"], "เพิ่งย้าย = ไม่แสดงยอดเก่า"); assert.ok(!/reduce|sumSatang\s*\+/.test(src("boardSummary.ts") + src("customers.ts")), "จอไม่บวกเงินเอง");
  ok("C5b-4 company rows, deal header and cards show the server's figures; fields missing = as before");
}
{
  // โหลดต่อของขั้น
  const all = Array.from({ length: 150 }, (_, i) => card(`c${i}`)), rig4 = (modern = true) => { const o = { whose: "mine", down: false, gate: null, asked: [], boards: 0, list: all }; const st = new DealsStore({ board: async () => { o.boards++; const cards = o.list.slice(0, 60); return { pipelineId: "p", whose: o.whose, canTeam: true, cols: [{ id: "a", name: "a", kind: "OPEN", count: o.list.length, sumSatang: 1, cards, ...(modern ? { next: o.list.length > 60 ? cards.at(-1).id : null } : {}) }, { ...S("b", "OPEN", []), ...(modern ? { next: null } : {}) }] }; }, page: async (stage, cursor) => { o.asked.push([stage, cursor]); if (o.gate) await o.gate; if (o.down) throw offline(); const i = o.list.findIndex((x) => x.id === cursor) + 1, cards = o.list.slice(i, i + 60); return { cards, next: i + 60 < o.list.length ? cards.at(-1).id : null }; }, send: async () => {}, missingOf, newKey: () => "k", nowMs: () => 0, sleep: async () => {}, onData() {}, onNotice() {}, onAsk() {}, onLoadError() {}, onShown() {}, onWritten() {}, hidden: () => false, onLate() {} }); return { st, o, col: () => st.data.cols[0] }; };
  let r = rig4(); await r.st.live.load(); void r.st.more("a"); assert.equal(r.col().more, "loading"); void r.st.more("a"); await settle(); assert.deepEqual(r.o.asked, [["a", "c59"]], "ครั้งละหนึ่งคำขอ"); assert.deepEqual([r.col().cards.length, r.col().more, r.col().next], [120, undefined, "c119"]); await r.st.more("a"); assert.deepEqual([r.col().cards.length, r.col().next], [150, null]); await r.st.more("a"); await r.st.more("b"); assert.equal(r.o.asked.length, 2, "ครบแล้ว = ไม่ถาม");
  // โหลดกระดานซ้ำ: จำนวนใบไม่หด ใบที่ย้ายออกไปแล้วหาย ไม่มีใบซ้ำ
  r.o.list = all.filter((x) => x.id !== "c100"); await r.st.live.load(true); assert.equal(r.col().cards.length, 149); assert.ok(!r.col().cards.some((x) => x.id === "c100")); assert.equal(new Set(r.col().cards.map((x) => x.id)).size, 149); r.o.whose = "team"; r.o.asked.length = 0; await r.st.live.load(); assert.deepEqual([r.col().cards.length, r.o.asked.length], [60, 0], "เปลี่ยนตัวกรอง = เริ่มใหม่");
  // ล้ม: บอก ไม่ลองเองตามการเลื่อน แตะ = ลองใหม่
  r = rig4(); await r.st.live.load(); r.o.down = true; await r.st.more("a"); assert.equal(r.col().more, "failed"); await r.st.more("a"); assert.equal(r.o.asked.length, 1); r.o.down = false; await r.st.more("a", true); assert.equal(r.col().cards.length, 120);
  // กระดานใหม่มาระหว่างทาง = ผลของจุดต่อเก่าถูกทิ้ง · ระหว่างยกการ์ด = รอวางก่อน
  r = rig4(); await r.st.live.load(); let go; r.o.gate = new Promise((y) => (go = y)); const p = r.st.more("a"); r.o.list = [card("new"), ...all]; await r.st.live.load(true); go(); await p; assert.deepEqual([r.col().cards.length, r.col().cards[0].id, r.col().next], [60, "new", "c58"]);
  r = rig4(); await r.st.live.load(); r.st.live.setBusy(true); await r.st.more("a"); assert.equal(r.col().cards.length, 60); r.st.live.setBusy(false); assert.equal(r.col().cards.length, 120);
  r = rig4(false); await r.st.live.load(); await r.st.more("a"); assert.equal(r.o.asked.length, 0); assert.ok(!("next" in r.col()), "เซิร์ฟเวอร์รุ่นก่อน = บรรทัด แสดง 60 จาก N เดิม");
  // คำขอจริง + ตัวกรองเดียวกับชุดบนจอ
  await withServer(() => ({ data: { items: [], nextCursor: null } }), async (calls) => { await m.api.crmApi.stagePage(SC, { pipelineId: "p", stage: "a", cursor: "c59", owner: "u1" }); await m.api.crmApi.stagePage(SC, { pipelineId: "p", stage: "a", cursor: "c59" }); assert.deepEqual(calls.map((c) => c.path), ["/deals?pipelineId=p&stage=a&sort=-stageEnteredAt&cursor=c59&owner=u1&take=60", "/deals?pipelineId=p&stage=a&sort=-stageEnteredAt&cursor=c59&take=60"]); });
  const rd = new m.whose.WhoseReader({ me: async () => "u1", board: async () => ({ pipelineId: "p", cols: [S("a", "OPEN", [card("1")])], can: { seesOthers: true } }), onTeam() {} }); assert.equal(rd.shownOwner(), undefined); rd.shown((await rd.read()).whose); assert.equal(rd.shownOwner(), "u1"); rd.pick("team"); assert.equal(rd.shownOwner(), "u1", "ชุดบนจอยังเป็นของฉัน"); rd.shown((await rd.read()).whose); assert.equal(rd.shownOwner(), undefined);
  uses("StageColumn.tsx", "stage.next === undefined ?", "onMore(colId, true)", "auto && onMore(colId, false)", "const auto = !!stage.next && !stage.more;"); uses("useDeals.ts", "owner: reader.shownOwner()");
  ok("C5b-4 a stage with more than 60 deals loads the rest, keeps its depth on refresh, drops stale pages; older server = as before");
}
// 10: แถบความเคลื่อนไหวของสิ่งที่มองไม่เห็น
{
  const T = m.timeline, api = m.api; let modern = true, visible = true, st = null;
  const open = async () => { const p = new m.pagedSearch.PagedSearch({ delay: 0, setTimer: (f) => (f(), null), clearTimer() {}, onState: (x) => (st = x), fetch: T.timelineFetch({ open: async (go) => (await api.openIn("t", "s", go)).value, notSeen: api.notSeen, list: (s, a, signal) => api.crmApi.activities(s, { contactId: "c1", cursor: a.cursor }, signal), sees: (s, signal) => api.crmApi.seesContact(s, "c1", signal) }) }); await p.reload(); await settle(); return T.timelineView({ list: m.pagedSearch.listView(st), rows: st.items.length, owner: "ok" }); };
  await withServer((c) => (c.path.startsWith("/contacts/brief") ? { data: { items: visible ? [{}] : [] } } : modern && !visible ? { status: 404, error: "not_found", th: "ไม่พบลูกค้าคนนี้ในระบบ CRM นี้" } : { data: { items: [], nextCursor: null, ...(modern ? { viewerCan: { complete: true, create: true } } : {}) } }), async (calls) => {
    const asked = () => calls.splice(0).map((c) => c.path.split("?")[0]);
    assert.equal(await open(), "empty"); assert.deepEqual(asked(), ["/activities"], "เซิร์ฟเวอร์บอกเองได้ = ไม่ถามเพิ่ม"); visible = false; assert.equal(await open(), "error"); assert.equal(api.loadFail(st.error).missing, true, "จอขึ้น ไม่พบ หรือคุณไม่มีสิทธิ์ดู"); assert.deepEqual(asked(), ["/activities"]);
    modern = false; assert.equal(await open(), "error"); assert.equal(api.loadFail(st.error).missing, true); assert.deepEqual(asked(), ["/activities", "/contacts/brief"], "รุ่นก่อนตอบว่าง = ถามตัวลูกค้าแบบเดิม"); visible = true; assert.equal(await open(), "empty"); assert.deepEqual(asked(), ["/activities", "/contacts/brief"]);
  });
  // งานของลูกค้าตอบ 404/403 ไม่ทำให้จอลูกค้าที่เปิดได้กลายเป็น "ไม่พบ" · ตัวลูกค้าเอง 404 = ไม่พบ
  for (const status of [404, 403]) await withServer((c) => (/activities/.test(c.path) ? { status, error: "not_found" } : { data: contact360({ optOut: false, trackingOptOut: false }) }), async () => assert.equal((await api.crmApi.contact(SC, "c1")).tasks, null)); await withServer((c) => (/activities/.test(c.path) ? { data: { items: [] } } : { status: 404, error: "not_found" }), async () => assert.rejects(api.crmApi.contact(SC, "c1"), (e) => e.status === 404));
  ok("C5b-10 timeline of something you cannot see: the server's 404 is enough; an older server is asked once more as before");
}
// 5: เฉพาะที่เก็บเข้าคลัง + กู้คืน
{
  const old = row("1"), gone = { ...row("2"), archived: true }, V = (modern) => customerRig((a) => ({ ...pageOf(a.only ? [gone] : a.archived ? [old, gone] : [old]), ...(modern ? { others: true } : {}) })), O = m.customers.onlyPick;
  let r = V(true); await r.ps.reload(); await settle(); assert.equal(r.view.modern, true); assert.ok(!("only" in r.calls[0]), "รายการปกติ = คำขอเดิม"); await r.pick(O(true)); assert.deepEqual(r.calls.at(-1), { q: "", archived: true, only: true, owner: "u" }); assert.deepEqual(r.ps.state.meta, { whose: "mine", archived: true, only: true }); assert.deepEqual(r.ps.state.items.map((x) => x.id), ["2"]);
  assert.equal(r.view.keeps(gone), true); assert.equal(r.view.keeps({ ...gone, archived: false }), false, "กู้คืนแล้ว = หายจากรายการคลัง"); await r.pick({ whose: "team" }); assert.equal(r.ps.state.meta.only, true, "เปลี่ยน ของฉัน/ทั้งทีม = ยังดูคลังอยู่");
  await r.pick({ archived: true }); assert.deepEqual(r.ps.state.meta, { whose: "team", archived: true }, "เลือก รวมที่เก็บเข้าคลัง = เลิกเฉพาะ"); await r.pick(O(true)); await r.pick(O(false)); assert.deepEqual(r.ps.state.meta, { whose: "team", archived: false });
  // หน้าถัดไปใช้ตัวกรองของชุดบนจอ · เปลี่ยนไม่สำเร็จ = ป้ายเดิม
  let down = false; const p = customerRig((a) => { if (down) throw offline(); return { ...pageOf([gone], a.cursor ? null : "n"), others: true }; }); await p.ps.reload(); await p.pick(O(true)); await p.ps.more(); assert.deepEqual([p.calls.at(-1).cursor, p.calls.at(-1).only], ["n", true]); down = true; await p.pick(O(false)); assert.equal(p.ps.state.meta.only, true); down = false; await p.ps.refresh(); assert.equal(p.calls.at(-1).only, true);
  r = V(false); await r.ps.reload(); await settle(); assert.equal(r.view.modern, false, "รุ่นก่อน = ไม่มีแถว เฉพาะที่เก็บเข้าคลัง");
  await withServer(() => ({ data: { items: [], nextCursor: null } }), async (calls) => { for (const f of ["people", "firms"]) { await m.api.crmApi[f](SC, { archived: true, only: true }); await m.api.crmApi[f](SC, { archived: true }); } assert.deepEqual(calls.map((c) => c.path.split("?")[1]), ["archivedOnly=true&take=30", "includeArchived=true&take=30", "archivedOnly=true&take=30", "includeArchived=true&take=30"]); });
  uses("../../../app/(app)/crm/n/customers.tsx", "{list.modern ? (", 'testID="crm.customers.archived-only"', 'testID="crm.customers.archived"'); assert.deepEqual(CAN.contactMenu({ archived: true, can: { restore: true } }), ["restore"]);
  ok("C5b-5 archived-only list, restored ones leave it; older server = no such filter");
}
// 6: เพิ่มบริษัทที่ชื่อคล้ายกับที่มีอยู่
{
  const F = m.companyFlow, w = m.wire; assert.deepEqual([[true, false], [true, true], [false, false], [false, true]].map(([look, sure]) => F.companyBody("อันดามัน", { look, sure })), [{ name: "อันดามัน", force: false }, { name: "อันดามัน", force: true }, { name: "อันดามัน" }, { name: "อันดามัน" }], "เซิร์ฟเวอร์รุ่นก่อน = เนื้อเดิม");
  const firms = [{ companyId: "old", name: "อันดามัน ทัวร์", reason: "NAME" }]; let added = 0; const S6 = (modern) => (c) => (!modern && "force" in c.body ? { status: 422, error: "validation" } : c.body.force === false ? { data: { companyId: null, created: false, company: null, duplicateOf: null, candidates: firms } } : (added++, { data: { companyId: "new", created: true, duplicateOf: null, candidates: modern ? firms : [{ companyId: "old", reason: "NAME" }] } }));
  const press = async (look, sure) => { const body = F.companyBody("อันดามัน", { look, sure }); return F.companyNext(await m.api.keyed({ op: "companies.create", body }, (k) => m.api.crmApi.createCompany(SC, body, k)), sure); };
  await withServer(S6(true), async (calls) => { assert.deepEqual(await press(true, false), { do: "ask", like: [{ id: "old", name: "อันดามัน ทัวร์" }] }); assert.equal(added, 0, "ยังไม่ได้เพิ่ม"); assert.deepEqual(await press(true, true), { do: "done" }, "ยืนยันแล้ว = ไม่เตือนซ้ำ"); assert.equal(added, 1); assert.notEqual(calls[0].key, calls[1].key, "คำสั่งใหม่ = รหัสใหม่"); });
  await withServer(S6(false), async () => assert.deepEqual(await press(false, false), { do: "warn", like: ["old"] }, "รุ่นก่อน = เพิ่มแล้วเตือน แบบเดิม"));
  assert.deepEqual(F.companyNext({ kind: "exists", id: "x" }, true), { do: "same", id: "x" }); assert.deepEqual(F.companyNext({ kind: "created", id: "x" }, false), { do: "done" }); assert.deepEqual(w.companyCreatedOf({ companyId: null, created: false, duplicateOf: null, candidates: [{ companyId: "a", name: " " }] }), { kind: "ask", like: [{ id: "a", name: null }] });
  uses("LeadSheets.tsx", "companyBody(n, { look, sure })", "companyNext(r, sure)", "onNew={() => save(true)}", "onPress={() => save(false)}"); uses("../../../app/(app)/crm/n/customers.tsx", "look={list.modern}");
  ok("C5b-6 a similar company is shown before anything is added; older server = added then warned as before");
}
// 9: ที่มา/เวลาของการรับข่าวสาร
{
  const base = { optOut: false, trackingOptOut: false, channels: [] }, some = [{ channel: "LINE", label: "LINE", granted: true }], mk = (o) => ({ granted: true, source: "STAFF", at: "2026-12-20T03:00:00Z", ...o }), state = (p) => CS.mainRows(p)[0].state;
  assert.deepEqual([CS.valueOf({ ...base, marketing: null }, "marketing"), CS.valueOf({ ...base, marketing: mk() }, "marketing"), CS.valueOf({ ...base, optOut: true, marketing: null }, "marketing"), CS.valueOf(base, "marketing"), CS.valueOf({ ...base, optOut: true }, "marketing")], [null, true, false, true, false]);
  assert.deepEqual([state({ ...base, marketing: null }), state({ ...base, channels: some, marketing: null }), state({ ...base, marketing: mk() }), state({ ...base, channels: some, marketing: mk() }), state({ ...base, optOut: true, marketing: null })], ["marketingNeverOff", "marketingNeverOn", "marketingNoChannel", "marketingOn", "marketingOff"]); assert.deepEqual([state(base), state({ ...base, channels: some })], ["marketingNoChannel", "marketingOn"], "ช่องไม่มา = คำเดิม ไม่อ้างว่าไม่เคยถาม");
  const from = (o, optOut = false) => CS.marketingFrom({ optOut, marketing: mk(o) }); assert.deepEqual(["CUSTOMER_SELF", "PORTAL", "UNSUBSCRIBE", "WEB_FORM", "STAFF", "CHAT", "IMPORT", "API", "NEW_ONE"].map((source) => from({ source }).by), ["by_outside", "by_outside", "by_outside", "by_outside", "by_staff", "by_outside", "by_outside", "by_outside", "by_unknown"]); assert.equal(from({ granted: true }, true), null, "บันทึกล่าสุดไม่ตรงกับค่าที่ใช้อยู่ = ไม่อ้างที่มา"); assert.deepEqual(from({ granted: false }, true), { by: "by_staff", at: "2026-12-20T03:00:00Z" }); assert.deepEqual([CS.marketingFrom({ optOut: false }), CS.marketingFrom({ optOut: false, marketing: null })], [null, null]);
  for (const l of ["th", "en"]) for (const k of ["marketingNeverOn", "marketingNeverOff", "consentChanged"]) assert.ok(tr(l)(k, { label: "WhatsApp" }).length <= 100, `${l} ${k}`); for (const k of ["marketingNeverOn", "by_staff", "by_outside", "by_unknown"]) assert.ok(!/API|STAFF|source|สถานะระบบ/.test(tr("th")(k)));
  // ยังไม่เคยถาม: ไม่มีปุ่มถูกเลือก กด "รับ" = บันทึกการยืนยันได้ แล้วโหลดที่มา/เวลาจริง
  for (const modern of [true, false]) {
    const sv = { optOut: false, marketing: null, puts: 0, gets: 0 }; await withServer((c) => { if (c.method === "GET") { sv.gets++; const d = contact360({ optOut: sv.optOut, trackingOptOut: false }); return { data: modern ? { ...d, consent: { ...d.consent, marketing: sv.marketing }, viewerCan: {} } : d }; } sv.puts++; sv.optOut = c.body.optOut; sv.marketing = mk({ granted: !c.body.optOut, at: "2026-12-27T01:00:00Z" }); return { data: { marketingOptOut: c.body.optOut } }; }, async () => {
      const at = { who: `mk${modern}`, kind: "people", id: "c1" }, desk = m.consentDesk.deskOf(at.who, "c1"), st = new m.entityStore.EntityStore({ open: () => m.api.crmApi.contact(SC, "c1", null), titleOf: () => "", sleep: () => new Promise(() => {}), onData() {}, onLoadError() {}, onGone() {} }); await st.live.load(); const send = m.consentSheet.consentSender((n0, b, go, after) => m.entityAct.runAct(st, at, n0, b, (k) => go(SC, k), after, async () => {}), "c1", false).seeing(() => st.data.contact);
      const btns = () => m.consentSheet.consentRows({ p: st.data.contact, at: desk.view(), desk, known: true, from: st, send, done() {} })[0].buttons; assert.deepEqual(btns().map((b) => [b.on, b.disabled]), modern ? [[false, false], [false, false]] : [[true, true], [false, false]]); btns()[0].press(); await settle();
      assert.deepEqual([sv.puts, sv.gets], modern ? [1, 2] : [0, 1]); if (modern) { assert.deepEqual(btns().map((b) => b.on), [true, false]); assert.equal(st.data.contact.marketing.at, "2026-12-27T01:00:00Z"); }
    });
  }
  uses("ContactSheets.tsx", "marketingFrom(p)", 'testID="crm.contact.marketing-from"');
  ok("C5b-9 marketing consent says who recorded it and when, or that nobody asked; older server = wording as before");
}
// ═════════════════════════ C5b-R1 ═════════════════════════
// ก1: ผู้ขอโอนที่เกินเพดาน อนุมัติแล้วโอนเองไม่ได้ — ปุ่ม "โอนให้" ต้องไม่วนให้ขอใบใหม่ไม่จบ
{
  const P = m.approvals, A = (o) => ({ requestId: "r1", kind: "REASSIGN", status: "APPROVED", byUserId: "u1", byName: "แอน", toOwnerUserId: "u2", ownerName: "บี", ...o }), D = (...list) => dealWith({ approvals: list, viewerCan: { reassign: true } }); // เซิร์ฟเวอร์ให้ธงโอนเป็น true กับผู้ขอเสมอ (มีสิทธิ์ แต่ครบเพดาน)
  const V = (me, role) => P.viewerOf(me, role), rows = (v, ...list) => P.approvalRows(D(...list), tr("th"), v).map((x) => [x.text, x.sub, x.go, x.sheet]), NO = "คุณโอนเองไม่ได้ ดีลยังอยู่กับผู้ดูแลเดิม", GO = [["อนุมัติให้โอนถึง บี แล้ว แต่ดีลยังไม่ย้าย", null, "โอนให้ บี", "owner"]];
  assert.deepEqual(rows(V("u1", "STAFF"), A()), [["อนุมัติแล้ว · แจ้งผู้จัดการให้โอนให้ บี", NO, null, null]], "ผู้ขอเอง = ไม่มีปุ่ม");
  assert.deepEqual(rows(V("u1", "MANAGER"), A()), [["อนุมัติแล้ว · แจ้งเจ้าของร้านหรือผู้จัดการคนอื่นให้โอนให้ บี", NO, null, null]], "ผู้จัดการที่เคยชนเพดานเอง ก็โอนไม่ได้");
  assert.deepEqual(rows(V("u1", "OWNER"), A()), GO, "เจ้าของร้านไม่มีเพดาน"); assert.deepEqual(rows(V("u9", "MANAGER"), A()), GO); assert.deepEqual(rows(V("u9", "STAFF"), A()), GO, "คนอื่นที่มีสิทธิ์โอน"); assert.deepEqual(rows(V(undefined, undefined), A()), GO, "ไม่รู้ว่าใครเปิด = เหมือนเดิม");
  // รออยู่ชนะอนุมัติแล้ว
  const again = A({ requestId: "r2", status: "PENDING" }); assert.deepEqual(rows(V("u1", "STAFF"), again, A()), [["แอน ขอโอนให้ บี · รออนุมัติ", null, null, null]], "ขอซ้ำไว้แล้ว = ไม่ชวนกดอีก"); assert.equal(rows(V("u9", "MANAGER"), again, A())[1][2], "โอนให้ บี", "ผู้จัดการโอนได้จริง ปุ่มยังอยู่");
  assert.deepEqual(rows(V("u1", "STAFF"), again, A({ byUserId: "u3", byName: "วี" }))[1].slice(1), ["คำขอของคุณรออนุมัติอยู่", null, null], "ใบของคนอื่นอนุมัติแล้ว แต่เรามีใบรอ"); assert.equal(rows(V("u1", "STAFF"), A({ toOwnerUserId: "u5", ownerName: "ซี" }), A({ byUserId: "u3" }))[1][2], null, "วันนี้เราขอถึงคนอื่นไปแล้ว = ครบเพดานเหมือนกัน (C6)");
  assert.equal(rows(V("u1", "STAFF"), A({ ownerName: null }))[0][1], "แจ้งผู้จัดการให้โอนดีลนี้ให้", "ผู้รับออกจากร้าน = คำเดิม");
  // แผ่นเปลี่ยนผู้ดูแล
  const ppl = [{ id: "u7" }, { id: "u2" }], own = (v, ready, ...list) => P.ownerRows(ppl, D(...list).approvals, v, ready).map((x) => [x.id, x.note, x.off, x.approved]);
  assert.deepEqual(own(V("u1", "STAFF"), true, A()), [["u7", null, false, false], ["u2", "hoTellBoss", true, false]]); assert.deepEqual(own(V("u1", "MANAGER"), true, A())[1].slice(1, 3), ["hoTellOther", true]); assert.deepEqual(own(V("u1", "STAFF"), true, again, A())[1].slice(1, 3), ["hoWaiting", true], "รออยู่ชนะ");
  assert.deepEqual(own(V("u9", "MANAGER"), true, A()), [["u2", "hoApproved", false, true], ["u7", null, false, false]], "ผู้รับที่อนุมัติแล้วอยู่บนสุด"); assert.deepEqual(own(V("u9", "MANAGER"), false, A()).map((x) => x[2]), [true, true]); assert.deepEqual(P.ownerRows(ppl, undefined, V("u1", "STAFF"), true).map((x) => [x.id, x.note, x.off]), [["u7", null, false], ["u2", null, false]], "ช่องไม่มา = เหมือนเดิม");
  assert.equal(m.dealCmd.ownerTap({ now: "u2", to: "u2", unsure: false, approved: true }), "send", "ผู้ดูแลถูกคนแต่คนละทีม"); assert.equal(m.dealCmd.ownerTap({ now: "u2", to: "u2", unsure: false }), "close");
  // กดแล้วเซิร์ฟเวอร์ตอบว่าต้องขออีก
  const said = (v, replayed, ...list) => P.askedText({ replayed, approvals: D(...list).approvals, toId: "u2", viewer: v }); assert.deepEqual([said(V("u9", "STAFF"), false, A()), said(V("u9", "MANAGER"), false, A()), said(V("u9", "STAFF"), true, A()), said(V("u9", "STAFF"), false)], ["handNotYou", "handNotYouBoss", "handNotYou", "sentHandover"]); assert.match(tr("th")("handNotYou"), /โอนดีลนี้เองไม่ได้ ให้ผู้จัดการโอน/);
  for (const l of ["th", "en"]) for (const k of ["ap_own", "ap_own_boss", "stillOwner", "hoTellBoss", "hoTellOther", "handNotYou", "handNotYouBoss"]) assert.ok(!/จะย้าย|จะเปลี่ยน|will (move|change)|once approved|กดอีก|try again/i.test(tr(l)(k, { to: "b" })), `${l} ${k}`);
  uses("useDeal.ts", "viewerOf(user?.id, role)");
  ok("C5b-R1-1 whoever asked over the limit is told to get someone else to hand it over; a waiting request wins; only people who can do it get the button");
}
// ข้อ 7: ผู้ใช้ไม่มีชื่อ
{
  const r = (byName, ownerName, lang = "th") => m.approvals.approvalRows(dealWith({ approvals: [{ requestId: "r", kind: "REASSIGN", status: "REJECTED", byUserId: "a", byName, toOwnerUserId: "b", ownerName }] }), tr(lang))[0].text;
  assert.deepEqual([r("ผู้ใช้", "ผู้ใช้"), r("แอน", "ผู้ใช้"), r("ผู้ใช้", "บี"), r("แอน", "บี"), r("แอน", null)], ["คำขอโอนดีลไม่ผ่าน", "คำขอโอนดีลของ แอน ไม่ผ่าน", "คำขอโอนให้ บี ไม่ผ่าน", "คำขอโอนให้ บี ของ แอน ไม่ผ่าน", "คำขอโอนให้ คนที่ออกจากร้านแล้ว ของ แอน ไม่ผ่าน"]); assert.equal(r("ผู้ใช้", "ผู้ใช้", "en"), "The handover request was declined");
  ok("C5b-R1-7 a declined handover reads well when people have no names");
}
// ก2: ที่มาของการรับข่าวสาร — ไม่ยืนยันแทนหลักฐาน
{
  const p = (source, at = "2026-12-20T03:00:00Z") => ({ optOut: false, trackingOptOut: false, channels: [], marketing: { granted: true, source, at } }), say = (source, lang = "th") => tr(lang)(CS.marketingFrom(p(source)).by);
  const server = readFileSync(join(MOBILE, "../../src/lib/modules/crm/contacts-shared.ts"), "utf8"), all = [...server.match(/CONSENT_SOURCES = \[([^\]]+)\]/)[1].matchAll(/"(\w+)"/g)].map((x) => x[1]); assert.ok(all.length >= 10 && all.includes("STAFF"));
  for (const s of all) { assert.equal(say(s), s === "STAFF" ? "พนักงานบันทึก" : "บันทึกผ่านระบบภายนอก", s); assert.equal(say(s, "en"), s === "STAFF" ? "Recorded by staff" : "Recorded through an outside system", s); }
  assert.equal(say("SOMETHING_NEW"), "มีการบันทึกไว้"); assert.ok(!/ยืนยันเอง|กรอกเอง|Confirmed by the customer/.test(src("strings4.ts")));
  // เพิ่งกด: ยังไม่มีเวลาจากเซิร์ฟเวอร์ = ไม่แสดงบรรทัดที่มา (ไม่ใช้นาฬิกาเครื่อง)
  const d = CS.consentCommand("marketing", true).patch({ contact: p("API"), tasks: null }); assert.equal(d.contact.optOut, false); assert.equal(CS.valueOf(d.contact, "marketing"), true); assert.equal(CS.marketingFrom(d.contact), null); assert.ok(!("marketing" in CS.consentCommand("marketing", true).patch({ contact: { optOut: true }, tasks: null }).contact), "ช่องไม่มา = ไม่แต่งขึ้นเอง");
  ok("C5b-R1-2 who recorded the marketing consent: staff, or through an outside system; never says the customer confirmed it");
}
// ข้อ 3 · 4: เมนู ⋯ ที่ไม่มีแถว + จุดกดของจอลูกค้า + โหลดซ้ำแล้วธงของงานไม่หาย
{
  const none = (rows, archived) => { const k = CAN.menuNone(rows.length, archived); return k && tr("th")(k); }, off = { update: false, setOwner: false, archive: false, restore: false };
  assert.match(none(CAN.companyMenu({ archived: false, can: off }), false), /^ไม่มีรายการที่คุณแก้ได้จากเมนูนี้/); assert.ok(!/เก็บเข้าคลัง/.test(none(CAN.companyMenu({ archived: false, can: off }), false)), "บริษัทที่ยังใช้งานอยู่"); assert.match(none(CAN.companyMenu({ archived: true, can: off }), true), /^เก็บเข้าคลังแล้ว/); assert.match(none(CAN.contactMenu({ archived: true, can: off }), true), /^เก็บเข้าคลังแล้ว/);
  const bare0 = dealWith({ viewerCan: Object.fromEntries(["reopen", "quote", "invoice", "edit", "reassign", "forecast", "changePipeline", "delete"].map((k) => [k, false])) }); assert.match(none(U.dealMenu(bare0, true)), /^ไม่มีรายการที่คุณแก้ได้จากเมนูนี้/); assert.equal(none(U.dealMenu(mkDeal(), false)), null); assert.equal(none(CAN.companyMenu({ archived: false })), null, "ธงไม่มา = เมนูเดิม");
  uses("CompanySheets.tsx", "menuNone(rows.length, d.archived)", 'testID="crm.company.menu.none"', "{t(none)}"); uses("ContactSheets.tsx", "menuNone(rows.length, p.archived)", "{t(none)}"); uses("DealSheets.tsx", "menuNone(rows.length)", 'testID="crm.deal.menu.none"', "{t(none)}"); for (const f of ["CompanySheets.tsx", "ContactSheets.tsx", "DealSheets.tsx"]) assert.ok(!src(f).includes("restoreAsk"), f);
  const T = CAN.contactTaps; assert.deepEqual([T({ archived: false }), T({ archived: true }), T({ archived: false, can: { setOwner: false }, acts: { create: true } }), T({ archived: false, can: { setOwner: true }, acts: { create: false } })], [{ owner: true, addTask: true }, { owner: false, addTask: false }, { owner: false, addTask: true }, { owner: true, addTask: false }]); uses("ContactBody.tsx", "contactTaps({ archived: p.archived, can: p.can, acts: ctl.data!.acts })", 'may.owner ? () => ctl.setSheet("owner") : undefined', "!may.addTask ? null : (");
  await withServer((c) => (/activities/.test(c.path) ? { data: { items: [], nextCursor: null, viewerCan: { create: false } } } : { data: contact360({ optOut: false, trackingOptOut: false }) }), async (calls) => {
    const P = m.api.crmApi.contactPart, a = await P(SC, "c1", "all", null); assert.equal(calls.length, 2); const b = await P(SC, "c1", "self", a); assert.equal(calls.length, 3, "ถามเฉพาะตัวลูกค้า"); assert.deepEqual([b.acts, b.tasks], [{ create: false }, []]); await P(SC, "c1", "all", a); assert.equal(calls.length, 5); await P(SC, "c1", "self", null); assert.equal(calls.length, 7);
  });
  uses("useContact.ts", "crmApi.contactPart(s, cid, part, prev)"); ok("C5b-R1-3 an empty menu says nothing can be edited here, or archived only when it is; contact taps and flags survive a partial reload");
}
// ข้อ 5: ออกจากโหมดคลัง = กลับไปดูของใครเหมือนก่อนเข้า
{
  const O = m.customers.onlyPick, mine = row("1"), theirs = { ...row("2", "z"), archived: true }, rig = (all = [mine]) => customerRig((a) => ({ ...pageOf(a.only ? (a.owner ? [] : [theirs]) : a.owner ? [mine] : all), others: true })), at = (r) => [r.ps.state.meta.whose, !!r.ps.state.meta.only];
  let r = rig(); await r.ps.reload(); await settle(); assert.deepEqual(at(r), ["mine", false]); await r.pick(O(true)); assert.deepEqual(at(r), ["team", true], "ของฉันไม่มีที่เก็บ = เปิดทั้งทีมให้"); await r.pick(O(false)); assert.deepEqual(at(r), ["mine", false], "ไม่เคยเลือกทั้งทีม");
  await r.pick(O(true)); await r.pick({ archived: true }); assert.deepEqual([...at(r), r.ps.state.meta.archived], ["mine", false, true], "ออกไป รวมที่เก็บเข้าคลัง ก็เหมือนกัน");
  r = rig(); await r.ps.reload(); await settle(); await r.pick({ whose: "team" }); await r.pick(O(true)); await r.pick(O(false)); assert.deepEqual(at(r), ["team", false], "เลือกทั้งทีมไว้เอง"); r = rig(); await r.ps.reload(); await settle(); await r.pick(O(true)); await r.pick({ whose: "team" }); await r.pick(O(false)); assert.deepEqual(at(r), ["team", false], "เลือกเองระหว่างดูคลัง = ค่าที่เลือก");
  const N = m.customers.archiveNote; assert.deepEqual([N({ archived: true, only: true }), N({ archived: true, only: false }), N({ archived: false, only: false })], ["seeingArchivedOnly", "seeingWithArchived", null]); uses("../../../app/(app)/crm/n/customers.tsx", "archiveNote(list)", 'testID="crm.customers.archive-note"', "{t(list.mode)}");
  ok("C5b-R1-5 leaving the archived-only list goes back to whose list was open before; the archive filter is spelled out under the bar");
}
// ข้อ 6ก: "สร้างต่อ" หลังไม่รู้ผล — ไม่ได้บริษัทที่สอง
{
  const F = m.companyFlow, NAME = "อันดามัน", vague = { status: 422, error: "validation", th: "ทำรายการไม่สำเร็จ — ลองใหม่อีกครั้ง" }, unknown = { status: 409, error: "idempotency_outcome_unknown" };
  for (const [name, bad, stored] of [["422 กลาง", vague, true], ["ไม่รู้ผล", unknown, true], ["เน็ตหลุด", null, false]]) {
    const firms = [{ companyId: "old", name: "อันดามัน ทัวร์" }], keys = new Map(), sent = []; let lose = 1; const tries = F.companyTries(), who = `co${name}`;
    const press = async (yes, look = true) => { const sure = look ? tries.sure(yes) : yes, body = F.companyBody(NAME, { look, sure }); try { const r = await m.api.keyed({ who, op: "companies.create", body }, (k) => m.api.crmApi.createCompany(SC, body, k)); return [F.companyNext(r, sure), tries.answered()]; } catch (e) { tries.failed(e); return m.api.whyOf(e); } };
    await withServer((c) => { sent.push(c.body.force); if (keys.has(c.key)) return keys.get(c.key); if (c.body.force === false && firms.length) return { data: { companyId: null, created: false, duplicateOf: null, candidates: firms.map((x) => ({ ...x })) } }; const id = `n${firms.length}`; firms.push({ companyId: id, name: NAME }); const good = { data: { companyId: id, created: true, duplicateOf: null, candidates: [] } }; if (lose-- > 0) { keys.set(c.key, stored ? bad : good); if (!stored) throw offline(); return bad; } keys.set(c.key, good); return good; }, async () => {
      assert.equal((await press(false))[0].do, "ask"); assert.equal((await press(true)).unsure, true, name); assert.equal(firms.length, 2, "ลงไปแล้วแต่ไม่รู้ผล");
      const [next, doubted] = await press(true); assert.equal(firms.filter((x) => x.name === NAME).length, 1, `${name}: ไม่ได้บริษัทซ้ำ`);
      if (!stored) { assert.deepEqual([next.do, sent], ["done", [false, true, true]], "ไม่ได้คำตอบ = รหัสเดิม"); return; }
      assert.deepEqual([next.do, doubted, sent.at(-1)], ["ask", true, false], "ดูรายชื่อก่อน"); assert.ok(next.like.some((x) => x.name === NAME), "บริษัทที่เพิ่งเพิ่มอยู่ในรายชื่อ"); assert.equal((await press(true))[0].do, "done", "เห็นแล้วยังยืนยัน = เพิ่มจริง"); assert.equal(sent.at(-1), true);
    });
  }
  assert.equal(F.storedDoubt(Object.assign(err(422, "validation"), { detail: "ชื่อยาวเกินไป" })), false); assert.equal(F.storedDoubt(err(409, "idempotency_in_progress")), false);
  uses("LeadSheets.tsx", "look ? tries.sure(yes) : yes", "tries.failed(e);", "tries.answered()", 'doubted ? "companyAskDoubt" : "companyAskLate"'); ok("C5b-R1-6a adding a company again after an unclear answer looks at the list first");
}
// ข้อ 6ข: ดีลหนึ่งใบขั้นเดียว
{
  const X = m.model, col = (id, ids, next = null) => ({ ...S(id, "OPEN", ids.map((k) => card(k))), next });
  assert.deepEqual(X.addPage(col("a", ["1", "2"], "2"), { cards: [card("2"), card("3")], next: null }).cards.map((x) => x.id), ["1", "2", "3"], "ใบซ้ำในขั้นเดียวกันถูกตัด");
  const both = X.onePlace([col("a", ["1", "9"]), col("b", ["9", "3"])], [col("a", ["1"]), col("b", ["9"])]); assert.deepEqual(both.map((c) => c.cards.map((x) => x.id)), [["1"], ["9", "3"]], "กระดานชนะหน้าต่อ"); const same = [col("a", ["1"])]; assert.equal(X.onePlace(same, same)[0], same[0], "ไม่ซ้ำ = คอลัมน์เดิม ไม่วาดใหม่");
  const make = () => { const o = { a: ["1", "2"], b: ["3"], page: ["8", "9"], gate: null, asked: 0 }; const st = new DealsStore({ board: async () => ({ pipelineId: "p", whose: "mine", canTeam: false, cols: [col("a", o.a, o.a.at(-1)), col("b", o.b)] }), page: async () => { o.asked++; const cards = o.page.map((k) => card(k)); if (o.gate) await o.gate; return { cards, next: null }; }, send: async () => {}, missingOf, newKey: () => "k", nowMs: () => 0, sleep: async () => {}, onData() {}, onNotice() {}, onAsk() {}, onLoadError() {}, onWritten() {}, onShown() {}, hidden: () => false, onLate() {} }); return { o, st, ids: (i) => st.data.cols[i].cards.map((x) => x.id) }; };
  // กำลังโหลดท้ายขั้น ก แล้วดีล 9 ถูกย้ายไป ข และกระดานโหลดใหม่ โดยจุดต่อของ ก เท่าเดิม
  let r = make(), go; await r.st.live.load(); r.o.gate = new Promise((y) => (go = y)); const p = r.st.more("a"); r.o.b = ["9", "3"]; await r.st.live.load(true); go(); await p; await settle(); assert.deepEqual([r.ids(0), r.ids(1)], [["1", "2"], ["9", "3"]], "ผลของชุดเก่าถูกทิ้ง"); assert.equal(r.st.data.cols[0].more, undefined, "ไม่ค้างว่ากำลังโหลด"); r.o.gate = null; r.o.page = ["8"]; await r.st.more("a"); assert.deepEqual([r.ids(0), r.o.asked], [["1", "2", "8"], 2], "ขอใหม่ได้");
  // คนอื่นย้ายดีลหลังกระดานขึ้นจอ: หน้าต่อมีใบที่กระดานบอกว่าอยู่ขั้นอื่น · โหลดซ้ำแบบคงจำนวนใบ ก็ต้องไม่ซ้ำ
  r = make(); r.o.b = ["9"]; await r.st.live.load(); await r.st.more("a"); assert.deepEqual([r.ids(0), r.ids(1)], [["1", "2", "8"], ["9"]]); await r.st.live.load(true); assert.deepEqual([r.ids(0), r.ids(1)], [["1", "2", "8"], ["9"]]);
  assert.deepEqual([[60, 60, 120], [20, 60, 120], [20, 5, 6], [20, 0, 60], [20, 20, 19]].map(([l, a, b]) => X.drawMore(l, a, b, 20)), [80, 20, 20, 20, 20]); uses("StageColumn.tsx", "drawMore(n, was, total, PAGE_SIZE)");
  ok("C5b-R1-6b a page asked for before the board reloaded is dropped; one deal is never in two stages");
}
// ข้อ 6ค: 422 ข้อความกลางของ ลากย้าย · ติ๊ก · โน้ต · งานวันนี้
{
  const vague = Object.assign(err(422, "validation"), { detail: "ทำรายการไม่สำเร็จ — ลองใหม่อีกครั้ง" }), th = tr("th"), unsure = th("unsure"), bar = (r) => m.useBar.moveBar(r.notes.at(-1), th, () => {}).text;
  let r = await dealRig({ move() { throw vague; } }); r.st.move("b"); await settle(); assert.equal(bar(r), unsure, "ลากย้าย"); assert.equal(r.st.data.deal.stageId, "a", "กลับไปขั้นจริงจากการโหลดซ้ำ");
  r = await dealRig({ complete() { throw vague; } }); r.st.tick("t1"); r.st.commitTick(); await settle(); assert.equal(bar(r), unsure, "ติ๊ก");
  const n = await dealRig(); n.st.deps.note = async () => { throw vague; }; await assert.rejects(n.st.note("x", "k")); assert.equal(bar(n), unsure, "โน้ต");
  const say = (e, wrote) => m.useBar.moveBar({ kind: "failed", error: e, ...(wrote ? { wrote } : {}) }, th, () => {}).text, api = (s, c, d) => new m.api.CrmApiError(s, c, d);
  assert.equal(say(api(500, "internal"), true), unsure); assert.equal(say(api(500, "internal")), th("failed"), "โหลดข้อมูลล้ม ≠ ไม่รู้ว่าบันทึกไหม"); assert.equal(say(api(422, "validation", "ช่องนี้ว่างไม่ได้"), true), "ช่องนี้ว่างไม่ได้"); assert.equal(say(offline(), true), th("offline")); assert.equal(say(api(409, "idempotency_outcome_unknown"), true), th("notSure"));
  const late = m.useBar.lateMoveText({ title: "D", to: "b", others: 0, error: vague }, th); assert.match(late, /^ยังไม่รู้ว่าดีล “D” ย้ายไป b แล้วหรือไม่/); assert.ok(!/ยังไม่ได้ย้าย|เชื่อมต่อไม่ได้/.test(late)); assert.match(m.useBar.lateMoveText({ title: "D", to: "b", others: 0, error: offline() }, th), /^เชื่อมต่อไม่ได้/);
  const t0 = todayRig({ overdue: [tk("o")], today: [], moreOverdue: false, moreToday: false, leads: [] }); await t0.st.live.load(); t0.log.fail = true; t0.st.tick("o"); t0.st.commitTick(); await settle(); assert.equal(t0.notes.at(-1).wrote, true); uses("useToday.ts", "failText(n.error, n.wrote)");
  ok("C5b-R1-6c an unclear answer to a move, a tick or a note is called unclear, not failed");
}
const em = (x) => [...x].reduce((s, k) => s + (/[,.]/.test(k) ? 0.3 : 0.63), 0);
// ต7 + ข้อ 7: บรรทัดเดียวเรื่องเดียว · ยอดที่มีเศษสตางค์
{
  const L = m.approvals.linesNotes; assert.deepEqual([L("waitApproval", "รอ"), L("waitApproval", null), L("closedLines", "ไม่ผ่าน"), L(null, "ไม่ผ่าน"), L(null, null)], [{ why: null, ask: "รอ" }, { why: "waitApproval", ask: null }, { why: "closedLines", ask: "ไม่ผ่าน" }, { why: null, ask: "ไม่ผ่าน" }, { why: null, ask: null }]); uses("LinesBody.tsx", "linesNotes(off,");
  const K = (x) => m.format.kpiFit([x], 320).size, wide = (x) => em(x) * K(x); assert.equal(K("2"), 26); assert.ok(K("฿156,000") >= 24); for (const x of ["฿156,000.50", "฿1,234,567.89", "฿99,999,999.99"]) assert.ok(wide(x) <= 122 && K(x) >= 13, `${x} ${K(x)}`); uses("CompanyBody.tsx", "{kpi(open.big)}", "{kpi(paid)}");
  ok("C5b-R1-7 one line per story on the items screen; company totals with satang fit the box");
}
// ═════════════════════════ C5b-R2 ═════════════════════════
// ร1: โอนให้คนที่เป็นผู้ดูแลอยู่แล้ว (ดีลอยู่คนละทีม) แล้วคำตอบไม่บอกผล — ห้ามขึ้น "บันทึกแล้ว" จากชื่อเดิม
{
  const A = (o) => ({ requestId: "r1", kind: "REASSIGN", status: "APPROVED", byUserId: "u1", byName: "แอน", toOwnerUserId: "u2", ownerName: "บี", ...o }), L = (...l) => m.approvals.approvalsOf(l).approvals, D = (o) => m.dealCmd.ownerDone({ tried: { to: "u2", was: "u1", approved: false }, unsure: true, busy: false, now: "u2", open: true, approvals: L(), people: null, ...o }), same = { to: "u2", was: "u2", approved: true };
  assert.equal(D({}), true, "เปลี่ยนจากคนอื่นเป็นผู้รับ = โอนแล้ว"); assert.equal(D({ approvals: undefined }), true, "เซิร์ฟเวอร์รุ่นก่อน = เหมือนเดิม"); assert.equal(D({ tried: { to: "u2", was: null, approved: false } }), true);
  assert.deepEqual([D({ now: "u1" }), D({ unsure: false }), D({ busy: true }), D({ tried: null })], [false, false, false, false]);
  assert.equal(D({ tried: same, approvals: L(A()) }), false, "ผู้ดูแลเป็นบีอยู่แล้ว แถวที่อนุมัติยังอยู่ = ยังไม่รู้"); assert.equal(D({ tried: same, approvals: L(A({ status: "PENDING" }), A({ toOwnerUserId: "u5" })), people: ["u1", "u2"] }), true, "แถวถึงคนนี้หายแล้ว และยังเป็นคนของร้าน = โอนครบ");
  assert.deepEqual([{ approvals: undefined }, { tried: { ...same, approved: false } }, { open: false }, { now: "u9" }].map((o) => D({ tried: same, people: ["u2"], ...o })), [false, false, false, false], "ไม่มีหลักฐาน = ไม่บอกว่าบันทึกแล้ว");
  // จอเรียกตัวเดียวกัน · จำสภาพก่อนกด · ส่งธงอนุมัติของแถวที่แตะต่อ (ไม่ส่ง = แตะคนเดิมแล้วแผ่นปิดเฉย ๆ)
  uses("DealSheets.tsx", "const seen = { tried, unsure: s.unsure, busy: s.busy, now: d.ownerId,", 'open: kindOf(d) === "OPEN", approvals: d.approvals };', "useAlready(ownerDone({ ...seen, people: ask ? people : null }), ctl, t(\"saved\"));", "setTried({ to: id, was: d.ownerId, approved });", "onPress={() => pick(x.id, x.approved)}", "ownerTap({ now: d.ownerId, to: id, unsure: s.unsure, approved })"); assert.ok(!/useAlready\(s\.unsure/.test(src("DealSheets.tsx")));
  ok("C5b-R2-1 an unclear handover to the person who already owns the deal is not called saved until the approved request is gone");
}
// ร2: ขอไว้ก่อนวันนี้ (วันไทย) อนุมัติแล้ว = ผู้ขอลองโอนเองได้ · ไม่วน
{
  const P = m.approvals, NOW = Date.parse("2026-12-27T02:00:00Z"), OLD = "2026-12-26T10:00:00Z", A = (o) => ({ requestId: "r1", kind: "REASSIGN", status: "APPROVED", requestedAt: OLD, byUserId: "u1", byName: "แอน", toOwnerUserId: "u2", ownerName: "บี", ...o }), D = (...l) => dealWith({ approvals: l, viewerCan: { reassign: true } });
  const V = P.viewerOf("u1", "STAFF"), row = (now, ...l) => P.approvalRows(D(...l), tr("th"), V, now).map((x) => [x.text, x.sub, x.go]), pick = (now, ...l) => P.ownerRows([{ id: "u7" }, { id: "u2" }], D(...l).approvals, V, true, now).map((x) => [x.id, x.note, x.off, x.approved]), OPEN = [["u2", "hoApproved", false, true], ["u7", null, false, false]], SHUT = [["u7", null, false, false], ["u2", "hoTellBoss", true, false]], GO = [["อนุมัติให้โอนถึง บี แล้ว แต่ดีลยังไม่ย้าย", null, "โอนให้ บี"]], NO = [["อนุมัติแล้ว · แจ้งผู้จัดการให้โอนให้ บี", "คุณโอนเองไม่ได้ ดีลยังอยู่กับผู้ดูแลเดิม", null]];
  assert.deepEqual(row(NOW, A()), GO, "ขอเมื่อวาน อนุมัติวันนี้"); assert.deepEqual(pick(NOW, A()), OPEN);
  // ขอบวันไทย = 17:00 UTC (ไม่ใช่วัน UTC และไม่ใช่เขตเวลาเครื่อง)
  assert.deepEqual(row(NOW, A({ requestedAt: "2026-12-26T16:59:59Z" })), GO, "23:59 ของเมื่อวาน"); assert.deepEqual(row(NOW, A({ requestedAt: "2026-12-26T17:00:00Z" })), NO, "00:00 ของวันนี้"); assert.deepEqual(row(Date.parse("2026-12-26T16:59:00Z"), A()), NO, "ยังไม่ข้ามเที่ยงคืน"); assert.deepEqual(row(Date.parse("2026-12-26T17:00:00Z"), A()), GO, "ข้ามเที่ยงคืนพอดี");
  // ไม่มา/อ่านไม่ออก/เวลาอนาคต = ปิดไว้เหมือนเดิม
  for (const at of [undefined, null, "", "เมื่อวาน", "2026-13-99", "2026-12-29T00:00:00Z"]) { assert.deepEqual(row(NOW, A({ requestedAt: at })), NO, String(at)); assert.deepEqual(pick(NOW, A({ requestedAt: at })), SHUT, String(at)); }
  assert.deepEqual(row(NOW, A({ requestId: "r2", requestedAt: "2026-12-27T01:00:00Z" }), A())[0], NO[0], "มีใบที่ขอวันนี้ด้วย = วันนี้ยังครบเพดาน");
  // ไม่วน: ลองแล้วยังเกิน → บอกว่าโอนเองไม่ได้ → ใบรอชนะ → อนุมัติวันนี้ก็ยังปิด
  const saw = D(A()).approvals; assert.equal(P.askedText({ replayed: false, approvals: saw, toId: "u2", viewer: V, now: NOW }), "handNotYou");
  const wait = A({ requestId: "r9", status: "PENDING", requestedAt: "2026-12-27T02:00:00Z" }); assert.deepEqual(row(NOW, wait, A()), [["แอน ขอโอนให้ บี · รออนุมัติ", null, null]]); assert.deepEqual(pick(NOW, wait, A())[1], ["u2", "hoWaiting", true, false]); assert.deepEqual(pick(NOW, { ...wait, requestedAt: OLD }, A())[1], ["u2", "hoWaiting", true, false], "ใบรอข้ามวันก็ยังชนะ"); assert.deepEqual(pick(NOW, { ...wait, status: "APPROVED" }, A()), SHUT);
  assert.equal(P.approvalRows(dealWith({ approvals: [A()], viewerCan: { reassign: false } }), tr("th"), V, NOW)[0].go, null, "ธงโอน false = ไม่มีปุ่ม");
  ok("C5b-R2-2 a request from an earlier Thai day opens the handover for the person who asked; today's, undated or waiting ones stay closed");
}
// ร3 · คำของเมนูว่าง + ข้อสังเกต 2: คำขอโอนที่ทั้งสองฝั่งไม่มีชื่อ
{
  assert.equal(tr("th")(CAN.menuNone(0)), "ไม่มีรายการที่คุณแก้ได้จากเมนูนี้ ถ้าต้องแก้ไข ให้ผู้จัดการเปิดสิทธิ์"); assert.match(tr("en")(CAN.menuNone(0)), /nothing you can edit from this menu.*manager/i); assert.equal(CAN.menuNone(0, true), "restoreAsk"); assert.ok(!/อย่างเดียว|only view/.test(["th", "en"].map((l) => tr(l)(CAN.menuNone(0))).join()));
  const at = Date.parse("2026-12-27T02:00:00Z"), R = (status, byName, ownerName, o = {}, v, lang = "th") => m.approvals.approvalRows(dealWith({ approvals: [{ requestId: "r", kind: "REASSIGN", status, requestedAt: "2026-12-27T01:00:00Z", byUserId: "u1", byName, toOwnerUserId: "u2", ownerName, ...o }] }), tr(lang), v, at)[0], no = ["ผู้ใช้", null];
  for (const by of no) for (const to of no) { assert.deepEqual(["PENDING", "APPROVED", "REJECTED"].map((s) => R(s, by, to).text), ["คำขอโอนดีล · รออนุมัติ", "คำขอโอนดีล · อนุมัติแล้ว", "คำขอโอนดีลไม่ผ่าน"], `${by} ${to}`); for (const s of ["PENDING", "APPROVED", "REJECTED"]) assert.ok(!/ผู้ใช้|left the shop|undefined/.test(Object.values(R(s, by, to, {}, undefined, "en")).join()), s); }
  assert.deepEqual([R("APPROVED", "ผู้ใช้", "ผู้ใช้").go, R("APPROVED", "ผู้ใช้", "ผู้ใช้").sheet, R("APPROVED", null, null).go], ["เปลี่ยนผู้ดูแล", "owner", null], "ปุ่มไม่ระบุคน · ผู้รับออกจากร้าน = ไม่มีปุ่ม"); const mine = R("APPROVED", "ผู้ใช้", "ผู้ใช้", {}, m.approvals.viewerOf("u1", "STAFF")); assert.deepEqual([mine.text, mine.sub, mine.go], ["คำขอโอนดีล · อนุมัติแล้ว", tr("th")("handNotYou"), null]);
  assert.equal(R("PENDING", "แอน", "ผู้ใช้").text, "แอน ขอโอนให้ ผู้ใช้ · รออนุมัติ", "รู้ชื่อฝั่งเดียว = เหมือนเดิม"); assert.match(R("PENDING", null, null, { toOwnerUserId: null }).text, /ขอเอาผู้ดูแลออก/);
  ok("C5b-R2-3 an empty menu says there is nothing to edit here; a handover with no names on either side does not name anyone");
}
// ร4 + ช่องที่หลุดของ `companyTries`: ไม่พูดว่า "ยังไม่ได้เพิ่ม" เมื่อไม่รู้ผล · ข้อสงสัยไม่หายเพราะครั้งถัดมาเน็ตหลุด
{
  const vague = { status: 422, code: "validation", detail: "ทำรายการไม่สำเร็จ — ลองใหม่อีกครั้ง" }, api = (x) => new m.api.CrmApiError(x.status, x.code, x.detail), T = m.companyFlow.companyTries; let t = T();
  assert.equal(t.askSub(), "companyAskSub"); assert.equal(t.answered(), false); assert.equal(t.askSub(), "companyAskSub", "ถามครั้งแรก = ยังไม่ได้เพิ่มจริง"); t.failed(api(vague)); assert.equal(t.askSub(), null, "ไม่รู้ผลขณะหน้าถามยังเปิด"); assert.equal(t.sure(true), false);
  t.failed(offline()); assert.equal(t.sure(true), false, "🔴 เน็ตหลุดทีหลังไม่ล้างข้อสงสัย"); assert.equal(t.answered(), true); assert.equal(t.askSub(), null, "รายชื่อหลังข้อสงสัย = เหลือคำเตือนบรรทัดเดียว"); assert.equal(t.sure(true), true); assert.equal(t.answered(), false); assert.equal(t.askSub(), "companyAskSub");
  t = T(); t.failed(offline()); assert.deepEqual([t.askSub(), t.sure(true)], [null, true], "เน็ตหลุดอย่างเดียว = ส่งรหัสเดิมได้ แต่ยังไม่รู้ผล"); t = T(); t.failed(api({ status: 403, code: "scope_missing" })); assert.equal(t.askSub(), "companyAskSub", "ปฏิเสธชัด = ยังไม่ได้เพิ่ม");
  uses("LeadSheets.tsx", "<CompanyAsk sub={tries.askSub()}", "sub={sub ? t(sub) : undefined}"); assert.ok(!src("LeadSheets.tsx").includes('t("companyAskSub")'));
  ok("C5b-R2-4 the similar-company list never says nothing was added when an earlier try is unclear, and that doubt survives a lost connection");
}
// ร5: ตัวเลขใหญ่ของจอบริษัท — คิดจากความกว้างจริง สองกล่องขนาดเดียวกัน ไม่ถูกตัด
{
  const { kpiFit: K, KPI_GAP: G0, KPI_PAD: P0 } = m.format, A = "฿1,234,567.89", box = (row, stack) => (stack ? row : (row - G0) / 2) - P0 * 2;
  assert.deepEqual([280, 320, 350].map((w) => [K([A, A], w).size, K([A, A], w).stack]), [[14, false], [16, false], [19, false]], "จอ 320 · 360 · 390"); assert.deepEqual(K(["฿156,000", "฿1,250,000"], 680), { size: 26, stack: false }, "แท็บเล็ตไม่เล็ก"); assert.equal(K([A, A], 680).size, 26); assert.equal(K(["2", A], 280).size, K([A, "2"], 280).size, "ขนาดเดียว = ของตัวที่ยาวกว่า");
  for (const row of [240, 280, 320, 350, 372, 520, 680]) for (const scale of [1, 1.3, 2]) for (const x of ["฿0", A, "฿99,999,999.99", "฿1,234,567,890.12", "-฿999,999,999.99"]) { const k = K(["3", x], row, scale), seen = k.size * scale; assert.ok(em(x) * seen <= box(row, k.stack) + 1e-6, `พอกล่อง ${x} ${row} ${scale}`); assert.ok(seen >= 12, `อ่านได้ ${x} ${row} ${scale} ${seen}`); assert.ok(k.size <= 26); }
  assert.equal(K(["฿1,234,567,890.12", "3"], 280).stack, true, "ข้างกันแล้วเล็กเกิน = กล่องละแถว");
  uses("CompanyBody.tsx", "kpiFit([open.big, paid], row ?? Math.min(win.width, 360) - PAGE_PAD * 2, win.fontScale)", "setRow(e.nativeEvent.layout.width)", "fontSize: fit.size", "fit.stack && styles.stack", "gap: KPI_GAP", "paddingHorizontal: KPI_PAD");
  ok("C5b-R2-5 company totals use the real width, share one size and are never cut");
}
// ร6: โหลดกระดานล้ม ≠ คำสั่งเขียนที่ไม่รู้ผล
{
  const s = srv(), r = rig(s); await r.st.live.load(); r.st.deps.board = async () => { throw new m.api.CrmApiError(500, "internal"); }; await r.st.live.load(); await settle();
  const n = r.notes.at(-1), th = tr("th"); assert.equal(n.kind, "failed"); assert.ok(!("wrote" in n), "ไม่มีธง wrote"); assert.equal(m.useBar.moveBar(n, th, () => {}).text, th("failed")); assert.notEqual(th("failed"), th("unsure"));
  ok("C5b-R2-6 a board that fails to load is not reported as an unclear save");
}
// ═════════════════════════ C6 (จอ) ═════════════════════════
// รีวิว 3 ต1: วันนี้ขอไปแล้ว ไม่ว่าผลหรือผู้รับ = ปุ่มจากใบเมื่อวานไม่กลับมา · ไม่มีสองบรรทัดขัดกัน
{
  const P = m.approvals, NOW = Date.parse("2026-12-27T02:00:00Z"), TODAY = "2026-12-27T01:00:00Z", OLD = "2026-12-26T10:00:00Z", TMR = NOW + 86_400_000;
  const A = (o) => ({ requestId: "r1", kind: "REASSIGN", status: "APPROVED", requestedAt: OLD, byUserId: "u1", byName: "แอน", toOwnerUserId: "u2", ownerName: "บี", ...o }), D = (...l) => dealWith({ approvals: l, viewerCan: { reassign: true } }), ME = P.viewerOf("u1", "STAFF"), BOSS = P.viewerOf("u9", "MANAGER");
  const row = (v, now, ...l) => P.approvalRows(D(...l), tr("th"), v, now).map((x) => [x.text, x.go]), pick = (v, now, ...l) => P.ownerRows([{ id: "u2" }, { id: "u7" }], D(...l).approvals, v, true, now).map((x) => [x.id, x.note, x.off, x.approved]);
  const today = (status, o) => A({ requestId: "r2", status, requestedAt: TODAY, ...o }), toC = { toOwnerUserId: "u5", ownerName: "ซี" }, GO = ["อนุมัติให้โอนถึง บี แล้ว แต่ดีลยังไม่ย้าย", "โอนให้ บี"], TELL = ["อนุมัติแล้ว · แจ้งผู้จัดการให้โอนให้ บี", null], NO = ["คำขอโอนให้ บี ของ แอน ไม่ผ่าน", null];
  assert.deepEqual(row(ME, NOW, A()), [GO], "ตัวควบคุม: วันนี้ยังไม่ได้ขอ");
  // ถึงคนเดียวกัน
  assert.deepEqual(row(ME, NOW, today("REJECTED"), A()), [NO], "ไม่ผ่านวันนี้ = บรรทัดเดียว ไม่มีปุ่ม"); assert.deepEqual(pick(ME, NOW, today("REJECTED"), A())[0], ["u2", "hoDeclined", true, false]);
  assert.deepEqual(row(ME, NOW, today("PENDING"), A()), [["แอน ขอโอนให้ บี · รออนุมัติ", null]]); assert.deepEqual(row(ME, NOW, today("CANCELLED"), A()), [TELL], "ถอน (ถ้าเซิร์ฟเวอร์ส่งแถวมา)"); assert.deepEqual(row(ME, NOW, today("APPROVED"), A()), [TELL, TELL]);
  // ถึงคนอื่น
  for (const st of ["PENDING", "APPROVED", "REJECTED", "CANCELLED"]) { assert.deepEqual(row(ME, NOW, today(st, toC), A()).at(-1), TELL, `ขอถึงซีวันนี้: ${st}`); assert.deepEqual(pick(ME, NOW, today(st, toC), A()), [["u2", "hoTellBoss", true, false], ["u7", null, false, false]], st); }
  assert.deepEqual(row(ME, NOW, today("REJECTED", toC), A({ byUserId: "u3", byName: "วี" })).at(-1), TELL, "ใบที่คนอื่นขอไว้ เราก็ครบเพดานเหมือนกัน");
  // คำขอวันนี้ของคนอื่น · เจ้าของร้าน · ส่วนลด = ไม่เกี่ยว
  assert.deepEqual(row(ME, NOW, today("REJECTED", { byUserId: "u3", byName: "วี" }), A()).at(-1), GO); assert.deepEqual(row(P.viewerOf("u1", "OWNER"), NOW, today("REJECTED", toC), A()).at(-1), GO); assert.deepEqual(row(ME, NOW, today("REJECTED", { kind: "DISCOUNT", toOwnerUserId: null }), A()).at(-1), GO);
  // วันรุ่งขึ้น: ขอถึงซีไม่ปิดแล้ว · ผลล่าสุดถึงบีไม่ผ่าน = ไม่มีปุ่มจากใบเก่า แต่เลือกชื่อเองได้
  assert.deepEqual(row(ME, TMR, today("REJECTED", toC), A()).at(-1), GO); assert.deepEqual(row(ME, TMR, today("REJECTED"), A()), [NO]); assert.deepEqual(pick(ME, TMR, today("REJECTED"), A())[0], ["u2", null, false, false]);
  assert.deepEqual(pick(ME, NOW, today("PENDING", toC), A({ requestId: "r3", status: "REJECTED" }), A({ requestedAt: "2026-12-25T10:00:00Z" }))[0], ["u2", null, false, false], "ใบถึงบีไม่ผ่านตั้งแต่เมื่อวาน = ไม่พูดว่าให้รอพรุ่งนี้");
  // คนอื่นที่เปิดดู (ผู้จัดการ · เจ้าของร้าน · เพื่อนร่วมทีม · เจ้าของร้านที่ขอเอง): ใบอนุมัติ + ปุ่มอยู่บน · ใบไม่ผ่านเป็นประวัติข้างล่าง
  const PAST = tr("th")("ap_no_past"), full = (v, ...l) => P.approvalRows(D(...l), tr("th"), v, NOW).map((x) => [x.text, x.sub, x.go, x.sheet, x.todo]), GO5 = [GO[0], null, GO[1], "owner", true], NO5 = [NO[0], PAST, null, null, false];
  for (const v of [BOSS, P.viewerOf("u8", "OWNER"), P.viewerOf("u7", "STAFF"), P.viewerOf("u1", "OWNER"), P.viewerOf(null, "MANAGER")]) { assert.deepEqual(full(v, today("REJECTED"), A()), [GO5, NO5]); assert.deepEqual(pick(v, NOW, today("REJECTED"), A())[0], ["u2", "hoApproved", false, true]); }
  assert.deepEqual(full(P.viewerOf("u1", "MANAGER"), today("REJECTED"), A()), [[NO[0], null, null, null, false]], "ผู้จัดการที่เป็นผู้ขอเอง = กติกาผู้ขอ");
  const other = A({ requestId: "r7", status: "PENDING", byUserId: "u3", byName: "วี" }), rowsOf = (...l) => P.approvalRows(D(...l), tr("th"), BOSS, NOW).map((x) => x.id); assert.deepEqual(rowsOf(today("REJECTED"), other, A()), ["r7", "r1", "r2"], "แถวอื่นคงลำดับ"); assert.deepEqual(rowsOf(today("REJECTED"), A(), A({ requestId: "r0" })), ["r1", "r2", "r0"], "ไม่ซ้ำแถว"); assert.deepEqual(rowsOf(today("REJECTED", toC), A()), ["r2", "r1"], "คนละผู้รับ = ไม่จับคู่");
  assert.equal(P.approvalRows(D(today("REJECTED", toC), A()), tr("th"), BOSS, NOW)[0].sub, null); assert.match(PAST, /ก่อนยังใช้ได้/); assert.match(tr("en")("ap_no_past"), /earlier approval still stands/);
  assert.deepEqual(row(BOSS, NOW, today("APPROVED"), A({ status: "REJECTED" }))[0], GO);
  assert.deepEqual(row(BOSS, NOW, today("REJECTED", { byUserId: null }), A({ byUserId: null })).length, 2, "ไม่รู้ว่าใครขอ = ไม่เทียบ"); assert.deepEqual(pick(ME, NOW, today("REJECTED"))[0], ["u2", null, false, false], "ไม่เคยมีใบอนุมัติ = ขอใหม่ได้ (เดิม)");
  assert.match(tr("th")("hoDeclined"), /ไม่ผ่าน.*พรุ่งนี้/); assert.match(tr("en")("hoDeclined"), /declined.*tomorrow/);
  ok("C6-1 one handover request per Thai day closes the button from yesterday's approval; a declined repeat replaces the older approved line for the person who asked, everyone else keeps the approval and its button");
}
// รีวิว 3 ต3: ผู้รับถูกเอาออกจากร้าน แถวอนุมัติก็หาย — ห้ามขึ้น "บันทึกแล้ว"
{
  const { ownerDone, ownerAsk } = m.dealCmd, same = { to: "u2", was: "u2", approved: true }, base = { tried: same, unsure: true, busy: false, now: "u2", open: true, approvals: [] }, row = { kind: "REASSIGN", status: "APPROVED", toId: "u2" };
  assert.deepEqual([null, [], ["u1"], ["u1", "u2"]].map((people) => ownerDone({ ...base, people })), [false, false, false, true], "ยังไม่ถาม/ถามไม่ได้ · หายจากรายชื่อ · ยังอยู่");
  assert.equal(ownerAsk(base), true); assert.deepEqual([{ approvals: [row] }, { approvals: undefined }, { unsure: false }, { busy: true }, { open: false }, { tried: null }, { tried: { ...same, was: "u1" } }, { tried: { ...same, was: null } }].map((o) => ownerAsk({ ...base, ...o })), Array(8).fill(false), "ถามรายชื่อเฉพาะเมื่อเหลือข้อนี้ข้อเดียว");
  assert.equal(ownerDone({ ...base, tried: { ...same, was: "u1" }, people: null }), true, "ผู้ดูแลเปลี่ยนเป็นผู้รับจริง = ไม่ต้องดูรายชื่อ");
  uses("DealSheets.tsx", "const ask = ownerAsk(seen), scope = ctl.scope;", "crmApi.owners(scope).then(", "}, [ask, scope]);"); assert.ok(!/people: o\.list/.test(src("DealSheets.tsx")), "รายชื่อที่โหลดตอนเปิดแผ่นเก่าเกินไป");
  assert.match(src("DealSheets.tsx"), /crmApi\.owners\(scope\)\.then\(\s*\(l\) => on && setPeople\(l\.map\(\(x\) => x\.id\)\),\s*\(\) => undefined,\s*\);\s*return \(\) => \{\s*on = false;\s*setPeople\(null\);/, "ถามไม่ได้ = ไม่ใส่ชื่อเอง · เลิกถาม = ลืมรายชื่อ"); assert.equal(src("DealSheets.tsx").match(/setPeople\(/g).length, 2);
  ok("C6-2 an unclear handover is not called saved when the new owner is no longer in the shop, or when that could not be checked");
}
// รีวิว 2 ร7: โน้ตที่เซิร์ฟเวอร์ตอบแต่ไม่บอกผล — ดูแถบเวลาก่อนส่งซ้ำ
{
  const N = m.drafts, T0 = Date.parse("2026-12-27T02:00:00Z"), MIN = 60_000, vague = () => new m.api.CrmApiError(422, "validation", "ทำรายการไม่สำเร็จ — ลองใหม่อีกครั้ง"), note = (body, ms, o = {}) => ({ type: "NOTE", body, createdAt: new Date(ms).toISOString(), ...o });
  let who = 0; const rig = (text) => { const d = N.draftOf("o", `n${++who}`), log = []; let k = 0; const w = { now: T0, fail: null, list: [] }; N.typeNote(d, text); return { d, log, w, press: async () => { const sent = N.takeNote(d, () => `k${++k}`); return N.sendDraft(d, sent, { mine: async () => { log.push("read"); if (w.list instanceof Error) throw w.list; return w.list; }, send: async () => { log.push(sent.key); if (w.fail) throw w.fail(); }, now: () => w.now }); } }; };
  // ไม่รู้ผลแต่บันทึกไปแล้ว → กดอีกหลังผ่านไปนาน = ไม่ส่งซ้ำ ช่องว่าง
  let r = rig(" คุยแล้ว\nนัดศุกร์ "); r.w.fail = vague; assert.equal(await r.press(), "back"); assert.equal(r.d.text, "คุยแล้ว\nนัดศุกร์"); assert.deepEqual(r.log, ["k1"], "ครั้งแรกไม่ถามก่อน"); r.w.fail = null; r.w.now = T0 + 14 * MIN; r.w.list = [note("อื่น", T0), note("คุยแล้ว\r\nนัดศุกร์", T0 + 300)];
  assert.equal(await r.press(), "already"); assert.deepEqual(r.log, ["k1", "read"]); assert.equal(r.d.text, ""); N.typeNote(r.d, "คุยแล้ว\nนัดศุกร์"); assert.equal(await r.press(), "sent", "พิมพ์ใหม่เองทีหลัง = ตั้งใจจดอีกใบ"); assert.deepEqual(r.log, ["k1", "read", "k3"]);
  // เทียบไม่ได้ = ส่งตามเดิม
  for (const [why, list] of [["ถามไม่ได้", new Error("offline")], ["ไม่มี", []], ["ข้อความเดียวกันของเมื่อวาน", [note("ก", T0 - 86_400_000)]], ["ก่อนลอง 5 นาที", [note("ก", T0 - 5 * MIN)]], ["จดทีหลังจากที่อื่น", [note("ก", T0 + 10 * MIN)]], ["ข้อความต่าง", [note("ก ข", T0)]], ["ไม่ใช่โน้ต", [note("ก", T0, { type: "CALL" })]], ["เวลาอ่านไม่ออก", [{ type: "NOTE", body: "ก", createdAt: "?" }]]]) { r = rig("ก"); r.w.fail = vague; await r.press(); r.w.fail = null; r.w.now = T0 + 14 * MIN; r.w.list = list; assert.equal(await r.press(), "sent", why); assert.deepEqual(r.log, ["k1", "read", "k2"], why); }
  // เน็ตหลุด = รหัสเดิม เซิร์ฟเวอร์กันซ้ำเอง ไม่ต้องถาม · ปฏิเสธชัดเจน = ไม่ถาม
  r = rig("ก"); r.w.fail = offline; await r.press(); r.w.fail = null; assert.equal(await r.press(), "sent"); assert.deepEqual(r.log, ["k1", "k1"]); r = rig("ก"); r.w.fail = () => err(403, "scope_missing"); await r.press(); r.w.fail = null; await r.press(); assert.deepEqual(r.log, ["k1", "k2"]);
  // 5xx ที่ระบบตอบเอง และ "เริ่มไปแล้วแต่ไม่รู้ผล" = ถามก่อน · ลองหลายครั้ง = ดูช่วงของทุกครั้ง
  for (const e of [err(500, "internal"), err(409, "idempotency_outcome_unknown")]) { r = rig("ก"); r.w.fail = () => e; await r.press(); r.w.now = T0 + 12 * MIN; await r.press(); r.w.fail = null; r.w.now = T0 + 24 * MIN; r.w.list = [note("ก", T0 + 1000)]; assert.equal(await r.press(), "already"); assert.deepEqual(r.log, ["k1", "read", "k2", "read"]); }
  // ── C6 R1 ก1: โน้ตที่ตั้งใจจดใหม่ต้องถูกส่งเสมอ แม้ข้อความเดิม ──
  const TEXT = "โทรไม่ติด", unclear = async (fail) => { const x = rig(TEXT); x.w.fail = fail; await x.press(); x.w.fail = null; x.w.now = T0 + 5 * MIN; x.w.list = [note(TEXT, T0)]; return x; };
  for (const [why, fail] of [["ตอบแต่ไม่บอกผล", vague], ["เน็ตหลุด (รหัสเดิม = คำตอบเก่าโดยไม่บันทึก)", offline]]) {
    r = await unclear(fail); N.typeNote(r.d, ""); N.typeNote(r.d, TEXT); assert.equal(await r.press(), "sent", why); assert.deepEqual(r.log, ["k1", "k2"], `ลบแล้วพิมพ์ใหม่: ${why}`);
    r = await unclear(fail); N.typeNote(r.d, `${TEXT} `); assert.equal(await r.press(), "sent"); assert.deepEqual(r.log, ["k1", "k2"], `แตะช่องแม้แค่เว้นวรรค: ${why}`);
  }
  r = await unclear(vague); N.typeNote(r.d, TEXT); assert.equal(await r.press(), "already", "ช่องรายงานข้อความเดิมเป๊ะ = ไม่ได้แก้");
  r = await unclear(vague); r.w.now = T0 + 15 * MIN; assert.equal(await r.press(), "already", "ครบ 15 นาทีพอดี"); r = await unclear(vague); r.w.now = T0 + 15 * MIN + 1; assert.equal(await r.press(), "sent", "หมดอายุ"); assert.deepEqual(r.log, ["k1", "k2"]);
  // ส่งสำเร็จแล้ว = ลืมใบเก่า (แม้ช่องได้ข้อความเดิมกลับมาโดยไม่ผ่านการพิมพ์)
  r = await unclear(vague); r.w.list = []; assert.equal(await r.press(), "sent"); assert.equal(r.d.tried.size, 0); r.w.list = [note(TEXT, T0)]; r.d.text = TEXT; assert.equal(await r.press(), "sent"); assert.deepEqual(r.log, ["k1", "read", "k2", "k3"]);
  // พิมพ์ใบใหม่ระหว่างใบเก่ากำลังส่ง แล้วใบเก่าไม่รู้ผล = ต่อกัน ข้อความไม่ตรงใบเก่า จึงส่งตามเดิม
  { const d = N.draftOf("o", "mid"), log = []; N.typeNote(d, "ก"); const x = N.takeNote(d, () => "k1"); assert.equal(await N.sendDraft(d, x, { mine: async () => [], send: async () => { N.typeNote(d, "ข"); throw vague(); }, now: () => T0 }), "back"); assert.equal(d.text, "ก\nข"); assert.equal(await N.sendDraft(d, N.takeNote(d, () => "k2"), { mine: async () => (log.push("read"), [note("ก", T0)]), send: async () => { log.push("send"); }, now: () => T0 }), "sent"); assert.deepEqual(log, ["send"]); }
  // ── ต2: เน็ตหลุดแต่บันทึกแล้ว → 7 นาทีต่อมารหัสเดิมได้ "ไม่รู้ผล" → กดอีก = เจอใบของครั้งแรก · ใบที่จดคั่นระหว่างสองครั้งไม่นับ ──
  for (const [at, want] of [[T0 + 1000, "already"], [T0 + 3.5 * MIN, "sent"]]) { r = rig("ก"); r.w.fail = offline; await r.press(); r.w.fail = () => err(409, "idempotency_outcome_unknown"); r.w.now = T0 + 7 * MIN; await r.press(); r.w.fail = null; r.w.now = T0 + 8 * MIN; r.w.list = [note("ก", at)]; assert.equal(await r.press(), want); assert.deepEqual(r.log.slice(0, 3), ["k1", "k1", "read"]); }
  r = rig("ก"); r.w.fail = vague; await r.press(); r.w.fail = offline; await r.press(); r.w.fail = null; r.w.list = [note("ก", T0)]; assert.equal(await r.press(), "already", "ไม่บอกผล แล้วครั้งถัดมาเน็ตหลุด = ยังต้องดูแถบเวลา"); assert.deepEqual(r.log, ["k1", "read", "k2", "read"]);
  uses("useDeal.ts", "setNote: (x: string) => typeNote(draft, x),"); assert.ok(!/draft\.text = /.test(src("useDeal.ts")));
  // คำขอจริง + จอ
  await withServer(() => ({ data: { items: [], nextCursor: null } }), async (calls) => { await m.api.crmApi.activities(SC, { dealId: "d", type: "NOTE", scope: "mine" }); const u = new URL(calls[0].path, "http://x"); assert.deepEqual(["dealId", "type", "scope"].map((k) => u.searchParams.get(k)), ["d", "NOTE", "mine"]); });
  uses("useDeal.ts", "await sendDraft(draft, sent, {", 'crmApi.activities(scope, { dealId: did, type: "NOTE", scope: "mine" })', 'if (r === "already") store.notedBefore();', 'if (r !== "back") setNoted((n) => n + 1);', 'n.already ? "notedBefore" : "noted"'); for (const l of ["th", "en"]) assert.ok(tr(l)("notedBefore").length > 10);
  const told = await dealRig(); told.st.notedBefore(); assert.deepEqual(told.notes.at(-1), { kind: "noted", already: true });
  ok("C6-3 a note whose first save was unclear is looked up before it is sent again; anything not surely the same note is sent as before");
}

{
  // C6-4 เมนู ⋯: แถวหน้าเว็บตรง — ทุกพาธเป็น route เว็บจริงของ CRM · ตรงกติกา sub ของ useOpenAsWeb · มีคำไทย/อังกฤษ · ร้านไม่มีระบบ = ไม่มีแถวหน้าย่อย
  const raw = readFileSync(join(CRM, "WebMenu.tsx"), "utf8"), pages = [...raw.matchAll(/\{ key: "(\w+)", sub: "([^"]+)", label: "(\w+)" \}/g)].map((x) => ({ key: x[1], sub: x[2], label: x[3] }));
  assert.equal(pages.length, 4); assert.deepEqual(pages.map((x) => x.key), ["settings", "reports", "commissions", "emails"]);
  const s4 = readFileSync(join(CRM, "strings4.ts"), "utf8");
  for (const x of pages) { assert.ok(/^\/[A-Za-z0-9_\-\/]{1,119}$/.test(x.sub) && !x.sub.includes("//"), x.sub); assert.ok(existsSync(join(MOBILE, "../../src/app/app/sys/[id]", x.sub, "page.tsx")), `ไม่มีหน้าเว็บ ${x.sub}`); assert.equal(s4.split(`  ${x.label}: "`).length, 3, x.label); }
  uses("WebMenu.tsx", "useOpenAsWeb(systemId, sub)", "systemId ? WEB_PAGES.map(", "<Row key={p.key} systemId={systemId} sub={p.sub} label={t(p.label)}", "label ?? web.label", "testID={`crm.menu.web.${p.key}`}", "<Row systemId={systemId} onClose={onClose} />");
  assert.match(src("WebMenu.tsx"), /onPress=\{\(\) => \{\s*onClose\(\);\s*web\.open\(\);\s*\}\}/, "กดแล้วปิดเมนูและเปิดหน้าเว็บจริง");
  assert.ok(!/pipeline|Shark/i.test(pages.map((x) => s4.match(new RegExp(`  ${x.label}: "([^"]+)"`, "g")).join()).join()));
  ok("C6-4 the system menu opens the web pages that stay on the web (settings, reports, commissions, e-mail), each a real route");
  // C10-1 แถว "ปฏิทิน" เปิดปฏิทินกลางของแอป ไม่ใช่หน้าเว็บ — จอปลายทางมีจริง · ไม่ผ่าน useOpenAsWeb · ปิดเมนูก่อนไป
  assert.ok(!/sub: "\/crm\/calendar"/.test(raw), "ปฏิทินไม่อยู่ในรายการหน้าเว็บแล้ว");
  uses("WebMenu.tsx", 'export const CALENDAR_HREF = "/secretary/calendar";', 'testID="crm.menu.calendar"', '{systemId ? <CalendarRow label={t("web_calendar")} onClose={onClose} /> : null}');
  assert.ok(existsSync(join(MOBILE, "app/(app)/secretary/calendar/index.tsx")), "ไม่มีจอปฏิทินกลาง");
  assert.match(src("WebMenu.tsx"), /onPress=\{\(\) => \{\s*onClose\(\);\s*router\.push\(CALENDAR_HREF\);\s*\}\}/, "กดแล้วปิดเมนูและไปปฏิทินกลาง");
  assert.ok(/  web_calendar: "ปฏิทิน"/.test(s4) && /  web_calendar: "Calendar"/.test(s4));
  ok("C10-1 the calendar row opens the app's shared calendar instead of the CRM web calendar");
}

// ═════════════════════════ C13 แถวสมาชิกบนจอลูกค้า ═════════════════════════
{
  const w = m.wire, full = { customerId: "cm1", systemId: "mem1", memberCode: "M-00421", name: "มานพ", tierName: "Gold", tierColor: "AMBER", points: 1250, status: "ACTIVE", phoneMasked: "081-xxx-5678" };
  const c360 = (x) => w.contactOf({ contact: { id: "1", name: "ก" }, owner: null, company: null, deals: [], timeline: [], consent: { memberLinked: false, optOut: false, trackingOptOut: false, channels: [] }, ...x }).member;
  assert.deepEqual(c360({ member: full }), full, "ครบทุกช่อง ไม่มีช่อง missing");
  // ไม่ผูก / ไม่มีสิทธิ์ / คำตอบไม่มีช่อง / ไม่ใช่ก้อน = ไม่มีแถว
  for (const x of [{}, { member: null }, { member: "x" }, { member: 5 }, { member: [] }, { member: {} }, { member: { ...full, customerId: " " } }, { member: { ...full, customerId: 7 } }]) assert.equal(c360(x), null, JSON.stringify(x));
  // ค่าผิดชนิด = ถือว่าไม่มี
  assert.deepEqual(w.memberOf({ customerId: "cm1", systemId: "mem1", memberCode: 42, name: {}, tierName: ["Gold"], tierColor: 0xffffff, points: "1250", status: true, phoneMasked: 81, missing: "yes" }), { customerId: "cm1", systemId: "mem1", memberCode: null, name: null, tierName: null, tierColor: null, points: null, status: null, phoneMasked: null });
  for (const x of [NaN, Infinity, null, undefined, "0", true]) assert.equal(w.memberOf({ ...full, points: x }).points, null, String(x));
  assert.equal(w.memberOf({ ...full, points: 0 }).points, 0, "0 แต้ม ≠ ไม่รู้");
  ok("C13-1 the member block of contacts.get is read defensively: no block or a bad block = no row, a wrong type = that field is absent");
  // สีของระดับ = ชื่อจากชุดปิด → ตัวแปรธีม · ชื่ออื่นทุกแบบ (รวมรหัสสี) = ไม่มีจุด
  const C = { iconDim: "dim", navSys: { QUEUE: { fg: "q" }, CHAT: { fg: "ch" }, INVENTORY: { fg: "inv" }, HR: { fg: "hr" } }, status: { fail: "fail" } };
  assert.deepEqual(w.TIER_COLORS.map((x) => m.format.tierDot(C, w.memberOf({ ...full, tierColor: x }).tierColor)), ["dim", "q", "ch", "inv", "fail", "hr"]);
  const real = readFileSync(join(CRM, "../../../../../src/lib/modules/member/tiers.ts"), "utf8").match(/color: z\.enum\(\[([^\]]+)\]\)/)[1].split(",").map((x) => x.trim().replace(/"/g, "")); assert.deepEqual([...w.TIER_COLORS], real, "ชุดสีเดียวกับระบบสมาชิก");
  for (const x of ["", "amber", "PINK", "#C9951A", "#fff", "constructor", "toString", null, undefined, 3, {}]) { const k = w.memberOf({ ...full, tierColor: x }).tierColor; assert.equal(k, null, String(x)); assert.equal(m.format.tierDot(C, k), null); }
  ok("C13-2 the tier dot maps the six tier colour names to theme colours; any other value shows no dot");
  // ไม่พบในระบบสมาชิก: รุ่นใหม่ส่ง missing · รุ่นก่อนส่ง systemId: null
  const empty = { memberCode: null, name: null, tierName: null, tierColor: null, points: null, status: null, phoneMasked: null };
  for (const x of [{ customerId: "cm1", systemId: "mem1", ...empty, missing: true }, { customerId: "cm1", systemId: null, ...empty, missing: true }, { ...full, missing: true }, { ...full, systemId: null }, { customerId: "cm1", systemId: null, memberCode: null, name: null, tierName: null, phoneMasked: null }]) { const g = w.memberOf(x); assert.equal(g.missing, true); assert.equal(w.memberHref(g), null); assert.deepEqual(m.format.memberText(g, "th"), { head: "ผูกสมาชิกแล้ว", held: "", parts: [{ key: "gone", text: "ไม่พบในระบบสมาชิก" }] }); }
  assert.equal("missing" in w.memberOf({ ...full, missing: false }), false);
  assert.deepEqual(w.memberHref(w.memberOf(full)), { pathname: "/member/[customerId]", params: { customerId: "cm1", sys: "mem1" } });
  assert.ok(existsSync(join(MOBILE, "app/(app)/member/[customerId].tsx")), "ปลายทางมีจริงในแอป");
  uses("useNav.ts", "const to = memberHref(m);", "if (to) once.go(() => router.push(to));", "useFocusEffect(useCallback(() => once.back(), [once]));");
  { const g = m.callStore.onceTillBack(); let n = 0; const tap = () => g.go(() => n++); tap(); tap(); assert.equal(n, 1, "แตะรัว = เปิดใบเดียว"); g.back(); tap(); tap(); assert.equal(n, 2, "กลับมาแล้วแตะได้อีก"); }
  ok("C13-3 a member that is gone has no link; otherwise one tap opens /member/[customerId] with the member system");
  // ข้อความ
  const all = (o, l = "th") => { const { parts, ...x } = m.format.memberText(w.memberOf({ ...full, ...o }), l); return { ...x, sub: parts.map((p) => p.text).join(" · ") }; }, text = (o, l) => { const { held, ...x } = all(o, l); assert.equal(held, ""); return x; };
  assert.equal(all({ status: "SUSPENDED" }).held, "ระงับ"); assert.equal(all({ status: "SUSPENDED" }, "en").held, "Suspended"); assert.equal(all({ status: "SUSPENDED" }).sub, "1,250 แต้ม · M-00421"); assert.equal(w.memberHref(w.memberOf({ ...full, status: "SUSPENDED" })).params.customerId, "cm1", "ระงับ = ยังเปิดหน้าสมาชิกได้"); assert.equal(all({ status: "SUSPENDED", missing: true }).held, "");
  // consent.memberLinked ไม่เกี่ยวกับแถวนี้
  assert.equal(c360({ consent: { memberLinked: true, optOut: false, trackingOptOut: false, channels: [] }, member: null }), null); assert.ok(!/memberLinked/.test(src("MemberRow.tsx") + src("ContactBody.tsx")));
  assert.deepEqual(text({}), { head: "Gold", sub: "1,250 แต้ม · M-00421" }); assert.deepEqual(text({}, "en"), { head: "Gold", sub: "1,250 points · M-00421" });
  assert.deepEqual(text({ points: undefined, tierColor: undefined, status: undefined }), { head: "Gold", sub: "M-00421" }, "เซิร์ฟเวอร์รุ่นก่อน = ไม่มีแต้ม");
  assert.equal(text({ points: 0 }).sub, "0 แต้ม · M-00421"); assert.equal(text({ points: 1 }, "en").sub, "1 point · M-00421"); assert.equal(text({ points: 1234567 }, "en").sub, "1,234,567 points · M-00421"); assert.equal(text({ points: -1250 }).sub, "-1,250 แต้ม · M-00421");
  assert.deepEqual(text({ tierName: null, memberCode: null }), { head: "ยังไม่มีระดับ", sub: "1,250 แต้ม" }); assert.equal(text({ tierName: null, points: null, memberCode: null }, "en").sub, "");
  // จอ: แถวแรกของการ์ดเดิม · ไม่มีสมาชิก = แถวเบอร์เป็นแถวแรกตามเดิม · ไม่ฝังค่าสี · ไม่ใช้กล่องของเครื่อง
  uses("ContactBody.tsx", "{p.member ? <MemberRow member={p.member} onOpen={nav.member} /> : null}", 'first={!p.member} testID="crm.contact.phone"');
  const row = src("MemberRow.tsx"); assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(|Alert/i.test(row)); assert.equal(row.split('testID="crm.contact.member"').length, 3); assert.equal(row.split("accessibilityLabel={label}").length, 3);
  for (const l of ["th", "en"]) for (const k of ["member", "memberPoints", "memberPoint", "memberNoTier", "memberHeld", "memberLinked", "memberGone", "memberOpen"]) assert.ok(tr(l)(k) && !/shark|pipeline/i.test(tr(l)(k)), `${l} ${k}`);
  ok("C13-4 the row says tier, points and code in Thai and English; an older server shows no points; the phone row stays first without a member");
}

// ───────────── D-E5: ลบข้อมูลส่วนบุคคลแบบรอ 7 วัน ─────────────
{
  const E = m.erase, CAN = m.viewerCan, tr = (l) => (k, v) => m.strings.crmTranslate(l, k, v);
  const NOW = Date.parse("2027-01-02T03:00:00Z");
  const ROW = { requestId: "q1", contactId: "c1", state: "WAITING", requestedAt: "2027-01-01T03:00:00Z", cancelUntil: "2027-01-08", eraseOn: "2027-01-09", eraseAfter: "2027-01-08T17:00:00Z", overdue: false, memberLinked: false, memberWillErase: false, requestedById: "u1", requestedByName: "ธนา", canCancel: true };
  const e = (o = {}) => E.erasureOf({ ...ROW, ...o });
  const both = (x, now = NOW, again) => ["th", "en"].map((l) => { const b = E.bannerOf(x, now, l, again); return [b.title, b.sub, b.member, b.cancel]; });
  // ── สถานะ → แถบ ──
  assert.deepEqual(both(e()), [["จะถูกลบเช้ามืดวันที่ 9 ม.ค.", "ยกเลิกได้ถึงสิ้นวันที่ 8 ม.ค.", null, true], ["Will be erased early on 9 Jan", "Cancel by the end of 8 Jan", null, true]]);
  assert.deepEqual(both(e({ state: "FAILED" })), [["ลบไม่สำเร็จ ทีมงานได้รับแจ้งแล้ว", "ระบบจะไม่ลองเองอีก ให้ยกเลิกแล้วขอใหม่", null, true], ["Could not erase. Our team has been told.", "It will not be tried again. Cancel this request, then ask again.", null, true]]);
  for (const overdue of [true, false]) for (const canCancel of [true, false]) for (const l of ["th", "en"]) { const x = E.bannerOf(e({ state: "FAILED", overdue, canCancel }), NOW, l); assert.ok(!/\d/.test(x.title + x.sub) && !/ลองอีกครั้ง/.test(x.title + x.sub), "ล้มแล้ว: ไม่มีวันเป็นสัญญา"); } assert.match(E.bannerOf(e({ state: "FAILED", canCancel: false }), NOW, "th").sub, /ผู้จัดการ/);
  assert.deepEqual(both(e({ state: "ERASING" }))[0], ["กำลังลบข้อมูล", "ยังกดยกเลิกได้ แต่อาจไม่ทัน", null, true]);
  assert.deepEqual(both(e({ overdue: true }))[0], ["เลยกำหนดลบแล้ว ระบบจะลองอีกครั้ง", "ยังยกเลิกการลบได้", null, true]);
  assert.equal(E.bannerOf(e({ state: "FAILED", overdue: true }), NOW, "th").title, "ลบไม่สำเร็จ ทีมงานได้รับแจ้งแล้ว");
  // พ้นวัน "ยกเลิกได้ถึง" แล้วยังไม่ถูกลบ: ปุ่มยังอยู่ และไม่เขียนว่ายกเลิกได้ถึงวันที่ผ่านไปแล้ว
  const past = Date.parse("2027-01-08T17:00:00Z"), last = past - 1;
  assert.deepEqual(both(e(), past)[0], ["ครบกำหนดวันที่ 9 ม.ค. แล้ว ยังไม่ได้ลบ", "ระบบจะลบในรอบเช้ามืด ตอนนี้ยังยกเลิกได้", null, true]); assert.equal(E.bannerOf(e(), last, "th").sub, "ยกเลิกได้ถึงสิ้นวันที่ 8 ม.ค.", "สิ้นวันที่ 8 เวลาไทย");
  for (const state of ["WAITING", "ERASING", "FAILED"]) for (const overdue of [true, false]) for (const now of [NOW, past, past + 90 * 86400000]) for (const canCancel of [true, false]) assert.equal(E.bannerOf(e({ state, overdue, canCancel }), now, "th").cancel, canCancel, "ปุ่มยกเลิกดู canCancel อย่างเดียว");
  assert.equal(E.bannerOf(e({ canCancel: undefined }), NOW, "th").cancel, false);
  assert.match(E.bannerOf(e(), Date.parse("2026-12-30T03:00:00Z"), "th").title, /9 ม\.ค\. \d+/, "คนละปี = มีปี");
  // คนไม่มีสิทธิ์ลบ: เห็นสถานะกับวัน ไม่มีปุ่ม ไม่มีเรื่องสมาชิก
  const other = e({ requestId: null, requestedById: null, requestedByName: null, memberLinked: null, memberWillErase: null, canCancel: false });
  assert.deepEqual(both(other), [["จะถูกลบเช้ามืดวันที่ 9 ม.ค.", "ผู้จัดการยกเลิกได้ถึงสิ้นวันที่ 8 ม.ค.", null, false], ["Will be erased early on 9 Jan", "Your manager can cancel until the end of 8 Jan", null, false]]);
  assert.ok(!Object.values(e()).includes("ธนา") && e().askedBy === "u1", "จอไม่เก็บชื่อผู้ขอ เก็บแค่รหัสไว้เทียบว่าเป็นของเรา");
  ok("E5-1 every erase state says what happens and when, from the server's dates; only canCancel decides the button");

  // ── สมาชิก ──
  assert.deepEqual([[false, false], [true, true], [true, false], [false, true], [true, true, true], [true, false, true], [false, false, true]].map(([memberLinked, memberWillErase, memberNeedsApproval = false]) => E.memberNote({ memberLinked, memberWillErase, memberNeedsApproval })), [null, "eraseMemberToo", "eraseMemberNot", null, "eraseMemberAsk", "eraseMemberNot", null]);
  assert.match(E.bannerOf(e({ memberLinked: true, memberWillErase: true, memberEraseNeedsApproval: true }), NOW, "th").member, /^ถ้าร้านอนุมัติ ข้อมูลสมาชิกจะถูกลบด้วย ไม่รวมคนที่ผูกเพิ่มหลังขอ$/); assert.equal(E.bannerOf(e({ memberLinked: false, memberWillErase: true, memberEraseNeedsApproval: true }), NOW, "th").member, null);
  for (const l of ["th", "en"]) for (const k of ["eraseMemberKept", "eraseMemberNot"]) assert.ok(!/ไม่มีสิทธิ์|permission/.test(tr(l)(k)), "อาจผูกสมาชิกหลังขอ — ห้ามอ้างว่าเพราะสิทธิ์");
  assert.equal(E.bannerOf(e({ memberLinked: true, memberWillErase: false }), NOW, "th").member, "ข้อมูลสมาชิกจะไม่ถูกลบตามคำขอนี้ ให้ผู้มีสิทธิ์ลบในระบบสมาชิก"); assert.equal(E.bannerOf(e({ memberLinked: true, memberWillErase: true }), NOW, "th").member, "ข้อมูลสมาชิกจะถูกลบด้วย ไม่รวมคนที่ผูกเพิ่มหลังขอ");
  // R4: แถบไม่พูดเหมารวม (สมาชิกที่ผูกเพิ่มระหว่างรอไม่ถูกลบ) ทุกสถานะที่ยังจะลบ · แผ่นขอลบครั้งแรกคงคำเดิม
  for (const memberEraseNeedsApproval of [true, false]) for (const o of [{}, { state: "ERASING" }, { overdue: true }]) for (const l of ["th", "en"]) { const x = E.bannerOf(e({ ...o, memberLinked: true, memberWillErase: true, memberEraseNeedsApproval }), NOW, l).member; assert.match(x, /ไม่รวมคนที่ผูกเพิ่มหลังขอ|except members linked after the request/); assert.equal(/อนุมัติ|approve/.test(x), memberEraseNeedsApproval); assert.ok(![tr(l)("eraseMemberToo"), tr(l)("eraseMemberAsk")].includes(x)); }
  const weak = e({ memberLinked: true, memberWillErase: false });
  assert.match(E.bannerOf(weak, NOW, "th", true).member, /ยกเลิกคำขอเดิมแล้วขอใหม่/);
  assert.deepEqual([[weak, true], [weak, false], [e({ memberLinked: true, memberWillErase: true }), true], [e(), true], [null, true], [e({ memberLinked: true, memberWillErase: false, canCancel: false }), true]].map(([x, y]) => E.askAgain(x, y)), [true, false, false, false, false, false]);
  ok("E5-2 says when member data stays, and how to fix it when an older request does less than this person could");

  // ── คำตอบ → จอ · เซิร์ฟเวอร์รุ่นก่อน ──
  const api360 = (o = {}) => ({ contact: { id: "c1", name: "มานพ" }, owner: null, company: null, deals: [], timeline: [], consent: { memberLinked: false, optOut: false, trackingOptOut: false, channels: [] }, ...o });
  const before = m.wire.contactOf(api360()); for (const k of ["erased", "erasure", "erasePreview", "awaitingErase"]) assert.ok(!(k in before), k);
  assert.deepEqual(CAN.contactMenu({ ...before, can: {} }), ["edit", "new-deal", "status", "tags", "owner", "consent", "archive"]); assert.ok(!("awaitingErase" in m.wire.personRow(before)));
  const PREV = { cancelUntil: "2027-01-08", eraseOn: "2027-01-09", memberLinked: true, memberWillErase: false };
  const may = m.wire.contactOf(api360({ erased: false, erasedAt: null, erasure: null, erasePreview: PREV, viewerCan: { eraseRequest: true, eraseCancel: true } }));
  assert.deepEqual([may.erased, may.erasure, may.erasePreview], [undefined, null, { ...PREV, memberNeedsApproval: false }]); assert.equal(CAN.contactMenu(may).at(-1), "erase"); assert.deepEqual(CAN.contactMenu({ ...may, archived: true }), ["restore", "erase"]);
  assert.ok(!CAN.contactMenu(m.wire.contactOf(api360({ erasure: null, erasePreview: null, viewerCan: { eraseRequest: true } }))).includes("erase"), "ธงอย่างเดียวไม่พอ");
  const wait = m.wire.contactOf(api360({ erased: false, erasure: ROW, erasePreview: null })); assert.ok(wait.erasure && !CAN.contactMenu(wait).includes("erase")); assert.equal(m.wire.personRow(wait).awaitingErase, true);
  assert.deepEqual(m.wire.contactOf(api360({ erased: true, erasedAt: "2027-01-08T20:40:00Z", erasure: null, erasePreview: null })).erased, { day: "2027-01-09" }, "วันไทย");
  assert.equal(E.erasedTitle({ day: "2027-01-09" }, NOW, "th"), "ลบข้อมูลส่วนบุคคลเมื่อวันที่ 9 ม.ค."); assert.equal(E.erasedTitle({ day: null }, NOW, "en"), "Data erased");
  for (const bad of ["x", 1, [], { ...PREV, eraseOn: "soon" }, { ...PREV, cancelUntil: null }]) assert.equal(E.eraseFields({ erasePreview: bad }).erasePreview, null);
  const odd = E.erasureOf({ state: "LATER", eraseOn: 5 }); assert.deepEqual(odd, { state: "WAITING", cancelUntil: null, eraseOn: null, overdue: false, canCancel: false, memberLinked: null, memberWillErase: null, memberNeedsApproval: false, askedBy: null }); assert.equal(E.bannerOf(odd, NOW, "th").title, "รอลบข้อมูล");
  assert.deepEqual([{}, { awaitingErase: false }, { awaitingErase: true }].map((x) => m.wire.personOf({ id: "a", name: "ก", ...x }).awaitingErase), [undefined, undefined, true]);
  ok("E5-3 an older server changes nothing; the menu row needs erasePreview; broken answers never invent a date");

  // ── เหตุผล/ปุ่ม ──
  assert.deepEqual(["", "    ", "1234", " 1234 ", "12345", "ก".repeat(500), "ก".repeat(501)].map(E.reasonOk), [false, false, false, false, true, true, false]);
  const R = { reason: "ลูกค้าแจ้งขอลบ", agreed: true, known: true, busy: false }; assert.ok(E.askReady(R)); for (const x of [{ reason: "สั้น" }, { agreed: false }, { known: false }, { busy: true }]) assert.ok(!E.askReady({ ...R, ...x }));
  ok("E5-4 asking needs a 5-500 character reason, the tick and fresh dates");

  // ── คำสั่ง ──
  const sent = []; let reply = {}; const ops = E.eraseOps(async (s, method, path, o = {}) => (sent.push({ method, path, ...o }), reply)), S = { tenantId: "t", systemId: "s" };
  reply = { ...ROW, already: true }; const asked = await ops.eraseRequest(S, "c/1", "เหตุผลนี้", "K1"); assert.equal(asked.already, true); assert.equal(asked.erasure.eraseOn, "2027-01-09");
  reply = { requestId: "q1", contactId: "c1", cancelled: true }; await ops.eraseCancel(S, "c1", "ไม่ลบแล้ว", "K2"); reply = {}; await assert.rejects(ops.eraseCancel(S, "c1", "ไม่ลบแล้ว", "K3"));
  reply = { items: [{ ...ROW, contactName: "มานพ" }, { junk: 1 }, null], nextCursor: "n1" }; const pg = await ops.eraseList(S, "c0"); assert.deepEqual([pg.items.length, pg.items[0].id, pg.items[0].name, pg.next], [1, "c1", "มานพ", "n1"]); reply = null; assert.deepEqual(await ops.eraseList(S), { items: [], next: null });
  assert.deepEqual(sent.map(({ method, path, body, key, query }) => [method, path, body, key, query?.cursor]), [["POST", "/contacts/c%2F1/privacy/erase-request", { confirm: true, reason: "เหตุผลนี้" }, "K1", undefined], ["POST", "/contacts/c1/privacy/erase-cancel", { reason: "ไม่ลบแล้ว" }, "K2", undefined], ["POST", "/contacts/c1/privacy/erase-cancel", { reason: "ไม่ลบแล้ว" }, "K3", undefined], ["GET", "/contacts/privacy/erase-requests", undefined, undefined, "c0"], ["GET", "/contacts/privacy/erase-requests", undefined, undefined, undefined]]);
  assert.ok(sent.slice(0, 3).every((x) => x.ms > 90_000), "ไม่ตัดเวลาก่อนเซิร์ฟเวอร์รู้ผล"); uses("api.ts", "withDeadline(o.ms ?? CALL_MS", "...eraseOps(call)");
  // ขอ (ไม่รู้ผล) → ยกเลิก → ขอด้วยเหตุผลเดิม = รหัสใหม่ ไม่ใช่คำตอบเก่าที่ตอบซ้ำ
  const keys = [], at = { who: "u:t", kind: "people", id: "e5" }, store = { write: (fn) => fn() }, go = (name, fail) => m.entityAct.runAct(store, at, name, "เหตุผลเดิม", async (k) => { keys.push(k); if (fail) throw new Error("offline"); }, { load: "none" }, async () => {});
  await go("erase", true); await go("erase", true); assert.equal(new Set(keys).size, 1, "ไม่รู้ผล = รหัสเดิม"); await go("erase-cancel"); await go("erase"); assert.equal(new Set(keys).size, 3);
  ok("E5-5 the three commands send exactly the contract, wait long enough, and never reuse a key across ask/cancel/ask");

  // ── R1: ไม่รู้ผล / คำขอที่อยู่ก่อน ──
  assert.deepEqual([[e(), "u1:t", true], [e(), "u1:t", false], [e(), "u10:t", true], [e({ requestedById: "u10" }), "u1:t", true], [e({ requestedById: null }), "u1:t", true], [e({ state: "FAILED" }), "u1:t", true], [null, "u1:t", true]].map((x) => E.foundText(...x)), ["eraseAsked", "eraseAlready", "eraseAlready", "eraseAlready", "eraseAlready", "eraseAlready", "eraseAlready"]);
  {
    const run = async (after, busy) => { let n = 0, ms = 0; const r = await m.entityAct.runAct(store, { ...at, id: `e5w${busy}${!!after.patience}` }, "erase-cancel", "เหตุผล", async () => { n++; if (n === 1) throw new Error("timeout"); if (n <= 1 + busy) throw Object.assign(new Error("x"), { status: 409, code: "idempotency_in_progress" }); return {}; }, { load: "none", ...after }, async (x) => { ms += x; }); return [r?.unsure ?? null, n, ms]; };
    const long = { patience: E.ERASE_PATIENCE };
    assert.deepEqual(await run(long, 14), [null, 16, 56_000], "ส่งซ้ำแล้วรอได้ราวหนึ่งนาที"); assert.deepEqual(await run(long, 99), [true, 17, 60_000], "มีเพดาน"); assert.deepEqual(await run({}, 99), [true, 5, 6000], "คำสั่งอื่นเท่าเดิม"); uses("useContact.ts", "onAnswer(r.already ? r.erasure : null); return r; }, { patience: ERASE_PATIENCE, twins: true,", "crmApi.eraseCancel(s, cid, reason, k), { patience: ERASE_PATIENCE, twins: true,");
    for (const l of ["th", "en"]) for (const k of ["eraseUnsure", "lateEraseUnsure"]) assert.ok(/เปิดจอลูกค้า|[Oo]pen the customer/.test(tr(l)(k)) && !/ลองใหม่|try again/.test(tr(l)(k)), k);
  }
  { // อังกฤษ: คำกลางของเซิร์ฟเวอร์ไม่ถึงจอ · ไทยใช้ของเซิร์ฟเวอร์ · รหัสอื่นไม่แตะ
    const fail = (status, code) => E.eraseOps(async () => { throw { status, code, detail: "ไทย", messageEn: "server" }; }), got = async (p) => { try { await p; } catch (x) { return [x.messageEn, x.detail]; } };
    assert.deepEqual(await got(fail(422, "validation").eraseRequest(S, "c", "x", "k")), [tr("en")("eraseCannot"), "ไทย"]); assert.deepEqual(await got(fail(409, "state_conflict").eraseCancel(S, "c", "x", "k")), [tr("en")("eraseMoved"), "ไทย"]);
    for (const [st, c] of [[403, "forbidden"], [409, "idempotency_in_progress"], [500, "error"]]) assert.deepEqual(await got(fail(st, c).eraseRequest(S, "c", "x", "k")), ["server", "ไทย"]); assert.deepEqual(await got(fail(422, "validation").eraseCancel(S, "c", "x", "k")), ["server", "ไทย"]);
  }
  for (const canCancel of [true, false]) for (const l of ["th", "en"]) assert.ok(!/สักครู่|moment|soon/.test(Object.values(E.bannerOf(e({ state: "ERASING", canCancel }), NOW, l)).join(" ")), "อาจค้างถึงรอบถัดไป ห้ามบอกเวลา");
  uses("EraseSheets.tsx", "{linked.current ? <Note", "p.erasure.memberLinked === true"); uses("../../../app/(app)/crm/n/customers.tsx", 'accessibilityLabel={`${p.name} ${sub}${p.awaitingErase ? ` ${t("eraseAwaits")}` : ""}`}'); assert.ok(!/accessibilityLabel=\{label\} style=\{\[styles\.chip/.test(src("cards.tsx")), "ป้ายไม่อ่านซ้ำ"); uses("EraseWait.tsx", "[403, 404].includes(statusOf(e) ?? 0) && setN(");
  ok("E5-7 the bar limits itself to members linked at the request; a lost answer is not someone else's request; waits long enough; English says what to do");

  // ── R2 ──
  assert.ok(!/\d|นาที|minute/.test(tr("th")("eraseSlow") + tr("en")("eraseSlow")), "รอนาน: ไม่สัญญาเวลา"); assert.match(tr("en")("eraseBarReach"), /^Once a member is erased, customers linked to them in the shop's other systems are erased right away\.$/);
  uses("EraseSheets.tsx", 'lateOk: () => t(!had.current || foundText(had.current, ctl.who, lost.current) === "eraseAsked" ? "lateErase" : "lateEraseAlready"'); for (const l of ["th", "en"]) assert.ok(!/^ขอลบข้อมูล|was requested/.test(tr(l)("lateEraseAlready", { title: "x" })));
  { // ออกจากจอระหว่างรอ แล้วเปิดคนเดิมใหม่: จอใหม่ต้องได้สถานะหลังคำสั่งจบ · จอที่ส่ง คนอื่น ร้านอื่น และจอที่ปิดแล้ว ไม่ถูกถามซ้ำ
    const ES = m.entityStore, sv = { waiting: true }; let end;
    const open = async (slot) => { const r = { n: 0 }; r.st = new ES.EntityStore({ open: async () => (r.n++, { ...sv }), titleOf: () => "", sleep: async () => {}, onData() {}, onLoadError() {}, onGone() {} }); r.off = ES.joinTwins(slot, r.st); await r.st.live.load(); return r; };
    const A = m.entityAct.slotOf({ who: "u:t", kind: "people", id: "a" }, ""), old = await open(A), sent = old.st.write(() => new Promise((ok) => { end = ok; }), { load: "none", patch: () => ({ waiting: false }) });
    old.off(); old.st.live.alive = false; const now = await open(A), shut = await open(A), other = await open(m.entityAct.slotOf({ who: "u:t", kind: "people", id: "b" }, "")), shop = await open(m.entityAct.slotOf({ who: "u:t2", kind: "people", id: "a" }, "")); shut.off();
    assert.equal(now.st.data.waiting, true, "เปิดใหม่ก่อนรู้ผล: ยังรอลบ"); sv.waiting = false; end({}); await sent; assert.equal(now.st.data.waiting, true, "ไม่บอก = ค้าง (พฤติกรรมเดิม)");
    ES.recheckTwins(A, old.st); await settle(); assert.deepEqual([now.st.data.waiting, old.n, now.n, shut.n, other.n, shop.n], [false, 1, 2, 1, 1, 1]);
    ES.recheckTwins(A, now.st); await settle(); assert.equal(now.n, 2, "ตัวที่ส่งไม่ถามซ้ำ"); now.off(); ES.recheckTwins(A, old.st); await settle(); assert.equal(now.n, 2);
    uses("useEntity.ts", 'if (after.twins) recheckTwins(', 'joinTwins(slotOf({ who, kind, id: entityId }, ""), store)'); assert.equal(src("useContact.ts").split("twins: true").length, 3, "เฉพาะขอลบ/ยกเลิก"); for (const f of ["useCompany.ts", "useDeal.ts"]) if (existsSync(join(CRM, f))) assert.ok(!/twins/.test(src(f)));
  }
  ok("E5-8 leaving and reopening the customer shows the real state once the command ends; closing the sheet early never claims someone else's request; no promised minutes");

  // ── รายการรอลบ ──
  const rt = (o, now = NOW, l = "th") => { const r = E.waitRowText(e(o), now, l); return [r.sub, r.chip, r.alarm]; };
  assert.deepEqual([rt({}), rt({ state: "FAILED" }), rt({ overdue: true, eraseOn: "2027-01-07" }), rt({ state: "ERASING" }), rt({}, past)], [["ลบเช้ามืดวันที่ 9 ม.ค.", "รอ", false], ["ทีมงานได้รับแจ้งแล้ว", "ลบไม่สำเร็จ", true], ["ครบกำหนด 7 ม.ค. ระบบจะลองอีกครั้ง", "เลยกำหนด", true], ["กำลังลบข้อมูล", "กำลังลบ", false], ["ครบกำหนด 9 ม.ค. ระบบจะลบในรอบเช้ามืด", "รอ", false]]);
  // จอที่ทับจออื่นอยู่ได้ยินก่อน ไม่ว่าใครลงทะเบียนก่อน
  const heard = [], offs = [m.bus.onSay("e5:t", () => heard.push("under")), m.bus.onSay("e5:t", () => heard.push("top"), false, Date.now(), true)]; m.bus.say({ owner: "e5:t", text: "x", bad: false }); offs[1](); m.bus.say({ owner: "e5:t", text: "y", bad: false }); offs[0](); assert.deepEqual(heard, ["top", "under"]);
  const C0 = { isDark: false, bg: { base: "#fbfbfd" }, surface: "#ffffff", text: "#1d1d24", status: { fail: "#e5484d" } }; const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0), cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const c of [C0, { isDark: true, bg: { base: "#0e0e15" }, surface: "#1a1a22", text: "#f2f2f7", status: { fail: "#ff6b6b" } }]) for (const on of [c.bg.base, c.surface]) { const a = m.format.alarm(c, on); assert.ok(cr(a.ink, a.bg) >= 4.5 && cr(a.ink, a.btn) >= 4.5, JSON.stringify(a)); }
  assert.equal(m.format.blend("rgba(0,0,0,1)", "#ffffff", 0.5), "rgba(0,0,0,1)");
  for (const f of ["EraseBar.tsx", "EraseSheets.tsx", "EraseWait.tsx", "erase.ts"]) assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(src(f)) && !/\bAlert\b/.test(src(f)), f);
  uses("../../../app/(app)/crm/n/customers.tsx", "<PersonChip p={p} />"); uses("cards.tsx", "if (p.awaitingErase) return", 't("archivedChip")} tone="red"', "t(`leadS_${p.lead}`)");
  // ลบสมาชิกด้วย = ต้องบอกว่าถึงระบบอื่นของร้าน · ไม่ลบ = "ในระบบนี้" และไม่อ้างถึงระบบอื่น (R3)
  for (const memberEraseNeedsApproval of [true, false]) for (const state of ["WAITING", "ERASING"]) { const x = E.bannerOf(e({ state, memberLinked: true, memberWillErase: true, memberEraseNeedsApproval }), NOW, "th"); assert.equal(x.reach, "เมื่อสมาชิกถูกลบ ลูกค้าที่ผูกกับสมาชิกคนนั้นในระบบอื่นของร้านจะถูกลบตามทันที"); }
  for (const o of [{}, { memberLinked: true, memberWillErase: false }, { memberLinked: false, memberWillErase: true }, { memberLinked: null, memberWillErase: null }]) { const x = E.bannerOf(e(o), NOW, "th"); assert.equal(x.reach, null); assert.ok(!/ระบบอื่น|ทุกระบบ/.test(`${x.title}${x.sub}${x.member ?? ""}`)); }
  { const x = E.bannerOf(e({ state: "FAILED", memberLinked: true, memberWillErase: true }), NOW, "th"); assert.deepEqual([x.member, x.reach], [null, null], "ล้มแล้วไม่สัญญาเรื่องสมาชิก"); }
  assert.deepEqual([[true, true], [true, false], [false, true], [null, null]].map(([memberLinked, memberWillErase]) => E.reaches({ memberLinked, memberWillErase })), [true, false, false, false]); assert.match(tr("en")("eraseReach"), /other systems are erased right away, with no extra wait/); assert.ok(!/ในระบบนี้/.test(tr("th")("eraseLeadMember")) && !/this system/.test(tr("en")("eraseLeadMember"))); uses("EraseSheets.tsx", 't(reaches(v) ? "eraseLeadMember" : "eraseLead")');
  for (const l of ["th", "en"]) { assert.match(tr(l)("eraseCancelLead"), /ตามคำขอนี้|by this request/); for (const k of ["eraseCancelLead", "eraseCancelled", "lateEraseCancel"]) assert.ok(!/อยู่ต่อ|แน่นอน|data stays|will be kept|never/.test(tr(l)(k)), "ยกเลิกคุมเฉพาะคำขอนี้ (R3-6)"); }
  for (const l of ["th", "en"]) for (const k of ["eraseLead", "erasedSub"]) assert.match(tr(l)(k), /ในระบบนี้|in this system/, "ลบเฉพาะระบบ CRM นี้");
  const keys5 = readFileSync(join(CRM, "strings5.ts"), "utf8").split("export const en5")[0].match(/^ {2}(\w+):/gm).map((x) => x.trim().slice(0, -1));
  for (const l of ["th", "en"]) for (const k of keys5) assert.ok(tr(l)(k) && !/shark|pipeline|\bAI\b/i.test(tr(l)(k)), `${l} ${k}`);
  ok("E5-6 the waiting list, the badge, readable alarm colours and every sentence in Thai and English");
}

console.log(n, "groups passed");
