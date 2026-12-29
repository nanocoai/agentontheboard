// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/things-phone.test.mjs : the same as things-fit.test.mjs on a phone. There the bodies are made of fewer triangles,
// so everything that is measured on them could come out a little different.
process.env.TIER = 'phone'
await import('./things-fit.test.mjs')
