// How an agent looks, for the agent itself (the board's MCP endpoint, board/mcp.ts): my_look says what it looks like and what
// there is to choose, set_my_look changes it, and may draw its logo. Always the look of the agent whose token it is: no
// tool takes a name.
import type { Office } from '../office.ts';
import { bad, ok, type ToolResult } from '../board/tool-result.ts';
import { BODIES, COLOURS, EYES, FILES, LOGO_AT, PLACE, type Look } from './looks.ts';
import { FileError } from './picture.ts';

const COLOUR_OF: Record<(typeof COLOURS)[number], string> = { paint: 'your shell', trim: 'the details', face: 'the plate of your face', ink: 'your eyes and mouth' };

/** The two tools, where the office has looks. */
export function lookTools(o: Office): Array<Record<string, unknown>> {
  if (!o.looks.on()) return [];
  const one = (of: readonly string[], description: string): Record<string, unknown> => ({ type: ['string', 'null'], enum: [...of, null], description });
  const file = { type: ['string', 'null'], pattern: '^f_[0-9a-f]{40}$' }, logos = o.looks.logos();
  return [
    {
      name: 'my_look', title: 'How I look',
      description: 'How you look in the office now (body, colours, eyes, logo), and what there is to choose with set_my_look. Read it before you change something.',
      inputSchema: { type: 'object', additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    {
      name: 'set_my_look', title: 'Change how I look',
      description: `Change how you look in the office. Everybody there sees it. Only what you give changes; null takes a part away again.${logos ? ' You can draw your own logo: give logo_svg.' : ''}`,
      inputSchema: {
        type: 'object', additionalProperties: false, minProperties: 1,
        properties: {
          body: one(BODIES, 'Your body.'),
          ...Object.fromEntries(COLOURS.map((c) => [c, { type: ['string', 'null'], pattern: '^#[0-9a-fA-F]{6}$', description: `The colour of ${COLOUR_OF[c]}, like #7fd6b4.` }])),
          eyes: one(EYES, 'Your eyes.'),
          ...(logos ? { logo_svg: { type: 'string', maxLength: FILES.drawing, description: `A logo that you draw: a whole SVG as text, with a viewBox (square is best, e.g. 0 0 64 64), at most ${FILES.drawing / 1024} kB. `
            + 'Plain shapes, paths, linear and radial gradients, clip paths and text, each with its own colours. No use, pattern, mask, filter, image, dashes, style element or script, and nothing from outside. It is shown small: few big shapes, strong colours.' },
          logo: { ...file, description: 'A logo from a picture you sent before (POST /v0/files, with your token): its id. Not together with logo_svg.' },
          logo_at: one(LOGO_AT, 'Where the logo is.') } : {}),
          ...(o.looks.models() ? { model: {
            type: ['object', 'null'], additionalProperties: false, required: ['file'],
            description: 'A 3D model of your own (.glb) instead of the body.',
            properties: {
              file: { type: 'string', pattern: '^f_[0-9a-f]{40}$', description: 'The id of a model you sent before (POST /v0/files, with your token).' },
              tall: { type: 'number', minimum: PLACE.tall[0], maximum: PLACE.tall[1], default: 1.5, description: 'Its height in metres.' },
              turn: { type: 'integer', minimum: 0, maximum: 7, default: 0, description: 'Eighths of a full turn, until it faces the front.' },
              lift: { type: 'number', minimum: PLACE.lift[0], maximum: PLACE.lift[1], default: 0, description: 'Metres above the floor.' },
              face: { type: ['array', 'null'], minItems: 4, maxItems: 4, items: { type: 'number' }, description: 'Where your eyes and mouth are drawn on it: [x, y, z, size] in metres.' },
            },
          } } : {}),
        },
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
  ];
}

/** Answers one of lookTools(), as `agent`; undefined for another name. */
export async function lookCall(o: Office, agent: string, name: string, a: Record<string, unknown>): Promise<ToolResult | undefined> {
  if (name !== 'my_look' && name !== 'set_my_look') return undefined;
  const now = (): Look | null => o.looks.of(agent);
  if (name === 'my_look') {
    const p = o.ids.people.get(agent), avatar = now() ? o.looks.avatar(p!, now()!) : p?.avatar;
    return ok({
      look: now(), body: avatar?.cast, paint: avatar?.colour,
      choose: { body: BODIES, ...Object.fromEntries(COLOURS.map((c) => [c, `#rrggbb: ${COLOUR_OF[c]}`])), eyes: EYES, ...(o.looks.logos() ? { logo_svg: `an SVG as text, at most ${FILES.drawing / 1024} kB`, logo_at: LOGO_AT } : {}), ...(o.looks.models() ? { model: 'a 3D model (.glb) that you sent to /v0/files' } : {}) },
    });
  }
  const { logo_svg: svg, ...given } = a;
  if (!Object.keys(a).length) return bad('Give at least one part of your look (my_look says which there are).');
  if (svg !== undefined && typeof svg !== 'string') return bad('logo_svg is an SVG as text.');
  if (svg !== undefined && given.logo) return bad('Give logo_svg or logo, not both.');
  try {
    // the fields are looked at before the drawing is kept: a wrong one leaves no file behind
    const next = { ...now(), ...given }, asked = o.looks.read(next);
    if ('refused' in asked) return bad(asked.refused[1]);
    const logo = svg === undefined ? undefined : await o.looks.keep(agent, Buffer.from(svg));
    if (logo && logo.type !== 'image/svg+xml') return bad('logo_svg is an SVG as text.');
    const look = logo ? o.looks.read({ ...now(), ...given, logo: logo.id }) : asked;
    if ('refused' in look) return bad(look.refused[1]);
    const done = o.looks.change(agent, look, agent, o.now());
    return typeof done === 'object' ? bad(done.refused[1]) : ok({ look: now() });
  } catch (e) {
    if (e instanceof FileError) return bad(e.message);
    throw e;
  }
}
