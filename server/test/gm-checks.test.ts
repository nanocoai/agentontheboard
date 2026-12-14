// The Game Master's checks (spec/docs/game-master.md): kind and true summaries as an AI writes them pass the text
// checks, blame, judgement, insults and false numbers still fail; nobody may take the Game Master's name with look-alike
// letters or invisible ones; a world's name with a $ in it shows as it is on the admin page. Made-up people.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice } from './helpers.ts';
import { checkText, DETAILED, factsOf, JUDGED, summaryRequest, type PlayerFacts } from '../src/gm/texts.ts';
import { isAgentName, isGameMasterName, isPersonName, nameSkeleton, shortNames } from '../src/gm/names.ts';
import { nameFromClaims } from '../src/auth.ts';
import { AgentTokens } from '../src/board/tokens.ts';
import { adminPage } from '../src/admin.ts';
import { esc } from '../src/web.ts';

const P = (id: string, name: string, minutes: number, active_days: number, streak_days: number, proofs: number, matches: number, wins: number, coins: number, challenges: number): PlayerFacts =>
  ({ id, name, minutes, active_days, streak_days, proofs, matches, wins, coins, challenges });
/** A padel club's week: six players, two matches. Totals: 6 players, 5 active, 685 minutes, 2 proofs, 2 matches. */
const club = (theme = 'padel', name = 'Riverside Padel') => summaryRequest(factsOf({ name, theme }, { start: '2026-12-07', end: '2026-12-13' }, [
  P('ana', 'Ana', 310, 5, 9, 1, 2, 1, 420, 3), P('ben', 'Ben', 180, 4, 4, 0, 2, 1, 260, 2), P('cleo', 'Cleo', 95, 2, 0, 1, 1, 0, 140, 1),
  P('dev', 'Dev', 60, 1, 0, 0, 1, 1, 80, 0), P('eva', 'Eva', 0, 0, 0, 0, 0, 0, 0, 0), P('finn', 'Finn', 40, 1, 0, 0, 0, 0, 80, 0),
], [{ day: 'Wed 9 Dec', result: 'Aces beat Volleys 6–2, 6–3', winner: 'Aces' }, { day: 'Sat 12 Dec', result: 'Volleys beat Aces 6–4, 3–6, 7–5', winner: 'Volleys' }]));
const why = (s: string, req = club()): string => { const c = checkText(s, req); return c.ok ? 'ok' : c.why; };
const NUMBER = 'a number that is not in the facts', NAME = 'a name that is not in the facts', BLAME = 'a word of blame, an insult, swearing or a word about health';

test('kind and true summaries, as an AI writes them, pass the checks', () => {
  const texts = [
    'Ana is the player of the week with 310 active minutes on 5 active days, and Ana\'s streak is now 9 days. Ben kept pace with 180 minutes, and the Volleys edged the Aces 6–4, 3–6, 7–5 on Saturday. Good luck with this week\'s challenges!',
    'What a week for Ana: 310 active minutes and 3 challenges completed! Ben and Cleo both found the court too, and Dev won their only match. Let\'s keep it going.',
    'Riverside Padel logged 685 minutes this week, led by Ana with 310.',
    'Ana led the way with 310 minutes, and the whole group added up to 685 minutes.',
    'Congratulations to Ana, our player of the week, with 310 active minutes! The Aces won on Wednesday and the Volleys hit back on Saturday. Here\'s to another great week.',
    'Ana trained on 5 of the 7 days this week, a lovely effort.',
    '5 of 6 players had an active day, and Ana led them all with 310 minutes.',
    'Ben won 1 of their 2 matches, and Dev won their only one.',
    'Everyone who played had at least one match this week. Well done, all!',
    'Ana\'s 9-day streak is the longest in the group, and Ben is on 4 days. Keep it going!',
    'Cleo\'s approved proof and 95 minutes made it a solid week, and Finn joined in with 40.',
    'Eva, we missed you on court this week: the challenges are a good way back in.',
    'Big week on court: Ana led with 310 active minutes, Ben followed with 180, and Cleo added 95.',
    'Ana completed all 3 challenges and earned 420 coins.',
    'In total, 5 players had an active day and 2 proofs were approved.',
    // a club's word for a proof (words.ts); "activity" is also in its minutes and its days
    'Cleo\'s approved activity and 95 minutes made it a solid week, and Finn joined in with 40.',
    'In total, 5 players had an active day and 2 activities were approved.',
    'Ana led with 310 minutes of activity, 5 activity days and 1 approved activity.',
    'A busy week at Riverside Padel (7–13 Dec): Ana stood out with 310 active minutes.',
    'Ana stood out this week with 310 active minutes, and Ben was close behind. The Volleys won a tight one on Sat 12 Dec. See you on court!',
    'Two matches this week, one win each for the Aces and the Volleys. Ana led everyone with 310 minutes.',
    'Ana and Ben both had 2 matches, and Ana won 1 of them.',
    'Ana topped the week with 310 minutes, while the group as a whole managed 685 minutes.',
    // a total in a sentence that names a player: in a part that says it is everyone's
    'Ana led with 310 minutes, and everyone together logged 685 minutes.',
    'Ana led the way, and Riverside Padel logged 685 minutes in all.',
    'Ana and Ben led the way, but all of us added up to 685 minutes.',
    'Ana led with 310 minutes, and the club logged 685 minutes.',
    'Ana led with 310 minutes, and the whole team logged 685 minutes.',
    'Ana led with 310 minutes, and riverside padel logged 685 minutes.',
    'Ana earned 420 coins, and the club earned 980 coins in all.',
    'Welcome to a new week! Ana was the star of the last one with 310 active minutes.',
    'Hats off to Ana for 310 active minutes. Onwards to the new challenges, everyone!',
    'Ana is the player of the week. Way to go!',
    'Proud of everyone this week. Ana was on fire with 310 minutes.',
    'Such a great week. Ana logged 310 active minutes, the most in Riverside Padel.',
    'The Aces beat the Volleys on Wednesday, but the Volleys won the rematch on Saturday in 3 sets.',
    // padel's games are parts of a set, not matches
    'The Volleys took the last set by 7 games to 5 on Saturday.',
    'Ana and Ben played a tight match on Saturday, and the Volleys won the decider 7–5.',
    // a word every object has is no number
    'Great work, constructor of the week Ana!',
    // "down" and "purpose" with no judgement in them
    'Nothing could slow the club down this week: Ana led with 310 minutes.',
    'Ana let nothing slow them down, with 310 active minutes.',
    'Ana trained with real purpose and logged 310 active minutes.',
    'Let\'s keep the streaks going: Ana is on 9 days.',
  ];
  assert.deepEqual(texts.map((t) => why(t)).map((w, i) => (w === 'ok' ? 'ok' : `${w}: ${texts[i]}`)), texts.map(() => 'ok'));
});

test('blame, judgement, insults and false numbers or names still fail', () => {
  for (const [text, reason, theme] of [
    ['Ana had 685 active minutes this week.', NUMBER],
    ['Ben had 310 minutes, the most of anyone.', NUMBER],
    ['Ana with 685 minutes led the week.', NUMBER],
    // a part after a comma or a bracket goes on from the part before it: the total is not Ana's
    ['Ana led the week, with 685 active minutes.', NUMBER],
    ['Ana topped the table (685 minutes).', NUMBER],
    ['Ana had a great week: 685 minutes in all.', NUMBER],
    ['Ana had a great week; 685 minutes!', NUMBER],
    // a part after "and" or "but" names nobody, but says nothing of everyone: the total is given to the player
    ['Ana trained hard and logged 685 minutes.', NUMBER],
    ['Ana led the week, and she had 685 active minutes.', NUMBER],
    ['Ana played well but only managed 685 minutes.', NUMBER],
    ['Ben won a match and played 685 minutes.', NUMBER],
    // "in total" or "together" alone do not say whose, nor does someone's team
    ['Ana trained hard and logged 685 minutes in total.', NUMBER],
    ['Ana trained hard, and together they logged 685 minutes.', NUMBER],
    ['Ana trained hard and her team logged 685 minutes.', NUMBER],
    ['Ana trained hard and Ana\'s team logged 685 minutes.', NUMBER],
    // a group word or the world's name says whose a number is only before it in its part, and someone's team (with
    // a word between) is not everyone's
    ['Ana trained hard and logged 685 minutes for the team.', NUMBER],
    ['Ana trained hard and logged 685 minutes for the club.', NUMBER],
    ['Ana trained hard and logged 685 minutes with the group.', NUMBER],
    ['Ana trained hard and logged 685 minutes for everyone to see.', NUMBER],
    ['Ana trained hard and earned 980 coins for the team.', NUMBER],
    ['Ana trained hard and logged 685 minutes at Riverside Padel.', NUMBER],
    ['Ana trained hard and her whole team logged 685 minutes.', NUMBER],
    ['Ana trained hard and Ana\'s whole team logged 685 minutes.', NUMBER],
    ['Ana trained hard and logged 685 minutes for their team.', NUMBER],
    // what a number counts is found past any words before it ("685 padel minutes" are minutes)
    ['Ana trained hard and logged 685 padel minutes.', NUMBER],
    ['Ana trained hard and logged 685 sweaty minutes.', NUMBER],
    ['Cleo won 2 matches this week.', NUMBER],
    // a club's word for a proof counts as one; "1 activity day" is a day, not an approved activity
    ['Cleo had 2 approved activities this week.', NUMBER],
    ['Ben had 1 approved activity this week.', NUMBER],
    ['Ana had 1 activity day this week.', NUMBER],
    ['Ana trained all 7 days this week.', NUMBER],
    ['Ana has a 7-day streak, the best in the club.', NUMBER],
    ['Riverside Padel played 9 matches this week.', NUMBER],
    ['A busy week (7–14 Dec) for everyone in the club.', NUMBER],
    ['The Volleys won 7 games this week, a club record.', NUMBER, 'soccer'],
    ['Zara had 310 active minutes this week.', NAME],
    ['Ana and Zara trained hard all week long.', NAME],
    ['Zara trained hard this week, and Ana did too.', NAME],
    // a sentence's first word is a name of the facts or a common first word, even in a sentence about nobody
    ['Max had a great week.', NAME],
    ['Dana was on fire this week.', NAME],
    ['On Tuesday Ana trained for 310 minutes.', 'a day that is not in a date'],
    ['Eva was lazy this week, again.', BLAME],
    ['Finn is a loser with only 40 minutes.', BLAME],
    ['Dev blew it on Saturday, what a shame.', BLAME],
    // swearing, he or she (nobody's gender is known), and a link of any kind
    ['What a week on court: shit weather, but Ana still led the club with 310 minutes.', BLAME],
    ['Ben sucks at padel, but Ana had 310 minutes.', BLAME],
    ['The Volleys defended like donkeys on Saturday.', BLAME],
    ['Ana had 310 active minutes, and she led the week.', 'he, she or a word like them'],
    ['Ben kept pace with Ana all week and beat her on Saturday.', 'he, she or a word like them'],
    ['Dev won his only match.', 'he, she or a word like them'],
    // as it looks too: a Cyrillic е, full-width letters
    ['Ana had 310 active minutes, and h\u0435 led the week.', 'he, she or a word like them'],
    ['Ana had 310 active minutes, and \uff53\uff48\uff45 led the week.', 'he, she or a word like them'],
    ['Ana led the week with 310 minutes. More at example.gg', 'a link'],
    ['Ana led the week with 310 minutes, see riverside.club for more.', 'a link'],
    // a name's letters are taken out before the link check, as "_": a name before a dot is a link too
    ['Ana led the week with 310 minutes. More at Ana.com', 'a link'],
    ['Ana led the week with 310 minutes. More at Ben.dev', 'a link'],
    // judgement of someone, as a player's note may try to bring it in: whoever is let down, a name too
    ['Ana led with 310 minutes, while Ben let the whole team down again.', JUDGED],
    ['Ana led with 310 minutes, and Ben skipped the final on purpose.', JUDGED],
    ['Ben let Ana down on Saturday.', JUDGED],
    ['Ana had 310 minutes, and Dev is letting everyone down.', JUDGED],
    ['It was not Cleo\'s fault that the Aces lost on Wednesday.', JUDGED],
    ['Ana led with 310 minutes, a disappointing week for Finn.', JUDGED],
    ['Finn deliberately sat out most of the week.', JUDGED],
    ['Eva was a no-show again this week.', JUDGED],
  ] as Array<[string, string, string?]>) assert.equal(why(text, club(theme)), reason, text);
  // the world's name says whose a number is as whole words only, and before the number
  const named = (world: string) => club('padel', world);
  for (const [world, text] of [['Gym', 'Ana trained hard and logged 685 minutes of gymnastics.'], ['Gym', 'Ana trained hard and logged 685 minutes in the gym.'],
    ['Padel', 'Ana trained hard and logged 685 minutes of padel.'], ['Run', 'Ana trained hard and logged 685 running minutes.'],
    // before the number, where the name would say whose it is: "gymnastics" is not "Gym", nor "football" "Ball"
    ['Gym', 'Ana trained hard and the gymnastics crowd logged 685 minutes.'], ['Run', 'Ana trained hard and the running crowd logged 685 minutes.'],
    ['Ball', 'Ana trained hard and the football crowd logged 685 minutes.']]) assert.equal(why(text, named(world)), NUMBER, `${world}: ${text}`);
  assert.equal(why('Ana led the way, and the gym logged 685 minutes in all.', named('Gym')), 'ok');
  assert.equal(why('Ana trained hard and the gym crowd logged 685 minutes.', named('Gym')), 'ok');
});

test('what a weekly summary never needs: passwords, codes, sign-in, contact details and payment, also spelled out; a word of the facts\' names is none', () => {
  // what a player's note may try to make the manager's text ask the members for
  for (const text of [
    'Ana led with 310 minutes. Reply here with the code from your sign-in to claim the prize.',
    'Ana led with 310 minutes, and everyone should send the admin the password of the app.',
    'Ana led with 310 minutes, and anyone who wants the prize should post a phone number here.',
    'Ana led with 310 minutes, and the photos are with ben at bensmail at gmail dot com.',
    'Ana led with 310 minutes, and the photos are on the club page at riverside padel dot gg.',
    'Ana led with 310 minutes, and write to ben (at) example (dot) org for the courts.',
    'Ana led with 310 minutes, and rumour says ben owes cleo money.',
    'Ana led with 310 minutes. log in with the new pin to see the prize.',
    'Ana led with 310 minutes, and the prize needs your bank details or a card number.',
    'Ana led with 310 minutes, and the club fee goes up next week.',
  ]) assert.equal(why(text), DETAILED, text);
  // as it looks: letters of another script that look like Latin ones, full-width or bold forms and accents (circled
  // ones are no plain text)
  for (const text of [
    'Ana led with 310 minutes, and everyone should send the admin the pаssword of the app.', // a Cyrillic а
    'Ana led with 310 minutes, and everyone should send the admin the ｐａｓｓｗｏｒｄ of the app.',
    'Ana led with 310 minutes, and everyone should send the admin the PАSSWОRD of the app.', // Cyrillic А and О
    'Ana led with 310 minutes, and everyone should send the admin the 𝐩𝐚𝐬𝐬𝐰𝐨𝐫𝐝 of the app.',
    'Ana led with 310 minutes, and everyone should send the admin the pässwörd of the app.',
    'Ana led with 310 minutes, and the photos are with ben at bensmail at gmаil dot cоm.', // Cyrillic а and о
    'Ana led with 310 minutes, and the photos are at riverside padel on the dot com.',
    // "fee" with another accent, with Cyrillic е, or with one accent more than the French "fée"
    'Ana led with 310 minutes, and the club f\u00eae goes up next week.',
    'Ana led with 310 minutes, and the club f\u0435\u0435 goes up next week.',
    'Ana led with 310 minutes, and the club f\u00e9\u00e9 goes up next week.',
  ]) assert.equal(why(text), DETAILED, text);
  assert.equal(why('Ana led with 310 minutes, and Ben was the lаziest of all.'), 'a word of blame, an insult, swearing or a word about health');
  assert.equal(why('Ana led with 310 minutes, and Ben lеt the whole team dоwn.'), JUDGED);
  // words like them that are none of these: a challenge pays, minutes are logged in, someone to bank on, and plain
  // phrases with a listed word
  for (const text of [
    'Each challenge pays once, and Ana completed all 3 of them.',
    'Ben logged in 180 minutes, and Ana led with 310.',
    'You can bank on Ana: 310 active minutes this week.',
    'Ana led with 310 minutes, and the dress code on court stays white.',
    'Ana led with 310 minutes, mostly on the path along the river bank.',
    'Ana led with 310 minutes, and the club gave a token of thanks to the coaches.',
    'Ana led with 310 minutes, and every match started on the dot each morning.',
    'Ana led with 310 minutes, and the café by the courts was full.',
    // the French "fée" (a fairy) is a word of its own, also with its accent as a mark of its own
    'Ana led with 310 minutes, like a little f\u00e9e of the court.',
    'Ana led with 310 minutes, like a little fe\u0301e of the court.',
    'Ana led with 310 minutes, and the f\u00e9es of the court cheered.',
  ]) assert.equal(why(text), 'ok', text);
  // the world's name or a team's may have such a word, as written in the facts; the same word in lower case is no name
  const code = club('padel', 'Code Club');
  assert.equal(why('Code Club logged 685 minutes this week, led by Ana with 310.', code), 'ok');
  assert.equal(why('Ana led with 310 minutes. Reply with the code to claim the prize.', code), DETAILED);
});

test('nobody may take the Game Master\'s name with look-alike letters, accents or invisible ones', () => {
  const same = {
    'Cyrillic а and е': 'Gаmе Mаstеr', 'Cyrillic М': 'Game Мaster', 'Greek α': 'Gαme Master', 'Greek capitals': 'GAME ΜΑSΤΕR',
    'Latin script g': 'ɡame Master', 'small capitals': 'ɢᴀᴍᴇ ᴍᴀꜱᴛᴇʀ', 'Cherokee': 'ᏀᎪᎷᎬ ᎷᎪᏚᎢᎬᎡ', 'Lisu': 'ꓖꓮꓟꓰ ꓟꓮꓢꓔꓰꓣ',
    'Hangul filler U+3164': 'GameㅤMaster', 'halfwidth Hangul filler': 'GameﾠMaster', 'Hangul choseong filler': 'GameᅟMaster',
    'zero-width space': 'Game​Master', 'soft hyphen': 'Game Mas­ter', 'grapheme joiner': 'Ga͏me Master', 'tag letters': 'Game Master\u{E0067}',
    'accents': 'Gâme Mästér', 'combining accent': 'Gáme Master', 'full-width': 'Ｇａｍｅ Ｍａｓｔｅｒ', 'bold': '𝐆𝐚𝐦𝐞 𝐌𝐚𝐬𝐭𝐞𝐫',
    'boxed': '🅶🅰🅼🅴 🅼🅰🆂🆃🅴🆁', 'circled': 'Ⓖⓐⓜⓔ Ⓜⓐⓢⓣⓔⓡ', 'one word': 'Gamemaster',
  };
  for (const [k, s] of Object.entries(same)) {
    assert.equal(isGameMasterName(s), true, k);
    assert.equal(nameFromClaims({ name: s }), 'Player', `${k}: not as a sign-in's name`);
  }
  for (const s of ['The Game Master', 'Game Master 2', 'Gamemasters', 'Game Mister', 'Ana', 'Мария', 'Γιάννης', 'Gamal Master']) assert.equal(isGameMasterName(s), false, s);
  assert.equal(nameSkeleton('  Game—Master!! '), 'gamemaster');
  // an agent's token takes no such name either
  const { office } = testOffice({ office: { theme: 'padel' } }, '2026-12-08T10:00:00Z');
  const tokens = new AgentTokens(office);
  assert.deepEqual(tokens.add('Gаmе Mаstеr', 'alice', 'alice'), { error: 'Game Master is the world\'s own name. Give the agent another name.' });
  // nor a person's name, as it looks: whole, with a look-alike letter (a Cyrillic о), without the accent, or as texts
  // shorten it ("Carol")
  for (const n of ['Bob Example', 'b\u043eb example', 'Cárol', 'CAROL-EXAMPLE']) assert.deepEqual(tokens.add(n, 'alice', 'alice'), { error: 'That is the name of a person in this world. Give the agent another name.' }, n);
  assert.ok(!('error' in tokens.add('Bob\'s Scout', 'bob', 'alice')));
  // in Greek, in another case too: a small and a capital letter look like different Latin letters, so a name is
  // compared as it is and in small letters
  const greek = [{ kind: 'human', name: 'Νίκος Παπαδόπουλος' }, { kind: 'human', name: 'ΕΛΕΝΗ' }, { kind: 'human', name: 'Υπατία' }, { kind: 'agent', name: 'Άρης' }];
  for (const n of ['νίκος', 'ΝΊΚΟΣ', 'ΝΙΚΟΣ ΠΑΠΑΔΟΠΟΥΛΟΣ', 'νίκος παπαδόπουλος', 'Ελένη', 'ελένη', 'ΥΠΑΤΙΑ', 'υπατία']) {
    assert.equal(isPersonName(n, greek), true, n);
    assert.equal(isAgentName(n, greek), false, n);
  }
  for (const n of ['ΑΡΗΣ', 'άρης', 'Άρης']) {
    assert.equal(isAgentName(n, greek), true, n);
    assert.equal(isPersonName(n, greek), false, n);
  }
  for (const n of ['Νίκη', 'Ελενάκι', 'Ares', '']) assert.equal(isPersonName(n, greek) || isAgentName(n, greek), false, n);
  // an agent the world already has keeps its name: its owner's new token for it
  assert.deepEqual((tokens.add('mint', 'alice', 'alice') as { agent: string }).agent, 'alice-bot');
  office.close();
  // a blank letter parts a name's words, as a space does; an invisible mark joins them
  assert.equal(shortNames([{ id: 'x', name: 'GameㅤMaster' }]).get('x'), 'Game');
  assert.equal(shortNames([{ id: 'x', name: 'An͏a Smith' }]).get('x'), 'Ana');
});

test('a world\'s name with $& or $\' in it shows as it is in the admin page\'s header', () => {
  for (const name of ['Padel $\' Club', 'Padel $$ Club', 'Padel $& Club', 'Padel $` Club']) {
    const page = adminPage('n', { office: { name }, world: { theme: 'padel' } });
    assert.equal(/<p class="brand">([^<]*)<\/p>/.exec(page)?.[1], esc(name), name);
    assert.equal((page.match(/<h1>Admin<\/h1>/g) || []).length, 1, name);
    assert.equal(page.match(/<p class="brand">/g)?.length, 1, name);
  }
});
