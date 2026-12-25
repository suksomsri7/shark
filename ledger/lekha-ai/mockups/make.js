// สร้าง HTML ต้นฉบับ (src/*.html) แล้วถ่าย PNG ด้วย playwright (deviceScaleFactor 2)
// รัน: node make.js   (เฉพาะบางภาพ: node make.js 1b 2a)
const fs = require('fs'), path = require('path');
const D = __dirname;
const P = {
  check:'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16.5 9.5"/>',
  cal:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  chat:'<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4c2 .7 3.5 2.5 3.5 5.6"/>',
  cart:'<path d="M3 4h2.5l2.2 10.5h10l2-7.5H6.5"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  back:'<path d="M15 5l-7 7 7 7"/>', chev:'<path d="M9 5l7 7-7 7"/>', x:'<path d="M6 6l12 12M18 6L6 18"/>',
  send:'<path d="M12 19V6M6 12l6-6 6 6"/>', down:'<path d="M6 9l6 6 6-6"/>',
  pause:'<rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', doc:'<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  bolt:'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', alert:'<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.1"/>',
  grid:'<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  home:'<path d="M4 11l8-7 8 7v9H4z"/>', plane:'<path d="M4 12l16-8-6 17-3-7z"/>', moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1"/>', cash:'<rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>', mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',
};
const I = (n, s = 24, extra = '') => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" style="${extra}">${P[n]}</svg>`;
const orb = (s, cls = '') => `<div class="orb ${cls}" style="width:${s}px;height:${s}px"></div>`;
const font = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&display=swap">';
const page = (t, cls, w, h, inner) => `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>${t}</title><meta name="viewport" content="width=${w}">${font}<link rel="stylesheet" href="../lekha.css"></head><body class="${cls}" style="width:${w}px;height:${h}px;margin:0"><div class="dev ${cls.includes('web') ? 'web' : (w < 500 ? 'phone' : 'tab')}">${inner}</div></body></html>`;

// ---------- ชิ้นส่วน ----------
const topbar = (active = 0) => `<div class="top"><div class="circ av">TB</div>${[['check',4],['cal',2],['chat',3],['users',0],['cart',0]].map((a,i)=>`<div class="circ ${i===active?'on':''}">${I(a[0],24)}${a[1]?`<span class="badge">${a[1]}</span>`:''}</div>`).join('')}<div class="circ" style="margin-left:auto">${I('gear',24)}</div></div>`;
const rail = () => `<div class="rail"><div class="circ av">TB</div>${[['check',4],['cal',2],['chat',3],['users',0],['cart',0],['doc',0]].map((a,i)=>`<div class="circ ${i===0?'on':''}" style="${i===0?'':'background:transparent;box-shadow:none;border:0'}">${I(a[0],24)}${a[1]?`<span class="badge">${a[1]}</span>`:''}</div>`).join('')}<div class="sp"></div><div class="circ" style="background:transparent;box-shadow:none;border:0">${I('grid',24)}</div><div class="circ" style="background:transparent;box-shadow:none;border:0">${I('gear',24)}</div></div>`;
const apCard = (o) => `<div class="card ap"><div class="l1"><span class="tag" style="background:${o.c}">${o.tag}</span><span>${o.k}</span><span class="d">25/12</span></div><div class="fr">${o.from}</div><div class="t">${o.t}</div><div class="s">${o.s}</div><div class="why">ทำไมต้องอนุมัติ: ${o.why}</div><div class="bt"><span class="btn ghost">ดู</span><span class="btn ghost">ตีกลับ</span><span class="btn">อนุมัติ</span></div></div>`;
const AP1 = {tag:'บัญชี',c:'#23945a',k:'ออกเอกสารบัญชี',from:'จาก AI ภายนอก · Claude Desktop',t:'บันทึกค่าใช้จ่าย ฿3,200',s:'เมล็ดกาแฟ · ร้านบีนซัพพลาย',why:'เป็นเรื่องเงิน ต้องให้คนยืนยัน'};
const AP2 = {tag:'แชท',c:'#34c759',k:'ส่งข้อความถึงลูกค้า',from:'จาก Lekha AI',t:'ตอบคุณมานี (LINE)',s:'"ขอบคุณค่ะ นัดรับของวันเสาร์ 10:00 นะคะ"',why:'ข้อความถึงลูกค้า ต้องให้คนกดส่ง'};
const AP3 = {tag:'งาน',c:'#c47a12',k:'งานในบอร์ดงาน',from:'จาก AI ภายนอก · Claude Desktop',t:'ปิดการ์ด "สั่งนมสด"',s:'ย้ายไปคอลัมน์ เสร็จแล้ว',why:'ย้อนกลับไม่ได้'};
const approvalsPhone = (n=3) => `${topbar(0)}<div class="abs" style="left:20px;right:20px;top:124px"><h1>รออนุมัติ</h1><div class="sub">3 รายการ · คุณอนุมัติได้ 3</div></div><div class="abs" style="left:20px;right:20px;top:232px">${apCard(AP1)}${apCard(AP2)}${apCard(AP3)}</div><div class="fade"></div>`;
const fab = (down) => `<div class="fab">${orb(60)}${down?`<div class="abs" style="inset:0;display:grid;place-items:center;color:#2c5fe0">${I('down',26,'stroke-width:2.4')}</div>`:''}</div>`;

const confirmCard = `<div class="cc"><div class="h"><span class="tag" style="background:#23945a">บัญชี</span><span>ออกใบเสนอราคา</span><span class="lk">ดูรายละเอียด ${I('chev',16)}</span></div><div class="t">ใบเสนอราคา คุณสมชาย</div><div class="s">เครื่องชง 2 ชุด · ลด 5%</div><div class="amt">฿12,500</div><div class="why">ทำไมต้องยืนยัน: เป็นเอกสารการเงิน ต้องให้คนตรวจก่อนออก</div><div class="bt"><span class="btn ghost">ไม่เอา</span><span class="btn">ยืนยัน</span></div></div>`;
const doneCard = `<div class="cc"><div class="stat"><div class="ic g">${I('check',22)}</div><div style="flex:1"><div class="t" style="margin-top:0">ทำแล้ว · ใบเสนอราคา Q-0012</div><div class="s">คุณสมชาย · ฿12,500</div></div></div><div class="lk" style="display:flex;justify-content:flex-end;margin-top:6px;color:var(--blue);font-weight:600;font-size:14px;gap:2px;align-items:center">เปิดเอกสาร ${I('chev',16)}</div></div>`;
const waitCard = `<div class="cc"><div class="stat"><div class="ic b">${I('plane',20)}</div><div style="flex:1"><div class="t" style="margin-top:0">ส่งให้เจ้าของร้านอนุมัติแล้ว</div><div class="s">คืนเงินบิล A-0231 · ฿450</div><div class="s" style="margin-top:2px">คุณยังไม่มีสิทธิ์ยืนยันเรื่องเงินคืน</div></div></div><div style="display:flex;justify-content:flex-end;margin-top:6px;color:var(--blue);font-weight:600;font-size:14px;gap:2px;align-items:center">ดูสถานะ ${I('chev',16)}</div></div>`;
const U1 = '<div class="me">ออกใบเสนอราคาให้คุณสมชาย เครื่องชง 2 ชุด ลด 5%</div>';
const A1 = '<div class="ai">ร่างใบเสนอราคาให้แล้วค่ะ ตรวจแล้วกดยืนยันได้เลย</div>';
const U2 = '<div class="me">คืนเงินบิล A-0231 ให้ลูกค้า 450 บาท</div>';
const A2 = '<div class="ai">เรื่องเงินคืนต้องให้เจ้าของร้านอนุมัติค่ะ ส่งเรื่องให้แล้ว</div>';
const HI = '<div class="ai">สวัสดีค่ะ ให้เลขาช่วยอะไรดีคะ</div>';
const composer = '<div class="comp"><div class="inp">พิมพ์ถึง Lekha…</div><div class="send">'+I('send',22,'stroke-width:2.2')+'</div></div>';
const chead = (top) => `<div class="chead" style="padding-top:${top}px;padding-bottom:12px">${orb(34)}<div style="flex:1"><div class="tt">Lekha AI</div><div class="ss">เลขาของ The Bean Café</div></div><div class="circ">${I('x',22)}</div></div>`;
const phoneChat = (msgs) => `<div class="chat" style="inset:0">${chead(62)}<div class="msgs">${msgs}</div>${composer}</div>`;

const shead = (title, sub = 'The Bean Café', left = 20, right = 20) => `<div class="shead" style="left:${left}px;right:${right}px"><div class="circ">${I('back',22)}</div><div class="c"><b>${title}</b><span>${sub}</span></div></div>`;
const jobsRow = `<div class="card row" style="gap:14px;padding:16px 20px"><div class="li" style="flex:1">${I('bolt',26)}<div><div>งานที่ Lekha AI ทำเอง</div><div class="sub" style="font-weight:400;font-size:14px">เปิดอยู่ 1 งาน</div></div></div>${I('chev',20,'color:var(--dim)')}</div>`;
const sa = (extra = '') => `<div class="card"><div class="row" style="gap:14px">${orb(46)}<div style="flex:1"><div style="font-size:21px;font-weight:700;line-height:1.3">Lekha AI</div><div class="row" style="gap:6px;font-size:14px;color:var(--green)"><span style="width:8px;height:8px;border-radius:4px;background:var(--green)"></span>เปิดใช้อยู่</div></div><div class="sw on"></div></div><div class="hr"></div><div class="row" style="gap:12px;align-items:flex-start">${I('cal',24,'margin-top:2px;color:var(--dim)')}<div><div class="sub" style="font-size:14px">เหมาจ่ายรายเดือน</div><div style="font-size:17px;font-weight:700">ใช้งานได้ถึง 31 ม.ค. 2570</div></div></div><div class="hr"></div><div style="font-size:15px;color:var(--dim)">ช่วยร่างเอกสาร ตอบแชท และสรุปงานให้ · เรื่องเงินและงานที่ย้อนไม่ได้ จะรอคุณกดยืนยันเสมอ</div></div>`;

const sw = (on, dis) => `<div class="sw ${on?'on':''} ${dis?'dis':''}"></div>`;
const job = (t, d, on, extra = '') => `<div class="card" style="margin-bottom:14px;padding:18px 20px"><div class="row" style="gap:14px"><div style="flex:1"><div style="font-size:18px;font-weight:700;line-height:1.4">${t}</div><div class="sub" style="font-size:14px">${d}</div></div>${sw(on)}</div>${extra}</div>`;
const segDraft = `<div class="seg"><div class="on">ร่างให้คนกดส่ง</div><div>ส่งเลย</div></div><div class="sub" style="font-size:14px;margin-top:10px">Lekha AI เขียนคำตอบไว้ให้ คุณกดส่งเอง</div>`;
const jobs3 = () => job('ตอบลูกค้านอกเวลา','ตอบข้อความที่เข้ามาตอนร้านปิด',true,segDraft)+job('งานตั้งเวลาที่สั่งไว้','ทำตามเวลาที่ตั้งไว้ เช่น เตือนนัดล่วงหน้า',false)+job('สรุปประจำวันหรือสัปดาห์','ส่งสรุปยอดขายและงานค้างให้เจ้าของร้าน',false);
const histLink = `<div class="card row" style="padding:16px 20px;gap:12px">${I('list',24)}<div style="flex:1;font-size:17px;font-weight:600">ดูสิ่งที่ทำไปแล้ว</div>${I('chev',20,'color:var(--dim)')}</div>`;

// ---------- ภาพทั้งหมด ----------
const S = {};
S['1a-phone-light'] = {w:390,h:844,cls:'',html:approvalsPhone()+fab()};
S['1b-phone-light'] = {w:390,h:844,cls:'',html:approvalsPhone()+phoneChat(HI+U1+A1+confirmCard)};
S['1c-phone-light'] = {w:390,h:844,cls:'',html:approvalsPhone()+phoneChat(U1+A1+doneCard+U2+A2+waitCard)};
S['1d-phone-dark'] = {w:390,h:844,cls:'dark',html:approvalsPhone()+phoneChat(HI+U1+A1+confirmCard)};
S['1e-tablet-light'] = {w:1180,h:820,cls:'',html:`${rail()}<div class="abs" style="left:86px;right:24px;top:46px"><h1>รออนุมัติ</h1><div class="sub">3 รายการ · คุณอนุมัติได้ 3</div><div style="height:24px"></div>${apCard(AP1)}${apCard(AP2)}${apCard(AP3)}</div><div class="abs" style="inset:0;background:rgba(20,20,30,.2)"></div><div class="chat" style="right:0;top:0;bottom:0;width:420px;border-radius:32px 0 0 32px;box-shadow:-20px 0 60px rgba(0,0,0,.18);background:#f6f5f3">${chead(40)}<div class="msgs">${HI+U1+A1+confirmCard}</div>${composer}</div>`};
const wi = (ic, t, on, badge) => `<div class="wi ${on?'on':''}">${I(ic,20)}<span style="flex:1">${t}</span>${badge?`<span class="badge" style="position:static;background:#ef4444">${badge}</span>`:''}</div>`;
S['1f-web-light'] = {w:1280,h:800,cls:'web',html:`<div class="wtop"><div class="wlogo">TB</div>The Bean Café<span style="margin-left:auto;font-weight:500;border:1px solid #333;border-radius:20px;padding:4px 16px;font-size:14px">แจ้งปัญหาการใช้งาน</span></div><div class="wside">${wi('home','หน้าหลัก',1)}${wi('check','รออนุมัติ',0,3)}<div style="font-size:13px;color:#888;margin:16px 12px 6px">ระบบทั้งหมด</div>${wi('doc','บัญชี')}${wi('cash','ขายหน้าร้าน')}${wi('users','สมาชิก')}${wi('list','บอร์ดงาน')}${wi('chat','แชทลูกค้า')}${wi('bolt','Lekha AI')}</div><div class="wmain"><div style="font-size:20px;font-weight:700;margin-bottom:14px">ภาพรวมวันนี้</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px"><div class="wc"><span>ยอดขายวันนี้</span><b>฿8,420</b></div><div class="wc"><span>ยอดขาย 7 วัน</span><b>฿46,900</b></div><div class="wc"><span>บิลวันนี้</span><b>31</b></div></div><div style="font-size:18px;font-weight:700;margin:28px 0 12px">นัดหมายวันนี้</div><div class="wc" style="margin-bottom:10px"><b style="font-size:16px">10:00 รับเครื่องชง — คุณสมชาย</b><span>ส่งของ</span></div><div class="wc"><b style="font-size:16px">14:30 ประชุมทีมหน้าร้าน</b><span>ในร้าน</span></div></div><div class="chat" style="right:24px;bottom:96px;width:400px;height:590px;border-radius:28px;box-shadow:0 20px 60px rgba(30,30,60,.25);border:1px solid #e5e7eb;background:#f6f5f3">${chead(18)}<div class="msgs" style="padding-bottom:10px">${U1+A1+confirmCard}</div><div class="comp" style="margin-bottom:16px"><div class="inp" style="height:46px">พิมพ์ถึง Lekha…</div><div class="send">${I('send',22,'stroke-width:2.2')}</div></div></div><div class="fab" style="right:24px;bottom:24px;width:56px;height:56px">${orb(56)}<div class="abs" style="inset:0;display:grid;place-items:center;color:#2c5fe0">${I('down',26,'stroke-width:2.4')}</div></div>`};

S['2a-phone-light'] = {w:390,h:844,cls:'',html:`${shead('Lekha AI')}<div class="body" style="top:132px">${sa()}<div style="height:16px"></div>${jobsRow}</div>`};
S['2a-tablet-light'] = {w:1180,h:820,cls:'',html:`${rail()}${shead('Lekha AI','The Bean Café',86,24)}<div class="body" style="top:132px;left:86px;right:24px">${sa()}<div style="height:16px"></div>${jobsRow}</div>`};
S['2b-phone-light'] = {w:390,h:844,cls:'',html:`${shead('Lekha AI')}<div class="body" style="top:132px"><div class="card" style="text-align:center;padding:32px 24px 24px"><div style="display:flex;justify-content:center">${orb(72,'off')}</div><div style="font-size:22px;font-weight:700;margin-top:22px;line-height:1.4">Lekha AI ยังเปิดให้เฉพาะบางกิจการ</div><div class="sub" style="font-size:16px;margin:8px 0 22px">สนใจแจ้งไว้ได้ เมื่อกิจการของคุณพร้อม เราจะติดต่อกลับ</div><span class="btn full">แจ้งความสนใจ</span></div></div>`};
S['2c-phone-light'] = {w:390,h:844,cls:'',html:`${shead('Lekha AI')}<div class="body" style="top:132px"><div class="card"><div class="row" style="gap:14px">${orb(46,'off')}<div style="flex:1"><div style="font-size:21px;font-weight:700;line-height:1.3">Lekha AI</div><span class="chip r">หมดอายุแล้ว</span></div>${sw(false,true)}</div><div class="hr"></div><div class="row" style="gap:12px;align-items:flex-start">${I('cal',24,'margin-top:2px;color:var(--red)')}<div><div class="sub" style="font-size:14px">เหมาจ่ายรายเดือน</div><div style="font-size:17px;font-weight:700;color:var(--red)">หมดอายุเมื่อ 31 ต.ค. 2569</div></div></div><div class="hr"></div><div class="row" style="gap:12px;margin-bottom:10px;font-size:15px"><span style="color:var(--dim)">${I('pause',22)}</span>ปุ่มลอย Lekha AI หยุดแล้ว</div><div class="row" style="gap:12px;margin-bottom:10px;font-size:15px"><span style="color:var(--dim)">${I('pause',22)}</span>งานที่ Lekha AI ทำเอง หยุดแล้ว</div><div class="row" style="gap:12px;font-size:15px"><span style="color:var(--green)">${I('check',22)}</span>รายการที่รออนุมัติ ยังกดได้ตามปกติ</div><div style="height:20px"></div><span class="btn full">ต่ออายุ</span></div><div style="height:16px"></div><div class="card row" style="padding:16px 20px;gap:12px">${I('check',24)}<div style="flex:1;font-size:17px;font-weight:600">ดูรายการที่รออนุมัติ</div><span class="chip a">2</span>${I('chev',20,'color:var(--dim)')}</div></div>`};

S['3a-phone-light'] = {w:390,h:844,cls:'',html:`${shead('งานที่ Lekha AI ทำเอง')}<div class="body" style="top:128px"><div class="sub" style="text-align:center;margin-bottom:18px">ปิดไว้ทั้งหมดตั้งแต่แรก เปิดเฉพาะที่อยากให้ช่วย</div>${jobs3()}<div style="height:2px"></div>${histLink}</div>`};
S['3a-tablet-light'] = {w:1180,h:820,cls:'',html:`${rail()}${shead('งานที่ Lekha AI ทำเอง','The Bean Café',86,24)}<div class="body" style="top:128px;left:86px;right:24px"><div class="sub" style="text-align:center;margin-bottom:18px">ปิดไว้ทั้งหมดตั้งแต่แรก เปิดเฉพาะที่อยากให้ช่วย</div>${jobs3()}${histLink}</div>`};
const bu = (ic, cl, t) => `<div class="bul"><div class="ic ${cl}">${I(ic,16,'stroke-width:2.2')}</div><div style="flex:1">${t}</div></div>`;
S['3b-phone-light'] = {w:390,h:844,cls:'',html:`${shead('งานที่ Lekha AI ทำเอง')}<div class="body" style="top:128px"><div class="sub" style="text-align:center;margin-bottom:18px">ปิดไว้ทั้งหมดตั้งแต่แรก เปิดเฉพาะที่อยากให้ช่วย</div>${jobs3()}</div><div class="abs" style="inset:0;background:rgba(20,20,30,.4)"></div><div class="sheet"><div class="grab"></div><div class="row" style="gap:12px;margin-bottom:14px"><div class="stat"><div class="ic a">${I('alert',22)}</div></div><div style="font-size:22px;font-weight:700;line-height:1.35">ให้ Lekha AI ส่งข้อความถึงลูกค้าเอง?</div></div>${bu('send','a','ส่งทันที <b>โดยไม่มีคนตรวจก่อน</b>')}${bu('moon','b','ส่งเฉพาะ <b>นอกเวลาทำการ</b> (08:00–18:00)')}${bu('cash','r','ไม่ตอบเรื่องราคา การจอง หรือการเงิน — เรื่องพวกนี้ยังเป็นแบบร่าง')}${bu('list','g','ส่งได้ไม่เกิน <b>20 ข้อความต่อวัน</b>')}<div class="sub" style="font-size:14px;margin:4px 0 16px;padding-left:40px">เปิดได้เฉพาะเจ้าของร้าน · ปิดได้ทุกเมื่อ</div><span class="btn full">ใช้แบบร่างต่อ</span><div style="height:10px"></div><span class="btn warn full">เปิดส่งเลย</span></div>`};
const hist = (t, meta, chip, cl, open, text) => `<div class="card" style="margin-bottom:12px;padding:16px 20px"><div class="row" style="gap:10px"><div style="flex:1"><div style="font-size:17px;font-weight:700;line-height:1.4">${t}</div><div class="row" style="gap:8px;margin-top:2px"><span class="sub" style="font-size:14px">${meta}</span><span class="chip ${cl}">${chip}</span></div></div>${I(open?'down':'chev',20,'color:var(--dim)')}</div>${open?`<div style="background:var(--soft);border-radius:18px;padding:12px 16px;margin-top:12px;font-size:15px">${text}</div>`:''}</div>`;
S['3c-phone-light'] = {w:390,h:844,cls:'',html:`${shead('สิ่งที่ทำไปแล้ว')}<div class="body" style="top:124px"><div class="lbl" style="margin-top:6px">วันนี้</div>${hist('สรุปประจำวัน','08:00','ส่งให้เจ้าของ','b')}${hist('ตอบคุณนภา ทาง LINE','02:14','ส่งแล้ว','g',true,'สวัสดีค่ะคุณนภา ร้านปิดแล้ว เปิดอีกครั้งพรุ่งนี้ 08:00 ค่ะ ทีมงานจะติดต่อกลับ<div class="sub" style="font-size:13px;margin-top:6px">Lekha AI ส่งเอง ไม่มีคนตรวจก่อนส่ง</div>')}<div class="lbl">เมื่อวาน</div>${hist('ร่างคำตอบถึงคุณเอก','23:40','รอคนกดส่ง','a')}${hist('ตอบคุณมานี ทาง Facebook','21:05','ส่งแล้ว','g')}</div>`};

// ---------- เขียนไฟล์ + ถ่ายภาพ ----------
(async () => {
  const only = process.argv.slice(2);
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/root/smilewatchshop-ops/tools/node_modules/playwright-core')); }
  const br = await chromium.launch(process.env.CHROME_PATH || require('fs').existsSync('/opt/google/chrome/chrome') ? { executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome' } : {});
  for (const [name, s] of Object.entries(S)) {
    if (only.length && !only.some(o => name.startsWith(o))) continue;
    const f = path.join(D, 'src', name + '.html');
    fs.writeFileSync(f, page('Lekha AI ' + name, s.cls + (name.includes('web') ? ' web' : ''), s.w, s.h, s.html));
    const pg = await br.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2 });
    await pg.goto('file://' + f, { waitUntil: 'domcontentloaded' });
    await Promise.race([pg.evaluate(() => document.fonts.ready), new Promise(r => setTimeout(r, 4000))]);
    await pg.waitForTimeout(300);
    await pg.screenshot({ path: path.join(D, name + '.png') });
    await pg.close();
    console.log(name);
  }
  await br.close();
})();
