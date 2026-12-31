// The frame of every demo: opens the page, loads, builds all shaders behind a curtain, then runs.
import * as T from 'three/webgpu'
import { Hands } from './hands.js'
import { Light } from './light.js'
import { arrived, ask, phone, webgl } from './load.js'
import { Picture } from './picture.js'
import { Beat } from './steady.js'
const $ = id => document.getElementById(id)
// ?still : everything is ready but nothing runs by itself. Step it with game.frame(dt, input).
const still = ask.has('still')
const NONE = [0, 0]
class View { // the camera: goes where the demo says, softly; own(camera) takes it over for photographs
  constructor() { this.camera = new T.PerspectiveCamera(38, 1, 0.05, 400); this.at = new T.Vector3(0, 2, 8); this.to = new T.Vector3(0, 1, 0); this.fov = 38; this.roll = 0; this.seenAt = this.at.clone(); this.seenTo = this.to.clone(); this.seenFov = 38; this.shake = 0 }
  // speed: how fast it follows (1/s). 0: jump there.
  go(dt, speed = 5, turn = speed) { this.over(dt); const a = speed ? 1 - Math.exp(-dt * speed) : 1, b = turn ? 1 - Math.exp(-dt * turn) : 1; this.seenAt.lerp(this.at, a); this.seenTo.lerp(this.to, b); this.seenFov += (this.fov - this.seenFov) * a; this.put() }
  put() { const c = this.camera; if (this.own) { this.own(c); c.updateMatrixWorld(); return } c.position.copy(this.seenAt); c.up.set(Math.sin(this.roll), Math.cos(this.roll), 0); c.lookAt(this.seenTo); if (Math.abs(c.fov - this.seenFov) > 1e-3) { c.fov = this.seenFov; c.updateProjectionMatrix() } c.updateMatrixWorld() }
  // free: [x, y], how far (parts of the window) the middle of the picture moves to the left and up, because something covers a side
  // aside: the same once more, for words that stand beside what one sees
  over(dt) { const c = this.camera, free = this.free ?? NONE, aside = this.aside ?? NONE, v = this.moved ??= [0, 0], e = 1 - Math.exp(-dt * 7); let d = 0; for (let i = 0; i < 2; i++) { const to = free[i] + aside[i], n = Math.abs(to - v[i]) < 5e-4 ? to : v[i] + (to - v[i]) * e; d += Math.abs(n - v[i]); v[i] = n } if (!d) return; if (v[0] || v[1]) c.view = { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: v[0], offsetY: v[1], width: 1, height: 1 }; else c.view = null; c.updateProjectionMatrix() }
  cut() { this.seenAt.copy(this.at); this.seenTo.copy(this.to); this.seenFov = this.fov; this.put() }
}
// What one sees while a world is made: with <div id="first"> (tools/first-pic.sh writes it) the first picture of that world.
// A tiny soft copy is part of the page, so it is there at once; the sharp one comes in as the work goes on; then it moves.
// No CSS blur: its shader would wait in the same line as ours, and the first seconds of the game would stand still.
class Waiting {
  constructor() { this.bar = $('bar'); this.box = $('first'); this.sharp = this.box?.querySelector('img'); this.now = 0 }
  at(k) { if (k < 1 && k - this.now < 0.03) return; this.now = k; this.bar.style.transform = `scaleX(${k.toFixed(3)})`; if (this.sharp) this.sharp.style.opacity = k.toFixed(3) }
  done() { this.at(1); setTimeout(() => this.box?.remove(), 2500) }
}
// The waiting picture first, then the heavy work: a page that is busy before its first picture is on the screen
// gets one picture a second from Chrome, for up to seven seconds, and the opening stands still.
// A busy computer can need more than a second for that first picture, so it gets two; a page in a hidden tab does not wait.
const painted = () => new Promise(done => {
  const go = () => requestAnimationFrame(() => setTimeout(done)); setTimeout(done, document.hidden ? 300 : 2000)
  try { new PerformanceObserver((l, o) => { if (l.getEntriesByName('first-contentful-paint').length) { o.disconnect(); go() } }).observe({ type: 'paint', buffered: true }) } catch { go() }
})
export class Stage {
  constructor(demo) { Object.assign(this, { demo, phone, time: 0 }); this.world = { view: new View() }; this.view = this.world.view; this.camera = this.world.camera = this.view.camera; this.scene = this.world.scene = new T.Scene() }
  async open() {
    if (!navigator.gpu && !webgl) this.note = 'This browser has no WebGPU, so it uses WebGL 2.'
    const canvas = $('view'), picture = this.picture = new Picture(canvas), { renderer } = picture, waiting = new Waiting()
    renderer.onDeviceLost = info => { renderer._onDeviceLost(info); this.demo.gone?.(this) }
    await painted(); performance.mark('seen')
    let step = 0; const told = setInterval(() => waiting.at(step ? 0.42 + 0.5 * picture.made() : 0.04 + 0.3 * arrived()), 60)
    this.light = new Light(this.demo.light); this.scene.add(this.light.still, this.light.still.target, this.light.near, this.light.near.target)
    this.hands = new Hands(canvas, this.demo.hands)
    await Promise.all([renderer.init(), this.demo.load(this)]); performance.mark('loaded')
    this.sound = this.demo.sound
    this.hands.wake = () => this.sound?.wake()
    this.hands.playing = () => !this.place || this.place.mode === 'play' // the office and the class have no places: there one walks all the time
    // a button beside the world is a touch as well: whoever begins with the panels hears them too. (And a finger may wake a sound only when it is lifted)
    for (const n of ['pointerup', 'click']) addEventListener(n, () => this.hands.wake(), { capture: true })
    this.hands.lost = () => { if (!this.demo.stays) this.pause(true); else if (document.hidden) this.sound?.hush(true) } // (a controller that falls asleep takes nothing with it)
    if (this.demo.stays) document.addEventListener('visibilitychange', () => { if (!document.hidden) this.sound?.hush(!!this.muted) })
    await this.demo.build(this); performance.mark('built')
    try { this.sound?.prepare?.() } catch {} // no sound card is no reason not to play
    step = 1; waiting.at(0.42)
    picture.build(this.scene, this.camera, this.demo.picture)
    this.view.cut()
    const done = await picture.ready(this.light); performance.mark('compiled')
    clearInterval(told); waiting.at(0.92); await this.demo.first?.(this)
    // A few pictures nobody sees: the first one of anything is slow.
    for (let i = 0; i < 6; i++) { this.demo.warm?.(this, i); this.frame(1 / 60, blank()); await new Promise(r => setTimeout(r)) }
    renderer.backend.gl?.finish() // WebGL: else the first real picture waits for all of them
    done(); this.demo.start?.(this)
    waiting.done()
    addEventListener('resize', () => picture.size())
    this.ready = true; performance.mark('ready')
    document.body.classList.add('open')
    if (still) return
    // saving: the script needs too much of a frame (a slow phone). Then floor mirrors and other second looks are drawn in every
    // other frame; `oddFrame` says in which.
    // The time of a step is the time of the screen (it comes with the call): more even than the moment in which the script starts. Nothing moves more than 50 ms at once, but how
    // sharp the picture may be follows the real time (took), else a very weak card looks like a busy computer.
    let last = performance.now(), asked = last, work = 4; this.saving = false; this.oddFrame = 0; const beat = this.beat = new Beat()
    renderer.setAnimationLoop(now => { const t = now ?? performance.now(), draw = beat.next(Math.max(0, t - asked) / 1000); asked = t; if (!draw) return; const begin = performance.now(), took = Math.max(0.001, (t - last) / 1000), dt = Math.min(0.05, took); last = t; picture.steady(this.took = Math.min(0.1, took)); this.oddFrame ^= 1; this.frame(dt); work += (Math.min(40, performance.now() - begin) - work) * 0.02; this.saving = this.saving ? work > 6 : work > 9 })
  }
  pause(on = !this.paused) { if (!this.ready || still) return; this.paused = on; document.body.classList.toggle('paused', on); this.sound?.hush(on) }
  pass(dt, input) {
    input = { ...blank(), ...input }
    if (input.pause) this.demo.stays ? this.demo.menu?.(this) : this.pause()
    if (this.paused) dt = 0
    this.time += dt
    this.demo.pass(dt, input, this)
  }
  frame(dt, input = this.hands.read(dt)) {
    this.pass(dt, input)
    this.view.put(); this.light.near.shadow.needsUpdate = true
    this.demo.before?.(dt, this)
    this.picture.render()
  }
  say(text, long = 4200) { const e = $('words'); if (e.textContent === text && e.classList.contains('on')) return; e.textContent = text; e.classList.toggle('on', !!text); clearTimeout(this.quiet); if (text && long) this.quiet = setTimeout(() => e.classList.remove('on'), long) }
  hint(html) { const e = $('hint'); if (html && this.hintText !== html) e.innerHTML = this.hintText = html /* the words stay while they fade out */; e.classList.toggle('on', !!html) }
}
export const blank = () => ({ move: [0, 0], look: [0, 0], act: false, calm: false, press: false, pause: false, next: false, up: 0, run: false, codes: new Set(), hits: new Set(), pointers: [], wheel: 0, scroll: 0, squeeze: 0, by: 'keys', pad: null })
export function open(demo) { const stage = globalThis.game = new Stage(demo); stage.open().catch(e => { console.error(e); stage.why = e.stack; stage.failed = e.message || String(e); $('oops').textContent = demo.sorry ?? stage.failed; if (demo.sorry && $('why')) $('why').textContent = stage.failed; document.body.classList.add('failed') }); return stage }
