// SPDX-License-Identifier: Apache-2.0
import { run } from '../padel/main.js'
import { rules } from '../play/padel.js'
import { HOUSE } from './house-padel.js'
import { start } from './start.js'
start('padel', HOUSE, run, rules)
