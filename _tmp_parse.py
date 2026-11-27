import re, io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
text = open('_tmp/gasal_table.txt', encoding='utf-8', errors='replace').read().replace('\r','')
lines = text.split('\n')

def session_cols(line):
    digs = [(m.start(), m.group()) for m in re.finditer(r'\d', line)]
    # need exactly 20 consecutive digits
    if len(digs) != 20: return None
    if [d[1] for d in digs] != list('12341234123412341234'): return None
    return [d[0] for d in digs]

# index of pages: find all session column lines
col_lines = []
for i,l in enumerate(lines):
    c = session_cols(l)
    if c: col_lines.append((i,c))
print('session header lines at', [(i) for i,_ in col_lines])

DAYS=['Senin','Selasa','Rabu','Kamis','Jumat']
def resolve(pos, cols):
    best = min(range(len(cols)), key=lambda k: abs(cols[k]-pos))
    return DAYS[best//4], (best%4)+1, abs(cols[best]-pos)

# for each page: header idx .. next header
bounds = [c[0] for c in col_lines] + [len(lines)]
for pi in range(len(col_lines)):
    hdr, cols = col_lines[pi]
    start, end = hdr, bounds[pi+1]
    print('=== PAGE', pi+1, 'lines', start, end)
    cur = None
    for l in lines[start:end]:
        m = re.match(r'^([A-Z]{2}\d{4})\s+(.*)$', l)
        if m:
            cur = [m.group(1), m.group(2)[:60].strip(), []]
            # V on same line
        if cur is None: continue
        for v in [mm.start() for mm in re.finditer('V', l)]:
            # skip if part of a word (letters around)
            if v>0 and (l[v-1].isalnum()): continue
            if v+1<len(l) and l[v+1].isalnum(): continue
            day, ses, dist = resolve(v, cols)
            if dist <= 6:
                cur[2].append((day,ses,dist,v))
        if cur and not cur[2]:
            pass
        # print when we collected
        if cur and cur[2] and (l is lines[end-1]):
            pass
    # second pass print
    cur=None; rows=[]
    for l in lines[start:end]:
        m = re.match(r'^([A-Z]{2}\d{4})\s+(.*)$', l)
        if m:
            cur = {'code':m.group(1),'name':m.group(2)[:55].strip(),'slots':[]}
            rows.append(cur)
        if cur is None: continue
        for v in [mm.start() for mm in re.finditer('V', l)]:
            if v>0 and l[v-1].isalnum(): continue
            if v+1<len(l) and l[v+1].isalnum(): continue
            day, ses, dist = resolve(v, cols)
            if dist <= 8: cur['slots'].append((day,ses))
    for r in rows:
        print(r['code'], '|', r['name'], '=>', r['slots'])