import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {renderBook} from './bookExport.js'

test('book contains three pages and embedded artwork without local media links', async t=>{
  const {window}=new JSDOM('<audio src="/private.wav"></audio><main><section><svg></svg></section><section><img src="/api/clips/123/frame?at=3"></section><section></section></main>')
  globalThis.document=window.document
  globalThis.FileReader=window.FileReader
  t.mock.method(globalThis,'fetch', async ()=>({
    ok:true,headers:new Headers({'Content-Type':'image/jpeg'}),
    blob:async()=>new window.Blob(['frame'],{type:'image/jpeg'})
  }))
  const root=document.querySelector('main')
  root.lastChild.textContent='दादी <script>example</script>'
  const html=await renderBook(root,'Winter <family>')
  const book=new JSDOM(html).window.document
  assert.equal(book.title,'Winter <family>')
  assert.equal(book.querySelectorAll('section').length,3)
  assert.equal(book.querySelectorAll('audio,video,script').length,0)
  assert.ok(book.querySelector('svg'))
  assert.match(book.querySelector('img').src,/^data:image\/jpeg;base64,/)
  assert.doesNotMatch(html,/\/api\/|private.wav/)
  assert.equal(book.querySelector('section:last-child').textContent,root.lastChild.textContent)
  assert.match(root.querySelector('img').src,/api\/clips/)
})
