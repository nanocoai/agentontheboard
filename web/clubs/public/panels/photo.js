// SPDX-License-Identifier: Apache-2.0
// A photo as the club may have it: upright, at most 2048 points long, a JPEG with nothing in it but the picture. It is drawn anew
// in the page, so neither the place where it was taken nor the camera's notes ever leave this device.
//   await small(file) → { url, data (base64), free() }        throws an Error with a sentence for the person
const LONG = 2048, MOST = 4.500e6
const no = text => Object.assign(new Error(text), { said: true })
async function open(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch {}
  // an older browser, or a kind of picture that only <img> can read
  const url = URL.createObjectURL(file); try { const i = new Image(); i.src = url; await i.decode(); return i } catch { throw no('This browser cannot open this picture. A JPEG or a PNG works.') } finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
}
export async function small(file) {
  if (!file || !file.size) throw no('There is no picture in this file.')
  const pic = await open(file), w = pic.naturalWidth ?? pic.width, h = pic.naturalHeight ?? pic.height; if (!(w > 15 && h > 15)) throw no('This picture is too small to see anything on it.')
  const c = document.createElement('canvas'); let blob = null, k = Math.min(1, LONG / Math.max(w, h))
  for (const q of [0.86, 0.74, 0.6]) { c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, c.width, c.height); blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); if (blob && blob.size < MOST) break; k *= 0.8 }
  pic.close?.(); c.width = c.height = 0; if (!blob) throw no('This picture did not work. Try another one.')
  const data = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^[^,]*,/, '')); r.onerror = bad; r.readAsDataURL(blob) }), url = URL.createObjectURL(blob); return { url, data, free: () => URL.revokeObjectURL(url) }
}
