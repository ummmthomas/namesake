# Namesake

Swipe baby names with your partner. You each swipe on your own phone, and when you both
swipe right on the same name it's a match. Rate your matches, and the names you both love
most make the final shortlist.

- **Google sign-in** (Supabase Auth) gives everyone a profile; swipes, ratings and filters are saved to it.
- **Pairs.** During onboarding you either invite someone, picking them from your Google
  Contacts, your phone's contacts or by typing an email, or you accept an invite someone
  sent you (by link, or waiting for you when you sign in with the invited email).
- **Several pairs per person.** Switch between them from the header, e.g. one with your
  partner and one with your sister. Every pair has its own swipes, matches and ratings.
- **Private swipes.** Your partner never sees your swipes, only the names you've both liked.
  Matches and ratings sync live.
- **Thousands of names.** There's the hand-picked British & Irish collection, with
  pronunciations and meanings, plus every name that has ranked in the top 1000 since 1995 in
  England & Wales, Scotland, Northern Ireland, Ireland, the US, France, Ontario, British
  Columbia, New South Wales and Queensland. Each card shows the name's peak rank and a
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
2. Enable the **People API** for the project (used to pick your partner from Google Contacts).
3. On the OAuth consent screen, add the scopes `…/auth/contacts.readonly` and
   `…/auth/contacts.other.readonly`. These are sensitive scopes: while the app is in
   *Testing*, add yourself and your partner as test users. Publishing the app for everyone
   requires Google's verification.
4. In Supabase, go to **Authentication › Sign In / Providers › Google**. Turn it on and paste
   the client ID and secret.
5. In Supabase, go to **Authentication › URL Configuration**. Set the Site URL, and add
   `http://localhost:3000/auth/callback` and `https://YOUR-DOMAIN/auth/callback` to the redirect URLs.

Sign-in only asks for name, email and photo. The contacts permission is asked for separately,
and only when someone taps **Choose from Google Contacts**. The Google access token stays in an
httpOnly cookie scoped to `/api/contacts` for 50 minutes and never reaches the page.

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

The curated collection lives in `data/curated.txt`, one name per line:
`name|gender|origin|pronunciation|meaning|speech override`. A leading `~` retires a name.

Known short forms live in `data/short-forms.txt`. Names not listed there are judged by how many
syllables they have. After editing it, run `npm run ingest -- --short-forms-only`.

### 4. Run

```bash
npm run dev
```

Deploy to Vercel (or anywhere that runs Next.js). Set the three environment variables, and
add the production `/auth/callback` URL in Supabase and the production origin in Google.

## How matching works

- `swipes(pair_id, user_id, name_id, liked)` is readable only by its owner.
- A trigger keeps `matches` in step: a name is a match while both members of the pair like it.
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
