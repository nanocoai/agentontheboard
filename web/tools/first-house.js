// for tools/first-pic.sh: the first moment of the house, before one's own floor comes near (public/house/game.js, begin), with room for the name of the
// office beside it (public/opening.js). No names, no signs: they belong to one office, the picture to all
const { names, launch } = game, hour = document.body.dataset.hour; names.labels.put = () => {}; launch.label = () => {}; for (const f of game.plan.floors) f.name = ''; game.house.tell(game.house.feed); game.beside()
// (nor the containers in the garden: their owners' names stand on them)
const bare = () => { const { yard, link: { feed } } = game; if (feed.shop?.homes) feed.shop = { ...feed.shop, homes: null }; if (yard) { yard.update = () => {}; yard.group.visible = false } }; bare()
step(90); await new Promise(r => setTimeout(r, 1200)); bare(); fresh(); step(30); await new Promise(r => setTimeout(r, 300)); bare(); for (let i = 0; i < 12; i++) { bare(); fresh(); game.frame(1 / 600) }
{ const c = game.picture.renderer.domElement, o = new OffscreenCanvas(c.width, c.height); o.getContext('2d').drawImage(c, 0, 0); await fetch(`/first-house-${hour}-${innerWidth > innerHeight ? 'wide' : 'tall'}.png`, { method: 'PUT', body: await o.convertToBlob({ type: 'image/png' }) }) }
await done('first-house')
