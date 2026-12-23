# Namesake

Swipe baby names with your partner. You each swipe on your own phone, and when you both
swipe right on the same name it's a match. Rate your matches, and the names you both love
most make the final shortlist.

- **Google sign-in** (Supabase Auth) gives everyone a profile; swipes, ratings and filters are saved to it.
- **Pairs.** During onboarding you either invite someone, by typing their name and email
  or from your phone's contacts where the browser allows it, or you accept an invite someone
  sent you (by link, or waiting for you when you sign in with the invited email).
- **Several pairs per person.** Switch between them from the header, e.g. one with your
  partner and one with your sister. Every pair has its own swipes, matches and ratings.
- **Private swipes.** Your partner never sees your swipes, only the names you've both liked.
  Matches and ratings sync live.
- **Filters from the start.** Once your pair is set up, onboarding asks what kind of names you like, one
  question at a time. Skip any or all of them, and change them later from the bar above the names.
- **Shared filters.** You can see each other's filters, and copy them in one tap, so you're both swiping the same names.
- **Thousands of names.** There's the hand-picked British & Irish collection, with
  pronunciations and meanings, plus every name that has ranked in the top 1000 since 1995 in
  England & Wales, Scotland, Northern Ireland, Ireland, France, Austria, Belgium, Switzerland,
  Berlin, Spain, Denmark, Norway, Sweden, Finland, Iceland, Poland, Slovenia, the US, Ontario,
  British Columbia, New South Wales and Queensland (fewer years or a shorter list in some). Each card shows the name's peak rank and a
  trend line.
- **Settings › Danger zone** for each pair has: reset passes, reset ratings, reset all swipes, and leave the pair.
  Deleting your account is also in Settings.

Stack: Next.js 16 (App Router), Supabase (Postgres + RLS, Auth, Realtime).

## Set up

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Run the migrations. Either paste each file in `supabase/migrations/` into the SQL editor,
   in order, or with the Supabase CLI run `npx supabase link` and then `npx supabase db push`.
3. Copy `.env.example` to `.env.local` and fill in the project URL, publishable (anon) key
   and service-role key.

### 2. Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an
   **OAuth client ID** of type *Web application*.
   - Authorised JavaScript origins: `http://localhost:3000` and your production URL.
   - Authorised redirect URI: `https://YOUR-PROJECT.supabase.co/auth/v1/callback`.
2. In Supabase, go to **Authentication › Sign In / Providers › Google**. Turn it on and paste
   the client ID and secret.
3. In Supabase, go to **Authentication › URL Configuration**. Set the Site URL, and add
   `http://localhost:3000/auth/callback` and `https://YOUR-DOMAIN/auth/callback` to the redirect URLs.

Sign-in only asks for name, email and photo.

### 3. Names data

```bash
npm install
npm run ingest -- --dry-run      # download and parse everything, write nothing
npm run ingest                   # load the curated list + all sources into Supabase
```

| Geo | Source | How it's fetched |
| --- | --- | --- |
| `ew` England & Wales | ONS *Baby names in England and Wales: from 1996* | XLSX, URL has the edition year |
| `sc` Scotland | National Records of Scotland full lists | `--file sc=<csv/xlsx>` (no stable URL) |
| `ni` Northern Ireland | NISRA full lists | `--file ni=<csv/xlsx>` (no stable URL) |
| `ie` Ireland | CSO PxStat tables VSA50 / VSA60 | JSON-stat API |
| `us` United States | SSA national `names.zip` | ZIP of yearly files |
| `fr` France | INSEE *Fichier des prénoms* | ZIP CSV, URL has the edition year |
| `at` Austria | Statistik Austria *Vornamen*, since 1984 | CSV, one row per district |
| `be` Belgium | Statbel, since 1995 | XLSX, a sheet per year |
| `ch` Switzerland | Federal Statistical Office (BEVNAT), since 2000 | SDMX API |
| `de-be` Berlin | Land Berlin, 2017–2023. Germany has no official national count | JSON on GitHub, per year |
| `es` Spain | INE top 100, since 2002. Accents are put back by the script | XLSX per year |
| `dk` Denmark | Statistics Denmark top 50 | The page's own HTML table |
| `no` Norway | Statistics Norway, table 10467 | PxWeb API |
| `se` Sweden | Statistics Sweden, 1998–2022 | PxWeb API |
| `fi` Finland | DVV top 50 for Finnish speakers, since 2021 | XLSX, a new URL each year |
| `is` Iceland | Statistics Iceland, 2021 only | PxWeb API |
| `pl` Poland | dane.gov.pl, since 2000 | API lists the CSVs |
| `si` Slovenia | Statistical Office of Slovenia | PxWeb API |
| `ca-on` Ontario | data.ontario.ca | CSV (CKAN) |
| `ca-bc` British Columbia | BC Vital Statistics, 100 years | CSV |
| `au-nsw` New South Wales | data.nsw.gov.au, 1952 onwards | CSV (CKAN) |
| `au-qld` Queensland | data.qld.gov.au top 100, per year | CKAN API lists the yearly CSVs |

- Options: `--only ew,ie`, `--from 1995`, `--top 1000`, `--file <geo>=<path>`, `--curated-only`,
  `--short-forms-only`, `--geos-only`.
- Downloads are cached in `data/raw/` for a week.
- Publishers rename files with each edition. When a URL 404s, update it in
  `scripts/ingest/sources.ts`, or download the file yourself and pass `--file`.
- The table parser (`scripts/ingest/tabular.ts`) handles long, wide and ONS-style layouts.
- To add a country, add an adapter to `SOURCES`.
- Not included, for want of yearly national counts a script can read: Italy, the Netherlands, Portugal,
  Germany as a whole, Czechia, Hungary, Latvia, Luxembourg and the rest of Europe.
- Visitors from mainland Europe see a name from their own country on the home page, from
  `src/lib/local-names.ts`. It relies on Vercel's `x-vercel-ip-country` header, so it's off locally.
- Popularity in the app is for where the member is, from the same header and its region. Places map to charts
  in `src/lib/home-geo.ts`: add new countries there too. With no charts for a place (or locally), cards show
  up to three places instead.

The curated collection lives in `data/curated.txt`, one name per line:
`name|gender|origin|pronunciation|meaning|speech override`. A leading `~` retires a name.

Known short forms live in `data/short-forms.txt`. Names not listed there are judged by how many
syllables they have. After editing it, run `npm run ingest -- --short-forms-only`.

### 4. Analytics (optional)

`/analytics` shows how the app is used: active people, swipes, matches, funnels for people, invites and names, the
best-loved names, and who has an account. Only one person can open it. Set `OWNER_EMAIL` to the Google address you sign in with, in `.env.local`
and wherever the app is hosted. Everyone else gets a 404. The page is worked out from data the app already keeps, and
shows totals and account names, never one person's swipes.

### 5. Run

```bash
npm run dev
```

Deploy to Vercel (or anywhere that runs Next.js). Set the environment variables from `.env.example`, and
add the production `/auth/callback` URL in Supabase and the production origin in Google.

## How matching works

- `swipes(pair_id, user_id, name_id, liked)` is readable only by its owner.
- A trigger keeps `matches` in step: a name is a match while both members of the pair like it.
- `match_views` holds which matches each member has been shown. Any they haven't come up one by one when
  they open the app or return to it.
- Ratings can only be added to matches, and both partners can see them.
- The **Final** tab shows matches you've both rated, filtered by your average.
- Personal recommendations (`suggestions`) belong to one pair. They're dealt first, skip the filters, and
  count as a like from whoever added them. Names we don't already have are private rows in `names`
  (`bespoke`), visible only to their owner and the pairs they're in. `picks` is each member's own list,
  for reuse in other pairs. `/api/lookup` drafts the details from Wikipedia and Wiktionary.
- `get_deck()` deals names you haven't swiped that fit your filters. Names your partner
  liked come up a little sooner, without saying so.
- All writes that cross users (creating pairs, accepting invites, resets, leaving) go through
  `security definer` functions that check membership.
