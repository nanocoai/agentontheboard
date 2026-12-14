// The browser's part of a proof photo: a phone's photo is larger than a world takes (a hosted world: 2,048 pixels a
// side), so the page makes it fit before the form is sent, as the apps do. The server's limits stay, and it checks
// every photo as before: without this script the form works too, with a photo that fits.
// Nothing here needs more than the pages' policy (web.ts, pageCsp): the photo is read as a file, never as an address
// (no blob: picture), and the form is sent by the browser itself.
import { NOTE_EXAMPLES } from './sport.ts';

/** `fitPhoto(file, most)`, in the browser's own language: the photo as it may be sent, at most `most.bytes` bytes,
 *  `most.side` pixels a side and `most.pixels` in all. The browser app's page has the same text between the same two
 *  marks (client/web/shell.html; test/photo-page.test.ts compares them): change both.
 *  - A JPEG or a PNG that fits and holds nothing but its picture (and a colour profile) comes back as it is.
 *  - Any other picture the browser reads becomes a JPEG of at most 2,048 pixels a side, upright (the browser turns it
 *    by its EXIF), with nothing else in it: the place, the camera, the time, a small copy of the photo as it was before
 *    an edit and a motion photo's film stay on the phone.
 *  - It rejects for a file the browser cannot read as a picture: a broken one, a text, a HEIC outside Safari, one that
 *    the browser has no memory for.
 *  A large photo is read at its new size (createImageBitmap's resizeWidth), so the page never holds a 48 megapixel one
 *  whole: a canvas that large fails on an iPhone (at most 4,096 pixels a side). */
export const PHOTO_FIT = String.raw`// <photo-fit> the same text in server/src/activity/photo-fit.ts and client/web/shell.html
const fitPhoto = (() => {
  // Whether EXIF (its block at i) says that the picture, as stored, lies on its side.
  const onSide = (v, i) => {
    const little = v.getUint16(i) === 0x4949, list = i + v.getUint32(i + 4, little);
    for (let k = v.getUint16(list, little), at = list + 2; k > 0; k--, at += 12) {
      if (v.getUint16(at, little) === 0x0112) return v.getUint16(at + 8, little) > 4;
    }
    return false;
  };
  // A JPEG's or a PNG's sides (upright), what it holds besides its picture (EXIF and other words, small copies of it, a
  // film after its end), and whether it was read to its end.
  const header = (b) => {
    const v = new DataView(b.buffer), out = { w: 0, h: 0, besides: [], whole: false };
    const name = (i) => String.fromCharCode(...b.subarray(i, i + 4));
    try {
      let i = 8;
      if (v.getUint32(0) === 0x89504e47) {
        out.w = v.getUint32(16);
        out.h = v.getUint32(20);
        for (let type = ''; type !== 'IEND';) {
          const next = i + 12 + v.getUint32(i);
          type = name(i + 4);
          if (!['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND', 'gAMA', 'cHRM', 'sRGB', 'pHYs'].includes(type)) out.besides.push([i, next]);
          i = next;
        }
      } else {
        if (v.getUint16(0) !== 0xffd8) return out;
        i = 2;
        for (let turned = false; v.getUint16(i) !== 0xffd9;) {
          const mark = v.getUint16(i), size = v.getUint16(i + 2), says = name(i + 4);
          if (mark < 0xffc0) return out;
          if (mark === 0xffe1 && says === 'Exif') turned = onSide(v, i + 10);
          const frame = mark <= 0xffcf && ![0xffc4, 0xffc8, 0xffcc].includes(mark);
          if (frame) {
            const sides = [v.getUint16(i + 7), v.getUint16(i + 5)];
            [out.w, out.h] = turned ? sides.reverse() : sides;
          }
          let next = i + 2 + size;
          // what draws it: its tables and scans, the usual 16 bytes of JFIF and 14 of Adobe, a colour profile
          if (!frame && ![0xffc4, 0xffcc, 0xffda, 0xffdb, 0xffdc, 0xffdd].includes(mark) && !(mark === 0xffe0 && says === 'JFIF' && size === 16)
            && !(mark === 0xffee && says === 'Adob' && size === 14) && !(mark === 0xffe2 && says === 'ICC_')) out.besides.push([i, next]);
          if (mark === 0xffda) while (next < b.length && (b[next] !== 0xff || !b[next + 1] || (b[next + 1] & 0xf8) === 0xd0)) next++;   // the scan
          i = next;
        }
        i += 2;
      }
      if (i < b.length) out.besides.push([i, b.length]);
      out.whole = i <= b.length;
    } catch (e) { /* it breaks off here */ }
    return out;
  };
  return async (file, most) => {
    const is = header(new Uint8Array(await file.slice(0, most.bytes).arrayBuffer()));
    if (is.whole && !is.besides.length && file.size <= most.bytes && is.w * is.h > 0
      && Math.max(is.w, is.h) <= most.side && is.w * is.h <= most.pixels) return file;
    const side = Math.min(most.side, 2048);
    const scale = (w, h) => Math.min(1, side / Math.max(w, h), Math.sqrt(most.pixels / (w * h)));
    const px = (n) => Math.max(1, Math.floor(n + 1e-6));
    const read = await createImageBitmap(file, { resizeWidth: is.w ? px(is.w * scale(is.w, is.h)) : side, resizeQuality: 'high' });
    for (let k = scale(read.width, read.height), quality = 0.85; k > 0.01;) {
      const canvas = document.createElement('canvas');
      canvas.width = px(read.width * k);
      canvas.height = px(read.height * k);
      const draw = canvas.getContext('2d');
      draw.fillStyle = '#fff';   // behind a PNG's clear parts
      draw.fillRect(0, 0, canvas.width, canvas.height);
      draw.imageSmoothingQuality = 'high';
      draw.drawImage(read, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality));
      canvas.width = canvas.height = 0;   // its memory goes now
      const made = new Uint8Array(await blob.arrayBuffer()), parts = [];
      let at = 0;
      for (const [from, to] of header(made).besides) {   // Safari writes a small EXIF of its own
        parts.push(made.subarray(at, from));
        at = to;
      }
      const photo = new File([...parts, made.subarray(at)], 'photo.jpg', { type: 'image/jpeg' });
      if (photo.size <= most.bytes) {
        read.close();
        return photo;
      }
      if (quality > 0.6) quality -= 0.15; else k *= 0.75;
    }
    throw new Error('the photo does not get small enough');
  };
})();
// </photo-fit>`;

/** The proof form's script (page.ts, proofForm): a chosen photo is made to fit at once, and takes the chosen one's place
 *  in the form; the button waits for it, and cannot be pressed twice. A wait without an end (a photo the browser never
 *  finishes, a post whose connection is gone) says after 20 seconds what to do, and the button works again. A browser
 *  too old for it (no createImageBitmap: Safari before 15) keeps the photo's field as it is without a script. The note's
 *  example goes with the kind that is chosen, as in the apps. */
export const PROOF_SCRIPT = String.raw`${PHOTO_FIT}
(() => {
  const form = document.getElementById('proof'), input = form.elements.image;
  const notes = ${JSON.stringify(NOTE_EXAMPLES)}, note = () => { form.elements.text.placeholder = notes[form.elements.kind.value] || notes.other; };
  form.elements.kind.addEventListener('change', note);
  addEventListener('pageshow', note);   // Back, with the kind as it was left
  if (!self.createImageBitmap || !self.DataTransfer) return;
  const button = form.querySelector('button.primary'), post = button.textContent, state = document.getElementById('photo-state');
  const most = { bytes: +input.dataset.bytes, side: +input.dataset.side, pixels: +input.dataset.pixels };
  document.getElementById('photo-hint').textContent = 'A photo of any size: this page makes it smaller and leaves out its location and camera details before it sends it.';
  const say = (text, bad) => { state.textContent = text; state.classList.toggle('no', !!bad); };
  let turn = 0, late = 0;
  const soon = (then) => { clearTimeout(late); late = setTimeout(then, 20000); };
  const take = async () => {
    const mine = ++turn, file = input.files[0];
    clearTimeout(late);
    button.disabled = !!file;
    button.textContent = post;
    if (!file) return mine > 1 && say('');   // the first time, the server's own words stay ("Choose the photo again")
    say('Making the photo smaller…');
    soon(() => say('This takes long. Choose another photo, or reload the page.'));
    const photo = await fitPhoto(file, most).catch(() => null);
    if (mine !== turn) return;   // another photo was chosen meanwhile
    clearTimeout(late);
    if (photo && photo !== file) {
      const one = new DataTransfer();
      one.items.add(photo);
      input.files = one.files;
    }
    if (!photo) input.value = '';
    // an empty file: the photo this page made earlier, which the browser put back by its name only (Back, Reload)
    say(photo ? 'The photo is ready (' + Math.max(0.1, photo.size / 1048576).toFixed(1) + ' MB).'
      : file.size ? 'This page cannot read that photo. Choose another one (a JPEG or a PNG), or a smaller one.'
        : 'Choose the photo again: the page could not keep it.', !photo);
    button.disabled = false;
  };
  input.addEventListener('change', take);
  form.addEventListener('submit', () => {
    button.disabled = true;
    button.textContent = 'Sending…';
    soon(() => {   // still on this page: the post is slow, or it did not get through
      button.disabled = false;
      button.textContent = post;
      say('This takes long. Wait, or press "' + post + '" again.');
    });
  });
  addEventListener('pageshow', take);   // a photo chosen before this ran, and a page shown again with Back
})();`;
