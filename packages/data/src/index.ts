import buildingsJson from './generated/buildings.json' with { type: 'json' }
import decorJson from './generated/decor.json' with { type: 'json' }
import evolutionsJson from './generated/evolutions.json' with { type: 'json' }
import modifiersJson from './generated/modifiers.json' with { type: 'json' }
import plotsJson from './generated/plots.json' with { type: 'json' }
import relicsJson from './generated/relics.json' with { type: 'json' }
import type { Building, Decor, Evolution, Modifier, Plot, Relic } from './schemas.js'

export * from './enums.js'
export * from './schemas.js'

// Les JSON sont validés par zod à la génération (`pnpm data:build`) et à nouveau
// dans les tests ; on les expose ici avec leurs types précis.
const typed = <T>(json: unknown) => json as readonly T[]

export const buildings = typed<Building>(buildingsJson)
export const decor = typed<Decor>(decorJson)
export const plots = typed<Plot>(plotsJson)
export const relics = typed<Relic>(relicsJson)
export const modifiers = typed<Modifier>(modifiersJson)
export const evolutions = typed<Evolution>(evolutionsJson)
