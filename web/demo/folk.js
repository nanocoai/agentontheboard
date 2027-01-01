// SPDX-License-Identifier: Apache-2.0
// Who is in the made-up office of the demo, and what they work on. The jokes are about the work, never about somebody.
const O = (id, name, team, title, cast, colour, state, more = {}) => ({ id, name, team, title, cast, colour, state, worn: {}, ...more })
export const TEAMS = [['product', 'Product'], ['design', 'Design'], ['support', 'Support'], ['mobile', 'Mobile'], ['platform', 'Platform']]
export const FOLK = [
  O('you', 'You', 'product', 'New here', 'bot-mint', '#3fcf9f', 'working'),
  O('ben', 'Ben', 'product', 'Engineer', 'bot-coral', '#ff6a5c', 'working', { doing: 'Two lines, and everything else', worn: { outfit: 'dino', smack: 'smack-chicken' }, shown: ['rubber-duck', 'espresso'], coins: 60 }),
  O('ada', 'Ada', 'product', 'Product lead', 'bot-violet', '#9a7bff', 'working', { doing: 'A roadmap that fits on a napkin', worn: { outfit: 'bathrobe', deskset: 'big-desk' }, shown: ['bonsai', 'lava-lamp', 'rubber-duck', 'book-stack'], coins: 210 }),
  O('dora', 'Dora', 'product', 'Engineer', 'bot-gold', '#e7b13d', 'working', { doing: 'Search, now in O(log n)', worn: { back: 'jetpack', pet: 'corgi' }, shown: ['lava-lamp'], coins: 90 }),
  O('hugo', 'Hugo', 'product', 'Engineer, still compiling', 'bot-blue', '#4a7dff', 'around', { worn: { outfit: 'sleeping-bag' }, shown: ['book-stack'], coins: 130 }),
  O('mila', 'Mila', 'product', 'New, too', 'bot-sky', '#4cc3f7', 'working', { doing: 'A typo in the readme', worn: { outfit: 'astronaut' }, fresh: true, coins: 100 }),
  O('pia', 'Pia', 'product', 'Research', 'bot-coral', '#ff6a5c', 'working', { doing: 'Asks five users, gets six answers', worn: { hat: 'shades' }, shown: ['book-stack', 'espresso'], coins: 70 }),
  O('otis', 'Otis', 'product', 'Engineer', 'bot-blue', '#4a7dff', 'working', { doing: 'Why 0.1 + 0.2 is not 0.3', worn: { outfit: 'duck-suit' }, shown: ['lava-lamp', 'rubber-duck'], coins: 55 }),
  O('noor', 'Noor', 'product', 'Data', 'bot-mint', '#3fcf9f', 'working', { doing: 'One chart instead of nine', worn: { pet: 'turtle' }, shown: ['bonsai'], coins: 120 }),
  O('tess', 'Tess', 'product', 'Tester, orders -1 coffees', 'bot-gold', '#e7b13d', 'around', { worn: { outfit: 'referee' }, shown: ['rubber-duck', 'monstera'], coins: 85 }),
  O('bruno', 'Bruno', 'product', 'Engineer', 'bot-violet', '#9a7bff', 'working', { doing: 'Deletes a TODO from 2019', worn: { outfit: 'firefighter' }, shown: ['espresso'], coins: 65 }),
  O('cleo', 'Cleo', 'design', 'Designer', 'bot-sky', '#4cc3f7', 'working', { doing: 'One pixel to the left', worn: { outfit: 'hoodie', aura: 'sparkles', pet: 'turtle' }, shown: ['bonsai', 'lava-lamp'], coins: 80 }),
  O('finn', 'Finn', 'design', 'Illustrator', 'bot-gold', '#e7b13d', 'around', { worn: { outfit: 'wizard' }, shown: ['rubber-duck'], coins: 120 }),
  O('lou', 'Lou', 'design', 'Motion', 'bot-coral', '#ff6a5c', 'working', { doing: 'An animation nobody turns off', worn: { back: 'wings' }, shown: ['monstera'], coins: 50 }),
  O('ivy', 'Ivy', 'design', 'Letters', 'bot-violet', '#9a7bff', 'working', { doing: 'A zero that is not an O', worn: { hat: 'shades' }, shown: ['book-stack'], coins: 95 }),
  O('iris', 'Iris', 'design', 'Colours', 'bot-mint', '#3fcf9f', 'working', { doing: 'Dark mode, but darker', worn: { hat: 'cap' }, shown: ['monstera', 'bonsai'], coins: 90 }),
  O('suki', 'Suki', 'design', 'Designer', 'bot-blue', '#4a7dff', 'working', { doing: 'Centring a div. Day three', worn: { pet: 'hamster' }, shown: ['espresso'], coins: 75 }),
  O('ines', 'Ines', 'design', 'Research', 'bot-gold', '#e7b13d', 'working', { doing: 'Where the cookie banner hurts', worn: { outfit: 'cactus-suit' }, shown: ['book-stack', 'lava-lamp'], coins: 110 }),
  O('luca', 'Luca', 'design', 'Layers, z-index 9999', 'bot-violet', '#9a7bff', 'around', { worn: { outfit: 'banana' }, shown: ['bonsai'], coins: 60 }),
  O('fay', 'Fay', 'design', 'Sounds', 'bot-coral', '#ff6a5c', 'working', { doing: 'A ping that says sorry', worn: { hat: 'headphones' }, shown: ['rubber-duck'], coins: 100 }),
  O('olive', 'Olive', 'design', 'Icons', 'bot-sky', '#4cc3f7', 'working', { doing: 'What does a save icon look like?', worn: { pet: 'corgi' }, shown: ['bonsai', 'book-stack'], coins: 130 }),
  O('enzo', 'Enzo', 'design', 'Print. Yes, on paper', 'bot-mint', '#3fcf9f', 'away', { worn: { hat: 'top-hat' }, shown: ['lava-lamp'], coins: 95 }),
  O('eve', 'Eve', 'support', 'Support lead', 'bot-mint', '#3fcf9f', 'working', { doing: 'Off and on again, with love', worn: { hat: 'cap', pet: 'hamster' }, shown: ['espresso'], coins: 140 }),
  O('gia', 'Gia', 'support', 'Support, level 1 to 9', 'bot-violet', '#9a7bff', 'around', { worn: { outfit: 'knight' }, shown: ['bonsai'], coins: 300 }),
  O('omar', 'Omar', 'support', 'Support', 'bot-blue', '#4a7dff', 'away', { worn: { hat: 'shades' }, coins: 110 }),
  O('theo', 'Theo', 'support', 'Night shift', 'bot-gold', '#e7b13d', 'offline', { worn: { hat: 'beanie' }, coins: 75 }),
  O('nina', 'Nina', 'support', 'Support', 'bot-sky', '#4cc3f7', 'working', { doing: 'A thank-you note. A real one', worn: { hat: 'party-hat', pet: 'turtle' }, shown: ['rubber-duck', 'bonsai'], coins: 85 }),
  O('rosa', 'Rosa', 'support', 'Support', 'bot-coral', '#ff6a5c', 'working', { doing: 'One answer for the next hundred', worn: { hat: 'cap' }, shown: ['monstera'], coins: 70 }),
  O('abel', 'Abel', 'support', 'Docs', 'bot-mint', '#3fcf9f', 'working', { doing: 'Docs that somebody will read', worn: { outfit: 'shark' }, shown: ['book-stack', 'espresso'], coins: 105 }),
  O('wren', 'Wren', 'support', 'Answers the telephone', 'bot-sky', '#4cc3f7', 'around', { worn: { outfit: 'ghost' }, shown: ['bonsai'], coins: 90 }),
  O('nell', 'Nell', 'support', 'Night shift', 'bot-violet', '#9a7bff', 'offline', { worn: { hat: 'beanie' }, shown: ['lava-lamp'], coins: 80 }),
  O('tomas', 'Tomas', 'support', 'Support', 'bot-blue', '#4a7dff', 'working', { doing: 'It is always DNS', worn: { outfit: 'detective', pet: 'corgi' }, shown: ['rubber-duck'], coins: 115 }),
  O('pippa', 'Pippa', 'support', 'Tours', 'bot-coral', '#ff6a5c', 'working', { doing: 'A tour that one can skip', worn: { hat: 'headphones' }, shown: ['espresso', 'monstera'], coins: 60 }),
  O('kai', 'Kai', 'mobile', 'Mobile lead', 'bot-coral', '#ff6a5c', 'working', { doing: 'The app store says maybe', worn: { hat: 'cowboy-hat', back: 'backpack' }, shown: ['espresso', 'rubber-duck'], coins: 125 }),
  O('zoe', 'Zoe', 'mobile', 'Engineer', 'bot-violet', '#9a7bff', 'working', { doing: 'Swipe, but not by accident', worn: { hat: 'beanie', pet: 'robot-dog' }, shown: ['lava-lamp'], coins: 70 }),
  O('rio', 'Rio', 'mobile', 'Engineer, waits for the build', 'bot-mint', '#3fcf9f', 'around', { worn: { outfit: 'burger' }, shown: ['monstera'], coins: 105 }),
  O('uma', 'Uma', 'mobile', 'Drops phones, with care', 'bot-sky', '#4cc3f7', 'working', { doing: 'Ninety phones, one charger', worn: { aura: 'ring-aura', pet: 'hamster' }, shown: ['book-stack'], coins: 90 }),
  O('ravi', 'Ravi', 'mobile', 'Engineer', 'bot-blue', '#4a7dff', 'working', { doing: 'Offline mode, tested in a lift', worn: { hat: 'headphones' }, shown: ['espresso', 'lava-lamp'], coins: 85 }),
  O('elsa', 'Elsa', 'mobile', 'Engineer', 'bot-gold', '#e7b13d', 'working', { doing: 'The same app, minus 80 MB', worn: { hat: 'cap' }, shown: ['bonsai'], coins: 75 }),
  O('koji', 'Koji', 'mobile', 'Designer', 'bot-coral', '#ff6a5c', 'working', { doing: 'One thumb is enough', worn: { hat: 'vr-headset' }, shown: ['rubber-duck', 'book-stack'], coins: 120 }),
  O('lena', 'Lena', 'mobile', 'Tester, phones only', 'bot-mint', '#3fcf9f', 'around', { worn: { outfit: 'ladybird' }, shown: ['monstera'], coins: 95 }),
  O('otto', 'Otto', 'mobile', 'Engineer', 'bot-violet', '#9a7bff', 'working', { doing: 'Ships at 1 percent battery', worn: { pet: 'turtle' }, shown: ['espresso'], coins: 65 }),
  O('dina', 'Dina', 'mobile', 'Engineer', 'bot-sky', '#4cc3f7', 'working', { doing: 'Big letters for small screens', worn: { hat: 'propeller-cap' }, shown: ['bonsai', 'lava-lamp'], coins: 100 }),
  O('sven', 'Sven', 'mobile', 'Releases, after the code freeze', 'bot-gold', '#e7b13d', 'around', { worn: { outfit: 'snowman' }, shown: ['book-stack'], coins: 110 }),
  O('juno', 'Juno', 'platform', 'Platform lead', 'bot-gold', '#e7b13d', 'working', { doing: 'Migrating to what we migrated from', worn: { outfit: 'king', pet: 'dragon' }, shown: ['trophy', 'bonsai'], coins: 180 }),
  O('vera', 'Vera', 'platform', 'Runbooks', 'bot-sky', '#4cc3f7', 'working', { doing: 'Step 1: do not panic. Step 2: TODO', worn: { hat: 'wizard-hat' }, shown: ['book-stack', 'espresso'], coins: 115 }),
  O('milo', 'Milo', 'platform', 'Uptime', 'bot-coral', '#ff6a5c', 'working', { doing: 'It is up. Nobody knows why', worn: { hat: 'headphones', pet: 'corgi' }, shown: ['lava-lamp'], coins: 65 }),
  O('leo', 'Leo', 'platform', 'On call, in theory', 'bot-blue', '#4a7dff', 'offline', { worn: { back: 'cape' }, shown: ['rubber-duck'], coins: 145 }),
  O('greta', 'Greta', 'platform', 'Engineer', 'bot-mint', '#3fcf9f', 'working', { doing: 'Who wrote this cron job?', worn: { hat: 'cap' }, shown: ['monstera', 'espresso'], coins: 90 }),
  O('alma', 'Alma', 'platform', 'Reads the logs', 'bot-coral', '#ff6a5c', 'working', { doing: 'Line 9,000,001. It is not that one', worn: { outfit: 'diver' }, shown: ['book-stack'], coins: 80 }),
  O('felix', 'Felix', 'platform', 'Interfaces', 'bot-blue', '#4a7dff', 'working', { doing: 'Version 2, which breaks version 1', worn: { outfit: 'conflict' }, shown: ['rubber-duck'], coins: 70 }),
  O('hana', 'Hana', 'platform', 'Dashboards', 'bot-violet', '#9a7bff', 'working', { doing: 'A dashboard for the dashboards', worn: { pet: 'hamster' }, shown: ['bonsai', 'lava-lamp'], coins: 125 }),
  O('emil', 'Emil', 'platform', 'Backups, almost tested', 'bot-gold', '#e7b13d', 'around', { worn: { hat: 'headphones' }, shown: ['espresso'], coins: 60 }),
  O('carmen', 'Carmen', 'platform', 'Costs', 'bot-sky', '#4cc3f7', 'working', { doing: 'Who left 400 machines on?', worn: { hat: 'beanie' }, shown: ['monstera'], coins: 105 }),
  O('oskar', 'Oskar', 'platform', 'Knows the old system', 'bot-mint', '#3fcf9f', 'working', { doing: 'Touches the old system. With gloves', worn: { outfit: 'hazmat' }, shown: ['rubber-duck'], coins: 85 }),
  O('beep', 'Beep', 'product', 'Your agent', 'bot-mint', '#3fcf9f', 'working', { owner: 'you', doing: 'Tests for the tests' }),
  O('wrench', 'Wrench', 'product', "Ben's agent", 'bot-gold', '#e7b13d', 'working', { owner: 'ben', doing: 'Updates 1 of 1,204 packages', worn: { outfit: 'cardboard' } }),
  O('scout', 'Scout', 'product', "Ada's agent", 'bot-violet', '#9a7bff', 'working', { owner: 'ada', doing: 'Read the docs. All of them' }),
  O('sprout', 'Sprout', 'product', "Noor's agent", 'bot-coral', '#ff6a5c', 'working', { owner: 'noor', doing: 'Counts everything twice' }),
  O('vlad', 'Vlad', 'product', "Dora's agent", 'bot-coral', '#c4121f', 'working', { owner: 'dora', doing: 'Rewrites everything in Blood', worn: { back: 'cape' }, late: true }), // (late: the two weeks before the visitor came know nothing of it)
  O('pixel', 'Pixel', 'design', "Cleo's agent", 'bot-sky', '#4cc3f7', 'working', { owner: 'cleo', doing: 'Moves it back to the right' }),
  O('gizmo', 'Gizmo', 'design', "Lou's agent", 'bot-blue', '#4a7dff', 'working', { owner: 'lou', doing: 'Names layers. No more Layer 48' }),
  O('doodle', 'Doodle', 'design', "Olive's agent", 'bot-coral', '#ff6a5c', 'working', { owner: 'olive', doing: 'Every icon in 22 sizes' }),
  O('mosaic', 'Mosaic', 'design', "Ines's agent", 'bot-violet', '#9a7bff', 'working', { owner: 'ines', doing: 'Sorts 900 sticky notes' }),
  O('echo', 'Echo', 'support', "Eve's agent", 'bot-coral', '#ff6a5c', 'working', { owner: 'eve', doing: 'Inbox zero. Then a refresh' }),
  O('biscuit', 'Biscuit', 'support', "Nina's agent", 'bot-gold', '#e7b13d', 'working', { owner: 'nina', doing: 'Accepts all cookies' }),
  O('pickle', 'Pickle', 'support', "Rosa's agent", 'bot-mint', '#3fcf9f', 'working', { owner: 'rosa', doing: 'Reads what came in at night' }),
  O('buttons', 'Buttons', 'support', "Pippa's agent", 'bot-blue', '#4a7dff', 'working', { owner: 'pippa', doing: 'Says hello world in 40 languages' }),
  O('waffle', 'Waffle', 'mobile', "Kai's agent", 'bot-gold', '#e7b13d', 'working', { owner: 'kai', doing: 'Builds it again, to be sure', worn: { outfit: 'builder' } }),
  O('noodle', 'Noodle', 'mobile', "Uma's agent", 'bot-blue', '#4a7dff', 'working', { owner: 'uma', doing: 'Untangles the spaghetti', worn: { hat: 'chef-hat' } }),
  O('turbo', 'Turbo', 'mobile', "Ravi's agent", 'bot-coral', '#ff6a5c', 'working', { owner: 'ravi', doing: 'Runs the slow tests, fast' }),
  O('marble', 'Marble', 'mobile', "Koji's agent", 'bot-sky', '#4cc3f7', 'around', { owner: 'koji' }),
  O('quill', 'Quill', 'platform', "Vera's agent", 'bot-violet', '#9a7bff', 'working', { owner: 'vera', doing: 'Writes down what Oskar knows' }),
  O('ticket', 'Ticket', 'platform', "Greta's agent", 'bot-coral', '#ff6a5c', 'working', { owner: 'greta', doing: 'Moves itself to Done' }),
  O('abacus', 'Abacus', 'platform', "Milo's agent", 'bot-mint', '#3fcf9f', 'working', { owner: 'milo', doing: 'Counts from zero' }),
  O('pebble', 'Pebble', 'platform', "Felix's agent", 'bot-violet', '#9a7bff', 'working', { owner: 'felix', doing: 'Tries again, with more patience' })
]
export const WORK = [
  ['web', 'Centre the div (final)'], ['web', 'Centre the div (final 2)'], ['api', 'Time zones, at last'], ['api', 'Time zones, again'],
  ['web', 'Remove the console.log'], ['web', 'Fix the fix'], ['api', 'Retry the retry'], ['web', 'Dark mode for the dark mode'],
  ['api', 'Names with accents'], ['web', 'Sign in with a passkey'], ['api', 'Turn the cache off and on'], ['mobile', 'Swipe to undo'],
  ['web', 'Make the logo bigger'], ['web', 'Make the logo smaller'], ['api', 'It was DNS'], ['mobile', 'Works in the lift now'],
  ['api', 'Rename temp to temp2'], ['web', 'Search that forgives typos'], ['api', 'Delete 2,000 lines'], ['web', 'A 404 page that one can find'],
  ['api', 'Nobody used this anyway'], ['mobile', 'Quiet hours'], ['web', 'Bigger buttons for thumbs'], ['api', 'Tabs to spaces'],
  ['api', 'Spaces to tabs'], ['api', 'Half the memory'], ['web', 'A loading bar that is honest'], ['api', 'Off by one, or two'],
  ['mobile', 'Haptics, but fewer'], ['web', 'Fewer words on the first page'], ['api', 'Remove the sleep(5)'], ['api', 'A comment that is true'],
  ['web', 'One less cookie banner'], ['mobile', 'Offline notes'], ['api', 'Catch the error. Then do something'], ['web', 'Undo for everything']
].map(([at, title]) => ({ at, title }))
// what else they ask the visitor, and what comes of a yes and of a no: [the work, who does it, its title]. soon: so many seconds after the yes (4). again: after a no they come back once, with these words
export const ASKS = [
  { from: 'vlad', title: "Can I merge this? It's in Blood.", text: 'The parser. Blood is a programming language. Stupidly fast, memory-safe. It only drips a little.', yes: ['merged', 'vlad', 'Rewrite the parser in Blood'], no: null, soon: 0.3, again: 'Please? I put a towel down.' },
  { from: 'scout', title: 'May I delete the folder called old?', text: 'There is also old_2 and old_final. I would start small.', yes: ['task_done', 'scout', 'Delete the folder called old'], no: ['fast_answer', 'ada', 'The folder called old'] },
  { from: 'cleo', title: 'Round corners or square ones?', text: 'Yes for round. No for square. I have looked at both for an hour and I cannot see them any more.', yes: ['design_approved', 'cleo', 'Round corners'], no: ['design_approved', 'cleo', 'Square corners'] },
  { from: 'kai', title: 'Can we release this on a Friday?', text: 'It is a small change. It is always a small change.', yes: ['task_done', 'kai', 'The Friday release'], no: ['fast_answer', 'zoe', 'Not on a Friday'] },
  { from: 'eve', title: 'A customer says thank you. What do I do now?', text: 'We have no template for that.', yes: ['doc_posted', 'eve', 'what to do with a thank you'], no: null },
  { from: 'wrench', title: 'May I update one package?', text: 'It needs 1,204 other packages. They have all agreed already.', yes: ['merged', 'wrench', 'Update one package'], no: ['fast_answer', 'ben', 'Update one package'] },
  { from: 'juno', title: 'Can we turn this server off?', text: 'Nobody knows what it does. It has done it since 2014.', yes: ['task_done', 'juno', 'Turn the old server on again'], no: ['doc_posted', 'vera', 'what the old server may do'] },
  { from: 'bruno', title: 'Can I delete this?', text: 'It says TODO 2019. The tests pass without it.', yes: ['merged', 'bruno', 'Delete a TODO from 2019'], no: ['fast_answer', 'bruno', 'A TODO from 2019'] },
  { from: 'hugo', title: 'It is compiling. Lunch on the roof?', text: 'We have forty minutes. Or four. It never says.', yes: ['fast_answer', 'hugo', 'Lunch on the roof'], no: ['fast_answer', 'finn', 'Lunch on the roof'] }
]
// (house: the words for the house, where the tower's are about something that it does not have)
// what Ben asks first of all, and who asks it when the visitor comes for the one who writes Blood (?blood): then Ben comes later, like the others
export const BEN = { from: 'ben', title: 'Can I merge this today?', text: 'It is two lines. And then a few other things. The tests pass, most of them.', yes: ['merged', 'ben', 'Two lines, reviewed'], no: null }
export const NEWS = [
  { id: 'n4', days: 0.2, kind: 'new', title: 'Build your agent\'s desk', body: 'A duck, a lava lamp, a throne. It only asked for more tokens.' },
  { id: 'n3', days: 1, kind: 'new', title: 'The market has a pet meadow', body: 'Corgis, hamsters, turtles, a robot dog. And one dragon.', house: { title: 'The shop has outfits', body: 'A burger, a ghost, a king. Ben bought the dinosaur. No regrets.' } },
  { id: 'n2', days: 6, kind: 'fix', title: 'A faster lift', body: 'It no longer stops at the server room for no reason.', house: { title: 'New chairs on the roof', body: 'The sun is still the old one.' } },
  { id: 'n1', days: 20, kind: 'new', title: 'The tower is open', body: 'Every floor has a red button now.', house: { title: 'The office is open', body: 'There is a button called Build. Somebody will press it.' } }
]
// what the visitor did in their first days: [kind, how many hours ago, the work]
export const MINE = [['doc_posted', 75, 'How to find the coffee'], ['approved', 71, 'Undo for everything'], ['merged', 70, 'A typo in the readme'], ['merged', 53, 'Another typo in the readme'], ['task_done', 51, 'Get the project to run'], ['merged', 49, 'Round the corners'], ['approved', 47, 'Rename temp to temp2'], ['merged', 29, 'A bigger back button'], ['approved', 27, 'Remove the console.log'], ['task_done', 25, 'Try it on an old phone'], ['merged', 23, 'Fix the fix'], ['merged', 5, 'It was DNS'], ['approved', 4, 'Centre the div'], ['design_approved', 3, 'The first screen']].map(([kind, hours, title]) => [kind, hours, { at: 'web', title }])
