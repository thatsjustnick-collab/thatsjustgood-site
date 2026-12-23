"""Makes everything a blog post needs to be shared, from the `social` part of its front matter:
  content/share/<slug>.jpg      the picture that shows when someone texts or posts the link (committed, used by the site)
  social-out/<slug>/1.jpg ...   carousel, 1080 x 1350, for Instagram, Facebook and LinkedIn
  social-out/<slug>/story.jpg   story, 1080 x 1920, with open space for a question sticker
  social-out/<slug>/reel.mp4    reel, 1080 x 1920, with original music and sound effects (tools/reel_sound.py)
  social-out/<slug>/captions.md the words for each app
Run: python3 tools/social.py <slug or "all"> [stills]     Needs playwright, opencv-python-headless, numpy and ffmpeg.
Slides: cover, words, list, stat, end. Themes: sky, sun, coral, navy, paper. *Stars* put a highlighter on words."""
import html, os, pathlib, re, shutil, subprocess, sys, tempfile
import cv2, numpy as np
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import blog, reel_sound

THEMES = {  # background, words, highlighter, words on the highlighter
    "sky": ("#8ED1FC", "#13294B", "#FFFFFF", "#13294B"), "sun": ("#FFC83D", "#13294B", "#FFFFFF", "#13294B"),
    "coral": ("#FF5B4A", "#13294B", "#FFC83D", "#13294B"), "navy": ("#13294B", "#FFFFFF", "#FF5B4A", "#13294B"),
    "paper": ("#F4F8FB", "#13294B", "#FFC83D", "#13294B")}
uri = lambda *p: ROOT.joinpath(*p).as_uri()
rich = lambda s: re.sub(r"\*([^*]+)\*", lambda m: f"<em{' class=o' if len(m[1]) < 18 else ''}>{m[1]}</em>", html.escape(s))
CSS = "".join(f"@font-face{{font-family:{n};font-weight:{w};src:url({uri('tools', 'fonts', f'{n.lower()}-latin-{w}-normal.woff2')})}}" for n, w in (("Unbounded", 800), ("Unbounded", 900), ("Figtree", 600), ("Figtree", 700))) + """
*{box-sizing:border-box;margin:0}html,body{background:transparent}
#c{position:relative;overflow:hidden;font-family:Figtree;font-weight:700}
.w{position:absolute;left:76px;display:flex;flex-direction:column;justify-content:center}
h1{font-family:Unbounded;font-weight:800;line-height:1.2;letter-spacing:-.02em;text-wrap:balance}
em{font-style:normal;background:var(--mark);color:var(--on);padding:.02em .2em .06em;border-radius:.22em;-webkit-box-decoration-break:clone;box-decoration-break:clone}
p{font-weight:600;line-height:1.35;text-wrap:balance}
em.o{white-space:nowrap}
.k{align-self:flex-start;background:#13294B;color:#fff;font-size:30px;padding:12px 26px;border-radius:99px;margin-bottom:30px}
.n{font-family:Unbounded;font-weight:900;line-height:1;letter-spacing:-.05em;width:max-content;color:var(--mark);margin-bottom:30px}
.s{font-size:26px;opacity:.85;margin-top:36px}
ul{list-style:none;padding:0;display:grid;gap:22px;margin-top:44px}li{display:flex;align-items:center;gap:26px;background:#fff;color:#13294B;border-radius:28px;padding:22px 30px;font-size:46px}
li i{flex:none;width:58px;height:58px;border-radius:18px;background:#FFC83D;display:grid;place-items:center}
.u{align-self:flex-start;background:#FF5B4A;color:#13294B;border-radius:99px;font-size:40px;padding:22px 40px;margin-top:44px}
.a{position:absolute;object-fit:contain}
.f{position:absolute;left:76px;right:76px;display:flex;align-items:center;justify-content:space-between}
.d{display:flex;gap:10px}.d i{width:14px;height:14px;border-radius:9px;background:currentColor;opacity:.3}.d i.o{opacity:1;width:40px}
"""
TICK = '<i><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#13294B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l5 5L19 7"/></svg></i>'
ARROW = '<svg width="70" height="44" viewBox="0 0 35 22" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 11h30M23 2l9 9-9 9"/></svg>'
FIT = """()=>document.querySelectorAll('.w').forEach(b=>{const n=b.querySelector('.n');if(n){let f=400;do n.style.fontSize=(f-=4)+'px';while(n.offsetWidth>b.clientWidth)}
const h=b.querySelector('h1');let f=+b.dataset.max;const big=()=>{const k=[...b.children],m=e=>parseFloat(getComputedStyle(e).marginTop)+parseFloat(getComputedStyle(e).marginBottom);return k.reduce((y,e)=>y+e.offsetHeight+m(e),0)>b.clientHeight||h.scrollWidth>b.clientWidth};
h.style.fontSize=f+'px';while(big()&&f>34)h.style.fontSize=(f-=2)+'px'})"""


def slide(s, i, n, mode):
    """mode: post (carousel), or for the reel: art (the drawing alone) and text (everything else), both see-through."""
    reel, (bg, fg, mark, on) = mode != "post", THEMES[s["theme"]]
    H, art, cover = 1920 if reel else 1350, s.get("art"), s["kind"] == "cover"
    top, bottom = (250, 1560) if reel else (76, H - 170)          # reels keep clear of the app's own buttons
    ah = (640 if reel else 500) if cover else (520 if reel else 420)
    wt, wh = (top + ah + 44, bottom - top - ah - 44) if art else (top, bottom - top)
    width = 880 if reel else 928
    pic = f'<img class="a" src="{uri("content", "art", art + ".svg")}" style="left:76px;top:{top}px;width:{width}px;height:{ah}px">' if art and mode != "text" else ""
    body = ""
    if mode != "art":
        inner = f'<h1>{rich(s["title"])}</h1>'
        if cover: inner = f'<span class="k">{html.escape(s["kicker"])}</span>' + inner
        if s["kind"] == "stat": inner = f'<div class="n">{html.escape(s["number"])}</div>' + inner + f'<p class="s">{html.escape(s["source"])}</p>'
        if s["kind"] == "list": inner += "<ul>" + "".join(f"<li>{TICK}{html.escape(x)}</li>" for x in s["items"]) + "</ul>"
        if s["kind"] == "end": inner = f'<img src="{uri("src", "brand", "icon.svg")}" style="width:210px;border-radius:46px;border:6px solid #fff;margin-bottom:50px">' + inner
        if s.get("text"): inner += f'<p style="font-size:46px;margin-top:32px">{rich(s["text"])}</p>'
        if s["kind"] == "end": inner += f'<span class="u">{html.escape(s["url"])}</span>'
        logo = f'<img src="{uri("src", "brand", "logo-horizontal-reversed.svg" if s["theme"] == "navy" else "logo-horizontal.svg")}" style="height:{66 if reel else 62}px">'
        dots = "" if reel else f'<div class="d">{"".join(f"""<i class="{"o" if k == i else ""}"></i>""" for k in range(n))}</div>' + (ARROW if i < n - 1 else '<span style="width:70px"></span>')
        body = f'<div class="w" style="top:{wt}px;height:{wh}px;width:{width}px{";justify-content:flex-start" if art else ""}" data-max="{104 if cover else 72 if s["kind"] == "stat" else 92}">{inner}</div><div class="f" style="top:{1600 if reel else H - 128}px">{logo}{dots}</div>'
    return f'<div id="c" style="width:1080px;height:{H}px;color:{fg};--mark:{mark};--on:{on};{"" if reel else "background:" + bg}">{pic}{body}</div>'


def story(p):
    s = p["social"]["slides"][0]; bg, fg, mark, on = THEMES[s["theme"]]
    return f'''<div id="c" style="width:1080px;height:1920px;background:{bg};color:{fg};--mark:{mark};--on:{on}"><img class="a" src="{uri("content", "art", s["art"] + ".svg")}" style="left:120px;top:250px;width:840px;height:560px">
    <div class="w" style="top:840px;height:330px;width:928px" data-max="92"><h1>{rich(p["social"]["story"])}</h1></div><div class="f" style="top:1610px;justify-content:center"><img src="{uri("src", "brand", "logo-horizontal.svg")}" style="height:80px"></div></div>'''


def share(p):
    col = {"navy": "#1E6FB0"}.get(p["color"]) or THEMES[p["color"]][0]
    fg = "#fff" if p["color"] == "navy" else "#13294B"
    logo = "logo-horizontal-reversed.svg" if p["color"] == "navy" else "logo-horizontal.svg"
    return f'''<div id="c" style="width:1200px;height:630px;background:{col};color:{fg}"><img class="a" src="{uri("content", "art", p["art"] + ".svg")}" style="left:690px;top:80px;width:460px;height:470px">
    <div class="w" style="left:60px;top:60px;height:400px;width:600px" data-max="60"><h1>{html.escape(p["title"])}</h1></div><div class="f" style="left:60px;top:512px"><img src="{uri("src", "brand", logo)}" style="height:58px"></div></div>'''


W, H, FPS, WIPE = 1080, 1920, 30, 8
ease = lambda t: 1 - (1 - min(1.0, max(0.0, t))) ** 3
def bounce(t):                                                   # grows a little past full size, then settles
    t = min(1.0, max(0.0, t)); return 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2


def over(base, png, zoom=1.0, dy=0, turn=0.0, k=1.0):
    if zoom != 1 or dy or turn:
        m = cv2.getRotationMatrix2D((W / 2, 580), turn, max(zoom, .01)); m[1, 2] += dy
        png = cv2.warpAffine(png, m, (W, H), flags=cv2.INTER_LINEAR)
    a = cv2.merge([cv2.convertScaleAbs(png[:, :, 3], alpha=k)] * 3)
    return cv2.add(cv2.multiply(base, 255 - a, scale=1 / 255), cv2.multiply(png[:, :, :3], a, scale=1 / 255))


def reel(slides, layers, out, slug, mood):
    lengths, silent = [], out.with_name("silent.mp4")
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(silent)], stdin=subprocess.PIPE)
    prev, total = None, 0
    for i, (s, (art, text)) in enumerate(zip(slides, layers)):
        c = THEMES[s["theme"]][0]; back = np.full((H, W, 3), [int(c[j:j + 2], 16) for j in (5, 3, 1)], np.uint8)
        words = len(" ".join([s["title"], s.get("text", ""), s.get("number", ""), *s.get("items", [])]).split())
        n = int(FPS * (2.8 if s["kind"] == "end" else min(3.8, max(2.0, .8 + words / 5))))
        n = reel_sound.snap(n, mood); lengths.append(n)           # scenes change on the beat
        still = over(back, text)
        for f in range(n):
            t = 1 if i == 0 else ease((f - 3) / 10)               # the first frame is complete: it's the cover people see
            now = still if t == 1 else over(back, text, dy=int((1 - t) * 110), k=t)
            if art is not None:                                   # the drawing pops in, then sways
                now = over(now, art, zoom=1 if i == 0 else bounce((f - 4) / 13), turn=2.2 * np.sin(f / FPS * 3.4))
            if prev is not None and f < WIPE:
                y = int(H * (1 - ease((f + 1) / WIPE)))
                mix = prev.copy(); mix[y:] = now[:H - y]; now = mix
            enc.stdin.write(now.tobytes()); total += 1
        prev = now
    enc.stdin.close()
    if enc.wait(): sys.exit("ffmpeg failed")
    wav = out.with_name("sound.wav")
    reel_sound.make(lengths, wav, slug, mood, [a is not None for a, _ in layers])
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(silent), "-i", str(wav), "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(out)], check=True)
    silent.unlink(); wav.unlink()
    return total / FPS


def main():
    want, stills = (sys.argv[1] if len(sys.argv) > 1 else "all"), "stills" in sys.argv
    posts = [p for p in blog.all_posts() if want in ("all", p["slug"])] or sys.exit(f"No post called {want}")
    tmp = pathlib.Path(tempfile.mkdtemp())
    with sync_playwright() as pw:
        page = pw.chromium.launch().new_page(viewport={"width": 1200, "height": 1920})
        def shot(markup, file, w, h, clear=False):
            (tmp / "s.html").write_text(f"<!doctype html><meta charset=utf-8><style>{CSS}</style>{markup}", encoding="utf-8")
            page.goto((tmp / "s.html").as_uri()); page.evaluate("document.fonts.ready"); page.evaluate(FIT)
            page.screenshot(path=str(file), clip={"x": 0, "y": 0, "width": w, "height": h}, **({"omit_background": True} if clear else {"type": "jpeg", "quality": 90}))
        blogcard = dict(posts[0], title="Straight answers about doing good", color="sun", art="notebook")
        for folder in ("src/brand",):                             # the picture for the blog's front page
            shot(share(blogcard), ROOT / folder / "share-blog.jpg", 1200, 630)
        for p in posts:
            out = ROOT / "social-out" / p["slug"]; shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)
            (ROOT / "content" / "share").mkdir(exist_ok=True)
            shot(share(p), ROOT / "content" / "share" / f"{p['slug']}.jpg", 1200, 630)
            soc = p["social"]; slides = soc["slides"]; layers = []
            for i, s in enumerate(slides):
                shot(slide(s, i, len(slides), "post"), out / f"{i + 1}.jpg", 1080, 1350)
                if not stills:
                    shot(slide(s, i, len(slides), "text"), tmp / "t.png", 1080, 1920, True)
                    text = cv2.imread(str(tmp / "t.png"), cv2.IMREAD_UNCHANGED); art = None
                    if s.get("art"):
                        shot(slide(s, i, len(slides), "art"), tmp / "a.png", 1080, 1920, True); art = cv2.imread(str(tmp / "a.png"), cv2.IMREAD_UNCHANGED)
                    layers.append((art, text))
            shot(story(p), out / "story.jpg", 1080, 1920)
            link = f"https://thatsjustgood.com/blog/{p['slug']}"
            (out / "captions.md").write_text(f"# {p['title']}\n\n{link}\n\n## Instagram and reel\n\n{soc['instagram']}\nLink in bio.\n\n## Facebook\n\n{soc['facebook']}\n{link}\n\n## LinkedIn\n\n{soc['linkedin']}\n{link}\n\n## Text to a friend\n\n{soc['text']} {link}\n\n## Story\n\nPost story.jpg, add a question or poll sticker in the open space, then add the link sticker.\n", encoding="utf-8")
            print(p["slug"], len(slides), "slides", "" if stills else f"reel {reel(slides, layers, out / 'reel.mp4', p['slug'], soc.get('sound', 'bright')):.1f}s")
    shutil.rmtree(tmp)


main()
