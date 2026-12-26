# The platypus who went home

**Visit the site: https://ficcc.github.io/platypus-australia/**

A free website for children aged 7 to 12. It has a platypus in 3D to spin around, and the true story of one platypus who was rescued from a drought in 2019 and went home again. Every fact links to its source.

It is one of the [Australian Animal Stories](https://ficcc.github.io/bush-and-burrow/), and a sister of [Humpback whales around Australia](https://ficcc.github.io/humpbacks-australia/) and [The wombat who moved in](https://ficcc.github.io/wombat-australia/).

## What it shows

- **The front page**: a platypus in 3D. Tap a part to see what it does and how we know. Below it are the seven chapters of the story. Devices without 3D get a picture and the same words.
- **The platypus who went home** (`story.html`): scroll from the drying ponds at Tidbinbilla to the zoo in Sydney and back, until the day his tag was heard for the last time. On the way, hunt with your eyes shut, fill the pond, hear his first ping, and spot the platypus.
- **Sources** (`sources.html`): who told us each fact, what the sources disagree on, and what we made up.

## What it does not show

- The real positions of the ponds. See "The study's data" below.
- Why he went quiet. Nobody knows.
- A name for him. Scientists call him M5.

## Running it

You need Node 22 or later.

```
npm ci
npm run dev        # opens the site for editing
npm run build      # writes the finished site to dist/
```

Checks: `npm run typecheck`, `npm test`, `npm run e2e` (browser tests) and `npm run check:private`. The browser tests draw 3D on the graphics card. Only on GitHub, which has none, does the processor do it.

## The study’s data

The study’s data is not in this repository. No licence is stated for it, and we have no permission to publish it yet. So `content/heard.json` says `{ "mode": "none" }`: chapter 5 shows eleven equal circles in a ring, with a note that it is not a map.

The site is ready for more. A data file with places and weeks turns on a map that lights up week by week, and a fifth game, "Guess the pond". `shared/heard.ts` says what such a file holds and refuses one that does not hold together. To see it with made-up data:

```
HEARD=tests/fixtures/heard-full.json npm run dev
```

The tests refuse real data in `content/heard.json` until `SOURCES.md` has a line that starts with "Written permission:".

## Where things are

| Folder | What is in it |
|---|---|
| `content/` | Every fact with its source, the numbers of the study, and the data file |
| `site/` | The website: three pages, their styles and scripts |
| `site/src/draw/` | The pictures of the chapters, drawn on canvas |
| `site/src/games/` | The games |
| `site/src/front/` | The 3D platypus |
| `build/` | Puts the facts, the sources, the data and the licences into the site when it is built |
| `shared/` | Dates, and what a data file may hold |
| `tests/` | Unit tests, and browser tests of every page, chapter and game |

To change a fact, edit `content/story.json` or `content/parts.json`, open the source, and update `checked`. The short wording is in `site/story.html` and `site/index.html`. Every number and date on the pages is held against `content/study.json` by `tests/unit/story-words.test.ts`, so a wrong one fails the tests.

The words are all in the pages, so they can be read without JavaScript. Visitors who ask their device for less motion get the same words and games beside still pictures, and so do very low screens, where a moving chapter would not fit. The site is made for browsers from early 2022 on.

## Privacy

Nothing is collected from anyone. The site asks no other site for anything, sets no cookies and stores nothing. There is no sound.

## Licences

The code is under the MIT licence. The facts belong to the people who found them: see [SOURCES.md](SOURCES.md). The lettering (Source Serif 4 and Source Sans 3, SIL Open Font License) and the 3D library (three.js, MIT) come with their own licences: a build puts them beside the pages, in `licences.txt`.
