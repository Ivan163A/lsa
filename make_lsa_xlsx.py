import datetime
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter


def build_workbook(out_path: Path) -> None:
    wb = Workbook()
    ws = wb.active
    ws.title = "LSA計算"

    thin = Side(style="thin", color="D9D9D9")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    hdr_fill = PatternFill("solid", fgColor="007AFF")
    hdr_font = Font(color="FFFFFF", bold=True)
    title_font = Font(size=16, bold=True, color="007AFF")
    yellow = PatternFill("solid", fgColor="FFF8DC")
    warn_fill = PatternFill("solid", fgColor="FEE2E2")
    warn_font = Font(color="DC2626", bold=True)

    ws.merge_cells("A1:L1")
    ws["A1"] = "LSA 計算器（離線版）"
    ws["A1"].font = title_font

    ws["A2"] = "月份"
    ws["B2"] = datetime.date(2026, 12, 1)
    ws["B2"].number_format = "yyyy-mm"
    ws["B2"].fill = yellow

    ws["D2"] = "基本月薪"
    ws["E2"] = 0
    ws["E2"].number_format = "#,##0"
    ws["E2"].fill = yellow

    ws["G2"] = "死鐘"
    ws["H2"] = 0
    ws["H2"].number_format = "0.00"
    ws["H2"].fill = yellow

    ws["J2"] = "保留生鐘"
    ws["K2"] = 0
    ws["K2"].number_format = "0.00"
    ws["K2"].fill = yellow
    ws["L2"] = "轉下月死鐘"
    ws["L2"].font = Font(color="64748B", size=10)

    for ref in ("A2", "B2", "D2", "E2", "G2", "H2", "J2", "K2", "L2"):
        ws[ref].border = border

    ws.merge_cells("A3:L3")
    ws["A3"] = (
        "填黃色格：改 B2 月份會自動更新日期與星期；H2 填死鐘，K2 填保留生鐘（由當月生鐘扣除並轉下月死鐘）；"
        "上班/下班入 0730、2106 或 7:30；類型 work/TO/VL/MT/CC；時段 AM/PM/custom；放取工時填實際扣減時數。"
    )
    ws["A3"].font = Font(color="888888", size=10)

    headers = [
        "日期", "星期", "上班", "下班", "類型", "時段",
        "放取工時", "有效時數", "可申領", "比例", "OT", "累計餘額",
    ]
    for i, h in enumerate(headers, 1):
        c = ws.cell(row=4, column=i, value=h)
        c.fill = hdr_fill
        c.font = hdr_font
        c.alignment = Alignment(horizontal="center")
        c.border = border

    widths = [12, 8, 10, 10, 10, 10, 10, 11, 11, 8, 8, 11]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w

    for d in range(1, 32):
        r = 4 + d
        if d == 1:
            ws.cell(row=r, column=1).value = (
                "=IF(ISNUMBER($B$2),DATE(YEAR($B$2),MONTH($B$2),1),"
                "DATE(VALUE(LEFT($B$2,4)),VALUE(MID($B$2,6,2)),1))"
            )
        else:
            ws.cell(row=r, column=1).value = (
                f'=IF(A{r-1}="","",IF(MONTH(A{r-1}+1)=MONTH($A$5),A{r-1}+1,""))'
            )
        ws.cell(row=r, column=1).number_format = "yyyy-mm-dd"
        ws.cell(row=r, column=2).value = (
            f'=IF(A{r}="","",CHOOSE(WEEKDAY(A{r},2),"一","二","三","四","五","六","日"))'
        )
        for col in (3, 4, 5, 6, 7):
            ws.cell(row=r, column=col).fill = yellow
        ws.cell(row=r, column=3).number_format = "0000"
        ws.cell(row=r, column=4).number_format = "0000"
        ws.cell(row=r, column=5).value = "work"

        # Hidden helper columns M..S (13..19) matching index.html rules
        # R (18), S (19): parsed time fractions (supports text "07:30"/"0730", Excel time fractions, and HHMM integers)
        ws.cell(row=r, column=18).value = (
            f'=IF(C{r}="","",IF(ISTEXT(C{r}),IF(ISNUMBER(FIND(":",C{r})),TIMEVALUE(C{r}),'
            f'INT(VALUE(C{r})/100)/24+MOD(VALUE(C{r}),100)/1440),'
            f'IF(C{r}<1,C{r},INT(C{r}/100)/24+MOD(C{r},100)/1440)))'
        )
        ws.cell(row=r, column=19).value = (
            f'=IF(D{r}="","",IF(ISTEXT(D{r}),IF(ISNUMBER(FIND(":",D{r})),TIMEVALUE(D{r}),'
            f'INT(VALUE(D{r})/100)/24+MOD(VALUE(D{r}),100)/1440),'
            f'IF(D{r}<1,D{r},INT(D{r}/100)/24+MOD(VALUE(D{r}),100)/1440)))'
        )
        # N (14): raw shift hours (same start/end => 0)
        ws.cell(row=r, column=14).value = (
            f'=IF(OR(A{r}="",C{r}="",D{r}="",R{r}=S{r}),0,MOD(S{r}-R{r},1)*24)'
        )
        # M (13): effective rolling 24h window start
        if d == 1:
            ws.cell(row=r, column=13).value = (
                f'=IF(OR(A{r}="",C{r}="",D{r}="",R{r}=S{r}),"",A{r}+R{r})'
            )
        else:
            ws.cell(row=r, column=13).value = (
                f'=IF(OR(A{r}="",C{r}="",D{r}="",R{r}=S{r}),"",'
                f'IF(I{r-1}="✓",MAX(A{r}+R{r},M{r-1}+1),A{r}+R{r}))'
            )
        # O (15): daily deduction hours (MT/CC/VL => 0; TO AM/PM uses G or 4.8; TO custom uses G; TO full => 9.6)
        ws.cell(row=r, column=15).value = (
            f'=IF(OR(A{r}="",E{r}="MT",E{r}="CC",E{r}="VL"),0,'
            f'IF(E{r}="TO",'
            f'IF(OR(F{r}="AM",F{r}="PM"),IF(AND(G{r}<>"",G{r}>0),G{r},4.8),'
            f'IF(F{r}="custom",MAX(0,IF(G{r}="",0,G{r})),9.6)),'
            f'MAX(0,IF(G{r}="",0,G{r}))))'
        )
        # P (16): dead balance remaining (dead-first deduction)
        if d == 1:
            ws.cell(row=r, column=16).value = f"=MAX(0,N($H$2))-MIN(MAX(0,N($H$2)),O{r})"
        else:
            ws.cell(row=r, column=16).value = f"=P{r-1}-MIN(P{r-1},O{r})"
        # Q (17): live balance remaining
        if d == 1:
            ws.cell(row=r, column=17).value = f"=K{r}-MIN(K{r},O{r}-(MAX(0,N($H$2))-P{r}))"
        else:
            ws.cell(row=r, column=17).value = f"=Q{r-1}+K{r}-MIN(Q{r-1}+K{r},O{r}-(P{r-1}-P{r}))"

        # Visible computed columns H..L
        ws.cell(row=r, column=8).value = (
            f'=IF(M{r}="",0,MAX(0,(MIN(A{r}+S{r}+IF(S{r}<R{r},1,0),M{r}+1)-M{r})*24))'
        )
        ws.cell(row=r, column=8).number_format = "0.0"

        ws.cell(row=r, column=9).value = (
            f'=IF(A{r}="","",IF(AND(H{r}>=12,'
            f'NOT(OR(AND(E{r}="TO",F{r}<>"AM",F{r}<>"PM",F{r}<>"custom"),'
            f'AND(OR(E{r}="VL",E{r}="CC"),F{r}<>"AM",F{r}<>"PM")))),"✓",""))'
        )
        ws.cell(row=r, column=10).value = (
            f'=IF(I{r}<>"✓","",IF(COUNTIF($I$5:I{r},"✓")<=10,"100%","50%"))'
        )
        # OT: excludes MT, TO, VL (including AM/PM), CC, and any day with take > 0
        ws.cell(row=r, column=11).value = (
            f'=IF(OR(A{r}="",N{r}=0,AND(G{r}<>"",G{r}>0),'
            f'E{r}="MT",E{r}="TO",E{r}="VL",E{r}="CC"),0,'
            f'INT(MAX(0,N{r}-9.6)*2+0.000001)/2)'
        )
        ws.cell(row=r, column=11).number_format = "0.0"

        ws.cell(row=r, column=12).value = f'=IF(A{r}="","",P{r}+Q{r})'
        ws.cell(row=r, column=12).number_format = "0.00"

        for col in range(1, 13):
            ws.cell(row=r, column=col).border = border

    for hidden_col in ("M", "N", "O", "P", "Q", "R", "S"):
        ws.column_dimensions[hidden_col].hidden = True

    ws.freeze_panes = "A5"

    rule = CellIsRule(
        operator="greaterThan",
        formula=["59.5"],
        fill=warn_fill,
        font=warn_font,
    )
    ws.conditional_formatting.add("L5:L35", rule)
    ws.conditional_formatting.add("C45", rule)

    labels = [
        ("LSA 次數", '=COUNTIF(I5:I35,"✓")', "0"),
        ("全額次數", '=COUNTIF(J5:J35,"100%")', "0"),
        ("半額次數", '=COUNTIF(J5:J35,"50%")', "0"),
        ("LSA 金額", '=COUNTIF(J5:J35,"100%")*152+COUNTIF(J5:J35,"50%")*76', "#,##0"),
        ("生鐘（可計超時金）", "=MAX(0,Q35-MIN(MAX(0,N($K$2)),MAX(0,Q35)))", "0.00"),
        ("固定餘額（死鐘）", "=P35", "0.00"),
        ("超時金", "=MAX(0,INT(C41*E2/175))", "#,##0"),
        ("總收入（超時+LSA+月薪）", "=C43+C40+E2", "#,##0"),
        ("總餘額（死+生，>59.5警告）", "=P35+Q35", "0.00"),
        ("下月承前死鐘（死鐘+保留）", "=P35+MIN(MAX(0,N($K$2)),MAX(0,Q35))", "0.00"),
    ]
    start_row = 37
    for i, (lab, formula, num_fmt) in enumerate(labels):
        row_idx = start_row + i
        ws.cell(row=row_idx, column=1, value=lab).font = Font(bold=True)
        c = ws.cell(row=row_idx, column=3, value=formula)
        c.font = Font(bold=True, size=12)
        c.number_format = num_fmt

    ws2 = wb.create_sheet("說明")
    notes = [
        "LSA 離線計算機說明",
        "",
        "1. 修改 B2 月份會自動重算 A5:A35 日期與星期；填寫 E2 基本月薪、H2 死鐘、K2 保留生鐘（預設 0，不含個人資料）。",
        "2. 黃色格輸入上班／下班時間：支援 0730、2106、文字 07:30 或 Excel 時間 7:30；上下班相同時間計為 0 小時（跨午夜需不同時間）。",
        "3. 類型支援 work（上班）、TO（補休）、VL（年假）、MT（醫療）、CC（育兒假）；時段支援 AM、PM、custom 或留空（全日）。",
        "4. LSA 規則：以滾動 24 小時窗口由有效起計時間計算，有效時數滿 12 小時即可申領；首 10 次全額 $152，其後半額 $76。TO/VL/CC 全日不可申領。",
        "5. OT 規則：每日超過 9 小時 36 分部分，以半小時為單位向下取整；放取工時 > 0 或類型為 MT／TO／VL（含半日）／CC 當日不賺 OT（與網站一致）。",
        "6. 扣減規則：放取／TO 先扣死鐘，不足再扣生鐘；TO 全日扣 9.6 小時、TO AM/PM 依放取工時扣減（留空預設 4.8 小時）；VL／MT／CC 不扣。",
        "7. 保留生鐘（K2）：從當月生鐘餘額扣除（最多扣至當月生鐘餘額），成為下一個月的死鐘（C46），不會變成當月超時金。",
        "8. 超時金 = 可計超時金生鐘（C41） × 基本月薪 ÷ 175（向下取整，扣除保留生鐘後計算，與網站一致）；總收入 = 超時金 + LSA 金額 + 基本月薪。",
        "9. 總餘額（L5:L35 與 C45）為死鐘 + 未扣保留前生鐘，超過 59.5 小時會自動顯示紅色警告。完全離線免登入，改完請另存新檔保留每月紀錄。",
    ]
    for i, note in enumerate(notes, 1):
        ws2.cell(row=i, column=1, value=note)
    ws2.column_dimensions["A"].width = 104
    ws2["A1"].font = title_font

    out_path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(str(out_path))
    print(f"saved: {out_path}")


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent / "public" / "LSA離線計算機.xlsx"
    build_workbook(target)
