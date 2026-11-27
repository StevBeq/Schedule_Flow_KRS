import io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
from pypdf import PdfReader
f=r'C:\\Users\\NHQME\\.deepai-code\\userdata\\attachments\\95f1314b-b277-412b-9dfc-e08a63d7c56e-b54814b9-3efe-4c95-89de-202889ed915c-pdf.pdf'
r=PdfReader(f)
for pi in [1]:
    pg=r.pages[pi]
    chunks=[]
    def visit(text, cm, tm, fd, fs):
        if text.strip():
            chunks.append((round(tm[4],1), round(tm[5],1), text.strip()))
    pg.extract_text(visitor_text=visit)
    # find day headers
    days=['Senin','Selasa','Rabu','Kamis','Jumat']
    print('page', pi+1, 'chunks', len(chunks))
    for x,y,t in chunks[:40]:
        print(x,y,repr(t[:40]))