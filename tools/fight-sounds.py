# Shots, whooshes and blows for public/sfx.   uv run --with numpy --with scipy python tools/fight-sounds.py <folder of "Gunshot Sounds" by Tabasco (opengameart.org, CC0)>
import sys, subprocess, numpy as np
from scipy import signal
G = sys.argv[1]; SR = 44100; rng = np.random.default_rng(5)
def rd(f, a=0, d=None): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(a), *(['-t', str(d)] if d else []), '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, '<f4').astype(float)
def wr(n, x, k='80k'): x = x/np.abs(x).max()*.95; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', k, f'public/sfx/{n}.mp3'], input=x.astype('<f4').tobytes(), check=True)
def flt(x, lo, hi): return signal.sosfilt(signal.butter(2, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def fade(x, a, b): n, m = max(1, int(a*SR)), int(b*SR); x = x.copy(); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m)**2; return x
def thump(d, f0, f1, k): t = np.arange(int(d*SR))/SR; f = f1+(f0-f1)*np.exp(-t*k); return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*k*.55)
def shot(f, at, d, body, snap):
    x = rd(f'{G}/{f}.wav', at-.012, d); i = np.abs(x).argmax(); x = x[max(0, i-200):]; x = np.tanh(x/np.abs(x).max()*2.2); b = thump(.28, *body); x[:len(b)] += b*.75; n = int(.03*SR); x[:n] += flt(rng.normal(size=n), 1500, 9000)*np.exp(-np.arange(n)/SR*140)*snap; return fade(x, .0005, .35)
wr('gun_0', shot('cz', .24, .95, (190, 58, 26), 1.1)); wr('gun_1', shot('cz', 2.83, .95, (180, 55, 26), 1.0)); wr('rifle_0', shot('sks', 2.30, 1.1, (150, 46, 20), 1.3)); wr('rifle_1', shot('sks', 6.01, 1.1, (145, 44, 20), 1.2))
# magazine out, magazine in, slide: short metal clicks
r = np.zeros(int(1.3*SR))
for at, f, a, k in [(.06, 2300, .5, 60), (.10, 1500, .3, 40), (.62, 1300, .8, 45), (.65, 2700, .5, 70), (.98, 1900, .7, 50), (1.10, 2500, .9, 55)]: m = int(.12*SR); i = int(at*SR); t = np.arange(m)/SR; r[i:i+m] += a*np.exp(-t*k)*(flt(rng.normal(size=m), f*.6, f*1.7)*1.4+.35*np.sin(2*np.pi*f*t))
wr('reload', fade(r, .001, .05)); wr('click', fade(r[int(.05*SR):int(.17*SR)], .001, .03))
def whoosh(d, c, q): n = int(d*SR); t = np.linspace(0, 1, n); w = rng.normal(size=n+SR); o = np.zeros(n); e = np.exp(-((t-.55)/.2)**2); B = [flt(w, c*k, c*k*1.7)[SR//2:SR//2+n] for k in (.5, .8, 1.2, 1.8)]; p = .5+3*np.exp(-((t-.55)/.22)**2); return sum(b*np.exp(-(np.log((.5, .8, 1.2, 1.8)[i]*2/np.maximum(p, .3)))**2*q) for i, b in enumerate(B))*e
wr('swish_0', fade(whoosh(.26, 900, 1.5), .01, .05)); wr('swish_1', fade(whoosh(.38, 600, 1.5), .01, .08))
def blow(f0, f1, sl, d=.3): n = int(d*SR); t = np.arange(n)/SR; b = np.zeros(n); q = thump(d-.01, f0, f1, 30); b[:len(q)] += q*.9; s = flt(rng.normal(size=n), 300, 2600)*np.exp(-t*sl); c = flt(rng.normal(size=n), 90, 500)*np.exp(-t*28); return np.tanh((b+s*.9+c*1.1)*1.6)
wr('punch_0', fade(blow(170, 62, 70), .0005, .08)); wr('punch_1', fade(blow(150, 52, 55), .0005, .08)); wr('punch_2', fade(blow(120, 42, 38, .42), .0005, .1))
