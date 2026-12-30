// SPDX-License-Identifier: Apache-2.0
// What the terminal on the page knows of the made-up office beside it: what stands on the house when one comes, and what one can build.
// From the files of the office itself, so that the page and the demo never say different things. (site/build.mjs puts it into the page.)
import { BUILT, HALLS as OFFERED } from '../web/demo/builds.js';
import { HALLS } from '../web/public/house/halls.js';

export const officeNow = () => ({ built: BUILT.map(([hall]) => hall), halls: Object.fromEntries(OFFERED.map(([id]) => [id, [HALLS[id].name, HALLS[id].line]])) });
