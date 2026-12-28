import numpy as np
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'www/assets'
def clamp(x):
    return np.clip(x,0,1)
def smooth(x):
    t=clamp(x)
    return t*t*(3-2*t)
def path(y):
    return np.sin((y+9)*.225)*2.48*smooth((np.abs(y-5)-3)/4)
def creek(x):
    return 5+.66*np.sin(x*.68)
def elev(x,y):
    d=np.abs(x-path(y))
    r=np.abs(y-creek(x))
    hills=.36*np.sin(.43*x+.18*y)+.27*np.sin(.68*x-.62*y)+.16*np.sin(1.7*x+.8*y)+.095*np.sin(2*x-1.8*y)
    road=.18*np.sin(y*.48)+.07*np.cos(y*.85)+.012*np.sin(3*x+2*y)+.013*np.sin(6*x-4*y)
    h=road+smooth((d-1.38)/3.8)*(.88+hills)+smooth((d-5)/7)*1.5
    return h*smooth((r-1.9)/2.5)-.85*smooth((2.65-r)/1.35)
if __name__=='__main__':
    from PIL import Image
    from scipy.ndimage import gaussian_filter
    W=1536
    y,x=np.mgrid[40:-16:complex(2*W),-14:14:complex(W)].astype('f')
    rng=np.random.default_rng(72)
    def n(s):
        z=gaussian_filter(rng.standard_normal(x.shape,dtype='f'),s)
        return z/z.std()
    a,b,c,e,f,g=[n(i) for i in (0,.7,2,6,18,60)]
    d=np.abs(x-path(y)+.03*e+.024*c+.066*f)
    r=np.abs(y-creek(x))
    edge=smooth((d-1.4+.06*c+.12*e+.1*f+.09*b)/.57)
    bank=smooth((3.55-r+.12*e+.13*c)/1.35)
    track=np.exp(-((d-.53)/.15)**2)*.85
    pebbles=smooth((c+.28*b-1.28)*2)
    light=1+.06*a+.086*b+.065*c+.07*e+.06*f+.05*g
    road=(1-.22*track+.15*pebbles)*light
    moss=(light+.06*b+.065*e+.085*c)*(1-.08*bank)
    rgb=lambda v:np.asarray(v,dtype='f')
    tex=road[:,:,None]*rgb([177,127,79])+pebbles[:,:,None]*rgb([1,7,13])
    tex+=(moss[:,:,None]*rgb([101,131,39])+f[:,:,None]*rgb([14,6,-3])-tex)*edge[:,:,None]
    tex+=(light[:,:,None]*rgb([85,74,52])-tex)*bank[:,:,None]
    def save(name,data):
        Image.fromarray(np.clip(data,0,255).astype('uint8')).save(out/(name+'.jpg'),quality=94,subsampling=0)
    save('soil',tex)
    h=(a*.08+b*.21+c*.28+e*.55)*(1+edge*1.4)+.63*pebbles-.55*track+1.25*edge
    dy,dx=np.gradient(h)
    v=np.stack([-dx,dy,np.ones_like(dx)],-1)
    save('relief',127.5+127.5*v/np.linalg.norm(v,axis=-1,keepdims=True))
    x=x[:512,:512]
    def tile(s):
        z=gaussian_filter(rng.standard_normal(x.shape,dtype='f'),s,mode='wrap')
        return z/z.std()
    save('grain',np.stack([128+27*tile(.35)+18*tile(2)+14*tile(6),128+31*tile(4)+18*tile(13)+16*tile(1),128+42*tile(23)+19*tile(6)+16*tile(2)],-1))
