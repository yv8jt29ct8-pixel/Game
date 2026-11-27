"""Renders the five finance TikToks as 1080x1920 MP4 (text/motion-graphic style, silent audio track)."""
import math, os, re, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONT_DIR, OUT_DIR = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else None
W, H, FPS = 1080, 1920, 30
L, R = 90, 930                    # keep clear of TikTok's right-hand buttons
CW = R - L
TOP, BOTTOM = 420, 1420           # content area (clear of top tabs and bottom caption)

BG = (17, 23, 40); INK = (246, 241, 236); MUTED = (150, 160, 186)
CORAL = (232, 67, 106); SUN = (255, 210, 63); TEAL = (46, 196, 182); CARD = (31, 40, 66)

_fc = {}
def F(name, size):
    k = (name, size)
    if k not in _fc: _fc[k] = ImageFont.truetype(os.path.join(FONT_DIR, name + '.ttf'), size)
    return _fc[k]

def ease(p): p = min(max(p, 0.0), 1.0); return 1 - (1 - p) ** 3
def clamp(p): return min(max(p, 0.0), 1.0)

def to_np(img):
    a = np.asarray(img, dtype=np.float32) / 255.0
    return np.concatenate([a[..., :3] * a[..., 3:4], a[..., 3:4]], axis=2)

def comp(frame, arr, x, y, op=1.0):
    if op <= 0.004 or arr is None: return
    h, w = arr.shape[:2]; x0, y0 = int(round(x)), int(round(y))
    fx0, fy0, fx1, fy1 = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if fx1 <= fx0 or fy1 <= fy0: return
    sub = arr[fy0 - y0:fy1 - y0, fx0 - x0:fx1 - x0]
    a = sub[..., 3:4] * op
    frame[fy0:fy1, fx0:fx1] = frame[fy0:fy1, fx0:fx1] * (1 - a) + sub[..., :3] * op

PAD = 8
def text_img(txt, font, color, spacing=0):
    asc, desc = font.getmetrics()
    w = int(math.ceil(font.getlength(txt) + spacing * len(txt))) + PAD * 2
    im = Image.new('RGBA', (max(w, 1), asc + desc + PAD * 2), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if spacing:
        x = PAD
        for ch in txt:
            d.text((x, PAD + asc), ch, font=font, fill=color + (255,), anchor='ls'); x += font.getlength(ch) + spacing
    else:
        d.text((PAD, PAD + asc), txt, font=font, fill=color + (255,), anchor='ls')
    return im

def parse(text):
    """'*x y*' marks highlighted words. Returns [(word, highlighted)]."""
    out = []
    for i, seg in enumerate(re.split(r'(\*[^*]+\*)', text)):
        hl = seg.startswith('*') and seg.endswith('*') and len(seg) > 1
        seg = seg.strip('*') if hl else seg
        if not hl and seg and not seg[0].isspace() and out:   # punctuation glued to previous word
            m = re.match(r'(\S+)(.*)', seg, re.S); out[-1] = (out[-1][0] + m.group(1), out[-1][1]); seg = m.group(2)
        for w in seg.split():
            out.append((w, hl))
    return out

def wrap(words, font, width):
    sp = font.getlength(' '); lines, cur, cw = [], [], 0
    for w, hl in words:
        wl = font.getlength(w)
        if cur and cw + sp + wl > width: lines.append(cur); cur, cw = [], 0
        cw = wl if not cur else cw + sp + wl; cur.append((w, hl))
    if cur: lines.append(cur)
    return lines

def line_img(line, font, color, hlcolor):
    sp = font.getlength(' '); asc, desc = font.getmetrics()
    w = int(sum(font.getlength(x) for x, _ in line) + sp * (len(line) - 1)) + PAD * 2 + 4
    im = Image.new('RGBA', (w, asc + desc + PAD * 2), (0, 0, 0, 0)); d = ImageDraw.Draw(im); x = PAD
    for word, hl in line:
        d.text((x, PAD + asc), word, font=font, fill=(hlcolor if hl else color) + (255,), anchor='ls'); x += font.getlength(word) + sp
    return im

def rrect(w, h, r, fill, border=None, bw=0):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, w - 1, h - 1], r, fill=fill, outline=border, width=bw); return im

def fmt_eur(v, rnd=1):
    v = int(round(v / rnd) * rnd); return f'{v:,}'.replace(',', '.') + ' €'

# ------------------------------------------------------------------ blocks
# Each block builds a list of "items": dict(arr|fn, x, y(rel), t0, kind). Height returned for stacking.
class Ctx:
    def __init__(self): self.items = []; self.y = 0; self.t = 0.05
    def add(self, **kw): self.items.append(kw)

def b_kicker(c, text, at=None):
    t0 = c.t if at is None else at
    c.add(arr=to_np(text_img(text.upper(), F('DMMono-500', 34), CORAL, spacing=4)), x=L - PAD, y=c.y - PAD, t0=t0, kind='up')
    c.y += 50 + 22; c.t = t0 + 0.15

def b_title(c, text, size=96, maxlines=5, color=INK, at=None):
    words = parse(text)
    while True:
        font = F('Bricolage-800', size); lines = wrap(words, font, CW)
        if len(lines) <= maxlines or size <= 60: break
        size -= 4
    lh = int(size * 1.06); sp = font.getlength(' '); t0 = c.t if at is None else at; i = 0
    for li, line in enumerate(lines):
        x = 0
        for w, hl in line:
            c.add(arr=to_np(text_img(w, font, SUN if hl else color)), x=L + x - PAD, y=c.y + li * lh - PAD, t0=t0 + i * 0.065, kind='word')
            x += font.getlength(w) + sp; i += 1
    c.y += lh * len(lines) + 34; c.t = t0 + i * 0.065 + 0.2

def b_body(c, text, size=50, color=INK, at=None):
    font = F('Figtree-500', size); lines = wrap(parse(text), font, CW); lh = int(size * 1.36)
    t0 = c.t if at is None else at
    for li, line in enumerate(lines):
        c.add(arr=to_np(line_img(line, font, color, SUN)), x=L - PAD, y=c.y + li * lh - PAD, t0=t0 + li * 0.08, kind='up')
    c.y += lh * len(lines) + 30; c.t = t0 + 0.35

def b_note(c, text, at=None):
    font = F('Figtree-500', 30); lines = wrap(parse(text), font, CW); lh = 42; t0 = c.t if at is None else at
    for li, line in enumerate(lines):
        c.add(arr=to_np(line_img(line, font, MUTED, MUTED)), x=L - PAD, y=c.y + li * lh - PAD, t0=t0, kind='up')
    c.y += lh * len(lines) + 20; c.t = t0 + 0.3

def b_big(c, value, prefix='', color=SUN, size=200, dur=1.2, at=None):
    font = F('Bricolage-800', size); t0 = c.t if at is None else at; cache = {}
    def fn(tc):
        s = prefix + fmt_eur(value * ease((tc - t0) / dur))
        if s not in cache: cache[s] = to_np(text_img(s, font, color))
        return cache[s]
    c.add(fn=fn, x=L - PAD, y=c.y - PAD - int(size * 0.12), t0=t0, kind='up')
    c.y += int(size * 1.0) + 26; c.t = t0 + 0.6

def b_compare(c, cols, at=None):
    t0 = c.t if at is None else at; bw = (CW - 30) // 2; bh = 300
    for i, col in enumerate(cols):
        x = L + i * (bw + 30); win = col.get('win')
        box = rrect(bw, bh, 30, CARD + (255,), SUN + (255,) if win else (255, 255, 255, 30), 5 if win else 2)
        d = ImageDraw.Draw(box)
        lab = col['label'].upper(); fl = F('DMMono-500', 30)
        d.text((32, 58), lab, font=fl, fill=(SUN if win else TEAL) + (255,), anchor='ls')
        if col.get('sub'):
            fs = F('Figtree-500', 32)
            for li, ln in enumerate(wrap(parse(col['sub']), fs, bw - 64)):
                d.text((32, 238 + li * 40), ' '.join(w for w, _ in ln), font=fs, fill=MUTED + (255,), anchor='ls')
        ti = t0 + i * 0.18
        c.add(arr=to_np(box), x=x, y=c.y, t0=ti, kind='up')
        final = col.get('prefix', '') + (fmt_eur(col['num'], col.get('round', 1)) if 'num' in col else col['text'])
        size = 70
        while F('Bricolage-800', size).getlength(final) > bw - 64 and size > 36: size -= 2
        fv = F('Bricolage-800', size); vcol = SUN if win else INK
        if 'num' in col:
            cache = {}
            def fn(tc, col=col, fv=fv, vcol=vcol, ti=ti):
                s = col.get('prefix', '') + fmt_eur(col['num'] * ease((tc - ti - 0.15) / 1.3), col.get('round', 1))
                if s not in cache: cache[s] = to_np(text_img(s, fv, vcol))
                return cache[s]
            c.add(fn=fn, x=x + 32 - PAD, y=c.y + 92 - PAD, t0=ti, kind='up')
        else:
            c.add(arr=to_np(text_img(final, fv, vcol)), x=x + 32 - PAD, y=c.y + 92 - PAD, t0=ti, kind='up')
    c.y += bh + 34; c.t = t0 + 0.6

def b_rows(c, rows, total=None, numeric=True, stagger=0.55, at=None):
    t0 = c.t if at is None else at; rh = 84
    fl = F('Figtree-700', 44); fvn = F('Bricolage-700', 50); fvt = F('Figtree-500', 38)
    for i, (lab, val) in enumerate(rows):
        row = Image.new('RGBA', (CW + PAD * 2, rh), (0, 0, 0, 0)); d = ImageDraw.Draw(row)
        d.text((PAD, 54), lab, font=fl, fill=INK + (255,), anchor='ls')
        if numeric: d.text((PAD + CW, 56), val, font=fvn, fill=SUN + (255,), anchor='rs')
        else: d.text((PAD + CW, 54), val, font=fvt, fill=(214, 220, 234, 255), anchor='rs')
        d.line([(PAD, rh - 2), (PAD + CW, rh - 2)], fill=(255, 255, 255, 34), width=2)
        c.add(arr=to_np(row), x=L - PAD, y=c.y + i * rh, t0=t0 + i * stagger, kind='up')
    c.y += rh * len(rows)
    if total:
        row = Image.new('RGBA', (CW + PAD * 2, rh + 16), (0, 0, 0, 0)); d = ImageDraw.Draw(row)
        d.line([(PAD, 6), (PAD + CW, 6)], fill=CORAL + (255,), width=5)
        d.text((PAD, 72), total[0], font=F('Bricolage-800', 52), fill=INK + (255,), anchor='ls')
        d.text((PAD + CW, 74), total[1], font=F('Bricolage-800', 60), fill=CORAL + (255,), anchor='rs')
        c.add(arr=to_np(row), x=L - PAD, y=c.y + 6, t0=t0 + len(rows) * stagger + 0.1, kind='up')
        c.y += rh + 26
    c.y += 26; c.t = t0 + len(rows) * stagger + (0.5 if total else 0.1)

def b_steps(c, steps, numbered=True, stagger=0.6, at=None):
    t0 = c.t if at is None else at; ft = F('Figtree-700', 48); lh = 62
    for i, s in enumerate(steps):
        lines = wrap(parse(s), ft, CW - 110); h = max(76, lh * len(lines)) + 10
        row = Image.new('RGBA', (CW + PAD * 2, h + 10), (0, 0, 0, 0)); d = ImageDraw.Draw(row)
        if numbered:
            d.ellipse([PAD, 2, PAD + 72, 74], fill=CORAL + (255,))
            d.text((PAD + 36, 40), str(i + 1), font=F('Bricolage-800', 42), fill=BG + (255,), anchor='mm')
        else:
            d.ellipse([PAD + 22, 26, PAD + 46, 50], fill=CORAL + (255,))
        for li, ln in enumerate(lines):
            limg = line_img(ln, ft, INK, SUN); row.alpha_composite(limg, (PAD + 102 - PAD, 2 + li * lh - PAD + (6 if len(lines) == 1 else 0)))
        c.add(arr=to_np(row), x=L - PAD, y=c.y, t0=t0 + i * stagger, kind='up')
        c.y += h + 22
    c.y += 16; c.t = t0 + len(steps) * stagger

def b_chat(c, msg, at=None):
    t0 = c.t if at is None else at
    head = Image.new('RGBA', (CW, 70), (0, 0, 0, 0)); d = ImageDraw.Draw(head)
    d.ellipse([0, 4, 60, 64], fill=(90, 104, 140, 255)); d.ellipse([20, 16, 40, 36], fill=(200, 208, 226, 255)); d.pieslice([10, 38, 50, 78], 180, 360, fill=(200, 208, 226, 255))
    d.text((78, 44), 'Neue Nachricht', font=F('Figtree-700', 34), fill=INK + (255,), anchor='ls')
    d.text((78 + F('Figtree-700', 34).getlength('Neue Nachricht') + 16, 44), 'jetzt', font=F('Figtree-500', 30), fill=MUTED + (255,), anchor='ls')
    c.add(arr=to_np(head), x=L, y=c.y, t0=t0, kind='up')
    fb = F('Figtree-500', 46); lines = wrap(parse(msg), fb, 640); lh = 60
    bw = int(max(fb.getlength(' '.join(w for w, _ in ln)) for ln in lines)) + 72; bh = lh * len(lines) + 56
    full = rrect(bw, bh, 36, (238, 240, 246, 255)); fd = ImageDraw.Draw(full)
    fd.rectangle([0, bh - 36, 36, bh - 1], fill=(238, 240, 246, 255))
    for li, ln in enumerate(lines):
        fd.text((36, 28 + li * lh + 44), ' '.join(w for w, _ in ln), font=fb, fill=(22, 26, 40, 255), anchor='ls')
    full_np = to_np(full); cache = {}
    def fn(tc):
        if tc - t0 >= 0.95: return full_np
        k = int(((tc - t0) * 6) % 3)
        if k not in cache:
            im = rrect(170, 92, 36, (238, 240, 246, 255)); dd = ImageDraw.Draw(im)
            for j in range(3):
                col = (40, 46, 66, 255) if j == k else (150, 156, 172, 255)
                dd.ellipse([38 + j * 34, 36, 58 + j * 34, 56], fill=col)
            cache[k] = to_np(im)
        return cache[k]
    c.add(fn=fn, x=L, y=c.y + 86, t0=t0 + 0.15, kind='up')
    c.y += 86 + bh + 40; c.t = t0 + 1.25

def b_pill(c, kicker, text, at=None):
    t0 = c.t + 0.5 if at is None else at
    ft = F('Figtree-700', 46); w = int(ft.getlength(text)) + 80; w = max(w, 380); h = 148
    im = rrect(w, h, 28, CARD + (255,), CORAL + (255,), 3); d = ImageDraw.Draw(im)
    d.text((40, 54), kicker.upper(), font=F('DMMono-500', 28), fill=CORAL + (255,), anchor='ls')
    d.text((40, 114), text, font=ft, fill=INK + (255,), anchor='ls')
    c.add(arr=to_np(im), x=L, y=c.y, t0=t0, kind='up')
    c.y += h + 34; c.t = t0 + 0.4

def b_follow(c, text='Folgen für den nächsten Teil', at=None):
    t0 = c.t + 0.2 if at is None else at; ft = F('Figtree-700', 44)
    base = to_np(text_img(text, ft, INK)); aim = Image.new('RGBA', (70, 60), (0, 0, 0, 0)); ad = ImageDraw.Draw(aim)
    ad.rectangle([PAD, 27, PAD + 34, 35], fill=SUN + (255,)); ad.polygon([(PAD + 30, 15), (PAD + 52, 31), (PAD + 30, 47)], fill=SUN + (255,))
    arrow = to_np(aim)
    c.add(arr=base, x=L - PAD, y=c.y - PAD, t0=t0, kind='up')
    tx = L + ft.getlength(text) + 18
    c.add(fn=lambda tc: arrow, x=tx - PAD, y=c.y + 4, t0=t0, kind='nudge')
    c.y += 70; c.t = t0 + 0.3

BLOCKS = dict(kicker=b_kicker, title=b_title, body=b_body, note=b_note, big=b_big, compare=b_compare,
              rows=b_rows, steps=b_steps, chat=b_chat, pill=b_pill, follow=b_follow)

def build_card(blocks):
    c = Ctx()
    for b in blocks:
        name, args = b[0], b[1:]
        kw = args[-1] if args and isinstance(args[-1], dict) else {}
        pos = args[:-1] if kw else args
        BLOCKS[name](c, *pos, **kw)
    off = TOP + max(0, (BOTTOM - TOP - c.y) // 2)       # center vertically in the content area
    for it in c.items: it['y'] += off
    return c.items

# ------------------------------------------------------------------ background + chrome
def make_bg():
    bw, bh = 1500, 2600
    base = Image.new('RGB', (bw, bh), BG); layer = Image.new('RGBA', (bw, bh), (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    d.ellipse([-200, 200, 800, 1200], fill=CORAL + (120,))
    d.ellipse([800, 1300, 1700, 2300], fill=TEAL + (85,))
    d.ellipse([700, -200, 1400, 500], fill=SUN + (55,))
    d.ellipse([100, 1900, 800, 2600], fill=CORAL + (70,))
    layer = layer.filter(ImageFilter.GaussianBlur(190))
    base = Image.alpha_composite(base.convert('RGBA'), layer).convert('RGB')
    return np.asarray(base, dtype=np.float32) / 255.0

def chrome(part, total):
    pill = rrect(196, 58, 29, CORAL + (255,)); d = ImageDraw.Draw(pill)
    d.text((98, 30), f'TEIL {part}/{total}', font=F('DMMono-500', 28), fill=(255, 255, 255, 255), anchor='mm')
    series = text_img('Was dir in der Schule keiner über Geld erklärt hat', F('Figtree-700', 31), (222, 226, 238))
    disc = text_img('Keine Anlageberatung · Nur Bildung', F('Figtree-500', 28), MUTED)
    return [(to_np(pill), L, 214), (to_np(series), L - PAD, 290 - PAD), (to_np(disc), L - PAD, 1462 - PAD)]

# ------------------------------------------------------------------ render
def render(video, path):
    cards = [(d, build_card(b)) for d, b in video['cards']]
    total = sum(d for d, _ in cards); nframes = int(round(total * FPS))
    bg = make_bg(); chrome_items = chrome(video['part'], 5)
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
           '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19',
           '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', path]
    ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    starts = []; acc = 0
    for d, _ in cards: starts.append(acc); acc += d
    cover_t = cards[0][0] - 0.5
    for fi in range(nframes):
        t = fi / FPS
        ci = max(i for i in range(len(cards)) if starts[i] <= t + 1e-9)
        dur, items = cards[ci]; tc = t - starts[ci]; last = ci == len(cards) - 1
        ox = 210 + 160 * math.sin(t * 0.21); oy = 340 + 260 * math.sin(t * 0.13 + 1)
        frame = bg[int(oy):int(oy) + H, int(ox):int(ox) + W].copy()
        for arr, x, y in chrome_items: comp(frame, arr, x, y)
        # progress bar
        frame[360:366, L:R] = frame[360:366, L:R] * 0.75 + 0.25
        fw = int(CW * min(1.0, t / total)); frame[360:366, L:L + fw] = np.array(CORAL, np.float32) / 255
        fade = 1.0 if last else clamp((dur - tc) / 0.22)
        for it in items:
            p = tc - it['t0']
            if p < 0: continue
            arr = it['fn'](tc) if 'fn' in it else it['arr']
            if it['kind'] == 'word':
                e = ease(p / 0.34); op = clamp(p / 0.2); dy = (1 - e) * 36
            elif it['kind'] == 'nudge':
                op = clamp(p / 0.3); dy = 0; it_x = it['x'] + 10 * math.sin(tc * 7)
                comp(frame, arr, it_x, it['y'], op * fade); continue
            else:
                e = ease(p / 0.42); op = e; dy = (1 - e) * 44
            comp(frame, arr, it['x'], it['y'] + dy, op * fade)
        out = (np.clip(frame, 0, 1) * 255).astype(np.uint8)
        ff.stdin.write(out.tobytes())
        if abs(t - cover_t) < 0.5 / FPS:
            Image.fromarray(out).save(path.replace('.mp4', '-cover.jpg'), quality=90)
    ff.stdin.close(); ff.wait()
    print('rendered', path, f'{total:.1f}s', nframes, 'frames')

# ------------------------------------------------------------------ the five videos
VIDEOS = [
  dict(part=1, file='Teil-1-Zinseszins.mp4', cards=[
    (5.6, [('title', 'Wer mit 18 jeden Monat *50 €* anlegt, hat am Ende *mehr* als jemand, der mit 30 das Doppelte spart.', {'size': 92})]),
    (4.6, [('kicker', 'Das Beispiel'), ('compare', [dict(label='Person A', text='50 € / Monat', sub='ab 18 bis 67'), dict(label='Person B', text='100 € / Monat', sub='ab 30 bis 67')])]),
    (5.0, [('kicker', 'Eingezahlt'), ('compare', [dict(label='Person A', num=29400, round=100, sub='49 Jahre lang'), dict(label='Person B', num=44400, round=100, sub='37 Jahre lang')]), ('body', 'Person B zahlt *15.000 € mehr* ein.')]),
    (5.8, [('kicker', 'Am Ende · 6 % pro Jahr angenommen'), ('compare', [dict(label='Person A', num=177778, round=1000, prefix='ca. ', sub='trotz weniger Einzahlung', win=True), dict(label='Person B', num=163131, round=1000, prefix='ca. ', sub='')]), ('body', 'Person A liegt *vorne*.')]),
    (5.4, [('kicker', 'Warum?'), ('title', 'Das ist der *Zinseszins*.'), ('body', 'Deine Erträge bringen selbst wieder Erträge. Darum ist Zeit wichtiger als die Höhe des Betrags.')]),
    (5.0, [('kicker', 'Wichtig'), ('title', 'Rechenbeispiel, *keine Garantie*.', {'size': 88}), ('body', 'Ohne Kosten, Steuern und Inflation. Kurse schwanken, auch Verluste sind möglich.')]),
    (5.2, [('title', 'Mit wie viel Euro im Monat würdest *du* anfangen?', {'size': 88}), ('body', 'Schreib es in die Kommentare.'), ('pill', 'Nächster Teil', 'Wo sind meine 730 €?'), ('follow',)]),
  ]),
  dict(part=2, file='Teil-2-Gehaltsabrechnung.mp4', cards=[
    (5.0, [('kicker', 'Brutto'), ('big', 2500, {'dur': 0.8}), ('body', 'Auf dem Konto landen nur *ca. 1.770 €*. Wo ist der Rest?', {'size': 56})]),
    (8.8, [('kicker', 'Deine Abzüge'), ('rows', [('Rentenversicherung', '232,50 €'), ('Krankenversicherung', 'ca. 219 €'), ('Pflegeversicherung', '60,00 €'), ('Arbeitslosenversicherung', '32,50 €'), ('Lohnsteuer', 'ca. 185 €')], {'total': ('Zusammen', 'ca. 730 €')}),
           ('note', 'Beispiel 2026: Steuerklasse 1, kinderlos, über 23, ohne Kirchensteuer, durchschnittlicher Zusatzbeitrag 2,9 %')]),
    (7.6, [('kicker', 'Wofür?'), ('rows', [('Rente', 'deine spätere Rente'), ('Kranken', 'Arzt und Krankenhaus'), ('Pflege', 'falls du Pflege brauchst'), ('Arbeitslosen', 'falls du den Job verlierst'), ('Lohnsteuer', 'Schulen, Straßen und Co.')], {'numeric': False, 'stagger': 0.5})]),
    (4.8, [('kicker', 'Wusstest du?'), ('title', 'Dein Arbeitgeber zahlt die Sozialabgaben noch mal *fast genauso hoch* obendrauf.', {'size': 84})]),
    (5.0, [('kicker', 'Tipp'), ('title', 'Nicht das ganze Jahr gearbeitet?', {'size': 88}), ('body', 'Mach eine *Steuererklärung*. Oft gibt es Lohnsteuer zurück.')]),
    (5.0, [('title', 'Welcher Abzug hat dich am meisten *überrascht*?', {'size': 88}), ('pill', 'Nächster Teil', 'Diese 3 Sätze = Betrug'), ('follow',)]),
  ]),
  dict(part=3, file='Teil-3-Scam-Warnung.mp4', cards=[
    (4.8, [('title', 'Wenn dir jemand einen dieser *3 Sätze* schreibt, ist es *fast sicher Betrug*.', {'size': 92})]),
    (6.2, [('chat', 'Garantiert 10 % im Monat! Ich zeig dir, wie.'), ('kicker', 'Warnsignal 1'), ('body', '*Garantierte hohe Renditen* gibt es bei seriösen Anlagen nicht.')]),
    (6.2, [('chat', 'Schreib mir auf WhatsApp. Das Angebot gilt nur heute!'), ('kicker', 'Warnsignal 2'), ('body', '*Zeitdruck* und der Wechsel in private Chats. Du sollst nicht nachdenken.')]),
    (6.2, [('chat', 'Zahl einfach in Krypto oder mit Gutscheinkarten ein.'), ('kicker', 'Warnsignal 3'), ('body', '*Ungewöhnliche Zahlungswege.* Dieses Geld siehst du fast nie wieder.')]),
    (5.4, [('kicker', 'Bonus'), ('title', 'Schon reingefallen?'), ('body', 'Vorsicht vor Angeboten, dein Geld *gegen Gebühr* zurückzuholen. Oft ist das die zweite Masche.')]),
    (5.0, [('kicker', 'Was hilft'), ('steps', ['Anbieter in der *BaFin*-Unternehmensdatenbank prüfen', 'Im Ernstfall *Anzeige* bei der Polizei'])]),
    (5.0, [('title', 'Schick das jemandem, der das *wissen sollte*.', {'size': 88}), ('pill', 'Nächster Teil', '1.000 € steuerfrei'), ('follow',)]),
  ]),
  dict(part=4, file='Teil-4-Freistellungsauftrag.mp4', cards=[
    (4.6, [('title', '*1.000 €* im Jahr steuerfrei.', {'size': 104}), ('body', 'Trotzdem zieht die Bank vielen erst mal Steuern ab.', {'size': 56})]),
    (5.4, [('kicker', 'Sparerpauschbetrag'), ('title', 'Bis *1.000 €* Kapitalerträge pro Person und Jahr sind steuerfrei.', {'size': 84}), ('body', 'Zinsen, Dividenden und Kursgewinne.')]),
    (5.2, [('kicker', 'Ohne Freistellungsauftrag'), ('big', 264, {'prefix': '−', 'color': CORAL}), ('body', 'weg bei 1.000 € Zinsen. *25 % Abgeltungsteuer* plus Soli.')]),
    (6.4, [('kicker', "So geht's"), ('steps', ['Banking- oder Broker-App öffnen', 'Steuern › *Freistellungsauftrag*', 'Mehrere Banken? Die 1.000 € *aufteilen*'])]),
    (4.6, [('kicker', 'Schon zu viel gezahlt?'), ('title', 'Hol es dir über die *Steuererklärung* zurück.', {'size': 88})]),
    (5.0, [('title', 'Hast du schon einen gestellt? *Ja* oder *Nein*?', {'size': 88}), ('pill', 'Nächster Teil', 'Bevor du investierst'), ('follow',)]),
  ]),
  dict(part=5, file='Teil-5-Notgroschen.mp4', cards=[
    (4.6, [('title', 'Bevor du einen einzigen Euro investierst, brauchst du *das hier*.', {'size': 92})]),
    (3.8, [('title', 'Einen *Notgroschen*.', {'size': 120}), ('body', 'Geld für alles, was plötzlich kommt.', {'size': 56})]),
    (4.4, [('kicker', 'Zum Beispiel'), ('steps', ['Handy kaputt', 'Autoreparatur', 'Kaution für die Wohnung'], {'numbered': False, 'stagger': 0.45})]),
    (5.4, [('kicker', 'Wie viel?'), ('title', '*3 bis 6* Monatsausgaben.'), ('body', 'Beispiel: 1.200 € Ausgaben im Monat ergeben *3.600 bis 7.200 €*.')]),
    (5.6, [('kicker', 'Wo?'), ('title', 'Tagesgeld, getrennt vom Girokonto.', {'size': 88}), ('body', 'In der EU bis *100.000 €* pro Person und Bank gesetzlich abgesichert.')]),
    (5.0, [('kicker', 'Nicht hier'), ('title', 'Nicht in *Aktien oder Krypto*.', {'size': 92}), ('body', 'Die können genau dann im Minus sein, wenn du das Geld brauchst.')]),
    (4.8, [('kicker', 'So baust du ihn auf'), ('title', 'Dauerauftrag direkt nach dem Gehalt.', {'size': 88}), ('body', 'Auch 50 € im Monat sind ein Anfang.')]),
    (5.0, [('title', 'Welches Thema soll in *Staffel 2*?', {'size': 96}), ('body', 'Schreib es in die Kommentare.'), ('follow', 'Folgen für mehr')]),
  ]),
]

if __name__ == '__main__':
    os.makedirs(OUT_DIR, exist_ok=True)
    for v in VIDEOS:
        if ONLY and str(v['part']) not in ONLY: continue
        render(v, os.path.join(OUT_DIR, v['file']))
