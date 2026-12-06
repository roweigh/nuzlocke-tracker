import { formatSlug } from '@/api/pokeapi'
import { B2W2_LEVEL_CAPS } from '@/data/progression/b2w2LevelCaps'
import { STARTER_NAME, STARTER_SLUG } from '@/data/progression/starter'
import type { Path } from './snapshot'

/** A readable name for a synced group, e.g. "Route 4 (Run 2)" or "Run settings". */
export function describeGroup(group: Path, runName: (id: string) => string | undefined): string {
  const [top, a, b] = group
  const inRun = (id: string | undefined) => {
    const name = id ? runName(id) : undefined
    return name ? ` (${name})` : ''
  }
  switch (top) {
    case 'settings':
      return 'Run settings'
    case 'attempts':
      return `Tab ${runName(a!) ?? a}`
    case 'encounters': {
      const where = b === STARTER_SLUG ? STARTER_NAME : formatSlug(b!).replace(/^Unova /, '')
      return `${where}${inRun(a)}`
    }
    case 'progress': {
      const cap = B2W2_LEVEL_CAPS.find((c) => c.id === b)
      return `${cap ? cap.name : formatSlug(b!)} beaten${inRun(a)}`
    }
    default:
      return group.join(' › ')
  }
}
