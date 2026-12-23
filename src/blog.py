"""The Good Blog. Reads content/posts/*.md and hands build.py finished pieces.
A post shows up on its date (Central time) the next time the site is built. How to write one: docs/blog-playbook.md"""
import datetime, glob, html, json, os, re
from zoneinfo import ZoneInfo
import markdown, yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, "content")
COLORS = ("sky", "sun", "coral", "navy")
esc = html.escape


def today():
    return datetime.datetime.now(ZoneInfo("America/Chicago")).date()


def load(path):
    raw = open(path, encoding="utf-8").read()
    _, front, body = raw.split("---\n", 2)
    p = yaml.safe_load(front)
    p["body"], p["file"] = body.strip(), os.path.basename(path)
    p["words"] = len(re.findall(r"\w[\w'’]*", body))
    p["minutes"] = max(1, round(p["words"] / 220))
    return p


def all_posts():
    return sorted((load(f) for f in glob.glob(os.path.join(CONTENT, "posts", "*.md"))), key=lambda p: (p["date"], p["slug"]), reverse=True)


def live_posts():
    return [p for p in all_posts() if p["date"] <= today()]


def nice(d):
    return f"{d:%B} {d.day}, {d.year}"


def card(p, lead=False):
    return f'''<a class="post-card{" lead" if lead else ""}" href="/blog/{p["slug"]}">
  <span class="post-art {p["color"]}"><img src="/images/blog/{p["art"]}.svg" alt="" width="1000" height="760"{"" if lead else ' loading="lazy"'}></span>
  <span class="post-text"><span class="post-meta"><b>{esc(p["topic"])}</b> {p["minutes"]} min read</span>
  <h2>{esc(p["title"])}</h2><span class="post-desc">{esc(p["description"])}</span><span class="path-go">Read it</span></span>
</a>'''


def index_html():
    posts = live_posts()
    return '<div class="posts">' + "\n".join(card(p, i == 0) for i, p in enumerate(posts)) + "</div>"


def latest_html():
    p = live_posts()[0]
    return f'''<a class="latest" href="/blog/{p["slug"]}"><span class="path-tag sun">New on the blog</span><b>{esc(p["title"])}</b><span class="path-go">Read it</span></a>'''


def body_html(p):
    out = markdown.markdown(p["body"], extensions=["tables", "sane_lists", "toc"], extension_configs={"toc": {"toc_depth": "2"}})
    out = out.replace("<table>", '<div class="table-wrap" tabindex="0"><table>').replace("</table>", "</table></div>")
    return re.sub(r'<a href="(https?://[^"]+)"', r'<a href="\1" target="_blank" rel="noopener"', out)


def related(p, n=2):
    others = [q for q in live_posts() if q["slug"] != p["slug"]]
    return sorted(others, key=lambda q: q["topic"] != p["topic"])[:n]


def article_html(p, domain):
    url = f"{domain}/blog/{p['slug']}"
    more = related(p)
    faq = "".join(f"<details><summary>{esc(x['q'])}</summary><p>{esc(x['a'])}</p></details>" for x in p["faq"])
    src = "".join(f'<li><a href="{esc(s["url"])}" target="_blank" rel="noopener">{esc(s["label"])}</a></li>' for s in p["sources"])
    return f'''<article>
<header class="post-hero {p["color"]}"><div class="wrap post-hero-grid">
  <div class="stack">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/blog">The Good Blog</a> <span aria-hidden="true">/</span> {esc(p["topic"])}</nav>
    <h1>{esc(p["title"])}</h1>
    <p class="post-by">By That's Just Good · <time datetime="{p["date"]}">{nice(p["date"])}</time> · {p["minutes"]} min read</p>
  </div>
  <img src="/images/blog/{p["art"]}.svg" alt="" width="1000" height="760">
</div></header>
<div class="wrap post-wrap">
  <div class="quick"><h2>The quick answer</h2><p>{esc(p["answer"])}</p>
  <ul>{"".join(f"<li>{esc(t)}</li>" for t in p["takeaways"])}</ul></div>
  <div class="article">{body_html(p)}</div>
  <section class="post-faq"><h2>Quick questions</h2><div class="faq">{faq}</div></section>
  <div class="share-row"><button class="btn small" type="button" data-share data-url="{url}" data-title="{esc(p["title"])}">Share this</button><span class="muted" data-share-note role="status"></span></div>
  <section class="post-sources"><h2>Where this comes from</h2><ul>{src}</ul>
  <p class="muted">Checked {nice(p.get("updated") or p["date"])}. Rules change, so confirm with your school, program or award before you count on them.</p></section>
</div>
</article>
{f'<section class="band tight surface"><div class="wrap stack-lg"><h2>Keep reading</h2><div class="posts two">{"".join(card(q) for q in more)}</div></div></section>' if more else ""}'''


def schema(p, domain):
    url = f"{domain}/blog/{p['slug']}"
    org = {"@type": "Organization", "@id": domain + "/#org", "name": "That's Just Good", "url": domain + "/", "logo": domain + "/images/brand/icon-512.png"}
    graph = [org, {"@type": "BlogPosting", "@id": url + "#post", "headline": p["title"], "description": p["description"], "abstract": p["answer"],
                   "url": url, "mainEntityOfPage": url, "image": f"{domain}/images/blog/{p['slug']}.jpg", "datePublished": str(p["date"]),
                   "dateModified": str(p.get("updated") or p["date"]), "articleSection": p["topic"], "wordCount": p["words"], "inLanguage": "en-US",
                   "author": {"@id": org["@id"]}, "publisher": {"@id": org["@id"]}, "citation": [s["url"] for s in p["sources"]]},
             {"@type": "BreadcrumbList", "itemListElement": [
                 {"@type": "ListItem", "position": 1, "name": "Home", "item": domain + "/"},
                 {"@type": "ListItem", "position": 2, "name": "Blog", "item": domain + "/blog"},
                 {"@type": "ListItem", "position": 3, "name": p["title"], "item": url}]},
             {"@type": "FAQPage", "@id": url + "#faq", "mainEntity": [
                 {"@type": "Question", "name": x["q"], "acceptedAnswer": {"@type": "Answer", "text": x["a"]}} for x in p["faq"]]}]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False).replace("</", "<\\/")


def rss(domain):
    items = "".join(f'''<item><title>{esc(p["title"])}</title><link>{domain}/blog/{p["slug"]}</link><guid>{domain}/blog/{p["slug"]}</guid>
<pubDate>{p["date"]:%a, %d %b %Y} 12:00:00 GMT</pubDate><description>{esc(p["description"])}</description></item>\n''' for p in live_posts())
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>The Good Blog from That's Just Good</title><link>{domain}/blog</link>
<atom:link href="{domain}/blog/feed.xml" rel="self" type="application/rss+xml"/><description>Straight answers about volunteering, service hours and everyday good.</description><language>en-us</language>
{items}</channel></rss>
'''
