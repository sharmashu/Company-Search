# Company Search

Look up a company by name, old name or CIN. It covers the 600 made-up companies in `data/companies.csv` and runs entirely in the browser: no backend, no login.

Built with Vite, React, TypeScript, Tailwind CSS, Fuse.js, PapaParse, Vitest and React Testing Library.

## Run it

Needs Node 22.12 or newer.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # all tests, run against the real CSV (about 30 seconds)
npm run build    # type check, then build to dist/
npm run preview  # serve the built version
```

## Deploy to Vercel

1. Push the repo to GitHub.
2. In Vercel, choose **Add New > Project** and import the repo. Vite is detected; no settings or environment variables are needed.
3. Deploy, then open the link in a private window to confirm it loads without a login. If it asks for one, check **Settings > Deployment Protection**.

Or from a terminal: `npx vercel --prod`.

## What the data looks like

These facts shaped the design:

- **Names do not identify a company.** 308 of 600 rows share their exact name with another row, and 28 names repeat inside the same state. The CIN is the only unique field, so it is on every row, one click to copy, and a line above the list says when several companies share a name.
- **"India" makes near-twins.** `Devgiri Chemicals` and `Devgiri Chemicals India` are different companies. Ignoring "India", 517 rows have at least one lookalike.
- **Old names collide with current ones.** 30 of the 90 old names are, word for word, the current name of a different company. A result says which of the two matched.
- **The file is consistent.** No duplicate CINs, bad dates or stray spaces, and the state, year and company type inside each CIN agree with the other columns.
- **Names use about 40 words**: 25 first words, 12 trades, and India/Private/Limited. A name that differs in one word is a different company, so loose fuzzy matching gives wrong answers quickly.

## Structure

```
data/companies.csv       the source file, unchanged
vite.config.ts           turns the CSV into typed JSON at build time
src/
  data/                  types, CSV parsing and validation, loaded data
  search/
    normalize.ts         punctuation, Pvt/Ltd, spacing, "sounds like" keys
    parseQuery.ts        length limit, CIN detection, state and year hints
    stateCodes.ts        when two letters mean a state, and when they don't
    buildIndex.ts        prepared names, word list, Fuse indexes
    matchWords.ts        typed word -> register words it could mean
    search.ts            score bands, match hints, ordering
    hints.ts             which hints to show, and where
    highlight.ts         which letters of a name match what was typed
    similar.ts           "Easy to confuse with" in the details panel
  filters/               filters, sorting, counts, removable-filter labels
  theme/                 light and dark, saved choice, system fallback
  url/                   state <-> address bar
  lib/                   CSV export, edit distance, CIN parts, ₹ and date formats
  components/            UI only, no search logic
```

The CSV is parsed at build time. PapaParse never reaches the browser, there is no loading state, and a malformed row fails the build with its row number instead of vanishing.

## How ranking works

Each result gets the score of its best match. A band always outranks the ones below it on the same field.

| Score | Match | Example search |
| --- | --- | --- |
| 1000 | Exact CIN | `u63241 up 2023 ptc 100000` |
| 900 | Exact name | `girnar infra pvt ltd` |
| 800 | Same name apart from "India" or Private/Limited | `chandika steels india` |
| 700 | Name starts with the search | `girnar` |
| 690 / 600 | CIN starts or ends with it / contains it | `100274` |
| 500 | All words found, any order | `infra girnar` |
| 200 to 400 | Fuzzy: misspelled words, or one or two wrong CIN characters | `vasundhara chemicals` |
| 100 to 160 | Partial: only some words found | `bluepeak pharma` |

- **Old names** score 45 less than the same match on a current name, so today's holder of a name comes first.
- **A state or year after the name** moves the right company up: `manthan logistics telangana`.
- **Ties** go A to Z, then active companies first, then newest.
- **Partial matches** appear only if nothing better exists, only if the identifying first word matched, and only the closest ones. `reliance foods` returns nothing rather than 41 food companies.

### Two-letter state codes

`manthan logistics MH` puts Maharashtra first. Two letters can also be a word or initials, so a code counts only when it can hardly mean anything else:

- It stands alone. `Start-Up`, `MH-12` and anything inside a CIN are left as typed.
- It sits beside a word that could be a company name. `UP 2023 PTC 100000` is a CIN with gaps.
- Typed alone, it lists that state, unless a company name starts with those letters: `UP` lists Uttar Pradesh, but `KA` finds Kaveriya.
- `UP` and `KA` need more, since "up" is a word and "ka" begins Kaveriya: they must come last, or be in capitals beside small letters. `start up foods` and `Start Up` stay names. Dotted initials such as `T.N. Foods` do too.
- It is not a word in any company name in the file. A real name always wins.

`TG` and `TS` both mean Telangana. A chip says how the code was read. Removing it searches for the letters as text, and the link remembers that (`literal=MH`).

State names written out may have one slip, such as `telegana` or `kerela`.

### When a result explains itself

A label on every row is noise, so a hint appears only when the row does not already show why it matched:

- **Old name:** always on the row, because nothing else explains an unfamiliar name.
- **Misspelling or partial match:** said once above the list, not on every row.
- **Exact, prefix and CIN matches:** no hint. The searched part of a CIN is tinted.

Letters that literally match what was typed are tinted in the name and old name. A guessed spelling is not, because nothing there is what was typed. `highlight.ts` returns positions and `HighlightText.tsx` slices the original string into text and `<mark>` elements, so a search never becomes a pattern or markup.

### Why not just Fuse.js?

Fuse scores a name as one string. In this data `Bluepeak Steels` and `Bluepeak Textiles` are mostly the same string, so the wrong company scores well, and one number cannot tell the user why a row is there.

Here Fuse does the part it is good at: suggesting which register words a misspelled word could be. Our own code then checks each suggestion by edit distance and sound, and requires every word to be accounted for. A correctly spelled word is never "corrected" into another one. The tests put four kinds of typo at every position of every word and check that the right name still comes first.

Other options considered:

- **Substring search**: simple, but fails on typos and missing spaces.
- **Full-text ranking (BM25)**: built for long documents. With names of two to four words from a tiny vocabulary, word rarity says little.
- **Embeddings**: judge meaning, not spelling, so they would blur names that must stay apart. They also need a model or a server.
- **Postgres trigram search**: the natural step up for a real register, but unnecessary for 600 rows.

## Filters and links

Everything on screen is in the address, so a copied link restores the same view:

| Part of the link | Meaning |
| --- | --- |
| `q` | Search text |
| `state`, `status` | One each per choice |
| `type` | `PTC` private or `PLC` public, read from the CIN |
| `from`, `to` | Incorporation years, both included |
| `capital` | `under-50l`, `50l-2cr` or `over-2cr`. ₹50 L and ₹2 Cr themselves fall in the middle band |
| `sort`, `company` | Order, and the company whose details are open |

Back undoes the last filter, sort or sample search. The details panel takes a single history entry and gives it up when closed, so Back never reopens it. Company names are real links, so Ctrl-click, Cmd-click and middle-click open a company in a new tab with the same search and filters.

Unknown values are ignored. Years written backwards are turned round, and years outside the file move to the nearest one in it.

## Export

**Export CSV** saves every company in the current list, in the order shown, with the same columns as the source file. Cells are quoted as RFC 4180 asks. A cell starting with `=`, `+`, `-`, `@`, a tab or a carriage return gets a single quote in front, so a spreadsheet shows it instead of running it.

## Themes

Colors are named by role in `src/index.css`, so dark mode only swaps values. A few lines in `index.html` pick the theme before the first paint: the saved choice if there is one, otherwise the system's.

Motion is short (150 to 200 ms) and only answers an action or marks a new row. With reduced motion turned on in the system, nothing moves.

## Tests

`npm test` covers, against the real 600 rows:

- **Data:** every field of every row, compared with a second, independent read of the file.
- **Ranking:** every name and every CIN finds itself first, with no unrelated company in the list.
- **Typing:** a company never drops out of the results while its name or CIN is being typed.
- **Typos and spelling:** missing, doubled, swapped and wrong letters, for current and old names, plus Pvt Ltd variants, spacing and punctuation.
- **False matches:** 44 well-known companies that are not in the file must find nothing.
- **States:** every code, 20 lookalikes that must stay text, and misspelled state names. No code may be found in any name or CIN in the file.
- **Filters, sorting and links:** all 40 state and status pairs, year limits, capital band edges, every sort, and round trips through the address bar.
- **Highlighting:** exact, prefix, multi-word and run-together matches, merging, special characters, and misspellings that must mark nothing.
- **Export:** quoting, formula neutralising, and a check that the exported file loads back as the same 600 companies.
- **Interface:** the whole app in a simulated browser: hints, copying, details, themes, keyboard, empty and over-long input.

GitHub runs the type check, tests and build on every pull request and every push to `main` (`.github/workflows/ci.yml`).

A simulated browser has no layout, so check spacing, focus return and phone widths by hand.

## Known limitations

- **English letters only.** Hindi and other scripts get a clear message, not results.
- **Tuned for this data.** The score bands, spelling tolerance and lookalike rules were set by hand against these 600 rows. A real register would need tuning from real searches.
- **Size.** Every row is checked on each keystroke, and all the data ships to the browser. Past roughly ten thousand rows, move the search to a server or a worker.
- **Two typos in a short word**, such as `giner` for `Girnar`, may not match.
- **State names** may have one slip, not more. No chip says that a misspelled name was read as a state.
- **Searches stop at 150 characters**, with a note on screen.
- **Snapshot data.** Changing the CSV needs a rebuild.
