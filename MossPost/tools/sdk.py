import subprocess,zipfile,concurrent.futures as cf,os
from pathlib import Path
sdk=Path(__file__).resolve().parents[1]/'.sdk'
sdk.mkdir(exist_ok=True)
os.chdir(sdk)
def part(args):
    name,total,start=args
    end=min(total,start+1000000)-1
    p=Path(name+'.'+str(start))
    for _ in range(5):
        if p.exists() and p.stat().st_size==end-start+1:return p
        subprocess.run(['curl.exe','-fsSL','--max-time','60','--range',f'{start}-{end}','https://dl.google.com/android/repository/'+name,'-o',str(p)])
    if p.stat().st_size!=end-start+1:raise IOError(p)
    return p
with cf.ThreadPoolExecutor(10) as pool:
    for name,size in [('platform-35_r02.zip',64273788),('build-tools_r35_windows.zip',59878107),('platform-tools-latest-windows.zip',0)]:
        if not size:
            hdr=subprocess.check_output(['curl.exe','-fsSIL','https://dl.google.com/android/repository/'+name]).decode()
            size=int(next(l.split(':')[1] for l in hdr.splitlines() if l.lower().startswith('content-length:')))
        chunks=list(pool.map(part,[(name,size,i) for i in range(0,size,1000000)]))
        with open(name,'wb') as f:
            for p in chunks:f.write(p.read_bytes())
        with zipfile.ZipFile(name) as z:z.extractall()
        print('Extracted',name,flush=True)
