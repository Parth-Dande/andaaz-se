import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {guideData,guideHTML,moveStep} from './guideData.js'

test('step changes preserve ingredient and video evidence without exporting the source',()=>{
  globalThis.document=new JSDOM('').window.document
  const original={text:'private transcript',steps:[{text:'Add ghee',start:4,pinned:5.6},{text:'Heat pan',start:1}],
    ingredients:[{name:'Ghee',amount:'',step:0}]}
  const moved=moveStep(original,0,1)
  assert.equal(original.ingredients[0].step,0)
  const guide=guideData(moved)
  assert.equal(guide.instructions[1].start,5.6)
  assert.deepEqual(guide.instructions[1].items,['Ghee · Confirm amount'])
  const html=guideHTML('<script>alert(1)</script>',guide)
  assert.doesNotMatch(html,/private transcript|<script>/)
  assert.ok(html.indexOf('Heat pan')<html.indexOf('Add ghee'))
})
test('pattern guides keep unresolved rows marked',()=>{
  const guide=guideData({edges:0,rows:[{label:'R1',stitches:'K2',repeats:null}]},[{end:null,message:'Check count'}])
  assert.equal(guide.instructions[0].body,'K2 × ?')
  assert.equal(guide.instructions[0].note,'Check count')
  assert.equal(guide.materials.at(-1)[1],0)
})
