"""Checks every blog post before it goes live. Run: python3 tools/check_posts.py   (exits 1 if anything is wrong)"""
import os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src"))
import blog

BANNED = ["tapestry", "delve", "game-changer", "game changer", "unlock", "elevate", "leverage", "landscape", "journey", "in today's", "make a difference in", "robust",
          "seamless", "empower", "foster a", "it's not just", "more than just", "dive in", "testament", "gift matching", "donation matching"]
SLUGS = {"impact-hub", "community", "team-building", "kids", "partners", "podcast", "books", "about", "contact", "plan", "home", "blog"}
bad = []
posts = blog.all_posts()
slugs = [p["slug"] for p in posts]
for p in posts:
    say = lambda m: bad.append(f"{p['file']}: {m}")
    raw = open(os.path.join(blog.CONTENT, "posts", p["file"]), encoding="utf-8").read()
    if p["file"] != f"{p['date']}-{p['slug']}.md": say("file name should be the date, then the slug")
    if slugs.count(p["slug"]) > 1: say("slug is used twice")
    if "—" in raw or "–" in raw: say("has a long dash; use a period or comma")
    for w in BANNED:
        if w in raw.lower(): say(f"has '{w}'")
    if not 700 <= p["words"] <= 1700: say(f"{p['words']} words; aim for 800 to 1,500")
    if not 30 <= len(p["seo_title"]) <= 60: say(f"seo_title is {len(p['seo_title'])} characters; keep it 30 to 60")
    if not 110 <= len(p["description"]) <= 160: say(f"description is {len(p['description'])} characters; keep it 110 to 160")
    if p["color"] not in blog.COLORS: say("color must be one of " + ", ".join(blog.COLORS))
    if len(p["takeaways"]) != 3: say("needs exactly 3 takeaways")
    if len(p["faq"]) < 3: say("needs at least 3 questions")
    if len(p["sources"]) < 2: say("needs at least 2 sources")
    if "{{impact-hub}}" not in p["body"]: say("needs one link to My Impact Hub")
    if p["body"].count("{{impact-hub}}") > 2: say("links to the Hub more than twice; keep it helpful, not salesy")
    for s in re.findall(r"\{\{([\w-]+)\}\}", p["body"]):
        if s not in SLUGS: say(f"unknown page link {{{{{s}}}}}")
    for s in re.findall(r"\]\(/blog/([\w-]+)", p["body"]):
        if s not in slugs: say(f"links to a missing post: {s}")
    cited = {s["url"] for s in p["sources"]}
    for u in re.findall(r"\]\((https?://[^)]+)\)", p["body"]):
        if u not in cited: say(f"link is missing from sources: {u}")
    soc = p.get("social") or {}
    for k in ("slides", "story", "instagram", "facebook", "linkedin", "text"):
        if not soc.get(k): say(f"social is missing '{k}'")
    sl = soc.get("slides") or []
    if not 5 <= len(sl) <= 8: say("use 5 to 8 slides")
    if sl and (sl[0]["kind"] != "cover" or sl[-1]["kind"] != "end"): say("slides start with a cover and finish with an end")
    if any(a["theme"] == b["theme"] for a, b in zip(sl, sl[1:])): say("two slides in a row have the same color")
    for s in sl:
        if s["kind"] == "stat" and not s.get("source"): say("a number slide needs its source")
    for a in {p["art"], *(s["art"] for s in sl if s.get("art"))}:
        if not os.path.exists(os.path.join(blog.CONTENT, "art", a + ".svg")): say(f"missing drawing content/art/{a}.svg")
    if p["date"] <= blog.today() and not os.path.exists(os.path.join(blog.CONTENT, "share", p["slug"] + ".jpg")): say("missing share image; run tools/social.py")
print("\n".join(bad) if bad else f"All {len(posts)} posts pass.")
sys.exit(bool(bad))
