// Bots: the players that fill a team up to its line-up, and a small world's opponents. Each has a name, a character
// from the default cast and a level; its stats come from the level, a little different for each bot. A world's bots
// are the same from match to match (they come from the world's id), and they never earn anything.
import { hash32, Rng } from './rng.ts';
import type { CoreStats } from './stats.ts';
import type { Level } from './settings.ts';

/** Made-up names (none is a real person's, none is a character or pet of the default pack). */
export const BOT_NAMES = [
  'Pixel', 'Nova', 'Bolt', 'Echo', 'Rocket', 'Sparky', 'Gizmo', 'Comet', 'Dash', 'Blip', 'Widget', 'Cosmo',
  'Fizz', 'Rusty', 'Zippy', 'Bleep', 'Chip', 'Nugget', 'Pogo', 'Twitch', 'Volt', 'Whirr', 'Zap', 'Buzz',
  'Clank', 'Doodle', 'Fuse', 'Gadget', 'Jinx', 'Kilo', 'Loop', 'Mojo', 'Nitro', 'Orbit', 'Quark', 'Rivet',
  'Servo', 'Tango', 'Ziggy', 'Bongo', 'Cricket', 'Dynamo', 'Flick', 'Gusto', 'Hopper', 'Jolt', 'Kazoo', 'Lumen',
] as const;
/** The default pack's characters. */
export const BOT_CASTS = ['default:bot-mint', 'default:bot-coral', 'default:bot-sky', 'default:bot-gold', 'default:bot-violet', 'default:bot-blue'] as const;
export const LEVEL_BASE: Record<Level, number> = { easy: 32, normal: 50, hard: 68 };

export interface Bot { id: string; name: string; cast: string; level: Level; stats: CoreStats }
/** Bot groups: team a's and team b's fillers, and the bot team of practice matches. */
export type BotGroup = 'a' | 'b' | 'bots';
const GROUP_OFFSET: Record<BotGroup, number> = { a: 0, b: 1, bots: 2 };

/** The world's names in a fixed order (from its id): group g takes every third one, from its offset. */
function namesFor(world: string): string[] {
  const r = new Rng(hash32('bots:' + world)), list = [...BOT_NAMES];
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

export function botStats(world: string, id: string, level: Level): CoreStats {
  const base = LEVEL_BASE[level];
  const s = (k: string): number => Math.max(1, Math.min(99, base + (hash32(`${world}:${id}:${k}`) % 17) - 8));
  const stamina = s('stamina'), speed = s('speed'), power = s('power'), form = s('form');
  return { stamina, speed, power, form, overall: Math.round((stamina + speed + power + form) / 4) };
}

/** The first n bots of a group, at a level. */
export function botsOf(world: string, group: BotGroup, n: number, level: Level): Bot[] {
  const names = namesFor(world), out: Bot[] = [];
  for (let i = 0; i < n; i++) {
    const name = names[(GROUP_OFFSET[group] + 3 * i) % names.length];
    const id = 'bot:' + name.toLowerCase();
    out.push({ id, name, cast: BOT_CASTS[(hash32(world + ':' + id)) % BOT_CASTS.length], level, stats: botStats(world, id, level) });
  }
  return out;
}
