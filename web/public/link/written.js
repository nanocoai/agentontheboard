// SPDX-License-Identifier: Apache-2.0
// Is this work written in Blood, the programming language (blood-lang.org)? GitHub does not know it as a language, so the title has to say so: "Rewrite the parser
// in Blood", "blood: faster loops", "Move utils.blood". Words that only sound like it (a test, a pressure, a bank) are somebody's health and not a joke.
const TO = /\b(?:in|to|into|with|from)\s+Blood(?=\s*$|\s*[.,;:!?)\]"'/&+(-]|\s+(?:and|again|now|instead|for|because|too|please|v?\d))/, REWRITE = /\b(?:re-?writ(?:e|es|ing|ten)|rewrote|port(?:s|ed|ing)?|migrat(?:e|es|ed|ing))\b.*\b(?:in|to|into)\s+blood\s*[.!?]*$/i
const MARK = /^\s*(?:\[blood\]|blood\s*:|\w+\(blood\)!?\s*:)|\bblood-?lang\b|[\w/-]\.blood\b/i, HEALTH = /\bblood[\s-]+(?:pressure|sugar|tests?|types?|glucose|banks?|donors?|donations?|counts?|samples?|oxygen|cells?|groups?|work|results?|draws?|panels?|flow|labs?|levels?|clots?|thinners?)\b/i
export const inBlood = subject => { const t = subject?.title; return typeof t === 'string' && !subject.redacted && ['pull_request', 'task', 'release', undefined].includes(subject.kind) && !HEALTH.test(t) && (TO.test(t) || REWRITE.test(t) || MARK.test(t)) }
