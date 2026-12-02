# Where to search

How to read each gallery's cards, what to keep, and which sites refuse scripts. Checked by hand on the dates given; a site changes, so say in the report what no longer reads.

## From a cloud session (checked 2026-11-29)

- **Awwwards** resets every connection from cloud addresses. Use its Sites of the Day feed instead: https://feeds.feedburner.com/awwwards-sites-of-the-day (about 30 recent winners, each with its picture URL). Find each pick's live site and look at it; the picture URL still works as `thumb`. Never route pages through a reader service.
- **Readable:** recent.design (Godly now redirects there: https://recent.design/websites), Minimal Gallery (its feed; the site shows a bot check at times), Fonts In Use.
- **Feeds for the daily run** (checked 2026-12-02, in [feeds.json](feeds.json)): Awwwards Sites of the Day, FWA of the Day (its sitemap and each winner's page tags, never its `/api`), CSSWinner (jury scores on each item page), ilovecreatives Internet Gems, Codrops, recent.design (its sitemap), Minimal Gallery, and three part galleries: Footer Design (footers, its sitemap), Supahero (heroes, the links on its front page; no sitemap) and 404s.design (404 pages: the find is the live 404 address its page links). Bluesky's public API for the accounts in the owner's `follow.json`.
- **Blocked, empty or off limits:** Siteinspire (its robots.txt shuts out AI crawlers), Lapa Ninja and Land-book (bot check), Savee and Mobbin (sign-in), Behance (mostly stock), Screenlane (403), Httpster and Typewolf (stopped updating), CSS Design Awards (down), **Dribbble search** (its robots.txt disallows `/search/`), **Navbar Gallery** (its robots.txt shuts out AI crawlers and AI use). OG Image Gallery is open, but a share image is never seen on the live site, so it is not a daily source. Try again, but do not spend long.
- Many gallery items are old (recent.design goes back years). Prefer the last few months, and say how many kept finds are older.

## Reading each gallery

Each candidate takes its title, thumbnail and link from the same card on the listing page, so it always opens the thing that was found. Use the smallest size that still reads at about 400 px wide. The link is the item's own page, never the listing. These were checked by reading the plain listing HTML, without a login (2026-11-14):

- **Awwwards:** use `/websites/sites_of_the_day/`, which already meets the award floor. For older winners, `?page=N` goes back through the years (around page 120 is 2016), and `/websites/sites_of_the_year/` holds each year's best in two pages (from 2014, checked 2026-11-16). Each card's `figure-rollover__link` has the title (`aria-label`) and the site page (`/sites/<slug>`), and its image's `data-srcset` has the `thumb_440_330` size.
- **Recent:** each card's image is the poster (`…/recording/poster/640.webp`). The link next to it is labelled `View post: <title>` and goes to `/i/<id>-<slug>`.
- **Recent, its other listings** (checked 2026-11-24). The plain HTML holds the first 20 cards of a listing and `?page=N` gives the same 20, so narrow by category for more. Cards read as above; the thumbnail is the card's own `img` (`…/items/<id>/0/poster/<size>.webp` or `…/0/image/…`).
  - The feed, `/?category=<kind>`: `web`, `interface` (app and product screens), `branding`, `illustration`, `posters`, `print`, `motion`.
  - `/websites?category=<kind>` narrows sites by what they are (`portfolio`, `ecommerce`, `saas`, `food-drink`, `architecture`, `photography`…).
  - For an app: `/app-store-screenshots` and `/app-icons`, each with `?category=<App Store category>` (`finance`, `productivity`, `health-fitness`…). An icon card's link has the app's name as its text, not `View post:`; its image is `…/app-store/icon/192.webp`.
  - `/og-images` (social sharing images, `?category=` as for websites) and `/launch-videos` (product and brand films, `?category=ai`, `design`, `hardware`…).
- **Dark Mode Design:** each card is a link to the live site around an image whose `alt` is the title.
- **Wikimedia Commons:** `thumburl`, with `descriptionurl` as the link.
- **Footer Design** (footer.design): website footers only. Browse by look, `/styles/<style>/` (`typographic`, `small-type`, `large-type`, `grid`, `cards`, `animated`, `dark`, `bold`…), and follow the listing's own `?…_page=2` link for more. Each card is a link to `/sites/<slug>` around an image whose `alt` is the title (skip the one whose `alt` ends in `Favicon`); the link after it is the live site.
- **CTA Gallery** (cta.gallery): call-to-action sections only. Browse a kind, `/categories/<kind>` (`button`, `call-to-buy`, `download`, `form`, `modal-pop-up`, `navigation`, `newsletter`, `pricing`). Each card is a link to `./cta/<slug>` whose text is the title, around an image with a `srcset`; take its `scale-down-to=512` size. The link after it is the live site. Its `/templates` and the template links between cards are its own ads, not candidates.
- **Codrops demos** (tympanus.net/codrops/demos/): effects built by front-end developers, each a live demo page with the write-up on how it is built. `?tag=<tag>` narrows it (`gsap`, `scroll`, `webgl`, `carousel`, `typography`…; the tags are on each card). Each card is an `article`: the title is its heading, the image its `400x300` thumbnail, and its first link the live demo (all checked 2026-11-24).
- **Minimal Gallery:** its search box returns nothing to a script (`?s=` always says 0 results), so browse a tag: `/tag/<tag>/` (`food-drink`, `portfolio`, `e-commerce`, `editorial`…; the tags are listed on the home page), `/page/N/` for more. Each card's link has `aria-label="View details for <title>"` and goes to the item page; its `img` `srcset` has the `-768x426` size. Open the live site from the item page.
- **httpster:** it has no search (`/search/` is a 404). Browse by what the site is, `/type/<type>/` (`food-drink`, `online-store`, `service`…), or by look, `/style/<style>/` (`typographic`, `brutalist`, `print`, `photographic`…), `?page=N` for more. Each card is an `article.Preview`: the image is `.Preview__img` (relative, on httpster.net, 300 px wide), the title and item page are `.Preview__title`, and `.Preview__ext` is the live site.
- **ilovecreatives Internet Gems** (ilovecreatives.com/internet-gem-websites): sites picked by hand, many small studios, portfolios and shops. Browse a category, `/internet-gem-websites/category/<name>` (`portfolio`, `studio`, `agency`, `architecture`, `food & beverage`, `e-commerce`, `fashion`, `experimental`, `type foundry`…, encoded with `+`; `✹ site of the week` is its own pick of picks), and follow the listing's `?offset=…` link for more. Each card is an `article.BlogList-item`: `.BlogList-item-title` is the title and item page, and the `img` `data-src` is the thumbnail (add `?format=500w`). The item page links the live site under "Designed and Developed by" and names its typefaces under "Fonts Used". Never use `/search` or `?tag=`: its `robots.txt` keeps scripts out of both (checked 2026-11-26).
- **Fonts In Use:** its `robots.txt` asks scripts to keep out of `/search` and to wait 10 s between requests: never use the search, and pace every request. Browse a tag instead, `/tags/<id>/<name>` (a subject: `/tags/1428/bakeries`), or a format, `/in/2/formats/<id>/<name>` (`4/packaging`, `7/signs`, `12/posters-flyers`, `6/books`, `9/branding-identity`), or a topic, `/in/1/topics/<id>/<name>` (`30/food-beverage`). The ids are not guessable: read them from the links on a use page or a listing. Each card's link (`/uses/<id>/<slug>`) holds the title in `.fiu-galleryItem__headline`, and its `img` is the thumbnail.

**Behance** answers a script with 403 and asks AI agents to keep out in its `robots.txt`: skip it. **siteinspire** (429), **Land-book**, **Lapa Ninja** and **landing.love** (403) refuse scripted requests to their listings, so skip them. **One Page Love** answers, but its pages ask scripts to use its API, which needs a key: skip it too. **Best Website Gallery**'s search matches only site names and returns mostly sites from 2009–2011: skip it. (All checked 2026-11-21.) A site that refuses scripts is not worked around, here or anywhere: no other client, no pacing around the limit, no archive. If the owner pastes a page from one, take it as a seed.

A source whose cards you cannot read is skipped. Say so in the report. Never screenshot a listing to fake one.

## Keeping

A find is not a reference. Open it full size and drop anything weak before it goes to To review. A weak pass means fewer keeps, not a lower bar.

## Galleries

- **Awwwards.** Open the site page, not the listing card. Keep Site of the Day, Month, or Year, or an Honorable Mention with overall and Design ≥ 7.5. Drop any 4s, and any gate or password wall. An older winner: open the live site, and drop it if the domain is dead, parked, or now another site. Never reach it through an archive.
- **siteinspire, Recent** (recent.design/websites), **Minimal Gallery, httpster, Internet Gems.** These are curated, not scored. Keep a live page with one clear idea: a crop, a component, or an arrangement. Drop a page that is a template's defaults with nothing of its own. Never drop for a look (a gradient, a typeface, a colour): that is theirs to choose. On Recent, open the source URL on the item.
- **Fonts In Use.** Print, signage, packaging, books and identities, each with its typefaces named: the place for the far reference (`screen: no`), and for type when the library has little. Its `web` and `software-apps` formats are screens like any gallery's. Keep a use with one clear idea (a crop, a type pairing, a material); its typefaces go in the why. Use the use page's own image (the use-media thumb), never the shop or studio it shows.
- **Footer Design, CTA Gallery.** One part each, the footer or the call to action: search them when that part is asked for or the library is thin on it. Same test as the curated galleries: a live page with one clear idea. Give the live site as `site`.
- **Recent's other listings.** `interface`, app screenshots and app icons are screens and marks for an app, judged like a gallery's. `branding`, `posters` and `print` are the far reference (`screen: no`), and a graphic's own references when the brief is a poster or a card; `og-images` when it is a social post. `illustration` is imagery, never a site.
- **Recent motion, launch videos, Codrops demos.** Only for motion, when it is asked for. Keep a piece whose motion is one idea you can name in a line (a reveal, a transition, type set moving). A Codrops demo is a demo, not a product: it gives one move, never the look of a site. Open it and watch it, never judge it from the thumbnail.
- **Dark Mode Design.** Only when the look is dark.
- **Muzli.** Only a way to reach the original, which then has to pass its own test.

## Dribbble

**Not searched (2026-12-02):** its robots.txt disallows `/search/*`, the listings this script read, and its terms forbid copying by automated scraping. Shots the owner sends stay welcome (`taste inbox` with their links). What follows is kept for reference only.

The script reads the listing a browser renders, and only that: shot pages ask for human verification, so it never opens one. When the site answers with a verification page or a limit, stop, say so in the report, and go on without Dribbble. Never retry around it. Use the script on a popular listing for this year:

```
node scripts/dribbble-cards.mjs "https://dribbble.com/search/shots/popular/product-design?q=text+editor+screen&timeframe=year" --scrolls 4
```

It prints `id-slug`, likes, views, designer, image URL, and title, sorted by likes. With `--candidates` it prints them as JSON rows for `taste inbox` (link, thumb, image, title, from), the why left for you to write after looking. It drops shots under 100 likes (`--min-likes` changes that), and what is never a screen for any product by slug and title: merch, CVs, worksheets, seasonal cards, stickers and mockups. It says on stderr how many it dropped and for which words. `--scrolls 0` reads the first screen only.

That list is short on purpose. A kind of product (a dashboard, a CRM, a chatbot, an editor) or a look (a poster, an illustration, a logo) is a candidate for some brief, so it is never in the default. When the brief rules one out, you pass it: `--drop "a,b"`. `--keep "a,b"` brings a default word back. A keep's full-size image is saved from `cdn.dribbble.com` (`<url>?resize=1600x1200`), as the one case of saving above.

- Use a category path and the form, not the word: `/product-design?q=…`, `/mobile?q=…`, `/web-design?q=…`.
- If most of what gets through is off-form, the query is wrong. Fix the query rather than scrolling further.
- A product's category can be swamped by stores. Query the thing people do with it, and `--drop` what the brief rules out.
- A thin query ignores `timeframe=year`: the shot ids show it.
- Run one query at a time. If a query returns 0 cards, do not retry it: note it in the report (a verification page or a limit, when the script says so).
- **Popular is not good.** Dribbble's popular order mixes likes with recency, so the top of a listing is often just new. Rank by likes, never by position on the page.
- **Likes grow with age.** Shot ids rise over time, so compare likes between shots of similar id. A shot whose id is far below the rest is years old: keep it only if nothing about it looks dated.
- **Judge the designer, not only the shot.** One designer with several near-identical shots in a listing is a concept studio: keep at most one of theirs.
- For the pool, the mechanical cuts are enough: off-topic, the likes floor, one per near-identical designer. At the shortlist, keep a shot when you can name its idea in one line, it stands out on likes in its own listing, and it looks current. Drop broken work: AI mush (garbled text, melted shapes), fake browser chrome. Never drop for a look (a gradient, a typeface, a colour): a family may rely on it, and they choose.
- A Dribbble illustration is imagery, never a site.
