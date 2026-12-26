"""Offline, vector A4 summaries for saved BalanceLab experiments."""
from io import BytesIO
from pathlib import Path
from threading import Lock
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor

_lock = Lock()
paper, ink, muted, red, green, rule = '#FAF8F2','#21201D','#656055','#AC3728','#206659','#DAD4C8'
names = dict(clock='通关时间（秒）',wallet='结余金币',peak='最慢关耗时（秒）',rank='强化等级',
             spread='策略极差',length='长度',speed='速度',caught='摄食数',turn='转向系数',
             winRate='战斗胜率（%）',bossRate='首领胜率（%）',normalRate='普通关胜率（%）',
             attempts='尝试次数',calendar='日历耗时（秒）',seconds='末关耗时（秒）',
             configured='项目策略',online='持续在线',daily='每天一次',frequent='每天六次',reverse='反向强化',
             rewardScale='奖励倍率',costScale='价格倍率',idle='补给',reward='通关奖励',value='食物价值')

def fmt(x):
    if x is None:
        return '—'
    return f'{x:,.3f}'.rstrip('0').rstrip('.')

def render_pdf(result, key):
    with _lock:
        if 'Noto' not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont('Noto',str(Path('web/fonts/NotoSansSC.ttf'))))
        return _draw(result, key)

def _draw(r, key):
    stream=BytesIO()
    pdf=Canvas(stream,pagesize=(595,842))
    cfg=r['config']
    title=cfg.get('model',{}).get('name') or {'meridian':'子午线 · 星海重制版','snake':'深渊游蛇'}.get(cfg['game'],'数值工坊')
    pdf.setTitle('BalanceLab · '+title)
    def text(x,y,value,size=10,color=ink,width=505,right=False):
        value=' '.join(str(value).split())[:240]
        if pdfmetrics.stringWidth(value,'Noto',size)>width:
            while value and pdfmetrics.stringWidth(value+'…','Noto',size)>width:
                value=value[:-1]
            value+='…'
        pdf.setFillColor(HexColor(color))
        pdf.setFont('Noto',size)
        (pdf.drawRightString if right else pdf.drawString)(x,842-y,value)
    def line(y,x=44,end=551,color=rule,weight=.65):
        pdf.setStrokeColor(HexColor(color))
        pdf.setLineWidth(weight)
        pdf.line(x,842-y,end,842-y)
    def page(label,num):
        pdf.setFillColor(HexColor(paper))
        pdf.rect(0,0,595,842,stroke=0,fill=1)
        text(44,46,'BalanceLab   /   数值工坊',13,red)
        text(551,46,label,10,muted,right=True)
        line(60,color=ink,weight=1.2)
        text(44,103,title,24)
        text(44,128,f"共 {cfg['n']} {'次遭遇' if cfg['game']=='snake' else '关'}   /   起始种子 {cfg['seed']}   /   {r['runs']:,} 条模拟路线   /   用时 {fmt(r['seconds'])} 秒",10,muted)
        line(789)
        text(44,810,'实验编号  '+key+'    ·    自动模拟数据，未使用真实玩家记录',9,muted)
        text(551,810,f'{num:02d}',10,red,right=True)
    def row(y,values,edges,head=False):
        for i,val in enumerate(values):
            x=44 if not i else edges[i]
            width=(edges[i]-edges[i-1]-10) if i else edges[0]-44
            text(x,y,val,9 if head else 10,muted if head else ink,width,i>0)
        line(y+9)
    if cfg.get('batch'):
        page('批量仿真   /   策略对比',1)
        text(44,176,'各策略通关率',16)
        groups=list(r['groups'].items())
        for i,(k,g) in enumerate(groups):
            y=214+i*37
            rate=g['completed']/g['samples']
            text(44,y,names.get(k,k),10,width=83)
            line(y-4,135,486,rule,9)
            if rate:line(y-4,135,135+351*rate,green,9)
            text(551,y,fmt(100*rate)+'%',10,green,right=True)
        text(44,425,'通关耗时与最长停滞',16)
        edges=[132,220,302,363,425,487,551]
        row(462,['策略','通关 / 总数','战斗胜率','P10','P50','P90','最长停滞'],edges,True)
        for i,(k,g) in enumerate(groups):
            row(495+i*34,[names.get(k,k),f"{g['completed']}/{g['samples']}",fmt(g['winRate'])+'%' if g['winRate']!=None else '—',*[fmt(x) for x in (g['quantiles'] or [None]*3)],fmt(g['maxGap'])],edges)
        text(44,701,'如何阅读',13,red)
        text(44,726,'时间单位为秒。P50 为中位数，P90 表示九成已通关路线在该时间内完成。')
        text(44,748,'未通关路线计入通关率分母，不计入耗时分位数。战斗胜率排除中断场次。')
    else:
        a,b=r['checks']['unseen']
        snake=cfg['game']=='snake'
        main='length' if snake else 'clock'
        unit='长度' if snake else '通关耗时'
        page('方案对照   /   新种子复测',1)
        x,z=a['metrics'][main],b['metrics'][main]
        delta=z-x
        text(44,176,unit+('增加' if delta>0 else '减少' if delta<0 else '不变')+(' '+fmt(abs(delta))+('' if snake else ' 秒') if delta else ''),20,ink)
        text(44,201,f"方案 #{r['best']}   /   {cfg['algorithm']}   /   {len(a['raw'])} 组配对复测   /   "+('满足复测约束' if b['valid'] else '有复测约束未满足'),10,muted)
        keys=list(dict.fromkeys([main,*cfg['objectives'],*b['metrics']]))[:6]
        edges=[190,303,423,551]
        row(236,['复测均值','原始方案','候选方案','差值'],edges,True)
        for i,k in enumerate(keys):
            v,w=a['metrics'][k],b['metrics'][k]
            row(263+i*26,[names.get(k,k),fmt(v),fmt(w),('+' if w>v else '')+fmt(w-v)],edges)
        field='length' if snake else 'seconds'
        curves=[[point[field] for point in t['curve']] for t in (a,b)]
        text(44,444,'各次遭遇后的长度' if snake else '单关平均耗时（秒）',15)
        text(416,444,'原始方案',10,muted)
        text(495,444,'候选方案',10,red)
        top=max(max(c) for c in curves) or 1
        for j in range(5):
            y=620-j*36
            line(y,100)
            text(91,y+3,fmt(top*j/4),8,muted,49,True)
        for c,color in zip(curves,[muted,red]):
            pdf.setStrokeColor(HexColor(color))
            pdf.setLineWidth(1.4)
            path=pdf.beginPath()
            for i,v in enumerate(c):
                px,py=100+451*i/max(1,len(c)-1),222+144*v/top
                (path.moveTo if i==0 else path.lineTo)(px,py)
                if len(c)==1:pdf.circle(px,py,2)
            pdf.drawPath(path)
        n=len(curves[0])
        for j in sorted({round(i*(n-1)/min(n-1 or 1,5)) for i in range(min(n,6))}):
            text(100+451*j/max(1,n-1),639,j+1,8,muted,right=True)
        diffs=sorted(((v-u,i+1) for i,(u,v) in enumerate(zip(*curves))),reverse=True)
        if snake:
            text(44,694,'长度差异最大的事件',14,red)
            d,i=max(diffs,key=lambda x:abs(x[0]))
            text(44,722,f'第 {i} 次遭遇，候选与原始方案的长度差为 {fmt(d)}。')
        else:
            slow=[(d,i) for d,i in diffs if d>1e-8]
            text(44,694,f'{len(slow)} 关平均耗时增加',14,red if slow else green)
            text(44,722,'   /   '.join(f'第 {i} 关 +{fmt(d)} 秒' for d,i in slow[:4]) or '本轮配对复测中，各关平均耗时均未增加。')
        text(44,753,'曲线按复测样本取平均值。逐关差异只反映当前配置、策略和随机种子下的表现。',9,muted)
        pdf.showPage()
        page('调参明细   /   目标与倍率',2)
        text(44,170,'目标与复测结果',15)
        row(200,['指标','目标','搜索均值','复测均值'],edges,True)
        for i,(k,(target,_)) in enumerate(cfg['objectives'].items()):
            mode=cfg.get('clockMode','exact') if k=='clock' else 'exact'
            goal={'max':'≤ ','min':'≥ ','exact':'接近 ','range':fmt(cfg.get('clockLower'))+' – '}[mode]+fmt(target)
            row(226+26*i,[names.get(k,k),goal,fmt(r['chosen']['metrics'][k]),fmt(b['metrics'][k])],edges)
        text(44,383,'候选参数',15)
        text(551,383,'倍率 1 表示原值',9,muted,right=True)
        row(411,['参数','下界','上界','采用倍率'],edges,True)
        for i,(k,v) in enumerate(r['chosen']['params'].items()):
            row(437+24*i,[names.get(k,k),*map(fmt,cfg['ranges'][k]),f'{v:.6g}'],edges)
        text(44,748,'复测策略   /   '+'、'.join(names.get(k,k) for k in cfg['policies']),10,muted)
    pdf.save()
    return stream.getvalue()
