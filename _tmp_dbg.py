import re, io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
lines=open('_tmp/gasal_table.txt',encoding='utf-8',errors='replace').read().replace(chr(13),'').split(chr(10))
cols=[m.start() for m in re.finditer(r'\d', lines[73])]
print('cols page2:', cols)
print('day labels:', [(i//4, 'Senin Selasa Rabu Kamis Jumat'.split()[i//4], i%4+1, cols[i]) for i in range(20)])
for idx in (109,113,102,105):
    l=lines[idx]
    vs=[m.start() for m in re.finditer('V', l)]
    print(idx, 'V at', vs, '| context:', l[max(0,vs[0]-40):vs[0]+3] if vs else '')
    for v in vs:
        best=min(range(20), key=lambda k: abs(cols[k]-v))
        print('   ->', 'Senin Selasa Rabu Kamis Jumat'.split()[best//4], 'sesi', best%4+1, 'dist', abs(cols[best]-v))