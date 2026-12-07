"""Minimal QR encoder (byte mode), after Nayuki's QR Code generator algorithm."""
import sys

ECC_CW = {  # [ecl][version] ecc codewords per block
 'L':[-1,7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28],
 'M':[-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26],
 'Q':[-1,13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30],
 'H':[-1,17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28]}
NBLK = {
 'L':[-1,1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8],
 'M':[-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16],
 'Q':[-1,1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20],
 'H':[-1,1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25]}
ECL_BITS = {'L':1,'M':0,'Q':3,'H':2}

def raw_modules(v):
    r = (16*v+128)*v+64
    if v >= 2:
        n = v//7+2
        r -= (25*n-10)*n-55
        if v >= 7: r -= 36
    return r

def data_cw(v, e): return raw_modules(v)//8 - ECC_CW[e][v]*NBLK[e][v]

def gf_mul(x, y):
    z = 0
    for i in range(7, -1, -1):
        z = (z << 1) ^ ((z >> 7) * 0x11D)
        z ^= ((y >> i) & 1) * x
    return z & 0xFF

def rs_divisor(deg):
    r = [0]*(deg-1) + [1]; root = 1
    for _ in range(deg):
        for j in range(deg):
            r[j] = gf_mul(r[j], root)
            if j+1 < deg: r[j] ^= r[j+1]
        root = gf_mul(root, 2)
    return r

def rs_rem(data, div):
    r = [0]*len(div)
    for b in data:
        f = b ^ r.pop(0); r.append(0)
        for i, c in enumerate(div): r[i] ^= gf_mul(c, f)
    return r

def align_pos(v):
    if v == 1: return []
    n = v//7+2
    step = 26 if v == 32 else (v*4+n*2+1)//(n*2-2)*2
    res = [6]; size = v*4+17
    for i in range(n-1): res.insert(1, size-7-i*step)
    return res

def encode(text, ecl='M'):
    data = text.encode('utf-8')
    for v in range(1, 21):
        cc = 8 if v < 10 else 16
        if 4+cc+8*len(data) <= data_cw(v, ecl)*8: break
    else: raise ValueError('too long')
    bits = []
    def app(val, n): bits.extend((val >> i) & 1 for i in range(n-1, -1, -1))
    app(4, 4); app(len(data), cc)
    for b in data: app(b, 8)
    cap = data_cw(v, ecl)*8
    app(0, min(4, cap-len(bits)))
    app(0, (-len(bits)) % 8)
    pad = 0xEC
    while len(bits) < cap: app(pad, 8); pad ^= 0xEC ^ 0x11
    cws = [int(''.join(map(str, bits[i:i+8])), 2) for i in range(0, len(bits), 8)]
    # interleave
    nb = NBLK[ecl][v]; ecn = ECC_CW[ecl][v]; raw = raw_modules(v)//8
    nshort = nb - raw % nb; shortlen = raw//nb
    div = rs_divisor(ecn); blocks = []; k = 0
    for i in range(nb):
        dl = shortlen - ecn + (0 if i < nshort else 1)
        d = cws[k:k+dl]; k += dl
        e = rs_rem(d, div)
        if i < nshort: d = d + [None]
        blocks.append(d + e)
    final = []
    for i in range(len(blocks[0])):
        for j, b in enumerate(blocks):
            if i != shortlen-ecn or j >= nshort: final.append(b[i])
    size = v*4+17
    M = [[False]*size for _ in range(size)]; F = [[False]*size for _ in range(size)]
    def setf(x, y, d): M[y][x] = d; F[y][x] = True
    for i in range(size): setf(6, i, i % 2 == 0); setf(i, 6, i % 2 == 0)
    def finder(x, y):
        for dy in range(-4, 5):
            for dx in range(-4, 5):
                xx, yy = x+dx, y+dy
                if 0 <= xx < size and 0 <= yy < size:
                    d = max(abs(dx), abs(dy)); setf(xx, yy, d not in (2, 4))
    finder(3, 3); finder(size-4, 3); finder(3, size-4)
    ap = align_pos(v); na = len(ap)
    for i in range(na):
        for j in range(na):
            if (i == 0 and j == 0) or (i == 0 and j == na-1) or (i == na-1 and j == 0): continue
            for dy in range(-2, 3):
                for dx in range(-2, 3): setf(ap[i]+dx, ap[j]+dy, max(abs(dx), abs(dy)) != 1)
    def fmt_bits(mask):
        d = ECL_BITS[ecl] << 3 | mask; r = d
        for _ in range(10): r = (r << 1) ^ ((r >> 9) * 0x537)
        return (d << 10 | r) ^ 0x5412
    def draw_fmt(mask):
        b = fmt_bits(mask); g = lambda i: (b >> i) & 1 != 0
        for i in range(6): setf(8, i, g(i))
        setf(8, 7, g(6)); setf(8, 8, g(7)); setf(7, 8, g(8))
        for i in range(9, 15): setf(14-i, 8, g(i))
        for i in range(8): setf(size-1-i, 8, g(i))
        for i in range(8, 15): setf(8, size-15+i, g(i))
        setf(8, size-8, True)
    draw_fmt(0)
    if v >= 7:
        r = v
        for _ in range(12): r = (r << 1) ^ ((r >> 11) * 0x1F25)
        b = v << 12 | r
        for i in range(18):
            bt = (b >> i) & 1 != 0; a = size-11+i % 3; c = i//3
            setf(a, c, bt); setf(c, a, bt)
    # data
    allbits = [(final[i >> 3] >> (7-(i & 7))) & 1 for i in range(len(final)*8)]
    i = 0; right = size-1
    while right >= 1:
        if right == 6: right = 5
        for vert in range(size):
            for j in range(2):
                x = right-j; up = ((right+1) & 2) == 0
                y = size-1-vert if up else vert
                if not F[y][x] and i < len(allbits):
                    M[y][x] = allbits[i] == 1; i += 1
        right -= 2
    masks = [lambda x,y:(x+y)%2==0, lambda x,y:y%2==0, lambda x,y:x%3==0, lambda x,y:(x+y)%3==0,
             lambda x,y:(x//3+y//2)%2==0, lambda x,y:x*y%2+x*y%3==0, lambda x,y:(x*y%2+x*y%3)%2==0,
             lambda x,y:((x+y)%2+x*y%3)%2==0]
    def apply(m):
        for y in range(size):
            for x in range(size):
                if not F[y][x] and masks[m](x, y): M[y][x] = not M[y][x]
    def penalty():
        p = 0
        rows = M; cols = [list(c) for c in zip(*M)]
        for line in rows + cols:
            run = 1
            for k in range(1, size):
                if line[k] == line[k-1]: run += 1
                else:
                    if run >= 5: p += run-2
                    run = 1
            if run >= 5: p += run-2
            s = ''.join('1' if c else '0' for c in line)
            for pat in ('10111010000', '00001011101'):
                p += 40 * sum(1 for k in range(len(s)-10) if s[k:k+11] == pat)
        for y in range(size-1):
            for x in range(size-1):
                c = M[y][x]
                if c == M[y][x+1] == M[y+1][x] == M[y+1][x+1]: p += 3
        dark = sum(sum(r) for r in M); tot = size*size
        k = (abs(dark*20 - tot*10) + tot - 1)//tot - 1
        return p + max(k, 0)*10
    best, bm = None, 0
    for m in range(8):
        apply(m); draw_fmt(m); pen = penalty()
        if best is None or pen < best: best, bm = pen, m
        apply(m)
    apply(bm); draw_fmt(bm)
    return M

def to_svg(M, border=4):
    n = len(M) + border*2
    path = ''.join(f'M{x+border},{y+border}h1v1h-1z' for y, r in enumerate(M) for x, c in enumerate(r) if c)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n} {n}" shape-rendering="crispEdges">'
            f'<rect width="{n}" height="{n}" fill="#fff"/><path d="{path}" fill="#000"/></svg>\n')

def to_png(M, path, scale=20, border=4):
    from PIL import Image
    n = len(M) + border*2
    img = Image.new('L', (n, n), 255)
    for y, r in enumerate(M):
        for x, c in enumerate(r):
            if c: img.putpixel((x+border, y+border), 0)
    img.resize((n*scale, n*scale), Image.NEAREST).save(path)
