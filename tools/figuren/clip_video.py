"""Trainer-Clips fuer die App verpacken: Einzelbilder (f_NN.webp / squat_NNN.webp + meta.json) -> clip.bin + meta.json.
H.264 (laeuft auf Android, iPhone und PC), oben Farbe, darunter die Freistellungsmaske. Gelesen wird es in render/clip-store.ts.
python clip_video.py <quelle, z. B. .../renders/lukas> <ziel> [teil/teile]"""
import sys,os,glob,json,io,base64,numpy as np,cv2,av
from PIL import Image
CRF='21'
def bild(f):
    a=np.asarray(Image.open(f).convert('RGBA')).astype('float32'); al=a[...,3:]/255; c=a[...,:3]
    # Farbe ueber den Rand hinaus fortsetzen, sonst zieht die Kompression Hintergrund in die Kante
    aus=np.zeros_like(c); rest=np.ones_like(al)
    for s in (2,6,20):
        w=cv2.GaussianBlur(al,(0,0),s)[...,None]; b=cv2.GaussianBlur(c*al,(0,0),s)/np.maximum(w,1e-4); k=np.clip(w*20,0,1)*rest; aus+=b*k; rest-=k
    aus+=60*rest; k=np.clip(al*4,0,1); return c*k+aus*(1-k),a[...,3]
def packe(quelle,ziel):
    m=json.load(open(quelle+'/meta.json')); kniebeuge=os.path.exists(quelle+'/squat_000.webp')
    fs=[f'{quelle}/squat_{i:03d}.webp' if kniebeuge else f'{quelle}/f_{i:02d}.webp' for i in m['frames']]
    w,h=Image.open(fs[0]).size; W=(w+15)//16*16; H=(h+8+15)//16*16       # 8 Zeilen Luft zwischen Farbe und Maske
    puffer=io.BytesIO(); o=av.open(puffer,'w',format='mp4'); s=o.add_stream('libx264',rate=30); s.width,s.height=W,2*H; s.pix_fmt='yuv420p'; c=s.codec_context
    c.gop_size=999; c.max_b_frames=3; c.thread_count=2; c.color_primaries=c.color_trc=c.colorspace=1; c.color_range=1; s.options={'crf':CRF,'preset':'slow','profile':'high','sc_threshold':'0','aq-mode':'1'}
    for f in fs:
        farbe,maske=bild(f); v=np.zeros((2*H,W,3),'float32'); rand=((0,H-h),(0,W-w))
        v[:H]=np.pad(farbe,rand+((0,0),),mode='edge'); v[H:]=np.pad(maske,rand)[...,None]
        fr=av.VideoFrame.from_ndarray(np.ascontiguousarray((v+.5).clip(0,255).astype('uint8')),'rgb24').reformat(format='yuv420p',src_colorspace='ITU709',dst_colorspace='ITU709',dst_color_range='MPEG')
        for p in s.encode(fr): o.mux(p)
    for p in s.encode(): o.mux(p)
    o.close(); puffer.seek(0); e=av.open(puffer); q=e.streams.video[0]; K=[p for p in e.demux(q) if p.size]; P=[bytes(p) for p in K]; z=sorted(p.pts for p in K); folge=[z.index(p.pts) for p in K]; d=bytes(q.codec_context.extradata); assert len(P)==len(fs) and d[0]==1
    m['size']=[w,h] if [round(x) for x in m['size']]==[w,h] else m['size']; m['video']=dict(codec='avc1.%02x%02x%02x'%tuple(d[1:4]),desc=base64.b64encode(d).decode(),size=[W,2*H],mask=H,bytes=[len(x) for x in P],order=folge)
    os.makedirs(ziel,exist_ok=True); open(ziel+'/clip.bin','wb').write(b''.join(P)); json.dump(m,open(ziel+'/meta.json','w'),separators=(',',':')); return sum(map(os.path.getsize,fs)),sum(map(len,P))
if __name__=='__main__':
    q,z=[x.replace('\\','/').rstrip('/') for x in sys.argv[1:3]]; t=[int(x) for x in (sys.argv[3] if len(sys.argv)>3 else '0/1').split('/')]; S=[0,0]
    D=sorted(os.path.dirname(x).replace('\\','/') for x in glob.glob(q+'/**/meta.json',recursive=True))
    for i,d in enumerate(D):
        n=d[len(q):]
        if i%t[1]!=t[0] or os.path.exists(z+n+'/clip.bin'): continue
        a,b=packe(d,z+n); S[0]+=a; S[1]+=b
    print(f'{S[0]/1e6:.1f} MB -> {S[1]/1e6:.1f} MB')
