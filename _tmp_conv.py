import io,sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
import glob
for f in ['_tmp/laporan.txt','_tmp/gasal.txt','_tmp/genap.txt']:
    b=open(f,'rb').read()
    for enc in ['utf-8','utf-16','cp1252','latin-1']:
        try:
            s=b.decode(enc); break
        except Exception: pass
    open(f.replace('.txt','_u8.txt'),'w',encoding='utf-8').write(s)
    print(f,'->',enc,len(s))