/** Browse lists, with the page's favourites, making steps and input categories ready to render. */
import { favouriteEntries, groupEntries, makingGoals, type Entry } from '../entries'
import { browseMetals, groupMetals, selKey, type Page, type Selection } from '../select'
import { metalByKey } from '../goals'
import {
  GROUPS,
  altName,
  goalInputs,
  isWeld,
  nameIn,
  withAlt,
  type Dataset,
  type Group,
  type Locale,
  type LocalizedName,
  type Metal,
} from '../schema'

interface PickerEntry extends Entry {
  pressed: boolean
  anvil?: { name: LocalizedName; icon?: number }
}
export interface PickerView {
  heading: { kind: 'fav' } | { kind: 'other' } | { kind: 'metal'; metal: Metal }
  favourites: PickerEntry[]
  favouriteGroups: { key: string; metal?: Metal; items: PickerEntry[] }[]
  making: PickerEntry[]
  inputGroups: {
    key: string
    label: string
    icon?: number
    cats: { group: Group | null; items: PickerEntry[] }[]
  }[]
}

export function pickerView(
  d: Dataset,
  page: Page,
  sel: Selection | null,
  favourites: readonly string[],
  locale: Locale,
): PickerView {
  const isFav = page.kind === 'fav'
  const isOther = page.kind === 'other'
  const metal = page.metal
  const selected = sel ? selKey(sel) : null
  const entry = (e: Entry): PickerEntry => ({
    ...e,
    pressed: e.sel === selected && (!e.goal.metal || e.goal.metal === metal),
    anvil: isWeld(e.goal) ? d.anvils?.[String(e.goal.tier)] : undefined,
  })
  const starred = favouriteEntries(d, locale, favourites)
    .filter((e) => isFav || e.goal.metal === (isOther ? undefined : metal))
    .map(entry)
  const favouriteGroups = [
    ...browseMetals(d).map((m) => ({
      key: m.key,
      metal: m,
      items: starred.filter((e) => e.goal.metal === m.key),
    })),
    { key: 'other', metal: undefined, items: starred.filter((e) => !e.goal.metal) },
  ].filter((g) => g.items.length)
  const pageEntries =
    isFav || isOther
      ? []
      : GROUPS.filter((g) => g === 'other' || groupMetals(d, g).some((m) => m.key === metal))
          .flatMap((g) => groupEntries(d, locale, g, metal))
          .map(entry)
  const makingIds = isFav || isOther ? [] : makingGoals(d, metal).map((g) => g.id)
  const making = makingIds.flatMap((id) =>
    pageEntries
      .filter((e) => e.goal.id === id)
      .map((e) => ({
        ...e,
        title: nameIn(e.goal.output.name, locale),
        alt: altName(e.goal.output.name, locale),
      })),
  )
  function byInput(entries: PickerEntry[], formOnly: boolean) {
    const groups: { key: string; label: string; icon?: number; items: PickerEntry[] }[] = []
    for (const e of entries) {
      const inputs = goalInputs(e.goal)
      const input = inputs.find((i) => i.kind) ?? inputs[0]!
      const kind = formOnly ? input.kind : undefined
      const label =
        formOnly && kind
          ? withAlt(kind, locale)
          : formOnly && isWeld(e.goal)
            ? ''
            : withAlt(input.name, locale)
      let g = groups.find((x) => x.key === label)
      if (!g) groups.push((g = { key: label, label, icon: input.icon, items: [] }))
      g.items.push(e)
    }
    return groups
  }
  const inputGroups = isFav
    ? []
    : isOther
      ? byInput(groupEntries(d, locale, 'other', undefined).map(entry), false).map((g) => ({
          ...g,
          cats: [{ group: null, items: g.items }],
        }))
      : byInput(
          pageEntries.filter((e) => !makingIds.includes(e.goal.id)),
          true,
        ).map((g) => ({
          ...g,
          cats: GROUPS.map((c) => ({
            group: c as Group | null,
            items: g.items.filter((e) => e.group === c),
          })).filter((c) => c.items.length),
        }))
  const m = metal ? metalByKey(d).get(metal) : undefined
  return {
    heading: isFav ? { kind: 'fav' } : isOther || !m ? { kind: 'other' } : { kind: 'metal', metal: m },
    favourites: starred,
    favouriteGroups,
    making,
    inputGroups,
  }
}
