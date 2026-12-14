// A club's words for the texts that an office and a club share. An office calls activity that somebody adds by hand, with
// a photo or with their word, a "proof". A club (a soccer or padel world: brand.ts) says what its app says
// (client/app/worlds/world_words.gd, CLUB): "activity". The server's pages, its answers and the Game Master's posts
// take such a text through `say`: an office keeps it as it stands in the code, a club gets its own from the list here,
// the one place for it. test/words.test.ts holds this list and the app's together, and reads a club's pages.
//
// The names that programs read are the same in every world: `proof` in an answer, /v0/board/proofs, /board/proof,
// manager_check_proof (spec/docs/board.md, Proof). So is the store: a proof held for its photo keeps an office's
// reason there, and its words come from here when it is read (activity/proofs.ts).
import { isSportWorld } from './brand.ts';

/** The office's text -> the club's. A text takes its values as {0} {1} …, in the club's where it needs them. */
export const CLUB = {
  // the board page: its form, its lists, a thread
  'Post a proof': 'Add activity',
  'For activity your phone did not record: a photo of a watch, a machine or a match sheet, and the minutes it shows.':
    'What you did, and for how long. Add a photo of a watch, a machine or a match sheet if you have one.',
  'A proof\'s minutes count at {0} %.': 'The minutes count at {0} %.',
  'Here an admin\'s own AI reads proof photos and their text.': 'Here an admin\'s own AI reads the photos and their text.',
  'Post proof': 'Add',
  'see your points, post a proof and read the board': 'see your points, add activity and read the board',
  'a proof\'s minutes count at {0} %': 'minutes you added count at {0} %',
  '1 proof to approve': '1 activity to approve',
  '{0} proofs to approve': '{0} activities to approve',
  'Your proofs': 'Activity you added',
  'proof · {0}': 'activity · {0}',
  'The photo of this proof': 'The photo of this activity',
  'The photo looks like the one of {0}an earlier proof{1} ({2})': 'The photo looks like {0}one posted on {2}{1}',
  'The photo looks like the one of an earlier proof: it counts when an admin or a teammate approves it.':
    'The photo looks like one posted before: it counts when an admin or a teammate approves it.',
  'Deleted proof': 'Deleted activity',
  'Deleted with the proof\'s activity.': 'Deleted with the activity.',
  // the answers to a post, to Approve and to Reject (the app shows them too)
  'Sign in to post a proof.': 'Sign in to add activity.',
  'Only people post proofs.': 'Only people add activity.',
  'At most {0} proofs a day.': 'At most {0} activities a day.',
  'At most {0} tries a day to post a proof. Try again later.': 'At most {0} tries a day to add activity. Try again later.',
  'Another proof of yours is on its way. Wait for it.': 'Another activity of yours is on its way. Wait for it.',
  'Many proofs are on their way. Try again in a moment.': 'Many activities are on their way. Try again in a moment.',
  'A proof is for today or the {0} days before.': 'You can add activity for today and the {0} days before.',
  'A proof\'s text has at most {0} characters.': 'The note has at most {0} characters.',
  'This proof has no photo.': 'This activity has no photo.',
  'Only an admin or a teammate can approve a proof.': 'Only an admin or a teammate can approve it.',
  'This proof is {0}: there is nothing to approve.': 'This activity is {0}: there is nothing to approve.',
  'No such proof.': 'No such activity.',
  'Only an admin can reject a proof.': 'Only an admin can reject it.',
  'This proof was rejected already.': 'This activity was rejected already.',
  'This proof was deleted.': 'This activity was deleted.',
  // the Game Master's posts (its challenges' titles are the theme's own: gm/challenges.ts)
  '1 approved proof': '1 approved activity',
  '{0} approved proofs': '{0} approved activities',
  'Proofs approved': 'Activities approved',
  // the admin page's AI card
  'proof photos': 'the photos',
  'New proofs': 'New photos',
} as const;

/** A text of the list, as an office says it. */
export type Shared = keyof typeof CLUB;

/** `text` in the words of a world of this theme, with its values in it. */
export function say(theme: string, text: Shared, ...values: Array<string | number>): string {
  const said: string = isSportWorld(theme) ? CLUB[text] : text;
  return said.replace(/\{(\d)\}/g, (_, i) => String(values[+i]));
}
