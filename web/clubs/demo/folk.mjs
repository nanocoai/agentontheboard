// SPDX-License-Identifier: Apache-2.0
// The two clubs of "Try it" on the web page, and who plays in them. Everybody is made up.
// moves: [what, how often (0 to 1), how long (minutes)]. here: has the club open now. tools/demo-house.mjs makes four weeks of days out of it.
const P = (id, name, cast, colour, moves, more = {}) => ({ id, name, cast, colour, moves, here: false, worn: {}, ...more })
export const CLUBS = {
  padel: {
    name: 'Harbour Padel', teams: [{ id: 'home', name: 'Lanterns', colour: '#ff9d4d' }, { id: 'away', name: 'Tides', colour: '#4a8dff' }], calendar: [{ day: 'sat', time: '10:00' }, { day: 'wed', time: '19:30' }],
    sides: { home: ['you', 'ben', 'dora', 'gia', 'iris'], away: ['cleo', 'eve', 'finn', 'hugo', 'jon'] },
    folk: [
      P('you', 'You', 'bot-mint', '#3fcf9f', ['padel', 0.2, 26], { here: true, coins: 70, worn: { racket: 'rk-basic', hat: 'headband' } }),
      P('ben', 'Ben', 'bot-coral', '#ff6a5c', ['padel', 0.6, 58], { here: true, worn: { racket: 'rk-carbon', hat: 'sport-shades', hands: 'wristbands' } }),
      P('cleo', 'Cleo', 'bot-sky', '#4cc3f7', ['swimming', 0.72, 46], { here: true, worn: { racket: 'rk-control', hat: 'cap', feet: 'court-shoes', pet: 'turtle' } }),
      P('dora', 'Dora', 'bot-gold', '#e7b13d', ['running', 0.8, 39], { here: true, worn: { racket: 'rk-soft', back: 'wings' } }),
      P('eve', 'Eve', 'bot-violet', '#9a7bff', ['padel', 0.55, 64], { here: true, worn: { racket: 'rk-golden', hat: 'crown', feet: 'court-shoes-pro' } }),
      P('finn', 'Finn', 'bot-blue', '#4a7dff', ['strength', 0.3, 34], { worn: { racket: 'rk-basic', hat: 'beanie' } }),
      P('gia', 'Gia', 'bot-coral', '#ff8a6c', ['tennis', 0.32, 45], { worn: { racket: 'rk-tour', back: 'tour-bag', hat: 'headband' } }),
      P('hugo', 'Hugo', 'bot-sky', '#58b7ff', ['walking', 0.7, 31], { worn: { racket: 'rk-soft', hat: 'wizard-hat', pet: 'corgi' } }),
      P('iris', 'Iris', 'bot-violet', '#c38bff', ['yoga', 0.22, 24], { fresh: true, worn: {} }),
      P('jon', 'Jon', 'bot-gold', '#f0c24a', ['cycling', 0.38, 52], { worn: { racket: 'rk-carbon', hat: 'shades', back: 'cape' } })
    ],
    ask: { by: 'ben', minutes: 40, kind: 'padel', text: 'Two sets before work. My arm is made of rubber now.' }, believes: 'cleo', last: ['dora', 9, 'running'],
    posts: [['eve', 'Who has a spare grip?', 'Mine fell apart after the last smash. I bring cake.', [['jon', 'I have three. Take the gold one.'], ['ben', 'What kind of cake?']]], ['cleo', 'Sunday morning, eight o\u2019clock', 'The sea is flat and the court is empty. Who comes?', [['dora', 'Me!'], ['hugo', 'I walk over, so I count twice.']]]]
  },
  soccer: {
    name: 'Orbit United', teams: [{ id: 'home', name: 'Suns', colour: '#ff8a3d' }, { id: 'away', name: 'Moons', colour: '#3d6bff' }], calendar: [{ day: 'sat', time: '10:00' }, { day: 'tue', time: '20:00' }],
    sides: { home: ['you', 'ben', 'dora', 'gia', 'iris', 'kai'], away: ['cleo', 'eve', 'finn', 'hugo', 'jon', 'lou'] },
    folk: [
      P('you', 'You', 'bot-mint', '#3fcf9f', ['soccer', 0.2, 26], { here: true, coins: 70, worn: { feet: 'boots-classic', neck: 'scarf-stripes' } }),
      P('ben', 'Ben', 'bot-coral', '#ff6a5c', ['soccer', 0.62, 60], { here: true, worn: { feet: 'boots-blaze', shirt: 'shirt-stripes', hat: 'headband' } }),
      P('cleo', 'Cleo', 'bot-sky', '#4cc3f7', ['running', 0.75, 42], { here: true, worn: { shirt: 'shirt-sash', feet: 'boots-gold', hat: 'cap' } }),
      P('dora', 'Dora', 'bot-gold', '#e7b13d', ['cycling', 0.7, 51], { here: true, worn: { back: 'wings', neck: 'scarf-blocks' } }),
      P('eve', 'Eve', 'bot-violet', '#9a7bff', ['soccer', 0.55, 66], { here: true, worn: { hat: 'crown', shirt: 'shirt-halves', feet: 'boots-gold' } }),
      P('finn', 'Finn', 'bot-blue', '#4a7dff', ['strength', 0.5, 40], { worn: { hands: 'keeper-gloves', shirt: 'shirt-keeper' } }),
      P('gia', 'Gia', 'bot-coral', '#ff8a6c', ['basketball', 0.3, 48], { worn: { shirt: 'shirt-hoops', hat: 'headphones' } }),
      P('hugo', 'Hugo', 'bot-sky', '#58b7ff', ['walking', 0.85, 33], { worn: { hat: 'wizard-hat', pet: 'corgi', neck: 'scarf-stripes' } }),
      P('iris', 'Iris', 'bot-violet', '#c38bff', ['yoga', 0.22, 24], { fresh: true, worn: {} }),
      P('jon', 'Jon', 'bot-gold', '#f0c24a', ['soccer', 0.5, 62], { worn: { back: 'flag-pole', feet: 'boots-blaze' } }),
      P('kai', 'Kai', 'bot-mint', '#5fdc9a', ['swimming', 0.5, 45], { worn: { hands: 'keeper-gloves', hat: 'beanie' } }),
      P('lou', 'Lou', 'bot-coral', '#ff7f8a', ['running', 0.65, 37], { worn: { back: 'flag-cape', shirt: 'shirt-classic' } })
    ],
    ask: { by: 'ben', minutes: 40, kind: 'soccer', text: 'Small goals in the park. I scored with my knee, and I meant to.' }, believes: 'cleo', last: ['dora', 9, 'cycling'],
    posts: [['eve', 'Who brings the bibs?', 'Last time we were eleven in white against eleven in white.', [['jon', 'I have flags. Many flags.'], ['ben', 'Bibs. Please bring bibs.']]], ['cleo', 'Run before the match?', 'Twenty slow minutes, then we talk about tactics.', [['lou', 'In.'], ['hugo', 'I walk it. Still counts.']]]]
  }
}
