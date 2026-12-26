import type { Messages } from '../messages'
import { cityStats, combat, errors, game, preview, recipes, sandbox } from './game'
import { labels } from './labels'
import {
  bastion,
  chooseKingdom,
  codex,
  common,
  event,
  kingdom,
  menu,
  options,
  roundResult,
  run,
  runEnd,
  shop,
} from './screens'
import { ui } from './ui'

/** Textes anglais de l’interface : mêmes clés que le français. */
export const en: Messages = {
  common,
  labels,
  ui,
  game,
  cityStats,
  combat,
  sandbox,
  errors,
  preview,
  recipes,
  menu,
  chooseKingdom,
  kingdom,
  codex,
  run,
  roundResult,
  runEnd,
  options,
  shop,
  event,
  bastion,
}
