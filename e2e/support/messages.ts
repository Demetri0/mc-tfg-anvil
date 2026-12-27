/** UI text for e2e tests, read from messages/*.json (Paraglide's compiled messages need Vite). */
import en from '../../messages/en.json' with { type: 'json' }
import ru from '../../messages/ru.json' with { type: 'json' }

const all = { en, ru } as const
type Key = Exclude<keyof typeof en, '$schema'>

export function msg(
  key: Key,
  params: Record<string, string | number> = {},
  locale: 'en' | 'ru' = 'en',
): string {
  const text: unknown = all[locale][key]
  if (typeof text !== 'string') throw new Error(`msg: ${key} is not a plain message`)
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`))
}
