# สร้างไฟล์ร่างภาพจอรอบ 2 (โครงเดียวกับรอบ 1)
import os
P=os.path.dirname(os.path.abspath(__file__))+"/kbcanvas/project/"
def ic(d,cls="i"): return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true">{d}</svg>'
BACK=ic('<path d="M15 5l-7 7 7 7"></path>'); X=ic('<path d="M6 6l12 12M18 6L6 18"></path>')
DOTS=ic('<circle cx="5" cy="12" r="1.3"></circle><circle cx="12" cy="12" r="1.3"></circle><circle cx="19" cy="12" r="1.3"></circle>')
SRCH=ic('<circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path>'); FILT=ic('<path d="M4 6h16M7 12h10M10 18h4"></path>')
PLUS=ic('<path d="M12 5v14M5 12h14"></path>'); CH=ic('<path d="M9 5l7 7-7 7"></path>',"i sm chev"); CHL=ic('<path d="M15 5l-7 7 7 7"></path>',"i sm")
CHR=ic('<path d="M9 5l7 7-7 7"></path>',"i sm"); DN=ic('<path d="M6 9l6 6 6-6"></path>',"i sm"); OK=ic('<path d="M5 12.5l4.5 4.5L19 7.5"></path>')
OKS=ic('<path d="M5 12.5l4.5 4.5L19 7.5"></path>',"i sm"); SEND=ic('<path d="M5 12h14M13 6l6 6-6 6"></path>'); FILE=ic('<path d="M7 3h7l4 4v14H7z"></path><path d="M14 3v4h4"></path>')
IMG=ic('<rect x="4" y="5" width="16" height="14" rx="2"></rect><path d="M4 16l4.5-4.5 4 4 2.5-2.5 5 5"></path>')
def ib(icon,label): return f'<button class="ib" aria-label="{label}">{icon}</button>'
def top(title,left=BACK,ll="กลับ",right=""): 
    l=ib(left,ll) if left else ""
    return f'<div class="top">{l}<div class="tt">{title}</div>{right}</div>'
def opt(t,val="",ch=False,extra=""): 
    v=f'<span class="s">{val}</span>' if val else ""
    return f'<button class="opt" style="width: 100%; text-align: left"><span class="mid">{t}</span>{v}{extra}{CH if ch else ""}</button>'
def row(t,s="",right="",ck=False,pad=True,pre=""):
    sub=f'<p class="s">{s}</p>' if s else ""
    c='<button class="ck" aria-label="ทำเสร็จ"><i></i></button>' if ck else ""
    return f'<div class="row{" pad" if pad and not ck else ""}">{c}{pre}<div class="mid"><p class="t">{t}</p>{sub}</div>{right}</div>'
def chip(t,c=""): return f'<span class="chip {c}">{t}</span>'
def fab(t): return f'<button class="fab" aria-label="{t}">{PLUS}</button>'
def cta(t,plus=True): return f'<button class="cta">{PLUS if plus else ""}{t}</button>'
def lst(*r,cls=""): return f'<div class="list {cls}">'+"".join(r)+'</div>'
def sec(t,n="",red=False): return f'<div class="sec{" red" if red else ""}"><b>{t}</b> {n}</div>'
BOARDBG=top("งานร้าน ป่าตอง")+'<div class="cols"><span>งานเข้า 5</span><span class="a">รอทำ 6</span><span>กำลังทำ 3</span><span>เสร็จแล้ว 12</span></div><div class="body" style="padding-top: 4px"><div class="kc"><p class="t">เติมถังอากาศ 12 ใบ ก่อนทริปพรุ่งนี้เช้า</p><div class="meta"><span class="chip">วันนี้ 18:00</span><span class="chip lb o">ด่วน</span><span class="sp"></span><span class="av">ธ</span></div></div></div>'
HOMEBG=top("บอร์ดงาน",left=None)+'<div class="seg"><span class="a">งานของฉัน</span><span>งานเข้า 7</span><span>บอร์ด</span></div>'
def sheet(title,*body,sub=""):
    s=f'<p class="s" style="padding-bottom: 8px">{sub}</p>' if sub else ""
    return f'<div class="dim"></div><div class="sheet"><div class="grab"></div><h2>{title}</h2>{s}'+"".join(body)+'</div>'
SW='<span class="sw"></span>'; SWON='<span class="sw on"></span>'
def av(t): return f'<span class="av">{t}</span>'
def calgrid():
    h="".join(f'<span class="h">{d}</span>' for d in ["อา","จ","อ","พ","พฤ","ศ","ส"])
    cells=[("29","off",""),("30","off","")]
    marks={4:"",9:"",12:"",17:"",21:"r",23:"",26:"",27:"",28:"",30:""}
    for d in range(1,32):
        m=marks.get(d); em="" if m is None else f'<em class="{m}"></em>'
        cells.append((str(d),"on" if d==23 else "",em))
    cells+= [("1","off",""),("2","off","")]
    return '<div class="cal">'+h+"".join(f'<span class="{c}">{d}{e}</span>' for d,c,e in cells)+'</div>'
def bar(n,pct,v,left=0): return f'<div class="br"><span class="n">{n}</span><span class="tr"><i style="width: {pct}%; margin-left: {left}%"></i></span><span class="v">{v}</span></div>'
def card(*x): return '<div class="list" style="padding: 10px 16px">'+"".join(x)+'</div>'
def field(t,ph=False,focus=False): return f'<label class="field{" focus" if focus else ""}" style="margin-bottom: 6px"><span class="{"ph0" if ph else ""}" style="font-weight: {400 if ph else 600}">{t}</span></label>'
def lopt(l,v): return f'<button class="opt" style="width: 100%; text-align: left"><span class="lbl">{l}</span><span class="mid" style="font-weight: 600">{v}</span>{CH}</button>'
def tl(t,rng,left,w,who): return f'<div class="row pad" style="flex-wrap: wrap; padding-top: 12px; padding-bottom: 12px"><div class="mid"><p class="t">{t}</p><p class="s">{rng}</p></div>{av(who)}<span class="tr" style="flex-basis: 100%; height: 10px; border-radius: 5px; background: var(--chip); display: block"><i style="display: block; height: 100%; border-radius: 5px; background: var(--acc); width: {w}%; margin-left: {left}%"></i></span></div>'
def pick(t,s="",a=False): 
    sub=f'<p class="s">{s}</p>' if s else ""
    return f'<button class="pick{" a" if a else ""}" style="width: 100%; text-align: left"><span class="mid"><span class="t" style="display: block">{t}</span>{sub}</span>{OK if a else ""}</button>'
def dot(c): return f'<span class="chip lb {c}" style="border: 0; padding: 0 2px 0 6px"></span>'
S={}
S["BoardMenu"]=("เมนูของบอร์ด", BOARDBG+sheet("งานร้าน ป่าตอง", opt("ดูเป็นรายการ",ch=True),opt("ดูเป็นปฏิทิน",ch=True),opt("ดูเป็นไทม์ไลน์",ch=True),opt("ดูสรุปของบอร์ด",ch=True),opt("ติดดาวบอร์ดนี้"),opt("รับแจ้งเตือนทุกความเคลื่อนไหว",extra=SW),opt("ปุ่มลัด: ส่งสรุปงานประจำวัน"),opt("ประวัติความเคลื่อนไหว",ch=True),opt("จัดการคอลัมน์",ch=True),opt("คลังเก็บ",ch=True),opt("ตั้งค่าบอร์ด",ch=True)))
S["ColumnMenu"]=("เมนูของคอลัมน์", BOARDBG+sheet("คอลัมน์ รอทำ", opt("เปลี่ยนชื่อ"),opt("เลื่อนคอลัมน์ไปทางซ้าย"),opt("เลื่อนคอลัมน์ไปทางขวา"),opt("จำกัดจำนวนงานพร้อมกัน","ไม่จำกัด",ch=True),opt("งานที่เข้าคอลัมน์นี้ถือว่าเสร็จ",extra=SW),opt("ย้ายการ์ดทั้งหมดไปคอลัมน์อื่น",ch=True),opt("รับแจ้งเตือนของคอลัมน์นี้",extra=SW),opt("เพิ่มคอลัมน์ใหม่"),opt("เก็บคอลัมน์เข้าคลัง"), sub="เปิดจาก เมนูของบอร์ด → จัดการคอลัมน์ หรือกดค้างที่ชื่อคอลัมน์"))
LISTTOP=top("งานร้าน ป่าตอง",right=ib(FILT,"กรอง")+ib(DOTS,"เมนูของบอร์ด"))+f'<div class="cols"><span>จัดกลุ่ม: คอลัมน์{""}</span><span>เรียง: กำหนดส่ง</span></div>'
S["ListView"]=("ดูเป็นรายการ", LISTTOP+'<div class="body">'+sec("รอทำ","6")+lst(row("ต่อทะเบียนเรือ Sea Fox","สมชาย · เอกสาร",chip("เลย 2 วัน","red")),row("เติมถังอากาศ 12 ใบ","ธนา · ด่วน",chip("วันนี้ 18:00")),row("ทำใบเสนอราคาทริป 3 วัน","ธนา · งานขาย",chip("พฤ. 26")),row("เช็กสต็อกตะกั่วและเว็ตสูท","ปุ๊ก",chip("ส. 28")))+sec("กำลังทำ","3")+lst(row("ตอบลูกค้าเรื่องคอร์ส","ธนา",chip("วันนี้")),row("ถ่ายรูปเรือใหม่ลงเพจ","ปุ๊ก",chip("ศ. 27")))+'<p class="note" style="padding-top: 12px">กดค้างที่แถวเพื่อเลือกหลายงาน</p></div>'+fab("เพิ่มการ์ด"))
def srow(t,s,on,right): 
    c=f'<button class="ck" aria-label="เลือก"><span class="tick">{OKS}</span></button>' if on else '<button class="ck" aria-label="เลือก"><i></i></button>'
    return f'<div class="row">{c}<div class="mid"><p class="t">{t}</p><p class="s">{s}</p></div>{right}</div>'
S["ListSelect"]=("เลือกหลายงาน", top("เลือกแล้ว 3 งาน",left=X,ll="ยกเลิก",right='<button class="chip" style="height: 36px; padding: 0 12px">เลือกทั้งหมด</button>')+'<div class="body">'+sec("รอทำ","6")+lst(srow("ต่อทะเบียนเรือ Sea Fox","สมชาย · เอกสาร",True,chip("เลย 2 วัน","red")),srow("เติมถังอากาศ 12 ใบ","ธนา · ด่วน",True,chip("วันนี้ 18:00")),srow("ทำใบเสนอราคาทริป 3 วัน","ธนา · งานขาย",False,chip("พฤ. 26")),srow("เช็กสต็อกตะกั่วและเว็ตสูท","ปุ๊ก",True,chip("ส. 28")))+'</div>'+sheet("ทำกับ 3 งานที่เลือก",opt("ย้ายไปคอลัมน์",ch=True),opt("มอบหมายให้",ch=True),opt("ติดป้าย",ch=True),opt("ตั้งกำหนดส่ง",ch=True),opt("เก็บเข้าคลัง")).replace('<div class="dim"></div>',''))
S["Calendar"]=("ดูเป็นปฏิทิน", top("งานร้าน ป่าตอง",right=ib(DOTS,"เมนูของบอร์ด"))+'<div class="seg" style="margin-top: 6px"><span class="a">เดือน</span><span>สัปดาห์</span></div><div class="body">'+f'<div style="display: flex; align-items: center; padding: 10px 0 8px"><button class="ib" aria-label="เดือนก่อน">{CHL}</button><p class="t" style="flex: 1; text-align: center; font-size: 18px">ธันวาคม 2569</p><button class="ib" aria-label="เดือนถัดไป">{CHR}</button></div>'+calgrid()+sec("พุธ 23 ธ.ค.","2 งาน")+lst(row("เติมถังอากาศ 12 ใบ","รอทำ · ธนา",chip("18:00")),row("ตอบลูกค้าเรื่องคอร์ส","กำลังทำ · ธนา",chip("วันนี้")))+lst(row("ยังไม่กำหนดวัน","แตะงานเพื่อเลือกวัน หรือลากไปวางบนวัน",chip("4 งาน")+CH)).replace('class="list "','class="list " style="margin-top: 12px"')+'</div>')
S["Timeline"]=("ดูเป็นไทม์ไลน์", top("งานร้าน ป่าตอง",right=ib(DOTS,"เมนูของบอร์ด"))+'<div class="body">'+f'<div style="display: flex; align-items: center; padding: 6px 0 8px"><button class="ib" aria-label="สัปดาห์ก่อน">{CHL}</button><p class="t" style="flex: 1; text-align: center; font-size: 18px">21 – 27 ธ.ค.</p><button class="ib" aria-label="สัปดาห์ถัดไป">{CHR}</button></div>'+'<div style="display: flex; padding: 0 16px 6px; font-size: 13px; font-weight: 600; color: var(--tx2)">'+"".join(f'<span style="flex: 1; text-align: center">{d}</span>' for d in ["อา","จ","อ","พ","พฤ","ศ","ส"])+'</div>'+lst(tl("ทำใบเสนอราคาทริป 3 วัน","จ. 22 – พฤ. 26 · 4 วัน",14,57,"ธ"),tl("เติมถังอากาศ 12 ใบ","พ. 23 · วันเดียว",43,14,"ธ"),tl("ถ่ายรูปเรือใหม่ลงเพจ","พ. 23 – ศ. 27 · 3 วัน",43,43,"ป"),tl("เช็กสต็อกตะกั่วและเว็ตสูท","ศ. 27 – ส. 28 · 2 วัน",71,29,"ป"))+'<p class="note" style="padding-top: 12px">แตะงานเพื่อแก้วันเริ่มและกำหนดส่ง</p></div>')
S["Summary"]=("สรุปของบอร์ด", top("สรุป งานร้าน ป่าตอง")+'<div class="body" style="padding-top: 8px"><div class="kpi"><div><b>14</b><span>งานค้าง</span></div><div><b class="red">2</b><span>เลยกำหนด</span></div><div><b>9</b><span>เสร็จสัปดาห์นี้</span></div><div><b>3</b><span>ยังไม่มีคนรับ</span></div></div>'+sec("งานที่เสร็จ รายสัปดาห์")+card(bar("1–6 ธ.ค.",50,"6"),bar("7–13 ธ.ค.",92,"11"),bar("14–20 ธ.ค.",67,"8"),bar("สัปดาห์นี้",75,"9"))+sec("งานค้างตามคอลัมน์")+card(bar("งานเข้า",36,"5"),bar("รอทำ",43,"6"),bar("กำลังทำ",21,"3"))+'</div>')
def msg(a,who,when,t): return f'<div class="msg"><div class="who">{av(a)}<b>{who}</b>{when}</div><p>{t}</p></div>'
S["Comments"]=("ความเห็น", top("ความเห็น")+'<div class="seg" style="margin-top: 6px"><span class="a">ทั้งหมด</span><span>ความเห็น</span><span>ความเคลื่อนไหว</span></div><div class="body" style="padding-bottom: 90px">'+msg("ป","ปุ๊ก","วันนี้ 09:40","เช็กกับกัปตันแล้ว เรือออก 7 โมงตรง ต้องขนถังขึ้นรถก่อน 6 โมง")+'<p class="act">ธนา ย้ายการ์ดจาก งานเข้า ไป รอทำ · เมื่อวาน 16:05</p>'+msg("ธ","ธนา","เมื่อวาน 15:20","ถังเปล่ามี 14 ใบ พอสำหรับทริปนี้ <b>@สมชาย</b> ช่วยเช็กวาล์วให้ด้วยนะ")+'<p class="act">สมชาย เพิ่มตัวเองเป็นผู้รับผิดชอบ · เมื่อวาน 15:31</p>'+msg("ส","สมชาย","เมื่อวาน 15:32","ได้ครับ เย็นนี้เช็กให้")+'<p class="note" style="padding-top: 14px">กดค้างที่ความเห็นของตัวเองเพื่อแก้หรือลบ</p></div>'+f'<div class="bar"><div class="field"><span class="ph0">เขียนความเห็น พิมพ์ @ เพื่อเรียกเพื่อน</span></div><button class="go" aria-label="ส่ง">{SEND}</button></div>')
def frow(icon,n,s,r=""): return f'<div class="row pad"><span class="thumb">{icon}</span><div class="mid"><p class="t">{n}</p><p class="s">{s}</p></div>{r}{ib(DOTS,"เมนูของไฟล์")}</div>'
S["Files"]=("ไฟล์แนบ", top("ไฟล์แนบ")+'<div class="body" style="padding-top: 8px">'+lst(frow(IMG,"ถังที่ต้องเติม.jpg","รูป · ธนา · วันนี้",chip("ปก")),frow(FILE,"ใบตรวจแรงดัน.pdf","เอกสาร · สมชาย · เมื่อวาน"))+'<p class="note" style="padding-top: 14px">แตะไฟล์เพื่อเปิด · แตะ ⋯ เพื่อตั้งเป็นปกหรือลบ<br>แนบได้ไฟล์ละไม่เกิน 10MB การ์ดละ 20 ไฟล์</p></div>'+sheet("แนบจาก",opt("ถ่ายรูป"),opt("เลือกรูปในเครื่อง"),opt("เลือกไฟล์")).replace('<div class="dim"></div>',''))
S["DueSheet"]=("กำหนดส่ง", top("งานร้าน ป่าตอง",left=X,ll="ปิด")+'<div class="body"></div>'+sheet("กำหนดส่ง",'<div class="cols" style="padding: 0 0 10px; flex-wrap: wrap"><span class="a">วันนี้</span><span>พรุ่งนี้</span><span>สัปดาห์หน้า</span><span>เลือกวัน</span></div>',lopt("เวลา","18:00"),lopt("เตือนก่อน","1 ชั่วโมง"),lopt("วันเริ่ม","ไม่ระบุ"),lopt("ทำซ้ำ","ไม่ซ้ำ"),'<button class="cta in">บันทึก</button>','<a class="link" href="#clear" style="text-align: center">เอากำหนดส่งออก</a>'))
S["Archive"]=("คลังเก็บ", top("คลังเก็บ")+'<div class="seg" style="margin-top: 6px"><span class="a">การ์ด 8</span><span>คอลัมน์ 1</span></div><div class="body">'+f'<label class="field" style="margin-top: 14px; min-height: 48px; padding: 8px 14px; background: var(--card)">{ic(chr(60)+"circle cx=\"11\" cy=\"11\" r=\"7\"></circle><path d=\"M20 20l-3.5-3.5\"></path>","i sm")}<span class="ph0">ค้นหาในคลัง</span></label>'+'<div style="height: 12px; flex: none"></div>'+lst(*[row(t,s,'<button class="chip" style="height: 36px; padding: 0 12px">กู้คืน</button>') for t,s in [("ส่งชุดเว็ตสูทไปซ่อม","เก็บเมื่อ 21 ธ.ค. · ธนา"),("สั่งซื้อโอริงล็อตเก่า","เก็บเมื่อ 18 ธ.ค. · สมชาย"),("ทำป้ายราคาหน้าร้าน","เก็บเมื่อ 15 ธ.ค. · ปุ๊ก"),("จองรถรับส่งลูกค้ากลุ่มญี่ปุ่น","เก็บเมื่อ 12 ธ.ค. · ธนา")]])+'</div>')
S["SysMenu"]=("เมนูของระบบ", HOMEBG+sheet("บอร์ดงาน",opt("ภาพรวมทุกบอร์ด",ch=True),opt("ปฏิทินงานรวม",ch=True),opt("รายงาน",ch=True),opt("กฎอัตโนมัติ",ch=True),opt("ตั้งค่า",ch=True)))
S["Overview"]=("ภาพรวมทุกบอร์ด", top("ภาพรวมทุกบอร์ด",right=ib(FILT,"กรอง"))+'<div class="body" style="padding-top: 8px"><div class="kpi"><div><b>51</b><span>งานค้างทั้งหมด</span></div><div><b class="red">3</b><span>เลยกำหนด</span></div></div>'+sec("เลยกำหนด","3",red=True)+lst(row("ต่อทะเบียนเรือ Sea Fox","งานร้าน ป่าตอง · สมชาย",chip("เลย 2 วัน","red")),row("เปลี่ยนน้ำมันเครื่องเรือ","ซ่อมบำรุงเรือ · สมชาย",chip("เลย 1 วัน","red")),row("ส่งใบเสนอราคากลุ่มบริษัท","งานขาย · ธนา",chip("เลย 1 วัน","red")))+sec("ครบกำหนดวันนี้","4")+lst(row("เติมถังอากาศ 12 ใบ","งานร้าน ป่าตอง · ธนา",chip("18:00")),row("โพสต์โปรปีใหม่","การตลาด · ปุ๊ก",chip("วันนี้")))+'</div>'+'<button class="btn2" style="position: absolute; left: 20px; right: 20px; bottom: 30px">บันทึกมุมมองนี้</button>')
S["Reports"]=("รายงาน", top("รายงาน")+'<div class="cols"><span>ค้าง</span><span>เลยกำหนด</span><span class="a">ภาระงาน</span><span>ผลงาน</span><span>อายุงาน</span></div><div class="body">'+'<div class="cols" style="padding: 12px 0 0"><span>ทุกบอร์ด</span></div>'+sec("งานค้างต่อคน")+card(bar("ธนา",86,"12"),bar("สมชาย",64,"9"),bar("ปุ๊ก",57,"8"),bar("นิด",29,"4"),bar("ยังไม่มีคนรับ",21,"3"))+'<p class="note" style="padding-top: 12px">แตะชื่อเพื่อดูรายการงานของคนนั้น</p></div>'+'<button class="btn2" style="position: absolute; left: 20px; right: 20px; bottom: 30px">ส่งออกเป็นไฟล์</button>')
def srw(t,v): return f'<div class="row pad"><div class="mid t">{t}</div><span class="val">{v}</span>{CH}</div>'
S["BoardSettings"]=("ตั้งค่าบอร์ด", top("ตั้งค่าบอร์ด")+'<div class="body" style="padding-top: 8px">'+lst(srw("ชื่อและคนที่เห็นได้","เฉพาะสมาชิก"),srw("สมาชิกและสิทธิ์","5 คน"),srw("ป้ายกำกับ","6"),srw("ช่องข้อมูลเพิ่มเติม","3"),cls="tight")+'<div style="height: 14px; flex: none"></div>'+lst(srw("แม่แบบการ์ด","2"),srw("มุมมองที่บันทึกไว้","2"),srw("กฎอัตโนมัติ","4"),srw("รับอีเมลเข้าบอร์ด","ปิด"),srw("คลังเก็บ","8"),cls="tight")+'<div style="height: 14px; flex: none"></div>'+lst(srw("บันทึกบอร์ดนี้เป็นแม่แบบ",""),cls="tight")+'</div>'+'<button class="btn2" style="position: absolute; left: 20px; right: 20px; bottom: 30px">เก็บบอร์ดเข้าคลัง</button>')
def mrow(a,n,s,r): return f'<div class="row pad">{av(a)}<div class="mid"><p class="t">{n}</p><p class="s">{s}</p></div><button class="chip" style="height: 36px; padding: 0 10px 0 12px">{r}{DN}</button></div>'
S["Members"]=("สมาชิกและสิทธิ์", top("สมาชิกและสิทธิ์")+'<div class="body" style="padding-top: 8px">'+lst(mrow("ธ","ธนา","เจ้าของร้าน","ผู้ดูแล"),mrow("ส","สมชาย","ผู้จัดการสาขา","แก้ไขได้"),mrow("ป","ปุ๊ก","พนักงาน","แก้ไขได้"),mrow("น","นิด","พนักงาน","ดูอย่างเดียว"))+'<p class="note" style="padding-top: 14px">ผู้ดูแล ตั้งค่าบอร์ดได้ · แก้ไขได้ เพิ่มและย้ายการ์ดได้ · ดูอย่างเดียว แก้ไม่ได้<br>แตะสิทธิ์เพื่อเปลี่ยน หรือเอาออกจากบอร์ด</p></div>'+cta("เชิญคนเข้าบอร์ด"))
def lrow(c,n,k): return f'<div class="row pad"><span class="chip lb {c}" style="border: 0; padding: 0; width: 12px"></span><div class="mid t">{n}</div><span class="val">{k} การ์ด</span>{CH}</div>'
S["Labels"]=("ป้ายกำกับ", top("ป้ายกำกับ")+'<div class="body" style="padding-top: 8px">'+lst(lrow("o","ด่วน",4),lrow("b","เอกสาร",3),lrow("g","งานขาย",7),lrow("p","ทีมงาน",2),lrow("y","ซ่อม",5),lrow("t","ลูกค้า",6),cls="tight")+'<p class="note" style="padding-top: 14px">แตะป้ายเพื่อแก้ชื่อ เปลี่ยนสี หรือลบ<br>ช่องข้อมูลเพิ่มเติม แม่แบบการ์ด และมุมมองที่บันทึกไว้ ใช้จอแบบเดียวกันนี้</p></div>'+cta("เพิ่มป้าย"))
def rrow(n,s,on): return f'<div class="row pad"><div class="mid"><p class="t">{n}</p><p class="s">{s}</p></div>{SWON if on else SW}</div>'
S["Rules"]=("กฎอัตโนมัติ", top("กฎอัตโนมัติ")+'<div class="cols"><span class="a">งานร้าน ป่าตอง</span><span>งานขาย</span><span>ซ่อมบำรุงเรือ</span></div><div class="body">'+sec("กฎของบอร์ดนี้","4")+lst(rrow("งานเสร็จแล้วแจ้งเจ้าของ","เมื่อการ์ดเข้า เสร็จแล้ว → แจ้งธนา",True),rrow("งานด่วนมอบให้ผู้จัดการ","เมื่อติดป้าย ด่วน → มอบให้สมชาย",True),rrow("เตือนงานเลยกำหนด","ทุกเช้า 08:00 → แจ้งผู้รับผิดชอบ",True),rrow("ปุ่มลัด: ส่งสรุปงานประจำวัน","เมื่อกดปุ่มบนบอร์ด → ส่งสรุปเข้าแชททีม",False))+'<div style="height: 14px; flex: none"></div>'+lst(srw("ประวัติการทำงานของกฎ","วันนี้ 6 ครั้ง"),cls="tight")+'<p class="note" style="padding-top: 12px">แตะกฎเพื่อแก้ ทดลอง หรือลบ</p></div>'+cta("สร้างกฎ"))
S["RuleBuilder"]=("สร้างกฎ ขั้นที่ 1", top("สร้างกฎ",left=X,ll="ยกเลิก",right='<span class="s" style="padding-right: 10px">ขั้น 1 จาก 4</span>')+'<div class="steps"><i class="a"></i><i></i><i></i><i></i></div><div class="body">'+'<p class="big" style="padding: 18px 0 4px">ให้กฎทำงานเมื่อไหร่</p>'+pick("การ์ดย้ายเข้าคอลัมน์","เช่น ย้ายเข้า เสร็จแล้ว",a=True)+pick("มีการ์ดใหม่")+pick("ถึงกำหนดส่ง หรือเลยกำหนด")+pick("ตามเวลา","เช่น ทุกเช้า 08:00")+pick("กดปุ่มลัดบนการ์ดหรือบนบอร์ด")+'<button class="pick" style="width: 100%; text-align: left; margin-top: 18px"><span class="lbl">คอลัมน์</span><span class="mid t">เสร็จแล้ว</span>'+CH+'</button>'+'</div>'+cta("ถัดไป",plus=False))
S["NewBoard"]=("สร้างบอร์ด", top("บอร์ดงาน",left=None)+'<div class="seg"><span>งานของฉัน</span><span>งานเข้า 7</span><span class="a">บอร์ด</span></div>'+sheet("สร้างบอร์ด",field("งานเปิดสาขาราไวย์",focus=True),lopt("สาขา","ป่าตอง"),lopt("ใครเห็นได้","เฉพาะสมาชิก"),lopt("เริ่มจากแม่แบบ","งานร้านทั่วไป"),'<button class="cta in">สร้างบอร์ด</button>','<p class="note">แม่แบบใส่คอลัมน์ให้พร้อมใช้ แก้ทีหลังได้</p>'))
S["SysSettings"]=("ตั้งค่าบอร์ดงาน", top("ตั้งค่า")+'<div class="body">'+sec("การแจ้งเตือนของฉัน")+lst(srw("อีเมล","สรุปรายชั่วโมง"),srw("สรุปงาน","ทุกวัน"),cls="tight")+sec("ให้ระบบอื่นสร้างการ์ดให้")+lst(rrow("สร้างงานจากแชทลูกค้า","ลงบอร์ด งานขาย",True),rrow("หาคนแทนเมื่อมีใบลา","ลงบอร์ด งานร้าน ป่าตอง",True),rrow("การ์ดจากอีเมล","ยังไม่ได้เลือกบอร์ด",False),rrow("ปิดการ์ดเมื่อเอกสารจ่ายเงินแล้ว","",False))+'<div style="height: 14px; flex: none"></div>'+lst(srw("ดูการเชื่อมต่อทั้งหมด","7 รายการ"),srw("คีย์สำหรับนักพัฒนา","2 คีย์"),cls="tight")+'</div>')
T='''<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<title>%s</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="./kb.css">
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&display=swap">
<style>
body{margin:0}
</style>
</helmet>
<div class="ph">
%s
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":390,"height":844}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
'''
for k,(t,b) in S.items(): open(P+k+".dc.html","w",encoding="utf8").write(T%(t,b))
print(" ".join(S.keys()))
