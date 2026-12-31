// SPDX-License-Identifier: Apache-2.0
// What the pages, and the house in letters, know of the made-up office of the demo: what stands on the house when one comes, and what one
// can build. From the files of the office itself, so that the page and the demo never say different things.
import { BUILT, HALLS as OFFERED } from '../web/demo/builds.js';
import { TEAMS } from '../web/demo/folk.js';
import { HALLS } from '../web/public/house/halls.js';

/** How many floors the house of the demo has when one comes: one for each team, and those that the team built. */
export const floorsNow = () => TEAMS.length + BUILT.length;

export const officeNow = () => ({ built: BUILT.map(([hall]) => hall), halls: Object.fromEntries(OFFERED.map(([id]) => [id, [HALLS[id].name, HALLS[id].line]])) });
