// SPDX-License-Identifier: Apache-2.0
import { run } from '../soccer/main.js'
import { rules } from '../play/soccer.js'
import { HOUSE } from './house-soccer.js'
import { start } from './start.js'
start('soccer', HOUSE, run, rules)
