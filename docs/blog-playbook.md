# The Good Blog playbook

One post every Monday at thatsjustgood.com/blog. The job of every post: answer one real question better than anyone else, then make it easy to start doing good. My Impact Hub is where people go next, so each post links to it once or twice, in a helpful spot.

## Who we write for
Students and parents, club and chapter leaders, everyday helpers, and people who run volunteering at work. Pick one reader per post.

## How it should sound
- Like a friend who knows this stuff. Short sentences, common words, about a 7th grade reading level.
- Answer the question in the first few lines. Then give steps people can use today.
- Fresh and specific. Real examples ("sorted 40 boxes of canned food"), never filler.
- No long dashes. No "it's not just X, it's Y." No buzzwords (tools/check_posts.py lists them).
- Never make a hard moment about us, and never use guilt.
- Don't invent people, quotes, results or That's Just Good stories. Label made-up samples as samples.

## Facts
- Every number and rule comes from a page you opened that day. Prefer the original source (government, the school, the organization) and list it in `sources`.
- Say what year a number is from and who it covers.
- Rules differ by school, chapter and award. Say "ask first" and never promise that hours will count.
- Taxes, law, health and immigration: explain in general and send people to a professional.
- That's Just Good does not run gift matching or donation programs. Never offer them.
- Hub facts and prices: use only what src/pages/impact-hub.html says today. Never call the Hub an official award.
- Don't use the names or work of Nick's employer or other organizations as if they were ours.

## A post file
`content/posts/YYYY-MM-DD-slug.md`. Copy the newest post and change everything. The date is the Monday it goes live; future posts stay hidden until a build on or after that day.
800 to 1,500 words, three takeaways, at least three questions, at least two sources, one or two links to `{{impact-hub}}`, and a link to another post when it fits (`/blog/slug`). `topic` is one of: Students, Everyday good, Clubs and groups, At work, Families, Animals. Rotate `color`: sky, sun, coral, navy.

## Drawings
We draw our own, in `content/art/name.svg` (1000 x 760). Flat shapes, brand colors only (#13294B #FF5B4A #8ED1FC #FFC83D #1E6FB0 #FFFFFF, small brown or green accents), round corners, and a friendly face with the coral smile whenever it fits. No real people, no known characters, no other brand's logo. Make at least one new drawing per post and check it on every color it sits on.

## Social kit
The `social` part of the post: 6 slides (5 to 8), a story question, and different words for Instagram, Facebook, LinkedIn and a text to a friend.
- Slide 1 stops the scroll: a question or a surprise in under 10 words.
- One idea per slide. Under 20 words. Star the *few words* that matter.
- Change the background every slide. Use a drawing on at least three.
- The last slide asks for one easy thing: tag someone, send it, save it.
- Every reel gets its own original music, with a whoosh and pop on each change. It's automatic and free to use. Add `sound: warm` under `social` for a serious topic; the default is `bright`.
- Each app gets its own words. Instagram is warm and short, Facebook talks to parents and neighbors, LinkedIn talks to people who lead teams.

## Steps
1. `git pull --rebase`, then pick the next topic in content/calendar.md.
2. Research, write the post, draw the art.
3. `python3 tools/social.py <slug>` and look at every slide, the story and three moments of the reel.
4. `python3 tools/check_posts.py`, `python3 src/build.py`, `npm test`.
5. Look at the page on a phone width and a wide screen.
6. Mark the topic done in the calendar. Commit content, src and site. Push to main. Netlify publishes it.
Needs: `pip install markdown pyyaml playwright opencv-python-headless numpy --break-system-packages`, `playwright install chromium`, ffmpeg, `npm install`.
