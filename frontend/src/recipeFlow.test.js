import {test} from 'node:test'
import assert from 'node:assert/strict'
import React,{act} from 'react'
import {JSDOM} from 'jsdom'
import {createServer} from 'vite'
import {transcriptWarning,needsTranslation} from './recipeFlow.js'

test('flag mismatched script and suspicious quantities without blocking Hindi and English',()=>{
  assert.ok(transcriptWarning('پہلے',true))
  assert.ok(transcriptWarning('1,000,000,000,000',true))
  assert.equal(transcriptWarning('[0.01] पहले 1 kg गाजर',true),'')
})

test('recording pauses for transcript corrections before Bedrock',async t=>{
  const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/'})
  Object.assign(globalThis,{window,document:window.document,FormData:window.FormData,IS_REACT_ACT_ENVIRONMENT:true})
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLMediaElement.prototype.pause=()=>{}
  const server=await createServer({server:{middlewareMode:true,ws:false,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const source='[0.01] पहले 1 kg गाजर'
  const clips=[],calls=[]
  globalThis.fetch=async(url,opts={})=>{
    calls.push([url,opts])
    const reply=data=>({ok:true,json:async()=>data})
    if(url==='/api/budget')return reply({remaining:9.50,limit:10})
    if(url==='/api/cloud')return reply({enabled:true,region:'ap-south-1',bedrock:{region:'ap-south-1',label:'APAC via Mumbai'}})
    if(url==='/api/clips' && opts.method==='POST'){
      clips.push({id:'test',mode:'Rasoi',bytes:5,mime:'audio/webm',title:opts.body.get('title')})
      return reply({id:'test'})
    }
    if(url==='/api/clips')return reply([...clips,{id:'sample',mime:'text/plain',title:'Winter halwa',mode:'Rasoi'}])
    if(url.endsWith('/transcribe'))return reply({state:'DONE'})
    if(url.split('&job=')[0].endsWith('/english-recipe?region=ap-south-1')){
      assert.equal(opts.headers['X-Andaaz-Action'],'bedrock')
      return reply({title:'Carrots',text:source,ingredients:[],steps:[{text:'Wash 1 kg of carrots.'},{text:'Grate the carrots.'}]})
    }
    if(url.includes('/illustrations?')){
      const prompt=JSON.parse(opts.body)
      assert.equal(prompt.sceneText,'Finished dish')
      assert.deepEqual(prompt.method.map(s=>s.instruction),['Wash 1 kg of carrots.','Grate the carrots.'])
      return reply({picture:{description:'Rinsed carrots',environment:'Oak',background:'#fffabc',objects:[{kind:'root',x:300,y:300,w:100,h:180,color:'#F98822'}],paths:[]}})
    }
    if(url.endsWith('/recipe'))return reply({source,speech:true})
    throw Error(url)
  }
  await act(async()=>{await server.ssrLoadModule('/src/main.jsx')})
  const input=document.querySelector('input[type=file]')
  Object.defineProperty(input,'files',{value:[new File(['hello'],'voice.webm',{type:'audio/webm'})]})
  await act(async()=>input.dispatchEvent(new window.Event('change',{bubbles:true})))
  const button=document.querySelector('form .save')
  assert.match(button.textContent,/Transcribe audio/)
  assert.equal(document.querySelector('form select').value,'hi-IN')
  assert.deepEqual(calls.map(([url])=>url).sort(),['/api/budget','/api/clips','/api/cloud'])
  await act(async()=>button.click())
  assert.ok(clips[0].title)
  const starts=calls.filter(([url])=>url.endsWith('/transcribe'))
  assert.equal(starts.length,1)
  assert.equal(starts[0][1].body.get('language'),'hi-IN')
  assert.equal(calls.some(([url])=>url.includes('/english-recipe')),false)
  const area=document.querySelector('dialog[open] .sourceWords textarea')
  assert.equal(area.value,source)
  const correction=source+' धो लें'
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(area,correction)
  await act(async()=>area.dispatchEvent(new window.Event('input',{bubbles:true})))
  await act(async()=>document.querySelector('.sourceWords .cook').click())
  assert.equal(JSON.parse(calls.find(([url])=>url.includes('/english-recipe'))[1].body).text,correction)
  assert.ok(document.querySelector('.finished svg[aria-label="Rinsed carrots"]'))
  assert.equal(calls.filter(([url])=>url.includes('/illustrations?')).length,1)
  assert.ok(document.querySelector('.finished svg[aria-label="Grating on a board"]'))
  const {guideHTML}=await import('./guideData.js')
  const html=guideHTML('Carrots',{instructions:[{label:'Wash',body:'Rinse.'}],materials:[]},document.querySelectorAll('.guide [hidden]')[1].children,document.querySelector('.guide [hidden] svg'))
  assert.match(html,/Rinsed carrots/)
  assert.doesNotMatch(html,/गाजर/)
  await act(async()=>document.querySelector('.pictureEdit button').click())
  assert.equal(JSON.parse(calls.filter(([url])=>url.includes('/illustrations?')).at(-1)[1].body).redraw,true)
  assert.equal(document.querySelector('dialog[open] .step textarea').value,'Wash 1 kg of carrots.')
  assert.equal(document.querySelector('.sourceWords').open,false)
  assert.equal(document.querySelector('.recipeGrid').hidden,true)
  assert.equal(document.querySelector('.finished details p').textContent,'Wash 1 kg of carrots. Grate the carrots.')
  assert.doesNotMatch(document.querySelector('.finished').textContent,/गाजर/)
  assert.doesNotMatch(document.body.textContent,/Winter halwa|Try a text example/)
  assert.equal(calls.some(([url])=>url.includes('/listen')),false)
})

test('block untranslated saved content and edits from final recipe output',()=>{
  const recipe={title:'Carrots',steps:[{text:'Wash the carrots.'}],ingredients:[]}
  assert.equal(needsTranslation(recipe),false)
  assert.equal(needsTranslation({...recipe,title:'गाजर'}),true)
  assert.equal(needsTranslation({...recipe,ingredients:[{name:'doodh'}]}),true)
})
