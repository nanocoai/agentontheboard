// The web build's loader: Godot's index.js holds index.pck (about 190 MB) two to three times while the page loads it:
// the download's pieces, the whole file made of them, and the copy in the engine's file system. A phone's browser closes
// a page that holds too much. packOnce() changes the two places in index.js, so that the download is written straight
// into one piece of the file's own size, and the engine's file system takes that piece as it is. It changes a third
// place too, for the same phones: each piece of sound that the engine posts to its audio worklet carries only its own
// samples, not the whole buffer they are in.
// web.mjs does this after each export. Each place must be there exactly once: another version of Godot may load the pack
// in another way, and then packOnce() throws and the export fails (look at index.js again, and mend the place here).

/** The places: their text in Godot 4.7.2's index.js, and what stands there instead. */
export const PLACES = [
  {
    // platform/web/js/engine/preloader.js, loadFetch(): `tr` is the answer whose progress the page shows, and
    // `fileSize` the file's size from the page's config. Should the file have another size than that, it still loads:
    // the piece grows, or only its filled part is handed on.
    what: 'the download of a file (preloader.js, loadFetch)',
    from: 'return tr.arrayBuffer();',
    to: `if (!fileSize) {
				return tr.arrayBuffer();
			}
			return (async function () {
				const reader = tr.body.getReader();
				let all = new Uint8Array(fileSize);
				let at = 0;
				for (;;) {
					const { done, value } = await reader.read();
					if (done) {
						return at === all.length ? all.buffer : all.buffer.slice(0, at);
					}
					if (at + value.length > all.length) {
						const more = new Uint8Array(2 * (at + value.length));
						more.set(all.subarray(0, at));
						all = more;
					}
					all.set(value, at);
					at += value.length;
				}
			}());`,
  },
  {
    // platform/web/js/libs/library_godot_os.js, copy_to_fs(): nobody uses the download's bytes after this
    what: "the copy into the engine's file system (library_godot_os.js, copy_to_fs)",
    from: 'FS.writeFile(path,new Uint8Array(buffer))',
    to: 'FS.writeFile(path,new Uint8Array(buffer),{canOwn:true})',
  },
  {
    // platform/web/js/libs/library_godot_audio.js, start_no_threads(): without threads the engine posts its sound to
    // the audio worklet in pieces, about 130 a second. A post of a part of a typed array copies the whole buffer under
    // it (16 KB here) for a piece of often 1 KB, and the browser frees each copy only later: in a WebKit match that was
    // about 2 MB a second. A slice is a buffer of its own, of the piece's size. The worklet reads only its length.
    what: "the sound's post to its audio worklet (library_godot_audio.js, start_no_threads)",
    from: 'port.postMessage({cmd:"chunk",data:wbuf.subarray(0,tot_sent)})',
    to: 'port.postMessage({cmd:"chunk",data:wbuf.slice(0,tot_sent)})',
  },
];

/** Godot's index.js (its text) with the pack held once. Throws when one of the places is not there exactly once. */
export function packOnce(js) {
  for (const p of PLACES) {
    const n = js.split(p.from).length - 1;
    if (n !== 1) {
      throw new Error(`index.js has ${n} of ${p.what}, not 1: is it another version of Godot? ` +
        'client/tools/web_loader.mjs changes this place, so that a phone keeps the page');
    }
    js = js.replace(p.from, () => p.to);
  }
  return js;
}
