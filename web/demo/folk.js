// SPDX-License-Identifier: Apache-2.0
// Who is in the office of the web page's "Walk in", and what they work on. Everybody is made up.
const O = (id, name, team, title, cast, colour, state, more = {}) => ({ id, name, team, title, cast, colour, state, worn: {}, ...more })
export const FOLK = [
  O('you', 'You', 'product', 'New here', 'bot-mint', '#3fcf9f', 'working'),
  O('ben', 'Ben', 'product', 'Engineer', 'bot-coral', '#ff6a5c', 'working', { doing: 'Checkout in one step', worn: { hat: 'top-hat' }, shown: ['rubber-duck', 'espresso'], coins: 60 }),
  O('ada', 'Ada', 'product', 'Product lead', 'bot-violet', '#9a7bff', 'working', { doing: 'The plan for spring', worn: { hat: 'crown' }, shown: ['bonsai', 'book-stack'], coins: 210 }),
  O('dora', 'Dora', 'product', 'Engineer', 'bot-gold', '#e7b13d', 'working', { doing: 'Faster search', worn: { back: 'jetpack', pet: 'corgi' }, shown: ['lava-lamp'], coins: 90 }),
  O('hugo', 'Hugo', 'product', 'Engineer', 'bot-blue', '#4a7dff', 'around', { worn: { hat: 'headphones' }, shown: ['book-stack'], coins: 130 }),
  O('mila', 'Mila', 'product', 'Engineer', 'bot-sky', '#4cc3f7', 'working', { doing: 'A first small task', fresh: true, coins: 100 }),
  O('cleo', 'Cleo', 'design', 'Designer', 'bot-sky', '#4cc3f7', 'working', { doing: 'A calmer start page', worn: { hat: 'beanie', aura: 'sparkles', pet: 'turtle' }, shown: ['bonsai', 'lava-lamp'], coins: 80 }),
  O('finn', 'Finn', 'design', 'Illustrator', 'bot-gold', '#e7b13d', 'around', { worn: { hat: 'wizard-hat' }, shown: ['rubber-duck'], coins: 120 }),
  O('lou', 'Lou', 'design', 'Motion', 'bot-coral', '#ff6a5c', 'working', { doing: 'The robot that waves', worn: { back: 'wings' }, shown: ['monstera'], coins: 50 }),
  O('eve', 'Eve', 'support', 'Support lead', 'bot-mint', '#3fcf9f', 'working', { doing: 'Answers for the new checkout', worn: { hat: 'cap', pet: 'hamster' }, shown: ['espresso'], coins: 140 }),
  O('gia', 'Gia', 'support', 'Support', 'bot-violet', '#9a7bff', 'around', { worn: { back: 'cape' }, shown: ['bonsai'], coins: 300 }),
  O('omar', 'Omar', 'support', 'Support', 'bot-blue', '#4a7dff', 'away', { worn: { hat: 'shades' }, coins: 110 }),
  O('theo', 'Theo', 'support', 'Night shift', 'bot-gold', '#e7b13d', 'offline', { worn: { hat: 'beanie' }, coins: 75 }),
  O('beep', 'Beep', 'product', 'Your agent', 'bot-mint', '#3fcf9f', 'working', { owner: 'you', doing: 'Tests for the login page' }),
  O('wrench', 'Wrench', 'product', "Ben's agent", 'bot-gold', '#e7b13d', 'working', { owner: 'ben', doing: 'Updates for the build' }),
  O('scout', 'Scout', 'product', "Ada's agent", 'bot-violet', '#9a7bff', 'working', { owner: 'ada', doing: 'Reads the new reviews' }),
  O('pixel', 'Pixel', 'design', "Cleo's agent", 'bot-sky', '#4cc3f7', 'working', { owner: 'cleo', doing: 'Smaller pictures' }),
  O('echo', 'Echo', 'support', "Eve's agent", 'bot-coral', '#ff6a5c', 'working', { owner: 'eve', doing: 'Sorts the inbox' })
]
export const WORK = [['web', 'Checkout with a gift card'], ['web', 'Dark mode for invoices'], ['web', 'A calmer error page'], ['api', 'Names with accents'], ['web', 'Sign in with a passkey'], ['web', 'Smaller pictures'], ['mobile', 'The first minute in the app'], ['api', 'Retry on a bad line'], ['web', 'Keys for everything'], ['web', 'Better empty pages'], ['mobile', 'Swipe to undo'], ['api', 'A faster export'], ['web', 'Bigger buttons for thumbs'], ['mobile', 'Offline notes'], ['api', 'Time zones, at last'], ['web', 'Search that forgives typos'], ['web', 'One less step to pay'], ['api', 'Half the memory'], ['mobile', 'Quiet hours'], ['web', 'The page for the press'], ['web', 'A map that loads at once'], ['api', 'Clean up the old jobs'], ['mobile', 'Haptics, but fewer'], ['web', 'Share a basket']].map(([at, title]) => ({ at, title }))
// what else they ask the visitor, and what comes of a yes and of a no: [the work, who does it, its title]
export const ASKS = [
  { from: 'scout', title: 'May I tidy up the old help pages?', text: 'Eleven of them are out of date. I would rewrite them today, and Ada reads them first.', yes: ['task_done', 'scout', 'Tidy the old help pages'], no: ['fast_answer', 'ada', 'The old help pages'] },
  { from: 'cleo', title: 'Round corners or square ones?', text: 'Yes for round. No for square. I have looked at both for an hour and I cannot see them any more.', yes: ['design_approved', 'cleo', 'Round corners'], no: ['design_approved', 'cleo', 'Square corners'] },
  { from: 'eve', title: 'A customer loves the new export. Shall we tell the team?', text: 'They wrote three lines and a heart.', yes: ['doc_posted', 'eve', 'what customers say'], no: null },
  { from: 'hugo', title: 'Lunch on the roof?', text: 'The sun is out up there. It always is.', yes: ['fast_answer', 'hugo', 'Lunch on the roof'], no: ['fast_answer', 'finn', 'Lunch on the roof'] }
]
export const NEWS = [
  { id: 'n3', days: 1, kind: 'new', title: 'The market has a pet meadow', body: 'Corgis, hamsters, turtles, a robot dog. And one dragon.' },
  { id: 'n2', days: 6, kind: 'fix', title: 'A faster lift', body: 'It no longer stops at the server room for no reason.' },
  { id: 'n1', days: 20, kind: 'new', title: 'The tower is open', body: 'Every floor has a red button now.' }
]
// what the visitor did in their first days: [kind, how many hours ago, the work]
export const MINE = [['doc_posted', 75, 'The first week'], ['approved', 71, 'Undo for everything'], ['merged', 70, 'A bigger back button'], ['merged', 53, 'Names that fit'], ['task_done', 51, 'Sort the old icons'], ['merged', 49, 'Round the corners'], ['approved', 47, 'A quieter sound'], ['merged', 29, 'The page for lost bills'], ['approved', 27, 'Search by colour'], ['task_done', 25, 'Test on an old phone'], ['merged', 23, 'One tap to pay'], ['merged', 5, 'Letters that breathe'], ['approved', 4, 'The spring colours'], ['design_approved', 3, 'The first screen']].map(([kind, hours, title]) => [kind, hours, { at: 'web', title }])
