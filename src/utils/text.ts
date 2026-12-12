/** What went wrong, as text. */
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** `one` for exactly 1, else `many` (default: `one` with an s). Without the number. */
export const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many)
