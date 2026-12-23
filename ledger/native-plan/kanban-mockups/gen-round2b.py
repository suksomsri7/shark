# รอบ 2 ส่วนที่เหลือ: ขั้น 2–4 ของตัวสร้างกฎ · เลือกคน/ป้าย · เชื่อมข้อมูล · โหมดมืด · แท็บเล็ต
import os,re
here=os.path.dirname(os.path.abspath(__file__))
g={"__file__":here+"/gen2.py"}; exec(open(here+"/gen2.py",encoding="utf8").read(),g)
for k in "P T S top ib X BACK DOTS CH OK OKS PLUS pick field sheet opt lst row chip cta av sec srw calgrid lopt".split(): globals()[k]=g[k]
def rb(n,q,*b,btn="ถัดไป"):
    st="".join(f'<i class="{"a" if i<n else ""}"></i>' for i in range(4))
    return top("สร้างกฎ",left=BACK if n>1 else X,ll="ย้อนกลับ",right=f'<span class="s" style="padding-right: 10px">ขั้น {n} จาก 4</span>')+f'<div class="steps">{st}</div><div class="body"><p class="big" style="padding: 18px 0 4px">{q}</p>'+"".join(b)+'</div>'+cta(btn,plus=False)
def prow(l,v): return f'<button class="pick" style="width: 100%; text-align: left; margin-top: 18px"><span class="lbl">{l}</span><span class="mid t">{v}</span>{CH}</button>'
N={}
N["RuleStep2"]=("สร้างกฎ ขั้นที่ 2", rb(2,"ทำกับการ์ดไหนบ้าง",pick("ทุกการ์ด","ไม่มีเงื่อนไข",a=True),pick("เฉพาะการ์ดที่ติดป้าย"),pick("เฉพาะการ์ดของบางคน"),pick("เฉพาะการ์ดที่เลยกำหนด"),pick("เงื่อนไขอื่น","มีให้เลือกอีก 8 แบบ")))
N["RuleStep3"]=("สร้างกฎ ขั้นที่ 3", rb(3,"ให้ทำอะไร",pick("แจ้งเตือนคน",a=True),pick("มอบหมายให้"),pick("ย้ายไปคอลัมน์"),pick("ติดป้าย"),pick("อย่างอื่น","มีให้เลือกอีก 9 แบบ"),prow("แจ้งใคร","ธนา")))
N["RuleStep4"]=("สร้างกฎ ขั้นที่ 4", rb(4,"ตั้งชื่อ แล้วลองดูก่อน",'<div style="height: 10px; flex: none"></div>',field("งานเสร็จแล้วแจ้งเจ้าของ",focus=True),'<div class="list" style="padding: 14px 16px; margin-top: 10px"><p class="s">กฎนี้จะทำงานแบบนี้</p><p class="t" style="padding-top: 4px">เมื่อการ์ดย้ายเข้า เสร็จแล้ว</p><p class="t">กับทุกการ์ด</p><p class="t">ให้แจ้งเตือนธนา</p></div>','<button class="btn2" style="margin-top: 14px; width: 100%">ลองกับ 30 วันที่ผ่านมา</button>','<p class="note">ลองแล้ว: กฎนี้จะทำงาน 12 ครั้ง · การลองไม่เปลี่ยนข้อมูลจริง</p>',btn="บันทึกกฎ"))
CARDBG=top("งานร้าน ป่าตอง",left=X,ll="ปิด")+'<div class="body"><p class="big" style="padding: 12px 0 0 34px">เติมถังอากาศ 12 ใบ ก่อนทริปพรุ่งนี้เช้า</p></div>'
def prs(a,n,s,on): 
    r=f'<span class="tick" style="width: 24px; height: 24px; border-radius: 12px; background: var(--acc); color: var(--onacc); display: flex; align-items: center; justify-content: center">{OKS}</span>' if on else ""
    return f'<button class="opt" style="width: 100%; text-align: left">{av(a)}<span class="mid">{n}<span class="s" style="display: block">{s}</span></span>{r}</button>'
SF=f'<label class="field" style="min-height: 48px; padding: 8px 14px; margin-bottom: 6px">{g["ic"](chr(60)+"circle cx=\"11\" cy=\"11\" r=\"7\"></circle><path d=\"M20 20l-3.5-3.5\"></path>","i sm")}<span class="ph0">ค้นหาชื่อ</span></label>'
N["PickPeople"]=("เลือกผู้รับผิดชอบ", CARDBG+sheet("ผู้รับผิดชอบ",SF,prs("ธ","ธนา","เจ้าของร้าน",True),prs("ส","สมชาย","ผู้จัดการสาขา",True),prs("ป","ปุ๊ก","พนักงาน",False),prs("น","นิด","พนักงาน",False),'<button class="cta in">เสร็จ</button>'))
def lbs(c,n,on):
    r=f'<span class="tick" style="width: 24px; height: 24px; border-radius: 12px; background: var(--acc); color: var(--onacc); display: flex; align-items: center; justify-content: center">{OKS}</span>' if on else ""
    return f'<button class="opt" style="width: 100%; text-align: left"><span class="chip lb {c}" style="border: 0; padding: 0; width: 12px"></span><span class="mid">{n}</span>{r}</button>'
N["PickLabels"]=("เลือกป้าย", CARDBG+sheet("ป้าย",lbs("o","ด่วน",True),lbs("b","เอกสาร",False),lbs("g","งานขาย",False),lbs("p","ทีมงาน",False),lbs("y","ซ่อม",False),lbs("t","ลูกค้า",False),opt("สร้างป้ายใหม่"),'<button class="cta in">เสร็จ</button>'))
N["Links"]=("เชื่อมข้อมูล", top("เชื่อมข้อมูล")+'<div class="body" style="padding-top: 8px">'+lst(row("บริษัท เอบีซี จำกัด","ผู้ติดต่อ",CH),row("แชทกับคุณสมชาย","แชทลูกค้า · ที่มาของการ์ดนี้",CH),row("ใบเสนอราคา QO-2569-0142","เอกสารบัญชี · ร่าง",CH),row("ตารางเรือ Sea Fox","ลิงก์ภายนอก",CH))+'<p class="note" style="padding-top: 14px">แตะเพื่อเปิด · ปัดแถวไปทางซ้ายเพื่อเอาออก</p></div>'+sheet("เพิ่มการเชื่อม",opt("ผู้ติดต่อ","ค้นจากชื่อ",ch=True),opt("ลิงก์ภายนอก","วางที่อยู่เว็บ",ch=True)).replace('<div class="dim"></div>',''))
for k,(t,b) in N.items(): open(P+k+".dc.html","w",encoding="utf8").write(T%(t,b))
# โหมดมืดของรอบ 2
for a in ["Calendar","Rules","BoardSettings"]:
    s=open(P+a+".dc.html",encoding="utf8").read().replace('<div class="ph">','<div class="ph dark">').replace("</title>"," (โหมดมืด)</title>")
    open(P+a+"Dark.dc.html","w",encoding="utf8").write(s)
# แท็บเล็ต
tt=open(P+"TabTasks.dc.html",encoding="utf8").read()
RAIL=tt[tt.index('<div class="rail">'):tt.index('<div class="pane"')]
TB=T.replace('<div class="ph">','<div class="tb">').replace('{"width":390,"height":844}','{"width":1180,"height":820}')
def inner(k): 
    s=(S|N)[k][1] if k in N else S[k][1]; return s
def pane(html,w=None,border=True):
    st=(f"width: {w}px; flex: none;" if w else "flex: 1;")+" position: relative;"+(" border-right: 1px solid var(--line);" if border and w else "")
    return f'<div class="pane" style="{st} padding-top: 8px">{html}</div>'
cal=S["Calendar"][1]; a=cal.index('<div class="sec">'); calL=cal[:a]+'</div>'; 
calR=top("พุธ 23 ธ.ค.",left=None)+'<div class="body">'+sec("ครบกำหนดวันนี้","2")+lst(row("เติมถังอากาศ 12 ใบ","รอทำ · ธนา",chip("18:00")),row("ตอบลูกค้าเรื่องคอร์ส","กำลังทำ · ธนา",chip("วันนี้")))+sec("ยังไม่กำหนดวัน","4")+lst(row("อบรมพนักงานใหม่ 2 คน","กำลังทำ · ปุ๊ก"),row("สั่งซื้อโอริงและอะไหล่","รอทำ · สมชาย"),row("ทำป้ายราคาหน้าร้านใหม่","งานเข้า"),row("จัดชั้นวางอุปกรณ์","งานเข้า"))+'<p class="note" style="padding-top: 12px">ลากงานไปวางบนวันในปฏิทิน หรือแตะงานเพื่อเลือกวัน</p></div>'
open(P+"TabCalendar.dc.html","w",encoding="utf8").write(TB%("แท็บเล็ต ปฏิทิน",RAIL+pane(calL,460)+pane(calR)))
bs=S["BoardSettings"][1]; mb=S["Members"][1].replace(g["ib"](BACK,"กลับ"),"")
open(P+"TabSettings.dc.html","w",encoding="utf8").write(TB%("แท็บเล็ต ตั้งค่าบอร์ด",RAIL+pane(bs,420)+pane(mb)))
print("ok")
