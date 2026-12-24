/** Letters, digits and characters that carry meaning. Width, case, spaces and punctuation may differ between a quote and the text. */
function fold(text: string) {
  let plain = ''
  const from: number[] = []
  const to: number[] = []
  let at = 0
  for (const char of text) {
    for (const part of char.normalize('NFKC').toLowerCase()) if (/[\p{L}\p{N}\p{M}]/u.test(part)) {
      plain += part
      for (let i = 0; i < part.length; i++) { from.push(at); to.push(at + char.length) }
    }
    at += char.length
  }
  return { plain, from, to }
}

/** Where a quote stands in the text the person typed. "5 laptops" is not found inside "15 laptops". */
export function findWords(text: string, quote: string): [start: number, end: number] | undefined {
  const { plain, from, to } = fold(text)
  const wanted = fold(quote).plain
  if (!wanted) return undefined
  const joined = (index: number) => index > 0 && index < plain.length && from[index] === to[index - 1] && /[a-z\d]/.test(plain[index - 1]) && /[a-z\d]/.test(plain[index]) && /\d/.test(plain[index - 1]) === /\d/.test(plain[index])
  for (let index = plain.indexOf(wanted); index >= 0; index = plain.indexOf(wanted, index + 1)) {
    if (!joined(index) && !joined(index + wanted.length)) return [from[index], to[index + wanted.length - 1]]
  }
  return undefined
}
