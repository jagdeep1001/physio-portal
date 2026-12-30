/** Capitalises the first letter of each word; other letters are left as typed. */
export function capitalizeName(name: string): string {
  return name.trim().replace(/(^|[\s.\-(])(\p{Ll})/gu, (_, boundary: string, letter: string) => boundary + letter.toUpperCase());
}
