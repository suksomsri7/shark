// ─────────────────────────────────────────────────────────────
// platform/trips-embed-script.ts — เนื้อ `/embed.js` (ร้านวางบนเว็บตัวเอง) + สคริปต์อินไลน์ในเฟรม · RUN TRIPS W3.1 (ใบ M1 M2 M5 M6 M7 + มติผู้คุมรอบ 1 J2 J3 N3 N8)
//
// 🔴 `/embed.js` = สตริงคงที่ไฟล์เดียว: ไม่อ่านฐาน ไม่รับพารามิเตอร์ ⇒ ไบต์เดียวกันทุกคำขอ (เดาร้านไม่ได้) · URL คงที่ตลอด · โปรโตคอล v:1 (แตกหัก ⇒ /embed.v2.js)
// 🔴 ES2017 วานิลลา · ไม่มี innerHTML/eval/Function(/document.write · ข้อความทุกตัวผ่าน textContent · data-* ไม่ผ่านรูป ⇒ ทิ้งเงียบ
// 🔴 URL ทุกตัวสร้างด้วย URL/URLSearchParams บน origin ของ script.src เท่านั้น (ชี้โดเมนอื่นไม่ได้)
// 🔴 W3.2b รอบ 5 (MINOR-6): เฟรมของโมดัลถูกแทนด้วยลิงก์สำรอง ⇒ โฟกัสไปที่ลิงก์ (เฟรมที่มีโฟกัสหายไปพร้อมโฟกัส)
// 🔴 W3.2b (หนี้ H5): focus trap ของโมดัล = ตัวกั้นโฟกัส 2 ตัว (span tabIndex 0) หัว/ท้ายโมดัล — Shift+Tab จากปุ่มปิด ⇒ เฟรม (หรือลิงก์สำรอง) · Tab ออกท้ายเฟรม ⇒ ปุ่มปิด · ปิดแล้วคืนโฟกัสปุ่มที่เปิด
// 🔴 postMessage (M6 · J2): {ns:"shark-trips", v:1, type:"ready"|"resize", h?} เท่านั้น — ไม่มี URL/token/ชื่อ/เบอร์/ยอด · ไม่มีชนิด blocked
//    ฝั่ง embed.js รับเมื่อ e.origin === origin ของ script.src และ e.source === contentWindow ของเฟรมของตัวเอง และคีย์/ค่าตรงรูปทุกช่อง (อ่านทีละช่อง ไม่ spread)
//    สัญญาณเดียวของ "ฝังไม่ได้" = ไม่ได้ ready ใน 6 วิ ⇒ ลิงก์เปิดหน้าจองในแท็บใหม่ (ลิงก์สาธารณะ เปิดได้เสมอ)
// ─────────────────────────────────────────────────────────────

/** ชื่อโปรโตคอลของข้อความ */
export const EMBED_NS = "shark-trips";
export const EMBED_PROTOCOL_V = 1;
/** ไม่ได้ ready ภายในเท่านี้ ⇒ ลิงก์แท็บใหม่ (J2) */
export const EMBED_READY_TIMEOUT_MS = 6000;
export const EMBED_H_MIN = 120;
/** ชื่อเฟรมแบบสูงตามเนื้อหา (page/calendar) — สคริปต์ในเฟรมอ่าน window.name (คงอยู่ข้ามการนำทางในเฟรม) แล้วตั้ง data-book-embed-fit บน <html> (H1 รอบ 4) */
export const EMBED_FIT_NAME = "shark-trips-fit";
export const EMBED_H_MAX = 20000;

/** เนื้อ `/embed.js` (ส่งตรงตามนี้ทุกไบต์) */
export const EMBED_SCRIPT = `/*! SHARK booking embed v1 */
(function(){"use strict";
var s=document.currentScript;if(!s||!s.src)return;
var O;try{O=new URL(s.src).origin}catch(x){return}
var D=document,W=window,ds=s.dataset||{},SL=/^[a-z0-9][a-z0-9-]{0,62}$/,CD=/^[A-Za-z0-9_-]{1,32}$/,YM=/^\\d{4}-\\d{2}-\\d{2}$/;
function ok(re,v){return typeof v==="string"&&re.test(v)?v:""}
var shop=ok(SL,ds.shop);if(!shop)return;
var prod=ok(SL,ds.product),mode=ds.mode==="page"||ds.mode==="calendar"?ds.mode:"button",lang=ds.lang==="th"||ds.lang==="en"?ds.lang:"";
var q={lang:lang,a:ok(CD,ds.agent),s:ok(CD,ds.staff),d:ok(YM,ds.date)};
var ui=lang||(/^th/i.test(D.documentElement.lang||navigator.language||"")?"th":"en");
var T=ui==="th"?{b:"จองเลย",o:"เปิดหน้าจองในแท็บใหม่",c:"ปิด",t:"หน้าจอง"}:{b:"Book now",o:"Open the booking page in a new tab",c:"Close",t:"Booking"};
var lb=typeof ds.label==="string"?ds.label.trim().slice(0,40):"";
function url(p,x){var u=new URL(p,O),k;for(k in x)if(x[k])u.searchParams.set(k,x[k]);return u.href}
var direct=url("/book/"+shop+(prod?"/t/"+prod:""),q);
var src=url("/embed/"+shop,{o:W.location.origin,p:prod,mode:mode,lang:q.lang,a:q.a,s:q.s,d:q.d});
var F=[];
function el(n,css){var e=D.createElement(n);if(css)e.style.cssText=css;return e}
function link(){var a=el("a","display:inline-block;padding:12px 0;font:inherit;color:inherit;text-decoration:underline");a.href=direct;a.target="_blank";a.rel="noopener";a.textContent=T.o;return a}
function frame(fit,css,onfail){var f=el("iframe",css);f.name=fit?"${EMBED_FIT_NAME}":"shark-trips";f.src=src;f.title=T.t;f.referrerPolicy="strict-origin";f.setAttribute("referrerpolicy","strict-origin");
var r={f:f,fit:fit,ok:0};F.push(r);setTimeout(function(){if(!r.ok)onfail()},${EMBED_READY_TIMEOUT_MS});return r}
function drop(r){var i=F.indexOf(r);if(i>=0)F.splice(i,1)}
W.addEventListener("message",function(e){if(e.origin!==O)return;var d=e.data,i,r=null,k;
if(!d||typeof d!=="object"||Array.isArray(d))return;k=Object.keys(d);
for(i=0;i<k.length;i++)if(k[i]!=="ns"&&k[i]!=="v"&&k[i]!=="type"&&k[i]!=="h")return;
if(d.ns!=="${EMBED_NS}"||d.v!==${EMBED_PROTOCOL_V})return;
for(i=0;i<F.length;i++)if(F[i].f.contentWindow===e.source)r=F[i];if(!r)return;
if(d.type==="ready"&&k.length===3){r.ok=1}
else if(d.type==="close"&&k.length===3){if(r.close)r.close()}
else if(d.type==="resize"&&k.length===4){var h=d.h;if(typeof h!=="number"||h!==Math.floor(h)||h<${EMBED_H_MIN}||h>${EMBED_H_MAX})return;if(r.fit)r.f.style.height=h+"px"}});
var at=s.parentNode;if(!at)return;
function put(n){at.insertBefore(n,s.nextSibling)}
if(mode!=="button"){var box=el("div","width:100%;min-width:320px"),r=frame(1,"display:block;width:100%;min-width:320px;height:600px;border:0",function(){drop(r);box.textContent="";box.appendChild(link())});box.appendChild(r.f);put(box);return}
var b=el("button","display:inline-block;padding:12px 20px;border:0;border-radius:10px;background:#0b132b;color:#fff;font:inherit;font-weight:600;cursor:pointer");
b.type="button";b.textContent=lb||T.b;put(b);
b.addEventListener("click",function(){
var ov=el("div","position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box");
ov.setAttribute("role","dialog");ov.setAttribute("aria-modal","true");ov.setAttribute("aria-label",T.t);
var pane=el("div","position:relative;width:100%;max-width:960px;height:100%;background:#fff;border-radius:12px;overflow:hidden;display:flex;flex-direction:column");
var x=el("button","align-self:flex-end;min-width:44px;min-height:44px;border:0;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:#111");
x.type="button";x.textContent="\\u00d7";x.setAttribute("aria-label",T.c);
var body=el("div","flex:1;min-height:0;padding:0 16px 16px;box-sizing:border-box");
var r=frame(0,"display:block;width:100%;height:100%;border:0",function(){drop(r);body.textContent="";var a=link();body.appendChild(a);a.focus()});
var ov0=D.body.style.overflow;
function close(){drop(r);D.removeEventListener("keydown",esc,true);if(ov.parentNode)ov.parentNode.removeChild(ov);D.body.style.overflow=ov0;b.focus()}
function esc(e){if(e.key==="Escape"){e.preventDefault();close()}}
r.close=close;x.addEventListener("click",close);ov.addEventListener("click",function(e){if(e.target===ov)close()});D.addEventListener("keydown",esc,true);
function g(f){var e=el("span");e.tabIndex=0;e.addEventListener("focus",f);return e}
var g1=g(function(){var t=body.lastChild;(t||x).focus()}),g2=g(function(){x.focus()});
body.appendChild(r.f);pane.appendChild(x);pane.appendChild(body);ov.appendChild(g1);ov.appendChild(pane);ov.appendChild(g2);D.body.appendChild(ov);D.body.style.overflow="hidden";x.focus()})
})();
`;

/**
 * สคริปต์อินไลน์ในเฟรม (M5 · J3 · N3) — `origin` ต้องผ่านรูปแล้ว (ผู้เรียกตรวจซ้ำ) · ใส่ด้วย JSON.stringify + escape `<`
 * ResizeObserver → parent.postMessage(…, origin ตรงตัว · ห้าม "*") เมื่อสูงเปลี่ยน ≥ 2 px · ≤ 8 ครั้ง/วิ · ส่ง ready ตอนโหลด · Esc ⇒ close (H5 รอบ 4) · ไม่มี message listener
 * แถบ "เปิดในแท็บใหม่" ตั้ง href = location.href ตอน pointerdown/contextmenu/focus/click และเมื่อ history เปลี่ยน (Navigation API currententrychange + popstate · ไม่ห่อ history ของ Next · J3 · H3 รอบ 4) · ชื่อเฟรม shark-trips-fit ⇒ data-book-embed-fit (H1) · ลิงก์ที่มี `do=` (ยกเลิกเอง/ยืนยันเบอร์) เปิดแท็บใหม่ (N3)
 */
export function embedFrameScript(origin: string): string {
  const o = JSON.stringify(origin).replace(/</g, "\\u003c");
  return `(function(o){var P=parent,W=window,d=document,e=d.documentElement,h,L,q,b=d.getElementById("bkbar"),A="addEventListener";if(P==W)return;if(W.name=="${EMBED_FIT_NAME}")e.dataset.bookEmbedFit="";function S(t,x){var m={ns:"${EMBED_NS}",v:${EMBED_PROTOCOL_V},type:t};x&&(m.h=x);P.postMessage(m,o)}function M(){q=0;var n=e.offsetHeight,w=Date.now();if(Math.abs(n-h)<2)return;if(w-L<125)return q=1,setTimeout(M,125-w+L);h=n;L=w;S("resize",n)}function R(){q||(q=1,requestAnimationFrame(M))}function U(){b.href=location.href}W.navigation&&navigation[A]("currententrychange",U);W[A]("popstate",U);["pointerdown","contextmenu","focus"].map(function(t){b[A](t,U)});d[A]("click",function(v){var a=v.target.closest("a[href]");if(a==b)U();else if(a&&new URLSearchParams(a.search).has("do"))a.target="_blank",a.rel="noopener"},!0);d[A]("keydown",function(v){v.key=="Escape"&&S("close")});W.ResizeObserver&&new ResizeObserver(R).observe(e);U();S("ready");R()})(${o})`;
}

/** หน้าแจ้งเดียวของ `/embed/[shop]` เมื่อไม่ผ่านด้วยเหตุใดก็ตาม (ไบต์เดียวกันทุกกรณี · ไม่มีข้อมูลร้าน · สองภาษา) */
export const EMBED_BLOCKED_HTML =
  '<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SHARK</title></head>' +
  '<body style="margin:0;padding:24px;font-family:system-ui,sans-serif;color:#111"><p>ร้านยังไม่เปิดให้ฝังหน้าจองบนเว็บนี้</p><p lang="en">This shop has not enabled its booking page on this website.</p></body></html>';

/** CSS ของกิ่งฝัง: ให้ความสูงตามเนื้อหา (ไม่ยึดความสูงเฟรม) ⇒ วัดแล้วย่อ/ขยายได้ */
export const EMBED_FRAME_CSS =
  "html,body{height:auto!important;min-height:0!important}[data-book-shell]{min-height:0!important}" +
  // H6 (รอบ 4): เฟรมแคบ — ลดขอบข้างของหน้า · แถวจำนวนคนห่อบรรทัด (ราคา/ปุ่มลงใต้ป้าย) แทนการตัดกลางคำ
  "[data-book-shell] main{padding-left:12px!important;padding-right:12px!important}" +
  "li[data-testid^=book-pax-]{flex-wrap:wrap}li[data-testid^=book-pax-]>div:first-child{flex:1 1 9rem;min-width:9rem;overflow-wrap:normal;word-break:keep-all}" +
  // H1 (รอบ 4): เฟรมสูงตามเนื้อหา (data-book-embed-fit) จอ < xl — แถบล่าง fixed ไปตกท้ายเฟรม ⇒ มีแผงจำนวนคน: ซ่อนแถบ + ย้ายกล่องสรุป+ปุ่มหลัก (aside) มาต่อท้ายแผงด้วย order (คอลัมน์หลัก display:contents)
  //   ไม่มีแผง (ยังจองไม่ได้): แถบเป็น static ท้ายเนื้อหา · ไม่ใช้ :has ซ้อน :has (เบราว์เซอร์ทิ้งทั้งกฎ)
  "@media (max-width:1279px){html[data-book-embed-fit] [data-book-bottombar]{position:static!important}html[data-book-embed-fit] [data-book-shell]{padding-bottom:2.5rem!important}" +
  "html[data-book-embed-fit] [data-book-shell]:has([data-testid=book-select],#book-select) [data-book-bottombar]{display:none!important}" +
  "html[data-book-embed-fit] [data-testid=book-product]:has([data-testid=book-select],#book-select)>div:first-child{display:contents}" +
  "html[data-book-embed-fit] [data-testid=book-product]:has([data-testid=book-select],#book-select)>div:first-child>*{order:2}" +
  "html[data-book-embed-fit] [data-testid=book-product]:has([data-testid=book-select],#book-select)>aside{order:1}" +
  "html[data-book-embed-fit] [data-testid=book-product]>aside>div>div:has([data-testid=book-summary]){order:-1;border-top:0;padding-top:0}" +
  "html[data-book-embed-fit] [data-testid=book-product]:has([data-testid=book-select],#book-select)>div:first-child>:is(header,[data-testid=book-select],#book-select,:has(~[data-testid=book-select]),:has(~#book-select)){order:0}}";
