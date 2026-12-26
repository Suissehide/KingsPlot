import { describe, expect, it } from 'vitest'
import { type Cell, compileWorkbook, parseFixedProduction, type Workbook } from './compile.js'

const BUILDING_HEADERS = [
  'ID',
  'Nom',
  'Effet',
  'Prix (Sceaux)',
  'Ressource 1',
  'Coût 1',
  'Ressource 2',
  'Coût 2',
  'Forme',
  'Rareté',
  'Faction',
  'Tags',
  'Déclenchement',
  'Cooldown (s)',
  'Dégâts min',
  'Dégâts max',
  'Précision',
  'Critique',
  'Soin',
  'Armure',
  'PV max',
  'Production (combat)',
  'Évolution',
  'Déblocage',
]

type BuildingRow = Partial<Record<(typeof BUILDING_HEADERS)[number], Cell>>

const farm: BuildingRow = {
  ID: 'B01',
  Nom: 'Farm',
  Effet: 'Produit de la nourriture.',
  'Prix (Sceaux)': 3,
  Forme: '2x1',
  Rareté: 'Commun',
  Faction: 'Neutre',
  Tags: 'Nourriture',
  Déclenchement: 'Production',
  'Production (combat)': '+0,5 Nourriture/s',
  Évolution: 'Farming Estate (+ Windmill)',
  Déblocage: 'Départ',
}

const windmill: BuildingRow = {
  ...farm,
  ID: 'B02',
  Nom: 'Windmill',
  Forme: '1x1',
  Tags: 'Nourriture, Économie',
  Déclenchement: 'Passif',
  'Production (combat)': null,
  Évolution: 'Farming Estate (+ Farm)',
}

const barracks: BuildingRow = {
  ...farm,
  ID: 'B11',
  Nom: 'Barracks',
  Effet: 'Attaque.',
  'Ressource 1': 'Nourriture',
  'Coût 1': 2,
  Tags: 'Militaire',
  Déclenchement: 'Actif',
  'Cooldown (s)': 3,
  'Dégâts min': 5,
  'Dégâts max': 7,
  Précision: 0.9,
  Critique: 0,
  'Production (combat)': null,
  Évolution: null,
}

function workbook(buildings: BuildingRow[], overrides: Partial<Record<string, Cell[][]>> = {}) {
  const sheets: Record<string, Cell[][]> = {
    Bâtiments: [
      BUILDING_HEADERS,
      ...buildings.map((b) => BUILDING_HEADERS.map((h) => b[h] ?? null)),
    ],
    Aménagements: [['ID', 'Nom', 'Effet', 'Prix (Sceaux)', 'Rareté', 'Affecte']],
    Terrains: [
      [
        'ID',
        'Name',
        'Bonus aux bâtiments posés dessus',
        'Prix (Sceaux)',
        'Forme',
        'Cases',
        'Rareté',
        'Faction',
      ],
      ['P00', 'Village Square', 'Aucun bonus.', 0, '3x2', 6, 'Commun', 'Toutes'],
    ],
    Reliques: [['ID', 'Nom', 'Effet', 'Rareté', 'Source', 'Catégorie']],
    Modificateurs: [['ID', 'Nom', 'Effet', 'Rareté']],
    Évolutions: [
      ['ID', 'Recette', 'Résultat', 'Forme', 'Effet', 'Déclenchement', 'Production (combat)'],
      [
        'E01',
        'Farm + Windmill',
        'Farming Estate',
        '2x2',
        '+1 Nourriture/s.',
        'Production',
        '+1 Nourriture/s',
      ],
    ],
    Événements: [
      [
        'ID',
        'Nom',
        'Nom (FR)',
        'Faction',
        'Manches',
        'Poids',
        'Situation',
        'Choix A',
        'Effet A',
        'Choix B',
        'Effet B',
      ],
    ],
    Légende: [
      ['Catégorie', 'Terme', 'Définition'],
      ['Rareté', 'Prix', 'En Sceaux : Commun 2–4 · Rare 4–7 · Épique 7–10 · Légendaire 11–14.'],
    ],
  }
  for (const [name, rows] of Object.entries(overrides)) if (rows) sheets[name] = rows
  return sheets satisfies Workbook
}

const messages = (result: ReturnType<typeof compileWorkbook>, level: string) =>
  result.issues.filter((i) => i.level === level).map((i) => `${i.ref ?? ''} ${i.message}`)

describe('compileWorkbook', () => {
  it('compile un tableur valide vers des identifiants anglais', () => {
    const result = compileWorkbook(workbook([farm, windmill, barracks]))
    expect(messages(result, 'error')).toEqual([])
    expect(result.data?.buildings[2]).toMatchObject({
      id: 'B11',
      costs: [{ resource: 'food', amount: 2 }],
      rarity: 'common',
      faction: 'neutral',
      tags: ['military'],
      trigger: 'active',
      damageMin: 5,
      damageMax: 7,
      unlock: 'start',
    })
    expect(result.data?.buildings[0]?.production).toEqual([{ resource: 'food', perSecond: 0.5 }])
    expect(result.data?.evolutions[0]).toMatchObject({
      ingredients: ['B01', 'B02'],
      name: 'Farming Estate',
      price: 6,
      rarity: 'rare',
      tags: ['food', 'economy'],
      production: [{ resource: 'food', perSecond: 1 }],
    })
  })

  it('refuse une ressource inconnue', () => {
    const result = compileWorkbook(
      workbook([farm, windmill, { ...barracks, 'Ressource 1': 'Fer' }]),
    )
    expect(result.data).toBeNull()
    expect(messages(result, 'error').join('\n')).toContain('valeur inconnue « Fer »')
  })

  it('refuse un ID en double', () => {
    const result = compileWorkbook(workbook([farm, windmill, { ...barracks, ID: 'B01' }]))
    expect(messages(result, 'error')).toContain('B01 ID en double')
  })

  it('refuse un coût sans ressource et des dégâts incohérents', () => {
    const result = compileWorkbook(
      workbook([farm, windmill, { ...barracks, 'Ressource 1': null, 'Dégâts min': 9 }]),
    )
    const errors = messages(result, 'error').join('\n')
    expect(errors).toContain('Ressource 1 et Coût 1 doivent aller ensemble')
    expect(errors).toContain('dégâts min > dégâts max')
  })

  it('refuse un nombre saisi comme texte', () => {
    const result = compileWorkbook(
      workbook([farm, windmill, { ...barracks, 'Cooldown (s)': '2,5' }]),
    )
    expect(messages(result, 'error').join('\n')).toContain('nombre attendu, trouvé « 2,5 »')
  })

  it('refuse une recette qui pointe vers un bâtiment inexistant', () => {
    const result = compileWorkbook(
      workbook([farm, windmill], {
        Évolutions: [
          ['ID', 'Recette', 'Résultat', 'Forme', 'Effet', 'Déclenchement'],
          ['E01', 'Farm + Mill', 'Farming Estate', '2x2', '+1 Nourriture/s.', 'Production'],
        ],
      }),
    )
    expect(messages(result, 'error').join('\n')).toContain('bâtiment « Mill » introuvable')
  })

  it('refuse une parcelle dont le nombre de cases ne correspond pas à la forme', () => {
    const result = compileWorkbook(
      workbook([farm, windmill], {
        Terrains: [
          [
            'ID',
            'Name',
            'Bonus aux bâtiments posés dessus',
            'Prix (Sceaux)',
            'Forme',
            'Cases',
            'Rareté',
            'Faction',
          ],
          ['P09', 'Hill', 'Tours : +2 dégâts.', 4, 'L', 4, 'Rare', 'Toutes'],
        ],
      }),
    )
    expect(messages(result, 'error').join('\n')).toContain('4 cases déclarées pour la forme L')
  })

  it('signale une colonne manquante', () => {
    const result = compileWorkbook(workbook([farm], { Modificateurs: [['ID', 'Nom', 'Effet']] }))
    expect(messages(result, 'error')).toContain(' colonne « Rareté » absente')
  })

  it('avertit sans bloquer : prix hors fourchette, évolution absente de la colonne', () => {
    const result = compileWorkbook(
      workbook([{ ...farm, 'Prix (Sceaux)': 9, Évolution: null }, windmill, barracks]),
    )
    expect(result.data).not.toBeNull()
    const warnings = messages(result, 'warning').join('\n')
    expect(warnings).toContain('prix 9 hors de la fourchette Commun (2–4)')
    expect(warnings).toContain('la colonne Évolution ne mentionne pas Farming Estate')
  })
})

describe('onglet Traductions', () => {
  const HEADERS = [
    'ID',
    'Nom (EN)',
    'Nom (FR)',
    'Effet (FR)',
    'Effet (EN)',
    'Production (FR)',
    'Production (EN)',
  ]
  const farmRow = [
    'B01',
    'Farm',
    'Ferme',
    'Produit de la nourriture.',
    'Produces food.',
    '+0,5 Nourriture/s',
    '+0.5 Food/s',
  ]

  it('donne le nom, l’effet et la production dans les deux langues', () => {
    const result = compileWorkbook(workbook([farm, windmill], { Traductions: [HEADERS, farmRow] }))
    expect(result.data?.texts.B01).toEqual({
      name: { en: 'Farm', fr: 'Ferme' },
      effect: { fr: 'Produit de la nourriture.', en: 'Produces food.' },
      production: { fr: '+0,5 Nourriture/s', en: '+0.5 Food/s' },
    })
  })

  it('retombe sur le texte d’origine et signale une traduction manquante ou périmée', () => {
    const stale = ['B01', 'Farm', 'Ferme', 'Ancien texte.', 'Old text.', '+0,5 Nourriture/s', null]
    const result = compileWorkbook(workbook([farm, windmill], { Traductions: [HEADERS, stale] }))
    expect(result.data?.texts.B01?.production?.en).toBe('+0,5 Nourriture/s')
    expect(result.data?.texts.P00?.name).toEqual({ en: 'Village Square', fr: 'Village Square' })
    const warnings = messages(result, 'warning').join('\n')
    expect(warnings).toContain('B01 « Effet (FR) » ne correspond plus')
    expect(warnings).toContain('B01 « Production (EN) » vide')
    expect(warnings).toContain('pas de traduction pour B02, E01, P00')
  })

  it('signale un texte français qui cite un contenu par son nom anglais', () => {
    const windmillRow = ['B02', 'Windmill', 'Moulin à vent', null, null, null, null]
    const leaky = [
      'B01',
      'Farm',
      'Ferme',
      'Produit de la nourriture.',
      'Produces food.',
      null,
      null,
    ]
    const result = compileWorkbook(
      workbook([{ ...farm, Effet: 'Bonus près d’un Windmill.' }, windmill], {
        Traductions: [HEADERS, leaky, windmillRow],
      }),
    )
    expect(messages(result, 'warning').join('\n')).toContain(
      "B01 texte français qui cite « Windmill » dans l'autre langue",
    )
  })
})

describe('parseFixedProduction', () => {
  it('lit un ou plusieurs taux fixes', () => {
    expect(parseFixedProduction('+0,3 Or/s, +0,2 Pierre/s')).toEqual([
      { resource: 'gold', perSecond: 0.3 },
      { resource: 'stone', perSecond: 0.2 },
    ])
    expect(parseFixedProduction('+1 Bois/s')).toEqual([{ resource: 'wood', perSecond: 1 }])
  })

  it('laisse de côté les productions conditionnelles', () => {
    expect(parseFixedProduction("jusqu'à +0,4 Or/s")).toBeNull()
    expect(parseFixedProduction('+0,2 Nourriture/s par Ferme adjacente')).toBeNull()
    expect(parseFixedProduction('+3 Or par déclenchement')).toBeNull()
  })
})

describe('onglet Événements', () => {
  const header = [
    'ID',
    'Nom',
    'Nom (FR)',
    'Faction',
    'Manches',
    'Poids',
    'Situation',
    'Choix A',
    'Effet A',
    'Choix B',
    'Effet B',
  ]
  const row = (effectA: string) => [
    'V01',
    'Storm',
    'Orage',
    'Toutes',
    '2–14',
    2,
    'Un orage menace.',
    'Renforcer (2 Sceaux)',
    effectA,
    'Laisser passer',
    'next:maxHp:-15',
  ]

  it('lit la fenêtre de manches, les choix et le nom français', () => {
    const result = compileWorkbook(
      workbook([farm, windmill, barracks], { Événements: [header, row('seals:-2')] }),
    )
    expect(messages(result, 'error')).toEqual([])
    expect(result.data?.events[0]).toMatchObject({
      id: 'V01',
      faction: 'any',
      minRound: 2,
      maxRound: 14,
      choices: [
        { label: 'Renforcer (2 Sceaux)', effects: [{ type: 'seals', amount: -2 }] },
        {
          label: 'Laisser passer',
          effects: [{ type: 'combat', combats: 1, effect: { kind: 'maxHp', amount: -15 } }],
        },
      ],
    })
    expect(result.data?.texts.V01?.name).toEqual({ en: 'Storm', fr: 'Orage' })
  })

  it('bloque sur un code d’effet illisible', () => {
    const result = compileWorkbook(
      workbook([farm, windmill, barracks], { Événements: [header, row('seals:beaucoup')] }),
    )
    expect(messages(result, 'error')).toContain('V01 effet A : seals:±N attendu')
    expect(result.data).toBeNull()
  })
})
