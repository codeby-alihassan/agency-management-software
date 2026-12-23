import type { HelpTexts } from './types'
import nav from './nav'
import common from './common'
import inbox from './inbox'
import work from './work'
import money from './money'
import ideas from './ideas'
import plans from './plans'
import settings from './settings'
import quick from './quick'
import push from './push'

export type { HelpEntry, HelpTexts } from './types'

export const helpTexts: HelpTexts = { ...common, ...nav, ...inbox, ...work, ...money, ...ideas, ...plans, ...settings, ...quick, ...push }
