# adds the shadows from Painty's Demon Compendium (tools/shadowpack/data/*.json, Korean, DB.shadows format) to DB.shadows in index.html.
# re-runnable: an entry whose English name (the last "(...)" of name) is already in DB.shadows is skipped.
# usage: python -I -X utf8 tools/shadowpack/shadowpack_apply.py index.html
import sys,pathlib,json,re,time
p=pathlib.Path(sys.argv[1]);D=pathlib.Path(__file__).parent/'data'
t=p.read_text('utf-8')
S='shadows:[';E='],appendix:['
i=t.index(S)+len(S);j=t.index(E,i)
eng=lambda n:(re.findall(r'\(([^()]*)\)\s*$',n) or [n])[-1].strip().lower()
have={eng(n) for n in re.findall(r'\{name:"((?:[^"\\]|\\.)*)",power:',t[i:j])}
SUB=('참격','타격','관통','총격')
def fixq(q):# "공격(물리, 타격, ..." -> "공격(타격, ..." so the attack takes the physical sub-type as its element
    return re.sub(r'공격\(물리, ('+'|'.join(SUB)+r')(?=[,)])',r'공격(\1',q)
s=lambda v:json.dumps(v,ensure_ascii=False)
def lit(v):
    if isinstance(v,dict):return '{'+','.join(f'{k}:{lit(x)}' for k,x in v.items())+'}'
    if isinstance(v,list):return '['+','.join(lit(x) for x in v)+']'
    if v is None:return 'null'
    if isinstance(v,bool):return 'true' if v else 'false'
    return s(v)
add=[];skip=[]
for f in sorted(D.glob('*.json')):
    for e in json.loads(f.read_text('utf-8')):
        k=eng(e['name'])
        if k in have:skip.append(e['name']);continue
        for pt in e['parts']:pt['q']=fixq(pt['q'])
        have.add(k);add.append(lit(e))
if add:t=t[:j]+','+','.join(add)+t[j:]
for n in range(20):# the file can be briefly locked while a preview server reads it (Errno 22)
    try:p.write_text(t,'utf-8');break
    except OSError:time.sleep(.5)
else:raise SystemExit('write failed')
print(f'added {len(add)}, skipped {len(skip)} (already there)')
