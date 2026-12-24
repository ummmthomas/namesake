# Namesake design system

One idea: **a nursery**. Names hang in the sky, controls sit on a blanket, and anything you can pick up is felt.
Every screen uses it, from the home page to Settings. See them all with sample data at `/preview` (local only).
To use the whole app as a test member, with a pretend partner, go to `/preview/account` (also local only).

Tokens live at the top of `src/app/globals.css`. Use them instead of hex codes, and add a token before adding a
one-off value. Don't scope a look to one screen: if a pattern is worth having, it belongs to the system.

## Surfaces

| Layer | Token | Use |
| --- | --- | --- |
| Sky | `--sky`, `--puff` | The ground of every page. Quiet controls on it are puffs |
| Blanket | `--card` | Whatever comes up from the bottom edge: onboarding steps, the tab bar, sheets |
| Tile | `--tile` | A grouped panel. White on the sky, muslin on a blanket: it switches by itself |
| Well | `--well` | Sunken: fields, segments, quiet buttons |

Secondary text is `--muted` on a surface and `--sky-muted` straight on the sky, where `--muted` is too pale.

## Patterns

- **Scallop and stitch.** The blanket's edge, facing the sky. Only for things attached to the bottom of the screen, or to the left of a wide one.
- **Hem** (`.hem`). A running stitch inside a name card, in its gender colour. Only name cards have one, so they stay the thing to look at.
- **Felt** (`components/Felt.tsx`). Cut-out shapes in peach, butter, mint, rose and lilac, with ink `--on-felt`. The same colours day and night.
- **Dangle.** One felt piece on a cord, at the top of an empty state.
- **Blank card** (`CardSkeleton`, `app/useDeal.ts`). A name card on its way: a running stitch goes round its hem while a felt duck hangs over it.
  When the name is here the duck is pulled up and the details rise in, on the same card.
- **Cot mobile** (`components/Sky.tsx`). For meeting and matching: onboarding, invites, and "It's a match",
  whether it happens live or was waiting when someone came back.
- **Big stars** (`app/BigStars.tsx`). How a name is rated, in the Rate tab and on "It's a match". One tap rates it and moves on.
- **Filter fields** (`components/FilterFields.tsx`). One control per filter, the same in onboarding, a question at a time, and in the filter sheet.
- **Clouds** (`components/Clouds.tsx`). Behind the app and onboarding. Settings is plain sky.
- **You are peach, your partner is lilac**, wherever avatars show initials.

## Wide screens

From 900px wide and 560px tall, **the blanket hangs down the left** instead of lying along the bottom. The rules are together under
"wide screens" in `globals.css`; `lib/wide.ts` has the same query for scripts. Phones on their side keep the phone layout.

- The tab bar becomes the menu, with the pair at the top, and Recommend a name and Settings at the bottom.
- Onboarding, sign-in, invites and "It's a match" put their words on the blanket, with the cot mobile large in the sky beside it.
- Sheets come in from the left, over the menu, with a close button instead of a handle. Confirmations open in the middle.
- What's on the sky is held to `--measure` and centred, so titles and edges stay put from tab to tab.
- From 1040px the name card lies down: the name on the left, its details on the right.
- From 1200px a list shows the whole card for the picked name beside it, where a match can be rated. The picked tile has an ink ring.
- From 1360px the deck has the matches and likes so far beside it (`app/SoFar.tsx`).
- Lists become a tile for each name. The shortlist is an order, so it stays in one column.
- With a mouse, say which keys work (`.bykeys`); with a finger, how to swipe (`.bytouch`).

## Type

Fraunces, soft, for names and titles. The platform's rounded face for everything else.

## Colour with a job

- Raspberry (`--primary`) fills the one main action on a screen. Other actions are quiet buttons or bold ink text.
- Green (`--yes`) means liking a name. Red (`--danger`) means losing something. Neither is decoration.
- Pink, blue and green (`--f`, `--m`, `--u`) mean girl, boy and unisex.
- Selected choices are ink, or white in a segmented control.

## Data

For charts, on the analytics page and anywhere else. Marks are violet (`--data`), and only marks: words and numbers stay ink or `--muted`.
More and less are stronger and weaker tints of it. One chart shows one measure, so there's no second colour to learn.
Bars are square at the baseline with 4px corners at the end. Numbers use the sans, never Fraunces. Lead with a sentence that says
what happened. Steps people go through are a
**funnel** (`.funnel`): each step's thickness is its share of the first. Names on a chart hang on **the line** (`.line`), as felt tags.

## Shape and motion

- Cards `--r-card`, groups `--r-group`, fields `--r-field`, buttons and chips `--r-pill`.
- Things you press use `--spring`. Things that slide use `--ease`. Hanging things sway.
- "It's a match" grows out of the tab bar and sinks back into it. The deck steps back, then comes forward again.
- Everything stops for `prefers-reduced-motion`.
