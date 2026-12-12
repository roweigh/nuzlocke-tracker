/**
 * Joke GIFs shown after picking who fainted in a soul link (none for a shared responsibility).
 * Files live in /public/gifs (served from the app's base URL).
 */
export interface JokeGif {
  src: string
  alt: string
  caption: string
}

/**
 * Whose Pokémon fainting earns the "unlucky" GIF. Anyone else's gets the donkey GIF if it cost a
 * legendary/mythical (see `culpritGif`), or the sandwich GIF otherwise.
 */
export const UNLUCKY_PLAYER = 'Roweigh'

const gif = (file: string) => `${import.meta.env.BASE_URL}gifs/${file}`

export const CULPRIT_GIFS: Record<'unlucky' | 'sandwich' | 'donkey', JokeGif> = {
  unlucky: { src: gif('unlucky.gif'), alt: 'Unlucky', caption: '' },
  sandwich: { src: gif('sandwich.gif'), alt: 'Sandwich', caption: '' },
  donkey: { src: gif('donkey.gif'), alt: 'Donkey', caption: '' },
}

/** Whether this player is the unlucky one (Roweigh, any case). */
export function isUnluckyPlayer(playerName: string): boolean {
  return playerName.trim().toLowerCase() === UNLUCKY_PLAYER.toLowerCase()
}

/**
 * The GIF for a fainted culprit: unlucky for Roweigh's Pokémon (even legendaries). For anyone
 * else's: donkey if it cost a legendary/mythical (their own, or Roweigh's linked one), sandwich
 * otherwise.
 */
export function culpritGif(playerName: string, legendary = false): JokeGif {
  if (isUnluckyPlayer(playerName)) return CULPRIT_GIFS.unlucky
  return legendary ? CULPRIT_GIFS.donkey : CULPRIT_GIFS.sandwich
}
