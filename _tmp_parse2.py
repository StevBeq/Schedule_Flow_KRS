import re, io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
lines=open('_tmp/gasal_table.txt',encoding='utf-8',errors='replace').read().replace(chr(13),'').split(chr(10))
def cols_of(i):
    c=[m.start() for m in re.finditer(r'\d', lines[i])]
    return c if len(c)==20 else None
hdr=[]
for i,l in enumerate(lines):
    c=cols_of(i)
    if c: hdr.append((i,c))
DAYS='Senin Selasa Rabu Kamis Jumat'.split()
bounds=[h[0] for h in hdr]+[len(lines)]
for pi,(h,c) in enumerate(hdr):
    print('### page',pi+1)
    cur=None
    for l in lines[h:bounds[pi+1]]:
        m=re.match(r'^([A-Z]{2}\d{4})\s+(.*?)\s{2,}', l)
        if m: cur=(m.group(1), m.group(2)[:38])
        if not cur: continue
        for mm in re.finditer('V', l):
            v=mm.start()
            if v and l[v-1].isalnum(): continue
            if v+1<len(l) and l[v+1].isalnum(): continue
            d=[abs(x-v) for x in c]
            k=min(range(20), key=lambda k: d[k])
            print('  ', cur[0], cur[1].ljust(38), '->', DAYS[k//4], 'S%d'%(k%4+1), 'off',v,'dist',d[k])