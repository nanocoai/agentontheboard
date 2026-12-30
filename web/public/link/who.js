// SPDX-License-Identifier: Apache-2.0
// Who somebody is, in one word, and what a page may say of the people of an office.
// An agent is an AI agent, unless its title says that it is a bot: a program with one job, such as the one that keeps versions up to date.
export const isBot = p => p?.kind === 'agent' && !p.owner && /^bot$/i.test(p.title ?? '')
/** The word on the sign over somebody, behind the name. */
export const chipOf = p => p?.kind !== 'agent' ? null : isBot(p) ? 'BOT' : 'AI'
/** What several of them are called together. */
export const agentsAre = l => l.length && l.every(isBot) ? 'Bots' : l.some(isBot) ? 'AI and bots' : 'AI agents'
/** How many are on a floor, and what they are: people, or, where nobody has a desk, the agents. */
export const crowd = l => { const n = l.filter(p => p.kind !== 'agent').length, all = l.length; return n || !all ? [n, n === 1 ? 'person' : 'people'] : l.every(isBot) ? [all, all === 1 ? 'bot' : 'bots'] : [all, l.some(isBot) ? 'AI and bots' : all === 1 ? 'AI agent' : 'AI agents'] }
/** Do the people in here know this office? If not (features.joined is false), it is a look from outside at what a public source says of them: then nobody can say who is here, at work or away. */
export const joined = feed => feed?.office?.features?.joined !== false
/** May the robots say the lines that we wrote for them? (features.ambient_banter) */
export const banter = feed => feed?.office?.features?.ambient_banter !== false
/** Does the office hear of work already? (What it writes down itself does not count.) */
export const hears = feed => (feed?.events ?? []).some(e => e.source && !['board', 'office'].includes(e.source))
/** Is somebody else in it, a person? */
export const company = (feed, me) => (feed?.people ?? []).some(p => p.kind !== 'agent' && p.id !== me)
/** Has it built anything yet? */
export const built = feed => (feed?.flight?.built ?? feed?.flight?.flown ?? []).length > 0
/** An office that its maker has just made: nobody else is in it, nothing has come in, nothing was built. */
export const brandNew = (feed, me) => !!feed && !!me && !company(feed, me) && !hears(feed) && !built(feed)
