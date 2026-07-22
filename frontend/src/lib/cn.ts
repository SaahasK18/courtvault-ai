/**
 * Tiny classNames joiner. Filters out falsy values so callers can write
 * conditional classes inline without pulling in a dependency.
 */
export type ClassValue = string | number | false | null | undefined

export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ')
}
