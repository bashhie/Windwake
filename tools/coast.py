"""Build a logarithmic HDR horizon from Kloppenheim 06 Pure Sky (CC0, Poly Haven).
Use Python with OpenCV and numpy. First argument: 8k Radiance file.
"""
import sys
import cv2 as cv
import numpy as np

width = 7168
R = width/(2*np.pi)
H = width//4
src = cv.imread(sys.argv[1],-1)[:2048,:,::-1]
im = cv.resize(np.roll(src,round(4096-5016-.52*8192/(2*np.pi)),axis=1),(width,H),interpolation=cv.INTER_AREA)
del src
a = (np.arange(width,dtype='f')-width/2)/R
h = (H-np.arange(H,dtype='f'))[:,None]/R
sun = np.exp(-((a+.52)**2+(h-.081)**2)*4.)
warm = np.exp(-h*5) + .42*sun
lum = im.mean(axis=2)
im = (im/1.65)**1.52 * .277
im[:,:,0] *= .79 + .94*warm
im[:,:,1] *= .95 + .11*warm
im[:,:,2] *= 1.15 - .56*warm
im += (np.exp(-h*11)*(.32+.65*sun))[:,:,None]*np.float32([.85,.36,.115])
im += (sun*np.minimum(1,lum*.2))[:,:,None]*np.float32([.65,.185,.043])

# Project a series of ridged heightfields into the distant environment, back to front.
random = np.random.default_rng(311)
def ridge(start,peaks,fog,colour,rough):
    X = a[start:]; n = len(X); rows = 310
    def noise(size):
        return cv.resize(random.normal(size=(max(2,int(rows/size)),max(2,int(n/size)))).astype('f'),(n,rows),interpolation=cv.INTER_CUBIC)
    base = np.interp(X,*zip(*peaks))
    slope = np.linspace(0,1,rows)[:,None]
    warp = noise(61)*23+noise(22)*6
    z = np.zeros((rows,n))
    for s in [100,50,25,12,6,3,1.5]:
        sheet = noise(s)
        folded = cv.remap(sheet,(np.arange(n,dtype='f')+warp).astype('f'),(np.arange(rows,dtype='f')[:,None]+warp*.3).astype('f'),cv.INTER_LINEAR,borderMode=cv.BORDER_REFLECT)
        z += (.72-np.abs(folded))*s**.81
    z = base*R*(1.07-1.35*slope**1.75) + rough*z*np.minimum(1,np.maximum(base,0)*19+.09)
    dy,dx=np.gradient(z)
    normal_len = np.sqrt(dx*dx+dy*dy+1)
    light = np.clip((dx*.91+dy*.27+.14)/normal_len,0,1)
    upstream = np.arange(n)*.2+z
    light *= np.exp(-.17*(np.maximum.accumulate(upstream,1)-upstream))
    shade = np.array(colour) + (light*(.9+noise(1)*.19))[:,:,None]*np.array([.088,.046,.018])
    mist = np.array([.35,.265,.21])+np.exp(-(X+.52)**2*2)[:,None]*np.array([.5,.14,.035])
    ix=np.arange(n)
    for j in range(rows):
        y0=z[j].round().astype(int)
        y1=z[j+1].round().astype(int) if j+1<rows else np.zeros(n,dtype=int)
        for k in range(max(0,(y0-y1).max())):
            ids = ix[(y0-k>0)&(y0-k>y1)]
            y = y0[ids]-k
            f = (fog*(1.-.41*j/rows)*(.42+.58*np.exp(-y/73)))[:,None]
            im[H-y,start+ids] = shade[j,ids]*(1.-f)+f*mist[ids]

ridge(3300,[(-.4,-.02),(-.18,.01),(-.08,.028),(-.01,.016),(.18,.079),(.25,.05),(.45,.125),(.73,.122),(.9,.084),(1.5,.06),(2,0),(3.15,-.04)],.89,[.094,.105,.133],.62)
ridge(3420,[(-.2,-.02),(.015,.009),(.12,.019),(.28,.078),(.39,.062),(.64,.154),(.78,.122),(.95,.202),(1.31,.095),(1.8,0),(2.1,-.05)],.5,[.044,.061,.078],.56)
ridge(3740,[(.1,-.02),(.22,.005),(.44,.025),(.57,.063),(.63,.052),(.84,.136),(1,.13),(1.3,.14),(1.65,0),(2.01,-.04)],.26,[.022,.032,.041],.42)
ridge(4100,[(.44,-.02),(.54,.009),(.59,.026),(.71,.036),(.79,.067),(.82,.055),(.9,.087),(1.01,.072),(1.14,.112),(1.56,-.02)],.105,[.009,.014,.016],.26)

# Encode 18 stops into a texture that decodes to linear radiance in the shader.
encoded = np.uint8(np.clip((np.log2(im.clip(1e-4))+10)*255/18,0,255))
cv.imwrite('public/cape.webp',encoded[:,:,::-1],[cv.IMWRITE_WEBP_QUALITY,97])
crop = im[H-700:,width//2-1300:width//2+1300:2]
cv.imwrite('studies/horizon.jpg',np.uint8((crop/(crop+.29))**.5*255)[::2,:,::-1])
