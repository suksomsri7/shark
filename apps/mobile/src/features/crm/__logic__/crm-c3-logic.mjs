// ข้อสอบตรรกะของจอ CRM (C3 + C4) — ไม่มีแอป ไม่มีเครือข่าย · รันจากที่ไหนก็ได้: node apps/mobile/src/features/crm/__logic__/crm-c3-logic.mjs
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
  stdin: { contents: ["dealsStore", "dealStore", "model", "wire", "net", "format", "geometry", "drafts", "bus", "whose", "useBar", "strings", "api", "pagedSearch", "entityStore", "todayStore", "callStore", "leadFlow", "customers", "todayCount"].map((x) => `export * as ${x} from ${JSON.stringify(join(CRM, `${x}.ts`))};`).join("\n"), resolveDir: CRM },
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
  const log = [], notes = [], late = [], data = [];
  let k = 0;
  const st = new m.todayStore.TodayStore({ open: async () => structuredClone(load), complete: async (id, key) => { log.push([id, key]); if (log.fail) throw err(422, "validation"); }, isDenied: (e) => e.code === "scope_missing", newKey: () => "k" + ++k, nowMs: () => 0, sleep: async () => {}, onData: (d) => data.push(d), onNotice: (x) => notes.push(x), onLoadError() {}, onWritten() { log.push("written"); }, onLate: (t) => late.push(t) });
  return { st, log, notes, late, data };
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
  assert.deepEqual(back, { ...T, durationSec: 192 });
  assert.deepEqual(cs.durationParts(192), { m: 3, s: 12 });
  assert.equal(cs.onAppState("active", 193_000), null, "เด้งครั้งเดียว");
  cs.markCall(T, 0); cs.onAppState("background", 1); assert.equal(cs.onAppState("active", 4 * 3600_000), null, "นานเกิน 3 ชม. = ไม่เด้ง");
  assert.equal(await cs.dialOut(async () => { throw new Error("no"); }, T, "0812345678"), false);
  assert.equal(cs.hasPending(), false, "เปิดหน้าโทรไม่ได้ = ลืมสาย");
  const opened = []; assert.equal(await cs.dialOut(async (u) => opened.push(u), T, "0812345678"), true);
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
  assert.equal(c360.owner, "ธนา"); assert.equal(c360.company, "บริษัท"); assert.equal(c360.deals[0].valueSatang, 100); assert.equal(c360.optOut, true); assert.equal(c360.channels[0].granted, null); assert.equal(c360.moves, 2);
  const co = w.companyOf({ company: { id: "c", name: "A" }, owner: null, kpis: { openDealCount: 2, wonDealCount: 1, wonValueSatang: 500, outstandingSatang: 300 }, contacts: [{ contactId: "p", name: "ก", roleLabel: "ผู้ตัดสินใจ", jobTitle: null, isPrimary: true, channel: "PHONE" }], deals: [], documents: [1, 2, 3], timeline: [], accountLinked: true });
  assert.equal(co.openDeals, 2); assert.equal(co.outstandingSatang, 300); assert.equal(co.people[0].canCall, true); assert.equal(co.docs, 3);
  const cr = w.createdOf({ contactId: "x", created: false, contact: { id: "x", name: "เดิม", phone: "0899999999" }, duplicates: [{ contactId: "x", reason: "EMAIL" }] });
  assert.equal(cr.created, false); assert.equal(cr.existing.id, "x"); assert.equal(cr.reason, "EMAIL");
  const cu = m.customers;
  assert.equal(cu.ownerFor("mine", "u"), "u"); assert.equal(cu.ownerFor("team", "u"), undefined); assert.equal(cu.ownerFor("mine", null), undefined);
  assert.ok(cu.shouldProbe({ me: "u", mode: "mine", chosen: false, q: "", loaded: true, count: 0, probed: false }));
  assert.ok(!cu.shouldProbe({ me: "u", mode: "mine", chosen: false, q: "ก", loaded: true, count: 0, probed: false }), "ระหว่างค้นไม่ถาม");
  assert.deepEqual(cu.afterProbe({ chosen: false, count: 0, me: "u" }, [{ ownerId: "z" }]), { canTeam: true, switchToTeam: true });
  assert.deepEqual(cu.afterProbe({ chosen: true, count: 0, me: "u" }, [{ ownerId: "z" }]), { canTeam: true, switchToTeam: false });
  assert.deepEqual(cu.afterProbe({ chosen: false, count: 2, me: "u" }, [{ ownerId: "u" }]), { canTeam: false, switchToTeam: false });
  assert.deepEqual(cu.afterProbe({ chosen: false, count: 2, me: "u" }, [{ ownerId: "u" }, { ownerId: null }]), { canTeam: true, switchToTeam: false });
  ok("C4 customers: wire mapping (hidden phone/email, 360, company kpis, duplicate) + mine/team probing");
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
console.log(n, "groups passed");
