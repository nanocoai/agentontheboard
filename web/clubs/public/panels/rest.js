// SPDX-License-Identifier: Apache-2.0
// All panels, and what home never waits for: panels.js brings this file a few seconds after home stands, or at once when somebody
// opens one of them.
import { Believe } from './believe.js'
import { Board, Note, Talk } from './board.js'
import { Journey } from './journey.js'
import { Match } from './match.js'
import { Me } from './me.js'
import { Moved } from './moved.js'
import { People, Person } from './people.js'
import { Pause, Play, Result } from './play.js'
import { Prefs } from './prefs.js'
import { Shop } from './shop.js'
export { Tv } from './tv.js'
export const PANELS = { moved: Moved, believe: Believe, shop: Shop, journey: Journey, play: Play, pause: Pause, result: Result, match: Match, people: People, person: Person, me: Me, board: Board, talk: Talk, note: Note, prefs: Prefs }
