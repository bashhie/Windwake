"""Bake seamless directional slope fields and turbulent foam. Requires numpy/scipy/Pillow."""
from PIL import Image
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
import numpy as np

rng = np.random.default_rng(35)
n = 1024
y,x = np.mgrid[0:n,0:n]/n
k = np.fft.fftfreq(n)*n
u,v = np.meshgrid(k,k)
r = np.sqrt(u*u+v*v).clip(1)

def field(s, spread=0.64, angle=0, anisotropy=1):
    a = (u*np.cos(angle) + v*np.sin(angle)) / r
    mask = np.exp(-.5*(np.log(r/s)/spread)**2) * np.abs(a)**anisotropy / r
    wave = np.fft.ifft2(np.fft.fft2(rng.normal(size=x.shape))*mask).real
    return wave / wave.std()

def save(path, *bands):
    im = np.stack(bands,axis=2)
    Image.fromarray((im*255+.5).clip(0,255).astype('uint8')).save('public/'+path+'.png')

h = field(15,.64,-.31,3) + .18*field(38,.57,.4,2) + .034*field(108,.56,-.06,1.5)
sx,sy = [np.roll(h,1,a)-np.roll(h,-1,a) for a in [1,0]]
scale = .152/sx.std()
save('chop',.5+sx*scale,.5+sy*scale,.5+h*.146)

def distort():
    return (.023*field(5,anisotropy=0) + .006*field(19,anisotropy=0)
            + .0024*field(49,anisotropy=0) + .0008*field(125,anisotropy=0))

coords = np.stack([(x+distort())%1,(y+distort())%1],axis=-1)
def foam(m):
    dist = cKDTree(rng.random((m,2)),boxsize=1).query(coords,k=2)[0]*np.sqrt(m)
    return np.exp(-(dist[:,:,1]-dist[:,:,0])*4.8)

blobs = map_coordinates(field(11,anisotropy=0),np.moveaxis(coords*n,-1,0),mode='grid-wrap')
lace = .5*foam(2200)+.4*foam(27000)+.17*field(155,anisotropy=0)+.12*blobs
save('spindrift',lace+.18,.5+blobs*.17,.5+field(66,.92,anisotropy=0)*.18)
