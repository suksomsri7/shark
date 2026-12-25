// ข้อสอบตรรกะของจอ CRM (C3) — ไม่มีแอป ไม่มีเครือข่าย · รันจากที่ไหนก็ได้: node apps/mobile/src/features/crm/__logic__/crm-c3-logic.mjs
//   รวมโมดูลล้วนของ features/crm ในหน่วยความจำด้วย esbuild ที่มากับรีโป (ไม่เขียนไฟล์ ไม่เพิ่มไลบรารี)
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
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
  react: "const no=()=>{throw new Error('react')}; export const useCallback=(f)=>f; export {no as useEffect,no as useRef,no as useState};",
};
const out = await build({
  stdin: { contents: ["dealsStore", "dealStore", "model", "wire", "net", "format", "geometry", "drafts", "bus", "whose", "useBar", "strings", "api"].map((x) => `export * as ${x} from ${JSON.stringify(join(CRM, `${x}.ts`))};`).join("\n"), resolveDir: CRM },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  logLevel: "error",
  plugins: [
    {
      name: "app",
      setup(b) {
        b.onResolve({ filter: /^(@\/|react$)/ }, (a) => {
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
 const st=new DealStore({open:async()=>({deal:{...deal},tasks:[...tasks]}),send:async(i,b)=>{log.push("mv");deal.stageId=b.stageId},complete:async id=>{log.push(id); if(fail)throw err(422,"validation"); tasks=tasks.filter(x=>x.id!==id)},note:async()=>{log.push("note")},missingOf,isDenied:e=>e.code==="scope_missing",newKey:()=>"k",nowMs:()=>0,sleep:async()=>{},onData(){},onNotice:x=>notes.push(x),onAsk(){},onLoadError(){},onWritten(){},onLate:(w,t)=>late.push([w,t]),onLateMove(){},onGone(){}});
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
console.log(n, "groups passed");
