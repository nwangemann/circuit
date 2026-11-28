/**
 * The monogram's letters: the first letter of each word of a name, upper case.
 * "Nathan Wangemann" gives "NW". Extra spaces are ignored; an empty name gives "".
 */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => [...word][0] ?? '')
    .join('')
    .toUpperCase();
}
