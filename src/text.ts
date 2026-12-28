/**
 * Characters that are invisible or can reorder the text around them: controls, direction marks and
 * overrides, and blank or invisible fillers. README.md lists them all. U+200C, U+200D and U+FE0F are
 * left alone, because real scripts and emoji need them.
 */
const HIDDEN = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\u2800\u3164\uFEFF\uFFA0\uFFF9-\uFFFB\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu

/** Makes hidden characters visible as [U+XXXX], so a record cannot disguise its own text. */
export function visible(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(HIDDEN, (char) => `[U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}]`)
}

/** Longest id or agent name that is written out. A valid id fits. */
export const NAME_LIMIT = 128
/** Longest file path, release name or pointer that is written out. */
export const PATH_LIMIT = 300
/** How much of a longer one is kept from its start. The rest of the limit comes from its end. */
const PATH_HEAD = 180

/** A name as it is written in messages and on the page. Cut first, so a huge one is never processed whole. */
export function short(text: string, limit = NAME_LIMIT): string {
  if (text.length <= limit) return visible(text)
  return `${visible(text.slice(0, limit).replace(/[\uD800-\uDBFF]$/, ''))}…`
}

/** A file path, release name or pointer as it is written. The middle is cut: the end holds the file name. */
export function shortPath(text: string): string {
  if (text.length <= PATH_LIMIT) return visible(text)
  // Neither cut may leave half of a surrogate pair.
  const head = text.slice(0, PATH_HEAD).replace(/[\uD800-\uDBFF]$/, '')
  const tail = text.slice(PATH_HEAD + 1 - PATH_LIMIT).replace(/^[\uDC00-\uDFFF]/, '')
  return `${visible(head)}…${visible(tail)}`
}

export function clock(seconds: number | null): string {
  if (seconds === null) return 'time not recorded'
  const whole = Math.floor(seconds)
  return [Math.floor(whole / 60), whole % 60].map((part) => String(part).padStart(2, '0')).join(':')
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}
