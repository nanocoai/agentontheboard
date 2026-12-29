// The types of line.js, a copy of web/clubs/public/play/line.js (web/clubs/tools/server-rules.mjs makes it).
import type { Hand, Rules } from '../room.ts';
export declare const HZ: number, WORD: number, WHOLE: number, SILENT: number;
export declare function version(rules: Rules): string;
export declare function thin(key: string, value: unknown): unknown;
/** Hands as they go over the line; 0 is a robot. */
export type Packed = number[] | 0;
export declare function hands(rules: Rules): { tidy(hand: unknown): Hand; pack(hand: Hand | null): Packed; unpack(packed: unknown): Hand | null; buttons(hands: Array<Hand | null>): string };
