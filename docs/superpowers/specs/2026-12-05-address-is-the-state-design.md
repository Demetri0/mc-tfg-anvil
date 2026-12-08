# The address is the screen's state

Status: approved in chat on 2026-12-05 ("включай и приступай к реализации").

## Why

Tapping the input badge ("From …") opens the recipe that makes the input, and the player expects the browser's
Back (or the phone's back gesture) to return to the item they came from. It did not: the address was rewritten
with `history.replaceState`, so the history had one entry. The seed and the chosen recipe were also kept as
state of their own beside the address, so the two could disagree (the screen showed a link's seed while the
stored active seed was another one).

## Goals

- Every change of what the calculator shows is a history entry: a recipe, a metal or the Other page, a seed.
  Back and Forward walk through them.
- The address always describes the screen: seed, browsed page, chosen item.
- The address wins while the page is open. Storage only remembers where the user stopped, to fill an address
  that has no seed or no place (the app's bare URL, a home-screen icon, the first screen after Welcome).
- A seed in the address that is in the library is that library seed (it becomes the active one). A seed that
  is not in the library is temporary, with "Save to library" (as before).

## Non-goals

- No change to the stored document's shape: `activeSeedId` and `ui` keep their meaning of "last used",
  so no new `version` and no migration.
- The open/closed picker, scroll position and hit progress stay out of the address.

## Address format

| Screen                                                | Hash                                        |
| ----------------------------------------------------- | ------------------------------------------- |
| a goal: anvil recipe or weld (old links keep working) | `#/r/<recipe id>?seed=<seed>`               |
| a custom recipe                                       | `#/r/<recipe id>?seed=<seed>&rules=a,b,c`   |
| a recipe browsed from another page                    | `…&at=<metal key>` or `…&at=other`          |
| a metal page, nothing chosen                          | `#/m/<metal key>?seed=<seed>`               |
| a metal page keeping an item it does not make         | `#/m/<metal key>?seed=<seed>&item=<family>` |
| the Other page                                        | `#/other?seed=<seed>`                       |
| goal output quantity (1…999; omitted at 1)            | `…&n=<quantity>`                            |
| intermediate producer variants                        | `…&via=<producer id>,<producer id>,…`       |
| welcome                                               | `#/welcome`                                 |

`via` contains URL-encoded non-default producer ids, not item/producer pairs. Entries that no longer apply
are dropped when the goal changes. Switching the goal's own producer changes the path instead of `via`.
Quantity and variants live only in runtime state and the address, never in the stored document; hit marks
remain in tab memory and are never shared. Back and Forward restore quantity and variant changes too.

Missing parts (no seed, no place) are taken from the current state, which starts from storage.

## How

- `share.ts` (pure) builds and parses every form above.
- `links.ts` (pure, state side): `linkOf(dataset, ui, seed)` gives the canonical link of the current screen;
  `applyLink(app, dataset, link)` puts a parsed link into the state.
- `AppState.openSeed(input)` replaces `setLinkSeed`: a library seed with the same value becomes active, any
  other valid seed is shown as temporary.
- `App.svelte` owns the sync, in one place: it applies the address on load and on every `hashchange`
  (Back, Forward, an edited address), and writes the canonical hash after each state change with
  `pushState`. The write right after applying an address uses `replaceState`, so filling in a bare or
  old-style address never adds an entry Back would bounce off.

## Approaches considered

- **Keep `replaceState`, add a Back button on the card.** Rejected: duplicates the browser, and the phone's
  back gesture would still leave the app.
- **Push only for "deliberate" navigation (recipe picks), replace for metal and seed changes.** Rejected by
  the user: any change of the address is a step back is expected to undo.
- **Derive all state from `location` with no in-memory copy.** Same behaviour, but every component would need
  the dataset to read the address; the chosen design keeps the state API and mirrors it to the address.
