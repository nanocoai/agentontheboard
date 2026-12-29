// SPDX-License-Identifier: Apache-2.0
// The first visit: three things one does, and does not read. Look (this is you), move (tell the club once), play (a point alone).
// They come one at a time, where the next thing worth doing always stands. A step is done when it happened, on whatever way.
import { num } from './words.js'
export function steps(s) {
  const { club, settings, sport } = s, me = club.person(club.me); if (!me || club.guest) return []; const did = k => settings.did(k), { coins } = club.purse, moved = club.moved().week.minutes > 0 || club.told.length > 0 || did('moved'), l = [], put = k => () => settings.do(k)
  if (!did('look')) l.push({ id: 'step look', who: club.me, line: [...me.first === 'You' /* so one is called in a made-up club */ ? ['This is you.'] : ['This is you, ', { person: club.me }, '.'], ' Whenever you move, your robot gets stronger.'], act: 'Hello, me!', go: from => { settings.do('look'); s.show('me', {}, { root: true, from }) }, later: put('look') })
  else if (!moved) l.push({ id: 'step moved', sign: 'moved', line: ['When did you last move? A walk is enough. Tell the club once.'], act: 'I moved', go: ['moved', {}], later: put('moved') })
  else if (!did('played')) l.push({ id: 'step play', sign: sport, line: [sport === 'soccer' ? 'Now the pitch. A few minutes alone, nobody watches.' : 'Now the court. One point alone, nobody watches.'], act: 'Try it', go: ['play', { alone: true }], later: put('played') })
  return l.map(o => ({ ...o, step: true, coins: num(coins) }))
}
