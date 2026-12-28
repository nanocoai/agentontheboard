// A helper beside the page: it makes rooms while the page goes on. (Everything it imports is named by its path: a worker does not
// know the page's import map.)
import { shape } from './shape.js'
onmessage = async ({ data: { id, kind, what } }) => {
  try { const made = await shape(kind, what); postMessage({ id, made }, [...made.shapes.flatMap(q => [q.numbers.buffer, q.turned.buffer, q.bytes.buffer, q.order.buffer]), ...(made.air ?? []).map(a => a.buffer)]) } catch (e) { postMessage({ id, wrong: e?.message ?? String(e) }) }
}
postMessage({ here: true })
