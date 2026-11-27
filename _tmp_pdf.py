import sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
from pypdf import PdfReader
files = {
 'GENAP_2025_2026': r'C:\Users\NHQME\.deepai-code\userdata\attachments\95f1314b-b277-412b-9dfc-e08a63d7c56e-5f0e4c4f-8908-4383-8f3e-9f3a7248c188-pdf.pdf',
 'GASAL_2026_2027': r'C:\Users\NHQME\.deepai-code\userdata\attachments\95f1314b-b277-412b-9dfc-e08a63d7c56e-b54814b9-3efe-4c95-89de-202889ed915c-pdf.pdf',
 'LAPORAN_SIM': r'C:\Users\NHQME\.deepai-code\userdata\attachments\95f1314b-b277-412b-9dfc-e08a63d7c56e-dd48d613-b162-46fa-8293-078ac42e248d-pdf.pdf',
}
for k,f in files.items():
    r = PdfReader(f)
    print('=====', k, 'pages:', len(r.pages))
    for i,p in enumerate(r.pages[:3]):
        t = p.extract_text() or ''
        print('--- page', i+1, 'chars', len(t))
        print(t[:1200])