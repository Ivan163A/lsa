from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
import datetime

wb=Workbook()
ws=wb.active; ws.title="LSA計算"
thin=Side(style="thin",color="D9D9D9")
border=Border(left=thin,right=thin,top=thin,bottom=thin)
hdr_fill=PatternFill("solid",fgColor="007AFF"); hdr_font=Font(color="FFFFFF",bold=True)
title_font=Font(size=16,bold=True,color="007AFF")

ws.merge_cells("A1:L1"); ws["A1"]="LSA  計算器（離線版）"; ws["A1"].font=title_font
ws["A2"]="月份"; ws["B2"]=datetime.date(2026,12,1); ws["B2"].number_format='yyyy-mm'
ws["D2"]="基本月薪"; ws["E2"]=0; ws["E2"].number_format='#,##0'
ws["G2"]="死鐘"; ws["H2"]=0
ws["J2"]="保留生鐘"; ws["K2"]=0
for c in "ABDEGHJK": ws[c+"2"].border=border
ws["A3"]="填黃色格：上班/下班時間直接入 0730、2106、類型（work/TO/VL/MT）、時段（AM/PM/custom）、放取工時。其餘自動計。"
ws.merge_cells("A3:L3"); ws["A3"].font=Font(color="888888",size=10)

headers=["日期","星期","上班","下班","類型","時段","放取工時","有效時數","可申領","比例","OT","累計餘額"]
for i,h in enumerate(headers,1):
    c=ws.cell(row=4,column=i,value=h); c.fill=hdr_fill; c.font=hdr_font; c.alignment=Alignment(horizontal="center"); c.border=border
widths=[12,8,10,10,10,10,10,11,11,8,8,11]
for i,w in enumerate(widths,1): ws.column_dimensions[get_column_letter(i)].width=w

yellow=PatternFill("solid",fgColor="FFF8DC")

# sample Dec 2026
sample={1:("7:30","21:06"),2:("7:30","21:06"),3:("7:30","21:06"),4:("7:30","18:06"),
7:("8:30","21:06"),8:("7:30","21:06"),9:("7:30","21:06"),10:("7:30","21:06"),11:("7:30","18:06"),
14:("8:30","21:36"),15:("7:30","21:06"),16:("7:30","21:06"),17:("7:30","21:06"),18:("7:30","17:06")}

for d in range(1,32):
    r=4+d
    ws.cell(row=r,column=1).value=datetime.date(2026,12,d)
    ws.cell(row=r,column=1).number_format='yyyy-mm-dd'
    ws.cell(row=r,column=2).value=["一","二","三","四","五","六","日"][datetime.date(2026,12,d).weekday()]
    for col in (3,4,5,6,7):
        ws.cell(row=r,column=col).fill=yellow
    if d in sample:
        ws.cell(row=r,column=3).value=int(sample[d][0].replace(":",""))
        ws.cell(row=r,column=4).value=int(sample[d][1].replace(":",""))
    ws.cell(row=r,column=3).number_format='0000'; ws.cell(row=r,column=4).number_format='0000'
    ws.cell(row=r,column=5).value="work"
    # effective hours: overnight handled, same time = 0
    ws.cell(row=r,column=16).value=f'=IF(C{r}="",0,INT(C{r}/100)/24+MOD(C{r},100)/1440)'
    ws.cell(row=r,column=17).value=f'=IF(D{r}="",0,INT(D{r}/100)/24+MOD(D{r},100)/1440)'
    ws.cell(row=r,column=15).value=f'=IF(OR(C{r}="",D{r}=""),0,IF(Q{r}=P{r},0,MOD(Q{r}-P{r},1)*24))'
    ws.cell(row=r,column=13).value=f'=IF(OR(A{r}="",C{r}=""),0,IF(AND({r}>5,I{r-1}="✓"),MAX(A{r}+P{r},M{r-1}+1),A{r}+P{r}))'
    ws.cell(row=r,column=8).value=f'=IF(OR(C{r}="",D{r}=""),0,MAX(0,(MIN(A{r}+Q{r}+IF(Q{r}<=P{r},1,0),M{r}+1)-M{r})*24))'
    ws.cell(row=r,column=8).number_format='0.0'
    # claim: eff>=12 and end >=24h after last claimed end (overnight end rolls to next day)
    # Use running last claim end in hidden col N
    ws.cell(row=r,column=14).value=f'=IF(A{r}="",IF({r}=5,0,N{r-1}),IF(I{r}="✓",A{r}+Q{r}+IF(Q{r}<=P{r},1,0),IF({r}=5,0,N{r-1})))'
    if d==1:
        ws.cell(row=r,column=9).value=f'=IF(AND(A{r}<>"",H{r}>=12,E{r}="work"),"✓","")'
    else:
        ws.cell(row=r,column=9).value=f'=IF(A{r}="","",IF(AND(H{r}>=12,E{r}="work"),"✓",""))'
    ws.cell(row=r,column=10).value=f'=IF(I{r}<>"✓","",IF(COUNTIF($I$5:I{r},"✓")<=10,"100%","50%"))'
    # OT: beyond 9.6 floored 0.5, none if take/TO/MT/VL full
    ws.cell(row=r,column=11).value=f'=IF(OR(O{r}=0,G{r}>0,E{r}<>"work"),0,INT(MAX(0,O{r}-9.6)*2)/2)'
    ws.cell(row=r,column=11).number_format='0.0'
    # cumulative balance dead+live simplified: dead + sum OT - deductions
    ws.cell(row=r,column=12).value=f'=$H$2+SUM($K$5:K{r})-SUM($G$5:G{r})-COUNTIFS($E$5:E{r},"TO",$F$5:F{r},"")*9.6-COUNTIFS($E$5:E{r},"TO",$F$5:F{r},"AM")*4.8-COUNTIFS($E$5:E{r},"TO",$F$5:F{r},"PM")*4.8'
    ws.cell(row=r,column=12).number_format='0.00'
    for col in range(1,13): ws.cell(row=r,column=col).border=border
ws.column_dimensions["M"].hidden=True
ws.column_dimensions["N"].hidden=True
ws.column_dimensions["O"].hidden=True
ws.column_dimensions["P"].hidden=True
ws.column_dimensions["Q"].hidden=True
ws.freeze_panes="A5"

r=37
labels=[(" 次數",'=COUNTIF(I5:I35,"✓")'),
("全額次數",'=COUNTIF(J5:J35,"100%")'),
("半額次數",'=COUNTIF(J5:J35,"50%")'),
(" 金額",'=COUNTIF(J5:J35,"100%")*152+COUNTIF(J5:J35,"50%")*76'),
("生鐘（當月OT）",'=SUM(K5:K35)'),
("超時金",'=INT(SUM(K5:K35)*E2/175)'),
("總收入（超時++月薪）",'=INT(SUM(K5:K35)*E2/175)+COUNTIF(J5:J35,"100%")*152+COUNTIF(J5:J35,"50%")*76+E2'),
("總餘額（死+生，>59.5警告）",'=L35')]
for i,(lab,f) in enumerate(labels):
    ws.cell(row=r+i,column=1,value=lab).font=Font(bold=True)
    c=ws.cell(row=r+i,column=3,value=f); c.font=Font(bold=True,size=12); c.number_format='#,##0.00'

ws2=wb.create_sheet("說明")
notes=["LSA  離線計算機說明","",
"1. 改 B2 月份、E2 基本月薪、H2 死鐘、K2 保留生鐘。",
"2. 每日填上班/下班時間、類型（work/TO/VL/MT）、時段、放取工時。",
"3.  規則：滾動24小時窗口由上班時間起計，有效時數滿 12 小時；首 10 次全額 $152，之後半額 $76。",
"4. OT：每日超過 9 小時 36 分部分，以半小時為單位向下取整；放取/TO/MT/VL 當日不賺 OT。",
"5. TO 全日扣 9.6 小時、半日扣 4.8 小時；VL/MT 不扣。",
"6. 超時金 = 生鐘 × 基本月薪 ÷ 175；總收入 = 超時金 +  金額 + 基本月薪。",
"7. 總餘額超過 59.5 會紅色警告。",
"8. 完全離線，唔使登入；改完記得另存新檔保留每月紀錄。"]
for i,n in enumerate(notes,1): ws2.cell(row=i,column=1,value=n)
ws2.column_dimensions["A"].width=90
ws2["A1"].font=title_font

wb.save(str(__import__("pathlib").Path.home()/"workspace/your_files/LSA離線計算機.xlsx"))
print("saved")
