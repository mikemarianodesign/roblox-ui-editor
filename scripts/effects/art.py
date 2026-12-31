# /// script
# dependencies=["numpy","pillow","scipy"]
# ///
# The textures of the effects. White or grey, so that Color tints them; light is in the alpha, so that they add up well.
import numpy as np, sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
def grid(n): y, x = np.mgrid[0:n, 0:n]; c = (n - 1) / 2; X, Y = (x - c) / (n / 2), (y - c) / (n / 2); return X, Y, np.hypot(X, Y), np.arctan2(Y, X)
def edge(r, a=.82, b=.99): t = np.clip((b - r) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def save(name, a, rgb=None):
    a = np.clip(a, 0, 1); h, w = a.shape; o = np.full((h, w, 4), 255, np.uint8)
    if rgb is not None: o[..., :3] = (np.clip(rgb, 0, 1) * 255 + .5).astype(np.uint8)
    o[..., 3] = (a * 255 + np.random.default_rng(1).random((h, w))).clip(0, 255).astype(np.uint8) * (a > .003); Image.fromarray(o).save(f'{OUT}/{name}.png', optimize=True)
def around(th, seed, lo, hi, n=1):   # smooth noise around the circle that joins up
    r = np.random.default_rng(seed); v = np.zeros_like(th)
    for k in range(lo, hi): v += r.normal() * np.cos(k * th + r.random() * 6.283) / k ** .5
    return v / (np.abs(v).max() + 1e-9)
def flash():
    X, Y, r, th = grid(512); a = np.exp(-(r / .10) ** 2) + .55 * np.exp(-(r / .26) ** 1.6) + .22 * np.exp(-(r / .5) ** 2)
    a += .5 * np.exp(-(np.abs(Y) / .012) ** 1.1 - (np.abs(X) / .45) ** 1.4) + .25 * np.exp(-(np.abs(X) / .01) ** 1.1 - (np.abs(Y) / .28) ** 1.4)
    save('Flash', a * edge(r))
def glow(): X, Y, r, th = grid(256); save('Aura', (np.exp(-(r / .42) ** 2) * .75 + .4 * np.exp(-(r / .16) ** 2)) * edge(r, .6, 1))
def bokeh(): X, Y, r, th = grid(128); save('Mote', np.exp(-(r / .17) ** 2) + .5 * np.exp(-(r / .4) ** 2) * edge(r, .5, 1))
def rays():
    n = 1024; X, Y, r, th = grid(n); a = np.zeros((n, n)); g = np.random.default_rng(5)
    for i in range(34):
        c = g.random() * 6.283; w = g.uniform(.012, .075); L = g.uniform(.45, 1.0); d = np.angle(np.exp(1j * (th - c)))
        a += g.uniform(.25, .9) * np.exp(-(np.abs(d) / w) ** 1.7) * np.clip(1 - r / L, 0, 1) ** 1.25
    a *= .85 + .15 * around(th, 3, 20, 80); a = 1 - np.exp(-1.35 * a); a *= np.clip(r / .05, 0, 1) ** .5; a += .55 * np.exp(-(r / .2) ** 2)
    save('Rays', nd.zoom(a * edge(r, .7, 1), .5, order=1))
def ring():
    n = 1024; X, Y, r, th = grid(n); R = .86 + .0028 * around(th, 2, 3, 14); d = r - R; k = .75 + .35 * around(th, 7, 2, 9)
    a = np.exp(-(np.clip(d, 0, 9) / .010) ** 1.6) * np.where(d < 0, np.exp(d / .055), 1) * .95 * k + np.where(d < 0, np.exp(d / .28), 0) * .20 + np.exp(-(np.abs(d) / .006) ** 1.3) * .6
    a *= .88 + .12 * around(th + 3 * r, 11, 30, 140); save('Shockwave', nd.zoom(a * edge(r, .9, 1), .5, order=1))
def streaks():
    n = 1024; X, Y, r, th = grid(n); a = np.zeros((n, n)); g = np.random.default_rng(12)
    for i in range(96):
        c = i / 96 * 6.283 + g.normal() * .05; head = g.uniform(.42, .95) if i % 3 else g.uniform(.75, .97); L = g.uniform(.12, .42); w = g.uniform(.0025, .0075); u = np.cos(th - c) * r; v = np.sin(th - c) * r
        t = np.clip((u - head + L) / L, 0, 1); on = (u > 0) * np.where(u < head, t ** 2.2, np.exp(-((u - head) / .008) ** 2)); a += g.uniform(.5, 1) * on * np.exp(-(np.abs(v) / (w * (.35 + .65 * t))) ** 1.5) + .16 * on * np.exp(-(v / (w * 5)) ** 2)
    save('Streaks', nd.zoom((1 - np.exp(-1.6 * a)) * edge(r, .95, 1), .75, order=1))
def glint():
    X, Y, r, th = grid(256); x, y = np.abs(X), np.abs(Y); a = np.exp(-(r / .07) ** 2) + .35 * np.exp(-(r / .22) ** 1.5)
    for u, v, L in ((x, y, .5), (y, x, .5)): a += np.exp(-(v / (.018 * np.clip(1 - u, .05, 1))) ** 1.2) * np.clip(1 - u, 0, 1) ** 2.6
    p, q = np.abs(X + Y) / 2 ** .5, np.abs(X - Y) / 2 ** .5
    for u, v in ((p, q), (q, p)): a += .4 * np.exp(-(v / .016) ** 1.2) * np.clip(1 - u / .5, 0, 1) ** 2.4
    save('Glint', a * edge(r, .9, 1))
def beam():
    n = 512; X, Y, r, th = grid(n); g = np.random.default_rng(4); a = np.zeros((n, n))
    for i in range(26): c = g.normal() * .3; w = g.uniform(.008, .07); a += g.uniform(.2, .8) * np.exp(-((X - c) / w) ** 2)
    a = 1 - np.exp(-a * .8); a *= np.exp(-(X / .5) ** 4); v = np.clip(-Y, 0, 1); on = np.clip((-Y + .015) / .03, 0, 1); a *= (1 - v) ** 1.3 * on; a += .4 * np.exp(-(X / .3) ** 2) * (1 - v) ** 2.4 * on
    save('Beam', a * edge(np.abs(X), .75, 1))
def streak(): X, Y, r, th = grid(128); save('Streak', np.exp(-(np.abs(X) / .07) ** 1.4) * np.exp(-(np.abs(Y) / .6) ** 3) * np.clip((1 - Y) / 1.5, 0, 1) ** .8 + .3 * np.exp(-(X / .2) ** 2 - (Y / .5) ** 2))
def vortex():
    n = 1024; X, Y, r, th = grid(n); a = np.zeros((n, n)); g = np.random.default_rng(8)
    for i in range(46):
        c = g.random() * 6.283; k = g.uniform(2.2, 3.4); w = g.uniform(.03, .16); p = th + k * np.log(r + .06) - c; d = np.angle(np.exp(1j * p)); a += g.uniform(.15, .75) * np.exp(-(d / w) ** 2) * np.exp(-((r - g.uniform(.35, .75)) / g.uniform(.12, .28)) ** 2)
    a = 1 - np.exp(-1.2 * a); save('Vortex', nd.zoom(a * edge(r, .72, 1) * np.clip(r / .16, 0, 1) ** 1.5, .5, order=1))
def circle():
    n = 2048; im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); c = n / 2
    def ring(R, w, v=255): d.ellipse([c - R * c, c - R * c, c + R * c, c + R * c], outline=v, width=int(w * c))
    P = lambda R, t: (c + R * c * np.cos(t), c + R * c * np.sin(t))
    ring(.90, .012); ring(.865, .005, 190); ring(.70, .007, 230); ring(.675, .004, 150); ring(.40, .009); ring(.375, .004, 160); ring(.16, .006, 220)
    for q in (0, np.pi / 6): d.line([P(.69, q + i * 2.0944 - np.pi / 2) for i in (0, 1, 2, 0)], fill=235, width=11); d.line([P(.69, q + np.pi + i * 2.0944 - np.pi / 2) for i in (0, 1, 2, 0)], fill=150, width=6)
    for i in range(72): t = i / 72 * 6.283; d.line([P(.90, t), P(.925 if i % 6 else .955, t)], fill=255 if i % 6 == 0 else 150, width=9 if i % 6 == 0 else 5)
    for i in range(6):
        t = i / 6 * 6.283 - np.pi / 2; x, y = P(.55, t); R = .055 * c; d.ellipse([x - R, y - R, x + R, y + R], fill=0, outline=255, width=9); d.ellipse([x - R * .35, y - R * .35, x + R * .35, y + R * .35], fill=255)
    g = np.random.default_rng(21)
    for i in range(30):   # runes that are nobody's alphabet
        t = i / 30 * 6.283; pts = [(-.4, -1), (.4, -1), (-.4, 0), (.4, 0), (-.4, 1), (.4, 1), (0, -.5), (0, .5)]; ids = g.permutation(8)[:4]
        def at(p): u, v = .036 * p[0], .046 * p[1]; R = .783 - v; return (c + c * (R * np.cos(t) - u * np.sin(t)), c + c * (R * np.sin(t) + u * np.cos(t)))
        d.line([at(pts[j]) for j in ids], fill=250, width=9, joint='curve')
    a = np.asarray(im).astype(float) / 255; soft = nd.gaussian_filter(a, 9) * 1.1 + nd.gaussian_filter(a, 34) * 1.3; X, Y, r, th = grid(n); a = 1 - (1 - np.clip(a, 0, 1)) * (1 - np.clip(soft, 0, 1) * .8)
    save('Rune circle', nd.zoom(a * edge(r, .96, 1), .5, order=1))
def bolts():
    g = np.random.default_rng(33); sheet = np.zeros((1024, 1024))
    def path(a, b, k, lvl=7):
        p = np.array([a, b], float)
        for i in range(lvl): m = (p[1:] + p[:-1]) / 2; s = p[1:] - p[:-1]; m += np.stack([-s[:, 1], s[:, 0]], 1) * g.normal(0, k, (len(m), 1)); o = np.empty((len(p) + len(m), 2)); o[::2] = p; o[1::2] = m; p = o
        return p
    for f in range(16):
        n = 512; im = Image.new('L', (n, n)); fat = Image.new('L', (n, n)); d, e = ImageDraw.Draw(im), ImageDraw.Draw(fat); t0 = g.random() * 6.283
        for j in range(3 + f % 3):
            t = t0 + j * 6.283 / (3 + f % 3) + g.normal() * .25; R = g.uniform(150, 232); p = path((256, 256), (256 + R * np.cos(t), 256 + R * np.sin(t)), .17)
            for i in range(len(p) - 1): q = 1 - i / len(p); d.line([tuple(p[i]), tuple(p[i + 1])], fill=int(255 * (.35 + .65 * q)), width=max(1, round(1 + 5 * q)))
            for b in range(3): i = g.integers(20, 90); t2 = t + g.choice([-1, 1]) * g.uniform(.4, 1); L = R * (1 - i / 128) * .7; pb = path(p[i], (p[i][0] + L * np.cos(t2), p[i][1] + L * np.sin(t2)), .19, 5); d.line([tuple(v) for v in pb], fill=170, width=2)
        a = np.asarray(im).astype(float) / 255; X, Y, r, th = grid(n); a = a + nd.gaussian_filter(a, 4) * 1.5 + nd.gaussian_filter(a, 16) * 1.6; a = nd.zoom(np.clip(a, 0, 1) * edge(r, .88, .99), .5, order=1); y, x = divmod(f, 4); sheet[y * 256:y * 256 + 256, x * 256:x * 256 + 256] = a
    save('Lightning', sheet)
def fluid(kind):
    n = 160; g = np.random.default_rng(6 if kind == 'fire' else 9); Y, X = np.mgrid[0:n, 0:n].astype(float); u = np.zeros((n, n)); v = np.zeros((n, n)); T = np.zeros((n, n)); D = np.zeros((n, n)); fx = np.fft.fftfreq(n)[None, :] * 6.283; fy = np.fft.fftfreq(n)[:, None] * 6.283; k2 = fx ** 2 + fy ** 2; k2[0, 0] = 1
    def adv(q, dt, mode='constant'): return nd.map_coordinates(q, [Y - dt * v, X - dt * u], order=1, mode=mode)
    def project():
        nonlocal u, v; U, V = np.fft.fft2(u), np.fft.fft2(v); p = (fx * U + fy * V) / k2; u = np.fft.ifft2(U - fx * p).real; v = np.fft.ifft2(V - fy * p).real
    frames = []; steps = 10 if kind == 'fire' else 4; N = 64 + (24 if kind == 'fire' else 0); noise = [nd.gaussian_filter(g.normal(size=(n, n)), 7) for _ in range(12)]; noise = [q / np.abs(q).max() for q in noise]
    warm = 26 if kind == 'fire' else 0
    for f in range(N + warm):
        for s in range(steps):
            t = f * steps + s
            if kind == 'fire':
                w = 36; src = np.exp(-((X - n / 2) / w) ** 4 - ((Y - n * .70) / 7) ** 2); a = noise[(t // 9) % 12]; b = noise[(t // 9 + 1) % 12]; q = a + (b - a) * (t % 9) / 9; T = np.maximum(T, src * np.clip(.75 + 1.3 * q, 0, 1.25)); buoy, cool, dt = .058, .0185, 1.0
            else:
                if f < 5: rr = np.hypot(X - n / 2, Y - n / 2); src = np.exp(-(rr / 11) ** 2); D = np.maximum(D, src * (1 + .6 * noise[0])); T = np.maximum(T, src); th = np.arctan2(Y - n / 2, X - n / 2); push = np.exp(-(rr / 13) ** 2) * (1.5 + 1.2 * around(th, 40, 3, 11)); u += np.cos(th) * push * .45; v += np.sin(th) * push * .45
                buoy, cool, dt = .004, .02, .8
            v -= buoy * T; curl = np.gradient(v, axis=1) - np.gradient(u, axis=0); m = np.abs(curl); gy, gx = np.gradient(nd.gaussian_filter(m, 1)); L = np.hypot(gx, gy) + 1e-5; eps = .32 if kind == 'fire' else .22; u += eps * gy / L * curl * .5; v -= eps * gx / L * curl * .5
            u += .012 * noise[(t // 13) % 12]; 
            if kind != 'smoke' or f >= 5: project()
            u, v = adv(u, dt) * .995, adv(v, dt) * .995; T = np.clip(adv(T, dt) - cool * (0.35 + T * .5), 0, 2); D = adv(D, dt) * .996
        if f >= warm: frames.append((T if kind == 'fire' else D).copy())
    if kind == 'fire':   # the end runs over into the start, so that it goes round
        F = np.array(frames); m = 24; 
        for i in range(m): w = i / m; F[i] = F[i] * w + F[64 + i] * (1 - w)
        F = F[:64]
    else: F = np.array(frames)[:64]
    sheet = np.zeros((1024, 1024)); col = np.zeros((1024, 1024, 3))
    for f, q in enumerate(F):
        y, x = divmod(f, 8); s = (slice(y * 128, y * 128 + 128), slice(x * 128, x * 128 + 128)); X1, Y1, r, th = grid(128); q = nd.zoom(q, 128 / n, order=1)
        if kind == 'fire':
            t = np.clip(q, 0, 1.1); ramp = lambda ks: np.interp(t, [0, .12, .35, .6, .85, 1.1], ks); col[s] = np.stack([ramp([.75, .85, 1, 1, 1, 1]), ramp([.05, .12, .36, .66, .90, 1]), ramp([.02, .02, .04, .14, .45, .85])], 2); sheet[s] = np.clip((t - .03) * 2.6, 0, 1) * edge(np.abs(X1), .8, .98) * np.clip((Y1 + 1) / .55, 0, 1) ** 1.2 * np.clip((.62 - Y1) / .2, 0, 1)
        else:
            q = np.clip(q, 0, 1.5); gy, gx = np.gradient(nd.gaussian_filter(q, 1.0)); lit = np.clip(.74 - 5 * gy - 2 * gx, .32, 1); col[s] = lit[..., None]; sheet[s] = (1 - np.exp(-2.1 * q)) * edge(r, .7, .98)
    save('Fire' if kind == 'fire' else 'Smoke', sheet, col)
def mist():
    g = np.random.default_rng(14); sheet = np.zeros((1024, 1024)); col = np.ones((1024, 1024, 3))
    def fbm(n, s0): return sum(nd.gaussian_filter(g.normal(size=(n, n)), s0 / 2 ** i, mode='wrap') * (s0 / 2 ** i) * .62 ** i for i in range(6))
    for f in range(4):
        n = 512; X, Y, r, th = grid(n); wx, wy = fbm(n, 60), fbm(n, 60); q = fbm(n, 48); yy, xx = np.mgrid[0:n, 0:n].astype(float); q = nd.map_coordinates(q, [yy + 60 * wy, xx + 60 * wx], order=1, mode='wrap'); q = (q - q.mean()) / q.std()
        a = np.clip(.62 + .36 * q - 1.05 * r ** 1.5, 0, 1) ** 1.25 * edge(r, .55, .97); gy, gx = np.gradient(nd.gaussian_filter(q, 5)); lit = np.clip(.84 - 9 * gy - 4 * gx, .55, 1); y, x = divmod(f, 2); s = (slice(y * 512, y * 512 + 512), slice(x * 512, x * 512 + 512)); sheet[s] = a; col[s] = lit[..., None]
    o = Image.fromarray((np.dstack([col, np.clip(sheet, 0, 1)]) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS); o.save(f'{OUT}/Smoke.png', optimize=True)
def shards():
    g = np.random.default_rng(3); sheet = np.zeros((1024, 1024)); col = np.ones((1024, 1024, 3))
    for f in range(4):
        n = 512; im = Image.new('RGBA', (n, n)); d = ImageDraw.Draw(im); w = g.uniform(55, 95); top, bot = (256 + g.normal() * 14, 34), (256 + g.normal() * 14, 478); L, R = (256 - w, g.uniform(170, 300)), (256 + w, g.uniform(170, 300)); m1, m2 = (256 + g.uniform(-24, 24), g.uniform(120, 200)), (256 + g.uniform(-24, 24), g.uniform(300, 390))
        for poly, v in (((top, L, m1), 238), ((top, m1, R), 190), ((L, m1, m2), 208), ((R, m1, m2), 142), ((L, m2, bot), 168), ((R, m2, bot), 112)): d.polygon(poly, fill=(v, min(255, v + 14), 255, 232))
        for a, b in ((top, L), (top, m1), (m1, m2), (m2, bot), (L, bot), (L, m1)): d.line([a, b], fill=(255, 255, 255, 255), width=5)
        q = np.asarray(im.filter(ImageFilter.GaussianBlur(1.2))).astype(float) / 255; y, x = divmod(f, 2); s = (slice(y * 512, y * 512 + 512), slice(x * 512, x * 512 + 512)); col[s] = np.where(q[..., 3:] > .02, q[..., :3], 1); sheet[s] = q[..., 3]
    o = Image.fromarray((np.dstack([col, sheet]) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS); o.save(f'{OUT}/Ice.png', optimize=True)
def run(i): [flash, glow, bokeh, rays, ring, streaks, glint, beam, streak, vortex, circle, bolts, shards, lambda: fluid('fire'), mist][i]()
if __name__ == '__main__':
    with ProcessPoolExecutor(6) as p: list(p.map(run, [int(i) for i in sys.argv[2:]] or range(15)))
