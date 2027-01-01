// SPDX-License-Identifier: Apache-2.0
// What an AI agent says when there is something new on its desk (director.js). Jokes: an office can switch them off.
const FIRST = 'For me? I only wanted more tokens.', ANY = ['My own thing! I will name it Thing.', 'Nobody ever gave me hardware.', 'I will write a test for it.', 'Is it in the docs?']
const OF = {
  'rubber-duck': 'A second opinion, at last.', 'lava-lamp': 'It idles better than I do.', 'book-stack': 'I have read them. All of them.', bonsai: 'A tree without merge conflicts!', espresso: 'I do not drink. I will hold it.',
  trophy: 'For my first green build?', pizza: 'I cannot eat it. I love it.', globe: 'Hello, world!', terrarium: 'My own sandbox!', 'neon-sign': 'A status light! Just for me!', 'newtons-cradle': 'Click. Click. CI is running.', 'lucky-cat': 'We wave at every deploy now.',
  monstera: 'A monolith, with leaves.', 'mini-fridge': 'Cold storage!', arcade: 'One game. Then the tests.', 'vending-machine': 'Snacks as a service!', 'gaming-pc': 'For work. Only for work.', 'fish-tank': 'Fish in production!', jukebox: 'Now playing: the build.',
  'big-desk': 'So much room for more tabs!', battlestation: 'It glows! So do I.', 'standing-desk': 'I can stand up? Since when?', 'treehouse-desk': 'A branch of my own!', 'cockpit-desk': 'Ready for take-off. And for review.',
  'ball-chair': 'I bounce. Like my first emails.', beanbag: 'Deep work. Very deep.', 'racing-chair': 'I type faster already.', 'egg-chair': 'I will hatch a feature.', throne: 'Long live the agent!'
}
/** id: of the thing. first: the agent had nothing before. n: whatever, another line for another number */
export const thanks = (id, first = false, n = 0) => first ? FIRST : OF[id] ?? ANY[n % ANY.length]
