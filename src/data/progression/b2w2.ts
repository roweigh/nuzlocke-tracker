/**
 * Pokémon Black 2 / White 2 — Unova locations in the order you reach them.
 *
 * Hand-curated; reorder freely. Values are PokéAPI location slugs (see /api/v2/region/5).
 * Only locations with Black 2 / White 2 wild encounters are listed (towns, gates, the
 * League etc. without encounters are omitted).
 *
 * Sources:
 * - Story: RankedBoost B2W2 location list ("in story order"),
 *   https://rankedboost.com/pokemon/location/black2-white2/
 *   Deviation: Driftveil Drawbridge is placed before Driftveil City, since you cross
 *   the bridge from Route 5 to reach the city.
 * - Post-game (first block): Bulbapedia walkthrough Parts 17–19.
 * - Post-game (second block): no source available; order is a best guess.
 */
export const B2W2_PROGRESSION = {
  story: [
    'aspertia-city',
    'unova-route-19',
    'floccesy-town',
    'unova-route-20',
    'floccesy-ranch',
    'virbank-city',
    'virbank-complex',
    'castelia-city',
    'castelia-sewers',
    'unova-route-4',
    'desert-resort',
    'relic-castle',
    'unova-route-16',
    'lostlorn-forest',
    'unova-route-5',
    'driftveil-drawbridge',
    'driftveil-city',
    'relic-passage',
    'unova-route-6',
    'mistralton-cave',
    'chargestone-cave',
    'unova-route-7',
    'celestial-tower',
    'strange-house',
    'reversal-mountain',
    'undella-town',
    'undella-bay',
    'unova-route-13',
    'unova-route-12',
    'village-bridge',
    'unova-route-11',
    'unova-route-9',
    'humilau-city',
    'unova-route-22',
    'unova-route-21',
    'seaside-cave',
    'giant-chasm',
    'unova-route-23',
    'unova-victory-road-2',
  ],
  postGame: [
    // Bulbapedia walkthrough Parts 17–19
    'clay-tunnel',
    'underground-ruins',
    'unova-route-14',
    'abundant-shrine',
    'unova-route-15',
    'marvelous-bridge',
    'unova-route-8',
    'moor-of-icirrus',
    'icirrus-city',
    'dragonspiral-tower',
    // No source available — best-guess order
    'twist-mountain',
    'unova-route-3',
    'wellspring-cave',
    'striaton-city',
    'dreamyard',
    'unova-route-2',
    'accumula-town',
    'unova-route-1',
    'unova-route-17',
    'unova-route-18',
    'p2-laboratory',
    'nacrene-city',
    'pinwheel-forest',
    'nature-sanctuary',
    'rocky-mountain-room',
    'glacier-room',
    'iron-room',
    'guidance-chamber',
    'unova-victory-road',
  ],
}

/** PokéAPI version names for Black 2 / White 2, used to filter encounter data. */
export const B2W2_VERSIONS = ['black-2', 'white-2'] as const
