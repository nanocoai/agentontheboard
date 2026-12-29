// The types of padel.js, a copy of web/clubs/public/play/padel.js (web/clubs/tools/server-rules.mjs makes it).
import type { Rules } from '../room.ts';
export declare const VERSION: string;
export declare const rules: Rules;
/** What the robots can at each level of the club's setting. */
export declare const LEVELS: Record<'easy' | 'normal' | 'hard', object>;
