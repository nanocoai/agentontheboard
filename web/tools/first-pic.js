// for tools/first-pic.sh: the first moment of the way in, with the finest shapes of all rooms
const g = game.game; await game.tower.all(); game.tower.fine = 20; g.comes(); const hold = (n, dt) => { for (let i = 0; i < n; i++) { g.arrive.t = 0; game.frame(dt) } }
hold(60, 1 / 60); await new Promise(r => setTimeout(r, 500)); hold(8, 1 / 600)
{ const c = game.picture.renderer.domElement, o = new OffscreenCanvas(c.width, c.height); o.getContext('2d').drawImage(c, 0, 0); await fetch('/first-' + (innerWidth > innerHeight ? 'wide' : 'tall') + '.png', { method: 'PUT', body: await o.convertToBlob({ type: 'image/png' }) }) }
await pic('first'); await done('first-pic')
