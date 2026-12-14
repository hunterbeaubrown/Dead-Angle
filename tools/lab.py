"""lab.py: runs the game in an invisible Edge window of its own and lets a test script drive it.
   python tools/lab.py "await trial(['city'])"            -> prints what the script returns
   python tools/lab.py job.js [--root other/copy] [--t 120]
   Inside a job: everything from tools/*.js is loaded; await shot('name') saves the picture to <out>/name.jpg; log(x) prints at once."""
import sys, os, json, threading, subprocess, tempfile, time, shutil, http.server, urllib.parse
A = sys.argv[1:]; opt = lambda k, d: A[A.index(k) + 1] if k in A else d
ROOT = os.path.abspath(opt('--root', os.path.join(os.path.dirname(__file__), '..'))); OUT = opt('--out', os.path.join(tempfile.gettempdir(), 'da-lab')); LIMIT = float(opt('--t', 150)); SIZE = opt('--size', '1920,1080')
JOB = open(A[0], encoding='utf8').read() if os.path.exists(A[0]) else A[0]
if not JOB.strip().startswith('//') and ';' not in JOB and 'return' not in JOB: JOB = 'return ' + JOB
os.makedirs(OUT, exist_ok=True); done = threading.Event(); HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
WRAP = """<script>addEventListener('load',async()=>{const post=(u,b)=>fetch(u,{method:'POST',body:b});window.log=x=>post('/log',typeof x==='string'?x:JSON.stringify(x));
window.shot=async(n,w=1280,h=720,src)=>{const c=src||document.getElementById('c'),o=document.createElement('canvas');o.width=w;o.height=h;if(!src)Game.draw(1/60);o.getContext('2d').drawImage(c,0,0,w,h);const b=await new Promise(r=>o.toBlob(r,'image/jpeg',.9));await post('/save?n='+n+'.jpg',b)};
try{await new Promise(r=>setTimeout(r,1500));(0,eval)(await (await fetch('/tools/up.js')).text());await setUp();const r=await (async()=>{%s
})();await post('/done',JSON.stringify({r,err:[...__early,...window.__err]}))}catch(e){await post('/done',JSON.stringify({fail:String(e),stack:String(e.stack).slice(0,900),err:[...__early,...(window.__err||[])]}))}})</script>"""
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        p = urllib.parse.unquote(self.path.split('?')[0]).lstrip('/') or 'index.html'; base = HERE if p.startswith('tools/') else ROOT; f = os.path.abspath(os.path.join(base, p))
        if not os.path.isfile(f): self.send_response(404); self.end_headers(); return
        b = open(f, 'rb').read()
        if p == 'index.html': b = b.replace(b'<head>', b"<head><script>window.__early=[];addEventListener('error',e=>__early.push(e.message+' '+e.filename.split('/').pop()+':'+e.lineno),true);{const c=console.error;console.error=(...a)=>{__early.push(a.join(' ').slice(0,600));c(...a)}}</script>", 1) + (WRAP % JOB).encode()
        self.send_response(200); self.send_header('Content-Type', 'text/javascript; charset=utf-8' if f.endswith('.js') else 'text/html; charset=utf-8' if f.endswith('.html') else 'application/octet-stream'); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        b = self.rfile.read(int(self.headers.get('Content-Length', 0))); u = urllib.parse.urlparse(self.path); self.send_response(200); self.end_headers()
        if u.path == '/save': open(os.path.join(OUT, os.path.basename(urllib.parse.parse_qs(u.query)['n'][0])), 'wb').write(b)
        else: sys.stdout.buffer.write(b + b'\n'); sys.stdout.flush()
        if u.path == '/done': done.set()
http.server.ThreadingHTTPServer.request_queue_size = 128
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); prof = tempfile.mkdtemp(prefix='da-lab-')
edge = next(p for p in [os.path.expandvars(r'%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe'), os.path.expandvars(r'%ProgramFiles%\Microsoft\Edge\Application\msedge.exe')] if os.path.exists(p))
pr = subprocess.Popen([edge, '--headless=new', '--user-data-dir=' + prof, '--no-first-run', '--disable-extensions', '--disable-sync', '--mute-audio', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required', '--window-size=' + SIZE, 'http://127.0.0.1:%d/' % srv.server_port], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
if not done.wait(LIMIT): print('TIMEOUT')
subprocess.run(['taskkill', '/T', '/F', '/PID', str(pr.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.6); shutil.rmtree(prof, ignore_errors=True)
